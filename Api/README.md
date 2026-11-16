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
| `GET` | `/health` | No | Check API and database health |

Passwords are hashed with scrypt. Refresh, verification, and password-reset
tokens are stored as SHA-256 hashes; plaintext token values only appear in the
response that issued them or in the corresponding email.

## Commands

```bash
npm run build
npm run lint
npm test
npm run migration:show
npm run migration:run
npm run migration:revert
```
