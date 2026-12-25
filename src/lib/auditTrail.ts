import { db } from './db';
import type { UserRole } from '../types';

export type ComplianceAuditAction =
  | 'INVOICE_CREATED'
  | 'INVOICE_VOIDED'
  | 'CREDIT_NOTE_ISSUED'
  | 'INVOICE_REPRINTED'
  | 'KOT_CREATED'
  | 'KOT_CANCELLED'
  | 'KOT_ITEM_REMOVED'
  | 'DISCOUNT_APPLIED'
  | 'PRICE_OVERRIDE'
  | 'PAYMENT_MODE_SWITCHED'
  | 'CASH_DRAWER_ADJUSTMENT'
  | 'BACKUP_EXPORTED'
  | 'BACKUP_RESTORED';

export interface ImmutableAuditEntry {
  id: string;
  action: ComplianceAuditAction | string;
  recordId: string;
  invoiceNumber?: string;
  originalPayload?: unknown;
  newPayload?: unknown;
  userId: string;
  userName: string;
  role: UserRole | string;
  approvedBy?: string;
  reasonCode?: string;
  reasonNote?: string;
  timestampUtc: string;
  timestampIst: string;
  deviceId: string;
  isLeakageAlert?: boolean;
  severity?: 'info' | 'warning' | 'critical';
  summary?: string;
  createdAt: string;
}

const DEVICE_ID_STORAGE_KEY = 'webrajya_pos_device_id';

export function getLocalDeviceId(): string {
  if (typeof window === 'undefined') return 'desktop_node';
  try {
    let existing = localStorage.getItem(DEVICE_ID_STORAGE_KEY);
    if (!existing) {
      existing = `pos_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
      localStorage.setItem(DEVICE_ID_STORAGE_KEY, existing);
    }
    return existing;
  } catch {
    return 'pos_local_pc';
  }
}

export function formatIstTimestamp(date: Date = new Date()): string {
  try {
    return date.toLocaleString('en-IN', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }) + ' IST';
  } catch {
    return date.toISOString();
  }
}

/**
 * Append-only audit logger. Never updates or deletes existing audit rows.
 */
export async function recordAuditEvent(params: {
  action: ComplianceAuditAction | string;
  recordId: string;
  invoiceNumber?: string;
  originalPayload?: unknown;
  newPayload?: unknown;
  userId?: string;
  userName?: string;
  role?: UserRole | string;
  approvedBy?: string;
  reasonCode?: string;
  reasonNote?: string;
  isLeakageAlert?: boolean;
  severity?: 'info' | 'warning' | 'critical';
  summary?: string;
}): Promise<ImmutableAuditEntry> {
  const now = new Date();
  const entry: ImmutableAuditEntry = {
    id: `aud_${now.getTime()}_${Math.random().toString(36).slice(2, 8)}`,
    action: params.action,
    recordId: params.recordId,
    invoiceNumber: params.invoiceNumber,
    originalPayload: params.originalPayload ?? null,
    newPayload: params.newPayload ?? null,
    userId: params.userId || 'usr_system',
    userName: params.userName || 'System',
    role: params.role || 'cashier',
    approvedBy: params.approvedBy,
    reasonCode: params.reasonCode,
    reasonNote: params.reasonNote,
    timestampUtc: now.toISOString(),
    timestampIst: formatIstTimestamp(now),
    deviceId: getLocalDeviceId(),
    isLeakageAlert: Boolean(params.isLeakageAlert),
    severity: params.severity || (params.isLeakageAlert ? 'warning' : 'info'),
    summary: params.summary,
    createdAt: now.toISOString(),
  };

  // Append-only write using add() so existing IDs can never be overwritten
  await db.auditLogs.add(entry);
  return entry;
}

export async function getAllAuditLogs(limit = 500): Promise<ImmutableAuditEntry[]> {
  const rows = await db.auditLogs.orderBy('createdAt').reverse().limit(limit).toArray();
  return rows as ImmutableAuditEntry[];
}

export async function getLeakageAlerts(limit = 50): Promise<ImmutableAuditEntry[]> {
  const rows = await db.auditLogs
    .orderBy('createdAt')
    .reverse()
    .filter((r: any) => Boolean(r?.isLeakageAlert))
    .limit(limit)
    .toArray();
  return rows as ImmutableAuditEntry[];
}
