import { geminiKeys } from './_lib/env.js';
import { embedMany } from './_lib/gemini.js';
import { handleKb } from './_lib/kb-handler.js';
import { supabaseAdmin } from './_lib/supabase-rest.js';

const deps = () => ({ db: supabaseAdmin(), embedMany: geminiKeys().length ? (t: string[]) => embedMany(t) : null });

export async function POST(request: Request): Promise<Response> {
  return handleKb(request, deps());
}

export async function DELETE(request: Request): Promise<Response> {
  return handleKb(request, deps());
}
