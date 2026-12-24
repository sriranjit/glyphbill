import { useCallback, useEffect, useState } from 'react';
import { Building2, CheckCircle2, Plus, RefreshCw, ShieldAlert } from 'lucide-react';
import { getSupabaseClient } from '../../core/connection';
import { BUSINESS_PRESETS } from '../../core/presets';
import { useAppStore } from '../../core/store';
import type { BusinessPresetId, Organization } from '../../types/database';

export function TenantsView() {
  const profile = useAppStore((s) => s.profile);
  const isSuperAdmin = profile?.role === 'super_admin';

  const [orgs, setOrgs] = useState<Organization[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);

  const [bizName, setBizName] = useState('');
  const [tagline, setTagline] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [phone, setPhone] = useState('');
  const [upiId, setUpiId] = useState('');
  const [presetId, setPresetId] = useState<BusinessPresetId>('tailoring');
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPassword, setAdminPassword] = useState('');

  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const load = useCallback(async () => {
    if (!isSuperAdmin) return;
    setLoading(true);
    try {
      const sb = getSupabaseClient();
      if (!sb) return;
      const { data, error } = await sb.from('organizations').select('*').order('created_at', { ascending: false });
      if (error) throw new Error(error.message);
      setOrgs((data || []) as Organization[]);
    } catch (err) {
      setMsg({ kind: 'err', text: err instanceof Error ? err.message : 'Unable to load businesses' });
    } finally {
      setLoading(false);
    }
  }, [isSuperAdmin]);

  useEffect(() => {
    void load();
  }, [load]);

  if (!isSuperAdmin) {
    return (
      <div className="gb-card p-6 flex items-center gap-3 text-sm" style={{ color: 'var(--danger)' }}>
        <ShieldAlert size={18} />
        <span>Only Platform Super Admin can onboard or manage tenant businesses.</span>
      </div>
    );
  }

  const handleOnboard = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      const sb = getSupabaseClient();
      if (!sb) throw new Error('Not connected');
      const preset = BUSINESS_PRESETS.find((p) => p.id === presetId) || BUSINESS_PRESETS[0];
      const { data, error } = await sb.functions.invoke('onboard-business', {
        body: {
          admin_email: adminEmail.trim(),
          admin_password: adminPassword,
          admin_name: ownerName.trim() || bizName.trim(),
          organization: {
            name: bizName.trim(),
            tagline: tagline.trim(),
            owner_name: ownerName.trim(),
            phone: phone.trim(),
            upi_id: upiId.trim(),
            business_preset: preset.id,
            enabled_modules: preset.modules,
            addon_catalog: preset.addons,
            measurement_catalog: preset.measurements,
          },
        },
      });
      if (error) throw new Error(error.message);
      if (data?.error) throw new Error(String(data.error));

      setShowCreate(false);
      setBizName('');
      setTagline('');
      setOwnerName('');
      setPhone('');
      setUpiId('');
      setAdminEmail('');
      setAdminPassword('');
      setMsg({
        kind: 'ok',
        text: `Business "${data.organization.name}" onboarded! Their Admin can now sign in directly on GlyphBill and load their workspace automatically.`,
      });
      await load();
    } catch (err) {
      setMsg({
        kind: 'err',
        text:
          err instanceof Error
            ? `${err.message} (Ensure Supabase Edge Function "onboard-business" is deployed.)`
            : 'Onboarding failed',
      });
    } finally {
      setBusy(false);
    }
  };

  const toggleActive = async (org: Organization) => {
    const sb = getSupabaseClient();
    if (!sb) return;
    setBusy(true);
    const { error } = await sb.from('organizations').update({ is_active: !org.is_active }).eq('id', org.id);
    setBusy(false);
    if (error) {
      setMsg({ kind: 'err', text: error.message });
    } else {
      await load();
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Customer Businesses (Multi-Tenant)</h1>
          <p className="mt-0.5 text-xs" style={{ color: 'var(--fg-muted)' }}>
            All customers connect automatically to your single GlyphBill Supabase backend and load only their own isolated business workspace on login.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button type="button" onClick={() => void load()} className="gb-btn gb-btn-secondary">
            <RefreshCw size={14} />
            Refresh
          </button>
          <button type="button" onClick={() => setShowCreate((v) => !v)} className="gb-btn gb-btn-primary">
            <Plus size={15} />
            Onboard New Business
          </button>
        </div>
      </div>

      {msg && (
        <div
          className="rounded-lg px-4 py-2.5 text-xs font-medium"
          style={{
            backgroundColor: msg.kind === 'ok' ? 'var(--success-soft)' : 'var(--danger-soft)',
            color: msg.kind === 'ok' ? 'var(--success)' : 'var(--danger)',
          }}
        >
          {msg.text}
        </div>
      )}

      {showCreate && (
        <form onSubmit={handleOnboard} className="gb-card p-5 space-y-4">
          <h2 className="text-sm font-semibold">Provision New Customer Business</h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium">Business Name *</label>
              <input required value={bizName} onChange={(e) => setBizName(e.target.value)} placeholder="e.g., Dazzling Charm" className="gb-input" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Tagline</label>
              <input value={tagline} onChange={(e) => setTagline(e.target.value)} placeholder="e.g., Ladies Designer · Since 1990" className="gb-input" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Business Preset</label>
              <select value={presetId} onChange={(e) => setPresetId(e.target.value as BusinessPresetId)} className="gb-input">
                {BUSINESS_PRESETS.map((p) => (
                  <option key={p.id} value={p.id}>{p.title}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Owner / Admin Name</label>
              <input value={ownerName} onChange={(e) => setOwnerName(e.target.value)} className="gb-input" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Phone</label>
              <input value={phone} onChange={(e) => setPhone(e.target.value)} className="gb-input tabular" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">UPI ID</label>
              <input value={upiId} onChange={(e) => setUpiId(e.target.value)} className="gb-input tabular" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Shop Admin Login Email *</label>
              <input required type="email" value={adminEmail} onChange={(e) => setAdminEmail(e.target.value)} placeholder="owner@client.com" className="gb-input" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Initial Admin Password *</label>
              <input required type="password" minLength={6} value={adminPassword} onChange={(e) => setAdminPassword(e.target.value)} placeholder="6+ characters" className="gb-input" />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowCreate(false)} className="gb-btn gb-btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={busy} className="gb-btn gb-btn-primary">
              <CheckCircle2 size={14} />
              {busy ? 'Creating…' : 'Create Business & Admin Login'}
            </button>
          </div>
        </form>
      )}

      <div className="gb-card overflow-hidden">
        <table className="w-full text-left text-xs border-collapse">
          <thead>
            <tr style={{ borderBottom: '1px solid var(--border)', backgroundColor: 'var(--bg-subtle)', color: 'var(--fg-muted)' }}>
              <th className="px-4 py-2.5 font-medium">Business</th>
              <th className="px-4 py-2.5 font-medium">Preset</th>
              <th className="px-4 py-2.5 font-medium">Owner &amp; Phone</th>
              <th className="px-4 py-2.5 font-medium">Status</th>
              <th className="px-4 py-2.5 text-right font-medium">Action</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center" style={{ color: 'var(--fg-muted)' }}>
                  Loading businesses…
                </td>
              </tr>
            ) : orgs.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center" style={{ color: 'var(--fg-muted)' }}>
                  No businesses found.
                </td>
              </tr>
            ) : (
              orgs.map((o) => (
                <tr key={o.id} style={{ borderBottom: '1px solid var(--border)' }}>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2.5">
                      {o.logo_url ? (
                        <img src={o.logo_url} alt={o.name} className="h-7 w-7 rounded object-contain bg-[var(--bg-subtle)] p-0.5" />
                      ) : (
                        <Building2 size={16} style={{ color: 'var(--accent)' }} />
                      )}
                      <div>
                        <div className="font-semibold text-[13px]">{o.name}</div>
                        <div style={{ color: 'var(--fg-muted)' }}>{o.tagline || o.slug}</div>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3 capitalize" style={{ color: 'var(--fg-secondary)' }}>{o.business_preset}</td>
                  <td className="px-4 py-3">
                    <div>{o.owner_name || '—'}</div>
                    <div className="tabular" style={{ color: 'var(--fg-muted)' }}>{o.phone || '—'}</div>
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className="rounded-full px-2 py-0.5 text-[11px] font-semibold"
                      style={{
                        backgroundColor: o.is_active ? 'var(--success-soft)' : 'var(--danger-soft)',
                        color: o.is_active ? 'var(--success)' : 'var(--danger)',
                      }}
                    >
                      {o.is_active ? 'Active' : 'Paused'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void toggleActive(o)}
                      className="gb-btn gb-btn-secondary py-1 px-2.5 text-xs"
                    >
                      {o.is_active ? 'Pause' : 'Activate'}
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
