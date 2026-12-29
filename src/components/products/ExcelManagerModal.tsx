import React, { useMemo, useState, useEffect } from 'react';
import * as XLSX from 'xlsx';
import { FileSpreadsheet, Download, Save, Search, RotateCcw, TrendingUp } from 'lucide-react';
import { Modal } from '../common/Modal';
import type { Product, GstRate } from '../../types';

interface ExcelManagerModalProps {
  isOpen: boolean;
  onClose: () => void;
  products: Product[];
  categories: string[];
  onUpdateProduct: (id: string, updates: Partial<Product>) => Promise<void>;
  onToast: (type: 'success' | 'error' | 'info', title: string, desc?: string) => void;
}

type EditableFields = {
  name: string;
  barcode: string;
  category: string;
  mrp: number;
  purchaseRate: number;
  saleRate: number;
  gstRate: GstRate;
  stockQty: number;
};

export const ExcelManagerModal: React.FC<ExcelManagerModalProps> = ({
  isOpen,
  onClose,
  products,
  categories,
  onUpdateProduct,
  onToast,
}) => {
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('All');
  const [edits, setEdits] = useState<Record<string, Partial<EditableFields>>>({});
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) {
      setEdits({});
      setSearch('');
      setCatFilter('All');
    }
  }, [isOpen]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (catFilter !== 'All' && p.category !== catFilter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        (p.barcode || '').toLowerCase().includes(q) ||
        (p.sku || '').toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
      );
    });
  }, [products, search, catFilter]);

  const modifiedIds = useMemo(() => Object.keys(edits), [edits]);

  const setField = <K extends keyof EditableFields>(
    product: Product,
    field: K,
    value: EditableFields[K]
  ) => {
    setEdits((prev) => {
      const current = { ...(prev[product.id] || {}) };
      if (product[field] === value) {
        delete current[field];
      } else {
        current[field] = value;
      }
      if (Object.keys(current).length === 0) {
        const next = { ...prev };
        delete next[product.id];
        return next;
      }
      return { ...prev, [product.id]: current };
    });
  };

  const getVal = <K extends keyof EditableFields>(product: Product, field: K): EditableFields[K] => {
    const edited = edits[product.id]?.[field];
    return (edited !== undefined ? edited : product[field]) as EditableFields[K];
  };

  const handleBulkSaleRatePct = (pct: number) => {
    setEdits((prev) => {
      const next = { ...prev };
      for (const p of filteredProducts) {
        const base = Number(next[p.id]?.saleRate ?? p.saleRate) || 0;
        const updated = Math.max(0, Math.round(base * (1 + pct / 100) * 100) / 100);
        next[p.id] = { ...(next[p.id] || {}), saleRate: updated };
      }
      return next;
    });
    onToast('info', 'Bulk Rate Applied', `Adjusted ${filteredProducts.length} row(s) by ${pct > 0 ? '+' : ''}${pct}%. Click Save to apply.`);
  };

  const handleExportXlsx = () => {
    const rows = filteredProducts.map((p) => ({
      SKU: p.sku,
      Barcode: getVal(p, 'barcode'),
      ProductName: getVal(p, 'name'),
      Category: getVal(p, 'category'),
      MRP: getVal(p, 'mrp'),
      PurchaseRate: getVal(p, 'purchaseRate'),
      SaleRate: getVal(p, 'saleRate'),
      GSTRate: getVal(p, 'gstRate'),
      StockQty: getVal(p, 'stockQty'),
      Unit: p.unit,
      HSNCode: p.hsnCode,
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    ws['!cols'] = [
      { wch: 12 }, { wch: 16 }, { wch: 28 }, { wch: 18 },
      { wch: 10 }, { wch: 12 }, { wch: 10 }, { wch: 8 },
      { wch: 10 }, { wch: 8 }, { wch: 12 },
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Catalog');
    const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
    const blob = new Blob([out], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `WebRajya_Excel_Sheet_${new Date().toISOString().slice(0, 10)}.xlsx`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    onToast('success', 'Excel Exported', `Downloaded ${rows.length} product(s) to .xlsx`);
  };

  const handleSaveAll = async () => {
    if (modifiedIds.length === 0 || isSaving) return;
    setIsSaving(true);
    try {
      for (const id of modifiedIds) {
        const patch = edits[id];
        if (patch && Object.keys(patch).length > 0) {
          await onUpdateProduct(id, patch);
        }
      }
      onToast('success', 'Excel Changes Saved', `Updated ${modifiedIds.length} product(s) offline & synced.`);
      setEdits({});
    } catch (err: any) {
      onToast('error', 'Save Failed', err?.message || 'Could not save changes.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleGridKeyDown = (e: React.KeyboardEvent<HTMLInputElement | HTMLSelectElement>, rowIdx: number, colKey: string) => {
    if (e.key === 'Enter' || e.key === 'ArrowDown') {
      e.preventDefault();
      const next = document.querySelector<HTMLElement>(`[data-grid-cell="${rowIdx + 1}-${colKey}"]`);
      next?.focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      const prev = document.querySelector<HTMLElement>(`[data-grid-cell="${rowIdx - 1}-${colKey}"]`);
      prev?.focus();
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Offline Excel Manager (Bulk Grid Editor)" maxWidth="5xl">
      <div className="space-y-3">
        {/* Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2 bg-[#F7F4EE] p-2.5 rounded-xl border border-[#1F1B16]/10">
          <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[220px]">
            <div className="relative flex-1 min-w-[180px]">
              <Search className="w-3.5 h-3.5 text-[#7B7266] absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search item, barcode, category..."
                className="w-full h-8 pl-8 pr-2.5 bg-white border border-[#1F1B16]/15 rounded-lg text-xs font-medium text-[#1F1B16]"
              />
            </div>
            <select
              value={catFilter}
              onChange={(e) => setCatFilter(e.target.value)}
              className="h-8 px-2 bg-white border border-[#1F1B16]/15 rounded-lg text-xs font-semibold text-[#1F1B16]"
            >
              <option value="All">All Categories</option>
              {categories.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => handleBulkSaleRatePct(5)}
              className="h-8 px-2.5 bg-white hover:bg-amber-50 text-[#1F1B16] border border-[#1F1B16]/15 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer"
              title="Increase filtered Sale Rates by 5%"
            >
              <TrendingUp className="w-3.5 h-3.5 text-emerald-700" /> +5% Rate
            </button>
            <button
              type="button"
              onClick={handleExportXlsx}
              className="h-8 px-2.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" /> Export .xlsx
            </button>
            {modifiedIds.length > 0 && (
              <button
                type="button"
                onClick={() => setEdits({})}
                className="h-8 px-2.5 bg-white hover:bg-red-50 text-red-700 border border-red-200 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Reset
              </button>
            )}
            <button
              type="button"
              onClick={handleSaveAll}
              disabled={modifiedIds.length === 0 || isSaving}
              className="h-8 px-3 bg-[#1F1B16] hover:bg-[#332D26] disabled:opacity-40 text-white rounded-lg text-[11px] font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              {isSaving ? 'Saving...' : `Save (${modifiedIds.length})`}
            </button>
          </div>
        </div>

        {/* Spreadsheet Grid */}
        <div className="border border-[#1F1B16]/15 rounded-xl overflow-auto max-h-[60vh] bg-white">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="bg-[#EFE9DF] sticky top-0 z-10 text-[#1F1B16] font-bold border-b border-[#1F1B16]/15">
              <tr>
                <th className="px-2 py-2 w-8 text-center">#</th>
                <th className="px-2 py-2 min-w-[180px]">Product Name</th>
                <th className="px-2 py-2 min-w-[120px]">Barcode</th>
                <th className="px-2 py-2 min-w-[130px]">Category</th>
                <th className="px-2 py-2 w-20 text-right">MRP</th>
                <th className="px-2 py-2 w-24 text-right">Purchase</th>
                <th className="px-2 py-2 w-24 text-right">Sale Rate</th>
                <th className="px-2 py-2 w-20 text-center">GST %</th>
                <th className="px-2 py-2 w-20 text-right">Stock</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1F1B16]/10">
              {filteredProducts.map((p, idx) => {
                const isDirty = Boolean(edits[p.id]);
                return (
                  <tr key={p.id} className={isDirty ? 'bg-amber-50/70' : 'hover:bg-[#F7F4EE]/60'}>
                    <td className="px-2 py-1 text-center font-mono text-[10px] text-[#7B7266]">{idx + 1}</td>
                    <td className="p-1">
                      <input
                        data-grid-cell={`${idx}-name`}
                        type="text"
                        value={getVal(p, 'name')}
                        onChange={(e) => setField(p, 'name', e.target.value)}
                        onKeyDown={(e) => handleGridKeyDown(e, idx, 'name')}
                        className="w-full h-7 px-1.5 bg-transparent focus:bg-white border border-transparent focus:border-[#B45309] rounded text-xs font-semibold text-[#1F1B16] outline-none"
                      />
                    </td>
                    <td className="p-1">
                      <input
                        data-grid-cell={`${idx}-barcode`}
                        type="text"
                        value={getVal(p, 'barcode')}
                        onChange={(e) => setField(p, 'barcode', e.target.value)}
                        onKeyDown={(e) => handleGridKeyDown(e, idx, 'barcode')}
                        className="w-full h-7 px-1.5 bg-transparent focus:bg-white border border-transparent focus:border-[#B45309] rounded text-xs font-mono text-[#1F1B16] outline-none"
                      />
                    </td>
                    <td className="p-1">
                      <select
                        data-grid-cell={`${idx}-category`}
                        value={getVal(p, 'category')}
                        onChange={(e) => setField(p, 'category', e.target.value)}
                        className="w-full h-7 px-1 bg-transparent focus:bg-white border border-transparent focus:border-[#B45309] rounded text-xs text-[#1F1B16] outline-none"
                      >
                        {categories.map((c) => (
                          <option key={c} value={c}>{c}</option>
                        ))}
                      </select>
                    </td>
                    <td className="p-1">
                      <input
                        data-grid-cell={`${idx}-mrp`}
                        type="number"
                        value={getVal(p, 'mrp')}
                        onChange={(e) => setField(p, 'mrp', Number(e.target.value) || 0)}
                        onKeyDown={(e) => handleGridKeyDown(e, idx, 'mrp')}
                        className="w-full h-7 px-1.5 text-right bg-transparent focus:bg-white border border-transparent focus:border-[#B45309] rounded text-xs font-mono text-[#1F1B16] outline-none"
                      />
                    </td>
                    <td className="p-1">
                      <input
                        data-grid-cell={`${idx}-purchase`}
                        type="number"
                        value={getVal(p, 'purchaseRate')}
                        onChange={(e) => setField(p, 'purchaseRate', Number(e.target.value) || 0)}
                        onKeyDown={(e) => handleGridKeyDown(e, idx, 'purchase')}
                        className="w-full h-7 px-1.5 text-right bg-transparent focus:bg-white border border-transparent focus:border-[#B45309] rounded text-xs font-mono text-[#1F1B16] outline-none"
                      />
                    </td>
                    <td className="p-1">
                      <input
                        data-grid-cell={`${idx}-sale`}
                        type="number"
                        value={getVal(p, 'saleRate')}
                        onChange={(e) => setField(p, 'saleRate', Number(e.target.value) || 0)}
                        onKeyDown={(e) => handleGridKeyDown(e, idx, 'sale')}
                        className="w-full h-7 px-1.5 text-right bg-transparent focus:bg-white border border-transparent focus:border-[#B45309] rounded text-xs font-mono font-bold text-emerald-800 outline-none"
                      />
                    </td>
                    <td className="p-1">
                      <select
                        data-grid-cell={`${idx}-gst`}
                        value={getVal(p, 'gstRate')}
                        onChange={(e) => setField(p, 'gstRate', Number(e.target.value) as GstRate)}
                        className="w-full h-7 px-1 bg-transparent focus:bg-white border border-transparent focus:border-[#B45309] rounded text-xs font-mono text-center text-[#1F1B16] outline-none"
                      >
                        {[0, 5, 12, 18, 28].map((r) => (
                          <option key={r} value={r}>{r}%</option>
                        ))}
                      </select>
                    </td>
                    <td className="p-1">
                      <input
                        data-grid-cell={`${idx}-stock`}
                        type="number"
                        value={getVal(p, 'stockQty')}
                        onChange={(e) => setField(p, 'stockQty', Number(e.target.value) || 0)}
                        onKeyDown={(e) => handleGridKeyDown(e, idx, 'stock')}
                        className="w-full h-7 px-1.5 text-right bg-transparent focus:bg-white border border-transparent focus:border-[#B45309] rounded text-xs font-mono font-bold text-[#1F1B16] outline-none"
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="flex items-center justify-between text-[11px] text-[#7B7266]">
          <span className="flex items-center gap-1.5">
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
            Tip: Use <kbd className="px-1 py-0.5 bg-[#EFE9DF] rounded font-mono">Enter</kbd> / <kbd className="px-1 py-0.5 bg-[#EFE9DF] rounded font-mono">↑ ↓</kbd> to jump rows like Excel, or tap any cell on iPad/Android.
          </span>
          <span className="font-mono">{filteredProducts.length} rows shown</span>
        </div>
      </div>
    </Modal>
  );
};
