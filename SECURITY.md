# Security policy

ONLYUS handles highly sensitive relationship messages, images, and personal notes. Treat security reports and test data accordingly.

## Reporting a vulnerability

Please do not open a public issue containing exploit details, personal information, credentials, production URLs with sensitive parameters, or user data. Contact the repository maintainer privately through the GitHub profile/contact method and include:

- A concise description and impact.
- A minimal reproduction using a disposable environment and fictional accounts.
- The affected version or commit and any safe mitigation.

Allow time for a fix before publishing details. Do not access, alter, or retain data belonging to other users.

## Deployment guidance

- Use a separate Supabase project for each couple/deployment.
- Keep Supabase service-role keys, LiveKit secrets, TURN shared secrets, VAPID private keys, FCM service-account JSON, Android keystores, and their passwords server-side and out of Git.
- RLS and invite-only authorization are security boundaries. Verify them before enabling a deployment.
- The browser app only needs publishable/public client configuration; never put privileged keys in `VITE_*` variables.
- Do not test against a production database without explicit authorization and a verified backup.

The project has not yet published a supported-version or response-time commitment.
