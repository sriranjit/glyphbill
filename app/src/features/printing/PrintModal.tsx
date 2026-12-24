import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import QRCode from 'qrcode';
import { Check, Download, Printer, QrCode, X } from 'lucide-react';
import { amountToWords, formatMoney } from '../../core/numberToWords';
import { DEFAULT_TAILORING_MEASUREMENTS } from '../../core/presets';
import type { Invoice, InvoiceItem, Organization } from '../../types/database';
import { exportVectorPdf } from './vectorPdf';

export type PrintDocKind = 'a4' | 'thermal' | 'job_slip';

interface PrintModalProps {
  org: Organization;
  invoice: Invoice;
  kind: PrintDocKind;
  jobItem?: InvoiceItem;
  onClose: () => void;
}

export function PrintModal({ org, invoice, kind, jobItem, onClose }: PrintModalProps) {
  const customItems = (invoice.items || []).filter((i) => i.item_type !== 'retail_product');
  const [activeKind, setActiveKind] = useState<PrintDocKind>(kind);
  const [activeJobItemId, setActiveJobItemId] = useState<number | null>(
    jobItem?.id ?? customItems[0]?.id ?? null,
  );
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [savingPdf, setSavingPdf] = useState(false);
  const [savedToast, setSavedToast] = useState<string | null>(null);

  const selectedJobItem =
    customItems.find((i) => i.id === activeJobItemId) || jobItem || customItems[0];

  const upiAmount = invoice.balance_due > 0 ? invoice.balance_due : invoice.total_amount;
  const brandColor = org.brand_color || '#0f766e';

  // Isolate printable sheet from background app & handle Escape key
  useEffect(() => {
    document.body.setAttribute('data-print-modal', 'open');
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.removeAttribute('data-print-modal');
      window.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  useEffect(() => {
    let active = true;
    const generate = async () => {
      try {
        if (activeKind === 'job_slip' && selectedJobItem) {
          const code = `GB1:ORDER:${selectedJobItem.item_order_no || invoice.invoice_no}`;
          const url = await QRCode.toDataURL(code, { width: 180, margin: 1 });
          if (active) setQrDataUrl(url);
        } else if (org.upi_id && upiAmount > 0) {
          const upiUri = `upi://pay?pa=${encodeURIComponent(org.upi_id)}&pn=${encodeURIComponent(org.upi_name || org.name)}&am=${upiAmount.toFixed(2)}&cu=INR&tn=${encodeURIComponent(`Bill ${invoice.invoice_no}`)}`;
          const url = await QRCode.toDataURL(upiUri, { width: 200, margin: 1 });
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
  }, [activeKind, selectedJobItem, org.upi_id, org.upi_name, org.name, invoice.invoice_no, upiAmount]);

  const handleNativePrint = () => {
    window.print();
  };

  const handleSavePdf = async () => {
    setSavingPdf(true);
    setSavedToast(null);
    try {
      const filename = await exportVectorPdf({
        org,
        invoice,
        kind: activeKind,
        jobItem: selectedJobItem,
        qrDataUrl,
        upiId: org.upi_id,
      });
      setSavedToast(filename);
      setTimeout(() => setSavedToast(null), 3200);
    } finally {
      setSavingPdf(false);
    }
  };

  const measDefs =
    org.measurement_catalog.length > 0 ? org.measurement_catalog : DEFAULT_TAILORING_MEASUREMENTS;

  const modalContent = (
    <div
      data-print-portal="true"
      className="gb-backdrop-enter fixed inset-0 z-50 flex flex-col overflow-hidden print:static print:overflow-visible print:bg-white"
      style={{
        backgroundColor: 'rgba(8, 10, 16, 0.72)',
        backdropFilter: 'blur(8px)',
        WebkitBackdropFilter: 'blur(8px)',
      }}
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Print and PDF Preview"
    >
      {/* Single-Row Sticky Frosted-Glass Toolbar */}
      <div
        data-print-hide="true"
        className="gb-glass-bar shrink-0 px-4 py-2.5 print:hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto flex max-w-6xl flex-wrap md:flex-nowrap items-center justify-between gap-3">
          {/* Left: Invoice ID + Format Switcher */}
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="tabular text-xs font-semibold shrink-0" style={{ color: 'var(--fg-primary)' }}>
              {invoice.invoice_no}
            </span>

            <div className="gb-segment-group shrink-0">
              <button
                type="button"
                onClick={() => setActiveKind('a4')}
                className={`gb-segment-btn ${activeKind === 'a4' ? 'active' : ''}`}
              >
                A4 Invoice
              </button>
              {org.enabled_modules.thermal_print && (
                <button
                  type="button"
                  onClick={() => setActiveKind('thermal')}
                  className={`gb-segment-btn ${activeKind === 'thermal' ? 'active' : ''}`}
                >
                  80mm Thermal
                </button>
              )}
              {org.enabled_modules.job_slip && customItems.length > 0 && (
                <button
                  type="button"
                  onClick={() => setActiveKind('job_slip')}
                  className={`gb-segment-btn ${activeKind === 'job_slip' ? 'active' : ''}`}
                >
                  Job Slip
                </button>
              )}
            </div>

            {activeKind === 'job_slip' && customItems.length > 1 && (
              <select
                value={selectedJobItem?.id ?? ''}
                onChange={(e) => setActiveJobItemId(Number(e.target.value))}
                className="gb-input h-[29px] w-auto text-xs"
                aria-label="Select item for job slip"
              >
                {customItems.map((it) => (
                  <option key={it.id} value={it.id}>
                    {it.item_order_no ? `${it.item_order_no} · ` : ''}{it.item_name}
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* Right: Frosted Glass Action Buttons */}
          <div className="flex items-center gap-2 shrink-0">
            {savedToast && (
              <span
                title={savedToast}
                className="inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium"
                style={{ backgroundColor: 'var(--success-soft)', color: 'var(--success)' }}
              >
                <Check size={12} />
                PDF saved
              </span>
            )}

            <button
              type="button"
              disabled={savingPdf}
              onClick={() => void handleSavePdf()}
              className="gb-btn gb-btn-secondary"
            >
              <Download size={14} />
              {savingPdf ? 'Generating…' : 'Save Vector PDF'}
            </button>

            <button
              type="button"
              onClick={handleNativePrint}
              className="gb-btn gb-btn-primary"
            >
              <Printer size={14} />
              Print
            </button>

            <button
              type="button"
              onClick={onClose}
              className="gb-icon-btn"
              title="Close · Esc"
              aria-label="Close preview"
            >
              <X size={16} />
            </button>
          </div>
        </div>
      </div>

      {/* Scrollable Elevated Paper Preview Stage */}
      <div
        className="flex-1 overflow-y-auto px-4 py-7 print:overflow-visible print:p-0"
        onClick={onClose}
      >
        <div
          key={`${activeKind}-${selectedJobItem?.id ?? 'doc'}`}
          className="gb-pop-enter mx-auto w-fit max-w-full print:mx-0 print:w-full print:animate-none"
          onClick={(e) => e.stopPropagation()}
        >
          {/* ================= A4 VECTOR INVOICE ================= */}
          {activeKind === 'a4' && (
            <article className="w-[794px] max-w-full bg-white text-slate-900 rounded-lg overflow-hidden shadow-2xl print:shadow-none print:rounded-none print:w-full">
              {/* Top Accent Strip */}
              <div className="h-1.5 w-full" style={{ backgroundColor: brandColor }} />

              <div className="p-9 print:p-4 space-y-6">
                {/* Business Identity & Contact Header */}
                <div className="flex flex-wrap items-start justify-between gap-6">
                  <div className="flex items-center gap-4">
                    {org.logo_url && (
                      <img src={org.logo_url} alt={org.name} className="h-14 w-14 object-contain" />
                    )}
                    <div>
                      <h2 className="text-2xl font-bold tracking-tight" style={{ color: brandColor }}>
                        {org.name}
                      </h2>
                      {org.tagline && <p className="text-xs text-slate-500 mt-0.5">{org.tagline}</p>}
                      {org.gstin && (
                        <p className="mt-1 text-[11px] font-mono text-slate-600">GSTIN: {org.gstin}</p>
                      )}
                    </div>
                  </div>

                  <div className="text-right text-xs text-slate-600 space-y-0.5 max-w-[280px]">
                    {org.owner_name && <div className="font-semibold text-slate-900">{org.owner_name}</div>}
                    {org.address && <div className="whitespace-pre-line leading-relaxed">{org.address}</div>}
                    {org.phone && <div className="font-mono text-slate-700">Ph: {org.phone}</div>}
                    {org.email && <div>{org.email}</div>}
                    {org.upi_id && (
                      <div className="font-mono text-[11px] font-semibold text-slate-800 pt-0.5">
                        UPI: {org.upi_id}
                      </div>
                    )}
                  </div>
                </div>

                {/* Metadata Strip */}
                <div className="grid gap-4 sm:grid-cols-2 rounded-lg border border-slate-200 bg-slate-50/80 px-5 py-3.5 text-xs">
                  <div>
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                      Billed To
                    </div>
                    <div className="mt-1 text-sm font-semibold text-slate-900">
                      {invoice.customer_name_snapshot}
                    </div>
                    {invoice.customer_mobile_snapshot && (
                      <div className="font-mono text-slate-600 mt-0.5">
                        {invoice.customer_mobile_snapshot}
                      </div>
                    )}
                  </div>

                  <div className="sm:text-right space-y-1">
                    <div className="flex sm:justify-end items-center gap-2">
                      <span className="font-mono text-sm font-bold text-slate-900">{invoice.invoice_no}</span>
                      <span
                        className="rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase"
                        style={{
                          backgroundColor:
                            invoice.payment_status === 'paid'
                              ? '#dcfce7'
                              : invoice.payment_status === 'partial'
                                ? '#fef3c7'
                                : '#fee2e2',
                          color:
                            invoice.payment_status === 'paid'
                              ? '#166534'
                              : invoice.payment_status === 'partial'
                                ? '#92400e'
                                : '#991b1b',
                        }}
                      >
                        {invoice.payment_status}
                      </span>
                    </div>
                    <div className="text-slate-600">
                      Bill Date: <span className="font-mono text-slate-800">{invoice.invoice_date}</span>
                    </div>
                    {invoice.due_date && (
                      <div className="text-slate-600">
                        Due Date: <span className="font-mono font-semibold text-slate-900">{invoice.due_date}</span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Modern Hairline Item Table */}
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="border-y border-slate-200 bg-slate-50 text-[10.5px] uppercase tracking-wider text-slate-500">
                      <th className="py-2.5 px-3 text-left font-semibold">Order #</th>
                      <th className="py-2.5 px-3 text-left font-semibold">Particulars</th>
                      <th className="py-2.5 px-3 text-right font-semibold">Qty</th>
                      <th className="py-2.5 px-3 text-right font-semibold">Rate</th>
                      {org.gst_config.enabled && <th className="py-2.5 px-3 text-right font-semibold">GST</th>}
                      <th className="py-2.5 px-3 text-right font-semibold">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {(invoice.items || []).map((item) => {
                      const addons = Object.entries(item.addons || {}).filter(([, a]) => a.needed && a.charge > 0);
                      return (
                        <tr key={item.id}>
                          <td className="py-3 px-3 font-mono text-slate-500 align-top">
                            {item.item_order_no || '—'}
                          </td>
                          <td className="py-3 px-3 align-top">
                            <div className="font-semibold text-slate-900">{item.item_name}</div>
                            {addons.length > 0 && (
                              <div className="mt-0.5 text-[11px] text-slate-500">
                                + {addons.map(([k, a]) => `${a.label || k} ${formatMoney(a.charge, org.currency_symbol)}`).join(', ')}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-3 text-right font-mono text-slate-700 align-top">
                            {item.quantity}
                          </td>
                          <td className="py-3 px-3 text-right font-mono text-slate-700 align-top">
                            {formatMoney(item.unit_price, org.currency_symbol)}
                          </td>
                          {org.gst_config.enabled && (
                            <td className="py-3 px-3 text-right font-mono text-slate-600 align-top">
                              {item.tax_rate}% · {formatMoney(item.tax_amount, org.currency_symbol)}
                            </td>
                          )}
                          <td className="py-3 px-3 text-right font-mono font-semibold text-slate-900 align-top">
                            {formatMoney(item.line_total, org.currency_symbol)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>

                {/* Bottom Split: UPI QR + Amount in Words | Totals + Signatory */}
                <div className="flex flex-wrap items-start justify-between gap-6 pt-2">
                  <div className="flex items-start gap-4 flex-1 min-w-[260px]">
                    {qrDataUrl && (
                      <div className="shrink-0 rounded-lg border border-slate-200 bg-white p-2.5 text-center">
                        <img src={qrDataUrl} alt="UPI Payment QR" className="h-28 w-28 mx-auto" />
                        <div className="mt-1.5 text-[10px] font-semibold text-slate-800">
                          Scan to Pay {formatMoney(upiAmount, org.currency_symbol)}
                        </div>
                        <div className="text-[9.5px] font-mono text-slate-500 mt-0.5">{org.upi_id}</div>
                      </div>
                    )}

                    <div className="space-y-2 text-xs text-slate-600 max-w-xs">
                      <div>
                        <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                          Amount in Words
                        </div>
                        <div className="mt-0.5 font-medium text-slate-800 leading-relaxed">
                          {amountToWords(invoice.total_amount, org.currency_code)}
                        </div>
                      </div>
                      {org.invoice_footer && (
                        <div className="pt-2 border-t border-slate-100 text-[11px] text-slate-500 leading-relaxed">
                          {org.invoice_footer}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="w-64 space-y-2 text-xs shrink-0">
                    <div className="flex justify-between text-slate-600">
                      <span>Subtotal</span>
                      <span className="font-mono text-slate-900">{formatMoney(invoice.subtotal, org.currency_symbol)}</span>
                    </div>
                    {Number(invoice.discount_amount) > 0 && (
                      <div className="flex justify-between text-emerald-700">
                        <span>Discount</span>
                        <span className="font-mono">-{formatMoney(invoice.discount_amount, org.currency_symbol)}</span>
                      </div>
                    )}
                    {Number(invoice.tax_amount) > 0 && (
                      <>
                        <div className="flex justify-between text-slate-600">
                          <span>CGST</span>
                          <span className="font-mono">{formatMoney(invoice.cgst_amount, org.currency_symbol)}</span>
                        </div>
                        <div className="flex justify-between text-slate-600">
                          <span>SGST</span>
                          <span className="font-mono">{formatMoney(invoice.sgst_amount, org.currency_symbol)}</span>
                        </div>
                      </>
                    )}
                    <div
                      className="flex justify-between rounded-md px-3 py-2 text-sm font-bold text-white"
                      style={{ backgroundColor: brandColor }}
                    >
                      <span>Grand Total</span>
                      <span className="font-mono">{formatMoney(invoice.total_amount, org.currency_symbol)}</span>
                    </div>
                    <div className="flex justify-between text-slate-600">
                      <span>Paid</span>
                      <span className="font-mono text-slate-900">{formatMoney(invoice.paid_amount, org.currency_symbol)}</span>
                    </div>
                    <div className="flex justify-between font-bold text-slate-900 pt-1.5 border-t border-slate-200">
                      <span>Balance Due</span>
                      <span className="font-mono">{formatMoney(invoice.balance_due, org.currency_symbol)}</span>
                    </div>
                  </div>
                </div>

                {/* Authorized Signature */}
                <div className="pt-8 flex justify-end">
                  <div className="text-center text-xs">
                    <div className="font-semibold text-slate-800">For {org.name}</div>
                    <div className="mt-10 border-t border-slate-300 pt-1.5 px-7 text-[11px] text-slate-500">
                      Authorized Signatory
                    </div>
                  </div>
                </div>
              </div>
            </article>
          )}

          {/* ================= 80mm THERMAL RECEIPT ================= */}
          {activeKind === 'thermal' && (
            <article className="w-[304px] bg-white text-black p-5 font-mono text-[11px] leading-snug rounded-lg shadow-2xl print:shadow-none print:rounded-none">
              <div className="text-center space-y-0.5 pb-2.5 border-b border-dashed border-slate-400">
                {org.logo_url && <img src={org.logo_url} alt={org.name} className="mx-auto h-10 object-contain mb-1" />}
                <div className="text-sm font-bold uppercase tracking-wide">{org.name}</div>
                {org.address && <div className="text-[10px] text-slate-700">{org.address}</div>}
                {org.phone && <div>Ph: {org.phone}</div>}
                {org.gstin && <div>GSTIN: {org.gstin}</div>}
              </div>

              <div className="py-2.5 border-b border-dashed border-slate-400 space-y-0.5">
                <div className="flex justify-between">
                  <span className="font-bold">{invoice.invoice_no}</span>
                  <span>{invoice.invoice_date}</span>
                </div>
                <div>Customer: {invoice.customer_name_snapshot}</div>
                {invoice.customer_mobile_snapshot && <div>Mobile: {invoice.customer_mobile_snapshot}</div>}
              </div>

              <div className="py-2.5 border-b border-dashed border-slate-400 space-y-2">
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

              <div className="py-2.5 border-b border-dashed border-slate-400 space-y-1">
                <div className="flex justify-between font-bold text-xs">
                  <span>TOTAL</span>
                  <span>{formatMoney(invoice.total_amount, org.currency_symbol)}</span>
                </div>
                <div className="flex justify-between">
                  <span>Paid</span>
                  <span>{formatMoney(invoice.paid_amount, org.currency_symbol)}</span>
                </div>
                <div className="flex justify-between font-bold">
                  <span>Balance Due</span>
                  <span>{formatMoney(invoice.balance_due, org.currency_symbol)}</span>
                </div>
              </div>

              {qrDataUrl && (
                <div className="pt-3 text-center">
                  <img src={qrDataUrl} alt="UPI QR" className="mx-auto h-28 w-28" />
                  <div className="text-[10px] mt-1 font-semibold">UPI: {org.upi_id}</div>
                </div>
              )}

              <div className="pt-3 text-center text-[10px] text-slate-600">
                {org.invoice_footer || 'Thank you!'}
              </div>
            </article>
          )}

          {/* ================= WORKSHOP JOB SLIP (PRICE-FREE) ================= */}
          {activeKind === 'job_slip' && selectedJobItem && (
            <article className="w-[460px] max-w-full bg-white text-slate-900 p-6 rounded-lg shadow-2xl border-2 border-slate-900 print:shadow-none print:rounded-none">
              <div className="flex items-start justify-between gap-4 pb-3.5 border-b-2 border-slate-900">
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    {org.name} · Workshop Job Slip
                  </div>
                  <div className="mt-1 text-2xl font-bold font-mono tracking-tight">
                    {selectedJobItem.item_order_no || invoice.invoice_no}
                  </div>
                  <div className="text-sm font-semibold mt-0.5">
                    {selectedJobItem.item_name} × {selectedJobItem.quantity}
                  </div>
                </div>
                {qrDataUrl && (
                  <div className="text-center shrink-0">
                    <img src={qrDataUrl} alt="Order QR" className="h-20 w-20" />
                    <div className="text-[9px] font-mono text-slate-500 mt-0.5">Scan to open</div>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2 py-3 text-xs border-b border-slate-200">
                <div>
                  <span className="text-slate-500">Customer: </span>
                  <strong>{invoice.customer_name_snapshot}</strong>
                </div>
                <div className="text-right font-mono">
                  <span className="text-slate-500">Due: </span>
                  <strong className="text-sm">{selectedJobItem.due_date || invoice.due_date || '—'}</strong>
                </div>
                {selectedJobItem.is_urgent && (
                  <div className="col-span-2 rounded bg-red-100 px-2.5 py-1 text-center font-bold text-red-700">
                    URGENT PRIORITY ORDER
                  </div>
                )}
              </div>

              <div className="py-3.5 border-b border-slate-200 space-y-2">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Measurements</div>
                <div className="grid grid-cols-3 gap-2">
                  {Object.entries(selectedJobItem.measurements || {})
                    .filter(([, v]) => String(v || '').trim() !== '')
                    .map(([k, v]) => {
                      const def = measDefs.find((m) => m.key === k);
                      return (
                        <div key={k} className="rounded border border-slate-300 px-2.5 py-1.5 text-xs font-mono">
                          <span className="font-bold">{def?.code || k}:</span> {v}
                        </div>
                      );
                    })}
                </div>
              </div>

              <div className="py-3.5 border-b border-slate-200 space-y-1.5">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Required Work</div>
                <div className="flex flex-wrap gap-1.5 text-xs">
                  {Object.entries(selectedJobItem.addons || {})
                    .filter(([, a]) => a.needed)
                    .map(([k, a]) => (
                      <span key={k} className="rounded bg-slate-900 px-2 py-0.5 font-semibold text-white">
                        {a.label || k}
                      </span>
                    ))}
                  {Object.entries(selectedJobItem.addons || {}).filter(([, a]) => a.needed).length === 0 && (
                    <span className="text-slate-500">Standard stitching</span>
                  )}
                </div>
              </div>

              {selectedJobItem.style_notes && (
                <div className="pt-3.5 text-xs">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Style Instructions
                  </div>
                  <p className="mt-1 whitespace-pre-wrap leading-relaxed">{selectedJobItem.style_notes}</p>
                </div>
              )}
            </article>
          )}

          {activeKind !== 'job_slip' && !org.upi_id && (
            <div
              data-print-hide="true"
              className="mt-4 flex items-center justify-center gap-1.5 text-xs print:hidden"
              style={{ color: 'rgba(230, 234, 244, 0.72)' }}
            >
              <QrCode size={13} />
              <span>Add your UPI ID in Settings to display a payment QR on bills.</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
}
