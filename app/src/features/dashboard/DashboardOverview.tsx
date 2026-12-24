import { ArrowRight, CheckCircle2, Palette, PlusCircle, Scissors, ShoppingBag } from 'lucide-react';
import { useAppStore } from '../../core/store';

export function DashboardOverview() {
  const org = useAppStore((s) => s.organization);
  const profile = useAppStore((s) => s.profile);
  const setActiveNav = useAppStore((s) => s.setActiveNav);
  const previewItems = useAppStore((s) => s.previewItems);

  if (!org || !profile) return null;

  const isAdmin = profile.role === 'admin' || profile.role === 'super_admin';
  const activeModules = Object.entries(org.enabled_modules)
    .filter(([, on]) => on)
    .map(([k]) => k.replace('_', ' '));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            {org.name}
          </h1>
          <p className="mt-1 text-sm" style={{ color: 'var(--fg-muted)' }}>
            Signed in as <strong>{profile.full_name}</strong> ({profile.role.replace('_', ' ')}) ·{' '}
            Preset: <span className="capitalize">{org.business_preset}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {isAdmin && (
            <button
              type="button"
              onClick={() => setActiveNav('settings')}
              className="gb-btn gb-btn-secondary"
            >
              <Palette size={16} />
              Customize Branding
            </button>
          )}
          <button
            type="button"
            onClick={() => setActiveNav('new_bill')}
            className="gb-btn gb-btn-primary"
          >
            <PlusCircle size={16} />
            {org.enabled_modules.tailoring ? 'New Order / Bill' : 'New Bill'}
          </button>
        </div>
      </div>

      {/* Active Modules Strip */}
      <div className="gb-card flex flex-wrap items-center justify-between gap-4 p-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold uppercase tracking-wide" style={{ color: 'var(--fg-muted)' }}>
            Active Modules:
          </span>
          {activeModules.map((mod) => (
            <span
              key={mod}
              className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium capitalize"
              style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
            >
              <CheckCircle2 size={12} />
              {mod}
            </span>
          ))}
        </div>
        <span className="text-xs tabular" style={{ color: 'var(--fg-muted)' }}>
          Invoice Prefix: {org.numbering_config.invoice_prefix}-{org.numbering_config.next_invoice_seq}
        </span>
      </div>

      {/* Starter Catalog Preview & Phase 1 Status */}
      <div className="grid gap-6 lg:grid-cols-12">
        <section className="gb-card p-6 space-y-4 lg:col-span-7">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold flex items-center gap-2">
              {org.enabled_modules.tailoring ? <Scissors size={16} /> : <ShoppingBag size={16} />}
              Configured Starter Catalog
            </h2>
            <span className="text-xs tabular" style={{ color: 'var(--fg-muted)' }}>
              {previewItems.length} items
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm border-collapse">
              <thead>
                <tr style={{ borderBottom: '1px solid var(--border)', color: 'var(--fg-muted)' }}>
                  <th className="py-2 pr-4 font-medium">Item</th>
                  <th className="py-2 pr-4 font-medium">Category</th>
                  <th className="py-2 pr-4 font-medium">Prefix / SKU</th>
                  <th className="py-2 text-right font-medium">Rate</th>
                </tr>
              </thead>
              <tbody>
                {previewItems.map((item) => (
                  <tr key={item.name} style={{ borderBottom: '1px solid var(--border)' }}>
                    <td className="py-2.5 pr-4 font-medium">{item.name}</td>
                    <td className="py-2.5 pr-4" style={{ color: 'var(--fg-secondary)' }}>{item.category}</td>
                    <td className="py-2.5 pr-4 tabular text-xs" style={{ color: 'var(--fg-muted)' }}>
                      {item.code_prefix ? `${item.code_prefix}-${item.next_seq}` : item.sku || '—'}
                    </td>
                    <td className="py-2.5 text-right tabular font-medium">
                      {org.currency_symbol}{item.unit_price.toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="gb-card p-6 space-y-4 lg:col-span-5">
          <h2 className="text-base font-semibold">Phase 1 Foundation Ready</h2>
          <p className="text-sm leading-relaxed" style={{ color: 'var(--fg-secondary)' }}>
            Your white-label identity, multi-tenant PostgreSQL schema, Row-Level Security policies,
            atomic billing RPCs, and adaptive UI shell are now wired.
          </p>
          <ul className="space-y-2 text-xs" style={{ color: 'var(--fg-secondary)' }}>
            <li className="flex items-center gap-2">
              <ArrowRight size={13} style={{ color: 'var(--accent)' }} />
              <span><strong>Next (Phase 2):</strong> Customer CRM, Multi-Order / POS Billing Form, Tailoring Measurements, Workflow Stepper &amp; Partial Payments.</span>
            </li>
            <li className="flex items-center gap-2">
              <ArrowRight size={13} style={{ color: 'var(--accent)' }} />
              <span><strong>Phase 3:</strong> Vector A4 &amp; 80mm Thermal PDFs, Dynamic UPI QR, Tailor Job Slips, WhatsApp Share &amp; Day-End Cash Book.</span>
            </li>
            <li className="flex items-center gap-2">
              <ArrowRight size={13} style={{ color: 'var(--accent)' }} />
              <span><strong>Phase 4–5:</strong> Offline Dexie Queue, Automated Encrypted Desktop Backups, Electron &amp; Android APK Packaging.</span>
            </li>
          </ul>
        </section>
      </div>
    </div>
  );
}
