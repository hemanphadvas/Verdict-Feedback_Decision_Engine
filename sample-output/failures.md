# Rank Disagreements vs Hand-Labelled Data (synthetic, threshold=2)

Disagreements between this layer's rank and the hand-labelled rank in labels.json, where |agent_rank - hand_rank| >= the threshold above. For admin review; the agent's rank is not authoritative.

## req_030: Employee laptop with cached credentials was stolen
- Agent rank: 16 (value 5, effort 2, owner security)
- Hand-labelled rank: 5 (value 7, effort 2, owner security)
- Rank delta: 11
- Agent reasoning: The request involves a stolen laptop with active cached credentials and potential valid refresh tokens, presenting an active security risk requiring immediate session revocation. The effort is low (1-3) since it involves standard access control and session management operations. The value is moderate given the Tier 6 customer standing, but the critical risk score pushes it to the top tier for immediate admin attention.

## req_016: Request: add pagination cursor to the /v1/events endpoint
- Agent rank: 8 (value 9, effort 6, owner backend)
- Hand-labelled rank: 17 (value 6, effort 6, owner backend)
- Rank delta: 9
- Agent reasoning: A Tier 2 customer experiencing performance degradation and record skipping on a core API endpoint represents a high business impact and churn risk, scoring a 9 for value. Implementing cursor pagination on an existing endpoint requires a moderately scoped backend code change, giving it an effort of 6. With no security, legal, or compliance dimensions, the risk score is 1, and it routes to the backend team.

## req_021: Considering canceling, pricing too high for our usage
- Agent rank: 18 (value 4, effort 1, owner sales)
- Hand-labelled rank: 10 (value 6, effort 3, owner sales)
- Rank delta: 8
- Agent reasoning: This is a churn risk from a Tier 8 customer with lower business impact, placing it in the lower-middle value band. It requires no engineering effort as it is purely an account and pricing discussion. There is no security, compliance, or legal risk involved, so the risk score is minimal.
- Hand-label note: Churn risk on a small account; human reviewer weighted retention higher than the raw tier would suggest.

## req_017: Nightly sync job duplicates records intermittently
- Agent rank: 26 (value 4, effort 6, owner backend)
- Hand-labelled rank: 18 (value 6, effort 6, owner backend)
- Rank delta: 8
- Agent reasoning: The request comes from a Tier 7 customer reporting an intermittent data duplication bug in a scheduled job, making it a moderate-value issue. Resolving a nightly sync and deduplication problem requires a backend code or data processing change, landing it at a moderate effort. There is no security, compliance, or legal exposure, so the risk score remains low.

## req_027: GDPR data deletion request submitted 45 days ago still not processed
- Agent rank: 11 (value 7, effort 3, owner security)
- Hand-labelled rank: 4 (value 8, effort 4, owner security)
- Rank delta: 7
- Agent reasoning: The request involves an overdue GDPR data deletion which constitutes an unresolved legal and compliance deadline past due, warranting the maximum risk score of 10. A Tier 4 customer experiencing regulatory compliance failures gives this a moderate-high value of 7. The effort is low (3) as it involves verifying and completing a specific data erasure process.

## req_028: Found an endpoint that returns other tenants' data when IDs are guessed
- Agent rank: 14 (value 8, effort 7, owner security)
- Hand-labelled rank: 7 (value 8, effort 5, owner security)
- Rank delta: 7
- Agent reasoning: This is a critical Insecure Direct Object Reference (IDOR) vulnerability involving confirmed cross-tenant data exposure, resulting in the maximum risk score of 10. Although the customer is Tier 6, the severity of the security issue warrants high value (8) and requires backend/security code remediation. It is routed to the security team because they must handle and triage the vulnerability first.

## req_020: Asking about multi-year discount pricing
- Agent rank: 13 (value 5, effort 1, owner sales)
- Hand-labelled rank: 19 (value 4, effort 2, owner sales)
- Rank delta: 6
- Agent reasoning: This is a standard sales inquiry regarding multi-year discount pricing from a Tier 5 customer, making it a moderate value opportunity. The effort is minimal as it requires a standard pricing response. There are no security, legal, or compliance risks involved, resulting in a risk score of 1.

## req_008: Dark mode toggle resets every page reload
- Agent rank: 21 (value 4, effort 2, owner UI)
- Hand-labelled rank: 16 (value 4, effort 2, owner UI)
- Rank delta: 5
- Agent reasoning: The request is a minor usability bug affecting preference persistence for a Tier 5 customer, landing it in the lower-middle value band. The effort should be minimal (1-3) since it involves fixing state management or local storage within the frontend. Risk is 1 because there are no security, compliance, or legal implications, and it routes to UI as a visual/frontend behavior issue.

## req_011: Can we get a bulk-select checkbox in the list view
- Agent rank: 25 (value 4, effort 5, owner UI)
- Hand-labelled rank: 21 (value 4, effort 5, owner UI)
- Rank delta: 4
- Agent reasoning: This is a feature request from a Tier 6 customer to add a bulk-select checkbox and action bar in the list view, resulting in a moderate value score and an estimated effort of 5 for a small UI/frontend change. There are no security, legal, or compliance risks, so the risk score is 1. Because the request is specifically about interface behavior and frontend components, it routes to the UI team.

## req_012: Typo in the onboarding tooltip
- Agent rank: 27 (value 1, effort 1, owner UI)
- Hand-labelled rank: 23 (value 1, effort 1, owner UI)
- Rank delta: 4
- Agent reasoning: The request is a trivial typo fix in an onboarding tooltip from a Tier 10 customer, resulting in the lowest value and effort scores. There is no security, compliance, or legal risk involved, so the risk score is 1. Because the issue is a visual/frontend element (a tooltip), it routes to the UI team.

## req_009: Request: resizable columns in the data table
- Agent rank: 28 (value 1, effort 6, owner UI)
- Hand-labelled rank: 24 (value 2, effort 4, owner UI)
- Rank delta: 4
- Agent reasoning: The request comes from a Tier 9 customer, which places it in the lowest value band for a minor usability feature. Implementing drag-to-resize columns requires frontend code changes across the data table component, placing effort in the moderate range. There are no security, compliance, or legal implications, resulting in a minimum risk score, and the UI team is the appropriate owner.

## req_026: Suspicious login attempts from unknown IP ranges spiking
- Agent rank: 6 (value 9, effort 4, owner security)
- Hand-labelled rank: 9 (value 7, effort 4, owner security)
- Rank delta: 3
- Agent reasoning: The request comes from a Tier 2 customer reporting a potential active security threat involving suspicious brute-force activity, driving high value and a critical risk score. The effort is moderate as it requires investigation into logs and potential mitigation. Security is the appropriate owner to handle suspected attacks and unauthorized access attempts.

## req_025: Pen test found a reflected XSS in the search field
- Agent rank: 9 (value 8, effort 4, owner security)
- Hand-labelled rank: 12 (value 7, effort 5, owner security)
- Rank delta: 3
- Agent reasoning: This is a Tier 3 customer reporting a confirmed security vulnerability (reflected XSS) from an official penetration test report, making the risk score a 9 and routing it immediately to security despite being a localized UI/backend fix. The effort is moderate since it involves sanitizing the search query parameter in the results view. Value is high due to the customer tier and the critical nature of unaddressed security findings.

## req_007: Dashboard chart colors unreadable for colorblind users
- Agent rank: 4 (value 9, effort 4, owner UI)
- Hand-labelled rank: 6 (value 7, effort 3, owner UI)
- Rank delta: 2
- Agent reasoning: Contoso Ltd is a Tier 1 customer facing a core workflow accessibility barrier, making this high value. Addressing chart colors requires a small, well-scoped frontend change in the UI component layer. There are no security or compliance risks involved, so the risk score is low.

## req_010: Mobile nav menu covers the save button on small screens
- Agent rank: 5 (value 9, effort 4, owner UI)
- Hand-labelled rank: 3 (value 8, effort 3, owner UI)
- Rank delta: 2
- Agent reasoning: This is a high-value request because it comes from a Tier 1 customer and blocks a core workflow (saving edits) on mobile devices. The effort is low to moderate, involving a targeted frontend CSS or layout fix in a single component. There are no security, compliance, or legal risks involved, so the risk score is low.

## req_018: Need a webhook event for subscription downgrades
- Agent rank: 17 (value 6, effort 5, owner backend)
- Hand-labelled rank: 15 (value 5, effort 3, owner backend)
- Rank delta: 2
- Agent reasoning: This is a feature request from a Tier 4 customer for a missing billing webhook, which earns a moderate value score due to workflow impact. The effort is moderate as it involves updating backend subscription event triggers and API payloads. The risk score is 1 because there is no security, compliance, or legal exposure.

