-- Account types become the user's own list (they were fixed to debit and credit). Every user starts with
-- Debit and Credit, and accounts keep their current type.
CREATE TABLE account_types (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id),
  name TEXT NOT NULL,
  UNIQUE (user_id, name)
);
INSERT INTO account_types (user_id, name) SELECT id, 'Debit' FROM users;
INSERT INTO account_types (user_id, name) SELECT id, 'Credit' FROM users;
ALTER TABLE bank_accounts ADD COLUMN type_id INTEGER REFERENCES account_types(id);
UPDATE bank_accounts
SET type_id = (
  SELECT t.id FROM account_types t
  WHERE t.user_id = bank_accounts.user_id AND lower(t.name) = bank_accounts.type
);
ALTER TABLE bank_accounts DROP COLUMN type;
