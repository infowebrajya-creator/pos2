import React, { useState, useRef, useEffect, useMemo } from 'react';
import { 
  Search, Plus, Trash2, ShoppingBag, ShoppingCart, User, Phone, FileText, StickyNote,
  Save, AlertTriangle, Wifi, WifiOff, CheckCircle2, Printer, Download,
  IndianRupee, QrCode, Keyboard, X, RotateCcw, ScanBarcode, Zap, Info, Truck,
  UtensilsCrossed, ChefHat, Bike, Minus, CreditCard, Wallet, Receipt,
  ChevronDown, ChevronUp, Percent, Tag, Star
} from 'lucide-react';
import { getFoodCategoryVisual } from '../../data/restaurantMenuSeed';
import { WINDOWS_EXE_URL } from '../../utils/constants';
import { useBillingStore } from '../../store/useBillingStore';
import { useTableStore } from '../../store/useTableStore';
import { useKotStore } from '../../store/useKotStore';
import { useProductStore } from '../../store/useProductStore';
import { useSalesStore } from '../../store/useSalesStore';
import { useSettingsStore } from '../../store/useSettingsStore';
import { useCustomerStore } from '../../store/useCustomerStore';
import { useAuthStore } from '../../store/useAuthStore';
import { usePromotionStore } from '../../store/usePromotionStore';
import { evaluateCartPromotions } from '../../lib/promotionEngine';
import { calculateInvoiceTotals } from '../../lib/taxCalculator';
import { ProductPickerModal } from './ProductPickerModal';
import { QuickAddProductModal } from './QuickAddProductModal';
import { AddQuickProductModal } from './AddQuickProductModal';
import { QuickPriceModal } from './QuickPriceModal';
import { HoldDraftsModal } from './HoldDraftsModal';
import { QuickPayModal, type QuickPayPaymentOverride } from './QuickPayModal';
import { AddCustomerModal } from './AddCustomerModal';
import { NewBillRemarkModal } from './NewBillRemarkModal';
import { BatchPickerModal } from './BatchPickerModal';
import { BottomSheet } from '../common/Modal';
import { useBatchStore } from '../../store/useBatchStore';
import { useDeviceTier } from '../../utils/useDeviceTier';
import { useBarcodeGun } from '../../hooks/useBarcodeGun';
import { KeyboardBadge } from '../common/KeyboardBadge';
import { NumericCellInput } from '../common/NumericCellInput';
import type { Product, ProductBatch, Invoice, InvoiceType, Customer } from '../../types';
import { formatCurrency, matchesProductFreeText, scoreProductSearchMatch } from '../../utils/formatters';
import { triggerA5Print, triggerInvoicePrint, triggerBillAndKotPrint, openWhatsAppReceipt } from '../../lib/print';
import { dispatchWhatsAppReceipt } from '../../lib/whatsappDispatcher';
import { getSupabaseClient } from '../../lib/supabase';
import { useRealtimeStore } from '../../lib/realtimeSync';
import { useKeyboardShortcuts } from '../../utils/keyboard';
import { playBeep, playError, playCashChime } from '../../utils/audio';
import { db } from '../../lib/db';

interface BillingSectionProps {
  isActiveTab?: boolean;
  onToast: (type: 'success' | 'error' | 'info', title: string, desc?: string) => void;
  onOpenAddProductModal: () => void;
  onOpenSyncModal?: () => void;
  onNavigateToTables?: () => void;
}

export const BillingSection: React.FC<BillingSectionProps> = ({ isActiveTab = true, onToast, onOpenAddProductModal, onOpenSyncModal, onNavigateToTables }) => {
  const { 
    customerName, customerMobile, customerGstin, customerAddress, invoiceType,
    items, paymentMode, paidAmount, billDiscountAmount, billDiscountPct, freightAmount, isInterstate, notes, idempotencyKey,
    setCustomerInfo, setInvoiceType, setPaymentMode, setBillDiscountAmount, setBillDiscountPct, setFreightAmount, setIsInterstate, setNotes,
    addItemByProduct, updateItemQty, updateItemUnit, updateItemFreeQty, updateItemRate,
    updateItemSchemeDiscount, updateItemAddlDiscount, updateItemAddlDiscountFlat, setItemAddlDiscountMode, removeItem, clearBill,
    restoreActiveCartFromIndexedDB,
    promoCode, appliedPromotions, promoBanners, promoNudges, setPromoCode, applyEvaluatedPromotions,
    isReturnMode, carts, activeCartId, switchCart, addNewCart, closeCart,
    orderType, tableId, tableName, waiterName, guestCount, setOrderContext, markItemsKotSent, persistActiveCartToIndexedDB
  } = useBillingStore();

  const { products, isLoading: isCatalogLoading, loadProducts, updateProduct, adjustStock } = useProductStore();
  const { getBatchesForProduct } = useBatchStore();
  const { customers, findOrCreateCustomer, updateCustomer, settleDueWithWallet } = useCustomerStore();
  const { createCompletedInvoice, recordReturnInvoice } = useSalesStore();
  const { promotions, redemptions, loadPromotions, loadRedemptions, recordRedemptions } = usePromotionStore();
  const { shopProfile, printSettings, billingSettings } = useSettingsStore();
  const { status: realtimeStatus, latencyMs, connectedDevices } = useRealtimeStore();
  const currentUser = useAuthStore((state) => state.user);
  const canEditPrice = currentUser?.permissions?.canEditPrice !== false;
  const canGiveDiscount = currentUser?.permissions?.canGiveDiscount !== false;

  const paperFormatLabel = printSettings?.paperSize === '80mm' || printSettings?.paperSize === 'Thermal'
    ? '80mm'
    : printSettings?.paperSize === 'A4'
    ? 'A4'
    : 'A5';

  // Fast entry line inputs
  const [fastSearch, setFastSearch] = useState('');
  const [fastQty, setFastQty] = useState<number>(1);
  const [fastFreeQty, setFastFreeQty] = useState<number>(0);
  const [fastRate, setFastRate] = useState<number>(0);
  const [fastRemark, setFastRemark] = useState<string>('');
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);

  // Customer Autocomplete & Directory State
  const [isCustomerDropdownOpen, setIsCustomerDropdownOpen] = useState(false);
  const [isMobileDropdownOpen, setIsMobileDropdownOpen] = useState(false);
  const [isAddCustomerModalOpen, setIsAddCustomerModalOpen] = useState(false);
  const [isMobileCashDrawerOpen, setIsMobileCashDrawerOpen] = useState(false);
  const [isMobileItemsDrawerOpen, setIsMobileItemsDrawerOpen] = useState(false);
  const [isMobileDiscountDrawerOpen, setIsMobileDiscountDrawerOpen] = useState(false);
  const [isMobileCustomerPickerOpen, setIsMobileCustomerPickerOpen] = useState(false);
  const [selectedCustomerIndex, setSelectedCustomerIndex] = useState(-1);
  const [selectedMobileIndex, setSelectedMobileIndex] = useState(-1);
  const customerContainerRef = useRef<HTMLDivElement>(null);
  const productSearchContainerRef = useRef<HTMLDivElement>(null);
  const mobileContainerRef = useRef<HTMLDivElement>(null);

  // Chillar / Loose Kg Weight Picker Modal State
  const [pendingKgProduct, setPendingKgProduct] = useState<{ product: Product; serial?: string } | null>(null);
  const [menuCategory, setMenuCategory] = useState<string>('ALL');
  const [vegOnly, setVegOnly] = useState<boolean>(false);
  const [tileFilter, setTileFilter] = useState<string>('');

  const menuCategories = useMemo(() => {
    const cats = Array.from(
      new Set(
        products
          .filter((p) => p.isActive !== false && !p.isRawMaterial)
          .map((p) => (p.category || 'MENU').toUpperCase())
      )
    );
    return ['ALL', 'FAVORITES', ...cats];
  }, [products]);

  const favoriteProductIds = useMemo(
    () => new Set(billingSettings?.favoriteProductIds || []),
    [billingSettings?.favoriteProductIds]
  );

  const toggleFavoriteProduct = async (productId: string) => {
    const current = billingSettings?.favoriteProductIds || [];
    const exists = current.includes(productId);
    const next = exists ? current.filter((id) => id !== productId) : [...current, productId];
    await useSettingsStore.getState().saveBillingSettings({
      ...billingSettings,
      favoriteProductIds: next
    });
  };

  const filteredMenuTiles = useMemo(() => {
    const q = tileFilter.trim().toLowerCase();
    return products.filter((p) => {
      if (p.isActive === false || p.isRawMaterial) return false;
      if (vegOnly && p.foodType !== 'veg' && p.foodType !== 'beverage') return false;
      if (menuCategory === 'FAVORITES') {
        if (!favoriteProductIds.has(p.id)) return false;
      } else if (menuCategory !== 'ALL' && (p.category || 'MENU').toUpperCase() !== menuCategory) {
        return false;
      }
      if (q && !p.name.toLowerCase().includes(q) && !(p.sku || '').toLowerCase().includes(q)) return false;
      return true;
    });
  }, [products, menuCategory, vegOnly, tileFilter, favoriteProductIds]);
  const [kgInput, setKgInput] = useState<string>('1');

  // Connection Status
  const [isOnline, setIsOnline] = useState<boolean>(true);
  const [isSupabaseConnected, setIsSupabaseConnected] = useState<boolean>(false);

  // Modals state
  const [isProductPickerOpen, setIsProductPickerOpen] = useState(false);
  const [isQuickAddModalOpen, setIsQuickAddModalOpen] = useState(false);
  const [isQuickPriceOpen, setIsQuickPriceOpen] = useState(false);
  const [quickAddQuery, setQuickAddQuery] = useState<string | null>(null);
  const [cashTenderedInput, setCashTenderedInput] = useState<string>('');
  const [onlineTenderedInput, setOnlineTenderedInput] = useState<string>('');
  const [keepChangeInWallet, setKeepChangeInWallet] = useState<boolean>(false);
  const [autoApplyWallet, setAutoApplyWallet] = useState<boolean>(true);
  const [returnRefundMode, setReturnRefundMode] = useState<'cash' | 'wallet'>('cash');
  const [isHoldDraftsOpen, setIsHoldDraftsOpen] = useState(false);
  const [isQuickPayOpen, setIsQuickPayOpen] = useState(false);
  const [isNewBillModalOpen, setIsNewBillModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [challanPurpose, setChallanPurpose] = useState<'job_work' | 'godown_transfer' | 'approval' | 'others'>('approval');
  const [isShortcutsDrawerOpen, setIsShortcutsDrawerOpen] = useState(false);
  const [pendingBatchPick, setPendingBatchPick] = useState<{
    product: Product;
    batches: ProductBatch[];
    serial?: string;
    askQuantity: boolean;
  } | null>(null);

  const barcodeInputRef = useRef<HTMLInputElement>(null);
  const remarkInputRef = useRef<HTMLInputElement>(null);
  const qtyInputRef = useRef<HTMLInputElement>(null);
  const cashInputRef = useRef<HTMLInputElement>(null);

  const selectAllOnTap = {
    onFocus: (e: React.FocusEvent<HTMLInputElement>) => {
      const el = e.currentTarget;
      requestAnimationFrame(() => el.select());
    },
    onMouseUp: (e: React.MouseEvent<HTMLInputElement>) => {
      if (document.activeElement === e.currentTarget) {
        e.preventDefault();
      }
    },
  };

  useEffect(() => {
    const handleCtrlZ = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        const tag = (e.target as HTMLElement)?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA') return;
        if (items.length > 0 && cashInputRef.current) {
          e.preventDefault();
          cashInputRef.current.focus();
          cashInputRef.current.select();
        }
      }
    };
    window.addEventListener('keydown', handleCtrlZ);
    return () => window.removeEventListener('keydown', handleCtrlZ);
  }, [items.length]);
  const freeInputRef = useRef<HTMLInputElement>(null);
  const rateInputRef = useRef<HTMLInputElement>(null);
  const itemRemarkInputRef = useRef<HTMLInputElement>(null);

  const checkConnectionStatus = () => {
    setIsOnline(navigator.onLine);
    const client = getSupabaseClient();
    setIsSupabaseConnected(!!client);
  };

  // Load catalog & restore active cart on mount
  useEffect(() => {
    loadProducts();
    restoreActiveCartFromIndexedDB().then(() => {
      if (typeof window !== 'undefined' && window.innerWidth >= 768) {
        setTimeout(() => barcodeInputRef.current?.focus(), 150);
      }
    });
    checkConnectionStatus();

    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Close customer dropdown on click outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (customerContainerRef.current && !customerContainerRef.current.contains(e.target as Node)) {
        setIsCustomerDropdownOpen(false);
      }
      if (mobileContainerRef.current && !mobileContainerRef.current.contains(e.target as Node)) {
        setIsMobileDropdownOpen(false);
      }
      if (productSearchContainerRef.current && !productSearchContainerRef.current.contains(e.target as Node)) {
        setShowSuggestions(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Close shortcuts drawer on Escape key
  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isShortcutsDrawerOpen) {
        setIsShortcutsDrawerOpen(false);
      }
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isShortcutsDrawerOpen]);

  const filteredCustomers = useMemo(() => {
    const term = customerName.trim().toLowerCase();
    if (!term) return customers.slice(0, 50);
    return customers.filter((c) =>
      c.name.toLowerCase().includes(term) ||
      (c.mobile && c.mobile.includes(term))
    ).slice(0, 50);
  }, [customers, customerName]);

  const filteredCustomersByMobile = useMemo(() => {
    const term = customerMobile.replace(/\D/g, '').trim();
    if (!term) return customers.filter((c) => Boolean(c.mobile)).slice(0, 50);
    const startsWithMatches: Customer[] = [];
    const includesMatches: Customer[] = [];
    for (const c of customers) {
      const mobileDigits = (c.mobile || '').replace(/\D/g, '');
      if (!mobileDigits) continue;
      if (mobileDigits.startsWith(term)) startsWithMatches.push(c);
      else if (mobileDigits.includes(term)) includesMatches.push(c);
    }
    return [...startsWithMatches, ...includesMatches].slice(0, 50);
  }, [customers, customerMobile]);

  const handleSelectCustomer = (cust: Customer) => {
    setCustomerInfo(cust.name, cust.mobile || '', cust.gstin || '', cust.address || '');
    setIsCustomerDropdownOpen(false);
    setIsMobileDropdownOpen(false);
    setSelectedCustomerIndex(-1);
    setSelectedMobileIndex(-1);
  };

  const handleMobileKeyDown = (e: React.KeyboardEvent) => {
    if (!isMobileDropdownOpen || filteredCustomersByMobile.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedMobileIndex((prev) => Math.min(prev + 1, Math.min(filteredCustomersByMobile.length - 1, 7)));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedMobileIndex((prev) => Math.max(prev - 1, 0));
    } else if (e.key === 'Enter') {
      if (selectedMobileIndex >= 0 && selectedMobileIndex < filteredCustomersByMobile.length) {
        e.preventDefault();
        handleSelectCustomer(filteredCustomersByMobile[selectedMobileIndex]);
      }
    } else if (e.key === 'Escape') {
      setIsMobileDropdownOpen(false);
    }
  };

  const handleCustomerKeyDown = (e: React.KeyboardEvent) => {
    if (!isCustomerDropdownOpen || filteredCustomers.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedCustomerIndex((prev) => Math.min(prev + 1, Math.min(filteredCustomers.length - 1, 7)));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedCustomerIndex((prev) => Math.max(prev - 1, 0));
    } else if (e.key === 'Enter') {
      if (selectedCustomerIndex >= 0 && selectedCustomerIndex < filteredCustomers.length) {
        e.preventDefault();
        handleSelectCustomer(filteredCustomers[selectedCustomerIndex]);
      }
    } else if (e.key === 'Escape') {
      setIsCustomerDropdownOpen(false);
    }
  };

  const [parcelOption, setParcelOption] = useState<'none' | 'plate1' | 'plate2'>('none');
  const parcelCharge1 = Math.max(0, Number(billingSettings?.parcelCharge1Plate ?? 5));
  const parcelCharge2 = Math.max(0, Number(billingSettings?.parcelCharge2Plates ?? 10));
  const autoPrintOnPay = billingSettings?.autoPrintOnPaymentSelect === true;

  const isGstEnabled = invoiceType === 'gst';
  const selectedParcelFee = items.length > 0
    ? parcelOption === 'plate1'
      ? parcelCharge1
      : parcelOption === 'plate2'
      ? parcelCharge2
      : 0
    : 0;
  const deliveryPackingFee = selectedParcelFee > 0
    ? selectedParcelFee
    : orderType === 'delivery' && items.length > 0
    ? Math.max(0, Number(billingSettings?.deliveryPackingCharge ?? 10))
    : 0;
  const effectiveFreightAmount = freightAmount + deliveryPackingFee;
  const totals = useMemo(() => {
    return calculateInvoiceTotals(items, billDiscountAmount, effectiveFreightAmount, isGstEnabled);
  }, [items, billDiscountAmount, effectiveFreightAmount, isGstEnabled]);
  const discountBase = isGstEnabled ? totals.grossPayable : totals.subtotal;

  // Real-time wholesale gross profit and margin %
  const { cartGrossProfit, cartMarginPct } = useMemo(() => {
    let costSum = 0;
    items.forEach(it => {
      const p = products.find(prod => prod.id === it.productId);
      const buyRate = p ? p.purchaseRate : it.unitRate * 0.8;
      costSum += buyRate * it.qty;
    });
    const profit = Math.max(0, totals.subtotal - costSum);
    const margin = totals.subtotal > 0 ? (profit / totals.subtotal) * 100 : 0;
    return { cartGrossProfit: profit, cartMarginPct: margin };
  }, [items, products, totals.subtotal]);

  // Auto-sync discount in ₹ when discount in % is active and items change
  useEffect(() => {
    if (billDiscountPct > 0 && discountBase > 0) {
      const computedAmt = Math.round(((discountBase * billDiscountPct) / 100) * 100) / 100;
      if (Math.abs(computedAmt - billDiscountAmount) > 0.01) {
        setBillDiscountAmount(computedAmt);
      }
    } else if (discountBase === 0 && billDiscountAmount > 0) {
      setBillDiscountAmount(0);
    }
  }, [items, isGstEnabled, billDiscountPct, discountBase, billDiscountAmount, setBillDiscountAmount]);

  const handleBillDiscountPctChange = (pct: number) => {
    const cleanPct = Math.max(0, Math.min(100, pct));
    setBillDiscountPct(cleanPct);
    const amt = cleanPct > 0 && discountBase > 0 ? Math.round(((discountBase * cleanPct) / 100) * 100) / 100 : 0;
    setBillDiscountAmount(amt);
  };

  const handleBillDiscountAmountChange = (amt: number) => {
    const cleanAmt = Math.max(0, amt);
    setBillDiscountAmount(cleanAmt);
    const pct = discountBase > 0 ? Math.round(((cleanAmt / discountBase) * 100) * 100) / 100 : 0;
    setBillDiscountPct(pct);
  };

  // Live product search suggestions state
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [suggestionIndex, setSuggestionIndex] = useState(0);

  const matchingProducts = useMemo(() => {
    const rawTerm = fastSearch.trim();
    if (!rawTerm) return [];
    return products
      .filter((p) => p.isActive !== false && matchesProductFreeText(p, rawTerm))
      .sort((a, b) => scoreProductSearchMatch(a, rawTerm) - scoreProductSearchMatch(b, rawTerm))
      .slice(0, 15);
  }, [products, fastSearch]);

  const handleSyncProductSp = async (itemId: string, productId: string, productName: string, newRate: number) => {
    if (billingSettings?.updateSpFromSalesCart !== true) return;
    if (itemId.startsWith('custom_item_') || !newRate || newRate <= 0) return;
    const prod = products.find(p => p.id === productId);
    if (!prod || prod.saleRate === newRate) return;
    await updateProduct(productId, { saleRate: newRate });
    onToast('info', 'SP Updated', `"${productName}" master SP updated to ₹${newRate.toFixed(2)}.`);
  };

  // Fast Product Pick Action: Configurable Fast Add vs Step-by-Step Entry
  const isQuickSearchAdd = billingSettings?.quickSearchAdd !== false;

  const confirmKgProductAdd = (weightQty: number) => {
    if (!pendingKgProduct) return;
    const { product, serial } = pendingKgProduct;
    const cleanQty = Number(weightQty);
    if (!cleanQty || cleanQty <= 0) {
      onToast('error', 'Invalid Weight', `Please enter a valid ${product.unit} quantity greater than 0.`);
      return;
    }
    const freeQtyToAdd = fastFreeQty > 0 ? fastFreeQty : 0;
    const res = addItemByProduct(product, cleanQty, 0, 0, freeQtyToAdd, '', serial);
    if (!res.added) {
      playError();
      onToast('error', 'Stock Restricted', res.reason || `"${product.name}" is out of stock.`);
      return;
    }
    playBeep();
    setPendingKgProduct(null);
    setKgInput('1');
    resetFastInputs();
    setShowSuggestions(false);
    setTimeout(() => {
      barcodeInputRef.current?.focus();
    }, 50);
  };

  const proceedWithProductAndBatch = (
    prod: Product,
    serialToAdd: string | undefined,
    askQuantity: boolean,
    selectedBatch?: ProductBatch
  ) => {
    const effectiveStock = selectedBatch ? selectedBatch.stockQty : prod.stockQty;
    const effectiveRate = selectedBatch ? selectedBatch.salePrice : prod.saleRate;

    if (prod.unit === 'Kg' || prod.unit === 'Gm') {
      if (billingSettings?.restrictZeroStockBilling && !isReturnMode && effectiveStock <= 0) {
        playError();
        onToast('error', 'Stock Restricted', `"${prod.name}" is out of stock (0 ${prod.unit}).`);
        return;
      }
      setPendingKgProduct({ product: prod, serial: serialToAdd });
      setKgInput(fastQty > 0 && fastQty !== 1 ? String(fastQty) : '1');
      setShowSuggestions(false);
      return;
    }

    if (isQuickSearchAdd) {
      const qtyToAdd = fastQty > 0 ? fastQty : 1;
      const freeQtyToAdd = fastFreeQty > 0 ? fastFreeQty : 0;
      const remarkToAdd = fastRemark.trim();

      const res = addItemByProduct(prod, qtyToAdd, 0, 0, freeQtyToAdd, remarkToAdd, serialToAdd, selectedBatch);
      if (!res.added) {
        playError();
        onToast('error', 'Stock Restricted', res.reason || `"${prod.name}" is out of stock.`);
        return;
      }
      playBeep();
      resetFastInputs();
      setShowSuggestions(false);
      setTimeout(() => {
        barcodeInputRef.current?.focus();
      }, 50);
    } else {
      if (billingSettings?.restrictZeroStockBilling && !isReturnMode && effectiveStock <= 0) {
        playError();
        onToast('error', 'Stock Restricted', `"${prod.name}" is out of stock (0 ${prod.unit || 'Pcs'}). Zero-stock billing is restricted in Settings.`);
        return;
      }
      // Step-by-Step Mode: populate inputs and move focus to Qty
      setSelectedProduct(prod);
      setFastSearch(prod.name);
      setFastRate(effectiveRate);
      setFastQty(1);
      if (serialToAdd) {
        setFastRemark(`SN: ${serialToAdd}`);
      }
      setShowSuggestions(false);
      setTimeout(() => {
        qtyInputRef.current?.focus();
        qtyInputRef.current?.select();
      }, 50);
    }
  };

  const handleSelectProduct = (prod: Product, scannedSerial?: string, askQuantity: boolean = true) => {
    const rawSearch = fastSearch.trim();
    const cleanCode = rawSearch.replace(/[\s\r\n\t>]+/g, '');
    const serialToAdd = scannedSerial || (cleanCode && (
      cleanCode === prod.barcode?.replace(/[\s\r\n\t>]+/g, '') ||
      (prod.alternateBarcodes || []).some(b => b.replace(/[\s\r\n\t>]+/g, '') === cleanCode)
    ) ? cleanCode : undefined);

    const inStockBatches = getBatchesForProduct(prod.id, !isReturnMode);
    if (inStockBatches.length > 1) {
      setPendingBatchPick({ product: prod, batches: inStockBatches, serial: serialToAdd, askQuantity });
      setShowSuggestions(false);
      return;
    }
    const singleBatch = inStockBatches.length === 1 ? inStockBatches[0] : undefined;
    proceedWithProductAndBatch(prod, serialToAdd, askQuantity, singleBatch);
  };

  const handleQtyKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      if (!isQuickSearchAdd) {
        rateInputRef.current?.focus();
        rateInputRef.current?.select();
      } else {
        if (selectedProduct) {
          handleSelectProduct(selectedProduct);
        } else if (matchingProducts.length > 0) {
          handleSelectProduct(matchingProducts[suggestionIndex] || matchingProducts[0]);
        } else {
          barcodeInputRef.current?.focus();
        }
      }
    }
  };

  const handleRateKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      if (selectedProduct) {
        handleSelectProduct(selectedProduct);
      } else if (matchingProducts.length > 0) {
        handleSelectProduct(matchingProducts[suggestionIndex] || matchingProducts[0]);
      } else {
        barcodeInputRef.current?.focus();
      }
    }
  };

  const handleItemRemarkKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      if (!isQuickSearchAdd) {
        if (selectedProduct) {
          const qtyToAdd = fastQty > 0 ? fastQty : 1;
          const freeQtyToAdd = fastFreeQty > 0 ? fastFreeQty : 0;
          const customProduct = fastRate > 0 && fastRate !== selectedProduct.saleRate
            ? { ...selectedProduct, saleRate: fastRate }
            : selectedProduct;
          const res = addItemByProduct(customProduct, qtyToAdd, 0, 0, freeQtyToAdd, fastRemark.trim());
          if (!res.added) {
            playError();
            onToast('error', 'Stock Restricted', res.reason || `"${selectedProduct.name}" is out of stock.`);
            return;
          }
          if (fastRate > 0 && fastRate !== selectedProduct.saleRate) {
            void handleSyncProductSp(selectedProduct.id, selectedProduct.id, selectedProduct.name, fastRate);
          }
          playBeep();
          resetFastInputs();
          setTimeout(() => {
            barcodeInputRef.current?.focus();
          }, 50);
        } else {
          handleAddFastItem();
        }
      } else {
        if (selectedProduct) {
          handleSelectProduct(selectedProduct);
        } else if (matchingProducts.length > 0) {
          handleSelectProduct(matchingProducts[suggestionIndex] || matchingProducts[0]);
        } else {
          barcodeInputRef.current?.focus();
        }
      }
    }
  };

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (showSuggestions && matchingProducts.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSuggestionIndex((prev) => (prev + 1) % matchingProducts.length);
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSuggestionIndex((prev) => (prev - 1 + matchingProducts.length) % matchingProducts.length);
        return;
      }
      if (e.key === 'Enter') {
        e.preventDefault();
        const prod = matchingProducts[suggestionIndex] || matchingProducts[0];
        handleSelectProduct(prod);
        return;
      }
      if (e.key === 'Escape') {
        setShowSuggestions(false);
        return;
      }
    }
  };

  // Wholesale pack multiplier helper (e.g. "Pack of 10" -> 10, "Box of 20" -> 20, "Ream" -> 500)
  const getPackMultiplier = (packText?: string): number => {
    if (!packText) return 1;
    const lower = packText.toLowerCase();
    if (lower.includes('ream')) return 500;
    const match = packText.match(/\b(\d+)\b/);
    if (match) {
      const parsed = parseInt(match[1]);
      if (parsed > 1 && parsed <= 5000) return parsed;
    }
    return 1;
  };

  const handleApplyBoxMultiplier = (multiplier: number) => {
    const packSize = selectedProduct ? getPackMultiplier(selectedProduct.packInfo) : 10;
    const totalQty = multiplier * (packSize > 1 ? packSize : 10);
    setFastQty(totalQty);
    playBeep();
    onToast('info', 'Wholesale Pack Applied', `Set quantity to ${totalQty} (${multiplier} Box/Pack x ${packSize > 1 ? packSize : 10})`);
    qtyInputRef.current?.focus();
    qtyInputRef.current?.select();
  };

  // Fast Barcode Lookup / Add Item
  const handleAddFastItem = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();

    const searchTerm = fastSearch.trim();
    if (!searchTerm) {
      setIsProductPickerOpen(true);
      return;
    }

    if (selectedProduct) {
      const customProduct = fastRate > 0 && fastRate !== selectedProduct.saleRate
        ? { ...selectedProduct, saleRate: fastRate }
        : selectedProduct;
      const res = addItemByProduct(customProduct, fastQty > 0 ? fastQty : 1, 0, 0, fastFreeQty, fastRemark.trim());
      if (!res.added) {
        playError();
        onToast('error', 'Stock Restricted', res.reason || `"${selectedProduct.name}" is out of stock.`);
        return;
      }
      if (fastRate > 0 && fastRate !== selectedProduct.saleRate) {
        void handleSyncProductSp(selectedProduct.id, selectedProduct.id, selectedProduct.name, fastRate);
      }
      playBeep();
      resetFastInputs();
      setTimeout(() => {
        barcodeInputRef.current?.focus();
      }, 50);
      return;
    }

    // Barcode Scan / Exact SKU Lookup (supports primary barcode, comma-delimited barcodes, and alternate serials)
    const cleanSearch = searchTerm.replace(/[\s\r\n\t>]+/g, '').toLowerCase();
    let matchingBarcodes = products.filter(
      p => {
        const barcodes = (p.barcode || '').split(',').map(b => b.trim().replace(/[\s\r\n\t>]+/g, '').toLowerCase());
        const altBarcodes = (p.alternateBarcodes || []).map(b => b.trim().replace(/[\s\r\n\t>]+/g, '').toLowerCase());
        const serials = (p.serialNumbers || []).map(s => s.trim().replace(/[\s\r\n\t>]+/g, '').toLowerCase());
        return barcodes.includes(cleanSearch) || altBarcodes.includes(cleanSearch) || serials.includes(cleanSearch);
      }
    );

    // Direct Dexie fallback if not yet in memory
    if (matchingBarcodes.length === 0) {
      try {
        const localAll = await db.products.toArray();
        const dbMatches = localAll.filter(p => {
          const barcodes = (p.barcode || '').split(',').map(b => b.trim().replace(/[\s\r\n\t>]+/g, '').toLowerCase());
          const altBarcodes = (p.alternateBarcodes || []).map(b => b.trim().replace(/[\s\r\n\t>]+/g, '').toLowerCase());
          return barcodes.includes(cleanSearch) || altBarcodes.includes(cleanSearch);
        });
        if (dbMatches.length > 0) {
          matchingBarcodes = dbMatches;
          useProductStore.setState({ products: localAll });
        }
      } catch (err) {
        console.error('Dexie fallback lookup failed:', err);
      }
    }

    if (matchingBarcodes.length === 1) {
      handleSelectProduct(matchingBarcodes[0], cleanSearch, false);
      return;
    }

    // Exact SKU match
    let matchingSku = products.find(p => p.sku.toLowerCase().trim() === searchTerm.toLowerCase());
    if (!matchingSku) {
      try {
        const localAll = await db.products.toArray();
        matchingSku = localAll.find(p => p.sku.toLowerCase().trim() === searchTerm.toLowerCase());
        if (matchingSku) {
          useProductStore.setState({ products: localAll });
        }
      } catch (err) {}
    }

    if (matchingSku) {
      handleSelectProduct(matchingSku);
      return;
    }

    // Matching Products from live search suggestions (name/substring match)
    if (matchingProducts.length > 0) {
      const prod = matchingProducts[suggestionIndex] || matchingProducts[0];
      handleSelectProduct(prod);
      return;
    }

    // Ambiguous barcode or unknown product warning
    playError();
    if (matchingBarcodes.length > 1) {
      onToast('info', 'Multiple Barcode Matches', `Barcode "${searchTerm}" matched multiple items. Please select from search picker.`);
      setIsProductPickerOpen(true);
    } else {
      setShowSuggestions(false);
      onToast('error', 'No Result — Add Product First', `"${searchTerm}" is not in the database. Add the product first.`);
      setQuickAddQuery(searchTerm);
    }
  };

  const resetFastInputs = () => {
    setSelectedProduct(null);
    setFastSearch('');
    setFastQty(1);
    setFastFreeQty(0);
    setFastRate(0);
    setFastRemark('');
    barcodeInputRef.current?.focus();
  };

  // Complete & Save Bill Action
  const totalCustomerSavings = useMemo(() => {
    return items.reduce((sum, it) => sum + Math.max(0, (it.mrp - it.unitRate) * it.qty), 0);
  }, [items]);

  const selectedKhataCustomer = useMemo(() => {
    const cleanMob = customerMobile.replace(/\D/g, '');
    const cleanName = customerName.trim().toLowerCase();
    if (!cleanMob && (!cleanName || cleanName === 'cash customer')) return null;
    return (
      customers.find(c => cleanMob && c.mobile?.replace(/\D/g, '') === cleanMob) ||
      customers.find(c => cleanName && c.name.trim().toLowerCase() === cleanName) ||
      null
    );
  }, [customers, customerMobile, customerName]);

  const availableWalletBalance = selectedKhataCustomer?.walletBalance || 0;
  const availableDueBalance = selectedKhataCustomer?.creditBalance || 0;
  const walletAppliedAmount =
    autoApplyWallet && availableWalletBalance > 0
      ? Number(Math.min(availableWalletBalance, totals.netPayable).toFixed(2))
      : 0;
  const finalPayableAfterWallet = Math.max(0, Number((totals.netPayable - walletAppliedAmount).toFixed(2)));

  const effectiveCashPaid =
    cashTenderedInput === '' && onlineTenderedInput === ''
      ? finalPayableAfterWallet
      : Math.max(0, parseFloat(cashTenderedInput) || 0);
  const effectiveOnlinePaid = Math.max(0, parseFloat(onlineTenderedInput) || 0);
  const totalTenderedAmount = effectiveCashPaid + effectiveOnlinePaid;
  const changeReturnAmount = Math.max(0, Number((totalTenderedAmount - finalPayableAfterWallet).toFixed(2)));
  const creditDueAmount = Math.max(0, Number((finalPayableAfterWallet - totalTenderedAmount).toFixed(2)));

  useEffect(() => {
    void loadPromotions();
    void loadRedemptions();
  }, [loadPromotions, loadRedemptions]);

  // Automatic Promotion Evaluation whenever cart items, customer, or promo code change
  useEffect(() => {
    if (isReturnMode) return;
    if (promotions.length === 0 && appliedPromotions.length === 0) return;
    const evalRes = evaluateCartPromotions({
      items,
      products,
      promotions,
      redemptions,
      customerId: selectedKhataCustomer?.id,
      promoCode,
      isInterstate,
    });
    applyEvaluatedPromotions(evalRes);
  }, [
    items,
    products,
    promotions,
    redemptions,
    selectedKhataCustomer?.id,
    promoCode,
    isInterstate,
    isReturnMode,
    appliedPromotions.length,
    applyEvaluatedPromotions,
  ]);

  const resolveInlinePayment = (): {
    mode: 'cash' | 'upi' | 'credit' | 'split';
    paidAmount: number;
    balanceAmount: number;
    cashAmount?: number;
    upiAmount?: number;
  } => {
    if (effectiveCashPaid > 0 && effectiveOnlinePaid > 0) {
      const netCash = Math.max(0, Number((effectiveCashPaid - changeReturnAmount).toFixed(2)));
      return {
        mode: 'split',
        paidAmount: totalTenderedAmount,
        balanceAmount: 0,
        cashAmount: netCash,
        upiAmount: effectiveOnlinePaid
      };
    }
    if (effectiveOnlinePaid > 0 && effectiveCashPaid === 0) {
      return {
        mode: 'upi',
        paidAmount: effectiveOnlinePaid,
        balanceAmount: 0
      };
    }
    if (creditDueAmount > 0.05) {
      return {
        mode: 'credit',
        paidAmount: effectiveCashPaid,
        balanceAmount: creditDueAmount
      };
    }
    return {
      mode: 'cash',
      paidAmount: effectiveCashPaid,
      balanceAmount: 0
    };
  };

  const validateCustomerForKhataOrWallet = (resolvedMode: string): boolean => {
    const needsCustomer = resolvedMode === 'credit' || (keepChangeInWallet && changeReturnAmount > 0);
    if (!needsCustomer) return true;
    const cleanName = customerName.trim();
    const cleanMobileDigits = customerMobile.replace(/\D/g, '');
    const isValidCustomer =
      cleanName.length >= 2 &&
      cleanName.toLowerCase() !== 'cash customer' &&
      cleanMobileDigits.length >= 10;
    if (!isValidCustomer) {
      playError();
      onToast(
        'error',
        'Invalid Customer Data',
        resolvedMode === 'credit'
          ? 'Please enter valid Customer Name and 10-digit Mobile to give Khata Credit.'
          : 'Please enter valid Customer Name and 10-digit Mobile to keep amount in Khata Wallet.'
      );
      return false;
    }
    return true;
  };

  const handleProcessReturnCart = async (): Promise<boolean> => {
    const cleanName = customerName.trim();
    const cleanMobileDigits = customerMobile.replace(/\D/g, '');
    const hasCustomer = (cleanName.length >= 2 && cleanName.toLowerCase() !== 'cash customer') || cleanMobileDigits.length >= 10;

    if (returnRefundMode === 'wallet') {
      if (cleanName.length < 2 || cleanName.toLowerCase() === 'cash customer' || cleanMobileDigits.length < 10) {
        playError();
        onToast('error', 'Invalid Customer Data', 'Please enter Customer Name and 10-digit Mobile to add refund to Khata Wallet.');
        return false;
      }
    }

    setIsSubmitting(true);
    try {
      for (const item of items) {
        if (!item.id.startsWith('custom_item_') && item.productId) {
          const restoreQty = item.qty + (item.freeQty || 0);
          await adjustStock(item.productId, restoreQty, 'Customer Return (Return Cart)');
          if (item.batchId) {
            await useBatchStore.getState().adjustBatchStock(item.batchId, restoreQty).catch(() => {});
          }
        }
      }

      let resolvedCust = selectedKhataCustomer || null;
      if (!resolvedCust && hasCustomer) {
        resolvedCust = await findOrCreateCustomer(
          cleanName || 'Customer',
          customerMobile.trim(),
          customerGstin.trim() || undefined,
          customerAddress.trim() || undefined
        );
      }

      let settledUdhar = 0;
      let addedWallet = 0;
      if (returnRefundMode === 'wallet' && totals.netPayable > 0 && resolvedCust) {
        const currentUdhar = Math.max(0, resolvedCust.creditBalance || 0);
        settledUdhar = Number(Math.min(currentUdhar, totals.netPayable).toFixed(2));
        addedWallet = Number((totals.netPayable - settledUdhar).toFixed(2));
        await updateCustomer(resolvedCust.id, {
          creditBalance: Number((currentUdhar - settledUdhar).toFixed(2)),
          walletBalance: Number(((resolvedCust.walletBalance || 0) + addedWallet).toFixed(2))
        });
      }

      const savedCreditNote = await recordReturnInvoice({
        items,
        customerName: resolvedCust?.name || cleanName || 'Cash Customer',
        customerMobile: resolvedCust?.mobile || customerMobile.trim(),
        customerId: resolvedCust?.id,
        customerGstin: customerGstin.trim() || resolvedCust?.gstin,
        customerAddress: customerAddress.trim() || resolvedCust?.address,
        refundMode: returnRefundMode,
        subtotal: totals.subtotal,
        taxAmount: totals.totalGst,
        discountAmount: totals.totalDiscount,
        roundOff: totals.roundOff,
        netPayable: totals.netPayable,
        notes: notes.trim() || undefined
      });

      const itemCount = items.length;
      const refundAmt = totals.netPayable;
      clearBill();
      setParcelOption('none');
      setCashTenderedInput('');
      setOnlineTenderedInput('');
      playCashChime();

      let toastDetail = `Restored stock for ${itemCount} item(s) • Cash Refund: ₹${refundAmt.toFixed(2)} (${savedCreditNote.invoiceNumber})`;
      if (returnRefundMode === 'wallet') {
        if (settledUdhar > 0 && addedWallet > 0) {
          toastDetail = `Restored ${itemCount} item(s) • Settled ₹${settledUdhar.toFixed(2)} Udhar + ₹${addedWallet.toFixed(2)} to Wallet (${savedCreditNote.invoiceNumber})`;
        } else if (settledUdhar > 0) {
          toastDetail = `Restored ${itemCount} item(s) • Settled ₹${settledUdhar.toFixed(2)} Udhar Due (${savedCreditNote.invoiceNumber})`;
        } else {
          toastDetail = `Restored ${itemCount} item(s) • Added ₹${refundAmt.toFixed(2)} to Khata Wallet (${savedCreditNote.invoiceNumber})`;
        }
      }
      onToast('success', 'Return Completed!', toastDetail);
      setTimeout(() => barcodeInputRef.current?.focus(), 150);
      return true;
    } catch (err: any) {
      playError();
      onToast('error', 'Return Failed', err?.message || 'Could not process return.');
      return false;
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConfirmSaveBill = async (
    receivedAmount: number,
    shouldPrint: boolean,
    upiRef?: string,
    paymentOverride?: QuickPayPaymentOverride
  ) => {
    if (isSubmitting) return;
    if (items.length === 0) {
      onToast('error', 'Empty Bill', 'Cannot save bill without items.');
      return;
    }
    if (isReturnMode) {
      await handleProcessReturnCart();
      return null;
    }
    const resolved = paymentOverride
      ? {
          mode: paymentOverride.mode,
          paidAmount: paymentOverride.paidAmount,
          balanceAmount: paymentOverride.balanceAmount,
          cashAmount: paymentOverride.cashAmount,
          upiAmount: paymentOverride.upiAmount,
        }
      : resolveInlinePayment();
    if (!validateCustomerForKhataOrWallet(resolved.mode)) return;
    setIsSubmitting(true);



    try {
      const inv = await createCompletedInvoice({
        customerName: customerName.trim() || 'Cash Customer',
        customerMobile: customerMobile.trim() || '',
        customerGstin: customerGstin.trim() || undefined,
        customerAddress: customerAddress.trim() || undefined,
        invoiceType,
        items: items.map(item => isGstEnabled ? item : {
          ...item,
          taxableAmount: item.totalAmount,
          cgstAmount: 0,
          sgstAmount: 0,
          igstAmount: 0
        }),
        subtotal: totals.subtotal,
        totalDiscount: totals.totalDiscount,
        totalGst: totals.totalGst,
        cgstTotal: totals.cgstTotal,
        sgstTotal: totals.sgstTotal,
        igstTotal: totals.igstTotal,
        freightAmount: effectiveFreightAmount,
        packingCharge: deliveryPackingFee > 0 ? deliveryPackingFee : undefined,
        roundOff: totals.roundOff,
        netPayable: finalPayableAfterWallet,
        paymentMode: resolved.mode,
        cashAmount: resolved.cashAmount,
        upiAmount: resolved.upiAmount,
        walletAdded: keepChangeInWallet && changeReturnAmount > 0 ? changeReturnAmount : undefined,
        walletUsed: walletAppliedAmount > 0 ? walletAppliedAmount : undefined,
        paidAmount: paymentOverride
          ? paymentOverride.paidAmount
          : receivedAmount !== totals.netPayable
          ? receivedAmount
          : resolved.paidAmount,
        balanceAmount: resolved.balanceAmount,
        isInterstate,
        placeOfSupply: shopProfile?.state || 'Madhya Pradesh (23)',
        placeOfSupplyCode: '23',
        reverseCharge: false,
        copyType: 'original',
        orderType,
        tableId: tableId || undefined,
        tableName: tableName || undefined,
        waiterName: waiterName || currentUser?.name || undefined,
        guestCount,
        challanPurpose: invoiceType === 'delivery_challan' ? challanPurpose : undefined,
        notes,
        appliedPromotions: appliedPromotions.length > 0 ? appliedPromotions : undefined,
        idempotencyKey,
        transactionRef: upiRef,
        upiReference: upiRef
      }, shopProfile.invoicePrefix);

      if (appliedPromotions.length > 0) {
        void recordRedemptions(
          appliedPromotions.map((ap) => ({
            promotionId: ap.promotionId,
            promotionName: ap.promotionName,
            invoiceId: inv.id,
            invoiceNumber: inv.invoiceNumber,
            customerId: selectedKhataCustomer?.id,
            customerName: inv.customerName,
            discountGiven: ap.discountGiven,
            freeQtyGiven: ap.freeQtyGiven,
            billAmount: inv.netPayable,
          }))
        ).catch((err) => {
          console.warn('[Promotions] Redemption record warning:', err);
        });
      }

      // Build KOT to print after Bill + Auto-Cut according to PrintSettings
      let kotToPrint = null;
      const kotMode = printSettings?.autoPrintKotOnBill || 'unsent_only';
      if (shouldPrint && kotMode !== 'off') {
        const kotSourceItems = kotMode === 'full_order'
          ? items
          : items.filter((it) => it.qty - (it.kotSentQty || 0) > 0);
        if (kotSourceItems.length > 0) {
          kotToPrint = await useKotStore.getState().createKot({
            orderType,
            tableId: tableId || undefined,
            tableName: tableName || undefined,
            waiterName: waiterName || currentUser?.name || undefined,
            station: 'Kitchen',
            items: kotSourceItems.map((it) => ({
              id: 'ki_' + it.id + '_' + Date.now(),
              productId: it.productId,
              productName: it.productName,
              qty: kotMode === 'full_order' ? it.qty : it.qty - (it.kotSentQty || 0),
              variantName: it.variantName,
              addons: it.addons,
              cookingNote: it.cookingNote || it.remark,
              station: it.kitchenStation || 'Kitchen'
            })),
            notes: notes || undefined
          });
        }
      }

      setIsQuickPayOpen(false);
      setCashTenderedInput('');
      setOnlineTenderedInput('');
      setKeepChangeInWallet(false);
      if (tableId) {
        void useTableStore.getState().releaseTable(tableId);
        void useKotStore.getState().closeTableKots(tableId);
      }
      clearBill();
      setParcelOption('none');

      playCashChime();
      onToast(
        'success',
        `Invoice #${inv.invoiceNumber} Saved!`,
        changeReturnAmount > 0
          ? `Net: ₹${inv.netPayable.toLocaleString('en-IN')} • Return Change: ₹${changeReturnAmount.toFixed(2)}`
          : `Net Payable: ₹${inv.netPayable.toLocaleString('en-IN')}`
      );

      if (shouldPrint) {
        const printRes = await triggerBillAndKotPrint(inv, kotToPrint, shopProfile, printSettings);
        if (printRes?.method === 'usb') {
          onToast(
            'info',
            'Silent USB Print',
            kotToPrint ? 'Printed Bill (cut) + KOT (cut)' : 'Sent direct to thermal printer with auto-cut'
          );
        }
      }
      setTimeout(() => barcodeInputRef.current?.focus(), 150);
      return inv;
    } catch (err: any) {
      onToast('error', 'Failed to Save Invoice', err.message || 'Server connection error. Cart preserved.');
      return null;
    } finally {
      setIsSubmitting(false);
    }
  };

  // Dedicated Only Save Action: Instant Save to Database & Stock Deduct with Zero Printing & Zero Modals
  const handleOnlySaveBill = async () => {
    if (isSubmitting) return;
    if (items.length === 0) {
      onToast('error', 'Empty Bill', 'Cannot save bill without items.');
      return;
    }
    if (isReturnMode) {
      await handleProcessReturnCart();
      return null;
    }
    const resolved = resolveInlinePayment();
    if (!validateCustomerForKhataOrWallet(resolved.mode)) return;
    setIsSubmitting(true);

    try {
      const inv = await createCompletedInvoice({
        customerName: customerName.trim() || 'Cash Customer',
        customerMobile: customerMobile.trim() || '',
        customerGstin: customerGstin.trim() || undefined,
        customerAddress: customerAddress.trim() || undefined,
        invoiceType,
        items: items.map(item => isGstEnabled ? item : {
          ...item,
          taxableAmount: item.totalAmount,
          cgstAmount: 0,
          sgstAmount: 0,
          igstAmount: 0
        }),
        subtotal: totals.subtotal,
        totalDiscount: totals.totalDiscount,
        totalGst: totals.totalGst,
        cgstTotal: totals.cgstTotal,
        sgstTotal: totals.sgstTotal,
        igstTotal: totals.igstTotal,
        freightAmount: effectiveFreightAmount,
        packingCharge: deliveryPackingFee > 0 ? deliveryPackingFee : undefined,
        roundOff: totals.roundOff,
        netPayable: finalPayableAfterWallet,
        paymentMode: resolveInlinePayment().mode,
        cashAmount: resolveInlinePayment().cashAmount,
        upiAmount: resolveInlinePayment().upiAmount,
        walletAdded: keepChangeInWallet && changeReturnAmount > 0 ? changeReturnAmount : undefined,
        walletUsed: walletAppliedAmount > 0 ? walletAppliedAmount : undefined,
        paidAmount: resolveInlinePayment().paidAmount,
        balanceAmount: resolveInlinePayment().balanceAmount,
        isInterstate,
        placeOfSupply: shopProfile?.state || 'Madhya Pradesh (23)',
        placeOfSupplyCode: '23',
        reverseCharge: false,
        copyType: 'original',
        orderType,
        tableId: tableId || undefined,
        tableName: tableName || undefined,
        waiterName: waiterName || currentUser?.name || undefined,
        guestCount,
        challanPurpose: invoiceType === 'delivery_challan' ? challanPurpose : undefined,
        notes,
        idempotencyKey,
      }, shopProfile.invoicePrefix);

      setCashTenderedInput('');
      setOnlineTenderedInput('');
      setKeepChangeInWallet(false);
      clearBill();
      setParcelOption('none');
      playCashChime();
      onToast(
        'success',
        `Bill #${inv.invoiceNumber} Saved!`,
        changeReturnAmount > 0
          ? `Net: ₹${inv.netPayable.toLocaleString('en-IN')} • Return Change: ₹${changeReturnAmount.toFixed(2)}`
          : `Net Payable: ₹${inv.netPayable.toLocaleString('en-IN')}`
      );
      setTimeout(() => barcodeInputRef.current?.focus(), 150);
      return inv;
    } catch (err: any) {
      playError();
      onToast('error', 'Failed to Save Invoice', err.message || 'Cart preserved.');
      return null;
    } finally {
      setIsSubmitting(false);
    }
  };

  // Fast 1-Tap Save Action for Mobile Bottom Bar (No Print, Save & Print, or WhatsApp Share)
  const handleFastSaveBill = async ({ shouldPrint, shareWhatsApp }: { shouldPrint: boolean; shareWhatsApp?: boolean }) => {
    if (isSubmitting) return;
    if (items.length === 0) {
      onToast('error', 'Empty Bill', 'Cannot save bill without items.');
      return;
    }
    setIsSubmitting(true);

    try {
      const inv = await createCompletedInvoice({
        customerName: customerName.trim() || 'Cash Customer',
        customerMobile: customerMobile.trim() || '',
        customerGstin: customerGstin.trim() || undefined,
        customerAddress: customerAddress.trim() || undefined,
        invoiceType,
        items: items.map(item => isGstEnabled ? item : {
          ...item,
          taxableAmount: item.totalAmount,
          cgstAmount: 0,
          sgstAmount: 0,
          igstAmount: 0
        }),
        subtotal: totals.subtotal,
        totalDiscount: totals.totalDiscount,
        totalGst: totals.totalGst,
        cgstTotal: totals.cgstTotal,
        sgstTotal: totals.sgstTotal,
        igstTotal: totals.igstTotal,
        freightAmount: effectiveFreightAmount,
        packingCharge: deliveryPackingFee > 0 ? deliveryPackingFee : undefined,
        roundOff: totals.roundOff,
        netPayable: finalPayableAfterWallet,
        paymentMode: 'cash',
        walletUsed: walletAppliedAmount > 0 ? walletAppliedAmount : undefined,
        paidAmount: finalPayableAfterWallet,
        balanceAmount: 0,
        isInterstate,
        placeOfSupply: shopProfile?.state || 'Madhya Pradesh (23)',
        placeOfSupplyCode: '23',
        reverseCharge: false,
        copyType: 'original',
        orderType,
        tableId: tableId || undefined,
        tableName: tableName || undefined,
        waiterName: waiterName || currentUser?.name || undefined,
        guestCount,
        challanPurpose: invoiceType === 'delivery_challan' ? challanPurpose : undefined,
        notes,
        appliedPromotions: appliedPromotions.length > 0 ? appliedPromotions : undefined,
        idempotencyKey,
      }, shopProfile.invoicePrefix);

      if (appliedPromotions.length > 0) {
        void recordRedemptions(
          appliedPromotions.map((ap) => ({
            promotionId: ap.promotionId,
            promotionName: ap.promotionName,
            invoiceId: inv.id,
            invoiceNumber: inv.invoiceNumber,
            customerId: selectedKhataCustomer?.id,
            customerName: inv.customerName,
            discountGiven: ap.discountGiven,
            freeQtyGiven: ap.freeQtyGiven,
            billAmount: inv.netPayable,
          }))
        ).catch((err) => {
          console.warn('[Promotions] Redemption record warning:', err);
        });
      }

      clearBill();
      setParcelOption('none');
      playCashChime();

      if (shouldPrint) {
        triggerInvoicePrint(inv, shopProfile, printSettings);
        onToast('success', `Bill #${inv.invoiceNumber} Saved & Printed!`, `Total: ₹${inv.netPayable.toLocaleString('en-IN')}`);
      } else if (shareWhatsApp) {
        await dispatchWhatsAppReceipt({
          invoice: inv,
          shop: shopProfile,
          settings: billingSettings,
          printSettings,
          onToast
        });
      } else {
        onToast('success', `Bill #${inv.invoiceNumber} Saved!`, `Net Payable: ₹${inv.netPayable.toLocaleString('en-IN')}`);
      }
      setTimeout(() => barcodeInputRef.current?.focus(), 150);
    } catch (err: any) {
      playError();
      onToast('error', 'Failed to Save Invoice', err.message || 'Cart preserved.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleOpenNewBill = () => {
    clearBill();
    setTimeout(() => {
      barcodeInputRef.current?.focus();
      barcodeInputRef.current?.select();
    }, 100);
  };

  const handleConfirmNewBillRemark = (enteredRemark: string) => {
    setNotes(enteredRemark);
    if (enteredRemark) {
      onToast('info', 'Bill Remark Set', `Remark: "${enteredRemark}"`);
    }
    setTimeout(() => {
      barcodeInputRef.current?.focus();
      barcodeInputRef.current?.select();
    }, 100);
  };

  // Keyboard Shortcuts inside Billing Section
  useKeyboardShortcuts({
    onF2_NewBill: () => {
      handleOpenNewBill();
    },
    onF3_AddCustomer: () => {
      setIsAddCustomerModalOpen(true);
    },
    onF4_SearchProduct: () => {
      setIsProductPickerOpen(true);
    },
    onF6_ToggleGst: () => {
      const nextType = invoiceType === 'gst' ? 'simple' : 'gst';
      setInvoiceType(nextType);
      onToast('info', `GST ${nextType === 'gst' ? 'ON (Tax Bill)' : 'OFF (Estimate Bill)'}`, 'Invoice mode changed');
    },
    onF7_SaveOnly: () => {
      if (items.length > 0) {
        handleOnlySaveBill();
      } else {
        onToast('info', 'Cart is Empty', 'Add items before saving.');
      }
    },
    onF7_ToggleInterstate: () => {
      if (invoiceType === 'gst') {
        setIsInterstate(!isInterstate);
        onToast('info', !isInterstate ? 'Interstate IGST Active' : 'Local CGST+SGST Active', 'Tax updated');
      }
    },
    onF8_QuickPay: () => {
      if (items.length > 0) {
        setIsQuickPayOpen(true);
      } else {
        onToast('info', 'Cart is Empty', 'Add items before proceeding to settlement.');
      }
    },
    onF9_SaveAndPrint: () => {
      if (items.length > 0) {
        handleConfirmSaveBill(totals.netPayable, true);
      } else {
        onToast('info', 'Cart is Empty', 'Add items before printing.');
      }
    },
    onF10_HoldDraft: () => {
      setIsHoldDraftsOpen(true);
    },
    onF11_ClearBill: () => {
      if (items.length > 0) {
        clearBill();
      setParcelOption('none');
        onToast('info', 'Bill Cleared', 'Cart has been emptied.');
      }
    },
    onEscape: () => {
      setIsCustomerDropdownOpen(false);
      setShowSuggestions(false);
    }
  });

  const { isDenseLaptop } = useDeviceTier();
  const [isMobileOrderSheetOpen, setIsMobileOrderSheetOpen] = useState(false);
  const [isMobileMoreActionsOpen, setIsMobileMoreActionsOpen] = useState(false);
  const [isMobileSearchFocused, setIsMobileSearchFocused] = useState(false);

  // 100% Plug & Play Hardware USB / Bluetooth Barcode Gun Listener
  useBarcodeGun({
    onScan: (scannedCode) => {
      const cleanCode = scannedCode.trim().replace(/[\s\r\n\t>]+/g, '');
      const lower = cleanCode.toLowerCase();

      // Instant match across barcode, serial numbers, SKU, and name
      const match = products.find(
        (p) => p.isActive && (
          (p.barcode && p.barcode.trim() === cleanCode) ||
          (p.barcode && p.barcode.toLowerCase().split(',').map(s => s.trim()).includes(lower)) ||
          (p.alternateBarcodes && p.alternateBarcodes.some(b => b.trim().toLowerCase() === lower)) ||
          p.sku.toLowerCase() === lower ||
          p.name.toLowerCase() === lower
        )
      );

      if (match) {
        handleSelectProduct(match, cleanCode, false);
      } else {
        playError();
        onToast('error', 'Barcode Not Found', `No active product found for "${cleanCode}"`);
      }
    },
    enabled: isActiveTab && !isQuickPayOpen && !isHoldDraftsOpen && !isNewBillModalOpen
  });

  const pendingKotItems = items.filter((it) => it.qty - (it.kotSentQty || 0) > 0);
  const pendingKotCount = pendingKotItems.reduce((s, it) => s + (it.qty - (it.kotSentQty || 0)), 0);

  const handleHoldAndKot = async (goToTables: boolean) => {
    if (items.length === 0) return;
    let kotNum = '';
    let kotToken: number | undefined;
    if (pendingKotItems.length > 0) {
      const kot = await useKotStore.getState().createKot({
        orderType,
        tableId: tableId || undefined,
        tableName: tableName || undefined,
        waiterName: waiterName || currentUser?.name || undefined,
        station: 'Kitchen',
        items: pendingKotItems.map((it) => ({
          id: 'ki_' + it.id + '_' + Date.now(),
          productId: it.productId,
          productName: it.productName,
          qty: it.qty - (it.kotSentQty || 0),
          variantName: it.variantName,
          addons: it.addons,
          cookingNote: it.cookingNote || it.remark,
          station: it.kitchenStation || 'Kitchen'
        })),
        notes: notes || undefined
      });
      kotNum = kot.kotNumber;
      kotToken = kot.tokenNumber;
      markItemsKotSent();
    }
    if (tableId) {
      await useTableStore.getState().occupyTable(tableId, {
        waiterName: waiterName || currentUser?.name || undefined,
        guestCount,
        runningTotal: totals.netPayable
      });
    }
    await persistActiveCartToIndexedDB(true);
    onToast(
      'success',
      kotNum ? `${kotNum}${typeof kotToken === 'number' ? ` · Token #${kotToken}` : ''} sent` : `Table ${tableName || ''} held`,
      kotNum ? `${pendingKotCount} item(s) queued` : `${items.length} item(s) on hold`
    );
    if (goToTables && onNavigateToTables) {
      setIsMobileOrderSheetOpen(false);
      onNavigateToTables();
    }
  };

  const renderMobileTakePayment = () => {
    const totalItemQty = items.reduce((s, it) => s + it.qty, 0);
    const mobileHeaderLabel = tableName
      ? `Table ${tableName}, ${totalItemQty} items`
      : `${orderType === 'delivery' ? 'Delivery' : 'Takeaway'}, ${totalItemQty} items`;

    return (
      <div className="md:hidden fixed inset-0 z-50 bg-[#F2F2F7] text-[#111827] flex flex-col overflow-hidden">
        {/* Top Bar */}
        <div className="px-4 pt-3 pb-2 flex items-start justify-between gap-3 shrink-0">
          <div>
            <h2 className="text-[28px] font-bold tracking-tight text-[#111827] leading-tight">
              Take payment
            </h2>
            <p className="text-[14px] text-[#6B7280] mt-0.5 tabular-nums">{mobileHeaderLabel}</p>
          </div>
          <button
            type="button"
            onClick={() => setIsMobileOrderSheetOpen(false)}
            className="min-w-[44px] min-h-[44px] rounded-full bg-white border border-slate-200/80 text-[#111827] flex items-center justify-center shadow-2xs cursor-pointer"
            aria-label="Close Take payment"
          >
            <X className="w-5 h-5" strokeWidth={1.75} />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-4 pb-4 space-y-3 min-h-0">
          {/* Hero Amount Due Card */}
          <div className="bg-white rounded-2xl p-4 text-center border border-slate-200/70 shadow-2xs">
            <div className="text-[13px] text-[#6B7280] font-medium">Amount due</div>
            <div className="text-[38px] font-bold tracking-tight text-[#111827] tabular-nums leading-tight mt-0.5">
              {formatCurrency(finalPayableAfterWallet)}
            </div>
            <div className="text-[13px] text-[#6B7280] mt-1 tabular-nums">
              Subtotal ₹{totals.subtotal.toFixed(0)}
              {isGstEnabled ? ` + GST ₹${totals.totalGst.toFixed(0)}` : ''}
              {deliveryPackingFee > 0 ? ` + Pack ₹${deliveryPackingFee.toFixed(0)}` : ''}
              {totals.totalDiscount > 0 ? ` − Disc ₹${totals.totalDiscount.toFixed(0)}` : ''}
            </div>
          </div>

          {/* Parcel Charge Selector (1 Plate / 2 Plates) */}
          <div className="grid grid-cols-3 gap-1.5 bg-white p-1.5 rounded-2xl border border-slate-200/70">
            {([
              { id: 'none' as const, label: 'No Parcel' },
              { id: 'plate1' as const, label: `1 Plate ₹${parcelCharge1}` },
              { id: 'plate2' as const, label: `2 Plates ₹${parcelCharge2}` },
            ]).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setParcelOption(opt.id)}
                className={`min-h-[38px] rounded-xl text-[12px] font-semibold cursor-pointer transition-colors ${
                  parcelOption === opt.id
                    ? 'bg-[#111827] text-white'
                    : 'bg-[#F2F2F7] text-[#6B7280]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Primary Payment Mode Pills: UPI, Cash, Card */}
          <div className="grid grid-cols-3 gap-2">
            {([
              { id: 'upi' as const, label: 'UPI' },
              { id: 'cash' as const, label: 'Cash' },
              { id: 'card' as const, label: 'Card' },
            ]).map((pm) => {
              const isSelected = paymentMode === pm.id;
              return (
                <button
                  key={pm.id}
                  type="button"
                  disabled={items.length === 0 || isSubmitting}
                  onClick={() => {
                    setPaymentMode(pm.id);
                    if (pm.id === 'cash') {
                      setCashTenderedInput(String(finalPayableAfterWallet));
                      setOnlineTenderedInput('0');
                    } else {
                      setOnlineTenderedInput(String(finalPayableAfterWallet));
                      setCashTenderedInput('0');
                    }
                    if (autoPrintOnPay) {
                      setIsMobileOrderSheetOpen(false);
                      void handleConfirmSaveBill(finalPayableAfterWallet, true, undefined, {
                        mode: pm.id,
                        paidAmount: finalPayableAfterWallet,
                        balanceAmount: 0,
                        cashAmount: pm.id === 'cash' ? finalPayableAfterWallet : 0,
                        upiAmount: pm.id === 'upi' ? finalPayableAfterWallet : 0,
                      });
                    }
                  }}
                  className={`min-h-[44px] rounded-full text-[14px] font-semibold transition-colors cursor-pointer border disabled:opacity-45 ${
                    isSelected
                      ? 'bg-[#0066FF] text-white border-[#0066FF] shadow-xs'
                      : 'bg-white text-[#111827] border-slate-200/80'
                  }`}
                >
                  {pm.label}
                </button>
              );
            })}
          </div>

          {/* Secondary Modes: Split & Khata */}
          <div className="grid grid-cols-2 gap-2">
            {([
              { id: 'split' as const, label: 'Split (Cash + UPI)' },
              { id: 'credit' as const, label: 'Khata (Credit)' },
            ]).map((pm) => {
              const isSelected = paymentMode === pm.id;
              return (
                <button
                  key={pm.id}
                  type="button"
                  disabled={items.length === 0}
                  onClick={() => {
                    setPaymentMode(pm.id);
                    if (pm.id === 'split') {
                      const half = Math.floor(finalPayableAfterWallet / 2);
                      setCashTenderedInput(String(half));
                      setOnlineTenderedInput(String(finalPayableAfterWallet - half));
                    } else {
                      setCashTenderedInput('0');
                      setOnlineTenderedInput('0');
                    }
                  }}
                  className={`min-h-[40px] rounded-full text-[13px] font-medium transition-colors cursor-pointer border ${
                    isSelected
                      ? 'bg-[#0066FF] text-white border-[#0066FF]'
                      : 'bg-white/80 text-[#6B7280] border-slate-200/80'
                  }`}
                >
                  {pm.label}
                </button>
              );
            })}
          </div>

          {/* UPI QR Card */}
          {paymentMode === 'upi' && (
            <div className="bg-white rounded-2xl p-4 border border-slate-200/70 flex flex-col items-center justify-center text-center">
              <div className="w-36 h-36 rounded-xl border-2 border-dashed border-slate-300 flex flex-col items-center justify-center gap-1.5 text-[#6B7280]">
                <QrCode className="w-10 h-10 text-[#111827]/70" strokeWidth={1.5} />
                <span className="text-[12px] font-medium">UPI QR</span>
              </div>
              {shopProfile.upiId && (
                <div className="text-[12px] text-[#6B7280] font-mono mt-2">{shopProfile.upiId}</div>
              )}
            </div>
          )}

          {/* Cash Tendered Card (Collapsed by default behind "Cash received") */}
          {paymentMode === 'cash' && items.length > 0 && (
            <div className="bg-white rounded-2xl border border-slate-200/70 overflow-hidden">
              <button
                type="button"
                onClick={() => setIsMobileCashDrawerOpen((v) => !v)}
                className="w-full min-h-[48px] px-4 flex items-center justify-between text-[14px] font-medium text-[#111827] cursor-pointer"
              >
                <span>Cash received</span>
                <span className="flex items-center gap-1.5 font-mono text-[#0066FF] tabular-nums">
                  {cashTenderedInput ? `₹${cashTenderedInput}` : 'Exact'}
                  {changeReturnAmount > 0 && (
                    <span className="text-[#15803D]">(Chg ₹{changeReturnAmount.toFixed(0)})</span>
                  )}
                  {isMobileCashDrawerOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                </span>
              </button>
              {isMobileCashDrawerOpen && (
                <div className="px-4 pb-3.5 pt-2 border-t border-slate-100 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[13px] text-[#6B7280]">Amount</span>
                    <input
                      type="number"
                      step="0.01"
                      min={0}
                      value={cashTenderedInput}
                      {...selectAllOnTap}
                      onChange={(e) => {
                        setCashTenderedInput(e.target.value);
                        setOnlineTenderedInput('0');
                      }}
                      placeholder={finalPayableAfterWallet.toFixed(0)}
                      className="w-32 min-h-[44px] px-3 bg-[#F2F2F7] rounded-xl text-right font-mono text-[15px] font-semibold text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#0066FF] tabular-nums"
                    />
                  </div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {[100, 200, 500, 2000].map((note) => (
                      <button
                        key={note}
                        type="button"
                        onClick={() => {
                          setCashTenderedInput(String(note));
                          setOnlineTenderedInput('0');
                        }}
                        className="min-h-[40px] rounded-xl bg-[#F2F2F7] text-[13px] font-mono font-medium text-[#111827] cursor-pointer tabular-nums"
                      >
                        ₹{note}
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center justify-between text-[13px] pt-1">
                    <span className="text-[#6B7280]">{creditDueAmount > 0 ? 'Balance due' : 'Return change'}</span>
                    <span className={`font-mono font-semibold ${creditDueAmount > 0 ? 'text-[#DC2626]' : 'text-[#15803D]'}`}>
                      ₹{(creditDueAmount > 0 ? creditDueAmount : changeReturnAmount).toFixed(2)}
                    </span>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Split Inputs */}
          {paymentMode === 'split' && items.length > 0 && (
            <div className="bg-white rounded-2xl p-3.5 border border-slate-200/70 grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[12px] text-[#6B7280] mb-1">Cash (₹)</label>
                <input
                  type="number"
                  step="0.01"
                  min={0}
                  value={cashTenderedInput}
                  {...selectAllOnTap}
                  onChange={(e) => setCashTenderedInput(e.target.value)}
                  className="w-full min-h-[44px] px-3 bg-[#F2F2F7] rounded-xl text-right font-mono text-[15px] font-semibold text-[#111827] tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[12px] text-[#6B7280] mb-1">UPI / Online (₹)</label>
                <input
                  type="number"
                  step="0.01"
                  min={0}
                  value={onlineTenderedInput}
                  {...selectAllOnTap}
                  onChange={(e) => setOnlineTenderedInput(e.target.value)}
                  className="w-full min-h-[44px] px-3 bg-[#F2F2F7] rounded-xl text-right font-mono text-[15px] font-semibold text-[#111827] tabular-nums"
                />
              </div>
            </div>
          )}

          {/* Grouped iOS List Card: Customer, Discount/Offer, Edit Items & More */}
          <div className="bg-white rounded-2xl border border-slate-200/70 divide-y divide-slate-100 overflow-hidden">
            {/* Customer Row */}
            <div>
              <div className="min-h-[56px] px-4 py-2.5 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[15px] font-semibold text-[#111827] truncate">
                    {customerName && customerName !== 'Cash Customer' ? customerName : 'Customer'}
                  </div>
                  <div className="text-[12px] text-[#6B7280] truncate">
                    {customerMobile ? customerMobile : 'For WhatsApp bill & Khata'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsMobileCustomerPickerOpen((v) => !v)}
                  className="min-h-[44px] px-3 text-[14px] font-semibold text-[#0066FF] cursor-pointer shrink-0"
                >
                  {customerName && customerName !== 'Cash Customer' ? 'Change' : 'Add'}
                </button>
              </div>
              {isMobileCustomerPickerOpen && (
                <div className="px-4 pb-3 pt-1 border-t border-slate-100 space-y-2">
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={customerName}
                      onChange={(e) => setCustomerInfo(e.target.value, customerMobile, customerGstin, customerAddress)}
                      placeholder="Search or enter customer..."
                      className="flex-1 min-h-[44px] px-3 bg-[#F2F2F7] rounded-xl text-[14px] text-[#111827]"
                    />
                    <button
                      type="button"
                      onClick={() => setIsAddCustomerModalOpen(true)}
                      className="min-h-[44px] px-3 rounded-xl bg-[#EBF3FF] text-[#0066FF] text-[13px] font-semibold cursor-pointer shrink-0"
                    >
                      + New
                    </button>
                  </div>
                  <div className="max-h-36 overflow-y-auto divide-y divide-slate-100">
                    {customers
                      .filter((c) => {
                        const q = customerName.trim().toLowerCase();
                        if (!q || q === 'cash customer') return true;
                        return c.name.toLowerCase().includes(q) || (c.mobile || '').includes(q);
                      })
                      .slice(0, 6)
                      .map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => {
                            handleSelectCustomer(c);
                            setIsMobileCustomerPickerOpen(false);
                          }}
                          className="w-full min-h-[44px] py-1.5 text-left text-[13px] flex items-center justify-between cursor-pointer"
                        >
                          <span className="font-medium text-[#111827]">{c.name}</span>
                          <span className="text-[12px] font-mono text-[#6B7280]">{c.mobile}</span>
                        </button>
                      ))}
                  </div>
                </div>
              )}
            </div>

            {/* Discount or Offer Row */}
            <div>
              <div className="min-h-[56px] px-4 py-2.5 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[15px] font-semibold text-[#111827]">Discount or offer</div>
                  <div className="text-[12px] text-[#6B7280]">
                    {totals.totalDiscount > 0
                      ? `Applied −₹${totals.totalDiscount.toFixed(0)}${promoCode ? ` (${promoCode})` : ''}`
                      : 'None yet'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsMobileDiscountDrawerOpen((v) => !v)}
                  className="min-h-[44px] px-3 text-[14px] font-semibold text-[#0066FF] cursor-pointer shrink-0"
                >
                  {totals.totalDiscount > 0 ? 'Edit' : 'Apply'}
                </button>
              </div>
              {isMobileDiscountDrawerOpen && (
                <div className="px-4 pb-3 pt-1 border-t border-slate-100 space-y-2.5">
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[12px] text-[#6B7280] mb-1">Discount %</label>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={billDiscountPct || ''}
                        onChange={(e) => handleBillDiscountPctChange(Number(e.target.value) || 0)}
                        placeholder="0"
                        className="w-full min-h-[44px] px-3 rounded-xl bg-[#F2F2F7] text-[14px] font-mono tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-[12px] text-[#6B7280] mb-1">Discount ₹</label>
                      <input
                        type="number"
                        min={0}
                        value={billDiscountAmount || ''}
                        onChange={(e) => handleBillDiscountAmountChange(Number(e.target.value) || 0)}
                        placeholder="0"
                        className="w-full min-h-[44px] px-3 rounded-xl bg-[#F2F2F7] text-[14px] font-mono tabular-nums"
                      />
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={promoCode}
                      onChange={(e) => setPromoCode(e.target.value.toUpperCase())}
                      placeholder="Offer / promo code"
                      className="flex-1 min-h-[44px] px-3 rounded-xl bg-[#F2F2F7] text-[14px] uppercase font-mono"
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Edit Items & More Actions Row */}
            <div>
              <div className="min-h-[56px] px-4 py-2.5 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[15px] font-semibold text-[#111827]">Items &amp; bill options</div>
                  <div className="text-[12px] text-[#6B7280]">
                    {totalItemQty} items · {invoiceType.toUpperCase()} · Hold, Return, Remark
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsMobileItemsDrawerOpen((v) => !v)}
                  className="min-h-[44px] px-3 text-[14px] font-semibold text-[#0066FF] cursor-pointer shrink-0"
                >
                  {isMobileItemsDrawerOpen ? 'Done' : 'Edit'}
                </button>
              </div>
              {isMobileItemsDrawerOpen && (
                <div className="px-4 pb-3 pt-2 border-t border-slate-100 space-y-3">
                  {/* Cart Items with 44px steppers */}
                  <div className="divide-y divide-slate-100">
                    {items.map((item) => {
                      const itemTitle = item.productName.toLowerCase().replace(/\b\w/g, (ch) => ch.toUpperCase());
                      return (
                        <div key={item.id} className="py-2 flex items-center justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <div className="text-[14px] font-medium text-[#111827] truncate">{itemTitle}</div>
                            <div className="text-[12px] text-[#6B7280] font-mono tabular-nums">
                              ₹{item.unitRate.toFixed(0)} × {item.qty}
                            </div>
                          </div>
                          <div className="inline-flex items-center rounded-xl bg-[#F2F2F7]">
                            <button
                              type="button"
                              onClick={() => (item.qty <= 1 ? removeItem(item.id) : updateItemQty(item.id, item.qty - 1))}
                              className="w-11 h-11 min-w-[44px] min-h-[44px] flex items-center justify-center text-[#111827] cursor-pointer"
                              aria-label={`Decrease ${itemTitle}`}
                            >
                              <Minus className="w-4 h-4" />
                            </button>
                            <span className="w-6 text-center text-[14px] font-mono font-semibold tabular-nums">{item.qty}</span>
                            <button
                              type="button"
                              onClick={() => updateItemQty(item.id, item.qty + 1)}
                              className="w-11 h-11 min-w-[44px] min-h-[44px] flex items-center justify-center text-[#111827] cursor-pointer"
                              aria-label={`Increase ${itemTitle}`}
                            >
                              <Plus className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* GST / Simple Switch & Remark */}
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[13px] text-[#6B7280]">Bill Mode</span>
                    <div className="inline-flex rounded-full bg-[#F2F2F7] p-1">
                      {(['simple', 'gst'] as const).map((mode) => (
                        <button
                          key={mode}
                          type="button"
                          onClick={() => setInvoiceType(mode)}
                          className={`min-h-[36px] px-3.5 rounded-full text-[12px] font-semibold uppercase cursor-pointer ${
                            invoiceType === mode ? 'bg-white text-[#111827] shadow-2xs' : 'text-[#6B7280]'
                          }`}
                        >
                          {mode}
                        </button>
                      ))}
                    </div>
                  </div>

                  <input
                    type="text"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Order remark (e.g. less spicy)..."
                    className="w-full min-h-[44px] px-3 rounded-xl bg-[#F2F2F7] text-[14px] text-[#111827]"
                  />

                  {/* Hold / Recall / Return / New Bill / Save Only / Clear */}
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={items.length === 0}
                      onClick={async () => {
                        await useBillingStore.getState().saveCurrentAsDraft();
                        onToast('info', 'Order Held', 'Saved to Hold & Recall drafts.');
                      }}
                      className="min-h-[44px] px-3 rounded-xl bg-[#F2F2F7] text-[13px] font-medium text-[#111827] cursor-pointer disabled:opacity-45"
                    >
                      Hold Order
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsHoldDraftsOpen(true)}
                      className="min-h-[44px] px-3 rounded-xl bg-[#F2F2F7] text-[13px] font-medium text-[#111827] cursor-pointer"
                    >
                      Recall Orders
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (isReturnMode) {
                          const normalCart = carts.find((c) => !c.isReturn);
                          if (normalCart) switchCart(normalCart.id);
                          else useBillingStore.setState({ isReturnMode: false });
                        } else {
                          const retCart = carts.find((c) => c.isReturn);
                          if (retCart) switchCart(retCart.id);
                          else useBillingStore.setState({ isReturnMode: true });
                        }
                      }}
                      className={`min-h-[44px] px-3 rounded-xl text-[13px] font-medium cursor-pointer ${
                        isReturnMode ? 'bg-[#DC2626] text-white' : 'bg-[#F2F2F7] text-[#111827]'
                      }`}
                    >
                      {isReturnMode ? 'Exit Return' : 'Return Mode'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleOpenNewBill()}
                      className="min-h-[44px] px-3 rounded-xl bg-[#F2F2F7] text-[13px] font-medium text-[#111827] cursor-pointer"
                    >
                      New Bill
                    </button>
                    <button
                      type="button"
                      disabled={items.length === 0 || isSubmitting}
                      onClick={() => {
                        setIsMobileOrderSheetOpen(false);
                        handleConfirmSaveBill(totals.netPayable, false);
                      }}
                      className="min-h-[44px] px-3 rounded-xl bg-[#F2F2F7] text-[13px] font-medium text-[#111827] cursor-pointer disabled:opacity-45"
                    >
                      Save Only
                    </button>
                    <button
                      type="button"
                      disabled={items.length === 0}
                      onClick={() => {
                        clearBill();
      setParcelOption('none');
                        setIsMobileOrderSheetOpen(false);
                      }}
                      className="min-h-[44px] px-3 rounded-xl bg-[#FEE2E2] text-[13px] font-medium text-[#DC2626] cursor-pointer disabled:opacity-45"
                    >
                      Clear Order
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Fixed Bottom Action Pills (Page 3) */}
        <div className="px-4 pb-5 pt-2.5 bg-[#F2F2F7] border-t border-slate-200/80 space-y-2 shrink-0 safe-area-pb">
          <button
            type="button"
            disabled={items.length === 0 || isSubmitting}
            onClick={() => {
              setIsMobileOrderSheetOpen(false);
              handleConfirmSaveBill(totals.netPayable, false);
            }}
            className="w-full min-h-[50px] rounded-full bg-[#0066FF] hover:bg-[#0052CC] disabled:opacity-45 text-white text-[15px] font-semibold flex items-center justify-center shadow-sm cursor-pointer"
          >
            Paid, send bill
          </button>
          <button
            type="button"
            disabled={items.length === 0 || isSubmitting || autoPrintOnPay}
            onClick={() => {
              setIsMobileOrderSheetOpen(false);
              handleConfirmSaveBill(totals.netPayable, true);
            }}
            className="w-full min-h-[50px] rounded-full bg-white border border-slate-200/90 disabled:opacity-45 text-[#0066FF] text-[15px] font-semibold flex items-center justify-center cursor-pointer disabled:cursor-not-allowed"
          >
            {autoPrintOnPay ? 'Print disabled (Auto-print ON)' : `Print ${paperFormatLabel} receipt`}
          </button>
        </div>
      </div>
    );
  };

  const renderOrderPanel = (isSheet: boolean) => (
    <div className="flex flex-col h-full min-h-0">
      {/* Header (desktop only; BottomSheet renders its own header on mobile) */}
      {!isSheet && (
        <div className="px-4 py-3 border-b border-[var(--wr-border)] bg-[var(--wr-espresso)] text-[var(--wr-background)] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2 text-[14px] font-medium">
            <Receipt className="w-4 h-4 text-[var(--wr-gold)]" strokeWidth={1.5} />
            <span>Current order</span>
            <span className="text-[12px] font-mono text-[var(--wr-background)]/70 tabular-nums">({items.length})</span>
          </div>
          {items.length > 0 && (
            <button
              type="button"
              onClick={() => clearBill()}
              className="text-[12px] text-[var(--wr-background)]/75 hover:text-white font-medium flex items-center gap-1 cursor-pointer transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" strokeWidth={1.5} />
              <span>Clear</span>
            </button>
          )}
        </div>
      )}

      {/* Scrollable Order Lines (+ Mobile Order Controls when isSheet) */}
      <div className={`flex-1 overflow-y-auto min-h-0 px-3 sm:px-4 ${isSheet ? 'space-y-2' : 'space-y-3'}`}>
        {isSheet && (
          <div className="space-y-1.5 pt-1">
            {/* Order Type + Table Switcher */}
            <div className="grid grid-cols-3 gap-1 bg-[var(--wr-background)] p-1 rounded-lg border border-[var(--wr-border)]">
              {([
                ...(billingSettings?.enableTableManagement !== false
                  ? [{ id: 'dine_in' as const, label: 'Dine in', icon: <UtensilsCrossed className="w-3.5 h-3.5" strokeWidth={1.5} /> }]
                  : []),
                { id: 'takeaway' as const, label: 'Takeaway', icon: <ShoppingBag className="w-3.5 h-3.5" strokeWidth={1.5} /> },
                { id: 'delivery' as const, label: 'Delivery', icon: <Bike className="w-3.5 h-3.5" strokeWidth={1.5} /> }
              ]).map((ot) => (
                <button
                  key={ot.id}
                  type="button"
                  onClick={() => setOrderContext({ orderType: ot.id })}
                  className={`min-h-[38px] flex items-center justify-center gap-1 rounded-md text-[12px] font-medium cursor-pointer transition-colors ${
                    orderType === ot.id
                      ? 'bg-[var(--wr-espresso)] text-[var(--wr-background)]'
                      : 'text-[var(--wr-text-secondary)] hover:text-[var(--wr-text)]'
                  }`}
                >
                  {ot.icon}
                  <span>{ot.label}</span>
                </button>
              ))}
            </div>

            {billingSettings?.enableTableManagement !== false && orderType === 'dine_in' && (
              <button
                type="button"
                onClick={() => {
                  setIsMobileOrderSheetOpen(false);
                  onNavigateToTables?.();
                }}
                className="w-full min-h-[40px] px-3 rounded-lg bg-[var(--wr-background)] border border-[var(--wr-border)] flex items-center justify-between text-[13px] text-[var(--wr-text)] cursor-pointer"
              >
                <span className="flex items-center gap-2">
                  <UtensilsCrossed className="w-4 h-4 text-[var(--wr-text-secondary)]" strokeWidth={1.5} />
                  <span>{tableName ? `Table ${tableName}` : 'Select table'}</span>
                </span>
                <span className="text-[12px] font-medium text-[var(--wr-primary)]">Change table</span>
              </button>
            )}

            {/* Customer Select / Add (required for Khata) */}
            <div className="relative">
              <div className="flex items-center gap-1.5">
                <div className="relative flex-1 min-w-0">
                  <User className="w-4 h-4 text-[var(--wr-text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" strokeWidth={1.5} />
                  <input
                    type="text"
                    value={customerName}
                    onFocus={() => setIsCustomerDropdownOpen(true)}
                    onChange={(e) => {
                      setCustomerInfo(e.target.value, customerMobile, customerGstin, customerAddress);
                      setIsCustomerDropdownOpen(true);
                    }}
                    placeholder="Customer (Cash Customer)"
                    className="w-full min-h-[40px] pl-8 pr-2.5 bg-[var(--wr-background)] border border-[var(--wr-border)] rounded-lg text-[13px] text-[var(--wr-text)] placeholder:text-[var(--wr-text-muted)] focus:outline-none focus:border-[var(--wr-primary)]"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setIsAddCustomerModalOpen(true)}
                  className="min-h-[40px] px-2.5 rounded-lg bg-[var(--wr-background)] hover:bg-[var(--wr-surface-muted)] border border-[var(--wr-border)] text-[12px] font-medium text-[var(--wr-text)] shrink-0 cursor-pointer"
                  title="Add Customer"
                >
                  + Client
                </button>
              </div>
              {isCustomerDropdownOpen && (
                <div className="mt-1 max-h-40 overflow-y-auto rounded-lg border border-[var(--wr-border)] bg-[var(--wr-surface)] shadow-lg divide-y divide-[var(--wr-border)]">
                  <button
                    type="button"
                    onClick={() => {
                      setCustomerInfo('Cash Customer', '', '', '');
                      setIsCustomerDropdownOpen(false);
                    }}
                    className="w-full min-h-[44px] px-3 text-left text-[13px] text-[var(--wr-text)] hover:bg-[var(--wr-background)] flex items-center justify-between cursor-pointer"
                  >
                    <span>Cash Customer (Walk-in)</span>
                  </button>
                  {customers
                    .filter((c) => {
                      const q = customerName.trim().toLowerCase();
                      if (!q || q === 'cash customer') return true;
                      return c.name.toLowerCase().includes(q) || (c.mobile || '').includes(q);
                    })
                    .slice(0, 8)
                    .map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => {
                          handleSelectCustomer(c);
                          setIsCustomerDropdownOpen(false);
                        }}
                        className="w-full min-h-[44px] px-3 text-left text-[13px] text-[var(--wr-text)] hover:bg-[var(--wr-background)] flex items-center justify-between gap-2 cursor-pointer"
                      >
                        <span className="truncate">{c.name}</span>
                        <span className="text-[12px] font-mono text-[var(--wr-text-muted)] shrink-0">
                          {c.mobile || (c.creditBalance > 0 ? `Due ₹${c.creditBalance}` : '')}
                        </span>
                      </button>
                    ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Order Items */}
        <div className="divide-y divide-[var(--wr-border)]">
          {items.length === 0 ? (
            <div className="flex flex-col items-center justify-center text-center py-10">
              <ShoppingBag className="w-6 h-6 mb-2 text-[var(--wr-text-muted)]" strokeWidth={1.5} />
              <div className="text-[14px] font-medium text-[var(--wr-text)]">No items in order</div>
              <div className="text-[12px] text-[var(--wr-text-muted)] mt-0.5">Select a dish from the menu</div>
              <button
                type="button"
                onClick={() => setIsQuickPriceOpen(true)}
                className="mt-3 min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[var(--wr-background)] border border-[var(--wr-border)] text-[13px] font-medium text-[var(--wr-text)] hover:bg-[var(--wr-surface-muted)] cursor-pointer transition-colors"
              >
                <Plus className="w-4 h-4 text-[var(--wr-primary)]" strokeWidth={1.75} />
                <span>Custom Item</span>
              </button>
            </div>
          ) : (
            items.map((item) => {
              const itemTitle = item.productName.toLowerCase().replace(/\b\w/g, (ch) => ch.toUpperCase());
              return (
                <div key={item.id} className={`${isSheet ? 'py-1.5' : 'py-2.5'} flex items-center justify-between gap-2`}>
                  <div className="flex-1 min-w-0">
                    <div className="text-[14px] font-medium text-[var(--wr-text)] truncate">
                      {itemTitle}
                    </div>
                    <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                      <span className="text-[12px] font-mono text-[var(--wr-text-muted)] tabular-nums">
                        ₹{item.unitRate.toFixed(0)} × {item.qty}
                      </span>
                      {(item.kotSentQty || 0) > 0 && (
                        <span className="text-[12px] font-mono text-[var(--wr-success)]">
                          KOT ×{item.kotSentQty}
                        </span>
                      )}
                      {item.qty - (item.kotSentQty || 0) > 0 && (item.kotSentQty || 0) > 0 && (
                        <span className="text-[12px] font-mono text-[var(--wr-primary)]">
                          +{item.qty - (item.kotSentQty || 0)} new
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <div className="inline-flex items-center border border-[var(--wr-border)] rounded-lg bg-[var(--wr-background)]">
                      <button
                        type="button"
                        onClick={() => (item.qty <= 1 ? removeItem(item.id) : updateItemQty(item.id, item.qty - 1))}
                        className="w-11 h-11 min-w-[44px] min-h-[44px] flex items-center justify-center text-[var(--wr-text-secondary)] hover:text-[var(--wr-text)] cursor-pointer transition-colors"
                        aria-label={`Decrease ${itemTitle}`}
                      >
                        <Minus className="w-3.5 h-3.5" strokeWidth={1.5} />
                      </button>
                      <span className="w-6 text-center text-[13px] font-mono font-medium text-[var(--wr-text)] tabular-nums">
                        {item.qty}
                      </span>
                      <button
                        type="button"
                        onClick={() => updateItemQty(item.id, item.qty + 1)}
                        className="w-11 h-11 min-w-[44px] min-h-[44px] flex items-center justify-center text-[var(--wr-text-secondary)] hover:text-[var(--wr-text)] cursor-pointer transition-colors"
                        aria-label={`Increase ${itemTitle}`}
                      >
                        <Plus className="w-3.5 h-3.5" strokeWidth={1.5} />
                      </button>
                    </div>

                    <span className="w-14 text-right text-[14px] font-medium font-mono text-[var(--wr-text)] tabular-nums">
                      ₹{item.totalAmount.toFixed(0)}
                    </span>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Less-Used Checkout Actions under "More" on Mobile Sheet */}
        {isSheet && (
          <div className="border-t border-[var(--wr-border)] pt-2.5 pb-1">
            <button
              type="button"
              onClick={() => setIsMobileMoreActionsOpen((v) => !v)}
              className="w-full min-h-[44px] px-3 rounded-lg bg-[var(--wr-background)] border border-[var(--wr-border)] flex items-center justify-between text-[13px] font-medium text-[var(--wr-text)] cursor-pointer"
            >
              <span>More (GST, Discounts, Hold, Return, New Bill)</span>
              {isMobileMoreActionsOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>

            {isMobileMoreActionsOpen && (
              <div className="mt-2 p-3 rounded-xl bg-[var(--wr-background)] border border-[var(--wr-border)] space-y-3">
                {/* GST / Simple Switch */}
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[12px] font-medium text-[var(--wr-text-secondary)]">Bill Mode</span>
                  <div className="inline-flex rounded-lg border border-[var(--wr-border)] bg-[var(--wr-surface)] p-0.5">
                    {(['simple', 'gst'] as const).map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => setInvoiceType(mode)}
                        className={`min-h-[36px] px-3 rounded-md text-[12px] font-medium uppercase cursor-pointer ${
                          invoiceType === mode
                            ? 'bg-[var(--wr-espresso)] text-[var(--wr-background)]'
                            : 'text-[var(--wr-text-secondary)]'
                        }`}
                      >
                        {mode}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Discount (% / ₹) & Promo Code */}
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[12px] text-[var(--wr-text-secondary)] mb-1">Discount %</label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={billDiscountPct || ''}
                      onChange={(e) => handleBillDiscountPctChange(Number(e.target.value) || 0)}
                      placeholder="0"
                      className="w-full min-h-[44px] px-3 rounded-lg bg-[var(--wr-surface)] border border-[var(--wr-border)] text-[14px] font-mono tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[12px] text-[var(--wr-text-secondary)] mb-1">Discount ₹</label>
                    <input
                      type="number"
                      min={0}
                      value={billDiscountAmount || ''}
                      onChange={(e) => handleBillDiscountAmountChange(Number(e.target.value) || 0)}
                      placeholder="0"
                      className="w-full min-h-[44px] px-3 rounded-lg bg-[var(--wr-surface)] border border-[var(--wr-border)] text-[14px] font-mono tabular-nums"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[12px] text-[var(--wr-text-secondary)] mb-1">Offer / Promo Code</label>
                  <input
                    type="text"
                    value={promoCode}
                    onChange={(e) => setPromoCode(e.target.value.toUpperCase())}
                    placeholder="Enter promo code"
                    className="w-full min-h-[44px] px-3 rounded-lg bg-[var(--wr-surface)] border border-[var(--wr-border)] text-[14px] uppercase"
                  />
                </div>

                {/* Remark */}
                <div>
                  <label className="block text-[12px] text-[var(--wr-text-secondary)] mb-1">Order Remark</label>
                  <input
                    type="text"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Add remark..."
                    className="w-full min-h-[44px] px-3 rounded-lg bg-[var(--wr-surface)] border border-[var(--wr-border)] text-[14px]"
                  />
                </div>

                {/* Hold / Recall / Return / New Bill / Save Only */}
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={items.length === 0}
                    onClick={async () => {
                      await useBillingStore.getState().saveCurrentAsDraft();
                      onToast('info', 'Order Held', 'Saved to Hold & Recall drafts.');
                    }}
                    className="min-h-[44px] px-3 rounded-lg bg-[var(--wr-surface)] border border-[var(--wr-border)] text-[12px] font-medium text-[var(--wr-text)] disabled:opacity-45 cursor-pointer"
                  >
                    Hold Order
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsHoldDraftsOpen(true)}
                    className="min-h-[44px] px-3 rounded-lg bg-[var(--wr-surface)] border border-[var(--wr-border)] text-[12px] font-medium text-[var(--wr-text)] cursor-pointer"
                  >
                    Recall Orders
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (isReturnMode) {
                        const normalCart = carts.find((c) => !c.isReturn);
                        if (normalCart) switchCart(normalCart.id);
                        else useBillingStore.setState({ isReturnMode: false });
                      } else {
                        const retCart = carts.find((c) => c.isReturn);
                        if (retCart) switchCart(retCart.id);
                        else useBillingStore.setState({ isReturnMode: true });
                      }
                    }}
                    className={`min-h-[44px] px-3 rounded-lg border text-[12px] font-medium cursor-pointer ${
                      isReturnMode
                        ? 'bg-[var(--wr-danger)] text-white border-[var(--wr-danger)]'
                        : 'bg-[var(--wr-surface)] border-[var(--wr-border)] text-[var(--wr-danger)]'
                    }`}
                  >
                    {isReturnMode ? 'Exit Return' : 'Return Mode'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleOpenNewBill()}
                    className="min-h-[44px] px-3 rounded-lg bg-[var(--wr-surface)] border border-[var(--wr-border)] text-[12px] font-medium text-[var(--wr-text)] cursor-pointer"
                  >
                    New Bill
                  </button>
                  <button
                    type="button"
                    disabled={items.length === 0 || isSubmitting}
                    onClick={async () => {
                      await handleOnlySaveBill();
                      setIsMobileOrderSheetOpen(false);
                    }}
                    className="col-span-2 min-h-[44px] px-3 rounded-lg bg-[var(--wr-surface)] border border-[var(--wr-border)] text-[12px] font-medium text-[var(--wr-text)] disabled:opacity-45 cursor-pointer"
                  >
                    Save Only (No Print)
                  </button>
                  {items.length > 0 && (
                    <button
                      type="button"
                      onClick={() => clearBill()}
                      className="col-span-2 min-h-[44px] px-3 rounded-lg bg-[var(--wr-surface)] border border-[var(--wr-border)] text-[12px] font-medium text-[var(--wr-danger)] cursor-pointer"
                    >
                      Clear Order
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Check Footer: Totals, Payment Mode & Primary Action (Always visible while cart scrolls) */}
      <div className={`border-t border-[var(--wr-border)] bg-[var(--wr-background)]/95 ${isSheet ? 'px-3 py-2 space-y-1.5' : 'p-4 space-y-2.5'} shrink-0`}>
        {/* Parcel Charge 1-Tap Selector (1 Plate / 2 Plates) */}
        {items.length > 0 && (
          <div className="grid grid-cols-3 gap-1">
            {([
              { id: 'none' as const, label: 'No Parcel' },
              { id: 'plate1' as const, label: `1 Plate ₹${parcelCharge1}` },
              { id: 'plate2' as const, label: `2 Plates ₹${parcelCharge2}` },
            ]).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setParcelOption(opt.id)}
                className={`min-h-[34px] px-2 rounded-lg text-[11px] font-medium border cursor-pointer transition-colors whitespace-nowrap ${
                  parcelOption === opt.id
                    ? 'bg-[var(--wr-espresso)] text-[var(--wr-background)] border-[var(--wr-espresso)]'
                    : 'bg-[var(--wr-surface)] text-[var(--wr-text-secondary)] border-[var(--wr-border)] hover:text-[var(--wr-text)]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        )}
        {isSheet ? (
          <div className="flex items-baseline justify-between gap-2">
            <div className="min-w-0">
              <span className="text-[14px] font-medium text-[var(--wr-text)]">Total amount</span>
              {(totals.totalDiscount > 0 || deliveryPackingFee > 0 || isGstEnabled) && (
                <div className="text-[11px] text-[var(--wr-text-muted)] font-mono truncate tabular-nums">
                  Sub ₹{totals.subtotal.toFixed(0)}
                  {totals.totalDiscount > 0 ? ` · Disc -₹${totals.totalDiscount.toFixed(0)}` : ''}
                  {deliveryPackingFee > 0 ? ` · Pack ₹${deliveryPackingFee.toFixed(0)}` : ''}
                  {isGstEnabled ? ` · GST ₹${totals.totalGst.toFixed(0)}` : ''}
                </div>
              )}
            </div>
            <span className="text-[19px] font-semibold font-mono text-[var(--wr-text)] tabular-nums shrink-0">
              {formatCurrency(finalPayableAfterWallet)}
            </span>
          </div>
        ) : (
          <div className="space-y-1 text-[13px]">
            <div className="flex justify-between text-[var(--wr-text-secondary)]">
              <span>Subtotal</span>
              <span className="font-mono tabular-nums text-[var(--wr-text)]">₹{totals.subtotal.toFixed(2)}</span>
            </div>
            {totals.totalDiscount > 0 && (
              <div className="flex justify-between text-[var(--wr-success)]">
                <span>Discount</span>
                <span className="font-mono tabular-nums">-₹{totals.totalDiscount.toFixed(2)}</span>
              </div>
            )}
            {deliveryPackingFee > 0 && (
              <div className="flex justify-between text-[var(--wr-text-secondary)]">
                <span>Packing charge (Delivery)</span>
                <span className="font-mono tabular-nums text-[var(--wr-text)]">₹{deliveryPackingFee.toFixed(2)}</span>
              </div>
            )}
            {isGstEnabled && (
              <div className="flex justify-between text-[var(--wr-text-secondary)]">
                <span>GST</span>
                <span className="font-mono tabular-nums text-[var(--wr-text)]">₹{totals.totalGst.toFixed(2)}</span>
              </div>
            )}
            <div className="flex items-baseline justify-between pt-1.5 border-t border-[var(--wr-border)]">
              <span className="text-[14px] font-medium text-[var(--wr-text)]">Total amount</span>
              <span className="text-[22px] font-semibold font-mono text-[var(--wr-text)] tabular-nums">
                {formatCurrency(finalPayableAfterWallet)}
              </span>
            </div>
          </div>
        )}

        {/* Payment Mode Selector: fits 360px cleanly with no cut-off text */}
        <div className="grid grid-cols-5 gap-1">
          {[
            { id: 'cash' as const, label: 'Cash', icon: <Wallet className="w-3.5 h-3.5 shrink-0" strokeWidth={1.5} /> },
            { id: 'upi' as const, label: 'UPI', icon: <QrCode className="w-3.5 h-3.5 shrink-0" strokeWidth={1.5} /> },
            { id: 'card' as const, label: 'Card', icon: <CreditCard className="w-3.5 h-3.5 shrink-0" strokeWidth={1.5} /> },
            { id: 'split' as const, label: 'Split', icon: <IndianRupee className="w-3.5 h-3.5 shrink-0" strokeWidth={1.5} /> },
            { id: 'credit' as const, label: 'Khata', icon: <User className="w-3.5 h-3.5 shrink-0" strokeWidth={1.5} /> }
          ].map((pm) => {
            const isSelected = paymentMode === pm.id;
            return (
              <button
                key={pm.id}
                type="button"
                disabled={items.length === 0}
                onClick={() => {
                  setPaymentMode(pm.id);
                  if (pm.id === 'cash') {
                    setCashTenderedInput(String(finalPayableAfterWallet));
                    setOnlineTenderedInput('0');
                  } else if (pm.id === 'upi' || pm.id === 'card') {
                    setOnlineTenderedInput(String(finalPayableAfterWallet));
                    setCashTenderedInput('0');
                  } else if (pm.id === 'split') {
                    const half = Math.floor(finalPayableAfterWallet / 2);
                    setCashTenderedInput(String(half));
                    setOnlineTenderedInput(String(finalPayableAfterWallet - half));
                  } else {
                    setCashTenderedInput('0');
                    setOnlineTenderedInput('0');
                  }
                  if (autoPrintOnPay && (pm.id === 'cash' || pm.id === 'upi' || pm.id === 'card')) {
                    setIsMobileOrderSheetOpen(false);
                    void handleConfirmSaveBill(finalPayableAfterWallet, true, undefined, {
                      mode: pm.id,
                      paidAmount: finalPayableAfterWallet,
                      balanceAmount: 0,
                      cashAmount: pm.id === 'cash' ? finalPayableAfterWallet : 0,
                      upiAmount: pm.id === 'upi' ? finalPayableAfterWallet : 0,
                    });
                  }
                }}
                className={`${isSheet ? 'min-h-[40px] py-1' : 'min-h-[44px] py-1.5'} flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1 px-1 rounded-lg text-[12px] font-medium border cursor-pointer transition-colors disabled:opacity-45 whitespace-nowrap ${
                  isSelected
                    ? 'bg-[var(--wr-espresso)] text-[var(--wr-background)] border-[var(--wr-espresso)]'
                    : 'bg-[var(--wr-surface)] text-[var(--wr-text-secondary)] border-[var(--wr-border)] hover:bg-[var(--wr-surface-muted)] hover:text-[var(--wr-text)]'
                }`}
              >
                {pm.icon}
                <span>{pm.label}</span>
              </button>
            );
          })}
        </div>

        {/* Cash Tendered (collapsed behind "Cash received" tap on mobile sheet) / Split Cash + UPI */}
        {items.length > 0 && paymentMode === 'cash' && isSheet && (
          <div className="rounded-lg bg-[var(--wr-surface)] border border-[var(--wr-border)] overflow-hidden">
            <button
              type="button"
              onClick={() => setIsMobileCashDrawerOpen((v) => !v)}
              className="w-full min-h-[38px] px-2.5 flex items-center justify-between text-[12px] font-medium text-[var(--wr-text-secondary)] hover:text-[var(--wr-text)] cursor-pointer"
            >
              <span>Cash received</span>
              <span className="flex items-center gap-1.5 font-mono text-[var(--wr-text)] tabular-nums">
                {cashTenderedInput ? `₹${cashTenderedInput}` : 'Exact'}
                {changeReturnAmount > 0 && (
                  <span className="text-[var(--wr-success)]">(Chg ₹{changeReturnAmount.toFixed(0)})</span>
                )}
                {isMobileCashDrawerOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              </span>
            </button>
            {isMobileCashDrawerOpen && (
              <div className="p-2.5 pt-1.5 border-t border-[var(--wr-border)] space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[12px] text-[var(--wr-text-secondary)]">Amount</span>
                  <input
                    type="number"
                    step="0.01"
                    min={0}
                    value={cashTenderedInput}
                    {...selectAllOnTap}
                    onChange={(e) => {
                      setCashTenderedInput(e.target.value);
                      setOnlineTenderedInput('0');
                    }}
                    placeholder={finalPayableAfterWallet.toFixed(0)}
                    className="w-28 min-h-[40px] px-2.5 bg-[var(--wr-background)] border border-[var(--wr-border)] rounded-lg text-right font-mono text-[14px] font-medium text-[var(--wr-text)] focus:outline-none focus:border-[var(--wr-primary)] focus:bg-[var(--wr-surface)] tabular-nums"
                  />
                </div>
                <div className="flex items-center gap-1.5">
                  {[100, 200, 500, 2000].map((note) => (
                    <button
                      key={note}
                      type="button"
                      onClick={() => {
                        setCashTenderedInput(String(note));
                        setOnlineTenderedInput('0');
                      }}
                      className="flex-1 min-h-[36px] py-1 rounded bg-[var(--wr-background)] hover:bg-[var(--wr-surface-muted)] border border-[var(--wr-border)] text-[12px] font-mono text-[var(--wr-text-secondary)] hover:text-[var(--wr-text)] cursor-pointer transition-colors tabular-nums"
                    >
                      ₹{note}
                    </button>
                  ))}
                </div>
                <div className="flex items-center justify-between pt-1 border-t border-[var(--wr-border)] text-[12px]">
                  <span className="text-[var(--wr-text-secondary)]">
                    {creditDueAmount > 0 ? 'Balance due' : 'Return change'}
                  </span>
                  <span
                    className={`font-mono font-medium tabular-nums ${
                      creditDueAmount > 0
                        ? 'text-[var(--wr-danger)]'
                        : changeReturnAmount > 0
                        ? 'text-[var(--wr-success)]'
                        : 'text-[var(--wr-text-muted)]'
                    }`}
                  >
                    ₹{(creditDueAmount > 0 ? creditDueAmount : changeReturnAmount).toFixed(2)}
                  </span>
                </div>
              </div>
            )}
          </div>
        )}

        {items.length > 0 && ((paymentMode === 'cash' && !isSheet) || paymentMode === 'split') && (
          <div className="p-2.5 rounded-lg bg-[var(--wr-surface)] border border-[var(--wr-border)] space-y-2">
            {paymentMode === 'cash' ? (
              <>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[12px] font-medium text-[var(--wr-text-secondary)] flex items-center gap-1.5">
                    <span>Cash received</span>
                    <kbd className="hidden lg:inline-block px-1 py-0.5 rounded bg-[var(--wr-background)] border border-[var(--wr-border)] text-[10px] font-mono text-[var(--wr-text-muted)]">
                      Ctrl+Z
                    </kbd>
                  </span>
                  <input
                    ref={isSheet ? undefined : cashInputRef}
                    type="number"
                    step="0.01"
                    min={0}
                    value={cashTenderedInput}
                    {...selectAllOnTap}
                    onChange={(e) => {
                      setCashTenderedInput(e.target.value);
                      setOnlineTenderedInput('0');
                    }}
                    placeholder={finalPayableAfterWallet.toFixed(0)}
                    className="w-28 min-h-[40px] px-2.5 bg-[var(--wr-background)] border border-[var(--wr-border)] rounded-lg text-right font-mono text-[14px] font-medium text-[var(--wr-text)] focus:outline-none focus:border-[var(--wr-primary)] focus:bg-[var(--wr-surface)] tabular-nums"
                  />
                </div>
                <div className="flex items-center gap-1.5">
                  {[100, 200, 500, 2000].map((note) => (
                    <button
                      key={note}
                      type="button"
                      onClick={() => {
                        setCashTenderedInput(String(note));
                        setOnlineTenderedInput('0');
                      }}
                      className="flex-1 min-h-[36px] py-1 rounded bg-[var(--wr-background)] hover:bg-[var(--wr-surface-muted)] border border-[var(--wr-border)] text-[12px] font-mono text-[var(--wr-text-secondary)] hover:text-[var(--wr-text)] cursor-pointer transition-colors tabular-nums"
                    >
                      ₹{note}
                    </button>
                  ))}
                </div>
              </>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[12px] text-[var(--wr-text-muted)] mb-1">Cash (₹)</label>
                  <input
                    ref={isSheet ? undefined : cashInputRef}
                    type="number"
                    step="0.01"
                    min={0}
                    value={cashTenderedInput}
                    {...selectAllOnTap}
                    onChange={(e) => setCashTenderedInput(e.target.value)}
                    className="w-full min-h-[40px] px-2.5 bg-[var(--wr-background)] border border-[var(--wr-border)] rounded-lg text-right font-mono text-[14px] font-medium text-[var(--wr-text)] focus:outline-none focus:border-[var(--wr-primary)] focus:bg-[var(--wr-surface)] tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[12px] text-[var(--wr-text-muted)] mb-1">UPI / Online (₹)</label>
                  <input
                    type="number"
                    step="0.01"
                    min={0}
                    value={onlineTenderedInput}
                    {...selectAllOnTap}
                    onChange={(e) => setOnlineTenderedInput(e.target.value)}
                    className="w-full min-h-[40px] px-2.5 bg-[var(--wr-background)] border border-[var(--wr-border)] rounded-lg text-right font-mono text-[14px] font-medium text-[var(--wr-text)] focus:outline-none focus:border-[var(--wr-primary)] focus:bg-[var(--wr-surface)] tabular-nums"
                  />
                </div>
              </div>
            )}

            {/* Return Change / Balance Due */}
            <div className="flex items-center justify-between pt-1.5 border-t border-[var(--wr-border)] text-[12px]">
              <span className="text-[var(--wr-text-secondary)]">
                {creditDueAmount > 0 ? 'Balance due' : 'Return change'}
              </span>
              <span
                className={`font-mono font-medium tabular-nums ${
                  creditDueAmount > 0
                    ? 'text-[var(--wr-danger)]'
                    : changeReturnAmount > 0
                    ? 'text-[var(--wr-success)]'
                    : 'text-[var(--wr-text-muted)]'
                }`}
              >
                ₹{(creditDueAmount > 0 ? creditDueAmount : changeReturnAmount).toFixed(2)}
              </span>
            </div>
          </div>
        )}

        {/* Primary Action: KOT (when tables enabled) + Print Bill */}
        <div className="flex items-center gap-2">
          {billingSettings?.enableTableManagement !== false && (
            <button
              type="button"
              disabled={items.length === 0}
              onClick={() => void handleHoldAndKot(orderType === 'dine_in' && Boolean(tableId))}
              className="min-h-[48px] px-3.5 bg-[var(--wr-espresso)] hover:bg-[var(--wr-espresso-soft)] disabled:opacity-45 text-[var(--wr-background)] rounded-lg text-[13px] font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer shrink-0"
              title="Send KOT and hold table"
            >
              <ChefHat className="w-4 h-4 text-[var(--wr-gold)]" strokeWidth={1.5} />
              <span>KOT{pendingKotCount > 0 ? ` (${pendingKotCount})` : ''}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setIsMobileOrderSheetOpen(false);
              handleConfirmSaveBill(totals.netPayable, true);
            }}
            disabled={items.length === 0 || isSubmitting || autoPrintOnPay}
            className="flex-1 min-h-[48px] bg-[var(--wr-primary)] hover:bg-[var(--wr-primary-hover)] disabled:opacity-45 disabled:cursor-not-allowed text-white rounded-lg text-[14px] font-medium flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <Printer className="w-4 h-4" strokeWidth={1.5} />
            <span>{autoPrintOnPay ? 'Auto-print ON' : 'Print bill'}</span>
            {!autoPrintOnPay && (
              <kbd className="hidden lg:inline-block px-1.5 py-0.5 rounded bg-white/15 text-[10px] font-mono">F9</kbd>
            )}
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className={`flex flex-col h-[calc(100dvh-16px)] md:h-[calc(100dvh-74px-1.5rem)] ${isDenseLaptop ? 'lg:h-[calc(100vh-5.4rem)] lg:gap-3' : 'lg:h-[calc(100vh-6rem)] lg:gap-4'} gap-2 bg-[#F2F2F7] md:bg-[var(--wr-background)] p-0 lg:p-4 rounded-xl lg:rounded-2xl text-[#111827] md:text-[var(--wr-text)] font-normal ${
      isReturnMode ? 'bg-rose-50/70 border border-rose-300' : ''
    }`}>
      {/* Mobile Page 2 Header: Large Title + Search Pill + Segmented Category Pill */}
      <div className="flex md:hidden flex-col gap-2.5 shrink-0">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-[28px] font-bold tracking-tight text-[#111827] leading-tight truncate">
              {orderType === 'dine_in' && tableName
                ? `Table ${tableName}`
                : orderType === 'delivery'
                ? 'Delivery'
                : orderType === 'takeaway'
                ? 'Takeaway'
                : 'New bill'}
            </h2>
            <p className="text-[14px] text-[#6B7280] mt-0.5">
              {orderType === 'dine_in' ? 'Dine-in' : orderType === 'delivery' ? 'Delivery' : 'Takeaway'}, tap a dish to add
            </p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {billingSettings?.enableTableManagement !== false && (
              <button
                type="button"
                onClick={() => onNavigateToTables?.()}
                className="min-h-[40px] px-3 rounded-full bg-white border border-slate-200/80 text-[12px] font-semibold text-[#0066FF] cursor-pointer"
              >
                {orderType === 'dine_in' && !tableName ? 'Pick table' : 'Tables'}
              </button>
            )}
            <button
              type="button"
              onClick={() => setIsQuickPriceOpen(true)}
              className="min-h-[40px] px-3 rounded-full bg-white border border-slate-200/80 text-[12px] font-semibold text-[#111827] flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 text-[#0066FF]" strokeWidth={2} />
              <span>Custom</span>
            </button>
          </div>
        </div>

        {/* Order Type Pills (Dine in / Takeaway / Delivery) + Veg Toggle */}
        <div className="flex items-center gap-2">
          <div className="flex-1 grid grid-cols-3 bg-[#E5E5EA] p-1 rounded-full gap-1">
            {([
              ...(billingSettings?.enableTableManagement !== false
                ? [{ id: 'dine_in' as const, label: 'Dine in' }]
                : []),
              { id: 'takeaway' as const, label: 'Takeaway' },
              { id: 'delivery' as const, label: 'Delivery' }
            ]).map((ot) => (
              <button
                key={ot.id}
                type="button"
                onClick={() => setOrderContext({ orderType: ot.id })}
                className={`min-h-[36px] rounded-full text-[12px] font-medium cursor-pointer transition-all ${
                  orderType === ot.id
                    ? 'bg-white text-[#111827] font-semibold shadow-2xs'
                    : 'text-[#6B7280]'
                }`}
              >
                {ot.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setVegOnly((v) => !v)}
            className={`min-h-[40px] flex items-center gap-1.5 px-3 rounded-full text-[12px] font-semibold border cursor-pointer shrink-0 transition-colors ${
              vegOnly
                ? 'bg-[#15803D] text-white border-[#15803D]'
                : 'bg-white text-[#6B7280] border-slate-200/80'
            }`}
          >
            <span className={`w-2 h-2 rounded-full ${vegOnly ? 'bg-white' : 'bg-[#15803D]'}`} />
            <span>Veg</span>
          </button>
        </div>

        {/* Search Pill */}
        <div className="relative">
          <Search className="w-4 h-4 text-[#6B7280] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" strokeWidth={1.75} />
          <input
            type="text"
            value={tileFilter}
            onChange={(e) => setTileFilter(e.target.value)}
            placeholder="Search or scan barcode"
            className="w-full min-h-[44px] pl-10 pr-10 bg-[#E5E5EA]/85 rounded-full text-[14px] text-[#111827] placeholder:text-[#6B7280] focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#0066FF] transition-colors"
          />
          {tileFilter && (
            <button
              type="button"
              onClick={() => setTileFilter('')}
              className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center absolute right-1 top-1/2 -translate-y-1/2 text-[#6B7280] cursor-pointer"
              aria-label="Clear search"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Segmented Category Pill */}
        <div className="flex items-center bg-[#E5E5EA] p-1 rounded-full overflow-x-auto touch-scroll no-scrollbar gap-1">
          {menuCategories.map((cat) => {
            const isSelected = menuCategory === cat;
            const label = cat === 'ALL'
              ? 'All'
              : cat === 'FAVORITES'
              ? '★ Favourites'
              : cat.toLowerCase().replace(/\b\w/g, (ch) => ch.toUpperCase());
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setMenuCategory(cat)}
                className={`min-h-[38px] px-4 py-1 rounded-full text-[13px] font-medium cursor-pointer shrink-0 transition-all whitespace-nowrap ${
                  isSelected
                    ? 'bg-white text-[#111827] font-semibold shadow-2xs'
                    : 'text-[#6B7280]'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Desktop Top Bar (>= md) */}
      <div className="hidden md:flex flex-col gap-1.5 shrink-0">
        <div className="flex flex-wrap items-center justify-between gap-2 lg:gap-3 bg-[var(--wr-surface)] border border-[var(--wr-border)] rounded-xl px-2.5 py-2 lg:px-4 lg:py-2.5 shadow-[0_1px_2px_rgba(31,27,22,0.04)]">
          {/* Left: Table Selector (only when Dine in is active) */}
          {billingSettings?.enableTableManagement !== false && orderType === 'dine_in' && (
            <button
              type="button"
              onClick={() => onNavigateToTables?.()}
              className="min-h-[40px] flex items-center gap-2 px-2.5 py-1 rounded-lg bg-[var(--wr-background)] hover:bg-[var(--wr-surface-muted)] border border-[var(--wr-border)] transition-colors cursor-pointer"
              title="Switch table"
            >
              <UtensilsCrossed className="w-4 h-4 text-[var(--wr-text-secondary)]" strokeWidth={1.5} />
              <div className="text-left leading-tight">
                <div className="text-[13px] font-medium text-[var(--wr-text)]">
                  {tableName ? `Table ${tableName}` : 'Select table'}
                </div>
                <div className="text-[11px] text-[var(--wr-success)] flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-[var(--wr-success)]" />
                  <span>{guestCount || 4} seats · Active</span>
                </div>
              </div>
            </button>
          )}

          {/* Center: Search Dishes */}
          <div className="relative w-full lg:flex-1 lg:max-w-md lg:min-w-[200px] order-2">
            <Search className="w-4 h-4 text-[var(--wr-text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" strokeWidth={1.5} />
            <input
              ref={barcodeInputRef}
              type="text"
              value={tileFilter}
              onFocus={() => setIsMobileSearchFocused(true)}
              onBlur={() => setTimeout(() => setIsMobileSearchFocused(false), 120)}
              onChange={(e) => setTileFilter(e.target.value)}
              placeholder="Search dishes..."
              className="w-full min-h-[40px] lg:min-h-[44px] pl-9 pr-10 lg:pr-14 bg-[var(--wr-background)] border border-[var(--wr-border)] rounded-lg text-[14px] text-[var(--wr-text)] placeholder:text-[var(--wr-text-muted)] focus:outline-none focus:border-[var(--wr-primary)] focus:bg-[var(--wr-surface)] transition-colors"
            />
            {tileFilter ? (
              <button
                type="button"
                onClick={() => setTileFilter('')}
                className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center absolute right-1 top-1/2 -translate-y-1/2 text-[var(--wr-text-muted)] hover:text-[var(--wr-text)] cursor-pointer"
                aria-label="Clear search"
              >
                <X className="w-4 h-4" strokeWidth={1.5} />
              </button>
            ) : (
              <kbd className="hidden lg:inline-block absolute right-2.5 top-1/2 -translate-y-1/2 px-1.5 py-0.5 rounded bg-[var(--wr-surface)] border border-[var(--wr-border)] text-[10px] font-mono text-[var(--wr-text-muted)]">
                F2
              </kbd>
            )}
          </div>

          {/* Right: Order Type */}
          <div className="flex items-center gap-2 w-full lg:w-auto order-1 lg:order-3">
            <div className="flex-1 lg:flex-initial grid grid-cols-3 lg:inline-flex items-center bg-[var(--wr-background)] p-1 rounded-lg border border-[var(--wr-border)] gap-1">
              {([
                ...(billingSettings?.enableTableManagement !== false
                  ? [{ id: 'dine_in' as const, label: 'Dine in', icon: <UtensilsCrossed className="w-3.5 h-3.5" strokeWidth={1.5} /> }]
                  : []),
                { id: 'takeaway' as const, label: 'Takeaway', icon: <ShoppingBag className="w-3.5 h-3.5" strokeWidth={1.5} /> },
                { id: 'delivery' as const, label: 'Delivery', icon: <Bike className="w-3.5 h-3.5" strokeWidth={1.5} /> }
              ]).map((ot) => (
                <button
                  key={ot.id}
                  type="button"
                  onClick={() => setOrderContext({ orderType: ot.id })}
                  className={`min-h-[38px] lg:min-h-[40px] flex items-center justify-center gap-1.5 px-2.5 lg:px-3 py-1 rounded-md text-[12px] lg:text-[13px] font-medium cursor-pointer transition-colors ${
                    orderType === ot.id
                      ? 'bg-[var(--wr-espresso)] text-[var(--wr-background)]'
                      : 'text-[var(--wr-text-secondary)] hover:text-[var(--wr-text)]'
                  }`}
                >
                  {ot.icon}
                  <span>{ot.label}</span>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Desktop Category Bar */}
        <div className="hidden">
          <div className="flex items-center gap-1.5 overflow-x-auto touch-scroll no-scrollbar flex-1 min-w-0 py-0.5">
            {menuCategories.map((cat) => {
              const isSelected = menuCategory === cat;
              const label = cat === 'ALL'
                ? 'All'
                : cat.toLowerCase().replace(/\b\w/g, (ch) => ch.toUpperCase());
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setMenuCategory(cat)}
                  className={`min-h-[40px] px-3 py-1 rounded-lg text-[13px] font-medium cursor-pointer shrink-0 transition-colors border whitespace-nowrap ${
                    isSelected
                      ? 'bg-[var(--wr-espresso)] text-[var(--wr-background)] border-[var(--wr-espresso)]'
                      : 'bg-[var(--wr-surface)] text-[var(--wr-text-secondary)] border-[var(--wr-border)]'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setIsQuickPriceOpen(true)}
            className="min-h-[40px] flex items-center gap-1 px-2.5 py-1 rounded-lg text-[12px] font-medium border border-[var(--wr-border)] bg-[var(--wr-surface)] text-[var(--wr-text)] cursor-pointer shrink-0"
            title="Add custom item by price"
          >
            <Plus className="w-3.5 h-3.5 text-[var(--wr-primary)]" strokeWidth={1.75} />
            <span>Custom</span>
          </button>

          <button
            type="button"
            onClick={() => setVegOnly((v) => !v)}
            className={`min-h-[40px] flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[12px] font-medium border cursor-pointer shrink-0 transition-colors ${
              vegOnly
                ? 'bg-[var(--wr-success)] text-white border-[var(--wr-success)]'
                : 'bg-[var(--wr-surface)] text-[var(--wr-text-secondary)] border-[var(--wr-border)]'
            }`}
          >
            <span className={`w-2 h-2 rounded-full ${vegOnly ? 'bg-white' : 'bg-[var(--wr-success)]'}`} />
            <span>Veg</span>
          </button>
        </div>
      </div>

      {/* Main 2-Column Workspace: Left (Menu) | Right (Order Check) */}
      <div className="grid grid-cols-12 gap-4 flex-1 min-h-0">
        {/* LEFT (8 cols): Category Filter Bar (Desktop) + Clean Dish Grid */}
        <div className="col-span-12 lg:col-span-8 min-h-0 h-full flex flex-col gap-3">
          {/* Desktop Category Chips + Custom Item + Veg Only Toggle */}
          <div className="hidden lg:flex items-center gap-2 shrink-0">
            <div className="flex items-center gap-1.5 overflow-x-auto touch-scroll no-scrollbar flex-1 min-w-0 py-0.5">
              {menuCategories.map((cat) => {
                const isSelected = menuCategory === cat;
                const label = cat === 'ALL'
                  ? 'All'
                  : cat === 'FAVORITES'
                  ? '★ Favourites'
                  : cat.toLowerCase().replace(/\b\w/g, (ch) => ch.toUpperCase());
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setMenuCategory(cat)}
                    className={`min-h-[44px] px-3.5 py-1.5 rounded-lg text-[13px] font-medium cursor-pointer shrink-0 transition-colors border ${
                      isSelected
                        ? 'bg-[var(--wr-espresso)] text-[var(--wr-background)] border-[var(--wr-espresso)]'
                        : 'bg-[var(--wr-surface)] text-[var(--wr-text-secondary)] border-[var(--wr-border)] hover:bg-[var(--wr-surface-muted)] hover:text-[var(--wr-text)]'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => setIsQuickPriceOpen(true)}
              className="min-h-[44px] flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[13px] font-medium border border-[var(--wr-border)] bg-[var(--wr-surface)] text-[var(--wr-text)] hover:bg-[var(--wr-surface-muted)] cursor-pointer shrink-0 transition-colors"
              title="Add custom item by price"
            >
              <Plus className="w-4 h-4 text-[var(--wr-primary)]" strokeWidth={1.75} />
              <span className="hidden sm:inline">Custom Item</span>
              <span className="sm:hidden">Custom</span>
            </button>

            <button
              type="button"
              onClick={() => setVegOnly((v) => !v)}
              className={`min-h-[44px] flex items-center gap-2 px-3 py-1.5 rounded-lg text-[13px] font-medium border cursor-pointer shrink-0 transition-colors ${
                vegOnly
                  ? 'bg-[var(--wr-success)] text-white border-[var(--wr-success)]'
                  : 'bg-[var(--wr-surface)] text-[var(--wr-text-secondary)] border-[var(--wr-border)] hover:bg-[var(--wr-surface-muted)]'
              }`}
            >
              <span className={`w-2 h-2 rounded-full ${vegOnly ? 'bg-white' : 'bg-[var(--wr-success)]'}`} />
              <span>Veg only</span>
            </button>
          </div>

          {/* Scrollable Dish Grid */}
          <div className="flex-1 overflow-y-auto min-h-0 pr-0.5">
            {filteredMenuTiles.length === 0 ? (
              <div className="h-full bg-[var(--wr-surface)] rounded-xl border border-[var(--wr-border)] flex flex-col items-center justify-center text-center py-16 px-4">
                <UtensilsCrossed className="w-6 h-6 mb-2 text-[var(--wr-text-muted)]" strokeWidth={1.5} />
                <div className="text-[14px] font-medium text-[var(--wr-text)]">No dishes found</div>
                <div className="text-[12px] text-[var(--wr-text-muted)] mt-0.5">
                  {products.length === 0
                    ? 'Your menu is empty. Add dishes in the Menu tab to get started.'
                    : 'Try another category or clear search'}
                </div>
              </div>
            ) : (
              <div className={`grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-2.5 sm:gap-3 ${items.length > 0 ? 'pb-24 lg:pb-2' : 'pb-24 md:pb-2'}`}>
                {filteredMenuTiles.map((prod) => {
                  const existing = items.find((it) => it.productId === prod.id);
                  const isNonVeg = prod.foodType === 'non_veg';
                  const isEgg = prod.foodType === 'egg';
                  const isBev = prod.foodType === 'beverage';
                  const markColor = isNonVeg
                    ? 'border-[var(--wr-danger)] text-[var(--wr-danger)]'
                    : isEgg
                    ? 'border-[#D97706] text-[#D97706]'
                    : isBev
                    ? 'border-[#0284C7] text-[#0284C7]'
                    : 'border-[var(--wr-success)] text-[var(--wr-success)]';
                  const dotBg = isNonVeg
                    ? 'bg-[var(--wr-danger)]'
                    : isEgg
                    ? 'bg-[#D97706]'
                    : isBev
                    ? 'bg-[#0284C7]'
                    : 'bg-[var(--wr-success)]';
                  const dishTitle = prod.name.toLowerCase().replace(/\b\w/g, (ch) => ch.toUpperCase());
                  const catTitle = (prod.category || '').toLowerCase().replace(/\b\w/g, (ch) => ch.toUpperCase());

                  return (
                    <div
                      key={prod.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => handleSelectProduct(prod, undefined, true)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          handleSelectProduct(prod, undefined, true);
                        }
                      }}
                      className={`group text-left bg-white md:bg-[var(--wr-surface)] rounded-2xl md:rounded-xl overflow-hidden transition-colors cursor-pointer flex flex-col justify-between active:scale-[0.98] shadow-[0_1px_2px_rgba(31,27,22,0.03)] ${
                        existing
                          ? 'border-2 border-[#0066FF] md:border md:border-[var(--wr-primary)] md:bg-[#FEF3C7]/35'
                          : 'border border-slate-200/80 md:border-[var(--wr-border)] md:hover:border-[var(--wr-espresso)]/30 md:hover:bg-white'
                      }`}
                    >
                      {prod.imageUrl && (
                        <div className="h-14 sm:h-24 w-full overflow-hidden border-b border-slate-100 md:border-[var(--wr-border)]">
                          <img src={prod.imageUrl} alt={dishTitle} className="w-full h-full object-cover" />
                        </div>
                      )}

                      {/* Mobile Page 2 Dish Tile */}
                      <div className="flex md:hidden flex-col justify-between flex-1 p-3.5 gap-1">
                        <div className="flex items-start justify-between gap-1">
                          <div className="text-[15px] font-semibold text-[#111827] leading-snug line-clamp-2 flex-1">
                            {dishTitle}
                          </div>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              void toggleFavoriteProduct(prod.id);
                            }}
                            className="p-1 -mr-1 -mt-1 rounded-full text-[#9CA3AF] hover:text-[#F59E0B] cursor-pointer shrink-0"
                            aria-label={`Toggle favourite ${dishTitle}`}
                          >
                            <Star className={`w-4 h-4 ${favoriteProductIds.has(prod.id) ? 'fill-[#F59E0B] text-[#F59E0B]' : ''}`} />
                          </button>
                        </div>
                        <div className="text-[14px] text-[#6B7280] tabular-nums">
                          ₹{prod.saleRate.toFixed(0)}
                        </div>
                        {existing && (
                          <div className="flex items-center justify-between gap-1 pt-0.5">
                            <span className="text-[13px] font-semibold text-[#0066FF] tabular-nums">
                              × {existing.qty} added
                            </span>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                if (existing.qty <= 1) removeItem(existing.id);
                                else updateItemQty(existing.id, existing.qty - 1);
                              }}
                              className="w-7 h-7 rounded-full bg-[#EBF3FF] text-[#0066FF] flex items-center justify-center cursor-pointer"
                              aria-label={`Decrease ${dishTitle}`}
                            >
                              <Minus className="w-3.5 h-3.5" strokeWidth={2} />
                            </button>
                          </div>
                        )}
                      </div>

                      {/* Desktop Dish Tile */}
                      <div className="hidden md:flex p-3 flex-col justify-between flex-1 w-full gap-2">
                        <div className="flex items-center justify-between gap-1.5">
                          <div className="flex items-center gap-1 min-w-0">
                            <span
                              className={`w-3 h-3 sm:w-3.5 sm:h-3.5 rounded-[3px] border flex items-center justify-center shrink-0 ${markColor}`}
                              aria-hidden="true"
                            >
                              <span className={`w-1.5 h-1.5 rounded-full ${dotBg}`} />
                            </span>
                            <span className="text-[11px] sm:text-[12px] text-[var(--wr-text-muted)] truncate">{catTitle}</span>
                          </div>
                          {existing ? (
                            <span className="shrink-0 px-1.5 py-0.5 rounded bg-[var(--wr-primary)] text-white text-[11px] font-mono font-medium tabular-nums">
                              ×{existing.qty}
                            </span>
                          ) : null}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              void toggleFavoriteProduct(prod.id);
                            }}
                            className="p-1 -mr-1 -my-1 rounded-full text-[var(--wr-text-muted)] hover:text-[#F59E0B] cursor-pointer shrink-0"
                            aria-label={`Toggle favourite ${dishTitle}`}
                          >
                            <Star className={`w-3.5 h-3.5 ${favoriteProductIds.has(prod.id) ? 'fill-[#F59E0B] text-[#F59E0B]' : ''}`} />
                          </button>
                        </div>

                        <div className="text-[13px] sm:text-[14px] font-medium text-[var(--wr-text)] leading-tight line-clamp-2">
                          {dishTitle}
                        </div>

                        <div className="flex items-center justify-between gap-1 pt-1 sm:pt-2 border-t border-[var(--wr-border)]">
                          <span className="text-[14px] sm:text-[15px] font-semibold text-[var(--wr-text)] tabular-nums">
                            ₹{prod.saleRate.toFixed(0)}
                          </span>

                          {existing ? (
                            <div
                              className="inline-flex items-center border border-[var(--wr-border)] rounded-lg bg-[var(--wr-background)]"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  if (existing.qty <= 1) removeItem(existing.id);
                                  else updateItemQty(existing.id, existing.qty - 1);
                                }}
                                className="w-9 h-9 min-h-[36px] flex items-center justify-center text-[var(--wr-text-secondary)] hover:text-[var(--wr-text)] cursor-pointer"
                                aria-label={`Decrease ${dishTitle}`}
                              >
                                <Minus className="w-3.5 h-3.5" strokeWidth={1.5} />
                              </button>
                              <span className="w-6 text-center text-[13px] font-mono font-medium text-[var(--wr-text)] tabular-nums">
                                {existing.qty}
                              </span>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  updateItemQty(existing.id, existing.qty + 1);
                                }}
                                className="w-9 h-9 min-h-[36px] flex items-center justify-center text-[var(--wr-text-secondary)] hover:text-[var(--wr-text)] cursor-pointer"
                                aria-label={`Increase ${dishTitle}`}
                              >
                                <Plus className="w-3.5 h-3.5" strokeWidth={1.5} />
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleSelectProduct(prod, undefined, true);
                              }}
                              className="min-w-[44px] min-h-[44px] -my-1.5 -mr-1 rounded-lg bg-[var(--wr-surface-muted)] group-hover:bg-[var(--wr-espresso)] text-[var(--wr-text)] group-hover:text-[var(--wr-background)] flex items-center justify-center transition-colors cursor-pointer"
                              aria-label={`Add ${dishTitle}`}
                            >
                              <Plus className="w-4 h-4" strokeWidth={1.5} />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* RIGHT (4 cols on lg+): Order Check & Settlement */}
        <div className="hidden lg:flex col-span-12 lg:col-span-4 min-h-0 h-full bg-[var(--wr-surface)] border border-[var(--wr-border)] rounded-xl overflow-hidden flex-col shadow-[0_1px_2px_rgba(31,27,22,0.04)]">
          {renderOrderPanel(false)}
        </div>
      </div>

      {/* Mobile Page 2 Floating Cart Pill (< md): hidden when cart is empty */}
      {items.length > 0 && !isMobileOrderSheetOpen && (
        <div className="md:hidden fixed bottom-3 left-3 right-3 z-30 bg-white rounded-full pl-5 pr-2 py-2 shadow-[0_8px_28px_rgba(15,23,42,0.14)] border border-slate-200/90 flex items-center justify-between gap-2 safe-area-pb">
          <button
            type="button"
            onClick={() => setIsMobileOrderSheetOpen(true)}
            className="min-h-[44px] flex flex-col justify-center min-w-0 flex-1 text-left cursor-pointer"
          >
            <div className="text-[12px] text-[#6B7280] tabular-nums truncate">
              {items.reduce((s, it) => s + it.qty, 0)} items
              {pendingKotCount > 0 ? ` · ${pendingKotCount} not sent` : ''}
            </div>
            <div className="text-[20px] font-bold text-[#111827] tabular-nums leading-tight">
              {formatCurrency(finalPayableAfterWallet)}
            </div>
          </button>

          {pendingKotCount > 0 && billingSettings?.enableTableManagement !== false ? (
            <button
              type="button"
              onClick={() => void handleHoldAndKot(orderType === 'dine_in' && Boolean(tableId))}
              className="min-h-[46px] px-5 rounded-full bg-[#0066FF] hover:bg-[#0052CC] text-white text-[14px] font-semibold cursor-pointer transition-colors shrink-0"
            >
              Send to kitchen
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setIsMobileOrderSheetOpen(true)}
              className="min-h-[46px] px-5 rounded-full bg-[#0066FF] hover:bg-[#0052CC] text-white text-[14px] font-semibold cursor-pointer transition-colors shrink-0"
            >
              Take payment
            </button>
          )}
        </div>
      )}

      {/* Tablet Checkout BottomSheet (md only, < lg) */}
      <div className="hidden md:block lg:hidden">
        <BottomSheet
          isOpen={isMobileOrderSheetOpen}
          onClose={() => setIsMobileOrderSheetOpen(false)}
          title={`Current order (${items.length})`}
          subtitle={tableName ? `Table ${tableName}` : orderType === 'delivery' ? 'Delivery order' : 'Takeaway order'}
        >
          <div className="flex flex-col max-h-[82vh] -m-4">
            {renderOrderPanel(true)}
          </div>
        </BottomSheet>
      </div>

      {/* Mobile Page 3 Full-Screen Take Payment View (< md) */}
      {isMobileOrderSheetOpen && renderMobileTakePayment()}

      {/* Modals */}
      <ProductPickerModal
        isOpen={isProductPickerOpen}
        onClose={() => setIsProductPickerOpen(false)}
        products={products}
        onSelectProduct={handleSelectProduct}
        onOpenAddProduct={() => {
          setIsProductPickerOpen(false);
          setQuickAddQuery(fastSearch.trim());
        }}
        initialSearch={fastSearch}
      />

      <QuickAddProductModal
        isOpen={quickAddQuery !== null}
        initialQuery={quickAddQuery || ''}
        onClose={() => setQuickAddQuery(null)}
        onToast={onToast}
        onProductCreated={(created) => {
          const res = addItemByProduct(created, 1);
          if (res.added) {
            playBeep();
            resetFastInputs();
            setShowSuggestions(false);
            onToast('success', 'Added to Bill', `"${created.name}" added to active bill.`);
          } else {
            onToast('info', 'Product Saved', res.reason || `"${created.name}" saved.`);
          }
          setTimeout(() => {
            barcodeInputRef.current?.focus();
          }, 50);
        }}
      />

      <AddQuickProductModal
        isOpen={isQuickAddModalOpen}
        onClose={() => setIsQuickAddModalOpen(false)}
        onToast={onToast}
        onAdded={() => {
          setTimeout(() => {
            barcodeInputRef.current?.focus();
          }, 50);
        }}
      />

      <HoldDraftsModal
        isOpen={isHoldDraftsOpen}
        onClose={() => setIsHoldDraftsOpen(false)}
        onToast={onToast}
      />

      <QuickPayModal
        isOpen={isQuickPayOpen}
        onClose={() => setIsQuickPayOpen(false)}
        netPayable={totals.netPayable}
        paymentMode={paymentMode}
        onSelectPaymentMode={setPaymentMode}
        onConfirmPayment={handleConfirmSaveBill}
        isSubmitting={isSubmitting}
        items={items}
        totals={totals}
        customerName={customerName}
        customerMobile={customerMobile}
        shopUpiId={shopProfile.upiId}
        shopName={shopProfile.shopName}
        invoiceType={invoiceType}
        notes={notes}
        onNotesChange={setNotes}
      />

      <NewBillRemarkModal
        isOpen={isNewBillModalOpen}
        onClose={() => setIsNewBillModalOpen(false)}
        initialRemark={notes}
        onConfirm={handleConfirmNewBillRemark}
      />

      <AddCustomerModal
        isOpen={isAddCustomerModalOpen}
        onClose={() => setIsAddCustomerModalOpen(false)}
        initialName={customerName}
        onCustomerCreated={(cust) => {
          handleSelectCustomer(cust);
          onToast('success', `Client "${cust.name}" Saved!`, 'Added to client directory and selected.');
        }}
      />

      <QuickPriceModal
        isOpen={isQuickPriceOpen}
        onClose={() => setIsQuickPriceOpen(false)}
        onToast={onToast}
      />

      {/* Compact Bottom Status & Shortcut Bar (Matches Reference) */}
      <div className="hidden md:flex items-center justify-between px-1 pt-0.5 text-[11px] text-[#64748B] shrink-0">
        <div className={`flex items-center gap-1.5 font-medium ${isReturnMode ? 'text-[#B91C1C] font-semibold' : ''}`}>
          <Info className={`w-3.5 h-3.5 ${isReturnMode ? 'text-[#DC2626]' : 'text-[#2161E8]'}`} />
          <span>
            {isSubmitting
              ? 'Saving bill...'
              : isReturnMode
              ? 'Return Mode Active — Items added will restore stock & issue refund...'
              : items.length > 0
              ? `${items.length} item(s) in active bill — Ready to settle...`
              : 'Ready for Billing...'}
          </span>
        </div>
        <div className="flex items-center gap-3">
          <div
            className="flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-[#F1F5F9] border border-[#D8E1EC] text-[#0F172A] text-[11px] font-bold"
            title={`Active User: ${currentUser?.name || currentUser?.email || 'Admin'} (${currentUser?.role || 'admin'})`}
          >
            <User className="w-3 h-3 text-[#2161E8]" />
            <span className="truncate max-w-[140px]">{currentUser?.name || currentUser?.email || 'Admin'}</span>
          </div>
          <button
            type="button"
            onClick={() => setIsShortcutsDrawerOpen(true)}
            className="flex items-center gap-1.5 text-[#64748B] hover:text-[#2161E8] transition-colors cursor-pointer font-medium"
            title="Click to open all POS Hotkeys & Actions"
          >
            <Keyboard className="w-3.5 h-3.5" />
            <span>F7: Save | F9: Print | F4: Search</span>
          </button>
        </div>
      </div>

      {/* Slide-Over Drawer for POS Shortcuts & Actions */}
      {isShortcutsDrawerOpen && (
        <div className="fixed inset-0 z-50 flex justify-end">
          {/* Backdrop */}
          <div 
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-[1px] transition-opacity"
            onClick={() => setIsShortcutsDrawerOpen(false)}
          />

          {/* Drawer Content */}
          <div className="relative w-80 sm:w-96 bg-white h-full shadow-2xl flex flex-col z-10 border-l border-[#D8E1EC] animate-in slide-in-from-right duration-200">
            {/* Header */}
            <div className="flex items-center justify-between px-4 py-3.5 border-b border-[#E2E8F0] bg-[#F8FAFC]">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-blue-100 text-blue-600 flex items-center justify-center">
                  <Keyboard className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-xs font-black text-[#0F172A] uppercase tracking-wide">POS Hotkeys & Actions</h3>
                  <p className="text-[10px] text-[#64748B]">Click or press physical keyboard key</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsShortcutsDrawerOpen(false)}
                className="w-7 h-7 rounded-lg hover:bg-slate-200 text-slate-500 hover:text-slate-700 flex items-center justify-center transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Connection & Catalog Status Banner */}
            <div className="px-4 py-2.5 bg-[#F1F5F9] border-b border-[#E2E8F0] flex items-center justify-between text-[11px] font-mono">
              <div className="flex items-center gap-2">
                {isOnline && isSupabaseConnected ? (
                  <span className="flex items-center gap-1.5 text-[#15803D] font-bold">
                    <span className="w-2 h-2 rounded-full bg-[#15803D] animate-pulse"></span>
                    <Wifi className="w-3.5 h-3.5" /> Supabase Online
                  </span>
                ) : isOnline ? (
                  <span className="flex items-center gap-1.5 text-[#B45309] font-bold">
                    <span className="w-2 h-2 rounded-full bg-[#B45309]"></span>
                    <Wifi className="w-3.5 h-3.5" /> Local Cache
                  </span>
                ) : (
                  <span className="flex items-center gap-1.5 text-[#B91C1C] font-bold">
                    <span className="w-2 h-2 rounded-full bg-[#B91C1C]"></span>
                    <WifiOff className="w-3.5 h-3.5" /> Offline
                  </span>
                )}
              </div>
              <span className="text-[#2563EB] font-bold">{products.length} Items</span>
            </div>

            {/* Hotkeys Action List */}
            <div className="flex-1 overflow-y-auto p-4 space-y-2">
              <div
                onClick={() => {
                  handleOpenNewBill();
                  setIsShortcutsDrawerOpen(false);
                }}
                className="p-2.5 bg-[#F8FAFC] hover:bg-blue-50/70 border border-[#E2E8F0] hover:border-blue-300 rounded-xl flex items-center justify-between cursor-pointer transition-all group"
              >
                <div className="flex items-center gap-2.5">
                  <span className="px-2 py-0.5 rounded bg-blue-600 text-white font-mono font-bold text-xs shadow-xs">F2</span>
                  <span className="text-xs font-bold text-[#172B4D] group-hover:text-blue-700">New Bill</span>
                </div>
                <span className="text-[10px] text-slate-400">Fresh cart</span>
              </div>

              <div
                onClick={() => {
                  setIsAddCustomerModalOpen(true);
                  setIsShortcutsDrawerOpen(false);
                }}
                className="p-2.5 bg-[#F8FAFC] hover:bg-slate-100 border border-[#E2E8F0] hover:border-slate-300 rounded-xl flex items-center justify-between cursor-pointer transition-all group"
              >
                <div className="flex items-center gap-2.5">
                  <span className="px-2 py-0.5 rounded bg-slate-700 text-white font-mono font-bold text-xs shadow-xs">F3</span>
                  <span className="text-xs font-bold text-[#172B4D] group-hover:text-slate-900">+ Add Client</span>
                </div>
                <span className="text-[10px] text-slate-400">Customer info</span>
              </div>

              <div
                onClick={() => {
                  setIsProductPickerOpen(true);
                  setIsShortcutsDrawerOpen(false);
                }}
                className="p-2.5 bg-[#F8FAFC] hover:bg-slate-100 border border-[#E2E8F0] hover:border-slate-300 rounded-xl flex items-center justify-between cursor-pointer transition-all group"
              >
                <div className="flex items-center gap-2.5">
                  <span className="px-2 py-0.5 rounded bg-slate-700 text-white font-mono font-bold text-xs shadow-xs">F4</span>
                  <span className="text-xs font-bold text-[#172B4D] group-hover:text-slate-900">Search Catalog</span>
                </div>
                <span className="text-[10px] text-slate-400">Browse items</span>
              </div>

              <div
                onClick={() => {
                  setInvoiceType(invoiceType === 'gst' ? 'simple' : 'gst');
                }}
                className="p-2.5 bg-[#F8FAFC] hover:bg-emerald-50/70 border border-[#E2E8F0] hover:border-emerald-300 rounded-xl flex items-center justify-between cursor-pointer transition-all group"
              >
                <div className="flex items-center gap-2.5">
                  <span className={`px-2 py-0.5 rounded font-mono font-bold text-xs shadow-xs ${isGstEnabled ? 'bg-emerald-600 text-white' : 'bg-slate-600 text-white'}`}>F6</span>
                  <span className="text-xs font-bold text-[#172B4D] group-hover:text-emerald-700">GST Mode</span>
                </div>
                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${isGstEnabled ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'}`}>
                  {isGstEnabled ? 'ON' : 'OFF'}
                </span>
              </div>

              <div
                onClick={() => {
                  handleOnlySaveBill();
                  setIsShortcutsDrawerOpen(false);
                }}
                className="p-2.5 bg-[#F8FAFC] hover:bg-emerald-50/70 border border-[#E2E8F0] hover:border-emerald-300 rounded-xl flex items-center justify-between cursor-pointer transition-all group"
              >
                <div className="flex items-center gap-2.5">
                  <span className="px-2 py-0.5 rounded bg-emerald-600 text-white font-mono font-bold text-xs shadow-xs">F7</span>
                  <span className="text-xs font-bold text-[#172B4D] group-hover:text-emerald-700">Only Save</span>
                </div>
                <span className="text-[10px] text-slate-400">Save without print</span>
              </div>

              <div
                onClick={() => {
                  setIsQuickPayOpen(true);
                  setIsShortcutsDrawerOpen(false);
                }}
                className="p-2.5 bg-[#F8FAFC] hover:bg-emerald-50/70 border border-[#E2E8F0] hover:border-emerald-300 rounded-xl flex items-center justify-between cursor-pointer transition-all group"
              >
                <div className="flex items-center gap-2.5">
                  <span className="px-2 py-0.5 rounded bg-emerald-600 text-white font-mono font-bold text-xs shadow-xs">F8</span>
                  <span className="text-xs font-bold text-[#172B4D] group-hover:text-emerald-700">Quick Settle</span>
                </div>
                <span className="text-[10px] text-slate-400">Cash / UPI</span>
              </div>

              <div
                onClick={() => {
                  handleConfirmSaveBill(totals.netPayable, true);
                  setIsShortcutsDrawerOpen(false);
                }}
                className="p-2.5 bg-[#F8FAFC] hover:bg-amber-50/70 border border-[#E2E8F0] hover:border-amber-300 rounded-xl flex items-center justify-between cursor-pointer transition-all group"
              >
                <div className="flex items-center gap-2.5">
                  <span className="px-2 py-0.5 rounded bg-amber-500 text-white font-mono font-bold text-xs shadow-xs">F9</span>
                  <span className="text-xs font-bold text-[#172B4D] group-hover:text-amber-700">Print Bill</span>
                </div>
                <span className="text-[10px] text-amber-700 font-semibold">{paperFormatLabel}</span>
              </div>

              <div
                onClick={() => {
                  setIsHoldDraftsOpen(true);
                  setIsShortcutsDrawerOpen(false);
                }}
                className="p-2.5 bg-[#F8FAFC] hover:bg-rose-50/70 border border-[#E2E8F0] hover:border-rose-300 rounded-xl flex items-center justify-between cursor-pointer transition-all group"
              >
                <div className="flex items-center gap-2.5">
                  <span className="px-2 py-0.5 rounded bg-rose-600 text-white font-mono font-bold text-xs shadow-xs">F10</span>
                  <span className="text-xs font-bold text-[#172B4D] group-hover:text-rose-700">Hold Draft</span>
                </div>
                <span className="text-[10px] text-slate-400">Park bill</span>
              </div>

              <div
                onClick={() => {
                  clearBill();
      setParcelOption('none');
                  setIsShortcutsDrawerOpen(false);
                }}
                className="p-2.5 bg-[#F8FAFC] hover:bg-rose-50/70 border border-[#E2E8F0] hover:border-rose-300 rounded-xl flex items-center justify-between cursor-pointer transition-all group"
              >
                <div className="flex items-center gap-2.5">
                  <span className="px-2 py-0.5 rounded bg-rose-600 text-white font-mono font-bold text-xs shadow-xs">F11</span>
                  <span className="text-xs font-bold text-[#172B4D] group-hover:text-rose-700">Clear Bill</span>
                </div>
                <span className="text-[10px] text-slate-400">Empty cart</span>
              </div>
            </div>

            {/* Drawer Footer */}
            <div className="p-3 bg-[#F8FAFC] border-t border-[#E2E8F0] space-y-2">
              <div className="text-[10px] text-[#64748B] text-center leading-relaxed">
                💡 <span className="font-semibold text-[#172B4D]">Pro-Tip:</span> Pressing F2–F11 directly on your physical keyboard works anytime without opening this panel.
              </div>
              {typeof window !== 'undefined' && !window.electronAPI?.isElectron && (
                <a
                  href={WINDOWS_EXE_URL}
                  className="w-full py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
                >
                  <Download className="w-3.5 h-3.5 text-emerald-700" />
                  <span>Windows App (.exe) for 0-Click Print</span>
                </a>
              )}
            </div>
          </div>
        </div>
      )}
      {/* Batch Picker Modal when product has multiple MRP batches */}
      <BatchPickerModal
        product={pendingBatchPick?.product || null}
        batches={pendingBatchPick?.batches || []}
        onClose={() => {
          setPendingBatchPick(null);
          setTimeout(() => barcodeInputRef.current?.focus(), 50);
        }}
        onSelect={(batch) => {
          if (!pendingBatchPick) return;
          const { product, serial, askQuantity } = pendingBatchPick;
          setPendingBatchPick(null);
          proceedWithProductAndBatch(product, serial, askQuantity, batch);
        }}
      />

      {/* Chillar / Loose Kg Weight Picker Modal */}
      {pendingKgProduct && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[1px] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-[#DFE6F1] w-full max-w-md overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="px-5 py-3.5 bg-[#10213F] text-white flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold">{pendingKgProduct.product.name}</h3>
                <p className="text-[11px] text-blue-200 font-mono mt-0.5">
                  Rate: ₹{pendingKgProduct.product.saleRate.toFixed(2)} / {pendingKgProduct.product.unit} · Stock: {pendingKgProduct.product.stockQty} {pendingKgProduct.product.unit}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPendingKgProduct(null)}
                className="p-1 rounded-lg hover:bg-white/15 text-white/80 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                confirmKgProductAdd(parseFloat(kgInput) || 0);
              }}
              className="p-5 space-y-4"
            >
              <div>
                <label className="block text-xs font-bold text-[#172B4D] mb-1.5">
                  Enter Quantity ({pendingKgProduct.product.unit})
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    autoFocus
                    min={0.01}
                    step="0.01"
                    value={kgInput}
                    onFocus={(e) => e.target.select()}
                    onChange={(e) => setKgInput(e.target.value)}
                    className="flex-1 h-11 px-3 bg-white border-2 border-[#2161E8] rounded-xl text-lg font-black font-mono text-[#15294D] focus:outline-none"
                    placeholder={`e.g. 12 or 0.5`}
                  />
                  <div className="px-3 h-11 rounded-xl bg-[#F8FAFC] border border-[#DFE6F1] flex items-center font-mono font-bold text-sm text-[#15803D]">
                    ₹{((parseFloat(kgInput) || 0) * pendingKgProduct.product.saleRate).toFixed(2)}
                  </div>
                </div>
              </div>

              <div>
                <div className="text-[11px] font-bold text-[#64748B] uppercase tracking-wider mb-2">
                  Quick Select ({pendingKgProduct.product.unit})
                </div>
                <div className="grid grid-cols-5 gap-2">
                  {[0.25, 0.5, 1, 2, 5, 10, 12, 15, 25, 30].map((w) => (
                    <button
                      key={w}
                      type="button"
                      onClick={() => confirmKgProductAdd(w)}
                      className="py-2 rounded-lg bg-[#F0F6FF] hover:bg-[#2161E8] text-[#15294D] hover:text-white border border-[#DBEAFE] text-xs font-extrabold font-mono transition-colors cursor-pointer"
                    >
                      {w} {pendingKgProduct.product.unit}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#E2E8F0]">
                <button
                  type="button"
                  onClick={() => setPendingKgProduct(null)}
                  className="px-4 py-2 rounded-xl border border-[#DFE6F1] text-xs font-bold text-[#64748B] hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-[#2161E8] hover:bg-[#174FC5] text-white text-xs font-extrabold cursor-pointer"
                >
                  Add to Bill
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
