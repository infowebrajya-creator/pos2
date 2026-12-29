import * as XLSX from 'xlsx';
import type { Product, Invoice, StockMovement } from '../types';
import { db } from './db';

function triggerDownload(csvContent: string, filename: string) {
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function escapeCSV(val: any): string {
  if (val === null || val === undefined) return '""';
  const str = String(val).replace(/"/g, '""');
  return `"${str}"`;
}

// 1. Export Products Catalogue CSV
export function exportProductsCSV(products: Product[]) {
  const headers = ['ID', 'SKU', 'Barcode', 'ProductName', 'Category', 'PackInfo', 'Unit', 'MRP', 'PurchaseRate', 'SaleRate', 'HSNCode', 'GSTRate', 'TaxType', 'StockQuantity', 'MinStockLevel', 'IsActive', 'UpdatedAt'];
  const rows = products.map(p => [
    escapeCSV(p.id),
    escapeCSV(p.sku),
    escapeCSV(p.barcode),
    escapeCSV(p.name),
    escapeCSV(p.category),
    escapeCSV(p.packInfo),
    escapeCSV(p.unit),
    p.mrp.toFixed(2),
    p.purchaseRate.toFixed(2),
    p.saleRate.toFixed(2),
    escapeCSV(p.hsnCode),
    p.gstRate,
    escapeCSV(p.taxType),
    p.stockQty,
    p.minStockLevel,
    p.isActive ? 'Active' : 'Inactive',
    escapeCSV(p.updatedAt)
  ]);

  const csvContent = [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
  triggerDownload(csvContent, `products_catalogue_${new Date().toISOString().slice(0, 10)}.csv`);
}

// 2. Export Invoice Headers CSV
export function exportInvoiceHeadersCSV(invoices: Invoice[]) {
  const headers = ['InvoiceNumber', 'InvoiceType', 'Date', 'Time', 'BilledBy', 'CustomerName', 'CustomerMobile', 'CustomerGSTIN', 'Products', 'Remark', 'PaymentMode', 'SubtotalTaxable', 'TotalDiscount', 'TotalGST', 'CGSTTotal', 'SGSTTotal', 'IGSTTotal', 'FreightAmount', 'RoundOff', 'GrandTotalNetPayable', 'PaidAmount', 'BalanceAmount', 'Status', 'IsInterstate', 'TransactionRef', 'IdempotencyKey'];
  const rows = invoices.map(i => [
    escapeCSV(i.invoiceNumber),
    escapeCSV(i.invoiceType || 'gst'),
    escapeCSV(i.date),
    escapeCSV(i.time),
    escapeCSV(i.createdBy || ''),
    escapeCSV(i.customerName),
    escapeCSV(i.customerMobile),
    escapeCSV(i.customerGstin || ''),
    escapeCSV((i.items || []).map(it => `${it.productName} (x${it.qty})`).join('; ')),
    escapeCSV(i.notes || ''),
    escapeCSV(i.paymentMode),
    i.subtotal.toFixed(2),
    i.totalDiscount.toFixed(2),
    i.totalGst.toFixed(2),
    i.cgstTotal.toFixed(2),
    i.sgstTotal.toFixed(2),
    i.igstTotal.toFixed(2),
    i.freightAmount.toFixed(2),
    i.roundOff.toFixed(2),
    i.netPayable.toFixed(2),
    i.paidAmount.toFixed(2),
    i.balanceAmount.toFixed(2),
    escapeCSV(i.status),
    i.isInterstate ? 'Yes' : 'No',
    escapeCSV(i.transactionRef || ''),
    escapeCSV(i.idempotencyKey || '')
  ]);

  const csvContent = [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
  triggerDownload(csvContent, `invoices_summary_${new Date().toISOString().slice(0, 10)}.csv`);
}

// 3. Export Invoice Line Items CSV
export function exportInvoiceItemsCSV(invoices: Invoice[]) {
  const headers = ['InvoiceNumber', 'InvoiceDate', 'SKU', 'Barcode', 'ProductName', 'HSNCode', 'Pack', 'Unit', 'QtyBilled', 'FreeQty', 'UnitRate', 'MRP', 'SchemeDiscountPct', 'AddlDiscountPct', 'TotalDiscountPct', 'TotalDiscountAmount', 'GSTRate', 'TaxType', 'TaxableAmount', 'CGSTAmount', 'SGSTAmount', 'IGSTAmount', 'LineTotalAmount'];
  
  const rows: string[][] = [];
  for (const inv of invoices) {
    for (const item of inv.items) {
      rows.push([
        escapeCSV(inv.invoiceNumber),
        escapeCSV(inv.date),
        escapeCSV(item.sku),
        escapeCSV(item.barcode),
        escapeCSV(item.productName),
        escapeCSV(item.hsnCode),
        escapeCSV(item.pack),
        escapeCSV(item.unit),
        item.qty.toString(),
        item.freeQty.toString(),
        item.unitRate.toFixed(2),
        item.mrp.toFixed(2),
        item.schemeDiscountPct.toString(),
        item.addlDiscountPct.toString(),
        item.discountPct.toString(),
        item.discountAmount.toFixed(2),
        item.gstRate.toString(),
        escapeCSV(item.taxType),
        item.taxableAmount.toFixed(2),
        item.cgstAmount.toFixed(2),
        item.sgstAmount.toFixed(2),
        item.igstAmount.toFixed(2),
        item.totalAmount.toFixed(2)
      ]);
    }
  }

  const csvContent = [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
  triggerDownload(csvContent, `invoice_items_export_${new Date().toISOString().slice(0, 10)}.csv`);
}

// 4. Export Payments CSV
export function exportPaymentsCSV(invoices: Invoice[]) {
  const headers = ['InvoiceNumber', 'Date', 'Time', 'CustomerName', 'PaymentMethod', 'AmountPaid', 'TransactionRef', 'PaymentStatus'];
  const rows = invoices.map(i => [
    escapeCSV(i.invoiceNumber),
    escapeCSV(i.date),
    escapeCSV(i.time),
    escapeCSV(i.customerName),
    escapeCSV(i.paymentMode),
    i.paidAmount.toFixed(2),
    escapeCSV(i.transactionRef || ''),
    i.balanceAmount <= 0 ? 'Full Payment' : 'Partial / Balance'
  ]);

  const csvContent = [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
  triggerDownload(csvContent, `payments_export_${new Date().toISOString().slice(0, 10)}.csv`);
}

// 5. Export Stock Movements CSV
export function exportStockMovementsCSV(movements: StockMovement[]) {
  const headers = ['ID', 'ProductID', 'ProductName', 'MovementType', 'QuantityChange', 'PreviousStock', 'NewStock', 'Reason', 'CreatedAt', 'ReferenceID'];
  const rows = movements.map(m => [
    escapeCSV(m.id),
    escapeCSV(m.productId),
    escapeCSV(m.productName),
    escapeCSV(m.type),
    m.quantityChange.toString(),
    m.previousStock.toString(),
    m.newStock.toString(),
    escapeCSV(m.reason),
    escapeCSV(m.createdAt),
    escapeCSV(m.referenceId || '')
  ]);

  const csvContent = [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
  triggerDownload(csvContent, `stock_movements_${new Date().toISOString().slice(0, 10)}.csv`);
}

// 6. Full Local JSON Snapshot Backup (for Shift-Close / Disaster Recovery)
export async function exportFullLocalBackupJson(): Promise<void> {
  const [
    products,
    productBatches,
    invoices,
    customers,
    suppliers,
    purchaseInvoices,
    shopExpenses,
    staffAttendance,
    stockMovements,
  ] = await Promise.all([
    db.products.toArray().catch(() => []),
    db.productBatches.toArray().catch(() => []),
    db.invoices.toArray().catch(() => []),
    db.customers.toArray().catch(() => []),
    db.suppliers.toArray().catch(() => []),
    db.purchaseInvoices.toArray().catch(() => []),
    db.shopExpenses.toArray().catch(() => []),
    db.staffAttendance.toArray().catch(() => []),
    db.stockMovements.toArray().catch(() => []),
  ]);

  const payload = {
    exportedAt: new Date().toISOString(),
    app: 'WebRajya Invoice POS',
    data: {
      products,
      productBatches,
      invoices,
      customers,
      suppliers,
      purchaseInvoices,
      shopExpenses,
      staffAttendance,
      stockMovements,
    },
  };

  const json = JSON.stringify(payload, null, 2);
  const blob = new Blob([json], { type: 'application/json;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', `WebRajya_ShiftBackup_${new Date().toISOString().slice(0, 10)}.json`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

// 7. Full Multi-Sheet Excel Manager Workbook (.xlsx) - 100% Offline (Windows + iPad)
export async function exportFullMasterExcelWorkbook(): Promise<{ sheets: number; filename: string }> {
  const [
    products,
    productBatches,
    invoices,
    customers,
    suppliers,
    purchaseInvoices,
    shopExpenses,
  ] = await Promise.all([
    db.products.toArray().catch(() => []),
    db.productBatches.toArray().catch(() => []),
    db.invoices.toArray().catch(() => []),
    db.customers.toArray().catch(() => []),
    db.suppliers.toArray().catch(() => []),
    db.purchaseInvoices.toArray().catch(() => []),
    db.shopExpenses.toArray().catch(() => []),
  ]);

  const wb = XLSX.utils.book_new();

  const appendSheet = (name: string, rows: Record<string, any>[]) => {
    const safeRows = rows.length > 0 ? rows : [{ Info: 'No records yet' }];
    const ws = XLSX.utils.json_to_sheet(safeRows);
    const keys = Object.keys(safeRows[0] || {});
    ws['!cols'] = keys.map((k) => ({ wch: Math.max(14, Math.min(34, k.length + 6)) }));
    XLSX.utils.book_append_sheet(wb, ws, name.slice(0, 31));
  };

  appendSheet(
    'Products',
    products.map((p) => ({
      ID: p.id,
      SKU: p.sku,
      Barcode: p.barcode,
      Name: p.name,
      Category: p.category,
      Pack: p.packInfo,
      Unit: p.unit,
      MRP: p.mrp,
      PurchaseRate: p.purchaseRate,
      SaleRate: p.saleRate,
      HSNCode: p.hsnCode,
      GSTRate: p.gstRate,
      TaxType: p.taxType,
      StockQty: p.stockQty,
      MinStock: p.minStockLevel,
      Active: p.isActive ? 'Yes' : 'No',
    }))
  );

  appendSheet(
    'Batches',
    productBatches.map((b) => ({
      ID: b.id,
      ProductID: b.productId,
      BatchNo: b.batchNo,
      ExpiryDate: b.expiryDate || '',
      MRP: b.mrp,
      PurchasePrice: b.purchasePrice,
      SalePrice: b.salePrice,
      StockQty: b.stockQty,
    }))
  );

  appendSheet(
    'Customers',
    customers.map((c) => ({
      ID: c.id,
      Name: c.name,
      Mobile: c.mobile,
      GSTIN: c.gstin || '',
      Address: c.address || '',
      CreditBalance: c.creditBalance,
      WalletBalance: c.walletBalance || 0,
    }))
  );

  appendSheet(
    'Suppliers',
    suppliers.map((s) => ({
      ID: s.id,
      Name: s.name,
      Mobile: s.mobile || '',
      GSTIN: s.gstin || '',
      Address: s.address || '',
      BalancePayable: s.balancePayable || 0,
    }))
  );

  appendSheet(
    'Invoices',
    invoices.map((i) => ({
      InvoiceNumber: i.invoiceNumber,
      Type: i.invoiceType || 'gst',
      Date: i.date,
      Time: i.time,
      CustomerName: i.customerName,
      CustomerMobile: i.customerMobile,
      PaymentMode: i.paymentMode,
      Subtotal: i.subtotal,
      Discount: i.totalDiscount,
      TotalGST: i.totalGst,
      NetPayable: i.netPayable,
      PaidAmount: i.paidAmount,
      Balance: i.balanceAmount,
      Status: i.status,
    }))
  );

  const lineRows: Record<string, any>[] = [];
  for (const inv of invoices) {
    for (const item of inv.items || []) {
      lineRows.push({
        InvoiceNumber: inv.invoiceNumber,
        Date: inv.date,
        ProductName: item.productName,
        Barcode: item.barcode,
        HSNCode: item.hsnCode,
        Qty: item.qty,
        FreeQty: item.freeQty || 0,
        Rate: item.unitRate,
        MRP: item.mrp,
        GSTRate: item.gstRate,
        TaxableAmount: item.taxableAmount,
        LineTotal: item.totalAmount,
      });
    }
  }
  appendSheet('Invoice Items', lineRows);

  appendSheet(
    'Purchases',
    purchaseInvoices.map((p) => ({
      InvoiceNumber: p.invoiceNumber,
      Date: p.invoiceDate,
      Supplier: p.supplierName,
      Subtotal: p.subtotal,
      TotalGST: p.totalGst,
      GrandTotal: p.grandTotal,
      Status: p.status,
    }))
  );

  appendSheet(
    'Expenses',
    shopExpenses.map((e) => ({
      Date: e.date,
      Category: e.category,
      Description: e.description,
      Amount: e.amount,
      PaymentMode: e.paymentMode,
    }))
  );

  const filename = `WebRajya_Master_Data_${new Date().toISOString().slice(0, 10)}.xlsx`;
  const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  const blob = new Blob([out], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);

  return { sheets: wb.SheetNames.length, filename };
}

// 8. Restore / Upsert Catalog, Customers & Suppliers from Master Excel Workbook (.xlsx)
export async function importFullMasterExcelWorkbook(
  file: File
): Promise<{ productsUpdated: number; customersUpdated: number; suppliersUpdated: number }> {
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: 'array' });
  const now = new Date().toISOString();

  let productsUpdated = 0;
  let customersUpdated = 0;
  let suppliersUpdated = 0;

  const prodSheet = wb.Sheets['Products'];
  if (prodSheet) {
    const rows = XLSX.utils.sheet_to_json<Record<string, any>>(prodSheet);
    const toUpsert = rows
      .filter((r) => r.Name && String(r.Name).trim().length > 0)
      .map((r) => ({
        id: String(r.ID || `prod_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`),
        sku: String(r.SKU || ''),
        barcode: String(r.Barcode || ''),
        name: String(r.Name).trim(),
        category: String(r.Category || 'General'),
        packInfo: String(r.Pack || ''),
        unit: (r.Unit || 'Pcs') as any,
        mrp: Number(r.MRP) || 0,
        purchaseRate: Number(r.PurchaseRate) || 0,
        saleRate: Number(r.SaleRate) || 0,
        hsnCode: String(r.HSNCode || ''),
        gstRate: (Number(r.GSTRate) || 0) as any,
        taxType: (r.TaxType === 'exclusive' ? 'exclusive' : 'inclusive') as any,
        stockQty: Number(r.StockQty) || 0,
        minStockLevel: Number(r.MinStock) || 0,
        isActive: String(r.Active || 'Yes').toLowerCase() !== 'no',
        createdAt: now,
        updatedAt: now,
        synced: false,
      }));
    if (toUpsert.length > 0) {
      await db.products.bulkPut(toUpsert);
      productsUpdated = toUpsert.length;
    }
  }

  const custSheet = wb.Sheets['Customers'];
  if (custSheet) {
    const rows = XLSX.utils.sheet_to_json<Record<string, any>>(custSheet);
    const toUpsert = rows
      .filter((r) => r.Name && String(r.Name).trim().length > 0)
      .map((r) => ({
        id: String(r.ID || `cust_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`),
        name: String(r.Name).trim(),
        mobile: String(r.Mobile || ''),
        gstin: String(r.GSTIN || ''),
        address: String(r.Address || ''),
        creditBalance: Number(r.CreditBalance) || 0,
        walletBalance: Number(r.WalletBalance) || 0,
        createdAt: now,
        updatedAt: now,
        synced: false,
      }));
    if (toUpsert.length > 0) {
      await db.customers.bulkPut(toUpsert);
      customersUpdated = toUpsert.length;
    }
  }

  const supSheet = wb.Sheets['Suppliers'];
  if (supSheet) {
    const rows = XLSX.utils.sheet_to_json<Record<string, any>>(supSheet);
    const toUpsert = rows
      .filter((r) => r.Name && String(r.Name).trim().length > 0)
      .map((r) => ({
        id: String(r.ID || `sup_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`),
        name: String(r.Name).trim(),
        mobile: String(r.Mobile || ''),
        gstin: String(r.GSTIN || ''),
        address: String(r.Address || ''),
        balancePayable: Number(r.BalancePayable) || 0,
        createdAt: now,
      }));
    if (toUpsert.length > 0) {
      await db.suppliers.bulkPut(toUpsert);
      suppliersUpdated = toUpsert.length;
    }
  }

  return { productsUpdated, customersUpdated, suppliersUpdated };
}
