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
| `GET` | `/postal-items/types` | Client bearer token | List active postal item types |
| `GET` | `/post-offices` | Client bearer token | List post offices available to clients |
| `POST` | `/postal-items` | Client bearer token | Create a postal item as the current user |
| `GET` | `/postal-items` | Client bearer token | List the client's sent and received items |
| `GET` | `/postal-items/:id` | Participant bearer token | Return an item and its tracking history |
| `POST` | `/postal-items/:id/cancel` | Sender bearer token | Cancel an item that is still `created` |
| `GET` | `/tracking/:trackingNumber` | No | Return privacy-safe public tracking data |
| `GET` | `/operator/dashboard` | Operator bearer token | Return office and operational summary |
| `GET` | `/operator/postal-items` | Operator bearer token | List the assigned office's item queue |
| `GET` | `/operator/postal-items/:id` | Operator bearer token | Return an accessible item and audit history |
| `PATCH` | `/operator/postal-items/:id/status` | Operator bearer token | Apply an office-authorized status transition |
| `GET` | `/admin/users` | Admin bearer token | Filter and list users |
| `PATCH` | `/admin/users/:id/email` | Admin bearer token | Change a user's email |
| `PATCH` | `/admin/users/:id/password` | Admin bearer token | Reset a user's password |
| `PATCH` | `/admin/users/:id/role` | Admin bearer token | Change a user's role |
| `PATCH` | `/admin/users/:id/office` | Admin bearer token | Assign an operator to a post office |
| `DELETE` | `/admin/users/:id` | Admin bearer token | Delete a user with safety checks |
| `GET`, `POST` | `/admin/operators` | Admin bearer token | List or provision operator accounts |
| `PATCH`, `DELETE` | `/admin/operators/:id` | Admin bearer token | Update or safely delete an operator |
| `GET`, `POST` | `/admin/offices` | Admin bearer token | List or create post offices |
| `PATCH`, `DELETE` | `/admin/offices/:id` | Admin bearer token | Update or delete a post office |
| `GET` | `/admin/reports/export` | Admin bearer token | Export CSV, XLSX, or PDF reports |
| `GET` | `/health` | No | Check API and database health |

Passwords are hashed with scrypt. Refresh, verification, and password-reset
tokens are stored as SHA-256 hashes; plaintext token values only appear in the
response that issued them or in the corresponding email.

## Roles

Every user has the `client`, `operator`, `support`, or `admin` role. Registration always creates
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

Every authenticated user can read their profile with `GET /users/me` and update
`fullName`, `address`, or `phone` with `PATCH /users/me`. Supplying `null` clears
a field. The verified email address and role are intentionally read-only through
this endpoint; they use dedicated security and administration flows.

## Postal items

Clients create postal items using server-provided type and office identifiers.
The authenticated client is always recorded as the sender; sender IDs, tracking
numbers, and initial statuses supplied by callers are ignored. Creation writes
both the item and its first tracking event in one transaction.

`GET /postal-items` accepts `scope=sent|received|all`, an optional `status`, an
optional partial `tracking` value, and `page`/`limit` pagination. Full item data
is available only to the sender and a recipient linked through a verified email
address. If the recipient registers later, their existing items are linked when
they verify that address.

Only the sender can cancel an item, and only while its status is `created`.
Public tracking contains status, type, office postal indexes, and event times,
but never participant contact data, event comments, or employee identities.

## Operator workflow

Operator endpoints require the `operator` role and an assigned post office.
Queues are scoped to items originating from, currently at, or incoming to that
office. The queue accepts optional `status`, partial `tracking`, `participant`,
and `direction=all|current|incoming|outgoing` filters plus `page`/`limit`
pagination. Responses include the transitions that the current operator is
allowed to apply at their office.

The supported operator workflow is:

```text
created -> accepted | rejected
accepted -> in_transit | returned
in_transit -> ready_for_pickup | returned
ready_for_pickup -> collected
```

Rejected and returned items require a comment. Status changes lock the item and
update its status, current office, and audit event in one transaction. Sender
and recipient notifications are attempted after commit, so mail failures do not
roll back operational state. Operators referenced by audit events cannot be
deleted through the administration API.

## Administration

Administrators can search and manage users, assign operators to post offices,
create and maintain post offices, and export administrative reports in CSV,
XLSX, or PDF format. The API prevents administrators from deleting or demoting
themselves and preserves the final administrator account.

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
