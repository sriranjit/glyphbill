import type {
  AddonSelection,
  CatalogItem,
  CustomCharge,
  Customer,
  DayCashbook,
  Invoice,
  InvoiceItem,
  ItemType,
  MeasurementProfile,
  OrgAnalytics,
  Organization,
  Payment,
  PaymentMode,
  PaymentType,
  UserProfile,
  WorkStatus,
} from '../types/database';
import { getSupabaseClient } from './connection';
import { formatMoney } from './numberToWords';
import { cacheGet, cacheSet, enqueueMutation, getPendingQueueCount, offlineDb } from './offlineDb';
import { BUSINESS_PRESETS } from './presets';
import {
  DEFAULT_DAZZLING_CHARM_ORG,
  loadLocalUsers,
  saveLocalUsers,
  useAppStore,
  type LocalAccount,
} from './store';
import {
  sanitizeDigits,
  validateAge,
  validateDateRange,
  validateDueDate,
  validateEmail,
  validateGstin,
  validateMeasurementValue,
  validateMobile,
  validateMoney,
  validatePassword,
  validatePercent,
  validatePersonName,
  validatePrefix,
  validateQuantity,
} from './validation';

function previewDbKey(): string {
  const orgId = useAppStore.getState().organization?.id || DEFAULT_DAZZLING_CHARM_ORG.id;
  return `glyphbill.preview.db.v2.${orgId}`;
}

interface PreviewDB {
  nextId: number;
  catalog: CatalogItem[];
  customers: Customer[];
  profiles: MeasurementProfile[];
  invoices: Invoice[];
  items: InvoiceItem[];
  payments: Payment[];
}

function loadPreviewDB(): PreviewDB {
  const key = previewDbKey();
  try {
    const raw = localStorage.getItem(key);
    if (raw) return JSON.parse(raw) as PreviewDB;
  } catch {
    // recreate cleanly
  }
  const st = useAppStore.getState();
  const org = st.organization || DEFAULT_DAZZLING_CHARM_ORG;
  const orgId = org.id;
  const preset = BUSINESS_PRESETS.find((p) => p.id === org.business_preset) || BUSINESS_PRESETS[0];
  const seeded: CatalogItem[] = preset.seedItems.map((it, idx) => ({
    id: idx + 1,
    org_id: orgId,
    name: it.name,
    sku: it.sku || '',
    category: it.category,
    item_type: it.item_type,
    code_prefix: it.code_prefix,
    next_seq: it.next_seq,
    unit_price: it.unit_price,
    cost_price: Math.round(it.unit_price * 0.55),
    tax_rate: it.tax_rate,
    track_stock: it.track_stock,
    stock_qty: it.stock_qty,
    low_stock_alert: 5,
    measurement_keys: it.measurement_keys,
    is_active: true,
    sort_order: idx + 1,
  }));

  const isDazzling = orgId === DEFAULT_DAZZLING_CHARM_ORG.id;
  const today = new Date().toISOString().slice(0, 10);
  const dueSoon = new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10);

  const customers: Customer[] = isDazzling
    ? [
        {
          id: 101,
          org_id: orgId,
          customer_code: 'C-1001',
          name: 'Priya Karthikeyan',
          mobile: '9842211045',
          gender: 'Female',
          age: 32,
          address: 'Bannari Road, Sathyamangalam',
          email: '',
          gstin: '',
          notes: 'Prefers elbow sleeve & boat neck',
          created_at: new Date().toISOString(),
        },
        {
          id: 102,
          org_id: orgId,
          customer_code: 'C-1002',
          name: 'Kavitha Sundaram',
          mobile: '9443288710',
          gender: 'Female',
          age: 41,
          address: 'Athani Main Road, Sathyamangalam',
          email: '',
          gstin: '',
          notes: 'Regular saree blouse & chudidar customer',
          created_at: new Date().toISOString(),
        },
      ]
    : [];

  const profiles: MeasurementProfile[] = isDazzling
    ? [
        {
          id: 201,
          org_id: orgId,
          customer_id: 101,
          profile_name: 'Self',
          relation: 'Self',
          measurements: {
            blouse_length: '14.5',
            blouse_back_length: '14',
            shoulder: '14',
            chest: '36',
            shape: '31',
            sleeve_length: '10',
            sleeve_round: '11.5',
            armhole: '15.5',
            front_neck: '6.5',
            back_neck: '9.5',
          },
          is_default: true,
          updated_at: new Date().toISOString(),
        },
      ]
    : [];

  const invoices: Invoice[] = isDazzling
    ? [
        {
          id: 301,
          org_id: orgId,
          invoice_no: 'DC-1001',
          customer_id: 101,
          customer_name_snapshot: 'Priya Karthikeyan',
          customer_mobile_snapshot: '9842211045',
          invoice_type: 'custom_order',
          invoice_date: today,
          due_date: dueSoon,
          subtotal: 1280,
          discount_amount: 0,
          tax_amount: 0,
          cgst_amount: 0,
          sgst_amount: 0,
          total_amount: 1280,
          paid_amount: 500,
          balance_due: 780,
          payment_status: 'partial',
          status: 'active',
          notes: 'Silk saree matching blouse + falls',
          created_at: new Date().toISOString(),
        },
        {
          id: 302,
          org_id: orgId,
          invoice_no: 'DC-1002',
          customer_id: 102,
          customer_name_snapshot: 'Kavitha Sundaram',
          customer_mobile_snapshot: '9443288710',
          invoice_type: 'custom_order',
          invoice_date: today,
          due_date: today,
          subtotal: 750,
          discount_amount: 0,
          tax_amount: 0,
          cgst_amount: 0,
          sgst_amount: 0,
          total_amount: 750,
          paid_amount: 750,
          balance_due: 0,
          payment_status: 'paid',
          status: 'active',
          notes: 'Ready for pickup today evening',
          created_at: new Date().toISOString(),
        },
      ]
    : [];

  const items: InvoiceItem[] = isDazzling
    ? [
        {
          id: 401,
          org_id: orgId,
          invoice_id: 301,
          item_order_no: 'LB-101',
          catalog_item_id: 2,
          item_name: 'Lining Blouse',
          item_type: 'tailoring_garment',
          quantity: 1,
          unit_price: 550,
          addons: {
            piping: { needed: true, charge: 80, label: 'Piping' },
            embroidery: { needed: true, charge: 500, label: 'Embroidery / Aari' },
          },
          custom_charges: [],
          discount_amount: 0,
          tax_rate: 0,
          tax_amount: 0,
          line_total: 1130,
          due_date: dueSoon,
          delivered_at: null,
          work_status: 'stitching',
          is_urgent: true,
          measurement_profile_id: 201,
          measurements: profiles[0].measurements,
          style_notes: 'Boat neck front, deep V back with gold dori',
        },
        {
          id: 402,
          org_id: orgId,
          invoice_id: 301,
          item_order_no: 'SR-101',
          catalog_item_id: 6,
          item_name: 'Saree Falls & Pico',
          item_type: 'tailoring_garment',
          quantity: 1,
          unit_price: 150,
          addons: {},
          custom_charges: [],
          discount_amount: 0,
          tax_rate: 0,
          tax_amount: 0,
          line_total: 150,
          due_date: dueSoon,
          delivered_at: null,
          work_status: 'ready',
          is_urgent: false,
          measurement_profile_id: null,
          measurements: {},
          style_notes: 'Matching maroon falls',
        },
        {
          id: 403,
          org_id: orgId,
          invoice_id: 302,
          item_order_no: 'CH-101',
          catalog_item_id: 3,
          item_name: 'Chudidar Set',
          item_type: 'tailoring_garment',
          quantity: 1,
          unit_price: 750,
          addons: {},
          custom_charges: [],
          discount_amount: 0,
          tax_rate: 0,
          tax_amount: 0,
          line_total: 750,
          due_date: today,
          delivered_at: null,
          work_status: 'ready',
          is_urgent: false,
          measurement_profile_id: null,
          measurements: { top_length: '41', shoulder: '14.5', chest: '38', shape: '34', ankle_length: '38' },
          style_notes: 'Straight cut with side zip',
        },
      ]
    : [];

  const payments: Payment[] = isDazzling
    ? [
        {
          id: 501,
          org_id: orgId,
          invoice_id: 301,
          customer_id: 101,
          amount: 500,
          payment_mode: 'upi',
          payment_type: 'advance',
          reference_no: 'UPI-435910',
          notes: 'Advance paid at booking',
          received_by: 'local-admin-1',
          received_at: new Date().toISOString(),
        },
        {
          id: 502,
          org_id: orgId,
          invoice_id: 302,
          customer_id: 102,
          amount: 750,
          payment_mode: 'cash',
          payment_type: 'final',
          reference_no: '',
          notes: 'Full payment',
          received_by: 'local-admin-1',
          received_at: new Date().toISOString(),
        },
      ]
    : [];

  const db: PreviewDB = {
    nextId: 600,
    catalog: seeded,
    customers,
    profiles,
    invoices,
    items,
    payments,
  };
  localStorage.setItem(key, JSON.stringify(db));
  return db;
}

function savePreviewDB(db: PreviewDB) {
  localStorage.setItem(previewDbKey(), JSON.stringify(db));
}

function isPreview(): boolean {
  return useAppStore.getState().isPreviewMode;
}

function requireOrg(): Organization {
  const org = useAppStore.getState().organization;
  if (!org) throw new Error('No active workspace');
  return org;
}

function isCurrentUserAdmin(): boolean {
  const role = useAppStore.getState().profile?.role;
  return role === 'admin' || role === 'super_admin';
}

function requireAdmin(actionLabel: string): void {
  if (!isCurrentUserAdmin()) {
    throw new Error(`Admin access is required to ${actionLabel}.`);
  }
}

function makeUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

// ---------------------------------------------------------------------------
// Catalog Items
// ---------------------------------------------------------------------------
export async function listCatalogItems(includeInactive = false): Promise<CatalogItem[]> {
  if (isPreview()) {
    const db = loadPreviewDB();
    const isAdmin = isCurrentUserAdmin();
    const rows = includeInactive && isAdmin ? db.catalog : db.catalog.filter((c) => c.is_active);
    return isAdmin ? rows : rows.map((c) => ({ ...c, cost_price: null }));
  }
  const sb = getSupabaseClient();
  const org = requireOrg();
  const cacheKey = `catalog:${org.id}:${includeInactive}`;
  if (!sb || !navigator.onLine) {
    return (await cacheGet<CatalogItem[]>(cacheKey)) || [];
  }
  let q = sb.from('v_catalog_items').select('*').order('sort_order', { ascending: true }).order('name', { ascending: true });
  if (!includeInactive) q = q.eq('is_active', true);
  const { data, error } = await q;
  if (error) {
    const cached = await cacheGet<CatalogItem[]>(cacheKey);
    if (cached) return cached;
    throw new Error(error.message);
  }
  const rows = (data || []) as CatalogItem[];
  await cacheSet(cacheKey, rows);
  return rows;
}

export async function saveCatalogItem(
  item: Omit<CatalogItem, 'id' | 'org_id' | 'sort_order'> & { id?: number },
): Promise<CatalogItem> {
  requireAdmin('add or edit catalog items and pricing');
  const org = requireOrg();

  const cleanName = item.name.trim();
  if (cleanName.length < 2 || cleanName.length > 80) {
    throw new Error('Item name must be between 2 and 80 characters.');
  }
  const priceErr = validateMoney(Number(item.unit_price), { min: 0, label: 'Selling rate' });
  if (priceErr) throw new Error(priceErr);
  const costErr = validateMoney(Number(item.cost_price ?? 0), { min: 0, label: 'Cost price' });
  if (costErr) throw new Error(costErr);
  const taxErr = validatePercent(Number(item.tax_rate ?? 0), 28, 'GST rate');
  if (taxErr) throw new Error(taxErr);
  const prefixErr = validatePrefix(item.code_prefix || '');
  if (prefixErr) throw new Error(prefixErr);
  const nextSeq = Number(item.next_seq);
  if (!Number.isInteger(nextSeq) || nextSeq < 1 || nextSeq > 9999999) {
    throw new Error('Next sequence number must be a whole number starting at 1.');
  }
  const stockErr = validateMoney(Number(item.stock_qty ?? 0), { min: 0, label: 'Stock quantity' });
  if (stockErr) throw new Error(stockErr);
  const alertErr = validateMoney(Number(item.low_stock_alert ?? 0), { min: 0, label: 'Low stock alert' });
  if (alertErr) throw new Error(alertErr);

  const normalized: Omit<CatalogItem, 'id' | 'org_id' | 'sort_order'> & { id?: number } = {
    ...item,
    name: cleanName,
    sku: (item.sku || '').trim(),
    category: (item.category || '').trim() || 'General',
    code_prefix: (item.code_prefix || '').trim().toUpperCase(),
    next_seq: nextSeq,
    unit_price: Number(Number(item.unit_price).toFixed(2)),
    cost_price: Number(Number(item.cost_price ?? 0).toFixed(2)),
    tax_rate: Number(item.tax_rate ?? 0),
    stock_qty: Number(item.stock_qty ?? 0),
    low_stock_alert: Number(item.low_stock_alert ?? 5),
  };

  if (isPreview()) {
    const db = loadPreviewDB();
    const dup = db.catalog.find(
      (c) => c.name.trim().toLowerCase() === cleanName.toLowerCase() && c.id !== normalized.id,
    );
    if (dup) {
      throw new Error(`An item named "${dup.name}" already exists in your catalog.`);
    }
    if (normalized.id) {
      const idx = db.catalog.findIndex((c) => c.id === normalized.id);
      if (idx >= 0) {
        db.catalog[idx] = { ...db.catalog[idx], ...normalized };
        savePreviewDB(db);
        return db.catalog[idx];
      }
    }
    const created: CatalogItem = {
      ...normalized,
      id: ++db.nextId,
      org_id: org.id,
      sort_order: db.catalog.length + 1,
    };
    db.catalog.push(created);
    savePreviewDB(db);
    return created;
  }

  const sb = getSupabaseClient();
  if (!sb) throw new Error('Not connected to Supabase');
  const payload = {
    org_id: org.id,
    name: item.name.trim(),
    sku: item.sku.trim(),
    category: item.category.trim() || 'General',
    item_type: item.item_type,
    code_prefix: item.code_prefix.trim().toUpperCase(),
    next_seq: Number(item.next_seq) || 101,
    unit_price: Number(item.unit_price) || 0,
    cost_price: Number(item.cost_price) || 0,
    tax_rate: Number(item.tax_rate) || 0,
    track_stock: Boolean(item.track_stock),
    stock_qty: Number(item.stock_qty) || 0,
    low_stock_alert: Number(item.low_stock_alert) || 5,
    measurement_keys: item.measurement_keys || [],
    is_active: item.is_active,
  };
  if (item.id) {
    const { data, error } = await sb.from('catalog_items').update(payload).eq('id', item.id).select().single();
    if (error) throw new Error(error.message);
    return data as CatalogItem;
  }
  const { data, error } = await sb.from('catalog_items').insert(payload).select().single();
  if (error) throw new Error(error.message);
  return data as CatalogItem;
}

// ---------------------------------------------------------------------------
// Customers & Measurement Profiles
// ---------------------------------------------------------------------------
export async function listCustomers(search = ''): Promise<Customer[]> {
  const qText = search.trim().toLowerCase();
  if (isPreview()) {
    const db = loadPreviewDB();
    const list = db.customers.slice().sort((a, b) => b.id - a.id);
    if (!qText) return list;
    return list.filter(
      (c) =>
        c.name.toLowerCase().includes(qText) ||
        c.mobile.toLowerCase().includes(qText) ||
        c.customer_code.toLowerCase().includes(qText),
    );
  }
  const sb = getSupabaseClient();
  const org = requireOrg();
  const cacheKey = `customers:${org.id}`;
  if (!sb || !navigator.onLine) {
    const cached = (await cacheGet<Customer[]>(cacheKey)) || [];
    if (!qText) return cached;
    return cached.filter((c) => c.name.toLowerCase().includes(qText) || c.mobile.includes(qText));
  }
  let q = sb.from('customers').select('*').order('created_at', { ascending: false }).limit(200);
  if (qText) {
    q = q.or(`name.ilike.%${qText}%,mobile.ilike.%${qText}%,customer_code.ilike.%${qText}%`);
  }
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  const rows = (data || []) as Customer[];
  if (!qText) await cacheSet(cacheKey, rows);
  return rows;
}

export async function saveCustomer(
  input: Partial<Customer> & { name: string },
): Promise<Customer> {
  const org = requireOrg();
  const nameErr = validatePersonName(input.name, 'Customer name');
  if (nameErr) throw new Error(nameErr);

  const cleanMobile = sanitizeDigits(input.mobile || '', 12);
  const normalizedMobile = cleanMobile.length === 12 && cleanMobile.startsWith('91') ? cleanMobile.slice(2) : cleanMobile;
  const mobileErr = validateMobile(normalizedMobile, false);
  if (mobileErr) throw new Error(mobileErr);

  const ageErr = validateAge(input.age);
  if (ageErr) throw new Error(ageErr);
  const emailErr = validateEmail(input.email || '', false);
  if (emailErr) throw new Error(emailErr);
  const gstinErr = validateGstin(input.gstin || '');
  if (gstinErr) throw new Error(gstinErr);

  const cleanGstin = (input.gstin || '').trim().toUpperCase();
  const cleanEmail = (input.email || '').trim().toLowerCase();

  if (isPreview()) {
    const db = loadPreviewDB();
    if (normalizedMobile) {
      const dup = db.customers.find((c) => c.mobile === normalizedMobile && c.id !== input.id);
      if (dup) {
        throw new Error(`Mobile ${normalizedMobile} is already registered to "${dup.name}".`);
      }
    }
    if (input.id) {
      const idx = db.customers.findIndex((c) => c.id === input.id);
      if (idx >= 0) {
        db.customers[idx] = {
          ...db.customers[idx],
          ...input,
          name: input.name.trim(),
          mobile: normalizedMobile,
          email: cleanEmail,
          gstin: cleanGstin,
          age: input.age ?? null,
        };
        savePreviewDB(db);
        return db.customers[idx];
      }
    }
    const seq = org.numbering_config.next_customer_seq || 1001;
    const code = `${org.numbering_config.customer_prefix || 'C'}-${seq}`;
    const created: Customer = {
      id: ++db.nextId,
      org_id: org.id,
      customer_code: code,
      name: input.name.trim(),
      mobile: normalizedMobile,
      gender: input.gender || '',
      age: input.age ?? null,
      address: (input.address || '').trim(),
      email: cleanEmail,
      gstin: cleanGstin,
      notes: (input.notes || '').trim(),
      created_at: new Date().toISOString(),
    };
    db.customers.push(created);
    savePreviewDB(db);
    await useAppStore.getState().updateOrganization({
      numbering_config: { ...org.numbering_config, next_customer_seq: seq + 1 },
    });
    return created;
  }

  const sb = getSupabaseClient();
  if (!sb) throw new Error('Not connected to Supabase');
  const cleanPayload = {
    org_id: org.id,
    name: input.name.trim(),
    mobile: normalizedMobile,
    gender: input.gender || '',
    age: input.age ?? null,
    address: (input.address || '').trim(),
    email: cleanEmail,
    gstin: cleanGstin,
    notes: (input.notes || '').trim(),
  };

  if (input.id) {
    const { data, error } = await sb.from('customers').update(cleanPayload).eq('id', input.id).select().single();
    if (error) throw new Error(error.message);
    return data as Customer;
  }

  const code = `${org.numbering_config.customer_prefix || 'C'}-${Date.now().toString().slice(-6)}`;
  const { data, error } = await sb
    .from('customers')
    .insert({ ...cleanPayload, customer_code: code })
    .select()
    .single();
  if (error) throw new Error(error.message);
  return data as Customer;
}

export async function listMeasurementProfiles(customerId: number): Promise<MeasurementProfile[]> {
  if (isPreview()) {
    const db = loadPreviewDB();
    return db.profiles.filter((p) => p.customer_id === customerId);
  }
  const sb = getSupabaseClient();
  if (!sb) return [];
  const { data, error } = await sb
    .from('customer_measurement_profiles')
    .select('*')
    .eq('customer_id', customerId)
    .order('is_default', { ascending: false })
    .order('updated_at', { ascending: false });
  if (error) throw new Error(error.message);
  return (data || []) as MeasurementProfile[];
}

export async function saveMeasurementProfile(input: {
  id?: number;
  customer_id: number;
  profile_name: string;
  relation: string;
  measurements: Record<string, string>;
  is_default: boolean;
}): Promise<MeasurementProfile> {
  const org = requireOrg();
  if (!input.profile_name.trim() || input.profile_name.trim().length > 60) {
    throw new Error('Profile name is required (max 60 characters).');
  }
  const nonEmpty: Record<string, string> = {};
  for (const [k, v] of Object.entries(input.measurements)) {
    const cleaned = String(v ?? '').trim();
    if (cleaned !== '') {
      const mErr = validateMeasurementValue(cleaned);
      if (mErr) throw new Error(`Invalid measurement for "${k}": ${mErr}`);
      nonEmpty[k] = cleaned;
    }
  }

  if (isPreview()) {
    const db = loadPreviewDB();
    if (input.is_default) {
      db.profiles.forEach((p) => {
        if (p.customer_id === input.customer_id) p.is_default = false;
      });
    }
    if (input.id) {
      const idx = db.profiles.findIndex((p) => p.id === input.id);
      if (idx >= 0) {
        db.profiles[idx] = { ...db.profiles[idx], ...input, measurements: nonEmpty, updated_at: new Date().toISOString() };
        savePreviewDB(db);
        return db.profiles[idx];
      }
    }
    const created: MeasurementProfile = {
      id: ++db.nextId,
      org_id: org.id,
      customer_id: input.customer_id,
      profile_name: input.profile_name.trim() || 'Self',
      relation: input.relation.trim() || 'Self',
      measurements: nonEmpty,
      is_default: input.is_default,
      updated_at: new Date().toISOString(),
    };
    db.profiles.push(created);
    savePreviewDB(db);
    return created;
  }

  const sb = getSupabaseClient();
  if (!sb) throw new Error('Not connected to Supabase');
  const payload = {
    org_id: org.id,
    customer_id: input.customer_id,
    profile_name: input.profile_name.trim() || 'Self',
    relation: input.relation.trim() || 'Self',
    measurements: nonEmpty,
    is_default: input.is_default,
  };
  if (input.id) {
    const { data, error } = await sb
      .from('customer_measurement_profiles')
      .update(payload)
      .eq('id', input.id)
      .select()
      .single();
    if (error) throw new Error(error.message);
    return data as MeasurementProfile;
  }
  const { data, error } = await sb.from('customer_measurement_profiles').insert(payload).select().single();
  if (error) throw new Error(error.message);
  return data as MeasurementProfile;
}

// ---------------------------------------------------------------------------
// Unified Atomic Bill / Multi-Order Creation
// ---------------------------------------------------------------------------
export interface CreateBillItemInput {
  catalog_item_id?: number | null;
  item_name: string;
  item_type: ItemType;
  quantity: number;
  unit_price: number;
  addons: Record<string, AddonSelection>;
  custom_charges: CustomCharge[];
  discount_amount: number;
  tax_rate: number;
  due_date?: string | null;
  is_urgent: boolean;
  measurement_profile_id?: number | null;
  measurements: Record<string, string>;
  style_notes: string;
}

export interface CreateBillPayload {
  customer_id?: number | null;
  new_customer?: {
    name: string;
    mobile?: string;
    address?: string;
    gender?: string;
  };
  save_measurement_profile?: boolean;
  measurement_profile?: {
    profile_name: string;
    relation: string;
    measurements: Record<string, string>;
  };
  invoice_date?: string;
  due_date?: string | null;
  discount_amount: number;
  notes?: string;
  items: CreateBillItemInput[];
  initial_payment?: {
    amount: number;
    payment_mode: PaymentMode;
    reference_no?: string;
    notes?: string;
  };
}

export async function createBill(payload: CreateBillPayload): Promise<{ invoice: Invoice; queued?: boolean }> {
  const org = requireOrg();
  const clientRequestId = makeUuid();
  const billDate = payload.invoice_date || new Date().toISOString().slice(0, 10);

  if (!payload.items || payload.items.length === 0) {
    throw new Error('Add at least one item or garment to create a bill.');
  }

  if (payload.new_customer) {
    const nErr = validatePersonName(payload.new_customer.name, 'Customer name');
    if (nErr) throw new Error(nErr);
    const hasCustomLine = payload.items.some((i) => i.item_type !== 'retail_product');
    const mErr = validateMobile(payload.new_customer.mobile || '', hasCustomLine && org.enabled_modules.tailoring);
    if (mErr) throw new Error(mErr);
  }

  // Validate all line items up front before mutating any state
  let checkSubtotal = 0;
  let checkTax = 0;
  const stockDemand = new Map<number, number>();
  for (let i = 0; i < payload.items.length; i++) {
    const raw = payload.items[i];
    const lineLabel = raw.item_name.trim() || `Item #${i + 1}`;
    if (!raw.item_name.trim()) throw new Error(`Line #${i + 1}: Item name is required.`);
    const qErr = validateQuantity(Number(raw.quantity), raw.item_type === 'tailoring_garment');
    if (qErr) throw new Error(`${lineLabel}: ${qErr}`);
    const pErr = validateMoney(Number(raw.unit_price), { min: 0, label: `${lineLabel} rate` });
    if (pErr) throw new Error(pErr);
    const tErr = validatePercent(Number(raw.tax_rate ?? 0), 28, `${lineLabel} GST`);
    if (tErr) throw new Error(tErr);
    if (raw.item_type !== 'retail_product') {
      const dErr = validateDueDate(raw.due_date || payload.due_date, billDate);
      if (dErr) throw new Error(`${lineLabel}: ${dErr}`);
    }
    for (const [, a] of Object.entries(raw.addons || {})) {
      if (a.needed) {
        const aErr = validateMoney(Number(a.charge), { min: 0, label: `${a.label || 'Add-on'} charge` });
        if (aErr) throw new Error(`${lineLabel}: ${aErr}`);
      }
    }
    for (const c of raw.custom_charges || []) {
      const cErr = validateMoney(Number(c.charge), { min: 0, label: `${c.label || 'Extra'} charge` });
      if (cErr) throw new Error(`${lineLabel}: ${cErr}`);
    }
    for (const [mk, mv] of Object.entries(raw.measurements || {})) {
      const mErr = validateMeasurementValue(String(mv ?? ''));
      if (mErr) throw new Error(`${lineLabel} (${mk}): ${mErr}`);
    }
    if (raw.catalog_item_id) {
      stockDemand.set(raw.catalog_item_id, (stockDemand.get(raw.catalog_item_id) || 0) + Number(raw.quantity));
    }

    const addonUnit = Object.values(raw.addons || {}).reduce(
      (s, a) => s + (a.needed ? Math.max(0, Number(a.charge) || 0) : 0),
      0,
    );
    const customUnit = (raw.custom_charges || []).reduce((s, c) => s + Math.max(0, Number(c.charge) || 0), 0);
    const itemDisc = Math.max(0, Number(raw.discount_amount) || 0);
    const base = Math.max(0, (Number(raw.unit_price) + addonUnit + customUnit) * Number(raw.quantity) - itemDisc);
    const taxRate = org.gst_config.enabled ? Math.max(0, Number(raw.tax_rate) || 0) : 0;
    checkSubtotal += base;
    checkTax += Math.round(base * taxRate) / 100;
  }

  const billDiscVal = Number(payload.discount_amount ?? 0);
  const discErr = validateMoney(billDiscVal, { min: 0, max: Number(checkSubtotal.toFixed(2)), label: 'Bill discount' });
  if (discErr) throw new Error(discErr);

  if (!isCurrentUserAdmin() && checkSubtotal > 0 && billDiscVal > 0) {
    const maxPct = org.staff_permissions?.max_discount_pct ?? 10;
    const appliedPct = (billDiscVal / checkSubtotal) * 100;
    if (appliedPct > maxPct + 0.01) {
      const maxAmt = Number(((checkSubtotal * maxPct) / 100).toFixed(2));
      throw new Error(
        `Staff discount limit is ${maxPct}% (max ${formatMoney(maxAmt, org.currency_symbol)}). Ask an Admin for higher discounts.`,
      );
    }
  }

  const expectedTotal = Number(Math.max(0, checkSubtotal - billDiscVal + checkTax).toFixed(2));
  if (payload.initial_payment) {
    const initAmt = Number(payload.initial_payment.amount ?? 0);
    if (!Number.isFinite(initAmt) || initAmt < 0) {
      throw new Error('Initial payment must be a valid non-negative amount.');
    }
    if (initAmt > expectedTotal + 0.01) {
      throw new Error(
        `Payment received (${formatMoney(initAmt, org.currency_symbol)}) cannot exceed grand total (${formatMoney(expectedTotal, org.currency_symbol)}).`,
      );
    }
  }

  if (isPreview()) {
    const db = loadPreviewDB();

    // Enforce tracked inventory stock availability before committing
    for (const [catId, neededQty] of stockDemand.entries()) {
      const cat = db.catalog.find((c) => c.id === catId);
      if (cat && cat.track_stock && neededQty > cat.stock_qty) {
        throw new Error(
          `Insufficient stock for "${cat.name}": requested ${neededQty}, only ${cat.stock_qty} available.`,
        );
      }
    }

    let customerId = payload.customer_id || null;
    let customerName = 'Walk-in Customer';
    let customerMobile = '';
    let nextCustSeq = org.numbering_config.next_customer_seq || 1001;

    if (customerId) {
      const found = db.customers.find((c) => c.id === customerId);
      if (found) {
        customerName = found.name;
        customerMobile = found.mobile;
      }
    } else if (payload.new_customer?.name.trim()) {
      const digits = sanitizeDigits(payload.new_customer.mobile || '', 12);
      const normMob = digits.length === 12 && digits.startsWith('91') ? digits.slice(2) : digits;
      if (normMob) {
        const dup = db.customers.find((c) => c.mobile === normMob);
        if (dup) {
          throw new Error(
            `Mobile ${normMob} already belongs to "${dup.name}". Switch to Existing Customer to select them.`,
          );
        }
      }
      const createdCust: Customer = {
        id: ++db.nextId,
        org_id: org.id,
        customer_code: `${org.numbering_config.customer_prefix || 'C'}-${nextCustSeq++}`,
        name: payload.new_customer.name.trim(),
        mobile: normMob,
        gender: payload.new_customer.gender || '',
        age: null,
        address: (payload.new_customer.address || '').trim(),
        email: '',
        gstin: '',
        notes: '',
        created_at: new Date().toISOString(),
      };
      db.customers.push(createdCust);
      customerId = createdCust.id;
      customerName = createdCust.name;
      customerMobile = createdCust.mobile;
    }

    if (customerId && payload.save_measurement_profile && payload.measurement_profile) {
      const cleanMeas: Record<string, string> = {};
      Object.entries(payload.measurement_profile.measurements).forEach(([k, v]) => {
        if (String(v || '').trim() !== '') cleanMeas[k] = String(v).trim();
      });
      if (Object.keys(cleanMeas).length > 0) {
        db.profiles.push({
          id: ++db.nextId,
          org_id: org.id,
          customer_id: customerId,
          profile_name: payload.measurement_profile.profile_name || 'Self',
          relation: payload.measurement_profile.relation || 'Self',
          measurements: cleanMeas,
          is_default: true,
          updated_at: new Date().toISOString(),
        });
      }
    }

    const invSeq = org.numbering_config.next_invoice_seq || 1001;
    let ordSeq = org.numbering_config.next_order_seq || 1001;
    const invoiceNo = `${org.numbering_config.invoice_prefix || 'INV'}-${invSeq}`;
    const invoiceId = ++db.nextId;

    let subtotal = 0;
    let totalTax = 0;
    let hasRetail = false;
    let hasCustom = false;
    const createdItems: InvoiceItem[] = [];

    for (const raw of payload.items) {
      const qty = Math.max(0.01, Number(raw.quantity) || 1);
      const unitPrice = Math.max(0, Number(raw.unit_price) || 0);
      const addonUnit = Object.values(raw.addons || {}).reduce(
        (s, a) => s + (a.needed ? Math.max(0, Number(a.charge) || 0) : 0),
        0,
      );
      const customUnit = (raw.custom_charges || []).reduce(
        (s, c) => s + Math.max(0, Number(c.charge) || 0),
        0,
      );
      const itemDisc = Math.max(0, Number(raw.discount_amount) || 0);
      const base = Math.max(0, (unitPrice + addonUnit + customUnit) * qty - itemDisc);
      const taxRate = org.gst_config.enabled ? Math.max(0, Number(raw.tax_rate) || 0) : 0;
      const taxAmt = Math.round(base * taxRate) / 100;
      const lineTotal = Number((base + taxAmt).toFixed(2));

      let itemOrderNo: string | null = null;
      const cat = raw.catalog_item_id ? db.catalog.find((c) => c.id === raw.catalog_item_id) : undefined;
      if (cat && cat.track_stock) {
        cat.stock_qty = Number((cat.stock_qty - qty).toFixed(2));
      }

      if (raw.item_type === 'retail_product') {
        hasRetail = true;
      } else {
        hasCustom = true;
        if (org.numbering_config.mode === 'per_item' && cat?.code_prefix) {
          itemOrderNo = `${cat.code_prefix}-${cat.next_seq}`;
          cat.next_seq += 1;
        } else {
          itemOrderNo = `${org.numbering_config.order_prefix || 'ORD'}-${ordSeq++}`;
        }
      }

      const cleanMeas: Record<string, string> = {};
      Object.entries(raw.measurements || {}).forEach(([k, v]) => {
        if (String(v || '').trim() !== '') cleanMeas[k] = String(v).trim();
      });

      const createdItem: InvoiceItem = {
        id: ++db.nextId,
        org_id: org.id,
        invoice_id: invoiceId,
        item_order_no: itemOrderNo,
        catalog_item_id: raw.catalog_item_id || null,
        item_name: raw.item_name.trim() || 'Item',
        item_type: raw.item_type,
        quantity: qty,
        unit_price: unitPrice,
        addons: raw.addons || {},
        custom_charges: raw.custom_charges || [],
        discount_amount: itemDisc,
        tax_rate: taxRate,
        tax_amount: taxAmt,
        line_total: lineTotal,
        due_date: raw.due_date || payload.due_date || null,
        delivered_at: raw.item_type === 'retail_product' ? new Date().toISOString() : null,
        work_status: raw.item_type === 'retail_product' ? 'completed' : 'accepted',
        is_urgent: Boolean(raw.is_urgent),
        measurement_profile_id: raw.measurement_profile_id || null,
        measurements: cleanMeas,
        style_notes: raw.style_notes || '',
      };
      createdItems.push(createdItem);
      db.items.push(createdItem);
      subtotal += base;
      totalTax += taxAmt;
    }

    const billDisc = Math.max(0, Number(payload.discount_amount) || 0);
    const totalAmount = Number(Math.max(0, subtotal - billDisc + totalTax).toFixed(2));
    const initPaid = payload.initial_payment?.amount
      ? Math.min(totalAmount, Math.max(0, Number(payload.initial_payment.amount) || 0))
      : 0;
    const payStatus: Invoice['payment_status'] =
      initPaid >= totalAmount ? 'paid' : initPaid > 0 ? 'partial' : 'unpaid';
    const invStatus: Invoice['status'] = !hasCustom && payStatus === 'paid' ? 'completed' : 'active';

    const inv: Invoice = {
      id: invoiceId,
      org_id: org.id,
      invoice_no: invoiceNo,
      client_request_id: clientRequestId,
      customer_id: customerId,
      customer_name_snapshot: customerName,
      customer_mobile_snapshot: customerMobile,
      invoice_type: hasCustom && hasRetail ? 'hybrid' : hasCustom ? 'custom_order' : 'pos_sale',
      invoice_date: payload.invoice_date || new Date().toISOString().slice(0, 10),
      due_date: payload.due_date || null,
      subtotal: Number(subtotal.toFixed(2)),
      discount_amount: billDisc,
      tax_amount: Number(totalTax.toFixed(2)),
      cgst_amount: Number((totalTax / 2).toFixed(2)),
      sgst_amount: Number((totalTax - Number((totalTax / 2).toFixed(2))).toFixed(2)),
      total_amount: totalAmount,
      paid_amount: initPaid,
      balance_due: Number(Math.max(0, totalAmount - initPaid).toFixed(2)),
      payment_status: payStatus,
      status: invStatus,
      notes: payload.notes || '',
      created_at: new Date().toISOString(),
      items: createdItems,
    };

    db.invoices.unshift(inv);
    if (initPaid > 0 && payload.initial_payment) {
      db.payments.unshift({
        id: ++db.nextId,
        org_id: org.id,
        invoice_id: invoiceId,
        customer_id: customerId,
        amount: initPaid,
        payment_mode: payload.initial_payment.payment_mode || 'cash',
        payment_type: initPaid >= totalAmount ? 'final' : 'advance',
        reference_no: payload.initial_payment.reference_no || '',
        notes: payload.initial_payment.notes || '',
        received_by: useAppStore.getState().profile?.id || null,
        received_at: new Date().toISOString(),
      });
    }
    savePreviewDB(db);
    await useAppStore.getState().updateOrganization({
      numbering_config: {
        ...org.numbering_config,
        next_invoice_seq: invSeq + 1,
        next_order_seq: ordSeq,
        next_customer_seq: nextCustSeq,
      },
    });
    return { invoice: inv };
  }

  const rpcPayload = { ...payload, client_request_id: clientRequestId };
  const sb = getSupabaseClient();
  if (!sb) throw new Error('Not connected to Supabase');

  if (!navigator.onLine) {
    await enqueueMutation({
      clientRequestId,
      rpcName: 'create_bill_atomic',
      payload: rpcPayload as unknown as Record<string, unknown>,
    });
    await useAppStore.getState().refreshSyncQueue();
    return {
      queued: true,
      invoice: {
        id: -Date.now(),
        org_id: org.id,
        invoice_no: 'PENDING-SYNC',
        customer_id: payload.customer_id || null,
        customer_name_snapshot: payload.new_customer?.name || 'Queued Bill',
        customer_mobile_snapshot: payload.new_customer?.mobile || '',
        invoice_type: 'custom_order',
        invoice_date: payload.invoice_date || new Date().toISOString().slice(0, 10),
        due_date: payload.due_date || null,
        subtotal: 0,
        discount_amount: payload.discount_amount || 0,
        tax_amount: 0,
        cgst_amount: 0,
        sgst_amount: 0,
        total_amount: 0,
        paid_amount: payload.initial_payment?.amount || 0,
        balance_due: 0,
        payment_status: 'unpaid',
        status: 'active',
        notes: payload.notes || '',
        created_at: new Date().toISOString(),
      },
    };
  }

  const { data, error } = await sb.rpc('create_bill_atomic', { p_payload: rpcPayload });
  if (error) throw new Error(error.message);
  return { invoice: data.invoice as Invoice };
}

// ---------------------------------------------------------------------------
// Invoices, Active Dashboard & History
// ---------------------------------------------------------------------------
export async function listInvoices(opts: {
  scope: 'active' | 'history' | 'all';
  search?: string;
  fromDate?: string;
  toDate?: string;
  limit?: number;
}): Promise<Invoice[]> {
  const qText = (opts.search || '').trim().toLowerCase();

  if (isPreview()) {
    const db = loadPreviewDB();
    let rows = db.invoices.map((inv) => ({
      ...inv,
      items: db.items.filter((i) => i.invoice_id === inv.id),
      payments: db.payments.filter((p) => p.invoice_id === inv.id),
    }));

    if (opts.scope === 'active') {
      rows = rows.filter((i) => i.status === 'active' || i.payment_status !== 'paid');
    } else if (opts.scope === 'history') {
      rows = rows.filter((i) => i.status === 'completed' || i.status === 'cancelled');
    }

    if (opts.fromDate) rows = rows.filter((i) => i.invoice_date >= opts.fromDate!);
    if (opts.toDate) rows = rows.filter((i) => i.invoice_date <= opts.toDate!);
    if (qText) {
      rows = rows.filter(
        (i) =>
          i.invoice_no.toLowerCase().includes(qText) ||
          i.customer_name_snapshot.toLowerCase().includes(qText) ||
          i.customer_mobile_snapshot.includes(qText) ||
          (i.items || []).some(
            (it) =>
              it.item_name.toLowerCase().includes(qText) ||
              (it.item_order_no || '').toLowerCase().includes(qText),
          ),
      );
    }
    return rows.slice(0, opts.limit || 100);
  }

  const sb = getSupabaseClient();
  const org = requireOrg();
  const cacheKey = `invoices:${org.id}:${opts.scope}`;
  if (!sb || !navigator.onLine) {
    return (await cacheGet<Invoice[]>(cacheKey)) || [];
  }

  let q = sb
    .from('invoices')
    .select('*, items:invoice_items(*), payments(*)')
    .order('created_at', { ascending: false })
    .limit(opts.limit || 100);

  if (opts.scope === 'active') {
    q = q.neq('status', 'cancelled').or('status.eq.active,payment_status.neq.paid');
  } else if (opts.scope === 'history') {
    q = q.in('status', ['completed', 'cancelled']);
  }
  if (opts.fromDate) q = q.gte('invoice_date', opts.fromDate);
  if (opts.toDate) q = q.lte('invoice_date', opts.toDate);

  const { data, error } = await q;
  if (error) {
    const cached = await cacheGet<Invoice[]>(cacheKey);
    if (cached) return cached;
    throw new Error(error.message);
  }

  let rows = (data || []) as Invoice[];
  if (qText) {
    rows = rows.filter(
      (i) =>
        i.invoice_no.toLowerCase().includes(qText) ||
        i.customer_name_snapshot.toLowerCase().includes(qText) ||
        i.customer_mobile_snapshot.includes(qText) ||
        (i.items || []).some(
          (it) =>
            it.item_name.toLowerCase().includes(qText) ||
            (it.item_order_no || '').toLowerCase().includes(qText),
        ),
    );
  } else {
    await cacheSet(cacheKey, rows);
  }
  return rows;
}

export async function getInvoiceDetail(invoiceId: number): Promise<Invoice | null> {
  if (isPreview()) {
    const db = loadPreviewDB();
    const inv = db.invoices.find((i) => i.id === invoiceId);
    if (!inv) return null;
    return {
      ...inv,
      items: db.items.filter((it) => it.invoice_id === inv.id),
      payments: db.payments.filter((p) => p.invoice_id === inv.id),
    };
  }
  const sb = getSupabaseClient();
  if (!sb) return null;
  const { data, error } = await sb
    .from('invoices')
    .select('*, items:invoice_items(*), payments(*)')
    .eq('id', invoiceId)
    .single();
  if (error) throw new Error(error.message);
  return data as Invoice;
}

export async function findInvoiceByOrderNo(orderNo: string): Promise<number | null> {
  const clean = orderNo.replace(/^DC1:/i, '').replace(/^GB1:ORDER:/i, '').trim().toLowerCase();
  if (!clean) return null;
  if (isPreview()) {
    const db = loadPreviewDB();
    const hitItem = db.items.find((i) => (i.item_order_no || '').toLowerCase() === clean);
    if (hitItem) return hitItem.invoice_id;
    const hitInv = db.invoices.find((i) => i.invoice_no.toLowerCase() === clean);
    return hitInv ? hitInv.id : null;
  }
  const sb = getSupabaseClient();
  if (!sb) return null;
  const { data: itemHit } = await sb
    .from('invoice_items')
    .select('invoice_id')
    .ilike('item_order_no', clean)
    .limit(1)
    .maybeSingle();
  if (itemHit?.invoice_id) return itemHit.invoice_id as number;
  const { data: invHit } = await sb
    .from('invoices')
    .select('id')
    .ilike('invoice_no', clean)
    .limit(1)
    .maybeSingle();
  return (invHit?.id as number) || null;
}

// ---------------------------------------------------------------------------
// Payments & Work Status Updates
// ---------------------------------------------------------------------------
export async function recordPayment(input: {
  invoice_id: number;
  amount: number;
  payment_mode: PaymentMode;
  payment_type: PaymentType;
  reference_no?: string;
  notes?: string;
}): Promise<Invoice> {
  const org = requireOrg();
  const clientRequestId = makeUuid();

  if (input.payment_type === 'refund') {
    requireAdmin('issue payment refunds');
  }
  const amtErr = validateMoney(Number(input.amount), { min: 0.01, label: 'Payment amount' });
  if (amtErr) throw new Error(amtErr);

  if (isPreview()) {
    const db = loadPreviewDB();
    const inv = db.invoices.find((i) => i.id === input.invoice_id);
    if (!inv) throw new Error('Invoice not found');
    if (inv.status === 'cancelled' && input.payment_type !== 'refund') {
      throw new Error('Cannot collect payments on a cancelled invoice.');
    }
    const cleanAmt = Number(Number(input.amount).toFixed(2));
    if (input.payment_type !== 'refund' && cleanAmt > inv.balance_due + 0.01) {
      throw new Error(
        `Amount exceeds remaining balance due (${formatMoney(inv.balance_due, org.currency_symbol)}).`,
      );
    }
    if (input.payment_type === 'refund' && cleanAmt > inv.paid_amount + 0.01) {
      throw new Error(
        `Refund cannot exceed total paid amount (${formatMoney(inv.paid_amount, org.currency_symbol)}).`,
      );
    }
    const signedAmt = input.payment_type === 'refund' ? -Math.abs(cleanAmt) : Math.abs(cleanAmt);
    db.payments.unshift({
      id: ++db.nextId,
      org_id: inv.org_id,
      invoice_id: inv.id,
      customer_id: inv.customer_id,
      amount: signedAmt,
      payment_mode: input.payment_mode,
      payment_type: input.payment_type,
      reference_no: input.reference_no || '',
      notes: input.notes || '',
      received_by: useAppStore.getState().profile?.id || null,
      received_at: new Date().toISOString(),
    });
    const sumPaid = db.payments
      .filter((p) => p.invoice_id === inv.id)
      .reduce((s, p) => s + p.amount, 0);
    inv.paid_amount = Math.max(0, Number(sumPaid.toFixed(2)));
    inv.balance_due = Math.max(0, Number((inv.total_amount - inv.paid_amount).toFixed(2)));
    inv.payment_status =
      inv.paid_amount >= inv.total_amount ? 'paid' : inv.paid_amount > 0 ? 'partial' : 'unpaid';
    const openWork = db.items.filter(
      (it) => it.invoice_id === inv.id && !['delivered', 'completed', 'cancelled'].includes(it.work_status),
    ).length;
    if (inv.status !== 'cancelled') {
      inv.status = inv.payment_status === 'paid' && openWork === 0 ? 'completed' : 'active';
    }
    savePreviewDB(db);
    return (await getInvoiceDetail(inv.id))!;
  }

  const sb = getSupabaseClient();
  if (!sb) throw new Error('Not connected to Supabase');
  const signedAmt = input.payment_type === 'refund' ? -Math.abs(input.amount) : Math.abs(input.amount);
  const rpcPayload = { ...input, amount: signedAmt, client_request_id: clientRequestId };
  if (!navigator.onLine) {
    await enqueueMutation({
      clientRequestId,
      rpcName: 'record_payment_atomic',
      payload: rpcPayload as unknown as Record<string, unknown>,
    });
    await useAppStore.getState().refreshSyncQueue();
    throw new Error('Offline: payment queued and will sync automatically when connected.');
  }
  const { error } = await sb.rpc('record_payment_atomic', { p_payload: rpcPayload });
  if (error) throw new Error(error.message);
  return (await getInvoiceDetail(input.invoice_id))!;
}

export async function updateItemWorkStatus(
  itemId: number,
  status: WorkStatus,
  note = '',
): Promise<Invoice> {
  if (status === 'cancelled') {
    requireAdmin('cancel order items');
  }
  if (isPreview()) {
    const db = loadPreviewDB();
    const item = db.items.find((i) => i.id === itemId);
    if (!item) throw new Error('Item not found');
    const inv = db.invoices.find((i) => i.id === item.invoice_id);
    if (inv?.status === 'cancelled') {
      throw new Error('Cannot update work status on a cancelled invoice.');
    }
    item.work_status = status;
    if (status === 'delivered' || status === 'completed') {
      item.delivered_at = item.delivered_at || new Date().toISOString();
    }
    if (inv) {
      const openWork = db.items.filter(
        (it) => it.invoice_id === inv.id && !['delivered', 'completed', 'cancelled'].includes(it.work_status),
      ).length;
      inv.status = inv.payment_status === 'paid' && openWork === 0 ? 'completed' : 'active';
    }
    savePreviewDB(db);
    return (await getInvoiceDetail(item.invoice_id))!;
  }

  const sb = getSupabaseClient();
  if (!sb) throw new Error('Not connected to Supabase');
  if (!navigator.onLine) {
    await enqueueMutation({
      clientRequestId: makeUuid(),
      rpcName: 'update_item_work_status',
      payload: { p_item_id: itemId, p_status: status, p_note: note },
    });
    await useAppStore.getState().refreshSyncQueue();
    throw new Error('Offline: status change queued and will sync when connected.');
  }
  const { data, error } = await sb.rpc('update_item_work_status', {
    p_item_id: itemId,
    p_status: status,
    p_note: note,
  });
  if (error) throw new Error(error.message);
  const invId = (data?.invoice?.id as number) || (data?.item?.invoice_id as number);
  return (await getInvoiceDetail(invId))!;
}

export async function cancelInvoice(invoiceId: number): Promise<Invoice> {
  requireAdmin('cancel an invoice');
  if (isPreview()) {
    const db = loadPreviewDB();
    const inv = db.invoices.find((i) => i.id === invoiceId);
    if (!inv) throw new Error('Invoice not found');
    if (inv.status === 'cancelled') return (await getInvoiceDetail(invoiceId))!;

    inv.status = 'cancelled';
    const invItems = db.items.filter((it) => it.invoice_id === invoiceId);
    invItems.forEach((it) => {
      if (it.work_status !== 'cancelled') {
        if (it.catalog_item_id) {
          const cat = db.catalog.find((c) => c.id === it.catalog_item_id);
          if (cat && cat.track_stock) {
            cat.stock_qty = Number((cat.stock_qty + it.quantity).toFixed(2));
          }
        }
        it.work_status = 'cancelled';
      }
    });
    savePreviewDB(db);
    return (await getInvoiceDetail(invoiceId))!;
  }

  const sb = getSupabaseClient();
  if (!sb) throw new Error('Not connected to Supabase');
  const { error: invErr } = await sb.from('invoices').update({ status: 'cancelled' }).eq('id', invoiceId);
  if (invErr) throw new Error(invErr.message);
  await sb.from('invoice_items').update({ work_status: 'cancelled' }).eq('invoice_id', invoiceId);
  return (await getInvoiceDetail(invoiceId))!;
}

export async function updateItemAddonsAndCharges(
  item: InvoiceItem,
  addons: Record<string, AddonSelection>,
  customCharges: CustomCharge[],
  unitPrice: number,
): Promise<Invoice> {
  const org = requireOrg();
  const rateErr = validateMoney(Number(unitPrice), { min: 0, label: 'Base rate' });
  if (rateErr) throw new Error(rateErr);
  for (const [, a] of Object.entries(addons)) {
    if (a.needed) {
      const aErr = validateMoney(Number(a.charge), { min: 0, label: `${a.label || 'Add-on'} charge` });
      if (aErr) throw new Error(aErr);
    }
  }
  for (const c of customCharges) {
    const cErr = validateMoney(Number(c.charge), { min: 0, label: `${c.label || 'Custom'} charge` });
    if (cErr) throw new Error(cErr);
  }

  const addonUnit = Object.values(addons).reduce((s, a) => s + (a.needed ? Math.max(0, Number(a.charge) || 0) : 0), 0);
  const customUnit = customCharges.reduce((s, c) => s + Math.max(0, Number(c.charge) || 0), 0);
  const base = Math.max(0, (unitPrice + addonUnit + customUnit) * item.quantity - item.discount_amount);
  const taxAmt = org.gst_config.enabled ? Math.round(base * item.tax_rate) / 100 : 0;
  const lineTotal = Number((base + taxAmt).toFixed(2));

  if (isPreview()) {
    const db = loadPreviewDB();
    const target = db.items.find((i) => i.id === item.id);
    if (!target) throw new Error('Item not found');
    const parentInv = db.invoices.find((i) => i.id === item.invoice_id);
    if (parentInv?.status === 'cancelled') {
      throw new Error('Cannot edit charges on a cancelled invoice.');
    }
    target.addons = addons;
    target.custom_charges = customCharges;
    target.unit_price = unitPrice;
    target.tax_amount = taxAmt;
    target.line_total = lineTotal;

    const inv = db.invoices.find((i) => i.id === item.invoice_id);
    if (inv) {
      const invItems = db.items.filter((i) => i.invoice_id === inv.id);
      inv.subtotal = Number(invItems.reduce((s, x) => s + (x.line_total - x.tax_amount), 0).toFixed(2));
      inv.tax_amount = Number(invItems.reduce((s, x) => s + x.tax_amount, 0).toFixed(2));
      inv.cgst_amount = Number((inv.tax_amount / 2).toFixed(2));
      inv.sgst_amount = Number((inv.tax_amount - inv.cgst_amount).toFixed(2));
      inv.total_amount = Number(Math.max(0, inv.subtotal - inv.discount_amount + inv.tax_amount).toFixed(2));
      inv.balance_due = Number(Math.max(0, inv.total_amount - inv.paid_amount).toFixed(2));
      inv.payment_status = inv.paid_amount >= inv.total_amount ? 'paid' : inv.paid_amount > 0 ? 'partial' : 'unpaid';
    }
    savePreviewDB(db);
    return (await getInvoiceDetail(item.invoice_id))!;
  }

  const sb = getSupabaseClient();
  if (!sb) throw new Error('Not connected to Supabase');
  const { error: itemErr } = await sb
    .from('invoice_items')
    .update({
      addons,
      custom_charges: customCharges,
      unit_price: unitPrice,
      tax_amount: taxAmt,
      line_total: lineTotal,
    })
    .eq('id', item.id);
  if (itemErr) throw new Error(itemErr.message);

  // Recalculate parent invoice totals cleanly
  const refreshed = await getInvoiceDetail(item.invoice_id);
  if (refreshed && refreshed.items) {
    const subtotal = Number(refreshed.items.reduce((s, x) => s + (Number(x.line_total) - Number(x.tax_amount)), 0).toFixed(2));
    const taxAmount = Number(refreshed.items.reduce((s, x) => s + Number(x.tax_amount), 0).toFixed(2));
    const totalAmount = Number(Math.max(0, subtotal - Number(refreshed.discount_amount) + taxAmount).toFixed(2));
    const paid = Number(refreshed.paid_amount);
    const payStatus = paid >= totalAmount ? 'paid' : paid > 0 ? 'partial' : 'unpaid';
    await sb
      .from('invoices')
      .update({
        subtotal,
        tax_amount: taxAmount,
        cgst_amount: Number((taxAmount / 2).toFixed(2)),
        sgst_amount: Number((taxAmount - Number((taxAmount / 2).toFixed(2))).toFixed(2)),
        total_amount: totalAmount,
        payment_status: payStatus,
      })
      .eq('id', item.invoice_id);
  }
  return (await getInvoiceDetail(item.invoice_id))!;
}

// ---------------------------------------------------------------------------
// Admin Analytics, Day-End Cash Book, Staff & Backup
// ---------------------------------------------------------------------------
export async function getOrgAnalytics(fromDate: string, toDate: string): Promise<OrgAnalytics> {
  requireAdmin('view analytics and financial reports');
  const rangeErr = validateDateRange(fromDate, toDate);
  if (rangeErr) throw new Error(rangeErr);
  if (isPreview()) {
    const db = loadPreviewDB();
    const today = new Date().toISOString().slice(0, 10);
    const invInRange = db.invoices.filter(
      (i) => i.status !== 'cancelled' && i.invoice_date >= fromDate && i.invoice_date <= toDate,
    );
    const payInRange = db.payments.filter((p) => {
      const d = p.received_at.slice(0, 10);
      return d >= fromDate && d <= toDate;
    });
    const byMode: Record<string, number> = {};
    payInRange.forEach((p) => {
      byMode[p.payment_mode] = Number(((byMode[p.payment_mode] || 0) + p.amount).toFixed(2));
    });
    const itemMap = new Map<string, { item_name: string; total_qty: number; total_revenue: number }>();
    invInRange.forEach((inv) => {
      db.items
        .filter((it) => it.invoice_id === inv.id)
        .forEach((it) => {
          const cur = itemMap.get(it.item_name) || { item_name: it.item_name, total_qty: 0, total_revenue: 0 };
          cur.total_qty += it.quantity;
          cur.total_revenue += it.line_total;
          itemMap.set(it.item_name, cur);
        });
    });

    return {
      total_billed: Number(invInRange.reduce((s, i) => s + i.total_amount, 0).toFixed(2)),
      total_collected: Number(payInRange.reduce((s, p) => s + p.amount, 0).toFixed(2)),
      total_pending_due: Number(
        db.invoices
          .filter((i) => i.status !== 'cancelled' && i.payment_status !== 'paid')
          .reduce((s, i) => s + i.balance_due, 0)
          .toFixed(2),
      ),
      collections_by_mode: byMode,
      active_jobs: db.items.filter((i) => ['accepted', 'cutting', 'stitching', 'ready'].includes(i.work_status)).length,
      overdue_jobs: db.items.filter(
        (i) => ['accepted', 'cutting', 'stitching', 'ready'].includes(i.work_status) && Boolean(i.due_date && i.due_date < today),
      ).length,
      delivered_in_range: db.items.filter((i) => {
        if (!['delivered', 'completed'].includes(i.work_status)) return false;
        const d = (i.delivered_at || '').slice(0, 10);
        return d >= fromDate && d <= toDate;
      }).length,
      low_stock_count: db.catalog.filter((c) => c.is_active && c.track_stock && c.stock_qty <= c.low_stock_alert).length,
      top_items: Array.from(itemMap.values())
        .sort((a, b) => b.total_revenue - a.total_revenue)
        .slice(0, 8),
    };
  }

  const sb = getSupabaseClient();
  if (!sb) throw new Error('Not connected to Supabase');
  const { data, error } = await sb.rpc('get_org_analytics', { p_from: fromDate, p_to: toDate });
  if (error) throw new Error(error.message);
  return data as OrgAnalytics;
}

export async function getDayCashbook(date: string): Promise<DayCashbook> {
  requireAdmin('view the day-end cash book');
  if (isPreview()) {
    const db = loadPreviewDB();
    const staffName = useAppStore.getState().profile?.full_name || 'Owner';
    const hits = db.payments.filter((p) => p.received_at.slice(0, 10) === date);
    const totals: Record<string, number> = {};
    const entries = hits.map((p) => {
      totals[p.payment_mode] = Number(((totals[p.payment_mode] || 0) + p.amount).toFixed(2));
      const inv = db.invoices.find((i) => i.id === p.invoice_id);
      return {
        id: p.id,
        received_at: p.received_at,
        invoice_no: inv?.invoice_no || `#${p.invoice_id}`,
        customer_name: inv?.customer_name_snapshot || 'Walk-in',
        payment_mode: p.payment_mode,
        payment_type: p.payment_type,
        amount: p.amount,
        reference_no: p.reference_no,
        received_by_name: staffName,
      };
    });
    return { date, entries, totals_by_mode: totals };
  }
  const sb = getSupabaseClient();
  if (!sb) throw new Error('Not connected to Supabase');
  const { data, error } = await sb.rpc('get_day_cashbook', { p_date: date });
  if (error) throw new Error(error.message);
  return data as DayCashbook;
}

export async function listOrgStaff(): Promise<UserProfile[]> {
  requireAdmin('view shop team accounts');
  if (isPreview()) {
    const org = requireOrg();
    return loadLocalUsers().filter((u) => u.org_id === org.id);
  }
  const sb = getSupabaseClient();
  if (!sb) return [];
  const { data, error } = await sb.from('profiles').select('*').order('created_at', { ascending: true });
  if (error) throw new Error(error.message);
  return (data || []) as UserProfile[];
}

export async function invokeManageStaff(body: Record<string, unknown>): Promise<unknown> {
  requireAdmin('create or modify user accounts');
  if (isPreview()) {
    const org = requireOrg();
    const currentUser = useAppStore.getState().profile;
    const users = loadLocalUsers();
    const action = String(body.action || '');

    if (action === 'create') {
      const fullName = String(body.full_name || '').trim();
      const email = String(body.email || '').trim().toLowerCase();
      const password = String(body.password || '');
      const role = body.role === 'admin' ? 'admin' : 'staff';

      const nameErr = validatePersonName(fullName, 'Full name');
      if (nameErr) throw new Error(nameErr);
      const emailErr = validateEmail(email, true);
      if (emailErr) throw new Error(emailErr);
      const passErr = validatePassword(password);
      if (passErr) throw new Error(passErr);

      if (users.some((u) => u.email.toLowerCase() === email)) {
        throw new Error('A user with this email already exists.');
      }
      const created: LocalAccount = {
        id: `local-user-${Date.now()}`,
        org_id: org.id,
        full_name: fullName,
        username: email.split('@')[0],
        email,
        password,
        role,
        is_active: true,
        created_at: new Date().toISOString(),
      };
      saveLocalUsers([...users, created]);
      return { ok: true, profile: created };
    }

    if (action === 'toggle_active') {
      const targetId = String(body.user_id || '');
      const isActive = Boolean(body.is_active);
      if (targetId === currentUser?.id) {
        throw new Error('You cannot disable your own active account.');
      }
      const target = users.find((u) => u.id === targetId && u.org_id === org.id);
      if (!target) throw new Error('User not found.');
      if (!isActive && (target.role === 'admin' || target.role === 'super_admin')) {
        const activeAdmins = users.filter(
          (u) => u.org_id === org.id && u.is_active && (u.role === 'admin' || u.role === 'super_admin'),
        );
        if (activeAdmins.length <= 1) {
          throw new Error('Cannot disable the last active Admin account.');
        }
      }
      const updated = users.map((u) => (u.id === targetId ? { ...u, is_active: isActive } : u));
      saveLocalUsers(updated);
      return { ok: true };
    }

    if (action === 'reset_password') {
      const targetId = String(body.user_id || '');
      const newPassword = String(body.new_password || '');
      const passErr = validatePassword(newPassword);
      if (passErr) throw new Error(passErr);
      const updated = users.map((u) => (u.id === targetId ? { ...u, password: newPassword } : u));
      saveLocalUsers(updated);
      return { ok: true };
    }

    throw new Error('Unsupported action');
  }

  const sb = getSupabaseClient();
  if (!sb) throw new Error('Not connected to Supabase');
  const { data, error } = await sb.functions.invoke('manage-staff', { body });
  if (error) throw new Error(error.message);
  if (data?.error) throw new Error(String(data.error));
  return data;
}

export async function flushOfflineQueue(): Promise<{ synced: number; failed: number }> {
  const sb = getSupabaseClient();
  if (!sb || isPreview() || !navigator.onLine) {
    return { synced: 0, failed: await getPendingQueueCount() };
  }
  const items = await offlineDb.queue.orderBy('id').toArray();
  let synced = 0;
  let failed = 0;
  for (const m of items) {
    try {
      const args = m.rpcName === 'update_item_work_status' ? m.payload : { p_payload: m.payload };
      const { error } = await sb.rpc(m.rpcName, args);
      if (error) throw new Error(error.message);
      if (m.id !== undefined) await offlineDb.queue.delete(m.id);
      synced++;
    } catch (err) {
      failed++;
      if (m.id !== undefined) {
        await offlineDb.queue.update(m.id, {
          lastError: err instanceof Error ? err.message : 'Sync failed',
        });
      }
    }
  }
  await useAppStore.getState().refreshSyncQueue();
  return { synced, failed };
}

export async function buildFullBackupJson(): Promise<string> {
  const org = requireOrg();
  const [catalog, customers, invoices] = await Promise.all([
    listCatalogItems(true),
    listCustomers(''),
    listInvoices({ scope: 'all', limit: 2000 }),
  ]);
  return JSON.stringify(
    {
      format: 'glyphbill-backup-v1',
      exportedAt: new Date().toISOString(),
      organization: org,
      catalog,
      customers,
      invoices,
    },
    null,
    2,
  );
}
