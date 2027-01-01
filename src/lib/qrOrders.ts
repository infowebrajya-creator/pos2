export interface TableQrOrderItem {
  productId: string;
  productName: string;
  qty: number;
  unitRate: number;
}

export interface TableQrOrder {
  id: string;
  tableId: string;
  tableName: string;
  customerName?: string;
  customerMobile?: string;
  notes?: string;
  items: TableQrOrderItem[];
  totalAmount: number;
  status: 'pending' | 'accepted' | 'dismissed';
  createdAt: string;
}

const QR_ORDERS_KEY = 'webrajya_qr_orders';

export function getTableQrOrders(): TableQrOrder[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(QR_ORDERS_KEY);
    return raw ? (JSON.parse(raw) as TableQrOrder[]) : [];
  } catch {
    return [];
  }
}

function saveTableQrOrders(orders: TableQrOrder[]): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(QR_ORDERS_KEY, JSON.stringify(orders.slice(0, 100)));
    window.dispatchEvent(new CustomEvent('webrajya:qr-order'));
  } catch {
    // ignore storage quota errors
  }
}

export function createTableQrOrder(input: Omit<TableQrOrder, 'id' | 'status' | 'createdAt'>): TableQrOrder {
  const order: TableQrOrder = {
    ...input,
    id: `qr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    status: 'pending',
    createdAt: new Date().toISOString(),
  };
  saveTableQrOrders([order, ...getTableQrOrders()]);
  return order;
}

export function updateTableQrOrderStatus(id: string, status: TableQrOrder['status']): void {
  const next = getTableQrOrders().map((o) => (o.id === id ? { ...o, status } : o));
  saveTableQrOrders(next);
}

export function clearDismissedQrOrders(): void {
  saveTableQrOrders(getTableQrOrders().filter((o) => o.status === 'pending'));
}
