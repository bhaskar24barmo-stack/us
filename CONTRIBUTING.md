# Contributing to ONLYUS

Thanks for your interest in improving ONLYUS. The project is intended to be deployed by an individual couple, with each deployment using its own Supabase project and credentials.

## Before you begin

- Check the issue tracker and current roadmap before starting a large change.
- For security-sensitive changes (authentication, pairing, RLS, private storage, calls, or notifications), explain the threat model and add a regression test where practical.
- Keep personal data out of commits. Use fictional examples such as `partner@example.com`; never include production emails, tokens, private media, service-role keys, keystore files, or database dumps.
- Do not loosen invite-only access or row-level security to make local development easier.

## Local development

Follow [`onlyus/README.md`](onlyus/README.md) and copy `onlyus/.env.example` to `onlyus/.env.local`. Use a dedicated test Supabase project, not a production deployment.

```bash
cd onlyus
npm ci
npm run typecheck
npm test
npm run lint
npm run build
```

## Pull requests

Keep changes focused, describe user-visible behavior and security implications, list the checks you ran, and include screenshots for visual changes when useful. Database changes should be additive where possible, have a new ordered migration, and include relevant RLS tests. Never apply a contributor's migration directly to a live deployment without review and explicit authorization.

## License status

The repository currently has no selected license. Until the maintainer adds one, contributions do not imply permission to reuse, redistribute, or modify this software. Please do not add a license on the maintainer's behalf.
