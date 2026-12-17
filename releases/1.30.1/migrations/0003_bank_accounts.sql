CREATE TABLE bank_accounts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE
);

INSERT INTO bank_accounts (name) VALUES ('Bank of America');

-- SQLite requires a NULL default when adding a REFERENCES column; the API requires it on new rows.
ALTER TABLE transactions ADD COLUMN account_id INTEGER REFERENCES bank_accounts(id);

UPDATE transactions
SET account_id = (SELECT id FROM bank_accounts WHERE name = 'Bank of America');

CREATE INDEX idx_transactions_account ON transactions(account_id);
