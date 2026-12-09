import { dailyScoringCap, geminiKeys, PER_USER_PER_HOUR, scoringEnabled } from './_lib/env.js';
import { embed, embedMany, generate } from './_lib/gemini.js';
import { liveKbIndex } from './_lib/live-kb.js';
import { supabaseQuotaStore } from './_lib/quota.js';
import { handleCreateRequest } from './_lib/requests-handler.js';
import { supabaseAdmin } from './_lib/supabase-rest.js';

export async function POST(request: Request): Promise<Response> {
  const db = supabaseAdmin();
  return handleCreateRequest(request, {
    enabled: scoringEnabled,
    dailyCap: dailyScoringCap,
    perUserPerHour: PER_USER_PER_HOUR,
    db,
    quota: supabaseQuotaStore(),
    engine:
      db && geminiKeys().length
        ? { embed: (t) => embed(t), generate: (p, s) => generate(p, s), kbIndex: () => liveKbIndex(db, (t) => embedMany(t)) }
        : null,
  });
}
