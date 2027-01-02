# Financial Dashboard

*Formerly called Household Budget. The old name still appears in a few technical places that were left alone on purpose so nothing breaks: the Worker name and address (`household-budget`, `https://household-budget.<name>.workers.dev`), the GitHub repository `household_budget`, the `personal-budget` Worker of the maintainer's own copy, and the Cloudflare Access application and API tokens of copies set up before the rename.*


React (Vite) frontend and Hono API on a single Cloudflare Worker, with D1 (SQLite) storage.

- URL: https://personal-budget.kazarinp.workers.dev
- Code: https://github.com/Paul-Kazarin/personal_budget (main)

## Tech stack

**Languages**
- TypeScript for the frontend, the API, and the Vite config.
- SQL (SQLite dialect) for the schema and migrations in `migrations/`.
- JSON for config files (`wrangler.jsonc`, `package.json`, `tsconfig.json`).
- HTML for the single `index.html` page.

**Frontend**
- React (function components and hooks, no router or state library).
- Vite as the dev server and build tool.
- Inline React styles with no CSS framework. Dialogs use the native `<dialog>` element.
- CSV parsing is hand-written in `src/client/csv.ts`.

**Backend**
- Hono as the web framework for the REST API, running as a Cloudflare Worker.
- jose to verify the Cloudflare Access token on each API request.

**Data**
- Cloudflare D1 (hosted SQLite) through the Worker binding. No ORM: plain SQL with parameterized queries.

**Tooling and services**
- Wrangler, Cloudflare's CLI, for deploys, local development, and database management.
- Cloudflare Access for login.
- Resend for suspicious-transaction emails.
- Git and GitHub for source control.

There is no automated test framework.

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

## Landing page and addresses

The site has two pages. **`/`** is a plain HTML landing page (`index.html` in the repository root; English and Russian, picked from the saved `budget-lang` or the browser) that introduces the app, shows pictures of it, talks about the Cloudflare hosting and has **Sign in / Sign up** buttons leading to **`/app/`**, where the app itself lives (`app/index.html`; Vite builds both pages, see `vite.config.ts`). The pictures are in `public/landing/` and are real screenshots of the app with made-up demo data; `~/budget-e2e/landing_shots.mjs` (not part of the repository) seeds the local database and takes them again. The header controls (logo, EN/RU switch, Sign in button) are `flex: none` so that a wide language (Russian) can never squeeze the switch to nothing; the section links in the header are hidden below 1280px. A visitor who is already signed in and opens `/` is sent straight to `/app/` (add `?home` to see the landing page anyway).

Who can see `/`: on a copy made by `npm run setup`, the whole address is behind the Cloudflare login, so the landing page is only seen after signing in (and then redirects to the app). To make the landing page public, run `npm run landing-instance -- <name> on` (it needs the account's API token): the login then covers only `/app` and `/api`, while `/`, the pictures and the user guide are open to everyone. `... off` locks the whole address again. The main account's copy uses `on`. **Open sign-up.** By default only the emails in the "Allowed users" policy get in. `npm run signup-instance -- <name> open` adds a second policy, "Anyone who signs in" (Everyone), so whoever can log in with one of the application's login methods may use the app; the Worker creates their private account (default categories and account types) the first time they come. `... invite` removes that policy again. `npm run landing-instance -- <name> on --open-signup` does both steps in one go. Which login methods people see is set in Cloudflare: Zero Trust > Integrations > Identity providers (the one-time email code is always there; Google needs an OAuth client whose redirect URI is `https://<team name>.cloudflareaccess.com/cdn-cgi/access/callback`) and the application's Login methods. Everybody's data is then in that copy's one database, kept apart by email; the Worker refuses new people after `MAX_USERS` accounts (200 by default; set the variable to change it) and the page tells them that sign-ups are full. Mind Cloudflare's free-plan limits (Workers requests per day, D1 size and reads per day) before inviting many people, and note that you then hold other people's financial data: tell them in a privacy policy what you keep and who can see it (the owner of the Cloudflare account technically can read the database).

## Main account

The app you deploy to directly lives in its own Cloudflare account, `appfinancialdashboard@gmail.com` (copy name `appfinancialdashboard`, settings in `instances/appfinancialdashboard.jsonc`, address https://budget.financialdashboard.workers.dev). `npm run deploy` and `npm run db:migrate:remote` use that settings file, so **log in to that account first**: `npx wrangler login` in a browser window where you are logged in to Cloudflare as `appfinancialdashboard@gmail.com` (wrangler keeps one login at a time). Every other copy (yours in the kazarinp account, Sofia's, Irina's) is a normal copy: it gets each release through **Check for updates** and **Update** in its own page, or with `npm run update-instance -- <name>` when that button is not available. Releases are found on GitHub (signed), not in the main account.

The root `wrangler.jsonc` is only used for local development (`npm run dev`, `db:migrate:local`); it no longer deploys anywhere.

## Deploy
```
npx wrangler login
npx wrangler d1 create budget-db     # paste database_id into wrangler.jsonc
npm run db:migrate:remote
npm run deploy
```

## Forecast

The Expenses and Income tables continue past the current month, in blue. They are built in the browser from the Spending - Recurring Payments and Earnings - Income (Net) tables. Each cell lists the individual expected payments when you click it. The **Number of periods for forecast** box sets how far ahead they go, in periods of whatever **Show by** says (months, weeks or days). Each of the three keeps its own number: 36 months by default (1 to 120, 10 years), 104 weeks (1 to 520) and 365 days (1 to 3650). Switching Show by switches the number in the box; changing it changes every section that has the box (Expenses, Income, Cashflow and Account flow). It sits in the heading of the Expenses, Income, Cashflow and Account flow sections, next to **Show by**. Every copy edits the same value, so they always show the same number.

The **Expenses**, **Income** and **Cashflow** tables scroll sideways **together**: scroll any one of them (mouse wheel, trackpad or scroll bar) and the other two follow, so the same month is always above the same month. To make that possible all three use the same column widths: the first column is 170 px (a longer category name is cut with an ellipsis and shown in full when you hover it) and every month column is 112 px. The current month is two columns (real and forecasted) in Expenses and Income and one double-width column in Cashflow. The Account flow chart is not part of this.

- **Expenses** come from Spending - Recurring Payments. Each payment has a **frequency** (weekly, every 2 weeks, twice a month, monthly, quarterly, twice a year, yearly, every 2 years or every 3 years), a **start date** and an optional **end date**, the same way Income works. Payments fall on the start date and repeat at the frequency (weekly every 7 days, every 2 weeks every 14 days, twice a month on the start day and the day 15 days away, monthly, quarterly and yearly on the start day, shortened in short months), up to and including the end date. Without an end date a payment runs for the whole forecast. A payment is not continued backwards before its start date: one that has not started yet is not expected this month.
- **Income** comes from the Earnings - Income (Net) table. Each source's bank account is shown in the details. Paydays start on the **start date** and repeat at the frequency, up to the optional **end date** (nothing is expected after it): weekly every 7 days, every 2 weeks every 14 days, twice a month on the start day and the day 15 days away, monthly, quarterly, twice a year (every 6 months), yearly, every 2 years and every 3 years on the start day (shortened in short months). Income without a starting date is not forecast. Like payments, income is never continued backwards before its starting date: a source that has not started yet is not expected this month, and the Income table, the Cashflow table and the Account flow chart agree on that. (It used to be continued backwards in the current month.)
- Real transactions dated in a future month are added to that month's forecast, and show in the details (you can delete them there). Current and past months show real transactions only.

In the Expenses and Income tables the **current month is split in two columns**, **fact** (it used to be called real) and **plan** (it used to be called forecasted). **Fact** is what was added or imported this month. **Plan** is the whole month's forecast (Spending - Recurring Payments and Earnings - Income (Net) paydays, each from its start date at its frequency) minus fact. In Expenses it is shown as a negative amount, like every other expense figure: for a 1000.00 payment with 700.00 already paid it shows -300.00. In Income it is positive: 2000.00 expected with 500.00 received shows 1500.00. When fact is already greater than the forecast the plan shows in pink (expenses: the excess as a negative number, for example -100.00; income: a negative number). You can **adjust** the plan value of a category for the current month: click it and type how much you still expect (for expenses the sign does not matter). It is stored as your own forecast for that category this month, so later transactions still count down from it, and a `*` marks the adjusted ones. Clear the box to go back to the calculated forecast. Under the Total row, one more cell spanning the two columns, **Fact + Plan**, adds the fact total and the plan total as shown. The **Total** of the plan column adds up only what is still expected: categories that are already pink (fact above forecast) add nothing, so the excess is not counted twice. While every category is below its forecast, Fact + Plan is the month's forecast. When the Expenses **Fact + Plan** is greater than the Income one (compared by size, so -15502.67 is greater than 15264.00), the Expenses cell gets a thick red border. Only the current month is affected: Spending - Recurring Payments, Earnings - Income (Net) and the future months' own figures stay as they are; the Cash row starts from this month's Fact + Plan (see Cashflow). A category with transactions but no forecast shows its plan in pink (negative for expenses, and also negative for income, since income fact is above its zero forecast). Hover a plan cell to see the forecast and fact amounts it was calculated from. The two columns sit in a light grey block with a thin soft border, from the month label to the Total row, so the current month is easy to find.

**Refunds.** The sign of an amount decides where it goes: a negative amount is always an expense. A positive amount is income only in the **Salary** and **Rewards** categories. In any other category (or with none) it is not income: it is **subtracted from that category's expenses** in the Expenses table, so a 30.00 refund in Groceries after 100.00 of purchases leaves -70.00 in Groceries, and the plan counts down from the net amount. A category refunded below zero counts as nothing spent: its plan stays at the forecast and is not raised. **Transfer** is the exception: it stays out of both tables, as before. The rule applies to every month, to the details dialog behind a cell, to the pie chart (which shows spending only, so a category with a net refund has no slice) and to `GET /api/summary` and `GET /api/transactions?kind=`. Income sources and their forecast are not affected: they still count as income whatever their category.
### Totals chart

The word **Total** in the Total row of the Expenses and of the Income table is a link (dotted underline) that opens the same dialog from either table: a **column chart of the Expenses total and the Income total of each period**, side by side (red and teal, themed). The periods are the ones the tables show, so it follows **Show by** (months by default; by weeks or days it charts weeks or days). Two dropdowns choose how many periods to show: **Periods back (fact)** and **Periods forward (plan)**, each with the usual counts that fit (0, 1, 2, 3, 6, 12, 24, 36, 60) and **All (n)**. The default is 6 back and 6 forward for months (12 for weeks, 30 for days). Past periods are the real amounts. The current period (grey band) is **Fact + Plan**, the same number as the cell under the table's Total row. Future periods are drawn lighter and are the forecast plus any transactions already dated there. Both series are drawn by size so they can be compared; hovering a pair gives the exact signed amounts (expenses negative) and the net, and a line under the chart gives the totals over the periods shown. Transfers are not included. How far forward there is data follows "Number of periods for forecast".

### Pie chart by category

The **Chart** button above **every month** in the Expenses and Income tables opens a pie chart of that month by category (Months view only: the button is not shown by weeks or days). For the current month it has the **Show** choice described next. For any other month there is one set of amounts, the same as the month's column: the real amounts for a past month, and for a future month the forecast plus any transactions already dated in it (the dialog says so); there is no Show choice. A **Show** list switches between **Fact** (what is real so far, the amounts of the fact column) and **Fact + Plan** (what is expected for the whole month: for each category the larger of its fact amount and its forecast, so the total equals the Fact + Plan row and a category that is over its forecast counts once). Slices are sized by the size of the amount, so expenses (negative) and income (positive) both fill the pie. The biggest categories (at most 10, each with at least 2% of the total) get a colour of their own. The rest are added up in one grey "Smaller categories" slice, and the list beside the pie shows every category with its amount and share. Transfers are not included. Hover a slice for its amount. **Click a category** (its slice, or its row in the list; the grey "smaller categories" slice is chosen through the list) to open a second dialog on top with the same kind of pie for that category's **subcategories** this month. It starts on the same Show choice. **Fact** adds that category's transactions of this month by subcategory (transactions with none are "No subcategory"; at most the newest 500 are counted). **Fact + Plan** takes, per subcategory, the larger of its real amount and its calculated forecast from Spending - Recurring Payments or Earnings - Income (Net); an adjusted forecast for the whole category is not split by subcategory, and the dialog says so. In another month the subcategory pie adds that month's transactions and forecast items per subcategory, with no Show choice. Closing it returns to the category pie. The dialog always opens on Fact, and says so when nothing is real yet this month.

### Show by days, weeks or months

The **Show by** dropdown (in the heading of the Expenses, Income, Cashflow and Account flow sections; every copy edits the same choice) switches the Expenses, Income and Cashflow tables and the Account flow chart between **Days**, **Weeks** (Monday to Sunday, labelled by their dates) and **Months** (the default).

- Past columns start at the first real transaction, at most one year back for days and two years for weeks. Future columns follow the forecast box, but days stop 365 days from today and weeks 104 weeks from today.
- Real transactions are grouped by their date. The forecast lists the expected payments and paydays dated after today (the rest of this month, then the following months). The current day or week has a grey background.
- **Balance** and **Account flow** are the cash at the end of each day or week, worked out day by day from the accounts' balances at the end of last month (initial balance plus all transactions before this month; real transactions up to today, forecast items after). Because it uses the dated forecast items and not the netted current-month forecast, this month's end-of-month Cash can differ a little from the Months view.
- The current-month split (fact / plan columns, adjusting plan values, the Fact + Plan row and the red border) is only in the Months view.
- Click a cell to list that day's or week's transactions and forecast items.

## Transfers

Money moved between your own accounts is not spending or earnings. Anything in the **Transfer** category (one of the default categories) is left out of the **Expenses** and **Income** tables: its row, the Total, the "Fact + Plan" cell, the red-border comparison and the list behind a Total. The Spending - Recurring Payments **Total per month** and the Earnings - Income (Net) **Estimated monthly total** also skip rows in that category. Balance and Account flow still count transfers, because they do move money between accounts. Rename or delete the category and the exclusion stops. It is matched by the name "Transfer", ignoring case.

## Cashflow

The Cashflow table under Income has three rows with the same month columns (the third, **Saldo**, is described below): **Balance** (all bank accounts) and, under it, **Account flow**: the same calculation for one bank account (its initial balance, its transactions, and the payments and income assigned to it). Pick the account in the dropdown in the row's first cell. The first choice, **Cash accounts**, is the forecast of the total of all the accounts that are not Savings (the same group as the Cash accounts card, including accounts with a zero balance): their balances at the end of last month, their real transactions, and the payments and income assigned to any of them. Money moved between two cash accounts cancels out; a transfer to or from a Savings account counts on the cash side. The Account flow chart then plots that total, with "Cash accounts" next to its title. The last choice is remembered in this browser and used the next time; the first time it is Chase if you have an account with that name, otherwise your first account. Forecast adjustments are not applied to Account flow, because they are made for all accounts together. **Saldo** is the period's total income minus its total expenses, for every month, week or day (according to Show by): the same numbers as the two Total rows of the Income and Expenses tables added together (expenses are negative), with Transfers left out and the current period as Fact + Plan, as in the Totals chart. It is how much you earn less what you spend in that period, not the cash in the bank, so it does not depend on the account chosen for Account flow. The rest of this section describes Balance; Account flow works the same way. It starts from the total of the bank accounts' **initial balances**, which is the cash at the start of the current month (the Bank accounts table uses the same starting point).

- **Current month:** the balances at the end of last month plus the month's Income **Fact + Plan** and Expenses **Fact + Plan** (expenses negative).
- **Future (blue) months:** the month before, plus that month's income, minus its expenses: the forecast plus any real transactions already dated in it.
- **Earlier months:** worked out backwards from the starting point, so each month's change still equals that month's income minus expenses.

It follows the "Number of periods for forecast" box. A future month where cash is below zero is shown in pink. The current month's Balance is the starting point plus the month's Income and Expenses **Fact + Plan** (expenses negative), so it recalculates when you add transactions or adjust forecasted values, and a payment dated later this month is already in it, while the Bank accounts table only counts transactions through today.

The **Account flow** chart, at the top of the right side of the Dashboard, has a second box, **Number of periods for the past**, next to the forecast one: how many periods before the current one it shows (as far back as there is data). Left empty it is **25% of the forecast** (9 months for 36, 26 weeks for 104, 91 days for 365, at least 1); typing a number fixes it (0 to 120 months, 520 weeks or 730 days) until the box is emptied again, and each of months, weeks and days keeps its own. Asking for more days or weeks than the usual columns (a year of days, two years of weeks) makes the tables reach back that far too. Next to the title there is also a dropdown to choose the account (or **Cash accounts**): it is the same choice as the dropdown in the Cashflow table, so changing either changes both, and it is remembered. The chart plots the Account flow row (the account chosen in the Cashflow dropdown, named next to the title) as a line, or the Balance row when you have no accounts. It starts in the past (the number of periods set in its past box, when there is data), marked by grey dots and a dashed line where the past ends, and runs from the current period through the forecast months: blue above zero, pink below, with the current month marked by a black dot. Hover a point to see its value.

## Setting up a copy for someone else

Setup also asks for the first part of the address (default `household-budget`). A copy that exists can get another one with `npm run rename-instance -- <name> <new-name>` (see docs/ONBOARDING.md, "Another address"). The name is saved in `instances/<name>.state.json` as `workerName`.

A step-by-step checklist for the visit, with the common problems, is in `docs/ONBOARDING.md`.

Every person gets their own copy in their own Cloudflare account: their own Worker, their own D1 database and their own login (Cloudflare Access). You never hold their data, and you cannot read it unless they add you to their account. You run the setup on your computer while sitting next to them:

```
npm run setup
```

(On a network that inspects HTTPS, as with Zscaler, use `NODE_OPTIONS=--use-system-ca npm run setup`.)

**Before you sit down, they need:**
1. A free Cloudflare account they can log in to (https://dash.cloudflare.com/sign-up).
2. Zero Trust switched on in it: https://one.dash.cloudflare.com/ asks for a team name and the **Free** plan (free for up to 50 users; Cloudflare may ask for a card but does not charge it). The script stops with this instruction if it is missing.

**What the script asks:**
1. Their email (the only person allowed to log in at first) and a short name for the copy on your computer.
2. A **Cloudflare API token**. The script shows a link; they open it in their own browser, click through (Continue to summary, Create Token) and copy the token. It needs, for their account only: Workers Scripts: Edit, D1: Edit, Access: Apps and Policies: Edit, Access: Organizations, Identity Providers, and Groups: Read, Account Settings: Read. If the link does not fill the permissions in, they can create a custom token with those five. They paste it into your terminal (it is not shown).
3. If they have no `workers.dev` name yet, a name for it (it becomes part of the address).

**What it then does by itself**, each step only if not already done, so it is safe to run again after an error: checks the token, creates the database `budget-db`, creates the tables (all migrations), builds and publishes the Worker, creates the Access application for the Worker's address with a policy that allows only their email, publishes again with the login settings, and checks that an anonymous visitor is redirected to the login page. Then it prints the address. They open it, type their email and the one-time code Cloudflare emails them.

**Where things are stored.** The token is only in memory and in wrangler's environment; it is never written to disk or printed. Your computer keeps `instances/<name>.jsonc` (the Worker settings: account, database and Access ids; no secrets) and `instances/<name>.state.json` (the same ids and their email). The folder is git-ignored. Suspicious-transaction emails (Resend) are an optional step of the setup (see below); without it they are off. Afterwards ask them to delete the API token in their dashboard (My Profile > API Tokens), or keep it for the next update.

**Updating their copy** by hand (the first time for each copy, or whenever the Update button is not available), next to them:

```
npm run update-instance -- <name>
```

It asks for their token again (same permissions), checks it belongs to the account the copy was set up for, builds, applies new migrations and publishes. Their data stays in their database. If updates from the page are not on yet, it offers to switch them on.

**Emails about suspicious transactions (optional).** `npm run setup` asks for an email address and a Resend API key. The person needs a free Resend account (https://resend.com) with an API key (Sending access). Resend's free sender can only deliver to the email the Resend account was created with, so that is the address to give. The script sends a test email first; only if Resend accepts it, the key is stored as the Worker secret `RESEND_API_KEY` in the person's own Cloudflare account (never on your computer) and the address is saved as `SUSPICIOUS_EMAIL_TO`. If Resend refuses, emails stay off and setup carries on. To add or change it later: `npm run update-instance -- <name> --email`. In-app updates keep both settings. Alerts go only to the person who imported, and with the free sender only the address above can receive them.

**More people.** To let another person into the same copy, they add that email to the Access policy in Zero Trust > Access > Applications > Financial Dashboard. Each person sees only their own data.

## Collapsible sections

Every section (Cash accounts, Savings, Add transactions, Expenses, Income, Cashflow, Account flow, Spending - Recurring Payments, Earnings - Income (Net), Annual summary) has a title that is a button with an arrow: click it to open or close the section. A closed section shows only its title (its table, form and controls are not rendered at all, so it costs nothing, and it starts fresh, scrolled to the current month, when it is opened). By default only **Cash accounts**, **Add transactions** and **Account flow** are open on the Dashboard (and **Earnings - Income (Net)** and **Spending - Recurring Payments**, the only sections of the Earnings and Spendings tabs); the choice is remembered per browser (`localStorage`, key `sectionsOpen`, a map from section id to true/false; ids are the lower-cased titles with dashes, such as `cash-accounts` and `earnings-income-net`). The defaults are in `DEFAULT_OPEN` in `src/client/sections.tsx`; a new section calls `useSection(title)` and uses `SectionTitle`. The Account flow chart sits at the top of the right side, above Spending - Recurring Payments.

## Colour themes

A dropdown next to **Sign out** (top right) switches between three colour themes: **Slate & Teal** (the default), **Warm Sand & Forest** and **Midnight (dark)**. The choice applies at once and is remembered in that browser (`localStorage`, key `budget-theme`); it is not stored on the server, so each person and each device chooses for themselves. Every colour in the page is a CSS variable written as `var(--name)` in the styles (`src/client/*`); a theme is one value per variable in `src/client/themes.ts`, written into a `<style id="theme-vars">` element, together with a few page-wide rules (page background, headings, links, dialogs, plain buttons and inputs). To add a theme, add a palette there and an entry in `THEMES`. New code must use `var(--...)` for colours, not hex values, or the colour will not follow the theme (the pie chart slice colours are fixed on purpose). The user guide page (`user-guide.html`) is a separate page and keeps its own light colours.

## Versions and updates

The page footer shows the installed **version** (the `version` in `package.json`, built into the page) and a **Check for updates** button. Nothing is contacted until the button is clicked. Then the browser reads `releases/latest.json` from this repository on GitHub (the only server involved, so nothing about the user is sent to anyone else) and shows either "You have the newest version", or the new version with its release notes, or an error. When a newer version exists and this copy has updates from the page switched on, the person who set the copy up sees an **Update** button (see below). Everyone else is told to ask that person.

**Releases are signed.** `releases/latest.json` holds the release notes as text plus an ECDSA P-256 / SHA-256 signature of that exact text. The page verifies it against the public key in `src/client/releaseKey.ts` and ignores anything that does not verify, so editing the file on GitHub, or a hijacked account, cannot make the app announce (and later, install) a fake release. The private key lives only on the maintainer's machine, in `~/.budget-release-key.json`, created once by `node scripts/make-release-key.mjs`. **Back it up.** If it is lost, a new key means shipping a new public key, which installed copies cannot trust by themselves.

To publish a version (commit your changes first; the script refuses to run on a dirty tree):

```
npm run release -- 1.1.0 "What changed, in plain words" "Another change"
git push origin main v1.1.0
npm run deploy
```

The script bumps `package.json`, builds the page and the Worker, copies what an installed copy needs into `releases/1.1.0/` (`worker.js`, `assets/` and `migrations/`), lists every file with its SHA-256 in `releases/latest.json`, signs that list and commits and tags `v1.1.0`. **Push before anything else**: installed copies download the files from GitHub at the tag. Versions are `major.minor.patch` and must go up. The browser compares them as numbers (1.10.0 is newer than 1.9.0). Each release adds about 400 KB to the repository.

**Rule for migrations:** a migration must keep the *previous* version working (add tables and columns; do not drop or rename what the old code reads). The updater changes the database first and publishes the code second, so if the second step fails the old version keeps running on the new database.

## Updates from the page

On a copy made by `npm run setup`, the person who set it up (`UPDATE_ADMIN_EMAIL`, the first email) sees an **Update to X.Y.Z** button in the Check for updates dialog. Nobody else does. What happens when it is clicked (`src/worker/update.ts`), in this order, stopping at the first problem:

1. The Worker downloads `releases/latest.json` and checks its signature against the public key in the code. A bad signature, a list that is not a release, or a version that is not newer stops here.
2. It downloads every file of the release from GitHub (at the release's tag) and checks each one's size and SHA-256 against the signed list. Only database changes it has not applied yet are downloaded.
3. It notes the time (the **restore point**), then applies each new migration as one atomic batch together with its record in `d1_migrations`.
4. It uploads the page files and the Worker code through the Cloudflare API as one new deployment. Variables are written again from the running Worker's own settings and the secret token is kept.
5. The page waits for the new version to answer and reloads.

Nothing is changed before step 3, so a tampered or half-downloaded release is refused without side effects. If step 4 fails after step 3, the message says the database was changed; the old version keeps working with it (see the migration rule). To undo a bad update, restore the database to the restore point with D1 Time Travel (kept 30 days): `npx wrangler d1 time-travel restore budget-db --timestamp=<restore point>` with the person's token, and publish the old version again with `npm run update-instance`.

The Worker needs a Cloudflare token to do step 4. `npm run setup` (and `npm run update-instance -- <name>` for older copies) offers to store a second, narrow token (permission **Workers Scripts: Edit** only) as the Worker secret `CF_API_TOKEN` in the person's own account. Without it the button is not shown and updates are done with `npm run update-instance`. The same command with `--update-token` replaces the stored token. Settings the updater needs (`CF_ACCOUNT_ID`, `CF_SCRIPT_NAME`, `CF_DATABASE_ID`, `UPDATE_ADMIN_EMAIL`) are written into the copy's config by the scripts. `UPDATE_MANIFEST_URL`, `UPDATE_RAW_ORIGIN` and `CF_API_BASE` exist only for tests.

Trust: an update runs your code on the person's data, so the person trusts every release you sign, not only the one they have now. The signature stops anyone else (including someone who takes over the GitHub account) from pushing code. The updater only installs when the person clicks.

## Categories

The **Expenses Categories** tab (between Spendings and Loans Info; it used to be a header button that opened a dialog, which is gone together with the page title) shows a page to add, rename and delete categories. Click a category to open its **subcategories** dialog, where you add, rename (click one; Enter saves, Esc cancels) and delete subcategories. The category's own **Rename** button renames the category. The list shows how many subcategories each category has. Subcategory names are unique within a category, and deleting a category deletes its subcategories. Each category row in that dialog has a **Details** button, and so does each subcategory in the subcategories dialog. It opens a dialog with a column chart of that category's, or subcategory's, net amount in each period: every column rises from the zero baseline and its height is the **size** of the amount: expenses (negative amounts) are red, income (positive amounts) is dark, so there are no negative numbers on the axis. Hover a column for the exact signed amount. The current period has a light grey band. It has two settings, both starting from their defaults each time you open it: **Number of periods for past back** (how many periods to show, including the current one: 12 by default, 1 to 120) and **Show by** (Days, Weeks or Months, Months by default). Only real transactions count, periods without any show 0.00, and a category's chart includes all of its subcategories. A line under the chart gives the net total (expenses negative), the average and the period with the largest amount (by size). A **Subcategory** dropdown sits next to the category dropdown on the Add transactions form, in the transaction lists and their edit rows (the dialogs behind table cells, Bank accounts balances and forecast details), in the Import review table, and in Spending - Recurring Payments and Earnings - Income (Net) (add form, edit row and a Subcategory column). It lists the chosen category's subcategories and is disabled when no category is chosen or the category has none. Changing an item's category clears its subcategory. Deleting a subcategory leaves its items without one. The Expenses and Income tables still group by category only. "Used by" shows how many transactions, monthly payments and income sources use it. Deleting a category keeps those items and makes them Uncategorized. **Details from the tables:** in the Expenses and Income tables, the name of every category (except "Uncategorized", which is not a category) is a dotted-underlined link that opens the same Details chart as that category's Details button here.

The **Bank Accounts** tab next to it works the same way for bank accounts: add, rename and delete. The table also has a read-only **Current balance** column (the initial balance plus the account's transactions dated up to today, from `GET /api/balances?to=<today>`, the same figure as the Cash accounts and Savings cards; the tooltip shows both parts). Each account also has an optional **Statement's Day of Month** (1 to 31, the day the bank's statement closes), entered in the add form and edited by clicking the row; it is information only and is shown in the Cash accounts and Savings cards. Each account also has a **type**, chosen from your own list of account types (Debit and Credit to start with). The **Account types** button in that dialog opens a second dialog to add, rename (click a type) and delete types. A type that bank accounts still use cannot be deleted, and renaming one updates every account that has it. Each account also has an **initial balance** (its opening balance, negative for something like a credit card), set when adding it and changed by clicking its row. Renaming an account updates it everywhere. An account that transactions, monthly payments or income still use cannot be deleted (its delete button is greyed out and the API refuses with a 409), so no record is ever left without an account.

## User guide

The **User Guide** tab shows `user-guide.html` inside the page (an iframe filling the space under the tabs, scrolling on its own; the old header button that opened it in a new browser tab is gone). The file can still be opened directly at `/user-guide.html`. It is a plain HTML page for the people who use the app (no setup or developer details): getting started, every section of the page, transfers, importing, the forecast, the Details charts, the colours and symbols, and a short Q&A. It lives in `public/user-guide.html`, which Vite copies to `dist/` on build, so it is deployed with the app and behind the same login. Edit that file to change the guide. When a feature changes, update the guide too.

## Spending - Recurring Payments table

The **Spending - Recurring Payments** table (on the **Spendings** tab; it used to be called Monthly payments and then Payments (Expenses), and the API still calls it `monthly-payments`) has the columns **Bank Account** (the bank account the money leaves), **Payee** (who you pay), What for, Category, Subcategory, **Frequency**, **Start date**, **End date**, **Next payment date**, Amount and **Per month**. (Bank Account used to be called Where from and then Source, and Payee used to be Where to.) Thin grey vertical lines separate the columns. **Next payment date** is calculated: the first payment dated today or later (a payment due today counts), your start date if it has not started yet, and blank once the payment has ended. **Per month** is the monthly equivalent of the amount (weekly x 52 / 12, every 2 weeks x 26 / 12, twice a month x 2, quarterly / 3, twice a year / 6, yearly / 12, every 2 years / 24, every 3 years / 36), and **Total per month** adds it up (payments in the Transfer category are not counted). Fill in the form under the table to add a payment (the start date is required). The rows are listed with the soonest **Next payment date** first; rows without one (an ended payment) come last. Click a row to edit it (Enter saves, Esc cancels): the start and end dates are changed there, like everything else. A row is pink while one of its payments this month is today or still to come, green once they have all passed, and has no colour when nothing is due this month (not started yet, ended, or a quarterly or yearly payment in another month).

Payments used to have a day of the month and a last payment date. They were converted once: every existing payment became **monthly**, its start date is its old day of the month in November 2026 (a day 31 became November 30, since November has 30 days, and the payment now falls on the 30th), and the old last payment date became its end date.

The **Earnings - Income (Net)** section, which is on the **Earnings** tab (it used to sit on the Dashboard; the forecast on the Dashboard still reads these sources and reloads them when you return to it), lists the income you expect (a paycheck, a bonus and so on) and works the same way, including the order (soonest **Next payment date** first; rows with no next date, such as ended payments, last) and the row colours (pink while a payday this month is today or still to come, green once they have all passed, no colour when none is due this month): **Payee** (who gets paid) and **Source** (by whom; they used to be called Who and Where from), category, subcategory, bank account, frequency, **Start Date**, an optional **End Date** (the last day a payday can fall on; a source that has ended shows no next payment date), a calculated **Next payment date** (the first payday dated today or later, your start date if it has not arrived yet, blank without a start date or after the end date), amount and a per-month equivalent. Enter the amounts you actually receive (net of tax). It is separate from the **Income** summary table, which shows what really arrived and what is forecast, by category.

## Dashboard layout

The top of the Dashboard is split in two halves (a grid of 97fr : 103fr, so the right is a little wider). The left has the header **Add transactions**, **Cash accounts** and **Savings**; the right has the **Account flow** chart and the **Annual summary**. Under both halves is one full-width section, **Expenses, Income and Cashflow** (id `expenses-income-and-cashflow`, open the first time, closes as a whole), holding the **Expenses**, **Income** and **Cashflow** tables one under the other, so more months fit without scrolling. Next to the section's title (in the heading, so also when it is closed) are two figures, **Estimated Monthly Income** (the Earnings tab's "Estimated monthly total") and **Estimated Monthly Expenses** (the Spendings tab's "Total per month"); and **Monthly Net** (income minus expenses, red when negative, `var(--neg)`); the first two use `estimatedMonthlyIncomeCents` / `estimatedMonthlyExpensesCents` in `src/client/income.ts`, the same functions the two tabs use, and appear once the lists have loaded. The Spendings "Total per month" (and so Estimated Monthly Expenses) leaves out Transfer payments, payments that start after the current month (one that starts later this month counts) and payments that have ended (end date before today; one that ends today counts); income sources are counted whatever their dates. The three are plain sub-sections with a heading and their own "Number of periods for forecast" and "Show by" boxes: `SummaryTable` and `CashflowTable` take an `embedded` property for that (no card and no open/close of their own). The markup is in `Dashboard` in `src/client/App.tsx`.

## Language

A **language** dropdown (English, Русский) sits to the right of the colour theme dropdown, in the top right corner. The language list is always in the top right corner (the tab bar wraps so that it never leaves the screen, even with the long Russian tab names), and `?lang=en` or `?lang=ru` at the end of an address (`/?lang=en`, `/app/?lang=en`) chooses a language too. Choosing a language saves it in this browser (`localStorage`, key `budget-lang`) and reloads the page, which is then drawn in that language. Only the interface is translated: the user's own data (category, subcategory and account names, payees, descriptions, loan types and so on) is shown as it was entered. Dates use the language's month names; amounts keep the same format. The **User Guide** tab shows the guide in the chosen language: `public/user-guide.html` (English) or `public/user-guide.ru.html` (Russian). When you change one of them, change the other the same way (they have the same headings, in the same order).

How it works: every visible text in `src/client` goes through `t("English text")` (or `t("Text with {name}", { name })`) from `src/client/i18n.ts`; the English text is the key, and `src/client/ru/*.ts` (merged in `ru.ts`) holds the Russian text for each key. A key without a Russian entry is shown in English. `plural()` and `unitName()` pick the Russian plural forms. Ids and stored choices (section ids such as `expenses`, API fields) always stay English. To add a language, add a file like `ru.ts`, an entry in `LANGUAGES` and the lookup in `t()`. New texts must use `t()`; a quick way to find any that were missed is to open every page in Russian and look for English words.

## Tabs

The Earnings, Spendings, Expenses Categories, Bank Accounts and Loans Info tabs share one layout: the **entry form is its own section at the top** (`AddIncomeSource`, `AddPayment`, `ListAddSection`, `AddLoan`) and the **table is a section under it**. Every section has a heading that opens and closes it (ids `add-income-source`, `earnings-income-net`, `add-a-recurring-payment`, `spending-recurring-payments`, `add-a-category`, `expenses-categories`, `add-a-bank-account`, `bank-accounts`, `add-a-loan`, `loans-info`; all open the first time, see `DEFAULT_OPEN`). The form and the table of a page tell each other through a counter (`version`) in the page, so the table reloads after the form adds something, and the form reloads its account types after the table's Account types dialog changes them.

A row of seven tabs sits at the top of the page: **Dashboard**, **Earnings**, **Spendings**, **Expenses Categories**, **Bank Accounts**, **Loans Info** and **User Guide**. The Dashboard has no header buttons any more; **Expenses Categories** and **Bank Accounts** show the lists that used to open as dialogs from two header buttons (their Subcategories, Account types and Details dialogs still open from them, and `ListPage` in `src/client/EditListDialog.tsx` draws both pages); **Earnings** has the Earnings - Income (Net) section, **Spendings** has Spending - Recurring Payments, **Loans Info** shows the loans, **User Guide** shows the user guide and nothing is left empty. **Signed in as …, Sign out** and the colour theme list sit at the top right of the tab bar, so they show on every tab (they used to be on the Dashboard only). The chosen tab is kept in the address (`#earnings`, `#spendings`, `#expenses-categories`, `#bank-accounts`, `#loans-info`, `#user-guide`; none for the Dashboard), so a reload or the browser's back button returns to it. Leaving the Dashboard unmounts it, so it loads fresh when you come back (the layout choices that are stored in the browser, such as open sections, periods and the colour theme, stay). The tab bar stays at the top of the window when the page is scrolled (`position: sticky`, reaching over the page's 8px margin so nothing shows around it). The code is `src/client/Tabs.tsx` (it also holds the signed-in user and theme list; the loans are `src/client/LoansInfo.tsx`; the Dashboard itself is `Dashboard` in `src/client/App.tsx`).

## Annual summary

A collapsible section (closed by default, id `annual-summary`) on the right side of the Dashboard, under Account flow. It is a table with one column per year, from the first year that has a transaction up to the current year plus 6, and six rows: **Total year Income**, **Total year expenses**, **Total year saldo** (income plus expenses), and **Average monthly income / expenses / saldo of the year**. A month counts its real totals when it is past, the current month's **Fact + Plan** (the same figure as the Expenses and Income tables), and for later months the forecast plus real transactions already dated there. Transfers are left out. A **Total fact** column sits right after the current year: everything real (fact) up to and including this month, over all time, with its averages over the months since the first transaction. The Total year Income, Total year expenses and both Average rows can be **opened up** (click the arrow): first to categories, then a category that has subcategories opens to them (with a **No subcategory** line for the rest; in the current month the subcategories are fact plus what the unadjusted forecast still expects, and No subcategory takes the difference, so they always add up to the category). The two saldo rows cannot be opened. The **values** of the Total year Income, Total year expenses and both Average rows (the top line of each, in any column including Total fact) are clickable: they open the same pie chart as the **Chart** button above the months of the Expenses and Income tables, by category with the amount and share of each (click a category for its subcategories on top). It uses the cell's own amounts (an average cell shows the monthly average), so the total of the pie equals the cell. There is no Show choice, since the cell is one set of amounts. The code is `src/client/AnnualPieDialog.tsx`, built on the shared `PieBody`. The real totals are fetched monthly with subcategories (`GET /api/summary?subcategories=1`) whatever **Show by** is, only while the section is open. The forecast is generated in the browser up to December of the current year plus 6. Averages divide by the months the year covers: 12, except the first year, which starts at the month of the first transaction (hover a cell for the number). The current year is highlighted and future years are blue. When the table is wider than its card it opens scrolled so the current year is in the middle of the visible columns (only when it first appears, so your own scrolling is kept). The maths is in `src/client/annual.ts`, the table in `src/client/AnnualSummary.tsx`.

## Loans

The **Loans Info** tab shows a table of your loans (it used to open as a dialog from a header button, which is gone). For each loan you enter the **type of loan** (free text, with suggestions such as Mortgage or Student loan), the **lender**, an optional **description** (a short note, up to 500 characters), the **interest rate** (a percentage from 0 to 100), the **initial amount**, the **current balance**, an optional **monthly payment** (what you pay on the loan each month), the **start date** and an optional **end date**. Two columns are calculated: **Paid off, $** (initial amount minus current balance) and **Paid off, %** (that, as a percentage of the initial amount). A balance above the initial amount, for example after interest was added, shows as a negative paid-off amount.

The **Total** row at the bottom adds up the initial amounts, the current balances, the monthly payments and the paid-off amount. Its percentage is of the combined initial amount (not an average of the loans' percentages), and its interest rate is the average weighted by what is still owed on each loan. Add a loan with the form under the table, click a loan to edit it (Enter saves, Esc cancels), and delete it with ×. Loans are only a record for you: they do not change any balance, table or forecast, and the monthly payment is not linked to the Spending - Recurring Payments table (add a payment there too if you want it in the forecast). The current balance is typed in by hand.

## Bank accounts tables

Two cards sit side by side on the left side of the Dashboard, under "Add transactions" (which is the first section there): **Cash accounts** on the left and **Savings** on the right. Each lists its accounts with their **current balance** and their **Statement's Day of Month** (blank when not set). **When the Cash accounts total will be above zero:** while that card's Total is zero or negative, a small blue note next to it (in the Statement column of the Total row) says **Positive on YYYY-MM-DD**. It starts from today's total of the cash accounts and adds the forecast payments (negative) and income (positive) dated after today that belong to those accounts, from Spending - Recurring Payments and Earnings - Income (Net) (the rest of this month, then the forecast months), adding up the items of each day before looking at the total; the date is the first day from which the total stays above zero until the end of the forecast (exactly zero does not count, and a day it gets above zero but is followed by a day back at or below zero is skipped, so the date agrees with the Account flow chart). Savings accounts are not part of it, and real transactions already dated in the future are not included. If the total does not get there within the forecast it says "Not positive within N months" (or weeks or days: the "Number of periods for forecast" in the current Show by); once the total is above zero nothing is shown. Each card is ordered by that day, earliest first; accounts without a day come last, and accounts with the same day (or none) are in name order (the account's initial balance plus all its real transactions through today) and its own Total. Accounts with a balance of exactly 0.00 are **not listed** (a note under the cards says how many are hidden; the totals are unaffected, and a negative balance is not hidden). The hidden accounts still exist and still appear in "Bank accounts" and in the account dropdowns. Accounts whose **type** is Saving, Stock, Retirement or Cryptocurrency are listed under Savings. All other accounts (Checking, Credit, HELOC Principal, Rewards, Cash, any type you add later, or none) are listed under Cash accounts. Types are matched by name, ignoring case, so renaming one of those types moves its accounts to Cash accounts. Every transaction counts, whatever its month, so the initial balance is what the account held before its first transaction. Transactions dated after today (planned ones) are not counted yet. Click a balance to see the account's last 10 transactions (the newest ones dated through today) in a dialog. The dialog has **From** and **To** date pickers: leave them empty for the last 10, or pick a period to list every transaction of the account in it (either date alone also works: only a start date lists everything from then on, including future-dated ones; only an end date lists everything up to it). A line under the list gives the count and net amount, and **Show last 10** returns to the default. The dialog always opens with the last 10. Up to 500 transactions are listed. They are editable there like in the other transaction lists: click one to change its date, payee, account, category or amount (Enter saves, Esc cancels), or delete it with ×. Each row also shows the account's **Balance** after that transaction (the initial balance plus every transaction up to and including it; the newest row through today equals the balance on the card). The balance updates behind the dialog. Change an initial balance or a type in "Bank accounts".

## Adding a transaction by hand

The "Add transactions" card takes a bank account (labelled **From/To**), date, amount and an optional **Payee** and category. The payee is the same field imports fill from the bank's Payee or Description column, and it is what the transaction pop-ups show. Leave it empty if you do not need it.

**Transfers between your accounts:** choose the **Transfer** category and a second account dropdown labelled **To** appears next to From/To (it is hidden for every other category, and the account chosen in From/To cannot be chosen in it). Adding it saves **two transactions** with the same date, payee and category: the amount is subtracted from the From/To account and added to the To account. The sign you type does not matter, and the amount must not be zero. The two transactions are independent afterwards: editing or deleting one does not change the other. Transfers stay out of the Expenses and Income tables (see Transfers) but move the balances of both accounts.

## Editing transactions

Click a number in the Expenses or Income table to open the transactions behind it. Click a real (black) transaction in that list to edit its date, payee, bank account, category and amount: Enter saves, Esc cancels, and the × deletes it. If a change moves the transaction to another month, category or between Expenses and Income, a note says where it went and it leaves the list. Forecast (blue) rows cannot be edited here: change Spending - Recurring Payments or Earnings - Income (Net) instead. The "suspicious" flag and the bank reference are kept as they are.

## Importing transactions

Use the "Import transactions" button (top right of the Add transactions section), choose (or add) the bank account, and upload a bank CSV. These layouts are supported (the header row decides, so extra columns and the column order do not matter):

- `Posted Date` (or `Posting Date` or `Date`), `Payee` or `Description` (or `Name`, used only when there is neither), `Amount`, and optionally `Reference Number`. This covers the **Chase checking activity** download (`Details, Posting Date, Description, Amount, Type, Balance, Check or Slip #`) and the **U.S. Bank** download (`Date, Transaction, Name, Memo, Amount`; the description is `Name`, the constant `Memo` is ignored). Dates may be `MM/DD/YYYY` or `YYYY-MM-DD`.
- `Posted Date`, `Description` or `Payee`, `Debit`, `Credit` (card exports). Debits become expenses and credits become income. `Card No.` is used if present.

Rows are dated by the date column. Runs of spaces in a description (banks pad them to line up columns) are shown as a single space; the generated duplicate key still uses the text as the bank wrote it, so files imported before this change are still recognised. Already-imported rows are skipped on re-import: by the bank's reference number when the file has one, otherwise by a generated key built from the posted date, card number, description and amount.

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

## Users

Several people can use the app, each with their own separate data: bank accounts, categories, transactions, Spending - Recurring Payments, Earnings - Income (Net) and forecast adjustments. Nobody can see or change another user's records.

- **Expired login:** when the Access session ends, requests to `/api` fail (a blocked redirect to the login page, or 401/403). The page then shows a red bar, "Session timed out. Please relogin.", with a **Log in again** button that reloads the page (`src/client/sessionGuard.ts`). It is not shown when the browser is offline.
- **Who may sign in** is decided by the Access policy (step 2 above). To add a person, add their email to the policy in Zero Trust > Access > Applications. Access is free for up to 50 users. They sign in with a one-time code sent to their email (or another identity provider you enable).
- **Accounts are created automatically.** The first time an allowed person opens the app, the Worker creates their user from the email in the Access token and gives them the default categories. There is no password and no separate sign-up form, because Access handles sign-in.
- The page header shows who is signed in, with a **Sign out** link.
- Existing data from before users were added belongs to `kazarinp@gmail.com` (migration `0012_users.sql`).
- Suspicious-transaction emails go only to the person who imported. While the Resend sandbox sender is used, that is possible only for the address in `SUSPICIOUS_EMAIL_TO`; set `EMAIL_FROM` (a verified domain) to email every user their own alerts.
- Locally (`DISABLE_AUTH=true`) the user is `dev@example.com`. Set `DEV_USER_EMAIL` in `.dev.vars` to change it, or send an `X-Dev-User: someone@example.com` header to act as another user.

