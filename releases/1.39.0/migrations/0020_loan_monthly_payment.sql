-- What the user pays on a loan each month, in cents. Optional: 0 means not entered.
ALTER TABLE loans ADD COLUMN monthly_payment_cents INTEGER NOT NULL DEFAULT 0 CHECK (monthly_payment_cents >= 0);
