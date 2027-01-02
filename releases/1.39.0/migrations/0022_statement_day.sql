-- Day of the month the bank's statement closes (1 to 31), optional. Information only for now: it is shown in the
-- Bank accounts dialog and in the Cash accounts and Savings tables. An added column keeps the previous version working.
ALTER TABLE bank_accounts ADD COLUMN statement_day INTEGER CHECK (statement_day IS NULL OR statement_day BETWEEN 1 AND 31);
