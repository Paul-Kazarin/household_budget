-- Optional category for monthly payments and expected income. Deleting a category clears it.
ALTER TABLE monthly_payments ADD COLUMN category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL;
ALTER TABLE income_sources   ADD COLUMN category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL;
