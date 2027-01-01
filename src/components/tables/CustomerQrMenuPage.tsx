import React, { useEffect, useMemo, useState } from 'react';
import { ShoppingBag, Plus, Minus, CheckCircle2, Search, UtensilsCrossed } from 'lucide-react';
import { useProductStore } from '../../store/useProductStore';
import { useSettingsStore } from '../../store/useSettingsStore';
import { createTableQrOrder } from '../../lib/qrOrders';
import { pushLocalStateToLan } from '../../lib/lanSync';

interface CustomerQrMenuPageProps {
  tableId: string;
  tableName: string;
}

export const CustomerQrMenuPage: React.FC<CustomerQrMenuPageProps> = ({ tableId, tableName }) => {
  const { products, loadProducts } = useProductStore();
  const { shopProfile, billingSettings, loadSettings } = useSettingsStore();

  const [search, setSearch] = useState('');
  const [selectedCat, setSelectedCat] = useState('All');
  const [cart, setCart] = useState<Record<string, number>>({});
  const [customerName, setCustomerName] = useState('');
  const [notes, setNotes] = useState('');
  const [submittedOrderId, setSubmittedOrderId] = useState<string | null>(null);

  useEffect(() => {
    void loadSettings();
    void loadProducts();
  }, [loadSettings, loadProducts]);

  const isEnabled = billingSettings?.enableTableQrOrdering === true;

  const activeDishes = useMemo(
    () => products.filter((p) => p.isActive !== false),
    [products]
  );

  const categories = useMemo(() => {
    const unique = Array.from(new Set(activeDishes.map((p) => p.category || 'Menu')));
    return ['All', ...unique];
  }, [activeDishes]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return activeDishes.filter((p) => {
      if (selectedCat !== 'All' && p.category !== selectedCat) return false;
      if (!q) return true;
      return p.name.toLowerCase().includes(q) || (p.category || '').toLowerCase().includes(q);
    });
  }, [activeDishes, search, selectedCat]);

  const cartItems = useMemo(() => {
    return Object.entries(cart)
      .filter(([, qty]) => qty > 0)
      .map(([productId, qty]) => {
        const prod = activeDishes.find((p) => p.id === productId);
        if (!prod) return null;
        return {
          productId: prod.id,
          productName: prod.name,
          qty,
          unitRate: prod.saleRate || prod.mrp || 0,
        };
      })
      .filter(Boolean) as { productId: string; productName: string; qty: number; unitRate: number }[];
  }, [cart, activeDishes]);

  const totalAmount = useMemo(
    () => cartItems.reduce((sum, item) => sum + item.qty * item.unitRate, 0),
    [cartItems]
  );

  const totalQty = useMemo(
    () => cartItems.reduce((sum, item) => sum + item.qty, 0),
    [cartItems]
  );

  const adjustQty = (id: string, delta: number) => {
    setCart((prev) => {
      const next = Math.max(0, (prev[id] || 0) + delta);
      return { ...prev, [id]: next };
    });
  };

  const handlePlaceOrder = (e: React.FormEvent) => {
    e.preventDefault();
    if (cartItems.length === 0) return;
    const order = createTableQrOrder({
      tableId,
      tableName,
      customerName: customerName.trim() || undefined,
      notes: notes.trim() || undefined,
      items: cartItems,
      totalAmount,
    });
    void pushLocalStateToLan();
    setCart({});
    setNotes('');
    setSubmittedOrderId(order.id);
  };

  if (!isEnabled) {
    return (
      <div className="min-h-screen bg-[#F7F4EC] flex items-center justify-center p-6 text-center">
        <div className="max-w-sm bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-2">
          <UtensilsCrossed className="w-10 h-10 text-amber-600 mx-auto" />
          <h1 className="text-lg font-bold text-[#111827]">{shopProfile.shopName || 'PRO POS'}</h1>
          <p className="text-xs text-[#6B7280]">
            Table QR Self-Ordering is currently turned OFF by the restaurant. Please place your order with our staff.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F7F4EC] text-[#111827] pb-28">
      {/* Header */}
      <header className="sticky top-0 z-20 bg-[#1F1B16] text-white px-4 py-3 shadow-sm">
        <div className="max-w-2xl mx-auto flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <img src="./logo.png" alt="PRO POS" className="w-8 h-8 rounded-lg bg-white p-0.5 object-contain shrink-0" />
            <div className="min-w-0">
              <div className="text-sm font-bold truncate">{shopProfile.shopName || 'Digital Menu'}</div>
              <div className="text-[11px] text-amber-300 font-semibold">Table: {tableName}</div>
            </div>
          </div>
          {totalQty > 0 && (
            <span className="px-2.5 py-1 rounded-full bg-amber-600 text-white text-xs font-bold font-mono">
              {totalQty} • ₹{totalAmount.toFixed(0)}
            </span>
          )}
        </div>
      </header>

      <div className="max-w-2xl mx-auto p-3.5 space-y-3">
        {submittedOrderId && (
          <div className="bg-emerald-50 border border-emerald-300 rounded-2xl p-4 flex items-start gap-3">
            <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
            <div className="text-xs text-emerald-900">
              <div className="font-bold text-sm">Order Sent to Kitchen!</div>
              <p className="mt-0.5">Your order for <strong>{tableName}</strong> has been received. You can add more items anytime.</p>
            </div>
          </div>
        )}

        {/* Search & Categories */}
        <div className="relative">
          <Search className="w-4 h-4 text-[#6B7280] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search dishes..."
            className="w-full h-10 pl-9 pr-3 bg-white border border-slate-200 rounded-xl text-sm"
          />
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCat(cat)}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold shrink-0 cursor-pointer ${
                selectedCat === cat
                  ? 'bg-[#1F1B16] text-white'
                  : 'bg-white text-[#374151] border border-slate-200'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        {/* Dishes */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {filtered.map((dish) => {
            const qty = cart[dish.id] || 0;
            const price = dish.saleRate || dish.mrp || 0;
            return (
              <div
                key={dish.id}
                className="bg-white border border-slate-200 rounded-xl p-3 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="text-sm font-bold text-[#111827] truncate">{dish.name}</div>
                  <div className="text-[11px] text-[#6B7280]">{dish.category}</div>
                  <div className="text-sm font-black text-emerald-800 font-mono mt-1">₹{price.toFixed(0)}</div>
                </div>
                {qty === 0 ? (
                  <button
                    type="button"
                    onClick={() => adjustQty(dish.id, 1)}
                    className="h-9 px-3.5 rounded-lg bg-[#1F1B16] text-white text-xs font-bold shrink-0 cursor-pointer"
                  >
                    + Add
                  </button>
                ) : (
                  <div className="flex items-center gap-1.5 bg-[#F7F4EC] border border-amber-300 rounded-lg p-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => adjustQty(dish.id, -1)}
                      className="w-7 h-7 rounded bg-white flex items-center justify-center cursor-pointer"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="w-5 text-center text-xs font-bold font-mono">{qty}</span>
                    <button
                      type="button"
                      onClick={() => adjustQty(dish.id, 1)}
                      className="w-7 h-7 rounded bg-white flex items-center justify-center cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Bottom Checkout Bar */}
      {cartItems.length > 0 && (
        <form
          onSubmit={handlePlaceOrder}
          className="fixed bottom-0 inset-x-0 z-30 bg-white border-t border-slate-200 p-3 shadow-lg"
        >
          <div className="max-w-2xl mx-auto space-y-2">
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Your Name (Optional)"
                className="h-9 px-2.5 bg-[#F7F4EC] border border-slate-200 rounded-lg text-xs"
              />
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Cooking note (e.g. Less spicy)"
                className="h-9 px-2.5 bg-[#F7F4EC] border border-slate-200 rounded-lg text-xs"
              />
            </div>
            <button
              type="submit"
              className="w-full h-11 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
            >
              <ShoppingBag className="w-4 h-4" />
              Place Order for {tableName} ({totalQty} items • ₹{totalAmount.toFixed(0)})
            </button>
          </div>
        </form>
      )}
    </div>
  );
};
