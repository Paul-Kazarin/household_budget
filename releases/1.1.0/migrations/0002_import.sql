ALTER TABLE transactions ADD COLUMN reference TEXT;
ALTER TABLE transactions ADD COLUMN suspicious INTEGER NOT NULL DEFAULT 0;

-- Bank reference numbers identify a transaction, so re-importing a file skips rows already saved.
CREATE UNIQUE INDEX idx_transactions_reference
  ON transactions(reference) WHERE reference IS NOT NULL;

INSERT OR IGNORE INTO categories (name) VALUES
  ('Groceries'), ('Dining'), ('Shopping'), ('Transport'), ('Health'),
  ('Entertainment'), ('Bills'), ('Income'), ('Transfer'), ('Other');
