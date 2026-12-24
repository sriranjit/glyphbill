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
  const openInvoiceDetail = useAppStore((s) => s.openInvoiceDetail);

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
    const grand = Math.max(0, subtotal - billDiscount + tax);
    const paid = Math.min(grand, Math.max(0, parseFloat(payAmount) || 0));
    return { subtotal, tax, grand, paid, balance: Math.max(0, grand - paid) };
  }, [lines, billDiscount, payAmount, org?.gst_config.enabled]);

  if (!org) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (lines.length === 0) {
      setError('Add at least one item or garment to create a bill.');
      return;
    }
    if (lines.some((l) => !l.item_name.trim())) {
      setError('Every line item must have a name.');
      return;
    }
    if (customerMode === 'new' && !newCustomer.name.trim()) {
      setError('Enter the new customer name, or switch to Walk-in / Existing Customer.');
      return;
    }
    if (customerMode === 'existing' && !selectedCustomer && org.enabled_modules.tailoring) {
      setError('Select an existing customer, add a new customer, or choose Walk-in.');
      return;
    }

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
        due_date: lines.some((l) => l.item_type !== 'retail_product') ? defaultDueDate : null,
        discount_amount: billDiscount,
        notes,
        items: lines.map(({ draftId: _d, showAllMeasurements: _s, templateKeys: _t, ...rest }) => rest),
        initial_payment:
          totals.paid > 0
            ? { amount: totals.paid, payment_mode: payMode, reference_no: payRef.trim() }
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
    <form onSubmit={handleSubmit} className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            {org.enabled_modules.tailoring ? 'New Order & Bill' : 'New Bill / POS'}
          </h1>
          <p className="mt-0.5 text-sm" style={{ color: 'var(--fg-muted)' }}>
            Atomic invoice numbering, auto-filled measurements, and instant balance calculation.
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs">
          <label className="flex items-center gap-1.5">
            <span style={{ color: 'var(--fg-muted)' }}>Bill Date</span>
            <input
              type="date"
              value={invoiceDate}
              onChange={(e) => setInvoiceDate(e.target.value)}
              className="gb-input py-1.5 text-xs tabular w-auto"
            />
          </label>
          {org.enabled_modules.tailoring && (
            <label className="flex items-center gap-1.5">
              <span style={{ color: 'var(--fg-muted)' }}>Due Date</span>
              <input
                type="date"
                value={defaultDueDate}
                onChange={(e) => setDefaultDueDate(e.target.value)}
                className="gb-input py-1.5 text-xs tabular w-auto"
              />
            </label>
          )}
        </div>
      </div>

      {error && (
        <div
          className="rounded-lg px-4 py-2.5 text-sm font-medium"
          style={{ backgroundColor: 'var(--danger-soft)', color: 'var(--danger)' }}
        >
          {error}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left Main Builder */}
        <div className="space-y-5 lg:col-span-8">
          {/* 1. Customer Selection */}
          <section className="gb-card p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-semibold">Customer</h2>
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
                    onClick={() => setCustomerMode(m)}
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
                            onClick={() => setSelectedCustomer(c)}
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
                            setNewCustomer((n) => ({ ...n, mobile: customerQuery.trim() }));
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
                    required
                    value={newCustomer.name}
                    onChange={(e) => setNewCustomer({ ...newCustomer, name: e.target.value })}
                    placeholder="Full name"
                    className="gb-input"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">Mobile / WhatsApp</label>
                  <input
                    type="tel"
                    value={newCustomer.mobile}
                    onChange={(e) => setNewCustomer({ ...newCustomer, mobile: e.target.value.replace(/[^0-9+]/g, '') })}
                    placeholder="10-digit mobile"
                    className="gb-input tabular"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-medium">Address (Optional)</label>
                  <input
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
              <h2 className="text-base font-semibold">Add Items / Garments</h2>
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
              {catalog.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => addLineFromCatalog(cat)}
                  className="flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium cursor-pointer transition-colors hover:border-[var(--accent)]"
                  style={{ borderColor: 'var(--border)', backgroundColor: 'var(--bg-subtle)' }}
                >
                  <Plus size={13} style={{ color: 'var(--accent)' }} />
                  <span>{cat.name}</span>
                  <span className="tabular" style={{ color: 'var(--fg-muted)' }}>
                    {formatMoney(cat.unit_price, org.currency_symbol)}
                  </span>
                  {cat.track_stock && (
                    <span className="tabular text-[11px]" style={{ color: cat.stock_qty <= cat.low_stock_alert ? 'var(--danger)' : 'var(--fg-muted)' }}>
                      ({cat.stock_qty} left)
                    </span>
                  )}
                </button>
              ))}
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
                const calc = computeLine(line);
                const isTailorLine = org.enabled_modules.tailoring && line.item_type === 'tailoring_garment';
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
                        <input
                          value={line.item_name}
                          onChange={(e) => updateLine(line.draftId, (l) => ({ ...l, item_name: e.target.value }))}
                          placeholder="Item name"
                          className="gb-input py-1 text-sm font-semibold w-56"
                        />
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
                        <label className="mb-1 block text-xs font-medium">Quantity</label>
                        <input
                          type="number"
                          min={0.5}
                          step="0.5"
                          value={line.quantity}
                          onChange={(e) => updateLine(line.draftId, (l) => ({ ...l, quantity: parseFloat(e.target.value) || 1 }))}
                          className="gb-input tabular"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-medium">Unit Rate ({org.currency_symbol})</label>
                        <input
                          type="number"
                          min={0}
                          step="0.01"
                          value={line.unit_price}
                          onChange={(e) => updateLine(line.draftId, (l) => ({ ...l, unit_price: parseFloat(e.target.value) || 0 }))}
                          className="gb-input tabular"
                        />
                      </div>
                      {line.item_type !== 'retail_product' && (
                        <div>
                          <label className="mb-1 block text-xs font-medium">Due Date</label>
                          <input
                            type="date"
                            value={line.due_date || defaultDueDate}
                            onChange={(e) => updateLine(line.draftId, (l) => ({ ...l, due_date: e.target.value }))}
                            className="gb-input tabular"
                          />
                        </div>
                      )}
                      {org.gst_config.enabled && (
                        <div>
                          <label className="mb-1 block text-xs font-medium">GST (%)</label>
                          <input
                            type="number"
                            min={0}
                            step="0.5"
                            value={line.tax_rate}
                            onChange={(e) => updateLine(line.draftId, (l) => ({ ...l, tax_rate: parseFloat(e.target.value) || 0 }))}
                            className="gb-input tabular"
                          />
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
                                    value={sel.charge}
                                    onChange={(e) =>
                                      updateLine(line.draftId, (l) => ({
                                        ...l,
                                        addons: {
                                          ...l.addons,
                                          [a.key]: { ...sel, charge: parseFloat(e.target.value) || 0, label: a.label },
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
                          {visibleMeas.map((m) => (
                            <div key={m.key}>
                              <label className="mb-0.5 block text-[11px] truncate" title={m.label}>
                                <span className="tabular font-semibold" style={{ color: 'var(--accent)' }}>{m.code}</span>{' '}
                                <span style={{ color: 'var(--fg-muted)' }}>{m.label}</span>
                              </label>
                              <input
                                type="text"
                                value={line.measurements[m.key] || ''}
                                onChange={(e) =>
                                  updateLine(line.draftId, (l) => ({
                                    ...l,
                                    measurements: { ...l.measurements, [m.key]: e.target.value },
                                  }))
                                }
                                placeholder="—"
                                className="gb-input tabular py-1.5 text-xs"
                              />
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Style / Tailor Notes */}
                    {line.item_type !== 'retail_product' && (
                      <div>
                        <label className="mb-1 block text-xs font-medium">Style / Workshop Notes</label>
                        <input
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
            <h2 className="text-base font-semibold">Bill Summary &amp; Payment</h2>

            <div className="space-y-2 text-sm">
              <div className="flex justify-between">
                <span style={{ color: 'var(--fg-secondary)' }}>Subtotal</span>
                <span className="tabular font-medium">{formatMoney(totals.subtotal, org.currency_symbol)}</span>
              </div>

              <div className="flex items-center justify-between gap-3">
                <label className="text-xs" style={{ color: 'var(--fg-secondary)' }}>Bill Discount ({org.currency_symbol})</label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={billDiscount}
                  onChange={(e) => setBillDiscount(parseFloat(e.target.value) || 0)}
                  className="gb-input tabular w-28 py-1 text-right text-xs"
                />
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
                  onClick={() => setPayAmount(totals.grand.toFixed(2))}
                  className="text-xs font-medium underline bg-transparent border-0 cursor-pointer"
                  style={{ color: 'var(--accent)' }}
                >
                  Pay Full
                </button>
              </div>
              <input
                type="number"
                min={0}
                step="0.01"
                value={payAmount}
                onChange={(e) => setPayAmount(e.target.value)}
                placeholder="0.00 (Advance or full)"
                className="gb-input tabular"
              />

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
