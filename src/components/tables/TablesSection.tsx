import React, { useEffect, useMemo, useState } from 'react';
import {
  UtensilsCrossed, ShoppingBag, Bike, Plus, Users, Clock,
  ArrowRightLeft, Trash2, CheckCircle2, Receipt
} from 'lucide-react';
import { useTableStore } from '../../store/useTableStore';
import { useBillingStore } from '../../store/useBillingStore';
import type { DiningTable, OrderType } from '../../types';

interface TablesSectionProps {
  onOpenOrderScreen: () => void;
}

export const TablesSection: React.FC<TablesSectionProps> = ({ onOpenOrderScreen }) => {
  const { tables, loadTables, seedDemoTables, addTable, deleteTable, setActiveTable, transferTable } = useTableStore();
  const { openTableOrder, setOrderContext, switchCart } = useBillingStore();

  const [selectedArea, setSelectedArea] = useState<string>('All');
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newArea, setNewArea] = useState('Main Hall');
  const [newCapacity, setNewCapacity] = useState(4);

  const [transferSourceId, setTransferSourceId] = useState<string | null>(null);

  useEffect(() => {
    void loadTables();
  }, [loadTables]);

  const areas = useMemo(() => {
    const unique = Array.from(new Set(tables.map((t) => t.area || 'Main Hall')));
    return ['All', ...unique];
  }, [tables]);

  const filteredTables = useMemo(() => {
    if (selectedArea === 'All') return tables;
    return tables.filter((t) => (t.area || 'Main Hall') === selectedArea);
  }, [tables, selectedArea]);

  const stats = useMemo(() => {
    const available = tables.filter((t) => t.status === 'available').length;
    const occupied = tables.filter((t) => t.status === 'occupied').length;
    const billed = tables.filter((t) => t.status === 'billed').length;
    return { total: tables.length, available, occupied, billed };
  }, [tables]);

  const handleSelectTable = async (table: DiningTable) => {
    if (transferSourceId) {
      if (transferSourceId !== table.id && table.status === 'available') {
        await transferTable(transferSourceId, table.id);
      }
      setTransferSourceId(null);
      return;
    }

    setActiveTable(table.id);
    openTableOrder({
      id: table.id,
      name: table.name,
      waiterName: table.waiterName,
      guestCount: table.guestCount || table.capacity
    });
    onOpenOrderScreen();
  };

  const handleQuickOrder = (type: OrderType) => {
    setActiveTable(null);
    switchCart('cart_1');
    setOrderContext({
      orderType: type,
      tableId: null,
      tableName: type === 'takeaway' ? 'Takeaway' : 'Delivery'
    });
    onOpenOrderScreen();
  };

  const handleCreateTable = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    await addTable({ name: newName, area: newArea, capacity: newCapacity });
    setNewName('');
    setIsAddOpen(false);
  };

  const getElapsedMinutes = (iso?: string) => {
    if (!iso) return 0;
    return Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60000));
  };

  return (
    <div className="max-w-7xl mx-auto p-4 lg:p-6 space-y-5">
      {/* Top Bar: Restaurant Floor Header + Quick Order Actions */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
        <div>
          <h2 className="text-lg font-extrabold text-[#10213F] flex items-center gap-2">
            <UtensilsCrossed className="w-5 h-5 text-[#2161E8]" />
            Dining Floor &amp; Tables
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {stats.available} Available • {stats.occupied} Running • {stats.billed} Billed • {stats.total} Total Tables
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => handleQuickOrder('takeaway')}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-xs font-bold cursor-pointer transition-colors"
          >
            <ShoppingBag className="w-4 h-4" />
            New Takeaway
          </button>

          <button
            type="button"
            onClick={() => handleQuickOrder('delivery')}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 text-xs font-bold cursor-pointer transition-colors"
          >
            <Bike className="w-4 h-4" />
            New Delivery
          </button>

          <button
            type="button"
            onClick={() => setIsAddOpen((v) => !v)}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#2161E8] hover:bg-[#194FC5] text-white text-xs font-bold cursor-pointer transition-colors"
          >
            <Plus className="w-4 h-4" />
            Add Table
          </button>
        </div>
      </div>

      {/* Transfer Banner */}
      {transferSourceId && (
        <div className="bg-blue-50 border border-blue-200 rounded-xl px-4 py-2.5 flex items-center justify-between text-xs font-bold text-blue-900">
          <span>
            Select an <strong>Available</strong> table to transfer{' '}
            <strong>{tables.find((t) => t.id === transferSourceId)?.name}</strong> to.
          </span>
          <button
            type="button"
            onClick={() => setTransferSourceId(null)}
            className="px-2.5 py-1 rounded-lg bg-white border border-blue-200 text-blue-700 hover:bg-blue-100 cursor-pointer"
          >
            Cancel
          </button>
        </div>
      )}

      {/* Add Table Form */}
      {isAddOpen && (
        <form
          onSubmit={handleCreateTable}
          className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex flex-wrap items-end gap-3"
        >
          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1">Table Name</label>
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="e.g. T-11 or VIP-1"
              className="px-3 py-2 rounded-lg border border-slate-300 text-xs font-semibold w-40"
              required
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1">Area / Floor</label>
            <input
              type="text"
              value={newArea}
              onChange={(e) => setNewArea(e.target.value)}
              placeholder="Main Hall / AC / Garden"
              className="px-3 py-2 rounded-lg border border-slate-300 text-xs font-semibold w-44"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1">Seats</label>
            <input
              type="number"
              min={1}
              max={24}
              value={newCapacity}
              onChange={(e) => setNewCapacity(Number(e.target.value) || 4)}
              className="px-3 py-2 rounded-lg border border-slate-300 text-xs font-semibold w-24"
            />
          </div>
          <button
            type="submit"
            className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
          >
            Save Table
          </button>
          <button
            type="button"
            onClick={() => setIsAddOpen(false)}
            className="px-3 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
          >
            Cancel
          </button>
        </form>
      )}

      {/* Area Filter Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {areas.map((area) => (
          <button
            key={area}
            type="button"
            onClick={() => setSelectedArea(area)}
            className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-colors cursor-pointer shrink-0 ${
              selectedArea === area
                ? 'bg-[#10213F] text-white'
                : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
            }`}
          >
            {area}
          </button>
        ))}
      </div>

      {/* Tables Grid */}
      {filteredTables.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-3">
          <UtensilsCrossed className="w-8 h-8 text-slate-400 mx-auto" />
          <div className="text-sm font-bold text-slate-800">No dining tables configured</div>
          <p className="text-xs text-slate-500">Add a table above or load 8 demo tables (Main Hall, AC Lounge, Outdoor).</p>
          <button
            type="button"
            onClick={() => void seedDemoTables()}
            className="px-4 py-2 rounded-lg bg-[#B45309] hover:bg-[#92400E] text-white text-xs font-bold cursor-pointer transition-colors"
          >
            Load Demo Tables
          </button>
        </div>
      ) : (
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3.5">
        {filteredTables.map((table) => {
          const isOccupied = table.status === 'occupied';
          const isBilled = table.status === 'billed';
          const isAvailable = table.status === 'available';

          const cardStyle = isOccupied
            ? 'bg-amber-50 border-amber-300 hover:border-amber-500'
            : isBilled
            ? 'bg-indigo-50 border-indigo-300 hover:border-indigo-500'
            : 'bg-white border-slate-200 hover:border-[#2161E8]';

          const badgeStyle = isOccupied
            ? 'bg-amber-200 text-amber-900'
            : isBilled
            ? 'bg-indigo-200 text-indigo-900'
            : 'bg-emerald-100 text-emerald-800';

          return (
            <div
              key={table.id}
              onClick={() => void handleSelectTable(table)}
              className={`relative rounded-2xl border-2 p-4 transition-all cursor-pointer shadow-xs flex flex-col justify-between min-h-[148px] ${cardStyle} ${
                transferSourceId === table.id ? 'ring-2 ring-blue-600' : ''
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-base font-black text-[#10213F]">{table.name}</span>
                  <div className="text-[11px] font-semibold text-slate-500">{table.area}</div>
                </div>
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${badgeStyle}`}>
                  {isOccupied ? 'Running' : isBilled ? 'Billed' : 'Free'}
                </span>
              </div>

              <div className="my-2 space-y-1">
                {isOccupied || isBilled ? (
                  <>
                    <div className="text-lg font-black text-[#10213F] tabular-nums">
                      ₹{(table.runningTotal || 0).toFixed(0)}
                    </div>
                    <div className="flex items-center gap-2 text-[11px] text-slate-600 font-semibold">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {getElapsedMinutes(table.occupiedAt)}m
                      </span>
                      {table.waiterName && <span className="truncate">• {table.waiterName}</span>}
                    </div>
                  </>
                ) : (
                  <div className="flex items-center gap-1.5 text-xs text-slate-500 font-semibold pt-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                    <span>Tap to start order</span>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-slate-200/70 text-[11px] text-slate-500 font-semibold">
                <span className="inline-flex items-center gap-1">
                  <Users className="w-3.5 h-3.5" />
                  {table.capacity} Seats
                </span>

                <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                  {(isOccupied || isBilled) && (
                    <button
                      type="button"
                      title="Transfer Table"
                      onClick={() => setTransferSourceId(table.id)}
                      className="p-1 rounded-md hover:bg-white text-slate-600 cursor-pointer"
                    >
                      <ArrowRightLeft className="w-3.5 h-3.5" />
                    </button>
                  )}
                  {isBilled && (
                    <span title="Bill Printed" className="p-1 text-indigo-600">
                      <Receipt className="w-3.5 h-3.5" />
                    </span>
                  )}
                  {isAvailable && (
                    <button
                      type="button"
                      title="Remove Table"
                      onClick={() => void deleteTable(table.id)}
                      className="p-1 rounded-md hover:bg-rose-50 text-slate-400 hover:text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
      )}
    </div>
  );
};
