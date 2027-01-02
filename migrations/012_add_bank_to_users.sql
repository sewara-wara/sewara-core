-- Owner bank account for receiving transfers. Sensitive: never returned by public endpoints.
-- Shown to a renter only after their booking is confirmed.

ALTER TABLE users
  ADD COLUMN bank_name          VARCHAR(50) NULL,
  ADD COLUMN bank_account_no    VARCHAR(30) NULL,
  ADD COLUMN bank_account_name  VARCHAR(100) NULL;
