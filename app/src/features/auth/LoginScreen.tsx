import { useState } from 'react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Moon,
  ReceiptText,
  Server,
  Sparkles,
  Sun,
} from 'lucide-react';
import {
  clearCustomConnection,
  decodeSetupCode,
  loadConnectionConfig,
  saveCustomConnection,
} from '../../core/connection';
import { useAppStore } from '../../core/store';

export function LoginScreen() {
  const signIn = useAppStore((s) => s.signIn);
  const enterPreviewMode = useAppStore((s) => s.enterPreviewMode);
  const authError = useAppStore((s) => s.authError);
  const initialize = useAppStore((s) => s.initialize);
  const theme = useAppStore((s) => s.theme);
  const toggleTheme = useAppStore((s) => s.toggleTheme);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [showServerPanel, setShowServerPanel] = useState(false);
  const [setupCode, setSetupCode] = useState('');
  const [customUrl, setCustomUrl] = useState('');
  const [customKey, setCustomKey] = useState('');
  const [customLabel, setCustomLabel] = useState('');
  const [serverMsg, setServerMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const connection = loadConnectionConfig();

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) return;
    setSubmitting(true);
    await signIn(email, password);
    setSubmitting(false);
  };

  const handleApplyConnection = async (e: React.FormEvent) => {
    e.preventDefault();
    setServerMsg(null);
    try {
      if (setupCode.trim()) {
        const decoded = decodeSetupCode(setupCode);
        saveCustomConnection(decoded);
        setSetupCode('');
        setServerMsg({ kind: 'ok', text: `Connected to ${decoded.label}. You can now sign in.` });
      } else if (customUrl.trim() && customKey.trim()) {
        saveCustomConnection({ url: customUrl, anonKey: customKey, label: customLabel || 'My Supabase' });
        setServerMsg({ kind: 'ok', text: 'Custom Supabase server saved. You can now sign in.' });
      } else {
        setServerMsg({ kind: 'err', text: 'Enter either a GB1: setup code or your Supabase URL and anon key.' });
        return;
      }
      await initialize();
    } catch (err) {
      setServerMsg({ kind: 'err', text: err instanceof Error ? err.message : 'Invalid server configuration.' });
    }
  };

  return (
    <div className="min-h-screen flex flex-col lg:flex-row" style={{ backgroundColor: 'var(--bg-canvas)' }}>
      {/* Left Brand Context Panel */}
      <aside
        className="flex flex-col justify-between p-8 lg:w-[44%] lg:p-12"
        style={{
          backgroundColor: 'var(--bg-sidebar)',
          borderRight: '1px solid var(--border)',
        }}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div
              className="flex h-10 w-10 items-center justify-center rounded-xl"
              style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
            >
              <ReceiptText size={20} />
            </div>
            <div>
              <div className="text-base font-semibold tracking-tight">GlyphBill</div>
              <div className="text-xs" style={{ color: 'var(--fg-muted)' }}>
                Modular Business Billing Suite
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={toggleTheme}
            className="gb-btn gb-btn-ghost p-2"
            title={theme === 'light' ? 'Switch to Dark mode' : 'Switch to Light mode'}
            aria-label="Toggle color theme"
          >
            {theme === 'light' ? <Moon size={18} /> : <Sun size={18} />}
          </button>
        </div>

        <div className="my-12 max-w-md space-y-5">
          <h1 className="text-3xl font-semibold tracking-tight leading-tight">
            Fast billing built for your shop, branded as your own.
          </h1>
          <p className="text-sm leading-relaxed" style={{ color: 'var(--fg-secondary)' }}>
            Configure your logo, business identity, currency, and modules once. Run custom tailoring orders,
            retail POS sales, UPI QR invoices, and day-end cash books seamlessly across desktop and mobile.
          </p>

          <ul className="space-y-2.5 pt-2 text-sm" style={{ color: 'var(--fg-secondary)' }}>
            <li className="flex items-center gap-2.5">
              <CheckCircle2 size={16} style={{ color: 'var(--accent)' }} />
              <span>Role-protected Admin &amp; Staff accounts backed by PostgreSQL RLS</span>
            </li>
            <li className="flex items-center gap-2.5">
              <CheckCircle2 size={16} style={{ color: 'var(--accent)' }} />
              <span>Tailoring measurements, add-ons, or retail stock toggled per business</span>
            </li>
            <li className="flex items-center gap-2.5">
              <CheckCircle2 size={16} style={{ color: 'var(--accent)' }} />
              <span>Multi-tenant cloud or dedicated per-shop Supabase setup code</span>
            </li>
          </ul>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 text-xs" style={{ color: 'var(--fg-muted)' }}>
          <span className="flex items-center gap-2">
            <span
              className="inline-block h-2 w-2 rounded-full"
              style={{ backgroundColor: connection ? 'var(--success)' : 'var(--warning)' }}
            />
            {connection ? `Server: ${connection.label}` : 'No Supabase server connected yet'}
          </span>
          <button
            type="button"
            onClick={() => setShowServerPanel((v) => !v)}
            className="inline-flex items-center gap-1.5 font-medium underline underline-offset-4 cursor-pointer bg-transparent border-0"
            style={{ color: 'var(--fg-primary)' }}
          >
            <Server size={13} />
            {showServerPanel ? 'Hide server setup' : 'Connect Supabase server'}
          </button>
        </div>
      </aside>

      {/* Right Sign-In Surface */}
      <main className="flex flex-1 items-center justify-center p-6 lg:p-12">
        <div className="w-full max-w-md space-y-6">
          <div>
            <h2 className="text-2xl font-semibold tracking-tight">Sign in to your workspace</h2>
            <p className="mt-1 text-sm" style={{ color: 'var(--fg-muted)' }}>
              Enter your Admin or Staff credentials to continue.
            </p>
          </div>

          {showServerPanel && (
            <form
              onSubmit={handleApplyConnection}
              className="gb-card space-y-3 p-4"
            >
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold">Supabase Server Connection</span>
                {connection?.source === 'custom' && (
                  <button
                    type="button"
                    onClick={() => {
                      clearCustomConnection();
                      setServerMsg({ kind: 'ok', text: 'Cleared custom server configuration.' });
                      void initialize();
                    }}
                    className="text-xs underline cursor-pointer bg-transparent border-0"
                    style={{ color: 'var(--danger)' }}
                  >
                    Disconnect
                  </button>
                )}
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium" style={{ color: 'var(--fg-secondary)' }}>
                  Quick Setup Code (GB1:…)
                </label>
                <input
                  type="text"
                  value={setupCode}
                  onChange={(e) => setSetupCode(e.target.value)}
                  placeholder="Paste GB1: code from Admin Settings"
                  className="gb-input tabular text-xs"
                />
              </div>

              <div className="text-center text-xs" style={{ color: 'var(--fg-muted)' }}>
                — or enter project keys directly —
              </div>

              <div className="grid gap-2.5">
                <input
                  type="url"
                  value={customUrl}
                  onChange={(e) => setCustomUrl(e.target.value)}
                  placeholder="https://your-project.supabase.co"
                  className="gb-input text-xs"
                />
                <input
                  type="text"
                  value={customKey}
                  onChange={(e) => setCustomKey(e.target.value)}
                  placeholder="Supabase anon / publishable key"
                  className="gb-input tabular text-xs"
                />
                <input
                  type="text"
                  value={customLabel}
                  onChange={(e) => setCustomLabel(e.target.value)}
                  placeholder="Label (e.g., Main Cloud)"
                  className="gb-input text-xs"
                />
              </div>

              {serverMsg && (
                <p
                  className="text-xs font-medium"
                  style={{ color: serverMsg.kind === 'ok' ? 'var(--success)' : 'var(--danger)' }}
                >
                  {serverMsg.text}
                </p>
              )}

              <button type="submit" className="gb-btn gb-btn-secondary w-full text-xs">
                Save &amp; Connect Server
              </button>
            </form>
          )}

          <form onSubmit={handleLogin} className="gb-card space-y-4 p-6">
            <div>
              <label htmlFor="login-email" className="mb-1.5 block text-sm font-medium">
                Email address
              </label>
              <input
                id="login-email"
                type="email"
                required
                autoComplete="username"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="owner@yourshop.com"
                className="gb-input"
              />
            </div>

            <div>
              <label htmlFor="login-password" className="mb-1.5 block text-sm font-medium">
                Password
              </label>
              <div className="relative">
                <input
                  id="login-password"
                  type={showPass ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="gb-input pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowPass((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 bg-transparent border-0 cursor-pointer"
                  style={{ color: 'var(--fg-muted)' }}
                  aria-label={showPass ? 'Hide password' : 'Show password'}
                >
                  {showPass ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            {authError && (
              <div
                className="rounded-lg px-3 py-2 text-xs font-medium"
                style={{ backgroundColor: 'var(--danger-soft)', color: 'var(--danger)' }}
                role="alert"
              >
                {authError}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting || !connection}
              className="gb-btn gb-btn-primary w-full py-2.5"
            >
              <KeyRound size={16} />
              {submitting ? 'Signing in…' : 'Sign In'}
            </button>

            {!connection && (
              <p className="text-xs leading-relaxed" style={{ color: 'var(--fg-muted)' }}>
                Not connected to Supabase yet? Click <strong>Connect Supabase server</strong> on the left to
                paste your project URL &amp; anon key, or try the interactive local preview below.
              </p>
            )}
          </form>

          <div
            className="flex flex-col gap-2 rounded-xl p-4 sm:flex-row sm:items-center sm:justify-between"
            style={{ backgroundColor: 'var(--bg-subtle)', border: '1px solid var(--border)' }}
          >
            <div>
              <div className="text-sm font-medium">Explore White-Label Setup Locally</div>
              <div className="text-xs" style={{ color: 'var(--fg-muted)' }}>
                Test custom logos, brand colors, and business presets right now without Supabase.
              </div>
            </div>
            <button
              type="button"
              onClick={() => enterPreviewMode(true)}
              className="gb-btn gb-btn-secondary shrink-0 text-xs"
            >
              <Sparkles size={14} />
              Launch Preview
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}
