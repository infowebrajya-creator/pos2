import { create } from 'zustand';
import { db } from '../lib/db';
import { getSupabaseClient } from '../lib/supabase';
import type { DiningTable, TableStatus } from '../types';

const DEFAULT_TABLES: DiningTable[] = [];

export function mapRemoteTableToLocal(row: any): DiningTable {
  return {
    id: String(row.id),
    name: String(row.name || ''),
    area: String(row.area || 'Main Hall'),
    capacity: Number(row.capacity || 4),
    status: (row.status || 'available') as TableStatus,
    currentOrderId: row.current_order_id ? String(row.current_order_id) : undefined,
    waiterName: row.waiter_name ? String(row.waiter_name) : undefined,
    guestCount: row.guest_count != null ? Number(row.guest_count) : undefined,
    runningTotal: Number(row.running_total || 0),
    occupiedAt: row.occupied_at || undefined,
    updatedAt: row.updated_at || new Date().toISOString()
  };
}

export function toSupabaseTablePayload(t: DiningTable) {
  return {
    id: t.id,
    name: t.name,
    area: t.area || 'Main Hall',
    capacity: Number(t.capacity || 4),
    status: t.status,
    current_order_id: t.currentOrderId || null,
    waiter_name: t.waiterName || null,
    guest_count: t.guestCount ?? null,
    running_total: Number(t.runningTotal || 0),
    occupied_at: t.occupiedAt || null,
    updated_at: t.updatedAt || new Date().toISOString()
  };
}

async function syncTableToCloud(table: DiningTable) {
  const client = getSupabaseClient();
  if (!client) return;
  try {
    await client.from('dining_tables').upsert(toSupabaseTablePayload(table), { onConflict: 'id' });
  } catch (err) {
    console.warn('[syncTableToCloud] error:', err);
  }
}

interface TableState {
  tables: DiningTable[];
  activeTableId: string | null;
  isLoading: boolean;
  loadTables: () => Promise<void>;
  seedDemoTables: () => Promise<number>;
  upsertTableFromCloud: (table: DiningTable) => Promise<void>;
  removeTableFromCloud: (id: string) => Promise<void>;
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
      const localExisting = await db.diningTables.toArray();
      const client = getSupabaseClient();
      if (client) {
        try {
          const { data, error } = await client.from('dining_tables').select('*');
          if (!error && Array.isArray(data) && data.length > 0) {
            const localMap = new Map(localExisting.map((t) => [t.id, t]));
            const merged: DiningTable[] = data.map((row) => {
              const remote = mapRemoteTableToLocal(row);
              const local = localMap.get(remote.id);
              if (local && local.updatedAt > remote.updatedAt) {
                return local;
              }
              return remote;
            });
            for (const local of localExisting) {
              if (!merged.some((m) => m.id === local.id)) {
                merged.push(local);
              }
            }
            await db.diningTables.bulkPut(merged);
            merged.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
            set({ tables: merged, isLoading: false });
            return;
          }
        } catch (err) {
          console.warn('[loadTables] cloud fetch fallback to local:', err);
        }
      }
      localExisting.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
      set({ tables: localExisting, isLoading: false });
    } catch {
      set({ tables: DEFAULT_TABLES, isLoading: false });
    }
  },

  upsertTableFromCloud: async (table) => {
    try {
      await db.diningTables.put(table);
    } catch {}
    set((s) => {
      const exists = s.tables.some((t) => t.id === table.id);
      const next = exists
        ? s.tables.map((t) => (t.id === table.id ? table : t))
        : [...s.tables, table];
      next.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
      return { tables: next };
    });
  },

  removeTableFromCloud: async (id) => {
    try {
      await db.diningTables.delete(id);
    } catch {}
    set((s) => ({
      tables: s.tables.filter((t) => t.id !== id),
      activeTableId: s.activeTableId === id ? null : s.activeTableId
    }));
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
      const client = getSupabaseClient();
      if (client) {
        await client.from('dining_tables').upsert(demoTables.map(toSupabaseTablePayload), { onConflict: 'id' });
      }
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
    void syncTableToCloud(newTable);
    return newTable;
  },

  deleteTable: async (id) => {
    try {
      await db.diningTables.delete(id);
      const client = getSupabaseClient();
      if (client) {
        void client.from('dining_tables').delete().eq('id', id);
      }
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
      void syncTableToCloud(target);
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
      void syncTableToCloud(target);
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
      void syncTableToCloud(target);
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
      void syncTableToCloud(target);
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
      const client = getSupabaseClient();
      if (client && toSave.length > 0) {
        void client.from('dining_tables').upsert(toSave.map(toSupabaseTablePayload), { onConflict: 'id' });
      }
    } catch {}
    set({ tables: updated, activeTableId: toTableId });
  }
}));
