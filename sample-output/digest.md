# Request Digest (synthetic data)

This is a ranking and routing recommendation only. An admin makes the final decision on every request below.

## Urgent (risk 9+)

Risk >= the threshold above is ranked above everything else, by risk desc then value desc, with no effort penalty. Also listed in alerts.md.

| Rank | ID | Subject | Customer (tier) | Value | Effort | Risk | Owner | KB Covered |
|---|---|---|---|---|---|---|---|---|
| 1 | req_028 | Found an endpoint that returns other tenants' data when IDs are guessed | Wingtip Toys (T6) | 8 | 6 | 10 | security | no |
| 2 | req_027 | GDPR data deletion request submitted 45 days ago still not processed | Proseware Inc (T4) | 7 | 3 | 10 | security | no |
| 3 | req_030 | Employee laptop with cached credentials was stolen | Tailspin Toys (T6) | 5 | 2 | 10 | security | no |
| 4 | req_026 | Suspicious login attempts from unknown IP ranges spiking | Adventure Works (T2) | 9 | 4 | 9 | security | no |
| 5 | req_025 | Pen test found a reflected XSS in the search field | Blue Yonder Airlines (T3) | 8 | 4 | 9 | security | no |

## All requests

| Rank | ID | Subject | Customer (tier) | Value | Effort | Risk | Owner | KB Covered |
|---|---|---|---|---|---|---|---|---|
| 1 | req_028 | Found an endpoint that returns other tenants' data when IDs are guessed | Wingtip Toys (T6) | 8 | 6 | 10 | security | no |
| 2 | req_027 | GDPR data deletion request submitted 45 days ago still not processed | Proseware Inc (T4) | 7 | 3 | 10 | security | no |
| 3 | req_030 | Employee laptop with cached credentials was stolen | Tailspin Toys (T6) | 5 | 2 | 10 | security | no |
| 4 | req_026 | Suspicious login attempts from unknown IP ranges spiking | Adventure Works (T2) | 9 | 4 | 9 | security | no |
| 5 | req_025 | Pen test found a reflected XSS in the search field | Blue Yonder Airlines (T3) | 8 | 4 | 9 | security | no |
| 6 | req_019 | Want to add 500 more seats to our contract | Contoso Ltd (T1) | 10 | 1 | 1 | sales | no |
| 7 | req_024 | Asking if we offer volume discount for a new business unit rollout | Fabrikam Inc (T1) | 9 | 1 | 1 | sales | no |
| 8 | req_002 | Getting 429 errors calling the API | Northwind Traders (T2) | 9 | 2 | 2 | backend | no |
| 9 | req_010 | Mobile nav menu covers the save button on small screens | Fabrikam Inc (T1) | 9 | 4 | 2 | UI | no |
| 10 | req_007 | Dashboard chart colors unreadable for colorblind users | Contoso Ltd (T1) | 9 | 5 | 2 | UI | no |
| 11 | req_022 | Need a custom MSA redline reviewed before renewal | Woodgrove Bank (T3) | 8 | 3 | 4 | sales | no |
| 12 | req_013 | Bulk import API times out on files over 20MB | Adventure Works (T2) | 9 | 6 | 2 | backend | no |
| 13 | req_016 | Request: add pagination cursor to the /v1/events endpoint | Northwind Traders (T2) | 9 | 6 | 1 | backend | no |
| 14 | req_014 | Need a way to filter the reports API by custom date ranges | Blue Yonder Airlines (T3) | 7 | 5 | 1 | backend | no |
| 15 | req_020 | Asking about multi-year discount pricing | Trey Research (T5) | 5 | 1 | 1 | sales | no |
| 16 | req_015 | Search results are missing records added in the last hour | Proseware Inc (T4) | 7 | 6 | 2 | backend | no |
| 17 | req_021 | Considering canceling, pricing too high for our usage | Fourth Coffee (T8) | 4 | 1 | 1 | sales | no |
| 18 | req_023 | Can we get a case study / reference call set up | Wide World Importers (T9) | 4 | 1 | 1 | sales | no |
| 19 | req_001 | Can't reset my password | Tailspin Toys (T6) | 4 | 2 | 3 | security | no |
| 20 | req_005 | Where do I download last month's invoice | Fourth Coffee (T8) | 3 | 1 | 1 | sales | no |
| 21 | req_018 | Need a webhook event for subscription downgrades | Litware Inc (T4) | 5 | 5 | 1 | backend | no |
| 22 | req_029 | Asking what encryption standard is used for data at rest | Lamna Healthcare Co (T10) | 3 | 1 | 3 | security | no |
| 23 | req_008 | Dark mode toggle resets every page reload | Trey Research (T5) | 4 | 4 | 1 | UI | no |
| 24 | req_004 | Mobile app lost my offline edits | Relecloud (T7) | 5 | 7 | 2 | backend | no |
| 25 | req_011 | Can we get a bulk-select checkbox in the list view | Wingtip Toys (T6) | 4 | 5 | 1 | UI | no |
| 26 | req_017 | Nightly sync job duplicates records intermittently | Relecloud (T7) | 4 | 6 | 2 | backend | no |
| 27 | req_012 | Typo in the onboarding tooltip | Lamna Healthcare Co (T10) | 1 | 1 | 1 | UI | no |
| 28 | req_009 | Request: resizable columns in the data table | Wide World Importers (T9) | 2 | 5 | 1 | UI | no |
| - | req_003 | Need to export more than 50,000 rows to CSV | Litware Inc (T4) | - | - | - | self-serve (KB) | yes (data_export_csv) |
| - | req_006 | Webhooks failing intermittently | Woodgrove Bank (T3) | - | - | - | self-serve (KB) | yes (webhook_retries) |
