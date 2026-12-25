import React, { useEffect, useState } from 'react';
import { X, Plus, Minus, Delete, Sparkles } from 'lucide-react';
import { useBillingStore } from '../../store/useBillingStore';
import { formatCurrency } from '../../utils/formatters';

interface QuickPriceModalProps {
  isOpen: boolean;
  onClose: () => void;
  onToast: (type: 'success' | 'error' | 'info', title: string, desc?: string) => void;
}

const COMMON_PRESETS = [50, 100, 150, 200, 250, 300, 500, 1000];

const ITEM_NAME_TAGS = [
  'Custom Item',
  'Special Dish',
  'Thali / Combo',
  'Beverage',
  'Dessert',
  'Snacks',
  'Parcel / Extra',
];

const GST_OPTIONS = [0, 5, 12, 18];

export const QuickPriceModal: React.FC<QuickPriceModalProps> = ({
  isOpen,
  onClose,
  onToast
}) => {
  const { addCustomItem, invoiceType } = useBillingStore();

  const [selectedTag, setSelectedTag] = useState('Custom Item');
  const [customName, setCustomName] = useState('');
  const [amountStr, setAmountStr] = useState('100');
  const [qty, setQty] = useState(1);
  const [gstRate, setGstRate] = useState<number>(invoiceType === 'gst' ? 5 : 0);

  useEffect(() => {
    if (isOpen) {
      setGstRate(invoiceType === 'gst' ? 5 : 0);
    }
  }, [isOpen, invoiceType]);

  if (!isOpen) return null;

  const handleKeypadPress = (val: string) => {
    if (typeof navigator !== 'undefined' && navigator.vibrate) {
      navigator.vibrate(25);
    }

    if (val === 'C') {
      setAmountStr('0');
      return;
    }
    if (val === 'BACK') {
      setAmountStr((prev) => (prev.length > 1 ? prev.slice(0, -1) : '0'));
      return;
    }
    setAmountStr((prev) => {
      if (prev === '0') return val === '00' ? '0' : val;
      if (prev.length >= 6) return prev;
      return prev + val;
    });
  };

  const handlePresetSelect = (val: number) => {
    if (typeof navigator !== 'undefined' && navigator.vibrate) {
      navigator.vibrate(25);
    }
    setAmountStr(String(val));
  };

  const handleAdd = () => {
    const rate = parseFloat(amountStr);
    if (!rate || rate <= 0) {
      onToast('error', 'Enter Amount', 'Please specify a valid item price.');
      return;
    }

    const itemName = customName.trim() || selectedTag;

    addCustomItem({
      name: itemName,
      rate,
      qty,
      unit: 'Pcs',
      hsnCode: '9963',
      gstRate: invoiceType === 'gst' ? gstRate : 0
    });

    if (typeof navigator !== 'undefined' && navigator.vibrate) {
      navigator.vibrate([40, 30, 40]);
    }

    onClose();
    setAmountStr('100');
    setQty(1);
    setCustomName('');
  };

  const currentRate = parseFloat(amountStr) || 0;
  const currentTotal = currentRate * qty;
  const effectiveLabel = customName.trim() || selectedTag;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-xs text-[var(--wr-text)]"
      onClick={onClose}
    >
      <div
        className="bg-[var(--wr-surface)] rounded-t-2xl sm:rounded-2xl w-full max-w-md max-h-[92vh] flex flex-col shadow-2xl overflow-hidden border border-[var(--wr-border)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 py-3 bg-[var(--wr-espresso)] text-[var(--wr-background)] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[var(--wr-primary)] text-white flex items-center justify-center">
              <Sparkles className="w-4 h-4" strokeWidth={1.5} />
            </div>
            <div>
              <h3 className="text-[15px] font-semibold leading-tight">
                Add Custom Item
              </h3>
              <p className="text-[12px] text-[var(--wr-background)]/75">
                Enter price &amp; optional name for this order
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center text-[var(--wr-background)]/80 hover:text-white rounded-lg cursor-pointer"
            aria-label="Close custom item modal"
          >
            <X className="w-5 h-5" strokeWidth={1.5} />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-4 space-y-3 overflow-y-auto min-h-0">
          {/* Amount Display & Qty */}
          <div className="p-3 bg-[var(--wr-background)] border border-[var(--wr-border)] rounded-xl flex items-center justify-between gap-3">
            <div className="min-w-0">
              <span className="text-[12px] font-medium text-[var(--wr-text-secondary)] block">
                Item Price (₹)
              </span>
              <div className="text-2xl font-semibold text-[var(--wr-success)] font-mono tracking-tight tabular-nums">
                ₹{amountStr}
              </div>
              {qty > 1 && (
                <div className="text-[12px] text-[var(--wr-text-secondary)] font-mono mt-0.5 tabular-nums">
                  Total: <span className="font-semibold text-[var(--wr-text)]">{formatCurrency(currentTotal)}</span>
                </div>
              )}
            </div>

            {/* Qty +/- Buttons (>= 44px) */}
            <div className="flex items-center gap-1 bg-[var(--wr-surface)] p-1 rounded-xl border border-[var(--wr-border)] shrink-0">
              <button
                type="button"
                onClick={() => setQty((q) => Math.max(1, q - 1))}
                className="w-11 h-11 min-w-[44px] min-h-[44px] bg-[var(--wr-background)] hover:bg-[var(--wr-surface-muted)] text-[var(--wr-text)] rounded-lg flex items-center justify-center transition-colors cursor-pointer"
                aria-label="Decrease custom item quantity"
              >
                <Minus className="w-4 h-4" strokeWidth={1.5} />
              </button>
              <span className="w-8 text-center text-[14px] font-mono font-semibold text-[var(--wr-text)] tabular-nums">
                {qty}
              </span>
              <button
                type="button"
                onClick={() => setQty((q) => q + 1)}
                className="w-11 h-11 min-w-[44px] min-h-[44px] bg-[var(--wr-espresso)] hover:opacity-90 text-[var(--wr-background)] rounded-lg flex items-center justify-center transition-colors cursor-pointer"
                aria-label="Increase custom item quantity"
              >
                <Plus className="w-4 h-4" strokeWidth={1.5} />
              </button>
            </div>
          </div>

          {/* Optional Custom Item Name */}
          <div>
            <label className="block text-[12px] font-medium text-[var(--wr-text-secondary)] mb-1">
              Item Name (optional)
            </label>
            <input
              type="text"
              value={customName}
              onChange={(e) => setCustomName(e.target.value)}
              placeholder={`Defaults to "${selectedTag}"`}
              className="w-full min-h-[44px] px-3 rounded-lg bg-[var(--wr-background)] border border-[var(--wr-border)] text-[14px] text-[var(--wr-text)] placeholder:text-[var(--wr-text-muted)] focus:outline-none focus:border-[var(--wr-primary)] focus:bg-[var(--wr-surface)]"
            />
          </div>

          {/* Item Category Tag Chips */}
          <div>
            <div className="text-[12px] font-medium text-[var(--wr-text-secondary)] mb-1.5">
              Quick Label
            </div>
            <div className="flex flex-wrap gap-1.5">
              {ITEM_NAME_TAGS.map((tag) => {
                const isSelected = selectedTag === tag && !customName.trim();
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => {
                      setSelectedTag(tag);
                      setCustomName('');
                    }}
                    className={`min-h-[36px] px-3 py-1 rounded-lg text-[12px] font-medium transition-colors cursor-pointer border ${
                      isSelected
                        ? 'bg-[var(--wr-espresso)] text-[var(--wr-background)] border-[var(--wr-espresso)]'
                        : 'bg-[var(--wr-background)] text-[var(--wr-text-secondary)] border-[var(--wr-border)] hover:text-[var(--wr-text)]'
                    }`}
                  >
                    {tag}
                  </button>
                );
              })}
            </div>
          </div>

          {/* GST Rate Selector (only when GST mode is active) */}
          {invoiceType === 'gst' && (
            <div>
              <div className="text-[12px] font-medium text-[var(--wr-text-secondary)] mb-1.5">
                GST Rate (Inclusive)
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {GST_OPTIONS.map((rate) => (
                  <button
                    key={rate}
                    type="button"
                    onClick={() => setGstRate(rate)}
                    className={`min-h-[44px] rounded-lg text-[13px] font-mono font-medium transition-colors cursor-pointer border ${
                      gstRate === rate
                        ? 'bg-[var(--wr-espresso)] text-[var(--wr-background)] border-[var(--wr-espresso)]'
                        : 'bg-[var(--wr-background)] text-[var(--wr-text-secondary)] border-[var(--wr-border)] hover:text-[var(--wr-text)]'
                    }`}
                  >
                    {rate}%
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Quick Price Preset Buttons */}
          <div>
            <div className="text-[12px] font-medium text-[var(--wr-text-secondary)] mb-1.5">
              Quick Amounts
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              {COMMON_PRESETS.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => handlePresetSelect(p)}
                  className={`min-h-[44px] rounded-lg text-[13px] font-mono font-medium transition-colors cursor-pointer border tabular-nums ${
                    amountStr === String(p)
                      ? 'bg-[var(--wr-primary)] text-white border-[var(--wr-primary)]'
                      : 'bg-[var(--wr-background)] text-[var(--wr-text)] border-[var(--wr-border)] hover:bg-[var(--wr-surface-muted)]'
                  }`}
                >
                  ₹{p}
                </button>
              ))}
            </div>
          </div>

          {/* Numeric Touch Keypad */}
          <div className="bg-[var(--wr-background)] p-2 rounded-xl border border-[var(--wr-border)]">
            <div className="grid grid-cols-3 gap-1.5 font-mono text-[15px]">
              {['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '00'].map((digit) => (
                <button
                  key={digit}
                  type="button"
                  onClick={() => handleKeypadPress(digit)}
                  className="min-h-[44px] bg-[var(--wr-surface)] hover:bg-[var(--wr-surface-muted)] rounded-lg border border-[var(--wr-border)] font-medium text-[var(--wr-text)] transition-colors cursor-pointer"
                >
                  {digit}
                </button>
              ))}
              <button
                type="button"
                onClick={() => handleKeypadPress('BACK')}
                className="min-h-[44px] bg-[var(--wr-danger)]/10 hover:bg-[var(--wr-danger)]/20 text-[var(--wr-danger)] rounded-lg border border-[var(--wr-danger)]/30 font-medium flex items-center justify-center transition-colors cursor-pointer"
                title="Backspace"
                aria-label="Backspace"
              >
                <Delete className="w-4 h-4" strokeWidth={1.5} />
              </button>
            </div>
          </div>
        </div>

        {/* Footer Add Button */}
        <div className="p-3 bg-[var(--wr-background)] border-t border-[var(--wr-border)] shrink-0">
          <button
            type="button"
            onClick={handleAdd}
            className="w-full min-h-[48px] px-4 bg-[var(--wr-primary)] hover:bg-[var(--wr-primary-hover)] text-white font-semibold text-[14px] rounded-xl flex items-center justify-center gap-2 cursor-pointer transition-colors"
          >
            <Plus className="w-4 h-4" strokeWidth={1.75} />
            <span>
              Add {qty > 1 ? `${qty}× ` : ''}{effectiveLabel} ({formatCurrency(currentTotal)})
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
