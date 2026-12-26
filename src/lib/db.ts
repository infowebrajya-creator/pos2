import Dexie, { Table } from 'dexie';
import type { Product, ProductBatch, Invoice, DraftInvoice, StockMovement, Customer, Supplier, PurchaseInvoice, ProductSerial, ShopProfile, PrintSettings, BillingSettings, SupabaseConfig, Promotion, PromotionRedemption, PettyExpense, StaffAttendance, DiningTable, KOT, RecipeIngredient, StaffUser } from '../types';

export class WebRajyaDatabase extends Dexie {
  products!: Table<Product, string>;
  productBatches!: Table<ProductBatch, string>;
  invoices!: Table<Invoice, string>;
  drafts!: Table<DraftInvoice, string>;
  stockMovements!: Table<StockMovement, string>;
  customers!: Table<Customer, string>;
  suppliers!: Table<Supplier, string>;
  purchaseInvoices!: Table<PurchaseInvoice, string>;
  productSerials!: Table<ProductSerial, string>;
  promotions!: Table<Promotion, string>;
  promotionRedemptions!: Table<PromotionRedemption, string>;
  shopExpenses!: Table<PettyExpense, string>;
  staffAttendance!: Table<StaffAttendance, string>;
  diningTables!: Table<DiningTable, string>;
  kots!: Table<KOT, string>;
  recipes!: Table<RecipeIngredient, string>;
  staffUsers!: Table<StaffUser & { passwordHash?: string }, string>;
  auditLogs!: Table<any, string>;
  keyValueSettings!: Table<{ key: string; value: any }, string>;

  constructor() {
    super('WebRajyaStationeryDB');
    this.version(1).stores({
      products: 'id, barcode, name, category, hsnCode, stockQty, synced, updatedAt',
      invoices: 'id, invoiceNumber, date, customerName, customerMobile, status, idempotencyKey, synced, createdAt',
      drafts: 'id, draftName, updatedAt',
      stockMovements: 'id, productId, createdAt, type',
      customers: 'id, mobile, name, createdAt',
      auditLogs: 'id, action, recordId, createdAt',
      keyValueSettings: 'key'
    });

    this.version(2).stores({
      products: 'id, barcode, name, category, hsnCode, stockQty, synced, updatedAt',
      invoices: 'id, invoiceNumber, date, customerName, customerMobile, status, idempotencyKey, synced, createdAt',
      drafts: 'id, draftName, updatedAt',
      stockMovements: 'id, productId, createdAt, type',
      customers: 'id, mobile, name, createdAt',
      suppliers: 'id, name, mobile, gstin, createdAt',
      purchaseInvoices: 'id, invoiceNumber, supplierName, invoiceDate, status, synced, createdAt',
      auditLogs: 'id, action, recordId, createdAt',
      keyValueSettings: 'key'
    });

    this.version(3).stores({
      products: 'id, barcode, name, category, hsnCode, stockQty, synced, updatedAt',
      invoices: 'id, invoiceNumber, date, customerName, customerMobile, status, idempotencyKey, synced, createdAt',
      drafts: 'id, draftName, updatedAt',
      stockMovements: 'id, productId, createdAt, type',
      customers: 'id, mobile, name, createdAt',
      suppliers: 'id, name, mobile, gstin, createdAt',
      purchaseInvoices: 'id, invoiceNumber, supplierName, invoiceDate, status, synced, createdAt',
      productSerials: 'id, productId, serialNumber, status, invoiceId, createdAt',
      auditLogs: 'id, action, recordId, createdAt',
      keyValueSettings: 'key'
    });

    this.version(4).stores({
      products: 'id, barcode, name, category, hsnCode, stockQty, synced, updatedAt',
      invoices: 'id, invoiceNumber, date, customerName, customerMobile, status, idempotencyKey, synced, createdAt',
      drafts: 'id, draftName, updatedAt',
      stockMovements: 'id, productId, createdAt, type',
      customers: 'id, mobile, name, createdAt',
      suppliers: 'id, name, mobile, gstin, createdAt',
      purchaseInvoices: 'id, invoiceNumber, supplierName, invoiceDate, status, synced, createdAt',
      productSerials: 'id, productId, serialNumber, status, invoiceId, createdAt',
      promotions: 'id, status, scope, promoType, startDate, endDate, code, updatedAt',
      promotionRedemptions: 'id, promotionId, invoiceId, customerId, redeemedAt',
      auditLogs: 'id, action, recordId, createdAt',
      keyValueSettings: 'key'
    });

    this.version(5).stores({
      products: 'id, barcode, name, category, hsnCode, stockQty, synced, updatedAt',
      productBatches: 'id, productId, batchNo, mrp, stockQty, updatedAt',
      invoices: 'id, invoiceNumber, date, customerName, customerMobile, status, idempotencyKey, synced, createdAt',
      drafts: 'id, draftName, updatedAt',
      stockMovements: 'id, productId, createdAt, type',
      customers: 'id, mobile, name, createdAt',
      suppliers: 'id, name, mobile, gstin, createdAt',
      purchaseInvoices: 'id, invoiceNumber, supplierName, invoiceDate, status, synced, createdAt',
      productSerials: 'id, productId, serialNumber, status, invoiceId, createdAt',
      promotions: 'id, status, scope, promoType, startDate, endDate, code, updatedAt',
      promotionRedemptions: 'id, promotionId, invoiceId, customerId, redeemedAt',
      auditLogs: 'id, action, recordId, createdAt',
      keyValueSettings: 'key'
    });

    this.version(6).stores({
      products: 'id, barcode, name, category, hsnCode, stockQty, synced, updatedAt',
      productBatches: 'id, productId, batchNo, mrp, stockQty, updatedAt',
      invoices: 'id, invoiceNumber, date, customerName, customerMobile, status, idempotencyKey, synced, createdAt',
      drafts: 'id, draftName, updatedAt',
      stockMovements: 'id, productId, createdAt, type',
      customers: 'id, mobile, name, createdAt',
      suppliers: 'id, name, mobile, gstin, createdAt',
      purchaseInvoices: 'id, invoiceNumber, supplierName, invoiceDate, status, synced, createdAt',
      productSerials: 'id, productId, serialNumber, status, invoiceId, createdAt',
      promotions: 'id, status, scope, promoType, startDate, endDate, code, updatedAt',
      promotionRedemptions: 'id, promotionId, invoiceId, customerId, redeemedAt',
      shopExpenses: 'id, date, sessionId, category, paymentMode, createdAt',
      staffAttendance: 'id, staffId, date, status, updatedAt',
      auditLogs: 'id, action, recordId, createdAt',
      keyValueSettings: 'key'
    });

    this.version(8).stores({
      products: 'id, barcode, name, category, hsnCode, stockQty, synced, updatedAt',
      productBatches: 'id, productId, batchNo, mrp, stockQty, updatedAt',
      invoices: 'id, invoiceNumber, date, customerName, customerMobile, status, idempotencyKey, synced, createdAt',
      drafts: 'id, draftName, updatedAt',
      stockMovements: 'id, productId, createdAt, type',
      customers: 'id, mobile, name, createdAt',
      suppliers: 'id, name, mobile, gstin, createdAt',
      purchaseInvoices: 'id, invoiceNumber, supplierName, invoiceDate, status, synced, createdAt',
      productSerials: 'id, productId, serialNumber, status, invoiceId, createdAt',
      promotions: 'id, status, scope, promoType, startDate, endDate, code, updatedAt',
      promotionRedemptions: 'id, promotionId, invoiceId, customerId, redeemedAt',
      shopExpenses: 'id, date, sessionId, category, paymentMode, createdAt',
      staffAttendance: 'id, staffId, date, status, updatedAt',
      diningTables: 'id, name, area, status, updatedAt',
      kots: 'id, kotNumber, tableId, station, status, createdAt',
      recipes: 'id, menuItemId, rawMaterialId',
      staffUsers: 'id, name, role, isActive, createdAt',
      auditLogs: 'id, action, recordId, createdAt',
      keyValueSettings: 'key'
    });
  }
}

export const db = new WebRajyaDatabase();

// Default Shop Profile Settings
export const DEFAULT_SHOP_PROFILE: ShopProfile = {
  shopName: 'My Restaurant',
  tagline: '',
  address: '',
  phone: '',
  email: '',
  gstin: '',
  state: '',
  pincode: '',
  bankName: '',
  accountNo: '',
  ifscCode: '',
  upiId: '',
  invoicePrefix: 'INV-',
  termsAndConditions: ''
};

export const DEFAULT_PRINT_SETTINGS: PrintSettings = {
  paperSize: 'A5',
  printEngine: 'auto',
  silentPrintMode: 'auto',
  localBridgeUrl: 'http://127.0.0.1:9191',
  preferredPrinterName: '',
  autoCutPaper: true,
  openCashDrawer: false,
  showGstBreakdown: true,
  showBankDetails: false,
  showTerms: false,
  autoPrintOnSave: true,
  billHeaderTitle: '',
  billShopNameOverride: '',
  billTaglineOverride: '',
  billAddressOverride: '',
  billPhoneOverride: '',
  billGstinOverride: '',
  billFooterText: 'Thank you! Visit Again.',
  billShowCopyLabel: false,
  billShowDateTime: true,
  billShowPaymentMode: false,
  billShowUpiQr: false,
  billShowDiscount: true,
  billShowParcelCharge: true,
  billShowMrpColumn: false,
  billShowRateColumn: false,
  billShowItemMeta: false,
  billShowPosRcm: false,
  billShowAmountInWords: false,
  billShowPaidLine: false,
  billShowMrpSavings: false,
  billShowStateLine: false,
  billFontSize: 'normal',
  autoPrintKotOnBill: 'unsent_only',
  billShowOrderTypeTable: false,
  billShowWaiterName: false,
  billShowCustomerInfo: false,
  billShowToken: true,
  kotTitle: 'KITCHEN ORDER TICKET',
  kotShowTableInfo: true,
  kotShowWaiterName: true,
  kotShowTime: true,
  kotShowNotes: true,
  kotShowToken: true,
  kotAutoCut: true,
  tokenLabel: 'TOKEN',
  tokenPrefix: '#',
  tokenZeroPad: 1
};

export const DEFAULT_BILLING_SETTINGS: BillingSettings = {
  defaultInvoiceType: 'simple',
  showAdvancedModes: false,
  enableBos: false,
  enableChallan: false,
  enableEstimate: false,
  enableIgst: true,
  whatsappFormat: 'text',
  whatsappPdfStyle: 'a5',
  quickSearchAdd: true,
  restrictZeroStockBilling: false,
  updateSpFromSalesCart: false,
  pinLockEnabled: false,
  adminPinHash: '',
  adminPasswordHash: '',
  geminiApiKey: '',
  openaiApiKey: '',
  aiProvider: 'gemini',
  chatGptUrl: 'https://chatgpt.com/',
  soundEnabled: true,
  showQuickSettleButton: false,
  enableMultipleBillingCarts: true,
  enableTableManagement: true,
  enableKotSystem: false,
  enableTokenSystem: false,
  deliveryPackingCharge: 10,
  parcelCharge1Plate: 5,
  parcelCharge2Plates: 10,
  favoriteProductIds: [],
  autoPrintOnPaymentSelect: false
};

export const DEFAULT_SUPABASE_CONFIG: SupabaseConfig = {
  url: '',
  anonKey: '',
  autoSync: false,
  lastSyncAt: null
};
