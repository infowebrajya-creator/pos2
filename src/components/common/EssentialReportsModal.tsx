import React, { useEffect, useMemo } from 'react';
import { BarChart3, Download, FileSpreadsheet, IndianRupee, Receipt, ArrowRight, ShieldCheck, AlertTriangle } from 'lucide-react';
import { Modal } from './Modal';
import { useSalesStore } from '../../store/useSalesStore';
import { useProductStore } from '../../store/useProductStore';
import { useCustomerStore } from '../../store/useCustomerStore';
import { usePurchaseStore } from '../../store/usePurchaseStore';
import { formatCurrency } from '../../utils/formatters';
import { db } from '../../lib/db';
import { getAllAuditLogs } from '../../lib/auditTrail';
import {
  exportSection142BillByBillCsv,
  exportCancelledAndModifiedReportCsv,
  computeGstAndAggregatorSummary,
} from '../../lib/complianceReports';

interface EssentialReportsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onNavigate: (section: 'sales' | 'inventory' | 'customers') => void;
  onOpenCaReports: () => void;
  onOpenCashRegister: () => void;
  onOpenInventoryChangeLog?: () => void;
  onToast: (type: 'success' | 'error' | 'info', title: string, desc?: string) => void;
}

export const EssentialReportsModal: React.FC<EssentialReportsModalProps> = ({
  isOpen,
  onClose,
  onNavigate,
  onOpenCaReports,
  onOpenCashRegister,
  onOpenInventoryChangeLog,
  onToast,
}) => {
  const { invoices } = useSalesStore();
  const { products } = useProductStore();
  const { customers } = useCustomerStore();
  const { suppliers, loadSuppliers } = usePurchaseStore();

  useEffect(() => {
    if (isOpen) {
      void loadSuppliers();
    }
  }, [isOpen, loadSuppliers]);

  const todayStr = new Date().toLocaleDateString('en-CA');

  const summary = useMemo(() => {
    const todayCompleted = invoices.filter(
      (i) => i.date === todayStr && i.status === 'completed' && i.invoiceType !== 'quotation'
    );
    const todaySales = todayCompleted.reduce((s, i) => s + i.netPayable, 0);
    const costMap = new Map(products.map((p) => [p.id, Number(p.purchaseRate || 0)]));
    let todayCost = 0;
    for (const inv of todayCompleted) {
      for (const it of inv.items || []) {
        todayCost += (Number(it.qty || 0) + Number(it.freeQty || 0)) * (costMap.get(it.productId) || 0);
      }
    }
    const todayProfit = todaySales - todayCost;

    const lowStockCount = products.filter(
      (p) => p.isActive !== false && p.stockQty <= p.minStockLevel
    ).length;

    const totalCustomerDue = customers.reduce((s, c) => s + Number(c.creditBalance || 0), 0);
    const totalSupplierDue = suppliers.reduce((s, sup) => s + Number(sup.balancePayable || 0), 0);

    return {
      todayBills: todayCompleted.length,
      todaySales,
      todayProfit,
      lowStockCount,
      totalCustomerDue,
      totalSupplierDue,
    };
  }, [invoices, products, customers, suppliers, todayStr]);

  const downloadLowStockCsv = () => {
    const lowItems = products.filter((p) => p.isActive !== false && p.stockQty <= p.minStockLevel);
    const headers = ['Product Name', 'SKU', 'Current Stock', 'Min Stock Level', 'Purchase Rate'];
    const rows = lowItems.map((p) => [
      `"${p.name.replace(/"/g, '""')}"`,
      `"${p.sku}"`,
      p.stockQty,
      p.minStockLevel,
      p.purchaseRate.toFixed(2),
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `low-stock-reorder-${todayStr}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    onToast('success', 'Low Stock Exported', `Exported ${lowItems.length} item(s).`);
  };

  const complianceSummary = useMemo(() => computeGstAndAggregatorSummary(invoices), [invoices]);

  const handleExportBillByBill = () => {
    const count = exportSection142BillByBillCsv(invoices, 'UnifiedLedger');
    onToast('success', 'Section 142(1) Export Ready', `Exported ${count} bill(s) to CSV (PAID, VOID & REFUND).`);
  };

  const handleExportCancelledAndModified = async () => {
    const [kots, auditLogs] = await Promise.all([
      db.kots.toArray(),
      getAllAuditLogs(1000),
    ]);
    const count = exportCancelledAndModifiedReportCsv(invoices, kots, auditLogs);
    onToast('success', 'Cancelled & Modified Report Ready', `Exported ${count} void/modified record(s) to CSV.`);
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Reports"
      subtitle="Daily offline restaurant reports"
      maxWidth="2xl"
    >
      <div className="space-y-2.5 font-sans text-[#1F1B16]">
        {/* 1. Daily Sales & Cash Closing */}
        <div className="p-3.5 bg-[#FDFBF7] border border-[#1F1B16]/10 rounded-xl flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-[#F7F4EE] border border-[#1F1B16]/10 text-[#5E554A] flex items-center justify-center shrink-0">
              <Receipt className="w-4 h-4" strokeWidth={1.5} />
            </div>
            <div>
              <div className="text-[13px] font-medium text-[#1F1B16]">Daily sales &amp; cash closing</div>
              <div className="text-[12px] text-[#7B7266] font-mono tabular-nums">
                Today: {formatCurrency(summary.todaySales)} ({summary.todayBills} bills)
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenCashRegister();
              }}
              className="px-3 py-1.5 rounded-lg bg-[#F7F4EE] hover:bg-[#EFE9DF] border border-[#1F1B16]/10 text-[#1F1B16] text-[12px] font-medium cursor-pointer transition-colors"
            >
              Cash register
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                onNavigate('sales');
              }}
              className="px-3 py-1.5 rounded-lg bg-[#1F1B16] hover:bg-[#332D26] text-[#F7F4EE] text-[12px] font-medium flex items-center gap-1 cursor-pointer transition-colors"
            >
              <span>Sales</span>
              <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.5} />
            </button>
          </div>
        </div>

        {/* 2. Gross Profit */}
        <div className="p-3.5 bg-[#FDFBF7] border border-[#1F1B16]/10 rounded-xl flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-[#F7F4EE] border border-[#1F1B16]/10 text-[#5E554A] flex items-center justify-center shrink-0">
              <IndianRupee className="w-4 h-4" strokeWidth={1.5} />
            </div>
            <div>
              <div className="text-[13px] font-medium text-[#1F1B16]">Gross profit</div>
              <div className="text-[12px] text-[#7B7266] font-mono tabular-nums">
                Today: <span className={summary.todayProfit >= 0 ? 'text-[#16A34A]' : 'text-[#DC2626]'}>{formatCurrency(summary.todayProfit)}</span>
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              onClose();
              onNavigate('sales');
            }}
            className="px-3 py-1.5 rounded-lg bg-[#1F1B16] hover:bg-[#332D26] text-[#F7F4EE] text-[12px] font-medium flex items-center gap-1 cursor-pointer shrink-0 transition-colors"
          >
            <span>View profit</span>
            <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.5} />
          </button>
        </div>

        {/* 3. Sales & Tax Exports (CA Pack) */}
        <div className="p-3.5 bg-[#FDFBF7] border border-[#1F1B16]/10 rounded-xl flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-[#F7F4EE] border border-[#1F1B16]/10 text-[#5E554A] flex items-center justify-center shrink-0">
              <FileSpreadsheet className="w-4 h-4" strokeWidth={1.5} />
            </div>
            <div>
              <div className="text-[13px] font-medium text-[#1F1B16]">CA &amp; tax exports</div>
              <div className="text-[12px] text-[#7B7266]">
                Monthly Excel and PDF summaries
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenCaReports();
            }}
            className="px-3 py-1.5 rounded-lg bg-[#1F1B16] hover:bg-[#332D26] text-[#F7F4EE] text-[12px] font-medium flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors"
          >
            <BarChart3 className="w-3.5 h-3.5" strokeWidth={1.5} />
            <span>Open exports</span>
          </button>
        </div>

        {/* 4. Section 142(1) Notice-Ready Bill-by-Bill Export */}
        <div className="p-3.5 bg-[#FDFBF7] border border-[#1F1B16]/10 rounded-xl flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-[#F7F4EE] border border-[#1F1B16]/10 text-[#16A34A] flex items-center justify-center shrink-0">
              <ShieldCheck className="w-4 h-4" strokeWidth={1.5} />
            </div>
            <div>
              <div className="text-[13px] font-medium text-[#1F1B16]">Section 142(1) Bill-by-Bill Export</div>
              <div className="text-[12px] text-[#7B7266]">
                All PAID, VOID &amp; REFUND bills with Cash, UPI, Card, Zomato, Swiggy, Waiter &amp; Table
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={handleExportBillByBill}
            className="px-3 py-1.5 rounded-lg bg-[#1F1B16] hover:bg-[#332D26] text-[#F7F4EE] text-[12px] font-medium flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors"
          >
            <Download className="w-3.5 h-3.5" strokeWidth={1.5} />
            <span>Export CSV</span>
          </button>
        </div>

        {/* 5. Cancelled & Modified Bills Report */}
        <div className="p-3.5 bg-[#FDFBF7] border border-[#1F1B16]/10 rounded-xl flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-[#F7F4EE] border border-[#1F1B16]/10 text-[#D97706] flex items-center justify-center shrink-0">
              <AlertTriangle className="w-4 h-4" strokeWidth={1.5} />
            </div>
            <div>
              <div className="text-[13px] font-medium text-[#1F1B16]">Cancelled &amp; Modified Bills Report</div>
              <div className="text-[12px] text-[#7B7266]">
                {complianceSummary.voidBills} voided bill(s) &bull; {complianceSummary.refundBills} credit note(s) &bull; Cancelled KOTs &amp; audit trail
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={handleExportCancelledAndModified}
            className="px-3 py-1.5 rounded-lg bg-[#F7F4EE] hover:bg-[#EFE9DF] border border-[#1F1B16]/12 text-[#1F1B16] text-[12px] font-medium flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors"
          >
            <Download className="w-3.5 h-3.5" strokeWidth={1.5} />
            <span>Export CSV</span>
          </button>
        </div>

        {/* 6. GSTR-1 / GSTR-3B & Aggregator Reconciliation Snapshot */}
        <div className="p-3.5 bg-[#F7F4EE] border border-[#1F1B16]/10 rounded-xl space-y-2">
          <div className="flex items-center justify-between text-[12px] font-semibold text-[#1F1B16]">
            <span>GST &amp; Aggregator Reconciliation (Unified Ledger)</span>
            <span className="font-mono text-[#5E554A]">{complianceSummary.totalBills} Paid Bills</span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
            <div className="bg-[#FDFBF7] border border-[#1F1B16]/8 rounded-lg p-2">
              <div className="text-[#7B7266]">Taxable / GST</div>
              <div className="font-mono font-semibold text-[#1F1B16]">
                {formatCurrency(complianceSummary.taxableValue)} / {formatCurrency(complianceSummary.totalGst)}
              </div>
            </div>
            <div className="bg-[#FDFBF7] border border-[#1F1B16]/8 rounded-lg p-2">
              <div className="text-[#7B7266]">Cash / UPI / Card</div>
              <div className="font-mono font-semibold text-[#1F1B16]">
                {formatCurrency(complianceSummary.cashTotal)} / {formatCurrency(complianceSummary.upiTotal + complianceSummary.cardTotal)}
              </div>
            </div>
            <div className="bg-[#FDFBF7] border border-[#1F1B16]/8 rounded-lg p-2">
              <div className="text-[#7B7266]">Zomato</div>
              <div className="font-mono font-semibold text-[#1F1B16]">{formatCurrency(complianceSummary.zomatoTotal)}</div>
            </div>
            <div className="bg-[#FDFBF7] border border-[#1F1B16]/8 rounded-lg p-2">
              <div className="text-[#7B7266]">Swiggy</div>
              <div className="font-mono font-semibold text-[#1F1B16]">{formatCurrency(complianceSummary.swiggyTotal)}</div>
            </div>
          </div>
        </div>
      </div>
    </Modal>
  );
};
