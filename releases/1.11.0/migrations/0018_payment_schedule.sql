-- Monthly payments get a schedule like income sources: a frequency, a start date and an optional end date,
-- instead of a day of the month and a last payment date.
--
-- Existing payments stay monthly. Each one starts on its old day of the month in November of the year this
-- migration runs (November has 30 days, so day 31 becomes the 30th), and the old last payment date becomes the
-- end date. The old day_of_month column is dropped: its day lives on in the start date.
ALTER TABLE monthly_payments ADD COLUMN frequency TEXT NOT NULL DEFAULT 'monthly'
  CHECK (frequency IN ('weekly', 'biweekly', 'semimonthly', 'monthly', 'quarterly', 'yearly'));
ALTER TABLE monthly_payments ADD COLUMN start_date TEXT;  -- YYYY-MM-DD; the API requires it
UPDATE monthly_payments
SET start_date = strftime('%Y', 'now') || '-11-' || printf('%02d', min(day_of_month, 30));
ALTER TABLE monthly_payments RENAME COLUMN last_payment_date TO end_date;
ALTER TABLE monthly_payments DROP COLUMN day_of_month;
