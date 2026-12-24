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
      <div className="gb-card p-6 flex items-center gap-3 text-xs" style={{ color: 'var(--danger)' }}>
        <ShieldAlert size={18} />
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
      setNotice({ kind: 'ok', text: 'Excel workbook exported.' });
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
        setNotice({ kind: 'ok', text: `Backup saved: ${res.path || filename}` });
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
    <div className="space-y-4">
      {notice && (
        <div
          className="rounded-md px-3.5 py-2 text-xs font-medium"
          style={{
            backgroundColor: notice.kind === 'ok' ? 'var(--success-soft)' : 'var(--danger-soft)',
            color: notice.kind === 'ok' ? 'var(--success)' : 'var(--danger)',
          }}
        >
          {notice.text}
        </div>
      )}

      {/* Compact Control Strip: Date Range + Exports */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="gb-segment-group flex-wrap">
            {(
              [
                ['today', 'Today'],
                ['7d', '7D'],
                ['30d', '30D'],
                ['month', 'Month'],
                ['90d', '90D'],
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

          <DatePicker
            size="sm"
            value={fromDate}
            maxDate={toDate || undefined}
            onChange={(d) => {
              setFromDate(d);
              setPreset('custom');
            }}
            hasError={Boolean(rangeError)}
            className="w-[138px]"
            ariaLabel="Start date"
          />
          <span className="text-xs" style={{ color: 'var(--fg-muted)' }}>–</span>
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
            className="w-[138px]"
            ariaLabel="End date"
          />
          <button
            type="button"
            onClick={() => void load()}
            className="gb-icon-btn border"
            style={{ borderColor: 'var(--border)' }}
            title="Refresh"
            aria-label="Refresh"
          >
            <RefreshCw size={13} />
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button type="button" onClick={() => void handleExportExcel()} className="gb-btn gb-btn-secondary">
            <Download size={13} />
            Export Excel
          </button>
          <button type="button" onClick={() => void handleLocalBackup()} className="gb-btn gb-btn-secondary">
            <HardDriveDownload size={13} />
            Backup
          </button>
        </div>
      </div>

      {rangeError && <p className="gb-field-error">{rangeError}</p>}

      {/* Single Unified 4-Column Hairline Metric Strip (No Puffy KPI Cards) */}
      <section className="gb-card grid sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 lg:divide-x" style={{ borderColor: 'var(--border)' }}>
        {[
          {
            label: 'Total Billed',
            value: formatMoney(analytics?.total_billed || 0, org.currency_symbol),
            meta: `${analytics?.delivered_in_range || 0} completed`,
          },
          {
            label: 'Collected',
            value: formatMoney(analytics?.total_collected || 0, org.currency_symbol),
            meta: `${modeEntries.length || 0} modes`,
          },
          {
            label: 'Pending Due',
            value: formatMoney(analytics?.total_pending_due || 0, org.currency_symbol),
            meta: 'Open receivables',
          },
          {
            label: 'Active / Overdue',
            value: `${analytics?.active_jobs || 0} / ${analytics?.overdue_jobs || 0}`,
            meta: org.enabled_modules.inventory ? `${analytics?.low_stock_count || 0} low stock` : 'Open jobs',
          },
        ].map((m) => (
          <div key={m.label} className="px-4 py-3.5" style={{ borderColor: 'var(--border)' }}>
            <div className="text-[11.5px] font-medium" style={{ color: 'var(--fg-muted)' }}>{m.label}</div>
            <div className="mt-1 text-lg font-semibold tabular tracking-tight">
              {loading ? '—' : m.value}
            </div>
            <div className="mt-0.5 text-[11px]" style={{ color: 'var(--fg-muted)' }}>{m.meta}</div>
          </div>
        ))}
      </section>

      {/* Mode Breakdown + Top Items */}
      <div className="grid gap-4 lg:grid-cols-12">
        <section className="gb-card p-4 space-y-3.5 lg:col-span-5">
          <h2 className="text-[13px] font-semibold">Collections by Mode</h2>
          {modeEntries.length === 0 ? (
            <p className="text-xs" style={{ color: 'var(--fg-muted)' }}>No collections in selected period.</p>
          ) : (
            <div className="space-y-3">
              {modeEntries.map(([mode, amt]) => {
                const pct = Math.min(100, Math.round((Number(amt) / totalCollectedForBar) * 100));
                return (
                  <div key={mode} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="uppercase font-medium" style={{ color: 'var(--fg-secondary)' }}>{mode}</span>
                      <span className="tabular font-medium">
                        {formatMoney(Number(amt), org.currency_symbol)}
                        <span className="ml-1.5" style={{ color: 'var(--fg-muted)' }}>{pct}%</span>
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full overflow-hidden" style={{ backgroundColor: 'var(--bg-subtle)' }}>
                      <div
                        className="h-full rounded-full transition-[width] duration-500 ease-out"
                        style={{ width: `${pct}%`, background: 'var(--btn-primary-bg)' }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="gb-card overflow-hidden lg:col-span-7">
          <div className="px-4 py-3" style={{ borderBottom: '1px solid var(--border)' }}>
            <h2 className="text-[13px] font-semibold">Top Items</h2>
          </div>
          {(analytics?.top_items || []).length === 0 ? (
            <p className="p-4 text-xs" style={{ color: 'var(--fg-muted)' }}>No sales recorded in this date range.</p>
          ) : (
            <table className="w-full text-left text-[13px] border-collapse">
              <thead>
                <tr className="text-[11px] uppercase tracking-wider" style={{ borderBottom: '1px solid var(--border)', backgroundColor: 'var(--bg-subtle)', color: 'var(--fg-muted)' }}>
                  <th className="px-4 py-2 font-medium">Item</th>
                  <th className="px-4 py-2 text-right font-medium">Qty</th>
                  <th className="px-4 py-2 text-right font-medium">Revenue</th>
                </tr>
              </thead>
              <tbody>
                {(analytics?.top_items || []).map((t) => (
                  <tr
                    key={t.item_name}
                    className="transition-colors hover:bg-[var(--bg-hover)]"
                    style={{ borderBottom: '1px solid var(--border)' }}
                  >
                    <td className="px-4 py-2.5 font-medium">{t.item_name}</td>
                    <td className="px-4 py-2.5 text-right tabular" style={{ color: 'var(--fg-secondary)' }}>{t.total_qty}</td>
                    <td className="px-4 py-2.5 text-right tabular font-medium">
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
          className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
          style={{ borderBottom: '1px solid var(--border)' }}
        >
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-[13px] font-semibold">Day-End Cash Book</h2>
            {cashbook && Object.keys(cashbook.totals_by_mode || {}).length > 0 && (
              <div className="flex flex-wrap items-center gap-2 text-xs">
                {Object.entries(cashbook.totals_by_mode).map(([m, amt]) => (
                  <span
                    key={m}
                    className="rounded px-2 py-0.5 tabular"
                    style={{ backgroundColor: 'var(--bg-subtle)', border: '1px solid var(--border)', color: 'var(--fg-secondary)' }}
                  >
                    <strong className="uppercase">{m}</strong> {formatMoney(Number(amt), org.currency_symbol)}
                  </span>
                ))}
              </div>
            )}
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
              className="w-[138px]"
              ariaLabel="Cash book date"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-[13px] border-collapse">
            <thead>
              <tr className="text-[11px] uppercase tracking-wider" style={{ borderBottom: '1px solid var(--border)', backgroundColor: 'var(--bg-subtle)', color: 'var(--fg-muted)' }}>
                <th className="px-4 py-2 font-medium">Invoice</th>
                <th className="px-4 py-2 font-medium">Customer</th>
                <th className="px-4 py-2 font-medium">Mode &amp; Type</th>
                <th className="px-4 py-2 font-medium">Collected By</th>
                <th className="px-4 py-2 text-right font-medium">Amount</th>
              </tr>
            </thead>
            <tbody>
              {!cashbook || cashbook.entries.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-xs" style={{ color: 'var(--fg-muted)' }}>
                    No payments recorded on {cashDate}.
                  </td>
                </tr>
              ) : (
                cashbook.entries.map((e) => (
                  <tr
                    key={e.id}
                    className="transition-colors hover:bg-[var(--bg-hover)]"
                    style={{ borderBottom: '1px solid var(--border)' }}
                  >
                    <td className="px-4 py-2.5 tabular font-semibold">{e.invoice_no}</td>
                    <td className="px-4 py-2.5">{e.customer_name}</td>
                    <td className="px-4 py-2.5 text-xs uppercase" style={{ color: 'var(--fg-secondary)' }}>
                      {e.payment_mode} · {e.payment_type}
                      {e.reference_no ? (
                        <span className="ml-1.5 tabular" style={{ color: 'var(--fg-muted)' }}>
                          · {e.reference_no}
                        </span>
                      ) : null}
                    </td>
                    <td className="px-4 py-2.5 text-xs" style={{ color: 'var(--fg-muted)' }}>{e.received_by_name}</td>
                    <td className="px-4 py-2.5 text-right tabular font-medium">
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
