import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { QrCode, Printer, Copy, Check } from 'lucide-react';
import { Modal } from '../common/Modal';
import { printHtmlSilently } from '../../lib/print';
import type { DiningTable } from '../../types';

interface TableQrModalProps {
  isOpen: boolean;
  onClose: () => void;
  tables: DiningTable[];
  shopName: string;
  initialTableId?: string | null;
}

export const TableQrModal: React.FC<TableQrModalProps> = ({
  isOpen,
  onClose,
  tables,
  shopName,
  initialTableId,
}) => {
  const defaultOrigin =
    typeof window !== 'undefined' && /^https?:/i.test(window.location.origin)
      ? window.location.origin
      : 'http://localhost:5175';

  const [baseUrl, setBaseUrl] = useState(defaultOrigin);
  const [qrMap, setQrMap] = useState<Record<string, string>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const visibleTables = initialTableId
    ? tables.filter((t) => t.id === initialTableId)
    : tables;

  const buildTableMenuUrl = (table: DiningTable) => {
    const cleanBase = baseUrl.trim().replace(/\/+$/, '');
    const params = new URLSearchParams({
      qrMenu: '1',
      tableId: table.id,
      table: table.name,
    });
    return `${cleanBase}/?${params.toString()}`;
  };

  useEffect(() => {
    if (!isOpen || visibleTables.length === 0) return;
    let cancelled = false;
    const generateAll = async () => {
      const next: Record<string, string> = {};
      for (const t of visibleTables) {
        try {
          next[t.id] = await QRCode.toDataURL(buildTableMenuUrl(t), {
            width: 240,
            margin: 1,
            color: { dark: '#111827', light: '#FFFFFF' },
          });
        } catch {
          // ignore
        }
      }
      if (!cancelled) setQrMap(next);
    };
    void generateAll();
    return () => {
      cancelled = true;
    };
  }, [isOpen, baseUrl, initialTableId, tables.length]);

  const handlePrintAll = () => {
    const cardsHtml = visibleTables
      .map((t) => {
        const src = qrMap[t.id];
        if (!src) return '';
        return `
          <div style="border:2px solid #1F1B16;border-radius:14px;padding:16px;text-align:center;width:210px;page-break-inside:avoid;background:#fff;">
            <div style="font-size:11px;font-weight:800;letter-spacing:0.08em;text-transform:uppercase;color:#B45309;">${shopName || 'PRO POS'}</div>
            <div style="font-size:20px;font-weight:900;margin:4px 0 8px 0;color:#111827;">${t.name}</div>
            <img src="${src}" style="width:160px;height:160px;display:block;margin:0 auto;" />
            <div style="font-size:11px;font-weight:700;margin-top:8px;color:#111827;">Scan to View Menu &amp; Order</div>
          </div>
        `;
      })
      .join('');

    const html = `
      <!DOCTYPE html>
      <html>
        <head>
          <title>Table QR Codes - ${shopName || 'PRO POS'}</title>
          <style>
            @page { size: A4 portrait; margin: 10mm; }
            body { font-family: system-ui, -apple-system, sans-serif; margin: 0; padding: 12px; }
            .grid { display: flex; flex-wrap: wrap; gap: 14px; justify-content: center; }
          </style>
        </head>
        <body>
          <div class="grid">${cardsHtml}</div>
          <script>window.onload = function(){ setTimeout(function(){ window.print(); }, 250); };</script>
        </body>
      </html>
    `;
    void printHtmlSilently(html, { is80mm: false, pageSize: 'A4' });
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Printable Table QR Codes"
      subtitle="Customers scan a table QR to browse the digital menu and send orders to Phone Orders"
      maxWidth="4xl"
    >
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 bg-[#F7F4EE] p-3 rounded-xl border border-[#1F1B16]/10">
          <div className="flex-1">
            <label className="block text-[11px] font-bold text-[#5E554A] mb-1">
              Menu Base URL (Use your Wi-Fi LAN IP or hosted web URL)
            </label>
            <input
              type="text"
              value={baseUrl}
              onChange={(e) => setBaseUrl(e.target.value)}
              data-no-uppercase="true"
              className="w-full h-9 px-3 bg-white border border-[#1F1B16]/15 rounded-lg text-xs font-mono text-[#1F1B16]"
            />
          </div>
          <button
            type="button"
            onClick={handlePrintAll}
            disabled={visibleTables.length === 0}
            className="h-9 px-4 bg-[#1F1B16] hover:bg-[#332D26] disabled:opacity-40 text-white rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
          >
            <Printer className="w-4 h-4" /> Print {visibleTables.length > 1 ? `All (${visibleTables.length})` : 'QR Card'}
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 max-h-[58vh] overflow-y-auto p-1">
          {visibleTables.map((table) => {
            const url = buildTableMenuUrl(table);
            return (
              <div
                key={table.id}
                className="bg-white border border-[#1F1B16]/12 rounded-xl p-3 flex flex-col items-center text-center space-y-2"
              >
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#B45309]">
                  {table.area || 'Main Hall'}
                </div>
                <div className="text-base font-black text-[#111827]">{table.name}</div>
                {qrMap[table.id] ? (
                  <img src={qrMap[table.id]} alt={`QR for ${table.name}`} className="w-40 h-40 rounded-lg border border-slate-100" />
                ) : (
                  <div className="w-40 h-40 flex items-center justify-center bg-slate-50 rounded-lg">
                    <QrCode className="w-8 h-8 text-slate-300" />
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(url).catch(() => {});
                    setCopiedId(table.id);
                    setTimeout(() => setCopiedId(null), 1500);
                  }}
                  className="w-full py-1.5 px-2 bg-[#F7F4EE] hover:bg-[#EFE9DF] border border-[#1F1B16]/10 rounded-lg text-[11px] font-semibold text-[#1F1B16] inline-flex items-center justify-center gap-1 cursor-pointer"
                >
                  {copiedId === table.id ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-700" /> Copied Link
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" /> Copy Menu Link
                    </>
                  )}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </Modal>
  );
};
