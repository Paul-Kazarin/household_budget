-- Three more frequencies for Monthly payments and Income: twice a year (every 6 months), every 2 years and
-- every 3 years. The allowed frequencies are a CHECK constraint, which SQLite can only change by rebuilding the
-- table. Both tables are leaves (nothing references them), so they are copied as they are, ids included.
CREATE TABLE monthly_payments_new (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id),
  account_id INTEGER NOT NULL REFERENCES bank_accounts(id),
  where_to TEXT NOT NULL,
  what_for TEXT NOT NULL DEFAULT '',
  amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
  frequency TEXT NOT NULL DEFAULT 'monthly'
    CHECK (frequency IN ('weekly', 'biweekly', 'semimonthly', 'monthly', 'quarterly', 'semiannual', 'yearly', 'biennial', 'triennial')),
  start_date TEXT,  -- YYYY-MM-DD; the API requires it
  end_date TEXT,    -- YYYY-MM-DD, optional
  category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL,
  subcategory_id INTEGER REFERENCES subcategories(id) ON DELETE SET NULL
);
INSERT INTO monthly_payments_new
  (id, user_id, account_id, where_to, what_for, amount_cents, frequency, start_date, end_date, category_id, subcategory_id)
  SELECT id, user_id, account_id, where_to, what_for, amount_cents, frequency, start_date, end_date, category_id, subcategory_id
  FROM monthly_payments;
DROP TABLE monthly_payments;
ALTER TABLE monthly_payments_new RENAME TO monthly_payments;

CREATE TABLE income_sources_new (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id),
  who TEXT NOT NULL,
  where_from TEXT NOT NULL,
  frequency TEXT NOT NULL
    CHECK (frequency IN ('weekly', 'biweekly', 'semimonthly', 'monthly', 'quarterly', 'semiannual', 'yearly', 'biennial', 'triennial')),
  amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
  category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL,
  subcategory_id INTEGER REFERENCES subcategories(id) ON DELETE SET NULL,
  start_date TEXT,
  account_id INTEGER REFERENCES bank_accounts(id)
);
INSERT INTO income_sources_new
  (id, user_id, who, where_from, frequency, amount_cents, category_id, subcategory_id, start_date, account_id)
  SELECT id, user_id, who, where_from, frequency, amount_cents, category_id, subcategory_id, start_date, account_id
  FROM income_sources;
DROP TABLE income_sources;
ALTER TABLE income_sources_new RENAME TO income_sources;
