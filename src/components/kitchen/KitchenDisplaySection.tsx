import React, { useEffect, useMemo, useState } from 'react';
import { Flame, Clock, CheckCircle2, ChefHat, Printer, RefreshCw } from 'lucide-react';
import { useKotStore } from '../../store/useKotStore';
import type { KOT, KitchenStation, KotStatus } from '../../types';

const STATIONS: ('All' | KitchenStation)[] = ['All', 'Kitchen', 'Tandoor', 'Bar', 'Beverage', 'Dessert'];

export const KitchenDisplaySection: React.FC = () => {
  const { kots, loadKots, updateKotStatus, updateKotItemStatus } = useKotStore();
  const [selectedStation, setSelectedStation] = useState<'All' | KitchenStation>('All');
  const [showCompleted, setShowCompleted] = useState(false);

  useEffect(() => {
    void loadKots();
  }, [loadKots]);

  const filteredKots = useMemo(() => {
    return kots.filter((k) => {
      if (!showCompleted && (k.status === 'served' || k.status === 'cancelled')) return false;
      if (selectedStation !== 'All' && k.station !== selectedStation) return false;
      return true;
    });
  }, [kots, selectedStation, showCompleted]);

  const getElapsedMinutes = (iso: string) =>
    Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60000));

  const printKotTicket = (kot: KOT) => {
    const win = window.open('', '_blank', 'width=360,height=600');
    if (!win) return;
    const rows = kot.items
      .map(
        (it) => `
        <div style="display:flex;justify-content:space-between;font-size:15px;font-weight:bold;margin:6px 0;">
          <span>${it.productName}${it.variantName ? ` (${it.variantName})` : ''}</span>
          <span>x${it.qty}</span>
        </div>
        ${it.addons && it.addons.length ? `<div style="font-size:12px;color:#333;margin-left:8px;">+ ${it.addons.map((a) => a.name).join(', ')}</div>` : ''}
        ${it.cookingNote ? `<div style="font-size:12px;font-style:italic;margin-left:8px;">Note: ${it.cookingNote}</div>` : ''}
      `
      )
      .join('');
    win.document.write(`
      <html><body style="font-family:monospace;padding:12px;width:280px;">
        <h2 style="margin:0;text-align:center;">KITCHEN ORDER TICKET</h2>
        <div style="text-align:center;font-weight:bold;margin:4px 0;">${kot.kotNumber} • ${kot.station.toUpperCase()}</div>
        <hr/>
        <div style="font-size:13px;"><strong>Type:</strong> ${kot.orderType.toUpperCase()} ${kot.tableName ? `(${kot.tableName})` : ''}</div>
        ${kot.waiterName ? `<div style="font-size:13px;"><strong>Waiter:</strong> ${kot.waiterName}</div>` : ''}
        <div style="font-size:12px;"><strong>Time:</strong> ${new Date(kot.createdAt).toLocaleTimeString()}</div>
        <hr/>
        ${rows}
        ${kot.notes ? `<hr/><div style="font-size:12px;"><strong>Order Note:</strong> ${kot.notes}</div>` : ''}
      </body></html>
    `);
    win.document.close();
    win.focus();
    win.print();
  };

  const statusBadge = (status: KotStatus) => {
    switch (status) {
      case 'sent':
        return 'bg-rose-100 text-rose-800 border-rose-200';
      case 'preparing':
        return 'bg-amber-100 text-amber-800 border-amber-200';
      case 'ready':
        return 'bg-emerald-100 text-emerald-800 border-emerald-200';
      case 'served':
        return 'bg-slate-100 text-slate-600 border-slate-200';
      default:
        return 'bg-slate-100 text-slate-500 border-slate-200';
    }
  };

  return (
    <div className="max-w-7xl mx-auto p-4 lg:p-6 space-y-5">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
        <div>
          <h2 className="text-lg font-extrabold text-[#10213F] flex items-center gap-2">
            <ChefHat className="w-5 h-5 text-[#2161E8]" />
            Kitchen Display System (KDS / KOT)
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {filteredKots.length} active ticket{filteredKots.length === 1 ? '' : 's'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-1.5 text-xs font-bold text-slate-600 px-3 py-1.5 rounded-xl bg-slate-100 cursor-pointer">
            <input
              type="checkbox"
              checked={showCompleted}
              onChange={(e) => setShowCompleted(e.target.checked)}
              className="rounded"
            />
            Show Served
          </label>
          <button
            type="button"
            onClick={() => void loadKots()}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh
          </button>
        </div>
      </div>

      {/* Station Filter Pills */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {STATIONS.map((st) => (
          <button
            key={st}
            type="button"
            onClick={() => setSelectedStation(st)}
            className={`px-3.5 py-1.5 rounded-full text-xs font-bold cursor-pointer shrink-0 transition-colors ${
              selectedStation === st
                ? 'bg-[#10213F] text-white'
                : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
            }`}
          >
            {st}
          </button>
        ))}
      </div>

      {filteredKots.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center space-y-2">
          <Flame className="w-10 h-10 text-slate-300 mx-auto" />
          <h3 className="text-sm font-extrabold text-slate-700">No Active Kitchen Tickets</h3>
          <p className="text-xs text-slate-500">
            Send an order to the kitchen from the Order / Billing screen to see KOT tickets here.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredKots.map((kot) => {
            const mins = getElapsedMinutes(kot.createdAt);
            const isDelayed = mins >= 15 && kot.status !== 'ready' && kot.status !== 'served';

            return (
              <div
                key={kot.id}
                className={`bg-white rounded-2xl border-2 p-4 shadow-xs flex flex-col justify-between space-y-3 ${
                  isDelayed ? 'border-rose-400' : 'border-slate-200'
                }`}
              >
                <div>
                  {/* Header */}
                  <div className="flex items-start justify-between gap-2 pb-2.5 border-b border-slate-100">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-black text-[#10213F]">{kot.kotNumber}</span>
                        <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                          {kot.orderType === 'dine_in'
                            ? `Table ${kot.tableName || ''}`
                            : kot.orderType.toUpperCase()}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 font-semibold mt-0.5 flex items-center gap-2">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          {mins}m ago
                        </span>
                        <span>• {kot.station}</span>
                        {kot.waiterName && <span>• {kot.waiterName}</span>}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase border ${statusBadge(kot.status)}`}>
                        {kot.status}
                      </span>
                      <button
                        type="button"
                        onClick={() => printKotTicket(kot)}
                        title="Print KOT"
                        className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
                      >
                        <Printer className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Items */}
                  <div className="py-2 space-y-2">
                    {kot.items.map((item) => (
                      <div
                        key={item.id}
                        onClick={() =>
                          void updateKotItemStatus(
                            kot.id,
                            item.id,
                            item.status === 'ready' ? 'preparing' : 'ready'
                          )
                        }
                        className={`flex items-start justify-between gap-2 p-2 rounded-xl border cursor-pointer transition-colors ${
                          item.status === 'ready'
                            ? 'bg-emerald-50/70 border-emerald-200 line-through text-slate-400'
                            : 'bg-slate-50/70 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-extrabold text-slate-800">
                            {item.productName}
                            {item.variantName ? ` (${item.variantName})` : ''}
                          </div>
                          {item.addons && item.addons.length > 0 && (
                            <div className="text-[11px] text-slate-500">
                              + {item.addons.map((a) => a.name).join(', ')}
                            </div>
                          )}
                          {item.cookingNote && (
                            <div className="text-[11px] text-amber-700 font-semibold italic">
                              Note: {item.cookingNote}
                            </div>
                          )}
                        </div>
                        <span className="text-sm font-black text-[#10213F] shrink-0">x{item.qty}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Action Buttons */}
                <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
                  {kot.status === 'sent' && (
                    <button
                      type="button"
                      onClick={() => void updateKotStatus(kot.id, 'preparing')}
                      className="flex-1 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-extrabold cursor-pointer"
                    >
                      Start Preparing
                    </button>
                  )}
                  {(kot.status === 'sent' || kot.status === 'preparing') && (
                    <button
                      type="button"
                      onClick={() => void updateKotStatus(kot.id, 'ready')}
                      className="flex-1 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold cursor-pointer flex items-center justify-center gap-1"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Mark Ready
                    </button>
                  )}
                  {kot.status === 'ready' && (
                    <button
                      type="button"
                      onClick={() => void updateKotStatus(kot.id, 'served')}
                      className="flex-1 py-2 rounded-xl bg-[#10213F] hover:bg-[#192F56] text-white text-xs font-extrabold cursor-pointer"
                    >
                      Mark Served
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
