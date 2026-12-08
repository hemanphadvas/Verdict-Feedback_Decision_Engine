import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { agentSortKey, compareSortKeys, rankRequests } from '../shared/engine';

// The committed export of the Python engine's cached run (python export_web_data.py).
const results = JSON.parse(readFileSync(join(__dirname, '..', 'data', 'results.json'), 'utf8')) as {
  requests: { id: string; kb_covered: boolean; value: number | null; effort: number | null; risk_score: number | null; agent_rank: number | null }[];
};
// Python ranks in requests.json order; its sort is stable.
const requestsOrder = (JSON.parse(readFileSync(join(__dirname, '..', '..', 'data', 'requests.json'), 'utf8')) as { id: string }[]).map((r) => r.id);

describe('agent_sort_key port', () => {
  it('reproduces every committed seed rank exactly', () => {
    const byId = new Map(results.requests.map((r) => [r.id, r]));
    const items = requestsOrder.map((id, seq) => {
      const r = byId.get(id)!;
      return { id, seq, rankable: !r.kb_covered, value: r.value, effort: r.effort, risk_score: r.risk_score };
    });
    const ranks = rankRequests(items);
    expect(ranks.size).toBe(28);
    for (const r of results.requests) {
      expect(ranks.get(r.id) ?? null, r.id).toBe(r.agent_rank);
    }
  });

  it('matches Python tuple semantics', () => {
    // urgent: (0, -risk, -value); others: (1, -(value - 0.5*effort))
    expect(agentSortKey({ value: 3, effort: 9, risk_score: 9 })).toEqual([0, -9, -3]);
    expect(agentSortKey({ value: 8, effort: 3, risk_score: 8 })).toEqual([1, -6.5]);
    // Any urgent item beats any non-urgent one, whatever its value.
    expect(compareSortKeys(agentSortKey({ value: 1, effort: 10, risk_score: 9 }), agentSortKey({ value: 10, effort: 1, risk_score: 1 }))).toBeLessThan(0);
    // Among urgent: risk desc, then value desc; effort is ignored.
    expect(compareSortKeys(agentSortKey({ value: 2, effort: 1, risk_score: 10 }), agentSortKey({ value: 9, effort: 1, risk_score: 9 }))).toBeLessThan(0);
    expect(compareSortKeys(agentSortKey({ value: 9, effort: 10, risk_score: 9 }), agentSortKey({ value: 8, effort: 1, risk_score: 9 }))).toBeLessThan(0);
  });

  it('keeps submission order on ties (stable, like Python sorted)', () => {
    const ranks = rankRequests([
      { id: 'b', seq: 1, rankable: true, value: 6, effort: 4, risk_score: 2 },
      { id: 'a', seq: 0, rankable: true, value: 6, effort: 4, risk_score: 2 },
      { id: 'kb', seq: 2, rankable: false, value: null, effort: null, risk_score: null },
    ]);
    expect(ranks.get('a')).toBe(1);
    expect(ranks.get('b')).toBe(2);
    expect(ranks.has('kb')).toBe(false);
  });
});
