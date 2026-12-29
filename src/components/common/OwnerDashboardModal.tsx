import React, { useMemo } from 'react';
import {
  TrendingUp, Receipt, Banknote, Smartphone, AlertTriangle, Users,
  Printer, FileSpreadsheet, Calculator, Settings, BarChart3, UtensilsCrossed
} from 'lucide-react';
import { Modal } from './Modal';
import { useSalesStore } from '../../store/useSalesStore';
import { useProductStore } from '../../store/useProductStore';
import { useCustomerStore } from '../../store/useCustomerStore';
import { useTableStore } from '../../store/useTableStore';
import { useKotStore } from '../../store/useKotStore';
import { useSettingsStore } from '../../store/useSettingsStore';
import { triggerInvoicePrint } from '../../lib/print';
import { exportFullMasterExcelWorkbook } from '../../lib/exportProcessor';
import type { MainSection } from '../../App';

interface OwnerDashboardModalProps {
  isOpen: boolean;
  onClose: () => void;
  onNavigate: (section: MainSection) => void;
  onOpenCashRegister: () => void;
  onOpenReports: () => void;
  onToast: (type: 'success' | 'error' | 'info', title: string, desc?: string) => void;
}

export const OwnerDashboardModal: React.FC<OwnerDashboardModalProps> = ({
  isOpen,
  onClose,
  onNavigate,
  onOpenCashRegister,
  onOpenReports,
  onToast,
}) => {
  const { invoices } = useSalesStore();
  const { products } = useProductStore();
  const { customers } = useCustomerStore();
  const { tables } = useTableStore();
  const { kots } = useKotStore();
  const { shopProfile, printSettings } = useSettingsStore();

  const stats = useMemo(() => {
    const today = new Date().toISOString().slice(0, 10);
    const todaysInvoices = invoices.filter((inv) => inv.date === today && inv.status !== 'cancelled');
    const totalSales = todaysInvoices.reduce((sum, i) => sum + (i.netPayable || 0), 0);
    const cashSales = todaysInvoices
      .filter((i) => i.paymentMode === 'cash')
      .reduce((sum, i) => sum + (i.netPayable || 0), 0);
    const digitalSales = todaysInvoices
      .filter((i) => i.paymentMode !== 'cash' && i.paymentMode !== 'credit')
      .reduce((sum, i) => sum + (i.netPayable || 0), 0);
    const avgBill = todaysInvoices.length > 0 ? totalSales / todaysInvoices.length : 0;

    const lowStockCount = products.filter(
      (p) => p.isActive && p.stockQty <= (p.minStockLevel || 0)
    ).length;
    const customerDues = customers.reduce((sum, c) => sum + Math.max(0, c.creditBalance || 0), 0);
    const occupiedTables = tables.filter((t) => t.status === 'occupied' || t.status === 'billed').length;
    const activeKots = kots.filter((k) => k.status === 'sent' || k.status === 'preparing').length;

    return {
      todaysInvoices: todaysInvoices.slice(0, 8),
      billCount: todaysInvoices.length,
      totalSales,
      cashSales,
      digitalSales,
      avgBill,
      lowStockCount,
      customerDues,
      occupiedTables,
      activeKots,
    };
  }, [invoices, products, customers, tables, kots]);

  const formatInr = (n: number) =>
    `₹${n.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Owner Live Control Center"
      subtitle={`${shopProfile.shopName || 'WebRajya POS'} • Today's Live Snapshot`}
      maxWidth="4xl"
    >
      <div className="space-y-4">
        {/* Top KPI Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200">
            <div className="flex items-center justify-between text-[11px] font-bold text-emerald-800">
              <span>Today&apos;s Sales</span>
              <TrendingUp className="w-4 h-4" />
            </div>
            <div className="text-xl font-black text-emerald-950 mt-1 font-mono">{formatInr(stats.totalSales)}</div>
            <div className="text-[11px] text-emerald-700 mt-0.5">{stats.billCount} bills • Avg {formatInr(stats.avgBill)}</div>
          </div>

          <div className="p-3 rounded-xl bg-amber-50 border border-amber-200">
            <div className="flex items-center justify-between text-[11px] font-bold text-amber-800">
              <span>Cash vs Digital</span>
              <Banknote className="w-4 h-4" />
            </div>
            <div className="text-sm font-black text-amber-950 mt-1.5 font-mono">
              Cash: {formatInr(stats.cashSales)}
            </div>
            <div className="text-[11px] font-bold text-amber-800 font-mono mt-0.5 flex items-center gap-1">
              <Smartphone className="w-3 h-3" /> UPI/Card: {formatInr(stats.digitalSales)}
            </div>
          </div>

          <div className="p-3 rounded-xl bg-blue-50 border border-blue-200">
            <div className="flex items-center justify-between text-[11px] font-bold text-blue-800">
              <span>Live Floor / KOT</span>
              <UtensilsCrossed className="w-4 h-4" />
            </div>
            <div className="text-xl font-black text-blue-950 mt-1 font-mono">
              {stats.occupiedTables} <span className="text-xs font-semibold">Tables</span>
            </div>
            <div className="text-[11px] text-blue-700 mt-0.5">{stats.activeKots} active KOT(s)</div>
          </div>

          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200">
            <div className="flex items-center justify-between text-[11px] font-bold text-rose-800">
              <span>Alerts &amp; Khata</span>
              <AlertTriangle className="w-4 h-4" />
            </div>
            <div className="text-sm font-black text-rose-950 mt-1.5 font-mono">
              {stats.lowStockCount} Low Stock
            </div>
            <div className="text-[11px] font-bold text-rose-800 font-mono mt-0.5 flex items-center gap-1">
              <Users className="w-3 h-3" /> Dues: {formatInr(stats.customerDues)}
            </div>
          </div>
        </div>

        {/* 1-Tap Quick Management Actions */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
          <button
            type="button"
            onClick={async () => {
              const res = await exportFullMasterExcelWorkbook();
              onToast('success', 'Master Excel Ready', `${res.filename} (${res.sheets} sheets)`);
            }}
            className="p-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4" /> Export Excel
          </button>
          <button
            type="button"
            onClick={() => {
              onClose();
              onNavigate('products');
            }}
            className="p-2.5 rounded-xl bg-[#F7F4EE] hover:bg-[#EFE9DF] text-[#1F1B16] border border-[#1F1B16]/15 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Receipt className="w-4 h-4" /> Edit Menu
          </button>
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenCashRegister();
            }}
            className="p-2.5 rounded-xl bg-[#F7F4EE] hover:bg-[#EFE9DF] text-[#1F1B16] border border-[#1F1B16]/15 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Calculator className="w-4 h-4" /> Cash Drawer
          </button>
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenReports();
            }}
            className="p-2.5 rounded-xl bg-[#F7F4EE] hover:bg-[#EFE9DF] text-[#1F1B16] border border-[#1F1B16]/15 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <BarChart3 className="w-4 h-4" /> CA Reports
          </button>
          <button
            type="button"
            onClick={() => {
              onClose();
              onNavigate('settings');
            }}
            className="p-2.5 rounded-xl bg-[#1F1B16] hover:bg-[#332D26] text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer col-span-2 sm:col-span-1"
          >
            <Settings className="w-4 h-4" /> Settings
          </button>
        </div>

        {/* Recent Today's Bills with 1-Tap Silent Reprint */}
        <div className="border border-[#1F1B16]/12 rounded-xl overflow-hidden bg-white">
          <div className="px-3 py-2 bg-[#F7F4EE] border-b border-[#1F1B16]/10 flex items-center justify-between">
            <span className="text-xs font-bold text-[#1F1B16]">Today&apos;s Recent Bills (1-Tap Silent Print)</span>
            <button
              type="button"
              onClick={() => {
                onClose();
                onNavigate('sales');
              }}
              className="text-[11px] font-bold text-[#0066FF] hover:underline cursor-pointer"
            >
              View All Sales →
            </button>
          </div>
          {stats.todaysInvoices.length === 0 ? (
            <div className="p-6 text-center text-xs text-[#7B7266]">No bills generated today yet.</div>
          ) : (
            <div className="divide-y divide-[#1F1B16]/10 max-h-56 overflow-y-auto">
              {stats.todaysInvoices.map((inv) => (
                <div key={inv.id} className="px-3 py-2 flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <div className="font-bold text-[#1F1B16] truncate">
                      {inv.invoiceNumber} • {inv.customerName || 'Walk-in'}
                    </div>
                    <div className="text-[11px] text-[#7B7266]">
                      {inv.time} • {inv.paymentMode}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-mono font-bold text-[#1F1B16]">{formatInr(inv.netPayable)}</span>
                    <button
                      type="button"
                      onClick={async () => {
                        await triggerInvoicePrint(inv, shopProfile, printSettings);
                        onToast('success', 'Print Triggered', `Sent ${inv.invoiceNumber} silently.`);
                      }}
                      className="px-2.5 py-1 bg-[#EFE9DF] hover:bg-[#E4DBCC] text-[#1F1B16] rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <Printer className="w-3 h-3" /> Print
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
};
