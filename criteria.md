# Scoring & Routing Criteria

This document is fed verbatim to the LLM for every request that is not
already resolved by the knowledge base. It defines how to score **value**,
**effort**, and **risk_score**, and how to route a request to an **owner**.

This layer only ranks and routes. It never makes the final call — an admin
reviews `digest.md`, `alerts.md`, and `failures.md` and decides what
actually happens.

## Value (1–10)

How much this request is worth addressing, combining customer importance
and business impact:

- **9–10**: Tier 1–2 customer, blocks their core workflow or risks churn;
  or a change that unlocks revenue/expansion across many accounts.
- **6–8**: Tier 3–5 customer with a real workflow impact, or a Tier 1–2
  customer with a moderate/cosmetic issue.
- **3–5**: Tier 6–8 customer, or a minor usability request from any tier.
- **1–2**: Tier 9–10 customer with a low-impact or one-off request.

Customer tier (from `data/customers.json`, 1 = largest/highest revenue,
10 = smallest) should pull the score up or down within the band set by the
request's actual content — a trivial request from a Tier 1 customer is
still a low-value request, just not the lowest.

## Effort (1–10)

Estimated engineering/ops effort to resolve, independent of value:

- **1–3**: Config change, doc update, canned response, or something KB-like
  that just wasn't in the KB yet.
- **4–6**: Small, well-scoped code change in one area (one UI component,
  one backend endpoint).
- **7–8**: Cross-cutting change, new integration, or something touching
  data models/security review.
- **9–10**: Major new feature, architecture change, or multi-team effort.

## Risk Score (1–10)

How urgent/dangerous this is from a security, compliance, legal, or
reputational standpoint — independent of value and effort. This is the
field `alerts.md` is built from (anything scoring 9 or 10 is surfaced for
immediate admin attention).

- **9–10**: Active security exploit, confirmed data/PII exposure, auth
  bypass, suspected breach, or an unresolved legal/compliance deadline
  (e.g. GDPR deletion request past due).
- **6–8**: Plausible but unconfirmed security concern, a vulnerability
  report that needs verification, or a compliance question with a near
  deadline.
- **3–5**: General security hygiene question, or a sales/legal matter with
  no immediate exposure.
- **1–2**: No security, compliance, or legal dimension at all.

A request can have low value/effort and still have a high risk_score (a
tiny customer reporting a real vulnerability is still a 9–10 on risk).

## Owner routing

Route to exactly one of:

- **UI** — anything about the interface, UX, visual bugs, frontend behavior.
- **backend** — APIs, data processing, infrastructure, performance, backend bugs.
- **sales** — pricing, contracts, upsell/expansion requests, account questions.
- **security** — vulnerabilities, data exposure, compliance (GDPR/SOC2/etc), auth/access control.

If a request spans more than one area, route to whichever team must act
first (e.g. a reported vulnerability in the UI still routes to `security`,
not `UI`).

## Required output format

Respond with **only** a single JSON object, no prose before or after it:

```json
{
  "value": <int 1-10>,
  "effort": <int 1-10>,
  "risk_score": <int 1-10>,
  "owner": "<UI|backend|sales|security>",
  "reasoning": "<2-4 sentences explaining the scores and routing>"
}
```
