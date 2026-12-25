import { create } from 'zustand';
import { db } from '../lib/db';
import { hashPassword } from '../utils/sanitize';
import type { RolePermissions, StaffUser, UserRole } from '../types';

export const ROLE_PERMISSION_PRESETS: Record<UserRole, RolePermissions> = {
  admin: {
    billing: true,
    tables: true,
    kitchen: true,
    products: true,
    inventory: true,
    customers: true,
    sales: true,
    promotions: true,
    settings: true,
    staffAdmin: true,
    canEditPrice: true,
    canGiveDiscount: true,
    canCancelInvoice: true,
    canAdjustStock: true,
    canExportData: true
  },
  manager: {
    billing: true,
    tables: true,
    kitchen: true,
    products: true,
    inventory: true,
    customers: true,
    sales: true,
    promotions: true,
    settings: false,
    staffAdmin: false,
    canEditPrice: true,
    canGiveDiscount: true,
    canCancelInvoice: true,
    canAdjustStock: true,
    canExportData: true
  },
  salesperson: {
    billing: true,
    tables: true,
    kitchen: false,
    products: false,
    inventory: false,
    customers: true,
    sales: true,
    promotions: false,
    settings: false,
    staffAdmin: false,
    canEditPrice: false,
    canGiveDiscount: false,
    canCancelInvoice: false,
    canAdjustStock: false,
    canExportData: false
  },
  cashier: {
    billing: true,
    tables: true,
    kitchen: false,
    products: false,
    inventory: false,
    customers: true,
    sales: true,
    promotions: false,
    settings: false,
    staffAdmin: false,
    canEditPrice: false,
    canGiveDiscount: false,
    canCancelInvoice: false,
    canAdjustStock: false,
    canExportData: false
  },
  waiter: {
    billing: true,
    tables: true,
    kitchen: true,
    products: false,
    inventory: false,
    customers: false,
    sales: false,
    promotions: false,
    settings: false,
    staffAdmin: false,
    canEditPrice: false,
    canGiveDiscount: false,
    canCancelInvoice: false,
    canAdjustStock: false,
    canExportData: false
  },
  kitchen: {
    billing: false,
    tables: false,
    kitchen: true,
    products: false,
    inventory: false,
    customers: false,
    sales: false,
    promotions: false,
    settings: false,
    staffAdmin: false,
    canEditPrice: false,
    canGiveDiscount: false,
    canCancelInvoice: false,
    canAdjustStock: false,
    canExportData: false
  }
};

interface StaffState {
  staff: StaffUser[];
  isLoading: boolean;
  error: string | null;
  loadStaff: () => Promise<void>;
  addStaff: (input: {
    name: string;
    pin: string;
    role: UserRole;
    roleLabel?: string;
    permissions: RolePermissions;
    isActive?: boolean;
  }) => Promise<StaffUser>;
  updateStaff: (
    id: string,
    updates: {
      name?: string;
      pin?: string;
      role?: UserRole;
      roleLabel?: string;
      permissions?: RolePermissions;
      isActive?: boolean;
    }
  ) => Promise<void>;
  deleteStaff: (id: string) => Promise<void>;
}

const mapStaffRow = (row: any): StaffUser => {
  const role = (['admin', 'manager', 'salesperson', 'cashier', 'waiter', 'kitchen'].includes(row.role)
    ? row.role
    : 'salesperson') as UserRole;
  return {
    id: row.id,
    name: String(row.name || '').toUpperCase(),
    email: row.email || undefined,
    role,
    roleLabel: row.role_label || undefined,
    permissions: {
      ...ROLE_PERMISSION_PRESETS[role],
      ...(row.permissions || {})
    },
    isActive: row.is_active !== false,
    createdAt: row.created_at || new Date().toISOString(),
    updatedAt: row.updated_at || new Date().toISOString()
  };
};

export const useStaffStore = create<StaffState>((set, get) => ({
  staff: [],
  isLoading: false,
  error: null,

  loadStaff: async () => {
    set({ isLoading: true, error: null });
    try {
      const localStaff = await db.staffUsers.orderBy('createdAt').reverse().toArray();
      set({
        staff: localStaff.map(({ passwordHash: _ph, ...u }) => u),
        isLoading: false,
        error: null
      });
    } catch (err: any) {
      set({ isLoading: false, error: err?.message || 'Failed to load staff.' });
    }
  },

  addStaff: async ({ name, pin, role, roleLabel, permissions, isActive = true }) => {
    const cleanName = name.trim().toUpperCase();
    const existing = await db.staffUsers.where('name').equalsIgnoreCase(cleanName).first();
    if (existing) {
      throw new Error(`Staff name "${cleanName}" is already registered.`);
    }

    const passwordHash = await hashPassword(pin.trim());
    const now = new Date().toISOString();
    const id = 'usr_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6);

    const created: StaffUser & { passwordHash?: string } = {
      id,
      name: cleanName,
      role,
      roleLabel: roleLabel?.trim() || undefined,
      permissions: { ...ROLE_PERMISSION_PRESETS[role], ...permissions },
      isActive,
      createdAt: now,
      updatedAt: now,
      passwordHash
    };

    await db.staffUsers.put(created);
    const { passwordHash: _ph, ...publicUser } = created;
    set({ staff: [publicUser, ...get().staff] });
    return publicUser;
  },

  updateStaff: async (id, updates) => {
    const existing = await db.staffUsers.get(id);
    if (!existing) throw new Error('Staff member not found.');

    const updatedRecord: StaffUser & { passwordHash?: string } = {
      ...existing,
      name: updates.name !== undefined ? updates.name.trim().toUpperCase() : existing.name,
      role: updates.role !== undefined ? updates.role : existing.role,
      roleLabel: updates.roleLabel !== undefined ? updates.roleLabel.trim() || undefined : existing.roleLabel,
      permissions: updates.permissions !== undefined ? updates.permissions : existing.permissions,
      isActive: updates.isActive !== undefined ? updates.isActive : existing.isActive,
      passwordHash: updates.pin && updates.pin.trim() ? await hashPassword(updates.pin.trim()) : existing.passwordHash,
      updatedAt: new Date().toISOString()
    };

    await db.staffUsers.put(updatedRecord);
    const { passwordHash: _ph, ...publicUser } = updatedRecord;
    set({
      staff: get().staff.map((u) => (u.id === id ? publicUser : u))
    });
  },

  deleteStaff: async (id) => {
    await db.staffUsers.delete(id);
    set({ staff: get().staff.filter((u) => u.id !== id) });
  }
}));
