import { useCallback, useEffect, useState } from 'react';
import { Edit3, Phone, Plus, Ruler, Save, Search, UserPlus, X } from 'lucide-react';
import {
  listCustomers,
  listMeasurementProfiles,
  saveCustomer,
  saveMeasurementProfile,
} from '../../core/dataService';
import { DEFAULT_TAILORING_MEASUREMENTS } from '../../core/presets';
import { useAppStore } from '../../core/store';
import type { Customer, MeasurementProfile } from '../../types/database';

export function CustomersView() {
  const org = useAppStore((s) => s.organization);
  const [search, setSearch] = useState('');
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<Customer | null>(null);
  const [profiles, setProfiles] = useState<MeasurementProfile[]>([]);

  const [editingCustomer, setEditingCustomer] = useState<Partial<Customer> | null>(null);
  const [editingProfile, setEditingProfile] = useState<{
    id?: number;
    profile_name: string;
    relation: string;
    is_default: boolean;
    measurements: Record<string, string>;
  } | null>(null);

  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const loadList = useCallback(async (q: string) => {
    setLoading(true);
    try {
      const rows = await listCustomers(q);
      setCustomers(rows);
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Failed to load customers');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => void loadList(search), 180);
    return () => clearTimeout(t);
  }, [search, loadList]);

  useEffect(() => {
    if (!selected || !org?.enabled_modules.tailoring) {
      setProfiles([]);
      return;
    }
    void listMeasurementProfiles(selected.id).then(setProfiles).catch(() => setProfiles([]));
  }, [selected, org?.enabled_modules.tailoring]);

  const measurementCatalog =
    org?.measurement_catalog?.length ? org.measurement_catalog : DEFAULT_TAILORING_MEASUREMENTS;

  const handleSaveCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCustomer?.name?.trim()) return;
    setSaving(true);
    setMsg(null);
    try {
      const saved = await saveCustomer({ ...editingCustomer, name: editingCustomer.name.trim() });
      setEditingCustomer(null);
      setSelected(saved);
      await loadList(search);
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected || !editingProfile) return;
    setSaving(true);
    setMsg(null);
    try {
      await saveMeasurementProfile({
        id: editingProfile.id,
        customer_id: selected.id,
        profile_name: editingProfile.profile_name,
        relation: editingProfile.relation,
        measurements: editingProfile.measurements,
        is_default: editingProfile.is_default,
      });
      setEditingProfile(null);
      setProfiles(await listMeasurementProfiles(selected.id));
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Failed to save measurement profile');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Customers</h1>
          <p className="mt-0.5 text-sm" style={{ color: 'var(--fg-muted)' }}>
            Manage customer contact records{org?.enabled_modules.tailoring ? ' and saved family measurement profiles' : ''}.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setEditingProfile(null);
            setEditingCustomer({ name: '', mobile: '', gender: 'Female', address: '', email: '', notes: '' });
          }}
          className="gb-btn gb-btn-primary"
        >
          <UserPlus size={16} />
          Add Customer
        </button>
      </div>

      {msg && (
        <div
          className="rounded-lg px-4 py-2.5 text-sm"
          style={{ backgroundColor: 'var(--danger-soft)', color: 'var(--danger)' }}
        >
          {msg}
        </div>
      )}

      {/* Inline Create/Edit Customer Form */}
      {editingCustomer && (
        <form onSubmit={handleSaveCustomer} className="gb-card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold">
              {editingCustomer.id ? 'Edit Customer' : 'New Customer'}
            </h2>
            <button type="button" onClick={() => setEditingCustomer(null)} className="gb-btn gb-btn-ghost p-1.5">
              <X size={16} />
            </button>
          </div>

          <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium">Customer Name *</label>
              <input
                required
                value={editingCustomer.name || ''}
                onChange={(e) => setEditingCustomer({ ...editingCustomer, name: e.target.value })}
                placeholder="Full name"
                className="gb-input"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Mobile / WhatsApp</label>
              <input
                type="tel"
                value={editingCustomer.mobile || ''}
                onChange={(e) => setEditingCustomer({ ...editingCustomer, mobile: e.target.value.replace(/[^0-9+]/g, '') })}
                placeholder="10-digit mobile number"
                className="gb-input tabular"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Gender</label>
              <select
                value={editingCustomer.gender || ''}
                onChange={(e) => setEditingCustomer({ ...editingCustomer, gender: e.target.value })}
                className="gb-input"
              >
                <option value="">Not specified</option>
                <option value="Female">Female</option>
                <option value="Male">Male</option>
                <option value="Other">Other</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Email</label>
              <input
                type="email"
                value={editingCustomer.email || ''}
                onChange={(e) => setEditingCustomer({ ...editingCustomer, email: e.target.value })}
                className="gb-input"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium">Address</label>
              <input
                value={editingCustomer.address || ''}
                onChange={(e) => setEditingCustomer({ ...editingCustomer, address: e.target.value })}
                className="gb-input"
              />
            </div>
            <div className="sm:col-span-2 lg:col-span-3">
              <label className="mb-1 block text-xs font-medium">Notes</label>
              <input
                value={editingCustomer.notes || ''}
                onChange={(e) => setEditingCustomer({ ...editingCustomer, notes: e.target.value })}
                placeholder="Preferred fit, delivery notes, or family reference"
                className="gb-input"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setEditingCustomer(null)} className="gb-btn gb-btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="gb-btn gb-btn-primary">
              <Save size={15} />
              {saving ? 'Saving…' : 'Save Customer'}
            </button>
          </div>
        </form>
      )}

      {/* Master-Detail Customer Workspace */}
      <div className="grid gap-5 lg:grid-cols-12">
        {/* Left List */}
        <section className="gb-card overflow-hidden lg:col-span-5">
          <div className="p-3" style={{ borderBottom: '1px solid var(--border)' }}>
            <div className="relative">
              <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2" style={{ color: 'var(--fg-muted)' }} />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by name, phone, or code…"
                className="gb-input pl-9"
              />
            </div>
          </div>

          <div className="max-h-[62vh] divide-y overflow-y-auto" style={{ borderColor: 'var(--border)' }}>
            {loading ? (
              <div className="space-y-3 p-4">
                {[1, 2, 3].map((n) => (
                  <div key={n} className="h-12 rounded-lg animate-pulse" style={{ backgroundColor: 'var(--bg-subtle)' }} />
                ))}
              </div>
            ) : customers.length === 0 ? (
              <div className="p-8 text-center text-sm" style={{ color: 'var(--fg-muted)' }}>
                No customers found yet. Click <strong>Add Customer</strong> or create one right while booking a bill.
              </div>
            ) : (
              customers.map((c) => {
                const active = selected?.id === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      setSelected(c);
                      setEditingProfile(null);
                    }}
                    className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left bg-transparent border-0 cursor-pointer transition-colors"
                    style={{
                      backgroundColor: active ? 'var(--accent-soft)' : 'transparent',
                    }}
                  >
                    <div className="min-w-0">
                      <div className="truncate font-medium" style={{ color: active ? 'var(--accent)' : 'var(--fg-primary)' }}>
                        {c.name}
                      </div>
                      <div className="mt-0.5 flex items-center gap-2 text-xs tabular" style={{ color: 'var(--fg-muted)' }}>
                        <span>{c.customer_code}</span>
                        {c.mobile && (
                          <span className="inline-flex items-center gap-1">
                            <Phone size={11} />
                            {c.mobile}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </section>

        {/* Right Detail & Family Measurement Profiles */}
        <section className="space-y-5 lg:col-span-7">
          {!selected ? (
            <div className="gb-card p-10 text-center text-sm" style={{ color: 'var(--fg-muted)' }}>
              Select a customer on the left to view contact details{org?.enabled_modules.tailoring ? ' and manage their saved measurement profiles' : ''}.
            </div>
          ) : (
            <>
              <div className="gb-card p-5 space-y-3">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <h2 className="text-lg font-semibold">{selected.name}</h2>
                    <div className="mt-0.5 text-xs tabular" style={{ color: 'var(--fg-muted)' }}>
                      {selected.customer_code} {selected.mobile ? `· ${selected.mobile}` : ''}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setEditingCustomer(selected)}
                    className="gb-btn gb-btn-secondary text-xs"
                  >
                    <Edit3 size={14} />
                    Edit
                  </button>
                </div>

                <div className="grid gap-2 text-sm sm:grid-cols-2" style={{ color: 'var(--fg-secondary)' }}>
                  {selected.address && <div><strong>Address:</strong> {selected.address}</div>}
                  {selected.email && <div><strong>Email:</strong> {selected.email}</div>}
                  {selected.notes && <div className="sm:col-span-2"><strong>Notes:</strong> {selected.notes}</div>}
                </div>
              </div>

              {org?.enabled_modules.tailoring && (
                <div className="gb-card p-5 space-y-4">
                  <div className="flex items-center justify-between gap-3">
                    <h3 className="flex items-center gap-2 text-base font-semibold">
                      <Ruler size={16} style={{ color: 'var(--accent)' }} />
                      Saved Measurement Profiles
                    </h3>
                    <button
                      type="button"
                      onClick={() =>
                        setEditingProfile({
                          profile_name: profiles.length === 0 ? 'Self' : '',
                          relation: profiles.length === 0 ? 'Self' : 'Daughter',
                          is_default: profiles.length === 0,
                          measurements: {},
                        })
                      }
                      className="gb-btn gb-btn-secondary text-xs"
                    >
                      <Plus size={14} />
                      Add Profile
                    </button>
                  </div>

                  {editingProfile && (
                    <form
                      onSubmit={handleSaveProfile}
                      className="rounded-xl border p-4 space-y-4"
                      style={{ borderColor: 'var(--border-strong)', backgroundColor: 'var(--bg-subtle)' }}
                    >
                      <div className="grid gap-3 sm:grid-cols-3">
                        <div>
                          <label className="mb-1 block text-xs font-medium">Profile Name *</label>
                          <input
                            required
                            value={editingProfile.profile_name}
                            onChange={(e) => setEditingProfile({ ...editingProfile, profile_name: e.target.value })}
                            placeholder="e.g., Self, Daughter - Divya"
                            className="gb-input"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-xs font-medium">Relation</label>
                          <input
                            value={editingProfile.relation}
                            onChange={(e) => setEditingProfile({ ...editingProfile, relation: e.target.value })}
                            placeholder="Self / Daughter / Sister"
                            className="gb-input"
                          />
                        </div>
                        <label className="flex items-end gap-2 pb-2 text-xs font-medium cursor-pointer">
                          <input
                            type="checkbox"
                            checked={editingProfile.is_default}
                            onChange={(e) => setEditingProfile({ ...editingProfile, is_default: e.target.checked })}
                            className="h-4 w-4 accent-[var(--accent)]"
                          />
                          Default fit for auto-fill
                        </label>
                      </div>

                      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4">
                        {measurementCatalog.map((m) => (
                          <div key={m.key}>
                            <label className="mb-1 block text-[11px] font-medium truncate" title={m.label}>
                              <span className="tabular font-semibold" style={{ color: 'var(--accent)' }}>{m.code}</span>{' '}
                              <span style={{ color: 'var(--fg-muted)' }}>{m.label}</span>
                            </label>
                            <input
                              type="text"
                              value={editingProfile.measurements[m.key] || ''}
                              onChange={(e) =>
                                setEditingProfile({
                                  ...editingProfile,
                                  measurements: { ...editingProfile.measurements, [m.key]: e.target.value },
                                })
                              }
                              placeholder="—"
                              className="gb-input tabular py-1.5 text-xs"
                            />
                          </div>
                        ))}
                      </div>

                      <div className="flex justify-end gap-2">
                        <button type="button" onClick={() => setEditingProfile(null)} className="gb-btn gb-btn-secondary text-xs">
                          Cancel
                        </button>
                        <button type="submit" disabled={saving} className="gb-btn gb-btn-primary text-xs">
                          <Save size={14} />
                          Save Profile
                        </button>
                      </div>
                    </form>
                  )}

                  {profiles.length === 0 && !editingProfile ? (
                    <p className="text-sm" style={{ color: 'var(--fg-muted)' }}>
                      No measurement profiles saved yet. Add a profile here or save measurements automatically during booking.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {profiles.map((p) => {
                        const entries = Object.entries(p.measurements || {}).filter(([, v]) => v);
                        return (
                          <div
                            key={p.id}
                            className="rounded-xl border p-4 space-y-2.5"
                            style={{ borderColor: 'var(--border)' }}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2">
                                <span className="font-semibold text-sm">{p.profile_name}</span>
                                <span className="text-xs" style={{ color: 'var(--fg-muted)' }}>({p.relation})</span>
                                {p.is_default && (
                                  <span
                                    className="rounded-full px-2 py-0.5 text-[10px] font-semibold"
                                    style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                                  >
                                    Default
                                  </span>
                                )}
                              </div>
                              <button
                                type="button"
                                onClick={() =>
                                  setEditingProfile({
                                    id: p.id,
                                    profile_name: p.profile_name,
                                    relation: p.relation,
                                    is_default: p.is_default,
                                    measurements: { ...p.measurements },
                                  })
                                }
                                className="gb-btn gb-btn-ghost py-1 px-2 text-xs"
                              >
                                <Edit3 size={13} />
                                Edit
                              </button>
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              {entries.map(([k, v]) => {
                                const def = measurementCatalog.find((m) => m.key === k);
                                return (
                                  <span
                                    key={k}
                                    className="rounded-md px-2 py-1 text-xs tabular"
                                    style={{ backgroundColor: 'var(--bg-subtle)', border: '1px solid var(--border)' }}
                                  >
                                    <strong>{def?.code || k}:</strong> {v}
                                  </span>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </section>
      </div>
    </div>
  );
}
