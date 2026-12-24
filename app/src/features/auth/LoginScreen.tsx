import { useState } from 'react';
import { Building2, CheckCircle2, Eye, EyeOff, KeyRound, Moon, Sun, UserPlus } from 'lucide-react';
import { GlyphBillLogo } from '../../components/GlyphBillLogo';
import { isSupabaseConfigured } from '../../core/connection';
import { useAppStore } from '../../core/store';
import { validateEmail, validatePassword } from '../../core/validation';

type AuthTab = 'signin' | 'signup';

export function LoginScreen() {
  const signIn = useAppStore((s) => s.signIn);
  const signUp = useAppStore((s) => s.signUp);
  const enterLocalWorkspace = useAppStore((s) => s.enterLocalWorkspace);
  const authError = useAppStore((s) => s.authError);
  const theme = useAppStore((s) => s.theme);
  const toggleTheme = useAppStore((s) => s.toggleTheme);

  const [tab, setTab] = useState<AuthTab>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [formErr, setFormErr] = useState<string | null>(null);
  const [confirmNotice, setConfirmNotice] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const configured = isSupabaseConfigured();

  const switchTab = (next: AuthTab) => {
    setTab(next);
    setFormErr(null);
    setConfirmNotice(null);
    setConfirmPassword('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormErr(null);
    setConfirmNotice(null);

    const eErr = validateEmail(email, true);
    if (eErr) {
      setFormErr(eErr);
      return;
    }

    if (tab === 'signin') {
      if (!password) {
        setFormErr('Password is required.');
        return;
      }
      setSubmitting(true);
      await signIn(email, password);
      setSubmitting(false);
      return;
    }

    const pErr = validatePassword(password);
    if (pErr) {
      setFormErr(pErr);
      return;
    }
    if (password !== confirmPassword) {
      setFormErr('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    const res = await signUp(email, password);
    setSubmitting(false);
    if (res.ok && res.needsConfirmation) {
      setConfirmNotice(
        `Confirmation link sent to ${email.trim().toLowerCase()}. Verify your email, then sign in to set up your business workspace.`,
      );
      setTab('signin');
      setPassword('');
      setConfirmPassword('');
    }
  };

  return (
    <div className="flex h-screen w-screen flex-col gb-canvas-bg">
      {/* Frosted Top Bar */}
      <header className="gb-glass-bar flex h-[50px] items-center justify-between px-4 md:px-5">
        <div className="flex items-center gap-2.5">
          <GlyphBillLogo size={26} />
          <span className="text-[13.5px] font-semibold tracking-tight">GlyphBill</span>
        </div>

        <button
          type="button"
          onClick={toggleTheme}
          className="gb-icon-btn"
          title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
          aria-label="Toggle theme"
        >
          {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
        </button>
      </header>

      {/* Centered Auth Workspace */}
      <main className="flex flex-1 items-center justify-center overflow-y-auto p-6">
        <div className="gb-view-enter w-full max-w-sm space-y-5">
          <div className="flex flex-col items-center text-center space-y-2.5">
            <GlyphBillLogo size={52} />
            <div>
              <h1 className="text-xl font-semibold tracking-tight">
                {tab === 'signin' ? 'Sign in to GlyphBill' : 'Create your business workspace'}
              </h1>
              <p className="mt-0.5 text-xs" style={{ color: 'var(--fg-muted)' }}>
                {tab === 'signin'
                  ? 'Your logo, business settings, and billing data sync automatically.'
                  : 'Set up your own isolated shop workspace, logo, and team accounts.'}
              </p>
            </div>
          </div>

          <form
            onSubmit={handleSubmit}
            noValidate
            className="gb-card space-y-4 p-6"
            style={{ boxShadow: 'var(--shadow-md), var(--card-top-sheen)' }}
          >
            {/* Unmistakable Selected Tab Switcher */}
            <div className="gb-segment-group grid grid-cols-2 w-full" role="tablist" aria-label="Authentication mode">
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'signin'}
                onClick={() => switchTab('signin')}
                className={`gb-segment-btn ${tab === 'signin' ? 'active' : ''}`}
              >
                <KeyRound size={12} />
                Sign In
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'signup'}
                onClick={() => switchTab('signup')}
                className={`gb-segment-btn ${tab === 'signup' ? 'active' : ''}`}
              >
                <Building2 size={12} />
                New Business
              </button>
            </div>

            {confirmNotice && (
              <div
                className="gb-pop-enter flex items-start gap-2 rounded-lg px-3 py-2.5 text-xs font-medium"
                style={{ backgroundColor: 'var(--success-soft)', color: 'var(--success)' }}
                role="status"
              >
                <CheckCircle2 size={15} className="shrink-0 mt-0.5" />
                <span>{confirmNotice}</span>
              </div>
            )}

            <div>
              <label
                htmlFor="gb-email"
                className="mb-1.5 block text-xs font-medium"
                style={{ color: 'var(--fg-secondary)' }}
              >
                Email Address
              </label>
              <input
                id="gb-email"
                type="email"
                required
                autoFocus
                autoComplete="username"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  setFormErr(null);
                }}
                placeholder="name@business.com"
                className="gb-input"
              />
            </div>

            <div>
              <label
                htmlFor="gb-password"
                className="mb-1.5 block text-xs font-medium"
                style={{ color: 'var(--fg-secondary)' }}
              >
                Password
              </label>
              <div className="gb-field-box">
                <input
                  id="gb-password"
                  type={showPass ? 'text' : 'password'}
                  required
                  autoComplete={tab === 'signin' ? 'current-password' : 'new-password'}
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    setFormErr(null);
                  }}
                  placeholder={tab === 'signin' ? 'Enter password' : 'Min 6 characters'}
                />
                <button
                  type="button"
                  onClick={() => setShowPass((v) => !v)}
                  className="rounded p-1 bg-transparent border-0 cursor-pointer shrink-0"
                  style={{ color: 'var(--fg-muted)' }}
                  aria-label={showPass ? 'Hide password' : 'Show password'}
                >
                  {showPass ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
            </div>

            {tab === 'signup' && (
              <div className="gb-pop-enter">
                <label
                  htmlFor="gb-confirm-password"
                  className="mb-1.5 block text-xs font-medium"
                  style={{ color: 'var(--fg-secondary)' }}
                >
                  Confirm Password
                </label>
                <input
                  id="gb-confirm-password"
                  type={showPass ? 'text' : 'password'}
                  required
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => {
                    setConfirmPassword(e.target.value);
                    setFormErr(null);
                  }}
                  placeholder="Re-enter password"
                  className="gb-input"
                />
              </div>
            )}

            {(formErr || authError) && (
              <div
                className="rounded-lg px-3 py-2 text-xs font-medium"
                style={{ backgroundColor: 'var(--danger-soft)', color: 'var(--danger)' }}
                role="alert"
              >
                {formErr || authError}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting || !configured}
              className="gb-btn gb-btn-primary w-full"
              style={{ height: 36 }}
            >
              {tab === 'signin' ? <KeyRound size={15} /> : <UserPlus size={15} />}
              {submitting
                ? tab === 'signin'
                  ? 'Signing in…'
                  : 'Creating account…'
                : tab === 'signin'
                  ? 'Sign In'
                  : 'Create Business Account'}
            </button>

            <p className="text-[11px] text-center leading-relaxed" style={{ color: 'var(--fg-muted)' }}>
              {tab === 'signin'
                ? 'Staff user? Sign in with the email and password created by your Shop Admin.'
                : 'After sign up, customize your business name, logo, modules, and add team logins.'}
            </p>

            {import.meta.env.DEV && (
              <button
                type="button"
                onClick={() => enterLocalWorkspace()}
                className="gb-btn gb-btn-secondary w-full text-xs"
              >
                Open Local Dev Workspace
              </button>
            )}
          </form>
        </div>
      </main>

      {/* Compact Status Bar */}
      <footer className="gb-statusbar">
        <span>GlyphBill Desktop &amp; Mobile</span>
        <span className="inline-flex items-center gap-1.5">
          <span
            className="inline-block h-1.5 w-1.5 rounded-full"
            style={{ backgroundColor: configured ? 'var(--success)' : 'var(--danger)' }}
          />
          {configured ? 'Cloud Ready' : 'Missing Cloud Config'}
        </span>
      </footer>
    </div>
  );
}
