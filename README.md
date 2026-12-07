# Skcript Reasoning Layer

A CLI that triages support/feature/sales/security requests: checks each one
against a knowledge base first, scores the rest for value/effort/risk, and
routes them to an owning team. **All data here is synthetic.** This layer
only ranks and routes — an admin makes every final decision, never the agent.

## How it works

1. **KB check** — each request's text is embedded and compared by cosine
   similarity against every article in `kb/`. If the best match clears
   `config.KB_SIMILARITY_THRESHOLD`, the request is flagged as covered and
   scoring is skipped for it.
2. **Scoring** — everything else is scored by an LLM against the rubric in
   `criteria.md`: `value` (1–10), `effort` (1–10), `risk_score` (1–10,
   security/compliance/legal urgency), and routed to one `owner` (`UI`,
   `backend`, `sales`, `security`), with a short `reasoning` string.
3. **Ranking** — non-KB requests are ranked by `value - 0.5 * effort`,
   highest first.
4. **Output** — three files written to `out/`:
   - `digest.md` — every request, ranked, with its owner and scores.
   - `alerts.md` — only requests with `risk_score >= 9`, full reasoning.
   - `failures.md` — requests where the agent's rank disagrees with the
     reference rank in `labels.json` by `>= RANK_DISAGREEMENT_THRESHOLD`.

Data flows one direction only: `data/` + `kb/` + `criteria.md` →
LLM calls → `out/*.md`. Nothing loops back or writes to the inputs.

## Provider abstraction

`config.PROVIDER` picks the backend (`gemini` | `groq` | `openrouter` |
`cloudflare` | `deepseek`) — one setting, swap and rerun, no other code
changes. Each `providers/<name>.py` exposes `generate(prompt) -> str` and
`embed(text) -> list[float]`.

Groq, Cloudflare, and DeepSeek have no usable free-tier embeddings
endpoint, so their `embed()` calls Gemini's instead (see the comment in
each file). OpenRouter calls its own `/embeddings` endpoint directly.

`main.py` calls `providers.generate()` / `providers.embed()`, which try the
configured provider first, then fall back through the rest in order
(`gemini -> groq -> openrouter -> cloudflare -> deepseek`, starting at
whichever is configured) if one errors out.

All calls sleep 1 second before firing and retry with backoff on HTTP 429
(`providers/_common.py`). All API keys are read from environment
variables — none are hardcoded anywhere in this repo.

## Setup

```bash
pip install -r requirements.txt
cp .env.example .env   # fill in at least one provider's key
export PROVIDER=gemini
export GEMINI_API_KEY=your-key-here
python main.py
```

Get free-tier keys at: Google AI Studio (Gemini), console.groq.com (Groq),
openrouter.ai (OpenRouter), the Cloudflare dashboard (Workers AI), and
platform.deepseek.com (DeepSeek).

Generation is called with temperature 0 on every provider, so a cache hit
and a fresh API call are expected to agree.

## Cache

Every embedding and score result is cached in the committed `cache.json`,
keyed by request/item id plus a hash of `criteria.md` and the model name
in use. A normal `python main.py` reads the cache and makes **no API
calls at all** — this is how `sample-output/` can be reproduced without a
key. Run `python main.py --fresh` to ignore the cache, call the API for
everything, and overwrite `cache.json` with the new results (e.g. after
editing `criteria.md`, switching models, or changing the request data).

## Project structure

```
main.py              CLI entry point
config.py             PROVIDER setting + env-var-backed API key placeholders
cache_store.py         JSON cache keyed by request/item id + criteria.md hash + model name
cache.json              committed cache; lets main.py run with no API key
providers/
  gemini.py           default provider; also the embeddings fallback for the rest
  groq.py             1st fallback
  openrouter.py       2nd fallback
  cloudflare.py       3rd fallback
  deepseek.py         4th fallback
  _common.py          shared rate-limit + 429-retry HTTP helper
criteria.md            value/effort/risk scoring rubric + owner routing rules
labels.json            reference rank/value/effort/owner for 24 of the 30 requests (drafted with an AI coding assistant, pending review by the project owner)
data/
  requests.json        30 synthetic requests
  customers.json        15 synthetic customers, tier 1 (largest) - 10 (smallest) by revenue
kb/                     6 synthetic knowledge-base articles
out/                    digest.md, alerts.md, failures.md (generated)
```

## Test data notes

- `req_001`–`req_006` are written to closely match an existing KB article,
  to test the KB-coverage check. Only `req_003` and `req_006` actually
  clear the KB similarity threshold and are auto-resolved (KB-covered) in
  the committed cached run; all six are excluded from `labels.json`'s
  reference ranking regardless.
- `req_007`–`req_030` (24 requests) have a reference rank in `labels.json`
  (drafted with an AI coding assistant, pending review by the project
  owner) for comparison in `failures.md`.
- `req_025`, `req_027`, `req_028`, `req_030` are written as plausible
  risk_score 9–10 candidates (active vulnerability report, overdue GDPR
  deletion, IDOR, stolen credentials) to exercise `alerts.md`.

## Sample output

A committed snapshot of one run against the synthetic data in `data/`,
`kb/`, and `labels.json` above — not real customer or request data:

- [sample-output/digest.md](sample-output/digest.md)
- [sample-output/alerts.md](sample-output/alerts.md)
- [sample-output/failures.md](sample-output/failures.md)

## Technical report

A full write-up of the architecture, scoring/ranking logic, caching design,
and an evaluation of the agent's ranking against `labels.json`:
[docs/verdict-technical-report.pdf](docs/verdict-technical-report.pdf)
([source](docs/verdict-technical-report.md)).
