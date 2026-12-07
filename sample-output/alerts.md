# Risk Alerts (risk score >= 9, synthetic data)

For admin review only. No automatic action is taken on these requests.

## req_028: Found an endpoint that returns other tenants' data when IDs are guessed
- Customer: Wingtip Toys (tier 6)
- Risk score: 10/10
- Value: 8/10, Effort: 6/10
- Routed to: security
- Reasoning: This is a confirmed IDOR vulnerability allowing cross-tenant data access, which warrants the maximum risk score of 10 and immediate security routing. Although the customer is Tier 6, the severity of the data exposure elevates the overall value score to 8 due to the high business impact of the bug. The effort is estimated at a moderate 6 to properly scope, fix, and test tenant authorization on the backend endpoint.

## req_027: GDPR data deletion request submitted 45 days ago still not processed
- Customer: Proseware Inc (tier 4)
- Risk score: 10/10
- Value: 6/10, Effort: 3/10
- Routed to: security
- Reasoning: This request involves an unresolved GDPR erasure request that is past due, representing a critical compliance and regulatory deadline breach (risk_score 10). The customer is a Tier 4 account with a real compliance impact, justifying a moderate value score of 6. The effort is scored at 3 as it likely involves investigating data processing logs and manually processing or fixing the deletion pipeline. It routes to security because it directly concerns GDPR compliance and data privacy.

## req_025: Pen test found a reflected XSS in the search field
- Customer: Blue Yonder Airlines (tier 3)
- Risk score: 9/10
- Value: 8/10, Effort: 4/10
- Routed to: security
- Reasoning: A confirmed reflected XSS vulnerability discovered during a pen test represents an active security concern and merits a high risk score of 9. Because the request originates from a Tier 3 customer with potential workflow and safety implications, the value is set to 8. It is routed to the security team as the primary owner to triage and coordinate the fix despite the UI component involvement.

## req_026: Suspicious login attempts from unknown IP ranges spiking
- Customer: Adventure Works (tier 2)
- Risk score: 9/10
- Value: 8/10, Effort: 3/10
- Routed to: security
- Reasoning: This request comes from a Tier 2 customer experiencing suspicious authentication activity, granting it a high value score due to potential churn risk. The effort is low to moderate because it involves initial log analysis and investigation rather than a major code change. The risk score is high (9-10) due to a suspected targeted attack and potential security exposure, routing it directly to the security team.

## req_030: Employee laptop with cached credentials was stolen
- Customer: Tailspin Toys (tier 6)
- Risk score: 9/10
- Value: 6/10, Effort: 2/10
- Routed to: security
- Reasoning: This is a Tier 6 customer reporting a confirmed security incident involving a stolen device with active cached credentials and valid refresh tokens. The risk score is 9 because it involves potential unauthorized access and data exposure requiring immediate credential revocation. Effort is low (2) as it primarily involves administrative session termination.

