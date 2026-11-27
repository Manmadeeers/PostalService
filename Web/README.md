# PostalService Web

React and TypeScript client for the PostalService account workflow. It covers
registration with optional profile details, email verification and resend,
login, session refresh, logout, forgot/reset password, profile management,
roles, authenticated password changes, client postal-item management, operator
item processing, and public tracking.

## Local development

The API must be running first. From the repository root:

```bash
cd Web
npm install
npm run dev
```

The app uses `http://127.0.0.1:3000` by default. To use another API origin,
copy `.env.example` to `.env.local` and change `VITE_API_URL`.

## Routes

| Route                     | Purpose                                   |
| ------------------------- | ----------------------------------------- |
| `/login`                  | Sign in and handle unverified accounts    |
| `/register`               | Create an account                         |
| `/verify-email`           | Verification instructions and resend form |
| `/confirm-email?token=…`  | Confirm an email from the mail link       |
| `/forgot-password`        | Request a reset email                     |
| `/reset-password?token=…` | Choose a new password                     |
| `/account`                | Protected profile and password settings   |
| `/postal-items`           | Client item creation, listing, and history |
| `/operator`               | Operator office queue and item processing  |
| `/tracking`               | Public tracking by tracking number        |
| `/admin`                  | Admin-only users, operators, offices, and reports |

## Commands

```bash
npm run dev
npm run typecheck
npm run build
npm run preview
```
