import { useCallback, useEffect, useState } from 'react';
import { Search, X } from 'lucide-react';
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
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">Completed &amp; Delivered History</h1>
        <p className="mt-0.5 text-xs" style={{ color: 'var(--fg-muted)' }}>
          Search archived bills by customer name, phone, invoice number, or date range.
        </p>
      </div>

      <div className="gb-card p-4 space-y-2.5">
        <div className="flex flex-wrap items-center gap-3">
          <div className="gb-field-box flex-1 min-w-[220px]">
            <Search size={15} className="shrink-0" style={{ color: 'var(--fg-muted)' }} />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, mobile, invoice, or order number…"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <DatePicker
              clearable
              value={fromDate}
              maxDate={toDate || undefined}
              onChange={setFromDate}
              placeholder="From date"
              hasError={Boolean(rangeError)}
              className="w-[155px]"
              ariaLabel="From date"
            />
            <span className="text-xs font-medium" style={{ color: 'var(--fg-muted)' }}>to</span>
            <DatePicker
              clearable
              align="right"
              value={toDate}
              minDate={fromDate || undefined}
              onChange={setToDate}
              placeholder="To date"
              hasError={Boolean(rangeError)}
              className="w-[155px]"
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
                className="gb-btn gb-btn-secondary px-2.5 text-xs"
                title="Clear filters"
              >
                <X size={14} />
                Clear
              </button>
            )}
          </div>
        </div>
        {rangeError && <p className="gb-field-error">{rangeError}</p>}
      </div>

      <div className="gb-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm border-collapse">
            <thead>
              <tr style={{ borderBottom: '1px solid var(--border)', backgroundColor: 'var(--bg-subtle)', color: 'var(--fg-muted)' }}>
                <th className="px-4 py-2.5 font-medium">Invoice #</th>
                <th className="px-4 py-2.5 font-medium">Date</th>
                <th className="px-4 py-2.5 font-medium">Customer</th>
                <th className="px-4 py-2.5 font-medium">Items</th>
                <th className="px-4 py-2.5 text-right font-medium">Total</th>
                <th className="px-4 py-2.5 text-right font-medium">Status</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-sm" style={{ color: 'var(--fg-muted)' }}>
                    Loading history…
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-sm" style={{ color: 'var(--fg-muted)' }}>
                    No completed bills found for the selected filters.
                  </td>
                </tr>
              ) : (
                rows.map((inv) => (
                  <tr
                    key={inv.id}
                    onClick={() => openInvoiceDetail(inv.id)}
                    className="cursor-pointer transition-colors hover:bg-[var(--bg-hover)]"
                    style={{ borderBottom: '1px solid var(--border)' }}
                  >
                    <td className="px-4 py-3 tabular font-semibold" style={{ color: 'var(--accent)' }}>
                      {inv.invoice_no}
                    </td>
                    <td className="px-4 py-3 tabular text-xs" style={{ color: 'var(--fg-secondary)' }}>
                      {inv.invoice_date}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium">{inv.customer_name_snapshot}</div>
                      {inv.customer_mobile_snapshot && (
                        <div className="tabular text-xs" style={{ color: 'var(--fg-muted)' }}>
                          {inv.customer_mobile_snapshot}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs" style={{ color: 'var(--fg-secondary)' }}>
                      {(inv.items || []).map((i) => `${i.item_name} × ${i.quantity}`).join(', ')}
                    </td>
                    <td className="px-4 py-3 text-right tabular font-semibold">
                      {formatMoney(inv.total_amount, org.currency_symbol)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <span
                        className="rounded-full px-2 py-0.5 text-[11px] font-semibold capitalize"
                        style={{
                          backgroundColor: inv.status === 'cancelled' ? 'var(--danger-soft)' : 'var(--success-soft)',
                          color: inv.status === 'cancelled' ? 'var(--danger)' : 'var(--success)',
                        }}
                      >
                        {inv.status}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
