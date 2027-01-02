-- The user's own forecast for one category in one month (used for the current month).
-- forecast_cents is the month's total forecast for that category, always positive.
CREATE TABLE forecast_overrides (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  month TEXT NOT NULL,                                       -- YYYY-MM
  kind TEXT NOT NULL CHECK (kind IN ('expense', 'income')),
  category_id INTEGER REFERENCES categories(id) ON DELETE CASCADE,  -- NULL = Uncategorized
  forecast_cents INTEGER NOT NULL CHECK (forecast_cents >= 0)
);

CREATE UNIQUE INDEX idx_forecast_overrides ON forecast_overrides(month, kind, IFNULL(category_id, 0));
