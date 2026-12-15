# API Reference

Base URL: `http://localhost:8787` (local) or your deployed Worker URL.
All endpoints are under `/api`. Requests and responses use JSON.

**Users:** every record belongs to the signed-in user, identified by the email in the Access token (created automatically on first use). All endpoints only read and change that user's own records; ids that belong to someone else behave as if they do not exist (`404` or `400 Unknown ...`). Bank references for imports are unique per user.

**Authentication:** every request must carry a valid Cloudflare Access JWT (`Cf-Access-Jwt-Assertion`, added by Access at the edge). Missing or invalid tokens return `401`. See the README for setup. Locally, `DISABLE_AUTH=true` in `.dev.vars` skips the check.

## Errors

Errors return a JSON body of the form `{ "error": "message" }`.

| Status | Meaning |
|---|---|
| 401 | Missing or invalid Access token |
| 400 | Invalid request body |
| 500 | Auth not configured (team domain or AUD missing) |
| 409 | Conflict (duplicate category name) |

## Current user

### `GET /api/me`
Returns the signed-in user.

Response `200`:
```json
{ "email": "someone@example.com" }
```

## Health

### `GET /api/health`
Response `200`:
```json
{ "ok": true }
```

## Categories

Category object: `{ "id": number, "name": string }`. `GET` also returns `uses` and `subcategories` (how many subcategories it has).

"Uncategorized" is the label for items without a category, so it cannot be used as a category name (case-insensitive).

### `GET /api/categories`
Returns all categories sorted by name. `uses` is how many transactions, monthly payments and income sources point at the category.

Response `200`:
```json
[{ "id": 1, "name": "Groceries", "uses": 12 }]
```

### `POST /api/categories`
Creates a category.

Request:
```json
{ "name": "Groceries" }
```
`name` is required, trimmed, 1 to 100 characters, and must be unique.

Responses:
- `201`: the created category.
- `400`: `{ "error": "Invalid name" }` or `{ "error": "That name is reserved" }`
- `409`: `{ "error": "Category already exists" }`

### `PATCH /api/categories/:id`
Renames a category. Request: `{ "name": "Groceries and household" }`, with the same rules as `POST`. Everything that uses the category follows the new name.

Responses: `204`, `400` for an invalid or reserved name, `404` if the id does not exist, `409` if another category already has the name.

### `DELETE /api/categories/:id`
Deletes a category. Transactions, monthly payments and income sources that used it keep existing, and their `category_id` becomes `null` (shown as Uncategorized).

Response: `204` with no body. Returns `204` even if the id does not exist.

### `GET /api/category-flow`
Net amount of a category, or one of its subcategories, per month or day, for the Details charts. Expenses are negative, income positive. Only periods that have transactions are returned, ordered oldest first.

Query parameters: `category_id` (required), `subcategory_id` (optional, narrows it to that subcategory), `period` (`month`, the default, or `day`), `from` and `to` (`YYYY-MM-DD`, inclusive, both optional).

Response `200`:
```json
[
  { "period": "2026-10", "total_cents": -10000, "transactions": 1 },
  { "period": "2026-11", "total_cents": -50000, "transactions": 2 }
]
```
`period` is `YYYY-MM`, or `YYYY-MM-DD` with `period=day`. Errors: `400` for a malformed id, period or date, `404` if the category (or the subcategory of that category) is not yours or does not exist.

### Subcategories
- `GET /api/subcategories`: every subcategory of the user (`id`, `category_id`, `name`), sorted by name, for dropdowns.
- Transactions, monthly payments and income sources take an optional `subcategory_id` (integer or `null`) on `POST` and `PATCH`, and return `subcategory_id` and `subcategory` (its name). It must belong to the item's category, otherwise `400` `{ "error": "Unknown subcategory" }`. On `PATCH`, changing `category_id` without sending `subcategory_id` clears the old subcategory. `POST /api/transactions/import` rows accept `subcategory_id` too. Deleting a subcategory sets it to `null` on its items.
Subcategory object: `{ "id": number, "category_id": number, "name": string }`. `name` is trimmed, 1 to 100 characters, and unique within its category. A category you do not own is treated as not found.

- `GET /api/categories/:id/subcategories`: the category's subcategories sorted by name. `404` if the category does not exist.
- `POST /api/categories/:id/subcategories`: request `{ "name": "Fruit" }`. `201` with the subcategory, `400` for an invalid name, `404` for an unknown category, `409` `{ "error": "Subcategory already exists" }`.
- `PATCH /api/subcategories/:id`: request `{ "name": "Fresh fruit" }`. `204`, `400`, `404`, or `409` if the category already has that name.
- `DELETE /api/subcategories/:id`: `204`, also when it does not exist. Deleting a category deletes its subcategories.

## Loans

Loan object: `{ "id": number, "loan_type": string, "lender": string, "description": string, "interest_rate_bp": number, "initial_amount_cents": number, "current_balance_cents": number, "monthly_payment_cents": number, "start_date": "YYYY-MM-DD", "end_date": "YYYY-MM-DD" | null }`.

`interest_rate_bp` is the annual rate in hundredths of a percent (`625` is 6.25%), 0 to 10000. Amounts are integer cents: `initial_amount_cents` must be above zero. `current_balance_cents` and `monthly_payment_cents` (what is paid each month) are zero or more; `monthly_payment_cents` is optional and defaults to `0`, meaning not entered. `loan_type` is 1 to 100 characters and `lender` 1 to 200. `description` is optional text of up to 500 characters (trimmed, empty by default; send `""` to clear it). What is paid off is not stored: it is `initial_amount_cents - current_balance_cents`.

- `GET /api/loans`: the user's loans sorted by type, then lender.
- `POST /api/loans`: all fields are required except `end_date`, `description` and `monthly_payment_cents`. `201` with the loan, or `400` `{ "error": "Invalid loan" }` or `{ "error": "The end date is before the start date" }`.
- `PATCH /api/loans/:id`: send only the fields to change (`end_date: null` clears it). `204`, `400` as above, `404` if the loan is not yours or does not exist.
- `DELETE /api/loans/:id`: `204`, also when it does not exist.

## Account types

Account type object: `{ "id": number, "name": string }`. `GET` also returns `uses` (how many bank accounts have the type). Every user starts with `Debit` and `Credit`. Names are trimmed, 1 to 100 characters, and unique per user.

- `GET /api/account-types`: the user's types sorted by name.
- `POST /api/account-types`: request `{ "name": "Savings" }`. `201` with the type, `400` for an invalid name, `409` `{ "error": "Account type already exists" }`.
- `PATCH /api/account-types/:id`: request `{ "name": "Savings account" }`. `204`, `400`, `404`, or `409` if the name is taken.
- `DELETE /api/account-types/:id`: `204`, or `409` `{ "error": "Account type is in use", "uses": n }` while bank accounts have it.

## Bank accounts

Bank account object: `{ "id": number, "name": string, "type_id": number | null, "type": string | null, "initial_balance_cents": number, "statement_day": number | null }`. `statement_day` is the day of the month the bank's statement closes, a whole number from 1 to 31, or `null` when not set. `type` is the name of the account type (see Account types). `GET` also returns `uses`. `POST` returns `type_id` only. `initial_balance_cents` is the opening balance in cents (may be negative, default 0).

### `GET /api/accounts`
Returns all bank accounts sorted by name. `uses` is how many transactions, monthly payments and income sources point at the account.

### `POST /api/accounts`
Request: `{ "name": "Chase", "type_id": 1, "initial_balance_cents": 150025, "statement_day": 15 }`. `statement_day` is optional (`400` `{ "error": "Invalid statement day (1 to 31)" }` when it is not a whole number from 1 to 31). `name` is 1 to 100 characters and unique. `type_id` is optional and must be one of your account types (default: `Debit`, or your first type if you deleted it); an unknown id returns `400` `{ "error": "Unknown account type" }`. `initial_balance_cents` is optional (default 0) and must be an integer.

Responses: `201` with the created account, `400` for an invalid name, initial balance or type, `409` `{ "error": "Bank account already exists" }`.

### `PATCH /api/accounts/:id`
Changes a bank account. Send the fields to change, `name`, `type_id` (an account type id, or `null` for none) and/or `initial_balance_cents` and/or `statement_day` (`null` clears it), with the same rules as `POST`. Everything that uses the account follows a new name.

Request examples: `{ "name": "Chase Checking" }`, `{ "initial_balance_cents": 250000 }`.

Responses: `204`, `400` for an invalid field or nothing to change, `404` if the id does not exist, `409` if another account already has the name.

### `DELETE /api/accounts/:id`
Deletes a bank account that nothing uses. Response: `204` with no body (also when the id does not exist).

If transactions, monthly payments or income sources still use the account, nothing is deleted and the response is `409`:
```json
{ "error": "Bank account is in use", "uses": { "transactions": 1, "monthly_payments": 1, "income_sources": 1 } }
```

### `GET /api/balances`
Returns each bank account's balance (with its account type name in `type`, or `null`): its initial balance plus its transactions dated within an optional range. Accounts with no transactions in the range are included.

Query parameters (both optional, `YYYY-MM-DD`, inclusive): `from` and `to`. Without them every transaction counts. A malformed date returns `400` `{ "error": "Invalid date" }`.

The page calls it with `to` = today for the Bank accounts cards (every transaction through today counts), and with `to` = the last day of the previous month for the Cashflow starting cash.

Response `200`:
```json
[
  {
    "id": 1,
    "name": "Bank of America",
    "type": "Checking",
    "initial_balance_cents": 100000,
    "statement_day": 15,
    "transactions_cents": -10000,
    "balance_cents": 90000
  }
]
```

## Transactions

Transaction object:

| Field | Type | Notes |
|---|---|---|
| `id` | integer | |
| `date` | string | `YYYY-MM-DD` |
| `amount_cents` | integer | Negative is an expense. Positive is income only in the Salary and Rewards categories; in any other category it is a refund, subtracted from that category's expenses (see `kind` below) |
| `description` | string | Up to 500 characters |
| `category_id` | integer or null | |
| `account_id` | integer | Required when creating. Must be an existing bank account. |
| `suspicious` | 0 or 1 | Returned by `GET`. Set by import. |

### `GET /api/transactions`
Returns up to 500 transactions, newest first (by date, then id). Each item also includes `category` (the category name, or `Uncategorized` when none is set) `account_id` and `account` (the bank account id and name).

Optional query parameters:
- `month`: `YYYY-MM`. Returns `400` if malformed.
- `from` and `to`: `YYYY-MM-DD`, both included, to list a day or a week. Either can be used alone. Returns `400` if malformed.
- `category`: a category name, or `Uncategorized` for transactions without one.
- `kind`: `expense` or `income`. A negative amount is an expense. A zero or positive amount is income only in the `Salary`, `Rewards` and `Transfer` categories (any letter case); in any other category, or none, it is an expense (a refund, subtracted from that category's expenses). Returns `400` otherwise.
- `account_id`: only that bank account's transactions. Returns `400` if not an integer.
- `balance`: `1`, only together with `account_id` (`400` otherwise). Adds `balance_cents` to each item: the account's balance after that transaction, which is its initial balance plus every transaction up to and including it (by date, then id).
- `limit`: how many of the newest to return, 1 to 500 (default 500). Returns `400` otherwise.

Response `200`:
```json
[
  {
    "id": 1,
    "date": "2025-01-02",
    "amount_cents": -1250,
    "description": "Lunch",
    "category_id": 1,
    "category": "Groceries"
  }
]
```

### `POST /api/transactions`
Creates a transaction.

Request:
```json
{
  "date": "2025-01-02",
  "amount_cents": -1250,
  "description": "Lunch",
  "category_id": 1,
  "account_id": 1
}
```
- `account_id`: required, an existing bank account id.
- `date`: required, format `YYYY-MM-DD`.
- `amount_cents`: required, integer.
- `description`: optional string (the payee), trimmed and truncated to 500 characters.
- `category_id`: optional integer or `null`.

Responses:
- `201`: the created transaction (without the `category` name field).
- `400`: `{ "error": "Invalid transaction" }`, `{ "error": "Unknown category" }` when `category_id` does not exist, or `{ "error": "Unknown account" }` when `account_id` does not exist.

### `GET /api/summary`
Returns the sum of all transactions per category, month and kind. `?account_id=<id>` limits the totals to one bank account (`400` if it is not an integer); `?account_ids=1,2,3` limits them to several accounts at once (1 to 500 whole numbers, `400` `{ "error": "Invalid account_ids" }` otherwise). With `?period=day` the `month` field holds the day (`YYYY-MM-DD`) instead of `YYYY-MM`; any other `period` except `month` returns `400`. `kind` is `expense` for negative amounts, and also for zero or positive amounts in any category except `Salary`, `Rewards` and `Transfer` (a refund, which the page subtracts from that category's expenses). It is `income` for zero or positive amounts in those three categories. A category with both has two rows per month. Transactions without a category are grouped as `Uncategorized`. Only combinations that have transactions are returned.

Response `200`:
```json
[
  { "category": "Dining", "subcategory": null, "month": "2026-11", "kind": "expense", "total_cents": -1250 },
  { "category": "Uncategorized", "subcategory": null, "month": "2026-11", "kind": "income", "total_cents": 5000 }
]
```

### `POST /api/transfers`
Moves money between two of your bank accounts by saving two transactions in one step: a negative one on the `from` account and a positive one on the `to` account, with the same date, payee, category and subcategory. If anything is invalid, neither is saved.

Request:
```json
{
  "date": "2026-11-17",
  "amount_cents": 12500,
  "from_account_id": 3,
  "to_account_id": 5,
  "category_id": 9,
  "subcategory_id": null,
  "description": "To savings"
}
```
`amount_cents` must be a positive integer (the amount moved). `category_id` must be your category named `Transfer` (any letter case). `subcategory_id` is optional and must belong to that category. `description` is optional.

Responses:
- `201`: `{ "from": <transaction>, "to": <transaction> }`, each with `id`, `date`, `amount_cents`, `description`, `category_id`, `subcategory_id` and `account_id`.
- `400`: `{ "error": "Invalid transfer" }`, `{ "error": "Choose two different accounts" }`, `{ "error": "Unknown account" }`, `{ "error": "Unknown category" }`, `{ "error": "A transfer needs the Transfer category" }` or `{ "error": "Unknown subcategory" }`.

### `POST /api/transactions/import`
Saves up to 500 reviewed transactions in one call. Rows whose `reference` already exists in the database are skipped, so importing the same file twice is safe. Transactions flagged `suspicious` that were newly saved are emailed to `SUSPICIOUS_EMAIL_TO`. The transactions are saved before the email is attempted, so an email failure does not lose data.

Each row names its own bank account, so one call can import files from several accounts.

Request:
```json
{
  "transactions": [
    {
      "date": "2026-11-17",
      "amount_cents": -6543,
      "description": "HARMONS - BANGERTER #1 DRAPER UT",
      "reference": "55263526321970079790065",
      "category_id": 1,
      "suspicious": false,
      "account_id": 1
    }
  ]
}
```
- `account_id`: required on every row, an existing bank account id.
- `reference`: string up to 100 characters, or `null`.
- `category_id`: an existing category id, or `null`.
- `suspicious`: required boolean.

Responses:
- `200`:
  ```json
  { "imported": 2, "skipped_duplicates": 0, "suspicious": 1,
    "email_sent": false, "email_note": "Email is not configured" }
  ```
- `400`: `{ "error": "..." }` for an empty or oversized list, an invalid row, an unknown category, or an unknown account.

### `PATCH /api/transactions/:id`
Changes a saved transaction. Send only the fields to change: `date` (`YYYY-MM-DD`), `amount_cents` (integer), `description` (the payee, trimmed, up to 500 characters), `category_id` (an existing category, or `null` for none) and `account_id` (an existing bank account). The suspicious flag and the bank reference cannot be changed.

Request example: `{ "description": "Coffee Shop", "amount_cents": -1250, "category_id": 3 }`

Responses: `204`, `400` `{ "error": "Invalid transaction" }` for an invalid field or no fields, `{ "error": "Unknown category" }` or `{ "error": "Unknown account" }`, and `404` if the id does not exist.

### `DELETE /api/transactions/:id`
Deletes a transaction.

Response: `204` with no body. Returns `204` even if the id does not exist.

## Monthly payments
Shown as **Spending - Recurring Payments** on the page. The endpoint keeps its original name.
Monthly payment object:
| Field | Type | Notes |
|---|---|---|
| `id` | integer | |
| `account_id` | integer | The payment's **Bank Account** on the page: an existing bank account the money leaves |
| `account` | string | Bank account name (returned by `GET` only) |
| `where_to` | string | The **Payee** on the page. 1 to 200 characters |
| `what_for` | string | Up to 200 characters, may be empty |
| `category_id` | integer or null | Optional. An existing category. |
| `category` | string or null | Category name (returned by `GET` only) |
| `subcategory_id` | integer or null | Optional. A subcategory of the category. |
| `subcategory` | string or null | Subcategory name (returned by `GET` only) |
| `amount_cents` | integer | Greater than 0 |
| `frequency` | string | `weekly`, `biweekly`, `semimonthly`, `monthly`, `quarterly`, `semiannual` (twice a year, every 6 months), `yearly`, `biennial` (every 2 years) or `triennial` (every 3 years) |
| `start_date` | string | `YYYY-MM-DD`, must be a real date. The first payment; every later one follows from it. |
| `end_date` | string or null | `YYYY-MM-DD`, not before `start_date`. The last possible payment; `null` means no end. |

The schedule works as for income sources: weekly and every 2 weeks step 7 and 14 days from `start_date`, twice a month uses the start day and the day 15 days away, monthly, quarterly, semiannual, yearly, biennial and triennial repeat the start day every 1, 3, 6, 12, 24 and 36 months (shortened in short months). Earlier versions had `day_of_month` and `last_payment_date` instead; they no longer exist.
### `GET /api/monthly-payments`
Returns all monthly payments ordered by `start_date`, then id. (The page re-orders them by next payment date.)
### `POST /api/monthly-payments`
Creates a monthly payment. `account_id`, `where_to`, `amount_cents`, `frequency` and `start_date` are required. `what_for`, `end_date`, `category_id` and `subcategory_id` are optional.
Responses: `201` with the created payment, `400` `{ "error": "Invalid monthly payment" }`, `{ "error": "The end date is before the start date" }`, `{ "error": "Unknown account" }`, `{ "error": "Unknown category" }` or `{ "error": "Unknown subcategory" }`.
### `PATCH /api/monthly-payments/:id`
Partial update. Send only the fields to change, using the same rules as `POST`. `end_date` may be `null` to clear it. The two dates are compared only when one of them is in the request.
Request example: `{ "end_date": "2026-11-15" }`
Responses: `204`, `400` for an invalid field or no fields (`{ "error": "Invalid monthly payment" }`), an end date before the start date, an unknown `account_id` (`{ "error": "Unknown account" }`) or an unknown `category_id` (`{ "error": "Unknown category" }`), `404` if the id does not exist. Send `"category_id": null` to clear the category.
### `DELETE /api/monthly-payments/:id`
Response: `204` with no body. Returns `204` even if the id does not exist.
## Income sources
Shown as **Earnings - Income (Net)** on the page.

Expected income, shown in the "Income" table on the right of the page. This is separate from income transactions.

| Field | Type | Notes |
|---|---|---|
| `id` | integer | |
| `who` | string | 1 to 100 characters |
| `where_from` | string | 1 to 200 characters |
| `category_id` | integer or null | Optional. An existing category. |
| `category` | string or null | Category name (returned by `GET` only) |
| `start_date` | string or null | `YYYY-MM-DD`, optional. The first payday. The forecast needs it. |
| `end_date` | string or null | `YYYY-MM-DD`, optional. The last day a payday can fall on: nothing is forecast after it. `400` `{ "error": "The end date is before the start date" }` when it is before `start_date` (checked when either date is sent). |
| `account_id` | integer or null | Optional. The bank account that receives the income. |
| `account` | string or null | Bank account name (returned by `GET` only) |
| `frequency` | string | `weekly`, `biweekly`, `semimonthly`, `monthly`, `quarterly`, `semiannual` (twice a year, every 6 months), `yearly`, `biennial` (every 2 years) or `triennial` (every 3 years) |
| `amount_cents` | integer | Greater than 0 |

### `GET /api/income-sources`
Returns all income sources ordered by `start_date` (sources without one first), then id, like `GET /api/monthly-payments`. (The page re-orders them by next payment date.)

### `POST /api/income-sources`
Creates an income source. `who`, `where_from`, `frequency` and `amount_cents` are required. `category_id`, `start_date`, `end_date` and `account_id` are optional. A source without `start_date` is left out of the forecast. An unknown `account_id` returns `400` `{ "error": "Unknown account" }`.

Responses: `201` with the created record, `400` `{ "error": "Invalid income source" }` or `{ "error": "Unknown category" }`.

### `PATCH /api/income-sources/:id`
Partial update. Send only the fields to change, using the same rules as `POST`.

Responses: `204`, `400` for an invalid field, no recognized fields, or an unknown category, `404` if the id does not exist. Send `"category_id": null` to clear the category.

### `DELETE /api/income-sources/:id`
Response: `204` with no body. Returns `204` even if the id does not exist.

## Forecast adjustments

Your own forecast for one category in one month. The page uses them for the current month: the "forecasted" value of a category is its forecast minus what is already real, and an adjustment replaces the calculated forecast. Adjustments for other months are stored but not used.

`forecast_cents` is the month's total forecast for the category, always zero or more. `category_id` is `null` for Uncategorized.

### `GET /api/forecast-overrides?month=YYYY-MM`
Returns the adjustments of that month, or `400` `{ "error": "Invalid month" }`.

```json
[{ "kind": "expense", "category_id": 7, "category": "Bills", "forecast_cents": 115000 }]
```

### `PUT /api/forecast-overrides`
Sets or replaces the adjustment for a month, kind and category. Request: `{ "month": "2026-11", "kind": "expense", "category_id": 7, "forecast_cents": 115000 }`, where `kind` is `expense` or `income`.

Responses: `204`, `400` for an invalid field or `{ "error": "Unknown category" }`.

### `DELETE /api/forecast-overrides?month=YYYY-MM&kind=expense&category_id=7`
Removes the adjustment, so the calculated forecast applies again. Leave out `category_id` for Uncategorized. Response: `204` (also when nothing was there), or `400` for an invalid month or kind.

Deleting a category also removes its adjustments.

## Example

```
curl -X POST http://localhost:8787/api/transactions \
  -H 'content-type: application/json' \
  -d '{"date":"2025-01-02","amount_cents":-1250,"description":"Lunch","account_id":1}'
```
