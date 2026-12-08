import { describe, expect, it } from 'vitest';
import { handleKb, titleFrom } from '../api/_lib/kb-handler';
import type { SupabaseAdmin } from '../api/_lib/supabase-rest';

function fakeDb() {
  const state = { uploads: [] as string[], docs: [] as Record<string, unknown>[], chunks: [] as Record<string, unknown>[], removed: [] as string[] };
  const db = {
    getUser: async (t: string) => (t === 'vendor' ? { id: 'v1', email: 'v@example.test' } : t === 'customer' ? { id: 'c1', email: 'c@example.test' } : null),
    select: async (table: string, q: string) => {
      if (table === 'vendor_allowlist') return q.includes(encodeURIComponent('v@example.test')) ? [{ email: 'v@example.test' }] : [];
      if (table === 'kb_documents') return [{ id: '00000000-0000-0000-0000-000000000001', storage_path: 'x/doc.md' }];
      return [];
    },
    storageUpload: async (_b: string, path: string) => void state.uploads.push(path),
    storageRemove: async (_b: string, path: string) => void state.removed.push(path),
    insert: async (table: string, rows: Record<string, unknown> | Record<string, unknown>[]) => {
      if (table === 'kb_documents') {
        state.docs.push(rows as Record<string, unknown>);
        return [{ id: 'doc-1' }];
      }
      state.chunks.push(...(rows as Record<string, unknown>[]));
      return [];
    },
    remove: async (_t: string, filter: string) => void state.removed.push(filter),
  };
  return { db: db as unknown as SupabaseAdmin, state };
}
const post = (body: unknown, token = 'vendor') =>
  new Request('http://x/api/kb', { method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify(body) });
const embedMany = async (t: string[]) => t.map(() => Array.from({ length: 768 }, () => 0.01));

describe('/api/kb', () => {
  it('only vendors may upload', async () => {
    const { db } = fakeDb();
    expect((await handleKb(post({ filename: 'a.md', content: '# A' }, 'customer'), { db, embedMany })).status).toBe(403);
    expect((await handleKb(post({ filename: 'a.md', content: '# A' }, 'nobody'), { db, embedMany })).status).toBe(401);
  });

  it('refuses PDF and other types with a clear message', async () => {
    const { db } = fakeDb();
    const pdf = await handleKb(post({ filename: 'guide.pdf', content: '%PDF-1.7' }), { db, embedMany });
    expect(pdf.status).toBe(400);
    expect(((await pdf.json()) as { message: string }).message).toMatch(/PDF is not supported/);
    expect((await handleKb(post({ filename: 'x.docx', content: 'x' }), { db, embedMany })).status).toBe(400);
  });

  it('stores, chunks (~800 chars) and embeds an upload', async () => {
    const { db, state } = fakeDb();
    const content = '# Refund policy\n\n' + Array.from({ length: 8 }, (_, i) => `Section ${i}. `.padEnd(380, 'lorem ')).join('\n\n');
    const res = await handleKb(post({ filename: 'refunds.md', content }), { db, embedMany });
    const j = (await res.json()) as { ok: boolean; chunks: number; embedded: boolean };
    expect(j.ok).toBe(true);
    expect(j.embedded).toBe(true);
    expect(j.chunks).toBeGreaterThan(2);
    expect(state.uploads[0]).toMatch(/refunds\.md$/);
    expect(state.docs[0]).toMatchObject({ title: 'Refund policy', source: 'upload', mime: 'text/markdown' });
    expect(state.chunks.every((c) => typeof c.embedding === 'string' && (c.content as string).length <= 1000)).toBe(true);
  });

  it('keeps the document when embedding fails, with chunks to be embedded later', async () => {
    const { db, state } = fakeDb();
    const res = await handleKb(post({ filename: 'notes.txt', content: 'Plain text notes.' }), { db, embedMany: async () => Promise.reject(new Error('429')) });
    const j = (await res.json()) as { embedded: boolean; warning: string };
    expect(j.embedded).toBe(false);
    expect(state.chunks[0]!.embedding).toBeNull();
  });

  it('deletes a document and its stored file', async () => {
    const { db, state } = fakeDb();
    const res = await handleKb(new Request('http://x/api/kb?id=00000000-0000-0000-0000-000000000001', { method: 'DELETE', headers: { authorization: 'Bearer vendor' } }), { db, embedMany });
    expect(res.status).toBe(200);
    expect(state.removed).toContain('x/doc.md');
  });

  it('derives a title from the first heading or the file name', () => {
    expect(titleFrom('a.md', 'intro\n## Billing FAQ\n')).toBe('Billing FAQ');
    expect(titleFrom('api_rate-limits.txt', 'no heading')).toBe('api rate limits');
  });
});
