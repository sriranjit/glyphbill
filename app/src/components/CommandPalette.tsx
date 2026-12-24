import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  CornerDownLeft,
  FileText,
  History,
  LayoutDashboard,
  Moon,
  Package,
  PlusCircle,
  Search,
  Settings,
  Sun,
  User,
  Users,
  X,
} from 'lucide-react';
import { listCustomers, listInvoices } from '../core/dataService';
import { formatMoney } from '../core/numberToWords';
import { useAppStore, type NavSection } from '../core/store';
import type { Customer, Invoice } from '../types/database';

interface CommandAction {
  id: string;
  group: 'Navigation' | 'Orders & Bills' | 'Customers' | 'Preferences';
  label: string;
  subtitle: string;
  badge?: string;
  icon: typeof Search;
  run: () => void;
}

export function CommandPalette() {
  const open = useAppStore((s) => s.commandPaletteOpen);
  const setOpen = useAppStore((s) => s.setCommandPaletteOpen);
  const setActiveNav = useAppStore((s) => s.setActiveNav);
  const openInvoiceDetail = useAppStore((s) => s.openInvoiceDetail);
  const toggleTheme = useAppStore((s) => s.toggleTheme);
  const theme = useAppStore((s) => s.theme);
  const profile = useAppStore((s) => s.profile);
  const org = useAppStore((s) => s.organization);

  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [recentInvoices, setRecentInvoices] = useState<Invoice[]>([]);
  const [recentCustomers, setRecentCustomers] = useState<Customer[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);

  const isAdmin = profile?.role === 'admin' || profile?.role === 'super_admin';
  const canViewHistory = isAdmin || (org?.staff_permissions?.can_view_history ?? true);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen(!open);
      } else if (e.key === 'Escape' && open) {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, setOpen]);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setSelectedIndex(0);
    setTimeout(() => inputRef.current?.focus(), 10);
    void Promise.all([
      listInvoices({ scope: 'all', limit: 25 }).catch(() => []),
      listCustomers('').catch(() => []),
    ]).then(([invs, custs]) => {
      setRecentInvoices(invs);
      setRecentCustomers(custs);
    });
  }, [open]);

  const actions = useMemo<CommandAction[]>(() => {
    const go = (nav: NavSection) => () => {
      setActiveNav(nav);
      setOpen(false);
    };

    const list: CommandAction[] = [
      {
        id: 'nav-new',
        group: 'Navigation',
        label: org?.enabled_modules.tailoring ? 'New Order & Bill' : 'New Bill',
        subtitle: 'Create invoice and collect payment',
        badge: 'Ctrl+N',
        icon: PlusCircle,
        run: go('new_bill'),
      },
      {
        id: 'nav-dashboard',
        group: 'Navigation',
        label: 'Active Orders & Bills',
        subtitle: 'Track active jobs and balances',
        icon: LayoutDashboard,
        run: go('dashboard'),
      },
      {
        id: 'nav-customers',
        group: 'Navigation',
        label: 'Customers',
        subtitle: 'Contacts and saved measurements',
        icon: Users,
        run: go('customers'),
      },
      {
        id: 'nav-catalog',
        group: 'Navigation',
        label: org?.enabled_modules.inventory ? 'Catalog & Stock' : 'Garments & Rates',
        subtitle: 'Items, pricing, and prefixes',
        icon: Package,
        run: go('catalog'),
      },
    ];

    if (canViewHistory) {
      list.push({
        id: 'nav-history',
        group: 'Navigation',
        label: 'Completed History',
        subtitle: 'Delivered and paid bills',
        icon: History,
        run: go('history'),
      });
    }

    if (isAdmin) {
      list.push(
        {
          id: 'nav-analytics',
          group: 'Navigation',
          label: 'Analytics & Cash Book',
          subtitle: 'Revenue, collections, and exports',
          badge: 'Admin',
          icon: BarChart3,
          run: go('analytics'),
        },
        {
          id: 'nav-settings',
          group: 'Navigation',
          label: 'Settings & Users',
          subtitle: 'Branding, modules, staff rules, and logins',
          badge: 'Admin',
          icon: Settings,
          run: go('settings'),
        },
      );
    }

    const q = query.trim().toLowerCase();
    if (q) {
      recentInvoices
        .filter(
          (inv) =>
            inv.invoice_no.toLowerCase().includes(q) ||
            inv.customer_name_snapshot.toLowerCase().includes(q) ||
            inv.customer_mobile_snapshot.includes(q) ||
            (inv.items || []).some((it) => (it.item_order_no || '').toLowerCase().includes(q)),
        )
        .slice(0, 5)
        .forEach((inv) => {
          list.push({
            id: `inv-${inv.id}`,
            group: 'Orders & Bills',
            label: `${inv.invoice_no} · ${inv.customer_name_snapshot}`,
            subtitle: `${inv.invoice_date} · ${formatMoney(inv.total_amount, org?.currency_symbol || '₹')}`,
            badge: inv.payment_status,
            icon: FileText,
            run: () => {
              openInvoiceDetail(inv.id);
              setOpen(false);
            },
          });
        });

      recentCustomers
        .filter(
          (c) =>
            c.name.toLowerCase().includes(q) ||
            c.mobile.includes(q) ||
            c.customer_code.toLowerCase().includes(q),
        )
        .slice(0, 4)
        .forEach((c) => {
          list.push({
            id: `cust-${c.id}`,
            group: 'Customers',
            label: c.name,
            subtitle: c.mobile ? `${c.customer_code} · ${c.mobile}` : c.customer_code,
            icon: User,
            run: go('customers'),
          });
        });
    }

    list.push({
      id: 'toggle-theme',
      group: 'Preferences',
      label: theme === 'light' ? 'Switch to Dark Theme' : 'Switch to Light Theme',
      subtitle: 'Change workspace appearance',
      icon: theme === 'light' ? Moon : Sun,
      run: () => {
        toggleTheme();
        setOpen(false);
      },
    });

    return list;
  }, [
    canViewHistory,
    isAdmin,
    openInvoiceDetail,
    org?.currency_symbol,
    org?.enabled_modules.inventory,
    org?.enabled_modules.tailoring,
    query,
    recentCustomers,
    recentInvoices,
    setActiveNav,
    setOpen,
    theme,
    toggleTheme,
  ]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return actions;
    return actions.filter(
      (a) =>
        a.group === 'Orders & Bills' ||
        a.group === 'Customers' ||
        a.label.toLowerCase().includes(q) ||
        a.subtitle.toLowerCase().includes(q),
    );
  }, [actions, query]);

  const grouped = useMemo(() => {
    const order: CommandAction['group'][] = ['Navigation', 'Orders & Bills', 'Customers', 'Preferences'];
    return order
      .map((g) => ({ group: g, items: filtered.filter((a) => a.group === g) }))
      .filter((sec) => sec.items.length > 0);
  }, [filtered]);

  if (!open) return null;

  let flatCursor = -1;

  return (
    <div
      className="gb-backdrop-enter fixed inset-0 z-50 flex items-start justify-center px-4 pt-[11vh]"
      style={{
        backgroundColor: 'rgba(8, 10, 16, 0.62)',
        backdropFilter: 'blur(6px)',
        WebkitBackdropFilter: 'blur(6px)',
      }}
      onClick={() => setOpen(false)}
      role="dialog"
      aria-modal="true"
      aria-label="Quick jump"
    >
      <div
        className="gb-pop-enter w-full max-w-lg overflow-hidden rounded-2xl border"
        style={{
          backgroundColor: 'var(--bg-elevated)',
          borderColor: 'var(--border-strong)',
          boxShadow: 'var(--shadow-lg), var(--card-top-sheen)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Search Header */}
        <div
          className="flex items-center gap-3 px-4 h-[52px]"
          style={{ borderBottom: '1px solid var(--border)' }}
        >
          <Search size={16} className="shrink-0" style={{ color: 'var(--accent)' }} />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIndex(0);
            }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setSelectedIndex((i) => Math.min(i + 1, Math.max(filtered.length - 1, 0)));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setSelectedIndex((i) => Math.max(i - 1, 0));
              } else if (e.key === 'Enter' && filtered[selectedIndex]) {
                e.preventDefault();
                filtered[selectedIndex].run();
              }
            }}
            placeholder="Search screens, bill numbers, or customers…"
            className="flex-1 min-w-0 bg-transparent border-0 text-[13.5px] outline-none"
            style={{ color: 'var(--fg-primary)' }}
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setSelectedIndex(0);
                inputRef.current?.focus();
              }}
              className="gb-icon-btn h-6 min-w-6 p-0"
              aria-label="Clear search"
            >
              <X size={13} />
            </button>
          )}
          <kbd
            className="rounded-md px-1.5 py-0.5 text-[10.5px] font-medium shrink-0"
            style={{
              backgroundColor: 'var(--kbd-bg)',
              color: 'var(--fg-muted)',
              border: '1px solid var(--kbd-border)',
            }}
          >
            Esc
          </kbd>
        </div>

        {/* Grouped Command List */}
        <div className="max-h-[340px] overflow-y-auto p-2 space-y-3">
          {grouped.length === 0 ? (
            <div className="px-4 py-10 text-center space-y-1">
              <div className="text-sm font-medium">No matches for "{query}"</div>
              <p className="text-xs" style={{ color: 'var(--fg-muted)' }}>
                Try searching for a page name, invoice number, or customer phone.
              </p>
            </div>
          ) : (
            grouped.map((section) => (
              <div key={section.group} className="space-y-0.5">
                <div
                  className="px-2.5 pb-1 text-[10.5px] font-semibold uppercase tracking-wider"
                  style={{ color: 'var(--fg-muted)' }}
                >
                  {section.group}
                </div>
                {section.items.map((item) => {
                  flatCursor += 1;
                  const idx = flatCursor;
                  const Icon = item.icon;
                  const active = idx === selectedIndex;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={item.run}
                      onMouseEnter={() => setSelectedIndex(idx)}
                      className="flex w-full items-center justify-between gap-3 rounded-xl px-2.5 py-2 text-left border cursor-pointer transition-all duration-150"
                      style={{
                        background: active ? 'var(--tab-active-bg)' : 'transparent',
                        borderColor: active ? 'var(--tab-active-border)' : 'transparent',
                        boxShadow: active ? 'var(--tab-active-shadow)' : 'none',
                      }}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border transition-all duration-150"
                          style={{
                            background: active ? 'var(--btn-primary-bg)' : 'var(--bg-subtle)',
                            borderColor: active ? 'var(--btn-primary-border)' : 'var(--border)',
                            color: active ? '#ffffff' : 'var(--fg-secondary)',
                          }}
                        >
                          <Icon size={15} />
                        </div>
                        <div className="min-w-0">
                          <div
                            className="truncate text-[13px] font-medium"
                            style={{ color: active ? 'var(--tab-active-fg)' : 'var(--fg-primary)' }}
                          >
                            {item.label}
                          </div>
                          <div className="truncate text-[11.5px]" style={{ color: 'var(--fg-muted)' }}>
                            {item.subtitle}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {item.badge && (
                          <span
                            className="rounded-md px-1.5 py-0.5 text-[10.5px] font-medium capitalize"
                            style={{
                              backgroundColor: 'var(--bg-subtle)',
                              color: 'var(--fg-muted)',
                              border: '1px solid var(--border)',
                            }}
                          >
                            {item.badge}
                          </span>
                        )}
                        {active && (
                          <CornerDownLeft size={13} style={{ color: 'var(--accent)' }} />
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            ))
          )}
        </div>

        {/* Footer Shortcut Legend */}
        <div
          className="flex items-center justify-between px-4 py-2 text-[11px]"
          style={{
            backgroundColor: 'var(--bg-chrome)',
            borderTop: '1px solid var(--border)',
            color: 'var(--fg-muted)',
          }}
        >
          <div className="flex items-center gap-3">
            <span>↑↓ Navigate</span>
            <span>↵ Open</span>
            <span>Esc Close</span>
          </div>
          <span>Quick Jump</span>
        </div>
      </div>
    </div>
  );
}
