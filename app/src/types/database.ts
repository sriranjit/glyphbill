export type UserRole = 'super_admin' | 'admin' | 'staff';
export type BusinessPresetId = 'tailoring' | 'retail' | 'hybrid' | 'service';
export type ItemType = 'tailoring_garment' | 'retail_product' | 'service';
export type WorkStatus =
  | 'accepted'
  | 'cutting'
  | 'stitching'
  | 'ready'
  | 'delivered'
  | 'completed'
  | 'cancelled';
export type PaymentMode = 'cash' | 'upi' | 'card' | 'bank';
export type PaymentType = 'advance' | 'partial' | 'final' | 'refund';

export interface EnabledModules {
  tailoring: boolean;
  inventory: boolean;
  gst: boolean;
  thermal_print: boolean;
  job_slip: boolean;
}

export interface NumberingConfig {
  mode: 'per_item' | 'global';
  invoice_prefix: string;
  next_invoice_seq: number;
  order_prefix: string;
  next_order_seq: number;
  customer_prefix: string;
  next_customer_seq: number;
}

export interface GstConfig {
  enabled: boolean;
  default_rate: number;
  inclusive: boolean;
}

export interface AddonTemplate {
  key: string;
  label: string;
  default_price: number;
  active: boolean;
}

export interface MeasurementFieldDef {
  key: string;
  code: string;
  label: string;
  unit: string;
  active: boolean;
}

export interface StaffPermissions {
  can_view_history: boolean;
  max_discount_pct: number;
}

export interface Organization {
  id: string;
  slug: string;
  name: string;
  tagline: string;
  owner_name: string;
  address: string;
  phone: string;
  email: string;
  upi_id: string;
  upi_name: string;
  gstin: string;
  currency_symbol: string;
  currency_code: string;
  brand_color: string;
  logo_url: string;
  signature_url: string;
  invoice_footer: string;
  business_preset: BusinessPresetId;
  enabled_modules: EnabledModules;
  numbering_config: NumberingConfig;
  gst_config: GstConfig;
  addon_catalog: AddonTemplate[];
  measurement_catalog: MeasurementFieldDef[];
  workflow_stages: WorkStatus[];
  staff_permissions: StaffPermissions;
  is_active: boolean;
  created_at?: string;
}

export interface UserProfile {
  id: string;
  org_id: string;
  full_name: string;
  username: string | null;
  role: UserRole;
  is_active: boolean;
  created_at?: string;
}

export interface SeedCatalogItem {
  name: string;
  sku?: string;
  category: string;
  item_type: ItemType;
  code_prefix: string;
  next_seq: number;
  unit_price: number;
  tax_rate: number;
  track_stock: boolean;
  stock_qty: number;
  measurement_keys: string[];
}

export interface CatalogItem {
  id: number;
  org_id: string;
  name: string;
  sku: string;
  category: string;
  item_type: ItemType;
  code_prefix: string;
  next_seq: number;
  unit_price: number;
  cost_price: number | null;
  tax_rate: number;
  track_stock: boolean;
  stock_qty: number;
  low_stock_alert: number;
  measurement_keys: string[];
  is_active: boolean;
  sort_order: number;
}

export interface Customer {
  id: number;
  org_id: string;
  customer_code: string;
  name: string;
  mobile: string;
  gender: string;
  age: number | null;
  address: string;
  email: string;
  gstin: string;
  notes: string;
  created_at: string;
}

export interface MeasurementProfile {
  id: number;
  org_id: string;
  customer_id: number;
  profile_name: string;
  relation: string;
  measurements: Record<string, string>;
  is_default: boolean;
  updated_at: string;
}

export interface AddonSelection {
  needed: boolean;
  charge: number;
  label?: string;
}

export interface CustomCharge {
  label: string;
  charge: number;
}

export interface InvoiceItem {
  id: number;
  org_id: string;
  invoice_id: number;
  item_order_no: string | null;
  catalog_item_id: number | null;
  item_name: string;
  item_type: ItemType;
  quantity: number;
  unit_price: number;
  addons: Record<string, AddonSelection>;
  custom_charges: CustomCharge[];
  discount_amount: number;
  tax_rate: number;
  tax_amount: number;
  line_total: number;
  due_date: string | null;
  delivered_at: string | null;
  work_status: WorkStatus;
  is_urgent: boolean;
  measurement_profile_id: number | null;
  measurements: Record<string, string>;
  style_notes: string;
  created_at?: string;
}

export interface Payment {
  id: number;
  org_id: string;
  invoice_id: number;
  customer_id: number | null;
  amount: number;
  payment_mode: PaymentMode;
  payment_type: PaymentType;
  reference_no: string;
  notes: string;
  received_by: string | null;
  received_at: string;
}

export interface Invoice {
  id: number;
  org_id: string;
  invoice_no: string;
  client_request_id?: string | null;
  customer_id: number | null;
  customer_name_snapshot: string;
  customer_mobile_snapshot: string;
  invoice_type: 'pos_sale' | 'custom_order' | 'hybrid';
  invoice_date: string;
  due_date: string | null;
  subtotal: number;
  discount_amount: number;
  tax_amount: number;
  cgst_amount: number;
  sgst_amount: number;
  total_amount: number;
  paid_amount: number;
  balance_due: number;
  payment_status: 'unpaid' | 'partial' | 'paid';
  status: 'active' | 'completed' | 'cancelled';
  notes: string;
  created_at: string;
  updated_at?: string;
  items?: InvoiceItem[];
  payments?: Payment[];
}

export interface OrgAnalytics {
  total_billed: number;
  total_collected: number;
  total_pending_due: number;
  collections_by_mode: Record<string, number>;
  active_jobs: number;
  overdue_jobs: number;
  delivered_in_range: number;
  low_stock_count: number;
  top_items: Array<{ item_name: string; total_qty: number; total_revenue: number }>;
}

export interface DayCashbookEntry {
  id: number;
  received_at: string;
  invoice_no: string;
  customer_name: string;
  payment_mode: PaymentMode;
  payment_type: PaymentType;
  amount: number;
  reference_no: string;
  received_by_name: string;
}

export interface DayCashbook {
  date: string;
  entries: DayCashbookEntry[];
  totals_by_mode: Record<string, number>;
}
