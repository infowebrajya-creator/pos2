import { create } from 'zustand';
import { db } from '../lib/db';
import { getLocalDateKey, getNextDailyToken } from '../lib/tokenManager';
import type { KOT, KotItem, KotStatus, KitchenStation, OrderType } from '../types';

interface KotState {
  kots: KOT[];
  isLoading: boolean;
  loadKots: () => Promise<void>;
  createKot: (input: {
    orderType: OrderType;
    tableId?: string;
    tableName?: string;
    waiterName?: string;
    station?: KitchenStation;
    items: Omit<KotItem, 'status'>[];
    notes?: string;
  }) => Promise<KOT>;
  updateKotStatus: (kotId: string, status: KotStatus) => Promise<void>;
  updateKotItemStatus: (kotId: string, itemId: string, status: KotStatus) => Promise<void>;
  closeTableKots: (tableId: string) => Promise<void>;
}

const generateKotNumber = (existingCount: number) => {
  const num = existingCount + 1;
  return `KOT-${String(num).padStart(3, '0')}`;
};

export const useKotStore = create<KotState>((set, get) => ({
  kots: [],
  isLoading: false,

  loadKots: async () => {
    set({ isLoading: true });
    try {
      const rows = await db.kots.orderBy('createdAt').reverse().toArray();
      set({ kots: rows, isLoading: false });
    } catch {
      set({ isLoading: false });
    }
  },

  createKot: async ({ orderType, tableId, tableName, waiterName, station = 'Kitchen', items, notes }) => {
    const nowDate = new Date();
    const now = nowDate.toISOString();
    const todayPrefix = getLocalDateKey(nowDate);
    const todayCount = get().kots.filter((k) => k.createdAt.startsWith(todayPrefix)).length;

    let tokenNumber: number | undefined;
    let tokenDate: string | undefined;
    try {
      const billingSettingsRec = await db.keyValueSettings.get('billingSettings');
      if (billingSettingsRec?.value?.enableTokenSystem === true) {
        const existingTableKot = tableId
          ? get().kots.find((k) => k.tableId === tableId && k.status !== 'served' && k.tokenDate === todayPrefix && typeof k.tokenNumber === 'number')
          : undefined;
        if (existingTableKot?.tokenNumber) {
          tokenNumber = existingTableKot.tokenNumber;
          tokenDate = existingTableKot.tokenDate || todayPrefix;
        } else {
          const allocated = await getNextDailyToken(nowDate);
          tokenNumber = allocated.tokenNumber;
          tokenDate = allocated.tokenDate;
        }
      }
    } catch {}

    const newKot: KOT = {
      id: 'kot_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
      kotNumber: generateKotNumber(todayCount),
      tokenNumber,
      tokenDate,
      orderType,
      tableId,
      tableName,
      waiterName,
      station,
      items: items.map((item) => ({ ...item, status: 'sent' as KotStatus })),
      status: 'sent',
      notes,
      createdAt: now,
      updatedAt: now
    };

    try {
      await db.kots.put(newKot);
    } catch {}
    set((s) => ({ kots: [newKot, ...s.kots] }));
    return newKot;
  },

  updateKotStatus: async (kotId, status) => {
    const now = new Date().toISOString();
    const updated = get().kots.map((k) =>
      k.id === kotId
        ? {
            ...k,
            status,
            items: k.items.map((it) => ({ ...it, status })),
            updatedAt: now
          }
        : k
    );
    const target = updated.find((k) => k.id === kotId);
    if (target) {
      try {
        await db.kots.put(target);
      } catch {}
    }
    set({ kots: updated });
  },

  updateKotItemStatus: async (kotId, itemId, status) => {
    const now = new Date().toISOString();
    const updated = get().kots.map((k) => {
      if (k.id !== kotId) return k;
      const nextItems = k.items.map((it) => (it.id === itemId ? { ...it, status } : it));
      const allReady = nextItems.every((it) => it.status === 'ready' || it.status === 'served' || it.status === 'cancelled');
      const anyPreparing = nextItems.some((it) => it.status === 'preparing');
      const nextKotStatus: KotStatus = allReady ? 'ready' : anyPreparing ? 'preparing' : k.status;
      return { ...k, items: nextItems, status: nextKotStatus, updatedAt: now };
    });
    const target = updated.find((k) => k.id === kotId);
    if (target) {
      try {
        await db.kots.put(target);
      } catch {}
    }
    set({ kots: updated });
  },

  closeTableKots: async (tableId) => {
    const now = new Date().toISOString();
    const toUpdate: KOT[] = [];
    const updated = get().kots.map((k) => {
      if (k.tableId === tableId && k.status !== 'served' && k.status !== 'cancelled') {
        const next = { ...k, status: 'served' as KotStatus, updatedAt: now };
        toUpdate.push(next);
        return next;
      }
      return k;
    });
    if (toUpdate.length > 0) {
      try {
        await db.kots.bulkPut(toUpdate);
      } catch {}
    }
    set({ kots: updated });
  }
}));
