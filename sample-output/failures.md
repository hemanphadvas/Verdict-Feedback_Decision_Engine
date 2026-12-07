# Rank Disagreements vs Hand-Labelled Data (synthetic, threshold=2)

Disagreements between this layer's rank and the hand-labelled rank in labels.json, where |agent_rank - hand_rank| >= the threshold above. Both ranks below are recomputed from scratch on only the requests present in labels.json (KB-covered requests are excluded from both sides either way). For admin review; the agent's rank is not authoritative.

Compared 24 requests present in labels.json.

## req_025: Pen test found a reflected XSS in the search field
- Agent rank: 3 (value 8, effort 4, owner security)
- Hand-labelled rank: 12 (value 7, effort 5, owner security)
- Rank delta: 9
- Agent reasoning: A confirmed reflected XSS vulnerability discovered during a pen test represents an active security concern and merits a high risk score of 9. Because the request originates from a Tier 3 customer with potential workflow and safety implications, the value is set to 8. It is routed to the security team as the primary owner to triage and coordinate the fix despite the UI component involvement.

## req_028: Found an endpoint that returns other tenants' data when IDs are guessed
- Agent rank: 1 (value 8, effort 6, owner security)
- Hand-labelled rank: 7 (value 8, effort 5, owner security)
- Rank delta: 6
- Agent reasoning: This is a confirmed IDOR vulnerability allowing cross-tenant data access, which warrants the maximum risk score of 10 and immediate security routing. Although the customer is Tier 6, the severity of the data exposure elevates the overall value score to 8 due to the high business impact of the bug. The effort is estimated at a moderate 6 to properly scope, fix, and test tenant authorization on the backend endpoint.

## req_010: Mobile nav menu covers the save button on small screens
- Agent rank: 9 (value 8, effort 4, owner UI)
- Hand-labelled rank: 3 (value 8, effort 3, owner UI)
- Rank delta: 6
- Agent reasoning: This is a high-value request because it comes from a Tier 1 customer (Fabrikam Inc) and blocks a core workflow on mobile devices. The effort is moderate as it requires a targeted CSS or layout fix in a single frontend component. Risk score is low since there are no security, compliance, or data exposure implications, routing it directly to the UI team.

## req_016: Request: add pagination cursor to the /v1/events endpoint
- Agent rank: 11 (value 9, effort 6, owner backend)
- Hand-labelled rank: 17 (value 6, effort 6, owner backend)
- Rank delta: 6
- Agent reasoning: A Tier 2 customer requests a critical backend improvement for high-volume data processing that affects their core workflow and performance. Implementing cursor-based pagination is a moderately scoped API change handled by the backend team. There are no security, compliance, or legal risks associated with this feature request.

## req_021: Considering canceling, pricing too high for our usage
- Agent rank: 16 (value 4, effort 1, owner sales)
- Hand-labelled rank: 10 (value 6, effort 3, owner sales)
- Rank delta: 6
- Agent reasoning: The request comes from a Tier 8 customer at risk of churn due to pricing, landing it in the lower-middle value band. Effort is minimal since addressing this involves a standard sales or account management response rather than engineering work. Risk score is minimal with no security, compliance, or legal implications.
- Hand-label note: Churn risk on a small account; human reviewer weighted retention higher than the raw tier would suggest.

## req_026: Suspicious login attempts from unknown IP ranges spiking
- Agent rank: 4 (value 8, effort 3, owner security)
- Hand-labelled rank: 9 (value 7, effort 4, owner security)
- Rank delta: 5
- Agent reasoning: This request comes from a Tier 2 customer experiencing suspicious authentication activity, granting it a high value score due to potential churn risk. The effort is low to moderate because it involves initial log analysis and investigation rather than a major code change. The risk score is high (9-10) due to a suspected targeted attack and potential security exposure, routing it directly to the security team.

## req_019: Want to add 500 more seats to our contract
- Agent rank: 6 (value 10, effort 2, owner sales)
- Hand-labelled rank: 1 (value 9, effort 2, owner sales)
- Rank delta: 5
- Agent reasoning: This is an expansion request from a Tier 1 customer looking to add 500 seats, which significantly unlocks revenue and impacts business growth (Value 10). The effort is low as it primarily involves contract updates and account management (Effort 2). There are no security, compliance, or legal risks involved (Risk Score 1), and it routes directly to sales.

## req_024: Asking if we offer volume discount for a new business unit rollout
- Agent rank: 7 (value 9, effort 1, owner sales)
- Hand-labelled rank: 2 (value 8, effort 2, owner sales)
- Rank delta: 5
- Agent reasoning: This is a Tier 1 customer looking to onboard 1,200 additional users next quarter, presenting a massive revenue expansion opportunity. The effort required is minimal as it involves a standard sales/pricing discussion rather than engineering work. There are no security, compliance, or legal risks involved.

## req_020: Asking about multi-year discount pricing
- Agent rank: 14 (value 5, effort 1, owner sales)
- Hand-labelled rank: 19 (value 4, effort 2, owner sales)
- Rank delta: 5
- Agent reasoning: This is a standard sales inquiry regarding multi-year discount pricing from a mid-tier (tier 5) customer, making it moderate value. The effort required is minimal as it involves a straightforward account/pricing discussion. There are no security, compliance, or legal risks involved, so the risk score is at the lowest tier.

## req_008: Dark mode toggle resets every page reload
- Agent rank: 20 (value 4, effort 4, owner UI)
- Hand-labelled rank: 16 (value 4, effort 2, owner UI)
- Rank delta: 4
- Agent reasoning: This is a minor usability and visual bug affecting a Tier 5 customer, landing it in the lower-middle value band. The effort involves a small, well-scoped code change to properly persist and load user theme preferences in the frontend UI. There are no security, compliance, or legal implications, resulting in a minimum risk score of 1.

## req_017: Nightly sync job duplicates records intermittently
- Agent rank: 22 (value 4, effort 5, owner backend)
- Hand-labelled rank: 18 (value 6, effort 6, owner backend)
- Rank delta: 4
- Agent reasoning: The request comes from a Tier 7 customer describing a recurring data duplication bug, placing it in the lower-middle value band. Investigating and fixing an intermittent sync job requires a code or query change in the data processing layer, fitting a moderate effort level. There is no security, compliance, or legal exposure, so the risk score is low.

## req_029: Asking what encryption standard is used for data at rest
- Agent rank: 19 (value 3, effort 1, owner security)
- Hand-labelled rank: 22 (value 2, effort 1, owner security)
- Rank delta: 3
- Agent reasoning: This is a low-tier customer asking a standard security compliance question with no immediate exposure or risk, making the value, effort, and risk score low. It routes to the security team because it concerns data encryption standards and procurement compliance checklists.

## req_027: GDPR data deletion request submitted 45 days ago still not processed
- Agent rank: 2 (value 6, effort 3, owner security)
- Hand-labelled rank: 4 (value 8, effort 4, owner security)
- Rank delta: 2
- Agent reasoning: This request involves an unresolved GDPR erasure request that is past due, representing a critical compliance and regulatory deadline breach (risk_score 10). The customer is a Tier 4 account with a real compliance impact, justifying a moderate value score of 6. The effort is scored at 3 as it likely involves investigating data processing logs and manually processing or fixing the deletion pipeline. It routes to security because it directly concerns GDPR compliance and data privacy.

## req_007: Dashboard chart colors unreadable for colorblind users
- Agent rank: 8 (value 9, effort 5, owner UI)
- Hand-labelled rank: 6 (value 7, effort 3, owner UI)
- Rank delta: 2
- Agent reasoning: The request comes from a Tier 1 enterprise customer (Contoso Ltd) and blocks a core workflow for their analyst, resulting in a high value score. It requires a frontend styling and component update to implement a colorblind-safe palette, placing effort in the middle range. There are no security, legal, or compliance risks involved, so the risk score remains low.

## req_013: Bulk import API times out on files over 20MB
- Agent rank: 10 (value 9, effort 6, owner backend)
- Hand-labelled rank: 8 (value 8, effort 6, owner backend)
- Rank delta: 2
- Agent reasoning: The request comes from a Tier 2 customer experiencing a blocking core workflow failure, warranting a high value score. Resolving a gateway timeout on bulk import files over 20MB involves backend data processing and API performance work, fitting a moderate effort level. There are no security, compliance, or legal dimensions to this bug, keeping the risk score low.

## req_018: Need a webhook event for subscription downgrades
- Agent rank: 17 (value 5, effort 4, owner backend)
- Hand-labelled rank: 15 (value 5, effort 3, owner backend)
- Rank delta: 2
- Agent reasoning: This is a feature request from a Tier 4 customer for a webhook event, placing it in the middle value band due to moderate business impact on their internal tooling. The effort involves a small, well-scoped backend code change to emit an event on plan downgrades. There is no security or compliance risk involved, making the risk score minimal.

## req_023: Can we get a case study / reference call set up
- Agent rank: 18 (value 4, effort 2, owner sales)
- Hand-labelled rank: 20 (value 3, effort 2, owner sales)
- Rank delta: 2
- Agent reasoning: This is a low-tier customer offering a case study, which provides minor marketing value but no urgent workflow impact. The effort is minimal since it only requires scheduling a conversation or coordinating with marketing. There is no security or compliance risk involved, so the risk score is at the lowest tier, and it appropriately routes to the sales team handling customer relationships.

