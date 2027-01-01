import React, { useState, useEffect, useRef, useMemo, Component, Suspense, lazy } from 'react';
import { 
  ShoppingBag, ShoppingCart, Package, Boxes, Users, Receipt, Settings, Store, 
  Headphones, LogOut, FileSpreadsheet, Download, Smartphone, Monitor,
  ShieldCheck, X, Calculator, LayoutGrid, ChevronDown, Maximize2, Minimize2,
  Sparkles, Lock, Wrench, Tag, BarChart3, Bell, UtensilsCrossed, ChefHat, Wifi, WifiOff, RefreshCw, Plus
} from 'lucide-react';
import { BillingSection } from './components/billing/BillingSection';
import { ToastContainer, ToastMessage } from './components/common/Toast';
import { PinUnlockModal } from './components/common/PinUnlockModal';
import { usePwaInstall } from './utils/usePwaInstall';
import {
  useAuthStore,
  getDeviceActiveUser,
  setDeviceActiveUser,
  touchDeviceActiveUserHeartbeat,
} from './store/useAuthStore';
import { ROLE_PERMISSION_PRESETS } from './store/useStaffStore';
import { useKeyboardShortcuts } from './utils/keyboard';
import { useProductStore, isDemoStationeryProduct } from './store/useProductStore';
import { useBatchStore } from './store/useBatchStore';
import { useCustomerStore } from './store/useCustomerStore';
import { useSalesStore } from './store/useSalesStore';
import { useBillingStore } from './store/useBillingStore';
import { useTableStore } from './store/useTableStore';
import { useKotStore } from './store/useKotStore';
import { useSettingsStore } from './store/useSettingsStore';
import { useChatbotStore } from './store/useChatbotStore';
import {
  initializeRealtimeLiveSync,
  updateRealtimePresence,
  useRealtimeStore,
  switchToOnlineMode,
  switchToOfflineMode
} from './lib/realtimeSync';
import { getSupabaseClient } from './lib/supabase';
import { startLanSyncLoop } from './lib/lanSync';
import { db } from './lib/db';

import { LoginPage } from './components/auth/LoginPage';

// Code-split heavy views to guarantee instant 0ms first-contentful-paint
const TablesSection = lazy(() => import('./components/tables/TablesSection').then(m => ({ default: m.TablesSection })));
const KitchenDisplaySection = lazy(() => import('./components/kitchen/KitchenDisplaySection').then(m => ({ default: m.KitchenDisplaySection })));
const ProductsSection = lazy(() => import('./components/products/ProductsSection').then(m => ({ default: m.ProductsSection })));
const InventorySection = lazy(() => import('./components/inventory/InventorySection').then(m => ({ default: m.InventorySection })));
const CustomersSection = lazy(() => import('./components/customers/CustomersSection').then(m => ({ default: m.CustomersSection })));
const SalesSection = lazy(() => import('./components/sales/SalesSection').then(m => ({ default: m.SalesSection })));
const PhoneOrdersSection = lazy(() => import('./components/sales/PhoneOrdersSection').then(m => ({ default: m.PhoneOrdersSection })));
const PromotionsSection = lazy(() => import('./components/promotions/PromotionsSection').then(m => ({ default: m.PromotionsSection })));
const SettingsSection = lazy(() => import('./components/settings/SettingsSection').then(m => ({ default: m.SettingsSection })));
const OwnerDashboardModal = lazy(() => import('./components/common/OwnerDashboardModal').then(m => ({ default: m.OwnerDashboardModal })));
const CustomerQrMenuPage = lazy(() => import('./components/tables/CustomerQrMenuPage').then(m => ({ default: m.CustomerQrMenuPage })));

class WorkspaceErrorBoundary extends Component<
  { children: React.ReactNode; onReset: () => void },
  { hasError: boolean; errorMsg: string }
> {
  constructor(props: { children: React.ReactNode; onReset: () => void }) {
    super(props);
    this.state = { hasError: false, errorMsg: '' };
  }
  static getDerivedStateFromError(error: Error) {
    return { hasError: true, errorMsg: error?.message || 'Unexpected rendering error' };
  }
  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('[WorkspaceErrorBoundary]', error, info);
    const msg = error?.message || '';
    if (
      typeof window !== 'undefined' &&
      (msg.includes('dynamically imported module') || msg.includes('ChunkLoadError') || msg.includes('Loading chunk'))
    ) {
      try {
        const lastReload = Number(sessionStorage.getItem('webrajya_chunk_reloaded') || '0');
        if (Date.now() - lastReload > 15_000) {
          sessionStorage.setItem('webrajya_chunk_reloaded', String(Date.now()));
          window.location.reload();
        }
      } catch {}
    }
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="max-w-md mx-auto mt-12 p-6 bg-white border border-rose-200 rounded-2xl text-center shadow-sm space-y-3">
          <h3 className="text-base font-black text-rose-900">Something went wrong in this tab</h3>
          <p className="text-xs text-slate-600">{this.state.errorMsg}</p>
          <button
            type="button"
            onClick={() => {
              this.setState({ hasError: false, errorMsg: '' });
              this.props.onReset();
            }}
            className="px-4 py-2 rounded-lg text-xs font-extrabold text-white bg-[#2563EB] hover:bg-[#1D4ED8] cursor-pointer"
          >
            Back to Billing
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
const SupportModal = lazy(() => import('./components/common/SupportModal').then(m => ({ default: m.SupportModal })));
const ShareReportsModal = lazy(() => import('./components/caReports/ShareReportsModal').then(m => ({ default: m.ShareReportsModal })));
const PwaInstallModal = lazy(() => import('./components/common/PwaInstallModal').then(m => ({ default: m.PwaInstallModal })));
const DailyCashRegisterModal = lazy(() => import('./components/cashRegister/DailyCashRegisterModal').then(m => ({ default: m.DailyCashRegisterModal })));
const AICopilotModal = lazy(() => import('./components/common/AICopilotModal').then(m => ({ default: m.AICopilotModal })));
const MultiDeviceSyncModal = lazy(() => import('./components/common/MultiDeviceSyncModal').then(m => ({ default: m.MultiDeviceSyncModal })));
const EssentialReportsModal = lazy(() => import('./components/common/EssentialReportsModal').then(m => ({ default: m.EssentialReportsModal })));
const InventoryChangeLogModal = lazy(() => import('./components/inventory/InventoryChangeLogModal').then(m => ({ default: m.InventoryChangeLogModal })));
const NotificationBoxModal = lazy(() => import('./components/common/NotificationBoxModal').then(m => ({ default: m.NotificationBoxModal })));
import { APP_NOTIFICATIONS, LATEST_NOTIFICATION_ID } from './data/notifications';

export type MainSection = 'tables' | 'billing' | 'kitchen' | 'products' | 'inventory' | 'customers' | 'sales' | 'phone_orders' | 'promotions' | 'settings';

const VALID_SECTIONS: MainSection[] = ['tables', 'billing', 'kitchen', 'products', 'sales', 'phone_orders', 'settings'];

function getInitialSection(): MainSection {
  // Always open on the Invoicing counter as the primary main home page
  if (typeof window !== 'undefined') {
    if (window.location.hash && window.location.hash !== '#billing') {
      try {
        window.history.replaceState(null, '', window.location.pathname + '#billing');
      } catch (_) {}
    }
  }
  return 'billing';
}

export function App() {
  const { isAuthenticated, user } = useAuthStore();
  const syncMode = useRealtimeStore((s) => s.syncMode);
  const isSwitchingMode = useRealtimeStore((s) => s.isSwitchingMode);
  const pendingOfflineCount = useRealtimeStore((s) => s.pendingOfflineCount);
  const [isMobileMoreOpen, setIsMobileMoreOpen] = useState(false);
  const [isMobileKeyboardOpen, setIsMobileKeyboardOpen] = useState(false);
  const [isInventoryChangeLogOpen, setIsInventoryChangeLogOpen] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const checkKeyboard = () => {
      const vv = window.visualViewport;
      const viewportShrank = vv ? window.innerHeight - vv.height > 140 : false;
      setIsMobileKeyboardOpen(window.innerWidth < 768 && viewportShrank);
    };
    window.visualViewport?.addEventListener('resize', checkKeyboard);
    return () => {
      window.visualViewport?.removeEventListener('resize', checkKeyboard);
    };
  }, []);
  const [isNotificationBoxOpen, setIsNotificationBoxOpen] = useState(false);
  const [lastSeenNotifId, setLastSeenNotifId] = useState<string>(() => {
    try {
      return localStorage.getItem('webrajya_last_seen_notif_id') || '';
    } catch {
      return '';
    }
  });

  const unreadNotifCount = useMemo(() => {
    if (!lastSeenNotifId) return APP_NOTIFICATIONS.length;
    const idx = APP_NOTIFICATIONS.findIndex((n) => n.id === lastSeenNotifId);
    return idx === -1 ? APP_NOTIFICATIONS.length : idx;
  }, [lastSeenNotifId]);

  const markAllNotificationsRead = () => {
    setLastSeenNotifId(LATEST_NOTIFICATION_ID);
    try {
      localStorage.setItem('webrajya_last_seen_notif_id', LATEST_NOTIFICATION_ID);
    } catch {}
  };

  useEffect(() => {
    if (!isAuthenticated || !user) {
      return;
    }
    if (!getDeviceActiveUser()) {
      const remember = localStorage.getItem('webrajya_remember_device') !== 'false';
      setDeviceActiveUser(user, remember);
    }
    touchDeviceActiveUserHeartbeat();
    const hb = setInterval(() => {
      touchDeviceActiveUserHeartbeat();
    }, 30000);
    const onStorage = (e: StorageEvent) => {
      if (e.key === 'webrajya_device_active_user' && !e.newValue) {
        useAuthStore.getState().logout();
      }
    };
    window.addEventListener('storage', onStorage);
    return () => {
      clearInterval(hb);
      window.removeEventListener('storage', onStorage);
    };
  }, [isAuthenticated, user]);
  const loadProducts = useProductStore((state) => state.loadProducts);
  const loadCustomers = useCustomerStore((state) => state.loadCustomers);
  const loadInvoices = useSalesStore((state) => state.loadInvoices);
  const cartItemsCount = useBillingStore((state) => state.items.length);
  const kots = useKotStore((state) => state.kots);
  const activeKotCount = useMemo(
    () => kots.filter((k) => k.status === 'sent' || k.status === 'preparing').length,
    [kots]
  );
  const tables = useTableStore((state) => state.tables);
  const occupiedTablesCount = useMemo(
    () => tables.filter((t) => t.status === 'occupied' || t.status === 'billed').length,
    [tables]
  );
  const products = useProductStore((state) => state.products);
  const lowStockCount = useMemo(
    () => products.filter(p => p.isActive !== false && p.stockQty <= p.minStockLevel && p.stockQty >= 0).length,
    [products]
  );

  // Preload lazy workspace tab chunks during idle time after login for instant tab switching
  useEffect(() => {
    if (!isAuthenticated) return;
    const stopLanSync = startLanSyncLoop(6000);
    const preloadTabs = () => {
      void import('./components/products/ProductsSection');
      void import('./components/inventory/InventorySection');
      void import('./components/customers/CustomersSection');
      void import('./components/sales/SalesSection');
      void import('./components/settings/SettingsSection');
    };
    const w = window as any;
    if (typeof w.requestIdleCallback === 'function') {
      const id = w.requestIdleCallback(preloadTabs, { timeout: 2000 });
      return () => {
        stopLanSync();
        w.cancelIdleCallback?.(id);
      };
    }
    const t = setTimeout(preloadTabs, 1200);
    return () => {
      stopLanSync();
      clearTimeout(t);
    };
  }, [isAuthenticated]);
  const toggleChatbot = useChatbotStore((state) => state.toggleOpen);
  const { status: realtimeStatus, connectedDevices, latencyMs } = useRealtimeStore();

  // Invoicing is the main default page whenever opening the app
  const [activeSection, setActiveSection] = useState<MainSection>(getInitialSection);
  const activeSectionRef = useRef<MainSection>(activeSection);
  activeSectionRef.current = activeSection;

  const { shopProfile, billingSettings, loadSettings } = useSettingsStore();
  const isPinLockActive = Boolean(billingSettings?.pinLockEnabled && billingSettings?.adminPinHash);
  const PROTECTED_SECTIONS: MainSection[] = ['products', 'settings'];
  const [unlockedSection, setUnlockedSection] = useState<MainSection | null>(null);
  const [pendingProtectedAction, setPendingProtectedAction] = useState<{
    section: MainSection;
    afterUnlock?: () => void;
  } | null>(null);

  const navigateToSection = (target: MainSection, afterUnlock?: () => void) => {
    if (PROTECTED_SECTIONS.includes(target) && isPinLockActive) {
      if (activeSection === target && unlockedSection === target) {
        afterUnlock?.();
        return;
      }
      setPendingProtectedAction({ section: target, afterUnlock });
      return;
    }
    setUnlockedSection(null);
    setActiveSection(target);
    afterUnlock?.();
  };

  const navigateToSectionRef = useRef(navigateToSection);
  navigateToSectionRef.current = navigateToSection;

  useEffect(() => {
    if (window.location.hash !== `#${activeSection}`) {
      window.location.hash = activeSection;
    }
  }, [activeSection]);

  useEffect(() => {
    const handleHashChange = () => {
      const hash = window.location.hash.replace('#', '') as MainSection;
      if (hash === activeSectionRef.current) return;
      if (VALID_SECTIONS.includes(hash)) {
        navigateToSectionRef.current(hash);
      }
    };
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  useEffect(() => {
    if (!PROTECTED_SECTIONS.includes(activeSection) && unlockedSection !== null) {
      setUnlockedSection(null);
    }
  }, [activeSection, unlockedSection]);

  const [isCashRegisterOpen, setIsCashRegisterOpen] = useState(false);
  const [isEssentialReportsOpen, setIsEssentialReportsOpen] = useState(false);
  const [isSyncModalOpen, setIsSyncModalOpen] = useState(false);

  // Fullscreen state with bi-directional event synchronization
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    const handleFullscreenChange = () => {
      const isDocFullscreen = !!(
        document.fullscreenElement ||
        (document as any).webkitFullscreenElement ||
        (document as any).mozFullScreenElement ||
        (document as any).msFullscreenElement
      );
      setIsFullscreen(isDocFullscreen);
    };

    document.addEventListener('fullscreenchange', handleFullscreenChange);
    document.addEventListener('webkitfullscreenchange', handleFullscreenChange);
    return () => {
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
      document.removeEventListener('webkitfullscreenchange', handleFullscreenChange);
    };
  }, []);

  const toggleFullscreen = async () => {
    try {
      if (!isFullscreen) {
        const docEl = document.documentElement as any;
        if (docEl.requestFullscreen) {
          await docEl.requestFullscreen();
        } else if (docEl.webkitRequestFullscreen) {
          await docEl.webkitRequestFullscreen();
        } else if (docEl.msRequestFullscreen) {
          await docEl.msRequestFullscreen();
        }
      } else {
        if (document.exitFullscreen) {
          await document.exitFullscreen();
        } else if ((document as any).webkitExitFullscreen) {
          await (document as any).webkitExitFullscreen();
        } else if ((document as any).msExitFullscreen) {
          await (document as any).msExitFullscreen();
        }
      }
    } catch (err) {
      console.warn('Fullscreen toggle failed or blocked by browser permissions:', err);
    }
  };

  const isSyncingRef = useRef(false);

  useEffect(() => {
    let cancelled = false;

    const initializeAppData = async () => {
      if (cancelled) return;

      // One-time wipe of any previously seeded demo data
      try {
        if (!localStorage.getItem('webrajya_clean_slate_v2')) {
          await Promise.allSettled([
            db.products.clear(),
            db.invoices.clear(),
            db.drafts.clear(),
            db.kots.clear(),
            db.diningTables.clear(),
            db.stockMovements.clear(),
            db.customers.clear(),
            db.suppliers.clear(),
            db.purchaseInvoices.clear(),
            db.promotions.clear(),
            db.shopExpenses.clear(),
            db.keyValueSettings.delete('activeBillingCart'),
            db.keyValueSettings.delete('runningTableCarts'),
            db.keyValueSettings.delete('shopProfile')
          ]);
          useBillingStore.getState().clearBill();
          localStorage.setItem('webrajya_clean_slate_v2', '1');
        }
      } catch {}

      if (cancelled) return;

      // Initial data load from local IndexedDB (100% offline single-system mode)
      loadProducts(true);
      useBatchStore.getState().loadBatches(true);
      loadCustomers(true);
      loadInvoices(true);
      loadSettings();
      void useTableStore.getState().loadTables();
      void useKotStore.getState().loadKots();
    };

    initializeAppData();

    return () => {
      cancelled = true;
    };
  }, [loadProducts, loadCustomers, loadInvoices, loadSettings]);

  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [isAddProductOpenFromApp, setIsAddProductOpenFromApp] = useState(false);
  const [isSupportOpen, setIsSupportOpen] = useState(false);
  const [isShareReportsOpen, setIsShareReportsOpen] = useState(false);
  const [isOwnerDashboardOpen, setIsOwnerDashboardOpen] = useState(false);

  const { 
    hasNativePrompt, isInstalled, isStandalone, isIos, promptInstall 
  } = usePwaInstall();
  const [isInstallModalOpen, setIsInstallModalOpen] = useState(false);
  const [installModalTab, setInstallModalTab] = useState<'windows' | 'pwa'>('windows');
  const isInsideElectron = typeof window !== 'undefined' && !!window.electronAPI?.isElectron;

  const [isToolsMenuOpen, setIsToolsMenuOpen] = useState(false);
  const toolsMenuRef = useRef<HTMLDivElement>(null);

  // Close dropdown on outside click or Escape key
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (toolsMenuRef.current && !toolsMenuRef.current.contains(event.target as Node)) {
        setIsToolsMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsToolsMenuOpen(false);
      }
    };
    if (isToolsMenuOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('keydown', handleKeyDown);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isToolsMenuOpen]);

  const [showBackupAlert, setShowBackupAlert] = useState<boolean>(false);

  const addToast = (type: 'success' | 'error' | 'info' | 'warning', title: string, description?: string, force = false) => {
    if (!force && type !== 'error' && type !== 'warning') return;
    const id = 'toast_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6);
    setToasts((prev) => {
      // Avoid stacking duplicate toast messages
      const isDuplicate = prev.some(t => t.title === title && t.description === description);
      if (isDuplicate) return prev;
      // Keep maximum 3 visible toasts on screen
      const trimmed = prev.length >= 3 ? prev.slice(-2) : prev;
      return [...trimmed, { id, type, title, description }];
    });
  };

  const dismissToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  // Global Keyboard Navigation Shortcuts
  useKeyboardShortcuts({
    onF2_NewBill: () => {
      setActiveSection('billing');
    },
    onF4_SearchProduct: () => {
      setActiveSection('billing');
    },
    onF8_QuickPay: () => {
      if (activeSection !== 'billing') setActiveSection('billing');
    },
    onF9_SaveAndPrint: () => {
      if (activeSection !== 'billing') setActiveSection('billing');
    },
    onF10_HoldDraft: () => {
      if (activeSection !== 'billing') setActiveSection('billing');
    }
  });

  const isAdmin = user?.role === 'admin' || Boolean(user?.permissions?.settings) || Boolean(user?.permissions?.staffAdmin);
  const effectivePermissions = user?.permissions || ROLE_PERMISSION_PRESETS[user?.role || 'admin'];

  const isTableManagementEnabled = billingSettings?.enableTableManagement !== false;
  useEffect(() => {
    if (!isTableManagementEnabled && activeSection === 'tables') {
      setActiveSection('billing');
    }
  }, [isTableManagementEnabled, activeSection]);

  useEffect(() => {
    const statusHandler = (e: Event) => {
      const detail = (e as CustomEvent)?.detail;
      if (!detail) return;
      if (detail.ok) {
        addToast(
          'success',
          `Printed Phone ${detail.jobType === 'kot' ? 'KOT' : 'Bill'}${detail.invoiceNumber ? ` #${detail.invoiceNumber}` : ''}`,
          `${detail.sourceDevice || 'Phone'}${detail.tokenNumber ? ` • Token #${detail.tokenNumber}` : ''}`,
          true
        );
      } else {
        addToast(
          'error',
          `Remote ${detail.jobType === 'kot' ? 'KOT' : 'Bill'} Print Failed`,
          detail.error || 'Check Counter PC printer connection.'
        );
      }
    };
    const enqueueErrHandler = (e: Event) => {
      const detail = (e as CustomEvent)?.detail;
      addToast(
        'error',
        'Counter Print Failed',
        detail?.error?.includes('print_jobs')
          ? 'Run setupsql/18_print_jobs.sql in Supabase SQL Editor first.'
          : detail?.error || 'Could not send print job to Counter PC.'
      );
    };
    window.addEventListener('webrajya:remote-print-status', statusHandler);
    window.addEventListener('webrajya:remote-print-enqueue-error', enqueueErrHandler);
    return () => {
      window.removeEventListener('webrajya:remote-print-status', statusHandler);
      window.removeEventListener('webrajya:remote-print-enqueue-error', enqueueErrHandler);
    };
  }, []);
  const allNavItems: { id: MainSection; label: string; icon: React.ReactNode; shortcut: string; adminOnly?: boolean }[] = [
    ...(isTableManagementEnabled
      ? [{ id: 'tables' as MainSection, label: 'Tables', icon: <UtensilsCrossed className="w-4 h-4 text-current" />, shortcut: '' }]
      : []),
    { id: 'billing', label: 'Order / POS', icon: <ShoppingCart className="w-4 h-4 text-current" />, shortcut: 'F2' },
    { id: 'products', label: 'Menu', icon: <Package className="w-4 h-4 text-current" />, shortcut: '' },
    { id: 'sales', label: 'Sales', icon: <Receipt className="w-4 h-4 text-current" />, shortcut: '' },
    { id: 'phone_orders', label: 'Phone Orders', icon: <Smartphone className="w-4 h-4 text-current" />, shortcut: '' },
    { id: 'settings', label: 'Settings', icon: <Settings className="w-4 h-4 text-current" />, shortcut: '', adminOnly: true },
  ];
  const navItems = allNavItems.filter((item) =>
    item.id === 'phone_orders'
      ? effectivePermissions['sales'] !== false
      : effectivePermissions[item.id] !== false
  );
  const desktopNavItems = navItems.filter((item) => item.id !== 'settings');
  const canAccessSettings = effectivePermissions['settings'] !== false;

  const qrMenuParams = useMemo(() => {
    if (typeof window === 'undefined') return { isQrMenu: false, tableId: '', tableName: '' };
    const params = new URLSearchParams(window.location.search);
    return {
      isQrMenu: params.get('qrMenu') === '1',
      tableId: params.get('tableId') || '',
      tableName: params.get('table') || 'Table',
    };
  }, []);

  // Customer QR Self-Ordering View (bypasses staff login; respects ON/OFF toggle)
  if (qrMenuParams.isQrMenu) {
    return (
      <Suspense fallback={<div className="min-h-screen bg-[#F7F4EC] flex items-center justify-center font-bold text-[#0F172A]">Loading Digital Menu...</div>}>
        <CustomerQrMenuPage tableId={qrMenuParams.tableId} tableName={qrMenuParams.tableName} />
      </Suspense>
    );
  }

  // Render Login Page if user is not authenticated
  if (!isAuthenticated) {
    return (
      <Suspense fallback={<div className="min-h-screen bg-[#F7F4EC] flex items-center justify-center font-bold text-[#0F172A]">Loading PRO POS...</div>}>
        <LoginPage onOpenSupport={() => setIsSupportOpen(true)} />
        {isSupportOpen && <SupportModal isOpen={isSupportOpen} onClose={() => setIsSupportOpen(false)} />}
      </Suspense>
    );
  }

  return (
    <div className="min-h-screen bg-[#F2F2F7] md:bg-[var(--wr-background)] text-[#111827] md:text-[var(--wr-text)] flex flex-col antialiased overflow-x-clip">
      {/* Unified Single-Row Application Header (Desktop & Tablet >= md; Mobile uses screen-level iOS headers) */}
      <header className="no-print hidden md:flex bg-[var(--wr-espresso)] text-[var(--wr-background)] shrink-0 border-b-2 border-[var(--wr-gold)] shadow-sm sticky top-0 z-40 px-3 lg:px-5 h-[74px] items-center justify-between gap-2">
        {/* LEFT: Brand Identity + Vertical Separator */}
        <div className="flex items-center gap-2.5 shrink-0">
          <div className="w-9 h-9 rounded-[8px] bg-white shrink-0 border border-white/15 overflow-hidden flex items-center justify-center p-0.5">
            <img src="./logo.png" alt="PRO POS" className="w-full h-full object-contain" />
          </div>
          <div className="flex flex-col leading-none">
            <h1 className="text-[15px] font-semibold text-white tracking-wide uppercase leading-tight">
              PRO POS
            </h1>
            <span className="text-[11px] font-medium text-[var(--wr-gold)] tracking-[0.14em] uppercase leading-tight">
              BY WEBRAJYA
            </span>
          </div>
          <div className="hidden md:block h-8 w-px bg-white/15 ml-2 mr-1" />
        </div>

        {/* CENTER: Desktop Navigation Items */}
        <nav className="hidden md:flex items-center gap-1 overflow-x-auto no-scrollbar py-1 min-w-0">
          {desktopNavItems.map((item) => {
            const isActive = activeSection === item.id;
            const tooltip = item.shortcut ? `${item.label} (${item.shortcut})` : item.label;
            return (
              <button
                key={item.id}
                onClick={() => navigateToSection(item.id)}
                title={tooltip}
                aria-label={item.label}
                className={`relative flex items-center gap-1.5 px-2.5 lg:px-3 py-1.5 rounded-[8px] text-[13px] font-medium tracking-wide transition-colors cursor-pointer shrink-0 ${
                  isActive
                    ? 'bg-[var(--wr-primary)] text-white shadow-xs'
                    : 'text-[var(--wr-background)]/80 hover:bg-[var(--wr-espresso-soft)] hover:text-white'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
                {item.id === 'tables' && occupiedTablesCount > 0 && (
                  <span className="min-w-[18px] h-[18px] px-1.5 rounded-full bg-amber-500 text-white text-[10px] tabular-nums font-bold flex items-center justify-center">
                    {occupiedTablesCount}
                  </span>
                )}
                {item.id === 'billing' && cartItemsCount > 0 && (
                  <span className="min-w-[18px] h-[18px] px-1.5 rounded-full bg-[#E5484D] text-white text-[10px] tabular-nums font-bold flex items-center justify-center">
                    {cartItemsCount}
                  </span>
                )}
                {item.id === 'kitchen' && activeKotCount > 0 && (
                  <span className="min-w-[18px] h-[18px] px-1.5 rounded-full bg-rose-500 text-white text-[10px] tabular-nums font-bold flex items-center justify-center">
                    {activeKotCount}
                  </span>
                )}
                {item.id === 'inventory' && lowStockCount > 0 && (
                  <span className="min-w-[18px] h-[18px] px-1.5 rounded-full bg-[#F97316] text-white text-[10px] tabular-nums font-bold flex items-center justify-center">
                    {lowStockCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* RIGHT: Online Status, Tools Dropdown, Settings, Fullscreen & Logout */}
        <div className="flex items-center gap-1.5 lg:gap-2 shrink-0">
          <div
            className="text-[12px] font-semibold px-2.5 py-1.5 rounded-[8px] border flex items-center gap-1.5 whitespace-nowrap bg-emerald-600/25 text-emerald-200 border-emerald-400/40"
            title="Online Mode (Supabase Sync Active)"
          >
            <Wifi className="w-3.5 h-3.5 shrink-0" />
            <span>Online</span>
          </div>

          <div
            className="hidden sm:flex md:hidden items-center gap-1 px-2 py-1 rounded-md bg-[#2E2821] border border-white/15 text-[#F7F4EE] text-[10px] font-bold max-w-[90px]"
            title={`Logged in as ${user?.name || user?.email || 'Admin'}`}
          >
            <span className="truncate">{user?.name || user?.email || 'Admin'}</span>
          </div>

          {/* Single Unified Menu for App Download, CA Reports, Register & Support */}
          <div className="relative" ref={toolsMenuRef}>
            <button
              type="button"
              onClick={() => setIsToolsMenuOpen((prev) => !prev)}
              className={`text-[13px] font-medium px-2.5 lg:px-3 py-1.5 rounded-[8px] border flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer ${
                isToolsMenuOpen
                  ? 'bg-[#B45309] text-white border-[#B45309]'
                  : 'bg-[#2E2821] hover:bg-[#3A3229] text-[#F7F4EE] hover:text-white border-white/12'
              }`}
              title="Tools (Install App, CA Reports, Cash Register, Support)"
              aria-expanded={isToolsMenuOpen}
              aria-haspopup="true"
            >
              <Wrench className="w-3.5 h-3.5 text-white/85 shrink-0" />
              <span>Tools</span>
              <ChevronDown
                className={`w-3.5 h-3.5 text-white/70 shrink-0 transition-transform duration-200 ${
                  isToolsMenuOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {/* Dropdown Menu Popup */}
            {isToolsMenuOpen && (
              <div 
                className="absolute right-0 top-full mt-2 w-72 bg-[#FDFBF7] rounded-xl shadow-[0_8px_24px_rgba(0,0,0,0.08)] border border-[#1F1B16]/10 p-1.5 text-[#1F1B16] z-50"
                role="menu"
              >
                <div className="px-3 py-2 border-b border-[#1F1B16]/8">
                  <span className="text-[12px] font-medium text-[#7B7266]">
                    Tools
                  </span>
                </div>

                <div className="py-1 space-y-0.5">
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setIsEssentialReportsOpen(true);
                      setIsToolsMenuOpen(false);
                    }}
                    className="w-full flex items-center gap-3 p-2 rounded-lg text-left hover:bg-[#F7F4EE] transition-colors cursor-pointer"
                  >
                    <div className="w-8 h-8 rounded-lg bg-[#F7F4EE] border border-[#1F1B16]/10 flex items-center justify-center shrink-0 text-[#5E554A]">
                      <BarChart3 className="w-4 h-4" strokeWidth={1.5} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="font-medium text-[13px] text-[#1F1B16]">Reports</div>
                      <p className="text-[11px] text-[#7B7266] truncate">Sales, profit, and tax summary</p>
                    </div>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setIsShareReportsOpen(true);
                      setIsToolsMenuOpen(false);
                    }}
                    className="w-full flex items-center gap-3 p-2 rounded-lg text-left hover:bg-[#F7F4EE] transition-colors cursor-pointer"
                  >
                    <div className="w-8 h-8 rounded-lg bg-[#F7F4EE] border border-[#1F1B16]/10 flex items-center justify-center shrink-0 text-[#5E554A]">
                      <FileSpreadsheet className="w-4 h-4" strokeWidth={1.5} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="font-medium text-[13px] text-[#1F1B16]">CA reports</div>
                      <p className="text-[11px] text-[#7B7266] truncate">Monthly Excel and PDF exports</p>
                    </div>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setIsCashRegisterOpen(true);
                      setIsToolsMenuOpen(false);
                    }}
                    className="w-full flex items-center gap-3 p-2 rounded-lg text-left hover:bg-[#F7F4EE] transition-colors cursor-pointer"
                  >
                    <div className="w-8 h-8 rounded-lg bg-[#F7F4EE] border border-[#1F1B16]/10 flex items-center justify-center shrink-0 text-[#5E554A]">
                      <Calculator className="w-4 h-4" strokeWidth={1.5} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="font-medium text-[13px] text-[#1F1B16]">Cash register</div>
                      <p className="text-[11px] text-[#7B7266] truncate">Daily drawer and shift balance</p>
                    </div>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setIsSupportOpen(true);
                      setIsToolsMenuOpen(false);
                    }}
                    className="w-full flex items-center gap-3 p-2 rounded-lg text-left hover:bg-[#F7F4EE] transition-colors cursor-pointer"
                  >
                    <div className="w-8 h-8 rounded-lg bg-[#F7F4EE] border border-[#1F1B16]/10 flex items-center justify-center shrink-0 text-[#5E554A]">
                      <Headphones className="w-4 h-4" strokeWidth={1.5} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="font-medium text-[13px] text-[#1F1B16]">Support</div>
                      <p className="text-[11px] text-[#7B7266] truncate">Call or WhatsApp 9630013483</p>
                    </div>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Notification Bell (Updates & Fixes) */}
          <button
            type="button"
            onClick={() => setIsOwnerDashboardOpen(true)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[8px] border bg-emerald-700 hover:bg-emerald-600 text-white border-emerald-500/40 text-[12px] font-semibold transition-colors cursor-pointer whitespace-nowrap"
            title="Owner Live Control Center"
          >
            <BarChart3 className="w-4 h-4 shrink-0" />
            <span className="hidden sm:inline">Owner</span>
          </button>

          <button
            type="button"
            onClick={() => setIsNotificationBoxOpen(true)}
            className="relative inline-flex items-center justify-center p-2 rounded-[8px] border bg-[#2E2821] hover:bg-[#3A3229] text-[#F7F4EE] hover:text-white border-white/12 transition-colors cursor-pointer"
            title="Software Updates & Fixes"
          >
            <Bell className="w-4 h-4" />
            {unreadNotifCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-rose-600 text-white text-[10px] font-black flex items-center justify-center shadow-xs">
                {unreadNotifCount}
              </span>
            )}
          </button>

          {/* Fullscreen Kiosk Mode Toggle (Laptop / Desktop Viewports Only) */}
          {canAccessSettings && (
            <button
              type="button"
              onClick={() => navigateToSection('settings')}
              className={`hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] border text-[13px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                activeSection === 'settings'
                  ? 'bg-[#B45309] text-white border-[#B45309]'
                  : 'bg-[#2E2821] hover:bg-[#3A3229] text-[#F7F4EE] hover:text-white border-white/12'
              }`}
              title="Settings"
              aria-label="Settings"
            >
              <Settings className="w-4 h-4 shrink-0" />
              <span>Settings</span>
            </button>
          )}

          <button
            type="button"
            onClick={toggleFullscreen}
            className={`hidden lg:inline-flex items-center justify-center p-2 rounded-[8px] border transition-colors cursor-pointer ${
              isFullscreen
                ? 'bg-[#B45309] text-white border-[#B45309]'
                : 'bg-[#2E2821] hover:bg-[#3A3229] text-[#F7F4EE] hover:text-white border-white/12'
            }`}
            title={isFullscreen ? 'Exit Full Screen (Esc / F11)' : 'Enter Full Screen (F11 Kiosk Mode)'}
            aria-label={isFullscreen ? 'Exit Full Screen' : 'Enter Full Screen'}
          >
            {isFullscreen ? (
              <Minimize2 className="w-4 h-4 shrink-0" />
            ) : (
              <Maximize2 className="w-4 h-4 shrink-0" />
            )}
          </button>

          <button
            onClick={() => useAuthStore.getState().logout()}
            className="bg-[#2E2821] hover:bg-[#3A3229] text-[#F7F4EE] hover:text-white font-medium text-[13px] px-2.5 lg:px-3 py-1.5 rounded-[8px] border border-white/12 flex items-center gap-1.5 transition-colors cursor-pointer"
            title="Close Cash Session & Logout"
          >
            <LogOut className="w-3.5 h-3.5 text-white/85 shrink-0" />
            <span className="hidden sm:inline">Logout</span>
          </button>
        </div>
      </header>

      {/* 7-Day Safety Net Automated Backup Reminder */}
      {showBackupAlert && (
        <div className="no-print bg-gradient-to-r from-amber-600 to-amber-700 text-white px-3 sm:px-4 py-2 text-xs flex items-center justify-between shadow-sm shrink-0 border-b border-amber-800">
          <div className="flex items-center gap-2 min-w-0 pr-2">
            <ShieldCheck className="w-4 h-4 text-amber-200 shrink-0" />
            <span className="truncate">
              <strong>Database Safety Reminder:</strong> No offline backup taken in the last 7 days. Download your JSON backup to protect sales and stock records.
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => {
                navigateToSection('settings', () => setShowBackupAlert(false));
              }}
              className="px-2.5 py-1 bg-white hover:bg-amber-50 text-amber-900 rounded-md font-black text-[11px] shadow-2xs transition-colors cursor-pointer"
            >
              Backup Now
            </button>
            <button
              onClick={() => {
                sessionStorage.setItem('webrajya_backup_banner_dismissed', 'true');
                setShowBackupAlert(false);
              }}
              className="p-1 hover:bg-white/20 rounded transition-colors text-white/90 cursor-pointer"
              title="Dismiss for this session"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Workspace Body: Full-Width Main Content */}
      <div className="flex-1 flex flex-col min-h-0">
        {/* Main Workspace Area */}
        <main className={`no-print flex-1 min-w-0 w-full mx-auto overflow-x-clip ${
          activeSection === 'billing' && !isMobileMoreOpen
            ? 'px-3 pt-3 pb-0 md:px-4 md:py-3'
            : 'px-4 pt-3 pb-28 md:px-4 md:py-3 md:pb-3'
        }`}>
          {isMobileMoreOpen && (
            <div className="md:hidden space-y-4 pb-6">
              <div>
                <h2 className="text-[28px] font-bold tracking-tight text-[#111827] leading-tight">More</h2>
                <p className="text-[14px] text-[#6B7280] mt-0.5">
                  Signed in as {user?.name || user?.email || 'Admin'}
                </p>
              </div>

              <div className="bg-white rounded-2xl border border-slate-200/80 divide-y divide-slate-100 overflow-hidden shadow-2xs">
                {[
                  { label: 'Owner Live View', sub: 'Today sales, cash/UPI split & 1-tap print', action: () => setIsOwnerDashboardOpen(true) },
                  ...(billingSettings?.enableKotSystem === true
                    ? [{ label: 'Kitchen', sub: 'Open KOTs & kitchen display', action: () => navigateToSection('kitchen') }]
                    : []),
                  { label: 'Customers', sub: 'Directory, dues & wallet', action: () => navigateToSection('customers') },
                  { label: 'Phone Orders', sub: 'Live mobile order queue', action: () => navigateToSection('phone_orders') },
                  { label: 'Stock take', sub: 'Inventory & stock adjustments', action: () => navigateToSection('inventory') },
                  { label: 'Purchases', sub: 'Scan & record supplier bills', action: () => navigateToSection('inventory') },
                  { label: 'CA reports', sub: 'Share GST & sales reports', action: () => setIsShareReportsOpen(true) },
                  ...(canAccessSettings ? [
                    { label: 'Staff', sub: 'Roles & PIN permissions', action: () => navigateToSection('settings') },
                    { label: 'Settings', sub: 'Admin PIN & restaurant setup', action: () => navigateToSection('settings') },
                  ] : []),
                ].map((row) => (
                  <button
                    key={row.label}
                    type="button"
                    onClick={() => {
                      setIsMobileMoreOpen(false);
                      row.action();
                    }}
                    className="w-full min-h-[54px] px-4 py-2.5 flex items-center justify-between text-left hover:bg-slate-50 active:bg-slate-100 transition-colors cursor-pointer"
                  >
                    <div>
                      <div className="text-[15px] font-semibold text-[#111827]">{row.label}</div>
                      <div className="text-[12px] text-[#6B7280]">{row.sub}</div>
                    </div>
                  </button>
                ))}

                <button
                  type="button"
                  onClick={() => {
                    setIsMobileMoreOpen(false);
                    setIsSyncModalOpen(true);
                  }}
                  className="w-full min-h-[54px] px-4 py-2.5 flex items-center justify-between text-left hover:bg-slate-50 active:bg-slate-100 transition-colors cursor-pointer"
                >
                  <div>
                    <div className="text-[15px] font-semibold text-[#111827]">Devices in sync</div>
                    <div className="text-[12px] text-[#6B7280]">Phone and counter PC</div>
                  </div>
                  <span className={`text-[14px] font-semibold ${syncMode === 'online' ? 'text-[#15803D]' : 'text-[#B45309]'}`}>
                    {syncMode === 'online' ? 'On' : 'Offline'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setIsMobileMoreOpen(false);
                    navigateToSection('settings');
                  }}
                  className="w-full min-h-[54px] px-4 py-2.5 flex items-center justify-between text-left hover:bg-slate-50 active:bg-slate-100 transition-colors cursor-pointer"
                >
                  <div>
                    <div className="text-[15px] font-semibold text-[#111827]">Printer</div>
                    <div className="text-[12px] text-[#6B7280]">Thermal 80 mm / 58 mm</div>
                  </div>
                  <span className="text-[14px] font-semibold text-[#15803D]">
                    {isInsideElectron ? 'Connected' : 'Ready'}
                  </span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  setIsMobileMoreOpen(false);
                  useAuthStore.getState().logout();
                }}
                className="w-full min-h-[50px] rounded-full bg-white border border-slate-200/80 text-[#DC2626] text-[15px] font-semibold flex items-center justify-center shadow-2xs active:scale-[0.99] transition-transform cursor-pointer"
              >
                Log out
              </button>
            </div>
          )}

          <div className={isMobileMoreOpen ? 'hidden md:block' : 'block'}>
          <WorkspaceErrorBoundary onReset={() => setActiveSection('billing')}>
            <Suspense fallback={
              <div className="flex items-center justify-center min-h-[350px] text-xs font-bold text-[#64748B]">
                <div className="w-5 h-5 border-2 border-[#2563EB] border-t-transparent rounded-full animate-spin mr-2" />
                Loading workspace...
              </div>
            }>
              {/* Keep POS BillingSection mounted to eliminate re-mount lag when switching tabs */}
              <div className={activeSection === 'billing' ? 'block' : 'hidden'}>
                <BillingSection 
                  isActiveTab={activeSection === 'billing'}
                  onToast={addToast} 
                  onOpenSyncModal={() => setIsSyncModalOpen(true)}
                  onNavigateToTables={() => navigateToSection('tables')}
                  onOpenAddProductModal={() => {
                    navigateToSection('products', () => setIsAddProductOpenFromApp(true));
                  }} 
                />
              </div>
            {isPinLockActive && PROTECTED_SECTIONS.includes(activeSection) && unlockedSection !== activeSection ? (
              <div className="max-w-md mx-auto mt-12 p-6 bg-white border border-[#D8E1EC] rounded-2xl text-center shadow-sm space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-[#DBEAFE] text-[#2563EB] flex items-center justify-center mx-auto">
                  <Lock className="w-6 h-6" />
                </div>
                <h3 className="text-base font-black text-[#172B4D]">PIN Lock Enabled</h3>
                <p className="text-xs text-[#64748B]">
                  Enter your admin PIN to access {activeSection === 'products' ? 'Products' : activeSection === 'inventory' ? 'Stock' : 'Settings'}.
                </p>
                <div className="flex items-center justify-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setActiveSection('billing')}
                    className="px-4 py-2 rounded-lg text-xs font-bold text-[#475569] bg-slate-100 hover:bg-slate-200 cursor-pointer"
                  >
                    Back to Billing
                  </button>
                  <button
                    type="button"
                    onClick={() => setPendingProtectedAction({ section: activeSection })}
                    className="px-4 py-2 rounded-lg text-xs font-extrabold text-white bg-[#2563EB] hover:bg-[#1D4ED8] cursor-pointer"
                  >
                    Unlock with PIN
                  </button>
                </div>
              </div>
            ) : (
              <>
                {activeSection === 'tables' && (
                  <TablesSection onOpenOrderScreen={() => navigateToSection('billing')} />
                )}
                {activeSection === 'kitchen' && <KitchenDisplaySection />}
                {activeSection === 'products' && (
                  <ProductsSection 
                    onToast={addToast} 
                    isAddModalOpenFromExternal={isAddProductOpenFromApp}
                    onCloseExternalModal={() => setIsAddProductOpenFromApp(false)}
                  />
                )}
                {activeSection === 'inventory' && <InventorySection onToast={addToast} />}
                {activeSection === 'customers' && <CustomersSection onToast={addToast} />}
                {activeSection === 'sales' && <SalesSection onToast={addToast} onNavigateToBilling={() => navigateToSection('billing')} onOpenCashRegister={() => setIsCashRegisterOpen(true)} />}
                {activeSection === 'phone_orders' && <PhoneOrdersSection onToast={addToast} />}
                {activeSection === 'promotions' && <PromotionsSection onToast={addToast} />}
                {activeSection === 'settings' && (isAdmin ? (
                  <SettingsSection onToast={addToast} />
                ) : (
                  <div className="p-8 text-center text-xs font-bold text-rose-700 bg-rose-50 border border-rose-200 rounded-xl">
                    Access Denied: Administrator role required to view Settings.
                  </div>
                ))}
              </>
            )}
            </Suspense>
          </WorkspaceErrorBoundary>
          </div>
        </main>
      </div>

      {/* Mobile Floating Pill Bottom Navigation Bar: Tables | Sales | + New bill | Menu | More */}
      {!isMobileKeyboardOpen && !(activeSection === 'billing' && cartItemsCount > 0 && !isMobileMoreOpen) && (
      <nav className="md:hidden fixed bottom-3 left-3 right-3 z-40 rounded-full bg-white/95 backdrop-blur-md text-[#6B7280] border border-slate-200/90 shadow-[0_8px_28px_rgba(15,23,42,0.12)] flex items-center justify-around px-2 py-1.5 safe-area-pb">
        {isTableManagementEnabled && effectivePermissions['tables'] !== false && (
          <button
            type="button"
            onClick={() => {
              setIsMobileMoreOpen(false);
              navigateToSection('tables');
            }}
            className={`min-h-[44px] flex flex-col items-center justify-center px-3 py-1 rounded-full text-[11px] font-medium transition-colors cursor-pointer ${
              !isMobileMoreOpen && activeSection === 'tables'
                ? 'bg-[#EBF3FF] text-[#0066FF] font-semibold'
                : 'text-[#6B7280] hover:text-[#111827]'
            }`}
          >
            <UtensilsCrossed className="w-5 h-5" strokeWidth={1.75} />
            <span className="mt-0.5 leading-none">Tables</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => {
            setIsMobileMoreOpen(false);
            navigateToSection('sales');
          }}
          className={`min-h-[44px] flex flex-col items-center justify-center px-3 py-1 rounded-full text-[11px] font-medium transition-colors cursor-pointer ${
            !isMobileMoreOpen && activeSection === 'sales'
              ? 'bg-[#EBF3FF] text-[#0066FF] font-semibold'
              : 'text-[#6B7280] hover:text-[#111827]'
          }`}
        >
          <Receipt className="w-5 h-5" strokeWidth={1.75} />
          <span className="mt-0.5 leading-none">Sales</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setIsMobileMoreOpen(false);
            navigateToSection('billing');
          }}
          className="relative -my-2 flex flex-col items-center justify-center cursor-pointer active:scale-95 transition-transform"
        >
          <span className="w-14 h-14 rounded-full bg-[#0066FF] text-white shadow-[0_6px_16px_rgba(0,102,255,0.35)] flex flex-col items-center justify-center">
            <Plus className="w-5 h-5" strokeWidth={2.25} />
            <span className="text-[9px] font-semibold leading-none mt-0.5">New bill</span>
          </span>
          {cartItemsCount > 0 && (
            <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#DC2626] text-white text-[10px] font-mono font-bold flex items-center justify-center border-2 border-white">
              {cartItemsCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => {
            setIsMobileMoreOpen(false);
            navigateToSection('products');
          }}
          className={`min-h-[44px] flex flex-col items-center justify-center px-3 py-1 rounded-full text-[11px] font-medium transition-colors cursor-pointer ${
            !isMobileMoreOpen && activeSection === 'products'
              ? 'bg-[#EBF3FF] text-[#0066FF] font-semibold'
              : 'text-[#6B7280] hover:text-[#111827]'
          }`}
        >
          <Package className="w-5 h-5" strokeWidth={1.75} />
          <span className="mt-0.5 leading-none">Menu</span>
        </button>

        <button
          type="button"
          onClick={() => setIsMobileMoreOpen((prev) => !prev)}
          className={`min-h-[44px] flex flex-col items-center justify-center px-3 py-1 rounded-full text-[11px] font-medium transition-colors cursor-pointer ${
            isMobileMoreOpen || ['kitchen', 'customers', 'promotions', 'inventory', 'settings'].includes(activeSection)
              ? 'bg-[#EBF3FF] text-[#0066FF] font-semibold'
              : 'text-[#6B7280] hover:text-[#111827]'
          }`}
        >
          <LayoutGrid className="w-5 h-5" strokeWidth={1.75} />
          <span className="mt-0.5 leading-none">More</span>
        </button>
      </nav>
      )}

      {/* Modals rendered on-demand inside Suspense */}
      <Suspense fallback={null}>
        {/* Support Contact Modal */}
        {isSupportOpen && <SupportModal isOpen={isSupportOpen} onClose={() => setIsSupportOpen(false)} />}

        {/* Share Reports with CA Modal */}
        {isShareReportsOpen && (
          <ShareReportsModal
            isOpen={isShareReportsOpen}
            onClose={() => setIsShareReportsOpen(false)}
            onToast={addToast}
          />
        )}

        {/* PWA / Windows Install Modal (Laptop, Tablet & Mobile) */}
        {isInstallModalOpen && (
          <PwaInstallModal
            isOpen={isInstallModalOpen}
            onClose={() => setIsInstallModalOpen(false)}
            onInstall={promptInstall}
            hasNativePrompt={hasNativePrompt}
            isInstalled={isInstalled}
            isIos={isIos}
            initialTab={installModalTab}
          />
        )}

        {/* Daily Cash Register & Day-End Cash Closure Modal */}
        {isCashRegisterOpen && (
          <DailyCashRegisterModal
            isOpen={isCashRegisterOpen}
            onClose={() => setIsCashRegisterOpen(false)}
            shopProfile={shopProfile}
            onToast={addToast}
          />
        )}

        {isEssentialReportsOpen && (
          <EssentialReportsModal
            isOpen={isEssentialReportsOpen}
            onClose={() => setIsEssentialReportsOpen(false)}
            onNavigate={(sec) => navigateToSection(sec)}
            onOpenCaReports={() => setIsShareReportsOpen(true)}
            onOpenCashRegister={() => setIsCashRegisterOpen(true)}
            onOpenInventoryChangeLog={() => setIsInventoryChangeLogOpen(true)}
            onToast={addToast}
          />
        )}

        {isInventoryChangeLogOpen && (
          <InventoryChangeLogModal
            isOpen={isInventoryChangeLogOpen}
            onClose={() => setIsInventoryChangeLogOpen(false)}
            onToast={addToast}
          />
        )}

        {isNotificationBoxOpen && (
          <NotificationBoxModal
            isOpen={isNotificationBoxOpen}
            onClose={() => {
              markAllNotificationsRead();
              setIsNotificationBoxOpen(false);
            }}
            lastSeenId={lastSeenNotifId}
            onMarkAllRead={markAllNotificationsRead}
          />
        )}

        {/* Multi-Device Live Sync Status & Diagnostic Modal */}
        {isSyncModalOpen && (
          <MultiDeviceSyncModal
            isOpen={isSyncModalOpen}
            onClose={() => setIsSyncModalOpen(false)}
            onNavigateToSettings={() => {
              setIsSyncModalOpen(false);
              navigateToSection('settings');
            }}
          />
        )}

        {/* Owner Live Control Center (Phone / Tablet / Desktop) */}
        {isOwnerDashboardOpen && (
          <OwnerDashboardModal
            isOpen={isOwnerDashboardOpen}
            onClose={() => setIsOwnerDashboardOpen(false)}
            onNavigate={(sec) => navigateToSection(sec)}
            onOpenCashRegister={() => setIsCashRegisterOpen(true)}
            onOpenReports={() => setIsShareReportsOpen(true)}
            onToast={addToast}
          />
        )}

        {/* 100% Free WebRajya Invoice Chatbot */}
        <AICopilotModal
          onNavigateSection={(sec) => {
            navigateToSection(sec);
          }}
          onOpenModal={(modalType) => {
            navigateToSection('inventory', () => {
              setTimeout(() => {
                window.dispatchEvent(new CustomEvent('open-inventory-modal', { detail: modalType }));
              }, 80);
            });
          }}
        />
      </Suspense>

      {/* PIN Lock Gate Modal for Products, Stock & Settings */}
      <PinUnlockModal
        isOpen={pendingProtectedAction !== null}
        title={`Unlock ${
          pendingProtectedAction?.section === 'products'
            ? 'Products'
            : pendingProtectedAction?.section === 'inventory'
            ? 'Stock'
            : 'Settings'
        }`}
        subtitle="Enter your admin PIN to open this section"
        expectedPinHash={billingSettings?.adminPinHash || ''}
        onClose={() => {
          const wasBlockedCurrent =
            pendingProtectedAction &&
            activeSection === pendingProtectedAction.section &&
            unlockedSection !== activeSection;
          setPendingProtectedAction(null);
          if (wasBlockedCurrent) {
            setActiveSection('billing');
          }
        }}
        onSuccess={() => {
          if (!pendingProtectedAction) return;
          const { section, afterUnlock } = pendingProtectedAction;
          setPendingProtectedAction(null);
          setUnlockedSection(section);
          setActiveSection(section);
          afterUnlock?.();
        }}
      />

      {/* Toast Notification Container */}
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
