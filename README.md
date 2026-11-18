# Personal Budget

React (Vite) frontend and Hono API on a single Cloudflare Worker, with D1 (SQLite) storage.

- URL: https://personal-budget.kazarinp.workers.dev
- Code: https://github.com/Paul-Kazarin/personal_budget (main)

## Setup
```
npm install
npm run db:migrate:local
```

## Develop
Run in two terminals:
```
npm run dev:api   # API on :8787 (needs dist/ to exist: run `npx vite build` once)
npm run dev       # frontend on :5173, proxies /api to :8787
```

## Deploy
```
npx wrangler login
npx wrangler d1 create budget-db     # paste database_id into wrangler.jsonc
npm run db:migrate:remote
npm run deploy
```

## Importing transactions

Use the "Import transactions" button, choose (or add) the bank account, and upload a bank CSV. Two layouts are supported:

- `Posted Date`, `Payee` or `Description`, `Amount`, and optionally `Reference Number`.
- `Posted Date`, `Description` or `Payee`, `Debit`, `Credit` (card exports). Debits become expenses and credits become income. `Card No.` is used if present.

Rows are dated by `Posted Date`. Already-imported rows are skipped on re-import: by the bank's reference number when the file has one, otherwise by a generated key built from the posted date, card number, description and amount.

Then assign categories, tick "Suspicious" where needed, and import.

### Suspicious transaction emails

Flagged transactions are emailed through [Resend](https://resend.com) (free tier). The transactions are saved even if the email fails.

1. Create a Resend account and an API key.
2. Set `SUSPICIOUS_EMAIL_TO` in `wrangler.jsonc` to the email address you signed up to Resend with. Without a verified domain, Resend only delivers to that address.
3. Store the key as a secret: `npx wrangler secret put RESEND_API_KEY`.
4. Optional: for local testing, add `RESEND_API_KEY=...` and `SUSPICIOUS_EMAIL_TO=...` to `.dev.vars`.

To send from your own address or to other recipients, verify a domain in Resend and set `EMAIL_FROM`.

## Authentication (Cloudflare Access)

Access blocks unauthenticated visitors at Cloudflare's edge. The Worker also verifies the Access JWT on every `/api` request and rejects calls without a valid one. If the settings below are missing, the API returns 500 instead of running open.

1. Cloudflare dashboard > Workers & Pages > `personal-budget` > Settings > Domains & Routes. On the `workers.dev` row, enable Cloudflare Access. This creates an Access application.
2. Zero Trust > Access > Applications > that application > edit the policy. Allow only your email (or an email list).
3. Copy the Application Audience (AUD) tag from the application, and your team domain (`<team>.cloudflareaccess.com`) from Zero Trust > Settings > Custom Pages.
4. Put both in the `vars` block of `wrangler.jsonc`, then `npm run deploy`.

For local development, create `.dev.vars` (git-ignored) containing:
```
DISABLE_AUTH=true
```
Never set `DISABLE_AUTH` in production.
