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
