-- First payment date of an income source. The forecast generates paydays from this date.
ALTER TABLE income_sources ADD COLUMN start_date TEXT;  -- YYYY-MM-DD
