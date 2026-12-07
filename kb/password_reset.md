# Password Reset & Login Issues (synthetic KB article)

If a user cannot log in or has forgotten their password, they can reset it
themselves from the login screen by clicking "Forgot password?" and
following the emailed reset link, which is valid for 30 minutes.

If SSO is enabled for the account, password resets are handled by the
customer's identity provider (Okta, Azure AD, Google Workspace), not by
us — direct the user to their IT admin instead of resetting locally.

Common causes of login failures:
- Reset email landing in spam/quarantine — ask the user to check there.
- Clock skew on the user's device breaking SSO token validation.
- Account locked after 5 failed attempts — unlocks automatically after 15
  minutes, or an admin can unlock it immediately from Settings > Users.

This is self-service and does not require engineering involvement.
