# API Reference

Base URL: `http://localhost:8787` (local) or your deployed Worker URL.
All endpoints are under `/api`. Requests and responses use JSON.

**Authentication:** every request must carry a valid Cloudflare Access JWT (`Cf-Access-Jwt-Assertion`, added by Access at the edge). Missing or invalid tokens return `401`. See the README for setup. Locally, `DISABLE_AUTH=true` in `.dev.vars` skips the check.

## Errors

Errors return a JSON body of the form `{ "error": "message" }`.

| Status | Meaning |
|---|---|
| 401 | Missing or invalid Access token |
| 400 | Invalid request body |
| 500 | Auth not configured (team domain or AUD missing) |
| 409 | Conflict (duplicate category name) |

## Health

### `GET /api/health`
Response `200`:
```json
{ "ok": true }
```

## Categories

Category object: `{ "id": number, "name": string }`

### `GET /api/categories`
Returns all categories sorted by name.

Response `200`:
```json
[{ "id": 1, "name": "Groceries" }]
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
- `400`: `{ "error": "Invalid name" }`
- `409`: `{ "error": "Category already exists" }`

### `DELETE /api/categories/:id`
Deletes a category. Transactions that used it keep existing, and their `category_id` becomes `null`.

Response: `204` with no body. Returns `204` even if the id does not exist.

## Transactions

Transaction object:

| Field | Type | Notes |
|---|---|---|
| `id` | integer | |
| `date` | string | `YYYY-MM-DD` |
| `amount_cents` | integer | Negative is an expense, positive is income |
| `description` | string | Up to 500 characters |
| `category_id` | integer or null | |

### `GET /api/transactions`
Returns up to 500 transactions, newest first (by date, then id). Each item also includes `category` (the category name or `null`).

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
  "category_id": 1
}
```
- `date`: required, format `YYYY-MM-DD`.
- `amount_cents`: required, integer.
- `description`: optional string, truncated to 500 characters.
- `category_id`: optional integer or `null`.

Responses:
- `201`: the created transaction (without the `category` name field).
- `400`: `{ "error": "Invalid transaction" }`

### `DELETE /api/transactions/:id`
Deletes a transaction.

Response: `204` with no body. Returns `204` even if the id does not exist.

## Example

```
curl -X POST http://localhost:8787/api/transactions \
  -H 'content-type: application/json' \
  -d '{"date":"2025-01-02","amount_cents":-1250,"description":"Lunch"}'
```
