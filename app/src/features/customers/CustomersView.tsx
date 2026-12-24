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
import {
  blockInvalidNumberKeys,
  sanitizeDigits,
  validateAge,
  validateEmail,
  validateGstin,
  validateMeasurementValue,
  validateMobile,
  validatePersonName,
} from '../../core/validation';
import type { Customer, MeasurementProfile } from '../../types/database';

export function CustomersView() {
  const org = useAppStore((s) => s.organization);
  const [search, setSearch] = useState('');
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<Customer | null>(null);
  const [profiles, setProfiles] = useState<MeasurementProfile[]>([]);

  const [editingCustomer, setEditingCustomer] = useState<Partial<Customer> | null>(null);
  const [custErrors, setCustErrors] = useState<Record<string, string>>({});

  const [editingProfile, setEditingProfile] = useState<{
    id?: number;
    profile_name: string;
    relation: string;
    is_default: boolean;
    measurements: Record<string, string>;
  } | null>(null);
  const [profileErrors, setProfileErrors] = useState<Record<string, string>>({});

  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const loadList = useCallback(async (q: string) => {
    setLoading(true);
    try {
      const rows = await listCustomers(q);
      setCustomers(rows);
    } catch (err) {
      setMsg({ kind: 'err', text: err instanceof Error ? err.message : 'Failed to load customers' });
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

  const clearCustErr = (key: string) => {
    if (custErrors[key]) {
      setCustErrors((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
  };

  const handleSaveCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCustomer) return;

    const errs: Record<string, string> = {};
    const nameErr = validatePersonName(editingCustomer.name || '', 'Customer name');
    if (nameErr) errs.name = nameErr;
    const mobileErr = validateMobile(editingCustomer.mobile || '', false);
    if (mobileErr) errs.mobile = mobileErr;
    const ageErr = validateAge(editingCustomer.age);
    if (ageErr) errs.age = ageErr;
    const emailErr = validateEmail(editingCustomer.email || '', false);
    if (emailErr) errs.email = emailErr;
    const gstinErr = validateGstin(editingCustomer.gstin || '');
    if (gstinErr) errs.gstin = gstinErr;

    if (Object.keys(errs).length > 0) {
      setCustErrors(errs);
      return;
    }

    setSaving(true);
    setMsg(null);
    try {
      const saved = await saveCustomer({
        ...editingCustomer,
        name: (editingCustomer.name || '').trim(),
      });
      setEditingCustomer(null);
      setCustErrors({});
      setSelected(saved);
      setMsg({ kind: 'ok', text: `Customer "${saved.name}" saved.` });
      await loadList(search);
    } catch (err) {
      setMsg({ kind: 'err', text: err instanceof Error ? err.message : 'Save failed' });
    } finally {
      setSaving(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected || !editingProfile) return;

    const errs: Record<string, string> = {};
    if (!editingProfile.profile_name.trim()) {
      errs.profile_name = 'Profile name is required.';
    } else if (editingProfile.profile_name.trim().length > 60) {
      errs.profile_name = 'Keep profile name under 60 characters.';
    }

    let filledCount = 0;
    for (const [k, v] of Object.entries(editingProfile.measurements)) {
      const val = String(v ?? '').trim();
      if (val) {
        filledCount++;
        const mErr = validateMeasurementValue(val);
        if (mErr) errs[`m_${k}`] = mErr;
      }
    }
    if (filledCount === 0) {
      errs._form = 'Enter at least one measurement value before saving.';
    }

    if (Object.keys(errs).length > 0) {
      setProfileErrors(errs);
      return;
    }

    setSaving(true);
    setMsg(null);
    try {
      await saveMeasurementProfile({
        id: editingProfile.id,
        customer_id: selected.id,
        profile_name: editingProfile.profile_name.trim(),
        relation: editingProfile.relation.trim() || 'Self',
        measurements: editingProfile.measurements,
        is_default: editingProfile.is_default,
      });
      setEditingProfile(null);
      setProfileErrors({});
      setMsg({ kind: 'ok', text: 'Measurement profile saved.' });
      setProfiles(await listMeasurementProfiles(selected.id));
    } catch (err) {
      setMsg({ kind: 'err', text: err instanceof Error ? err.message : 'Failed to save measurement profile' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Customers</h1>
          <p className="mt-0.5 text-xs" style={{ color: 'var(--fg-muted)' }}>
            Manage customer contact records{org?.enabled_modules.tailoring ? ' and saved family measurement profiles' : ''}.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setEditingProfile(null);
            setCustErrors({});
            setMsg(null);
            setEditingCustomer({ name: '', mobile: '', gender: 'Female', age: null, address: '', email: '', gstin: '', notes: '' });
          }}
          className="gb-btn gb-btn-primary"
        >
          <UserPlus size={15} />
          Add Customer
        </button>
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

      {/* Inline Create/Edit Customer Form */}
      {editingCustomer && (
        <form onSubmit={handleSaveCustomer} noValidate className="gb-card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold">
              {editingCustomer.id ? 'Edit Customer' : 'New Customer'}
            </h2>
            <button
              type="button"
              onClick={() => {
                setEditingCustomer(null);
                setCustErrors({});
              }}
              className="gb-btn gb-btn-ghost p-1.5"
            >
              <X size={16} />
            </button>
          </div>

          <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium">Customer Name *</label>
              <input
                value={editingCustomer.name || ''}
                onChange={(e) => {
                  setEditingCustomer({ ...editingCustomer, name: e.target.value });
                  clearCustErr('name');
                }}
                placeholder="Full name"
                maxLength={80}
                className={`gb-input ${custErrors.name ? 'gb-input-error' : ''}`}
              />
              {custErrors.name && <p className="gb-field-error">{custErrors.name}</p>}
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium">Mobile / WhatsApp (10 digits)</label>
              <input
                type="tel"
                inputMode="numeric"
                maxLength={10}
                value={editingCustomer.mobile || ''}
                onChange={(e) => {
                  setEditingCustomer({ ...editingCustomer, mobile: sanitizeDigits(e.target.value, 10) });
                  clearCustErr('mobile');
                }}
                placeholder="9876543210"
                className={`gb-input tabular ${custErrors.mobile ? 'gb-input-error' : ''}`}
              />
              {custErrors.mobile && <p className="gb-field-error">{custErrors.mobile}</p>}
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="mb-1 block text-xs font-medium">Gender</label>
                <select
                  value={editingCustomer.gender || ''}
                  onChange={(e) => setEditingCustomer({ ...editingCustomer, gender: e.target.value })}
                  className="gb-input"
                >
                  <option value="">Not set</option>
                  <option value="Female">Female</option>
                  <option value="Male">Male</option>
                  <option value="Other">Other</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Age</label>
                <input
                  type="number"
                  min={1}
                  max={120}
                  step={1}
                  onKeyDown={(e) => blockInvalidNumberKeys(e, false)}
                  value={editingCustomer.age ?? ''}
                  onChange={(e) => {
                    const raw = e.target.value;
                    setEditingCustomer({
                      ...editingCustomer,
                      age: raw === '' ? null : parseInt(raw, 10),
                    });
                    clearCustErr('age');
                  }}
                  placeholder="Years"
                  className={`gb-input tabular ${custErrors.age ? 'gb-input-error' : ''}`}
                />
                {custErrors.age && <p className="gb-field-error">{custErrors.age}</p>}
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium">Email</label>
              <input
                type="email"
                value={editingCustomer.email || ''}
                onChange={(e) => {
                  setEditingCustomer({ ...editingCustomer, email: e.target.value });
                  clearCustErr('email');
                }}
                placeholder="name@example.com"
                className={`gb-input ${custErrors.email ? 'gb-input-error' : ''}`}
              />
              {custErrors.email && <p className="gb-field-error">{custErrors.email}</p>}
            </div>

            {org?.gst_config.enabled && (
              <div>
                <label className="mb-1 block text-xs font-medium">Customer GSTIN</label>
                <input
                  maxLength={15}
                  value={editingCustomer.gstin || ''}
                  onChange={(e) => {
                    setEditingCustomer({ ...editingCustomer, gstin: e.target.value.toUpperCase().replace(/[^0-9A-Z]/g, '') });
                    clearCustErr('gstin');
                  }}
                  placeholder="33ABCDE1234F1Z5"
                  className={`gb-input tabular uppercase ${custErrors.gstin ? 'gb-input-error' : ''}`}
                />
                {custErrors.gstin && <p className="gb-field-error">{custErrors.gstin}</p>}
              </div>
            )}

            <div className={org?.gst_config.enabled ? '' : 'sm:col-span-2'}>
              <label className="mb-1 block text-xs font-medium">Address</label>
              <input
                value={editingCustomer.address || ''}
                onChange={(e) => setEditingCustomer({ ...editingCustomer, address: e.target.value })}
                placeholder="Street, area, city"
                maxLength={200}
                className="gb-input"
              />
            </div>

            <div className="sm:col-span-2 lg:col-span-3">
              <label className="mb-1 block text-xs font-medium">Notes</label>
              <input
                value={editingCustomer.notes || ''}
                onChange={(e) => setEditingCustomer({ ...editingCustomer, notes: e.target.value })}
                placeholder="Preferred fit, delivery notes, or family reference"
                maxLength={250}
                className="gb-input"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setEditingCustomer(null);
                setCustErrors({});
              }}
              className="gb-btn gb-btn-secondary"
            >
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
                      setProfileErrors({});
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
                      {selected.customer_code}
                      {selected.mobile ? ` · ${selected.mobile}` : ''}
                      {selected.gender ? ` · ${selected.gender}` : ''}
                      {selected.age ? ` · ${selected.age} yrs` : ''}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setCustErrors({});
                      setEditingCustomer(selected);
                    }}
                    className="gb-btn gb-btn-secondary text-xs"
                  >
                    <Edit3 size={14} />
                    Edit
                  </button>
                </div>

                <div className="grid gap-2 text-xs sm:grid-cols-2" style={{ color: 'var(--fg-secondary)' }}>
                  {selected.address && <div><strong>Address:</strong> {selected.address}</div>}
                  {selected.email && <div><strong>Email:</strong> {selected.email}</div>}
                  {selected.gstin && <div className="tabular"><strong>GSTIN:</strong> {selected.gstin}</div>}
                  {selected.notes && <div className="sm:col-span-2"><strong>Notes:</strong> {selected.notes}</div>}
                </div>
              </div>

              {org?.enabled_modules.tailoring && (
                <div className="gb-card p-5 space-y-4">
                  <div className="flex items-center justify-between gap-3">
                    <h3 className="flex items-center gap-2 text-sm font-semibold">
                      <Ruler size={15} style={{ color: 'var(--accent)' }} />
                      Saved Measurement Profiles
                    </h3>
                    <button
                      type="button"
                      onClick={() => {
                        setProfileErrors({});
                        setEditingProfile({
                          profile_name: profiles.length === 0 ? 'Self' : '',
                          relation: profiles.length === 0 ? 'Self' : 'Daughter',
                          is_default: profiles.length === 0,
                          measurements: {},
                        });
                      }}
                      className="gb-btn gb-btn-secondary text-xs"
                    >
                      <Plus size={14} />
                      Add Profile
                    </button>
                  </div>

                  {editingProfile && (
                    <form
                      onSubmit={handleSaveProfile}
                      noValidate
                      className="rounded-xl border p-4 space-y-4"
                      style={{ borderColor: 'var(--border-strong)', backgroundColor: 'var(--bg-subtle)' }}
                    >
                      {profileErrors._form && (
                        <div className="rounded-lg px-3 py-2 text-xs font-medium" style={{ backgroundColor: 'var(--danger-soft)', color: 'var(--danger)' }}>
                          {profileErrors._form}
                        </div>
                      )}

                      <div className="grid gap-3 sm:grid-cols-3">
                        <div>
                          <label className="mb-1 block text-xs font-medium">Profile Name *</label>
                          <input
                            value={editingProfile.profile_name}
                            onChange={(e) => {
                              setEditingProfile({ ...editingProfile, profile_name: e.target.value });
                              setProfileErrors((prev) => {
                                const next = { ...prev };
                                delete next.profile_name;
                                return next;
                              });
                            }}
                            placeholder="e.g., Self, Daughter - Divya"
                            maxLength={60}
                            className={`gb-input ${profileErrors.profile_name ? 'gb-input-error' : ''}`}
                          />
                          {profileErrors.profile_name && <p className="gb-field-error">{profileErrors.profile_name}</p>}
                        </div>
                        <div>
                          <label className="mb-1 block text-xs font-medium">Relation</label>
                          <input
                            value={editingProfile.relation}
                            onChange={(e) => setEditingProfile({ ...editingProfile, relation: e.target.value })}
                            placeholder="Self / Daughter / Sister"
                            maxLength={40}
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
                        {measurementCatalog.map((m) => {
                          const errKey = `m_${m.key}`;
                          return (
                            <div key={m.key}>
                              <label className="mb-1 block text-[11px] font-medium truncate" title={m.label}>
                                <span className="tabular font-semibold" style={{ color: 'var(--accent)' }}>{m.code}</span>{' '}
                                <span style={{ color: 'var(--fg-muted)' }}>{m.label}</span>
                              </label>
                              <input
                                type="text"
                                inputMode="decimal"
                                value={editingProfile.measurements[m.key] || ''}
                                onChange={(e) => {
                                  const cleaned = e.target.value.replace(/[^0-9./\s]/g, '').slice(0, 8);
                                  setEditingProfile({
                                    ...editingProfile,
                                    measurements: { ...editingProfile.measurements, [m.key]: cleaned },
                                  });
                                  setProfileErrors((prev) => {
                                    const next = { ...prev };
                                    delete next[errKey];
                                    delete next._form;
                                    return next;
                                  });
                                }}
                                placeholder="e.g. 14.5"
                                className={`gb-input tabular py-1.5 text-xs ${profileErrors[errKey] ? 'gb-input-error' : ''}`}
                              />
                              {profileErrors[errKey] && <p className="gb-field-error">{profileErrors[errKey]}</p>}
                            </div>
                          );
                        })}
                      </div>

                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingProfile(null);
                            setProfileErrors({});
                          }}
                          className="gb-btn gb-btn-secondary text-xs"
                        >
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
                    <p className="text-xs" style={{ color: 'var(--fg-muted)' }}>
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
                                onClick={() => {
                                  setProfileErrors({});
                                  setEditingProfile({
                                    id: p.id,
                                    profile_name: p.profile_name,
                                    relation: p.relation,
                                    is_default: p.is_default,
                                    measurements: { ...p.measurements },
                                  });
                                }}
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
