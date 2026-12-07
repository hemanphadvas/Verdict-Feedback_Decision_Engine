# Risk Alerts (risk score >= 9, synthetic data)

For admin review only. No automatic action is taken on these requests.

## req_027: GDPR data deletion request submitted 45 days ago still not processed
- Customer: Proseware Inc (tier 4)
- Risk score: 10/10
- Value: 7/10, Effort: 3/10
- Routed to: security
- Reasoning: The request involves an overdue GDPR data deletion which constitutes an unresolved legal and compliance deadline past due, warranting the maximum risk score of 10. A Tier 4 customer experiencing regulatory compliance failures gives this a moderate-high value of 7. The effort is low (3) as it involves verifying and completing a specific data erasure process.

## req_028: Found an endpoint that returns other tenants' data when IDs are guessed
- Customer: Wingtip Toys (tier 6)
- Risk score: 10/10
- Value: 8/10, Effort: 7/10
- Routed to: security
- Reasoning: This is a critical Insecure Direct Object Reference (IDOR) vulnerability involving confirmed cross-tenant data exposure, resulting in the maximum risk score of 10. Although the customer is Tier 6, the severity of the security issue warrants high value (8) and requires backend/security code remediation. It is routed to the security team because they must handle and triage the vulnerability first.

## req_026: Suspicious login attempts from unknown IP ranges spiking
- Customer: Adventure Works (tier 2)
- Risk score: 9/10
- Value: 9/10, Effort: 4/10
- Routed to: security
- Reasoning: The request comes from a Tier 2 customer reporting a potential active security threat involving suspicious brute-force activity, driving high value and a critical risk score. The effort is moderate as it requires investigation into logs and potential mitigation. Security is the appropriate owner to handle suspected attacks and unauthorized access attempts.

## req_025: Pen test found a reflected XSS in the search field
- Customer: Blue Yonder Airlines (tier 3)
- Risk score: 9/10
- Value: 8/10, Effort: 4/10
- Routed to: security
- Reasoning: This is a Tier 3 customer reporting a confirmed security vulnerability (reflected XSS) from an official penetration test report, making the risk score a 9 and routing it immediately to security despite being a localized UI/backend fix. The effort is moderate since it involves sanitizing the search query parameter in the results view. Value is high due to the customer tier and the critical nature of unaddressed security findings.

## req_030: Employee laptop with cached credentials was stolen
- Customer: Tailspin Toys (tier 6)
- Risk score: 9/10
- Value: 5/10, Effort: 2/10
- Routed to: security
- Reasoning: The request involves a stolen laptop with active cached credentials and potential valid refresh tokens, presenting an active security risk requiring immediate session revocation. The effort is low (1-3) since it involves standard access control and session management operations. The value is moderate given the Tier 6 customer standing, but the critical risk score pushes it to the top tier for immediate admin attention.

