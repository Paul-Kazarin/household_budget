-- A free-text note on each loan (what it is for, account number hint, terms...). Optional, empty by default.
ALTER TABLE loans ADD COLUMN description TEXT NOT NULL DEFAULT '';
