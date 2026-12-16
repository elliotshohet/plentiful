ALTER TABLE customers ADD COLUMN role TEXT NOT NULL DEFAULT 'customer'
  CHECK (role IN ('customer','merchant','admin'));
ALTER TABLE customers ADD COLUMN merchant_id TEXT REFERENCES merchants(id);
ALTER TABLE customers ADD CONSTRAINT merchant_identity_scope
  CHECK ((role='merchant' AND merchant_id IS NOT NULL) OR (role<>'merchant' AND merchant_id IS NULL));
