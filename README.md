# Pastebin Lite

A Next.js paste-sharing application with persistent PostgreSQL storage, optional expiry/view limits, burn-after-read, title/language metadata, syntax highlighting, user authentication (login, signup, session management), a user paste dashboard, and a persisted light/dark theme.

## Local setup

1. Copy `.env.example` to `.env.local` and provide a direct Neon `DATABASE_URL`. Optionally provide `DATABASE_URL_POOLED` for local/Vercel request traffic; Drizzle continues using the direct URL for migrations.
2. Install dependencies: `npm.cmd install` (on PowerShell systems where `npm` is blocked by execution policy).
3. Review generated changes with `npm.cmd run db:generate`, then apply pending migrations with `npm.cmd run db:migrate`.
4. Start the app: `npm.cmd run dev`.

The committed migrations are incremental:
- `0000`: creates the original `pastes` table.
- `0001`: adds `title` and `language` with defaults.
- `0002`: adds `users`, `sessions` tables, and associates pastes with `user_id`.

Do not edit a migration that may already have been applied; make a new migration for every later schema change.

- `0003` supports managed user IDs on pastes and account deletion records.
- `0004` adds per-account password request counters. Apply it before switching traffic.

## Authentication and deployment

Set the following values in each Vercel environment before building.

- `NEON_AUTH_BASE_URL` is the HTTPS endpoint from the matching Neon Auth branch, including its auth path. Both the SDK and password routes use this server-only value.
- `NEON_AUTH_COOKIE_SECRET` must be fresh and private. Generate it with `openssl rand -hex 32`. Never reuse the old fallback. Rotation invalidates existing signed session caches.
- `NEON_AUTH_TRUSTED_ORIGIN` must match the exact public origin, including scheme and port. Register the same origin in Neon. Use http://localhost:3000 locally. Use an isolated auth branch and matching origin for previews.
- Configure the database URLs as above. Run `npm run db:migrate` with the direct URL. Builds do not apply migrations.

Sign-in and registration use Neon Auth under `/auth`. The profile page requires a session. The password routes use the registered email unchanged. Neon generates the code, enforces expiry and consumes the code during password reset. The current-password method also updates Neon. No SMTP credentials or local password hashes are needed for this flow.

The profile endpoints allow one send per minute and five submissions per ten minutes per account. Keep provider limits enabled for direct Auth endpoints. After a change the app requests session revocation. If cleanup is unconfirmed, review active sessions. Cached session data can remain visible for up to 30 seconds.

## Verification

Run `npm test` for local checks. Set `TEST_DATABASE_URL` only to a migrated disposable PostgreSQL database for database-backed cases. The managed-password test uses an in-memory provider and captures the code without sending email.

After release, use a dedicated account and two browser sessions. Confirm a real email arrives, no code appears in the send response, wrong and expired codes fail, and only a valid code changes the password. Check that replay fails, the new password works in a clean browser, the old password fails, and other sessions lose access. Repeat with the current-password form. Verify the registered email alias and the resend cooldown. Do not record codes, cookies or credentials.
