import { useCallback, useEffect, useState } from 'react';
import * as XLSX from 'xlsx';
import { Download, HardDriveDownload, RefreshCw, ShieldAlert } from 'lucide-react';
import { DatePicker } from '../../components/DatePicker';
import {
  buildFullBackupJson,
  getDayCashbook,
  getOrgAnalytics,
  listInvoices,
} from '../../core/dataService';
import { localIsoOffset, localMonthStartIso } from '../../core/dateUtils';
import { formatMoney } from '../../core/numberToWords';
import { useAppStore } from '../../core/store';
import { validateDateRange } from '../../core/validation';
import type { DayCashbook, OrgAnalytics } from '../../types/database';

function isoDaysAgo(days: number): string {
  return localIsoOffset(-days);
}

function isoStartOfMonth(): string {
  return localMonthStartIso();
}

type RangePresetId = 'today' | '7d' | '30d' | '90d' | 'month' | 'custom';

export function AnalyticsView() {
  const org = useAppStore((s) => s.organization);
  const profile = useAppStore((s) => s.profile);
  const isAdmin = profile?.role === 'admin' || profile?.role === 'super_admin';

  const [preset, setPreset] = useState<RangePresetId>('30d');
  const [fromDate, setFromDate] = useState(isoDaysAgo(30));
  const [toDate, setToDate] = useState(isoDaysAgo(0));
  const [cashDate, setCashDate] = useState(isoDaysAgo(0));

  const [analytics, setAnalytics] = useState<OrgAnalytics | null>(null);
  const [cashbook, setCashbook] = useState<DayCashbook | null>(null);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const rangeError = validateDateRange(fromDate, toDate);
  const todayIso = isoDaysAgo(0);
  const yesterdayIso = isoDaysAgo(1);

  const load = useCallback(async () => {
    if (!isAdmin || rangeError) return;
    setLoading(true);
    setNotice(null);
    try {
      const [a, c] = await Promise.all([
        getOrgAnalytics(fromDate, toDate),
        getDayCashbook(cashDate),
      ]);
      setAnalytics(a);
      setCashbook(c);
    } catch (err) {
      setNotice({ kind: 'err', text: err instanceof Error ? err.message : 'Unable to load analytics' });
    } finally {
      setLoading(false);
    }
  }, [fromDate, toDate, cashDate, isAdmin, rangeError]);

  useEffect(() => {
    void load();
  }, [load]);

  if (!org) return null;

  if (!isAdmin) {
    return (
      <div className="gb-card p-8 flex items-center gap-3 text-sm" style={{ color: 'var(--danger)' }}>
        <ShieldAlert size={20} />
        <span>Analytics and Day-End Cash Book are restricted to Admin accounts.</span>
      </div>
    );
  }

  const applyPreset = (id: Exclude<RangePresetId, 'custom'>) => {
    setPreset(id);
    setToDate(todayIso);
    if (id === 'today') setFromDate(todayIso);
    else if (id === '7d') setFromDate(isoDaysAgo(7));
    else if (id === '30d') setFromDate(isoDaysAgo(30));
    else if (id === '90d') setFromDate(isoDaysAgo(90));
    else if (id === 'month') setFromDate(isoStartOfMonth());
  };

  const handleExportExcel = async () => {
    try {
      const allInvoices = await listInvoices({ scope: 'all', fromDate, toDate, limit: 1000 });
      const wb = XLSX.utils.book_new();

      const invRows = allInvoices.map((i) => ({
        InvoiceNo: i.invoice_no,
        Date: i.invoice_date,
        DueDate: i.due_date || '',
        Customer: i.customer_name_snapshot,
        Mobile: i.customer_mobile_snapshot,
        Type: i.invoice_type,
        Subtotal: i.subtotal,
        Discount: i.discount_amount,
        Tax: i.tax_amount,
        Total: i.total_amount,
        Paid: i.paid_amount,
        Balance: i.balance_due,
        PaymentStatus: i.payment_status,
        Status: i.status,
      }));
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(invRows), 'Invoices');

      if (cashbook) {
        const cashRows = cashbook.entries.map((e) => ({
          Time: e.received_at,
          InvoiceNo: e.invoice_no,
          Customer: e.customer_name,
          Mode: e.payment_mode.toUpperCase(),
          Type: e.payment_type,
          Amount: e.amount,
          Reference: e.reference_no,
          CollectedBy: e.received_by_name,
        }));
        XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(cashRows), `CashBook_${cashDate}`);
      }

      XLSX.writeFile(wb, `${org.slug || 'glyphbill'}_report_${fromDate}_to_${toDate}.xlsx`);
      setNotice({ kind: 'ok', text: 'Excel workbook exported successfully.' });
    } catch (err) {
      setNotice({ kind: 'err', text: err instanceof Error ? err.message : 'Excel export failed' });
    }
  };

  const handleLocalBackup = async () => {
    try {
      const json = await buildFullBackupJson();
      const filename = `${org.slug || 'glyphbill'}-backup-${todayIso}.json`;
      if (window.glyphbillDesktop?.writeBackup) {
        const res = await window.glyphbillDesktop.writeBackup(filename, json);
        setNotice({ kind: 'ok', text: `Local Desktop backup saved: ${res.path || filename}` });
      } else {
        const blob = new Blob([json], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        a.click();
        URL.revokeObjectURL(url);
        setNotice({ kind: 'ok', text: `Backup downloaded as ${filename}` });
      }
    } catch (err) {
      setNotice({ kind: 'err', text: err instanceof Error ? err.message : 'Backup failed' });
    }
  };

  const modeEntries = Object.entries(analytics?.collections_by_mode || {});
  const totalCollectedForBar = Math.max(1, Number(analytics?.total_collected) || 0);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Analytics &amp; Day-End Cash Book</h1>
          <p className="mt-0.5 text-xs" style={{ color: 'var(--fg-muted)' }}>
            Revenue summaries, payment mode breakdown, Excel export, and local backups.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => void handleExportExcel()} className="gb-btn gb-btn-secondary text-xs">
            <Download size={14} />
            Export Excel
          </button>
          <button type="button" onClick={() => void handleLocalBackup()} className="gb-btn gb-btn-primary text-xs">
            <HardDriveDownload size={14} />
            Save Backup
          </button>
        </div>
      </div>

      {notice && (
        <div
          className="rounded-lg px-4 py-2.5 text-xs font-medium"
          style={{
            backgroundColor: notice.kind === 'ok' ? 'var(--success-soft)' : 'var(--danger-soft)',
            color: notice.kind === 'ok' ? 'var(--success)' : 'var(--danger)',
          }}
        >
          {notice.text}
        </div>
      )}

      {/* Refined Analytics Date Filter Bar */}
      <div className="gb-card p-4 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Active-State Segmented Day Presets */}
          <div className="gb-segment-group flex-wrap">
            {(
              [
                ['today', 'Today'],
                ['7d', '7 Days'],
                ['30d', '30 Days'],
                ['month', 'This Month'],
                ['90d', '90 Days'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => applyPreset(id)}
                className={`gb-segment-btn ${preset === id ? 'active' : ''}`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Custom Date Range Pickers + Refresh */}
          <div className="flex flex-wrap items-center gap-2">
            <DatePicker
              size="sm"
              value={fromDate}
              maxDate={toDate || undefined}
              onChange={(d) => {
                setFromDate(d);
                setPreset('custom');
              }}
              hasError={Boolean(rangeError)}
              className="w-[144px]"
              ariaLabel="Start date"
            />
            <span className="text-xs font-medium" style={{ color: 'var(--fg-muted)' }}>
              to
            </span>
            <DatePicker
              size="sm"
              align="right"
              value={toDate}
              minDate={fromDate || undefined}
              onChange={(d) => {
                setToDate(d);
                setPreset('custom');
              }}
              hasError={Boolean(rangeError)}
              className="w-[144px]"
              ariaLabel="End date"
            />
            <button
              type="button"
              onClick={() => void load()}
              className="gb-icon-btn border"
              style={{ borderColor: 'var(--border)' }}
              title="Refresh analytics"
              aria-label="Refresh"
            >
              <RefreshCw size={14} />
            </button>
          </div>
        </div>

        {rangeError && <p className="gb-field-error">{rangeError}</p>}
      </div>

      {/* KPI Summary Strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: 'Total Billed', value: formatMoney(analytics?.total_billed || 0, org.currency_symbol), sub: `${analytics?.delivered_in_range || 0} completed in range` },
          { label: 'Total Collected', value: formatMoney(analytics?.total_collected || 0, org.currency_symbol), sub: 'All payment modes' },
          { label: 'Pending Receivables', value: formatMoney(analytics?.total_pending_due || 0, org.currency_symbol), sub: 'Across open bills' },
          { label: 'Active / Overdue Jobs', value: `${analytics?.active_jobs || 0} / ${analytics?.overdue_jobs || 0}`, sub: org.enabled_modules.inventory ? `${analytics?.low_stock_count || 0} low stock items` : 'In workshop pipeline' },
        ].map((kpi) => (
          <div key={kpi.label} className="gb-card p-4 space-y-1">
            <div className="text-xs font-medium" style={{ color: 'var(--fg-muted)' }}>{kpi.label}</div>
            <div className="text-xl font-semibold tabular">
              {loading ? '—' : kpi.value}
            </div>
            <div className="text-xs" style={{ color: 'var(--fg-secondary)' }}>{kpi.sub}</div>
          </div>
        ))}
      </div>

      {/* Mode Breakdown + Top Items */}
      <div className="grid gap-5 lg:grid-cols-12">
        <section className="gb-card p-5 space-y-4 lg:col-span-5">
          <h2 className="text-sm font-semibold">Collections by Payment Mode</h2>
          {modeEntries.length === 0 ? (
            <p className="text-xs" style={{ color: 'var(--fg-muted)' }}>No collections in selected period.</p>
          ) : (
            <div className="space-y-3">
              {modeEntries.map(([mode, amt]) => {
                const pct = Math.min(100, Math.round((Number(amt) / totalCollectedForBar) * 100));
                return (
                  <div key={mode} className="space-y-1">
                    <div className="flex items-center justify-between text-xs font-medium">
                      <span className="uppercase">{mode}</span>
                      <span className="tabular font-semibold">
                        {formatMoney(Number(amt), org.currency_symbol)} · {pct}%
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full overflow-hidden" style={{ backgroundColor: 'var(--bg-subtle)' }}>
                      <div className="h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: 'var(--accent)' }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="gb-card p-5 space-y-3 lg:col-span-7">
          <h2 className="text-sm font-semibold">Top Garments &amp; Items</h2>
          {(analytics?.top_items || []).length === 0 ? (
            <p className="text-xs" style={{ color: 'var(--fg-muted)' }}>No item sales recorded in this date range.</p>
          ) : (
            <table className="w-full text-left text-sm border-collapse">
              <thead>
                <tr style={{ borderBottom: '1px solid var(--border)', color: 'var(--fg-muted)' }}>
                  <th className="py-2 font-medium">Item</th>
                  <th className="py-2 text-right font-medium">Qty</th>
                  <th className="py-2 text-right font-medium">Revenue</th>
                </tr>
              </thead>
              <tbody>
                {(analytics?.top_items || []).map((t) => (
                  <tr key={t.item_name} style={{ borderBottom: '1px solid var(--border)' }}>
                    <td className="py-2 font-medium">{t.item_name}</td>
                    <td className="py-2 text-right tabular">{t.total_qty}</td>
                    <td className="py-2 text-right tabular font-semibold">
                      {formatMoney(t.total_revenue, org.currency_symbol)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      </div>

      {/* Day-End Cash Book */}
      <section className="gb-card overflow-hidden">
        <div
          className="flex flex-wrap items-center justify-between gap-3 p-4"
          style={{ borderBottom: '1px solid var(--border)' }}
        >
          <div>
            <h2 className="text-sm font-semibold">Day-End Cash Book</h2>
            <p className="text-xs" style={{ color: 'var(--fg-muted)' }}>
              Itemized counter receipts for daily Cash vs. UPI tallying.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="gb-segment-group">
              <button
                type="button"
                onClick={() => setCashDate(todayIso)}
                className={`gb-segment-btn ${cashDate === todayIso ? 'active' : ''}`}
              >
                Today
              </button>
              <button
                type="button"
                onClick={() => setCashDate(yesterdayIso)}
                className={`gb-segment-btn ${cashDate === yesterdayIso ? 'active' : ''}`}
              >
                Yesterday
              </button>
            </div>
            <DatePicker
              size="sm"
              align="right"
              value={cashDate}
              onChange={setCashDate}
              className="w-[144px]"
              ariaLabel="Cash book date"
            />
          </div>
        </div>

        {cashbook && Object.keys(cashbook.totals_by_mode || {}).length > 0 && (
          <div className="flex flex-wrap gap-2.5 px-4 py-3 text-xs" style={{ backgroundColor: 'var(--bg-subtle)', borderBottom: '1px solid var(--border)' }}>
            {Object.entries(cashbook.totals_by_mode).map(([m, amt]) => (
              <span key={m} className="rounded-md px-2.5 py-1 font-medium" style={{ backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border)' }}>
                <strong className="uppercase">{m}:</strong>{' '}
                <span className="tabular font-semibold">{formatMoney(Number(amt), org.currency_symbol)}</span>
              </span>
            ))}
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm border-collapse">
            <thead>
              <tr style={{ borderBottom: '1px solid var(--border)', color: 'var(--fg-muted)' }}>
                <th className="px-4 py-2.5 font-medium">Invoice</th>
                <th className="px-4 py-2.5 font-medium">Customer</th>
                <th className="px-4 py-2.5 font-medium">Mode &amp; Type</th>
                <th className="px-4 py-2.5 font-medium">Collected By</th>
                <th className="px-4 py-2.5 text-right font-medium">Amount</th>
              </tr>
            </thead>
            <tbody>
              {!cashbook || cashbook.entries.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-sm" style={{ color: 'var(--fg-muted)' }}>
                    No payments recorded on {cashDate}.
                  </td>
                </tr>
              ) : (
                cashbook.entries.map((e) => (
                  <tr key={e.id} style={{ borderBottom: '1px solid var(--border)' }}>
                    <td className="px-4 py-2.5 tabular font-semibold" style={{ color: 'var(--accent)' }}>{e.invoice_no}</td>
                    <td className="px-4 py-2.5">{e.customer_name}</td>
                    <td className="px-4 py-2.5 text-xs uppercase">
                      {e.payment_mode} · {e.payment_type}
                      {e.reference_no ? (
                        <span className="ml-1.5 tabular" style={{ color: 'var(--fg-muted)' }}>
                          · {e.reference_no}
                        </span>
                      ) : null}
                    </td>
                    <td className="px-4 py-2.5 text-xs" style={{ color: 'var(--fg-secondary)' }}>{e.received_by_name}</td>
                    <td className="px-4 py-2.5 text-right tabular font-semibold">
                      {formatMoney(e.amount, org.currency_symbol)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
