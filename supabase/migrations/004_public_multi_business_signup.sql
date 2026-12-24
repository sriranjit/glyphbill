-- =============================================================================
-- GlyphBill — 004_public_multi_business_signup.sql
-- Enables self-serve multi-business registration for Microsoft Store & Play Store
-- users while keeping strict per-business (org_id) Row-Level Security isolation.
-- =============================================================================

-- 1. Re-assert explicit grants for authenticated users (prevents "permission denied for table profiles")
GRANT USAGE ON SCHEMA public TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO authenticated;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO authenticated;

-- 2. Allow any newly registered authenticated user without a profile to create
--    their own isolated business organization and become its Admin.
CREATE OR REPLACE FUNCTION public.bootstrap_first_org(p_payload jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_org_id uuid;
  v_base_slug text;
  v_slug text;
  v_suffix int := 2;
  v_item jsonb;
  v_idx int := 0;
  v_org public.organizations%ROWTYPE;
  v_profile public.profiles%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  -- Prevent duplicate organization creation by a user who already belongs to a business
  IF EXISTS (SELECT 1 FROM public.profiles WHERE id = v_uid) THEN
    RAISE EXCEPTION 'Your account already belongs to a business workspace.';
  END IF;

  -- Generate a collision-free slug even if two independent businesses share a name
  v_base_slug := regexp_replace(
    lower(COALESCE(p_payload->>'slug', p_payload->>'name', 'my-business')),
    '[^a-z0-9]+',
    '-',
    'g'
  );
  v_base_slug := trim(both '-' FROM v_base_slug);
  IF v_base_slug = '' THEN
    v_base_slug := 'business';
  END IF;

  v_slug := v_base_slug;
  WHILE EXISTS (SELECT 1 FROM public.organizations WHERE slug = v_slug) LOOP
    v_slug := v_base_slug || '-' || v_suffix::text;
    v_suffix := v_suffix + 1;
  END LOOP;

  INSERT INTO public.organizations (
    slug, name, tagline, owner_name, address, phone, email, upi_id, upi_name, gstin,
    currency_symbol, currency_code, brand_color, logo_url, invoice_footer,
    business_preset, enabled_modules, numbering_config, gst_config,
    addon_catalog, measurement_catalog, workflow_stages, staff_permissions
  )
  VALUES (
    v_slug,
    COALESCE(NULLIF(trim(p_payload->>'name'), ''), 'My Business'),
    COALESCE(p_payload->>'tagline', ''),
    COALESCE(p_payload->>'owner_name', ''),
    COALESCE(p_payload->>'address', ''),
    COALESCE(p_payload->>'phone', ''),
    COALESCE(p_payload->>'email', ''),
    COALESCE(p_payload->>'upi_id', ''),
    COALESCE(p_payload->>'upi_name', COALESCE(p_payload->>'name', '')),
    COALESCE(p_payload->>'gstin', ''),
    COALESCE(NULLIF(p_payload->>'currency_symbol', ''), '₹'),
    COALESCE(NULLIF(p_payload->>'currency_code', ''), 'INR'),
    COALESCE(NULLIF(p_payload->>'brand_color', ''), '#0D9488'),
    COALESCE(p_payload->>'logo_url', ''),
    COALESCE(NULLIF(p_payload->>'invoice_footer', ''), 'Thank you for your business!'),
    COALESCE(NULLIF(p_payload->>'business_preset', ''), 'tailoring'),
    COALESCE(p_payload->'enabled_modules', '{"tailoring":true,"inventory":false,"gst":false,"thermal_print":true,"job_slip":true}'::jsonb),
    COALESCE(p_payload->'numbering_config', '{"mode":"per_item","invoice_prefix":"INV","next_invoice_seq":1001,"order_prefix":"ORD","next_order_seq":1001,"customer_prefix":"C","next_customer_seq":1001}'::jsonb),
    COALESCE(p_payload->'gst_config', '{"enabled":false,"default_rate":5,"inclusive":false}'::jsonb),
    COALESCE(p_payload->'addon_catalog', '[]'::jsonb),
    COALESCE(p_payload->'measurement_catalog', '[]'::jsonb),
    COALESCE(p_payload->'workflow_stages', '["accepted","cutting","stitching","ready","delivered"]'::jsonb),
    COALESCE(p_payload->'staff_permissions', '{"can_view_history":true,"max_discount_pct":10}'::jsonb)
  )
  RETURNING * INTO v_org;

  v_org_id := v_org.id;

  -- Assign business owner as 'admin' strictly scoped to their own org_id
  INSERT INTO public.profiles (id, org_id, full_name, username, role, is_active)
  VALUES (
    v_uid,
    v_org_id,
    COALESCE(NULLIF(trim(p_payload->>'admin_name'), ''), NULLIF(trim(p_payload->>'owner_name'), ''), 'Owner'),
    'admin',
    'admin',
    true
  )
  RETURNING * INTO v_profile;

  -- Seed starter catalog items if provided
  IF jsonb_typeof(p_payload->'seed_items') = 'array' THEN
    FOR v_item IN SELECT * FROM jsonb_array_elements(p_payload->'seed_items')
    LOOP
      v_idx := v_idx + 1;
      INSERT INTO public.catalog_items (
        org_id, name, sku, category, item_type, code_prefix, next_seq,
        unit_price, tax_rate, track_stock, stock_qty, measurement_keys, sort_order
      )
      VALUES (
        v_org_id,
        v_item->>'name',
        COALESCE(v_item->>'sku', ''),
        COALESCE(v_item->>'category', 'General'),
        COALESCE(v_item->>'item_type', 'tailoring_garment'),
        COALESCE(v_item->>'code_prefix', ''),
        COALESCE((v_item->>'next_seq')::int, 101),
        COALESCE((v_item->>'unit_price')::numeric, 0),
        COALESCE((v_item->>'tax_rate')::numeric, 0),
        COALESCE((v_item->>'track_stock')::boolean, false),
        COALESCE((v_item->>'stock_qty')::numeric, 0),
        COALESCE(ARRAY(SELECT jsonb_array_elements_text(v_item->'measurement_keys')), '{}'::text[]),
        v_idx
      )
      ON CONFLICT (org_id, name) DO NOTHING;
    END LOOP;
  END IF;

  INSERT INTO public.audit_logs (org_id, entity_type, entity_id, action, diff, actor_id)
  VALUES (v_org_id, 'organization', v_org_id::text, 'bootstrap', jsonb_build_object('preset', v_org.business_preset), v_uid);

  RETURN jsonb_build_object('organization', to_jsonb(v_org), 'profile', to_jsonb(v_profile));
END;
$$;

GRANT EXECUTE ON FUNCTION public.bootstrap_first_org(jsonb) TO authenticated;
