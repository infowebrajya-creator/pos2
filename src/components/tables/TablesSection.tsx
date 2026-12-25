import React, { useEffect, useMemo, useState } from 'react';
import {
  UtensilsCrossed, ShoppingBag, Bike, Plus, Users, Clock,
  ArrowRightLeft, Trash2, Receipt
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
    <div className="w-full p-2 sm:p-4 bg-[#F7F4EE] text-[#1F1B16] space-y-4">
      {/* Top Bar: Dining Floor Header + Quick Order Actions */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-[#FDFBF7] px-4 py-3.5 rounded-xl border border-[#1F1B16]/10 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
        <div>
          <h2 className="text-[16px] font-semibold text-[#1F1B16] flex items-center gap-2">
            <UtensilsCrossed className="w-4 h-4 text-[#5E554A]" strokeWidth={1.5} />
            <span>Dining floor</span>
          </h2>
          <p className="text-[12px] text-[#7B7266] mt-0.5 tabular-nums">
            {stats.available} available · {stats.occupied} running · {stats.billed} billed · {stats.total} total
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => handleQuickOrder('takeaway')}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#F7F4EE] hover:bg-[#EFE9DF] text-[#1F1B16] border border-[#1F1B16]/10 text-[13px] font-medium cursor-pointer transition-colors"
          >
            <ShoppingBag className="w-4 h-4 text-[#5E554A]" strokeWidth={1.5} />
            <span>New takeaway</span>
          </button>

          <button
            type="button"
            onClick={() => handleQuickOrder('delivery')}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#F7F4EE] hover:bg-[#EFE9DF] text-[#1F1B16] border border-[#1F1B16]/10 text-[13px] font-medium cursor-pointer transition-colors"
          >
            <Bike className="w-4 h-4 text-[#5E554A]" strokeWidth={1.5} />
            <span>New delivery</span>
          </button>

          <button
            type="button"
            onClick={() => setIsAddOpen((v) => !v)}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#B45309] hover:bg-[#92400E] text-white text-[13px] font-medium cursor-pointer transition-colors"
          >
            <Plus className="w-4 h-4" strokeWidth={1.5} />
            <span>Add table</span>
          </button>
        </div>
      </div>

      {/* Transfer Banner */}
      {transferSourceId && (
        <div className="bg-[#FDFBF7] border border-[#B45309]/35 rounded-xl px-4 py-2.5 flex items-center justify-between text-[13px] text-[#1F1B16]">
          <span>
            Select an available table to transfer{' '}
            <strong className="font-medium">{tables.find((t) => t.id === transferSourceId)?.name}</strong>
          </span>
          <button
            type="button"
            onClick={() => setTransferSourceId(null)}
            className="px-3 py-1 rounded-lg bg-[#F7F4EE] border border-[#1F1B16]/10 text-[12px] font-medium text-[#5E554A] hover:text-[#1F1B16] cursor-pointer transition-colors"
          >
            Cancel
          </button>
        </div>
      )}

      {/* Add Table Form */}
      {isAddOpen && (
        <form
          onSubmit={handleCreateTable}
          className="bg-[#FDFBF7] p-4 rounded-xl border border-[#1F1B16]/10 shadow-[0_1px_2px_rgba(0,0,0,0.04)] flex flex-wrap items-end gap-3"
        >
          <div>
            <label className="block text-[12px] font-medium text-[#5E554A] mb-1">Table name</label>
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="T-9 or Patio-1"
              className="h-9 px-3 rounded-lg bg-[#F7F4EE] border border-[#1F1B16]/12 text-[13px] text-[#1F1B16] w-40 focus:outline-none focus:border-[#1F1B16]/30 focus:bg-white transition-colors"
              required
            />
          </div>
          <div>
            <label className="block text-[12px] font-medium text-[#5E554A] mb-1">Area</label>
            <input
              type="text"
              value={newArea}
              onChange={(e) => setNewArea(e.target.value)}
              placeholder="Main Hall"
              className="h-9 px-3 rounded-lg bg-[#F7F4EE] border border-[#1F1B16]/12 text-[13px] text-[#1F1B16] w-44 focus:outline-none focus:border-[#1F1B16]/30 focus:bg-white transition-colors"
            />
          </div>
          <div>
            <label className="block text-[12px] font-medium text-[#5E554A] mb-1">Seats</label>
            <input
              type="number"
              min={1}
              max={24}
              value={newCapacity}
              onChange={(e) => setNewCapacity(Number(e.target.value) || 4)}
              className="h-9 px-3 rounded-lg bg-[#F7F4EE] border border-[#1F1B16]/12 text-[13px] font-mono tabular-nums text-[#1F1B16] w-24 focus:outline-none focus:border-[#1F1B16]/30 focus:bg-white transition-colors"
            />
          </div>
          <button
            type="submit"
            className="h-9 px-4 rounded-lg bg-[#1F1B16] hover:bg-[#342E26] text-[#F7F4EE] text-[13px] font-medium cursor-pointer transition-colors"
          >
            Save table
          </button>
          <button
            type="button"
            onClick={() => setIsAddOpen(false)}
            className="h-9 px-3 rounded-lg bg-[#F7F4EE] hover:bg-[#EFE9DF] border border-[#1F1B16]/10 text-[#5E554A] text-[13px] font-medium cursor-pointer transition-colors"
          >
            Cancel
          </button>
        </form>
      )}

      {/* Area Filter Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
        {areas.map((area) => (
          <button
            key={area}
            type="button"
            onClick={() => setSelectedArea(area)}
            className={`px-3 py-1.5 rounded-lg text-[13px] font-medium transition-colors cursor-pointer shrink-0 border ${
              selectedArea === area
                ? 'bg-[#1F1B16] text-[#F7F4EE] border-[#1F1B16]'
                : 'bg-[#FDFBF7] text-[#5E554A] border-[#1F1B16]/10 hover:bg-[#EFE9DF] hover:text-[#1F1B16]'
            }`}
          >
            {area}
          </button>
        ))}
      </div>

      {/* Tables Grid */}
      {filteredTables.length === 0 ? (
        <div className="bg-[#FDFBF7] rounded-xl border border-[#1F1B16]/10 p-10 text-center space-y-3">
          <UtensilsCrossed className="w-6 h-6 text-[#7B7266] mx-auto" strokeWidth={1.5} />
          <div className="text-[14px] font-medium text-[#1F1B16]">No dining tables configured</div>
          <p className="text-[12px] text-[#7B7266]">Add a table above or load 8 demo tables</p>
          <button
            type="button"
            onClick={() => void seedDemoTables()}
            className="px-4 py-2 rounded-lg bg-[#B45309] hover:bg-[#92400E] text-white text-[13px] font-medium cursor-pointer transition-colors"
          >
            Load demo tables
          </button>
        </div>
      ) : (
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
        {filteredTables.map((table) => {
          const isOccupied = table.status === 'occupied';
          const isBilled = table.status === 'billed';
          const isAvailable = table.status === 'available';

          const cardStyle = isOccupied
            ? 'bg-[#FFFBEB]/80 border-[#B45309]/40 hover:border-[#B45309]'
            : isBilled
            ? 'bg-[#F7F4EE] border-[#1F1B16]/25 hover:border-[#1F1B16]/45'
            : 'bg-[#FDFBF7] border-[#1F1B16]/10 hover:border-[#1F1B16]/25';

          const dotStyle = isOccupied
            ? 'bg-[#B45309]'
            : isBilled
            ? 'bg-[#1F1B16]'
            : 'bg-[#16A34A]';

          const statusTextStyle = isOccupied
            ? 'text-[#B45309]'
            : isBilled
            ? 'text-[#1F1B16]'
            : 'text-[#5E554A]';

          return (
            <div
              key={table.id}
              onClick={() => void handleSelectTable(table)}
              className={`relative rounded-xl border p-4 transition-colors cursor-pointer shadow-[0_1px_2px_rgba(0,0,0,0.03)] flex flex-col justify-between min-h-[140px] active:scale-[0.99] ${cardStyle} ${
                transferSourceId === table.id ? 'ring-2 ring-[#B45309]' : ''
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-[15px] font-semibold text-[#1F1B16]">{table.name}</span>
                  <div className="text-[12px] text-[#7B7266]">{table.area}</div>
                </div>
                <span className={`inline-flex items-center gap-1.5 text-[12px] font-medium ${statusTextStyle}`}>
                  <span className={`w-1.5 h-1.5 rounded-full ${dotStyle}`} />
                  <span>{isOccupied ? 'Running' : isBilled ? 'Billed' : 'Free'}</span>
                </span>
              </div>

              <div className="my-2 space-y-1">
                {isOccupied || isBilled ? (
                  <>
                    <div className="text-[18px] font-semibold font-mono text-[#1F1B16] tabular-nums">
                      ₹{(table.runningTotal || 0).toFixed(0)}
                    </div>
                    <div className="flex items-center gap-2 text-[12px] text-[#5E554A] tabular-nums">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5 text-[#7B7266]" strokeWidth={1.5} />
                        {getElapsedMinutes(table.occupiedAt)}m
                      </span>
                      {table.waiterName && <span className="truncate text-[#7B7266]">{table.waiterName}</span>}
                    </div>
                  </>
                ) : (
                  <div className="text-[12px] text-[#7B7266] pt-2">
                    Open check
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between pt-2.5 border-t border-[#1F1B16]/8 text-[12px] text-[#7B7266]">
                <span className="inline-flex items-center gap-1.5 tabular-nums">
                  <Users className="w-3.5 h-3.5" strokeWidth={1.5} />
                  <span>{table.capacity} seats</span>
                </span>

                <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                  {(isOccupied || isBilled) && (
                    <button
                      type="button"
                      title="Transfer table"
                      onClick={() => setTransferSourceId(table.id)}
                      className="p-1.5 rounded-lg hover:bg-[#EFE9DF] text-[#5E554A] hover:text-[#1F1B16] cursor-pointer transition-colors"
                    >
                      <ArrowRightLeft className="w-3.5 h-3.5" strokeWidth={1.5} />
                    </button>
                  )}
                  {isBilled && (
                    <span title="Bill printed" className="p-1.5 text-[#5E554A]">
                      <Receipt className="w-3.5 h-3.5" strokeWidth={1.5} />
                    </span>
                  )}
                  {isAvailable && (
                    <button
                      type="button"
                      title="Remove table"
                      onClick={() => void deleteTable(table.id)}
                      className="p-1.5 rounded-lg hover:bg-rose-50 text-[#7B7266] hover:text-rose-700 cursor-pointer transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" strokeWidth={1.5} />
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
