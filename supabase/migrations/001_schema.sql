-- =============================================================================
-- GlyphBill — 001_schema.sql
-- Multi-Tenant White-Label Modular Billing & Tailoring Database Schema
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- -----------------------------------------------------------------------------
-- 1. Organizations (Businesses / White-Label Tenants)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.organizations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  name text NOT NULL,
  tagline text NOT NULL DEFAULT '',
  owner_name text NOT NULL DEFAULT '',
  address text NOT NULL DEFAULT '',
  phone text NOT NULL DEFAULT '',
  email text NOT NULL DEFAULT '',
  upi_id text NOT NULL DEFAULT '',
  upi_name text NOT NULL DEFAULT '',
  gstin text NOT NULL DEFAULT '',
  currency_symbol text NOT NULL DEFAULT '₹',
  currency_code text NOT NULL DEFAULT 'INR',
  brand_color text NOT NULL DEFAULT '#7C2D4F',
  logo_url text NOT NULL DEFAULT '',
  signature_url text NOT NULL DEFAULT '',
  invoice_footer text NOT NULL DEFAULT 'Thank you for your business!',
  business_preset text NOT NULL DEFAULT 'tailoring'
    CHECK (business_preset IN ('retail', 'tailoring', 'hybrid', 'service')),
  enabled_modules jsonb NOT NULL DEFAULT '{
    "tailoring": true,
    "inventory": false,
    "gst": false,
    "thermal_print": true,
    "job_slip": true
  }'::jsonb,
  numbering_config jsonb NOT NULL DEFAULT '{
    "mode": "per_item",
    "invoice_prefix": "INV",
    "next_invoice_seq": 1001,
    "order_prefix": "ORD",
    "next_order_seq": 1001,
    "customer_prefix": "C",
    "next_customer_seq": 1001
  }'::jsonb,
  gst_config jsonb NOT NULL DEFAULT '{
    "enabled": false,
    "default_rate": 5,
    "inclusive": false
  }'::jsonb,
  addon_catalog jsonb NOT NULL DEFAULT '[]'::jsonb,
  measurement_catalog jsonb NOT NULL DEFAULT '[]'::jsonb,
  workflow_stages jsonb NOT NULL DEFAULT '["accepted","cutting","stitching","ready","delivered"]'::jsonb,
  staff_permissions jsonb NOT NULL DEFAULT '{
    "can_view_history": true,
    "max_discount_pct": 10
  }'::jsonb,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- -----------------------------------------------------------------------------
-- 2. User Profiles (Links Supabase Auth Users -> Organization & Role)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  org_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  full_name text NOT NULL,
  username text,
  role text NOT NULL DEFAULT 'staff'
    CHECK (role IN ('super_admin', 'admin', 'staff')),
  is_active boolean NOT NULL DEFAULT true,
  pin_hash text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_profiles_org ON public.profiles(org_id);

-- -----------------------------------------------------------------------------
-- 3. Catalog Items (Products, Tailoring Garments, Services)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.catalog_items (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  org_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  name text NOT NULL,
  sku text NOT NULL DEFAULT '',
  category text NOT NULL DEFAULT 'General',
  item_type text NOT NULL DEFAULT 'tailoring_garment'
    CHECK (item_type IN ('retail_product', 'tailoring_garment', 'service')),
  code_prefix text NOT NULL DEFAULT '',
  next_seq integer NOT NULL DEFAULT 101,
  unit_price numeric(10,2) NOT NULL DEFAULT 0 CHECK (unit_price >= 0),
  cost_price numeric(10,2) NOT NULL DEFAULT 0 CHECK (cost_price >= 0),
  tax_rate numeric(5,2) NOT NULL DEFAULT 0 CHECK (tax_rate >= 0),
  track_stock boolean NOT NULL DEFAULT false,
  stock_qty numeric(10,2) NOT NULL DEFAULT 0,
  low_stock_alert numeric(10,2) NOT NULL DEFAULT 5,
  measurement_keys text[] NOT NULL DEFAULT '{}',
  is_active boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (org_id, name)
);

CREATE INDEX IF NOT EXISTS idx_catalog_org_active ON public.catalog_items(org_id, is_active, sort_order);

-- -----------------------------------------------------------------------------
-- 4. Customers
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.customers (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  org_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  customer_code text NOT NULL,
  name text NOT NULL,
  mobile text NOT NULL DEFAULT '',
  gender text NOT NULL DEFAULT '',
  age smallint CHECK (age IS NULL OR (age >= 0 AND age <= 130)),
  address text NOT NULL DEFAULT '',
  email text NOT NULL DEFAULT '',
  gstin text NOT NULL DEFAULT '',
  notes text NOT NULL DEFAULT '',
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (org_id, customer_code)
);

CREATE INDEX IF NOT EXISTS idx_customers_org_mobile ON public.customers(org_id, mobile);
CREATE INDEX IF NOT EXISTS idx_customers_name_trgm ON public.customers USING gin (name gin_trgm_ops);

-- -----------------------------------------------------------------------------
-- 5. Customer Measurement Profiles (Multi-fit / Family Profiles for Tailoring)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.customer_measurement_profiles (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  org_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  customer_id bigint NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE,
  profile_name text NOT NULL DEFAULT 'Self',
  relation text NOT NULL DEFAULT 'Self',
  measurements jsonb NOT NULL DEFAULT '{}'::jsonb,
  is_default boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_meas_profiles_customer ON public.customer_measurement_profiles(org_id, customer_id);

-- -----------------------------------------------------------------------------
-- 6. Invoices (Unified POS Sales, Tailoring Orders & Hybrid Bills)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.invoices (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  org_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  invoice_no text NOT NULL,
  client_request_id uuid UNIQUE,
  customer_id bigint REFERENCES public.customers(id) ON DELETE RESTRICT,
  customer_name_snapshot text NOT NULL DEFAULT 'Walk-in Customer',
  customer_mobile_snapshot text NOT NULL DEFAULT '',
  invoice_type text NOT NULL DEFAULT 'custom_order'
    CHECK (invoice_type IN ('pos_sale', 'custom_order', 'hybrid')),
  invoice_date date NOT NULL DEFAULT CURRENT_DATE,
  due_date date,
  subtotal numeric(10,2) NOT NULL DEFAULT 0,
  discount_amount numeric(10,2) NOT NULL DEFAULT 0 CHECK (discount_amount >= 0),
  tax_amount numeric(10,2) NOT NULL DEFAULT 0 CHECK (tax_amount >= 0),
  cgst_amount numeric(10,2) NOT NULL DEFAULT 0 CHECK (cgst_amount >= 0),
  sgst_amount numeric(10,2) NOT NULL DEFAULT 0 CHECK (sgst_amount >= 0),
  total_amount numeric(10,2) NOT NULL DEFAULT 0 CHECK (total_amount >= 0),
  paid_amount numeric(10,2) NOT NULL DEFAULT 0 CHECK (paid_amount >= 0),
  balance_due numeric(10,2) GENERATED ALWAYS AS (GREATEST(total_amount - paid_amount, 0)) STORED,
  payment_status text NOT NULL DEFAULT 'unpaid'
    CHECK (payment_status IN ('unpaid', 'partial', 'paid')),
  status text NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'completed', 'cancelled')),
  notes text NOT NULL DEFAULT '',
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (org_id, invoice_no)
);

CREATE INDEX IF NOT EXISTS idx_invoices_org_status_due ON public.invoices(org_id, status, due_date);
CREATE INDEX IF NOT EXISTS idx_invoices_org_customer ON public.invoices(org_id, customer_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_invoices_org_unpaid ON public.invoices(org_id, payment_status) WHERE payment_status <> 'paid';

-- -----------------------------------------------------------------------------
-- 7. Invoice Items (Retail Line Items + Individual Tailoring/Service Jobs)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.invoice_items (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  org_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  invoice_id bigint NOT NULL REFERENCES public.invoices(id) ON DELETE CASCADE,
  item_order_no text,
  catalog_item_id bigint REFERENCES public.catalog_items(id) ON DELETE SET NULL,
  item_name text NOT NULL,
  item_type text NOT NULL DEFAULT 'tailoring_garment'
    CHECK (item_type IN ('retail_product', 'tailoring_garment', 'service')),
  quantity numeric(10,2) NOT NULL DEFAULT 1 CHECK (quantity > 0),
  unit_price numeric(10,2) NOT NULL DEFAULT 0 CHECK (unit_price >= 0),
  addons jsonb NOT NULL DEFAULT '{}'::jsonb,
  custom_charges jsonb NOT NULL DEFAULT '[]'::jsonb,
  discount_amount numeric(10,2) NOT NULL DEFAULT 0 CHECK (discount_amount >= 0),
  tax_rate numeric(5,2) NOT NULL DEFAULT 0 CHECK (tax_rate >= 0),
  tax_amount numeric(10,2) NOT NULL DEFAULT 0 CHECK (tax_amount >= 0),
  line_total numeric(10,2) NOT NULL DEFAULT 0 CHECK (line_total >= 0),
  due_date date,
  delivered_at timestamptz,
  work_status text NOT NULL DEFAULT 'accepted'
    CHECK (work_status IN ('accepted', 'cutting', 'stitching', 'ready', 'delivered', 'completed', 'cancelled')),
  is_urgent boolean NOT NULL DEFAULT false,
  measurement_profile_id bigint REFERENCES public.customer_measurement_profiles(id) ON DELETE SET NULL,
  measurements jsonb NOT NULL DEFAULT '{}'::jsonb,
  style_notes text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_invoice_items_invoice ON public.invoice_items(invoice_id);
CREATE INDEX IF NOT EXISTS idx_invoice_items_org_status ON public.invoice_items(org_id, work_status, due_date);
CREATE UNIQUE INDEX IF NOT EXISTS idx_invoice_items_org_order_no
  ON public.invoice_items(org_id, item_order_no)
  WHERE item_order_no IS NOT NULL AND item_order_no <> '';

-- -----------------------------------------------------------------------------
-- 8. Payments (Advances, Partial Settlements, Refunds & Cash Book)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.payments (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  org_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  client_request_id uuid UNIQUE,
  invoice_id bigint NOT NULL REFERENCES public.invoices(id) ON DELETE CASCADE,
  customer_id bigint REFERENCES public.customers(id) ON DELETE SET NULL,
  amount numeric(10,2) NOT NULL CHECK (amount <> 0),
  payment_mode text NOT NULL DEFAULT 'cash'
    CHECK (payment_mode IN ('cash', 'upi', 'card', 'bank')),
  payment_type text NOT NULL DEFAULT 'final'
    CHECK (payment_type IN ('advance', 'partial', 'final', 'refund')),
  reference_no text NOT NULL DEFAULT '',
  notes text NOT NULL DEFAULT '',
  received_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  received_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_payments_org_date ON public.payments(org_id, received_at DESC);
CREATE INDEX IF NOT EXISTS idx_payments_invoice ON public.payments(invoice_id);

-- -----------------------------------------------------------------------------
-- 9. Audit Logs (Compact Actor Accountability)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  org_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  entity_type text NOT NULL,
  entity_id text NOT NULL,
  action text NOT NULL,
  diff jsonb NOT NULL DEFAULT '{}'::jsonb,
  actor_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_audit_org_created ON public.audit_logs(org_id, created_at DESC);

-- -----------------------------------------------------------------------------
-- Automatic updated_at Trigger
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DO $$
DECLARE
  tbl text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'organizations', 'profiles', 'catalog_items', 'customers',
    'customer_measurement_profiles', 'invoices', 'invoice_items'
  ]
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_%s_updated_at ON public.%I;', tbl, tbl);
    EXECUTE format(
      'CREATE TRIGGER trg_%s_updated_at BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();',
      tbl, tbl
    );
  END LOOP;
END;
$$;
