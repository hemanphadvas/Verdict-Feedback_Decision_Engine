# Verdict Feedback Decision Engine — Technical Report

*Repository: `hemanphadvas/Verdict-Feedback_Decision_Engine` (in-code name: "Skcript Reasoning Layer"). All data referenced in this report is synthetic.*

## 1. Problem and scope

Support, bug, feature, sales, and security requests come in as unstructured text with no consistent signal for how urgent or valuable each one is. Someone still has to read every request, decide whether it's already answered by existing documentation, estimate how much it's worth doing, and route it to the right team — and under volume, that triage is where things get dropped or mis-prioritized.

This project is a CLI tool that does the first pass of that triage automatically: it checks each request against a knowledge base, scores the rest against a written rubric for value, effort, and risk, routes each one to an owning team, and produces a ranked list plus a risk-alert list for an admin to review.

It is scoped deliberately narrowly:

- It only reads `data/`, `kb/`, and `criteria.md`, and only writes to `out/`. Nothing it produces is written back into its own inputs.
- It never takes action on a request — it does not reply to a customer, close a ticket, change a price, or revoke a credential. It produces three Markdown files for a human to read.
- Every decision it makes (KB match, score, route, rank) is a recommendation. The code and its own output files say this explicitly: an admin makes every final decision.
- All data in `data/`, `kb/`, and `labels.json` is synthetic, generated for this project. No real customer, request, or credential data is used anywhere.

This is Layer 1 of a larger reasoning layer concept — it ranks and routes. It does not forecast the outcome of proposed work or close the loop on the actions it recommends; see Section 8.

## 2. Architecture

```
data/ + kb/ + criteria.md + labels.json  →  main.py  →  LLM calls (cached)  →  out/*.md
```

Data flows one direction only. `main.py` loads the synthetic requests, customers, and knowledge-base articles, runs each request through the KB check and (if not covered) the scoring step, ranks the results, and writes three output files. Nothing loops back.

![Architecture diagram](diagrams/architecture.png)

The four stages, detailed in Section 4:

1. **KB check** — embed the request, compare by cosine similarity against every KB article, skip scoring if the best match clears the similarity threshold.
2. **Scoring** — for everything not KB-covered, call an LLM with `criteria.md` and the request/customer details, parse a JSON object back (`value`, `effort`, `risk_score`, `owner`, `reasoning`).
3. **Ranking** — sort by a formula that puts high-risk requests first, then by `value - 0.5 * effort`.
4. **Output** — write `digest.md` (everything, ranked), `alerts.md` (risk ≥ 9 only), and `failures.md` (agent rank vs. the reference ranking in `labels.json`, where they disagree by enough to matter).

Every embedding and every score is read from, and written back to, a single committed JSON cache (`cache.json`), so the whole pipeline above can run with **zero API calls and no API key** once the cache is populated — see Section 5.

## 3. Data

Everything under `data/`, `kb/`, and `labels.json` is synthetic and marked as such in the files themselves (`"synthetic": true` on every record, and a `_synthetic: true` flag in `labels.json`). No part of it comes from a real customer, request, or incident.

**Requests — `data/requests.json`, 30 total.** Spread across five `type` values (support, bug, feature_request, billing, sales, security) and submitted across `2026-11-02` through `2026-11-24`. They're grouped by design intent:

- `req_001`–`req_006` (6 requests): written to closely resemble an existing KB article, to test the KB-coverage check.
- `req_007`–`req_024` (18 requests): a mix of UI bugs, backend bugs/features, and sales inquiries, meant to exercise ordinary value/effort scoring and owner routing.
- `req_025`–`req_030` (6 requests): all `type: "security"`, meant to exercise risk scoring and the owner-routing rule that a vulnerability still routes to `security` even when it touches the UI.

**Customers — `data/customers.json`, 15 total.** Each has a `tier` from 1 (`Contoso Ltd`, $480M annual revenue) to 10 (`Lamna Healthcare Co`, $420K annual revenue) and a corresponding `annual_revenue_usd`, strictly descending with tier. `criteria.md` instructs the LLM to let this tier pull the value score up or down (see Section 7 for what that does in practice).

**Knowledge base — `kb/*.md`, 6 articles,** one per `req_001`–`req_006` topic: `password_reset.md`, `api_rate_limits.md`, `data_export_csv.md`, `mobile_offline_sync.md`, `invoice_download.md`, `webhook_retries.md`. Each is a short synthetic support article with a factual answer (e.g. the API rate limit is 600 req/min per key; webhook retries happen at 1 min/5 min/30 min/2 hr before giving up).

**The deliberate traps, and what actually happened:**

- `req_001`–`req_006` were written to closely match a KB article, to test whether the embedding-based KB check would catch them. In the actual cached run, only **2 of the 6** cleared `KB_SIMILARITY_THRESHOLD = 0.82`: `req_003` (CSV export cap, similarity 0.825 against `data_export_csv`) and `req_006` (webhook retries, similarity 0.843 against `webhook_retries`). The other four scored below threshold and were scored normally instead of auto-resolved: `req_001` (password reset) at 0.726, `req_002` (429 rate limit errors) at 0.791, `req_005` (invoice download) at 0.777, and `req_004` (mobile offline sync) at 0.815 — close enough to the 0.82 line to be a near-miss rather than a clean pass or fail. This is a real result of running the pipeline, not a design assumption; see Section 7.
- `req_025`, `req_027`, `req_028`, `req_030` were written as plausible `risk_score` 9–10 candidates — an active pen-test finding (reflected XSS), an overdue GDPR Article 17 deletion request, an IDOR vulnerability (one tenant can read another tenant's records by guessing an ID), and a stolen laptop with cached credentials — specifically to exercise `alerts.md`. All four were in fact scored 9 or 10 by the agent and appear in `alerts.md` (see Section 6 for how the agent's own risk scoring on this set compared to the reference ranking).

**Reference ranking — `labels.json`.** A rank/value/effort/owner for the 24 requests not designed to be KB-auto-resolved (`req_007`–`req_030`), drafted during the build with an AI coding assistant and pending review by the project owner. This is referred to throughout this report, and in `failures.md`, as a **reference ranking** — a comparison point for the agent's output, not a verified target it is scored against (see Section 7).

## 4. Pipeline in detail

### 4.1 KB check

For every request, `main.py` builds a query string from `f"{subject}\n\n{description}"`, embeds it with the configured embedding model (`providers.embed()`), and computes cosine similarity against the embedding of every KB article (`kb_articles`, embedded once up front). `cosine_similarity()` (`main.py:37-43`) is a plain dot-product-over-norms implementation with a divide-by-zero guard. The request is marked "covered" if:

```
best_score >= config.KB_SIMILARITY_THRESHOLD   # 0.82
```

When covered, the matched article's id and the similarity score (rounded to 3 decimals) are recorded, `owner` is set to the literal string `"self-serve (KB)"`, `value`/`effort`/`risk_score` are all `None`, and scoring is skipped entirely for that request — no LLM call is made for it. When not covered, the (sub-threshold) similarity score is still recorded on the result for reference, and the request proceeds to scoring.

The embedding model is `config.GEMINI_EMBED_MODEL` (default `gemini-embedding-001`) for every provider except OpenRouter, which uses its own `config.OPENROUTER_EMBED_MODEL` (default `openai/text-embedding-3-small`) — because Groq, Cloudflare, and DeepSeek have no usable free-tier embeddings endpoint, so their `embed()` calls route to Gemini's instead (see `providers/*.py`).

### 4.2 Scoring

For each non-covered request, `build_scoring_prompt()` (`main.py:102-121`) concatenates the full text of `criteria.md` with a block identifying the customer (name, tier out of 10, formatted annual revenue, or `"Unknown customer"` if the request's `customer_id` doesn't resolve), the request's `type`, `subject`, and `description`, and a final instruction to respond with only the JSON object `criteria.md` describes.

`criteria.md` defines four fields the LLM must return, each with explicit scoring bands:

- **`value` (1–10)** — combines customer importance and business impact. 9–10 is a Tier 1–2 customer blocked on a core workflow (or an expansion opportunity); 1–2 is a low-impact one-off from a Tier 9–10 customer. Customer tier is explicitly instructed to "pull the score up or down within the band set by the request's actual content."
- **`effort` (1–10)** — engineering/ops cost to resolve, independent of value. 1–3 is a config change or canned response; 9–10 is a major feature or multi-team effort.
- **`risk_score` (1–10)** — security/compliance/legal urgency, independent of value and effort. 9–10 is an active exploit, confirmed PII exposure, auth bypass, or an overdue legal/compliance deadline. The rubric explicitly notes a request can have low value/effort and still be a 9–10 on risk.
- **`owner`** — exactly one of `UI`, `backend`, `sales`, `security`. If a request spans more than one area, it routes to whichever team must act first (the rubric's own example: a vulnerability found in the UI still routes to `security`, not `UI`).

`parse_llm_json()` (`main.py:124-128`) extracts the first `{...}` block from the raw response text with a regex and parses it as JSON — tolerant of a model wrapping the JSON in prose or a code fence, as long as the braces themselves are intact. `score_request()` (`main.py:135-166`) calls `providers.generate()` and retries up to **3 times** if `parse_llm_json()` raises (i.e. no valid JSON object is found in the response); if all 3 attempts fail, the original parse error is re-raised and the run stops. On success, `value`, `effort`, and `risk_score` are each clamped to the 1–10 integer range with `clamp_1_10()` regardless of what the model returned, and `owner` falls back to `"backend"` if the model returns anything outside the four allowed values.

### 4.3 Routing

Routing is not a separate step — it's the `owner` field the LLM returns as part of the same JSON object scored in 4.2, validated against the fixed set `{"UI", "backend", "sales", "security"}` and defaulted to `"backend"` if invalid.

### 4.4 Ranking

`agent_sort_key()` (`main.py:177-183`) is the full ranking logic:

```python
def agent_sort_key(r):
    if is_urgent(r):                                  # risk_score >= ALERT_RISK_THRESHOLD (9)
        return (0, -r["risk_score"], -r["value"])      # risk desc, then value desc — no effort term
    return (1, -priority_score(r["value"], r["effort"]))  # value - 0.5*effort, desc
```

In plain terms: anything with `risk_score >= 9` is ranked above every non-urgent request, regardless of its value/effort score, ordered among themselves by risk descending and then value descending (effort plays no part in the urgent ordering — the reasoning being that a risk-9+ item needs attention now, however much work it is). Everything else is ranked by `value - 0.5 * effort`, highest first. KB-covered requests are excluded from ranking entirely (`agent_rank = None`).

### 4.5 Output files

Three files, written to `out/` on every run:

- **`digest.md`** — an "Urgent (risk 9+)" table followed by the full ranked table (rank, id, subject, customer + tier, value, effort, risk, owner, KB-covered status) for all 30 requests, KB-covered ones included at the bottom with a rank of `-`.
- **`alerts.md`** — only requests with `risk_score >= config.ALERT_RISK_THRESHOLD` (9), sorted by risk descending, one full section per request with customer, scores, owner, and the LLM's own `reasoning` text, "for admin review only."
- **`failures.md`** — see Section 6.

## 5. Providers, temperature 0, and the cache

### 5.1 Provider abstraction and fallback

`config.PROVIDER` (env var, default `gemini`) selects one of five backends: `gemini`, `groq`, `openrouter`, `cloudflare`, `deepseek`. Each `providers/<name>.py` exposes `generate(prompt) -> str` and `embed(text) -> list[float]`. `providers/__init__.py` builds a fallback order starting at the configured provider and wrapping around the fixed list `[gemini, groq, openrouter, cloudflare, deepseek]`; `generate()`/`embed()` try each in turn and only raise if every one of them fails. Gemini itself will also try up to 3 keys in order (`GEMINI_API_KEY`, `GEMINI_API_KEY_2`, `GEMINI_API_KEY_3`) before being counted as failed. Every HTTP call goes through `providers/_common.py`, which sleeps `RATE_LIMIT_SLEEP_SECONDS` (1s) before each request and retries on HTTP 429 with exponential backoff, up to `MAX_RETRIES` (5) attempts.

Default models: `gemini-3.5-flash-lite` for generation, `gemini-embedding-001` for embeddings (both overridable via env var).

### 5.2 Temperature 0

Every provider's `generate()` call sets `temperature: 0` (see `providers/gemini.py:18`, and the equivalent in each other provider module). The point is determinism: with temperature 0, a fresh API call against a given prompt is expected to reproduce whatever is already sitting in the cache for that prompt, so caching doesn't silently freeze in a result that today's API would no longer give you.

### 5.3 Cache: key design and offline reproducibility

Every embedding and every score result is cached in a single committed `cache.json`, managed by `cache_store.py`. Two key formats:

```
scores:     "<request_id>:<hash of criteria.md>:<model name>"
embeddings: "<kb|req>:<item id>:<embedding model name>"
```

`criteria_hash()` is the first 12 hex characters of a SHA-256 of `criteria.md`'s full text. The point of hashing the criteria text into the score key (rather than keying only on request id) is that editing `criteria.md` — even a single word of the rubric — produces a different key for every request, so a stale score from before the edit is never silently reused; it's simply a cache miss, and running without `--fresh` would then need to call the API for that entry (or fail without a key). The same logic applies to the model name: switching `GEMINI_MODEL` or `PROVIDER` changes the key, so output never mixes scores from two different models under one cache entry.

A normal `python main.py` run reads every entry it needs from `cache.json` and, if nothing is missing, makes **zero API calls and needs no API key at all**. This was verified directly for this report: running `python main.py` in an environment with every provider-related environment variable unset reproduced `out/digest.md`, `out/alerts.md`, and `out/failures.md` **byte-for-byte identical** to the committed `sample-output/` files, with no network access. This is also how `sample-output/` itself was produced and can be reproduced by anyone cloning the repository.

`python main.py --fresh` ignores the cache entirely, calls the API for every embedding and every score, and overwrites `cache.json` with the new results — this is the only way to pick up a changed `criteria.md`, a different model, or edited request data without waiting for a natural cache miss. The committed `cache.json` currently holds 28 score entries (one per non-KB-covered request) and 36 embedding entries (6 KB articles + 30 requests).

## 6. Evaluation

`write_failures()` (`main.py:322-377`) compares the agent's own ranking against the reference ranking in `labels.json`, restricted to the 24 requests present in both (`req_007`–`req_030`; the 6 KB-covered-by-design requests are excluded from both sides regardless of whether they were actually auto-resolved). Both rankings are **re-ranked from scratch on just that 24-request common set** — the agent's `agent_rank` field (computed across all 30 requests) is not reused directly, so a request missing from one side can't skew the other's rank numbers. A disagreement is any request where `|agent_rank - hand_rank| >= config.RANK_DISAGREEMENT_THRESHOLD` (2).

**What the committed `sample-output/failures.md` actually shows, from the cached run:**

- **17 of 24** common requests (71%) disagree by 2 or more ranks. Rank deltas range from 2 up to **9** (`req_025`, the pen-test XSS report: agent rank 3, reference rank 12).
- **Owner routing matches the reference on all 24 of 24** common requests — every disagreement is about rank (driven by value/effort/risk, not by which team the request was routed to).
- Averaged over the 24 common requests: mean absolute difference is **0.96** on `value`, **0.71** on `effort`, and **0.42** on `risk_score` (all on a 1–10 scale); exact-score agreement is 7/24 on value, 10/24 on effort, and 17/24 on risk_score.
- Two requests cross the `alerts.md` threshold differently than the reference would: `req_025` (agent `risk_score` 9, reference 8) and `req_026` (agent 9, reference 7). Both are in `alerts.md` as a result; under the reference's own scores, neither would be. The other two alert-worthy requests, `req_027` and `req_028` (both scored 10 by both sides) and `req_030` (9/9), agree.
- The largest rank deltas cluster on exactly the items the reference ranking's own notes call out as judgment calls, not scoring errors: `req_025` (delta 9) and `req_028`, the IDOR report (delta 6), both score similarly to the reference on `value`/`effort` individually, but the agent's risk-first ranking rule (Section 4.4) pulls every risk ≥ 9 item to the top of the list regardless of value, while the reference ranking does not rank purely by risk tier — e.g. `req_021` (a churn-risk sales request) carries an explicit reference note that retention was "weighted higher than the raw tier would suggest," something no formula here attempts to capture.

**What this shows:** the agent's scoring and the reference ranking agree closely on the individual scores (risk_score especially: 17/24 exact matches, mean absolute difference under half a point) and agree completely on who should own each request, but the *rank ordering* disagrees often and sometimes sharply, because ranking amplifies small scoring differences and because the agent's hard-coded "risk ≥ 9 always wins" rule is a stronger prior than the reference ranking applies in practice. This is a formula correctly doing exactly what it's defined to do; whether "exactly what it's defined to do" is the right policy is a product decision for Section 7/8, not a scoring bug.

## 7. Known limitations

Stated plainly, not softened:

- **Tier inflates value by design, and it shows.** `criteria.md` explicitly instructs the LLM to let customer tier pull the value score up or down within whatever band the request's content sets. Measured on the real cached output: Pearson correlation between customer tier (1 = largest customer) and the agent's `value` score across the 28 scored requests is **-0.91** — i.e. value is almost as much a function of which customer asked as of what they asked. Concretely, the 8 requests from Tier 1–2 customers average a `value` of **8.9**; the 14 requests from Tier 6–10 customers average **3.9**. A trivial, low-effort ask from a Tier 1 account can outrank a genuinely higher-impact request from a smaller one. This is the intended behavior of the rubric, not a bug in the scoring code — but it means the `value` field measures "request content weighted heavily by account size," not impact alone, and should be read that way.
- **Scores varied between runs before the cache and temperature-0 change existed.** The provider calls were not deterministic in the version of this project before commit `9e5cbd1` ("Add deterministic scoring, offline cache, and --fresh flag") set `temperature: 0` on every provider and added `cache.json`. Before that change, two runs of `main.py` against the same data could legitimately produce different `value`/`effort`/`risk_score` numbers for the same request, since nothing constrained the model's sampling. Temperature 0 makes a fresh call *expected* to reproduce a cached one, but does not make it a formal guarantee for every provider/model combination — the project has not independently re-verified bit-for-bit output stability across repeated `--fresh` runs.
- **Synthetic data only.** Every request, customer, and KB article is generated for this project (`"synthetic": true` on every record). No part of this report, `labels.json`, or `sample-output/` reflects a real customer, request, incident, or dollar figure. Scoring behavior on real-world request text — messier, longer, less evenly distributed across risk/value bands — is untested.
- **The reference ranking is not a verified external baseline.** `labels.json`'s rank/value/effort/owner were drafted during the build with an AI coding assistant working from the same `criteria.md` rubric and the same 24 requests the agent sees, not derived from an outside source of truth (e.g. actual resolution time, actual revenue impact, actual customer outcome), and they are pending review by the project owner. Section 6's comparison tells you how closely the agent's scoring matches that draft under the same rubric — not how closely either one matches what the "correct" priority order actually was. A reviewed version of the reference ranking could plausibly land on different numbers, with correspondingly different disagreement counts against the agent.

## 8. Layer 2 roadmap (not implemented)

**Not implemented.** Nothing described in this section exists in the repository today; this is a direction for future work, not a description of current behavior. A plausible Layer 2 would take a proposed feature or fix and a success target the team itself sets (a metric and a threshold, not one this layer invents), and forecast its likely result as a range — with the main drivers behind that range and a confidence level, rather than a single number presented as fact. After launch, it would compare that forecast against the actual outcome and learn from the company's own history over time, so the forecasts themselves improve rather than staying static. Where the historical record doesn't support a forecast, it would say "not enough data" rather than guess. It would still never make or execute a build decision on its own — the admin decides, the layer only ranks, routes, and (in this future form) forecasts.

## 9. How to run

```bash
pip install -r requirements.txt
```

**Offline, no API key (reproduces `sample-output/` exactly):**

```bash
python main.py
```

This reads every embedding and score from the committed `cache.json` and makes no network calls. Confirmed for this report: running it with no provider environment variables set at all reproduces `out/digest.md`, `out/alerts.md`, and `out/failures.md` byte-for-byte identical to `sample-output/`.

**With a live key, to force fresh API calls:**

```bash
cp .env.example .env   # fill in at least one provider's key
export PROVIDER=gemini
export GEMINI_API_KEY=your-key-here
python main.py --fresh
```

`--fresh` ignores `cache.json`, calls the API for every embedding and score, and overwrites `cache.json` with the new results. Use it after editing `criteria.md`, switching `PROVIDER`/model, or changing `data/requests.json` or `data/customers.json`. Free-tier keys: Google AI Studio (Gemini), console.groq.com (Groq), openrouter.ai (OpenRouter), the Cloudflare dashboard (Workers AI), platform.deepseek.com (DeepSeek).

Output lands in `out/digest.md`, `out/alerts.md`, `out/failures.md` either way.
