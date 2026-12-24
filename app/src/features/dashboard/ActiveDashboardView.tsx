import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CalendarClock,
  CheckCircle2,
  Flame,
  PlusCircle,
  QrCode,
  RefreshCw,
  Search,
} from 'lucide-react';
import { findInvoiceByOrderNo, flushOfflineQueue, listInvoices } from '../../core/dataService';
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

  const today = new Date().toISOString().slice(0, 10);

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
    setNotice(`Synced ${res.synced} queued change(s).${res.failed ? ` ${res.failed} still pending.` : ''}`);
    await load();
  };

  if (!org) return null;

  return (
    <div className="space-y-5">
      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Active Bills &amp; Orders</h1>
          <p className="mt-0.5 text-sm" style={{ color: 'var(--fg-muted)' }}>
            {invoices.length} active · Pending collection:{' '}
            <strong className="tabular" style={{ color: 'var(--fg-primary)' }}>
              {formatMoney(counts.pendingBalance, org.currency_symbol)}
            </strong>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => void load()} className="gb-btn gb-btn-secondary py-2 px-3 text-xs">
            <RefreshCw size={14} />
            Refresh
          </button>
          <button type="button" onClick={() => setActiveNav('new_bill')} className="gb-btn gb-btn-primary">
            <PlusCircle size={16} />
            {org.enabled_modules.tailoring ? 'New Order / Bill' : 'New Bill'}
          </button>
        </div>
      </div>

      {/* Pending Offline Sync Banner */}
      {pendingSyncCount > 0 && (
        <div
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm"
          style={{ backgroundColor: 'var(--warning-soft)', borderColor: 'var(--warning)', color: 'var(--warning)' }}
        >
          <span>{pendingSyncCount} offline update(s) queued to sync with Supabase.</span>
          <button type="button" disabled={syncing} onClick={() => void handleSyncNow()} className="gb-btn gb-btn-secondary py-1 px-3 text-xs">
            {syncing ? 'Syncing…' : 'Sync Now'}
          </button>
        </div>
      )}

      {notice && (
        <div
          className="rounded-lg px-4 py-2.5 text-sm"
          style={{ backgroundColor: 'var(--info-soft)', color: 'var(--info)' }}
        >
          {notice}
        </div>
      )}

      {/* Search + Order QR / Barcode Jump + Filter Tabs */}
      <div className="gb-card p-4 space-y-3.5">
        <div className="grid gap-3 md:grid-cols-12">
          <div className="relative md:col-span-8">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2" style={{ color: 'var(--fg-muted)' }} />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter by customer name, phone, invoice #, or order # (e.g., BL-101)…"
              className="gb-input pl-9"
            />
          </div>

          <form onSubmit={handleQuickJump} className="flex gap-2 md:col-span-4">
            <div className="relative flex-1">
              <QrCode size={15} className="absolute left-3 top-1/2 -translate-y-1/2" style={{ color: 'var(--fg-muted)' }} />
              <input
                value={scanInput}
                onChange={(e) => setScanInput(e.target.value)}
                placeholder="Scan or type Order #"
                className="gb-input pl-9 tabular text-xs"
              />
            </div>
            <button type="submit" className="gb-btn gb-btn-secondary px-3 text-xs shrink-0">
              Open
            </button>
          </form>
        </div>

        <div className="flex flex-wrap gap-2">
          {(
            [
              ['all', `All Active (${invoices.length})`, 'neutral'],
              ['overdue', `Overdue (${counts.overdue})`, counts.overdue > 0 ? 'danger' : 'neutral'],
              ['today', `Due Today (${counts.dueToday})`, counts.dueToday > 0 ? 'warning' : 'neutral'],
              ['ready', `Ready for Pickup (${counts.ready})`, counts.ready > 0 ? 'success' : 'neutral'],
              ['unpaid', `Balance Due (${counts.unpaid})`, 'neutral'],
            ] as const
          ).map(([id, label, tone]) => {
            const active = tab === id;
            const toneColor =
              tone === 'danger'
                ? 'var(--danger)'
                : tone === 'warning'
                  ? 'var(--warning)'
                  : tone === 'success'
                    ? 'var(--success)'
                    : 'var(--fg-secondary)';
            return (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className="rounded-full border px-3 py-1 text-xs font-medium cursor-pointer transition-colors"
                style={{
                  backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-subtle)',
                  borderColor: active ? 'var(--accent)' : 'var(--border)',
                  color: active ? 'var(--accent)' : toneColor,
                }}
              >
                {label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Active Orders / Bills List */}
      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((n) => (
            <div key={n} className="gb-card h-24 animate-pulse" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="gb-card p-10 text-center space-y-3">
          <p className="text-sm font-medium">
            {invoices.length === 0 ? 'No active orders or open bills yet.' : 'No orders match the current filter.'}
          </p>
          <p className="text-xs" style={{ color: 'var(--fg-muted)' }}>
            Create your first bill to track tailoring stages, print A4/thermal receipts with UPI QR, and collect partial payments.
          </p>
          {invoices.length === 0 && (
            <button type="button" onClick={() => setActiveNav('new_bill')} className="gb-btn gb-btn-primary text-xs">
              <PlusCircle size={15} />
              Create First Bill
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((inv) => {
            const overdue = isOverdue(inv);
            const urgent = (inv.items || []).some((i) => i.is_urgent);
            return (
              <button
                key={inv.id}
                type="button"
                onClick={() => openInvoiceDetail(inv.id)}
                className="gb-card w-full p-4 text-left cursor-pointer transition-colors hover:border-[var(--accent)]"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="tabular text-xs font-semibold" style={{ color: 'var(--accent)' }}>
                        {inv.invoice_no}
                      </span>
                      <span className="text-sm font-semibold">{inv.customer_name_snapshot}</span>
                      {inv.customer_mobile_snapshot && (
                        <span className="tabular text-xs" style={{ color: 'var(--fg-muted)' }}>
                          {inv.customer_mobile_snapshot}
                        </span>
                      )}
                      {urgent && (
                        <span
                          className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold"
                          style={{ backgroundColor: 'var(--danger-soft)', color: 'var(--danger)' }}
                        >
                          <Flame size={11} /> Urgent
                        </span>
                      )}
                      {overdue && (
                        <span
                          className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold"
                          style={{ backgroundColor: 'var(--danger-soft)', color: 'var(--danger)' }}
                        >
                          <AlertCircle size={11} /> Overdue
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {(inv.items || []).map((item) => (
                        <span
                          key={item.id}
                          className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs"
                          style={{ backgroundColor: 'var(--bg-subtle)', border: '1px solid var(--border)' }}
                        >
                          {item.item_order_no && (
                            <span className="tabular font-semibold" style={{ color: 'var(--fg-primary)' }}>
                              {item.item_order_no}
                            </span>
                          )}
                          <span style={{ color: 'var(--fg-secondary)' }}>
                            {item.item_name} ×{item.quantity}
                          </span>
                          <span
                            className="rounded px-1.5 py-0.5 text-[10px] font-semibold"
                            style={{
                              backgroundColor:
                                item.work_status === 'ready' || item.work_status === 'delivered' || item.work_status === 'completed'
                                  ? 'var(--success-soft)'
                                  : 'var(--info-soft)',
                              color:
                                item.work_status === 'ready' || item.work_status === 'delivered' || item.work_status === 'completed'
                                  ? 'var(--success)'
                                  : 'var(--info)',
                            }}
                          >
                            {STATUS_LABELS[item.work_status]}
                          </span>
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="text-right space-y-1 shrink-0">
                    <div className="tabular text-sm font-semibold">
                      {formatMoney(inv.total_amount, org.currency_symbol)}
                    </div>
                    {inv.payment_status === 'paid' ? (
                      <span
                        className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold"
                        style={{ backgroundColor: 'var(--success-soft)', color: 'var(--success)' }}
                      >
                        <CheckCircle2 size={11} /> Paid
                      </span>
                    ) : (
                      <div className="text-xs tabular font-medium" style={{ color: 'var(--warning)' }}>
                        Due: {formatMoney(inv.balance_due, org.currency_symbol)}
                      </div>
                    )}
                    {inv.due_date && (
                      <div className="flex items-center justify-end gap-1 text-[11px] tabular" style={{ color: 'var(--fg-muted)' }}>
                        <CalendarClock size={11} />
                        {inv.due_date}
                      </div>
                    )}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
