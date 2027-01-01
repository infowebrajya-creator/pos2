import React, { useEffect, useState, useMemo, useCallback } from 'react';
import {
  Smartphone,
  Printer,
  RefreshCw,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Wifi,
  Trash2,
  QrCode,
  ChefHat
} from 'lucide-react';
import {
  fetchRecentRemotePrintJobs,
  reprintRemoteJobOnPc,
  flushPendingRemotePrintJobs,
  clearRemotePrintJobs,
  isPrintServerEnabled,
  setPrintServerEnabled,
  type RemotePrintJobRow
} from '../../lib/remotePrint';
import {
  getTableQrOrders,
  updateTableQrOrderStatus,
  type TableQrOrder
} from '../../lib/qrOrders';
import { useKotStore } from '../../store/useKotStore';
import { triggerKotPrint } from '../../lib/print';
import { useSalesStore } from '../../store/useSalesStore';
import { useSettingsStore } from '../../store/useSettingsStore';
import { formatCurrency } from '../../utils/formatters';

interface PhoneOrdersSectionProps {
  onToast: (type: 'success' | 'error' | 'info' | 'warning', title: string, description?: string, force?: boolean) => void;
}

function parseReceiptFallback(html?: string | null): {
  items: { name: string; amount: string }[];
  total: number | null;
} {
  if (!html || typeof DOMParser === 'undefined') return { items: [], total: null };
  try {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const items: { name: string; amount: string }[] = [];
    const rows = Array.from(doc.querySelectorAll('tbody tr'));
    for (const tr of rows) {
      const tds = tr.querySelectorAll('td');
      if (tds.length >= 2) {
        const name = (tds[0].textContent || '').replace(/\s+/g, ' ').trim();
        const amount = (tds[tds.length - 1].textContent || '').replace(/\s+/g, ' ').trim();
        if (name) items.push({ name, amount });
      }
    }
    let total: number | null = null;
    const grand = doc.querySelector('.tot-grand');
    if (grand) {
      const m = (grand.textContent || '').match(/([\d,.]+)\s*$/);
      if (m) {
        const parsed = Number(m[1].replace(/,/g, ''));
        if (Number.isFinite(parsed)) total = parsed;
      }
    }
    return { items, total };
  } catch {
    return { items: [], total: null };
  }
}

export const PhoneOrdersSection: React.FC<PhoneOrdersSectionProps> = ({ onToast }) => {
  const { invoices, loadInvoices } = useSalesStore();
  const { printSettings, billingSettings, shopProfile } = useSettingsStore();
  const [jobs, setJobs] = useState<RemotePrintJobRow[]>([]);
  const [qrOrders, setQrOrders] = useState<TableQrOrder[]>(() => getTableQrOrders());
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [filter, setFilter] = useState<'all' | 'pending' | 'printed'>('all');
  const [printingId, setPrintingId] = useState<string | null>(null);
  const [isPrintServer, setIsPrintServer] = useState<boolean>(() => isPrintServerEnabled());

  const loadJobs = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    const res = await fetchRecentRemotePrintJobs(80);
    if (res.error) {
      setErrorMsg(res.error);
    } else {
      setErrorMsg(null);
      setJobs(res.jobs);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadJobs();
    const timer = setInterval(() => {
      void loadJobs(true);
    }, 4000);
    const onRemoteStatus = () => {
      void loadJobs(true);
      void loadInvoices(true);
    };
    const onQrOrder = () => {
      setQrOrders(getTableQrOrders());
    };
    window.addEventListener('webrajya:remote-print-status', onRemoteStatus);
    window.addEventListener('webrajya:qr-order', onQrOrder);
    window.addEventListener('storage', onQrOrder);
    return () => {
      clearInterval(timer);
      window.removeEventListener('webrajya:remote-print-status', onRemoteStatus);
      window.removeEventListener('webrajya:qr-order', onQrOrder);
      window.removeEventListener('storage', onQrOrder);
    };
  }, [loadJobs]);

  const invoiceByNumber = useMemo(() => {
    const map = new Map<string, (typeof invoices)[number]>();
    for (const inv of invoices) {
      if (inv.invoiceNumber) map.set(inv.invoiceNumber, inv);
    }
    return map;
  }, [invoices]);

  const filteredJobs = useMemo(() => {
    return jobs.filter((j) => {
      if (filter === 'pending') return j.status === 'pending' || j.status === 'failed' || j.status === 'printing';
      if (filter === 'printed') return j.status === 'printed';
      return true;
    });
  }, [jobs, filter]);

  const stats = useMemo(() => {
    let pending = 0;
    let printed = 0;
    let totalAmount = 0;
    const seenInv = new Set<string>();
    for (const j of jobs) {
      if (j.status === 'pending' || j.status === 'failed' || j.status === 'printing') pending += 1;
      if (j.status === 'printed') printed += 1;
      if (j.invoice_number && !seenInv.has(j.invoice_number)) {
        seenInv.add(j.invoice_number);
        const inv = invoiceByNumber.get(j.invoice_number);
        if (inv) {
          totalAmount += Number(inv.netPayable || 0);
        } else {
          const fb = parseReceiptFallback(j.html_payload);
          if (fb.total !== null) totalAmount += fb.total;
        }
      }
    }
    return { total: jobs.length, pending, printed, totalAmount };
  }, [jobs, invoiceByNumber]);

  const handleReprint = async (job: RemotePrintJobRow) => {
    setPrintingId(job.id);
    try {
      const res = await reprintRemoteJobOnPc(job, printSettings);
      if (res.success) {
        onToast('success', 'Printed on Counter PC', `Order #${job.invoice_number || job.token_number || 'Phone Order'} sent to printer.`, true);
      } else {
        onToast('error', 'Print Failed', res.error || 'Check printer connection on Counter PC.');
      }
      await loadJobs(true);
    } finally {
      setPrintingId(null);
    }
  };

  const pendingQrOrders = useMemo(
    () => qrOrders.filter((o) => o.status === 'pending'),
    [qrOrders]
  );

  const handleAcceptQrOrder = async (order: TableQrOrder) => {
    const kot = await useKotStore.getState().createKot({
      orderType: 'dine_in',
      tableId: order.tableId || undefined,
      tableName: order.tableName,
      station: 'Kitchen',
      notes: order.notes,
      items: order.items.map((it, idx) => ({
        id: `qri_${Date.now()}_${idx}`,
        productId: it.productId,
        productName: it.productName,
        qty: it.qty,
        station: 'Kitchen',
        cookingNote: order.notes,
      })),
    });
    updateTableQrOrderStatus(order.id, 'accepted');
    setQrOrders(getTableQrOrders());
    if (billingSettings?.enableKotSystem === true) {
      void triggerKotPrint(kot, shopProfile, printSettings);
    }
    onToast('success', 'QR Order Sent to Kitchen', `${order.tableName} • ${kot.kotNumber} created.`, true);
  };

  return (
    <div className="max-w-6xl mx-auto space-y-4 font-sans text-[#1F1B16] pb-24 md:pb-8">
      {/* Incoming Table QR Self-Orders (when Table QR Ordering is ON) */}
      {billingSettings?.enableTableQrOrdering === true && pendingQrOrders.length > 0 && (
        <div className="bg-[#FFFBEB] border-2 border-amber-400 rounded-2xl p-4 space-y-3 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-amber-900 font-bold text-sm">
              <QrCode className="w-4 h-4 text-amber-700" />
              <span>Incoming Table QR Orders ({pendingQrOrders.length})</span>
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {pendingQrOrders.map((order) => (
              <div key={order.id} className="bg-white border border-amber-200 rounded-xl p-3 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-black text-[#111827]">{order.tableName}{order.customerName ? ` • ${order.customerName}` : ''}</span>
                  <span className="font-mono font-bold text-emerald-800">{formatCurrency(order.totalAmount)}</span>
                </div>
                <div className="text-xs text-[#374151] space-y-0.5">
                  {order.items.map((it, idx) => (
                    <div key={idx} className="flex justify-between">
                      <span>{it.qty} × {it.productName}</span>
                      <span className="font-mono">₹{(it.qty * it.unitRate).toFixed(0)}</span>
                    </div>
                  ))}
                  {order.notes && <div className="text-[11px] text-amber-800 italic">Note: {order.notes}</div>}
                </div>
                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => void handleAcceptQrOrder(order)}
                    className="flex-1 h-8 px-3 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <ChefHat className="w-3.5 h-3.5" /> Accept &amp; Send KOT
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      updateTableQrOrderStatus(order.id, 'dismissed');
                      setQrOrders(getTableQrOrders());
                    }}
                    className="h-8 px-3 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold cursor-pointer"
                  >
                    Dismiss
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Header + Print Server Toggle */}
      <div className="bg-[#FDFBF7] border border-[#1F1B16]/12 rounded-2xl p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-xs">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-[#B45309] text-white flex items-center justify-center shrink-0">
            <Smartphone className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-[#1F1B16]">Phone Orders (Live Counter Queue)</h2>
            <p className="text-xs text-[#7B7266] mt-0.5">
              Orders sent from waiter/staff phones appear here automatically and print on the Counter PC.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <label className="flex items-center gap-2.5 px-3 py-2 bg-[#F7F4EE] border border-[#1F1B16]/12 rounded-xl cursor-pointer">
            <Wifi className={`w-4 h-4 ${isPrintServer ? 'text-[#15803D]' : 'text-[#7B7266]'}`} />
            <span className="text-xs font-semibold text-[#1F1B16]">This PC is Print Server</span>
            <input
              type="checkbox"
              checked={isPrintServer}
              onChange={(e) => {
                const next = e.target.checked;
                setPrintServerEnabled(next);
                setIsPrintServer(next);
                if (next) {
                  void flushPendingRemotePrintJobs(printSettings).then(() => loadJobs(true));
                }
                onToast(
                  next ? 'success' : 'info',
                  next ? 'Print Server ON' : 'Print Server OFF',
                  next ? 'Phone orders will auto-print on this PC.' : 'Auto-print disabled on this PC.',
                  true
                );
              }}
              className="w-4 h-4 accent-[#B45309] cursor-pointer"
            />
          </label>

          <button
            type="button"
            onClick={() => void loadJobs()}
            className="px-3.5 py-2 bg-[#1F1B16] hover:bg-[#2E2821] text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>

          {jobs.length > 0 && (
            <button
              type="button"
              onClick={async () => {
                const hasTest = jobs.some((j) => j.invoice_number === 'TEST-REMOTE');
                const res = await clearRemotePrintJobs(hasTest ? 'test' : 'all');
                if (res.success) {
                  onToast('success', hasTest ? 'Cleared Test Jobs' : 'Cleared Print Queue', 'Phone Orders queue updated.', true);
                  await loadJobs(true);
                } else {
                  onToast('error', 'Clear Failed', res.error || 'Could not clear print queue.');
                }
              }}
              className="px-3 py-2 bg-[#FDFBF7] hover:bg-red-50 border border-[#1F1B16]/15 hover:border-red-200 text-[#5E554A] hover:text-red-700 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{jobs.some((j) => j.invoice_number === 'TEST-REMOTE') ? 'Clear Test Jobs' : 'Clear Queue'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Stats Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-[#FDFBF7] border border-[#1F1B16]/10 rounded-xl p-3.5">
          <div className="text-[11px] font-semibold text-[#7B7266] uppercase">Phone Orders (24h)</div>
          <div className="text-xl font-bold text-[#1F1B16] mt-0.5">{stats.total}</div>
        </div>
        <div className="bg-[#FDFBF7] border border-[#1F1B16]/10 rounded-xl p-3.5">
          <div className="text-[11px] font-semibold text-[#7B7266] uppercase">Phone Sales</div>
          <div className="text-xl font-bold text-[#B45309] mt-0.5">{formatCurrency(stats.totalAmount)}</div>
        </div>
        <div className="bg-[#FDFBF7] border border-[#1F1B16]/10 rounded-xl p-3.5">
          <div className="text-[11px] font-semibold text-[#7B7266] uppercase">Printed</div>
          <div className="text-xl font-bold text-[#15803D] mt-0.5">{stats.printed}</div>
        </div>
        <div className="bg-[#FDFBF7] border border-[#1F1B16]/10 rounded-xl p-3.5">
          <div className="text-[11px] font-semibold text-[#7B7266] uppercase">Pending / Failed</div>
          <div className={`text-xl font-bold mt-0.5 ${stats.pending > 0 ? 'text-amber-600' : 'text-[#1F1B16]'}`}>
            {stats.pending}
          </div>
        </div>
      </div>

      {/* Filter Pills */}
      <div className="flex flex-wrap items-center gap-2">
        {[
          { id: 'all' as const, label: `All (${stats.total})` },
          { id: 'pending' as const, label: `Pending / Failed (${stats.pending})` },
          { id: 'printed' as const, label: `Printed (${stats.printed})` }
        ].map((pill) => (
          <button
            key={pill.id}
            type="button"
            onClick={() => setFilter(pill.id)}
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold cursor-pointer transition-colors ${
              filter === pill.id
                ? 'bg-[#1F1B16] text-white'
                : 'bg-[#FDFBF7] border border-[#1F1B16]/15 text-[#5E554A] hover:bg-[#F7F4EE]'
            }`}
          >
            {pill.label}
          </button>
        ))}
      </div>

      {errorMsg && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-xl text-xs text-red-800 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>
            {errorMsg.includes('print_jobs')
              ? 'print_jobs table not found in Supabase. Run setupsql/18_print_jobs.sql in Supabase SQL Editor.'
              : errorMsg}
          </span>
        </div>
      )}

      {/* Orders List */}
      {filteredJobs.length === 0 ? (
        <div className="bg-[#FDFBF7] border border-[#1F1B16]/10 rounded-2xl p-10 text-center space-y-2">
          <Smartphone className="w-8 h-8 text-[#7B7266] mx-auto opacity-60" />
          <div className="text-sm font-semibold text-[#1F1B16]">No phone orders yet</div>
          <p className="text-xs text-[#7B7266] max-w-md mx-auto">
            On your phone, turn ON <strong>Settings → Print → 2. Phone-to-PC Print → Send Prints to Counter PC</strong>, then place an order and tap <strong>Paid, send bill</strong>.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {filteredJobs.map((job) => {
            const matchedInv = job.invoice_number ? invoiceByNumber.get(job.invoice_number) : undefined;
            const fallback = !matchedInv || !matchedInv.items?.length ? parseReceiptFallback(job.html_payload) : null;
            const displayItems = matchedInv && matchedInv.items?.length > 0
              ? matchedInv.items.map((it) => ({
                  name: `${it.productName} × ${it.qty}`,
                  amount: formatCurrency(it.qty * it.unitRate)
                }))
              : (fallback?.items || []);
            const displayTotal = matchedInv
              ? formatCurrency(matchedInv.netPayable)
              : fallback?.total !== null && fallback?.total !== undefined
              ? formatCurrency(fallback.total)
              : '';
            const timeLabel = job.created_at
              ? new Date(job.created_at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })
              : '';
            const isPrinted = job.status === 'printed';
            const isFailed = job.status === 'failed';

            return (
              <div
                key={job.id}
                className="bg-[#FDFBF7] border border-[#1F1B16]/12 rounded-2xl p-4 flex flex-col justify-between gap-3 shadow-2xs"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-bold text-[#1F1B16]">
                          {job.invoice_number ? `#${job.invoice_number}` : 'Phone Order'}
                        </span>
                        {job.token_number ? (
                          <span className="px-2 py-0.5 rounded-md bg-[#1F1B16] text-white text-[11px] font-bold">
                            TOKEN #{job.token_number}
                          </span>
                        ) : null}
                        <span className="px-2 py-0.5 rounded-md bg-[#F7F4EE] border border-[#1F1B16]/12 text-[10px] font-semibold text-[#5E554A]">
                          {job.job_type === 'kot' ? 'KOT' : 'BILL'} • {job.source_device || 'Phone'}
                        </span>
                      </div>
                      <div className="text-[11px] text-[#7B7266] mt-0.5">
                        {timeLabel}
                        {matchedInv ? ` • ${matchedInv.paymentMode}` : ''}
                      </div>
                    </div>

                    <span
                      className={`px-2.5 py-1 rounded-full text-[11px] font-bold inline-flex items-center gap-1 shrink-0 ${
                        isPrinted
                          ? 'bg-emerald-50 text-[#15803D] border border-emerald-200'
                          : isFailed
                          ? 'bg-red-50 text-red-700 border border-red-200'
                          : 'bg-amber-50 text-amber-800 border border-amber-200'
                      }`}
                    >
                      {isPrinted ? (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      ) : isFailed ? (
                        <AlertTriangle className="w-3.5 h-3.5" />
                      ) : (
                        <Clock className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {isPrinted ? 'Printed' : isFailed ? 'Failed' : job.status === 'printing' ? 'Printing...' : 'Pending'}
                      </span>
                    </span>
                  </div>

                  {displayItems.length > 0 && (
                    <div className="bg-[#F7F4EE] rounded-xl p-2.5 text-xs space-y-1">
                      {displayItems.slice(0, 5).map((it, idx) => (
                        <div key={idx} className="flex justify-between gap-2 text-[#1F1B16]">
                          <span className="truncate font-medium">
                            {it.name}
                          </span>
                          <span className="font-mono font-semibold shrink-0">
                            {it.amount}
                          </span>
                        </div>
                      ))}
                      {displayItems.length > 5 && (
                        <div className="text-[11px] text-[#7B7266]">
                          +{displayItems.length - 5} more item(s)
                        </div>
                      )}
                    </div>
                  )}

                  {isFailed && job.error_message && (
                    <div className="text-[11px] text-red-700 bg-red-50 px-2.5 py-1.5 rounded-lg">
                      {job.error_message}
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#1F1B16]/10">
                  <div className="text-sm font-bold text-[#1F1B16]">
                    {displayTotal}
                  </div>
                  <button
                    type="button"
                    disabled={printingId === job.id}
                    onClick={() => void handleReprint(job)}
                    className="px-3.5 py-1.5 bg-[#B45309] hover:bg-[#92400E] disabled:opacity-50 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>{printingId === job.id ? 'Printing...' : isPrinted ? 'Reprint on PC' : 'Print Now'}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
