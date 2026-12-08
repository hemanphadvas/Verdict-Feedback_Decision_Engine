// Live-mode KB index: every chunk in kb_chunks (seed + uploaded documents).
// Chunks without an embedding (the seed articles after migration, or an upload
// whose embedding call failed) are embedded here with the same model and
// dimensions as the query, then stored.
import type { KbVector } from './engine.js';
import { parseVector, type SupabaseAdmin } from './supabase-rest.js';

interface ChunkRow {
  id: number;
  content: string;
  embedding: unknown;
  kb_documents: { id: string; slug: string | null; title: string; published: boolean } | null;
}

export async function liveKbIndex(db: SupabaseAdmin, embedMany: (t: string[]) => Promise<number[][]>): Promise<KbVector[]> {
  const rows = await db.select<ChunkRow>('kb_chunks', 'select=id,content,embedding,kb_documents(id,slug,title,published)&order=id');
  const live = rows.filter((r) => r.kb_documents?.published !== false);
  const missing = live.filter((r) => !parseVector(r.embedding));
  if (missing.length) {
    const vecs = await embedMany(missing.map((r) => r.content));
    await Promise.all(missing.map((r, i) => db.update('kb_chunks', `id=eq.${r.id}`, { embedding: `[${vecs[i]!.join(',')}]` })));
    missing.forEach((r, i) => (r.embedding = vecs[i]));
  }
  return live.map((r) => ({
    id: r.kb_documents?.slug ?? r.kb_documents?.id ?? String(r.id),
    title: r.kb_documents?.title ?? 'Untitled',
    embedding: parseVector(r.embedding)!,
  }));
}
