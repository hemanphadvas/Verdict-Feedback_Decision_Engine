// Tiny PostgREST / GoTrue client for the serverless functions. Uses the
// service-role key, so it must only ever run inside web/api/.
import { supabaseAnonKey, supabaseServiceKey, supabaseUrl } from './env.js';

export interface AuthUser {
  id: string;
  email: string | null;
}

export class SupabaseAdmin {
  constructor(
    readonly url: string,
    private serviceKey: string,
    private anonKey: string | null,
    private fetchImpl: typeof fetch = fetch,
  ) {}

  private h(extra: Record<string, string> = {}) {
    return { apikey: this.serviceKey, Authorization: `Bearer ${this.serviceKey}`, 'Content-Type': 'application/json', ...extra };
  }

  /** Verifies a user's access token with Supabase Auth. Returns null if invalid or expired. */
  async getUser(jwt: string): Promise<AuthUser | null> {
    if (!jwt || jwt.length > 4096) return null;
    const res = await this.fetchImpl(`${this.url}/auth/v1/user`, { headers: { apikey: this.anonKey ?? this.serviceKey, Authorization: `Bearer ${jwt}` } });
    if (!res.ok) return null;
    const u = (await res.json()) as { id?: string; email?: string };
    return u.id ? { id: u.id, email: u.email ? u.email.toLowerCase() : null } : null;
  }

  async select<T>(table: string, query: string): Promise<T[]> {
    const res = await this.fetchImpl(`${this.url}/rest/v1/${table}?${query}`, { headers: this.h() });
    if (!res.ok) throw new Error(`select ${table} failed (HTTP ${res.status})`);
    return (await res.json()) as T[];
  }

  async insert<T>(table: string, row: Record<string, unknown> | Record<string, unknown>[]): Promise<T[]> {
    const res = await this.fetchImpl(`${this.url}/rest/v1/${table}`, { method: 'POST', headers: this.h({ Prefer: 'return=representation' }), body: JSON.stringify(row) });
    if (!res.ok) throw new Error(`insert ${table} failed (HTTP ${res.status}): ${(await res.text()).slice(0, 200)}`);
    return (await res.json()) as T[];
  }

  async update<T>(table: string, filter: string, patch: Record<string, unknown>): Promise<T[]> {
    const res = await this.fetchImpl(`${this.url}/rest/v1/${table}?${filter}`, { method: 'PATCH', headers: this.h({ Prefer: 'return=representation' }), body: JSON.stringify(patch) });
    if (!res.ok) throw new Error(`update ${table} failed (HTTP ${res.status})`);
    return (await res.json()) as T[];
  }

  async remove(table: string, filter: string): Promise<void> {
    const res = await this.fetchImpl(`${this.url}/rest/v1/${table}?${filter}`, { method: 'DELETE', headers: this.h() });
    if (!res.ok) throw new Error(`delete ${table} failed (HTTP ${res.status})`);
  }

  async rpc<T>(fn: string, args: Record<string, unknown>): Promise<T> {
    const res = await this.fetchImpl(`${this.url}/rest/v1/rpc/${fn}`, { method: 'POST', headers: this.h(), body: JSON.stringify(args) });
    if (!res.ok) throw new Error(`rpc ${fn} failed (HTTP ${res.status})`);
    return (await res.json()) as T;
  }

  async storageUpload(bucket: string, path: string, body: string, contentType: string): Promise<void> {
    const res = await this.fetchImpl(`${this.url}/storage/v1/object/${bucket}/${path.split('/').map(encodeURIComponent).join('/')}`, {
      method: 'POST',
      headers: { apikey: this.serviceKey, Authorization: `Bearer ${this.serviceKey}`, 'Content-Type': contentType, 'x-upsert': 'false' },
      body,
    });
    if (!res.ok) throw new Error(`storage upload failed (HTTP ${res.status})`);
  }

  async storageRemove(bucket: string, path: string): Promise<void> {
    await this.fetchImpl(`${this.url}/storage/v1/object/${bucket}`, {
      method: 'DELETE',
      headers: this.h(),
      body: JSON.stringify({ prefixes: [path] }),
    });
  }
}

export function supabaseAdmin(): SupabaseAdmin | null {
  const url = supabaseUrl();
  const key = supabaseServiceKey();
  return url && key ? new SupabaseAdmin(url, key, supabaseAnonKey()) : null;
}

export function bearer(req: Request): string | null {
  const h = req.headers.get('authorization') || '';
  const m = h.match(/^Bearer\s+(.+)$/i);
  return m ? m[1]!.trim() : null;
}

/** Parses a pgvector value as PostgREST returns it ("[0.1,0.2,...]"). */
export function parseVector(v: unknown): number[] | null {
  if (Array.isArray(v)) return v as number[];
  if (typeof v !== 'string' || !v.startsWith('[')) return null;
  try {
    return JSON.parse(v) as number[];
  } catch {
    return null;
  }
}
