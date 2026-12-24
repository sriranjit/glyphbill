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
  PlusCircle,
  ReceiptText,
  Search,
  Settings,
  Sun,
  Users,
  X,
} from 'lucide-react';
import { useAppStore, type NavSection } from '../core/store';
import { CommandPalette } from './CommandPalette';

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
    { id: 'dashboard', label: 'Active Orders & Bills', shortLabel: 'Active', section: 'operations', icon: LayoutDashboard },
    { id: 'customers', label: 'Customers', shortLabel: 'Customers', section: 'operations', icon: Users },
    { id: 'catalog', label: org.enabled_modules.inventory ? 'Catalog & Stock' : 'Garments & Rates', shortLabel: 'Catalog', section: 'operations', icon: Package },
    ...(canViewHistory
      ? [{ id: 'history' as NavSection, label: 'Completed History', shortLabel: 'History', section: 'operations' as const, icon: History }]
      : []),
    { id: 'analytics', label: 'Analytics & Cash Book', shortLabel: 'Analytics', section: 'admin', icon: BarChart3, adminOnly: true },
    { id: 'settings', label: 'Settings & Users', shortLabel: 'Settings', section: 'admin', icon: Settings, adminOnly: true },
  ];

  const navItems = allNavItems.filter((item) => !item.adminOnly || isAdmin);
  const opsItems = navItems.filter((i) => i.section === 'operations');
  const adminItems = navItems.filter((i) => i.section === 'admin');

  const pageTitle =
    selectedInvoiceId !== null
      ? 'Bill & Order Details'
      : activeNav === 'new_bill'
        ? org.enabled_modules.tailoring
          ? 'New Order & Bill'
          : 'New Bill'
        : navItems.find((n) => n.id === activeNav)?.label || 'Active Orders & Bills';

  const navigate = (id: NavSection) => {
    setActiveNav(id);
    setMobileDrawerOpen(false);
  };

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden" style={{ backgroundColor: 'var(--bg-canvas)' }}>
      <div className="flex flex-1 min-h-0 overflow-hidden">
        {/* Desktop Collapsible Sidebar (Full 240px <-> Compact 64px Icon Rail) */}
        <aside
          className={`hidden md:flex shrink-0 flex-col overflow-hidden transition-[width] duration-150 ${
            sidebarOpen ? 'w-[240px]' : 'w-[64px]'
          }`}
          style={{
            backgroundColor: 'var(--bg-sidebar)',
            borderRight: '1px solid var(--border)',
          }}
        >
          {/* Business Identity Header */}
          <div
            className={`flex items-center h-[56px] shrink-0 ${
              sidebarOpen ? 'gap-3 px-4' : 'justify-center px-2'
            }`}
            style={{ borderBottom: '1px solid var(--border)' }}
          >
            {org.logo_url ? (
              <img
                src={org.logo_url}
                alt={org.name}
                className="h-8 w-8 shrink-0 rounded-lg object-contain p-0.5"
                style={{ backgroundColor: '#ffffff', border: '1px solid var(--border)' }}
              />
            ) : (
              <div className="gb-brand-emblem">
                <ReceiptText size={15} />
              </div>
            )}
            {sidebarOpen && (
              <div className="min-w-0 flex-1">
                <div className="truncate text-[13.5px] font-semibold leading-tight">{org.name}</div>
                <div className="truncate text-[11px]" style={{ color: 'var(--fg-muted)' }}>
                  {org.tagline || 'Billing Workspace'}
                </div>
              </div>
            )}
          </div>

          {/* Primary Action Button */}
          <div className={sidebarOpen ? 'p-3 pb-2' : 'p-2.5 pb-1.5 flex justify-center'}>
            <button
              type="button"
              onClick={() => navigate('new_bill')}
              title={org.enabled_modules.tailoring ? 'New Order / Bill' : 'New Bill'}
              className={`gb-btn gb-btn-primary ${sidebarOpen ? 'w-full justify-center' : 'w-10 h-10 p-0'}`}
            >
              <PlusCircle size={16} />
              {sidebarOpen && (
                <span>{org.enabled_modules.tailoring ? 'New Order / Bill' : 'New Bill'}</span>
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
                    className={`flex w-full items-center rounded-lg text-[13px] font-medium cursor-pointer border-0 transition-colors ${
                      sidebarOpen ? 'gap-2.5 px-3 py-2' : 'justify-center h-10 p-0'
                    }`}
                    style={{
                      backgroundColor: active ? 'var(--accent-soft)' : 'transparent',
                      color: active ? 'var(--accent)' : 'var(--fg-secondary)',
                    }}
                  >
                    <Icon size={16} className="shrink-0" />
                    {sidebarOpen && <span className="truncate">{item.label}</span>}
                  </button>
                );
              })}
            </div>

            {adminItems.length > 0 && (
              <div className="space-y-0.5 pt-3" style={{ borderTop: '1px solid var(--border)' }}>
                {sidebarOpen && (
                  <div className="px-3 pb-1 text-[10.5px] font-semibold uppercase tracking-wider" style={{ color: 'var(--fg-muted)' }}>
                    Administration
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
                      className={`flex w-full items-center rounded-lg text-[13px] font-medium cursor-pointer border-0 transition-colors ${
                        sidebarOpen ? 'gap-2.5 px-3 py-2' : 'justify-center h-10 p-0'
                      }`}
                      style={{
                        backgroundColor: active ? 'var(--accent-soft)' : 'transparent',
                        color: active ? 'var(--accent)' : 'var(--fg-secondary)',
                      }}
                    >
                      <Icon size={16} className="shrink-0" />
                      {sidebarOpen && <span className="truncate">{item.label}</span>}
                    </button>
                  );
                })}
              </div>
            )}
          </nav>

          {/* User Profile Card */}
          <div
            className={`flex items-center shrink-0 ${
              sidebarOpen ? 'justify-between gap-2 px-3.5 py-3' : 'justify-center py-2.5'
            }`}
            style={{ borderTop: '1px solid var(--border)', backgroundColor: 'var(--bg-chrome)' }}
          >
            {sidebarOpen && (
              <div className="min-w-0">
                <div className="truncate text-xs font-semibold">{profile.full_name}</div>
                <div className="flex items-center gap-1.5 mt-0.5">
                  <span
                    className="rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase"
                    style={{
                      backgroundColor: isAdmin ? 'var(--accent-soft)' : 'var(--info-soft)',
                      color: isAdmin ? 'var(--accent)' : 'var(--info)',
                    }}
                  >
                    {isAdmin ? 'Admin' : 'Staff'}
                  </span>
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
              <LogOut size={15} />
            </button>
          </div>
        </aside>

        {/* Right Main Column: Clean Top Bar + Scrollable Canvas */}
        <div className="flex flex-1 flex-col min-w-0">
          <header
            className="flex h-[56px] shrink-0 items-center justify-between gap-3 px-4 md:px-6"
            style={{
              backgroundColor: 'var(--bg-toolbar)',
              borderBottom: '1px solid var(--border)',
            }}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={toggleSidebar}
                className="gb-icon-btn hidden md:inline-flex"
                title={sidebarOpen ? 'Collapse sidebar' : 'Expand sidebar'}
                aria-label={sidebarOpen ? 'Collapse sidebar' : 'Expand sidebar'}
              >
                {sidebarOpen ? <PanelLeftClose size={16} /> : <PanelLeftOpen size={16} />}
              </button>

              {/* Mobile Shop Logo */}
              <div className="flex items-center gap-2 md:hidden">
                {org.logo_url ? (
                  <img
                    src={org.logo_url}
                    alt={org.name}
                    className="h-7 w-7 rounded-md object-contain bg-white p-0.5"
                  />
                ) : (
                  <div className="gb-brand-emblem h-7 w-7">
                    <ReceiptText size={13} />
                  </div>
                )}
              </div>

              <span className="truncate text-[14.5px] font-semibold tracking-tight">{pageTitle}</span>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {/* Single Quick Jump control (pill on >= sm, compact icon on mobile) */}
              <button
                type="button"
                onClick={() => setCommandPaletteOpen(true)}
                className="gb-cmd-trigger hidden sm:inline-flex min-w-[210px]"
                title="Quick Jump"
              >
                <span className="flex items-center gap-2">
                  <Search size={14} />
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
                <Search size={16} />
              </button>

              <button
                type="button"
                onClick={toggleTheme}
                className="gb-icon-btn"
                title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
                aria-label="Toggle theme"
              >
                {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
              </button>

              {/* Mobile Navigation Drawer Trigger (Strictly Hidden on Desktop) */}
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(true)}
                className="gb-icon-btn md:hidden"
                aria-label="Open navigation menu"
              >
                <Menu size={17} />
              </button>
            </div>
          </header>

          {/* Main Workspace Canvas */}
          <main className="flex-1 overflow-y-auto p-4 pb-20 md:p-6 md:pb-6">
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
              ? 'Local Workspace'
              : pendingSyncCount > 0
                ? `${pendingSyncCount} Pending Sync`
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
          { id: 'new_bill' as NavSection, label: 'New Bill', icon: PlusCircle },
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
              <Icon size={17} />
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
            className="flex h-full w-72 flex-col p-4 space-y-4"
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
                <X size={16} />
              </button>
            </div>

            <button
              type="button"
              onClick={() => navigate('new_bill')}
              className="gb-btn gb-btn-primary w-full justify-center"
            >
              <PlusCircle size={15} />
              {org.enabled_modules.tailoring ? 'New Order / Bill' : 'New Bill'}
            </button>

            <div className="flex-1 space-y-1 overflow-y-auto">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = activeNav === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigate(item.id)}
                    className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium border-0 cursor-pointer"
                    style={{
                      backgroundColor: active ? 'var(--accent-soft)' : 'transparent',
                      color: active ? 'var(--accent)' : 'var(--fg-secondary)',
                    }}
                  >
                    <Icon size={16} />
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
              <LogOut size={15} />
              Sign Out
            </button>
          </div>
        </div>
      )}

      <CommandPalette />
    </div>
  );
}
