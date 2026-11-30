CREATE TABLE tenants (
  id uuid PRIMARY KEY, name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE branches (
  id uuid PRIMARY KEY, tenant_id uuid NOT NULL REFERENCES tenants(id),
  name text NOT NULL, code text NOT NULL, address text NOT NULL DEFAULT '',
  UNIQUE(tenant_id, code), UNIQUE(id, tenant_id)
);
CREATE TABLE users (
  id uuid PRIMARY KEY, tenant_id uuid NOT NULL REFERENCES tenants(id),
  email text NOT NULL UNIQUE, name text NOT NULL,
  password_hash text NOT NULL,
  role text NOT NULL CHECK(role IN ('admin','manager','cashier')),
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(id, tenant_id)
);
CREATE TABLE memberships (
  user_id uuid NOT NULL, branch_id uuid NOT NULL, tenant_id uuid NOT NULL,
  PRIMARY KEY(user_id, branch_id),
  FOREIGN KEY(user_id,tenant_id) REFERENCES users(id,tenant_id),
  FOREIGN KEY(branch_id,tenant_id) REFERENCES branches(id,tenant_id)
);
CREATE TABLE sessions (
  token_hash text PRIMARY KEY, user_id uuid NOT NULL REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now(), expires_at timestamptz NOT NULL
);
CREATE INDEX sessions_user_idx ON sessions(user_id);
CREATE INDEX sessions_expiry_idx ON sessions(expires_at);
CREATE TABLE products (
  id uuid PRIMARY KEY, tenant_id uuid NOT NULL REFERENCES tenants(id),
  sku text NOT NULL, name text NOT NULL, category text NOT NULL,
  price bigint NOT NULL CHECK(price >= 0 AND price <= 1000000000),
  tax_bps integer NOT NULL DEFAULT 0 CHECK(tax_bps BETWEEN 0 AND 10000),
  emoji text NOT NULL DEFAULT '☕', color text NOT NULL DEFAULT '#f3eadb',
  active boolean NOT NULL DEFAULT true, version integer NOT NULL DEFAULT 1,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(tenant_id, sku), UNIQUE(id, tenant_id)
);
CREATE INDEX products_tenant_active_idx ON products(tenant_id,active,name);
CREATE TABLE inventory (
  branch_id uuid NOT NULL, product_id uuid NOT NULL, tenant_id uuid NOT NULL,
  quantity integer NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(branch_id,product_id),
  FOREIGN KEY(branch_id,tenant_id) REFERENCES branches(id,tenant_id),
  FOREIGN KEY(product_id,tenant_id) REFERENCES products(id,tenant_id)
);
CREATE TABLE dining_tables (
  id uuid PRIMARY KEY, branch_id uuid NOT NULL, tenant_id uuid NOT NULL,
  name text NOT NULL, seats integer NOT NULL CHECK(seats > 0),
  FOREIGN KEY(branch_id,tenant_id) REFERENCES branches(id,tenant_id),
  UNIQUE(branch_id,name), UNIQUE(id,branch_id)
);
CREATE SEQUENCE receipt_numbers;
CREATE TABLE orders (
  id uuid PRIMARY KEY, tenant_id uuid NOT NULL, branch_id uuid NOT NULL,
  user_id uuid NOT NULL, device_id text NOT NULL, payload_hash text NOT NULL,
  receipt_no text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL, received_at timestamptz NOT NULL DEFAULT now(),
  service_type text NOT NULL CHECK(service_type IN ('dine_in','takeaway')),
  table_id uuid, table_name text,
  customer_name text NOT NULL DEFAULT '', notes text NOT NULL DEFAULT '',
  payment_method text NOT NULL CHECK(payment_method IN ('cash','card','transfer')),
  cash_received bigint NOT NULL CHECK(cash_received >= 0), change bigint NOT NULL CHECK(change >= 0),
  subtotal bigint NOT NULL CHECK(subtotal >= 0), tax bigint NOT NULL CHECK(tax >= 0),
  total bigint NOT NULL CHECK(total = subtotal + tax),
  status text NOT NULL DEFAULT 'paid' CHECK(status IN ('paid','voided')),
  kitchen_status text NOT NULL DEFAULT 'new' CHECK(kitchen_status IN ('new','preparing','ready','served')),
  version integer NOT NULL DEFAULT 1, offline boolean NOT NULL DEFAULT false,
  stock_warnings jsonb NOT NULL DEFAULT '[]', void_reason text,
  FOREIGN KEY(branch_id,tenant_id) REFERENCES branches(id,tenant_id),
  FOREIGN KEY(user_id,tenant_id) REFERENCES users(id,tenant_id),
  FOREIGN KEY(table_id,branch_id) REFERENCES dining_tables(id,branch_id),
  UNIQUE(id,tenant_id)
);
CREATE INDEX orders_branch_received_idx ON orders(tenant_id,branch_id,received_at DESC,id DESC);
CREATE INDEX orders_report_idx ON orders(tenant_id,received_at DESC) WHERE status='paid';
CREATE INDEX orders_kitchen_idx ON orders(branch_id,kitchen_status,received_at DESC) WHERE status='paid';
CREATE INDEX orders_kitchen_queue_idx ON orders(tenant_id,branch_id,received_at,id) WHERE status='paid' AND kitchen_status<>'served';
CREATE TABLE order_items (
  order_id uuid NOT NULL, tenant_id uuid NOT NULL, product_id uuid NOT NULL,
  name text NOT NULL, sku text NOT NULL, quantity integer NOT NULL CHECK(quantity BETWEEN 1 AND 999),
  unit_price bigint NOT NULL CHECK(unit_price >= 0), tax_bps integer NOT NULL CHECK(tax_bps BETWEEN 0 AND 10000),
  line_total bigint NOT NULL CHECK(line_total >= 0),
  PRIMARY KEY(order_id,product_id),
  FOREIGN KEY(order_id,tenant_id) REFERENCES orders(id,tenant_id),
  FOREIGN KEY(product_id,tenant_id) REFERENCES products(id,tenant_id)
);
CREATE TABLE stock_movements (
  id uuid PRIMARY KEY, tenant_id uuid NOT NULL, branch_id uuid NOT NULL,
  product_id uuid NOT NULL, user_id uuid NOT NULL REFERENCES users(id),
  order_id uuid REFERENCES orders(id), operation_id uuid UNIQUE,
  payload_hash text, delta integer NOT NULL CHECK(delta <> 0), balance_after integer NOT NULL,
  reason text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY(branch_id,tenant_id) REFERENCES branches(id,tenant_id),
  FOREIGN KEY(product_id,tenant_id) REFERENCES products(id,tenant_id)
);
CREATE INDEX stock_movements_branch_product_idx ON stock_movements(branch_id,product_id,created_at DESC);
CREATE TABLE audit_logs (
  id bigserial PRIMARY KEY, tenant_id uuid NOT NULL REFERENCES tenants(id),
  user_id uuid NOT NULL REFERENCES users(id), action text NOT NULL,
  entity_id uuid NOT NULL, detail jsonb NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX audit_logs_tenant_time_idx ON audit_logs(tenant_id,created_at DESC);
