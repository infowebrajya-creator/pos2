import { create } from 'zustand';
import { db } from '../lib/db';
import { getSupabaseClient } from '../lib/supabase';
import { getLocalDateKey, getNextDailyToken } from '../lib/tokenManager';
import type { KOT, KotItem, KotStatus, KitchenStation, OrderType } from '../types';

export function mapRemoteKotToLocal(row: any): KOT {
  return {
    id: String(row.id),
    kotNumber: String(row.kot_number || ''),
    tokenNumber: row.token_number != null ? Number(row.token_number) : undefined,
    tokenDate: row.token_date ? String(row.token_date) : undefined,
    orderType: (row.order_type || 'dine_in') as OrderType,
    tableId: row.table_id ? String(row.table_id) : undefined,
    tableName: row.table_name ? String(row.table_name) : undefined,
    waiterName: row.waiter_name ? String(row.waiter_name) : undefined,
    station: (row.station || 'Kitchen') as KitchenStation,
    items: Array.isArray(row.items) ? row.items : [],
    status: (row.status || 'sent') as KotStatus,
    notes: row.notes ? String(row.notes) : undefined,
    createdAt: row.created_at || new Date().toISOString(),
    updatedAt: row.updated_at || new Date().toISOString()
  };
}

export function toSupabaseKotPayload(k: KOT) {
  return {
    id: k.id,
    kot_number: k.kotNumber,
    token_number: k.tokenNumber ?? null,
    token_date: k.tokenDate || null,
    order_type: k.orderType,
    table_id: k.tableId || null,
    table_name: k.tableName || null,
    waiter_name: k.waiterName || null,
    station: k.station || 'Kitchen',
    items: k.items || [],
    status: k.status,
    notes: k.notes || null,
    created_at: k.createdAt,
    updated_at: k.updatedAt
  };
}

async function syncKotToCloud(kot: KOT) {
  const client = getSupabaseClient();
  if (!client) return;
  try {
    await client.from('kots').upsert(toSupabaseKotPayload(kot), { onConflict: 'id' });
  } catch (err) {
    console.warn('[syncKotToCloud] error:', err);
  }
}

interface KotState {
  kots: KOT[];
  isLoading: boolean;
  loadKots: () => Promise<void>;
  upsertKotFromCloud: (kot: KOT) => Promise<void>;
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
      const localRows = await db.kots.orderBy('createdAt').reverse().toArray();
      const client = getSupabaseClient();
      if (client) {
        try {
          const { data, error } = await client
            .from('kots')
            .select('*')
            .order('created_at', { ascending: false })
            .limit(200);
          if (!error && Array.isArray(data)) {
            const localMap = new Map(localRows.map((k) => [k.id, k]));
            const merged: KOT[] = data.map((row) => {
              const remote = mapRemoteKotToLocal(row);
              const local = localMap.get(remote.id);
              if (local && local.updatedAt > remote.updatedAt) {
                return local;
              }
              return remote;
            });
            for (const local of localRows) {
              if (!merged.some((m) => m.id === local.id)) {
                merged.push(local);
              }
            }
            merged.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
            await db.kots.bulkPut(merged);
            set({ kots: merged, isLoading: false });
            return;
          }
        } catch (err) {
          console.warn('[loadKots] cloud fetch fallback to local:', err);
        }
      }
      set({ kots: localRows, isLoading: false });
    } catch {
      set({ isLoading: false });
    }
  },

  upsertKotFromCloud: async (kot) => {
    try {
      await db.kots.put(kot);
    } catch {}
    set((s) => {
      const exists = s.kots.some((k) => k.id === kot.id);
      const next = exists
        ? s.kots.map((k) => (k.id === kot.id ? kot : k))
        : [kot, ...s.kots];
      next.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      return { kots: next };
    });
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
    void syncKotToCloud(newKot);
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
      void syncKotToCloud(target);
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
      void syncKotToCloud(target);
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
        const client = getSupabaseClient();
        if (client) {
          void client.from('kots').upsert(toUpdate.map(toSupabaseKotPayload), { onConflict: 'id' });
        }
      } catch {}
    }
    set({ kots: updated });
  }
}));
