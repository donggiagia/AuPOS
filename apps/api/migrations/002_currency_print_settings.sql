-- Existing numeric values were VND. Never multiply, exchange or relabel history.
ALTER TABLE tenants ADD COLUMN currency text NOT NULL DEFAULT 'VND'
  CHECK(currency IN ('AUD','VND'));
ALTER TABLE tenants ALTER COLUMN currency SET DEFAULT 'AUD';
ALTER TABLE orders ADD COLUMN currency text NOT NULL DEFAULT 'VND'
  CHECK(currency IN ('AUD','VND'));
-- New order writes must supply their verified tenant/quote currency explicitly.
ALTER TABLE orders ALTER COLUMN currency DROP DEFAULT;

CREATE TABLE branch_print_settings (
  branch_id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  version integer NOT NULL DEFAULT 1 CHECK(version > 0),
  template jsonb NOT NULL CHECK(jsonb_typeof(template)='object'),
  routing jsonb NOT NULL DEFAULT '{}' CHECK(jsonb_typeof(routing)='object'),
  updated_by uuid NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY(branch_id,tenant_id) REFERENCES branches(id,tenant_id),
  FOREIGN KEY(updated_by,tenant_id) REFERENCES users(id,tenant_id)
);
