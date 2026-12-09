import { dailyScoringCap, geminiKeys, PER_IP_PER_HOUR, scoringEnabled } from './_lib/env.js';
import { seedKbIndex } from './_lib/engine.js';
import { embed, embedMany, generate } from './_lib/gemini.js';
import { supabaseQuotaStore } from './_lib/quota.js';
import { handleScore } from './_lib/score-handler.js';

export async function POST(request: Request): Promise<Response> {
  return handleScore(request, {
    enabled: scoringEnabled,
    dailyCap: dailyScoringCap,
    perSubjectPerHour: PER_IP_PER_HOUR,
    quota: supabaseQuotaStore(),
    engine: geminiKeys().length ? { embed: (t) => embed(t), generate: (p, s) => generate(p, s), kbIndex: () => seedKbIndex((t) => embedMany(t)) } : null,
  });
}

export async function GET(): Promise<Response> {
  return new Response(JSON.stringify({ ok: false, code: 'method_not_allowed', message: 'Use POST.' }), { status: 405, headers: { 'Content-Type': 'application/json', Allow: 'POST' } });
}
