CREATE TABLE income_sources (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  who TEXT NOT NULL,
  where_from TEXT NOT NULL,
  frequency TEXT NOT NULL
    CHECK (frequency IN ('weekly', 'biweekly', 'semimonthly', 'monthly', 'quarterly', 'yearly')),
  amount_cents INTEGER NOT NULL CHECK (amount_cents > 0)
);
