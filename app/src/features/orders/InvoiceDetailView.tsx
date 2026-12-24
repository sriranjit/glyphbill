import { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  Ban,
  Check,
  CheckCircle2,
  CreditCard,
  Flame,
  MessageCircle,
  Printer,
  RotateCcw,
  Ruler,
  Save,
  Scissors,
} from 'lucide-react';
import {
  cancelInvoice,
  getInvoiceDetail,
  recordPayment,
  updateItemAddonsAndCharges,
  updateItemWorkStatus,
} from '../../core/dataService';
import { formatMoney } from '../../core/numberToWords';
import { DEFAULT_TAILORING_ADDONS, DEFAULT_TAILORING_MEASUREMENTS } from '../../core/presets';
import { useAppStore } from '../../core/store';
import { blockInvalidNumberKeys, validateMoney } from '../../core/validation';
import type {
  AddonSelection,
  Invoice,
  InvoiceItem,
  PaymentMode,
  WorkStatus,
} from '../../types/database';
import { PrintModal, type PrintDocKind } from '../printing/PrintModal';

const WORK_STEPS: { id: WorkStatus; label: string }[] = [
  { id: 'accepted', label: 'Order Accepted' },
  { id: 'cutting', label: 'Cutting Done' },
  { id: 'stitching', label: 'Stitching Done' },
  { id: 'ready', label: 'Ready For Delivery' },
  { id: 'delivered', label: 'Delivered' },
];

export function InvoiceDetailView({ invoiceId }: { invoiceId: number }) {
  const org = useAppStore((s) => s.organization);
  const profile = useAppStore((s) => s.profile);
  const openInvoiceDetail = useAppStore((s) => s.openInvoiceDetail);
  const isAdmin = profile?.role === 'admin' || profile?.role === 'super_admin';

  const [invoice, setInvoice] = useState<Invoice | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  // Payment / Refund form
  const [paymentAction, setPaymentAction] = useState<'collect' | 'refund'>('collect');
  const [payAmt, setPayAmt] = useState('');
  const [payErr, setPayErr] = useState<string | null>(null);
  const [payMode, setPayMode] = useState<PaymentMode>('upi');
  const [payRef, setPayRef] = useState('');

  // Inline Cancel confirmation (Admin only)
  const [confirmCancel, setConfirmCancel] = useState(false);

  // Editable item add-ons drawer state
  const [editingItemId, setEditingItemId] = useState<number | null>(null);
  const [editUnitPrice, setEditUnitPrice] = useState(0);
  const [editAddons, setEditAddons] = useState<Record<string, AddonSelection>>({});
  const [chargeErr, setChargeErr] = useState<string | null>(null);

  // Print Modal state
  const [printRequest, setPrintRequest] = useState<{ kind: PrintDocKind; item?: InvoiceItem } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await getInvoiceDetail(invoiceId);
      setInvoice(data);
      if (data && data.balance_due > 0 && data.status !== 'cancelled') {
        setPaymentAction('collect');
        setPayAmt(String(data.balance_due));
      } else {
        setPayAmt('');
      }
    } catch (err) {
      setFeedback({ kind: 'err', text: err instanceof Error ? err.message : 'Failed to load invoice' });
    } finally {
      setLoading(false);
    }
  }, [invoiceId]);

  useEffect(() => {
    void load();
  }, [load]);

  if (!org) return null;

  const measCatalog =
    org.measurement_catalog.length > 0 ? org.measurement_catalog : DEFAULT_TAILORING_MEASUREMENTS;
  const addonCatalog =
    org.addon_catalog.length > 0 ? org.addon_catalog : DEFAULT_TAILORING_ADDONS;

  const isCancelled = invoice?.status === 'cancelled';

  const handleStatusStep = async (item: InvoiceItem, status: WorkStatus) => {
    setBusy(true);
    setFeedback(null);
    try {
      const updated = await updateItemWorkStatus(item.id, status);
      setInvoice(updated);
      setFeedback({ kind: 'ok', text: `${item.item_order_no || item.item_name} marked "${status}".` });
    } catch (err) {
      setFeedback({ kind: 'err', text: err instanceof Error ? err.message : 'Status update failed' });
    } finally {
      setBusy(false);
    }
  };

  const handleCancelInvoice = async () => {
    if (!invoice || !isAdmin) return;
    setBusy(true);
    setFeedback(null);
    try {
      const updated = await cancelInvoice(invoice.id);
      setInvoice(updated);
      setConfirmCancel(false);
      setEditingItemId(null);
      setFeedback({ kind: 'ok', text: `Invoice ${invoice.invoice_no} has been cancelled.` });
    } catch (err) {
      setFeedback({ kind: 'err', text: err instanceof Error ? err.message : 'Cancellation failed' });
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!invoice) return;
    setPayErr(null);

    const amt = parseFloat(payAmt);
    const maxLimit = paymentAction === 'refund' ? invoice.paid_amount : invoice.balance_due;
    const baseErr = validateMoney(amt, {
      min: 0.01,
      max: maxLimit,
      label: paymentAction === 'refund' ? 'Refund amount' : 'Payment amount',
    });
    if (baseErr) {
      setPayErr(
        amt > maxLimit
          ? paymentAction === 'refund'
            ? `Refund cannot exceed total paid (${formatMoney(invoice.paid_amount, org.currency_symbol)}).`
            : `Amount cannot exceed remaining balance due (${formatMoney(invoice.balance_due, org.currency_symbol)}).`
          : baseErr,
      );
      return;
    }

    setBusy(true);
    setFeedback(null);
    try {
      const updated = await recordPayment({
        invoice_id: invoice.id,
        amount: Number(amt.toFixed(2)),
        payment_mode: payMode,
        payment_type:
          paymentAction === 'refund'
            ? 'refund'
            : amt >= invoice.balance_due - 0.01
              ? 'final'
              : 'partial',
        reference_no: payRef.trim(),
      });
      setInvoice(updated);
      setPayAmt(
        paymentAction === 'collect' && updated.balance_due > 0
          ? String(updated.balance_due)
          : '',
      );
      setPayRef('');
      setFeedback({
        kind: 'ok',
        text:
          paymentAction === 'refund'
            ? `Issued refund of ${formatMoney(amt, org.currency_symbol)} via ${payMode.toUpperCase()}.`
            : `Recorded ${formatMoney(amt, org.currency_symbol)} via ${payMode.toUpperCase()}.`,
      });
    } catch (err) {
      setFeedback({ kind: 'err', text: err instanceof Error ? err.message : 'Payment failed' });
    } finally {
      setBusy(false);
    }
  };

  const openEditCharges = (item: InvoiceItem) => {
    const merged: Record<string, AddonSelection> = {};
    addonCatalog.forEach((a) => {
      const existing = item.addons?.[a.key];
      merged[a.key] = existing
        ? { ...existing, label: a.label }
        : { needed: false, charge: a.default_price, label: a.label };
    });
    setEditUnitPrice(Number(item.unit_price) || 0);
    setEditAddons(merged);
    setChargeErr(null);
    setEditingItemId(item.id);
  };

  const handleSaveCharges = async (item: InvoiceItem) => {
    const rateErr = validateMoney(editUnitPrice, { min: 0, label: 'Base rate' });
    if (rateErr) {
      setChargeErr(rateErr);
      return;
    }
    for (const [, v] of Object.entries(editAddons)) {
      if (v.needed) {
        const aErr = validateMoney(v.charge, { min: 0, label: v.label || 'Add-on' });
        if (aErr) {
          setChargeErr(aErr);
          return;
        }
      }
    }

    setBusy(true);
    setChargeErr(null);
    setFeedback(null);
    try {
      const updated = await updateItemAddonsAndCharges(item, editAddons, item.custom_charges || [], editUnitPrice);
      setInvoice(updated);
      setEditingItemId(null);
      setFeedback({ kind: 'ok', text: 'Updated item charges & recalculated bill total.' });
    } catch (err) {
      setFeedback({ kind: 'err', text: err instanceof Error ? err.message : 'Update failed' });
    } finally {
      setBusy(false);
    }
  };

  const openWhatsApp = (template: 'bill' | 'ready') => {
    if (!invoice) return;
    const rawDigits = invoice.customer_mobile_snapshot.replace(/\D/g, '');
    const phone = rawDigits.length === 10 ? `91${rawDigits}` : rawDigits;
    const itemList = (invoice.items || [])
      .map((i) => `• ${i.item_order_no ? `${i.item_order_no} - ` : ''}${i.item_name} (x${i.quantity})`)
      .join('\n');

    const text =
      template === 'ready'
        ? `Hello ${invoice.customer_name_snapshot},\nYour order from *${org.name}* (Bill ${invoice.invoice_no}) is *Ready for Pickup*!\n\n${itemList}\n\nTotal: ${formatMoney(invoice.total_amount, org.currency_symbol)}\nPaid: ${formatMoney(invoice.paid_amount, org.currency_symbol)}\nBalance Due: *${formatMoney(invoice.balance_due, org.currency_symbol)}*${org.upi_id && invoice.balance_due > 0 ? `\nUPI: ${org.upi_id}` : ''}\n\nThank you!`
        : `Hello ${invoice.customer_name_snapshot},\nThank you for visiting *${org.name}*.\n\nBill No: *${invoice.invoice_no}*\n${itemList}\n\nGrand Total: ${formatMoney(invoice.total_amount, org.currency_symbol)}\nPaid: ${formatMoney(invoice.paid_amount, org.currency_symbol)}\nBalance Due: *${formatMoney(invoice.balance_due, org.currency_symbol)}*${invoice.due_date ? `\nDue Date: ${invoice.due_date}` : ''}`;

    const url = phone
      ? `https://wa.me/${phone}?text=${encodeURIComponent(text)}`
      : `https://wa.me/?text=${encodeURIComponent(text)}`;
    if (window.glyphbillDesktop?.openExternal) {
      void window.glyphbillDesktop.openExternal(url);
    } else {
      window.open(url, '_blank', 'noopener,noreferrer');
    }
  };

  if (loading) {
    return <div className="gb-card p-10 text-center text-sm" style={{ color: 'var(--fg-muted)' }}>Loading bill details…</div>;
  }

  if (!invoice) {
    return (
      <div className="gb-card p-8 space-y-3">
        <p className="text-sm">Invoice not found.</p>
        <button type="button" onClick={() => openInvoiceDetail(null)} className="gb-btn gb-btn-secondary text-xs">
          <ArrowLeft size={14} /> Back
        </button>
      </div>
    );
  }

  const canCollect = !isCancelled && invoice.balance_due > 0;
  const canRefund = isAdmin && invoice.paid_amount > 0;
  const showPaymentCard = canCollect || canRefund;

  return (
    <div className="space-y-5">
      {/* Header & Print / WhatsApp / Admin Cancel Toolbar */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <button
            type="button"
            onClick={() => openInvoiceDetail(null)}
            className="gb-btn gb-btn-secondary p-2 mt-0.5"
            aria-label="Back to list"
          >
            <ArrowLeft size={15} />
          </button>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-semibold tracking-tight tabular">{invoice.invoice_no}</h1>
              {isCancelled ? (
                <span
                  className="rounded-full px-2.5 py-0.5 text-xs font-semibold uppercase"
                  style={{ backgroundColor: 'var(--danger-soft)', color: 'var(--danger)' }}
                >
                  Cancelled
                </span>
              ) : (
                <span
                  className="rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize"
                  style={{
                    backgroundColor:
                      invoice.payment_status === 'paid'
                        ? 'var(--success-soft)'
                        : invoice.payment_status === 'partial'
                          ? 'var(--warning-soft)'
                          : 'var(--danger-soft)',
                    color:
                      invoice.payment_status === 'paid'
                        ? 'var(--success)'
                        : invoice.payment_status === 'partial'
                          ? 'var(--warning)'
                          : 'var(--danger)',
                  }}
                >
                  {invoice.payment_status}
                </span>
              )}
            </div>
            <p className="mt-0.5 text-xs" style={{ color: 'var(--fg-secondary)' }}>
              <strong>{invoice.customer_name_snapshot}</strong>
              {invoice.customer_mobile_snapshot ? ` · ${invoice.customer_mobile_snapshot}` : ''} · Billed {invoice.invoice_date}
              {invoice.due_date ? ` · Due ${invoice.due_date}` : ''}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setPrintRequest({ kind: 'a4' })}
            className="gb-btn gb-btn-primary text-xs"
          >
            <Printer size={14} />
            A4 Invoice + UPI QR
          </button>
          {org.enabled_modules.thermal_print && (
            <button
              type="button"
              onClick={() => setPrintRequest({ kind: 'thermal' })}
              className="gb-btn gb-btn-secondary text-xs"
            >
              <Printer size={14} />
              80mm Thermal
            </button>
          )}
          <button
            type="button"
            onClick={() => openWhatsApp('bill')}
            className="gb-btn gb-btn-secondary text-xs"
          >
            <MessageCircle size={14} />
            WhatsApp Bill
          </button>
          {org.enabled_modules.tailoring && !isCancelled && (
            <button
              type="button"
              onClick={() => openWhatsApp('ready')}
              className="gb-btn gb-btn-secondary text-xs"
            >
              <MessageCircle size={14} />
              Ready Alert
            </button>
          )}
          {isAdmin && !isCancelled && (
            <button
              type="button"
              onClick={() => setConfirmCancel((v) => !v)}
              className="gb-btn gb-btn-secondary text-xs"
              style={{ color: 'var(--danger)' }}
            >
              <Ban size={14} />
              Cancel Bill
            </button>
          )}
        </div>
      </div>

      {/* Inline Admin Cancellation Confirmation */}
      {confirmCancel && isAdmin && !isCancelled && (
        <div
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs"
          style={{ backgroundColor: 'var(--danger-soft)', borderColor: 'var(--danger)', color: 'var(--danger)' }}
        >
          <div>
            <strong>Cancel {invoice.invoice_no}?</strong> All open items will be marked cancelled and tracked retail stock will be restored.
            {invoice.paid_amount > 0 && ' You can still issue a refund in the payment panel below.'}
          </div>
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => setConfirmCancel(false)} className="gb-btn gb-btn-secondary py-1 text-xs">
              Keep Active
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleCancelInvoice()}
              className="gb-btn py-1 text-xs"
              style={{ backgroundColor: 'var(--danger)', color: '#fff' }}
            >
              Confirm Cancel
            </button>
          </div>
        </div>
      )}

      {feedback && (
        <div
          className="rounded-lg px-4 py-2.5 text-xs font-medium"
          style={{
            backgroundColor: feedback.kind === 'ok' ? 'var(--success-soft)' : 'var(--danger-soft)',
            color: feedback.kind === 'ok' ? 'var(--success)' : 'var(--danger)',
          }}
        >
          {feedback.text}
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-12">
        {/* Left: Items, Workflow Stepper, Measurements & Add-on Billing */}
        <div className="space-y-4 lg:col-span-8">
          {(invoice.items || []).map((item) => {
            const filledMeas = Object.entries(item.measurements || {}).filter(([, v]) => String(v || '').trim() !== '');
            const activeAddons = Object.entries(item.addons || {}).filter(([, a]) => a.needed);
            const isCustomJob = item.item_type !== 'retail_product';

            return (
              <section key={item.id} className="gb-card p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      {item.item_order_no && (
                        <span
                          className="rounded-md px-2 py-0.5 text-xs font-semibold tabular"
                          style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                        >
                          {item.item_order_no}
                        </span>
                      )}
                      <h2 className="text-sm font-semibold">
                        {item.item_name} <span className="tabular font-normal" style={{ color: 'var(--fg-muted)' }}>× {item.quantity}</span>
                      </h2>
                      {item.is_urgent && !isCancelled && (
                        <span
                          className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold"
                          style={{ backgroundColor: 'var(--danger-soft)', color: 'var(--danger)' }}
                        >
                          <Flame size={11} /> Urgent
                        </span>
                      )}
                    </div>
                    <div className="mt-1 text-xs tabular" style={{ color: 'var(--fg-muted)' }}>
                      Base Rate: {formatMoney(item.unit_price, org.currency_symbol)}
                      {item.due_date ? ` · Promised Due: ${item.due_date}` : ''}
                      {item.delivered_at ? ` · Delivered: ${item.delivered_at.slice(0, 10)}` : ''}
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="tabular text-sm font-semibold">
                      {formatMoney(item.line_total, org.currency_symbol)}
                    </span>
                    {isCustomJob && org.enabled_modules.job_slip && !isCancelled && (
                      <button
                        type="button"
                        onClick={() => setPrintRequest({ kind: 'job_slip', item })}
                        className="gb-btn gb-btn-secondary py-1 px-2.5 text-xs"
                      >
                        <Scissors size={13} />
                        Job Slip
                      </button>
                    )}
                    {isCustomJob && !isCancelled && (
                      <button
                        type="button"
                        onClick={() =>
                          editingItemId === item.id ? setEditingItemId(null) : openEditCharges(item)
                        }
                        className="gb-btn gb-btn-ghost py-1 px-2 text-xs"
                      >
                        {editingItemId === item.id ? 'Close' : 'Edit Charges'}
                      </button>
                    )}
                  </div>
                </div>

                {/* One-Click Tailoring / Workshop Status Stepper */}
                {isCustomJob && !isCancelled && (
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                    {WORK_STEPS.map((st, idx) => {
                      const currentIdx = WORK_STEPS.findIndex((w) => w.id === item.work_status);
                      const isCurrent = item.work_status === st.id;
                      const isPassed = currentIdx > idx;
                      return (
                        <button
                          key={st.id}
                          type="button"
                          disabled={busy}
                          onClick={() => void handleStatusStep(item, st.id)}
                          className="flex items-center justify-center gap-1 rounded-lg border px-2 py-2 text-xs font-medium cursor-pointer transition-colors"
                          style={{
                            backgroundColor: isCurrent
                              ? 'var(--accent)'
                              : isPassed
                                ? 'var(--success-soft)'
                                : 'var(--bg-subtle)',
                            borderColor: isCurrent
                              ? 'var(--accent)'
                              : isPassed
                                ? 'var(--success)'
                                : 'var(--border)',
                            color: isCurrent
                              ? 'var(--accent-fg)'
                              : isPassed
                                ? 'var(--success)'
                                : 'var(--fg-secondary)',
                          }}
                        >
                          {isPassed && <Check size={12} />}
                          <span className="truncate">{st.label}</span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Active Add-on Summary */}
                {activeAddons.length > 0 && editingItemId !== item.id && (
                  <div className="flex flex-wrap gap-1.5 text-xs">
                    {activeAddons.map(([k, a]) => (
                      <span
                        key={k}
                        className="rounded-md px-2 py-1"
                        style={{ backgroundColor: 'var(--bg-subtle)', border: '1px solid var(--border)' }}
                      >
                        {a.label || k}: <strong className="tabular">{formatMoney(a.charge, org.currency_symbol)}</strong>
                      </span>
                    ))}
                  </div>
                )}

                {/* Inline Add-on & Charge Editor */}
                {editingItemId === item.id && !isCancelled && (
                  <div
                    className="rounded-xl border p-4 space-y-3"
                    style={{ borderColor: 'var(--border-strong)', backgroundColor: 'var(--bg-subtle)' }}
                  >
                    {chargeErr && <p className="gb-field-error">{chargeErr}</p>}
                    <div className="flex items-center justify-between gap-3">
                      <label className="text-xs font-semibold">Base Stitching / Service Rate</label>
                      <input
                        type="number"
                        min={0}
                        step="0.01"
                        onKeyDown={(e) => blockInvalidNumberKeys(e, true)}
                        value={editUnitPrice}
                        onChange={(e) => {
                          setEditUnitPrice(e.target.value === '' ? 0 : parseFloat(e.target.value));
                          setChargeErr(null);
                        }}
                        className="gb-input tabular w-32 py-1 text-right text-xs"
                      />
                    </div>
                    <div className="grid gap-2 sm:grid-cols-2">
                      {Object.entries(editAddons).map(([key, val]) => (
                        <div
                          key={key}
                          className="flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-xs"
                          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border)' }}
                        >
                          <label className="flex items-center gap-2 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={val.needed}
                              onChange={(e) =>
                                setEditAddons((prev) => ({
                                  ...prev,
                                  [key]: { ...val, needed: e.target.checked },
                                }))
                              }
                              className="h-3.5 w-3.5 accent-[var(--accent)]"
                            />
                            <span>{val.label || key}</span>
                          </label>
                          <input
                            type="number"
                            min={0}
                            step="1"
                            disabled={!val.needed}
                            onKeyDown={(e) => blockInvalidNumberKeys(e, true)}
                            value={val.charge}
                            onChange={(e) => {
                              setEditAddons((prev) => ({
                                ...prev,
                                [key]: { ...val, charge: Math.max(0, parseFloat(e.target.value) || 0) },
                              }));
                              setChargeErr(null);
                            }}
                            className="gb-input tabular w-20 py-1 text-right text-xs"
                          />
                        </div>
                      ))}
                    </div>
                    <div className="flex justify-end gap-2">
                      <button type="button" onClick={() => setEditingItemId(null)} className="gb-btn gb-btn-secondary py-1.5 text-xs">
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleSaveCharges(item)}
                        className="gb-btn gb-btn-primary py-1.5 text-xs"
                      >
                        <Save size={13} />
                        Update Charges
                      </button>
                    </div>
                  </div>
                )}

                {/* Measurements Chips */}
                {filledMeas.length > 0 && (
                  <div className="space-y-1.5 pt-2" style={{ borderTop: '1px solid var(--border)' }}>
                    <div className="flex items-center gap-1.5 text-xs font-semibold" style={{ color: 'var(--fg-muted)' }}>
                      <Ruler size={12} /> Measurements
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {filledMeas.map(([k, v]) => {
                        const def = measCatalog.find((m) => m.key === k);
                        return (
                          <span
                            key={k}
                            className="rounded-md px-2 py-1 text-xs tabular"
                            style={{ backgroundColor: 'var(--bg-subtle)', border: '1px solid var(--border)' }}
                          >
                            <strong style={{ color: 'var(--accent)' }}>{def?.code || k}:</strong> {v}
                          </span>
                        );
                      })}
                    </div>
                  </div>
                )}

                {item.style_notes && (
                  <div className="text-xs" style={{ color: 'var(--fg-secondary)' }}>
                    <strong>Style Notes:</strong> {item.style_notes}
                  </div>
                )}
              </section>
            );
          })}
        </div>

        {/* Right: Financial Summary & Payment / Refund Collection */}
        <aside className="space-y-4 lg:col-span-4">
          <div className="gb-card p-5 space-y-3">
            <h2 className="text-sm font-semibold">Payment Summary</h2>
            <div className="space-y-1.5 text-sm">
              <div className="flex justify-between">
                <span style={{ color: 'var(--fg-secondary)' }}>Subtotal</span>
                <span className="tabular">{formatMoney(invoice.subtotal, org.currency_symbol)}</span>
              </div>
              {Number(invoice.discount_amount) > 0 && (
                <div className="flex justify-between" style={{ color: 'var(--success)' }}>
                  <span>Discount</span>
                  <span className="tabular">-{formatMoney(invoice.discount_amount, org.currency_symbol)}</span>
                </div>
              )}
              {Number(invoice.tax_amount) > 0 && (
                <div className="flex justify-between text-xs" style={{ color: 'var(--fg-secondary)' }}>
                  <span>GST (CGST + SGST)</span>
                  <span className="tabular">{formatMoney(invoice.tax_amount, org.currency_symbol)}</span>
                </div>
              )}
              <div className="flex justify-between pt-2 font-semibold" style={{ borderTop: '1px solid var(--border)' }}>
                <span>Grand Total</span>
                <span className="tabular">{formatMoney(invoice.total_amount, org.currency_symbol)}</span>
              </div>
              <div className="flex justify-between text-xs" style={{ color: 'var(--success)' }}>
                <span>Total Paid</span>
                <span className="tabular font-semibold">{formatMoney(invoice.paid_amount, org.currency_symbol)}</span>
              </div>
              <div
                className="flex justify-between rounded-lg px-3 py-2 text-sm font-semibold"
                style={{
                  backgroundColor: invoice.balance_due === 0 ? 'var(--success-soft)' : 'var(--warning-soft)',
                  color: invoice.balance_due === 0 ? 'var(--success)' : 'var(--warning)',
                }}
              >
                <span>Balance Due</span>
                <span className="tabular">{formatMoney(invoice.balance_due, org.currency_symbol)}</span>
              </div>
            </div>
          </div>

          {/* Record Balance Payment / Admin Refund */}
          {showPaymentCard && (
            <form onSubmit={handleSubmitPayment} noValidate className="gb-card p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="flex items-center gap-2 text-sm font-semibold">
                  {paymentAction === 'refund' ? (
                    <RotateCcw size={15} style={{ color: 'var(--danger)' }} />
                  ) : (
                    <CreditCard size={15} style={{ color: 'var(--accent)' }} />
                  )}
                  {paymentAction === 'refund' ? 'Issue Refund (Admin)' : 'Collect Payment'}
                </h3>

                {canCollect && canRefund && (
                  <div className="flex rounded-md border p-0.5 text-[11px]" style={{ borderColor: 'var(--border)', backgroundColor: 'var(--bg-subtle)' }}>
                    <button
                      type="button"
                      onClick={() => {
                        setPaymentAction('collect');
                        setPayAmt(String(invoice.balance_due));
                        setPayErr(null);
                      }}
                      className="rounded px-2 py-0.5 border-0 cursor-pointer"
                      style={{
                        backgroundColor: paymentAction === 'collect' ? 'var(--bg-surface)' : 'transparent',
                        color: paymentAction === 'collect' ? 'var(--fg-primary)' : 'var(--fg-muted)',
                      }}
                    >
                      Collect
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPaymentAction('refund');
                        setPayAmt(String(invoice.paid_amount));
                        setPayErr(null);
                      }}
                      className="rounded px-2 py-0.5 border-0 cursor-pointer"
                      style={{
                        backgroundColor: paymentAction === 'refund' ? 'var(--bg-surface)' : 'transparent',
                        color: paymentAction === 'refund' ? 'var(--danger)' : 'var(--fg-muted)',
                      }}
                    >
                      Refund
                    </button>
                  </div>
                )}
              </div>

              {!canCollect && canRefund && paymentAction !== 'refund' ? (
                <button
                  type="button"
                  onClick={() => {
                    setPaymentAction('refund');
                    setPayAmt(String(invoice.paid_amount));
                    setPayErr(null);
                  }}
                  className="gb-btn gb-btn-secondary w-full text-xs"
                  style={{ color: 'var(--danger)' }}
                >
                  <RotateCcw size={14} />
                  Issue Refund (Max {formatMoney(invoice.paid_amount, org.currency_symbol)})
                </button>
              ) : (
                <>
                  <div>
                    <div className="mb-1 flex items-center justify-between">
                      <label className="text-xs font-medium">
                        Amount ({org.currency_symbol})
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setPayAmt(
                            String(paymentAction === 'refund' ? invoice.paid_amount : invoice.balance_due),
                          );
                          setPayErr(null);
                        }}
                        className="text-[11px] font-medium underline bg-transparent border-0 cursor-pointer"
                        style={{ color: 'var(--accent)' }}
                      >
                        Max ({formatMoney(paymentAction === 'refund' ? invoice.paid_amount : invoice.balance_due, org.currency_symbol)})
                      </button>
                    </div>
                    <input
                      type="number"
                      min={0.01}
                      max={paymentAction === 'refund' ? invoice.paid_amount : invoice.balance_due}
                      step="0.01"
                      onKeyDown={(e) => blockInvalidNumberKeys(e, true)}
                      value={payAmt}
                      onChange={(e) => {
                        setPayAmt(e.target.value);
                        setPayErr(null);
                      }}
                      className={`gb-input tabular ${payErr ? 'gb-input-error' : ''}`}
                    />
                    {payErr && <p className="gb-field-error">{payErr}</p>}
                  </div>

                  <div className="grid grid-cols-4 gap-1.5">
                    {(['cash', 'upi', 'card', 'bank'] as PaymentMode[]).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setPayMode(m)}
                        className="rounded-lg border py-1.5 text-xs font-medium uppercase cursor-pointer"
                        style={{
                          backgroundColor: payMode === m ? 'var(--accent-soft)' : 'var(--bg-surface)',
                          borderColor: payMode === m ? 'var(--accent)' : 'var(--border)',
                          color: payMode === m ? 'var(--accent)' : 'var(--fg-secondary)',
                        }}
                      >
                        {m}
                      </button>
                    ))}
                  </div>

                  {payMode !== 'cash' && (
                    <input
                      maxLength={64}
                      value={payRef}
                      onChange={(e) => setPayRef(e.target.value)}
                      placeholder="UPI UTR / Reference # (optional)"
                      className="gb-input tabular text-xs"
                    />
                  )}

                  <button
                    type="submit"
                    disabled={busy}
                    className="gb-btn w-full py-2 text-xs"
                    style={
                      paymentAction === 'refund'
                        ? { backgroundColor: 'var(--danger)', color: '#fff' }
                        : { backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }
                    }
                  >
                    {paymentAction === 'refund' ? <RotateCcw size={14} /> : <CheckCircle2 size={15} />}
                    {busy ? 'Saving…' : paymentAction === 'refund' ? 'Record Refund' : 'Record Payment'}
                  </button>
                </>
              )}
            </form>
          )}

          {/* Payment Ledger */}
          <div className="gb-card p-5 space-y-2.5">
            <h3 className="text-sm font-semibold">Payment History</h3>
            {(invoice.payments || []).length === 0 ? (
              <p className="text-xs" style={{ color: 'var(--fg-muted)' }}>No payments recorded yet.</p>
            ) : (
              <div className="space-y-2">
                {(invoice.payments || []).map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between rounded-lg px-3 py-2 text-xs"
                    style={{ backgroundColor: 'var(--bg-subtle)', border: '1px solid var(--border)' }}
                  >
                    <div>
                      <div className="font-semibold uppercase">{p.payment_mode} · {p.payment_type}</div>
                      <div className="tabular text-[11px]" style={{ color: 'var(--fg-muted)' }}>
                        {p.received_at.slice(0, 10)} {p.reference_no ? `· ${p.reference_no}` : ''}
                      </div>
                    </div>
                    <span className="tabular font-semibold" style={{ color: p.amount < 0 ? 'var(--danger)' : 'var(--success)' }}>
                      {formatMoney(p.amount, org.currency_symbol)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </aside>
      </div>

      {printRequest && (
        <PrintModal
          org={org}
          invoice={invoice}
          kind={printRequest.kind}
          jobItem={printRequest.item}
          onClose={() => setPrintRequest(null)}
        />
      )}
    </div>
  );
}
