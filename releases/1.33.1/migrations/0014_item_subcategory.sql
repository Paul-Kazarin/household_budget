-- Optional subcategory on transactions, monthly payments and income sources. Deleting the subcategory
-- (or its category) clears it. It must belong to the item's category; the API checks that.
ALTER TABLE transactions     ADD COLUMN subcategory_id INTEGER REFERENCES subcategories(id) ON DELETE SET NULL;
ALTER TABLE monthly_payments ADD COLUMN subcategory_id INTEGER REFERENCES subcategories(id) ON DELETE SET NULL;
ALTER TABLE income_sources   ADD COLUMN subcategory_id INTEGER REFERENCES subcategories(id) ON DELETE SET NULL;
