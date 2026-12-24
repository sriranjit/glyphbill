-- =============================================================================
-- GlyphBill — 003_rpcs.sql
-- Atomic ACID PostgreSQL Functions (Bootstrap, Billing, Payments, Status, Analytics)
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. First-Run Organization Bootstrap (Zero Manual User-ID SQL Needed!)
--    Only allowed when the logged-in user has no profile AND zero orgs exist.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.bootstrap_first_org(p_payload jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_org_id uuid;
  v_slug text;
  v_item jsonb;
  v_idx int := 0;
  v_org public.organizations%ROWTYPE;
  v_profile public.profiles%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  -- Serialize bootstrap checks
  LOCK TABLE public.organizations IN SHARE ROW EXCLUSIVE MODE;

  IF EXISTS (SELECT 1 FROM public.profiles WHERE id = v_uid) THEN
    RAISE EXCEPTION 'Profile already exists for this user';
  END IF;

  IF EXISTS (SELECT 1 FROM public.organizations) THEN
    RAISE EXCEPTION 'An organization already exists. Ask your administrator for an invite.';
  END IF;

  v_slug := regexp_replace(lower(COALESCE(p_payload->>'slug', p_payload->>'name', 'my-business')), '[^a-z0-9]+', '-', 'g');
  v_slug := trim(both '-' FROM v_slug);
  IF v_slug = '' THEN v_slug := 'business-1'; END IF;

  INSERT INTO public.organizations (
    slug, name, tagline, owner_name, address, phone, email, upi_id, upi_name, gstin,
    currency_symbol, currency_code, brand_color, logo_url, invoice_footer,
    business_preset, enabled_modules, numbering_config, gst_config,
    addon_catalog, measurement_catalog, workflow_stages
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
    COALESCE(NULLIF(p_payload->>'brand_color', ''), '#7C2D4F'),
    COALESCE(p_payload->>'logo_url', ''),
    COALESCE(NULLIF(p_payload->>'invoice_footer', ''), 'Thank you for your business!'),
    COALESCE(NULLIF(p_payload->>'business_preset', ''), 'tailoring'),
    COALESCE(p_payload->'enabled_modules', '{"tailoring":true,"inventory":false,"gst":false,"thermal_print":true,"job_slip":true}'::jsonb),
    COALESCE(p_payload->'numbering_config', '{"mode":"per_item","invoice_prefix":"INV","next_invoice_seq":1001,"order_prefix":"ORD","next_order_seq":1001,"customer_prefix":"C","next_customer_seq":1001}'::jsonb),
    COALESCE(p_payload->'gst_config', '{"enabled":false,"default_rate":5,"inclusive":false}'::jsonb),
    COALESCE(p_payload->'addon_catalog', '[]'::jsonb),
    COALESCE(p_payload->'measurement_catalog', '[]'::jsonb),
    COALESCE(p_payload->'workflow_stages', '["accepted","cutting","stitching","ready","delivered"]'::jsonb)
  )
  RETURNING * INTO v_org;

  v_org_id := v_org.id;

  INSERT INTO public.profiles (id, org_id, full_name, username, role, is_active)
  VALUES (
    v_uid,
    v_org_id,
    COALESCE(NULLIF(trim(p_payload->>'admin_name'), ''), NULLIF(trim(p_payload->>'owner_name'), ''), 'Owner'),
    'admin',
    'super_admin',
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

-- -----------------------------------------------------------------------------
-- 2. Atomic Bill / Multi-Order Creation (ACID + Idempotent + Collision-Free)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.create_bill_atomic(p_payload jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_org_id uuid := public.current_org_id();
  v_role text := public.current_user_role();
  v_org public.organizations%ROWTYPE;
  v_req_id uuid;
  v_existing_inv public.invoices%ROWTYPE;
  v_customer_id bigint;
  v_customer_name text := 'Walk-in Customer';
  v_customer_mobile text := '';
  v_cust_seq int;
  v_cust_prefix text;
  v_inv_seq int;
  v_inv_prefix text;
  v_ord_seq int;
  v_ord_prefix text;
  v_num_mode text;
  v_invoice_no text;
  v_invoice_id bigint;
  v_item jsonb;
  v_cat public.catalog_items%ROWTYPE;
  v_item_order_no text;
  v_qty numeric(10,2);
  v_unit_price numeric(10,2);
  v_addons_unit numeric(10,2);
  v_custom_unit numeric(10,2);
  v_item_disc numeric(10,2);
  v_tax_rate numeric(5,2);
  v_tax_amt numeric(10,2);
  v_line_base numeric(10,2);
  v_line_total numeric(10,2);
  v_subtotal numeric(10,2) := 0;
  v_bill_discount numeric(10,2) := 0;
  v_max_disc_pct numeric(5,2);
  v_total_tax numeric(10,2) := 0;
  v_grand_total numeric(10,2) := 0;
  v_initial_paid numeric(10,2) := 0;
  v_pay_status text := 'unpaid';
  v_inv_status text := 'active';
  v_has_custom_work boolean := false;
  v_has_retail boolean := false;
  v_inv_type text := 'pos_sale';
  v_profile_id bigint;
  v_created_items jsonb := '[]'::jsonb;
  v_item_id bigint;
BEGIN
  IF v_uid IS NULL OR v_org_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  -- Idempotency check for offline sync retries
  IF NULLIF(p_payload->>'client_request_id', '') IS NOT NULL THEN
    v_req_id := (p_payload->>'client_request_id')::uuid;
    SELECT * INTO v_existing_inv
    FROM public.invoices
    WHERE org_id = v_org_id AND client_request_id = v_req_id;
    IF FOUND THEN
      RETURN jsonb_build_object('invoice', to_jsonb(v_existing_inv), 'deduplicated', true);
    END IF;
  END IF;

  -- Lock organization row for atomic sequence allocation
  SELECT * INTO v_org
  FROM public.organizations
  WHERE id = v_org_id
  FOR UPDATE;

  v_num_mode := COALESCE(v_org.numbering_config->>'mode', 'per_item');
  v_inv_prefix := COALESCE(NULLIF(v_org.numbering_config->>'invoice_prefix', ''), 'INV');
  v_inv_seq := COALESCE((v_org.numbering_config->>'next_invoice_seq')::int, 1001);
  v_ord_prefix := COALESCE(NULLIF(v_org.numbering_config->>'order_prefix', ''), 'ORD');
  v_ord_seq := COALESCE((v_org.numbering_config->>'next_order_seq')::int, 1001);
  v_cust_prefix := COALESCE(NULLIF(v_org.numbering_config->>'customer_prefix', ''), 'C');
  v_cust_seq := COALESCE((v_org.numbering_config->>'next_customer_seq')::int, 1001);

  -- Customer handling (existing, new, or walk-in)
  IF NULLIF(p_payload->>'customer_id', '') IS NOT NULL THEN
    SELECT id, name, mobile INTO v_customer_id, v_customer_name, v_customer_mobile
    FROM public.customers
    WHERE id = (p_payload->>'customer_id')::bigint AND org_id = v_org_id;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Customer not found in organization';
    END IF;
  ELSIF jsonb_typeof(p_payload->'new_customer') = 'object' AND NULLIF(trim(p_payload->'new_customer'->>'name'), '') IS NOT NULL THEN
    INSERT INTO public.customers (
      org_id, customer_code, name, mobile, gender, age, address, email, gstin, notes, created_by
    )
    VALUES (
      v_org_id,
      v_cust_prefix || '-' || v_cust_seq::text,
      trim(p_payload->'new_customer'->>'name'),
      regexp_replace(COALESCE(p_payload->'new_customer'->>'mobile', ''), '[^0-9+]', '', 'g'),
      COALESCE(p_payload->'new_customer'->>'gender', ''),
      NULLIF(p_payload->'new_customer'->>'age', '')::smallint,
      COALESCE(p_payload->'new_customer'->>'address', ''),
      COALESCE(p_payload->'new_customer'->>'email', ''),
      COALESCE(p_payload->'new_customer'->>'gstin', ''),
      COALESCE(p_payload->'new_customer'->>'notes', ''),
      v_uid
    )
    RETURNING id, name, mobile INTO v_customer_id, v_customer_name, v_customer_mobile;
    v_cust_seq := v_cust_seq + 1;
  END IF;

  -- Optional save default measurement profile for customer
  IF v_customer_id IS NOT NULL
     AND COALESCE((p_payload->>'save_measurement_profile')::boolean, false)
     AND jsonb_typeof(p_payload->'measurement_profile') = 'object' THEN
    INSERT INTO public.customer_measurement_profiles (
      org_id, customer_id, profile_name, relation, measurements, is_default
    )
    VALUES (
      v_org_id,
      v_customer_id,
      COALESCE(NULLIF(p_payload->'measurement_profile'->>'profile_name', ''), 'Self'),
      COALESCE(NULLIF(p_payload->'measurement_profile'->>'relation', ''), 'Self'),
      COALESCE(p_payload->'measurement_profile'->'measurements', '{}'::jsonb),
      true
    )
    RETURNING id INTO v_profile_id;
  END IF;

  v_invoice_no := v_inv_prefix || '-' || v_inv_seq::text;
  v_inv_seq := v_inv_seq + 1;

  -- Insert invoice header first (totals updated after items loop)
  INSERT INTO public.invoices (
    org_id, invoice_no, client_request_id, customer_id,
    customer_name_snapshot, customer_mobile_snapshot,
    invoice_date, due_date, notes, created_by, updated_by
  )
  VALUES (
    v_org_id, v_invoice_no, v_req_id, v_customer_id,
    v_customer_name, v_customer_mobile,
    COALESCE((p_payload->>'invoice_date')::date, CURRENT_DATE),
    NULLIF(p_payload->>'due_date', '')::date,
    COALESCE(p_payload->>'notes', ''),
    v_uid, v_uid
  )
  RETURNING id INTO v_invoice_id;

  -- Process line items
  IF jsonb_typeof(p_payload->'items') <> 'array' OR jsonb_array_length(p_payload->'items') = 0 THEN
    RAISE EXCEPTION 'At least one item is required';
  END IF;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_payload->'items')
  LOOP
    v_item_order_no := NULL;
    v_qty := GREATEST(COALESCE((v_item->>'quantity')::numeric, 1), 0.01);
    v_unit_price := GREATEST(COALESCE((v_item->>'unit_price')::numeric, 0), 0);
    v_item_disc := GREATEST(COALESCE((v_item->>'discount_amount')::numeric, 0), 0);
    v_tax_rate := GREATEST(COALESCE((v_item->>'tax_rate')::numeric, 0), 0);

    -- Sum addon unit charges from addons jsonb: { key: { needed: bool, charge: num } }
    SELECT COALESCE(SUM(
      CASE WHEN COALESCE((val->>'needed')::boolean, false) THEN GREATEST(COALESCE((val->>'charge')::numeric, 0), 0) ELSE 0 END
    ), 0)
    INTO v_addons_unit
    FROM jsonb_each(COALESCE(v_item->'addons', '{}'::jsonb)) AS t(k, val);

    -- Sum custom charges jsonb array: [{ label, charge }]
    SELECT COALESCE(SUM(GREATEST(COALESCE((elem->>'charge')::numeric, 0), 0)), 0)
    INTO v_custom_unit
    FROM jsonb_array_elements(COALESCE(v_item->'custom_charges', '[]'::jsonb)) AS elem;

    v_line_base := GREATEST(((v_unit_price + v_addons_unit + v_custom_unit) * v_qty) - v_item_disc, 0);
    IF COALESCE((v_org.gst_config->>'enabled')::boolean, false) AND v_tax_rate > 0 THEN
      v_tax_amt := ROUND(v_line_base * v_tax_rate / 100.0, 2);
    ELSE
      v_tax_amt := 0;
    END IF;
    v_line_total := v_line_base + v_tax_amt;

    -- Lock catalog item if linked (for per-item numbering & stock deduction)
    IF NULLIF(v_item->>'catalog_item_id', '') IS NOT NULL THEN
      SELECT * INTO v_cat
      FROM public.catalog_items
      WHERE id = (v_item->>'catalog_item_id')::bigint AND org_id = v_org_id
      FOR UPDATE;

      IF FOUND THEN
        IF v_cat.track_stock THEN
          UPDATE public.catalog_items
          SET stock_qty = stock_qty - v_qty
          WHERE id = v_cat.id;
        END IF;

        IF COALESCE(v_item->>'item_type', v_cat.item_type) <> 'retail_product' THEN
          IF v_num_mode = 'per_item' AND COALESCE(v_cat.code_prefix, '') <> '' THEN
            v_item_order_no := v_cat.code_prefix || '-' || v_cat.next_seq::text;
            UPDATE public.catalog_items SET next_seq = next_seq + 1 WHERE id = v_cat.id;
          ELSE
            v_item_order_no := v_ord_prefix || '-' || v_ord_seq::text;
            v_ord_seq := v_ord_seq + 1;
          END IF;
        END IF;
      END IF;
    ELSIF COALESCE(v_item->>'item_type', 'tailoring_garment') <> 'retail_product' THEN
      v_item_order_no := v_ord_prefix || '-' || v_ord_seq::text;
      v_ord_seq := v_ord_seq + 1;
    END IF;

    IF COALESCE(v_item->>'item_type', 'tailoring_garment') = 'retail_product' THEN
      v_has_retail := true;
    ELSE
      v_has_custom_work := true;
    END IF;

    INSERT INTO public.invoice_items (
      org_id, invoice_id, item_order_no, catalog_item_id, item_name, item_type,
      quantity, unit_price, addons, custom_charges, discount_amount,
      tax_rate, tax_amount, line_total, due_date, work_status, is_urgent,
      measurement_profile_id, measurements, style_notes
    )
    VALUES (
      v_org_id,
      v_invoice_id,
      v_item_order_no,
      NULLIF(v_item->>'catalog_item_id', '')::bigint,
      COALESCE(NULLIF(trim(v_item->>'item_name'), ''), 'Item'),
      COALESCE(v_item->>'item_type', 'tailoring_garment'),
      v_qty,
      v_unit_price,
      COALESCE(v_item->'addons', '{}'::jsonb),
      COALESCE(v_item->'custom_charges', '[]'::jsonb),
      v_item_disc,
      v_tax_rate,
      v_tax_amt,
      v_line_total,
      NULLIF(v_item->>'due_date', '')::date,
      CASE WHEN COALESCE(v_item->>'item_type', 'tailoring_garment') = 'retail_product' THEN 'completed' ELSE 'accepted' END,
      COALESCE((v_item->>'is_urgent')::boolean, false),
      COALESCE(NULLIF(v_item->>'measurement_profile_id', '')::bigint, v_profile_id),
      COALESCE(v_item->'measurements', '{}'::jsonb),
      COALESCE(v_item->>'style_notes', '')
    )
    RETURNING id INTO v_item_id;

    v_subtotal := v_subtotal + v_line_base;
    v_total_tax := v_total_tax + v_tax_amt;
    v_created_items := v_created_items || jsonb_build_object('id', v_item_id, 'item_order_no', v_item_order_no);
  END LOOP;

  -- Bill-level discount check for staff role
  v_bill_discount := GREATEST(COALESCE((p_payload->>'discount_amount')::numeric, 0), 0);
  IF v_role = 'staff' AND v_subtotal > 0 THEN
    v_max_disc_pct := COALESCE((v_org.staff_permissions->>'max_discount_pct')::numeric, 10);
    IF (v_bill_discount / v_subtotal) * 100.0 > v_max_disc_pct THEN
      RAISE EXCEPTION 'Discount exceeds staff limit of % percent', v_max_disc_pct;
    END IF;
  END IF;

  v_grand_total := GREATEST(v_subtotal - v_bill_discount + v_total_tax, 0);

  IF v_has_custom_work AND v_has_retail THEN
    v_inv_type := 'hybrid';
  ELSIF v_has_custom_work THEN
    v_inv_type := 'custom_order';
  ELSE
    v_inv_type := 'pos_sale';
  END IF;

  -- Optional initial payment (advance or full settlement)
  IF jsonb_typeof(p_payload->'initial_payment') = 'object'
     AND COALESCE((p_payload->'initial_payment'->>'amount')::numeric, 0) > 0 THEN
    v_initial_paid := LEAST((p_payload->'initial_payment'->>'amount')::numeric, v_grand_total);
    INSERT INTO public.payments (
      org_id, invoice_id, customer_id, amount, payment_mode, payment_type, reference_no, notes, received_by
    )
    VALUES (
      v_org_id,
      v_invoice_id,
      v_customer_id,
      v_initial_paid,
      COALESCE(NULLIF(p_payload->'initial_payment'->>'payment_mode', ''), 'cash'),
      CASE WHEN v_initial_paid >= v_grand_total THEN 'final' ELSE 'advance' END,
      COALESCE(p_payload->'initial_payment'->>'reference_no', ''),
      COALESCE(p_payload->'initial_payment'->>'notes', ''),
      v_uid
    );
  END IF;

  IF v_initial_paid >= v_grand_total AND v_grand_total >= 0 THEN
    v_pay_status := 'paid';
  ELSIF v_initial_paid > 0 THEN
    v_pay_status := 'partial';
  ELSE
    v_pay_status := 'unpaid';
  END IF;

  IF NOT v_has_custom_work AND v_pay_status = 'paid' THEN
    v_inv_status := 'completed';
  END IF;

  UPDATE public.invoices
  SET
    invoice_type = v_inv_type,
    subtotal = v_subtotal,
    discount_amount = v_bill_discount,
    tax_amount = v_total_tax,
    cgst_amount = ROUND(v_total_tax / 2.0, 2),
    sgst_amount = v_total_tax - ROUND(v_total_tax / 2.0, 2),
    total_amount = v_grand_total,
    paid_amount = v_initial_paid,
    payment_status = v_pay_status,
    status = v_inv_status
  WHERE id = v_invoice_id;

  -- Persist updated org sequences
  UPDATE public.organizations
  SET numbering_config = jsonb_set(
    jsonb_set(
      jsonb_set(numbering_config, '{next_invoice_seq}', to_jsonb(v_inv_seq)),
      '{next_order_seq}', to_jsonb(v_ord_seq)
    ),
    '{next_customer_seq}', to_jsonb(v_cust_seq)
  )
  WHERE id = v_org_id;

  INSERT INTO public.audit_logs (org_id, entity_type, entity_id, action, diff, actor_id)
  VALUES (
    v_org_id, 'invoice', v_invoice_id::text, 'create',
    jsonb_build_object('invoice_no', v_invoice_no, 'total', v_grand_total, 'paid', v_initial_paid),
    v_uid
  );

  SELECT * INTO v_existing_inv FROM public.invoices WHERE id = v_invoice_id;

  RETURN jsonb_build_object(
    'invoice', to_jsonb(v_existing_inv),
    'items', v_created_items,
    'deduplicated', false
  );
END;
$$;

-- -----------------------------------------------------------------------------
-- 3. Atomic Payment Recording
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.record_payment_atomic(p_payload jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_org_id uuid := public.current_org_id();
  v_inv public.invoices%ROWTYPE;
  v_amt numeric(10,2);
  v_pay_type text;
  v_new_paid numeric(10,2);
  v_new_pay_status text;
  v_open_work_count int;
  v_payment public.payments%ROWTYPE;
BEGIN
  IF v_uid IS NULL OR v_org_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  v_amt := COALESCE((p_payload->>'amount')::numeric, 0);
  v_pay_type := COALESCE(NULLIF(p_payload->>'payment_type', ''), 'partial');

  IF v_amt = 0 THEN
    RAISE EXCEPTION 'Payment amount must be non-zero';
  END IF;

  IF v_pay_type = 'refund' AND NOT public.is_admin_or_above() THEN
    RAISE EXCEPTION 'Only administrators can issue refunds';
  END IF;

  SELECT * INTO v_inv
  FROM public.invoices
  WHERE id = (p_payload->>'invoice_id')::bigint AND org_id = v_org_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invoice not found';
  END IF;

  INSERT INTO public.payments (
    org_id, client_request_id, invoice_id, customer_id, amount,
    payment_mode, payment_type, reference_no, notes, received_by
  )
  VALUES (
    v_org_id,
    NULLIF(p_payload->>'client_request_id', '')::uuid,
    v_inv.id,
    v_inv.customer_id,
    v_amt,
    COALESCE(NULLIF(p_payload->>'payment_mode', ''), 'cash'),
    v_pay_type,
    COALESCE(p_payload->>'reference_no', ''),
    COALESCE(p_payload->>'notes', ''),
    v_uid
  )
  RETURNING * INTO v_payment;

  SELECT COALESCE(SUM(amount), 0) INTO v_new_paid
  FROM public.payments
  WHERE invoice_id = v_inv.id AND org_id = v_org_id;

  v_new_paid := GREATEST(v_new_paid, 0);

  IF v_new_paid >= v_inv.total_amount THEN
    v_new_pay_status := 'paid';
  ELSIF v_new_paid > 0 THEN
    v_new_pay_status := 'partial';
  ELSE
    v_new_pay_status := 'unpaid';
  END IF;

  SELECT COUNT(*) INTO v_open_work_count
  FROM public.invoice_items
  WHERE invoice_id = v_inv.id
    AND work_status NOT IN ('delivered', 'completed', 'cancelled');

  UPDATE public.invoices
  SET
    paid_amount = v_new_paid,
    payment_status = v_new_pay_status,
    status = CASE
      WHEN status <> 'cancelled' AND v_new_pay_status = 'paid' AND v_open_work_count = 0 THEN 'completed'
      WHEN status <> 'cancelled' THEN 'active'
      ELSE status
    END,
    updated_by = v_uid
  WHERE id = v_inv.id
  RETURNING * INTO v_inv;

  INSERT INTO public.audit_logs (org_id, entity_type, entity_id, action, diff, actor_id)
  VALUES (
    v_org_id, 'payment', v_payment.id::text, 'record',
    jsonb_build_object('invoice_id', v_inv.id, 'amount', v_amt, 'mode', v_payment.payment_mode),
    v_uid
  );

  RETURN jsonb_build_object('payment', to_jsonb(v_payment), 'invoice', to_jsonb(v_inv));
END;
$$;

-- -----------------------------------------------------------------------------
-- 4. Atomic Work Status Update (Preserves Promised Due Date!)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.update_item_work_status(
  p_item_id bigint,
  p_status text,
  p_note text DEFAULT ''
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_org_id uuid := public.current_org_id();
  v_item public.invoice_items%ROWTYPE;
  v_old_status text;
  v_open_count int;
  v_inv public.invoices%ROWTYPE;
BEGIN
  IF v_uid IS NULL OR v_org_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  IF p_status = 'cancelled' AND NOT public.is_admin_or_above() THEN
    RAISE EXCEPTION 'Only administrators can cancel items';
  END IF;

  SELECT * INTO v_item
  FROM public.invoice_items
  WHERE id = p_item_id AND org_id = v_org_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order item not found';
  END IF;

  v_old_status := v_item.work_status;

  UPDATE public.invoice_items
  SET
    work_status = p_status,
    delivered_at = CASE
      WHEN p_status IN ('delivered', 'completed') THEN COALESCE(delivered_at, now())
      ELSE delivered_at
    END
  WHERE id = v_item.id
  RETURNING * INTO v_item;

  SELECT COUNT(*) INTO v_open_count
  FROM public.invoice_items
  WHERE invoice_id = v_item.invoice_id
    AND work_status NOT IN ('delivered', 'completed', 'cancelled');

  UPDATE public.invoices
  SET
    status = CASE
      WHEN status <> 'cancelled' AND payment_status = 'paid' AND v_open_count = 0 THEN 'completed'
      WHEN status <> 'cancelled' THEN 'active'
      ELSE status
    END,
    updated_by = v_uid
  WHERE id = v_item.invoice_id
  RETURNING * INTO v_inv;

  INSERT INTO public.audit_logs (org_id, entity_type, entity_id, action, diff, actor_id)
  VALUES (
    v_org_id, 'invoice_item', v_item.id::text, 'status_change',
    jsonb_build_object('from', v_old_status, 'to', p_status, 'note', p_note),
    v_uid
  );

  RETURN jsonb_build_object('item', to_jsonb(v_item), 'invoice', to_jsonb(v_inv));
END;
$$;

-- -----------------------------------------------------------------------------
-- 5. Admin-Only Revenue Analytics RPC
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_org_analytics(p_from date, p_to date)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_org_id uuid := public.current_org_id();
  v_res jsonb;
BEGIN
  IF v_org_id IS NULL OR NOT public.is_admin_or_above() THEN
    RAISE EXCEPTION 'Admin access required';
  END IF;

  SELECT jsonb_build_object(
    'total_billed', COALESCE((
      SELECT SUM(total_amount) FROM public.invoices
      WHERE org_id = v_org_id AND status <> 'cancelled'
        AND invoice_date BETWEEN p_from AND p_to
    ), 0),
    'total_collected', COALESCE((
      SELECT SUM(amount) FROM public.payments
      WHERE org_id = v_org_id
        AND received_at::date BETWEEN p_from AND p_to
    ), 0),
    'total_pending_due', COALESCE((
      SELECT SUM(balance_due) FROM public.invoices
      WHERE org_id = v_org_id AND status <> 'cancelled' AND payment_status <> 'paid'
    ), 0),
    'collections_by_mode', COALESCE((
      SELECT jsonb_object_agg(payment_mode, total_amt)
      FROM (
        SELECT payment_mode, SUM(amount) AS total_amt
        FROM public.payments
        WHERE org_id = v_org_id AND received_at::date BETWEEN p_from AND p_to
        GROUP BY payment_mode
      ) s
    ), '{}'::jsonb),
    'active_jobs', COALESCE((
      SELECT COUNT(*) FROM public.invoice_items
      WHERE org_id = v_org_id AND work_status IN ('accepted', 'cutting', 'stitching', 'ready')
    ), 0),
    'overdue_jobs', COALESCE((
      SELECT COUNT(*) FROM public.invoice_items
      WHERE org_id = v_org_id
        AND work_status IN ('accepted', 'cutting', 'stitching', 'ready')
        AND due_date < CURRENT_DATE
    ), 0),
    'delivered_in_range', COALESCE((
      SELECT COUNT(*) FROM public.invoice_items
      WHERE org_id = v_org_id
        AND work_status IN ('delivered', 'completed')
        AND COALESCE(delivered_at::date, updated_at::date) BETWEEN p_from AND p_to
    ), 0),
    'low_stock_count', COALESCE((
      SELECT COUNT(*) FROM public.catalog_items
      WHERE org_id = v_org_id AND is_active = true AND track_stock = true AND stock_qty <= low_stock_alert
    ), 0),
    'top_items', COALESCE((
      SELECT jsonb_agg(t) FROM (
        SELECT ii.item_name, SUM(ii.quantity) AS total_qty, SUM(ii.line_total) AS total_revenue
        FROM public.invoice_items ii
        JOIN public.invoices i ON i.id = ii.invoice_id
        WHERE ii.org_id = v_org_id AND i.status <> 'cancelled'
          AND i.invoice_date BETWEEN p_from AND p_to
        GROUP BY ii.item_name
        ORDER BY total_revenue DESC
        LIMIT 8
      ) t
    ), '[]'::jsonb)
  ) INTO v_res;

  RETURN v_res;
END;
$$;

-- -----------------------------------------------------------------------------
-- 6. Admin-Only Day-End Cash Book RPC
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_day_cashbook(p_date date)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_org_id uuid := public.current_org_id();
BEGIN
  IF v_org_id IS NULL OR NOT public.is_admin_or_above() THEN
    RAISE EXCEPTION 'Admin access required';
  END IF;

  RETURN jsonb_build_object(
    'date', p_date,
    'entries', COALESCE((
      SELECT jsonb_agg(t) FROM (
        SELECT
          p.id,
          p.received_at,
          i.invoice_no,
          i.customer_name_snapshot AS customer_name,
          p.payment_mode,
          p.payment_type,
          p.amount,
          p.reference_no,
          COALESCE(pr.full_name, 'System') AS received_by_name
        FROM public.payments p
        JOIN public.invoices i ON i.id = p.invoice_id
        LEFT JOIN public.profiles pr ON pr.id = p.received_by
        WHERE p.org_id = v_org_id AND p.received_at::date = p_date
        ORDER BY p.received_at DESC
      ) t
    ), '[]'::jsonb),
    'totals_by_mode', COALESCE((
      SELECT jsonb_object_agg(payment_mode, total_amt)
      FROM (
        SELECT payment_mode, SUM(amount) AS total_amt
        FROM public.payments
        WHERE org_id = v_org_id AND received_at::date = p_date
        GROUP BY payment_mode
      ) s
    ), '{}'::jsonb)
  );
END;
$$;
