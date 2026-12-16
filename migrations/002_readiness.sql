ALTER TABLE bills DROP CONSTRAINT IF EXISTS bills_status_check;
ALTER TABLE bills ADD CONSTRAINT bills_status_check CHECK(status IN ('draft','pending','paid','cancelled','expired'));
ALTER TABLE bills ADD COLUMN merchant_name TEXT;
ALTER TABLE bills ADD COLUMN currency TEXT NOT NULL DEFAULT 'USD' CHECK(currency='USD');
ALTER TABLE bills ADD COLUMN expires_at TIMESTAMPTZ;
ALTER TABLE bills DISABLE TRIGGER immutable_paid_bill;
UPDATE bills b SET merchant_name=m.name FROM merchants m WHERE m.id=b.merchant_id;
-- Drain existing deferred checks before changing trigger/table metadata on a populated database.
SET CONSTRAINTS ALL IMMEDIATE;
ALTER TABLE bills ENABLE TRIGGER immutable_paid_bill;
ALTER TABLE bills ALTER COLUMN merchant_name SET NOT NULL;
SET CONSTRAINTS ALL DEFERRED;
CREATE FUNCTION snapshot_bill_merchant() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.merchant_name IS NULL THEN SELECT name INTO NEW.merchant_name FROM merchants WHERE id=NEW.merchant_id; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER snapshot_bill BEFORE INSERT ON bills FOR EACH ROW EXECUTE FUNCTION snapshot_bill_merchant();
CREATE INDEX bills_customer_time ON bills(customer_id,created_at DESC,id DESC);
CREATE INDEX bills_merchant_status_time ON bills(merchant_id,status,created_at DESC,id DESC);
CREATE INDEX payments_time ON payments(created_at DESC,id DESC);
CREATE INDEX ledger_customer_time ON reward_ledger(customer_id,created_at DESC,id DESC);
CREATE INDEX attempts_customer_time ON payment_attempts(customer_id,created_at DESC,id DESC);
CREATE OR REPLACE FUNCTION assert_payment_reconciles() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE payment_ref TEXT;
BEGIN
  IF TG_TABLE_NAME='payments' THEN payment_ref=NEW.id;
  ELSIF TG_TABLE_NAME='reward_ledger' THEN payment_ref=NEW.payment_id;
  ELSE
    SELECT id INTO payment_ref FROM payments WHERE bill_id=NEW.id;
    IF NEW.status='paid' AND payment_ref IS NULL THEN RAISE EXCEPTION 'Paid bill requires a payment'; END IF;
  END IF;
  IF payment_ref IS NOT NULL AND EXISTS(SELECT 1 FROM payment_reconciliation WHERE id=payment_ref AND NOT valid)
  THEN RAISE EXCEPTION 'Payment and reward ledger do not reconcile'; END IF;
  RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER inserted_bill_reconciles AFTER INSERT ON bills DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION assert_payment_reconciles();
CREATE VIEW accounting_issues AS
  SELECT 'payment_mismatch'::text AS kind,id AS reference,bill_id FROM payment_reconciliation WHERE NOT valid
  UNION ALL SELECT 'paid_bill_without_payment',b.id,b.id FROM bills b LEFT JOIN payments p ON p.bill_id=b.id WHERE b.status='paid' AND p.id IS NULL;
