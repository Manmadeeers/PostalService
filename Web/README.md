# PostalService Web

React and TypeScript client for the PostalService account workflow. It covers
registration with optional profile details, email verification and resend,
login, session refresh, logout, forgot/reset password, profile management,
roles, authenticated password changes, client postal-item management, operator
item processing, and public tracking.

The contractor module adds moderated organization registration with XLSX
schedules, assigned-parcel and flight management, capacity monitoring, tariff
change requests, operator handoff, administration review, and persisted user
notifications.

## Local development

The API must be running first. From the repository root:

```bash
cd Web
npm install
npm run dev
```

The app uses `http://127.0.0.1:3000` by default. To use another API origin,
copy `.env.example` to `.env.local` and change `VITE_API_URL`.

The deployment image builds the client with `VITE_API_URL=/api`. Nginx serves
the generated files and proxies that path to the API, so the browser uses the
same HTTPS origin for both the UI and API. No frontend runtime container is
created.

## Localization

The interface supports English and Russian. English is the default, and the
selected language is saved in the browser. To change the product default later,
update `DEFAULT_LANGUAGE` in `src/i18n/config.ts`. Russian strings are kept in
`src/i18n/translations.ts`.

## Routes

| Route                     | Purpose                                   |
| ------------------------- | ----------------------------------------- |
| `/login`                  | Sign in and handle unverified accounts    |
| `/register`               | Create an account                         |
| `/contractor-register`    | Submit a contractor application and XLSX schedule |
| `/verify-email`           | Verification instructions and resend form |
| `/confirm-email?token=…`  | Confirm an email from the mail link       |
| `/forgot-password`        | Request a reset email                     |
| `/reset-password?token=…` | Choose a new password                     |
| `/account`                | Protected profile and password settings   |
| `/postal-items`           | Client item creation, listing, and history |
| `/operator`               | Operator office queue and item processing  |
| `/contractor`             | Contractor parcels, flights, schedule, and tariffs |
| `/tracking`               | Public tracking by tracking number        |
| `/admin`                  | Admin-only users, operators, offices, contractors, tariffs, and reports |

## Commands

```bash
npm run dev
npm run typecheck
npm run build
npm run preview
```
