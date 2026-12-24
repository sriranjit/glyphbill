import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ChevronRight,
  Flame,
  Plus,
  QrCode,
  RefreshCw,
  Search,
} from 'lucide-react';
import { findInvoiceByOrderNo, flushOfflineQueue, listInvoices } from '../../core/dataService';
import { localIsoDate } from '../../core/dateUtils';
import { formatMoney } from '../../core/numberToWords';
import { useAppStore } from '../../core/store';
import type { Invoice, WorkStatus } from '../../types/database';

type FilterTab = 'all' | 'overdue' | 'today' | 'ready' | 'unpaid';

const STATUS_LABELS: Record<WorkStatus, string> = {
  accepted: 'Accepted',
  cutting: 'Cutting',
  stitching: 'Stitching',
  ready: 'Ready',
  delivered: 'Delivered',
  completed: 'Done',
  cancelled: 'Cancelled',
};

export function ActiveDashboardView() {
  const org = useAppStore((s) => s.organization);
  const setActiveNav = useAppStore((s) => s.setActiveNav);
  const openInvoiceDetail = useAppStore((s) => s.openInvoiceDetail);
  const pendingSyncCount = useAppStore((s) => s.pendingSyncCount);

  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [tab, setTab] = useState<FilterTab>('all');
  const [scanInput, setScanInput] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setInvoices(await listInvoices({ scope: 'active', limit: 150 }));
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Unable to load active orders');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const today = localIsoDate();

  const isOverdue = (inv: Invoice) =>
    (inv.items || []).some(
      (i) => ['accepted', 'cutting', 'stitching', 'ready'].includes(i.work_status) && Boolean(i.due_date && i.due_date < today),
    );

  const isDueToday = (inv: Invoice) =>
    (inv.items || []).some(
      (i) => ['accepted', 'cutting', 'stitching', 'ready'].includes(i.work_status) && i.due_date === today,
    );

  const isReady = (inv: Invoice) => (inv.items || []).some((i) => i.work_status === 'ready');

  const counts = useMemo(() => {
    let overdue = 0;
    let dueToday = 0;
    let ready = 0;
    let unpaid = 0;
    let pendingBalance = 0;

    invoices.forEach((inv) => {
      if (isOverdue(inv)) overdue++;
      if (isDueToday(inv)) dueToday++;
      if (isReady(inv)) ready++;
      if (inv.payment_status !== 'paid') {
        unpaid++;
        pendingBalance += Number(inv.balance_due) || 0;
      }
    });
    return { overdue, dueToday, ready, unpaid, pendingBalance };
  }, [invoices, today]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return invoices.filter((inv) => {
      if (tab === 'overdue' && !isOverdue(inv)) return false;
      if (tab === 'today' && !isDueToday(inv)) return false;
      if (tab === 'ready' && !isReady(inv)) return false;
      if (tab === 'unpaid' && inv.payment_status === 'paid') return false;
      if (!q) return true;
      return (
        inv.invoice_no.toLowerCase().includes(q) ||
        inv.customer_name_snapshot.toLowerCase().includes(q) ||
        inv.customer_mobile_snapshot.includes(q) ||
        (inv.items || []).some(
          (i) =>
            i.item_name.toLowerCase().includes(q) ||
            (i.item_order_no || '').toLowerCase().includes(q),
        )
      );
    });
  }, [invoices, search, tab, today]);

  const handleQuickJump = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!scanInput.trim()) return;
    setNotice(null);
    const invId = await findInvoiceByOrderNo(scanInput);
    if (invId) {
      setScanInput('');
      openInvoiceDetail(invId);
    } else {
      setNotice(`No order or invoice found matching "${scanInput.trim()}".`);
    }
  };

  const handleSyncNow = async () => {
    setSyncing(true);
    const res = await flushOfflineQueue();
    setSyncing(false);
    setNotice(`Synced ${res.synced} queued update.${res.failed ? ` ${res.failed} still pending.` : ''}`);
    await load();
  };

  if (!org) return null;

  return (
    <div className="space-y-4">
      {/* Pending Offline Sync Banner */}
      {pendingSyncCount > 0 && (
        <div
          className="flex flex-wrap items-center justify-between gap-3 rounded-md border px-3.5 py-2.5 text-xs"
          style={{ backgroundColor: 'var(--warning-soft)', borderColor: 'var(--warning)', color: 'var(--warning)' }}
        >
          <span>{pendingSyncCount} offline changes queued to sync.</span>
          <button type="button" disabled={syncing} onClick={() => void handleSyncNow()} className="gb-btn gb-btn-secondary h-7 text-xs">
            {syncing ? 'Syncing…' : 'Sync Now'}
          </button>
        </div>
      )}

      {notice && (
        <div
          className="rounded-md px-3.5 py-2 text-xs font-medium"
          style={{ backgroundColor: 'var(--info-soft)', color: 'var(--info)' }}
        >
          {notice}
        </div>
      )}

      {/* Unified Desktop Ledger Panel */}
      <section className="gb-card overflow-hidden">
        {/* Top Row: Underline Filter Tabs + Compact Summary & Primary CTA */}
        <div
          className="flex flex-wrap items-center justify-between gap-2 px-3"
          style={{ borderBottom: '1px solid var(--border)' }}
        >
          <div className="gb-tab-bar" role="tablist" aria-label="Order status filters">
            {(
              [
                ['all', 'All Active', invoices.length],
                ['overdue', 'Overdue', counts.overdue],
                ['today', 'Due Today', counts.dueToday],
                ['ready', 'Ready', counts.ready],
                ['unpaid', 'Balance Due', counts.unpaid],
              ] as const
            ).map(([id, label, count]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={tab === id}
                onClick={() => setTab(id)}
                className={`gb-tab-btn ${tab === id ? 'active' : ''}`}
              >
                <span>{label}</span>
                <span className="gb-tab-count">{count}</span>
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 py-1.5">
            <span className="hidden sm:inline text-xs" style={{ color: 'var(--fg-muted)' }}>
              Pending{' '}
              <strong className="tabular font-semibold" style={{ color: 'var(--fg-primary)' }}>
                {formatMoney(counts.pendingBalance, org.currency_symbol)}
              </strong>
            </span>
            <button
              type="button"
              onClick={() => void load()}
              className="gb-icon-btn"
              title="Refresh orders"
              aria-label="Refresh"
            >
              <RefreshCw size={14} />
            </button>
            <button type="button" onClick={() => setActiveNav('new_bill')} className="gb-btn gb-btn-primary">
              <Plus size={14} />
              {org.enabled_modules.tailoring ? 'New Order' : 'New Bill'}
            </button>
          </div>
        </div>

        {/* Integrated Filter & Order Scan Bar */}
        <div
          className="grid gap-2.5 p-3 md:grid-cols-12"
          style={{ borderBottom: '1px solid var(--border)', backgroundColor: 'var(--bg-toolbar)' }}
        >
          <div className="gb-field-box md:col-span-8">
            <Search size={14} className="shrink-0" style={{ color: 'var(--fg-muted)' }} />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter by customer name, mobile, invoice, or order number…"
            />
          </div>

          <form onSubmit={handleQuickJump} className="flex gap-2 md:col-span-4">
            <div className="gb-field-box flex-1">
              <QrCode size={14} className="shrink-0" style={{ color: 'var(--fg-muted)' }} />
              <input
                value={scanInput}
                onChange={(e) => setScanInput(e.target.value)}
                placeholder="Scan or type Order #"
                className="tabular"
              />
            </div>
            <button type="submit" className="gb-btn gb-btn-secondary px-3 shrink-0">
              Open
            </button>
          </form>
        </div>

        {/* Structured Hairline Ledger Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[13px] border-collapse">
            <thead>
              <tr
                className="text-[11px] uppercase tracking-wider"
                style={{
                  borderBottom: '1px solid var(--border)',
                  backgroundColor: 'var(--bg-subtle)',
                  color: 'var(--fg-muted)',
                }}
              >
                <th className="px-4 py-2 font-medium">Invoice</th>
                <th className="px-4 py-2 font-medium">Customer</th>
                <th className="px-4 py-2 font-medium">Items &amp; Stage</th>
                <th className="px-4 py-2 font-medium">Due Date</th>
                <th className="px-4 py-2 text-right font-medium">Total</th>
                <th className="px-4 py-2 text-right font-medium">Payment</th>
                <th className="w-7 pr-3" aria-hidden="true" />
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-xs" style={{ color: 'var(--fg-muted)' }}>
                    Loading active orders…
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-12 text-center space-y-2.5">
                    <div className="text-sm font-medium">
                      {invoices.length === 0 ? 'No active orders yet' : 'No matching orders'}
                    </div>
                    {invoices.length === 0 && (
                      <button type="button" onClick={() => setActiveNav('new_bill')} className="gb-btn gb-btn-primary">
                        <Plus size={14} />
                        Create First Bill
                      </button>
                    )}
                  </td>
                </tr>
              ) : (
                filtered.map((inv) => {
                  const overdue = isOverdue(inv);
                  const urgent = (inv.items || []).some((i) => i.is_urgent);
                  return (
                    <tr
                      key={inv.id}
                      onClick={() => openInvoiceDetail(inv.id)}
                      className="group cursor-pointer transition-colors hover:bg-[var(--bg-hover)]"
                      style={{ borderBottom: '1px solid var(--border)' }}
                    >
                      <td className="px-4 py-3 align-top whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <span className="tabular font-semibold" style={{ color: 'var(--fg-primary)' }}>
                            {inv.invoice_no}
                          </span>
                          {urgent && (
                            <span
                              title="Urgent order"
                              className="inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[10px] font-semibold"
                              style={{ backgroundColor: 'var(--danger-soft)', color: 'var(--danger)' }}
                            >
                              <Flame size={10} /> Urgent
                            </span>
                          )}
                        </div>
                        <div className="tabular text-[11px] mt-0.5" style={{ color: 'var(--fg-muted)' }}>
                          {inv.invoice_date}
                        </div>
                      </td>

                      <td className="px-4 py-3 align-top">
                        <div className="font-medium">{inv.customer_name_snapshot}</div>
                        {inv.customer_mobile_snapshot && (
                          <div className="tabular text-[11.5px] mt-0.5" style={{ color: 'var(--fg-muted)' }}>
                            {inv.customer_mobile_snapshot}
                          </div>
                        )}
                      </td>

                      <td className="px-4 py-3 align-top">
                        <div className="space-y-1">
                          {(inv.items || []).map((item) => (
                            <div key={item.id} className="flex flex-wrap items-center gap-1.5 text-xs">
                              {item.item_order_no && (
                                <span className="tabular text-[11px] font-medium" style={{ color: 'var(--fg-muted)' }}>
                                  {item.item_order_no}
                                </span>
                              )}
                              <span>{item.item_name}</span>
                              {item.quantity !== 1 && (
                                <span className="tabular text-[11px]" style={{ color: 'var(--fg-muted)' }}>
                                  × {item.quantity}
                                </span>
                              )}
                              <span
                                className="rounded px-1.5 py-0.5 text-[10.5px] font-medium"
                                style={{
                                  backgroundColor:
                                    item.work_status === 'ready' || item.work_status === 'delivered' || item.work_status === 'completed'
                                      ? 'var(--success-soft)'
                                      : 'var(--bg-subtle)',
                                  color:
                                    item.work_status === 'ready' || item.work_status === 'delivered' || item.work_status === 'completed'
                                      ? 'var(--success)'
                                      : 'var(--fg-secondary)',
                                }}
                              >
                                {STATUS_LABELS[item.work_status]}
                              </span>
                            </div>
                          ))}
                        </div>
                      </td>

                      <td className="px-4 py-3 align-top whitespace-nowrap tabular text-xs">
                        {inv.due_date ? (
                          <span
                            className="inline-flex items-center gap-1"
                            style={{ color: overdue ? 'var(--danger)' : 'var(--fg-secondary)' }}
                          >
                            {overdue && <AlertCircle size={12} />}
                            {inv.due_date}
                          </span>
                        ) : (
                          <span style={{ color: 'var(--fg-muted)' }}>—</span>
                        )}
                      </td>

                      <td className="px-4 py-3 align-top text-right whitespace-nowrap tabular font-medium">
                        {formatMoney(inv.total_amount, org.currency_symbol)}
                      </td>

                      <td className="px-4 py-3 align-top text-right whitespace-nowrap">
                        {inv.payment_status === 'paid' ? (
                          <span
                            className="rounded px-2 py-0.5 text-[11px] font-medium"
                            style={{ backgroundColor: 'var(--success-soft)', color: 'var(--success)' }}
                          >
                            Paid
                          </span>
                        ) : (
                          <div className="tabular text-xs font-medium" style={{ color: 'var(--warning)' }}>
                            Due {formatMoney(inv.balance_due, org.currency_symbol)}
                          </div>
                        )}
                      </td>

                      <td className="w-7 pr-3 pl-0 py-3 align-middle text-right">
                        <ChevronRight
                          size={14}
                          className="inline-block opacity-0 -translate-x-0.5 group-hover:opacity-100 group-hover:translate-x-0 transition-all duration-150"
                          style={{ color: 'var(--fg-muted)' }}
                        />
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
