import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Download, Printer, X } from 'lucide-react';
import { amountToWords, formatMoney } from '../../core/numberToWords';
import { DEFAULT_TAILORING_MEASUREMENTS } from '../../core/presets';
import type { Invoice, InvoiceItem, Organization } from '../../types/database';

export type PrintDocKind = 'a4' | 'thermal' | 'job_slip';

interface PrintModalProps {
  org: Organization;
  invoice: Invoice;
  kind: PrintDocKind;
  jobItem?: InvoiceItem;
  onClose: () => void;
}

export function PrintModal({ org, invoice, kind, jobItem, onClose }: PrintModalProps) {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');

  const upiAmount = invoice.balance_due > 0 ? invoice.balance_due : invoice.total_amount;

  useEffect(() => {
    let active = true;
    const generate = async () => {
      try {
        if (kind === 'job_slip' && jobItem) {
          const code = `GB1:ORDER:${jobItem.item_order_no || invoice.invoice_no}`;
          const url = await QRCode.toDataURL(code, { width: 140, margin: 1 });
          if (active) setQrDataUrl(url);
        } else if (org.upi_id && upiAmount > 0) {
          const upiUri = `upi://pay?pa=${encodeURIComponent(org.upi_id)}&pn=${encodeURIComponent(org.upi_name || org.name)}&am=${upiAmount.toFixed(2)}&cu=INR&tn=${encodeURIComponent(`Bill ${invoice.invoice_no}`)}`;
          const url = await QRCode.toDataURL(upiUri, { width: 160, margin: 1 });
          if (active) setQrDataUrl(url);
        } else {
          if (active) setQrDataUrl('');
        }
      } catch {
        if (active) setQrDataUrl('');
      }
    };
    void generate();
    return () => {
      active = false;
    };
  }, [kind, jobItem, org.upi_id, org.upi_name, org.name, invoice.invoice_no, upiAmount]);

  const handleNativePrint = () => {
    window.print();
  };

  const handleSavePdf = async () => {
    if (window.glyphbillDesktop?.printPdf) {
      await window.glyphbillDesktop.printPdf(`${invoice.invoice_no}_${invoice.customer_name_snapshot}.pdf`);
    } else {
      window.print();
    }
  };

  const measDefs =
    org.measurement_catalog.length > 0 ? org.measurement_catalog : DEFAULT_TAILORING_MEASUREMENTS;

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-black/60 p-4 overflow-y-auto print:static print:bg-white print:p-0"
      role="dialog"
      aria-modal="true"
    >
      {/* Non-printing Toolbar */}
      <div className="mx-auto mb-4 flex w-full max-w-4xl items-center justify-between rounded-xl bg-white px-4 py-3 text-slate-900 shadow-lg print:hidden">
        <div className="text-sm font-semibold">
          {kind === 'a4'
            ? `A4 Invoice — ${invoice.invoice_no}`
            : kind === 'thermal'
              ? `80mm Thermal Receipt — ${invoice.invoice_no}`
              : `Tailor Job Slip — ${jobItem?.item_order_no || invoice.invoice_no}`}
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={handleNativePrint} className="gb-btn gb-btn-primary py-1.5 px-3 text-xs">
            <Printer size={14} />
            Print
          </button>
          <button type="button" onClick={() => void handleSavePdf()} className="gb-btn gb-btn-secondary py-1.5 px-3 text-xs">
            <Download size={14} />
            Save Vector PDF
          </button>
          <button type="button" onClick={onClose} className="gb-btn gb-btn-ghost p-1.5 text-slate-700" aria-label="Close">
            <X size={16} />
          </button>
        </div>
      </div>

      {/* Printable Vector Sheet */}
      <div className="mx-auto print:mx-0">
        {kind === 'a4' && (
          <div className="w-[794px] max-w-full bg-white text-slate-900 p-8 rounded-xl shadow-2xl print:shadow-none print:rounded-none print:w-full">
            {/* Business Header */}
            <div className="flex items-start justify-between gap-6 pb-5 border-b-2" style={{ borderColor: org.brand_color }}>
              <div className="flex items-center gap-4">
                {org.logo_url && (
                  <img src={org.logo_url} alt={org.name} className="h-16 w-16 object-contain" />
                )}
                <div>
                  <h1 className="text-2xl font-bold tracking-tight" style={{ color: org.brand_color }}>
                    {org.name}
                  </h1>
                  {org.tagline && <p className="text-xs text-slate-500">{org.tagline}</p>}
                  {org.gstin && <p className="mt-1 text-xs font-mono text-slate-600">GSTIN: {org.gstin}</p>}
                </div>
              </div>
              <div className="text-right text-xs text-slate-600 space-y-0.5 max-w-xs">
                {org.owner_name && <div className="font-semibold text-slate-900">{org.owner_name}</div>}
                {org.address && <div className="whitespace-pre-line">{org.address}</div>}
                {org.phone && <div className="font-mono">Phone: {org.phone}</div>}
                {org.email && <div>{org.email}</div>}
                {org.upi_id && <div className="font-mono font-semibold text-slate-800">UPI: {org.upi_id}</div>}
              </div>
            </div>

            {/* Bill To + Invoice Metadata */}
            <div className="flex justify-between gap-6 py-5 text-xs">
              <div>
                <div className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">Bill To</div>
                <div className="mt-1 text-sm font-semibold text-slate-900">{invoice.customer_name_snapshot}</div>
                {invoice.customer_mobile_snapshot && (
                  <div className="font-mono text-slate-600">{invoice.customer_mobile_snapshot}</div>
                )}
              </div>
              <div className="text-right space-y-1">
                <div>
                  <span className="text-slate-500">Invoice No: </span>
                  <strong className="font-mono text-sm">{invoice.invoice_no}</strong>
                </div>
                <div>
                  <span className="text-slate-500">Date: </span>
                  <span className="font-mono">{invoice.invoice_date}</span>
                </div>
                {invoice.due_date && (
                  <div>
                    <span className="text-slate-500">Due Date: </span>
                    <span className="font-mono font-semibold">{invoice.due_date}</span>
                  </div>
                )}
              </div>
            </div>

            {/* Line Items Table */}
            <table className="w-full text-xs border-collapse border border-slate-300">
              <thead>
                <tr className="bg-slate-100 text-slate-700">
                  <th className="border border-slate-300 p-2 text-left">Order #</th>
                  <th className="border border-slate-300 p-2 text-left">Item / Particulars</th>
                  <th className="border border-slate-300 p-2 text-right">Qty</th>
                  <th className="border border-slate-300 p-2 text-right">Rate</th>
                  {org.gst_config.enabled && <th className="border border-slate-300 p-2 text-right">GST</th>}
                  <th className="border border-slate-300 p-2 text-right">Amount</th>
                </tr>
              </thead>
              <tbody>
                {(invoice.items || []).map((item) => {
                  const addons = Object.entries(item.addons || {}).filter(([, a]) => a.needed && a.charge > 0);
                  return (
                    <tr key={item.id}>
                      <td className="border border-slate-300 p-2 font-mono">{item.item_order_no || '—'}</td>
                      <td className="border border-slate-300 p-2">
                        <div className="font-semibold">{item.item_name}</div>
                        {addons.length > 0 && (
                          <div className="mt-0.5 text-[11px] text-slate-500">
                            + {addons.map(([k, a]) => `${a.label || k} (${formatMoney(a.charge, org.currency_symbol)})`).join(', ')}
                          </div>
                        )}
                      </td>
                      <td className="border border-slate-300 p-2 text-right font-mono">{item.quantity}</td>
                      <td className="border border-slate-300 p-2 text-right font-mono">
                        {formatMoney(item.unit_price, org.currency_symbol)}
                      </td>
                      {org.gst_config.enabled && (
                        <td className="border border-slate-300 p-2 text-right font-mono">
                          {item.tax_rate}% ({formatMoney(item.tax_amount, org.currency_symbol)})
                        </td>
                      )}
                      <td className="border border-slate-300 p-2 text-right font-mono font-semibold">
                        {formatMoney(item.line_total, org.currency_symbol)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

            {/* Totals + UPI QR + Amount in Words */}
            <div className="mt-6 flex flex-wrap items-start justify-between gap-6">
              <div className="flex items-center gap-4">
                {qrDataUrl && (
                  <div className="rounded-lg border border-slate-200 p-2 text-center">
                    <img src={qrDataUrl} alt="UPI Payment QR" className="h-28 w-28" />
                    <div className="mt-1 text-[10px] font-semibold text-slate-600">
                      Scan to Pay {formatMoney(upiAmount, org.currency_symbol)}
                    </div>
                  </div>
                )}
                <div className="max-w-xs space-y-1 text-xs text-slate-600">
                  <div className="font-semibold text-slate-800">Amount in Words:</div>
                  <div>{amountToWords(invoice.total_amount, org.currency_code)}</div>
                  {org.invoice_footer && <div className="pt-3 text-[11px] text-slate-500">{org.invoice_footer}</div>}
                </div>
              </div>

              <div className="w-64 space-y-1.5 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-500">Subtotal</span>
                  <span className="font-mono">{formatMoney(invoice.subtotal, org.currency_symbol)}</span>
                </div>
                {Number(invoice.discount_amount) > 0 && (
                  <div className="flex justify-between text-emerald-700">
                    <span>Discount</span>
                    <span className="font-mono">-{formatMoney(invoice.discount_amount, org.currency_symbol)}</span>
                  </div>
                )}
                {Number(invoice.tax_amount) > 0 && (
                  <>
                    <div className="flex justify-between text-slate-500">
                      <span>CGST</span>
                      <span className="font-mono">{formatMoney(invoice.cgst_amount, org.currency_symbol)}</span>
                    </div>
                    <div className="flex justify-between text-slate-500">
                      <span>SGST</span>
                      <span className="font-mono">{formatMoney(invoice.sgst_amount, org.currency_symbol)}</span>
                    </div>
                  </>
                )}
                <div
                  className="flex justify-between rounded px-2.5 py-1.5 text-sm font-bold text-white"
                  style={{ backgroundColor: org.brand_color }}
                >
                  <span>Grand Total</span>
                  <span className="font-mono">{formatMoney(invoice.total_amount, org.currency_symbol)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Paid</span>
                  <span className="font-mono">{formatMoney(invoice.paid_amount, org.currency_symbol)}</span>
                </div>
                <div className="flex justify-between font-bold text-slate-900 pt-1 border-t border-slate-200">
                  <span>Balance Due</span>
                  <span className="font-mono">{formatMoney(invoice.balance_due, org.currency_symbol)}</span>
                </div>
              </div>
            </div>

            <div className="mt-12 flex justify-end">
              <div className="text-center text-xs">
                <div className="font-semibold">{org.name}</div>
                <div className="mt-10 border-t border-slate-400 pt-1 px-6 text-slate-600">Authorized Signature</div>
              </div>
            </div>
          </div>
        )}

        {kind === 'thermal' && (
          <div className="w-[302px] bg-white text-black p-4 font-mono text-[11px] leading-snug rounded-lg shadow-2xl print:shadow-none print:rounded-none">
            <div className="text-center space-y-0.5 pb-2 border-b border-dashed border-black">
              {org.logo_url && <img src={org.logo_url} alt={org.name} className="mx-auto h-10 object-contain mb-1" />}
              <div className="text-sm font-bold uppercase">{org.name}</div>
              {org.address && <div className="text-[10px]">{org.address}</div>}
              {org.phone && <div>Ph: {org.phone}</div>}
              {org.gstin && <div>GSTIN: {org.gstin}</div>}
            </div>

            <div className="py-2 border-b border-dashed border-black space-y-0.5">
              <div className="flex justify-between">
                <span>Bill: {invoice.invoice_no}</span>
                <span>{invoice.invoice_date}</span>
              </div>
              <div>Cust: {invoice.customer_name_snapshot}</div>
              {invoice.customer_mobile_snapshot && <div>Mob: {invoice.customer_mobile_snapshot}</div>}
            </div>

            <div className="py-2 border-b border-dashed border-black space-y-1.5">
              {(invoice.items || []).map((item) => (
                <div key={item.id}>
                  <div className="flex justify-between font-bold">
                    <span>{item.item_name}</span>
                    <span>{formatMoney(item.line_total, org.currency_symbol)}</span>
                  </div>
                  <div className="text-[10px] text-slate-700">
                    {item.item_order_no ? `#${item.item_order_no} · ` : ''}
                    {item.quantity} × {formatMoney(item.unit_price, org.currency_symbol)}
                  </div>
                </div>
              ))}
            </div>

            <div className="py-2 border-b border-dashed border-black space-y-0.5">
              <div className="flex justify-between font-bold text-xs">
                <span>TOTAL</span>
                <span>{formatMoney(invoice.total_amount, org.currency_symbol)}</span>
              </div>
              <div className="flex justify-between">
                <span>Paid</span>
                <span>{formatMoney(invoice.paid_amount, org.currency_symbol)}</span>
              </div>
              <div className="flex justify-between font-bold">
                <span>Balance</span>
                <span>{formatMoney(invoice.balance_due, org.currency_symbol)}</span>
              </div>
            </div>

            {qrDataUrl && (
              <div className="pt-2 text-center">
                <img src={qrDataUrl} alt="UPI QR" className="mx-auto h-28 w-28" />
                <div className="text-[10px] mt-0.5">Scan UPI: {org.upi_id}</div>
              </div>
            )}

            <div className="pt-2 text-center text-[10px]">{org.invoice_footer || 'Thank you!'}</div>
          </div>
        )}

        {kind === 'job_slip' && jobItem && (
          <div className="w-[420px] max-w-full bg-white text-slate-900 p-6 rounded-xl shadow-2xl border-2 border-slate-900 print:shadow-none print:rounded-none">
            <div className="flex items-start justify-between gap-4 pb-3 border-b-2 border-slate-900">
              <div>
                <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  {org.name} · Workshop Job Slip
                </div>
                <div className="mt-1 text-2xl font-bold font-mono">
                  {jobItem.item_order_no || invoice.invoice_no}
                </div>
                <div className="text-sm font-semibold">{jobItem.item_name} × {jobItem.quantity}</div>
              </div>
              {qrDataUrl && (
                <div className="text-center">
                  <img src={qrDataUrl} alt="Order QR" className="h-20 w-20" />
                  <div className="text-[9px] font-mono text-slate-500">Scan to open</div>
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2 py-3 text-xs border-b border-slate-300">
              <div>
                <span className="text-slate-500">Customer: </span>
                <strong>{invoice.customer_name_snapshot}</strong>
              </div>
              <div className="text-right font-mono">
                <span className="text-slate-500">Due: </span>
                <strong className="text-sm">{jobItem.due_date || invoice.due_date || '—'}</strong>
              </div>
              {jobItem.is_urgent && (
                <div className="col-span-2 rounded bg-red-100 px-2 py-1 text-center font-bold text-red-700">
                  URGENT PRIORITY ORDER
                </div>
              )}
            </div>

            {/* Filled Measurements Only — Zero Prices */}
            <div className="py-3 border-b border-slate-300 space-y-2">
              <div className="text-xs font-bold uppercase tracking-wider text-slate-600">Measurements</div>
              <div className="grid grid-cols-3 gap-2">
                {Object.entries(jobItem.measurements || {})
                  .filter(([, v]) => String(v || '').trim() !== '')
                  .map(([k, v]) => {
                    const def = measDefs.find((m) => m.key === k);
                    return (
                      <div key={k} className="rounded border border-slate-300 px-2 py-1.5 text-xs font-mono">
                        <span className="font-bold">{def?.code || k}:</span> {v}
                      </div>
                    );
                  })}
              </div>
            </div>

            {/* Add-ons Checklist */}
            <div className="py-3 border-b border-slate-300 space-y-1.5">
              <div className="text-xs font-bold uppercase tracking-wider text-slate-600">Required Work</div>
              <div className="flex flex-wrap gap-1.5 text-xs">
                {Object.entries(jobItem.addons || {})
                  .filter(([, a]) => a.needed)
                  .map(([k, a]) => (
                    <span key={k} className="rounded bg-slate-900 px-2 py-0.5 font-semibold text-white">
                      {a.label || k}
                    </span>
                  ))}
                {Object.entries(jobItem.addons || {}).filter(([, a]) => a.needed).length === 0 && (
                  <span className="text-slate-500">Standard stitching only</span>
                )}
              </div>
            </div>

            {jobItem.style_notes && (
              <div className="pt-3 text-xs">
                <div className="font-bold uppercase tracking-wider text-slate-600">Style Instructions</div>
                <p className="mt-1 whitespace-pre-wrap">{jobItem.style_notes}</p>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
