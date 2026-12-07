# Rank Disagreements vs Hand-Labelled Data (synthetic, threshold=2)

Disagreements between this layer's rank and the hand-labelled rank in labels.json, where |agent_rank - hand_rank| >= the threshold above. Both ranks below are recomputed from scratch on only the requests present in labels.json (KB-covered requests are excluded from both sides either way). For admin review; the agent's rank is not authoritative.

Compared 24 requests present in labels.json.

## req_025: Pen test found a reflected XSS in the search field
- Agent rank: 5 (value 8, effort 4, owner security)
- Hand-labelled rank: 12 (value 7, effort 5, owner security)
- Rank delta: 7
- Agent reasoning: A third-party pen test report confirming a reflected XSS vulnerability warrants a high risk score due to potential exploit vectors. The request comes from a Tier 3 customer, granting it strong business value. Although the fix itself is a localized code change, the security team must triage and oversee the vulnerability before UI or backend implements the patch.

## req_028: Found an endpoint that returns other tenants' data when IDs are guessed
- Agent rank: 1 (value 8, effort 6, owner security)
- Hand-labelled rank: 7 (value 8, effort 5, owner security)
- Rank delta: 6
- Agent reasoning: This is a critical Insecure Direct Object Reference (IDOR) vulnerability leading to cross-tenant data exposure, commanding the maximum risk score of 10. The value is rated high (8) because data breaches severely threaten customer trust and enterprise viability, despite Wingtip Toys being a Tier 6 customer. Effort is set to 6 for backend and authorization logic remediation across the affected endpoint. Security is assigned as the owner since vulnerabilities must be triaged and addressed by the security team first.

## req_021: Considering canceling, pricing too high for our usage
- Agent rank: 16 (value 4, effort 1, owner sales)
- Hand-labelled rank: 10 (value 6, effort 3, owner sales)
- Rank delta: 6
- Agent reasoning: The request comes from a Tier 8 customer at risk of churn due to pricing, landing it in the lower-middle value band. Effort is minimal since addressing pricing or renewal options involves account management rather than engineering. There are no security, compliance, or legal risks, keeping the risk score at the baseline.
- Hand-label note: Churn risk on a small account; human reviewer weighted retention higher than the raw tier would suggest.

## req_026: Suspicious login attempts from unknown IP ranges spiking
- Agent rank: 4 (value 9, effort 4, owner security)
- Hand-labelled rank: 9 (value 7, effort 4, owner security)
- Rank delta: 5
- Agent reasoning: The request comes from a Tier 2 customer experiencing suspicious login spikes and potential targeting, yielding a high business and retention value of 9. The risk score is 9 due to the active nature of suspicious access attempts requiring immediate security team verification. Effort is rated 4 as it involves log analysis and investigation by the security team. Routing is strictly set to security as it pertains to auth and threat analysis.

## req_019: Want to add 500 more seats to our contract
- Agent rank: 6 (value 10, effort 1, owner sales)
- Hand-labelled rank: 1 (value 9, effort 2, owner sales)
- Rank delta: 5
- Agent reasoning: This is a high-value expansion request from a Tier 1 customer unlocking significant revenue, scoring a 10 for value. The effort is minimal as it involves a contract or sales update rather than engineering work, giving it a 1. There are no security, compliance, or legal risks involved, so the risk score is a 1, and it is routed to the sales team.

## req_024: Asking if we offer volume discount for a new business unit rollout
- Agent rank: 7 (value 9, effort 1, owner sales)
- Hand-labelled rank: 2 (value 8, effort 2, owner sales)
- Rank delta: 5
- Agent reasoning: This request comes from a Tier 1 customer looking to onboard 1,200 new users, representing significant revenue expansion, thus earning a high value score. The effort is minimal as it primarily involves a sales or pricing inquiry. Risk is 1 because there are no security, compliance, or legal dimensions involved.

## req_010: Mobile nav menu covers the save button on small screens
- Agent rank: 8 (value 9, effort 4, owner UI)
- Hand-labelled rank: 3 (value 8, effort 3, owner UI)
- Rank delta: 5
- Agent reasoning: This request comes from a Tier 1 enterprise customer and blocks a core editing workflow on mobile screens, justifying a high value score. The fix requires a small, well-scoped frontend adjustment to layout/z-index, resulting in a low-to-moderate effort score. Because there are no security, compliance, or data exposure risks, the risk score is low.

## req_016: Request: add pagination cursor to the /v1/events endpoint
- Agent rank: 12 (value 9, effort 6, owner backend)
- Hand-labelled rank: 17 (value 6, effort 6, owner backend)
- Rank delta: 5
- Agent reasoning: This is a feature request from a Tier 2 customer (Northwind Traders) experiencing performance and data consistency issues on their high-volume account, which heavily impacts their core workflow and borders on churn risk. Adding a cursor-based pagination option to an API endpoint is a moderately scoped backend task. There are no security, compliance, or legal risks involved, so the risk score is low.

## req_020: Asking about multi-year discount pricing
- Agent rank: 14 (value 5, effort 1, owner sales)
- Hand-labelled rank: 19 (value 4, effort 2, owner sales)
- Rank delta: 5
- Agent reasoning: This is a standard pricing and contract inquiry from a Tier 5 customer exploring an upsell opportunity via a multi-year commitment. It requires minimal effort to address and carries no security, legal, or technical risk. Therefore, it is appropriately routed to the sales team.

## req_008: Dark mode toggle resets every page reload
- Agent rank: 20 (value 4, effort 4, owner UI)
- Hand-labelled rank: 16 (value 4, effort 2, owner UI)
- Rank delta: 4
- Agent reasoning: This is a minor usability and cosmetic bug affecting user preference persistence on navigation for a mid-tier customer, placing it at a moderate value and effort level. Since it pertains to frontend behavior and interface settings, it routes directly to the UI team with no security or compliance risks.

## req_017: Nightly sync job duplicates records intermittently
- Agent rank: 22 (value 4, effort 6, owner backend)
- Hand-labelled rank: 18 (value 6, effort 6, owner backend)
- Rank delta: 4
- Agent reasoning: The request comes from a Tier 7 customer reporting an intermittent data duplication bug in a nightly sync job, which merits a moderate value score of 4. Investigating and fixing a data processing bug falls into backend engineering with an estimated effort of 6. Because there is no security, compliance, or legal threat involved, the risk score is a low 2, and the issue is correctly routed to the backend team.

## req_007: Dashboard chart colors unreadable for colorblind users
- Agent rank: 9 (value 9, effort 5, owner UI)
- Hand-labelled rank: 6 (value 7, effort 3, owner UI)
- Rank delta: 3
- Agent reasoning: This request comes from a Tier 1 customer ($480M revenue) and impacts a core workflow for accessibility, justifying a high value score. Updating chart colors is a small, well-scoped frontend change placing effort in the middle band. There is no security, compliance, or legal exposure, keeping the risk score low.

## req_013: Bulk import API times out on files over 20MB
- Agent rank: 11 (value 9, effort 6, owner backend)
- Hand-labelled rank: 8 (value 8, effort 6, owner backend)
- Rank delta: 3
- Agent reasoning: The request comes from a Tier 2 customer experiencing a blocking failure in their core nightly workflow, justifying a high value score. Resolving the API timeout likely requires a small-to-moderate backend code or infrastructure change, placing effort in the middle band. There is no security, compliance, or legal exposure, so the risk score remains low.

## req_023: Can we get a case study / reference call set up
- Agent rank: 17 (value 4, effort 1, owner sales)
- Hand-labelled rank: 20 (value 3, effort 2, owner sales)
- Rank delta: 3
- Agent reasoning: This is an offer for a reference customer or case study from a Tier 9 account, which translates to a modest expansion/marketing value (score 4) and minimal effort (score 1) since it only requires an introduction to the marketing or sales team. There are no security, compliance, or legal risks involved (score 1). The request is routed to sales because it involves account relations and customer advocacy opportunities.

## req_018: Need a webhook event for subscription downgrades
- Agent rank: 18 (value 5, effort 5, owner backend)
- Hand-labelled rank: 15 (value 5, effort 3, owner backend)
- Rank delta: 3
- Agent reasoning: This is a feature request from a Tier 4 customer to add a new webhook event, yielding a moderate value score of 5. Implementing a new webhook emitter is a small, well-scoped code change in the backend, justifying an effort score of 5. There are no security, compliance, or legal implications, resulting in a risk score of 1. It routes to the backend team since it involves event handling and subscription logic.

## req_029: Asking what encryption standard is used for data at rest
- Agent rank: 19 (value 3, effort 1, owner security)
- Hand-labelled rank: 22 (value 2, effort 1, owner security)
- Rank delta: 3
- Agent reasoning: This is a compliance/security hygiene question from a low-tier customer needing a factual answer for a procurement checklist. It requires a simple KB-like response (effort 1) with no immediate data exposure or security threat, putting it at a low value and low risk score. It routes to security because it concerns encryption standards.

## req_027: GDPR data deletion request submitted 45 days ago still not processed
- Agent rank: 2 (value 7, effort 3, owner security)
- Hand-labelled rank: 4 (value 8, effort 4, owner security)
- Rank delta: 2
- Agent reasoning: The request involves an overdue GDPR data deletion which constitutes an unresolved compliance deadline past due, warranting a maximum risk score of 10. The effort is low as it likely requires a database/config lookup or manual execution, while value is high given the compliance risk and tier 4 customer impact. It is routed to security due to the GDPR compliance violation.

## req_030: Employee laptop with cached credentials was stolen
- Agent rank: 3 (value 5, effort 2, owner security)
- Hand-labelled rank: 5 (value 7, effort 2, owner security)
- Rank delta: 2
- Agent reasoning: This is a Tier 6 customer reporting a stolen device with active cached credentials, which poses a severe, immediate risk of unauthorized access or data exposure. The risk score is a 10 due to potential PII/security breach, while the effort is low (2) since revoking sessions is a straightforward configuration or auth-management task. It is routed directly to security as the team that must act first.

