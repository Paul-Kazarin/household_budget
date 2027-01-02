-- Opening balance of a bank account, in cents (may be negative, e.g. a credit card).
ALTER TABLE bank_accounts ADD COLUMN initial_balance_cents INTEGER NOT NULL DEFAULT 0;
