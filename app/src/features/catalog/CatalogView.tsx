import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Edit3, Plus, Save, Search, X } from 'lucide-react';
import { listCatalogItems, saveCatalogItem } from '../../core/dataService';
import { formatMoney } from '../../core/numberToWords';
import { DEFAULT_TAILORING_MEASUREMENTS } from '../../core/presets';
import { useAppStore } from '../../core/store';
import {
  blockInvalidNumberKeys,
  validateMoney,
  validatePercent,
  validatePrefix,
} from '../../core/validation';
import type { CatalogItem, ItemType } from '../../types/database';

interface EditableCatalogForm {
  id?: number;
  name: string;
  sku: string;
  category: string;
  item_type: ItemType;
  code_prefix: string;
  next_seq: number;
  unit_price: number;
  cost_price: number;
  tax_rate: number;
  track_stock: boolean;
  stock_qty: number;
  low_stock_alert: number;
  measurement_keys: string[];
  is_active: boolean;
}

export function CatalogView() {
  const org = useAppStore((s) => s.organization);
  const profile = useAppStore((s) => s.profile);
  const isAdmin = profile?.role === 'admin' || profile?.role === 'super_admin';

  const [items, setItems] = useState<CatalogItem[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<EditableCatalogForm | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setItems(await listCatalogItems(isAdmin));
    } catch (err) {
      setFeedback({ kind: 'err', text: err instanceof Error ? err.message : 'Failed to load catalog' });
    } finally {
      setLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    void load();
  }, [load]);

  if (!org) return null;

  const measurementDefs =
    org.measurement_catalog.length > 0 ? org.measurement_catalog : DEFAULT_TAILORING_MEASUREMENTS;

  const defaultItemType: ItemType = org.enabled_modules.tailoring
    ? 'tailoring_garment'
    : org.enabled_modules.inventory
      ? 'retail_product'
      : 'service';

  const filtered = items.filter((it) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      it.name.toLowerCase().includes(q) ||
      it.category.toLowerCase().includes(q) ||
      it.sku.toLowerCase().includes(q) ||
      it.code_prefix.toLowerCase().includes(q)
    );
  });

  const clearErr = (key: string) => {
    if (fieldErrors[key]) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;

    const errs: Record<string, string> = {};
    const cleanName = editing.name.trim();
    if (cleanName.length < 2) {
      errs.name = 'Item name must be at least 2 characters.';
    } else if (cleanName.length > 80) {
      errs.name = 'Item name must be under 80 characters.';
    } else if (items.some((it) => it.name.trim().toLowerCase() === cleanName.toLowerCase() && it.id !== editing.id)) {
      errs.name = `An item named "${cleanName}" already exists.`;
    }

    const priceErr = validateMoney(editing.unit_price, { min: 0, label: 'Selling rate' });
    if (priceErr) errs.unit_price = priceErr;

    const costErr = validateMoney(editing.cost_price, { min: 0, label: 'Cost price' });
    if (costErr) errs.cost_price = costErr;

    if (editing.item_type !== 'retail_product') {
      const pErr = validatePrefix(editing.code_prefix);
      if (pErr) errs.code_prefix = pErr;
      if (!Number.isInteger(editing.next_seq) || editing.next_seq < 1 || editing.next_seq > 9999999) {
        errs.next_seq = 'Sequence must be a whole number >= 1.';
      }
    } else {
      const sErr = validateMoney(editing.stock_qty, { min: 0, label: 'Stock quantity' });
      if (sErr) errs.stock_qty = sErr;
      const aErr = validateMoney(editing.low_stock_alert, { min: 0, label: 'Low stock alert' });
      if (aErr) errs.low_stock_alert = aErr;
    }

    if (org.gst_config.enabled) {
      const tErr = validatePercent(editing.tax_rate, 28, 'GST rate');
      if (tErr) errs.tax_rate = tErr;
    }

    if (Object.keys(errs).length > 0) {
      setFieldErrors(errs);
      return;
    }

    setSaving(true);
    setFeedback(null);
    try {
      await saveCatalogItem(editing);
      setEditing(null);
      setFieldErrors({});
      setFeedback({ kind: 'ok', text: `Catalog item "${cleanName}" saved.` });
      await load();
    } catch (err) {
      setFeedback({ kind: 'err', text: err instanceof Error ? err.message : 'Failed to save item' });
    } finally {
      setSaving(false);
    }
  };

  const toggleMeasKey = (key: string) => {
    if (!editing) return;
    const exists = editing.measurement_keys.includes(key);
    setEditing({
      ...editing,
      measurement_keys: exists
        ? editing.measurement_keys.filter((k) => k !== key)
        : [...editing.measurement_keys, key],
    });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">
            {org.enabled_modules.inventory ? 'Catalog & Inventory' : 'Garments, Services & Rates'}
          </h1>
          <p className="mt-0.5 text-xs" style={{ color: 'var(--fg-muted)' }}>
            {isAdmin
              ? 'Manage pricing, order prefixes, stock levels, and measurement templates.'
              : 'Read-only rate card (Admin access required to edit pricing or view cost price).'}
          </p>
        </div>

        {isAdmin && (
          <button
            type="button"
            onClick={() => {
              setFieldErrors({});
              setFeedback(null);
              setEditing({
                name: '',
                sku: '',
                category: 'General',
                item_type: defaultItemType,
                code_prefix: defaultItemType === 'tailoring_garment' ? 'OR' : '',
                next_seq: 101,
                unit_price: 0,
                cost_price: 0,
                tax_rate: org.gst_config.enabled ? org.gst_config.default_rate : 0,
                track_stock: defaultItemType === 'retail_product',
                stock_qty: 0,
                low_stock_alert: 5,
                measurement_keys: [],
                is_active: true,
              });
            }}
            className="gb-btn gb-btn-primary"
          >
            <Plus size={15} />
            Add Item
          </button>
        )}
      </div>

      {feedback && (
        <div
          className="rounded-lg px-4 py-2.5 text-xs font-medium"
          style={{
            backgroundColor: feedback.kind === 'ok' ? 'var(--success-soft)' : 'var(--danger-soft)',
            color: feedback.kind === 'ok' ? 'var(--success)' : 'var(--danger)',
          }}
        >
          {feedback.text}
        </div>
      )}

      {editing && isAdmin && (
        <form onSubmit={handleSubmit} noValidate className="gb-card p-5 space-y-5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold">{editing.id ? 'Edit Catalog Item' : 'New Catalog Item'}</h2>
            <button
              type="button"
              onClick={() => {
                setEditing(null);
                setFieldErrors({});
              }}
              className="gb-btn gb-btn-ghost p-1.5"
            >
              <X size={16} />
            </button>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium">Item / Garment Name *</label>
              <input
                value={editing.name}
                maxLength={80}
                onChange={(e) => {
                  setEditing({ ...editing, name: e.target.value });
                  clearErr('name');
                }}
                placeholder="e.g., Lining Blouse, Cotton Kurti"
                className={`gb-input ${fieldErrors.name ? 'gb-input-error' : ''}`}
              />
              {fieldErrors.name && <p className="gb-field-error">{fieldErrors.name}</p>}
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium">Category</label>
              <input
                value={editing.category}
                maxLength={40}
                onChange={(e) => setEditing({ ...editing, category: e.target.value })}
                placeholder="Blouse / Ready-Made"
                className="gb-input"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium">Item Type</label>
              <select
                value={editing.item_type}
                onChange={(e) => {
                  const t = e.target.value as ItemType;
                  setEditing({ ...editing, item_type: t, track_stock: t === 'retail_product' });
                }}
                className="gb-input"
              >
                <option value="tailoring_garment">Tailoring / Custom Garment</option>
                <option value="retail_product">Retail Product (Ready-Made / POS)</option>
                <option value="service">General Service Job</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium">Selling / Stitching Rate ({org.currency_symbol})</label>
              <input
                type="number"
                min={0}
                step="0.01"
                onKeyDown={(e) => blockInvalidNumberKeys(e, true)}
                value={editing.unit_price}
                onChange={(e) => {
                  setEditing({ ...editing, unit_price: e.target.value === '' ? 0 : parseFloat(e.target.value) });
                  clearErr('unit_price');
                }}
                className={`gb-input tabular ${fieldErrors.unit_price ? 'gb-input-error' : ''}`}
              />
              {fieldErrors.unit_price && <p className="gb-field-error">{fieldErrors.unit_price}</p>}
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium">Cost Price (Admin Only)</label>
              <input
                type="number"
                min={0}
                step="0.01"
                onKeyDown={(e) => blockInvalidNumberKeys(e, true)}
                value={editing.cost_price}
                onChange={(e) => {
                  setEditing({ ...editing, cost_price: e.target.value === '' ? 0 : parseFloat(e.target.value) });
                  clearErr('cost_price');
                }}
                className={`gb-input tabular ${fieldErrors.cost_price ? 'gb-input-error' : ''}`}
              />
              {fieldErrors.cost_price ? (
                <p className="gb-field-error">{fieldErrors.cost_price}</p>
              ) : editing.cost_price > editing.unit_price && editing.unit_price > 0 ? (
                <p className="mt-1 text-[11px]" style={{ color: 'var(--warning)' }}>
                  Note: Cost price is higher than selling rate.
                </p>
              ) : null}
            </div>

            {editing.item_type !== 'retail_product' ? (
              <>
                <div>
                  <label className="mb-1 block text-xs font-medium">Order Prefix (e.g. BL)</label>
                  <input
                    maxLength={6}
                    value={editing.code_prefix}
                    onChange={(e) => {
                      setEditing({
                        ...editing,
                        code_prefix: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''),
                      });
                      clearErr('code_prefix');
                    }}
                    placeholder="BL"
                    className={`gb-input tabular uppercase ${fieldErrors.code_prefix ? 'gb-input-error' : ''}`}
                  />
                  {fieldErrors.code_prefix && <p className="gb-field-error">{fieldErrors.code_prefix}</p>}
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">Next Sequence #</label>
                  <input
                    type="number"
                    min={1}
                    step={1}
                    onKeyDown={(e) => blockInvalidNumberKeys(e, false)}
                    value={editing.next_seq}
                    onChange={(e) => {
                      setEditing({ ...editing, next_seq: parseInt(e.target.value, 10) || 1 });
                      clearErr('next_seq');
                    }}
                    className={`gb-input tabular ${fieldErrors.next_seq ? 'gb-input-error' : ''}`}
                  />
                  {fieldErrors.next_seq && <p className="gb-field-error">{fieldErrors.next_seq}</p>}
                </div>
              </>
            ) : (
              <>
                <div>
                  <label className="mb-1 block text-xs font-medium">SKU / Barcode</label>
                  <input
                    maxLength={32}
                    value={editing.sku}
                    onChange={(e) => setEditing({ ...editing, sku: e.target.value })}
                    className="gb-input tabular"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="mb-1 block text-xs font-medium">Stock Qty</label>
                    <input
                      type="number"
                      min={0}
                      step="0.01"
                      onKeyDown={(e) => blockInvalidNumberKeys(e, true)}
                      value={editing.stock_qty}
                      onChange={(e) => {
                        setEditing({ ...editing, stock_qty: e.target.value === '' ? 0 : parseFloat(e.target.value) });
                        clearErr('stock_qty');
                      }}
                      className={`gb-input tabular ${fieldErrors.stock_qty ? 'gb-input-error' : ''}`}
                    />
                    {fieldErrors.stock_qty && <p className="gb-field-error">{fieldErrors.stock_qty}</p>}
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium">Low Alert</label>
                    <input
                      type="number"
                      min={0}
                      step={1}
                      onKeyDown={(e) => blockInvalidNumberKeys(e, false)}
                      value={editing.low_stock_alert}
                      onChange={(e) => {
                        setEditing({ ...editing, low_stock_alert: e.target.value === '' ? 0 : parseInt(e.target.value, 10) });
                        clearErr('low_stock_alert');
                      }}
                      className={`gb-input tabular ${fieldErrors.low_stock_alert ? 'gb-input-error' : ''}`}
                    />
                    {fieldErrors.low_stock_alert && <p className="gb-field-error">{fieldErrors.low_stock_alert}</p>}
                  </div>
                </div>
              </>
            )}

            {org.gst_config.enabled && (
              <div>
                <label className="mb-1 block text-xs font-medium">GST Rate (0–28%)</label>
                <input
                  type="number"
                  min={0}
                  max={28}
                  step="0.5"
                  onKeyDown={(e) => blockInvalidNumberKeys(e, true)}
                  value={editing.tax_rate}
                  onChange={(e) => {
                    setEditing({ ...editing, tax_rate: e.target.value === '' ? 0 : parseFloat(e.target.value) });
                    clearErr('tax_rate');
                  }}
                  className={`gb-input tabular ${fieldErrors.tax_rate ? 'gb-input-error' : ''}`}
                />
                {fieldErrors.tax_rate && <p className="gb-field-error">{fieldErrors.tax_rate}</p>}
              </div>
            )}

            <label className="flex items-center gap-2 pt-5 text-xs font-medium cursor-pointer">
              <input
                type="checkbox"
                checked={editing.is_active}
                onChange={(e) => setEditing({ ...editing, is_active: e.target.checked })}
                className="h-4 w-4 accent-[var(--accent)]"
              />
              Active in billing form
            </label>
          </div>

          {org.enabled_modules.tailoring && editing.item_type === 'tailoring_garment' && (
            <div className="space-y-2">
              <label className="block text-xs font-semibold">
                Smart Measurement Fields Shown First for This Garment
              </label>
              <div className="flex flex-wrap gap-1.5">
                {measurementDefs.map((m) => {
                  const active = editing.measurement_keys.includes(m.key);
                  return (
                    <button
                      key={m.key}
                      type="button"
                      onClick={() => toggleMeasKey(m.key)}
                      className="rounded-lg border px-2.5 py-1 text-xs cursor-pointer transition-colors"
                      style={{
                        backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-subtle)',
                        borderColor: active ? 'var(--accent)' : 'var(--border)',
                        color: active ? 'var(--accent)' : 'var(--fg-secondary)',
                      }}
                    >
                      <span className="tabular font-semibold">{m.code}</span> · {m.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setEditing(null);
                setFieldErrors({});
              }}
              className="gb-btn gb-btn-secondary"
            >
              Cancel
            </button>
            <button type="submit" disabled={saving} className="gb-btn gb-btn-primary">
              <Save size={15} />
              {saving ? 'Saving…' : 'Save Item'}
            </button>
          </div>
        </form>
      )}

      {/* Search + Catalog Table */}
      <div className="gb-card overflow-hidden">
        <div className="p-3" style={{ borderBottom: '1px solid var(--border)' }}>
          <div className="relative max-w-sm">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2" style={{ color: 'var(--fg-muted)' }} />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search items, categories, SKU, or prefix…"
              className="gb-input pl-9"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm border-collapse">
            <thead>
              <tr style={{ borderBottom: '1px solid var(--border)', color: 'var(--fg-muted)', backgroundColor: 'var(--bg-subtle)' }}>
                <th className="px-4 py-2.5 font-medium">Name</th>
                <th className="px-4 py-2.5 font-medium">Type</th>
                <th className="px-4 py-2.5 font-medium">Prefix / SKU</th>
                <th className="px-4 py-2.5 text-right font-medium">Rate</th>
                {isAdmin && <th className="px-4 py-2.5 text-right font-medium">Cost</th>}
                {org.enabled_modules.inventory && <th className="px-4 py-2.5 text-right font-medium">Stock</th>}
                {isAdmin && <th className="px-4 py-2.5 text-right font-medium">Action</th>}
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-sm" style={{ color: 'var(--fg-muted)' }}>
                    Loading catalog…
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-sm" style={{ color: 'var(--fg-muted)' }}>
                    No matching catalog items.
                  </td>
                </tr>
              ) : (
                filtered.map((item) => {
                  const lowStock = item.track_stock && item.stock_qty <= item.low_stock_alert;
                  return (
                    <tr
                      key={item.id}
                      style={{
                        borderBottom: '1px solid var(--border)',
                        opacity: item.is_active ? 1 : 0.55,
                      }}
                    >
                      <td className="px-4 py-3">
                        <div className="font-medium">{item.name}</div>
                        <div className="text-xs" style={{ color: 'var(--fg-muted)' }}>{item.category}</div>
                      </td>
                      <td className="px-4 py-3 text-xs capitalize" style={{ color: 'var(--fg-secondary)' }}>
                        {item.item_type.replace('_', ' ')}
                      </td>
                      <td className="px-4 py-3 tabular text-xs" style={{ color: 'var(--fg-secondary)' }}>
                        {item.code_prefix ? `${item.code_prefix}-${item.next_seq}` : item.sku || '—'}
                      </td>
                      <td className="px-4 py-3 text-right tabular font-medium">
                        {formatMoney(item.unit_price, org.currency_symbol)}
                      </td>
                      {isAdmin && (
                        <td className="px-4 py-3 text-right tabular text-xs" style={{ color: 'var(--fg-muted)' }}>
                          {item.cost_price != null ? formatMoney(item.cost_price, org.currency_symbol) : '—'}
                        </td>
                      )}
                      {org.enabled_modules.inventory && (
                        <td className="px-4 py-3 text-right tabular text-xs">
                          {item.track_stock ? (
                            <span
                              className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-medium"
                              style={{
                                backgroundColor: lowStock ? 'var(--danger-soft)' : 'var(--bg-subtle)',
                                color: lowStock ? 'var(--danger)' : 'var(--fg-primary)',
                              }}
                            >
                              {lowStock && <AlertTriangle size={11} />}
                              {item.stock_qty}
                            </span>
                          ) : (
                            '—'
                          )}
                        </td>
                      )}
                      {isAdmin && (
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => {
                              setFieldErrors({});
                              setEditing({
                                id: item.id,
                                name: item.name,
                                sku: item.sku,
                                category: item.category,
                                item_type: item.item_type,
                                code_prefix: item.code_prefix,
                                next_seq: item.next_seq,
                                unit_price: item.unit_price,
                                cost_price: item.cost_price || 0,
                                tax_rate: item.tax_rate,
                                track_stock: item.track_stock,
                                stock_qty: item.stock_qty,
                                low_stock_alert: item.low_stock_alert,
                                measurement_keys: item.measurement_keys || [],
                                is_active: item.is_active,
                              });
                            }}
                            className="gb-btn gb-btn-ghost py-1 px-2 text-xs"
                          >
                            <Edit3 size={13} />
                            Edit
                          </button>
                        </td>
                      )}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
