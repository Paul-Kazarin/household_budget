-- Kind of bank account: debit (checking, savings, cash) or credit (credit card).
ALTER TABLE bank_accounts ADD COLUMN type TEXT NOT NULL DEFAULT 'debit' CHECK (type IN ('debit', 'credit'));
