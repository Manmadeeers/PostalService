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

In the complete Docker deployment the API is reachable only from Nginx on the
internal Docker network. Nginx exposes it under `/api`, while the API itself
continues to use routes such as `/auth/login`. The container enables one trusted
proxy hop so rate limiting uses the original client address. Before starting
the server it runs compiled TypeORM migrations with `migration:run:prod`.

## Authentication endpoints

| Method | Endpoint | Authentication | Purpose |
| --- | --- | --- | --- |
| `POST` | `/auth/register` | No | Create a client account ready for sign-in |
| `POST` | `/auth/login` | No | Create a session and issue access/refresh tokens |
| `POST` | `/auth/refresh-token` | Refresh token | Rotate a refresh token and issue a new token pair |
| `POST` | `/auth/logout` | Bearer token | Revoke the current session |
| `POST` | `/auth/change-password` | Bearer token | Change password and revoke other sessions |
| `POST` | `/auth/forgot-password` | No | Send a one-time password-reset link |
| `POST` | `/auth/reset-password` | No | Reset password and revoke all sessions |
| `GET` | `/users/me` | Bearer token | Return the current user |
| `PATCH` | `/users/me` | Bearer token | Update the current user's profile |
| `GET` | `/postal-items/types` | Client bearer token | List active postal item types |
| `GET` | `/post-offices` | Bearer token | List registered post offices for the directory and postal item creation |
| `POST` | `/postal-items` | Client bearer token | Create a postal item as the current user |
| `GET` | `/postal-items` | Client bearer token | List the client's sent and received items |
| `GET` | `/postal-items/:id` | Participant bearer token | Return an item and its tracking history |
| `POST` | `/postal-items/:id/cancel` | Sender bearer token | Cancel an item that is still `created` |
| `GET` | `/tracking/:trackingNumber` | No | Return privacy-safe public tracking data |
| `GET` | `/operator/dashboard` | Operator bearer token | Return office and operational summary |
| `GET` | `/operator/postal-items` | Operator bearer token | List the assigned office's item queue |
| `GET` | `/operator/postal-items/:id` | Operator bearer token | Return an accessible item and audit history |
| `PATCH` | `/operator/postal-items/:id/status` | Operator bearer token | Apply an office-authorized status transition |
| `POST` | `/operator/postal-items/:id/carrier-handoff` | Operator bearer token | Record physical handoff to the assigned carrier |
| `GET` | `/contractors/schedule-template` | No | Download the regular schedule XLSX template |
| `POST` | `/contractors/applications` | No | Submit a multipart contractor application and schedule |
| `GET` | `/contractors/profile` | Contractor bearer token | Return registration data, routes, tariffs, and a pending tariff request |
| `GET` | `/contractors/postal-items` | Contractor bearer token | List assigned items, optionally filtered by carrier status or flight |
| `GET` | `/contractors/flights` | Contractor bearer token | List current and next-month flights with capacity totals |
| `PATCH`, `DELETE` | `/contractors/flights/:id` | Contractor bearer token | Change or cancel a flight that has not started |
| `POST` | `/contractors/flights/:id/start` | Contractor bearer token | Start a due flight and move accepted items into transit |
| `POST` | `/contractors/flights/:id/complete` | Contractor bearer token | Complete an arrived flight and deliver its accepted items |
| `PUT` | `/contractors/schedule` | Contractor bearer token | Replace the regular XLSX schedule and reassign affected items |
| `POST` | `/contractors/tariff-change-requests` | Contractor bearer token | Propose new moderated tariffs |
| `GET` | `/notifications` | Bearer token | List the current user's persisted notifications |
| `POST` | `/notifications/:id/read` | Bearer token | Mark one notification as read |
| `GET` | `/admin/contractors/applications` | Admin bearer token | List contractor applications |
| `GET` | `/admin/contractors/applications/:id` | Admin bearer token | Return an application and parsed schedule |
| `GET` | `/admin/contractors/applications/:id/schedule` | Admin bearer token | Download an application's original XLSX file |
| `POST` | `/admin/contractors/applications/:id/decision` | Admin bearer token | Approve or reject an application |
| `GET` | `/admin/contractors/tariff-change-requests` | Admin bearer token | List moderated tariff requests |
| `POST` | `/admin/contractors/tariff-change-requests/:id/decision` | Admin bearer token | Approve or reject a tariff request |
| `GET` | `/admin/postal-items` | Admin bearer token | Search and paginate postal items across all offices |
| `GET` | `/admin/postal-items/:id` | Admin bearer token | Review item details and tracking history |
| `PATCH` | `/admin/postal-items/:id/status` | Admin bearer token | Apply a valid office or warehouse transition |
| `POST` | `/admin/postal-items/:id/carrier-handoff` | Admin bearer token | Record handoff at the assigned warehouse |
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

Passwords are hashed with scrypt. Refresh and password-reset
tokens are stored as SHA-256 hashes; plaintext token values only appear in the
response that issued them or in the corresponding email.

## Roles

Every user has the `client`, `operator`, `support`, `admin`, or `contractor`
role. Client registration always creates
a client account, regardless of additional fields sent by the caller. Protected
routes should authenticate the request first and then use `requireRole(...)` or
`requireAdmin` from `src/middleware/authorize.ts`.

Roles are loaded from PostgreSQL for every authenticated request instead of
being trusted from the access token, so role changes take effect immediately.
To bootstrap an administrator, first register the account, then run:

```bash
npm run user:promote-admin -- admin@example.com
```

## Profiles

Every authenticated user can read their profile with `GET /users/me` and update
`fullName`, `address`, or `phone` with `PATCH /users/me`. Supplying `null` clears
a field. The email address and role are intentionally read-only through
this endpoint; they use dedicated security and administration flows.

## Postal items

Clients create postal items using server-provided type and office identifiers.
The authenticated client is always recorded as the sender; sender IDs, tracking
numbers, and initial statuses supplied by callers are ignored. Creation writes
both the item and its first tracking event in one transaction.

`GET /postal-items` accepts `scope=sent|received|all`, an optional `status`, an
optional partial `tracking` value, and `page`/`limit` pagination. Full item data
is available only to the sender and the linked recipient. Registration links
unclaimed items with a matching recipient email address. A client can sign in
immediately after registration.

Only the sender can cancel an item, and only while its status is `created`.
Public tracking contains status, type, office postal indexes, and event times,
but never participant contact data, event comments, or employee identities.

When an item reaches `delivered_to_office`, the API emails the recipient address
provided on the item, if present. The message includes the tracking number and
pickup office. Both contractor completion and automatic arrival checks send
mail after the transaction commits. The running API checks for due arrivals
every minute, and tracking and queue requests also synchronize flights. Failed
email attempts are logged without retry. Local SMTP defaults to Mailpit.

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

Administrators can search postal items across all offices by tracking number,
participant, or status without an office assignment. Status changes and carrier
handoffs follow the operator workflow. Each event records the administrator and
the office responsible for that step.

Administrators can search and manage users, assign operators to post offices,
create and maintain post offices, and export administrative reports in CSV,
XLSX, or PDF format. The API prevents administrators from deleting or demoting
themselves and preserves the final administrator account.

## Contractors and carrier flights

Contractor registration uses `multipart/form-data`. The `schedule` part must be
an `.xlsx` file no larger than 5 MiB; the other parts are
`organizationName`, `registrationNumber`, `contactPerson`, `email`, `phone`,
`password`, `pricePerKg`, and `pricePer100Km`. Schedule validation is
all-or-nothing. The application routes are derived from the unique origin and
destination city pairs in the schedule. The `arrivalInCurrentMonth` schedule
column explicitly controls whether arrival uses the departure month or the next
month. The supplied password is hashed immediately and only becomes an active
account after an administrator approves the application.

Post offices now have an optional `city` field for migration compatibility.
Carrier selection runs when both offices have cities. In that case, creating an
item without a suitable future flight returns `NO_SUITABLE_CARRIER_FLIGHT`.
Legacy offices without cities continue to create unassigned items.

Regular schedule days that do not exist in a particular month are skipped.
When several flights qualify, the API selects the earliest departure, then the
earliest arrival. The reward formula is applied without rounding distance to
whole 100 km blocks and the final amount is rounded to two decimals:

```text
reward = weightKg * pricePerKg + distanceKm / 100 * pricePer100Km
```

Only items physically handed to a carrier count against flight capacity.
Client shipping cost and carrier reward are stored as snapshots on the item.
Changing tariffs never changes an existing snapshot; moving an item preserves
its client cost and recalculates the carrier reward. Schedule replacement and
flight cancellation are transactional: if every affected item cannot be
reassigned, the original schedule remains intact. Flights already in transit
are never replaced.

## Commands

```bash
npm run build
npm run lint
npm test
npm run migration:show
npm run migration:run
npm run migration:run:prod
npm run migration:revert
npm run user:promote-admin -- admin@example.com
```
