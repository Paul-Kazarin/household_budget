CREATE TABLE monthly_payments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  account_id INTEGER NOT NULL REFERENCES bank_accounts(id),  -- where from
  where_to TEXT NOT NULL,
  what_for TEXT NOT NULL DEFAULT '',
  amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
  day_of_month INTEGER NOT NULL CHECK (day_of_month BETWEEN 1 AND 31),
  last_payment_date TEXT                                      -- YYYY-MM-DD, optional
);
