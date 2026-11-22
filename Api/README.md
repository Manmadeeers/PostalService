# PostalService API

Express and TypeScript API for the PostalService project. PostgreSQL access is
managed through TypeORM. Schema synchronization is deliberately disabled: all
database changes must be represented by migrations.

## Local development

From the repository root:

```bash
docker compose up -d database mailpit
cd Api
npm install
npm run migration:run
npm run dev
```

The API listens at `http://127.0.0.1:3000` by default. Mailpit is available at
`http://127.0.0.1:8025`. Configuration and local secrets are read from the
repository root `.env`; `.env.example` documents every required value.

## Authentication endpoints

| Method | Endpoint | Authentication | Purpose |
| --- | --- | --- | --- |
| `POST` | `/auth/register` | No | Register and send a verification email |
| `POST` | `/auth/confirm-email` | No | Verify an email using a one-time token |
| `POST` | `/auth/resend-verification-email` | No | Replace and resend the verification token |
| `POST` | `/auth/login` | No | Create a session and issue access/refresh tokens |
| `POST` | `/auth/refresh-token` | Refresh token | Rotate a refresh token and issue a new token pair |
| `POST` | `/auth/logout` | Bearer token | Revoke the current session |
| `POST` | `/auth/change-password` | Bearer token | Change password and revoke other sessions |
| `POST` | `/auth/forgot-password` | No | Send a one-time password-reset link |
| `POST` | `/auth/reset-password` | No | Reset password and revoke all sessions |
| `GET` | `/users/me` | Bearer token | Return the current user |
| `PATCH` | `/users/me` | Bearer token | Update the current user's profile |
| `GET` | `/health` | No | Check API and database health |

Passwords are hashed with scrypt. Refresh, verification, and password-reset
tokens are stored as SHA-256 hashes; plaintext token values only appear in the
response that issued them or in the corresponding email.

## Roles

Every user has either the `client` or `admin` role. Registration always creates
a client account, regardless of additional fields sent by the caller. Protected
routes should authenticate the request first and then use `requireRole(...)` or
`requireAdmin` from `src/middleware/authorize.ts`.

Roles are loaded from PostgreSQL for every authenticated request instead of
being trusted from the access token, so role changes take effect immediately.
To bootstrap an administrator, first register and verify the account, then run:

```bash
npm run user:promote-admin -- admin@example.com
```

## Profiles

Every client and administrator can read their profile with `GET /users/me` and
update `fullName`, `address`, or `phone` with `PATCH /users/me`. Supplying `null`
clears a field. The verified email address and role are intentionally read-only
through this endpoint; they use dedicated security and administration flows.

## Commands

```bash
npm run build
npm run lint
npm test
npm run migration:show
npm run migration:run
npm run migration:revert
npm run user:promote-admin -- admin@example.com
```
