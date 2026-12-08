// /api/kb (Live, vendors only): upload a .md/.txt document -> Storage -> text
// -> ~800-character chunks -> gemini-embedding-001 @ 768 dims -> kb_chunks.
import { chunkText } from '../../shared/engine.js';
import { fail, json, readJson } from './http.js';
import { bearer, type SupabaseAdmin } from './supabase-rest.js';

export const MAX_KB_BYTES = 200_000;
const BUCKET = 'kb-uploads';

export interface KbDeps {
  db: SupabaseAdmin | null;
  embedMany: ((texts: string[]) => Promise<number[][]>) | null;
}

async function requireVendor(req: Request, db: SupabaseAdmin): Promise<{ id: string; email: string } | Response> {
  const token = bearer(req);
  const user = token ? await db.getUser(token).catch(() => null) : null;
  if (!user || !user.email) return fail('unauthorized', 'Sign in again: the session is missing or expired.');
  const allowed = await db.select<{ email: string }>('vendor_allowlist', `select=email&email=eq.${encodeURIComponent(user.email)}&limit=1`);
  if (!allowed.length) return fail('forbidden', 'Only vendors can manage the knowledge base.');
  return { id: user.id, email: user.email };
}

export function titleFrom(filename: string, text: string): string {
  const h = text.split('\n').find((l) => /^#{1,3}\s+\S/.test(l));
  const t = (h ? h.replace(/^#+\s*/, '') : filename.replace(/\.(md|txt)$/i, '').replace(/[-_]+/g, ' ')).trim();
  return t.slice(0, 160) || 'Untitled document';
}

export async function handleKb(req: Request, deps: KbDeps): Promise<Response> {
  if (!deps.db) return fail('not_configured', 'The Live workspace is not configured on this deployment.');
  const who = await requireVendor(req, deps.db);
  if (who instanceof Response) return who;

  if (req.method === 'DELETE') {
    const id = new URL(req.url).searchParams.get('id') ?? '';
    if (!/^[0-9a-f-]{36}$/i.test(id)) return fail('bad_request', 'A document id is required.');
    const [doc] = await deps.db.select<{ id: string; storage_path: string | null }>('kb_documents', `select=id,storage_path&id=eq.${id}`);
    if (!doc) return fail('bad_request', 'Document not found.');
    if (doc.storage_path) await deps.db.storageRemove(BUCKET, doc.storage_path).catch(() => undefined);
    await deps.db.remove('kb_documents', `id=eq.${id}`); // chunks cascade
    return json({ ok: true });
  }

  if (req.method !== 'POST') return fail('method_not_allowed', 'Use POST or DELETE.');
  const body = await readJson(req, MAX_KB_BYTES * 2);
  if (!body) return fail('bad_request', `Send JSON { filename, content } under ${MAX_KB_BYTES / 1000} KB.`);
  const filename = typeof body.filename === 'string' ? body.filename.trim() : '';
  const content = typeof body.content === 'string' ? body.content : '';
  if (/\.pdf$/i.test(filename)) return fail('bad_request', 'PDF is not supported in this release. Upload .md or .txt.');
  if (!/\.(md|txt)$/i.test(filename)) return fail('bad_request', 'Only .md and .txt files are supported.');
  if (!content.trim()) return fail('bad_request', 'The file is empty.');
  if (new TextEncoder().encode(content).length > MAX_KB_BYTES) return fail('bad_request', `Files are limited to ${MAX_KB_BYTES / 1000} KB.`);
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u0008\u000E-\u001F]/.test(content)) return fail('bad_request', 'The file does not look like plain text.');

  const text = content.replace(/\r\n/g, '\n');
  const mime = /\.md$/i.test(filename) ? 'text/markdown' : 'text/plain';
  const safe = filename.replace(/[^A-Za-z0-9._-]+/g, '-').slice(-80);
  const path = `${crypto.randomUUID()}/${safe}`;
  await deps.db.storageUpload(BUCKET, path, text, `${mime}; charset=utf-8`);

  const [doc] = await deps.db.insert<{ id: string }>('kb_documents', {
    title: titleFrom(filename, text),
    kind: 'article',
    source: 'upload',
    storage_path: path,
    mime,
    char_count: text.length,
    body: text,
    created_by: who.id,
  });
  const chunks = chunkText(text);
  let vectors: number[][] | null = null;
  let warning: string | null = null;
  if (deps.embedMany) {
    try {
      vectors = [];
      for (let i = 0; i < chunks.length; i += 100) vectors.push(...(await deps.embedMany(chunks.slice(i, i + 100))));
    } catch {
      vectors = null;
      warning = 'Embeddings could not be created now; they will be created on the next KB check.';
    }
  } else warning = 'No model key configured: embeddings will be created once one is.';
  await deps.db.insert(
    'kb_chunks',
    chunks.map((c, i) => ({ document_id: doc!.id, chunk_index: i, content: c, embedding: vectors ? `[${vectors[i]!.join(',')}]` : null })),
  );
  return json({ ok: true, id: doc!.id, chunks: chunks.length, embedded: !!vectors, warning });
}
