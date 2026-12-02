-- Several users: every record gets an owner. Existing data is assigned to the first user (the owner).
-- Category and account names, and bank references, are unique per user instead of globally, which
-- SQLite can only change by rebuilding the tables. To keep the rebuild from triggering foreign key
-- actions (ON DELETE SET NULL / CASCADE), the child tables are saved and dropped first, then the
-- parents are rebuilt, then the children are recreated and refilled with the same ids.
CREATE TABLE users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
INSERT INTO users (id, email) VALUES (1, 'kazarinp@gmail.com');

CREATE TABLE _tx AS SELECT * FROM transactions;
CREATE TABLE _pay AS SELECT * FROM monthly_payments;
CREATE TABLE _inc AS SELECT * FROM income_sources;
CREATE TABLE _ovr AS SELECT * FROM forecast_overrides;
CREATE TABLE _cat AS SELECT * FROM categories;
CREATE TABLE _acc AS SELECT * FROM bank_accounts;
DROP TABLE transactions;
DROP TABLE monthly_payments;
DROP TABLE income_sources;
DROP TABLE forecast_overrides;
DROP TABLE categories;
DROP TABLE bank_accounts;

CREATE TABLE categories (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id),
  name TEXT NOT NULL,
  UNIQUE (user_id, name)
);
CREATE TABLE bank_accounts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id),
  name TEXT NOT NULL,
  initial_balance_cents INTEGER NOT NULL DEFAULT 0,
  type TEXT NOT NULL DEFAULT 'debit' CHECK (type IN ('debit', 'credit')),
  UNIQUE (user_id, name)
);
INSERT INTO categories (id, user_id, name) SELECT id, 1, name FROM _cat;
INSERT INTO bank_accounts (id, user_id, name, initial_balance_cents, type)
  SELECT id, 1, name, initial_balance_cents, type FROM _acc;

CREATE TABLE transactions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id),
  date TEXT NOT NULL,                -- YYYY-MM-DD
  amount_cents INTEGER NOT NULL,     -- negative = expense, positive = income
  description TEXT NOT NULL DEFAULT '',
  category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL,
  reference TEXT,
  suspicious INTEGER NOT NULL DEFAULT 0,
  account_id INTEGER REFERENCES bank_accounts(id)
);
CREATE INDEX idx_transactions_user_date ON transactions(user_id, date);
CREATE INDEX idx_transactions_account ON transactions(account_id);
-- Bank reference numbers identify a transaction, so re-importing a file skips rows already saved.
CREATE UNIQUE INDEX idx_transactions_reference
  ON transactions(user_id, reference) WHERE reference IS NOT NULL;
CREATE TABLE monthly_payments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id),
  account_id INTEGER NOT NULL REFERENCES bank_accounts(id),
  where_to TEXT NOT NULL,
  what_for TEXT NOT NULL DEFAULT '',
  amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
  day_of_month INTEGER NOT NULL CHECK (day_of_month BETWEEN 1 AND 31),
  last_payment_date TEXT,
  category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL
);
CREATE TABLE income_sources (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id),
  who TEXT NOT NULL,
  where_from TEXT NOT NULL,
  frequency TEXT NOT NULL
    CHECK (frequency IN ('weekly', 'biweekly', 'semimonthly', 'monthly', 'quarterly', 'yearly')),
  amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
  category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL,
  start_date TEXT,
  account_id INTEGER REFERENCES bank_accounts(id)
);
CREATE TABLE forecast_overrides (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id),
  month TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('expense', 'income')),
  category_id INTEGER REFERENCES categories(id) ON DELETE CASCADE,
  forecast_cents INTEGER NOT NULL CHECK (forecast_cents >= 0)
);
CREATE UNIQUE INDEX idx_forecast_overrides
  ON forecast_overrides(user_id, month, kind, IFNULL(category_id, 0));

INSERT INTO transactions (id, user_id, date, amount_cents, description, category_id, reference, suspicious, account_id)
  SELECT id, 1, date, amount_cents, description, category_id, reference, suspicious, account_id FROM _tx;
INSERT INTO monthly_payments (id, user_id, account_id, where_to, what_for, amount_cents, day_of_month, last_payment_date, category_id)
  SELECT id, 1, account_id, where_to, what_for, amount_cents, day_of_month, last_payment_date, category_id FROM _pay;
INSERT INTO income_sources (id, user_id, who, where_from, frequency, amount_cents, category_id, start_date, account_id)
  SELECT id, 1, who, where_from, frequency, amount_cents, category_id, start_date, account_id FROM _inc;
INSERT INTO forecast_overrides (id, user_id, month, kind, category_id, forecast_cents)
  SELECT id, 1, month, kind, category_id, forecast_cents FROM _ovr;

DROP TABLE _tx;
DROP TABLE _pay;
DROP TABLE _inc;
DROP TABLE _ovr;
DROP TABLE _cat;
DROP TABLE _acc;
