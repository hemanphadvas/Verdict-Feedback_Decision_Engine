import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CRITERIA, CUSTOMERS, KB_ARTICLES } from '../api/_lib/engine-data';
import { criteriaHash } from '../api/_lib/score-handler';
import { buildScoringPrompt, chunkText } from '../shared/engine';
import { computeRanks } from '../src/store/base';
import { SEED_AGENT_RANKS, seedRequests } from '../src/store/seed';

const ROOT = join(__dirname, '..', '..');

function python(): string | null {
  for (const bin of ['python3', 'python']) {
    try {
      execFileSync(bin, ['--version'], { stdio: 'ignore' });
      return bin;
    } catch {
      /* try next */
    }
  }
  return null;
}
const PY = python();

describe('engine parity with the Python CLI', () => {
  it('web/api criteria is a byte-for-byte copy of criteria.md', () => {
    expect(CRITERIA).toBe(readFileSync(join(ROOT, 'criteria.md'), 'utf8'));
  });

  it('KB articles and customers match kb/*.md and data/customers.json', () => {
    for (const a of KB_ARTICLES) expect(a.text).toBe(readFileSync(join(ROOT, 'kb', `${a.id}.md`), 'utf8'));
    const cust = JSON.parse(readFileSync(join(ROOT, 'data', 'customers.json'), 'utf8')) as { id: string; tier: number }[];
    expect(CUSTOMERS.map((c) => [c.id, c.tier])).toEqual(cust.map((c) => [c.id, c.tier]));
  });

  it.skipIf(!PY)('builds exactly the prompt main.build_scoring_prompt builds, for every seed request', () => {
    const script = `
import json, sys
sys.path.insert(0, ${JSON.stringify(ROOT)})
import main
reqs = main.load_json(main.DATA_DIR / "requests.json")
custs = {c["id"]: c for c in main.load_json(main.DATA_DIR / "customers.json")}
crit = (main.BASE_DIR / "criteria.md").read_text()
print(json.dumps({r["id"]: main.build_scoring_prompt(r, custs.get(r["customer_id"]), crit) for r in reqs}))
`;
    const py = JSON.parse(execFileSync(PY!, ['-I', '-c', script], { encoding: 'utf8' })) as Record<string, string>;
    const reqs = JSON.parse(readFileSync(join(ROOT, 'data', 'requests.json'), 'utf8')) as { id: string; customer_id: string; type: string; subject: string; description: string }[];
    for (const r of reqs) {
      const c = CUSTOMERS.find((x) => x.id === r.customer_id) ?? null;
      expect(buildScoringPrompt({ type: r.type, subject: r.subject, description: r.description }, c, CRITERIA), r.id).toBe(py[r.id]);
    }
  });

  it.skipIf(!PY)('criteria hash equals cache_store.criteria_hash', async () => {
    const out = execFileSync(PY!, ['-I', '-c', `import sys; sys.path.insert(0, ${JSON.stringify(ROOT)}); import cache_store; print(cache_store.criteria_hash(open(${JSON.stringify(join(ROOT, 'criteria.md'))}).read()))`], { encoding: 'utf8' }).trim();
    expect(await criteriaHash()).toBe(out);
  });

  it('the DemoStore seed ranks equal the committed engine ranks', () => {
    const ranks = computeRanks(seedRequests());
    for (const [id, rank] of Object.entries(SEED_AGENT_RANKS)) expect(ranks[id] ?? null, id).toBe(rank);
  });

  it('chunking keeps every seed article as one chunk (whole-article parity) and splits long text near 800 chars', () => {
    for (const a of KB_ARTICLES) expect(chunkText(a.text)).toHaveLength(1);
    const long = Array.from({ length: 12 }, (_, i) => `Paragraph ${i} `.padEnd(300, 'x')).join('\n\n');
    const chunks = chunkText(long);
    expect(chunks.length).toBeGreaterThan(3);
    for (const c of chunks) expect(c.length).toBeLessThanOrEqual(1000);
    expect(chunks.join('').replace(/\s/g, '').length).toBe(long.replace(/\s/g, '').length);
  });
});
