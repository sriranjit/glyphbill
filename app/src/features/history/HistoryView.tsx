import { useCallback, useEffect, useState } from 'react';
import { ChevronRight, Search, X } from 'lucide-react';
import { DatePicker } from '../../components/DatePicker';
import { listInvoices } from '../../core/dataService';
import { formatMoney } from '../../core/numberToWords';
import { useAppStore } from '../../core/store';
import { validateDateRange } from '../../core/validation';
import type { Invoice } from '../../types/database';

export function HistoryView() {
  const org = useAppStore((s) => s.organization);
  const openInvoiceDetail = useAppStore((s) => s.openInvoiceDetail);

  const [rows, setRows] = useState<Invoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  const load = useCallback(async (opts: { q: string; from: string; to: string }) => {
    setLoading(true);
    try {
      const data = await listInvoices({
        scope: 'history',
        search: opts.q,
        fromDate: opts.from || undefined,
        toDate: opts.to || undefined,
        limit: 150,
      });
      setRows(data);
    } finally {
      setLoading(false);
    }
  }, []);

  const rangeError = validateDateRange(fromDate, toDate);

  useEffect(() => {
    if (rangeError) return;
    const t = setTimeout(() => void load({ q: search, from: fromDate, to: toDate }), 180);
    return () => clearTimeout(t);
  }, [search, fromDate, toDate, rangeError, load]);

  if (!org) return null;

  return (
    <div className="space-y-4">
      <section className="gb-card overflow-hidden">
        <div
          className="p-3 space-y-2"
          style={{ borderBottom: '1px solid var(--border)', backgroundColor: 'var(--bg-toolbar)' }}
        >
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="gb-field-box flex-1 min-w-[220px]">
              <Search size={14} className="shrink-0" style={{ color: 'var(--fg-muted)' }} />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name, mobile, invoice, or order number…"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <DatePicker
                clearable
                size="sm"
                value={fromDate}
                maxDate={toDate || undefined}
                onChange={setFromDate}
                placeholder="From date"
                hasError={Boolean(rangeError)}
                className="w-[145px]"
                ariaLabel="From date"
              />
              <span className="text-xs font-medium" style={{ color: 'var(--fg-muted)' }}>–</span>
              <DatePicker
                clearable
                size="sm"
                align="right"
                value={toDate}
                minDate={fromDate || undefined}
                onChange={setToDate}
                placeholder="To date"
                hasError={Boolean(rangeError)}
                className="w-[145px]"
                ariaLabel="To date"
              />
              {(search || fromDate || toDate) && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch('');
                    setFromDate('');
                    setToDate('');
                  }}
                  className="gb-btn gb-btn-secondary gb-btn-sm"
                  title="Clear filters"
                >
                  <X size={13} />
                  Clear
                </button>
              )}
            </div>
          </div>
          {rangeError && <p className="gb-field-error">{rangeError}</p>}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-[13px] border-collapse">
            <thead>
              <tr
                className="text-[11px] uppercase tracking-wider"
                style={{ borderBottom: '1px solid var(--border)', backgroundColor: 'var(--bg-subtle)', color: 'var(--fg-muted)' }}
              >
                <th className="px-4 py-2 font-medium">Invoice #</th>
                <th className="px-4 py-2 font-medium">Date</th>
                <th className="px-4 py-2 font-medium">Customer</th>
                <th className="px-4 py-2 font-medium">Items</th>
                <th className="px-4 py-2 text-right font-medium">Total</th>
                <th className="px-4 py-2 text-right font-medium">Status</th>
                <th className="w-7 pr-3" aria-hidden="true" />
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-xs" style={{ color: 'var(--fg-muted)' }}>
                    Loading history…
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-xs" style={{ color: 'var(--fg-muted)' }}>
                    No completed bills found for the selected filters.
                  </td>
                </tr>
              ) : (
                rows.map((inv) => (
                  <tr
                    key={inv.id}
                    onClick={() => openInvoiceDetail(inv.id)}
                    className="group cursor-pointer transition-colors hover:bg-[var(--bg-hover)]"
                    style={{ borderBottom: '1px solid var(--border)' }}
                  >
                    <td className="px-4 py-3 tabular font-semibold">
                      {inv.invoice_no}
                    </td>
                    <td className="px-4 py-3 tabular text-xs" style={{ color: 'var(--fg-secondary)' }}>
                      {inv.invoice_date}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium">{inv.customer_name_snapshot}</div>
                      {inv.customer_mobile_snapshot && (
                        <div className="tabular text-[11.5px]" style={{ color: 'var(--fg-muted)' }}>
                          {inv.customer_mobile_snapshot}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs" style={{ color: 'var(--fg-secondary)' }}>
                      {(inv.items || []).map((i) => `${i.item_name} × ${i.quantity}`).join(', ')}
                    </td>
                    <td className="px-4 py-3 text-right tabular font-medium">
                      {formatMoney(inv.total_amount, org.currency_symbol)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <span
                        className="rounded px-2 py-0.5 text-[11px] font-medium capitalize"
                        style={{
                          backgroundColor: inv.status === 'cancelled' ? 'var(--danger-soft)' : 'var(--success-soft)',
                          color: inv.status === 'cancelled' ? 'var(--danger)' : 'var(--success)',
                        }}
                      >
                        {inv.status}
                      </span>
                    </td>
                    <td className="w-7 pr-3 pl-0 py-3 align-middle text-right">
                      <ChevronRight
                        size={14}
                        className="inline-block opacity-0 -translate-x-0.5 group-hover:opacity-100 group-hover:translate-x-0 transition-all duration-150"
                        style={{ color: 'var(--fg-muted)' }}
                      />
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
