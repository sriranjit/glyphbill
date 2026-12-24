import { useState } from 'react';
import { Check, Copy, ImagePlus, Save, Server } from 'lucide-react';
import { encodeSetupCode, loadConnectionConfig } from '../../core/connection';
import { BRAND_SWATCHES } from '../../core/presets';
import { useAppStore } from '../../core/store';
import type { EnabledModules } from '../../types/database';
import { StaffManagementPanel } from './StaffManagementPanel';

function compressLogo(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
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
      img.onerror = () => reject(new Error('Invalid image'));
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
  const [brandColor, setBrandColor] = useState(org?.brand_color || '#7C2D4F');
  const [logoUrl, setLogoUrl] = useState(org?.logo_url || '');
  const [invoiceFooter, setInvoiceFooter] = useState(org?.invoice_footer || '');
  const [modules, setModules] = useState<EnabledModules>(
    org?.enabled_modules || { tailoring: true, inventory: false, gst: false, thermal_print: true, job_slip: true },
  );
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  if (!org) return null;

  const conn = loadConnectionConfig();
  const setupCode = conn ? encodeSetupCode({ url: conn.url, anonKey: conn.anonKey, label: name || conn.label }) : '';

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    const res = await updateOrganization({
      name: name.trim() || org.name,
      tagline: tagline.trim(),
      owner_name: ownerName.trim(),
      phone: phone.trim(),
      email: email.trim(),
      upi_id: upiId.trim(),
      upi_name: name.trim() || org.name,
      gstin: gstin.trim(),
      address: address.trim(),
      currency_symbol: currencySymbol.trim() || '₹',
      brand_color: brandColor,
      logo_url: logoUrl,
      invoice_footer: invoiceFooter.trim(),
      enabled_modules: modules,
      gst_config: { ...org.gst_config, enabled: modules.gst },
    });
    setSaving(false);
    setFeedback(res.ok ? { kind: 'ok', text: 'White-label branding & modules saved.' } : { kind: 'err', text: res.error || 'Save failed.' });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Branding &amp; Workspace Settings</h1>
          <p className="mt-1 text-sm" style={{ color: 'var(--fg-muted)' }}>
            Customize logo, business details, accent color, and active modules for this workspace.
          </p>
        </div>

        <button type="submit" form="branding-settings-form" disabled={saving} className="gb-btn gb-btn-primary">
          <Save size={16} />
          {saving ? 'Saving…' : 'Save Changes'}
        </button>
      </div>

      {feedback && (
        <div
          className="rounded-lg px-4 py-2.5 text-sm font-medium"
          style={{
            backgroundColor: feedback.kind === 'ok' ? 'var(--success-soft)' : 'var(--danger-soft)',
            color: feedback.kind === 'ok' ? 'var(--success)' : 'var(--danger)',
          }}
        >
          {feedback.text}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Branding & Details */}
        <form id="branding-settings-form" onSubmit={handleSave} className="gb-card space-y-5 p-6 lg:col-span-7">
          <h2 className="text-base font-semibold">White-Label Identity</h2>

          <div className="flex flex-wrap items-center gap-4">
            <div
              className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-xl border"
              style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border)' }}
            >
              {logoUrl ? (
                <img src={logoUrl} alt="Shop logo" className="h-full w-full object-contain p-1" />
              ) : (
                <span className="text-sm font-bold" style={{ color: 'var(--fg-muted)' }}>
                  {(name || 'GB').slice(0, 2).toUpperCase()}
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <label className="gb-btn gb-btn-secondary text-xs">
                <ImagePlus size={14} />
                Change Logo
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/svg+xml"
                  className="hidden"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (f) setLogoUrl(await compressLogo(f));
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

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-sm font-medium">Business Name</label>
              <input value={name} onChange={(e) => setName(e.target.value)} className="gb-input" />
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-medium">Tagline</label>
              <input value={tagline} onChange={(e) => setTagline(e.target.value)} className="gb-input" />
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-medium">Owner Name</label>
              <input value={ownerName} onChange={(e) => setOwnerName(e.target.value)} className="gb-input" />
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-medium">Phone / WhatsApp</label>
              <input value={phone} onChange={(e) => setPhone(e.target.value)} className="gb-input tabular" />
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-medium">UPI ID</label>
              <input value={upiId} onChange={(e) => setUpiId(e.target.value)} className="gb-input tabular" />
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-medium">Email</label>
              <input value={email} onChange={(e) => setEmail(e.target.value)} className="gb-input" />
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-medium">GSTIN (Optional)</label>
              <input value={gstin} onChange={(e) => setGstin(e.target.value)} className="gb-input tabular uppercase" />
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-medium">Currency Symbol</label>
              <input value={currencySymbol} onChange={(e) => setCurrencySymbol(e.target.value)} className="gb-input tabular" />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1.5 block text-sm font-medium">Address</label>
              <textarea rows={2} value={address} onChange={(e) => setAddress(e.target.value)} className="gb-input" />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1.5 block text-sm font-medium">Invoice Footer Note</label>
              <input value={invoiceFooter} onChange={(e) => setInvoiceFooter(e.target.value)} className="gb-input" />
            </div>
          </div>

          <div>
            <label className="mb-2 block text-sm font-medium">Brand Accent Color</label>
            <div className="flex flex-wrap items-center gap-2.5">
              {BRAND_SWATCHES.map((s) => {
                const selected = brandColor.toLowerCase() === s.hex.toLowerCase();
                return (
                  <button
                    key={s.hex}
                    type="button"
                    onClick={() => setBrandColor(s.hex)}
                    title={s.name}
                    className="flex h-8 w-8 items-center justify-center rounded-full border-2 cursor-pointer"
                    style={{ backgroundColor: s.hex, borderColor: selected ? 'var(--fg-primary)' : 'transparent' }}
                  >
                    {selected && <Check size={14} color="#fff" />}
                  </button>
                );
              })}
              <input
                type="color"
                value={brandColor}
                onChange={(e) => setBrandColor(e.target.value)}
                className="h-8 w-10 cursor-pointer rounded border bg-transparent p-0.5"
                style={{ borderColor: 'var(--border-strong)' }}
              />
            </div>
          </div>
        </form>

        {/* Right Column: Modules + Device Pairing Code */}
        <div className="space-y-6 lg:col-span-5">
          <section className="gb-card space-y-3 p-6">
            <h2 className="text-base font-semibold">Enabled Modules</h2>
            {(
              [
                ['tailoring', 'Tailoring & Measurements'],
                ['inventory', 'Inventory & Stock Tracking'],
                ['gst', 'GST Calculation (CGST/SGST)'],
                ['thermal_print', '80mm Thermal Receipts'],
                ['job_slip', 'Workshop / Cutting Job Slips'],
              ] as const
            ).map(([key, label]) => (
              <label
                key={key}
                className="flex items-center justify-between rounded-lg border px-3.5 py-2.5 text-sm cursor-pointer"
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

          <section className="gb-card space-y-3 p-6">
            <div className="flex items-center gap-2 text-base font-semibold">
              <Server size={16} style={{ color: 'var(--accent)' }} />
              <span>Device Server Setup Code</span>
            </div>
            <p className="text-xs leading-relaxed" style={{ color: 'var(--fg-muted)' }}>
              Share this GlyphBill setup code with another shop PC or Android phone to link it to this Supabase server instantly.
            </p>
            {setupCode ? (
              <div className="flex gap-2">
                <input
                  readOnly
                  value={setupCode}
                  className="gb-input tabular text-xs"
                />
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard.writeText(setupCode);
                    setCopiedCode(true);
                    setTimeout(() => setCopiedCode(false), 2000);
                  }}
                  className="gb-btn gb-btn-secondary shrink-0 text-xs"
                >
                  {copiedCode ? <Check size={14} /> : <Copy size={14} />}
                  {copiedCode ? 'Copied' : 'Copy'}
                </button>
              </div>
            ) : (
              <p className="text-xs" style={{ color: 'var(--warning)' }}>
                Connect a Supabase project on the Sign In screen to generate a shareable GB1: setup code.
              </p>
            )}
          </section>

          <StaffManagementPanel />
        </div>
      </div>
    </div>
  );
}
