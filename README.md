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

## Web app

`web/` is a Vite + React + TypeScript app deployed on Vercel (Root Directory
`web`; `web/vercel.json` sets the build command and `dist` output). Its
serverless functions live in `web/api/` (TypeScript only, so Vercel never
detects Python). The Python CLI above is unchanged.

**What is live**

- **Live demo (no sign-in, the main experience).** Customer portal and vendor
  console side by side; on phones they become two tabs. Seed content is the 30
  synthetic requests and 15 synthetic customers from the committed engine run
  (`web/data/results.json`, written by `export_web_data.py`). Anything the
  visitor adds or changes is stored in their browser only ("Reset demo" clears it).
- **Live scoring of new requests** via `POST /api/score`: KB check
  (gemini-embedding-001, 768 dims, cosine, threshold 0.82) and then scoring with
  the same prompt and `criteria.md` as `main.py` (gemini-3.5-flash-lite,
  temperature 0, 3 attempts, key rotation, 429 backoff). Limits are stored in
  Supabase: 5 per IP per hour, `DAILY_SCORING_CAP` per UTC day (default 100), and
  the `SCORING_ENABLED` kill switch. When scoring is off, limited or not
  configured, the UI says "Live scoring unavailable right now" and the request
  stays unscored; no score is ever estimated.
- **Live workspace (invite-only beta).** Google sign-in through Supabase Auth,
  shared database with Row Level Security (customers see only their own rows,
  allowlisted vendors see everything and change status and tier), realtime
  updates with a 10-second polling fallback, and KB upload (.md/.txt) for
  vendors. Setup: [supabase/README.md](supabase/README.md).

**What is not live**

- Inbox and Skills are labelled "Next release" and do nothing.
- Layer 2 is a concept page ("Designed, not built").
- PDF upload is not supported.
- The reference ranking on the Evaluation page is AI-drafted and pending owner review.
- The 768-dim threshold check in [docs/kb-threshold-768.md](docs/kb-threshold-768.md)
  was computed offline from the cached 3072-dim vectors, not from the live API.

**Run it locally**

```bash
cd web
npm install
npm run dev          # Demo works without any keys; /api/* needs `vercel dev`
npm test             # unit tests (sort-key parity, validation, limits, handlers)
npm run test:db      # + RLS and quota tests against a local Postgres with pgvector
npm run build
```

**Environment variables (Vercel):** `SUPABASE_URL`, `SUPABASE_ANON_KEY`,
`SUPABASE_SERVICE_ROLE_KEY` (used only inside `web/api/`), `GEMINI_API_KEY`,
`GEMINI_API_KEY_2`, `GEMINI_API_KEY_3`, `SCORING_ENABLED`, `DAILY_SCORING_CAP`.

Screenshots: [docs/screenshots/](docs/screenshots/) (see the technical report below).

## Technical report

**[Technical report v2 (PDF)](docs/verdict-technical-report.pdf)** ([Markdown source](docs/verdict-technical-report.md)):
what Verdict is, a walkthrough of every screen with annotated screenshots, the system
architecture, the request lifecycle with the exact limits from the code, the scoring
engine and ranking rule, the data model and row-level-security rules, the evaluation
with its caveats, and the roadmap. It labels what is built, what is **planned, not in
the live app** (Gmail inbox agent, versioned KB skills) and what is **design, not
implemented** (Layer 2).

![Split view: customer portal and vendor console side by side](docs/screenshots/annotated/split-home.png)

![The animated pipeline: Received, KB check, Scoring, Ranked](docs/screenshots/annotated/pipeline-mid.png)

![Why this rank: value, effort, risk and the exact rule applied](docs/screenshots/annotated/detail-panel.png)

*Screenshots show seed data in Demo mode. The pipeline screenshot replays the recorded
engine output for seed request `req_028` because no model key was available when it was
taken; see the report for details. Raw and annotated versions: [docs/screenshots/](docs/screenshots/).
Diagrams (with sources): [docs/diagrams/](docs/diagrams/).*
