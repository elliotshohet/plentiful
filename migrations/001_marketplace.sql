-- Additive migration: legacy customers, bills, payments, and ledger remain intact.
ALTER TABLE customers ADD COLUMN IF NOT EXISTS email TEXT;
ALTER TABLE customers ADD COLUMN IF NOT EXISTS avatar TEXT NOT NULL DEFAULT '🌿';
ALTER TABLE customers ADD COLUMN IF NOT EXISTS default_card TEXT NOT NULL DEFAULT 'everyday';
ALTER TABLE customers ADD COLUMN IF NOT EXISTS preferences JSONB NOT NULL DEFAULT '{}';
UPDATE customers SET email=id || '@example.test' WHERE email IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS customers_email_unique ON customers(lower(email));
ALTER TABLE bills ADD COLUMN IF NOT EXISTS item_name TEXT NOT NULL DEFAULT 'Merchant visit';
ALTER TABLE bills ADD COLUMN IF NOT EXISTS quantity INTEGER NOT NULL DEFAULT 1 CHECK (quantity BETWEEN 1 AND 5);
ALTER TABLE bills ADD COLUMN IF NOT EXISTS unit_price INTEGER;
ALTER TABLE bills ADD COLUMN IF NOT EXISTS draft_key TEXT UNIQUE;
ALTER TABLE payments ADD COLUMN IF NOT EXISTS card_label TEXT NOT NULL DEFAULT 'Everyday demo card •••• 4242';
ALTER TABLE payments ADD COLUMN IF NOT EXISTS total INTEGER;
UPDATE payments p SET total=b.total FROM bills b WHERE p.bill_id=b.id AND p.total IS NULL;
ALTER TABLE payments ALTER COLUMN total SET NOT NULL;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='payment_funding_matches') THEN
    ALTER TABLE payments ADD CONSTRAINT payment_funding_matches CHECK (card + rewards = total AND earned = floor(card::numeric * 30 / 100));
  END IF;
END $$;
CREATE UNIQUE INDEX IF NOT EXISTS ledger_payment_kind_unique ON reward_ledger(payment_id,kind) WHERE payment_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS ledger_opening_unique ON reward_ledger(customer_id) WHERE kind='opening';
CREATE TABLE IF NOT EXISTS payment_attempts (
  id TEXT PRIMARY KEY,
  customer_id TEXT NOT NULL REFERENCES customers(id),
  bill_id TEXT NOT NULL REFERENCES bills(id),
  request_key TEXT NOT NULL,
  fingerprint TEXT NOT NULL,
  outcome TEXT NOT NULL CHECK(outcome IN ('paid','declined')),
  response JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(customer_id,request_key)
);
CREATE TABLE IF NOT EXISTS schema_migrations (version TEXT PRIMARY KEY);
-- Future financial writes must use signed, unique ledger events.
CREATE OR REPLACE FUNCTION guard_reward_ledger() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP <> 'INSERT' THEN RAISE EXCEPTION 'Reward ledger entries are immutable'; END IF;
  IF NEW.kind NOT IN ('earned','redeemed','opening') OR
    (NEW.kind='earned' AND (NEW.amount<=0 OR NEW.payment_id IS NULL)) OR
    (NEW.kind='redeemed' AND (NEW.amount>=0 OR NEW.payment_id IS NULL)) OR
    (NEW.kind='opening' AND (NEW.amount<0 OR NEW.payment_id IS NOT NULL))
  THEN RAISE EXCEPTION 'Invalid reward ledger event'; END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS reward_ledger_guard ON reward_ledger;
CREATE TRIGGER reward_ledger_guard BEFORE INSERT OR UPDATE OR DELETE ON reward_ledger FOR EACH ROW EXECUTE FUNCTION guard_reward_ledger();
CREATE OR REPLACE VIEW payment_reconciliation AS
SELECT p.id, p.bill_id,
 p.total=b.total AND p.card+p.rewards=b.total AND p.earned=floor(p.card::numeric*30/100)
 AND COALESCE(SUM(l.amount) FILTER (WHERE l.kind='earned'),0)=p.earned
 AND -COALESCE(SUM(l.amount) FILTER (WHERE l.kind='redeemed'),0)=p.rewards
 AND COUNT(*) FILTER (WHERE l.customer_id<>b.customer_id)=0
 AND b.status='paid' AS valid
FROM payments p JOIN bills b ON b.id=p.bill_id LEFT JOIN reward_ledger l ON l.payment_id=p.id
GROUP BY p.id,b.id;
CREATE OR REPLACE FUNCTION assert_payment_reconciles() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE payment_ref TEXT;
BEGIN
  IF TG_TABLE_NAME='payments' THEN payment_ref=NEW.id;
  ELSIF TG_TABLE_NAME='reward_ledger' THEN payment_ref=NEW.payment_id;
  ELSE SELECT id INTO payment_ref FROM payments WHERE bill_id=NEW.id;
  END IF;
  IF payment_ref IS NOT NULL AND EXISTS(SELECT 1 FROM payment_reconciliation WHERE id=payment_ref AND NOT valid)
  THEN RAISE EXCEPTION 'Payment and reward ledger do not reconcile'; END IF;
  RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS payment_reconciles ON payments;
CREATE CONSTRAINT TRIGGER payment_reconciles AFTER INSERT OR UPDATE ON payments DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION assert_payment_reconciles();
DROP TRIGGER IF EXISTS ledger_reconciles ON reward_ledger;
CREATE CONSTRAINT TRIGGER ledger_reconciles AFTER INSERT ON reward_ledger DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION assert_payment_reconciles();
DROP TRIGGER IF EXISTS bill_reconciles ON bills;
CREATE CONSTRAINT TRIGGER bill_reconciles AFTER UPDATE ON bills DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION assert_payment_reconciles();
CREATE TABLE IF NOT EXISTS browser_imports (
  source_id TEXT PRIMARY KEY, customer_id TEXT NOT NULL REFERENCES customers(id),
  original JSONB NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE OR REPLACE FUNCTION guard_financial_record() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'Financial records are immutable'; END $$;
DROP TRIGGER IF EXISTS immutable_payment ON payments;
CREATE TRIGGER immutable_payment BEFORE UPDATE OR DELETE ON payments FOR EACH ROW EXECUTE FUNCTION guard_financial_record();
DROP TRIGGER IF EXISTS immutable_attempt ON payment_attempts;
CREATE TRIGGER immutable_attempt BEFORE UPDATE OR DELETE ON payment_attempts FOR EACH ROW EXECUTE FUNCTION guard_financial_record();
CREATE OR REPLACE FUNCTION guard_paid_bill() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.status='paid' THEN RAISE EXCEPTION 'Paid bills are immutable'; END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS immutable_paid_bill ON bills;
CREATE TRIGGER immutable_paid_bill BEFORE UPDATE OR DELETE ON bills FOR EACH ROW EXECUTE FUNCTION guard_paid_bill();
CREATE OR REPLACE FUNCTION assert_balance_nonnegative() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF (SELECT COALESCE(SUM(amount),0) FROM reward_ledger WHERE customer_id=NEW.customer_id)<0
  THEN RAISE EXCEPTION 'Reward balance must not be negative'; END IF;
  RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS nonnegative_balance ON reward_ledger;
CREATE CONSTRAINT TRIGGER nonnegative_balance AFTER INSERT ON reward_ledger DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION assert_balance_nonnegative();
ALTER TABLE customers ALTER COLUMN email SET NOT NULL;
ALTER TABLE bills ALTER COLUMN customer_id SET NOT NULL;
ALTER TABLE bills ALTER COLUMN merchant_id SET NOT NULL;
ALTER TABLE payments ALTER COLUMN bill_id SET NOT NULL;
ALTER TABLE reward_ledger ALTER COLUMN customer_id SET NOT NULL;
ALTER TABLE reward_ledger ALTER COLUMN kind SET NOT NULL;
