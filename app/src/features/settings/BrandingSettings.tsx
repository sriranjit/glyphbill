import { useState } from 'react';
import { Check, ImagePlus, Save, Shield } from 'lucide-react';
import { NumericInput } from '../../components/NumericInput';
import { BRAND_SWATCHES } from '../../core/presets';
import { useAppStore } from '../../core/store';
import {
  sanitizeDigits,
  validateBusinessName,
  validateEmail,
  validateGstin,
  validateMobile,
  validatePercent,
  validatePersonName,
  validateUpiId,
} from '../../core/validation';
import type { EnabledModules } from '../../types/database';
import { StaffManagementPanel } from './StaffManagementPanel';

function compressLogo(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (file.size > 4 * 1024 * 1024) {
      reject(new Error('Logo image must be smaller than 4 MB.'));
      return;
    }
    if (file.type === 'image/svg+xml') {
      const r = new FileReader();
      r.onload = () => resolve(String(r.result || ''));
      r.onerror = () => reject(new Error('Failed to read SVG'));
      r.readAsDataURL(file);
      return;
    }
    const r = new FileReader();
    r.onload = () => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, 256 / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) return resolve(String(r.result || ''));
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/png', 0.9));
      };
      img.onerror = () => reject(new Error('Invalid image file'));
      img.src = String(r.result || '');
    };
    r.onerror = () => reject(new Error('Failed to read file'));
    r.readAsDataURL(file);
  });
}

export function BrandingSettings() {
  const org = useAppStore((s) => s.organization);
  const updateOrganization = useAppStore((s) => s.updateOrganization);

  const [name, setName] = useState(org?.name || '');
  const [tagline, setTagline] = useState(org?.tagline || '');
  const [ownerName, setOwnerName] = useState(org?.owner_name || '');
  const [phone, setPhone] = useState(org?.phone || '');
  const [email, setEmail] = useState(org?.email || '');
  const [upiId, setUpiId] = useState(org?.upi_id || '');
  const [gstin, setGstin] = useState(org?.gstin || '');
  const [address, setAddress] = useState(org?.address || '');
  const [currencySymbol, setCurrencySymbol] = useState(org?.currency_symbol || '₹');
  const [brandColor, setBrandColor] = useState(org?.brand_color || '#0D9488');
  const [logoUrl, setLogoUrl] = useState(org?.logo_url || '');
  const [invoiceFooter, setInvoiceFooter] = useState(org?.invoice_footer || '');
  const [modules, setModules] = useState<EnabledModules>(
    org?.enabled_modules || { tailoring: true, inventory: false, gst: false, thermal_print: true, job_slip: true },
  );
  const [maxStaffDiscount, setMaxStaffDiscount] = useState<number>(
    org?.staff_permissions?.max_discount_pct ?? 10,
  );
  const [staffViewHistory, setStaffViewHistory] = useState<boolean>(
    org?.staff_permissions?.can_view_history ?? true,
  );

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  if (!org) return null;

  const clearErr = (key: string) => {
    if (fieldErrors[key]) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    const errs: Record<string, string> = {};
    const nameErr = validateBusinessName(name);
    if (nameErr) errs.name = nameErr;
    if (ownerName.trim()) {
      const ownerErr = validatePersonName(ownerName, 'Owner name');
      if (ownerErr) errs.ownerName = ownerErr;
    }
    const phoneErr = validateMobile(phone, false);
    if (phoneErr) errs.phone = phoneErr;
    const emailErr = validateEmail(email, false);
    if (emailErr) errs.email = emailErr;
    const upiErr = validateUpiId(upiId);
    if (upiErr) errs.upiId = upiErr;
    const gstinErr = validateGstin(gstin);
    if (gstinErr) errs.gstin = gstinErr;
    const discErr = validatePercent(maxStaffDiscount, 100, 'Max staff discount');
    if (discErr) errs.maxStaffDiscount = discErr;
    if (!currencySymbol.trim() || currencySymbol.trim().length > 4) {
      errs.currencySymbol = 'Enter 1–4 currency characters.';
    }

    if (Object.keys(errs).length > 0) {
      setFieldErrors(errs);
      setFeedback({ kind: 'err', text: 'Please fix the highlighted validation errors before saving.' });
      return;
    }

    setSaving(true);
    const res = await updateOrganization({
      name: name.trim(),
      tagline: tagline.trim(),
      owner_name: ownerName.trim(),
      phone: sanitizeDigits(phone, 10),
      email: email.trim().toLowerCase(),
      upi_id: upiId.trim(),
      upi_name: name.trim(),
      gstin: gstin.trim().toUpperCase(),
      address: address.trim(),
      currency_symbol: currencySymbol.trim() || '₹',
      brand_color: brandColor,
      logo_url: logoUrl,
      invoice_footer: invoiceFooter.trim(),
      enabled_modules: modules,
      gst_config: { ...org.gst_config, enabled: modules.gst },
      staff_permissions: {
        can_view_history: staffViewHistory,
        max_discount_pct: maxStaffDiscount,
      },
    });
    setSaving(false);
    setFeedback(
      res.ok
        ? { kind: 'ok', text: 'Business details, modules, and staff rules saved.' }
        : { kind: 'err', text: res.error || 'Save failed.' },
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Business Settings &amp; Users</h1>
          <p className="mt-0.5 text-xs" style={{ color: 'var(--fg-muted)' }}>
            Customize your shop logo, contact details, UPI QR, active modules, staff limits, and user accounts.
          </p>
        </div>

        <button type="submit" form="branding-settings-form" disabled={saving} className="gb-btn gb-btn-primary">
          <Save size={15} />
          {saving ? 'Saving…' : 'Save Changes'}
        </button>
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

      <div className="grid gap-5 lg:grid-cols-12">
        {/* Left Column: Shop Identity Form */}
        <form id="branding-settings-form" onSubmit={handleSave} noValidate className="gb-card space-y-5 p-5 lg:col-span-7">
          <h2 className="text-sm font-semibold">Shop Logo &amp; Invoice Identity</h2>

          <div className="flex flex-wrap items-center gap-4">
            <div
              className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-xl border"
              style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border)' }}
            >
              {logoUrl ? (
                <img src={logoUrl} alt="Shop logo" className="h-full w-full object-contain bg-white p-1" />
              ) : (
                <span className="text-sm font-bold" style={{ color: 'var(--fg-muted)' }}>
                  {(name || 'GB').slice(0, 2).toUpperCase()}
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <label className="gb-btn gb-btn-secondary text-xs">
                <ImagePlus size={14} />
                Upload Logo
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/svg+xml"
                  className="hidden"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    try {
                      setLogoUrl(await compressLogo(f));
                    } catch (err) {
                      setFeedback({ kind: 'err', text: err instanceof Error ? err.message : 'Logo upload failed' });
                    }
                  }}
                />
              </label>
              {logoUrl && (
                <button type="button" onClick={() => setLogoUrl('')} className="gb-btn gb-btn-ghost text-xs">
                  Remove
                </button>
              )}
            </div>
          </div>

          <div className="grid gap-3.5 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium">Business Name *</label>
              <input
                value={name}
                maxLength={100}
                placeholder="Enter business name"
                onChange={(e) => {
                  setName(e.target.value);
                  clearErr('name');
                }}
                className={`gb-input ${fieldErrors.name ? 'gb-input-error' : ''}`}
              />
              {fieldErrors.name && <p className="gb-field-error">{fieldErrors.name}</p>}
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium">Tagline</label>
              <input
                value={tagline}
                maxLength={80}
                placeholder="Short subtitle"
                onChange={(e) => setTagline(e.target.value)}
                className="gb-input"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium">Owner Name</label>
              <input
                value={ownerName}
                maxLength={80}
                placeholder="Enter owner name"
                onChange={(e) => {
                  setOwnerName(e.target.value);
                  clearErr('ownerName');
                }}
                className={`gb-input ${fieldErrors.ownerName ? 'gb-input-error' : ''}`}
              />
              {fieldErrors.ownerName && <p className="gb-field-error">{fieldErrors.ownerName}</p>}
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium">Phone Number</label>
              <input
                type="tel"
                inputMode="numeric"
                maxLength={10}
                value={phone}
                onChange={(e) => {
                  setPhone(sanitizeDigits(e.target.value, 10));
                  clearErr('phone');
                }}
                placeholder="10-digit mobile"
                className={`gb-input tabular ${fieldErrors.phone ? 'gb-input-error' : ''}`}
              />
              {fieldErrors.phone && <p className="gb-field-error">{fieldErrors.phone}</p>}
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium">UPI ID</label>
              <input
                value={upiId}
                onChange={(e) => {
                  setUpiId(e.target.value.replace(/\s/g, ''));
                  clearErr('upiId');
                }}
                placeholder="name@upi"
                className={`gb-input tabular ${fieldErrors.upiId ? 'gb-input-error' : ''}`}
              />
              {fieldErrors.upiId && <p className="gb-field-error">{fieldErrors.upiId}</p>}
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium">Email</label>
              <input
                type="email"
                value={email}
                placeholder="name@business.com"
                onChange={(e) => {
                  setEmail(e.target.value);
                  clearErr('email');
                }}
                className={`gb-input ${fieldErrors.email ? 'gb-input-error' : ''}`}
              />
              {fieldErrors.email && <p className="gb-field-error">{fieldErrors.email}</p>}
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium">GSTIN</label>
              <input
                maxLength={15}
                value={gstin}
                onChange={(e) => {
                  setGstin(e.target.value.toUpperCase().replace(/[^0-9A-Z]/g, ''));
                  clearErr('gstin');
                }}
                placeholder="15-character GSTIN"
                className={`gb-input tabular uppercase placeholder:normal-case ${fieldErrors.gstin ? 'gb-input-error' : ''}`}
              />
              {fieldErrors.gstin && <p className="gb-field-error">{fieldErrors.gstin}</p>}
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium">Currency Symbol</label>
              <input
                maxLength={4}
                value={currencySymbol}
                placeholder="₹"
                onChange={(e) => {
                  setCurrencySymbol(e.target.value);
                  clearErr('currencySymbol');
                }}
                className={`gb-input tabular ${fieldErrors.currencySymbol ? 'gb-input-error' : ''}`}
              />
              {fieldErrors.currencySymbol && <p className="gb-field-error">{fieldErrors.currencySymbol}</p>}
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium">Address</label>
              <textarea
                rows={2}
                maxLength={250}
                placeholder="Shop address, city, pincode"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="gb-input"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium">Invoice Footer Note</label>
              <input
                maxLength={200}
                placeholder="Printed at the bottom of bills"
                value={invoiceFooter}
                onChange={(e) => setInvoiceFooter(e.target.value)}
                className="gb-input"
              />
            </div>
          </div>

          <div>
            <label className="mb-2 block text-xs font-medium">Printed A4 Invoice Accent Color</label>
            <div className="flex flex-wrap items-center gap-2">
              {[{ name: 'GlyphBill Emerald', hex: '#0D9488' }, ...BRAND_SWATCHES].map((s) => {
                const selected = brandColor.toLowerCase() === s.hex.toLowerCase();
                return (
                  <button
                    key={s.hex}
                    type="button"
                    onClick={() => setBrandColor(s.hex)}
                    title={s.name}
                    className="flex h-7 w-7 items-center justify-center rounded-full border-2 cursor-pointer"
                    style={{ backgroundColor: s.hex, borderColor: selected ? 'var(--fg-primary)' : 'transparent' }}
                  >
                    {selected && <Check size={13} color="#fff" />}
                  </button>
                );
              })}
              <input
                type="color"
                value={brandColor}
                onChange={(e) => setBrandColor(e.target.value)}
                className="h-7 w-9 cursor-pointer rounded border bg-transparent p-0.5"
                style={{ borderColor: 'var(--border-strong)' }}
              />
            </div>
          </div>
        </form>

        {/* Right Column: Modules + Staff Rules + User Accounts */}
        <div className="space-y-5 lg:col-span-5">
          <section className="gb-card space-y-2.5 p-5">
            <h2 className="text-sm font-semibold">Enabled Modules</h2>
            {(
              [
                ['tailoring', 'Tailoring & Measurements'],
                ['inventory', 'Inventory & Stock Tracking'],
                ['gst', 'GST Tax Calculation'],
                ['thermal_print', '80mm Thermal Receipts'],
                ['job_slip', 'Workshop Cutting Job Slips'],
              ] as const
            ).map(([key, label]) => (
              <label
                key={key}
                className="flex items-center justify-between rounded-lg border px-3 py-2 text-xs cursor-pointer"
                style={{ borderColor: 'var(--border)', backgroundColor: 'var(--bg-subtle)' }}
              >
                <span>{label}</span>
                <input
                  type="checkbox"
                  checked={modules[key]}
                  onChange={() => setModules((m) => ({ ...m, [key]: !m[key] }))}
                  className="h-4 w-4 accent-[var(--accent)]"
                />
              </label>
            ))}
          </section>

          {/* Staff Access & Discount Rules */}
          <section className="gb-card space-y-3 p-5">
            <div className="flex items-center gap-2">
              <Shield size={15} style={{ color: 'var(--accent)' }} />
              <h2 className="text-sm font-semibold">Staff Role Rules</h2>
            </div>

            <div className="flex items-center justify-between gap-3">
              <div>
                <label className="block text-xs font-medium">Max Staff Discount</label>
                <p className="text-[11px]" style={{ color: 'var(--fg-muted)' }}>
                  Admins can apply any discount; staff are capped here.
                </p>
              </div>
              <div className="w-24 shrink-0">
                <NumericInput
                  size="sm"
                  allowDecimal={false}
                  maxLength={3}
                  align="right"
                  suffix="%"
                  placeholder="0"
                  value={maxStaffDiscount}
                  onChange={(v) => {
                    setMaxStaffDiscount(v);
                    clearErr('maxStaffDiscount');
                  }}
                  hasError={Boolean(fieldErrors.maxStaffDiscount)}
                  ariaLabel="Max staff discount percentage"
                />
              </div>
            </div>
            {fieldErrors.maxStaffDiscount && <p className="gb-field-error">{fieldErrors.maxStaffDiscount}</p>}

            <label
              className="flex items-center justify-between rounded-lg border px-3 py-2 text-xs cursor-pointer"
              style={{ borderColor: 'var(--border)', backgroundColor: 'var(--bg-subtle)' }}
            >
              <span>Allow Staff to view Completed History</span>
              <input
                type="checkbox"
                checked={staffViewHistory}
                onChange={(e) => setStaffViewHistory(e.target.checked)}
                className="h-4 w-4 accent-[var(--accent)]"
              />
            </label>

            <p className="text-[11px] leading-relaxed" style={{ color: 'var(--fg-muted)' }}>
              Enforced automatically: Staff cannot access Analytics, Cash Book, Cost Prices, Settings, User Accounts, Invoice Cancellation, or Refunds.
            </p>
          </section>

          <StaffManagementPanel />
        </div>
      </div>
    </div>
  );
}
