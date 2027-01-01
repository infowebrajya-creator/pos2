import React, { useEffect, useMemo, useState } from 'react';
import {
  UtensilsCrossed, ShoppingBag, Bike, Plus, Users, Clock,
  ArrowRightLeft, Trash2, Receipt, QrCode
} from 'lucide-react';
import { useTableStore } from '../../store/useTableStore';
import { useKotStore } from '../../store/useKotStore';
import { useBillingStore } from '../../store/useBillingStore';
import { useSettingsStore } from '../../store/useSettingsStore';
import { TableQrModal } from './TableQrModal';
import type { DiningTable, OrderType } from '../../types';

interface TablesSectionProps {
  onOpenOrderScreen: () => void;
}

export const TablesSection: React.FC<TablesSectionProps> = ({ onOpenOrderScreen }) => {
  const { tables, loadTables, addTable, deleteTable, setActiveTable, transferTable } = useTableStore();
  const { kots, loadKots } = useKotStore();
  const { openTableOrder, setOrderContext, switchCart } = useBillingStore();
  const { billingSettings, shopProfile } = useSettingsStore();
  const isTableQrEnabled = billingSettings?.enableTableQrOrdering === true;

  const [selectedArea, setSelectedArea] = useState<string>('All');
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [isQrModalOpen, setIsQrModalOpen] = useState(false);
  const [qrTargetTableId, setQrTargetTableId] = useState<string | null>(null);
  const [newName, setNewName] = useState('');
  const [newArea, setNewArea] = useState('Main Hall');
  const [newCapacity, setNewCapacity] = useState(4);

  const [transferSourceId, setTransferSourceId] = useState<string | null>(null);

  useEffect(() => {
    void loadTables();
    void loadKots();
  }, [loadTables, loadKots]);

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
    <div className="w-full p-0 md:p-4 bg-[#F2F2F7] md:bg-[var(--wr-background)] text-[#111827] md:text-[var(--wr-text)] space-y-3.5 md:space-y-4 overflow-x-hidden">
      {/* Mobile Header (Page 1 style) */}
      <div className="flex md:hidden items-start justify-between gap-2">
        <div>
          <h2 className="text-[28px] font-bold tracking-tight text-[#111827] leading-tight">Tables</h2>
          <p className="text-[14px] text-[#6B7280] mt-0.5 tabular-nums">
            {stats.occupied} running, {stats.billed} waiting to pay
          </p>
        </div>
        <div className="flex items-center gap-2">
          {isTableQrEnabled && (
            <button
              type="button"
              onClick={() => {
                setQrTargetTableId(null);
                setIsQrModalOpen(true);
              }}
              className="min-w-[44px] min-h-[44px] rounded-full bg-white border border-slate-200/80 text-[#B45309] flex items-center justify-center shadow-2xs cursor-pointer"
              aria-label="Table QR codes"
            >
              <QrCode className="w-5 h-5" strokeWidth={2} />
            </button>
          )}
          {isTableQrEnabled && (
            <button
              type="button"
              onClick={() => {
                setQrTargetTableId(null);
                setIsQrModalOpen(true);
              }}
              className="min-h-[44px] flex items-center justify-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-lg bg-[#FFFBEB] hover:bg-amber-100/70 text-[#B45309] border border-amber-300/60 text-[13px] font-semibold cursor-pointer transition-colors"
            >
              <QrCode className="w-4 h-4 shrink-0" strokeWidth={1.75} />
              <span className="truncate">Table QRs</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setIsAddOpen((v) => !v)}
            className="min-w-[44px] min-h-[44px] rounded-full bg-white border border-slate-200/80 text-[#0066FF] flex items-center justify-center shadow-2xs cursor-pointer"
            aria-label="Add table"
          >
            <Plus className="w-5 h-5" strokeWidth={2} />
          </button>
        </div>
      </div>

      {/* Desktop Top Bar: Dining Floor Header + Quick Order Actions */}
      <div className="hidden md:flex md:flex-row md:items-center justify-between gap-3 bg-[var(--wr-surface)] px-4 py-3.5 rounded-xl border border-[var(--wr-border)] shadow-[0_1px_2px_rgba(31,27,22,0.04)]">
        <div>
          <h2 className="text-[16px] font-semibold text-[var(--wr-text)] flex items-center gap-2">
            <UtensilsCrossed className="w-4 h-4 text-[var(--wr-text-secondary)]" strokeWidth={1.5} />
            <span>Dining floor</span>
          </h2>
          <p className="text-[12px] text-[var(--wr-text-muted)] mt-0.5 tabular-nums">
            {stats.available} available · {stats.occupied} running · {stats.billed} billed · {stats.total} total
          </p>
        </div>

        <div className="grid grid-cols-3 sm:flex sm:flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => handleQuickOrder('takeaway')}
            className="min-h-[44px] flex items-center justify-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-lg bg-[var(--wr-background)] hover:bg-[var(--wr-surface-muted)] text-[var(--wr-text)] border border-[var(--wr-border)] text-[13px] font-medium cursor-pointer transition-colors"
          >
            <ShoppingBag className="w-4 h-4 text-[var(--wr-text-secondary)] shrink-0" strokeWidth={1.5} />
            <span className="truncate">Takeaway</span>
          </button>

          <button
            type="button"
            onClick={() => handleQuickOrder('delivery')}
            className="min-h-[44px] flex items-center justify-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-lg bg-[var(--wr-background)] hover:bg-[var(--wr-surface-muted)] text-[var(--wr-text)] border border-[var(--wr-border)] text-[13px] font-medium cursor-pointer transition-colors"
          >
            <Bike className="w-4 h-4 text-[var(--wr-text-secondary)] shrink-0" strokeWidth={1.5} />
            <span className="truncate">Delivery</span>
          </button>

          {isTableQrEnabled && (
            <button
              type="button"
              onClick={() => {
                setQrTargetTableId(null);
                setIsQrModalOpen(true);
              }}
              className="min-h-[44px] flex items-center justify-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-lg bg-[#FFFBEB] hover:bg-amber-100/70 text-[#B45309] border border-amber-300/60 text-[13px] font-semibold cursor-pointer transition-colors"
            >
              <QrCode className="w-4 h-4 shrink-0" strokeWidth={1.75} />
              <span className="truncate">Table QRs</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setIsAddOpen((v) => !v)}
            className="min-h-[44px] flex items-center justify-center gap-1.5 px-2.5 sm:px-3.5 py-2 rounded-lg bg-[var(--wr-primary)] hover:bg-[var(--wr-primary-hover)] text-white text-[13px] font-medium cursor-pointer transition-colors"
          >
            <Plus className="w-4 h-4 shrink-0" strokeWidth={1.5} />
            <span className="truncate">Add table</span>
          </button>
        </div>
      </div>

      {/* Transfer Banner */}
      {transferSourceId && (
        <div className="bg-[var(--wr-surface)] border border-[var(--wr-primary)]/40 rounded-xl px-4 py-2.5 flex items-center justify-between gap-2 text-[14px] text-[var(--wr-text)]">
          <span>
            Select an available table to transfer{' '}
            <strong className="font-medium">{tables.find((t) => t.id === transferSourceId)?.name}</strong>
          </span>
          <button
            type="button"
            onClick={() => setTransferSourceId(null)}
            className="min-h-[44px] px-3 py-1 rounded-lg bg-[var(--wr-background)] border border-[var(--wr-border)] text-[13px] font-medium text-[var(--wr-text-secondary)] hover:text-[var(--wr-text)] cursor-pointer transition-colors"
          >
            Cancel
          </button>
        </div>
      )}

      {/* Add Table Form */}
      {isAddOpen && (
        <form
          onSubmit={handleCreateTable}
          className="bg-[var(--wr-surface)] p-4 rounded-xl border border-[var(--wr-border)] shadow-[0_1px_2px_rgba(31,27,22,0.04)] flex flex-wrap items-end gap-3"
        >
          <div className="flex-1 min-w-[140px]">
            <label className="block text-[12px] font-medium text-[var(--wr-text-secondary)] mb-1">Table name</label>
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="T-9 or Patio-1"
              className="w-full min-h-[44px] px-3 rounded-lg bg-[var(--wr-background)] border border-[var(--wr-border)] text-[14px] text-[var(--wr-text)] focus:outline-none focus:border-[var(--wr-primary)] focus:bg-[var(--wr-surface)] transition-colors"
              required
            />
          </div>
          <div className="flex-1 min-w-[140px]">
            <label className="block text-[12px] font-medium text-[var(--wr-text-secondary)] mb-1">Area</label>
            <input
              type="text"
              value={newArea}
              onChange={(e) => setNewArea(e.target.value)}
              placeholder="Main Hall"
              className="w-full min-h-[44px] px-3 rounded-lg bg-[var(--wr-background)] border border-[var(--wr-border)] text-[14px] text-[var(--wr-text)] focus:outline-none focus:border-[var(--wr-primary)] focus:bg-[var(--wr-surface)] transition-colors"
            />
          </div>
          <div className="w-24">
            <label className="block text-[12px] font-medium text-[var(--wr-text-secondary)] mb-1">Seats</label>
            <input
              type="number"
              min={1}
              max={24}
              value={newCapacity}
              onChange={(e) => setNewCapacity(Number(e.target.value) || 4)}
              className="w-full min-h-[44px] px-3 rounded-lg bg-[var(--wr-background)] border border-[var(--wr-border)] text-[14px] font-mono tabular-nums text-[var(--wr-text)] focus:outline-none focus:border-[var(--wr-primary)] focus:bg-[var(--wr-surface)] transition-colors"
            />
          </div>
          <button
            type="submit"
            className="min-h-[44px] px-4 rounded-lg bg-[var(--wr-espresso)] hover:bg-[var(--wr-espresso-soft)] text-[var(--wr-background)] text-[14px] font-medium cursor-pointer transition-colors"
          >
            Save table
          </button>
          <button
            type="button"
            onClick={() => setIsAddOpen(false)}
            className="min-h-[44px] px-3.5 rounded-lg bg-[var(--wr-background)] hover:bg-[var(--wr-surface-muted)] border border-[var(--wr-border)] text-[var(--wr-text-secondary)] text-[14px] font-medium cursor-pointer transition-colors"
          >
            Cancel
          </button>
        </form>
      )}

      {/* Area Filter Tabs: Segmented Pill on Mobile, Chip Tabs on Desktop */}
      <div className="flex md:hidden items-center bg-[#E5E5EA] p-1 rounded-full overflow-x-auto touch-scroll no-scrollbar gap-1">
        {areas.map((area) => (
          <button
            key={area}
            type="button"
            onClick={() => setSelectedArea(area)}
            className={`flex-1 min-h-[38px] px-3.5 py-1.5 rounded-full text-[13px] font-medium transition-all cursor-pointer shrink-0 whitespace-nowrap ${
              selectedArea === area
                ? 'bg-white text-[#111827] font-semibold shadow-xs'
                : 'text-[#6B7280] hover:text-[#111827]'
            }`}
          >
            {area}
          </button>
        ))}
      </div>

      <div className="hidden md:flex items-center gap-2 overflow-x-auto touch-scroll pb-1 no-scrollbar">
        {areas.map((area) => (
          <button
            key={area}
            type="button"
            onClick={() => setSelectedArea(area)}
            className={`min-h-[44px] px-3.5 py-1.5 rounded-lg text-[13px] font-medium transition-colors cursor-pointer shrink-0 border ${
              selectedArea === area
                ? 'bg-[var(--wr-espresso)] text-[var(--wr-background)] border-[var(--wr-espresso)]'
                : 'bg-[var(--wr-surface)] text-[var(--wr-text-secondary)] border-[var(--wr-border)] hover:bg-[var(--wr-surface-muted)] hover:text-[var(--wr-text)]'
            }`}
          >
            {area}
          </button>
        ))}
      </div>

      {/* Tables Grid: large color-coded cards (Free, Occupied, KOT Sent / Billed) */}
      {filteredTables.length === 0 ? (
        <div className="bg-[var(--wr-surface)] rounded-xl border border-[var(--wr-border)] p-10 text-center space-y-3">
          <UtensilsCrossed className="w-6 h-6 text-[var(--wr-text-muted)] mx-auto" strokeWidth={1.5} />
          <div className="text-[14px] font-medium text-[var(--wr-text)]">No dining tables configured</div>
          <p className="text-[13px] text-[var(--wr-text-muted)]">Use Add table above to create your dining tables</p>
        </div>
      ) : (
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
        {filteredTables.map((table) => {
          const isOccupied = table.status === 'occupied';
          const isBilled = table.status === 'billed';
          const isAvailable = table.status === 'available';
          const hasActiveKot = (isOccupied || isBilled) && kots.some(
            (k) => k.tableId === table.id && k.status !== 'served' && k.status !== 'cancelled'
          );

          const mobileCardStyle = isBilled
            ? 'bg-[#E6F7ED] border-2 border-[#16A34A]'
            : isOccupied || hasActiveKot
            ? 'bg-[#E8F1FC] border-2 border-[#0066FF]'
            : 'bg-white border border-slate-200/80';

          const cardStyle = isBilled
            ? 'md:bg-[var(--wr-surface-muted)]/75 md:border-[var(--wr-espresso)]/35 md:hover:border-[var(--wr-espresso)]/60'
            : hasActiveKot
            ? 'md:bg-[#FEF3C7]/65 md:border-[var(--wr-gold)] md:hover:border-[var(--wr-primary)]'
            : isOccupied
            ? 'md:bg-[#FFFBEB] md:border-[var(--wr-primary)]/45 md:hover:border-[var(--wr-primary)]'
            : 'md:bg-[var(--wr-surface)] md:border-[var(--wr-success)]/25 md:hover:border-[var(--wr-success)]/60';

          const dotStyle = isBilled
            ? 'bg-[var(--wr-espresso)]'
            : hasActiveKot
            ? 'bg-[var(--wr-gold)]'
            : isOccupied
            ? 'bg-[var(--wr-primary)]'
            : 'bg-[var(--wr-success)]';

          const statusTextStyle = isBilled
            ? 'text-[var(--wr-espresso)]'
            : hasActiveKot || isOccupied
            ? 'text-[var(--wr-primary)]'
            : 'text-[var(--wr-success)]';

          const statusLabel = isBilled
            ? 'Billed'
            : hasActiveKot
            ? 'KOT sent'
            : isOccupied
            ? 'Occupied'
            : 'Free';

          return (
            <div
              key={table.id}
              onClick={() => void handleSelectTable(table)}
              className={`relative rounded-2xl md:rounded-xl p-4 transition-colors cursor-pointer shadow-[0_1px_2px_rgba(31,27,22,0.03)] flex flex-col justify-between min-h-[104px] md:min-h-[152px] active:scale-[0.98] ${mobileCardStyle} ${cardStyle} ${
                transferSourceId === table.id ? 'ring-2 ring-[#0066FF] md:ring-[var(--wr-primary)]' : ''
              }`}
            >
              {/* Mobile Page 1 Card Content */}
              <div className="md:hidden space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[19px] font-bold text-[#111827] leading-tight">{table.name}</span>
                  {hasActiveKot && !isBilled && (
                    <span className="text-[11px] font-semibold text-[#0066FF]">KOT</span>
                  )}
                </div>
                <div className="text-[14px] text-[#374151] font-medium tabular-nums">
                  {isBilled
                    ? 'Bill printed'
                    : isOccupied
                    ? `₹${(table.runningTotal || 0).toFixed(0)} · ${getElapsedMinutes(table.occupiedAt)} min`
                    : <span className="text-[#6B7280] font-normal">Free</span>}
                </div>
              </div>

              {/* Desktop Card Content */}
              <div className="hidden md:flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <span className="text-[16px] font-semibold text-[var(--wr-text)]">{table.name}</span>
                  <div className="text-[12px] text-[var(--wr-text-muted)] truncate">{table.area}</div>
                </div>
                <span className={`inline-flex items-center gap-1.5 text-[12px] font-medium shrink-0 ${statusTextStyle}`}>
                  <span className={`w-2 h-2 rounded-full ${dotStyle}`} />
                  <span>{statusLabel}</span>
                </span>
              </div>

              <div className="hidden md:block my-2 space-y-1">
                {isOccupied || isBilled ? (
                  <>
                    <div className="text-[20px] font-semibold font-mono text-[var(--wr-text)] tabular-nums">
                      ₹{(table.runningTotal || 0).toFixed(0)}
                    </div>
                    <div className="flex items-center gap-2 text-[12px] text-[var(--wr-text-secondary)] tabular-nums">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5 text-[var(--wr-text-muted)]" strokeWidth={1.5} />
                        {getElapsedMinutes(table.occupiedAt)}m
                      </span>
                      {table.waiterName && <span className="truncate text-[var(--wr-text-muted)]">{table.waiterName}</span>}
                    </div>
                  </>
                ) : (
                  <div className="text-[13px] text-[var(--wr-text-muted)] pt-2">
                    Open check
                  </div>
                )}
              </div>

              <div className="hidden md:flex items-center justify-between pt-2 border-t border-[var(--wr-border)] text-[12px] text-[var(--wr-text-muted)]">
                <span className="inline-flex items-center gap-1.5 tabular-nums">
                  <Users className="w-3.5 h-3.5" strokeWidth={1.5} />
                  <span>{table.capacity} seats</span>
                </span>

                <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                  {isTableQrEnabled && (
                    <button
                      type="button"
                      title="Print Table QR"
                      onClick={() => {
                        setQrTargetTableId(table.id);
                        setIsQrModalOpen(true);
                      }}
                      className="min-w-[44px] min-h-[44px] -my-2 inline-flex items-center justify-center rounded-lg hover:bg-amber-50 text-[#B45309] cursor-pointer transition-colors"
                    >
                      <QrCode className="w-4 h-4" strokeWidth={1.75} />
                    </button>
                  )}
                  {(isOccupied || isBilled) && (
                    <button
                      type="button"
                      title="Transfer table"
                      onClick={() => setTransferSourceId(table.id)}
                      className="min-w-[44px] min-h-[44px] -my-2 -mr-1 inline-flex items-center justify-center rounded-lg hover:bg-[var(--wr-surface-muted)] text-[var(--wr-text-secondary)] hover:text-[var(--wr-text)] cursor-pointer transition-colors"
                    >
                      <ArrowRightLeft className="w-4 h-4" strokeWidth={1.5} />
                    </button>
                  )}
                  {isBilled && (
                    <span title="Bill printed" className="p-1.5 text-[var(--wr-text-secondary)]">
                      <Receipt className="w-4 h-4" strokeWidth={1.5} />
                    </span>
                  )}
                  {isAvailable && (
                    <button
                      type="button"
                      title="Remove table"
                      onClick={() => void deleteTable(table.id)}
                      className="min-w-[44px] min-h-[44px] -my-2 -mr-1 inline-flex items-center justify-center rounded-lg hover:bg-rose-50 text-[var(--wr-text-muted)] hover:text-[var(--wr-danger)] cursor-pointer transition-colors"
                    >
                      <Trash2 className="w-4 h-4" strokeWidth={1.5} />
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
      )}

      {isTableQrEnabled && (
        <TableQrModal
          isOpen={isQrModalOpen}
          onClose={() => setIsQrModalOpen(false)}
          tables={tables}
          shopName={shopProfile.shopName || 'PRO POS'}
          initialTableId={qrTargetTableId}
        />
      )}
    </div>
  );
};
