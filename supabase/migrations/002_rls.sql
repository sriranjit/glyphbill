-- =============================================================================
-- GlyphBill — 002_rls.sql
-- Strict Multi-Tenant (org_id) + Role-Based (super_admin / admin / staff) RLS
-- =============================================================================

-- Security Definer Helpers (avoid recursive RLS lookups on profiles)
CREATE OR REPLACE FUNCTION public.current_org_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p.org_id
  FROM public.profiles p
  WHERE p.id = auth.uid() AND p.is_active = true
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p.role
  FROM public.profiles p
  WHERE p.id = auth.uid() AND p.is_active = true
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.is_admin_or_above()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(public.current_user_role() IN ('admin', 'super_admin'), false);
$$;

-- Safe Catalog View that masks cost_price from staff
CREATE OR REPLACE VIEW public.v_catalog_items AS
SELECT
  id,
  org_id,
  name,
  sku,
  category,
  item_type,
  code_prefix,
  next_seq,
  unit_price,
  CASE WHEN public.is_admin_or_above() THEN cost_price ELSE NULL END AS cost_price,
  tax_rate,
  track_stock,
  stock_qty,
  low_stock_alert,
  measurement_keys,
  is_active,
  sort_order,
  created_at,
  updated_at
FROM public.catalog_items;

-- Enable RLS on every table
ALTER TABLE public.organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.catalog_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_measurement_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invoice_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- Explicit grants for authenticated role (all row/role enforcement is handled by RLS policies below)
GRANT USAGE ON SCHEMA public TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO authenticated;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO authenticated;

-- -----------------------------------------------------------------------------
-- Organizations
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS org_select_own ON public.organizations;
CREATE POLICY org_select_own ON public.organizations
  FOR SELECT TO authenticated
  USING (id = public.current_org_id() OR public.current_user_role() = 'super_admin');

DROP POLICY IF EXISTS org_update_admin ON public.organizations;
CREATE POLICY org_update_admin ON public.organizations
  FOR UPDATE TO authenticated
  USING ((id = public.current_org_id() AND public.is_admin_or_above()) OR public.current_user_role() = 'super_admin')
  WITH CHECK ((id = public.current_org_id() AND public.is_admin_or_above()) OR public.current_user_role() = 'super_admin');

-- -----------------------------------------------------------------------------
-- Profiles
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS profiles_select_same_org ON public.profiles;
CREATE POLICY profiles_select_same_org ON public.profiles
  FOR SELECT TO authenticated
  USING (id = auth.uid() OR (org_id = public.current_org_id() AND public.is_admin_or_above()) OR public.current_user_role() = 'super_admin');

DROP POLICY IF EXISTS profiles_update_admin ON public.profiles;
CREATE POLICY profiles_update_admin ON public.profiles
  FOR UPDATE TO authenticated
  USING ((org_id = public.current_org_id() AND public.is_admin_or_above()) OR public.current_user_role() = 'super_admin')
  WITH CHECK ((org_id = public.current_org_id() AND public.is_admin_or_above()) OR public.current_user_role() = 'super_admin');

-- -----------------------------------------------------------------------------
-- Catalog Items (Staff read-only; Admin full CRUD)
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS catalog_select_org ON public.catalog_items;
CREATE POLICY catalog_select_org ON public.catalog_items
  FOR SELECT TO authenticated
  USING (org_id = public.current_org_id());

DROP POLICY IF EXISTS catalog_write_admin ON public.catalog_items;
CREATE POLICY catalog_write_admin ON public.catalog_items
  FOR ALL TO authenticated
  USING (org_id = public.current_org_id() AND public.is_admin_or_above())
  WITH CHECK (org_id = public.current_org_id() AND public.is_admin_or_above());

-- -----------------------------------------------------------------------------
-- Customers & Measurement Profiles (Staff can read/create/update; only Admin deletes)
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS customers_select_org ON public.customers;
CREATE POLICY customers_select_org ON public.customers
  FOR SELECT TO authenticated
  USING (org_id = public.current_org_id());

DROP POLICY IF EXISTS customers_insert_org ON public.customers;
CREATE POLICY customers_insert_org ON public.customers
  FOR INSERT TO authenticated
  WITH CHECK (org_id = public.current_org_id());

DROP POLICY IF EXISTS customers_update_org ON public.customers;
CREATE POLICY customers_update_org ON public.customers
  FOR UPDATE TO authenticated
  USING (org_id = public.current_org_id())
  WITH CHECK (org_id = public.current_org_id());

DROP POLICY IF EXISTS customers_delete_admin ON public.customers;
CREATE POLICY customers_delete_admin ON public.customers
  FOR DELETE TO authenticated
  USING (org_id = public.current_org_id() AND public.is_admin_or_above());

DROP POLICY IF EXISTS meas_profiles_select_org ON public.customer_measurement_profiles;
CREATE POLICY meas_profiles_select_org ON public.customer_measurement_profiles
  FOR SELECT TO authenticated
  USING (org_id = public.current_org_id());

DROP POLICY IF EXISTS meas_profiles_insert_org ON public.customer_measurement_profiles;
CREATE POLICY meas_profiles_insert_org ON public.customer_measurement_profiles
  FOR INSERT TO authenticated
  WITH CHECK (org_id = public.current_org_id());

DROP POLICY IF EXISTS meas_profiles_update_org ON public.customer_measurement_profiles;
CREATE POLICY meas_profiles_update_org ON public.customer_measurement_profiles
  FOR UPDATE TO authenticated
  USING (org_id = public.current_org_id())
  WITH CHECK (org_id = public.current_org_id());

DROP POLICY IF EXISTS meas_profiles_delete_admin ON public.customer_measurement_profiles;
CREATE POLICY meas_profiles_delete_admin ON public.customer_measurement_profiles
  FOR DELETE TO authenticated
  USING (org_id = public.current_org_id() AND public.is_admin_or_above());

-- -----------------------------------------------------------------------------
-- Invoices & Invoice Items (Staff cannot delete or cancel invoices directly)
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS invoices_select_org ON public.invoices;
CREATE POLICY invoices_select_org ON public.invoices
  FOR SELECT TO authenticated
  USING (org_id = public.current_org_id());

DROP POLICY IF EXISTS invoices_insert_org ON public.invoices;
CREATE POLICY invoices_insert_org ON public.invoices
  FOR INSERT TO authenticated
  WITH CHECK (org_id = public.current_org_id());

DROP POLICY IF EXISTS invoices_update_org ON public.invoices;
CREATE POLICY invoices_update_org ON public.invoices
  FOR UPDATE TO authenticated
  USING (org_id = public.current_org_id() AND (status <> 'cancelled' OR public.is_admin_or_above()))
  WITH CHECK (org_id = public.current_org_id() AND (status <> 'cancelled' OR public.is_admin_or_above()));

DROP POLICY IF EXISTS invoices_delete_admin ON public.invoices;
CREATE POLICY invoices_delete_admin ON public.invoices
  FOR DELETE TO authenticated
  USING (org_id = public.current_org_id() AND public.is_admin_or_above());

DROP POLICY IF EXISTS items_select_org ON public.invoice_items;
CREATE POLICY items_select_org ON public.invoice_items
  FOR SELECT TO authenticated
  USING (org_id = public.current_org_id());

DROP POLICY IF EXISTS items_insert_org ON public.invoice_items;
CREATE POLICY items_insert_org ON public.invoice_items
  FOR INSERT TO authenticated
  WITH CHECK (org_id = public.current_org_id());

DROP POLICY IF EXISTS items_update_org ON public.invoice_items;
CREATE POLICY items_update_org ON public.invoice_items
  FOR UPDATE TO authenticated
  USING (org_id = public.current_org_id())
  WITH CHECK (org_id = public.current_org_id() AND (work_status <> 'cancelled' OR public.is_admin_or_above()));

DROP POLICY IF EXISTS items_delete_admin ON public.invoice_items;
CREATE POLICY items_delete_admin ON public.invoice_items
  FOR DELETE TO authenticated
  USING (org_id = public.current_org_id() AND public.is_admin_or_above());

-- -----------------------------------------------------------------------------
-- Payments (Staff can view/record positive collections; only Admin can refund/edit/delete)
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS payments_select_org ON public.payments;
CREATE POLICY payments_select_org ON public.payments
  FOR SELECT TO authenticated
  USING (org_id = public.current_org_id());

DROP POLICY IF EXISTS payments_insert_org ON public.payments;
CREATE POLICY payments_insert_org ON public.payments
  FOR INSERT TO authenticated
  WITH CHECK (
    org_id = public.current_org_id()
    AND (payment_type <> 'refund' OR public.is_admin_or_above())
  );

DROP POLICY IF EXISTS payments_modify_admin ON public.payments;
CREATE POLICY payments_modify_admin ON public.payments
  FOR UPDATE TO authenticated
  USING (org_id = public.current_org_id() AND public.is_admin_or_above())
  WITH CHECK (org_id = public.current_org_id() AND public.is_admin_or_above());

DROP POLICY IF EXISTS payments_delete_admin ON public.payments;
CREATE POLICY payments_delete_admin ON public.payments
  FOR DELETE TO authenticated
  USING (org_id = public.current_org_id() AND public.is_admin_or_above());

-- -----------------------------------------------------------------------------
-- Audit Logs (Admin read-only; inserts via authenticated/RPC)
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS audit_select_admin ON public.audit_logs;
CREATE POLICY audit_select_admin ON public.audit_logs
  FOR SELECT TO authenticated
  USING (org_id = public.current_org_id() AND public.is_admin_or_above());

DROP POLICY IF EXISTS audit_insert_org ON public.audit_logs;
CREATE POLICY audit_insert_org ON public.audit_logs
  FOR INSERT TO authenticated
  WITH CHECK (org_id = public.current_org_id());

-- -----------------------------------------------------------------------------
-- Storage Bucket for Business Logos & Signatures (1 GB Free Storage)
-- -----------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'branding',
  'branding',
  true,
  2097152, -- 2 MB max per logo/signature
  ARRAY['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml']
)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS branding_public_read ON storage.objects;
CREATE POLICY branding_public_read ON storage.objects
  FOR SELECT TO public
  USING (bucket_id = 'branding');

DROP POLICY IF EXISTS branding_admin_write ON storage.objects;
CREATE POLICY branding_admin_write ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'branding'
    AND public.is_admin_or_above()
    AND (storage.foldername(name))[1] = public.current_org_id()::text
  );

DROP POLICY IF EXISTS branding_admin_update ON storage.objects;
CREATE POLICY branding_admin_update ON storage.objects
  FOR UPDATE TO authenticated
  USING (
    bucket_id = 'branding'
    AND public.is_admin_or_above()
    AND (storage.foldername(name))[1] = public.current_org_id()::text
  );

DROP POLICY IF EXISTS branding_admin_delete ON storage.objects;
CREATE POLICY branding_admin_delete ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'branding'
    AND public.is_admin_or_above()
    AND (storage.foldername(name))[1] = public.current_org_id()::text
  );
