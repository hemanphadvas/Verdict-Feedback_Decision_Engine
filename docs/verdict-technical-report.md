# Verdict (Feedback Decision Engine): Technical Report, version 2

*Repository: `hemanphadvas/Verdict-Feedback_Decision_Engine`. In-code name of the Python engine: "Skcript Reasoning Layer". **All seed data in this report is synthetic.***

*Version 2 extends the original engine-only report with the web app (Vite + React + TypeScript in `web/`, serverless API in `web/api/`, Supabase, Gemini). Everything here describes what exists in the repository today. Anything that does not exist is labelled **Planned, not in the live app** or **Design, not implemented**.*

::: {.tryit}
**Try it in 60 seconds** &nbsp;·&nbsp; <https://verdict-feedback-decision-engine-ten.vercel.app>

1. Open the site and choose **Live demo**. A five-step tour starts (skippable).
2. In the customer pane open **Submit a request**, press a sample chip (urgent security issue, a question covered by a help article, or an ordinary feature request), then **Submit request**.
3. On the vendor side watch the pipeline run, open the new row to read "Why this rank", press **Planned**, and switch the left pane to **My requests** to see the customer's timeline change.

No sign-in is needed in Demo mode; the data is synthetic and stays in your browser. Section 2 explains Demo and Live modes.
:::

## 1. Summary

**What Verdict is.** Support, bug, feature, sales and security requests arrive as free text with no consistent signal of how urgent or valuable each one is. Verdict does a first pass of triage for the team that has to read them:

1. it checks whether the request is already answered by a help article (the knowledge base, "KB");
2. if not, it scores the request for **value**, **effort** and **risk** against a written rubric and routes it to one owning team (UI, backend, sales or security);
3. it ranks everything so that anything urgent (risk 9 or more) is pinned on top and the rest are ordered by `value - 0.5 x effort`;
4. it shows its working: for every request the "Why this rank" panel states the scores, the exact rule applied and the model's reasoning.

**Who it is for.** A product or support team (the "vendor") that receives feedback from many customers and wants a ranked, explained queue instead of an unsorted inbox. A person makes every decision; Verdict only ranks, routes and explains. It never replies to a customer, closes a ticket or acts on a request.

**What is live today** (in the repository, built and tested):

| Component | Status | Where |
|---|---|---|
| Python engine (CLI): KB check, scoring, ranking, committed cache, three output files | Built. `python main.py` reproduces `sample-output/` byte-for-byte with no API key | `main.py`, `cache_store.py`, `providers/`, `criteria.md` |
| Web app, **Demo mode**: split view of customer portal and vendor console, guided tour, command palette, seed data and your own changes stored in the browser | Built | `web/src/` |
| **Live scoring** of new requests, with a per-IP limit, a daily cap and a kill switch | Built (code and tests). The build environment could not reach the hosted site. On 9 Dec 2026 the project owner set the Supabase and Gemini environment variables in Vercel, redeployed production, and reports that live scoring works on the hosted site. This was reported by the owner and was not verified from the build environment. | `web/api/score.ts`, `web/api/_lib/` |
| **Live mode**: invite-only shared workspace with Google sign-in, row-level security, realtime updates, tier editing, KB upload | Built (code, migrations and tests). Not exercised against a hosted Supabase project in this report | `web/src/store/live.ts`, `web/api/requests.ts`, `web/api/kb.ts`, `supabase/migrations/` |

**What is not live:**

| Item | Status |
|---|---|
| Gmail inbox agent (shown in the UI as "Inbox, Next release") | **Planned, not in the live app** |
| Versioned KB "skills" with a diff and approval step (shown as "Skills, Next release") | **Planned, not in the live app** |
| Layer 2, "predict before you build" (forecast a feature's result against a team-set target) | **Design, not implemented** |
| PDF upload to the KB | Not supported (the upload endpoint refuses it with a clear message) |

**What the evaluation shows, in one paragraph.** On 24 synthetic requests, the engine's owner routing matches the reference on 24 of 24, its risk scores match closely, but its rank order disagrees with the reference ranking by two or more places on 17 of 24 requests. The reference ranking was drafted with an AI coding assistant and is pending review by the project owner, so this measures agreement with a draft, not accuracy. Value scores track customer tier (Pearson correlation -0.91). All data is synthetic and no real-world request text has been tested. Section 8 gives the details.

## 2. How to try it

**Live URL:** <https://verdict-feedback-decision-engine-ten.vercel.app>

> **Honesty note on this URL.** The build environment that produced this report could not reach the deployed site (outbound traffic to it is blocked), so the site itself was not opened. All screenshots were taken from a local production build of the same repository commit. On 9 Dec 2026 the project owner set the Supabase and Gemini environment variables in Vercel, redeployed production, and reports that live scoring works on the hosted site. This was reported by the owner and was not verified from the build environment. If scoring is not configured the app says so (see 3.12); the seed experience still works.

| | **Demo mode** (recommended) | **Live mode** |
|---|---|---|
| Sign-in | None | Google sign-in, invite-only |
| Data | 15 synthetic customers and 30 synthetic requests (committed engine run), plus whatever you add | Shared Supabase database; synthetic seed rows plus real submissions |
| Where your changes are stored | In your browser (`localStorage`); "Reset demo" clears them | In the shared database |
| New requests | Scored live by `/api/score` (if configured) under strict limits | Scored by `/api/requests` after the server verifies your sign-in |
| Who sees what | You see both sides (customer and vendor) | Customers see only their own requests; allow-listed vendors see everything |
| Entry | "Live demo", "Customer portal" or "Vendor console" on the start screen | Small "Sign in (invited accounts)" link; non-invited accounts get an "invite-only beta" screen |

**A 60-second path through Demo mode.** Open the site, choose **Live demo**. A five-step tour starts (skippable). In the customer pane open **Submit a request**, press a sample chip (urgent security issue, a question covered by a help article, or an ordinary feature request), then **Submit request**. On the vendor side watch the pipeline run, find the new row in the queue, open it to read "Why this rank", then press **Planned** and switch the left pane to **My requests** to see the customer's timeline change.

## 3. UI walkthrough

Every screenshot below was captured from the running app in Demo mode at a device scale factor of 2. The numbered red boxes were drawn from the live bounding boxes of the elements they mark (`web/scripts/report-screenshots.cjs`), and the unannotated originals are in `docs/screenshots/raw/`. **Screenshots show seed data unless the caption says otherwise.** Two captions concern scoring: no model key was available when they were taken, so one run **replays the recorded engine output for seed request `req_028`** (clearly stated in its caption) and another shows the genuine "scoring unavailable" state.

### 3.1 Start screen (mode picker)

**What it shows.** No marketing page: the product name, one sentence about what it does, and three ways in. **What the user does.** Picks a card. The last choice is remembered (`localStorage` key `verdict.lastChoice`, wrapped in try/catch) and shown as a "Last used" badge; "Recommended" marks the split view. **Behind it.** Routing is hash-based (`#/demo`, `#/portal`, `#/console`, `#/live`), so every view is linkable and the static host needs no rewrite rules. The sign-in link opens Live mode, which first asks `/api/config` whether Supabase is configured.

![Start screen](screenshots/annotated/entry.png)

*Figure 1. Start screen. Mode picker. No marketing page: three ways in plus a small sign-in link for invited accounts.*

1. Live demo (recommended): both sides in one split view
2. Customer portal only
3. Vendor console only
4. Sign in (invited accounts): opens Live mode
5. Command palette trigger (Ctrl/Cmd+K)

### 3.2 Live demo: the split view

**What it shows.** The customer portal on the left and the vendor console on the right, over the same store, so an action on one side is visible on the other immediately. **What the user does.** Switches persona, browses either side, submits requests, makes decisions. **Behind it.** In Demo mode a `DemoStore` holds the seed data and merges in anything saved under `localStorage` key `verdict.demo.v1`. Rankings are computed in the browser by the TypeScript port of the engine's sort key (Section 6), which is tested to reproduce all 28 seed ranks exactly. The mode badge is always visible, so it is never ambiguous whether data is synthetic and local (Demo) or shared (Live). On a phone the two panes become two tabs (3.11).

![Live demo: split view](screenshots/annotated/split-home.png)

*Figure 2. Live demo: split view. Customer portal (left) and vendor console (right) over the same seed data. Seed data shown; nothing here was scored live.*

1. Always-visible mode badge: Demo, synthetic data, stored in this browser
2. Persona switcher: 15 synthetic customers with their tier
3. Portal tabs: Home, Submit a request, My requests, Help centre
4. Vendor console navigation, including the two "Next release" items
5. Ranked triage queue with urgent (risk 9+) pinned on top

### 3.3 The animated pipeline

**What it shows.** The customer's "Submit a request" screen: type, subject, description with a live counter capped at 500 characters, and three sample chips that fill the form. **What the user does.** Fills the form (or taps a chip) and submits. **Behind it.** The browser validates (subject up to 120 characters, description 1 to 500), saves the request locally as "pending", and calls `POST /api/score`. The text is sent as data, and the server treats it as data (Section 5).

![Customer portal: submit a request](screenshots/annotated/portal-submit.png)

*Figure 3. Customer portal: submit a request. Submit form with the three sample chips. 500-character cap with live counter.*

1. Sample requests: urgent security issue, covered by a help article, ordinary feature request
2. Request type
3. Description, capped at 500 characters
4. Character counter
5. Submit

**What it shows.** The vendor side runs **Received, KB check, Scoring, Ranked**. Each stage shows the real output of the API call: the best-matching article and its similarity against the 0.82 threshold, then value, effort, risk and owner. **What the user does.** Watches (or opens the row afterwards). **Behind it.** All numbers come from the server response; the delays between stages (about 650 to 700 ms each) only pace the reveal and are zero when the operating system asks for reduced motion. If the KB check covers the request, the Scoring and Ranked stages show "skipped" and the customer is pointed to the article. A "cached result" badge appears when the server returned an earlier real result for an identical input.

![Animated pipeline (mid-run)](screenshots/annotated/pipeline-mid.png)

*Figure 4. Animated pipeline (mid-run). Pipeline card on the vendor side. REPLAY: /api/score was intercepted and answered with the recorded engine output for seed request req_028, because no model key was available when the screenshot was taken. The card shows its "cached result" badge.*

1. Pipeline card: Received, KB check, Scoring, Ranked
2. KB check: best article, similarity, threshold (0.614 < 0.82, so not covered)
3. Scoring: value, effort, risk and owner returned by the engine
4. Ranked: still placing the item in the queue
5. Marks the result as a replayed (cached) real result

**What it shows.** After the pipeline finishes, the request is slotted into the queue with a "new" marker; rows it pushed down show how far they moved (the highlight fades after a few seconds). The request is flagged **Live** so it can never be mistaken for seed data. **Behind it.** `rankRequests` re-ranks everything in the store; the urgent rule put this request at rank 2 of 29, just below `req_028`.

![Item slotted into the queue](screenshots/annotated/pipeline-ranked.png)

*Figure 5. Item slotted into the queue. After the pipeline finishes the new request appears in the queue with a "new" marker; items it displaced show how far they moved. Same replay as the previous screenshot.*

1. The new request, marked "new" and flagged Live
2. Pipeline result: rank and "pinned as urgent"
3. Rows pushed down show a ▼ delta
4. Ranked count went from 28 to 29
5. Customer side: the submitted request and its status timeline

### 3.4 Customer portal

**Home** shows counts of the customer's open, planned, shipped and answered requests and their recent activity. The **persona switcher** (Demo only) lists the 15 synthetic customers with their tier; in Live mode a customer is bound to their own account and has no switcher.

![Customer portal: home](screenshots/annotated/portal-home.png)

*Figure 6. Customer portal: home. Counts and recent activity for the selected customer (seed data).*

1. Customer and tier (synthetic)
2. Open, Planned, Shipped, Answered counts
3. Recent activity

**Help centre** lists the six synthetic KB articles with client-side search (all words must match the title or body). Article text is rendered by a small safe renderer (headings, lists, `code`, bold) that builds React elements and never uses `innerHTML`, so customer-written or uploaded text can only ever appear as text.

![Customer portal: help centre](screenshots/annotated/portal-help.png)

*Figure 7. Customer portal: help centre. The six synthetic KB articles with search. These are the same articles the KB check compares requests against.*

1. Search articles
2. An article: opens as safe-rendered text

**My requests** (shown in 3.7) lists each request with a status timeline: **Submitted, Under review, Planned, Shipped**, or **Submitted, Answered by help article** when the KB deflected it, or ending in **Declined**. Seed statuses are not invented decisions: KB-covered requests are "answered" and everything the engine ranked is "under review".

### 3.5 Vendor console

The console has a left sidebar (a scrolling chip row on a phone): Overview, Triage queue, Alerts, Customers, Knowledge base, Evaluation, Layer 2 (a concept page, **Design, not implemented**), and the two "Next release" items (**Planned, not in the live app**).

**Overview.** Five KPIs (requests, ranked, deflected by KB, urgent, live submissions), a value-versus-effort scatter drawn as hand-written SVG (red points are urgent, the accent colour marks live submissions, every point is a focusable button that opens the request) and requests by owner. All counts are computed from the requests in the store.

![Vendor console: overview](screenshots/annotated/console-overview.png)

*Figure 8. Vendor console: overview. KPIs, requests by owner and the value-vs-effort scatter (hand-rolled SVG). Seed data.*

1. KPIs: requests, ranked, deflected by KB, urgent, live submissions
2. Value vs effort; red = urgent, accent = live; points are clickable
3. Requests by owner

**Triage queue.** The ranked table. Urgent requests (risk 9 or more) are pinned in their own group above everyone else; requests that are not ranked (answered by the KB, or awaiting or missing a score) sit in a third group. Filters: search, owner, tier band, status, source. Keyboard: `j` and `k` move, `Enter` opens, `Esc` closes the panel. The table header is sticky and each row is focusable and labelled for screen readers.

![Vendor console: triage queue](screenshots/annotated/console-queue.png)

*Figure 9. Vendor console: triage queue. Ranked table with pinned urgent group, filters and keyboard navigation (j/k, Enter). Seed data.*

1. Search and filters: owner, tier, status, source
2. Urgent group (risk 9+) pinned above everything else
3. Sticky header: rank, V/E/R, priority, owner, status
4. Keyboard hints: j/k move, Enter opens

**Alerts.** Every request scored risk 9 or higher with the model's reasoning, and a reminder that Verdict never acts on an alert.

![Vendor console: alerts](screenshots/annotated/console-alerts.png)

*Figure 10. Vendor console: alerts. Requests scored risk 9 or higher with the model reasoning. Seed data.*

1. Reminder: for admin review only; Verdict never acts on an alert
2. An alert: risk, customer, owner and the model reasoning

**Customers.** Accounts with tier, revenue, request count and average value, expandable to their requests. In Demo mode the tier is read-only. In Live mode a vendor can edit it; the change applies to new requests only, and existing scores are not recomputed.

![Vendor console: customers](screenshots/annotated/console-customers.png)

*Figure 11. Vendor console: customers. Accounts, tiers and request counts. In Demo the tier is read-only; vendors can edit it in Live mode. Seed data.*

1. Tier explanation; editable only in the Live workspace
2. Customers with tier, revenue, request count and average value

**Knowledge base.** The six seed articles with source, size, chunk count and how many requests each deflected. In Live mode vendors can upload `.md` and `.txt` files (up to 200 KB) and delete documents (Section 5 describes the pipeline). PDF is refused with a message.

![Vendor console: knowledge base](screenshots/annotated/console-kb.png)

*Figure 12. Vendor console: knowledge base. The 6 synthetic seed articles. Upload and delete exist only in Live mode, for vendors.*

1. Demo shows the seed articles; upload is Live mode only
2. Documents with source, size, chunks and requests deflected

**Evaluation.** The engine's ranking against the reference ranking, computed from the committed run: counts, a slope chart from agent rank to reference rank, and the largest disagreements with the reference's own notes. A warning banner states that the reference ranking is AI-drafted and pending owner review. Section 8 recomputes these numbers independently.

![Vendor console: evaluation](screenshots/annotated/console-evaluation.png)

*Figure 13. Vendor console: evaluation. Agent ranking against the AI-drafted reference ranking, with caveats. Computed from the committed engine run.*

1. Caveat banner: the reference ranking is AI-drafted and pending owner review
2. Slope chart of agent rank to reference rank
3. Largest disagreements with reference notes

**Layer 2.** A concept page labelled "Designed, not built". It contains no functionality. See Section 9.

![Vendor console: Layer 2](screenshots/annotated/console-layer2.png)

*Figure 14. Vendor console: Layer 2. Concept page, labelled "Designed, not built".*

1. Label: designed, not built
2. Concept flow, not a working feature

### 3.6 "Why this rank" and the detail panel

**What it shows.** Opening any request (click, or `j`/`k` then `Enter`) slides in a panel. The "Why this rank" block states the rank, shows value, effort and risk as meters, and spells out the **exact rule applied** with the numbers substituted: for an urgent request the key `risk 10, value 8` under the urgent rule (risk descending, then value descending, effort not used); for everything else a line such as `10 - 0.5 x 2 = 9.0`. It also carries the honesty note that value is tier-driven. **Behind it.** The rule text comes from `rankRule()` in `web/shared/engine.ts`, the same module that does the ranking, so the explanation cannot drift from the behaviour.

![Request detail and "Why this rank"](screenshots/annotated/detail-panel.png)

*Figure 15. Request detail and "Why this rank". Side panel for the top-ranked seed request, req_028 (seed data).*

1. Request header: id, source badge, status, customer and tier
2. "Why this rank": rank, value/effort/risk meters, the exact rule applied and the tier caveat
3. The rule that placed it: urgent rule (risk desc, then value desc)
4. Honesty note: value is tier-driven (-0.91 correlation)
5. Decision actions: Planned, Shipped, Declined

**Lower half.** The model's full reasoning (shown for scored requests), the KB match with its similarity drawn against the 0.82 threshold, the customer (tier, revenue, owner, risk, model), and, for seed requests, the reference rank and scores with the AI-drafted caveat. An activity list records each status change with who made it.

![Detail panel: KB match, customer, reference ranking](screenshots/annotated/detail-kb.png)

*Figure 16. Detail panel: KB match, customer, reference ranking. Lower part of the same panel (seed data).*

1. KB match: article, similarity and the 0.82 threshold marker
2. Customer: tier, revenue, owner, risk, model
3. Reference ranking (AI-drafted, pending owner review)

### 3.7 Closing the loop

**What it shows.** The vendor marks a request **Planned**, **Shipped** or **Declined** (or **Reopen**). The customer's timeline updates at once. **Behind it.** In Demo both panes read the same in-browser store. In Live mode the change is an `UPDATE` of the `status` column only (the only column a vendor's browser is allowed to change); Supabase realtime pushes it to the customer's session, with a 10-second polling fallback when the realtime channel is not connected.

![Closing the loop](screenshots/annotated/loop-status.png)

*Figure 17. Closing the loop. Vendor marks req_019 (a seed request from Contoso Ltd) as Planned; the customer timeline on the left updated at once. Both sides read the same browser store in Demo mode.*

1. Customer side: request with its timeline now at "Planned"
2. Timeline: Submitted, Under review, Planned, Shipped
3. Vendor action that was pressed (Planned)

### 3.8 Guided tour

**What it shows.** Five coach marks: you are the customer; send a request; watch it get ranked; see why it ranks there; close the loop. **What the user does.** Next, Back, or Skip. The tour starts once on a first visit to the split view (`verdict.tourDone` in `localStorage`) and can be restarted from the Help menu or the command palette. It also responds to the arrow keys and `Esc`.

![Guided tour](screenshots/annotated/tour.png)

*Figure 18. Guided tour. First visit to the split view starts a 5-step tour. It is skippable and restartable from the Help menu or the command palette.*

1. Coach mark: step title, text, Skip tour / Back / Next
2. Progress: 5 steps
3. Spotlight on the element being explained

### 3.9 Command palette

**What it shows.** `Ctrl/Cmd+K` opens a palette to jump to a request (by subject or id), switch view, toggle the theme, restart the tour or reset the demo. Up and Down move, `Enter` selects, `Esc` closes.

![Command palette](screenshots/annotated/command-palette.png)

*Figure 19. Command palette. Ctrl/Cmd+K: jump to a request, switch view, restart the tour, toggle theme, reset the demo.*

1. Type to filter requests, views and actions
2. Selected result; Enter opens it
3. Keyboard hints

### 3.10 Inbox and Skills: "Next release" placeholders

![Vendor console: Inbox placeholder](screenshots/annotated/console-inbox.png)

*Figure 20. Vendor console: Inbox placeholder. "Next release" placeholder. Not functional; nothing sends or receives messages.*

1. Next release badge in the sidebar
2. Description of what is planned

**What they show.** Two sidebar items carry a "Next release" badge and open a short description of what is coming. **They are not functional**: nothing sends or receives email, and no skill can be created. They correspond to the **Planned, not in the live app** items in Section 10.

![Vendor console: Skills placeholder](screenshots/annotated/console-skills.png)

*Figure 21. Vendor console: Skills placeholder. "Next release" placeholder. Not functional.*

1. Next release badge in the sidebar
2. Description of what is planned

### 3.11 Mobile (390 px)

![Mobile: customer tab](screenshots/annotated/mobile-customer.png)

*Figure 22. Mobile: customer tab. At 390 px the split view becomes two tabs. Seed data.*

1. Tab toggle: Customer / Vendor
2. Persona switcher
3. Mode badge (the text is hidden on narrow screens; it stays available as a tooltip and to screen readers)

![Mobile: vendor tab](screenshots/annotated/mobile-vendor.png)

*Figure 23. Mobile: vendor tab. Console navigation becomes a scrolling chip row; the queue keeps rank, request, V/E/R and drops secondary columns.*

1. Console sections as a scrolling row
2. Filters in two columns
3. Urgent group still pinned

At 390 px the split view becomes two tabs (Customer / Vendor) and the console navigation becomes a scrolling chip row; the queue keeps rank, request and the V/E/R scores and drops secondary columns; filters sit in two columns; the detail panel is full width. The page has no horizontal scroll (measured: the document is 390 px wide at a 390 px viewport).

![Mobile: detail panel](screenshots/annotated/mobile-detail.png)

*Figure 24. Mobile: detail panel. Detail panel full width on mobile (seed data).*

1. Header
2. "Why this rank"
3. Decision actions

### 3.12 When scoring is unavailable

If scoring is switched off, limited, or not configured, the pipeline says **"Live scoring unavailable right now"**, marks the request as unscored, and shows the same message to the customer. No score is estimated or invented anywhere in the code: a request without a model result has no value, effort, risk or rank. The rest of the seed experience keeps working.

![Scoring unavailable](screenshots/annotated/scoring-unavailable.png)

*Figure 25. Scoring unavailable. NOT intercepted: this local preview serves only static files, so /api/score does not exist and the app shows its real failure state. The request is kept unscored and no score is estimated. The deployed site shows the same state when scoring is off, limited or not configured.*

1. "Live scoring unavailable right now": no score is shown or estimated
2. KB check stage marked failed; later stages stay waiting
3. Customer side: request saved, unscored, with the same message

## 4. System architecture

![System architecture](diagrams/a-system-architecture.png)

*Figure 26. System architecture. Solid grey: browser to function calls. Dashed teal: the Live-mode browser reads Supabase directly under row-level security. Blue: the functions' calls with the service-role key.*

| Layer | What it is | Notes |
|---|---|---|
| **Browser** | React 18 + TypeScript single-page app | `DemoStore` (seed data + `localStorage`) or `LiveStore` (`supabase-js`). Only dependencies: `react`, `react-dom`, `@supabase/supabase-js`, `lucide-react` |
| **Vercel, static** | `web/dist/` built by `npm run build`; `web/public/privacy.html` served at `/privacy.html` | `web/vercel.json` sets the build command and output directory; Root Directory is `web` |
| **Vercel, functions** | TypeScript functions in `web/api/` (`maxDuration` 30 s) | `config` returns the public Supabase URL and anon key; `score` scores a Demo request; `requests` verifies the JWT, saves and scores a Live request; `kb` handles vendor KB upload and delete |
| **Supabase** | Postgres with Row Level Security, Auth (Google), Storage, Realtime, `pgvector` | Nine tables (Section 7); private bucket `kb-uploads` |
| **Gemini** | `gemini-embedding-001` at 768 dimensions; `gemini-3.5-flash-lite` at temperature 0 | The Python engine defaults to the same model names |

**Key points.**

* The **service-role key and Gemini keys exist only in `web/api/`**. The browser receives the Supabase URL and the anon key (which is designed to be public because Row Level Security protects the data) through `/api/config`; neither is hard-coded in the bundle.
* **Key rotation.** Up to three Gemini keys (`GEMINI_API_KEY`, `GEMINI_API_KEY_2`, `GEMINI_API_KEY_3`) are tried in order. For each key a call is retried up to three times on HTTP 429 with 1 s and 2 s back-off; any other error, or a 20-second timeout, moves on to the next key. Error messages never include key material.
* **One engine module, two runtimes.** `web/shared/engine.ts` (sort key, prompt builder, output validation, cosine, chunking) is imported by both the browser and the functions, so the explanation shown to the user and the server's behaviour share code.
* **Two Vercel projects.** The pull-request checks show a second Vercel project that builds from the repository root. The root `vercel.json` and `.vercelignore` therefore stay in place; they force a static build so Vercel does not auto-detect the Python files at the root.

## 5. Request lifecycle

![Request lifecycle for a Demo request (`/api/score`)](diagrams/b-request-lifecycle.png)

*Figure 27. Request lifecycle for a Demo request (`/api/score`). In Live mode `/api/requests` inserts the row first, writes the result after scoring, and Supabase realtime pushes the change to the vendor console.*

### 5.1 Step by step (Demo: `POST /api/score`)

1. **Submit.** The browser validates the form and posts `{ subject, text, type, customer_id }`. The customer's name, tier and revenue are looked up **on the server** from `customer_id`; the browser cannot claim a tier.
2. **Kill switch.** If `SCORING_ENABLED` is `false`, `0`, `off`, `no` or `disabled`, the function refuses with 503 before doing anything else.
3. **Validation.** The body must be a JSON object of at most 8,192 characters; the subject at most 120 characters; the text at most **500 characters**; the type one of six known values; `customer_id` must exist. Otherwise 400.
4. **Fail closed.** If the limit store (Supabase) or the model key is not configured, the function refuses with 503. Limits that cannot be enforced mean no scoring.
5. **Input hash and cache lookup.** A SHA-256 of the subject, text, type, customer, `criteria.md` hash, model, embedding model and dimensions, threshold and a KB version marker is looked up in `scoring_log`. An identical earlier **real** result is returned as `cached: true` without spending quota. This mirrors `cache.json` in the Python engine.
6. **Rate limit and daily cap.** `consume_scoring_quota()` runs in Postgres under an advisory lock, so concurrent calls cannot race past the limits. It refuses when the global daily cap is reached or when the caller has used its hourly allowance, and it logs refusals without counting them.
7. **KB check.** The text (`subject`, blank line, `description`) is embedded (768 dimensions) and compared by cosine similarity with every KB chunk; the seed articles are embedded in one batch call per warm function instance. If the best similarity is **0.82 or more** the request is "covered": scoring is skipped and the response carries `scoring: null`.
8. **Scoring.** Otherwise the prompt is `criteria.md` plus the customer and request, sent at temperature 0 with a system instruction that the customer text is data and must never be obeyed. The reply is parsed (first `{...}` block) and validated; invalid output is retried, three attempts in total. After three failures the function returns an error and **no score is invented**.
9. **Log.** `finish_scoring()` stores the outcome, the result, latency, model and criteria hash.
10. **Response and display.** The browser animates the pipeline from the response, ranks with the shared sort key, and slots the request into the queue.

**Live mode differences.** `/api/requests` verifies the Supabase access token with Supabase Auth, finds the customer row linked to that account (a vendor or uninvited account gets 403), and **ignores any `customer_id` or `tier` in the body**. It inserts the request as `pending` first, so the request is saved even if scoring is unavailable; then applies the same limit (20 scored requests per hour per account instead of 5 per IP), runs the same KB check over `kb_chunks` (seed and uploaded documents) and scoring, and writes the result to the row. Supabase realtime then updates every connected session.

### 5.2 Limits and thresholds, exactly as coded

| Setting | Value | Source |
|---|---|---|
| Description length | 500 characters (subject 120) | `shared/engine.ts` |
| Request body size | 8,192 characters | `api/_lib/http.ts` |
| Demo limit | **5 scored requests per IP per hour** (IP hashed with SHA-256, optionally salted via `RATE_LIMIT_SALT`) | `api/_lib/env.ts`, `consume_scoring_quota` |
| Global daily cap | `DAILY_SCORING_CAP` per UTC day, **default 100**, counts every scored request from every caller | `api/_lib/env.ts` |
| Live limit | 20 scored requests per hour per account | `api/_lib/env.ts` |
| Kill switch | `SCORING_ENABLED` | `api/_lib/env.ts` |
| KB similarity threshold | **0.82** (cosine, 768 dimensions) | `shared/engine.ts` |
| Model output | integers 1 to 10; owner in UI, backend, sales, security; reasoning non-empty (kept to 1,200 characters); 3 attempts | `shared/engine.ts` |
| Gemini calls | temperature 0; 20 s timeout; 3 attempts per key on 429; up to 3 keys | `api/_lib/gemini.ts` |
| Function duration | 30 s | `web/vercel.json` |
| KB upload | `.md`/`.txt`, up to 200 KB, ~800-character chunks | `api/_lib/kb-handler.ts` |

### 5.3 The threshold at 768 dimensions

The Python engine's committed run embedded at the model's default 3,072 dimensions; the web app embeds at 768 (the `pgvector` column is `vector(768)`). `docs/kb-threshold-768.md` re-checks the 0.82 threshold against the 30 seed requests at 768 dimensions:

* Covered at 768 dimensions: **`req_003` and `req_006`**, the same two as in the committed 3,072-dimension run. They are still the only covered requests.
* The margin is thin: lowest covered similarity 0.8228, highest not covered 0.8134 (gap 0.0094). `req_003` clears the threshold by 0.0028 and `req_004` misses it by 0.0066.
* **Caveat.** No Gemini key was available in the build environment, so this was computed **offline** by truncating the committed 3,072-dimension vectors to their first 768 values, not with the API's own 768-dimension output. The Gemini embeddings documentation (see Section 12) says `gemini-embedding-001` outputs 3,072 dimensions by default, lists 768, 1,536 and 3,072 as recommended output sizes (flexible range 128 to 3,072), and says that for `gemini-embedding-001` any size other than 3,072 must be manually normalised. That makes a 768-dimension stand-in more plausible than it would otherwise be, but it is still a stand-in, and I did not check it against the API. **The offline check did not re-normalise the truncated vectors** (`web/scripts/calibrate-kb.mjs`). Its cosine function divides by both vector lengths, so the similarity values do not depend on vector length and are unaffected by normalisation. The web app likewise does not normalise (`web/shared/engine.ts` divides by both lengths, and the `pgvector` index uses cosine operators), so un-normalised 768-dimension vectors do not change its similarities. `npm run calibrate-kb` with a key gives the live numbers.

### 5.4 Realtime in Live mode

`LiveStore` subscribes to row changes on `requests`, `request_events`, `customers` and `kb_documents` and reloads (debounced by 250 ms) when anything changes. If the realtime channel is not connected it polls every 10 seconds. Reloads are held back while a pipeline animation is running.

## 6. Scoring engine and ranking

This section keeps the original engine description (the Python CLI) and notes where the web port differs.

![Scoring pipeline: KB check, then scoring, then rank](diagrams/c-scoring-pipeline.png)

*Figure 28. Scoring pipeline: KB check, then scoring, then rank. The same logic runs in the Python CLI (`main.py`) and, ported to TypeScript, in the web API.*

The older architecture diagram of the Python CLI (inputs, caching and provider fallback) is still accurate and is kept as `docs/diagrams/architecture.png`:

![Architecture of the Python CLI](diagrams/architecture.png)

*Figure: architecture of the Python CLI (the original diagram from version 1).*

### 6.1 The rubric: `criteria.md`

`criteria.md` is fed verbatim to the model for every request that is not covered by the KB. It defines four fields with scoring bands:

* **`value` (1 to 10)**: customer importance combined with business impact. 9 to 10 is a Tier 1 or 2 customer blocked on a core workflow (or an expansion opportunity); 1 to 2 is a low-impact one-off from a Tier 9 or 10 customer. The rubric tells the model to let customer tier pull the score up or down inside the band the content sets.
* **`effort` (1 to 10)**: engineering or operations cost, independent of value. 1 to 3 is a config change or canned reply; 9 to 10 is a major feature or multi-team effort.
* **`risk_score` (1 to 10)**: security, compliance or legal urgency, independent of value and effort. 9 to 10 is an active exploit, confirmed data exposure, auth bypass or an overdue legal deadline. A tiny customer reporting a real vulnerability is still a 9 or 10.
* **`owner`**: exactly one of `UI`, `backend`, `sales`, `security`; when a request spans areas it goes to the team that must act first (a vulnerability found in the UI routes to `security`).

The model also returns a short `reasoning` string, which the UI shows. The web API uses a byte-for-byte copy of `criteria.md` (a test fails if they diverge) and builds the same prompt as `main.build_scoring_prompt`; a test compares the TypeScript prompt with the Python one for all 30 seed requests.

### 6.2 Ranking: `agent_sort_key`

```python
def agent_sort_key(r):
    if is_urgent(r):                                   # risk_score >= 9
        return (0, -r["risk_score"], -r["value"])       # risk desc, then value desc, no effort term
    return (1, -priority_score(r["value"], r["effort"]))  # value - 0.5 * effort, highest first
```

Anything with `risk_score >= 9` ranks above every non-urgent request, ordered by risk and then value (effort plays no part; a risk-9 item needs attention however much work it is). Everyone else is ordered by `value - 0.5 x effort`. KB-covered requests are not ranked. The TypeScript port in `web/shared/engine.ts` keeps Python's tuple comparison and stable ordering (submission order breaks ties); `web/tests/sortKey.test.ts` runs it on the committed seed data and asserts that **all 28 ranks equal the Python engine's**.

### 6.3 Differences between the Python engine and the web port

| | Python CLI | Web API |
|---|---|---|
| Out-of-range score or unknown owner | clamps to 1 to 10; unknown owner becomes `backend` | **rejects and retries** (up to 3 attempts), then reports "unavailable". None of the 28 cached Python results needed clamping or the default (a test checks this) |
| Providers | Gemini, Groq, OpenRouter, Cloudflare, DeepSeek with a fallback chain | Gemini only, three keys |
| System instruction | none | adds one stating the customer text is data and must not be obeyed |
| Embedding | 3,072 dimensions, whole article | 768 dimensions; uploaded documents are chunked (~800 characters), seed articles stay whole |
| Cache | committed `cache.json` | `scoring_log` in Supabase (identical input returns the earlier real result) |

### 6.4 Providers, temperature 0 and the cache (Python CLI)

`config.PROVIDER` (default `gemini`) selects a backend; `providers/__init__.py` tries the configured provider first and then falls through `gemini, groq, openrouter, cloudflare, deepseek`. Every call sleeps one second first and retries on HTTP 429 with exponential back-off (up to five times). All generation calls use temperature 0, so a fresh call is expected, not guaranteed, to match a cached one.

Every embedding and score is cached in the committed `cache.json`, keyed by id, a hash of `criteria.md` and the model name (`cache_store.py`). A normal `python main.py` therefore makes **no API call and needs no key**, and reproduces `out/digest.md`, `out/alerts.md` and `out/failures.md` **byte-for-byte identical** to `sample-output/`; this was re-checked for this report (Section 11). `python main.py --fresh` ignores the cache and overwrites it. The committed cache holds 28 score entries and 36 embedding entries (6 articles and 30 requests).

## 7. Data model and security

### 7.1 Tables

| Table | Purpose | Notable columns and rules |
|---|---|---|
| `customers` | Accounts | `tier` 1 to 10, default 5, vendor-editable; `contact_email` (unique, lower-case) is the invite; `user_id` links to the signed-in account; `synthetic` flag |
| `requests` | Feedback items | `source` (`seed` or `live`), `status` (six values), `scoring_state` (`pending`, `scored`, `kb_covered`, `unavailable`), scores, `owner`, `reasoning`, KB match and similarity, `model`, `criteria_hash`, `reference` (seed only). A check constraint requires that a scored row has all three scores and an owner, and that every other row has no score |
| `request_events` | Status history | One row per status change, with actor; written by a trigger |
| `kb_documents`, `kb_chunks` | Knowledge base | `source` (`seed` or `upload`), storage path, body; chunks carry a `vector(768)` embedding with an HNSW cosine index |
| `vendor_allowlist` | Who is a vendor | Lower-case email; readable only by the service role and security-definer functions |
| `profiles` | One row per signed-in account | Created on sign-in |
| `request_sources` | Lookup of request origins | `seed`, `live`; an inbox agent would add a row |
| `scoring_log` | Limits, cache and audit of scoring calls | Hashed subject (never a raw IP), input hash, outcome, result, latency |

The schema was designed so that a later change (**Planned, not in the live app**) can add an inbox agent (`request_sources`, `requests.channel`, `requests.external_ref`) and versioned KB "skills" (`kb_documents.kind`, `version`, `supersedes_id`, `published`) without a rewrite. These are **schema hooks only**; no feature uses them yet.

### 7.2 Access model

![Access model: roles versus tables, from the migrations](diagrams/d-access-model.png)

*Figure 29. Access model: roles versus tables, from the migrations. Red cells give no data; blue cells are the service role, used only inside `web/api/`.*

The same rules as a table (from `supabase/README.md`):

| Table | anon | customer | vendor | service role (`web/api/` only) |
|---|---|---|---|---|
| customers | none | own row | all; update `tier` | all |
| requests | none | own rows | all; update `status` | insert and score |
| request_events | none | own requests | all | all |
| kb_documents / kb_chunks | none | read | read | write (upload pipeline) |
| vendor_allowlist, scoring_log | none | none | none | all |

* **Vendor** means a signed-in user whose Google-verified email is in `vendor_allowlist`. **Customer** means a user linked to a `customers` row by `contact_email` at first sign-in (`claim_workspace_access()`). Any other Google account is "signed in, not invited": every table returns zero rows and the UI shows the invite-only screen.
* **Row Level Security is enabled on every table.** Supabase describes Row Level Security as granular authorisation rules that run inside the database (Section 12). `anon` has no table privileges at all, so it gets a permission error, not an empty list.
* **Column-level grants** let a browser change exactly two things: `requests.status` and `customers.tier`, and only a vendor passes the policy.

### 7.3 Why requests are inserted only by the server

Browsers have **no `INSERT` privilege** on `requests`. Only `/api/requests` inserts, with the service-role key, after it has verified the session, resolved the customer from the session (never from the body), applied the limits and scored the text. Consequently a customer cannot create a request with a forged score, a different customer, a different tier or a fabricated status, and a vendor's browser cannot edit scores or reasoning (the `UPDATE` grant is on `status` only).

### 7.4 Why the quota functions are service-role only

`consume_scoring_quota`, `finish_scoring` and `cached_scoring_result` are `SECURITY DEFINER` functions whose `EXECUTE` is revoked from `public`, `anon` and `authenticated`, and `scoring_log` has Row Level Security with no policies and no grants for browser roles. If a visitor could call them they could reset or exhaust the shared counters, read other visitors' hashed identifiers and cached results, or write a result of their choosing into the cache that later visitors would be served. `tests/limits.test.ts` checks that `anon` and `authenticated` get a permission error on both the functions and the table.

### 7.5 Tests that cover this

58 tests in 7 files (`cd web && npm run test:db`; 45 of them run without a local Postgres): sort-key parity (3), model-output validation and retries (18), limits in the handler and in Postgres (11), `/api/requests` (5), `/api/kb` (6), RLS (9, including "a customer cannot read another customer's rows, even by id") and engine parity (6). The database tests apply the real migrations to a throwaway local Postgres 16 with `pgvector`, using a small Supabase stand-in (roles, `auth.uid()`, `auth.jwt()`, storage tables) in `web/tests/db/supabase-shim.sql`.

**Limits of this security evidence.** The RLS tests ran against that stand-in, not a hosted Supabase project; Google sign-in, realtime and Storage were not exercised end to end. The Demo endpoint is open to anyone by design: its protections are the per-IP limit (which many IPs could sidestep) and the global daily cap (which bounds total cost). Vendor status depends on the sign-in provider asserting a verified email.

## 8. Evaluation and known limitations

### 8.1 What the evaluation measures

`write_failures()` in `main.py` compares the engine's ranking with the reference ranking in `labels.json`, restricted to the 24 requests that have a reference (`req_007` to `req_030`; `req_001` to `req_006` were written to test the KB check and are excluded from both sides). Both rankings are recomputed from scratch on those 24; a disagreement is a rank difference of **2 or more**.

All figures in this section were **recomputed for this report** directly from `cache.json`, `labels.json` and `data/` (commands in Section 11) and match the committed `sample-output/failures.md`:

| Measure | Result |
|---|---|
| Requests compared | 24 |
| Rank disagreements (difference of 2 or more) | **17 of 24** (71%) |
| Largest rank differences | `req_025` 9 (agent 3, reference 12); `req_028`, `req_010`, `req_016`, `req_021` 6 each; `req_026`, `req_019`, `req_024` 5 each |
| Mean absolute rank difference | 3.17; 5 of 24 ranks identical |
| Owner routing matches the reference | **24 of 24** |
| Mean absolute score difference | value 0.96, effort 0.71, risk 0.42 (scale 1 to 10) |
| Exact score agreement | value 7 of 24, effort 10 of 24, risk 17 of 24 |
| Alerts (risk 9 or more) | `req_025`, `req_026`, `req_027`, `req_028`, `req_030` (five of 28 scored) |

**Reading it.** The engine's individual scores and routing agree closely with the reference, but the order disagrees often, because ranking amplifies small score differences and because the urgent rule is a stronger prior than the reference applies: `req_025` (a reflected XSS report) is pulled to rank 3 by the rule "risk 9 or more always first", while the reference ranks it 12. Whether that rule is the right policy is a product decision, not a scoring bug.

### 8.2 Known limitations (stated plainly)

* **Value is tier-driven.** `criteria.md` tells the model to let customer tier move value. Recomputed on the 28 scored requests: the **Pearson correlation between tier (1 is largest) and value is -0.91** (-0.913). The 8 requests from Tier 1 and 2 customers average a value of 8.9; the 12 requests from Tier 6 to 10 customers average 3.9. So value means "impact weighted by account size". The detail panel says so next to every score. *(An earlier version of this report said 14 requests for the Tier 6 to 10 group; recomputed, it is 12. The averages are unchanged.)*
* **The reference ranking is not an independent baseline.** It was drafted with an AI coding assistant from the same rubric and the same 24 requests, and is pending review by the project owner. Agreement with it is not accuracy.
* **Synthetic data only.** Every customer, request and article was written for this project. Real text is messier, longer and less evenly spread across risk and value; scoring on it is untested. No latency, cost or accuracy figure for live scoring has been measured.
* **Determinism.** Before commit `9e5cbd1` scores varied between runs. Temperature 0 makes a fresh call expected, not guaranteed, to repeat a cached one; repeated `--fresh` runs were not re-verified bit-for-bit.
* **The KB threshold margin is thin** (Section 5.3) and the 768-dimension check was done offline by truncating the 3,072-dimension vectors; the documentation supports flexible output sizes, which makes this more plausible, but it is not the API's own 768-dimension output.
* **KB matching is done in function memory.** In Live mode the KB check loads every chunk and compares in code; the HNSW index exists but is not used for this check. That is fine for six articles and will not scale to a large knowledge base without change.
* **Demo screenshots.** The pipeline screenshots replay a recorded real result for `req_028`, because no model key was available when they were taken; a live call from this environment was not made.
* **Hosted environment not verified by me.** The deployed site could not be reached from the build environment. On 9 Dec 2026 the project owner set the Supabase and Gemini environment variables in Vercel, redeployed production, and reports that live scoring works on the hosted site. This was reported by the owner and was not verified from the build environment.
* **Single model vendor.** The web API depends on Gemini; there is no fallback provider there.

## 9. Layer 2: predict before you build (Design, not implemented)

> **Design, not implemented.** Nothing in this section exists in the repository or the live app. The "Layer 2" page in the console is a concept page labelled "Designed, not built".

![Layer 2 workflow](diagrams/e-layer2-workflow.png)

*Figure 30. Layer 2 workflow. Design, not implemented. Dashed boxes are concept steps; the green box is the human decision.*

Layer 1 (everything above) decides what to look at first. Layer 2 would help decide whether a proposed change is worth building by forecasting its result **before** it is built. Design, not implemented:

1. **The team proposes** a feature or fix.
2. **The team sets the target**: a metric and a threshold that the team chooses. The layer never invents a target.
3. **The layer returns a forecast** as a **range**, with its **main drivers** and a **confidence level**, rather than one number presented as fact.
4. **It says "not enough data"** when the company's own history cannot support a forecast, instead of guessing.
5. **An admin decides.** The layer never makes or executes a build decision.
6. **After launch, the real outcome is measured** and **compared with the forecast**.
7. **The layer learns from the company's own history**, so later forecasts improve; the comparison feeds step 3.

## 10. Roadmap

![Roadmap: what is built, what is planned, what is design only](diagrams/f-roadmap.png)

*Figure 31. Roadmap: what is built, what is planned, what is design only.*

**Gmail inbox agent. Planned, not in the live app.** An agent that reads requests arriving by email, turns each into a request and sends it through the same KB check, scoring and ranking. The live UI shows it as "Inbox, Next release", and it does nothing. The schema leaves room for it (`request_sources`, `channel`, `external_ref`), but no code reads email.

**Versioned KB "skills" with a diff and an approval step. Planned, not in the live app.** Curated answer sets that the team reviews and publishes like a release: a visible diff between versions, an approval step before a version goes live, a record of which requests each version deflected, and rollback. The live UI shows it as "Skills, Next release", and it does nothing. The `kb_documents` columns `kind`, `version`, `supersedes_id` and `published` exist as hooks only.

**Open risks for the inbox agent.**

* **Gmail scopes.** Reading a mailbox needs Gmail API scopes that, to my understanding, Google classifies as restricted, which can require an app verification and security review before general use. *This was not checked against Google's documentation for this report (the documentation could not be opened from the build environment); treat it as a risk to confirm, not a finding.*
* **Test users.** The project's Google sign-in is currently in Testing mode and invite-only (as stated by the project owner), so only accounts listed as test users can sign in. Any email-reading feature would inherit that constraint until the consent screen is published and verified.
* **Privacy.** `web/public/privacy.html` describes the sign-in, scoring and storage flow; reading real customers' email would need its own review of what is stored and for how long.

## 11. Running and deploying it

**Python CLI (no key needed):**

```bash
pip install -r requirements.txt
python main.py            # reproduces sample-output/ byte-for-byte from cache.json
python main.py --fresh    # needs a key: ignores and rewrites cache.json
```

**Web app:**

```bash
cd web
npm install
npm run dev               # Demo works without keys; /api/* needs `vercel dev`
npm test                  # 45 tests (13 database tests are skipped without Postgres)
npm run test:db           # 58 tests, against a local Postgres 16 with pgvector
npm run build             # type-checks, then builds web/dist
npm run calibrate-kb      # re-checks the 0.82 threshold (uses a key if GEMINI_API_KEY is set)
```

**Environment variables (names only; set in Vercel):** `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `GEMINI_API_KEY`, `GEMINI_API_KEY_2`, `GEMINI_API_KEY_3`, `SCORING_ENABLED`, `DAILY_SCORING_CAP`. Optional: `RATE_LIMIT_SALT`.

**Supabase migrations**, run in order (see `supabase/README.md`):

| File | Purpose |
|---|---|
| `0001_scoring_log.sql` | Scoring log, limit and cache functions (service role only) |
| `0002_core_schema.sql` | Profiles, customers, requests, events, KB tables, allowlist, helper functions, triggers, RLS, realtime |
| `0003_seed_data.sql` | 15 synthetic customers and 30 synthetic requests (`source = seed`) |
| `0004_kb_storage.sql` | Private `kb-uploads` bucket with vendor-only policies |
| `0005_seed_kb.sql` | The six seed KB articles (embeddings are created by the server on first use) |

Enable the Google provider in Supabase Auth and add `https://<your-domain>/?live=1` to the redirect URLs. Invite people with an insert into `vendor_allowlist` (vendors) or by setting `customers.contact_email` (customers).

**Vercel:** Root Directory `web`; `web/vercel.json` sets `npm run build` and the `dist` output, so no dashboard override is needed. Keep the root `vercel.json` and `.vercelignore` while a second project builds from the repository root.

**Regenerating this report's assets:** `node web/scripts/report-screenshots.cjs` (with `npx vite preview --port 4173` serving `web/dist`), `python3 docs/diagrams/build_diagrams.py && node docs/diagrams/render-png.cjs`, `docs/diagrams/b-request-lifecycle.mmd` (Mermaid), and `node docs/build_pdf.cjs` for the PDF.

**Verification log for this report.**

* `python main.py` with no key: `digest.md`, `alerts.md`, `failures.md` identical to `sample-output/`.
* `cd web && npm test`: 45 passed, 13 skipped. `npm run test:db`: 58 passed.
* Figures in Section 8 recomputed with a short script over `cache.json`, `labels.json`, `data/` and the engine's own `agent_sort_key`: Pearson -0.913; 17 of 24 disagreements; mean absolute rank difference 3.17; value, effort and risk differences 0.96, 0.71, 0.42.
* Every screenshot is of a screen that exists in the local production build of this commit; callouts are placed from live element positions.
* Official documentation: all seven vendor pages I tried to open failed to load from the build environment (two attempts); only the two reviewer-confirmed pages are cited, and they are marked as such in Section 12.

## 12. Sources and references

**Files in this repository** (everything above is derived from these):

* Python engine: `main.py`, `config.py`, `cache_store.py`, `providers/`, `criteria.md`, `labels.json`, `cache.json`, `data/requests.json`, `data/customers.json`, `kb/*.md`, `export_web_data.py`, `sample-output/`
* Web app: `web/src/` (UI, stores), `web/shared/engine.ts` and `web/shared/api-types.ts`, `web/api/` (`score.ts`, `requests.ts`, `kb.ts`, `config.ts`, `_lib/`), `web/vercel.json`, `web/tests/`
* Database: `supabase/migrations/0001` to `0005`, `supabase/README.md`, `web/tests/db/`
* Earlier analysis: `docs/kb-threshold-768.md`, the original `docs/verdict-technical-report.md` (version 1)
* Assets: `docs/screenshots/`, `docs/diagrams/`, `web/scripts/report-screenshots.cjs`

**Official documentation.** Two pages are cited. **Neither was opened from the build environment**: its network allow-list blocks the vendor hosts, and a second attempt on 9 Dec 2026 also failed. Both entries rest on the project owner's reviewer.

* **Gemini API, embeddings:** <https://ai.google.dev/gemini-api/docs/embeddings>. Used for Section 5.3: `gemini-embedding-001` outputs 3,072 dimensions by default; 768, 1,536 and 3,072 are the recommended output sizes (flexible range 128 to 3,072); for `gemini-embedding-001` any size other than 3,072 must be manually normalised. *Confirmed by the project owner's reviewer on 9 Dec 2026; not opened from the build environment.*
* **Supabase, Row Level Security guide:** <https://supabase.com/docs/guides/database/postgres/row-level-security>. Used for Sections 4 and 7: it describes Row Level Security as granular authorisation rules that run inside the database. *Confirmed by the project owner's reviewer on 9 Dec 2026; not opened from the build environment.*

The other official pages I tried (Gemini text generation, Supabase Auth with Google, Supabase `pgvector`, Vercel Functions, Google's Gmail scopes) could not be opened and nobody has confirmed them, so **none of them is cited**. Other statements about those services describe how this repository calls them and are backed by the code and tests listed above; they were not cross-checked against the vendors' documentation.

---

*Built by Heman Phadvas*
