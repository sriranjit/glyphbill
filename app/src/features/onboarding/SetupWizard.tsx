import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ImagePlus,
  Moon,
  ReceiptText,
  Scissors,
  ShoppingBag,
  Sparkles,
  Sun,
  Wrench,
} from 'lucide-react';
import { applyBrandBranding } from '../../core/branding';
import { BRAND_SWATCHES, BUSINESS_PRESETS } from '../../core/presets';
import { useAppStore } from '../../core/store';
import {
  sanitizeDigits,
  validateBusinessName,
  validateEmail,
  validateMobile,
  validatePersonName,
  validatePrefix,
  validateUpiId,
} from '../../core/validation';
import type { BusinessPresetId, EnabledModules } from '../../types/database';

function readImageAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (file.type === 'image/svg+xml') {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Failed to read SVG logo'));
      reader.readAsDataURL(file);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxDim = 256;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result || ''));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/png', 0.9));
      };
      img.onerror = () => reject(new Error('Invalid image file'));
      img.src = String(reader.result || '');
    };
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.readAsDataURL(file);
  });
}

const PRESET_ICONS: Record<BusinessPresetId, typeof Scissors> = {
  tailoring: Scissors,
  hybrid: Sparkles,
  retail: ShoppingBag,
  service: Wrench,
};

export function SetupWizard() {
  const completeOnboarding = useAppStore((s) => s.completeOnboarding);
  const signOut = useAppStore((s) => s.signOut);
  const isPreviewMode = useAppStore((s) => s.isPreviewMode);
  const theme = useAppStore((s) => s.theme);
  const toggleTheme = useAppStore((s) => s.toggleTheme);

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Step 1 — White-Label Identity
  const [name, setName] = useState('');
  const [tagline, setTagline] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [brandColor, setBrandColor] = useState('#5B4EE6');
  const [logoUrl, setLogoUrl] = useState('');

  // Step 2 — Preset & Modules
  const [presetId, setPresetId] = useState<BusinessPresetId>('tailoring');
  const [modules, setModules] = useState<EnabledModules>(BUSINESS_PRESETS[0].modules);

  // Step 3 — Billing, UPI & Numbering
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [upiId, setUpiId] = useState('');
  const [currencySymbol, setCurrencySymbol] = useState('₹');
  const [numberingMode, setNumberingMode] = useState<'per_item' | 'global'>('per_item');
  const [invoicePrefix, setInvoicePrefix] = useState('INV');

  useEffect(() => {
    applyBrandBranding({ businessName: name || 'GlyphBill Setup', theme });
  }, [name, theme]);

  const activePreset = BUSINESS_PRESETS.find((p) => p.id === presetId) || BUSINESS_PRESETS[0];

  const handleSelectPreset = (id: BusinessPresetId) => {
    const preset = BUSINESS_PRESETS.find((p) => p.id === id);
    if (!preset) return;
    setPresetId(id);
    setModules({ ...preset.modules });
    setBrandColor(preset.defaultColor);
  };

  const handleLogoFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await readImageAsDataUrl(file);
      setLogoUrl(dataUrl);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load logo image.');
    }
  };

  const handleFinish = async () => {
    const nameErr = validateBusinessName(name);
    if (nameErr) {
      setError(nameErr);
      setStep(1);
      return;
    }
    if (ownerName.trim()) {
      const ownerErr = validatePersonName(ownerName, 'Owner name');
      if (ownerErr) {
        setError(ownerErr);
        setStep(1);
        return;
      }
    }
    const phoneErr = validateMobile(phone, false);
    if (phoneErr) {
      setError(phoneErr);
      return;
    }
    const emailErr = validateEmail(email, false);
    if (emailErr) {
      setError(emailErr);
      return;
    }
    const upiErr = validateUpiId(upiId);
    if (upiErr) {
      setError(upiErr);
      return;
    }
    const prefixErr = validatePrefix(invoicePrefix);
    if (prefixErr) {
      setError(prefixErr);
      return;
    }
    setSaving(true);
    setError(null);
    const slug = name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'my-shop';

    const result = await completeOnboarding({
      adminName: ownerName.trim() || 'Admin',
      seedItems: activePreset.seedItems,
      org: {
        slug,
        name: name.trim(),
        tagline: tagline.trim(),
        owner_name: ownerName.trim(),
        address: address.trim(),
        phone: phone.trim(),
        email: email.trim(),
        upi_id: upiId.trim(),
        upi_name: name.trim(),
        gstin: '',
        currency_symbol: currencySymbol.trim() || '₹',
        currency_code: currencySymbol.trim() === '$' ? 'USD' : 'INR',
        brand_color: brandColor,
        logo_url: logoUrl,
        signature_url: '',
        invoice_footer: 'Thank you for your business!',
        business_preset: presetId,
        enabled_modules: modules,
        numbering_config: {
          mode: numberingMode,
          invoice_prefix: invoicePrefix.trim().toUpperCase() || 'INV',
          next_invoice_seq: 1001,
          order_prefix: 'ORD',
          next_order_seq: 1001,
          customer_prefix: 'C',
          next_customer_seq: 1001,
        },
        gst_config: {
          enabled: modules.gst,
          default_rate: 5,
          inclusive: false,
        },
        addon_catalog: activePreset.addons,
        measurement_catalog: activePreset.measurements,
        workflow_stages: ['accepted', 'cutting', 'stitching', 'ready', 'delivered'],
        staff_permissions: {
          can_view_history: true,
          max_discount_pct: 10,
        },
      },
    });

    setSaving(false);
    if (!result.ok) {
      setError(result.error || 'Setup failed.');
    }
  };

  const toggleModule = (key: keyof EnabledModules) => {
    setModules((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  return (
    <div className="min-h-screen flex flex-col" style={{ backgroundColor: 'var(--bg-canvas)' }}>
      {/* Top Bar */}
      <header
        className="flex items-center justify-between px-6 py-4"
        style={{ backgroundColor: 'var(--bg-surface)', borderBottom: '1px solid var(--border)' }}
      >
        <div className="flex items-center gap-3">
          <div
            className="flex h-8 w-8 items-center justify-center rounded-lg"
            style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
          >
            <ReceiptText size={16} />
          </div>
          <div>
            <div className="text-sm font-semibold">GlyphBill Workspace Setup</div>
            <div className="text-xs" style={{ color: 'var(--fg-muted)' }}>
              {isPreviewMode ? 'Local Preview Mode — changes stay in this browser' : 'First-run organization setup'}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleTheme}
            className="gb-btn gb-btn-ghost p-2"
            aria-label="Toggle color theme"
          >
            {theme === 'light' ? <Moon size={16} /> : <Sun size={16} />}
          </button>
          <button type="button" onClick={() => void signOut()} className="gb-btn gb-btn-ghost text-xs">
            Back to Sign In
          </button>
        </div>
      </header>

      {/* Main Content + Live White-Label Preview */}
      <main className="mx-auto grid w-full max-w-6xl flex-1 gap-8 p-6 lg:grid-cols-12 lg:p-10">
        {/* Left Wizard Column */}
        <section className="space-y-6 lg:col-span-7">
          {/* Stepper */}
          <div className="flex items-center gap-2 text-xs font-medium">
            {[
              { id: 1 as const, label: 'Identity & Logo' },
              { id: 2 as const, label: 'Business Modules' },
              { id: 3 as const, label: 'Billing & UPI' },
            ].map((s, idx) => {
              const active = step === s.id;
              const done = step > s.id;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setStep(s.id)}
                  className="flex items-center gap-2 rounded-full px-3 py-1.5 border cursor-pointer transition-colors"
                  style={{
                    backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-surface)',
                    borderColor: active ? 'var(--accent)' : 'var(--border)',
                    color: active ? 'var(--accent)' : 'var(--fg-secondary)',
                  }}
                >
                  <span
                    className="flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-semibold tabular"
                    style={{
                      backgroundColor: done || active ? 'var(--accent)' : 'var(--bg-subtle)',
                      color: done || active ? 'var(--accent-fg)' : 'var(--fg-muted)',
                    }}
                  >
                    {done ? <Check size={12} /> : idx + 1}
                  </span>
                  <span>{s.label}</span>
                </button>
              );
            })}
          </div>

          {step === 1 && (
            <div className="gb-card space-y-5 p-6">
              <div>
                <h1 className="text-xl font-semibold">Customize your business identity</h1>
                <p className="mt-1 text-sm" style={{ color: 'var(--fg-muted)' }}>
                  Your logo, shop name, and brand color appear across the workspace, invoices, and job slips.
                </p>
              </div>

              {/* Logo upload */}
              <div className="flex flex-wrap items-center gap-4">
                <div
                  className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-xl border"
                  style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border)' }}
                >
                  {logoUrl ? (
                    <img src={logoUrl} alt="Business logo preview" className="h-full w-full object-contain p-1" />
                  ) : (
                    <ImagePlus size={22} style={{ color: 'var(--fg-muted)' }} />
                  )}
                </div>
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2">
                    <label className="gb-btn gb-btn-secondary text-xs">
                      <ImagePlus size={14} />
                      Upload Logo (PNG / SVG)
                      <input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" className="hidden" onChange={handleLogoFile} />
                    </label>
                    {logoUrl && (
                      <button
                        type="button"
                        onClick={() => setLogoUrl('')}
                        className="gb-btn gb-btn-ghost text-xs"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                  <p className="text-xs" style={{ color: 'var(--fg-muted)' }}>
                    Automatically resized for fast local caching and crisp invoice headers.
                  </p>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="mb-1.5 block text-sm font-medium">Business Name *</label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g., Dazzling Charm, Sri Murugan Textiles"
                    className="gb-input"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-sm font-medium">Tagline / Subtitle</label>
                  <input
                    type="text"
                    value={tagline}
                    onChange={(e) => setTagline(e.target.value)}
                    placeholder="e.g., Ladies Designer · Since 1990"
                    className="gb-input"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-sm font-medium">Owner / Admin Name</label>
                  <input
                    type="text"
                    value={ownerName}
                    onChange={(e) => setOwnerName(e.target.value)}
                    placeholder="e.g., Manikandan Madhavan"
                    className="gb-input"
                  />
                </div>
              </div>

              <div>
                <label className="mb-2 block text-sm font-medium">Brand Accent Color</label>
                <div className="flex flex-wrap items-center gap-2.5">
                  {BRAND_SWATCHES.map((swatch) => {
                    const selected = brandColor.toLowerCase() === swatch.hex.toLowerCase();
                    return (
                      <button
                        key={swatch.hex}
                        type="button"
                        onClick={() => setBrandColor(swatch.hex)}
                        title={swatch.name}
                        className="flex h-8 w-8 items-center justify-center rounded-full border-2 cursor-pointer transition-transform"
                        style={{
                          backgroundColor: swatch.hex,
                          borderColor: selected ? 'var(--fg-primary)' : 'transparent',
                          transform: selected ? 'scale(1.08)' : 'none',
                        }}
                      >
                        {selected && <Check size={14} color="#FFFFFF" />}
                      </button>
                    );
                  })}
                  <label
                    className="flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs border cursor-pointer"
                    style={{ borderColor: 'var(--border-strong)', backgroundColor: 'var(--bg-subtle)' }}
                  >
                    <input
                      type="color"
                      value={brandColor}
                      onChange={(e) => setBrandColor(e.target.value)}
                      className="h-4 w-4 cursor-pointer border-0 bg-transparent p-0"
                    />
                    <span className="tabular">{brandColor.toUpperCase()}</span>
                  </label>
                </div>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="gb-card space-y-5 p-6">
              <div>
                <h1 className="text-xl font-semibold">Choose business preset &amp; modules</h1>
                <p className="mt-1 text-sm" style={{ color: 'var(--fg-muted)' }}>
                  Only enabled modules appear in your navigation and billing form. You can change these anytime in Settings.
                </p>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                {BUSINESS_PRESETS.map((preset) => {
                  const Icon = PRESET_ICONS[preset.id];
                  const selected = presetId === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => handleSelectPreset(preset.id)}
                      className="flex flex-col items-start gap-2 rounded-xl border p-4 text-left cursor-pointer transition-colors"
                      style={{
                        backgroundColor: selected ? 'var(--accent-soft)' : 'var(--bg-surface)',
                        borderColor: selected ? 'var(--accent)' : 'var(--border)',
                      }}
                    >
                      <div className="flex w-full items-center justify-between">
                        <Icon size={18} style={{ color: selected ? 'var(--accent)' : 'var(--fg-secondary)' }} />
                        {selected && <Check size={16} style={{ color: 'var(--accent)' }} />}
                      </div>
                      <div className="text-sm font-semibold">{preset.title}</div>
                      <div className="text-xs leading-relaxed" style={{ color: 'var(--fg-secondary)' }}>
                        {preset.summary}
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="space-y-2.5 pt-2">
                <div className="text-sm font-medium">Fine-tune active modules</div>
                {(
                  [
                    ['tailoring', 'Tailoring & Measurements', '24 tailor measurements, family fit profiles, add-ons & workflow stages'],
                    ['inventory', 'Inventory & Stock Tracking', 'Track stock quantities and low-stock alerts on retail items'],
                    ['gst', 'GST / Tax Calculation', 'CGST & SGST breakdown on A4 and thermal bills'],
                    ['thermal_print', '80mm Thermal Receipts', 'Compact receipt layout for counter thermal printers'],
                    ['job_slip', 'Workshop / Cutting Job Slips', 'Price-free job tickets with QR codes for mobile scanning'],
                  ] as const
                ).map(([key, title, desc]) => (
                  <label
                    key={key}
                    className="flex items-center justify-between gap-4 rounded-lg border px-3.5 py-2.5 cursor-pointer"
                    style={{ borderColor: 'var(--border)', backgroundColor: 'var(--bg-subtle)' }}
                  >
                    <div>
                      <div className="text-sm font-medium">{title}</div>
                      <div className="text-xs" style={{ color: 'var(--fg-muted)' }}>{desc}</div>
                    </div>
                    <input
                      type="checkbox"
                      checked={modules[key]}
                      onChange={() => toggleModule(key)}
                      className="h-4 w-4 accent-[var(--accent)]"
                    />
                  </label>
                ))}
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="gb-card space-y-5 p-6">
              <div>
                <h1 className="text-xl font-semibold">Invoice contact, UPI &amp; numbering</h1>
                <p className="mt-1 text-sm" style={{ color: 'var(--fg-muted)' }}>
                  Used to populate customer bills, dynamic UPI QR codes, and WhatsApp summaries.
                </p>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-sm font-medium">Shop Phone / WhatsApp (10 digits)</label>
                  <input
                    type="tel"
                    inputMode="numeric"
                    maxLength={10}
                    value={phone}
                    onChange={(e) => setPhone(sanitizeDigits(e.target.value, 10))}
                    placeholder="e.g., 8072147037"
                    className="gb-input tabular"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-sm font-medium">UPI ID (for Invoice QR)</label>
                  <input
                    type="text"
                    value={upiId}
                    onChange={(e) => setUpiId(e.target.value)}
                    placeholder="e.g., shopname@okaxis"
                    className="gb-input tabular"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-sm font-medium">Business Email</label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="billing@yourshop.com"
                    className="gb-input"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-sm font-medium">Currency Symbol</label>
                  <input
                    type="text"
                    value={currencySymbol}
                    onChange={(e) => setCurrencySymbol(e.target.value)}
                    placeholder="₹"
                    className="gb-input tabular"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1.5 block text-sm font-medium">Shop Address</label>
                  <textarea
                    rows={2}
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="Street, Complex, City - Pincode"
                    className="gb-input"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-sm font-medium">Order Numbering Style</label>
                  <select
                    value={numberingMode}
                    onChange={(e) => setNumberingMode(e.target.value as 'per_item' | 'global')}
                    className="gb-input"
                  >
                    <option value="per_item">Per-Item Prefix (e.g., BL-101, CH-101)</option>
                    <option value="global">Single Global Sequence (e.g., ORD-1001)</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1.5 block text-sm font-medium">Invoice Prefix</label>
                  <input
                    type="text"
                    maxLength={6}
                    value={invoicePrefix}
                    onChange={(e) => setInvoicePrefix(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                    placeholder="INV"
                    className="gb-input tabular uppercase"
                  />
                </div>
              </div>
            </div>
          )}

          {error && (
            <div
              className="rounded-lg px-4 py-2.5 text-sm font-medium"
              style={{ backgroundColor: 'var(--danger-soft)', color: 'var(--danger)' }}
            >
              {error}
            </div>
          )}

          <div className="flex items-center justify-between">
            <button
              type="button"
              disabled={step === 1}
              onClick={() => setStep((s) => (s > 1 ? ((s - 1) as 1 | 2 | 3) : s))}
              className="gb-btn gb-btn-secondary"
            >
              <ArrowLeft size={16} />
              Previous
            </button>

            {step < 3 ? (
              <button
                type="button"
                onClick={() => {
                  if (step === 1 && !name.trim()) {
                    setError('Enter your business name to continue.');
                    return;
                  }
                  setError(null);
                  setStep((s) => (s + 1) as 1 | 2 | 3);
                }}
                className="gb-btn gb-btn-primary"
              >
                Continue
                <ArrowRight size={16} />
              </button>
            ) : (
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleFinish()}
                className="gb-btn gb-btn-primary"
              >
                <Check size={16} />
                {saving ? 'Creating Workspace…' : 'Launch Workspace'}
              </button>
            )}
          </div>
        </section>

        {/* Right Live Branded Invoice & App Header Preview */}
        <aside className="lg:col-span-5">
          <div className="sticky top-6 space-y-4">
            <div className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--fg-muted)' }}>
              Live White-Label Preview
            </div>

            {/* Mini App Header Preview */}
            <div className="gb-card overflow-hidden">
              <div
                className="flex items-center justify-between px-4 py-3"
                style={{ backgroundColor: 'var(--bg-sidebar)', borderBottom: '1px solid var(--border)' }}
              >
                <div className="flex items-center gap-2.5">
                  <div
                    className="flex h-9 w-9 items-center justify-center overflow-hidden rounded-lg"
                    style={{
                      backgroundColor: logoUrl ? 'var(--bg-surface)' : 'var(--accent)',
                      color: 'var(--accent-fg)',
                      border: logoUrl ? '1px solid var(--border)' : 'none',
                    }}
                  >
                    {logoUrl ? (
                      <img src={logoUrl} alt="Logo" className="h-full w-full object-contain p-0.5" />
                    ) : (
                      <span className="text-xs font-bold">{(name || 'GB').slice(0, 2).toUpperCase()}</span>
                    )}
                  </div>
                  <div>
                    <div className="text-sm font-semibold leading-tight">{name || 'Your Business Name'}</div>
                    <div className="text-[11px]" style={{ color: 'var(--fg-muted)' }}>
                      {tagline || 'Custom Billing Workspace'}
                    </div>
                  </div>
                </div>
                <span
                  className="rounded-full px-2.5 py-0.5 text-[11px] font-medium"
                  style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                >
                  Admin
                </span>
              </div>

              {/* Mini Invoice Sheet */}
              <div className="p-5 space-y-4">
                <div className="flex items-start justify-between gap-4 pb-3" style={{ borderBottom: '1px solid var(--border)' }}>
                  <div className="space-y-0.5">
                    <div className="text-xs font-semibold" style={{ color: 'var(--accent)' }}>
                      {invoicePrefix.toUpperCase() || 'INV'}-1001
                    </div>
                    <div className="text-xs" style={{ color: 'var(--fg-secondary)' }}>
                      {ownerName || 'Owner Name'}
                    </div>
                    <div className="text-[11px]" style={{ color: 'var(--fg-muted)' }}>
                      {address || 'Shop Address, City'}
                    </div>
                  </div>
                  <div className="text-right text-[11px] tabular" style={{ color: 'var(--fg-muted)' }}>
                    <div>{phone || '+91 98765 43210'}</div>
                    {upiId && <div>UPI: {upiId}</div>}
                  </div>
                </div>

                <div className="space-y-2 text-xs">
                  {activePreset.seedItems.slice(0, 3).map((item, i) => (
                    <div key={item.name} className="flex items-center justify-between">
                      <span style={{ color: 'var(--fg-secondary)' }}>
                        {item.code_prefix ? (
                          <span className="tabular mr-1.5 font-medium" style={{ color: 'var(--fg-primary)' }}>
                            {item.code_prefix}-{item.next_seq + i}
                          </span>
                        ) : null}
                        {item.name}
                      </span>
                      <span className="tabular font-medium">
                        {currencySymbol || '₹'}{item.unit_price.toFixed(2)}
                      </span>
                    </div>
                  ))}
                </div>

                <div
                  className="flex items-center justify-between rounded-lg px-3 py-2 text-xs font-semibold"
                  style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                >
                  <span>Sample Bill Total</span>
                  <span className="tabular">
                    {currencySymbol || '₹'}
                    {activePreset.seedItems
                      .slice(0, 3)
                      .reduce((s, x) => s + x.unit_price, 0)
                      .toFixed(2)}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </aside>
      </main>
    </div>
  );
}
