// Server-side configuration. Read lazily so tests can set process.env per case.
// Secrets (GEMINI keys, SUPABASE_SERVICE_ROLE_KEY) are only ever read here, in web/api/.

export function geminiKeys(): string[] {
  return [process.env.GEMINI_API_KEY, process.env.GEMINI_API_KEY_2, process.env.GEMINI_API_KEY_3].filter((k): k is string => !!k && k.trim() !== '');
}

/** Kill switch. Scoring runs unless SCORING_ENABLED is set to false / 0 / off / no. */
export function scoringEnabled(): boolean {
  const v = (process.env.SCORING_ENABLED ?? '').trim().toLowerCase();
  return !['false', '0', 'off', 'no', 'disabled'].includes(v);
}

export function dailyScoringCap(): number {
  const n = Number.parseInt(process.env.DAILY_SCORING_CAP ?? '', 10);
  return Number.isFinite(n) && n >= 0 ? n : 100;
}

export const PER_IP_PER_HOUR = 5;
export const PER_USER_PER_HOUR = 20;

export function supabaseUrl(): string | null {
  const u = process.env.SUPABASE_URL?.trim();
  return u ? u.replace(/\/+$/, '') : null;
}
export function supabaseAnonKey(): string | null {
  return process.env.SUPABASE_ANON_KEY?.trim() || null;
}
export function supabaseServiceKey(): string | null {
  return process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || null;
}
