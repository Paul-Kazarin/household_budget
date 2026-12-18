# Setting up a new person (checklist for the visit)

For you, the person who sets the app up. About 20 to 30 minutes. The person needs to be next to you, with
their own computer or phone for the email codes. Read the README section "Setting up a copy for someone else"
for the details behind each step.

## A day before

Ask them to:
1. Create a free Cloudflare account at https://dash.cloudflare.com/sign-up with the email they will use for the
   app, and confirm that email (Cloudflare sends a link).
2. Know their email password, because Cloudflare emails a code every time they log in to the app.

On your computer: `git pull`, `npm install`, and check that `npm run setup` starts (it asks for an email).
If your network inspects HTTPS (Zscaler), always start it as `NODE_OPTIONS=--use-system-ca npm run setup`.

## At the visit

### 1. Turn on Zero Trust in their account (their browser, 3 minutes)
1. Open https://one.dash.cloudflare.com/ while logged in to their Cloudflare account.
2. If it asks for a team name, type anything (their first name plus "budget" works) and choose the **Free** plan.
   Cloudflare may ask for a card. It is not charged on the Free plan (up to 50 users).
3. Stop when you see the Zero Trust dashboard.

### 2. Run the setup (your terminal)
```
NODE_OPTIONS=--use-system-ca npm run setup
```
It asks for:
- **Their email**: the email they will log in with. Only this email can log in at first.
- **A short name**: a label on your computer, for example their first name. Remember it: you need it for updates.
- **A Cloudflare API token**: the script prints a link. Open it **in their browser**, logged in to **their**
  account (check the account name in the top left). Click Continue to summary, then Create Token, copy the token and
  paste it into your terminal. Nothing shows while you paste.
  If the link does not tick the permissions, make a custom token with: Workers Scripts: Edit, D1: Edit, Access:
  Apps and Policies: Edit, Access: Organizations, Identity Providers, and Groups: Read, Account Settings: Read.
- **A workers.dev name**, only if they have none: their first name works. It becomes part of the address.
- **The first part of their address**: press Enter to keep `household-budget`, or type a shorter one such as `budget`, which gives `https://budget.NAME.workers.dev`. The ending `.workers.dev` cannot be changed without a custom domain (see "Another address" below).
- **The update token** (optional but recommended): a second link, with only Workers Scripts: Edit. Open it the
  same way. This lets the app install updates from its Update button.

- **Emails about suspicious transactions** (optional, can be skipped with Enter): their Resend account's email and an
  API key from https://resend.com (API Keys > Create, permission "Sending access"). A test email is sent
  right away; they should receive it. Skip it if they have no Resend account: it can be added later with
  `npm run update-instance -- <name> --email`.

It then builds and publishes the app, creates the login and checks it. Takes 2 to 4 minutes. If it stops with
an error, read the message, fix the cause and run the same command again with the same email and name. It continues
where it stopped.

### 3. Try it together
1. Open the address the script prints, in a private window.
2. You should land on a Cloudflare login page. They type their email, Cloudflare emails a 6-digit code, they type it.
3. The app opens with the default categories. Have them add a bank account (with its balance) and one transaction.
4. At the bottom of the page, click **Check for updates**. It should say they have the newest version. If you
   enabled the update token, it will show an **Update** button when a newer version exists.
5. Bookmark the address, or "Add to Home Screen" on the phone.

### 4. Hand over
- Tell them: the app is theirs, in their own Cloudflare account. You cannot see their data. Only people they
  add can log in. Adding someone: Zero Trust > Access > Applications > Financial Dashboard > Policies (copies set up before the rename call it "Household Budget").
- Ask them to **delete the setup token** in their Cloudflare dashboard (My Profile > API Tokens > the token named
  "Financial Dashboard setup"; "Household Budget setup" on older copies). Keep the updates token: the app uses it.
- Show them the user guide (the "User guide" link in the app).
- Tell them how updates work: you will tell them when a new version exists. They open the app, click
  Check for updates, then Update, and wait about a minute.

## After the visit

- Keep `instances/<name>.*` on your computer. They contain ids only, no passwords. If you lose them, you can still
  update that person's copy by running setup again with the same email (it finds what already exists).
- Write down for yourself: name, email, address, date, version installed.

## Later: updates

Normal: they click Check for updates and then Update in their app. You never need their token.

If the button is missing or the update fails: sit with them (or call) and run
```
NODE_OPTIONS=--use-system-ca npm run update-instance -- <name>
```
It asks for their token again (a link is printed), applies new database changes and publishes.

If an update went wrong and their data is affected: D1 keeps 30 days of history in their account. Restore to a
moment just before they clicked Update (UTC, ISO format), with their token configured:
`npx wrangler d1 time-travel restore budget-db --timestamp=2027-01-15T14:30:00Z`
(`npx wrangler d1 time-travel info budget-db` shows the available range). Then publish the old version again with
`update-instance`. Restoring removes everything entered after that moment, so do it only when the data is really damaged.

## Public front page (optional)
A copy shows its landing page only after the login, because the whole address is locked. To show it to everyone (with a Sign in / Sign up
button), run next to them with their token: `NODE_OPTIONS=--use-system-ca npm run landing-instance -- <name> on` (`off` locks it again).
Only `/app` and `/api` stay behind the login. It replaces the Access application (the same allowed emails are copied) and republishes.
## Open sign-up (optional)
`NODE_OPTIONS=--use-system-ca npm run signup-instance -- <name> open` lets anyone who can log in (Google, emailed code) use that copy, each with their own
private data; `invite` goes back to listed emails only. It is meant for one public copy (the main account), not for the private copies of single people.
## Another address
The first part of the address (the Worker's name) can be changed later for a copy that was already set up. Next to them, with their token:
```
NODE_OPTIONS=--use-system-ca npm run rename-instance -- <name> budget
```
It publishes the app again under the new name with the same database, creates the login for the new address with the same
allowed emails, asks again for the updates token and the Resend key (those secrets belong to the old Worker and cannot be
copied), checks the new address, and only after you type `yes` removes the old Worker and its old login. Their data stays in
the database. Tell them the new address: bookmarks and Add to Home Screen links must be made again, and they log in once more.
To get a different ending than `.workers.dev` they need a custom domain (bought in Cloudflare under Domain Registration, about
$10 a year, attached in Workers & Pages > the app > Settings > Domains & Routes). The scripts do not do that part yet.
## Common problems

| What you see | What it means | What to do |
|---|---|---|
| "The token was not accepted ... Invalid request headers" | The token was pasted with extra characters, or copied incompletely | Copy it again; the script prints how many characters it received (about 40 to 55) |
| "The token is missing a permission" | The link did not tick every permission | Make a new token with the link, or add the permission in My Profile > API Tokens |
| "Zero Trust is not ready" | Step 1 was skipped, or the plan was not chosen | Do step 1, run setup again |
| Setup says the name is taken | Another Cloudflare user has that workers.dev name | Run again, choose another name |
| They log in and see an error page instead of the app | Access and the app disagree about the login settings | Run `npm run update-instance -- <name>`; it rewrites the settings |
| No code email arrives | Wrong email, spam folder, or a typo at setup | Check spam; the login email must equal the one given at setup. To change it, add the right email to the Access policy |
| "Resend refused the test email (403 ...)" | The address is not the one the Resend account was created with, or the key is wrong | Use that account's email and a fresh key; or skip and add later with `--email` |
| Check for updates says "could not reach the update server" | No internet, or GitHub is down | Try again later |
| "Check for updates" does not show a release you just published | GitHub shows new files after a few minutes | Wait five minutes and try again |
