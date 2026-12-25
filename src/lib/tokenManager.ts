import { db } from './db';

const TOKEN_COUNTER_KEY = 'dailyTokenCounter';

export interface DailyTokenCounterState {
  date: string; // YYYY-MM-DD in local time
  lastToken: number;
}

/**
 * Returns today's local calendar date as YYYY-MM-DD so tokens reset at midnight local time.
 */
export function getLocalDateKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Allocates the next sequential daily token starting from 1 each day.
 * Reconciles with today's invoices and KOTs in IndexedDB so tokens never collide or regress.
 */
export async function getNextDailyToken(now: Date = new Date()): Promise<{ tokenNumber: number; tokenDate: string }> {
  const today = getLocalDateKey(now);

  let storedLast = 0;
  try {
    const rec = await db.keyValueSettings.get(TOKEN_COUNTER_KEY);
    const val = rec?.value as DailyTokenCounterState | undefined;
    if (val && val.date === today && typeof val.lastToken === 'number' && Number.isFinite(val.lastToken)) {
      storedLast = val.lastToken;
    }
  } catch {}

  let maxInvoiceToken = 0;
  let maxKotToken = 0;

  try {
    const todayInvoices = await db.invoices
      .filter((inv) => inv.tokenDate === today || (inv.date === today && typeof inv.tokenNumber === 'number'))
      .toArray();
    for (const inv of todayInvoices) {
      if (typeof inv.tokenNumber === 'number' && inv.tokenNumber > maxInvoiceToken) {
        maxInvoiceToken = inv.tokenNumber;
      }
    }
  } catch {}

  try {
    const todayKots = await db.kots
      .filter((k) => k.tokenDate === today || (k.createdAt.startsWith(today) && typeof k.tokenNumber === 'number'))
      .toArray();
    for (const k of todayKots) {
      if (typeof k.tokenNumber === 'number' && k.tokenNumber > maxKotToken) {
        maxKotToken = k.tokenNumber;
      }
    }
  } catch {}

  const nextToken = Math.max(storedLast, maxInvoiceToken, maxKotToken) + 1;

  try {
    await db.keyValueSettings.put({
      key: TOKEN_COUNTER_KEY,
      value: { date: today, lastToken: nextToken } satisfies DailyTokenCounterState
    });
  } catch {}

  return { tokenNumber: nextToken, tokenDate: today };
}
