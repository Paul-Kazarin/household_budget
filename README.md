# Personal Budget

React (Vite) frontend and Hono API on a single Cloudflare Worker, with D1 (SQLite) storage.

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
