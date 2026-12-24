import { useState } from 'react';
import { Eye, EyeOff, KeyRound, Moon, ReceiptText, Sun } from 'lucide-react';
import { isSupabaseConfigured } from '../../core/connection';
import { useAppStore } from '../../core/store';
import { validateEmail } from '../../core/validation';

export function LoginScreen() {
  const signIn = useAppStore((s) => s.signIn);
  const enterLocalWorkspace = useAppStore((s) => s.enterLocalWorkspace);
  const authError = useAppStore((s) => s.authError);
  const theme = useAppStore((s) => s.theme);
  const toggleTheme = useAppStore((s) => s.toggleTheme);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [formErr, setFormErr] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const configured = isSupabaseConfigured();

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormErr(null);
    const eErr = validateEmail(email, true);
    if (eErr) {
      setFormErr(eErr);
      return;
    }
    if (!password) {
      setFormErr('Password is required.');
      return;
    }
    setSubmitting(true);
    await signIn(email, password);
    setSubmitting(false);
  };

  return (
    <div
      className="flex h-screen w-screen flex-col"
      style={{ backgroundColor: 'var(--bg-canvas)' }}
    >
      {/* Clean Top Bar */}
      <header
        className="flex h-[52px] items-center justify-between px-4"
        style={{ backgroundColor: 'var(--bg-toolbar)', borderBottom: '1px solid var(--border)' }}
      >
        <div className="flex items-center gap-2.5">
          <div className="gb-brand-emblem">
            <ReceiptText size={14} />
          </div>
          <span className="text-[14px] font-semibold tracking-tight">GlyphBill</span>
        </div>

        <button
          type="button"
          onClick={toggleTheme}
          className="gb-icon-btn"
          title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
          aria-label="Toggle theme"
        >
          {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
        </button>
      </header>

      {/* Centered Clean GlyphBook Sign-In Surface */}
      <main className="flex flex-1 items-center justify-center p-6">
        <div className="w-full max-w-sm space-y-5">
          <div className="flex flex-col items-center text-center space-y-2.5">
            <div
              className="flex h-12 w-12 items-center justify-center rounded-2xl"
              style={{
                background: 'linear-gradient(135deg, #6c5ce7 0%, #8b7bff 52%, #a78bfa 100%)',
                color: '#ffffff',
                boxShadow: '0 6px 20px var(--accent-ring)',
              }}
            >
              <ReceiptText size={22} />
            </div>
            <div>
              <h1 className="text-xl font-semibold tracking-tight">Sign in to GlyphBill</h1>
              <p className="mt-0.5 text-xs" style={{ color: 'var(--fg-muted)' }}>
                Your business workspace, logo, and billing data load automatically.
              </p>
            </div>
          </div>

          <form
            onSubmit={handleLogin}
            className="gb-card space-y-4 p-6"
            style={{ boxShadow: 'var(--shadow-md)' }}
          >
            <div>
              <label htmlFor="gb-email" className="mb-1.5 block text-xs font-medium" style={{ color: 'var(--fg-secondary)' }}>
                Email Address
              </label>
              <input
                id="gb-email"
                type="email"
                required
                autoFocus
                autoComplete="username"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@business.com"
                className="gb-input"
              />
            </div>

            <div>
              <label htmlFor="gb-password" className="mb-1.5 block text-xs font-medium" style={{ color: 'var(--fg-secondary)' }}>
                Password
              </label>
              <div className="relative">
                <input
                  id="gb-password"
                  type={showPass ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter password"
                  className="gb-input pr-9"
                />
                <button
                  type="button"
                  onClick={() => setShowPass((v) => !v)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 bg-transparent border-0 cursor-pointer"
                  style={{ color: 'var(--fg-muted)' }}
                  aria-label={showPass ? 'Hide password' : 'Show password'}
                >
                  {showPass ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
            </div>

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
              <KeyRound size={15} />
              {submitting ? 'Signing in…' : 'Sign In'}
            </button>

            {import.meta.env.DEV && (
              <button
                type="button"
                onClick={() => enterLocalWorkspace()}
                className="gb-btn gb-btn-secondary w-full text-xs"
              >
                Open Local Dazzling Charm (Admin)
              </button>
            )}
          </form>
        </div>
      </main>

      {/* GlyphBook Bottom Status Bar */}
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
