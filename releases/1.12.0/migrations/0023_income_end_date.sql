-- Optional last day of an income source, like the end date of a recurring payment. An added column keeps the previous
-- version working.
ALTER TABLE income_sources ADD COLUMN end_date TEXT;
