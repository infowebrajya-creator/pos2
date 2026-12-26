import React, { useState, useEffect, useMemo } from 'react';
import { 
  Receipt, Search, Printer, Eye, XCircle, Download, RefreshCw, Trash2, Share2, FileCheck, RotateCcw,
  ChevronLeft, ChevronRight
} from 'lucide-react';
import { useSalesStore } from '../../store/useSalesStore';
import { useProductStore } from '../../store/useProductStore';
import { useSettingsStore } from '../../store/useSettingsStore';
import { useBillingStore } from '../../store/useBillingStore';
import { useAuthStore } from '../../store/useAuthStore';
import { Modal } from '../common/Modal';
import { Badge } from '../common/Badge';
import { PinUnlockModal } from '../common/PinUnlockModal';
import { Invoice, PaymentMode, InvoiceType, InvoiceStatus } from '../../types';
import { formatCurrency, formatDate } from '../../utils/formatters';
import { triggerA5Print, buildDaySummaryFromInvoices, triggerDaySummaryPrint } from '../../lib/print';
import { dispatchWhatsAppReceipt } from '../../lib/whatsappDispatcher';
import { db } from '../../lib/db';
import { 
  exportProductsCSV, exportInvoiceHeadersCSV, exportInvoiceItemsCSV, 
  exportPaymentsCSV, exportStockMovementsCSV 
} from '../../lib/exportProcessor';
import { ShareReportsModal } from '../caReports/ShareReportsModal';
import { A5PrintPreviewModal } from '../billing/A5PrintPreviewModal';
import { CreditNoteModal } from './CreditNoteModal';

interface SalesSectionProps {
  onToast: (type: 'success' | 'error' | 'info', title: string, desc?: string) => void;
  onNavigateToBilling?: () => void;
  onOpenCashRegister?: () => void;
}

export const SalesSection: React.FC<SalesSectionProps> = ({ onToast, onNavigateToBilling, onOpenCashRegister }) => {
  const { loadInvoiceIntoActiveBill } = useBillingStore();
  const currentUser = useAuthStore((s) => s.user);
  const canViewProfit =
    currentUser?.role === 'admin' ||
    currentUser?.role === 'manager' ||
    Boolean(currentUser?.permissions?.canExportData);
  const { 
    invoices, isLoading, searchQuery, paymentFilter, dateRange, 
    setSearchQuery, setPaymentFilter, setDateRange, loadInvoices, cancelInvoice,
    recordInvoiceReprint, syncInvoicesWithSupabase, clearAllSalesData
  } = useSalesStore();

  const { products, loadProducts } = useProductStore();
  const { shopProfile, printSettings, billingSettings } = useSettingsStore();

  // Additional Filter State
  const [billTypeFilter, setBillTypeFilter] = useState<InvoiceType | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<InvoiceStatus | 'all'>('all');
  const [isSyncing, setIsSyncing] = useState(false);

  // Modals state
  const [selectedInvoice, setSelectedInvoice] = useState<Invoice | null>(null);
  const [isDetailModalOpen, setIsDetailModalOpen] = useState(false);
  const [isReversalModalOpen, setIsReversalModalOpen] = useState(false);
  const [reversalReasonCode, setReversalReasonCode] = useState<'customer_cancelled' | 'wrong_entry' | 'test_bill' | 'duplicate' | 'other'>('customer_cancelled');
  const [reversalReason, setReversalReason] = useState('');
  const [isSubmittingReversal, setIsSubmittingReversal] = useState(false);
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);
  const [isShareReportsModalOpen, setIsShareReportsModalOpen] = useState(false);
  const [isCreditNoteModalOpen, setIsCreditNoteModalOpen] = useState(false);
  const [pendingReversalInvoice, setPendingReversalInvoice] = useState<Invoice | null>(null);
  const [creditNoteTargetInvoice, setCreditNoteTargetInvoice] = useState<Invoice | null>(null);
  const [isPreviewModalOpen, setIsPreviewModalOpen] = useState(false);
  const [previewInvoice, setPreviewInvoice] = useState<Invoice | null>(null);

  const handleSyncSupabase = async () => {
    setIsSyncing(true);
    try {
      const res = await syncInvoicesWithSupabase();
      await loadInvoices(false, true);
      if (res.success) {
        onToast('success', 'Cloud Synced', res.message);
      } else {
        onToast('info', 'Supabase Notice', res.message);
      }
    } catch (e: any) {
      onToast('error', 'Sync Failed', e?.message || 'Failed to sync with Supabase.');
    } finally {
      setIsSyncing(false);
    }
  };

  const handleClearOldSalesData = async () => {
    if (!window.confirm('Are you sure you want to remove all old/test sales bills? This will reset sales history to match your clean Supabase database.')) {
      return;
    }
    try {
      await clearAllSalesData(true);
      onToast('success', 'Sales Data Reset', 'All old/test sales bills have been removed.');
    } catch (e: any) {
      onToast('error', 'Reset Failed', e?.message || 'Failed to reset sales data.');
    }
  };

  useEffect(() => {
    if (invoices.length === 0) {
      loadInvoices();
    }
    if (products.length === 0) {
      loadProducts();
    }
  }, []);

  const todayStr = new Date().toLocaleDateString('en-CA');
  const isDateToday = (d: string) => d === todayStr;

  // Filter Invoices (Memoized)
  const filteredInvoices = useMemo(() => {
    return invoices.filter(inv => {
      // Search query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchNum = inv.invoiceNumber.toLowerCase().includes(q);
        const matchCust = inv.customerName.toLowerCase().includes(q);
        const matchMobile = inv.customerMobile?.includes(q);
        const matchNotes = inv.notes?.toLowerCase().includes(q);
        const matchBilledBy = inv.createdBy?.toLowerCase().includes(q);
        if (!matchNum && !matchCust && !matchMobile && !matchNotes && !matchBilledBy) return false;
      }

      // Payment Filter
      if (paymentFilter !== 'all' && inv.paymentMode !== paymentFilter) return false;

      // Bill Type Filter
      if (billTypeFilter !== 'all' && inv.invoiceType !== billTypeFilter) return false;

      // Status Filter
      if (statusFilter !== 'all' && inv.status !== statusFilter) return false;

      // Date Range Filter
      if (dateRange !== 'all') {
        const invDate = new Date(inv.date);
        const now = new Date();
        now.setHours(0, 0, 0, 0);

        if (dateRange === 'today') {
          if (!isDateToday(inv.date)) return false;
        } else if (dateRange === 'yesterday') {
          const yest = new Date(now);
          yest.setDate(now.getDate() - 1);
          const yestStr = yest.toLocaleDateString('en-CA');
          if (inv.date !== yestStr) return false;
        } else if (dateRange === 'week') {
          const weekAgo = new Date(now);
          weekAgo.setDate(now.getDate() - 7);
          if (invDate < weekAgo) return false;
        } else if (dateRange === 'month') {
          const monthAgo = new Date(now);
          monthAgo.setDate(now.getDate() - 30);
          if (invDate < monthAgo) return false;
        }
      }

      return true;
    });
  }, [invoices, searchQuery, paymentFilter, billTypeFilter, statusFilter, dateRange, todayStr]);

  // Scalable Client-side Pagination for ultra-fast rendering on mobile & desktop
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, paymentFilter, billTypeFilter, statusFilter, dateRange]);

  const totalPages = Math.max(1, Math.ceil(filteredInvoices.length / pageSize));
  const paginatedInvoices = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredInvoices.slice(start, start + pageSize);
  }, [filteredInvoices, currentPage, pageSize]);

  // Compute Operational Dashboard Stats based on active selection (Memoized)
  const stats = useMemo(() => {
    const activeStatsInvoices = dateRange === 'today'
      ? invoices.filter(i => isDateToday(i.date))
      : filteredInvoices;

    const todayCompleted = activeStatsInvoices.filter(i => i.status === 'completed' && i.invoiceType !== 'quotation');
    const todayCompletedSalesAmt = todayCompleted.reduce((sum, i) => sum + i.netPayable, 0);

    const todayCashAmt = todayCompleted.reduce((sum, i) => {
      if (i.paymentMode === 'cash') return sum + i.paidAmount;
      if (i.paymentMode === 'split') return sum + Number(i.cashAmount || 0);
      return sum;
    }, 0);

    const todayUpiAmt = todayCompleted.reduce((sum, i) => {
      if (i.paymentMode === 'upi') return sum + i.paidAmount;
      if (i.paymentMode === 'split') return sum + Number(i.upiAmount || 0);
      return sum;
    }, 0);

    const todayCompletedCount = todayCompleted.length;

    const todayCancelled = activeStatsInvoices.filter(i => i.status === 'cancelled');
    const todayCancelledCount = todayCancelled.length;
    const todayCancelledAmt = todayCancelled.reduce((sum, i) => sum + i.netPayable, 0);

    const quotationInvoices = activeStatsInvoices.filter(i => i.invoiceType === 'quotation');
    const quotationCount = quotationInvoices.length;
    const quotationAmt = quotationInvoices.reduce((sum, i) => sum + i.netPayable, 0);

    const costMap = new Map(products.map((p) => [p.id, Number(p.purchaseRate || 0)]));
    let totalCost = 0;
    for (const inv of todayCompleted) {
      for (const it of inv.items || []) {
        const unitCost = costMap.get(it.productId) || 0;
        totalCost += (Number(it.qty || 0) + Number(it.freeQty || 0)) * unitCost;
      }
    }
    const grossProfit = todayCompletedSalesAmt - totalCost;
    const grossMarginPct = todayCompletedSalesAmt > 0 ? (grossProfit / todayCompletedSalesAmt) * 100 : 0;

    return {
      todayCompleted,
      todayCompletedSalesAmt,
      todayCashAmt,
      todayUpiAmt,
      todayCompletedCount,
      todayCancelled,
      todayCancelledCount,
      todayCancelledAmt,
      quotationCount,
      quotationAmt,
      totalCost,
      grossProfit,
      grossMarginPct
    };
  }, [invoices, filteredInvoices, dateRange, todayStr, products]);

  const {
    todayCompleted,
    todayCompletedSalesAmt,
    todayCashAmt,
    todayUpiAmt,
    todayCompletedCount,
    todayCancelled,
    todayCancelledCount,
    todayCancelledAmt,
    quotationCount,
    quotationAmt,
    grossProfit,
    grossMarginPct
  } = stats;

  const handleConvertToBill = (inv: Invoice) => {
    loadInvoiceIntoActiveBill(inv);
    onToast('success', 'Quotation Converted', `Quotation #${inv.invoiceNumber} loaded into active invoice.`);
    if (onNavigateToBilling) {
      onNavigateToBilling();
    }
  };

  const handleReprintA5 = async (inv: Invoice) => {
    const isAdminOrMgr = currentUser?.role === 'admin' || currentUser?.role === 'manager';
    if (!isAdminOrMgr && (inv.reprintCount || 0) >= 2) {
      onToast('error', 'Reprint Restricted', 'More than 2 reprints require Manager/Admin authorization.');
      return;
    }
    const count = await recordInvoiceReprint(inv.id, currentUser?.name);
    if (count >= 2) {
      onToast('info', 'Reprint Logged (Owner Alert)', `Invoice #${inv.invoiceNumber} reprinted (${count}x) and recorded in immutable audit trail.`);
    }
    setPreviewInvoice(inv);
    setIsPreviewModalOpen(true);
  };

  const handleOpenCreditNote = (inv: Invoice) => {
    setCreditNoteTargetInvoice(inv);
    setIsCreditNoteModalOpen(true);
  };

  const handleCreditNoteSuccess = (cn: Invoice) => {
    setIsDetailModalOpen(false);
    setPreviewInvoice(cn);
    setIsPreviewModalOpen(true);
  };

  const handleOpenReversal = (inv: Invoice) => {
    const canCancel = currentUser?.role === 'admin' || Boolean(currentUser?.permissions?.canCancelInvoice);
    const hasAdminPin = Boolean(billingSettings?.adminPinHash);

    if (!canCancel && !hasAdminPin) {
      onToast('error', 'Permission Denied', 'Only Admin or authorized staff can cancel/reverse invoices.');
      return;
    }

    if (currentUser?.role !== 'admin' && hasAdminPin) {
      setPendingReversalInvoice(inv);
      return;
    }

    setSelectedInvoice(inv);
    setReversalReasonCode('customer_cancelled');
    setReversalReason('');
    setIsReversalModalOpen(true);
  };

  const handleConfirmReversal = async () => {
    if (!selectedInvoice) return;
    if (reversalReason.trim().length < 5) {
      onToast('error', 'Detailed Note Required', 'Please enter at least 5 characters explaining the cancellation.');
      return;
    }

    setIsSubmittingReversal(true);
    try {
      await cancelInvoice(selectedInvoice.id, true, reversalReason.trim(), {
        reasonCode: reversalReasonCode,
        approvedBy: currentUser?.name || 'Admin',
      });
      onToast('success', 'Invoice Voided & Logged', `Invoice #${selectedInvoice.invoiceNumber} marked VOID. Stock restored & immutable audit log saved.`);
      setIsReversalModalOpen(false);
      setIsDetailModalOpen(false);
    } catch (err: any) {
      onToast('error', 'Reversal Failed', err.message || 'Error executing invoice reversal.');
    } finally {
      setIsSubmittingReversal(false);
    }
  };

  const handleShareWhatsApp = async (inv: Invoice) => {
    await dispatchWhatsAppReceipt({
      invoice: inv,
      shop: shopProfile,
      settings: billingSettings,
      printSettings,
      onToast
    });
  };

  const handleExportStockMovements = async () => {
    const movements = await db.stockMovements.orderBy('createdAt').reverse().toArray();
    exportStockMovementsCSV(movements);
    onToast('success', 'Export Complete', `Exported ${movements.length} stock movement records.`);
  };

  const datePresets: { id: 'today' | 'yesterday' | 'week' | 'month' | 'all'; label: string }[] = [
    { id: 'today', label: 'Today' },
    { id: 'yesterday', label: 'Yesterday' },
    { id: 'week', label: 'Last 7 Days' },
    { id: 'month', label: 'This Month' },
    { id: 'all', label: 'All Dates' }
  ];

  return (
    <div className="flex flex-col h-auto md:h-[calc(100vh-4.5rem)] gap-3 font-sans bg-[#F2F2F7] md:bg-[#F7F4EE] p-0 md:p-3 rounded-2xl text-[#111827] md:text-[#1F1B16] pb-6 md:pb-3">
      {/* Mobile Page 5 Sales View (< md) */}
      <div className="md:hidden space-y-3.5 pb-24">
        <div>
          <h2 className="text-[32px] font-bold tracking-tight text-[#1C1C1E] leading-tight">Sales</h2>
          <p className="text-[13px] text-[#5C5C61] mt-0.5">
            Today, {new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'long' })}
          </p>
        </div>

        {/* Hero Collected Card */}
        <div className="bg-white rounded-3xl p-4 border border-[#E5E3DC] shadow-2xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[13px] text-[#5C5C61] font-medium">
              {dateRange === 'today' ? 'Collected Today' : dateRange === 'week' ? 'Collected This Week' : dateRange === 'month' ? 'Collected This Month' : 'Total Collected'}
            </span>
            <span className="px-2.5 py-0.5 rounded-full bg-[#E4EDE8] text-[#012D1D] text-[11px] font-semibold tabular-nums">
              {todayCompletedCount} bills
            </span>
          </div>
          <div className="text-[34px] font-bold tracking-tight text-[#012D1D] tabular-nums leading-tight mt-0.5">
            {formatCurrency(todayCompletedSalesAmt, false)}
          </div>
          <div className="grid grid-cols-2 gap-2 pt-3 mt-3 border-t border-[#E5E3DC]/70 text-[12px]">
            <div>
              <div className="text-[#5C5C61]">UPI</div>
              <div className="font-bold text-[#1C1C1E] tabular-nums">₹{todayUpiAmt.toFixed(0)}</div>
            </div>
            <div>
              <div className="text-[#5C5C61]">Cash</div>
              <div className="font-bold text-[#1C1C1E] tabular-nums">₹{todayCashAmt.toFixed(0)}</div>
            </div>
          </div>
        </div>

        {/* Segmented Period Pill */}
        <div className="grid grid-cols-3 bg-[#EAE8E1] p-1 rounded-full gap-1">
          {([
            { id: 'today' as const, label: 'Today' },
            { id: 'week' as const, label: 'Week' },
            { id: 'month' as const, label: 'Month' },
          ]).map((dp) => (
            <button
              key={dp.id}
              type="button"
              onClick={() => setDateRange(dp.id)}
              className={`min-h-[38px] rounded-full text-[13px] font-medium transition-all cursor-pointer ${
                dateRange === dp.id
                  ? 'bg-white text-[#111827] font-semibold shadow-2xs'
                  : 'text-[#6B7280]'
              }`}
            >
              {dp.label}
            </button>
          ))}
        </div>

        {/* Grouped Bill List */}
        <div className="bg-white rounded-2xl border border-slate-200/80 divide-y divide-slate-100 overflow-hidden shadow-2xs">
          {filteredInvoices.length === 0 ? (
            <div className="p-8 text-center text-[13px] text-[#6B7280]">No bills for this period.</div>
          ) : (
            filteredInvoices.slice(0, 20).map((inv) => {
              const isCancelled = inv.status === 'cancelled';
              const payLabel = inv.paymentMode === 'upi' ? 'UPI' : inv.paymentMode === 'cash' ? 'Cash' : inv.paymentMode === 'card' ? 'Card' : inv.paymentMode === 'split' ? 'Split' : 'Khata';
              const timeStr = new Date(inv.createdAt).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
              const titleText = inv.customerName && inv.customerName !== 'Cash Customer'
                ? `#${inv.invoiceNumber}, ${inv.customerName}`
                : `#${inv.invoiceNumber}, ${inv.tableName ? `Table ${inv.tableName}` : inv.orderType === 'delivery' ? 'Delivery' : 'Takeaway'}`;

              return (
                <button
                  key={inv.id}
                  type="button"
                  onClick={() => {
                    setSelectedInvoice(inv);
                    setIsDetailModalOpen(true);
                  }}
                  className="w-full min-h-[58px] px-4 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-slate-50 active:bg-slate-100 transition-colors cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="text-[15px] font-semibold text-[#111827] truncate">{titleText}</div>
                    <div className="text-[12px] text-[#6B7280] mt-0.5 tabular-nums">
                      {isCancelled ? timeStr : `${payLabel} · ${timeStr}`}
                    </div>
                  </div>
                  <div className={`text-[15px] font-semibold tabular-nums shrink-0 ${isCancelled ? 'text-[#DC2626]' : 'text-[#111827]'}`}>
                    {isCancelled ? 'Cancelled' : formatCurrency(inv.netPayable, false)}
                  </div>
                </button>
              );
            })
          )}
        </div>

        {onOpenCashRegister && (
          <button
            type="button"
            onClick={onOpenCashRegister}
            className="w-full min-h-[50px] rounded-full bg-white border border-slate-200/90 text-[#0066FF] text-[15px] font-semibold flex items-center justify-center shadow-2xs cursor-pointer"
          >
            Close cash register
          </button>
        )}
      </div>

      {/* Top Reporting Dashboard Stats (Desktop >= md) */}
      <div className={`hidden md:grid sm:grid-cols-3 ${canViewProfit ? 'lg:grid-cols-6' : 'lg:grid-cols-5'} gap-3 shrink-0`}>
        <div className="min-w-[150px] flex-1 p-3.5 bg-[#FDFBF7] border border-[#1F1B16]/10 rounded-xl shrink-0 flex flex-col justify-between shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
          <div className="text-[12px] text-[#7B7266]">
            {dateRange === 'today' ? "Today's sales" : dateRange === 'all' ? 'Total sales' : 'Period sales'}
          </div>
          <div className="text-xl font-semibold text-[#1F1B16] font-mono tabular-nums mt-1 truncate" title={formatCurrency(todayCompletedSalesAmt, true)}>
            {formatCurrency(todayCompletedSalesAmt, false)}
          </div>
          <div className="text-[11px] text-[#7B7266] mt-0.5 tabular-nums">{todayCompletedCount} bills</div>
        </div>

        {canViewProfit && (
          <div className="min-w-[150px] flex-1 p-3.5 bg-[#FDFBF7] border border-[#1F1B16]/10 rounded-xl shrink-0 flex flex-col justify-between shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
            <div className="text-[12px] text-[#7B7266]">Gross profit</div>
            <div
              className={`text-xl font-semibold font-mono tabular-nums mt-1 truncate ${
                grossProfit >= 0 ? 'text-[#1F1B16]' : 'text-[#DC2626]'
              }`}
              title={formatCurrency(grossProfit, true)}
            >
              {formatCurrency(grossProfit, false)}
            </div>
            <div className="text-[11px] text-[#16A34A] mt-0.5 tabular-nums">
              {grossMarginPct.toFixed(1)}% margin
            </div>
          </div>
        )}

        <div className="min-w-[140px] flex-1 p-3.5 bg-[#FDFBF7] border border-[#1F1B16]/10 rounded-xl shrink-0 flex flex-col justify-between shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
          <div className="text-[12px] text-[#7B7266]">Cash</div>
          <div className="text-xl font-semibold text-[#1F1B16] font-mono tabular-nums mt-1 truncate" title={formatCurrency(todayCashAmt, true)}>
            {formatCurrency(todayCashAmt, false)}
          </div>
          <div className="text-[11px] text-[#7B7266] mt-0.5">Cash tender</div>
        </div>

        <div className="min-w-[140px] flex-1 p-3.5 bg-[#FDFBF7] border border-[#1F1B16]/10 rounded-xl shrink-0 flex flex-col justify-between shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
          <div className="text-[12px] text-[#7B7266]">UPI</div>
          <div className="text-xl font-semibold text-[#1F1B16] font-mono tabular-nums mt-1 truncate" title={formatCurrency(todayUpiAmt, true)}>
            {formatCurrency(todayUpiAmt, false)}
          </div>
          <div className="text-[11px] text-[#7B7266] mt-0.5">Online / QR</div>
        </div>

        <div className="min-w-[120px] flex-1 p-3.5 bg-[#FDFBF7] border border-[#1F1B16]/10 rounded-xl shrink-0 flex flex-col justify-between shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
          <div className="text-[12px] text-[#7B7266]">Completed</div>
          <div className="text-xl font-semibold text-[#1F1B16] font-mono tabular-nums mt-1">
            {todayCompletedCount}
          </div>
          <div className="text-[11px] text-[#7B7266] mt-0.5">Orders</div>
        </div>

        <div className="min-w-[140px] flex-1 p-3.5 bg-[#FDFBF7] border border-[#1F1B16]/10 rounded-xl shrink-0 flex flex-col justify-between shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
          <div className="text-[12px] text-[#7B7266]">Cancelled</div>
          <div className="text-xl font-semibold text-[#DC2626] font-mono tabular-nums mt-1 truncate" title={formatCurrency(todayCancelledAmt, true)}>
            {formatCurrency(todayCancelledAmt, false)}
          </div>
          <div className="text-[11px] text-[#7B7266] mt-0.5 tabular-nums">{todayCancelledCount} bills</div>
        </div>
      </div>

      {/* Main Container (Desktop >= md) */}
      <div className="hidden md:flex flex-1 bg-[#FDFBF7] border border-[#1F1B16]/10 rounded-xl p-4 flex-col min-h-0 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-3">
        {/* Filters Bar & Quick Date Chips */}
        <div className="space-y-2.5 pb-3 border-b border-[#1F1B16]/8">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2">
            {/* Search Input */}
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[#7B7266] absolute left-3 top-2.5" strokeWidth={1.5} />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search invoices"
                className="w-full h-9 pl-9 pr-3 bg-[#F7F4EE] border border-[#1F1B16]/10 rounded-lg text-[13px] text-[#1F1B16] placeholder-[#7B7266] focus:outline-none focus:border-[#1F1B16]/30 focus:bg-[#FDFBF7] transition-colors"
              />
            </div>

            {/* Quick Actions */}
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  const summary = buildDaySummaryFromInvoices(invoices, currentUser?.name || currentUser?.email);
                  void triggerDaySummaryPrint(summary, shopProfile, printSettings);
                  onToast('success', 'Day Summary Sent', `${summary.totalBills} bills • Net ₹${summary.netSales.toFixed(0)}`);
                }}
                className="h-9 px-3 bg-[#B45309] hover:bg-[#92400E] text-white rounded-lg text-[13px] font-medium flex items-center gap-1.5 cursor-pointer transition-colors"
                title="Print End-of-Day thermal summary (Cash, UPI, Card, Khata, GST, Packing, Tokens)"
              >
                <Printer className="w-4 h-4" strokeWidth={1.5} />
                <span>Print Day Summary</span>
              </button>

              <button
                onClick={() => setIsExportModalOpen(true)}
                className="h-9 px-3 bg-[#F7F4EE] hover:bg-[#EFE9DF] border border-[#1F1B16]/10 text-[#1F1B16] rounded-lg text-[13px] font-medium flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <Download className="w-4 h-4 text-[#5E554A]" strokeWidth={1.5} />
                <span>Export CSV</span>
              </button>

              <button
                onClick={() => setIsShareReportsModalOpen(true)}
                className="h-9 px-3.5 bg-[#1F1B16] hover:bg-[#332D26] text-[#F7F4EE] rounded-lg text-[13px] font-medium flex items-center gap-1.5 cursor-pointer transition-colors"
                title="Prepare and share Excel and PDF reports"
              >
                <Share2 className="w-4 h-4" strokeWidth={1.5} />
                <span>Share with CA</span>
              </button>
            </div>
          </div>

          {/* Quick Date & Payment Presets */}
          <div className="flex items-center gap-1.5 overflow-x-auto touch-scroll pb-0.5 no-scrollbar">
            {datePresets.map((dp) => {
              const isSelected = dateRange === dp.id;
              return (
                <button
                  key={dp.id}
                  type="button"
                  onClick={() => setDateRange(dp.id)}
                  className={`px-3 py-1 rounded-lg text-[12px] font-medium whitespace-nowrap transition-colors shrink-0 cursor-pointer border ${
                    isSelected
                      ? 'bg-[#1F1B16] text-[#F7F4EE] border-[#1F1B16]'
                      : 'bg-[#F7F4EE] text-[#5E554A] border-[#1F1B16]/10 hover:text-[#1F1B16]'
                  }`}
                >
                  {dp.label}
                </button>
              );
            })}

            <div className="h-4 w-px bg-[#1F1B16]/12 mx-1 shrink-0" />

            {(['all', 'cash', 'upi', 'credit'] as const).map((pm) => {
              const isSelected = paymentFilter === pm;
              const label = pm === 'all' ? 'All payments' : pm === 'upi' ? 'UPI' : pm === 'credit' ? 'Khata' : 'Cash';
              return (
                <button
                  key={pm}
                  type="button"
                  onClick={() => setPaymentFilter(pm)}
                  className={`px-2.5 py-1 rounded-lg text-[12px] font-medium whitespace-nowrap transition-colors shrink-0 cursor-pointer border ${
                    isSelected
                      ? 'bg-[#1F1B16] text-[#F7F4EE] border-[#1F1B16]'
                      : 'bg-[#FDFBF7] text-[#5E554A] border-[#1F1B16]/10 hover:text-[#1F1B16]'
                  }`}
                >
                  {label}
                </button>
              );
            })}

            <div className="h-4 w-px bg-[#1F1B16]/12 mx-1 shrink-0" />

            {([
              { id: 'all', label: 'All types' },
              { id: 'gst', label: 'GST' },
              { id: 'simple', label: 'Simple' }
            ] as const).map((bt) => {
              const isSelected = billTypeFilter === bt.id;
              return (
                <button
                  key={bt.id}
                  type="button"
                  onClick={() => setBillTypeFilter(bt.id as any)}
                  className={`px-2.5 py-1 rounded-lg text-[12px] font-medium whitespace-nowrap transition-colors shrink-0 cursor-pointer border ${
                    isSelected
                      ? 'bg-[#B45309] text-white border-[#B45309]'
                      : 'bg-[#FDFBF7] text-[#5E554A] border-[#1F1B16]/10 hover:text-[#1F1B16]'
                  }`}
                >
                  {bt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* 1. MOBILE INVOICE CARDS VIEW (Visible on mobile < 768px) */}
        <div className="md:hidden flex-1 overflow-y-auto space-y-2.5 pb-20">
          {filteredInvoices.length === 0 ? (
            <div className="py-12 text-center text-[#7B7266]">
              <Receipt className="w-10 h-10 mx-auto mb-2 text-[#7B7266]" />
              <div className="font-bold text-[#1F1B16]">No invoices found</div>
              <div className="text-xs text-[#7B7266] mt-0.5">Try changing the date filter or search query</div>
            </div>
          ) : (
            paginatedInvoices.map((inv) => (
              <div
                key={inv.id}
                className="bg-[#FDFBF7] border border-[#1F1B16]/12 rounded-xl p-3 shadow-xs space-y-2.5 transition-colors"
              >
                {/* Header: Invoice # + Status */}
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-semibold text-sm text-[#B45309]">
                        #{inv.invoiceNumber}
                        {typeof inv.tokenNumber === 'number' && (
                          <span className="ml-1.5 px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 font-mono text-[10px] font-bold">
                            Token #{inv.tokenNumber}
                          </span>
                        )}
                      </span>
                      <span className={`text-[10px] px-1.5 py-0.2 rounded font-bold uppercase ${
                        inv.invoiceType === 'gst'
                          ? 'bg-[#DBEAFE] text-[#123B70]'
                          : inv.invoiceType === 'credit_note'
                          ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                          : inv.invoiceType === 'bill_of_supply'
                          ? 'bg-purple-100 text-purple-800'
                          : inv.invoiceType === 'delivery_challan'
                          ? 'bg-orange-100 text-orange-800'
                          : inv.invoiceType === 'quotation'
                          ? 'bg-amber-100 text-amber-800 border border-amber-300'
                          : 'bg-gray-100 text-gray-700'
                      }`}>
                        {inv.invoiceType === 'gst' ? 'GST' : inv.invoiceType === 'credit_note' ? 'Credit Note' : inv.invoiceType === 'bill_of_supply' ? 'B.O.S' : inv.invoiceType === 'delivery_challan' ? 'Challan' : inv.invoiceType === 'quotation' ? 'Quotation' : 'Simple'}
                      </span>
                    </div>
                    <div className="text-[11px] text-[#7B7266] font-mono mt-0.5">
                      {formatDate(inv.date)} • {inv.time || ''}
                      {inv.createdBy && (
                        <span className="ml-1.5 text-[#1F1B16] font-sans font-semibold">
                          • By {inv.createdBy}
                        </span>
                      )}
                    </div>
                  </div>

                  <Badge variant={inv.status === 'completed' ? 'emerald' : 'rose'}>
                    {inv.status === 'completed' ? 'PAID' : 'CANCELLED'}
                  </Badge>
                </div>

                {/* Customer & Remark Info */}
                <div className="flex items-center justify-between text-xs bg-[#F7F4EE] p-2 rounded-lg border border-[#1F1B16]/10">
                  <div className="min-w-0 pr-2">
                    <div className="font-bold text-[#1F1B16] truncate">
                      {inv.customerName || 'Cash Customer'}
                    </div>
                    {inv.customerMobile && (
                      <div className="text-[10px] text-[#7B7266] font-mono">
                        📱 {inv.customerMobile}
                      </div>
                    )}
                  </div>
                  <div className="text-right shrink-0">
                    <span className="uppercase text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#FDFBF7] border border-[#1F1B16]/15 text-[#1F1B16]">
                      {inv.paymentMode}
                    </span>
                  </div>
                </div>

                {inv.notes && (
                  <div className="text-[11px] font-medium text-[#B45309] bg-[#FFFBEB] px-2 py-1 rounded border border-[#FDE68A] truncate">
                    📝 {inv.notes}
                  </div>
                )}

                {/* Amount & Touch Actions Row */}
                <div className="flex items-center justify-between pt-1 border-t border-gray-100">
                  <div>
                    <div className="text-[10px] text-[#7B7266] font-mono">
                      {inv.items.length} item(s)
                    </div>
                    <div className="text-base font-semibold text-[#15803D] font-mono leading-tight">
                      {formatCurrency(inv.netPayable, inv.netPayable % 1 !== 0)}
                    </div>
                  </div>

                  {/* Mobile Action Buttons */}
                  <div className="flex items-center gap-1.5">
                    {/* Convert Quotation to Active Bill */}
                    {inv.invoiceType === 'quotation' && (
                      <button
                        type="button"
                        onClick={() => handleConvertToBill(inv)}
                        className="px-2 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300 rounded-lg text-xs font-bold flex items-center gap-1 active:scale-95 shadow-2xs cursor-pointer"
                        title="Load quotation to create live invoice"
                      >
                        <FileCheck className="w-4 h-4 text-amber-600" />
                        <span>Bill</span>
                      </button>
                    )}

                    {/* WhatsApp Share Button */}
                    <button
                      type="button"
                      onClick={() => handleShareWhatsApp(inv)}
                      className="p-2 bg-[#DCFCE7] hover:bg-[#BBF7D0] text-[#15803D] rounded-lg transition-colors active:scale-95 shadow-2xs cursor-pointer"
                      title="Share WhatsApp Receipt"
                    >
                      <Share2 className="w-4 h-4" />
                    </button>

                    {/* Print A5 Button */}
                    <button
                      type="button"
                      onClick={() => handleReprintA5(inv)}
                      className="p-2 bg-[#DBEAFE] hover:bg-[#BFDBFE] text-[#123B70] rounded-lg transition-colors active:scale-95 shadow-2xs cursor-pointer"
                      title="Print A5 Bill"
                    >
                      <Printer className="w-4 h-4" />
                    </button>

                    {/* View Details */}
                    <button
                      type="button"
                      onClick={() => { setSelectedInvoice(inv); setIsDetailModalOpen(true); }}
                      className="p-2 bg-[#F7F4EE] hover:bg-[#E2E8F0] text-[#1F1B16] rounded-lg transition-colors active:scale-95 shadow-2xs cursor-pointer"
                      title="View Bill Details"
                    >
                      <Eye className="w-4 h-4" />
                    </button>

                    {/* Cancel Sale */}
                    {inv.status === 'completed' && (
                      <button
                        type="button"
                        onClick={() => handleOpenReversal(inv)}
                        className="p-2 bg-[#FEE2E2] hover:bg-[#FCA5A5] text-[#B91C1C] rounded-lg transition-colors active:scale-95 shadow-2xs cursor-pointer"
                        title="Cancel / Reverse"
                      >
                        <XCircle className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {/* 2. DESKTOP DENSE TABLE VIEW (Visible on >= 768px) */}
        <div className="hidden md:block flex-1 overflow-x-auto overflow-y-auto bg-[#FDFBF7] rounded-lg border border-[#1F1B16]/10">
          <table className="w-full text-left border-collapse text-[13px]">
            <thead className="bg-[#F7F4EE] text-[#5E554A] font-medium sticky top-0 border-b border-[#1F1B16]/10 text-[12px] z-10">
              <tr>
                <th className="py-2.5 px-3">Invoice</th>
                <th className="py-2.5 px-3">Type</th>
                <th className="py-2.5 px-3">Date &amp; time</th>
                <th className="py-2.5 px-3">Customer</th>
                <th className="py-2.5 px-3">Billed by</th>
                <th className="py-2.5 px-3">Note</th>
                <th className="py-2.5 px-3 text-center">Payment</th>
                <th className="py-2.5 px-3 text-right">Items</th>
                <th className="py-2.5 px-3 text-right">Amount</th>
                <th className="py-2.5 px-3 text-center">Status</th>
                <th className="py-2.5 px-3 text-center">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9]">
              {filteredInvoices.length === 0 ? (
                <tr>
                  <td colSpan={11} className="py-16 text-center text-[#7B7266]">
                    <Receipt className="w-10 h-10 mx-auto mb-2 text-[#7B7266]" />
                    <div className="font-bold text-[#1F1B16]">No invoices found matching current criteria</div>
                  </td>
                </tr>
              ) : (
                paginatedInvoices.map((inv) => (
                  <tr key={inv.id} className="odd:bg-[#FDFBF7] even:bg-[#F7F4EE] hover:bg-[#F7F4EE] transition-colors">
                    <td className="p-3 font-mono font-bold text-[#B45309]">
                      <span>{inv.invoiceNumber}</span>
                      {typeof inv.tokenNumber === 'number' && (
                        <span className="ml-1.5 px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 text-[10px] font-bold">
                          T#{inv.tokenNumber}
                        </span>
                      )}
                    </td>
                    <td className="p-3 font-mono uppercase text-[11px]">
                      <span className={`px-2 py-0.5 rounded font-bold ${
                        inv.invoiceType === 'gst'
                          ? 'bg-[#DBEAFE] text-[#123B70] border border-[#BFDBFE]'
                          : inv.invoiceType === 'credit_note'
                          ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                          : inv.invoiceType === 'bill_of_supply'
                          ? 'bg-purple-100 text-purple-800 border border-purple-200'
                          : inv.invoiceType === 'delivery_challan'
                          ? 'bg-orange-100 text-orange-800 border border-orange-200'
                          : inv.invoiceType === 'quotation'
                          ? 'bg-[#FEF3C7] text-[#92400E] border border-[#FDE68A]'
                          : 'bg-[#F7F4EE] text-[#7B7266] border border-[#1F1B16]/12'
                      }`}>
                        {inv.invoiceType === 'gst' ? 'GST' : inv.invoiceType === 'credit_note' ? 'CREDIT NOTE' : inv.invoiceType === 'bill_of_supply' ? 'B.O.S' : inv.invoiceType === 'delivery_challan' ? 'CHALLAN' : inv.invoiceType === 'quotation' ? 'QUOTATION' : 'SIMPLE'}
                      </span>
                    </td>
                    <td className="p-3 font-mono text-[#7B7266]">{formatDate(inv.date)} {inv.time}</td>
                    <td className="p-3 font-semibold text-[#1F1B16]">
                      <div>{inv.customerName || 'Cash Customer'}</div>
                      {inv.customerMobile && <div className="text-[11px] text-[#7B7266] font-mono font-normal">{inv.customerMobile}</div>}
                    </td>
                    <td className="p-3">
                      {inv.createdBy ? (
                        <div>
                          <div className="font-bold text-[#1F1B16]">{inv.createdBy}</div>
                          {inv.createdByRole && (
                            <span className="inline-block mt-0.5 text-[10px] px-1.5 py-0.2 rounded font-bold uppercase bg-slate-100 text-[#5E554A] border border-[#1F1B16]/15">
                              {inv.createdByRole}
                            </span>
                          )}
                        </div>
                      ) : (
                        <span className="text-[#7B7266] font-mono text-xs">—</span>
                      )}
                    </td>
                    <td className="p-3">
                      {inv.notes ? (
                        <span className="inline-block px-2.5 py-0.5 rounded-md text-[11px] font-bold bg-[#FEF3C7] text-[#92400E] border border-[#FDE68A] max-w-[170px] truncate" title={inv.notes}>
                          {inv.notes}
                        </span>
                      ) : (
                        <span className="text-[#7B7266] font-mono text-xs">—</span>
                      )}
                    </td>
                    <td className="p-3 text-center uppercase font-mono text-xs">
                      <Badge variant={inv.paymentMode === 'cash' ? 'emerald' : inv.paymentMode === 'upi' ? 'indigo' : 'cyan'}>
                        {inv.paymentMode}
                      </Badge>
                      {inv.paymentMode === 'split' && (
                        <div className="text-[10px] text-[#1E40AF] font-bold mt-0.5">
                          ₹{Number(inv.cashAmount || 0).toFixed(0)} Cash + ₹{Number(inv.upiAmount || 0).toFixed(0)} Online
                        </div>
                      )}
                      {inv.transactionRef && <div className="text-[10px] text-[#7B7266] mt-0.5 truncate max-w-[100px]" title={inv.transactionRef}>Ref: {inv.transactionRef}</div>}
                    </td>
                    <td className="p-3 text-right font-mono text-[#1F1B16]">{inv.items.length} items</td>
                    <td className="p-3 text-right font-mono font-semibold text-[#15803D]">₹{inv.netPayable.toLocaleString('en-IN')}</td>
                    <td className="p-3 text-center font-mono">
                      {inv.status === 'completed' ? (
                        <Badge variant="emerald">COMPLETED</Badge>
                      ) : (
                        <Badge variant="rose">CANCELLED</Badge>
                      )}
                    </td>
                    <td className="p-3 text-center">
                      <div className="flex items-center justify-center gap-1.5">
                        {inv.invoiceType === 'quotation' && (
                          <button
                            onClick={() => handleConvertToBill(inv)}
                            className="px-2 py-1 text-amber-800 hover:text-amber-900 bg-amber-50 hover:bg-amber-100 border border-amber-300 rounded text-[11px] font-bold flex items-center gap-1 transition-colors cursor-pointer"
                            title="Convert quotation into active invoice"
                          >
                            <FileCheck className="w-3.5 h-3.5 text-amber-600" />
                            <span>Convert</span>
                          </button>
                        )}

                        <button
                          onClick={() => handleShareWhatsApp(inv)}
                          className="p-1.5 text-[#7B7266] hover:text-[#15803D] rounded hover:bg-[#DCFCE7] transition-colors cursor-pointer"
                          title="Share WhatsApp Receipt"
                        >
                          <Share2 className="w-4 h-4" />
                        </button>

                        <button
                          onClick={() => { setSelectedInvoice(inv); setIsDetailModalOpen(true); }}
                          className="p-1.5 text-[#7B7266] hover:text-[#B45309] rounded hover:bg-[#EFE9DF] transition-colors cursor-pointer"
                          title="View Saved Invoice Details"
                        >
                          <Eye className="w-4 h-4" />
                        </button>

                        <button
                          onClick={() => handleReprintA5(inv)}
                          className="p-1.5 text-[#7B7266] hover:text-[#15803D] rounded hover:bg-[#DCFCE7] transition-colors cursor-pointer"
                          title="Reprint A5 Invoice"
                        >
                          <Printer className="w-4 h-4" />
                        </button>

                        {inv.status === 'completed' && (
                          <button
                            onClick={() => handleOpenReversal(inv)}
                            className="p-1.5 text-[#7B7266] hover:text-[#B91C1C] rounded hover:bg-[#FEE2E2] transition-colors cursor-pointer"
                            title="Reverse / Cancel Sale"
                          >
                            <XCircle className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Scalable Mobile & Desktop Pagination Footer */}
        {filteredInvoices.length > 0 && (
          <div className="px-3 py-2 border-t border-[#1F1B16]/12 bg-[#F7F4EE] flex flex-wrap items-center justify-between text-xs text-[#7B7266] gap-2 shrink-0">
            <div className="flex items-center gap-2">
              <span>
                Showing <span className="font-bold text-[#1F1B16]">{(currentPage - 1) * pageSize + 1}</span> to{' '}
                <span className="font-bold text-[#1F1B16]">{Math.min(currentPage * pageSize, filteredInvoices.length)}</span> of{' '}
                <span className="font-bold text-[#1F1B16]">{filteredInvoices.length}</span> bills
              </span>
              <div className="hidden sm:flex items-center gap-1 text-[11px]">
                <span className="text-[#7B7266]">| Per page:</span>
                {[25, 50, 100].map((sz) => (
                  <button
                    key={sz}
                    onClick={() => { setPageSize(sz); setCurrentPage(1); }}
                    className={`px-1.5 py-0.5 rounded cursor-pointer ${pageSize === sz ? 'bg-[#B45309] text-white font-bold' : 'hover:bg-slate-200 text-slate-700'}`}
                  >
                    {sz}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={currentPage === 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                className="px-2.5 py-1 rounded border border-[#1F1B16]/12 font-semibold bg-[#FDFBF7] disabled:opacity-40 disabled:cursor-not-allowed hover:bg-[#F7F4EE] text-[#1F1B16] transition-colors cursor-pointer flex items-center gap-1"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>Prev</span>
              </button>
              <span className="px-2 font-mono font-bold text-[#1F1B16]">
                {currentPage} / {totalPages}
              </span>
              <button
                type="button"
                disabled={currentPage >= totalPages}
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                className="px-2.5 py-1 rounded border border-[#1F1B16]/12 font-semibold bg-[#FDFBF7] disabled:opacity-40 disabled:cursor-not-allowed hover:bg-[#F7F4EE] text-[#1F1B16] transition-colors cursor-pointer flex items-center gap-1"
              >
                <span>Next</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Invoice Details Modal */}
      <Modal
        isOpen={isDetailModalOpen}
        onClose={() => setIsDetailModalOpen(false)}
        title={`Saved Invoice Details #${selectedInvoice?.invoiceNumber}`}
        subtitle="Saved line items, historical snapshots, and authoritative totals"
        maxWidth="3xl"
      >
        {selectedInvoice && (
          <div className="space-y-4 font-sans text-xs text-[#1F1B16]">
            <div className="grid grid-cols-2 gap-3 p-3 bg-[#F7F4EE] border border-[#1F1B16]/12 rounded-lg font-mono">
              <div>
                <div>Customer Name: <strong className="text-[#1F1B16]">{selectedInvoice.customerName}</strong></div>
                <div>Mobile: <span className="text-[#7B7266]">{selectedInvoice.customerMobile || 'N/A'}</span></div>
                {selectedInvoice.customerGstin && <div>GSTIN: <span className="text-[#1F1B16]">{selectedInvoice.customerGstin}</span></div>}
              </div>
              <div>
                <div>Date & Time: <span className="text-[#1F1B16]">{selectedInvoice.date} {selectedInvoice.time}</span></div>
                <div>Document Type: <strong className={`uppercase ${
                  selectedInvoice.invoiceType === 'credit_note' ? 'text-emerald-700' :
                  selectedInvoice.invoiceType === 'bill_of_supply' ? 'text-purple-700' :
                  selectedInvoice.invoiceType === 'delivery_challan' ? 'text-orange-700' :
                  selectedInvoice.invoiceType === 'quotation' ? 'text-amber-600' : 'text-[#B45309]'
                }`}>
                  {selectedInvoice.invoiceType === 'gst' ? 'GST Tax Invoice' :
                   selectedInvoice.invoiceType === 'credit_note' ? 'GST Credit Note' :
                   selectedInvoice.invoiceType === 'bill_of_supply' ? 'Bill of Supply' :
                   selectedInvoice.invoiceType === 'delivery_challan' ? 'Delivery Challan' :
                   selectedInvoice.invoiceType === 'quotation' ? 'Quotation / Estimate' : 'Simple Bill'}
                </strong></div>
                <div>Payment Mode: <strong className="text-[#15803D] uppercase">{selectedInvoice.paymentMode}</strong></div>
                <div>Billed By: <strong className="text-[#1F1B16]">{selectedInvoice.createdBy || '—'}</strong>{selectedInvoice.createdByRole ? ` (${selectedInvoice.createdByRole.toUpperCase()})` : ''}</div>
                {selectedInvoice.transactionRef && <div>Transaction Ref / UTR: <span className="text-[#B45309]">{selectedInvoice.transactionRef}</span></div>}
              </div>

              {selectedInvoice.originalInvoiceNumber && (
                <div className="col-span-2 p-2.5 bg-emerald-50 border border-emerald-200 rounded-lg">
                  <div className="text-[10px] font-bold uppercase text-emerald-800">Linked Original Invoice (CGST Rule 53):</div>
                  <div className="text-xs font-bold text-emerald-950 mt-0.5">
                    Invoice #{selectedInvoice.originalInvoiceNumber} {selectedInvoice.originalInvoiceDate ? `dated ${formatDate(selectedInvoice.originalInvoiceDate)}` : ''}
                    {selectedInvoice.returnReason ? ` • Reason: ${selectedInvoice.returnReason}` : ''}
                  </div>
                </div>
              )}

              {selectedInvoice.notes && (
                <div className="col-span-2 p-2.5 bg-[#FFFBEB] border border-[#FDE68A] rounded-lg">
                  <div className="text-[10px] font-bold uppercase text-[#92400E]">Bill Remark / Narration:</div>
                  <div className="text-xs font-bold text-[#78350F] mt-0.5">{selectedInvoice.notes}</div>
                </div>
              )}
            </div>

            {/* Mobile Compact Item List (< md) */}
            <div className="md:hidden bg-[#F7F5F0] border border-[#E5E3DC] rounded-2xl divide-y divide-[#E5E3DC] overflow-hidden">
              {selectedInvoice.items.map((item, idx) => (
                <div key={item.id || idx} className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <div className="font-semibold text-[#1C1C1E] truncate">
                      {item.productName} × {item.qty}
                    </div>
                    <div className="text-[11px] text-[#5C5C61]">
                      ₹{item.unitRate.toFixed(0)} each
                    </div>
                  </div>
                  <div className="font-mono font-bold text-[#012D1D] shrink-0">
                    ₹{item.totalAmount.toFixed(2)}
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop Item Table (>= md) */}
            <div className="hidden md:block overflow-x-auto border border-[#1F1B16]/12 rounded-lg bg-[#FDFBF7]">
              <table className="w-full border-collapse text-left text-[11px]">
                <thead className="bg-[#F7F4EE] text-[#1F1B16] uppercase font-bold border-b border-[#1F1B16]/12">
                  <tr>
                    <th className="p-2">Product</th>
                    <th className="p-2 text-center">Remark (Pack/HSN)</th>
                    <th className="p-2 text-center">Qty</th>
                    <th className="p-2 text-center">Free</th>
                    <th className="p-2 text-right">Rate</th>
                    <th className="p-2 text-right">MRP</th>
                    <th className="p-2 text-center">Disc %</th>
                    <th className="p-2 text-right">Line Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1F1B16]/10">
                  {selectedInvoice.items.map((item, idx) => (
                    <tr key={item.id || idx}>
                      <td className="p-2 text-[#1F1B16] font-semibold">{item.productName}</td>
                      <td className="p-2 text-center text-[#7B7266] text-[10px] font-mono">{item.pack} {item.hsnCode ? `| HSN:${item.hsnCode}` : ''}</td>
                      <td className="p-2 text-center text-[#15803D] font-bold font-mono">{item.qty} {item.unit}</td>
                      <td className="p-2 text-center text-[#B45309] font-mono">{item.freeQty > 0 ? item.freeQty : '-'}</td>
                      <td className="p-2 text-right font-mono">₹{item.unitRate.toFixed(2)}</td>
                      <td className="p-2 text-right text-[#7B7266] font-mono">₹{item.mrp.toFixed(2)}</td>
                      <td className="p-2 text-center font-mono">{item.discountPct}%</td>
                      <td className="p-2 text-right font-bold text-[#123B70] font-mono">₹{item.totalAmount.toFixed(2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Authoritative Totals */}
            <div className="p-3 bg-[#F7F4EE] border border-[#1F1B16]/12 rounded-lg space-y-1 text-right text-xs font-mono">
              <div className="flex justify-between text-[#7B7266]"><span>Taxable Subtotal:</span><span>₹{selectedInvoice.subtotal.toFixed(2)}</span></div>
              {selectedInvoice.totalDiscount > 0 && <div className="flex justify-between text-[#15803D]"><span>Total Discount:</span><span>- ₹{selectedInvoice.totalDiscount.toFixed(2)}</span></div>}
              {selectedInvoice.isInterstate ? (
                <div className="flex justify-between text-[#7B7266]"><span>IGST Total:</span><span>₹{selectedInvoice.igstTotal.toFixed(2)}</span></div>
              ) : (
                <>
                  <div className="flex justify-between text-[#7B7266]"><span>CGST Total:</span><span>₹{selectedInvoice.cgstTotal.toFixed(2)}</span></div>
                  <div className="flex justify-between text-[#7B7266]"><span>SGST Total:</span><span>₹{selectedInvoice.sgstTotal.toFixed(2)}</span></div>
                </>
              )}
              {selectedInvoice.freightAmount > 0 && <div className="flex justify-between text-[#7B7266]"><span>Freight Overhead:</span><span>₹{selectedInvoice.freightAmount.toFixed(2)}</span></div>}
              <div className="flex justify-between text-[#7B7266]"><span>Round Off:</span><span>{selectedInvoice.roundOff >= 0 ? '+' : ''}₹{selectedInvoice.roundOff.toFixed(2)}</span></div>
              <div className="flex justify-between text-base font-semibold text-[#123B70] pt-1 border-t border-[#1F1B16]/12 mt-1">
                <span>NET PAYABLE (SAVED):</span>
                <span>{formatCurrency(selectedInvoice.netPayable)}</span>
              </div>
            </div>

            {/* Modal Actions */}
            <div className="flex flex-wrap items-center justify-between pt-3 border-t border-[#1F1B16]/12 gap-2">
              <div className="flex items-center gap-2">
                {selectedInvoice.status === 'completed' && selectedInvoice.invoiceType !== 'credit_note' && selectedInvoice.invoiceType !== 'quotation' && (
                  <button
                    type="button"
                    onClick={() => handleOpenCreditNote(selectedInvoice)}
                    className="px-3 py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                    title="Issue GST Credit Note / Sales Return against this invoice"
                  >
                    <RotateCcw className="w-4 h-4 text-emerald-600" /> Issue Credit Note / Return
                  </button>
                )}

                {selectedInvoice.status === 'completed' ? (
                  <button
                    type="button"
                    onClick={() => handleOpenReversal(selectedInvoice)}
                    className="px-3 py-2 bg-[#FEE2E2] hover:bg-[#FECDD3] text-[#B91C1C] border border-[#FCA5A5] rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <XCircle className="w-4 h-4" /> Cancel / Reverse
                  </button>
                ) : (
                  <Badge variant="rose">CANCELLED / REVERSED</Badge>
                )}
              </div>
              
              <div className="flex items-center gap-2">
                {selectedInvoice.invoiceType === 'quotation' && (
                  <button
                    type="button"
                    onClick={() => {
                      handleConvertToBill(selectedInvoice);
                      setIsDetailModalOpen(false);
                    }}
                    className="px-3.5 py-2 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
                    title="Load quotation to invoice customer"
                  >
                    <FileCheck className="w-4 h-4" /> Convert to Active Bill
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => handleReprintA5(selectedInvoice)}
                  className="px-4 py-2 bg-[#B45309] hover:bg-[#92400E] text-white rounded-lg text-xs font-bold flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
                >
                  <Printer className="w-4 h-4" /> Print / Share Invoice
                </button>
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* Controlled Invoice Reversal Modal */}
      <Modal
        isOpen={isReversalModalOpen}
        onClose={() => setIsReversalModalOpen(false)}
        title={`Confirm Reversal - Invoice #${selectedInvoice?.invoiceNumber}`}
        subtitle="Stock restoration & audit trail recording workflow"
        maxWidth="lg"
      >
        <div className="space-y-4 font-sans text-xs">
          <div className="p-3 bg-[#FEE2E2] border border-[#FCA5A5] rounded-lg text-xs text-[#B91C1C]">
            <strong>Warning:</strong> Reversing an invoice will restore the product stock quantities in database, set invoice status to <code>cancelled</code>, and write an immutable audit log record.
          </div>

          <div>
            <label className="block text-xs font-bold text-[#1F1B16] mb-1">Standardized Void Reason *</label>
            <select
              value={reversalReasonCode}
              onChange={(e) => setReversalReasonCode(e.target.value as any)}
              className="w-full h-9 px-3 bg-[#FDFBF7] border border-[#1F1B16]/12 rounded-lg text-xs text-[#1F1B16] focus:outline-none focus:border-[#B91C1C]"
            >
              <option value="customer_cancelled">Customer Cancelled</option>
              <option value="wrong_entry">Wrong Entry / Item Mistake</option>
              <option value="test_bill">Test Bill</option>
              <option value="duplicate">Duplicate Bill</option>
              <option value="other">Other</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-[#1F1B16] mb-1">Mandatory Explanation Note *</label>
            <textarea
              rows={3}
              value={reversalReason}
              onChange={(e) => setReversalReason(e.target.value)}
              placeholder="e.g. Guest cancelled order before kitchen dispatch / Wrong dish billed..."
              className="w-full px-3 py-2 bg-[#FDFBF7] border border-[#1F1B16]/12 rounded-lg text-xs text-[#1F1B16] focus:outline-none focus:border-[#B91C1C]"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              disabled={isSubmittingReversal}
              onClick={() => setIsReversalModalOpen(false)}
              className="px-4 py-2 bg-[#FDFBF7] hover:bg-[#F7F4EE] text-[#1F1B16] border border-[#1F1B16]/12 rounded-lg text-xs font-semibold cursor-pointer"
            >
              Back
            </button>

            <button
              type="button"
              disabled={isSubmittingReversal}
              onClick={handleConfirmReversal}
              className="px-4 py-2 bg-[#B91C1C] hover:bg-[#991B1B] disabled:opacity-50 text-white rounded-lg text-xs font-bold shadow-xs cursor-pointer"
            >
              {isSubmittingReversal ? 'Processing Reversal...' : 'Confirm Reversal & Restore Stock'}
            </button>
          </div>
        </div>
      </Modal>

      {/* CSV Data Export Modal */}
      <Modal
        isOpen={isExportModalOpen}
        onClose={() => setIsExportModalOpen(false)}
        title="Export Operational Data (CSV)"
        subtitle="Export sales, products, payments and stock ledger reports"
        maxWidth="lg"
      >
        <div className="space-y-3 font-sans text-xs">
          <div className="p-3 bg-[#F7F4EE] border border-[#1F1B16]/12 rounded-lg text-xs text-[#7B7266]">
            Select a report to download in standard CSV format suitable for Microsoft Excel or accounting audit.
          </div>

          <div className="grid grid-cols-1 gap-2">
            <button
              onClick={() => { setIsExportModalOpen(false); setIsShareReportsModalOpen(true); }}
              className="p-3 bg-gradient-to-r from-[#EFF6FF] to-[#DBEAFE]/40 border-2 border-[#3B82F6] rounded-xl text-left flex items-center justify-between text-xs transition-colors cursor-pointer shadow-xs hover:border-[#1D4ED8]"
            >
              <div>
                <div className="font-semibold text-[#1E3A8A] flex items-center gap-1.5">
                  <span>★ Share Reports Pack with CA (Excel & PDF)</span>
                  <span className="text-[9px] font-bold bg-[#B45309] text-white px-1.5 py-0.2 rounded">Recommended</span>
                </div>
                <div className="text-[11px] text-[#5E554A] mt-0.5">Generate multi-sheet workbook, rate-wise GST matrix, customer/supplier ledgers, and share on WhatsApp.</div>
              </div>
              <Share2 className="w-4 h-4 text-[#B45309] shrink-0 ml-2" />
            </button>

            <button
              onClick={() => {
                const costMap = new Map(products.map((p) => [p.id, Number(p.purchaseRate || 0)]));
                const headers = ['Date', 'Invoice #', 'Customer', 'Sales Revenue', 'Purchase Cost', 'Gross Profit', 'Margin %'];
                const csvRows = todayCompleted.map((inv) => {
                  const cost = (inv.items || []).reduce(
                    (s, it) => s + (Number(it.qty || 0) + Number(it.freeQty || 0)) * (costMap.get(it.productId) || 0),
                    0
                  );
                  const profit = inv.netPayable - cost;
                  const margin = inv.netPayable > 0 ? (profit / inv.netPayable) * 100 : 0;
                  return [
                    inv.date,
                    inv.invoiceNumber,
                    `"${(inv.customerName || 'Cash Customer').replace(/"/g, '""')}"`,
                    inv.netPayable.toFixed(2),
                    cost.toFixed(2),
                    profit.toFixed(2),
                    margin.toFixed(1),
                  ];
                });
                const csv = [headers.join(','), ...csvRows.map((r) => r.join(','))].join('\n');
                const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = `gross-profit-report-${new Date().toISOString().slice(0, 10)}.csv`;
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
                URL.revokeObjectURL(url);
                onToast('success', 'Gross Profit Exported', `Exported ${todayCompleted.length} bills.`);
              }}
              className="p-3 bg-[#FDFBF7] hover:bg-[#ECFDF5] border border-[#BBF7D0] rounded-xl text-left flex items-center justify-between text-xs transition-colors cursor-pointer shadow-xs"
            >
              <div>
                <div className="font-bold text-[#0F766E]">Gross Profit & Margin Report CSV</div>
                <div className="text-[11px] text-[#7B7266] mt-0.5">Bill-wise Sales Revenue, Purchase Cost, Gross Profit, and Margin %.</div>
              </div>
              <Download className="w-4 h-4 text-[#0F766E] shrink-0 ml-2" />
            </button>

            <button
              onClick={() => { exportInvoiceHeadersCSV(filteredInvoices); onToast('success', 'CSV Exported', `Exported ${filteredInvoices.length} invoice headers.`); }}
              className="p-3 bg-[#FDFBF7] hover:bg-[#F0F6FF] border border-[#1F1B16]/12 rounded-xl text-left flex items-center justify-between text-xs transition-colors cursor-pointer shadow-xs"
            >
              <div>
                <div className="font-bold text-[#15803D]">1. Invoice Summary Headers CSV</div>
                <div className="text-[11px] text-[#7B7266] mt-0.5">Includes invoice numbers, totals, discounts, taxes, customer details, payment modes.</div>
              </div>
              <Download className="w-4 h-4 text-[#15803D] shrink-0 ml-2" />
            </button>

            <button
              onClick={() => { exportInvoiceItemsCSV(filteredInvoices); onToast('success', 'CSV Exported', 'Exported invoice line items.'); }}
              className="p-3 bg-[#FDFBF7] hover:bg-[#F0F6FF] border border-[#1F1B16]/12 rounded-xl text-left flex items-center justify-between text-xs transition-colors cursor-pointer shadow-xs"
            >
              <div>
                <div className="font-bold text-[#B45309]">2. Invoice Line Items Detailed CSV</div>
                <div className="text-[11px] text-[#7B7266] mt-0.5">Includes item-level snapshots, quantities, free quantities, rates, MRPs, item discounts, GST breakdown.</div>
              </div>
              <Download className="w-4 h-4 text-[#B45309] shrink-0 ml-2" />
            </button>

            <button
              onClick={() => { exportPaymentsCSV(filteredInvoices); onToast('success', 'CSV Exported', 'Exported payment log report.'); }}
              className="p-3 bg-[#FDFBF7] hover:bg-[#F0F6FF] border border-[#1F1B16]/12 rounded-xl text-left flex items-center justify-between text-xs transition-colors cursor-pointer shadow-xs"
            >
              <div>
                <div className="font-bold text-[#B45309]">3. Payments Log CSV</div>
                <div className="text-[11px] text-[#7B7266] mt-0.5">Includes payment methods (Cash, UPI), paid amounts, and UTR transaction references.</div>
              </div>
              <Download className="w-4 h-4 text-[#B45309] shrink-0 ml-2" />
            </button>

            <button
              onClick={() => { exportProductsCSV(products); onToast('success', 'CSV Exported', `Exported ${products.length} product records.`); }}
              className="p-3 bg-[#FDFBF7] hover:bg-[#F0F6FF] border border-[#1F1B16]/12 rounded-xl text-left flex items-center justify-between text-xs transition-colors cursor-pointer shadow-xs"
            >
              <div>
                <div className="font-bold text-[#0369A1]">4. Products Catalogue CSV</div>
                <div className="text-[11px] text-[#7B7266] mt-0.5">Includes SKUs, barcodes, names, MRPs, selling rates, GST rates, HSN codes, stock quantities.</div>
              </div>
              <Download className="w-4 h-4 text-[#0369A1] shrink-0 ml-2" />
            </button>

            <button
              onClick={handleExportStockMovements}
              className="p-3 bg-[#FDFBF7] hover:bg-[#F0F6FF] border border-[#1F1B16]/12 rounded-xl text-left flex items-center justify-between text-xs transition-colors cursor-pointer shadow-xs"
            >
              <div>
                <div className="font-bold text-[#B91C1C]">5. Stock Movements Audit Ledger CSV</div>
                <div className="text-[11px] text-[#7B7266] mt-0.5">Includes full stock audit history (sales, returns, adjustments, previous & new stock).</div>
              </div>
              <Download className="w-4 h-4 text-[#B91C1C] shrink-0 ml-2" />
            </button>
          </div>
        </div>
      </Modal>

      {/* Share Reports with CA Dedicated Modal */}
      <ShareReportsModal
        isOpen={isShareReportsModalOpen}
        onClose={() => setIsShareReportsModalOpen(false)}
        onToast={onToast}
      />

      {/* Statutory Credit Note / Sales Return Modal (CGST Rule 53) */}
      <CreditNoteModal
        isOpen={isCreditNoteModalOpen}
        onClose={() => {
          setIsCreditNoteModalOpen(false);
          setCreditNoteTargetInvoice(null);
        }}
        invoice={creditNoteTargetInvoice}
        onSuccess={handleCreditNoteSuccess}
        onToast={onToast}
      />

      {/* Universal Print & Share Preview Modal */}
      <A5PrintPreviewModal
        isOpen={isPreviewModalOpen}
        onClose={() => {
          setIsPreviewModalOpen(false);
          setPreviewInvoice(null);
        }}
        invoice={previewInvoice}
        shopProfile={shopProfile}
        printSettings={printSettings}
      />

      {/* Manager / Admin PIN Override for Invoice Reversal */}
      <PinUnlockModal
        isOpen={pendingReversalInvoice !== null}
        title="Admin PIN Override Required"
        subtitle="Enter Admin PIN to authorize invoice cancellation & stock reversal"
        expectedPinHash={billingSettings?.adminPinHash || ''}
        onClose={() => setPendingReversalInvoice(null)}
        onSuccess={() => {
          const target = pendingReversalInvoice;
          setPendingReversalInvoice(null);
          if (target) {
            setSelectedInvoice(target);
            setReversalReason('');
            setIsReversalModalOpen(true);
          }
        }}
      />
    </div>
  );
};
