import { useCallback, useEffect, useState } from 'react';
import { ShieldCheck, UserPlus } from 'lucide-react';
import { invokeManageStaff, listOrgStaff } from '../../core/dataService';
import type { UserProfile } from '../../types/database';

export function StaffManagementPanel() {
  const [staff, setStaff] = useState<UserProfile[]>([]);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<'staff' | 'admin'>('staff');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const load = useCallback(async () => {
    try {
      setStaff(await listOrgStaff());
    } catch {
      setStaff([]);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      await invokeManageStaff({ action: 'create', full_name: fullName, email, password, role });
      setFullName('');
      setEmail('');
      setPassword('');
      setMsg({ kind: 'ok', text: 'Team account created and ready for login.' });
      await load();
    } catch (err) {
      setMsg({ kind: 'err', text: err instanceof Error ? err.message : 'Failed to create staff user' });
    } finally {
      setBusy(false);
    }
  };

  const handleToggle = async (u: UserProfile) => {
    setBusy(true);
    setMsg(null);
    try {
      await invokeManageStaff({ action: 'toggle_active', user_id: u.id, is_active: !u.is_active });
      await load();
    } catch (err) {
      setMsg({ kind: 'err', text: err instanceof Error ? err.message : 'Failed to update status' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="gb-card p-6 space-y-4">
      <div className="flex items-center gap-2">
        <ShieldCheck size={17} style={{ color: 'var(--accent)' }} />
        <h2 className="text-base font-semibold">Team &amp; Staff Accounts</h2>
      </div>
      <p className="text-xs leading-relaxed" style={{ color: 'var(--fg-muted)' }}>
        Staff users can book bills, enter measurements, update order status, and collect payments — while PostgreSQL RLS blocks them from deleting bills, editing catalog prices, or viewing Admin revenue reports.
      </p>

      {msg && (
        <div
          className="rounded-lg px-3 py-2 text-xs font-medium"
          style={{
            backgroundColor: msg.kind === 'ok' ? 'var(--success-soft)' : 'var(--danger-soft)',
            color: msg.kind === 'ok' ? 'var(--success)' : 'var(--danger)',
          }}
        >
          {msg.text}
        </div>
      )}

      <div className="divide-y rounded-lg border" style={{ borderColor: 'var(--border)' }}>
        {staff.map((u) => (
          <div key={u.id} className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-sm">
            <div>
              <div className="font-medium">{u.full_name}</div>
              <div className="text-xs capitalize" style={{ color: 'var(--fg-muted)' }}>
                {u.role.replace('_', ' ')} {u.username ? `· ${u.username}` : ''}
              </div>
            </div>
            <button
              type="button"
              disabled={busy || u.role === 'super_admin'}
              onClick={() => void handleToggle(u)}
              className="gb-btn gb-btn-secondary py-1 px-2.5 text-xs"
            >
              {u.is_active ? 'Active' : 'Disabled'}
            </button>
          </div>
        ))}
      </div>

      <form onSubmit={handleCreate} className="grid gap-3 pt-2 sm:grid-cols-2">
        <input
          required
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          placeholder="Staff Full Name"
          className="gb-input text-xs"
        />
        <input
          required
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="staff@shop.com"
          className="gb-input text-xs"
        />
        <input
          required
          type="password"
          minLength={6}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Initial Password (6+ chars)"
          className="gb-input text-xs"
        />
        <div className="flex gap-2">
          <select value={role} onChange={(e) => setRole(e.target.value as 'staff' | 'admin')} className="gb-input text-xs">
            <option value="staff">Staff</option>
            <option value="admin">Admin</option>
          </select>
          <button type="submit" disabled={busy} className="gb-btn gb-btn-primary shrink-0 text-xs">
            <UserPlus size={14} />
            Add
          </button>
        </div>
      </form>
    </section>
  );
}
