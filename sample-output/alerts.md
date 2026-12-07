# Risk Alerts (risk score >= 9, synthetic data)

For admin review only. No automatic action is taken on these requests.

## req_028: Found an endpoint that returns other tenants' data when IDs are guessed
- Customer: Wingtip Toys (tier 6)
- Risk score: 10/10
- Value: 8/10, Effort: 6/10
- Routed to: security
- Reasoning: This is a critical Insecure Direct Object Reference (IDOR) vulnerability leading to cross-tenant data exposure, commanding the maximum risk score of 10. The value is rated high (8) because data breaches severely threaten customer trust and enterprise viability, despite Wingtip Toys being a Tier 6 customer. Effort is set to 6 for backend and authorization logic remediation across the affected endpoint. Security is assigned as the owner since vulnerabilities must be triaged and addressed by the security team first.

## req_027: GDPR data deletion request submitted 45 days ago still not processed
- Customer: Proseware Inc (tier 4)
- Risk score: 10/10
- Value: 7/10, Effort: 3/10
- Routed to: security
- Reasoning: The request involves an overdue GDPR data deletion which constitutes an unresolved compliance deadline past due, warranting a maximum risk score of 10. The effort is low as it likely requires a database/config lookup or manual execution, while value is high given the compliance risk and tier 4 customer impact. It is routed to security due to the GDPR compliance violation.

## req_030: Employee laptop with cached credentials was stolen
- Customer: Tailspin Toys (tier 6)
- Risk score: 10/10
- Value: 5/10, Effort: 2/10
- Routed to: security
- Reasoning: This is a Tier 6 customer reporting a stolen device with active cached credentials, which poses a severe, immediate risk of unauthorized access or data exposure. The risk score is a 10 due to potential PII/security breach, while the effort is low (2) since revoking sessions is a straightforward configuration or auth-management task. It is routed directly to security as the team that must act first.

## req_026: Suspicious login attempts from unknown IP ranges spiking
- Customer: Adventure Works (tier 2)
- Risk score: 9/10
- Value: 9/10, Effort: 4/10
- Routed to: security
- Reasoning: The request comes from a Tier 2 customer experiencing suspicious login spikes and potential targeting, yielding a high business and retention value of 9. The risk score is 9 due to the active nature of suspicious access attempts requiring immediate security team verification. Effort is rated 4 as it involves log analysis and investigation by the security team. Routing is strictly set to security as it pertains to auth and threat analysis.

## req_025: Pen test found a reflected XSS in the search field
- Customer: Blue Yonder Airlines (tier 3)
- Risk score: 9/10
- Value: 8/10, Effort: 4/10
- Routed to: security
- Reasoning: A third-party pen test report confirming a reflected XSS vulnerability warrants a high risk score due to potential exploit vectors. The request comes from a Tier 3 customer, granting it strong business value. Although the fix itself is a localized code change, the security team must triage and oversee the vulnerability before UI or backend implements the patch.

