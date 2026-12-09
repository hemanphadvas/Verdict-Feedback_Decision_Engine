import type { ScoreRequestBody, ScoreResponse } from '../../shared/api-types';

export const UNAVAILABLE = 'Live scoring unavailable right now';

async function postJson(url: string, body: unknown, token?: string): Promise<ScoreResponse> {
  let res: Response;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify(body),
    });
  } catch {
    return { ok: false, code: 'upstream_error', message: 'Network error: the scoring service could not be reached.' };
  }
  const type = res.headers.get('content-type') || '';
  if (!type.includes('application/json')) {
    return { ok: false, code: 'not_configured', message: `The scoring service is not deployed here (HTTP ${res.status}).` };
  }
  try {
    return (await res.json()) as ScoreResponse;
  } catch {
    return { ok: false, code: 'upstream_error', message: 'The scoring service returned an unreadable response.' };
  }
}

export function scoreRequest(body: ScoreRequestBody): Promise<ScoreResponse> {
  return postJson('/api/score', body);
}

export function createLiveRequest(body: Omit<ScoreRequestBody, 'customer_id' | 'tier'>, token: string) {
  return postJson('/api/requests', body, token);
}

export interface PublicConfig {
  live: boolean;
  supabaseUrl: string | null;
  supabaseAnonKey: string | null;
  scoringEnabled: boolean;
}

export async function fetchConfig(): Promise<PublicConfig> {
  const res = await fetch('/api/config');
  const type = res.headers.get('content-type') || '';
  if (!res.ok || !type.includes('application/json')) throw new Error(`Config endpoint unavailable (HTTP ${res.status})`);
  return (await res.json()) as PublicConfig;
}
