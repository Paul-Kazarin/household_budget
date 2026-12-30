-- Bank account that receives an income source (shown in the forecast details).
ALTER TABLE income_sources ADD COLUMN account_id INTEGER REFERENCES bank_accounts(id);
