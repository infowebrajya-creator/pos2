import { db } from './db';
import { getTableQrOrders, type TableQrOrder } from './qrOrders';
import { useProductStore } from '../store/useProductStore';
import { useTableStore } from '../store/useTableStore';
import { useKotStore } from '../store/useKotStore';
import { useSalesStore } from '../store/useSalesStore';
import { useCustomerStore } from '../store/useCustomerStore';

function getLanSyncBaseUrl(): string | null {
  if (typeof window === 'undefined') return null;
  if (window.electronAPI?.isElectron) {
    return 'http://127.0.0.1:9191';
  }
  const saved = (localStorage.getItem('webrajya_lan_bridge_url') || '').trim().replace(/\/+$/, '');
  if (saved && /^https?:\/\//i.test(saved)) return saved;
  return null;
}

function mergeRecords<T extends { id: string; updatedAt?: string; createdAt?: string }>(
  localRows: T[],
  remoteRows: T[]
): { merged: T[]; changed: boolean } {
  const map = new Map<string, T>();
  for (const r of localRows) {
    if (r?.id) map.set(r.id, r);
  }
  let changed = false;
  for (const r of remoteRows) {
    if (!r?.id) continue;
    const prev = map.get(r.id);
    if (!prev) {
      map.set(r.id, r);
      changed = true;
    } else {
      const prevTs = prev.updatedAt || prev.createdAt || '';
      const nextTs = r.updatedAt || r.createdAt || '';
      if (nextTs > prevTs) {
        map.set(r.id, r);
        changed = true;
      }
    }
  }
  return { merged: Array.from(map.values()), changed };
}

export async function pushLocalStateToLan(): Promise<boolean> {
  const baseUrl = getLanSyncBaseUrl();
  if (!baseUrl) return false;
  try {
    const [products, diningTables, kots, invoices, customers] = await Promise.all([
      db.products.toArray().catch(() => []),
      db.diningTables.toArray().catch(() => []),
      db.kots.orderBy('createdAt').reverse().limit(200).toArray().catch(() => []),
      db.invoices.orderBy('createdAt').reverse().limit(200).toArray().catch(() => []),
      db.customers.toArray().catch(() => []),
    ]);
    const qrOrders = getTableQrOrders();

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);
    const res = await fetch(`${baseUrl}/sync/push`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ products, diningTables, kots, invoices, customers, qrOrders }),
      signal: controller.signal,
    });
    clearTimeout(timer);
    return res.ok;
  } catch {
    return false;
  }
}

export async function pullLanStateToLocal(): Promise<boolean> {
  const baseUrl = getLanSyncBaseUrl();
  if (!baseUrl) return false;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);
    const res = await fetch(`${baseUrl}/sync/snapshot`, { signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) return false;
    const data = await res.json();
    const state = data?.state;
    if (!state) return false;

    const [locProds, locTables, locKots, locInvs, locCusts] = await Promise.all([
      db.products.toArray().catch(() => []),
      db.diningTables.toArray().catch(() => []),
      db.kots.toArray().catch(() => []),
      db.invoices.toArray().catch(() => []),
      db.customers.toArray().catch(() => []),
    ]);

    const prodMerge = mergeRecords(locProds, state.products || []);
    if (prodMerge.changed) {
      await db.products.bulkPut(prodMerge.merged);
      void useProductStore.getState().loadProducts(true);
    }

    const tableMerge = mergeRecords(locTables, state.diningTables || []);
    if (tableMerge.changed) {
      await db.diningTables.bulkPut(tableMerge.merged);
      void useTableStore.getState().loadTables();
    }

    const kotMerge = mergeRecords(locKots, state.kots || []);
    if (kotMerge.changed) {
      await db.kots.bulkPut(kotMerge.merged);
      void useKotStore.getState().loadKots();
    }

    const invMerge = mergeRecords(locInvs, state.invoices || []);
    if (invMerge.changed) {
      await db.invoices.bulkPut(invMerge.merged);
      void useSalesStore.getState().loadInvoices(true);
    }

    const custMerge = mergeRecords(locCusts, state.customers || []);
    if (custMerge.changed) {
      await db.customers.bulkPut(custMerge.merged);
      void useCustomerStore.getState().loadCustomers();
    }

    if (Array.isArray(state.qrOrders) && state.qrOrders.length > 0) {
      const localQr = getTableQrOrders();
      const qrMap = new Map<string, TableQrOrder>();
      for (const q of localQr) qrMap.set(q.id, q);
      let qrChanged = false;
      for (const q of state.qrOrders as TableQrOrder[]) {
        const prev = qrMap.get(q.id);
        if (!prev || (prev.status === 'pending' && q.status !== 'pending')) {
          qrMap.set(q.id, q);
          qrChanged = true;
        }
      }
      if (qrChanged) {
        localStorage.setItem('webrajya_qr_orders', JSON.stringify(Array.from(qrMap.values()).slice(0, 100)));
        window.dispatchEvent(new CustomEvent('webrajya:qr-order'));
      }
    }

    return true;
  } catch {
    return false;
  }
}

export function startLanSyncLoop(intervalMs = 6000): () => void {
  if (typeof window === 'undefined') return () => {};
  let active = true;

  const runCycle = async () => {
    if (!active) return;
    const baseUrl = getLanSyncBaseUrl();
    if (!baseUrl) return;
    await pushLocalStateToLan();
    await pullLanStateToLocal();
  };

  void runCycle();
  const timer = setInterval(() => {
    void runCycle();
  }, intervalMs);

  return () => {
    active = false;
    clearInterval(timer);
  };
}
