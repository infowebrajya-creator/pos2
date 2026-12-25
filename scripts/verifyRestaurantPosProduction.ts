import 'fake-indexeddb/auto';
import assert from 'node:assert/strict';
import { db, DEFAULT_SHOP_PROFILE, DEFAULT_PRINT_SETTINGS, DEFAULT_BILLING_SETTINGS } from '../src/lib/db';
import { getSupabaseClient } from '../src/lib/supabase';
import { WINDOWS_EXE_URL } from '../src/utils/constants';
import { APP_NOTIFICATIONS } from '../src/data/notifications';
import { useProductStore, getVisibleCategories } from '../src/store/useProductStore';
import { useTableStore } from '../src/store/useTableStore';
import { useKotStore } from '../src/store/useKotStore';
import { useBillingStore } from '../src/store/useBillingStore';
import { useSalesStore } from '../src/store/useSalesStore';
import { useStaffStore } from '../src/store/useStaffStore';
import { useAuthStore } from '../src/store/useAuthStore';
import { build80mmEscPos, buildKotEscPos } from '../src/lib/escpos';
import { calculateInvoiceTotals } from '../src/lib/taxCalculator';

// Minimal localStorage polyfill for Node test execution
if (typeof globalThis.localStorage === 'undefined') {
  const mem = new Map<string, string>();
  (globalThis as any).localStorage = {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => { mem.set(k, String(v)); },
    removeItem: (k: string) => { mem.delete(k); },
    clear: () => { mem.clear(); }
  };
}

async function resetDb() {
  await Promise.all([
    db.products.clear(),
    db.diningTables.clear(),
    db.kots.clear(),
    db.invoices.clear(),
    db.staffUsers.clear(),
    db.keyValueSettings.clear()
  ]);
  await useKotStore.getState().loadKots();
  await useSalesStore.getState().loadInvoices(true);
  useBillingStore.getState().clearBill();
}

async function runSuite(runNumber: number) {
  console.log(`\n====================================================`);
  console.log(`  RESTAURANT POS PRODUCTION TEST — RUN #${runNumber}`);
  console.log(`====================================================`);

  await resetDb();
  let passed = 0;
  const check = (name: string, fn: () => void | Promise<void>) =>
    Promise.resolve(fn()).then(() => {
      passed++;
      console.log(`✅ [PASS] ${name}`);
    });

  // 1. Offline / Disconnected / Zero Demo Data Checks
  await check('Supabase & GitHub disconnected + zero demo data', async () => {
    assert.equal(getSupabaseClient(), null, 'Supabase client must be null offline');
    assert.equal(WINDOWS_EXE_URL, '#', 'GitHub release URL must be disconnected');
    assert.equal(DEFAULT_SHOP_PROFILE.shopName, 'My Restaurant');
    assert.equal(DEFAULT_BILLING_SETTINGS.defaultInvoiceType, 'simple');
    assert.equal(DEFAULT_BILLING_SETTINGS.enableTableManagement, true);
    assert.equal(APP_NOTIFICATIONS.length, 0, 'Demo notifications must be empty');

    await useProductStore.getState().loadProducts(true);
    assert.equal(useProductStore.getState().products.length, 0, 'Menu must start empty');

    await useTableStore.getState().loadTables();
    assert.equal(useTableStore.getState().tables.length, 0, 'Tables must start empty');
  });

  // 2. Offline Staff RBAC & Login
  await check('Offline Staff creation + PIN login + wrong PIN rejection', async () => {
    const waiter = await useStaffStore.getState().addStaff({
      name: 'Raju',
      pin: '1234',
      role: 'waiter',
      permissions: {
        billing: true,
        tables: true,
        kitchen: false,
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
    });
    assert.equal(waiter.name, 'RAJU');

    const badLogin = await useAuthStore.getState().login('Raju', '9999', true);
    assert.equal(badLogin.success, false, 'Wrong PIN must fail');

    const okLogin = await useAuthStore.getState().login('Raju', '1234', true);
    assert.equal(okLogin.success, true, 'Correct offline staff PIN must succeed');
    useAuthStore.getState().logout();
  });

  // 3. Menu Creation & Category Deduplication
  let paneerTikka: any;
  let butterNaan: any;
  let chickenTikka: any;
  await check('Menu dish creation + case-insensitive category deduplication', async () => {
    paneerTikka = await useProductStore.getState().addProduct({
      sku: 'STR-01',
      barcode: '',
      name: 'Paneer Tikka',
      category: 'STARTERS',
      packInfo: '1 Plate',
      unit: 'Plate',
      mrp: 240,
      purchaseRate: 100,
      saleRate: 240,
      hsnCode: '996331',
      gstRate: 5,
      taxType: 'inclusive',
      stockQty: 999,
      minStockLevel: 5,
      isActive: true,
      foodType: 'veg',
      kitchenStation: 'Tandoor'
    });
    butterNaan = await useProductStore.getState().addProduct({
      sku: 'BRD-01',
      barcode: '',
      name: 'Butter Naan',
      category: 'BREADS',
      packInfo: '1 Pc',
      unit: 'Pcs',
      mrp: 55,
      purchaseRate: 15,
      saleRate: 55,
      hsnCode: '996331',
      gstRate: 5,
      taxType: 'inclusive',
      stockQty: 999,
      minStockLevel: 5,
      isActive: true,
      foodType: 'veg',
      kitchenStation: 'Tandoor'
    });
    chickenTikka = await useProductStore.getState().addProduct({
      sku: 'STR-02',
      barcode: '',
      name: 'Chicken Tikka',
      category: 'STARTERS',
      packInfo: '1 Plate',
      unit: 'Plate',
      mrp: 290,
      purchaseRate: 130,
      saleRate: 290,
      hsnCode: '996331',
      gstRate: 5,
      taxType: 'inclusive',
      stockQty: 999,
      minStockLevel: 5,
      isActive: true,
      foodType: 'non_veg',
      kitchenStation: 'Tandoor'
    });

    const cats = getVisibleCategories(useProductStore.getState().products, [], [], true);
    const startersCount = cats.filter((c) => c.toLowerCase() === 'starters').length;
    assert.equal(startersCount, 1, 'Starters category must not duplicate');
  });

  // 4. Multi-Table Hold + Delta KOT + Combined Bill + Release Table
  await check('Multi-table workflow: T-1 KOT -> T-2 KOT -> T-1 add more -> Combined Bill & Release', async () => {
    const t1 = await useTableStore.getState().addTable({ name: 'T-1', area: 'Main Hall', capacity: 4 });
    const t2 = await useTableStore.getState().addTable({ name: 'T-2', area: 'Main Hall', capacity: 4 });

    // Step A: Open T-1, add 2x Paneer Tikka, send KOT #1 & hold
    const billing = useBillingStore.getState();
    billing.openTableOrder({ id: t1.id, name: t1.name, waiterName: 'Raju', guestCount: 3 });
    billing.addItemByProduct(paneerTikka, 2);

    const t1Unsent1 = useBillingStore.getState().items.filter((it) => it.qty - (it.kotSentQty || 0) > 0);
    assert.equal(t1Unsent1.length, 1);
    const kot1 = await useKotStore.getState().createKot({
      orderType: 'dine_in',
      tableId: t1.id,
      tableName: t1.name,
      items: t1Unsent1.map((it) => ({
        id: 'ki1',
        productId: it.productId,
        productName: it.productName,
        qty: it.qty,
        station: 'Tandoor'
      }))
    });
    useBillingStore.getState().markItemsKotSent();
    await useTableStore.getState().occupyTable(t1.id, { runningTotal: 480 });
    await useBillingStore.getState().persistActiveCartToIndexedDB(true);
    assert.equal(kot1.kotNumber, 'KOT-001');

    // Step B: Switch to T-2, add 2x Butter Naan, send KOT #2 & hold
    useBillingStore.getState().openTableOrder({ id: t2.id, name: t2.name, waiterName: 'Raju', guestCount: 2 });
    useBillingStore.getState().addItemByProduct(butterNaan, 2);
    await useTableStore.getState().occupyTable(t2.id, { runningTotal: 110 });
    await useBillingStore.getState().persistActiveCartToIndexedDB(true);

    // Step C: Return to T-1, verify 2x Paneer Tikka persisted with kotSentQty=2, add 2x Chicken Tikka
    useBillingStore.getState().openTableOrder({ id: t1.id, name: t1.name });
    const t1ItemsBefore = useBillingStore.getState().items;
    assert.equal(t1ItemsBefore.length, 1);
    assert.equal(t1ItemsBefore[0].qty, 2);
    assert.equal(t1ItemsBefore[0].kotSentQty, 2);

    useBillingStore.getState().addItemByProduct(chickenTikka, 2);
    const t1DeltaItems = useBillingStore.getState().items.filter((it) => it.qty - (it.kotSentQty || 0) > 0);
    assert.equal(t1DeltaItems.length, 1, 'Delta KOT must only contain new Chicken Tikka');
    assert.equal(t1DeltaItems[0].productName, 'CHICKEN TIKKA');

    // Step D: Combined bill totals for T-1 (240*2 + 290*2 = 1060)
    const totals = calculateInvoiceTotals(useBillingStore.getState().items, 0, 0, false, false);
    assert.equal(totals.netPayable, 1060);

    const inv = await useSalesStore.getState().createCompletedInvoice({
      invoiceType: 'simple',
      customerName: 'Table T-1',
      customerMobile: '',
      items: useBillingStore.getState().items,
      paymentMode: 'split',
      cashAmount: 500,
      upiAmount: 560,
      paidAmount: 1060,
      balanceAmount: 0,
      subtotal: totals.subtotal,
      totalDiscount: totals.totalDiscount,
      totalGst: 0,
      cgstTotal: 0,
      sgstTotal: 0,
      igstTotal: 0,
      freightAmount: 0,
      roundOff: totals.roundOff,
      netPayable: totals.netPayable,
      isInterstate: false,
      idempotencyKey: 'test_idem_' + Date.now()
    });
    assert.equal(inv.netPayable, 1060);

    await useTableStore.getState().releaseTable(t1.id);
    await useKotStore.getState().closeTableKots(t1.id);
    useBillingStore.getState().clearBill();

    const tablesAfter = useTableStore.getState().tables;
    assert.equal(tablesAfter.find((t) => t.id === t1.id)?.status, 'available', 'T-1 must be free after bill');
    assert.equal(tablesAfter.find((t) => t.id === t2.id)?.status, 'occupied', 'T-2 must stay occupied');
  });

  // 5. ESC/POS Bill + Cut + KOT + Cut Binary Verification
  await check('ESC/POS Bill + Auto-Cut + KOT + Auto-Cut binary output', async () => {
    const sampleInv = useSalesStore.getState().invoices[0];
    const billBytes = build80mmEscPos(sampleInv, DEFAULT_SHOP_PROFILE, DEFAULT_PRINT_SETTINGS);
    const kot = useKotStore.getState().kots[0];
    const kotBytes = buildKotEscPos(kot, DEFAULT_SHOP_PROFILE.shopName, {
      ...DEFAULT_PRINT_SETTINGS,
      kotTitle: 'CUSTOM KITCHEN TICKET',
      kotAutoCut: true
    });

    const hasCut = (buf: Uint8Array) => {
      for (let i = 0; i < buf.length - 1; i++) {
        if (buf[i] === 0x1D && buf[i + 1] === 0x56) return true;
      }
      return false;
    };
    assert.equal(hasCut(billBytes), true, 'Bill ESC/POS must include auto-cut command');
    assert.equal(hasCut(kotBytes), true, 'KOT ESC/POS must include auto-cut command');
    const kotAscii = new TextDecoder().decode(kotBytes);
    assert.ok(kotAscii.includes('CUSTOM KITCHEN TICKET'), 'KOT must use custom title from Settings');
  });

  console.log(`\nRUN #${runNumber} SUMMARY: ${passed}/5 CHECKS PASSED`);
}

async function main() {
  await runSuite(1);
  await runSuite(2);
  console.log('\n✅ ALL RESTAURANT POS PRODUCTION TESTS PASSED TWICE (10/10)!');
  process.exit(0);
}

main().catch((err) => {
  console.error('❌ Production test failed:', err);
  process.exit(1);
});
