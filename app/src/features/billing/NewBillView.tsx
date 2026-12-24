import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Flame,
  Plus,
  Ruler,
  Save,
  Search,
  Trash2,
  UserPlus,
} from 'lucide-react';
import {
  createBill,
  listCatalogItems,
  listCustomers,
  listMeasurementProfiles,
  type CreateBillItemInput,
} from '../../core/dataService';
import { formatMoney } from '../../core/numberToWords';
import { DEFAULT_TAILORING_ADDONS, DEFAULT_TAILORING_MEASUREMENTS } from '../../core/presets';
import { useAppStore } from '../../core/store';
import {
  blockInvalidNumberKeys,
  sanitizeDigits,
  validateDueDate,
  validateMeasurementValue,
  validateMobile,
  validateMoney,
  validatePercent,
  validatePersonName,
  validateQuantity,
} from '../../core/validation';
import type {
  AddonSelection,
  CatalogItem,
  Customer,
  MeasurementProfile,
  PaymentMode,
} from '../../types/database';

interface DraftLine extends CreateBillItemInput {
  draftId: string;
  showAllMeasurements: boolean;
  templateKeys: string[];
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function defaultDueIso(daysAhead = 5): string {
  const d = new Date();
  d.setDate(d.getDate() + daysAhead);
  return d.toISOString().slice(0, 10);
}

export function NewBillView() {
  const org = useAppStore((s) => s.organization);
  const profile = useAppStore((s) => s.profile);
  const openInvoiceDetail = useAppStore((s) => s.openInvoiceDetail);
  const isAdmin = profile?.role === 'admin' || profile?.role === 'super_admin';

  const [catalog, setCatalog] = useState<CatalogItem[]>([]);
  const [customerQuery, setCustomerQuery] = useState('');
  const [customerHits, setCustomerHits] = useState<Customer[]>([]);
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [customerMode, setCustomerMode] = useState<'existing' | 'new' | 'walkin'>('existing');
  const [newCustomer, setNewCustomer] = useState({ name: '', mobile: '', address: '', gender: 'Female' });

  const [profiles, setProfiles] = useState<MeasurementProfile[]>([]);
  const [selectedProfileId, setSelectedProfileId] = useState<number | null>(null);
  const [saveAsDefaultProfile, setSaveAsDefaultProfile] = useState(true);

  const [invoiceDate, setInvoiceDate] = useState(todayIso());
  const [defaultDueDate, setDefaultDueDate] = useState(defaultDueIso(5));
  const [lines, setLines] = useState<DraftLine[]>([]);
  const [billDiscount, setBillDiscount] = useState(0);
  const [notes, setNotes] = useState('');

  const [payAmount, setPayAmount] = useState<string>('');
  const [payMode, setPayMode] = useState<PaymentMode>('cash');
  const [payRef, setPayRef] = useState('');

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void listCatalogItems(false).then(setCatalog).catch(() => setCatalog([]));
  }, []);

  useEffect(() => {
    if (customerMode !== 'existing') return;
    const t = setTimeout(() => {
      void listCustomers(customerQuery).then(setCustomerHits).catch(() => setCustomerHits([]));
    }, 160);
    return () => clearTimeout(t);
  }, [customerQuery, customerMode]);

  useEffect(() => {
    if (!selectedCustomer || !org?.enabled_modules.tailoring) {
      setProfiles([]);
      setSelectedProfileId(null);
      return;
    }
    void listMeasurementProfiles(selectedCustomer.id).then((list) => {
      setProfiles(list);
      const def = list.find((p) => p.is_default) || list[0];
      setSelectedProfileId(def ? def.id : null);
    });
  }, [selectedCustomer, org?.enabled_modules.tailoring]);

  const addonDefs = useMemo(() => {
    if (!org) return [];
    if (org.addon_catalog.length > 0) return org.addon_catalog.filter((a) => a.active);
    return org.enabled_modules.tailoring ? DEFAULT_TAILORING_ADDONS : [];
  }, [org]);

  const measurementDefs = useMemo(() => {
    if (!org) return [];
    if (org.measurement_catalog.length > 0) return org.measurement_catalog.filter((m) => m.active);
    return org.enabled_modules.tailoring ? DEFAULT_TAILORING_MEASUREMENTS : [];
  }, [org]);

  const activeProfile = profiles.find((p) => p.id === selectedProfileId) || null;

  const clearFieldErr = (key: string) => {
    if (fieldErrors[key]) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
  };

  const addLineFromCatalog = (cat?: CatalogItem) => {
    if (!org) return;
    const defaultAddons: Record<string, AddonSelection> = {};
    addonDefs.forEach((a) => {
      defaultAddons[a.key] = { needed: false, charge: a.default_price, label: a.label };
    });
    const itemType = cat?.item_type || (org.enabled_modules.tailoring ? 'tailoring_garment' : 'retail_product');
    const newLine: DraftLine = {
      draftId: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      catalog_item_id: cat?.id || null,
      item_name: cat?.name || '',
      item_type: itemType,
      quantity: 1,
      unit_price: cat?.unit_price || 0,
      addons: defaultAddons,
      custom_charges: [],
      discount_amount: 0,
      tax_rate: org.gst_config.enabled ? cat?.tax_rate ?? org.gst_config.default_rate : 0,
      due_date: itemType === 'retail_product' ? null : defaultDueDate,
      is_urgent: false,
      measurement_profile_id: activeProfile?.id || null,
      measurements: activeProfile ? { ...activeProfile.measurements } : {},
      style_notes: '',
      showAllMeasurements: false,
      templateKeys: cat?.measurement_keys || [],
    };
    setLines((prev) => [...prev, newLine]);
    setError(null);
  };

  const updateLine = (draftId: string, updater: (l: DraftLine) => DraftLine) => {
    setLines((prev) => prev.map((l) => (l.draftId === draftId ? updater(l) : l)));
  };

  const removeLine = (draftId: string) => {
    setLines((prev) => prev.filter((l) => l.draftId !== draftId));
  };

  const computeLine = (l: DraftLine) => {
    const addonUnit = Object.values(l.addons).reduce(
      (s, a) => s + (a.needed ? Math.max(0, Number(a.charge) || 0) : 0),
      0,
    );
    const customUnit = l.custom_charges.reduce((s, c) => s + Math.max(0, Number(c.charge) || 0), 0);
    const base = Math.max(0, (l.unit_price + addonUnit + customUnit) * l.quantity - l.discount_amount);
    const tax = org?.gst_config.enabled ? Math.round(base * l.tax_rate) / 100 : 0;
    return { base, tax, total: base + tax };
  };

  const totals = useMemo(() => {
    let subtotal = 0;
    let tax = 0;
    lines.forEach((l) => {
      const c = computeLine(l);
      subtotal += c.base;
      tax += c.tax;
    });
    const safeDisc = Math.max(0, billDiscount);
    const grand = Number(Math.max(0, subtotal - Math.min(subtotal, safeDisc) + tax).toFixed(2));
    const rawPaid = payAmount.trim() === '' ? 0 : parseFloat(payAmount);
    const paidValid = Number.isFinite(rawPaid) ? rawPaid : 0;
    const balance = Number(Math.max(0, grand - Math.min(grand, Math.max(0, paidValid))).toFixed(2));
    return { subtotal: Number(subtotal.toFixed(2)), tax: Number(tax.toFixed(2)), grand, rawPaid: paidValid, balance };
  }, [lines, billDiscount, payAmount, org?.gst_config.enabled]);

  if (!org) return null;

  const hasCustomItems = lines.some((l) => l.item_type !== 'retail_product');
  const maxStaffPct = org.staff_permissions?.max_discount_pct ?? 10;
  const maxStaffDiscAmt = Number(((totals.subtotal * maxStaffPct) / 100).toFixed(2));
  const discountOverSubtotal = billDiscount > totals.subtotal + 0.001;
  const discountOverStaffCap = !isAdmin && totals.subtotal > 0 && billDiscount > maxStaffDiscAmt + 0.01;
  const paymentOverGrand = payAmount.trim() !== '' && totals.rawPaid > totals.grand + 0.01;

  const validateAll = (): Record<string, string> => {
    const errs: Record<string, string> = {};

    if (lines.length === 0) {
      errs._form = 'Add at least one item or garment to create a bill.';
    }

    if (customerMode === 'new') {
      const nErr = validatePersonName(newCustomer.name, 'Customer name');
      if (nErr) errs.new_name = nErr;
      const mErr = validateMobile(newCustomer.mobile, org.enabled_modules.tailoring && hasCustomItems);
      if (mErr) errs.new_mobile = mErr;
    } else if (customerMode === 'existing' && !selectedCustomer && org.enabled_modules.tailoring) {
      errs.customer = 'Select an existing customer, add a new customer, or switch to Walk-in.';
    }

    if (org.enabled_modules.tailoring && hasCustomItems) {
      const defDueErr = validateDueDate(defaultDueDate, invoiceDate);
      if (defDueErr) errs.default_due = defDueErr;
    }

    // Aggregate stock demand across lines for tracked retail products
    const stockUsage = new Map<number, number>();
    lines.forEach((l) => {
      if (l.catalog_item_id) {
        stockUsage.set(l.catalog_item_id, (stockUsage.get(l.catalog_item_id) || 0) + (Number(l.quantity) || 0));
      }
    });

    lines.forEach((line) => {
      const p = `line_${line.draftId}`;
      if (!line.item_name.trim()) {
        errs[`${p}_name`] = 'Item name is required.';
      }
      const qErr = validateQuantity(line.quantity, line.item_type === 'tailoring_garment');
      if (qErr) {
        errs[`${p}_qty`] = qErr;
      } else if (line.catalog_item_id) {
        const cat = catalog.find((c) => c.id === line.catalog_item_id);
        if (cat && cat.track_stock) {
          const totalReq = stockUsage.get(cat.id) || 0;
          if (totalReq > cat.stock_qty) {
            errs[`${p}_qty`] = `Only ${cat.stock_qty} in stock (requested ${totalReq}).`;
          }
        }
      }
      const rErr = validateMoney(line.unit_price, { min: 0, label: 'Rate' });
      if (rErr) errs[`${p}_rate`] = rErr;

      if (org.gst_config.enabled) {
        const tErr = validatePercent(line.tax_rate, 28, 'GST');
        if (tErr) errs[`${p}_tax`] = tErr;
      }
      if (line.item_type !== 'retail_product') {
        const dErr = validateDueDate(line.due_date || defaultDueDate, invoiceDate);
        if (dErr) errs[`${p}_due`] = dErr;
      }
      for (const [mk, mv] of Object.entries(line.measurements)) {
        if (String(mv || '').trim()) {
          const mErr = validateMeasurementValue(String(mv));
          if (mErr) errs[`${p}_m_${mk}`] = mErr;
        }
      }
    });

    if (billDiscount < 0 || !Number.isFinite(billDiscount)) {
      errs.discount = 'Discount cannot be negative.';
    } else if (discountOverSubtotal) {
      errs.discount = `Discount cannot exceed subtotal (${formatMoney(totals.subtotal, org.currency_symbol)}).`;
    } else if (discountOverStaffCap) {
      errs.discount = `Staff discount limit is ${maxStaffPct}% (max ${formatMoney(maxStaffDiscAmt, org.currency_symbol)}).`;
    }

    if (payAmount.trim() !== '') {
      if (!Number.isFinite(totals.rawPaid) || totals.rawPaid < 0) {
        errs.payment = 'Payment must be a valid non-negative amount.';
      } else if (paymentOverGrand) {
        errs.payment = `Payment cannot exceed grand total (${formatMoney(totals.grand, org.currency_symbol)}).`;
      }
    }

    return errs;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const errs = validateAll();
    if (Object.keys(errs).length > 0) {
      setFieldErrors(errs);
      setError(errs._form || 'Please fix the highlighted fields before saving the bill.');
      return;
    }

    setFieldErrors({});
    setSubmitting(true);
    try {
      const firstTailorMeas = lines.find((l) => Object.values(l.measurements).some((v) => v.trim() !== ''))?.measurements;
      const res = await createBill({
        customer_id: customerMode === 'existing' ? selectedCustomer?.id || null : null,
        new_customer: customerMode === 'new' ? newCustomer : undefined,
        save_measurement_profile:
          Boolean(org.enabled_modules.tailoring && saveAsDefaultProfile && firstTailorMeas && customerMode === 'new'),
        measurement_profile: firstTailorMeas
          ? { profile_name: 'Self', relation: 'Self', measurements: firstTailorMeas }
          : undefined,
        invoice_date: invoiceDate,
        due_date: hasCustomItems ? defaultDueDate : null,
        discount_amount: billDiscount,
        notes,
        items: lines.map(({ draftId: _d, showAllMeasurements: _s, templateKeys: _t, ...rest }) => rest),
        initial_payment:
          totals.rawPaid > 0
            ? { amount: Number(totals.rawPaid.toFixed(2)), payment_mode: payMode, reference_no: payRef.trim() }
            : undefined,
      });

      if (res.queued) {
        setError('Offline: bill saved to sync queue and will upload automatically when back online.');
        setLines([]);
      } else {
        openInvoiceDetail(res.invoice.id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create bill');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">
            {org.enabled_modules.tailoring ? 'New Order & Bill' : 'New Bill / POS'}
          </h1>
          <p className="mt-0.5 text-xs" style={{ color: 'var(--fg-muted)' }}>
            Atomic invoice numbering, auto-filled measurements, stock validation, and instant balance calculation.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <label className="flex items-center gap-1.5">
            <span style={{ color: 'var(--fg-muted)' }}>Bill Date</span>
            <input
              type="date"
              value={invoiceDate}
              onChange={(e) => {
                const nextBillDate = e.target.value;
                setInvoiceDate(nextBillDate);
                if (defaultDueDate && nextBillDate && defaultDueDate < nextBillDate) {
                  setDefaultDueDate(nextBillDate);
                }
                clearFieldErr('default_due');
              }}
              className="gb-input py-1.5 text-xs tabular w-auto"
            />
          </label>
          {org.enabled_modules.tailoring && (
            <div>
              <label className="flex items-center gap-1.5">
                <span style={{ color: 'var(--fg-muted)' }}>Due Date</span>
                <input
                  type="date"
                  min={invoiceDate}
                  value={defaultDueDate}
                  onChange={(e) => {
                    setDefaultDueDate(e.target.value);
                    clearFieldErr('default_due');
                  }}
                  className={`gb-input py-1.5 text-xs tabular w-auto ${fieldErrors.default_due ? 'gb-input-error' : ''}`}
                />
              </label>
              {fieldErrors.default_due && <p className="gb-field-error text-right">{fieldErrors.default_due}</p>}
            </div>
          )}
        </div>
      </div>

      {error && (
        <div
          className="rounded-lg px-4 py-2.5 text-xs font-medium"
          style={{ backgroundColor: 'var(--danger-soft)', color: 'var(--danger)' }}
        >
          {error}
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-12">
        {/* Left Main Builder */}
        <div className="space-y-5 lg:col-span-8">
          {/* 1. Customer Selection */}
          <section className="gb-card p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold">Customer</h2>
              <div className="flex rounded-lg border p-0.5 text-xs" style={{ borderColor: 'var(--border)', backgroundColor: 'var(--bg-subtle)' }}>
                {(
                  [
                    ['existing', 'Existing'],
                    ['new', 'New Customer'],
                    ['walkin', 'Walk-in'],
                  ] as const
                ).map(([m, label]) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => {
                      setCustomerMode(m);
                      clearFieldErr('customer');
                    }}
                    className="rounded-md px-2.5 py-1 font-medium border-0 cursor-pointer transition-colors"
                    style={{
                      backgroundColor: customerMode === m ? 'var(--bg-surface)' : 'transparent',
                      color: customerMode === m ? 'var(--fg-primary)' : 'var(--fg-muted)',
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {fieldErrors.customer && <p className="gb-field-error">{fieldErrors.customer}</p>}

            {customerMode === 'existing' && (
              <div className="space-y-3">
                {selectedCustomer ? (
                  <div
                    className="flex flex-wrap items-center justify-between gap-3 rounded-lg border px-3.5 py-2.5"
                    style={{ borderColor: 'var(--accent)', backgroundColor: 'var(--accent-soft)' }}
                  >
                    <div>
                      <div className="text-sm font-semibold">{selectedCustomer.name}</div>
                      <div className="text-xs tabular" style={{ color: 'var(--fg-secondary)' }}>
                        {selectedCustomer.customer_code} {selectedCustomer.mobile ? `· ${selectedCustomer.mobile}` : ''}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedCustomer(null)}
                      className="gb-btn gb-btn-secondary py-1 px-2.5 text-xs"
                    >
                      Change
                    </button>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <div className="relative">
                      <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2" style={{ color: 'var(--fg-muted)' }} />
                      <input
                        value={customerQuery}
                        onChange={(e) => setCustomerQuery(e.target.value)}
                        placeholder="Type customer name or 10-digit mobile number…"
                        className="gb-input pl-9"
                      />
                    </div>
                    {customerHits.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {customerHits.slice(0, 6).map((c) => (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() => {
                              setSelectedCustomer(c);
                              clearFieldErr('customer');
                            }}
                            className="rounded-lg border px-3 py-1.5 text-xs text-left cursor-pointer transition-colors"
                            style={{ borderColor: 'var(--border)', backgroundColor: 'var(--bg-subtle)' }}
                          >
                            <span className="font-medium">{c.name}</span>
                            {c.mobile && <span className="ml-1.5 tabular" style={{ color: 'var(--fg-muted)' }}>{c.mobile}</span>}
                          </button>
                        ))}
                      </div>
                    )}
                    {customerHits.length === 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setCustomerMode('new');
                          if (/^\d+$/.test(customerQuery.trim())) {
                            setNewCustomer((n) => ({ ...n, mobile: sanitizeDigits(customerQuery.trim(), 10) }));
                          } else if (customerQuery.trim()) {
                            setNewCustomer((n) => ({ ...n, name: customerQuery.trim() }));
                          }
                        }}
                        className="gb-btn gb-btn-ghost py-1 px-2 text-xs"
                      >
                        <UserPlus size={14} />
                        No match — create "{customerQuery.trim() || 'new customer'}"
                      </button>
                    )}
                  </div>
                )}

                {selectedCustomer && org.enabled_modules.tailoring && profiles.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
                    <span className="font-medium" style={{ color: 'var(--fg-muted)' }}>Auto-fill measurements from:</span>
                    {profiles.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setSelectedProfileId(p.id)}
                        className="rounded-full border px-2.5 py-1 cursor-pointer"
                        style={{
                          backgroundColor: selectedProfileId === p.id ? 'var(--accent-soft)' : 'var(--bg-surface)',
                          borderColor: selectedProfileId === p.id ? 'var(--accent)' : 'var(--border)',
                          color: selectedProfileId === p.id ? 'var(--accent)' : 'var(--fg-secondary)',
                        }}
                      >
                        {p.profile_name} ({p.relation})
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {customerMode === 'new' && (
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium">Customer Name *</label>
                  <input
                    maxLength={80}
                    value={newCustomer.name}
                    onChange={(e) => {
                      setNewCustomer({ ...newCustomer, name: e.target.value });
                      clearFieldErr('new_name');
                    }}
                    placeholder="Full name"
                    className={`gb-input ${fieldErrors.new_name ? 'gb-input-error' : ''}`}
                  />
                  {fieldErrors.new_name && <p className="gb-field-error">{fieldErrors.new_name}</p>}
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium">
                    Mobile / WhatsApp (10 digits){org.enabled_modules.tailoring && hasCustomItems ? ' *' : ''}
                  </label>
                  <input
                    type="tel"
                    inputMode="numeric"
                    maxLength={10}
                    value={newCustomer.mobile}
                    onChange={(e) => {
                      setNewCustomer({ ...newCustomer, mobile: sanitizeDigits(e.target.value, 10) });
                      clearFieldErr('new_mobile');
                    }}
                    placeholder="9876543210"
                    className={`gb-input tabular ${fieldErrors.new_mobile ? 'gb-input-error' : ''}`}
                  />
                  {fieldErrors.new_mobile && <p className="gb-field-error">{fieldErrors.new_mobile}</p>}
                </div>

                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-medium">Address (Optional)</label>
                  <input
                    maxLength={200}
                    value={newCustomer.address}
                    onChange={(e) => setNewCustomer({ ...newCustomer, address: e.target.value })}
                    className="gb-input"
                  />
                </div>

                {org.enabled_modules.tailoring && (
                  <label className="flex items-center gap-2 text-xs sm:col-span-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={saveAsDefaultProfile}
                      onChange={(e) => setSaveAsDefaultProfile(e.target.checked)}
                      className="h-4 w-4 accent-[var(--accent)]"
                    />
                    Save entered measurements as this customer's default fit profile for future visits
                  </label>
                )}
              </div>
            )}

            {customerMode === 'walkin' && (
              <p className="text-xs" style={{ color: 'var(--fg-muted)' }}>
                Quick counter bill recorded under <strong>Walk-in Customer</strong> (ideal for fast cash/UPI retail checkouts).
              </p>
            )}
          </section>

          {/* 2. Quick Catalog Picker */}
          <section className="gb-card p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold">Add Items / Garments</h2>
              <button
                type="button"
                onClick={() => addLineFromCatalog(undefined)}
                className="gb-btn gb-btn-secondary py-1.5 px-3 text-xs"
              >
                <Plus size={14} />
                Custom Item
              </button>
            </div>

            <div className="flex flex-wrap gap-2">
              {catalog.map((cat) => {
                const outOfStock = cat.track_stock && cat.stock_qty <= 0;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    disabled={outOfStock}
                    onClick={() => addLineFromCatalog(cat)}
                    className="flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium cursor-pointer transition-colors hover:border-[var(--accent)] disabled:opacity-45 disabled:cursor-not-allowed"
                    style={{ borderColor: 'var(--border)', backgroundColor: 'var(--bg-subtle)' }}
                  >
                    <Plus size={13} style={{ color: 'var(--accent)' }} />
                    <span>{cat.name}</span>
                    <span className="tabular" style={{ color: 'var(--fg-muted)' }}>
                      {formatMoney(cat.unit_price, org.currency_symbol)}
                    </span>
                    {cat.track_stock && (
                      <span
                        className="tabular text-[11px]"
                        style={{ color: cat.stock_qty <= cat.low_stock_alert ? 'var(--danger)' : 'var(--fg-muted)' }}
                      >
                        ({outOfStock ? 'Out of stock' : `${cat.stock_qty} left`})
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </section>

          {/* 3. Line Items */}
          {lines.length === 0 ? (
            <div className="gb-card p-10 text-center text-sm" style={{ color: 'var(--fg-muted)' }}>
              Click any item above to add it to this bill.
            </div>
          ) : (
            <div className="space-y-4">
              {lines.map((line, idx) => {
                const p = `line_${line.draftId}`;
                const calc = computeLine(line);
                const isTailorLine = org.enabled_modules.tailoring && line.item_type === 'tailoring_garment';
                const wholeQty = line.item_type === 'tailoring_garment';
                const visibleMeas =
                  line.showAllMeasurements || line.templateKeys.length === 0
                    ? measurementDefs
                    : measurementDefs.filter((m) => line.templateKeys.includes(m.key));

                return (
                  <div key={line.draftId} className="gb-card p-5 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span
                          className="flex h-6 w-6 items-center justify-center rounded-md text-xs font-semibold tabular"
                          style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                        >
                          {idx + 1}
                        </span>
                        <div>
                          <input
                            value={line.item_name}
                            maxLength={80}
                            onChange={(e) => {
                              updateLine(line.draftId, (l) => ({ ...l, item_name: e.target.value }));
                              clearFieldErr(`${p}_name`);
                            }}
                            placeholder="Item name *"
                            className={`gb-input py-1 text-sm font-semibold w-56 ${fieldErrors[`${p}_name`] ? 'gb-input-error' : ''}`}
                          />
                          {fieldErrors[`${p}_name`] && <p className="gb-field-error">{fieldErrors[`${p}_name`]}</p>}
                        </div>
                        {line.item_type !== 'retail_product' && (
                          <button
                            type="button"
                            onClick={() => updateLine(line.draftId, (l) => ({ ...l, is_urgent: !l.is_urgent }))}
                            className="inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-medium cursor-pointer"
                            style={{
                              backgroundColor: line.is_urgent ? 'var(--danger-soft)' : 'transparent',
                              borderColor: line.is_urgent ? 'var(--danger)' : 'var(--border)',
                              color: line.is_urgent ? 'var(--danger)' : 'var(--fg-muted)',
                            }}
                          >
                            <Flame size={12} />
                            Urgent
                          </button>
                        )}
                      </div>

                      <div className="flex items-center gap-3">
                        <span className="tabular text-sm font-semibold">
                          {formatMoney(calc.total, org.currency_symbol)}
                        </span>
                        <button
                          type="button"
                          onClick={() => removeLine(line.draftId)}
                          className="gb-btn gb-btn-ghost p-1.5"
                          style={{ color: 'var(--danger)' }}
                          aria-label="Remove line"
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-4">
                      <div>
                        <label className="mb-1 block text-xs font-medium">
                          Quantity{wholeQty ? ' (pcs)' : ''}
                        </label>
                        <input
                          type="number"
                          min={wholeQty ? 1 : 0.5}
                          step={wholeQty ? 1 : 0.5}
                          onKeyDown={(e) => blockInvalidNumberKeys(e, !wholeQty)}
                          value={line.quantity}
                          onChange={(e) => {
                            const parsed = wholeQty ? parseInt(e.target.value, 10) : parseFloat(e.target.value);
                            updateLine(line.draftId, (l) => ({ ...l, quantity: Number.isFinite(parsed) ? parsed : 0 }));
                            clearFieldErr(`${p}_qty`);
                          }}
                          className={`gb-input tabular ${fieldErrors[`${p}_qty`] ? 'gb-input-error' : ''}`}
                        />
                        {fieldErrors[`${p}_qty`] && <p className="gb-field-error">{fieldErrors[`${p}_qty`]}</p>}
                      </div>

                      <div>
                        <label className="mb-1 block text-xs font-medium">Unit Rate ({org.currency_symbol})</label>
                        <input
                          type="number"
                          min={0}
                          step="0.01"
                          onKeyDown={(e) => blockInvalidNumberKeys(e, true)}
                          value={line.unit_price}
                          onChange={(e) => {
                            updateLine(line.draftId, (l) => ({
                              ...l,
                              unit_price: e.target.value === '' ? 0 : parseFloat(e.target.value),
                            }));
                            clearFieldErr(`${p}_rate`);
                          }}
                          className={`gb-input tabular ${fieldErrors[`${p}_rate`] ? 'gb-input-error' : ''}`}
                        />
                        {fieldErrors[`${p}_rate`] && <p className="gb-field-error">{fieldErrors[`${p}_rate`]}</p>}
                      </div>

                      {line.item_type !== 'retail_product' && (
                        <div>
                          <label className="mb-1 block text-xs font-medium">Due Date</label>
                          <input
                            type="date"
                            min={invoiceDate}
                            value={line.due_date || defaultDueDate}
                            onChange={(e) => {
                              updateLine(line.draftId, (l) => ({ ...l, due_date: e.target.value }));
                              clearFieldErr(`${p}_due`);
                            }}
                            className={`gb-input tabular ${fieldErrors[`${p}_due`] ? 'gb-input-error' : ''}`}
                          />
                          {fieldErrors[`${p}_due`] && <p className="gb-field-error">{fieldErrors[`${p}_due`]}</p>}
                        </div>
                      )}

                      {org.gst_config.enabled && (
                        <div>
                          <label className="mb-1 block text-xs font-medium">GST (0–28%)</label>
                          <input
                            type="number"
                            min={0}
                            max={28}
                            step="0.5"
                            onKeyDown={(e) => blockInvalidNumberKeys(e, true)}
                            value={line.tax_rate}
                            onChange={(e) => {
                              updateLine(line.draftId, (l) => ({
                                ...l,
                                tax_rate: e.target.value === '' ? 0 : parseFloat(e.target.value),
                              }));
                              clearFieldErr(`${p}_tax`);
                            }}
                            className={`gb-input tabular ${fieldErrors[`${p}_tax`] ? 'gb-input-error' : ''}`}
                          />
                          {fieldErrors[`${p}_tax`] && <p className="gb-field-error">{fieldErrors[`${p}_tax`]}</p>}
                        </div>
                      )}
                    </div>

                    {/* Tailoring Add-on Charges */}
                    {addonDefs.length > 0 && line.item_type !== 'retail_product' && (
                      <div className="space-y-2">
                        <div className="text-xs font-semibold" style={{ color: 'var(--fg-secondary)' }}>
                          Add-on Work &amp; Extra Charges (per piece)
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {addonDefs.map((a) => {
                            const sel = line.addons[a.key] || { needed: false, charge: a.default_price, label: a.label };
                            return (
                              <div
                                key={a.key}
                                className="flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs"
                                style={{
                                  backgroundColor: sel.needed ? 'var(--accent-soft)' : 'var(--bg-subtle)',
                                  borderColor: sel.needed ? 'var(--accent)' : 'var(--border)',
                                }}
                              >
                                <label className="flex items-center gap-1.5 cursor-pointer font-medium">
                                  <input
                                    type="checkbox"
                                    checked={sel.needed}
                                    onChange={(e) =>
                                      updateLine(line.draftId, (l) => ({
                                        ...l,
                                        addons: {
                                          ...l.addons,
                                          [a.key]: { ...sel, needed: e.target.checked, label: a.label },
                                        },
                                      }))
                                    }
                                    className="h-3.5 w-3.5 accent-[var(--accent)]"
                                  />
                                  <span>{a.label}</span>
                                </label>
                                {sel.needed && (
                                  <input
                                    type="number"
                                    min={0}
                                    step="1"
                                    onKeyDown={(e) => blockInvalidNumberKeys(e, true)}
                                    value={sel.charge}
                                    onChange={(e) =>
                                      updateLine(line.draftId, (l) => ({
                                        ...l,
                                        addons: {
                                          ...l.addons,
                                          [a.key]: {
                                            ...sel,
                                            charge: Math.max(0, parseFloat(e.target.value) || 0),
                                            label: a.label,
                                          },
                                        },
                                      }))
                                    }
                                    className="w-16 rounded border px-1.5 py-0.5 text-right tabular text-xs"
                                    style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-strong)' }}
                                  />
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Garment-Smart Measurement Grid */}
                    {isTailorLine && measurementDefs.length > 0 && (
                      <div className="space-y-2.5 pt-2" style={{ borderTop: '1px solid var(--border)' }}>
                        <div className="flex items-center justify-between">
                          <span className="flex items-center gap-1.5 text-xs font-semibold">
                            <Ruler size={13} style={{ color: 'var(--accent)' }} />
                            Measurements ({visibleMeas.length} shown)
                          </span>
                          {line.templateKeys.length > 0 && (
                            <button
                              type="button"
                              onClick={() =>
                                updateLine(line.draftId, (l) => ({ ...l, showAllMeasurements: !l.showAllMeasurements }))
                              }
                              className="inline-flex items-center gap-1 text-xs font-medium bg-transparent border-0 cursor-pointer"
                              style={{ color: 'var(--accent)' }}
                            >
                              {line.showAllMeasurements ? (
                                <>
                                  <ChevronUp size={13} /> Show garment defaults
                                </>
                              ) : (
                                <>
                                  <ChevronDown size={13} /> Show all {measurementDefs.length} fields
                                </>
                              )}
                            </button>
                          )}
                        </div>

                        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 md:grid-cols-5">
                          {visibleMeas.map((m) => {
                            const mKey = `${p}_m_${m.key}`;
                            return (
                              <div key={m.key}>
                                <label className="mb-0.5 block text-[11px] truncate" title={m.label}>
                                  <span className="tabular font-semibold" style={{ color: 'var(--accent)' }}>{m.code}</span>{' '}
                                  <span style={{ color: 'var(--fg-muted)' }}>{m.label}</span>
                                </label>
                                <input
                                  type="text"
                                  inputMode="decimal"
                                  value={line.measurements[m.key] || ''}
                                  onChange={(e) => {
                                    const cleaned = e.target.value.replace(/[^0-9./\s]/g, '').slice(0, 8);
                                    updateLine(line.draftId, (l) => ({
                                      ...l,
                                      measurements: { ...l.measurements, [m.key]: cleaned },
                                    }));
                                    clearFieldErr(mKey);
                                  }}
                                  placeholder="—"
                                  className={`gb-input tabular py-1.5 text-xs ${fieldErrors[mKey] ? 'gb-input-error' : ''}`}
                                />
                                {fieldErrors[mKey] && <p className="gb-field-error">{fieldErrors[mKey]}</p>}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Style / Tailor Notes */}
                    {line.item_type !== 'retail_product' && (
                      <div>
                        <label className="mb-1 block text-xs font-medium">Style / Workshop Notes</label>
                        <input
                          maxLength={250}
                          value={line.style_notes}
                          onChange={(e) => updateLine(line.draftId, (l) => ({ ...l, style_notes: e.target.value }))}
                          placeholder="e.g., Boat neck front, deep V back with dori, elbow puff sleeve"
                          className="gb-input text-xs"
                        />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Right Sticky Settlement Panel */}
        <aside className="lg:col-span-4">
          <div className="gb-card sticky top-4 p-5 space-y-4">
            <h2 className="text-sm font-semibold">Bill Summary &amp; Payment</h2>

            <div className="space-y-2 text-sm">
              <div className="flex justify-between">
                <span style={{ color: 'var(--fg-secondary)' }}>Subtotal</span>
                <span className="tabular font-medium">{formatMoney(totals.subtotal, org.currency_symbol)}</span>
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <label className="text-xs" style={{ color: 'var(--fg-secondary)' }}>
                      Bill Discount ({org.currency_symbol})
                    </label>
                    {!isAdmin && totals.subtotal > 0 && (
                      <div className="text-[10.5px] tabular" style={{ color: 'var(--fg-muted)' }}>
                        Staff cap: {maxStaffPct}% (max {formatMoney(maxStaffDiscAmt, org.currency_symbol)})
                      </div>
                    )}
                  </div>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    onKeyDown={(e) => blockInvalidNumberKeys(e, true)}
                    value={billDiscount}
                    onChange={(e) => {
                      setBillDiscount(e.target.value === '' ? 0 : parseFloat(e.target.value));
                      clearFieldErr('discount');
                    }}
                    className={`gb-input tabular w-28 py-1 text-right text-xs ${
                      fieldErrors.discount || discountOverSubtotal || discountOverStaffCap ? 'gb-input-error' : ''
                    }`}
                  />
                </div>
                {(fieldErrors.discount || discountOverSubtotal || discountOverStaffCap) && (
                  <p className="gb-field-error text-right">
                    {fieldErrors.discount ||
                      (discountOverSubtotal
                        ? 'Discount cannot exceed subtotal.'
                        : `Exceeds staff ${maxStaffPct}% cap (${formatMoney(maxStaffDiscAmt, org.currency_symbol)}).`)}
                  </p>
                )}
              </div>

              {org.gst_config.enabled && (
                <div className="flex justify-between text-xs" style={{ color: 'var(--fg-secondary)' }}>
                  <span>GST (CGST + SGST)</span>
                  <span className="tabular">{formatMoney(totals.tax, org.currency_symbol)}</span>
                </div>
              )}

              <div
                className="flex justify-between pt-2.5 text-base font-semibold"
                style={{ borderTop: '1px solid var(--border)' }}
              >
                <span>Grand Total</span>
                <span className="tabular" style={{ color: 'var(--accent)' }}>
                  {formatMoney(totals.grand, org.currency_symbol)}
                </span>
              </div>
            </div>

            {/* Advance / Full Payment Collection */}
            <div className="space-y-3 pt-2" style={{ borderTop: '1px solid var(--border)' }}>
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold">Payment Received Now</label>
                <button
                  type="button"
                  onClick={() => {
                    setPayAmount(totals.grand.toFixed(2));
                    clearFieldErr('payment');
                  }}
                  className="text-xs font-medium underline bg-transparent border-0 cursor-pointer"
                  style={{ color: 'var(--accent)' }}
                >
                  Pay Full
                </button>
              </div>

              <div>
                <input
                  type="number"
                  min={0}
                  max={totals.grand}
                  step="0.01"
                  onKeyDown={(e) => blockInvalidNumberKeys(e, true)}
                  value={payAmount}
                  onChange={(e) => {
                    setPayAmount(e.target.value);
                    clearFieldErr('payment');
                  }}
                  placeholder="0.00 (Advance or full)"
                  className={`gb-input tabular ${fieldErrors.payment || paymentOverGrand ? 'gb-input-error' : ''}`}
                />
                {(fieldErrors.payment || paymentOverGrand) && (
                  <p className="gb-field-error">
                    {fieldErrors.payment ||
                      `Cannot exceed grand total (${formatMoney(totals.grand, org.currency_symbol)}).`}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-4 gap-1.5">
                {(['cash', 'upi', 'card', 'bank'] as PaymentMode[]).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setPayMode(m)}
                    className="rounded-lg border py-1.5 text-xs font-medium uppercase cursor-pointer"
                    style={{
                      backgroundColor: payMode === m ? 'var(--accent-soft)' : 'var(--bg-surface)',
                      borderColor: payMode === m ? 'var(--accent)' : 'var(--border)',
                      color: payMode === m ? 'var(--accent)' : 'var(--fg-secondary)',
                    }}
                  >
                    {m}
                  </button>
                ))}
              </div>

              {payMode !== 'cash' && (
                <input
                  maxLength={64}
                  value={payRef}
                  onChange={(e) => setPayRef(e.target.value)}
                  placeholder="UPI / Card Reference # (optional)"
                  className="gb-input tabular text-xs"
                />
              )}

              <div
                className="flex items-center justify-between rounded-lg px-3 py-2 text-xs font-semibold"
                style={{
                  backgroundColor: totals.balance === 0 && totals.grand > 0 ? 'var(--success-soft)' : 'var(--bg-subtle)',
                  color: totals.balance === 0 && totals.grand > 0 ? 'var(--success)' : 'var(--fg-primary)',
                }}
              >
                <span>Balance Due</span>
                <span className="tabular">{formatMoney(totals.balance, org.currency_symbol)}</span>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium">Bill Notes (Optional)</label>
              <input
                maxLength={250}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Any remarks printed on bill"
                className="gb-input text-xs"
              />
            </div>

            <button
              type="submit"
              disabled={submitting || lines.length === 0}
              className="gb-btn gb-btn-primary w-full py-2.5"
            >
              {submitting ? <Check size={16} /> : <Save size={16} />}
              {submitting ? 'Saving Bill…' : 'Save & View Invoice'}
            </button>
          </div>
        </aside>
      </div>
    </form>
  );
}
