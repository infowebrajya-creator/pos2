import React, { useEffect, useMemo, useState } from 'react';
import {
  Tag, Plus, Search, Eye, Edit3, Copy, Power, PowerOff, Trash2,
  BarChart3, ShoppingBag, Sparkles, Clock, CheckCircle2, FileText, AlertCircle
} from 'lucide-react';
import { usePromotionStore } from '../../store/usePromotionStore';
import { useProductStore } from '../../store/useProductStore';
import { useSalesStore } from '../../store/useSalesStore';
import { getEffectivePromotionStatus } from '../../lib/promotionEngine';
import { PromotionFormModal } from './PromotionFormModal';
import { PromotionReportsTab } from './PromotionReportsTab';
import type { Promotion, PromotionScope, PromotionStatus, PromotionType } from '../../types';

interface PromotionsSectionProps {
  onToast: (type: 'success' | 'error' | 'info', title: string, desc?: string) => void;
}

const PROMO_TYPE_LABELS: Record<PromotionType, string> = {
  buy_x_get_y: 'Buy X Get Y Free',
  pct_discount: '% Discount',
  flat_discount: 'Flat ₹ Discount',
  special_price: 'Special Selling Price',
  bill_discount: 'Cart / Bill Offer',
};

const STATUS_BADGE: Record<PromotionStatus, string> = {
  active: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  scheduled: 'bg-blue-50 text-blue-700 border-blue-200',
  expired: 'bg-slate-100 text-slate-600 border-slate-200',
  draft: 'bg-amber-50 text-amber-700 border-amber-200',
  paused: 'bg-orange-50 text-orange-700 border-orange-200',
};

function formatOfferSummary(p: Promotion): string {
  const d = p.discount;
  if (p.promoType === 'buy_x_get_y') {
    return `Buy ${d.buyQty || 1} Get ${d.freeQty || 1} Free`;
  }
  if (p.promoType === 'pct_discount') {
    return `${d.discountValue || 0}% OFF${d.maxDiscountCap ? ` (Max ₹${d.maxDiscountCap})` : ''}`;
  }
  if (p.promoType === 'flat_discount') {
    return `₹${d.discountValue || 0} OFF`;
  }
  if (p.promoType === 'special_price') {
    return `Special ₹${d.specialPrice || 0}`;
  }
  const disc =
    d.discountType === 'flat' ? `₹${d.discountValue || 0} OFF` : `${d.discountValue || 0}% OFF`;
  return `Min ₹${d.minBillAmount || 0} → ${disc}`;
}

export const PromotionsSection: React.FC<PromotionsSectionProps> = ({ onToast }) => {
  const {
    promotions,
    redemptions,
    loadPromotions,
    loadRedemptions,
    duplicatePromotion,
    setPromotionStatus,
    deletePromotion,
  } = usePromotionStore();
  const { products, loadProducts } = useProductStore();
  const { invoices, loadInvoices } = useSalesStore();

  const [activeTab, setActiveTab] = useState<'all' | 'bill' | 'reports'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'priority' | 'startDate' | 'name'>('priority');

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [formScope, setFormScope] = useState<PromotionScope>('product');
  const [editingPromo, setEditingPromo] = useState<Promotion | null>(null);
  const [isViewOnly, setIsViewOnly] = useState(false);

  useEffect(() => {
    void loadPromotions(true);
    void loadRedemptions();
    if (products.length === 0) void loadProducts();
    if (invoices.length === 0) void loadInvoices();
  }, []);

  const productMap = useMemo(() => new Map(products.map((p) => [p.id, p.name])), [products]);

  const enrichedPromos = useMemo(() => {
    return promotions.map((p) => ({
      ...p,
      effectiveStatus: getEffectivePromotionStatus(p),
    }));
  }, [promotions]);

  const kpis = useMemo(() => {
    let active = 0;
    let upcoming = 0;
    let expired = 0;
    let draft = 0;
    for (const p of enrichedPromos) {
      if (p.effectiveStatus === 'active') active++;
      else if (p.effectiveStatus === 'scheduled') upcoming++;
      else if (p.effectiveStatus === 'expired') expired++;
      else if (p.effectiveStatus === 'draft') draft++;
    }
    return { total: enrichedPromos.length, active, upcoming, expired, draft };
  }, [enrichedPromos]);

  const filteredPromos = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return enrichedPromos
      .filter((p) => {
        if (activeTab === 'bill' && p.scope !== 'bill') return false;
        if (statusFilter !== 'all' && p.effectiveStatus !== statusFilter) return false;
        if (typeFilter !== 'all' && p.promoType !== typeFilter) return false;
        if (q) {
          const matchName = p.name.toLowerCase().includes(q);
          const matchCode = (p.code || '').toLowerCase().includes(q);
          if (!matchName && !matchCode) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'name') return a.name.localeCompare(b.name);
        if (sortBy === 'startDate') return b.startDate.localeCompare(a.startDate);
        return (b.priority || 0) - (a.priority || 0);
      });
  }, [enrichedPromos, activeTab, statusFilter, typeFilter, searchQuery, sortBy]);

  const handleOpenCreate = (scope: PromotionScope = 'product') => {
    setEditingPromo(null);
    setIsViewOnly(false);
    setFormScope(scope);
    setIsFormOpen(true);
  };

  const handleToggleActive = async (p: Promotion & { effectiveStatus: PromotionStatus }) => {
    const isCurrentlyActive = p.status === 'active' || p.status === 'scheduled';
    const nextStatus: PromotionStatus = isCurrentlyActive ? 'paused' : 'active';
    const actionLabel = isCurrentlyActive ? 'deactivate' : 'activate';
    if (!window.confirm(`Are you sure you want to ${actionLabel} "${p.name}"?`)) return;
    await setPromotionStatus(p.id, nextStatus);
    onToast('success', `Promotion ${isCurrentlyActive ? 'Deactivated' : 'Activated'}`, `"${p.name}" is now ${nextStatus}.`);
  };

  const handleDelete = async (p: Promotion) => {
    if (!window.confirm(`Delete promotion "${p.name}" permanently? Historical invoices will remain intact.`)) return;
    await deletePromotion(p.id);
    onToast('success', 'Promotion Deleted', `"${p.name}" removed.`);
  };

  const handleDuplicate = async (p: Promotion) => {
    await duplicatePromotion(p.id);
    onToast('success', 'Promotion Duplicated', `Created draft copy of "${p.name}".`);
  };

  return (
    <div className="space-y-4 font-sans text-[#1F1B16]">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-[16px] font-semibold text-[#1F1B16] flex items-center gap-2">
            <Tag className="w-4 h-4 text-[#5E554A]" strokeWidth={1.5} />
            <span>Offers</span>
          </h2>
          <p className="text-[12px] text-[#7B7266] mt-0.5">
            Dish discounts, combo deals, and bill-level offers
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => handleOpenCreate(activeTab === 'bill' ? 'bill' : 'product')}
            className="h-9 px-3.5 rounded-lg bg-[#1F1B16] hover:bg-[#332D26] text-[#F7F4EE] text-[13px] font-medium flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <Plus className="w-4 h-4" strokeWidth={1.5} />
            <span>Create offer</span>
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        {[
          { label: 'Total offers', value: kpis.total },
          { label: 'Active', value: kpis.active },
          { label: 'Upcoming', value: kpis.upcoming },
          { label: 'Expired', value: kpis.expired },
          { label: 'Draft', value: kpis.draft },
        ].map((card) => (
          <div key={card.label} className="p-3.5 bg-[#FDFBF7] border border-[#1F1B16]/10 rounded-xl shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
            <div className="text-[12px] text-[#7B7266]">{card.label}</div>
            <div className="text-xl font-semibold font-mono tabular-nums text-[#1F1B16] mt-1">{card.value}</div>
          </div>
        ))}
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap items-center gap-1 bg-[#FDFBF7] border border-[#1F1B16]/10 rounded-xl p-1 w-fit">
        <button
          type="button"
          onClick={() => setActiveTab('all')}
          className={`px-3 py-1.5 rounded-lg text-[13px] font-medium flex items-center gap-1.5 cursor-pointer transition-colors ${
            activeTab === 'all' ? 'bg-[#1F1B16] text-[#F7F4EE]' : 'text-[#5E554A] hover:text-[#1F1B16]'
          }`}
        >
          <Tag className="w-3.5 h-3.5" strokeWidth={1.5} /> All offers
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('bill')}
          className={`px-3 py-1.5 rounded-lg text-[13px] font-medium flex items-center gap-1.5 cursor-pointer transition-colors ${
            activeTab === 'bill' ? 'bg-[#1F1B16] text-[#F7F4EE]' : 'text-[#5E554A] hover:text-[#1F1B16]'
          }`}
        >
          <ShoppingBag className="w-3.5 h-3.5" strokeWidth={1.5} /> Bill offers
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('reports')}
          className={`px-3 py-1.5 rounded-lg text-[13px] font-medium flex items-center gap-1.5 cursor-pointer transition-colors ${
            activeTab === 'reports' ? 'bg-[#1F1B16] text-[#F7F4EE]' : 'text-[#5E554A] hover:text-[#1F1B16]'
          }`}
        >
          <BarChart3 className="w-3.5 h-3.5" strokeWidth={1.5} /> Reports
        </button>
      </div>

      {activeTab === 'reports' ? (
        <PromotionReportsTab promotions={promotions} redemptions={redemptions} invoices={invoices} />
      ) : (
        <>
          {/* Filter & Search Bar */}
          <div className="flex flex-wrap items-center gap-2.5 bg-[#FDFBF7] border border-[#1F1B16]/10 rounded-xl p-3">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-4 h-4 text-[#7B7266] absolute left-3 top-1/2 -translate-y-1/2" strokeWidth={1.5} />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search offers"
                className="w-full h-9 pl-9 pr-3 bg-[#F7F4EE] border border-[#1F1B16]/10 rounded-lg text-[13px] text-[#1F1B16] placeholder-[#7B7266] focus:outline-none focus:border-[#1F1B16]/30 focus:bg-[#FDFBF7]"
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="h-9 px-2.5 bg-[#F7F4EE] border border-[#1F1B16]/10 rounded-lg text-[13px] font-medium text-[#1F1B16]"
            >
              <option value="all">All statuses</option>
              <option value="active">Active</option>
              <option value="scheduled">Upcoming</option>
              <option value="expired">Expired</option>
              <option value="draft">Draft</option>
              <option value="paused">Paused</option>
            </select>

            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="h-9 px-2.5 bg-[#F7F4EE] border border-[#1F1B16]/10 rounded-lg text-[13px] font-medium text-[#1F1B16]"
            >
              <option value="all">All types</option>
              <option value="buy_x_get_y">Buy X Get Y</option>
              <option value="pct_discount">% Discount</option>
              <option value="flat_discount">Flat ₹ discount</option>
              <option value="special_price">Special price</option>
              <option value="bill_discount">Bill offer</option>
            </select>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as any)}
              className="h-9 px-2.5 bg-[#F7F4EE] border border-[#1F1B16]/10 rounded-lg text-[13px] font-medium text-[#1F1B16]"
            >
              <option value="priority">Sort: Priority</option>
              <option value="startDate">Sort: Start date</option>
              <option value="name">Sort: Name</option>
            </select>
          </div>

          {/* Promotions Table */}
          <div className="bg-[#FDFBF7] border border-[#1F1B16]/10 rounded-xl overflow-x-auto shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
            <table className="w-full text-left border-collapse text-[13px]">
              <thead className="bg-[#F7F4EE] text-[#5E554A] text-[12px] font-medium border-b border-[#1F1B16]/10">
                <tr>
                  <th className="py-2.5 px-3">Offer</th>
                  <th className="py-2.5 px-3">Type</th>
                  <th className="py-2.5 px-3">Applies to</th>
                  <th className="py-2.5 px-3">Discount</th>
                  <th className="py-2.5 px-3">Start date</th>
                  <th className="py-2.5 px-3">End date</th>
                  <th className="py-2.5 px-3">Start time</th>
                  <th className="py-2.5 px-3">End time</th>
                  <th className="py-2.5 px-3 text-center">Status</th>
                  <th className="py-2.5 px-3 text-center">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1F1B16]/8">
                {filteredPromos.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="py-12 text-center text-[#7B7266]">
                      No offers yet. Select Create offer to add one.
                    </td>
                  </tr>
                ) : (
                  filteredPromos.map((p) => {
                    const prodSummary =
                      p.scope === 'bill'
                        ? 'Entire Cart / Bill'
                        : p.productIds.length > 0
                        ? `${p.productIds.length} Product(s): ${p.productIds
                            .slice(0, 2)
                            .map((id) => productMap.get(id) || id)
                            .join(', ')}${p.productIds.length > 2 ? '...' : ''}`
                        : p.conditions.categories.length > 0
                        ? `Categories: ${p.conditions.categories.join(', ')}`
                        : 'All Products';

                    return (
                      <tr key={p.id} className="hover:bg-[#F7F4EE]">
                        <td className="py-2.5 px-3">
                          <div className="font-bold text-[#1F1B16]">{p.name}</div>
                          {p.code && (
                            <span className="inline-block mt-0.5 text-[10px] font-mono px-1.5 py-0.2 bg-slate-100 border border-slate-200 rounded">
                              CODE: {p.code}
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 font-semibold text-[#334155]">
                          {PROMO_TYPE_LABELS[p.promoType]}
                        </td>
                        <td className="py-2.5 px-3 text-[#5E554A] max-w-[180px] truncate" title={prodSummary}>
                          {prodSummary}
                        </td>
                        <td className="py-2.5 px-3 font-mono font-semibold text-[#15803D]">
                          {formatOfferSummary(p)}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-[#7B7266]">{p.startDate}</td>
                        <td className="py-2.5 px-3 font-mono text-[#7B7266]">{p.endDate}</td>
                        <td className="py-2.5 px-3 font-mono text-[#7B7266]">{p.startTime}</td>
                        <td className="py-2.5 px-3 font-mono text-[#7B7266]">{p.endTime}</td>
                        <td className="py-2.5 px-3 text-center">
                          <span
                            className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase border ${
                              STATUS_BADGE[p.effectiveStatus]
                            }`}
                          >
                            {p.effectiveStatus === 'scheduled' ? 'Upcoming' : p.effectiveStatus}
                          </span>
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="flex items-center justify-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingPromo(p);
                                setIsViewOnly(true);
                                setIsFormOpen(true);
                              }}
                              className="p-1.5 rounded hover:bg-slate-100 text-[#5E554A] cursor-pointer"
                              title="View"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingPromo(p);
                                setIsViewOnly(false);
                                setIsFormOpen(true);
                              }}
                              className="p-1.5 rounded hover:bg-blue-50 text-[#B45309] cursor-pointer"
                              title="Edit"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDuplicate(p)}
                              className="p-1.5 rounded hover:bg-purple-50 text-[#7C3AED] cursor-pointer"
                              title="Duplicate"
                            >
                              <Copy className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleToggleActive(p)}
                              className={`p-1.5 rounded cursor-pointer ${
                                p.status === 'active' || p.status === 'scheduled'
                                  ? 'hover:bg-orange-50 text-[#D97706]'
                                  : 'hover:bg-emerald-50 text-[#15803D]'
                              }`}
                              title={p.status === 'active' || p.status === 'scheduled' ? 'Deactivate' : 'Activate'}
                            >
                              {p.status === 'active' || p.status === 'scheduled' ? (
                                <PowerOff className="w-3.5 h-3.5" />
                              ) : (
                                <Power className="w-3.5 h-3.5" />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDelete(p)}
                              className="p-1.5 rounded hover:bg-red-50 text-[#DC2626] cursor-pointer"
                              title="Delete"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </>
      )}

      <PromotionFormModal
        isOpen={isFormOpen}
        onClose={() => setIsFormOpen(false)}
        editingPromotion={editingPromo}
        defaultScope={formScope}
        readOnly={isViewOnly}
        onToast={onToast}
      />
    </div>
  );
};
