-- Loans the user keeps track of (mortgage, car loan, student loan, ...). Amounts are in cents, the interest
-- rate in hundredths of a percent (6.25% is 625). What is paid off is calculated, not stored.
CREATE TABLE loans (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id),
  loan_type TEXT NOT NULL,
  lender TEXT NOT NULL,
  interest_rate_bp INTEGER NOT NULL CHECK (interest_rate_bp BETWEEN 0 AND 10000),
  initial_amount_cents INTEGER NOT NULL CHECK (initial_amount_cents > 0),
  current_balance_cents INTEGER NOT NULL CHECK (current_balance_cents >= 0),
  start_date TEXT NOT NULL,  -- YYYY-MM-DD
  end_date TEXT              -- YYYY-MM-DD, optional
);
CREATE INDEX idx_loans_user ON loans(user_id);
