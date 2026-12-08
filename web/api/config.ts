import { scoringEnabled, supabaseAnonKey, supabaseUrl } from './_lib/env.js';

// Public configuration for the browser. The anon key is designed to be public
// (Row Level Security protects the data); the service-role key never leaves web/api/.
export async function GET(): Promise<Response> {
  const url = supabaseUrl();
  const anon = supabaseAnonKey();
  return new Response(JSON.stringify({ live: !!(url && anon), supabaseUrl: url, supabaseAnonKey: anon, scoringEnabled: scoringEnabled() }), {
    status: 200,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}
