import type { ScoreErrorCode, ScoreFailure } from '../../shared/api-types.js';

export function json(body: unknown, status = 200, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...extra },
  });
}

const STATUS: Record<ScoreErrorCode, number> = {
  disabled: 503,
  not_configured: 503,
  upstream_error: 502,
  rate_limited: 429,
  daily_cap: 429,
  bad_request: 400,
  unauthorized: 401,
  forbidden: 403,
  method_not_allowed: 405,
};

export function fail(code: ScoreErrorCode, message: string): Response {
  const body: ScoreFailure = { ok: false, code, message };
  return json(body, STATUS[code], code === 'rate_limited' ? { 'Retry-After': '3600' } : {});
}

/** Reads a JSON body with a hard size cap. Returns null on anything malformed. */
export async function readJson(req: Request, maxBytes = 8192): Promise<Record<string, unknown> | null> {
  try {
    const text = await req.text();
    if (text.length > maxBytes) return null;
    const v = JSON.parse(text);
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

export function clientIp(req: Request): string {
  const h = req.headers;
  const fwd = h.get('x-vercel-forwarded-for') || h.get('x-forwarded-for') || '';
  const first = fwd.split(',')[0]?.trim();
  return first || h.get('x-real-ip') || 'unknown';
}

export async function sha256Hex(s: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}
