import { create } from 'zustand';
import { db } from '../lib/db';
import type { DiningTable, TableStatus } from '../types';

const DEFAULT_TABLES: DiningTable[] = [];

interface TableState {
  tables: DiningTable[];
  activeTableId: string | null;
  isLoading: boolean;
  loadTables: () => Promise<void>;
  seedDemoTables: () => Promise<number>;
  addTable: (input: { name: string; area: string; capacity: number }) => Promise<DiningTable>;
  deleteTable: (id: string) => Promise<void>;
  setActiveTable: (tableId: string | null) => void;
  occupyTable: (
    tableId: string,
    info: { currentOrderId?: string; waiterName?: string; guestCount?: number; runningTotal?: number }
  ) => Promise<void>;
  updateTableRunningTotal: (tableId: string, runningTotal: number) => Promise<void>;
  setTableStatus: (tableId: string, status: TableStatus) => Promise<void>;
  releaseTable: (tableId: string) => Promise<void>;
  transferTable: (fromTableId: string, toTableId: string) => Promise<void>;
}

export const useTableStore = create<TableState>((set, get) => ({
  tables: DEFAULT_TABLES,
  activeTableId: null,
  isLoading: false,

  loadTables: async () => {
    set({ isLoading: true });
    try {
      const existing = await db.diningTables.toArray();
      existing.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
      set({ tables: existing, isLoading: false });
    } catch {
      set({ tables: DEFAULT_TABLES, isLoading: false });
    }
  },

  seedDemoTables: async () => {
    const now = new Date().toISOString();
    const demoTables: DiningTable[] = [
      { id: 'tbl_demo_1', name: 'T-1', area: 'Main Hall', capacity: 4, status: 'available', updatedAt: now },
      { id: 'tbl_demo_2', name: 'T-2', area: 'Main Hall', capacity: 4, status: 'available', updatedAt: now },
      { id: 'tbl_demo_3', name: 'T-3', area: 'Main Hall', capacity: 2, status: 'available', updatedAt: now },
      { id: 'tbl_demo_4', name: 'T-4', area: 'Main Hall', capacity: 6, status: 'available', updatedAt: now },
      { id: 'tbl_demo_5', name: 'T-5', area: 'AC Lounge', capacity: 4, status: 'available', updatedAt: now },
      { id: 'tbl_demo_6', name: 'T-6', area: 'AC Lounge', capacity: 4, status: 'available', updatedAt: now },
      { id: 'tbl_demo_7', name: 'T-7', area: 'Outdoor', capacity: 4, status: 'available', updatedAt: now },
      { id: 'tbl_demo_8', name: 'T-8', area: 'Outdoor', capacity: 6, status: 'available', updatedAt: now }
    ];
    try {
      await db.diningTables.bulkPut(demoTables);
    } catch {}
    await get().loadTables();
    return demoTables.length;
  },

  addTable: async ({ name, area, capacity }) => {
    const newTable: DiningTable = {
      id: 'tbl_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
      name: name.trim(),
      area: area.trim() || 'Main Hall',
      capacity: Math.max(1, capacity || 4),
      status: 'available',
      updatedAt: new Date().toISOString()
    };
    try {
      await db.diningTables.put(newTable);
    } catch {}
    set((s) => ({ tables: [...s.tables, newTable] }));
    return newTable;
  },

  deleteTable: async (id) => {
    try {
      await db.diningTables.delete(id);
    } catch {}
    set((s) => ({
      tables: s.tables.filter((t) => t.id !== id),
      activeTableId: s.activeTableId === id ? null : s.activeTableId
    }));
  },

  setActiveTable: (tableId) => set({ activeTableId: tableId }),

  occupyTable: async (tableId, info) => {
    const now = new Date().toISOString();
    const updated = get().tables.map((t) =>
      t.id === tableId
        ? {
            ...t,
            status: 'occupied' as TableStatus,
            currentOrderId: info.currentOrderId ?? t.currentOrderId,
            waiterName: info.waiterName ?? t.waiterName,
            guestCount: info.guestCount ?? t.guestCount ?? 2,
            runningTotal: info.runningTotal ?? t.runningTotal ?? 0,
            occupiedAt: t.occupiedAt || now,
            updatedAt: now
          }
        : t
    );
    const target = updated.find((t) => t.id === tableId);
    if (target) {
      try {
        await db.diningTables.put(target);
      } catch {}
    }
    set({ tables: updated });
  },

  updateTableRunningTotal: async (tableId, runningTotal) => {
    const now = new Date().toISOString();
    const updated = get().tables.map((t) =>
      t.id === tableId ? { ...t, runningTotal, updatedAt: now } : t
    );
    const target = updated.find((t) => t.id === tableId);
    if (target) {
      try {
        await db.diningTables.put(target);
      } catch {}
    }
    set({ tables: updated });
  },

  setTableStatus: async (tableId, status) => {
    const now = new Date().toISOString();
    const updated = get().tables.map((t) =>
      t.id === tableId ? { ...t, status, updatedAt: now } : t
    );
    const target = updated.find((t) => t.id === tableId);
    if (target) {
      try {
        await db.diningTables.put(target);
      } catch {}
    }
    set({ tables: updated });
  },

  releaseTable: async (tableId) => {
    const now = new Date().toISOString();
    const updated = get().tables.map((t) =>
      t.id === tableId
        ? {
            ...t,
            status: 'available' as TableStatus,
            currentOrderId: undefined,
            waiterName: undefined,
            guestCount: undefined,
            occupiedAt: undefined,
            runningTotal: 0,
            updatedAt: now
          }
        : t
    );
    const target = updated.find((t) => t.id === tableId);
    if (target) {
      try {
        await db.diningTables.put(target);
      } catch {}
    }
    set((s) => ({
      tables: updated,
      activeTableId: s.activeTableId === tableId ? null : s.activeTableId
    }));
  },

  transferTable: async (fromTableId, toTableId) => {
    if (fromTableId === toTableId) return;
    const from = get().tables.find((t) => t.id === fromTableId);
    const to = get().tables.find((t) => t.id === toTableId);
    if (!from || !to || to.status !== 'available') return;

    const now = new Date().toISOString();
    const updated = get().tables.map((t) => {
      if (t.id === toTableId) {
        return {
          ...t,
          status: from.status,
          currentOrderId: from.currentOrderId,
          waiterName: from.waiterName,
          guestCount: from.guestCount,
          occupiedAt: from.occupiedAt,
          runningTotal: from.runningTotal,
          updatedAt: now
        };
      }
      if (t.id === fromTableId) {
        return {
          ...t,
          status: 'available' as TableStatus,
          currentOrderId: undefined,
          waiterName: undefined,
          guestCount: undefined,
          occupiedAt: undefined,
          runningTotal: 0,
          updatedAt: now
        };
      }
      return t;
    });

    try {
      const toSave = updated.filter((t) => t.id === fromTableId || t.id === toTableId);
      await db.diningTables.bulkPut(toSave);
    } catch {}
    set({ tables: updated, activeTableId: toTableId });
  }
}));
