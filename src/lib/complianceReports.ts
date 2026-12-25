import type { Invoice, KOT } from '../types';
import type { ImmutableAuditEntry } from './auditTrail';

function csvCell(val: unknown): string {
  const s = String(val ?? '').replace(/\r?\n/g, ' ');
  return `"${s.replace(/"/g, '""')}"`;
}

function downloadCsvFile(filename: string, headers: string[], rows: unknown[][]): void {
  const lines = [
    headers.map(csvCell).join(','),
    ...rows.map((r) => r.map(csvCell).join(',')),
  ];
  const blob = new Blob(['\ufeff' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function getComplianceStatus(inv: Invoice): 'PAID' | 'VOID' | 'REFUND' {
  if (inv.status === 'cancelled') return 'VOID';
  if (inv.invoiceType === 'credit_note' || inv.netPayable < 0) return 'REFUND';
  return 'PAID';
}

function getPaymentBreakdown(inv: Invoice) {
  const total = Math.abs(inv.netPayable || 0);
  let cash = 0;
  let upi = 0;
  let card = 0;
  let zomato = 0;
  let swiggy = 0;
  let other = 0;

  if (inv.paymentMode === 'cash') cash = total;
  else if (inv.paymentMode === 'upi') upi = total;
  else if (inv.paymentMode === 'card') card = total;
  else if (inv.paymentMode === 'zomato') zomato = total;
  else if (inv.paymentMode === 'swiggy') swiggy = total;
  else if (inv.paymentMode === 'split') {
    cash = Number(inv.cashAmount || 0);
    upi = Number(inv.upiAmount || 0);
    const rem = Math.max(0, total - cash - upi);
    other = Number(rem.toFixed(2));
  } else {
    other = total;
  }

  return { cash, upi, card, zomato, swiggy, other };
}

/**
 * Section 142(1) Notice-Ready Daily Bill-by-Bill Export (CSV).
 * Single unified ledger: includes every PAID, VOID, and REFUND bill.
 */
export function exportSection142BillByBillCsv(invoices: Invoice[], label = 'All'): number {
  const headers = [
    'Date',
    'Time',
    'POS Bill No.',
    'Invoice Status',
    'Taxable Value',
    'GST Amount',
    'Total Value',
    'Cash',
    'UPI',
    'Card',
    'Zomato',
    'Swiggy',
    'Other / Khata',
    'Waiter Name/Code',
    'Table No./Code',
    'Order Type',
    'Reprint Count',
  ];

  const sorted = [...invoices].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const rows = sorted.map((inv) => {
    const status = getComplianceStatus(inv);
    const gst = Number(inv.totalGst || 0);
    const total = Number(inv.netPayable || 0);
    const taxable = Number((total - gst).toFixed(2));
    const pm = getPaymentBreakdown(inv);

    return [
      inv.date,
      inv.time || '',
      inv.invoiceNumber,
      status,
      taxable.toFixed(2),
      gst.toFixed(2),
      total.toFixed(2),
      pm.cash.toFixed(2),
      pm.upi.toFixed(2),
      pm.card.toFixed(2),
      pm.zomato.toFixed(2),
      pm.swiggy.toFixed(2),
      pm.other.toFixed(2),
      inv.waiterName || inv.createdBy || 'Counter',
      inv.tableName || (inv.orderType === 'dine_in' ? 'Table' : inv.orderType || 'Counter'),
      inv.orderType || 'takeaway',
      inv.reprintCount || 0,
    ];
  });

  const stamp = new Date().toISOString().slice(0, 10);
  downloadCsvFile(`WebRajya-Section142-BillByBill-${label}-${stamp}.csv`, headers, rows);
  return rows.length;
}

/**
 * Cancelled & Modified Bills + KOTs Report (CSV).
 */
export function exportCancelledAndModifiedReportCsv(
  invoices: Invoice[],
  kots: KOT[],
  auditLogs: ImmutableAuditEntry[]
): number {
  const headers = [
    'Event Type',
    'Document No.',
    'Timestamp (IST)',
    'Original Amount',
    'Final Amount',
    'Staff Name',
    'Approved By',
    'Reason Code',
    'Reason Note',
  ];

  const rows: unknown[][] = [];

  for (const inv of invoices) {
    if (inv.status === 'cancelled') {
      rows.push([
        'VOID_BILL',
        inv.invoiceNumber,
        inv.voidedAt || inv.createdAt,
        inv.netPayable.toFixed(2),
        '0.00',
        inv.createdBy || 'Counter',
        inv.voidApprovedBy || 'Admin',
        inv.voidReasonCode || 'other',
        inv.voidReasonNote || inv.notes || 'Voided',
      ]);
    } else if (inv.invoiceType === 'credit_note') {
      rows.push([
        'CREDIT_NOTE_REFUND',
        `${inv.invoiceNumber} (Orig: ${inv.originalInvoiceNumber || '-'})`,
        inv.createdAt,
        Math.abs(inv.netPayable).toFixed(2),
        inv.netPayable.toFixed(2),
        inv.createdBy || 'Counter',
        inv.createdBy || 'Admin',
        'credit_note',
        inv.returnReason || 'Credit Note Issued',
      ]);
    }
  }

  for (const kot of kots) {
    if (kot.status === 'cancelled') {
      const totalQty = kot.items.reduce((s, it) => s + Number(it.qty || 0), 0);
      rows.push([
        'CANCELLED_KOT',
        kot.kotNumber,
        kot.updatedAt || kot.createdAt,
        `${totalQty} qty`,
        '0.00',
        kot.waiterName || 'Waiter',
        'Manager/Admin',
        'kot_cancelled',
        kot.notes || `Table ${kot.tableName || '-'} KOT cancelled`,
      ]);
    }
  }

  for (const log of auditLogs) {
    if (log.isLeakageAlert && log.action !== 'INVOICE_VOIDED') {
      rows.push([
        log.action,
        log.invoiceNumber || log.recordId,
        log.timestampIst || log.createdAt,
        '-',
        '-',
        log.userName,
        log.approvedBy || '-',
        log.reasonCode || '-',
        log.summary || log.reasonNote || '-',
      ]);
    }
  }

  const stamp = new Date().toISOString().slice(0, 10);
  downloadCsvFile(`WebRajya-Cancelled-Modified-Report-${stamp}.csv`, headers, rows);
  return rows.length;
}

export interface GstAggregatorSummary {
  totalBills: number;
  voidBills: number;
  refundBills: number;
  grossSales: number;
  taxableValue: number;
  cgstTotal: number;
  sgstTotal: number;
  igstTotal: number;
  totalGst: number;
  cashTotal: number;
  upiTotal: number;
  cardTotal: number;
  zomatoTotal: number;
  swiggyTotal: number;
  otherTotal: number;
}

export function computeGstAndAggregatorSummary(invoices: Invoice[]): GstAggregatorSummary {
  const summary: GstAggregatorSummary = {
    totalBills: 0,
    voidBills: 0,
    refundBills: 0,
    grossSales: 0,
    taxableValue: 0,
    cgstTotal: 0,
    sgstTotal: 0,
    igstTotal: 0,
    totalGst: 0,
    cashTotal: 0,
    upiTotal: 0,
    cardTotal: 0,
    zomatoTotal: 0,
    swiggyTotal: 0,
    otherTotal: 0,
  };

  for (const inv of invoices) {
    if (inv.status === 'cancelled') {
      summary.voidBills++;
      continue;
    }
    if (inv.invoiceType === 'credit_note' || inv.netPayable < 0) {
      summary.refundBills++;
    } else {
      summary.totalBills++;
    }

    const total = Number(inv.netPayable || 0);
    const gst = Number(inv.totalGst || 0);
    summary.grossSales += total;
    summary.totalGst += gst;
    summary.cgstTotal += Number(inv.cgstTotal || 0);
    summary.sgstTotal += Number(inv.sgstTotal || 0);
    summary.igstTotal += Number(inv.igstTotal || 0);
    summary.taxableValue += total - gst;

    if (total > 0) {
      const pm = getPaymentBreakdown(inv);
      summary.cashTotal += pm.cash;
      summary.upiTotal += pm.upi;
      summary.cardTotal += pm.card;
      summary.zomatoTotal += pm.zomato;
      summary.swiggyTotal += pm.swiggy;
      summary.otherTotal += pm.other;
    }
  }

  return summary;
}
