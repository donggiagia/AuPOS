-- POS AU pilot extension. Additive migration only: legacy orders and receipts remain intact.
-- A kiosk checkout is NOT a payment. KDS tasks start only after staff records actual payment.
CREATE SEQUENCE IF NOT EXISTS kiosk_order_numbers;

CREATE TABLE IF NOT EXISTS kds_stations (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  branch_id uuid NOT NULL,
  slug text NOT NULL CHECK (slug ~ '^[a-z0-9_-]{1,32}$'),
  name text NOT NULL CHECK (length(name) BETWEEN 1 AND 100),
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (branch_id, tenant_id) REFERENCES branches(id, tenant_id),
  UNIQUE (tenant_id, branch_id, slug),
  UNIQUE (id, branch_id)
);

CREATE TABLE IF NOT EXISTS kds_product_routes (
  branch_id uuid NOT NULL,
  tenant_id uuid NOT NULL,
  product_id uuid NOT NULL,
  -- A list of phases, each an array of station UUIDs. Multiple stations in one phase work in parallel.
  phases jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (branch_id, product_id),
  FOREIGN KEY (branch_id, tenant_id) REFERENCES branches(id, tenant_id),
  FOREIGN KEY (product_id, tenant_id) REFERENCES products(id, tenant_id),
  CHECK (jsonb_typeof(phases) = 'array')
);

-- Explicit tax policy distinguishes "inherit 10% GST" from GST-free (0%).
ALTER TABLE products ADD COLUMN IF NOT EXISTS tax_policy text NOT NULL DEFAULT 'inherit';
ALTER TABLE products ADD CONSTRAINT products_tax_policy_ck CHECK (tax_policy IN ('inherit','gst_free','custom'));

CREATE TABLE IF NOT EXISTS branch_item_unavailable (
  tenant_id uuid NOT NULL,
  branch_id uuid NOT NULL,
  product_id uuid NOT NULL,
  unavailable boolean NOT NULL DEFAULT true,
  reason text NOT NULL DEFAULT '',
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(branch_id,product_id),
  FOREIGN KEY (branch_id,tenant_id) REFERENCES branches(id,tenant_id),
  FOREIGN KEY (product_id,tenant_id) REFERENCES products(id,tenant_id)
);

CREATE TABLE IF NOT EXISTS kiosk_devices (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  branch_id uuid NOT NULL,
  name text NOT NULL CHECK(length(name) BETWEEN 1 AND 100),
  token_sha256 text NOT NULL UNIQUE,
  active boolean NOT NULL DEFAULT true,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz,
  FOREIGN KEY (branch_id, tenant_id) REFERENCES branches(id, tenant_id)
);
CREATE INDEX IF NOT EXISTS kiosk_devices_branch_idx ON kiosk_devices(tenant_id, branch_id, active);

CREATE TABLE IF NOT EXISTS kiosk_orders (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  branch_id uuid NOT NULL,
  device_id uuid NOT NULL REFERENCES kiosk_devices(id),
  client_request_id uuid NOT NULL,
  payload_hash text NOT NULL,
  order_no text NOT NULL UNIQUE,
  customer_name text NOT NULL DEFAULT '',
  service_type text NOT NULL CHECK(service_type IN ('dine_in','takeaway')),
  pickup_at timestamptz,
  note text NOT NULL DEFAULT '',
  currency text NOT NULL DEFAULT 'AUD' CHECK (currency = 'AUD'),
  total_cents bigint NOT NULL CHECK(total_cents >= 0),
  gst_included_cents bigint NOT NULL CHECK(gst_included_cents >= 0 AND gst_included_cents <= total_cents),
  payment_status text NOT NULL DEFAULT 'unpaid' CHECK(payment_status IN ('unpaid','paid','cancelled')),
  payment_method text CHECK(payment_method IN ('cash')),
  paid_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (branch_id, tenant_id) REFERENCES branches(id,tenant_id),
  UNIQUE (device_id, client_request_id)
);
CREATE INDEX IF NOT EXISTS kiosk_orders_branch_queue_idx ON kiosk_orders(tenant_id,branch_id,payment_status,created_at DESC);

CREATE TABLE IF NOT EXISTS kiosk_order_lines (
  id uuid PRIMARY KEY,
  kiosk_order_id uuid NOT NULL REFERENCES kiosk_orders(id),
  product_id uuid NOT NULL,
  name text NOT NULL,
  quantity integer NOT NULL CHECK(quantity BETWEEN 1 AND 20),
  unit_price_cents bigint NOT NULL,
  line_total_cents bigint NOT NULL,
  tax_included_cents bigint NOT NULL,
  notes text NOT NULL DEFAULT '',
  modifiers jsonb NOT NULL DEFAULT '[]'::jsonb,
  FOREIGN KEY (product_id) REFERENCES products(id)
);

CREATE TABLE IF NOT EXISTS kds_tickets (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL,
  branch_id uuid NOT NULL,
  source text NOT NULL CHECK(source IN ('pos','kiosk')),
  source_id uuid NOT NULL,
  display_no text NOT NULL,
  service_type text NOT NULL,
  scheduled_for timestamptz,
  cancelled_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (branch_id, tenant_id) REFERENCES branches(id,tenant_id),
  UNIQUE (source,source_id)
);
CREATE INDEX IF NOT EXISTS kds_tickets_branch_created_idx ON kds_tickets(tenant_id,branch_id,created_at DESC);

CREATE TABLE IF NOT EXISTS kds_ticket_items (
  id uuid PRIMARY KEY,
  ticket_id uuid NOT NULL REFERENCES kds_tickets(id),
  product_id uuid,
  name text NOT NULL,
  quantity integer NOT NULL CHECK(quantity > 0),
  notes text NOT NULL DEFAULT '',
  modifiers jsonb NOT NULL DEFAULT '[]'::jsonb,
  FOREIGN KEY (product_id) REFERENCES products(id)
);

CREATE TABLE IF NOT EXISTS kds_tasks (
  id uuid PRIMARY KEY,
  item_id uuid NOT NULL REFERENCES kds_ticket_items(id),
  station_id uuid NOT NULL REFERENCES kds_stations(id),
  phase integer NOT NULL CHECK(phase BETWEEN 0 AND 10),
  status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','preparing','done')),
  version integer NOT NULL DEFAULT 1,
  started_at timestamptz,
  done_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(item_id,station_id,phase)
);
CREATE INDEX IF NOT EXISTS kds_tasks_station_status_idx ON kds_tasks(station_id,status,created_at);

-- Starting stations for existing locations; future branches are provisioned on demand.
INSERT INTO kds_stations(id,tenant_id,branch_id,slug,name)
SELECT gen_random_uuid(), b.tenant_id, b.id, v.slug,v.name
FROM branches b CROSS JOIN (VALUES ('kitchen','Kitchen'),('bar','Bar')) v(slug,name)
ON CONFLICT (tenant_id,branch_id,slug) DO NOTHING;
