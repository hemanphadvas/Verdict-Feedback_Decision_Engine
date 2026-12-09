// Gemini REST client: temperature 0, GEMINI_API_KEY / _2 / _3 rotation, and
// retry with backoff on HTTP 429 (as providers/gemini.py + providers/_common.py).
import { EMBED_DIMENSIONS, EMBED_MODEL, GENERATE_MODEL } from '../../shared/engine.js';
import { geminiKeys } from './env.js';

const BASE = 'https://generativelanguage.googleapis.com/v1beta';
const MAX_429_RETRIES = 3;

export class GeminiError extends Error {
  constructor(message: string, readonly status?: number) {
    super(message);
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function call(path: string, body: unknown, fetchImpl: typeof fetch = fetch): Promise<unknown> {
  const keys = geminiKeys();
  if (!keys.length) throw new GeminiError('No Gemini API key configured', 0);
  const errors: string[] = [];
  for (let k = 0; k < keys.length; k++) {
    for (let attempt = 0; attempt < MAX_429_RETRIES; attempt++) {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 20000);
      let res: Response;
      try {
        res = await fetchImpl(`${BASE}/${path}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': keys[k]! },
          body: JSON.stringify(body),
          signal: ctrl.signal,
        });
      } catch (e) {
        clearTimeout(timer);
        errors.push(`key${k + 1}: network ${(e as Error).name}`);
        break; // next key
      }
      clearTimeout(timer);
      if (res.status === 429) {
        errors.push(`key${k + 1}: 429`);
        if (attempt < MAX_429_RETRIES - 1) await sleep(1000 * 2 ** attempt);
        continue;
      }
      if (!res.ok) {
        errors.push(`key${k + 1}: HTTP ${res.status}`);
        break; // auth / quota / server error on this key: try the next key
      }
      return res.json();
    }
  }
  // Never include key material in errors.
  throw new GeminiError(`All Gemini keys failed (${errors.join(', ')})`);
}

export async function generate(prompt: string, systemInstruction: string, fetchImpl?: typeof fetch): Promise<string> {
  const data = (await call(
    `models/${GENERATE_MODEL}:generateContent`,
    {
      systemInstruction: { parts: [{ text: systemInstruction }] },
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0 },
    },
    fetchImpl,
  )) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
  const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? '';
  if (!text) throw new GeminiError('Empty response from the model');
  return text;
}

export async function embedMany(texts: string[], fetchImpl?: typeof fetch): Promise<number[][]> {
  const data = (await call(
    `models/${EMBED_MODEL}:batchEmbedContents`,
    {
      requests: texts.map((t) => ({ model: `models/${EMBED_MODEL}`, content: { parts: [{ text: t }] }, outputDimensionality: EMBED_DIMENSIONS })),
    },
    fetchImpl,
  )) as { embeddings?: { values?: number[] }[] };
  const out = data.embeddings?.map((e) => e.values ?? []) ?? [];
  if (out.length !== texts.length || out.some((v) => v.length !== EMBED_DIMENSIONS)) throw new GeminiError('Unexpected embedding response shape');
  return out;
}

export async function embed(text: string, fetchImpl?: typeof fetch): Promise<number[]> {
  return (await embedMany([text], fetchImpl))[0]!;
}
