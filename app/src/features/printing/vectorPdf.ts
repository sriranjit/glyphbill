import { jsPDF } from 'jspdf';
import { amountToWords } from '../../core/numberToWords';
import { DEFAULT_TAILORING_MEASUREMENTS } from '../../core/presets';
import type { Invoice, InvoiceItem, Organization } from '../../types/database';
import type { PrintDocKind } from './PrintModal';

function hexToRgb(hex: string): [number, number, number] {
  const clean = (hex || '#0f766e').replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const n = parseInt(full, 16);
  if (Number.isNaN(n)) return [15, 118, 110];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/**
 * Standard Helvetica in PDF lacks the ₹ glyph; format cleanly as "Rs." so vector PDFs
 * never show garbled characters while keeping exact Indian comma grouping.
 */
function pdfMoney(amount: number, currencySymbol: string): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const sign = safe < 0 ? '-' : '';
  const abs = Math.abs(safe);
  const sym = currencySymbol === '₹' ? 'Rs. ' : `${currencySymbol} `;
  const formatted = new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(abs);
  return `${sign}${sym}${formatted}`;
}

function safeFilename(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9._-]+/g, '_').replace(/^_+|_+$/g, '') || 'document';
}

async function loadImageDataUrl(src: string): Promise<{ dataUrl: string; format: 'PNG' | 'JPEG' } | null> {
  if (!src) return null;
  if (src.startsWith('data:image/png')) return { dataUrl: src, format: 'PNG' };
  if (src.startsWith('data:image/jpeg') || src.startsWith('data:image/jpg')) {
    return { dataUrl: src, format: 'JPEG' };
  }
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth || 128;
        canvas.height = img.naturalHeight || 128;
        const ctx = canvas.getContext('2d');
        if (!ctx) return resolve(null);
        ctx.drawImage(img, 0, 0);
        resolve({ dataUrl: canvas.toDataURL('image/png'), format: 'PNG' });
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

export async function exportVectorPdf(opts: {
  org: Organization;
  invoice: Invoice;
  kind: PrintDocKind;
  jobItem?: InvoiceItem;
  qrDataUrl?: string;
  upiId?: string;
}): Promise<string> {
  const { org, invoice, kind, jobItem, qrDataUrl, upiId } = opts;
  const brandRgb = hexToRgb(org.brand_color || '#0f766e');
  const activeUpi = upiId || org.upi_id;

  if (kind === 'thermal') {
    const items = invoice.items || [];
    const estHeight = Math.max(135, 92 + items.length * 13 + (qrDataUrl ? 44 : 0));
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: [80, estHeight] });
    let y = 8;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text(org.name.toUpperCase(), 40, y, { align: 'center' });
    y += 4.5;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    if (org.address) {
      const addrLines = doc.splitTextToSize(org.address, 68);
      doc.text(addrLines, 40, y, { align: 'center' });
      y += addrLines.length * 3.3;
    }
    if (org.phone) {
      doc.text(`Ph: ${org.phone}`, 40, y, { align: 'center' });
      y += 3.5;
    }
    if (org.gstin) {
      doc.text(`GSTIN: ${org.gstin}`, 40, y, { align: 'center' });
      y += 3.5;
    }

    const dashRule = () => {
      doc.setDrawColor(120, 120, 120);
      doc.setLineDashPattern([1, 1], 0);
      doc.line(5, y, 75, y);
      doc.setLineDashPattern([], 0);
      y += 4;
    };

    y += 1;
    dashRule();

    doc.setFontSize(8);
    doc.text(`Bill: ${invoice.invoice_no}`, 5, y);
    doc.text(invoice.invoice_date, 75, y, { align: 'right' });
    y += 4;
    doc.text(`Customer: ${invoice.customer_name_snapshot}`, 5, y);
    y += 3.8;
    if (invoice.customer_mobile_snapshot) {
      doc.text(`Mobile: ${invoice.customer_mobile_snapshot}`, 5, y);
      y += 3.8;
    }

    dashRule();

    items.forEach((it) => {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.2);
      doc.text(it.item_name.slice(0, 28), 5, y);
      doc.text(pdfMoney(it.line_total, org.currency_symbol), 75, y, { align: 'right' });
      y += 3.6;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7);
      const sub = `${it.item_order_no ? `#${it.item_order_no} · ` : ''}${it.quantity} x ${pdfMoney(it.unit_price, org.currency_symbol)}`;
      doc.text(sub, 5, y);
      y += 4.5;
    });

    dashRule();

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.text('TOTAL', 5, y);
    doc.text(pdfMoney(invoice.total_amount, org.currency_symbol), 75, y, { align: 'right' });
    y += 4.5;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.text('Paid', 5, y);
    doc.text(pdfMoney(invoice.paid_amount, org.currency_symbol), 75, y, { align: 'right' });
    y += 4;

    doc.setFont('helvetica', 'bold');
    doc.text('Balance Due', 5, y);
    doc.text(pdfMoney(invoice.balance_due, org.currency_symbol), 75, y, { align: 'right' });
    y += 5;

    if (qrDataUrl) {
      doc.addImage(qrDataUrl, 'PNG', 26, y, 28, 28);
      y += 31;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      if (activeUpi) {
        doc.text(`UPI: ${activeUpi}`, 40, y, { align: 'center' });
        y += 4;
      }
    }

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    const footerLines = doc.splitTextToSize(org.invoice_footer || 'Thank you!', 68);
    doc.text(footerLines, 40, y + 1, { align: 'center' });

    const filename = `${safeFilename(invoice.invoice_no)}_80mm.pdf`;
    doc.save(filename);
    return filename;
  }

  if (kind === 'job_slip' && jobItem) {
    const measDefs =
      org.measurement_catalog.length > 0 ? org.measurement_catalog : DEFAULT_TAILORING_MEASUREMENTS;
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a5' });
    const pageW = 148;
    const m = 12;
    let y = 14;

    doc.setDrawColor(24, 28, 40);
    doc.setLineWidth(0.7);
    doc.rect(8, 8, pageW - 16, 194, 'S');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(100, 110, 128);
    doc.text(`${org.name.toUpperCase()}  ·  WORKSHOP JOB SLIP`, m, y);
    y += 7;

    doc.setFontSize(18);
    doc.setTextColor(15, 23, 42);
    doc.text(jobItem.item_order_no || invoice.invoice_no, m, y);
    y += 6;

    doc.setFontSize(11);
    doc.text(`${jobItem.item_name}  x ${jobItem.quantity}`, m, y);

    if (qrDataUrl) {
      doc.addImage(qrDataUrl, 'PNG', pageW - m - 24, 12, 24, 24);
    }

    y = 40;
    doc.setDrawColor(200, 206, 218);
    doc.setLineWidth(0.3);
    doc.line(m, y, pageW - m, y);
    y += 6;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(80, 90, 108);
    doc.text('Customer:', m, y);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text(invoice.customer_name_snapshot, m + 18, y);

    doc.setFont('helvetica', 'normal');
    doc.setTextColor(80, 90, 108);
    doc.text('Due:', pageW - m - 34, y);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text(jobItem.due_date || invoice.due_date || '—', pageW - m, y, { align: 'right' });
    y += 6;

    if (jobItem.is_urgent) {
      doc.setFillColor(254, 226, 226);
      doc.roundedRect(m, y, pageW - m * 2, 7, 1.5, 1.5, 'F');
      doc.setTextColor(185, 28, 28);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.text('URGENT PRIORITY ORDER', pageW / 2, y + 4.8, { align: 'center' });
      y += 11;
    } else {
      y += 2;
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(71, 85, 105);
    doc.text('MEASUREMENTS', m, y);
    y += 4;

    const measEntries = Object.entries(jobItem.measurements || {}).filter(([, v]) => String(v || '').trim() !== '');
    const colW = (pageW - m * 2 - 6) / 3;
    measEntries.forEach(([k, v], idx) => {
      const col = idx % 3;
      const row = Math.floor(idx / 3);
      const x = m + col * (colW + 3);
      const ry = y + row * 9;
      const def = measDefs.find((d) => d.key === k);
      doc.setDrawColor(203, 213, 225);
      doc.roundedRect(x, ry, colW, 7.5, 1.2, 1.2, 'S');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(15, 23, 42);
      doc.text(`${def?.code || k}: ${v}`, x + 2.5, ry + 5);
    });
    y += Math.max(1, Math.ceil(measEntries.length / 3)) * 9 + 6;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(71, 85, 105);
    doc.text('REQUIRED WORK', m, y);
    y += 5;

    const activeAddons = Object.entries(jobItem.addons || {}).filter(([, a]) => a.needed);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(15, 23, 42);
    const addonText =
      activeAddons.length > 0
        ? activeAddons.map(([k, a]) => a.label || k).join('  ·  ')
        : 'Standard stitching';
    const addonLines = doc.splitTextToSize(addonText, pageW - m * 2);
    doc.text(addonLines, m, y);
    y += addonLines.length * 4.5 + 6;

    if (jobItem.style_notes) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(71, 85, 105);
      doc.text('STYLE INSTRUCTIONS', m, y);
      y += 5;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(15, 23, 42);
      const noteLines = doc.splitTextToSize(jobItem.style_notes, pageW - m * 2);
      doc.text(noteLines, m, y);
    }

    const filename = `${safeFilename(jobItem.item_order_no || invoice.invoice_no)}_JobSlip.pdf`;
    doc.save(filename);
    return filename;
  }

  // Default: Studio-Grade Vector A4 Invoice PDF
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageW = 210;
  const pageH = 297;
  const margin = 15;
  const contentW = pageW - margin * 2;
  let y = 14;

  // Top Accent Bar
  doc.setFillColor(...brandRgb);
  doc.rect(margin, y, contentW, 1.4, 'F');
  y += 7;

  // Business Logo + Name (Left)
  let logoOffset = 0;
  if (org.logo_url) {
    const loaded = await loadImageDataUrl(org.logo_url);
    if (loaded) {
      doc.addImage(loaded.dataUrl, loaded.format, margin, y - 1, 16, 16);
      logoOffset = 20;
    }
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.setTextColor(...brandRgb);
  doc.text(org.name, margin + logoOffset, y + 5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  if (org.tagline) doc.text(org.tagline, margin + logoOffset, y + 10);
  if (org.gstin) doc.text(`GSTIN: ${org.gstin}`, margin + logoOffset, y + 14.5);

  // Contact Details (Right)
  let rightY = y + 2;
  doc.setFontSize(8.2);
  doc.setTextColor(71, 85, 105);
  if (org.owner_name) {
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text(org.owner_name, pageW - margin, rightY, { align: 'right' });
    rightY += 4;
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(71, 85, 105);
  }
  if (org.address) {
    const lines = doc.splitTextToSize(org.address, 78);
    doc.text(lines, pageW - margin, rightY, { align: 'right' });
    rightY += lines.length * 3.8;
  }
  if (org.phone) {
    doc.text(`Phone: ${org.phone}`, pageW - margin, rightY, { align: 'right' });
    rightY += 3.8;
  }
  if (org.email) {
    doc.text(org.email, pageW - margin, rightY, { align: 'right' });
    rightY += 3.8;
  }
  if (activeUpi) {
    doc.setFont('helvetica', 'bold');
    doc.text(`UPI: ${activeUpi}`, pageW - margin, rightY, { align: 'right' });
    rightY += 3.8;
  }

  y = Math.max(y + 20, rightY + 4);

  // Metadata Band (Bill To + Invoice Meta)
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(margin, y, contentW, 22, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(148, 163, 184);
  doc.text('BILL TO', margin + 4, y + 5.5);

  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  doc.text(invoice.customer_name_snapshot, margin + 4, y + 11.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  if (invoice.customer_mobile_snapshot) {
    doc.text(invoice.customer_mobile_snapshot, margin + 4, y + 16.5);
  }

  const metaX = pageW - margin - 4;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  doc.text(invoice.invoice_no, metaX, y + 6.5, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(71, 85, 105);
  doc.text(`Bill Date: ${invoice.invoice_date}`, metaX, y + 11.8, { align: 'right' });
  if (invoice.due_date) {
    doc.text(`Due Date: ${invoice.due_date}`, metaX, y + 16.5, { align: 'right' });
  }

  y += 29;

  // Table Header
  const showGst = org.gst_config.enabled;
  const drawTableHeader = () => {
    doc.setFillColor(241, 245, 249);
    doc.rect(margin, y, contentW, 8, 'F');
    doc.setDrawColor(203, 213, 225);
    doc.line(margin, y + 8, margin + contentW, y + 8);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.8);
    doc.setTextColor(71, 85, 105);
    doc.text('ORDER #', margin + 3, y + 5.3);
    doc.text('PARTICULARS', margin + 27, y + 5.3);
    doc.text('QTY', showGst ? margin + 108 : margin + 122, y + 5.3, { align: 'right' });
    doc.text('RATE', showGst ? margin + 132 : margin + 148, y + 5.3, { align: 'right' });
    if (showGst) {
      doc.text('GST', margin + 153, y + 5.3, { align: 'right' });
    }
    doc.text('AMOUNT', margin + contentW - 3, y + 5.3, { align: 'right' });
    y += 10;
  };

  drawTableHeader();

  // Table Rows
  for (const item of invoice.items || []) {
    const addons = Object.entries(item.addons || {}).filter(([, a]) => a.needed && a.charge > 0);
    const addonLine =
      addons.length > 0
        ? addons.map(([k, a]) => `${a.label || k} ${pdfMoney(a.charge, org.currency_symbol)}`).join(', ')
        : '';
    const wrappedAddons = addonLine ? doc.splitTextToSize(`+ ${addonLine}`, showGst ? 70 : 84) : [];
    const rowH = Math.max(8, 6 + wrappedAddons.length * 3.5);

    if (y + rowH > pageH - 60) {
      doc.addPage();
      y = 18;
      drawTableHeader();
    }

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(100, 116, 139);
    doc.text(item.item_order_no || '—', margin + 3, y + 3.5);

    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text(item.item_name, margin + 27, y + 3.5);

    if (wrappedAddons.length > 0) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(100, 116, 139);
      doc.text(wrappedAddons, margin + 27, y + 7.2);
    }

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(15, 23, 42);
    doc.text(String(item.quantity), showGst ? margin + 108 : margin + 122, y + 3.5, { align: 'right' });
    doc.text(pdfMoney(item.unit_price, org.currency_symbol), showGst ? margin + 132 : margin + 148, y + 3.5, { align: 'right' });
    if (showGst) {
      doc.text(`${item.tax_rate}%`, margin + 153, y + 3.5, { align: 'right' });
    }
    doc.setFont('helvetica', 'bold');
    doc.text(pdfMoney(item.line_total, org.currency_symbol), margin + contentW - 3, y + 3.5, { align: 'right' });

    y += rowH + 1.5;
    doc.setDrawColor(226, 232, 240);
    doc.line(margin, y, margin + contentW, y);
    y += 2;
  }

  // Totals & UPI QR Footer Block
  if (y > pageH - 72) {
    doc.addPage();
    y = 20;
  }
  y += 6;
  const blockStartY = y;

  // Left: UPI QR + Amount in Words
  let leftX = margin;
  if (qrDataUrl) {
    const upiAmt = invoice.balance_due > 0 ? invoice.balance_due : invoice.total_amount;
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(margin, blockStartY, 34, 41, 2, 2, 'S');
    doc.addImage(qrDataUrl, 'PNG', margin + 2, blockStartY + 2, 30, 30);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(51, 65, 85);
    doc.text(`Scan · ${pdfMoney(upiAmt, org.currency_symbol)}`, margin + 17, blockStartY + 35.5, { align: 'center' });
    if (activeUpi) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.5);
      doc.setTextColor(100, 116, 139);
      doc.text(activeUpi.slice(0, 26), margin + 17, blockStartY + 39, { align: 'center' });
    }
    leftX = margin + 39;
  }

  const wordsMaxW = qrDataUrl ? 62 : 98;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text('AMOUNT IN WORDS', leftX, blockStartY + 4);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(15, 23, 42);
  const wordLines = doc.splitTextToSize(amountToWords(invoice.total_amount, org.currency_code), wordsMaxW);
  doc.text(wordLines, leftX, blockStartY + 9);

  if (org.invoice_footer) {
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    const footLines = doc.splitTextToSize(org.invoice_footer, wordsMaxW);
    doc.text(footLines, leftX, blockStartY + 14 + wordLines.length * 4);
  }

  // Right: Financial Totals
  const totX = pageW - margin - 68;
  const valX = pageW - margin;
  let ty = blockStartY + 4;

  const drawTotalRow = (label: string, val: string, bold = false) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setFontSize(8.8);
    doc.setTextColor(bold ? 15 : 71, bold ? 23 : 85, bold ? 42 : 105);
    doc.text(label, totX, ty);
    doc.setTextColor(15, 23, 42);
    doc.text(val, valX, ty, { align: 'right' });
    ty += 5.5;
  };

  drawTotalRow('Subtotal', pdfMoney(invoice.subtotal, org.currency_symbol));
  if (Number(invoice.discount_amount) > 0) {
    drawTotalRow('Discount', `-${pdfMoney(invoice.discount_amount, org.currency_symbol)}`);
  }
  if (Number(invoice.tax_amount) > 0) {
    drawTotalRow('CGST', pdfMoney(invoice.cgst_amount, org.currency_symbol));
    drawTotalRow('SGST', pdfMoney(invoice.sgst_amount, org.currency_symbol));
  }

  doc.setFillColor(...brandRgb);
  doc.roundedRect(totX - 2, ty - 4.2, 72, 8.5, 1.5, 1.5, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(255, 255, 255);
  doc.text('Grand Total', totX + 1, ty + 1.4);
  doc.text(pdfMoney(invoice.total_amount, org.currency_symbol), valX - 1.5, ty + 1.4, { align: 'right' });
  ty += 10.5;

  drawTotalRow('Paid', pdfMoney(invoice.paid_amount, org.currency_symbol));
  doc.setDrawColor(203, 213, 225);
  doc.line(totX, ty - 3.2, valX, ty - 3.2);
  drawTotalRow('Balance Due', pdfMoney(invoice.balance_due, org.currency_symbol), true);

  // Authorized Signatory
  const sigY = Math.max(ty + 18, blockStartY + 54);
  doc.setDrawColor(148, 163, 184);
  doc.line(pageW - margin - 52, sigY, pageW - margin, sigY);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text(`For ${org.name}`, pageW - margin - 26, sigY - 9, { align: 'center' });
  doc.text('Authorized Signatory', pageW - margin - 26, sigY + 4.5, { align: 'center' });

  const filename = `${safeFilename(invoice.invoice_no)}_${safeFilename(invoice.customer_name_snapshot)}.pdf`;
  doc.save(filename);
  return filename;
}
