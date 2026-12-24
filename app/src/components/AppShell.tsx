import { useEffect } from 'react';
import {
  BarChart3,
  Building2,
  History,
  LayoutDashboard,
  LogOut,
  Moon,
  Package,
  PanelLeft,
  Plus,
  ReceiptText,
  Settings,
  Sun,
  Users,
} from 'lucide-react';
import { useAppStore, type NavSection } from '../core/store';
import { CommandPalette } from './CommandPalette';

interface NavItem {
  id: NavSection;
  label: string;
  shortLabel: string;
  badge?: string;
  badgeColor?: string;
  icon: typeof LayoutDashboard;
  adminOnly?: boolean;
  superAdminOnly?: boolean;
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const org = useAppStore((s) => s.organization);
  const profile = useAppStore((s) => s.profile);
  const activeNav = useAppStore((s) => s.activeNav);
  const setActiveNav = useAppStore((s) => s.setActiveNav);
  const setCommandPaletteOpen = useAppStore((s) => s.setCommandPaletteOpen);
  const sidebarOpen = useAppStore((s) => s.sidebarOpen);
  const toggleSidebar = useAppStore((s) => s.toggleSidebar);
  const theme = useAppStore((s) => s.theme);
  const toggleTheme = useAppStore((s) => s.toggleTheme);
  const signOut = useAppStore((s) => s.signOut);
  const pendingSyncCount = useAppStore((s) => s.pendingSyncCount);

  const isAdmin = profile?.role === 'admin' || profile?.role === 'super_admin';
  const isSuperAdmin = profile?.role === 'super_admin';

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'n') {
        e.preventDefault();
        setActiveNav('new_bill');
      } else if ((e.ctrlKey || e.metaKey) && e.key === '\\') {
        e.preventDefault();
        toggleSidebar();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [setActiveNav, toggleSidebar]);

  if (!org || !profile) return null;

  const allNavItems: NavItem[] = [
    { id: 'dashboard', label: 'Active Orders & Bills', shortLabel: 'Active', badge: 'LIVE', badgeColor: '#34d399', icon: LayoutDashboard },
    { id: 'new_bill', label: org.enabled_modules.tailoring ? 'New Order / Bill' : 'New Bill', shortLabel: 'New Bill', badge: 'POS', badgeColor: '#8b7bff', icon: Plus },
    { id: 'customers', label: 'Customers', shortLabel: 'Customers', badge: 'CRM', badgeColor: '#60a5fa', icon: Users },
    { id: 'catalog', label: org.enabled_modules.inventory ? 'Catalog & Stock' : 'Garments & Rates', shortLabel: 'Catalog', badge: 'CAT', badgeColor: '#fbbf24', icon: Package },
    { id: 'history', label: 'History', shortLabel: 'History', badge: 'ARC', badgeColor: '#a6b0c7', icon: History },
    { id: 'analytics', label: 'Analytics & Cash Book', shortLabel: 'Analytics', badge: 'RPT', badgeColor: '#f472b6', icon: BarChart3, adminOnly: true },
    { id: 'settings', label: 'Branding & Settings', shortLabel: 'Settings', badge: 'CFG', badgeColor: '#a78bfa', icon: Settings, adminOnly: true },
    { id: 'tenants', label: 'Businesses (Tenants)', shortLabel: 'Tenants', badge: 'ORG', badgeColor: '#38bdf8', icon: Building2, superAdminOnly: true },
  ];

  const navItems = allNavItems.filter(
    (item) => (!item.adminOnly || isAdmin) && (!item.superAdminOnly || isSuperAdmin),
  );

  const currentTab = navItems.find((n) => n.id === activeNav) || navItems[0];

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden" style={{ backgroundColor: 'var(--bg-chrome)' }}>
      {/* 1. Exact GlyphBook 40px Top Chrome & Tab Bar (Desktop) + Compact Mobile Header */}
      <header className="gb-topbar items-center">
        {/* Brand Button (Custom Shop Logo + Name) */}
        <button
          type="button"
          onClick={() => setActiveNav('dashboard')}
          className="flex items-center gap-2 rounded-lg px-2 h-[30px] bg-transparent border border-transparent hover:bg-[var(--bg-hover)] hover:border-[var(--border)] cursor-pointer shrink-0 transition-colors"
          title={`${org.name} — Powered by GlyphBill`}
        >
          {org.logo_url ? (
            <img
              src={org.logo_url}
              alt={org.name}
              className="h-[22px] w-[22px] rounded-[6px] object-contain"
              style={{ backgroundColor: 'var(--bg-surface)', padding: 1 }}
            />
          ) : (
            <div className="gb-brand-emblem">
              <ReceiptText size={13} />
            </div>
          )}
          <span className="max-w-[140px] truncate text-[13px] font-semibold tracking-tight">
            {org.name}
          </span>
        </button>

        {/* GlyphBook Top Tabs (Desktop) */}
        <div className="hidden md:flex items-end gap-0.5 flex-1 min-w-0 overflow-x-auto">
          {navItems.map((item) => {
            const active = activeNav === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveNav(item.id)}
                className={`gb-tab ${active ? 'active' : ''}`}
              >
                {item.badge && (
                  <span
                    className="rounded px-1 py-0.5 text-[9px] font-bold tracking-wider"
                    style={{
                      backgroundColor: 'var(--bg-subtle)',
                      color: item.badgeColor || 'var(--fg-muted)',
                      border: '1px solid var(--border-subtle)',
                      lineHeight: 1.15,
                    }}
                  >
                    {item.badge}
                  </span>
                )}
                <span>{item.shortLabel}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setActiveNav('new_bill')}
            className="gb-icon-btn ml-1 self-center"
            title="New Bill / Order (Ctrl+N)"
            aria-label="New Bill"
          >
            <Plus size={15} />
          </button>
        </div>

        {/* Mobile Section Pill */}
        <span
          className="md:hidden rounded-full px-2 py-0.5 text-[11px] font-semibold ml-1"
          style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--fg-secondary)', border: '1px solid var(--border)' }}
        >
          {currentTab?.shortLabel}
        </span>

        <div className="flex-1 md:hidden" />

        {/* Right GlyphBook Chrome Actions */}
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setCommandPaletteOpen(true)}
            className="gb-cmd-trigger hidden sm:inline-flex"
            title="Command Palette (Ctrl+K)"
          >
            <span>Commands</span>
            <kbd>Ctrl+K</kbd>
          </button>

          <button
            type="button"
            onClick={toggleSidebar}
            className={`gb-icon-btn hidden md:inline-flex ${sidebarOpen ? 'active' : ''}`}
            title="Toggle Sidebar (Ctrl+\)"
            aria-label="Toggle sidebar"
          >
            <PanelLeft size={15} />
          </button>

          <button
            type="button"
            onClick={toggleTheme}
            className="gb-icon-btn"
            title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            aria-label="Toggle Light/Dark theme"
          >
            {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
          </button>

          <button
            type="button"
            onClick={() => void signOut()}
            className="gb-icon-btn"
            title={`Sign out (${profile.full_name})`}
            aria-label="Sign out"
          >
            <LogOut size={15} />
          </button>
        </div>
      </header>

      {/* 2. Workspace Body: Optional GlyphBook Left Sidebar + Main Canvas */}
      <div className="flex flex-1 min-h-0 overflow-hidden">
        {sidebarOpen && (
          <aside
            className="hidden md:flex w-[220px] shrink-0 flex-col overflow-hidden"
            style={{
              backgroundColor: 'var(--bg-sidebar)',
              borderRight: '1px solid var(--border)',
            }}
          >
            <div className="px-3 pt-3 pb-2">
              <div className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--fg-muted)' }}>
                Workspace
              </div>
              {org.tagline && (
                <div className="mt-0.5 truncate text-[11.5px]" style={{ color: 'var(--fg-secondary)' }}>
                  {org.tagline}
                </div>
              )}
            </div>

            <nav className="flex-1 space-y-0.5 overflow-y-auto px-2 pb-3" aria-label="Sidebar navigation">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = activeNav === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveNav(item.id)}
                    className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-[12.5px] font-medium cursor-pointer border-0 transition-colors"
                    style={{
                      backgroundColor: active ? 'var(--accent-soft)' : 'transparent',
                      color: active ? 'var(--accent)' : 'var(--fg-secondary)',
                    }}
                  >
                    <Icon size={15} className="shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </nav>

            <div
              className="px-3 py-2.5 text-[11.5px]"
              style={{ borderTop: '1px solid var(--border)', color: 'var(--fg-muted)' }}
            >
              <div className="truncate font-semibold" style={{ color: 'var(--fg-primary)' }}>
                {profile.full_name}
              </div>
              <div className="capitalize">{profile.role.replace('_', ' ')}</div>
            </div>
          </aside>
        )}

        {/* Main Scrollable Surface (Exact GlyphBook #171b26 Dark / #ffffff Light Canvas) */}
        <main
          className="flex-1 overflow-y-auto p-4 pb-20 md:p-6 md:pb-6"
          style={{ backgroundColor: 'var(--bg-canvas)' }}
        >
          <div className="mx-auto max-w-6xl">{children}</div>
        </main>
      </div>

      {/* 3. Exact GlyphBook 27px Bottom Status Bar (Desktop) */}
      <footer className="gb-statusbar hidden md:flex">
        <div className="flex items-center gap-3">
          <span>{currentTab?.label}</span>
          <span>·</span>
          <span className="capitalize">{org.business_preset} Mode</span>
          <span>·</span>
          <span className="capitalize">{profile.role.replace('_', ' ')}</span>
        </div>
        <div className="flex items-center gap-3 tabular">
          <span className="inline-flex items-center gap-1.5">
            <span
              className="inline-block h-1.5 w-1.5 rounded-full"
              style={{ backgroundColor: pendingSyncCount > 0 ? 'var(--warning)' : 'var(--success)' }}
            />
            {pendingSyncCount > 0 ? `${pendingSyncCount} Pending Sync` : 'Cloud Connected'}
          </span>
          <span>GlyphBill v1.0.0</span>
        </div>
      </footer>

      {/* 4. Exact GlyphBook Mobile Bottom 4-Tab Bar */}
      <nav
        className="fixed bottom-0 left-0 right-0 z-30 grid grid-cols-4 md:hidden"
        style={{
          backgroundColor: 'var(--bg-sidebar)',
          borderTop: '1px solid var(--border)',
        }}
        aria-label="Mobile navigation"
      >
        {[
          { id: 'dashboard' as NavSection, label: 'Active', icon: LayoutDashboard },
          { id: 'new_bill' as NavSection, label: 'New Bill', icon: Plus },
          { id: 'customers' as NavSection, label: 'Customers', icon: Users },
          { id: (isAdmin ? 'settings' : 'history') as NavSection, label: isAdmin ? 'Settings' : 'History', icon: isAdmin ? Settings : History },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeNav === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveNav(tab.id)}
              className="flex flex-col items-center justify-center gap-1 py-2 text-[11px] font-medium bg-transparent border-0 cursor-pointer"
              style={{ color: active ? 'var(--accent)' : 'var(--fg-muted)' }}
            >
              <Icon size={17} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </nav>

      <CommandPalette />
    </div>
  );
}
