import { useEffect, useState } from 'react';
import {
  BarChart3,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Search,
  Settings,
  Sun,
  Users,
  X,
} from 'lucide-react';
import { useAppStore, type NavSection } from '../core/store';
import { CommandPalette } from './CommandPalette';
import { GlyphBillLogo } from './GlyphBillLogo';

interface NavItem {
  id: NavSection;
  label: string;
  shortLabel: string;
  section: 'operations' | 'admin';
  icon: typeof LayoutDashboard;
  adminOnly?: boolean;
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const org = useAppStore((s) => s.organization);
  const profile = useAppStore((s) => s.profile);
  const activeNav = useAppStore((s) => s.activeNav);
  const selectedInvoiceId = useAppStore((s) => s.selectedInvoiceId);
  const setActiveNav = useAppStore((s) => s.setActiveNav);
  const setCommandPaletteOpen = useAppStore((s) => s.setCommandPaletteOpen);
  const sidebarOpen = useAppStore((s) => s.sidebarOpen);
  const toggleSidebar = useAppStore((s) => s.toggleSidebar);
  const theme = useAppStore((s) => s.theme);
  const toggleTheme = useAppStore((s) => s.toggleTheme);
  const signOut = useAppStore((s) => s.signOut);
  const pendingSyncCount = useAppStore((s) => s.pendingSyncCount);
  const isPreviewMode = useAppStore((s) => s.isPreviewMode);

  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);

  const isAdmin = profile?.role === 'admin' || profile?.role === 'super_admin';
  const canViewHistory = isAdmin || (org?.staff_permissions?.can_view_history ?? true);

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
    { id: 'dashboard', label: 'Active Orders', shortLabel: 'Active', section: 'operations', icon: LayoutDashboard },
    { id: 'customers', label: 'Customers', shortLabel: 'Customers', section: 'operations', icon: Users },
    { id: 'catalog', label: org.enabled_modules.inventory ? 'Catalog & Stock' : 'Garments & Rates', shortLabel: 'Catalog', section: 'operations', icon: Package },
    ...(canViewHistory
      ? [{ id: 'history' as NavSection, label: 'History', shortLabel: 'History', section: 'operations' as const, icon: History }]
      : []),
    { id: 'analytics', label: 'Analytics & Cash Book', shortLabel: 'Analytics', section: 'admin', icon: BarChart3, adminOnly: true },
    { id: 'settings', label: 'Settings & Users', shortLabel: 'Settings', section: 'admin', icon: Settings, adminOnly: true },
  ];

  const navItems = allNavItems.filter((item) => !item.adminOnly || isAdmin);
  const opsItems = navItems.filter((i) => i.section === 'operations');
  const adminItems = navItems.filter((i) => i.section === 'admin');

  const newLabel = org.enabled_modules.tailoring ? 'New Order' : 'New Bill';

  const pageTitle =
    selectedInvoiceId !== null
      ? 'Invoice Details'
      : activeNav === 'new_bill'
        ? org.enabled_modules.tailoring
          ? 'New Order & Bill'
          : 'New Bill'
        : navItems.find((n) => n.id === activeNav)?.label || 'Active Orders';

  const navigate = (id: NavSection) => {
    setActiveNav(id);
    setMobileDrawerOpen(false);
  };

  const isNewBillActive = activeNav === 'new_bill' && selectedInvoiceId === null;

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden" style={{ backgroundColor: 'var(--bg-canvas)' }}>
      <div className="flex flex-1 min-h-0 overflow-hidden">
        {/* Desktop Collapsible Sidebar (224px Full <-> 56px Compact Icon Rail) */}
        <aside
          className={`hidden md:flex shrink-0 flex-col overflow-hidden transition-[width] duration-150 ${
            sidebarOpen ? 'w-[224px]' : 'w-[56px]'
          }`}
          style={{
            backgroundColor: 'var(--bg-sidebar)',
            borderRight: '1px solid var(--border)',
          }}
        >
          {/* Business Identity Header */}
          <div
            className={`flex items-center h-[48px] shrink-0 ${
              sidebarOpen ? 'gap-2.5 px-3.5' : 'justify-center px-2'
            }`}
            style={{ borderBottom: '1px solid var(--border)' }}
          >
            {org.logo_url ? (
              <img
                src={org.logo_url}
                alt={org.name}
                className="h-7 w-7 shrink-0 rounded-md object-contain p-0.5"
                style={{ backgroundColor: '#ffffff', border: '1px solid var(--border)' }}
              />
            ) : (
              <GlyphBillLogo size={26} />
            )}
            {sidebarOpen && (
              <div className="min-w-0 flex-1">
                <div className="truncate text-[13px] font-semibold leading-tight">{org.name}</div>
              </div>
            )}
          </div>

          {/* Restrained Compose Action (Linear-style subtle bordered row, zero loud neon fill) */}
          <div className={sidebarOpen ? 'px-2.5 pt-3 pb-1.5' : 'px-2 pt-3 pb-1.5 flex justify-center'}>
            <button
              type="button"
              onClick={() => navigate('new_bill')}
              title={`${newLabel} · Ctrl+N`}
              className={`flex items-center rounded-md border text-[12.5px] font-medium cursor-pointer transition-colors ${
                sidebarOpen ? 'w-full justify-between px-2.5 h-[32px]' : 'w-9 h-9 justify-center p-0'
              }`}
              style={{
                backgroundColor: isNewBillActive ? 'var(--accent-soft)' : 'var(--bg-subtle)',
                borderColor: isNewBillActive ? 'var(--accent)' : 'var(--border)',
                color: isNewBillActive ? 'var(--accent)' : 'var(--fg-primary)',
              }}
            >
              <span className="flex items-center gap-2 min-w-0">
                <Plus size={14} className="shrink-0" style={{ color: 'var(--accent)' }} />
                {sidebarOpen && <span className="truncate">{newLabel}</span>}
              </span>
              {sidebarOpen && (
                <kbd
                  className="rounded px-1.5 py-0.5 text-[10px] font-normal shrink-0"
                  style={{
                    backgroundColor: 'var(--bg-sidebar)',
                    border: '1px solid var(--border)',
                    color: 'var(--fg-muted)',
                  }}
                >
                  Ctrl+N
                </kbd>
              )}
            </button>
          </div>

          {/* Navigation Groups */}
          <nav className="flex-1 overflow-y-auto px-2 py-1.5 space-y-4" aria-label="Main navigation">
            <div className="space-y-0.5">
              {opsItems.map((item) => {
                const Icon = item.icon;
                const active = activeNav === item.id && selectedInvoiceId === null;
                return (
                  <button
                    key={item.id}
                    type="button"
                    title={!sidebarOpen ? item.label : undefined}
                    onClick={() => navigate(item.id)}
                    className={`flex w-full items-center rounded-md text-[12.5px] cursor-pointer border-0 transition-colors ${
                      sidebarOpen ? 'gap-2.5 px-2.5 h-[32px]' : 'justify-center h-9 p-0'
                    }`}
                    style={{
                      backgroundColor: active ? 'var(--bg-subtle)' : 'transparent',
                      color: active ? 'var(--fg-primary)' : 'var(--fg-secondary)',
                      fontWeight: active ? 600 : 500,
                    }}
                  >
                    <Icon
                      size={15}
                      className="shrink-0"
                      style={{ color: active ? 'var(--accent)' : 'var(--fg-muted)' }}
                    />
                    {sidebarOpen && <span className="truncate">{item.label}</span>}
                  </button>
                );
              })}
            </div>

            {adminItems.length > 0 && (
              <div className="space-y-0.5 pt-3" style={{ borderTop: '1px solid var(--border)' }}>
                {sidebarOpen && (
                  <div
                    className="px-2.5 pb-1 text-[10.5px] font-medium uppercase tracking-wider"
                    style={{ color: 'var(--fg-muted)' }}
                  >
                    Manage
                  </div>
                )}
                {adminItems.map((item) => {
                  const Icon = item.icon;
                  const active = activeNav === item.id && selectedInvoiceId === null;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      title={!sidebarOpen ? item.label : undefined}
                      onClick={() => navigate(item.id)}
                      className={`flex w-full items-center rounded-md text-[12.5px] cursor-pointer border-0 transition-colors ${
                        sidebarOpen ? 'gap-2.5 px-2.5 h-[32px]' : 'justify-center h-9 p-0'
                      }`}
                      style={{
                        backgroundColor: active ? 'var(--bg-subtle)' : 'transparent',
                        color: active ? 'var(--fg-primary)' : 'var(--fg-secondary)',
                        fontWeight: active ? 600 : 500,
                      }}
                    >
                      <Icon
                        size={15}
                        className="shrink-0"
                        style={{ color: active ? 'var(--accent)' : 'var(--fg-muted)' }}
                      />
                      {sidebarOpen && <span className="truncate">{item.label}</span>}
                    </button>
                  );
                })}
              </div>
            )}
          </nav>

          {/* Compact User Footer */}
          <div
            className={`flex items-center shrink-0 ${
              sidebarOpen ? 'justify-between gap-2 px-3 py-2.5' : 'justify-center py-2'
            }`}
            style={{ borderTop: '1px solid var(--border)' }}
          >
            {sidebarOpen && (
              <div className="min-w-0">
                <div className="truncate text-xs font-medium">{profile.full_name}</div>
                <div className="text-[11px]" style={{ color: 'var(--fg-muted)' }}>
                  {isAdmin ? 'Admin' : 'Staff'}
                </div>
              </div>
            )}
            <button
              type="button"
              onClick={() => void signOut()}
              className="gb-icon-btn"
              title="Sign out"
              aria-label="Sign out"
            >
              <LogOut size={14} />
            </button>
          </div>
        </aside>

        {/* Right Main Column: Crisp 48px Top Bar + Scrollable Canvas */}
        <div className="flex flex-1 flex-col min-w-0">
          <header
            className="flex h-[48px] shrink-0 items-center justify-between gap-3 px-4 md:px-5"
            style={{
              backgroundColor: 'var(--bg-toolbar)',
              borderBottom: '1px solid var(--border)',
            }}
          >
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={toggleSidebar}
                className="gb-icon-btn hidden md:inline-flex"
                title={sidebarOpen ? 'Collapse sidebar' : 'Expand sidebar'}
                aria-label={sidebarOpen ? 'Collapse sidebar' : 'Expand sidebar'}
              >
                {sidebarOpen ? <PanelLeftClose size={15} /> : <PanelLeftOpen size={15} />}
              </button>

              {/* Mobile Logo */}
              <div className="flex items-center gap-2 md:hidden">
                {org.logo_url ? (
                  <img
                    src={org.logo_url}
                    alt={org.name}
                    className="h-6 w-6 rounded object-contain bg-white p-0.5"
                  />
                ) : (
                  <GlyphBillLogo size={24} />
                )}
              </div>

              <h1 className="truncate text-[13.5px] font-semibold tracking-tight m-0">{pageTitle}</h1>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setCommandPaletteOpen(true)}
                className="gb-cmd-trigger hidden sm:inline-flex min-w-[200px]"
                title="Quick Jump"
              >
                <span className="flex items-center gap-2">
                  <Search size={13} />
                  <span>Quick jump…</span>
                </span>
                <kbd>Ctrl+K</kbd>
              </button>

              <button
                type="button"
                onClick={() => setCommandPaletteOpen(true)}
                className="gb-icon-btn sm:hidden"
                aria-label="Quick jump"
              >
                <Search size={15} />
              </button>

              <button
                type="button"
                onClick={toggleTheme}
                className="gb-icon-btn"
                title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
                aria-label="Toggle theme"
              >
                {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
              </button>

              <button
                type="button"
                onClick={() => setMobileDrawerOpen(true)}
                className="gb-icon-btn md:hidden"
                aria-label="Open navigation menu"
              >
                <Menu size={16} />
              </button>
            </div>
          </header>

          {/* Main Workspace Canvas */}
          <main className="flex-1 overflow-y-auto p-4 pb-20 md:p-5 md:pb-6">
            <div className="mx-auto max-w-6xl">{children}</div>
          </main>
        </div>
      </div>

      {/* Desktop Compact Status Bar */}
      <footer className="gb-statusbar hidden md:flex">
        <div className="flex items-center gap-2">
          <span className="font-medium" style={{ color: 'var(--fg-secondary)' }}>{org.name}</span>
          <span>·</span>
          <span>{profile.full_name}</span>
          <span>·</span>
          <span>{isAdmin ? 'Admin' : 'Staff'}</span>
        </div>
        <div className="flex items-center gap-3 tabular">
          <span className="inline-flex items-center gap-1.5">
            <span
              className="inline-block h-1.5 w-1.5 rounded-full"
              style={{
                backgroundColor: isPreviewMode
                  ? 'var(--accent)'
                  : pendingSyncCount > 0
                    ? 'var(--warning)'
                    : 'var(--success)',
              }}
            />
            {isPreviewMode
              ? 'Local'
              : pendingSyncCount > 0
                ? `${pendingSyncCount} Pending`
                : 'Synced'}
          </span>
          <span>GlyphBill v1.0</span>
        </div>
      </footer>

      {/* Mobile Bottom 4-Tab Bar */}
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
          { id: 'new_bill' as NavSection, label: 'New', icon: Plus },
          { id: 'customers' as NavSection, label: 'Customers', icon: Users },
          { id: (isAdmin ? 'analytics' : 'catalog') as NavSection, label: isAdmin ? 'Reports' : 'Catalog', icon: isAdmin ? BarChart3 : Package },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeNav === tab.id && selectedInvoiceId === null;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => navigate(tab.id)}
              className="flex flex-col items-center justify-center gap-1 py-2 text-[11px] font-medium bg-transparent border-0 cursor-pointer"
              style={{ color: active ? 'var(--accent)' : 'var(--fg-muted)' }}
            >
              <Icon size={16} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Mobile Full Menu Drawer */}
      {mobileDrawerOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/55 md:hidden"
          onClick={() => setMobileDrawerOpen(false)}
        >
          <div
            className="flex h-full w-68 flex-col p-4 space-y-3"
            style={{ backgroundColor: 'var(--bg-sidebar)', borderLeft: '1px solid var(--border)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3" style={{ borderBottom: '1px solid var(--border)' }}>
              <div>
                <div className="text-sm font-semibold">{org.name}</div>
                <div className="text-xs" style={{ color: 'var(--fg-muted)' }}>
                  {profile.full_name} · {isAdmin ? 'Admin' : 'Staff'}
                </div>
              </div>
              <button type="button" onClick={() => setMobileDrawerOpen(false)} className="gb-icon-btn" aria-label="Close menu">
                <X size={15} />
              </button>
            </div>

            <button
              type="button"
              onClick={() => navigate('new_bill')}
              className="gb-btn gb-btn-primary w-full justify-center"
            >
              <Plus size={14} />
              {newLabel}
            </button>

            <div className="flex-1 space-y-0.5 overflow-y-auto">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = activeNav === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigate(item.id)}
                    className="flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-sm font-medium border-0 cursor-pointer"
                    style={{
                      backgroundColor: active ? 'var(--bg-subtle)' : 'transparent',
                      color: active ? 'var(--fg-primary)' : 'var(--fg-secondary)',
                    }}
                  >
                    <Icon size={15} style={{ color: active ? 'var(--accent)' : 'var(--fg-muted)' }} />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => {
                setMobileDrawerOpen(false);
                void signOut();
              }}
              className="gb-btn gb-btn-secondary w-full"
            >
              <LogOut size={14} />
              Sign Out
            </button>
          </div>
        </div>
      )}

      <CommandPalette />
    </div>
  );
}
