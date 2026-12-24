import { useCallback, useEffect, useState } from 'react';
import { ArrowRightLeft, KeyRound, ShieldCheck, UserPlus } from 'lucide-react';
import { invokeManageStaff, listOrgStaff } from '../../core/dataService';
import { useAppStore } from '../../core/store';
import { validateEmail, validatePassword, validatePersonName } from '../../core/validation';
import type { UserProfile } from '../../types/database';

export function StaffManagementPanel() {
  const activeProfile = useAppStore((s) => s.profile);
  const isPreviewMode = useAppStore((s) => s.isPreviewMode);
  const enterLocalWorkspace = useAppStore((s) => s.enterLocalWorkspace);

  const [staff, setStaff] = useState<UserProfile[]>([]);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<'staff' | 'admin'>('staff');
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});

  const [resetTargetId, setResetTargetId] = useState<string | null>(null);
  const [resetPass, setResetPass] = useState('');
  const [resetErr, setResetErr] = useState<string | null>(null);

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

  const activeAdminCount = staff.filter(
    (u) => u.is_active && (u.role === 'admin' || u.role === 'super_admin'),
  ).length;

  const clearErr = (key: string) => {
    if (formErrors[key]) {
      setFormErrors((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);

    const errs: Record<string, string> = {};
    const nErr = validatePersonName(fullName, 'Full name');
    if (nErr) errs.fullName = nErr;
    const eErr = validateEmail(email, true);
    if (eErr) errs.email = eErr;
    const pErr = validatePassword(password);
    if (pErr) errs.password = pErr;

    if (Object.keys(errs).length > 0) {
      setFormErrors(errs);
      return;
    }

    setBusy(true);
    try {
      await invokeManageStaff({
        action: 'create',
        full_name: fullName.trim(),
        email: email.trim().toLowerCase(),
        password,
        role,
      });
      const createdName = fullName.trim();
      setFullName('');
      setEmail('');
      setPassword('');
      setFormErrors({});
      setMsg({
        kind: 'ok',
        text: `${role === 'admin' ? 'Admin' : 'Staff'} user "${createdName}" created successfully.`,
      });
      await load();
    } catch (err) {
      setMsg({ kind: 'err', text: err instanceof Error ? err.message : 'Failed to create user' });
    } finally {
      setBusy(false);
    }
  };

  const handleToggle = async (u: UserProfile) => {
    setBusy(true);
    setMsg(null);
    try {
      await invokeManageStaff({ action: 'toggle_active', user_id: u.id, is_active: !u.is_active });
      setMsg({
        kind: 'ok',
        text: `${u.full_name} is now ${u.is_active ? 'disabled' : 'active'}.`,
      });
      await load();
    } catch (err) {
      setMsg({ kind: 'err', text: err instanceof Error ? err.message : 'Failed to update status' });
    } finally {
      setBusy(false);
    }
  };

  const handleResetPass = async (userId: string) => {
    const pErr = validatePassword(resetPass);
    if (pErr) {
      setResetErr(pErr);
      return;
    }
    setBusy(true);
    setMsg(null);
    setResetErr(null);
    try {
      await invokeManageStaff({ action: 'reset_password', user_id: userId, new_password: resetPass });
      setResetTargetId(null);
      setResetPass('');
      setMsg({ kind: 'ok', text: 'Password updated successfully.' });
    } catch (err) {
      setMsg({ kind: 'err', text: err instanceof Error ? err.message : 'Failed to reset password' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="gb-card p-5 space-y-4">
      <div className="flex items-center gap-2">
        <ShieldCheck size={15} style={{ color: 'var(--fg-muted)' }} />
        <h2 className="text-sm font-semibold">Team &amp; User Accounts</h2>
      </div>
      <p className="text-xs leading-relaxed" style={{ color: 'var(--fg-muted)' }}>
        Create Admin accounts with full access or Staff logins for counter billing and workshop updates.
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

      <div className="divide-y" style={{ borderTop: '1px solid var(--border)', borderBottom: '1px solid var(--border)', borderColor: 'var(--border)' }}>
        {staff.map((u) => {
          const isCurrent = u.id === activeProfile?.id;
          const isUserAdmin = u.role === 'admin' || u.role === 'super_admin';
          const isLastActiveAdmin = isUserAdmin && u.is_active && activeAdminCount <= 1;
          const disableToggle = busy || isCurrent || isLastActiveAdmin;

          return (
            <div key={u.id} className="py-3 space-y-2" style={{ borderColor: 'var(--border)' }}>
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div>
                  <div className="font-semibold text-[13px] flex items-center gap-1.5">
                    <span>{u.full_name}</span>
                    {isCurrent && (
                      <span
                        className="rounded-full px-1.5 py-0.5 text-[10px]"
                        style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                      >
                        You
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 mt-0.5" style={{ color: 'var(--fg-muted)' }}>
                    <span className="font-medium" style={{ color: isUserAdmin ? 'var(--accent)' : 'var(--info)' }}>
                      {isUserAdmin ? 'Admin' : 'Staff'}
                    </span>
                    {u.username && <span>· {u.username}</span>}
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  {isPreviewMode && !isCurrent && u.is_active && (
                    <button
                      type="button"
                      onClick={() => enterLocalWorkspace({ orgId: u.org_id, userId: u.id })}
                      className="gb-btn gb-btn-secondary gb-btn-sm text-[11px]"
                      title="Switch session to test this user"
                    >
                      <ArrowRightLeft size={12} />
                      Switch
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setResetTargetId(resetTargetId === u.id ? null : u.id);
                      setResetPass('');
                      setResetErr(null);
                    }}
                    className="gb-icon-btn h-7 min-w-7 p-0"
                    title="Reset password"
                    aria-label="Reset password"
                  >
                    <KeyRound size={12} />
                  </button>
                  <button
                    type="button"
                    disabled={disableToggle}
                    onClick={() => void handleToggle(u)}
                    title={
                      isCurrent
                        ? 'Cannot disable your own account'
                        : isLastActiveAdmin
                          ? 'At least one active Admin is required'
                          : u.is_active
                            ? 'Disable user login'
                            : 'Re-enable user login'
                    }
                    className="gb-btn gb-btn-secondary gb-btn-sm text-[11px]"
                  >
                    {u.is_active ? 'Active' : 'Disabled'}
                  </button>
                </div>
              </div>

              {resetTargetId === u.id && (
                <div className="gb-pop-enter space-y-1 pt-1">
                  <div className="flex gap-2">
                    <input
                      type="password"
                      value={resetPass}
                      onChange={(e) => {
                        setResetPass(e.target.value);
                        setResetErr(null);
                      }}
                      placeholder="New password, min 6 chars"
                      className={`gb-input h-[29px] text-xs ${resetErr ? 'gb-input-error' : ''}`}
                    />
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleResetPass(u.id)}
                      className="gb-btn gb-btn-primary gb-btn-sm"
                    >
                      Update
                    </button>
                  </div>
                  {resetErr && <p className="gb-field-error">{resetErr}</p>}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <form onSubmit={handleCreate} noValidate className="space-y-2.5 pt-1">
        <div className="grid gap-2.5 sm:grid-cols-2">
          <div>
            <input
              value={fullName}
              maxLength={80}
              onChange={(e) => {
                setFullName(e.target.value);
                clearErr('fullName');
              }}
              placeholder="Full Name *"
              className={`gb-input text-xs ${formErrors.fullName ? 'gb-input-error' : ''}`}
            />
            {formErrors.fullName && <p className="gb-field-error">{formErrors.fullName}</p>}
          </div>

          <div>
            <input
              type="email"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                clearErr('email');
              }}
              placeholder="Email Address *"
              className={`gb-input text-xs ${formErrors.email ? 'gb-input-error' : ''}`}
            />
            {formErrors.email && <p className="gb-field-error">{formErrors.email}</p>}
          </div>

          <div>
            <input
              type="password"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                clearErr('password');
              }}
              placeholder="Password, min 6 chars *"
              className={`gb-input text-xs ${formErrors.password ? 'gb-input-error' : ''}`}
            />
            {formErrors.password && <p className="gb-field-error">{formErrors.password}</p>}
          </div>

          <div className="flex gap-2 items-start">
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as 'staff' | 'admin')}
              className="gb-input text-xs"
            >
              <option value="staff">Staff</option>
              <option value="admin">Admin</option>
            </select>
            <button type="submit" disabled={busy} className="gb-btn gb-btn-primary shrink-0 text-xs">
              <UserPlus size={14} />
              Create
            </button>
          </div>
        </div>
      </form>
    </section>
  );
}
