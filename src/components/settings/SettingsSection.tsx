import React, { useState, useEffect } from 'react';
import { 
  Store, Save, RefreshCw, Download, Upload, ShieldCheck, Trash2,
  Printer, Receipt, FileText, CheckCircle2, Usb, Scissors, Zap, DollarSign, Info, Monitor,
  Volume2, VolumeX, Bluetooth, ShoppingBag, MessageCircle, Image as ImageIcon,
  ArrowLeft, ChevronRight, Settings, Sparkles, Key, Eye, EyeOff, ExternalLink, Keyboard,
  ScanBarcode, Barcode, Tag, Lock, BookOpen, Wifi, WifiOff
} from 'lucide-react';
import { DocsAndInstallerTab } from './DocsAndInstallerTab';
import { ProtectedInstallersCard } from './ProtectedInstallersCard';
import { Modal } from '../common/Modal';
import { PinUnlockModal } from '../common/PinUnlockModal';
import { StaffRolesPanel } from './StaffRolesPanel';
import { getSupabaseClient } from '../../lib/supabase';
import { useRealtimeStore, switchToOnlineMode, switchToOfflineMode } from '../../lib/realtimeSync';
import { hashPassword, constantTimeEqual } from '../../utils/sanitize';
import { BarcodeGeneratorModal } from '../products/BarcodeGeneratorModal';
import { useSettingsStore } from '../../store/useSettingsStore';
import { useProductStore } from '../../store/useProductStore';
import { useSalesStore } from '../../store/useSalesStore';
import { useCustomerStore } from '../../store/useCustomerStore';
import { usePurchaseStore } from '../../store/usePurchaseStore';
import { ShopProfileSchema } from '../../utils/validation';
import { PaperSize, PrintEngine, BillingSettings, SilentPrintMode } from '../../types';
import type { PrintServerInfo } from '../../types/electron';
import { exportFullMasterExcelWorkbook, importFullMasterExcelWorkbook } from '../../lib/exportProcessor';
import { checkLocalBridgeHealth, sendToLocalPrintBridge, DEFAULT_LOCAL_BRIDGE_URL } from '../../lib/silentPrintManager';
import {
  isPrintServerEnabled,
  setPrintServerEnabled,
  isSendToPrintServerEnabled,
  setSendToPrintServerEnabled,
  sendTestRemotePrintJob
} from '../../lib/remotePrint';
import { isMobileDarkModeEnabled, setMobileDarkModeEnabled } from '../../lib/mobileTheme';
import { buildTestReceiptEscPos } from '../../lib/escpos';
import { PwaInstallModal } from '../common/PwaInstallModal';
import { WINDOWS_EXE_URL } from '../../utils/constants';
import { usePwaInstall } from '../../utils/usePwaInstall';
import { isSoundEnabled, setSoundEnabled, playBeep, playCashChime, playError } from '../../utils/audio';
import { 
  pairUsbPrinter, testUsbPrinter, testUsbCut, testUsbCashDrawer, 
  getUsbPrinterStatus, isWebUsbSupported 
} from '../../lib/usbPrinter';
import {
  isBluetoothSupported,
  isBluetoothPrinterConnected,
  getConnectedBluetoothName,
  connectBluetoothPrinter,
  disconnectBluetoothPrinter,
  printTestBluetooth
} from '../../lib/bluetoothPrinter';

interface SettingsSectionProps {
  onToast: (type: 'success' | 'error' | 'info', title: string, desc?: string, force?: boolean) => void;
}

export const SettingsSection: React.FC<SettingsSectionProps> = ({ onToast }) => {
  const syncMode = useRealtimeStore((s) => s.syncMode);
  const isSwitchingMode = useRealtimeStore((s) => s.isSwitchingMode);
  const pendingOfflineCount = useRealtimeStore((s) => s.pendingOfflineCount);
  const { 
    shopProfile, printSettings, billingSettings, supabaseConfig, isLoading, isTestingConnection,
    loadSettings, saveShopProfile, savePrintSettings, saveBillingSettings, saveSupabaseConfig, testConnection, exportBackupJSON, importBackupJSON, clearAllDemoData
  } = useSettingsStore();

  const { products, loadProducts } = useProductStore();
  const { loadInvoices } = useSalesStore();

  const { syncWithSupabase: syncProducts } = useProductStore();
  const { syncInvoicesWithSupabase: syncInvoices } = useSalesStore();

  const [activeTab, setActiveTab] = useState<'general' | 'staff' | 'shop' | 'billing' | 'print' | 'backup' | 'sound' | 'shortcuts' | 'docs' | null>(null);
  const [printSubTab, setPrintSubTab] = useState<'paper' | 'remote' | 'layout' | 'kot'>('paper');
  const [soundOn, setSoundOn] = useState<boolean>(() => isSoundEnabled());
  const [isSetPinModalOpen, setIsSetPinModalOpen] = useState(false);
  const [currentPinInput, setCurrentPinInput] = useState('');
  const [newPinInput, setNewPinInput] = useState('');
  const [confirmPinInput, setConfirmPinInput] = useState('');
  const [pinFormError, setPinFormError] = useState('');
  const [pendingPinDisable, setPendingPinDisable] = useState(false);
  const [isAdminPwdModalOpen, setIsAdminPwdModalOpen] = useState(false);
  const [currentAdminPwd, setCurrentAdminPwd] = useState('');
  const [newAdminPwd, setNewAdminPwd] = useState('');
  const [confirmAdminPwd, setConfirmAdminPwd] = useState('');
  const [adminPwdError, setAdminPwdError] = useState('');
  const [isBarcodeModalOpen, setIsBarcodeModalOpen] = useState(false);
  const [hardwareScanInput, setHardwareScanInput] = useState('');
  const [lastHardwareScan, setLastHardwareScan] = useState<{
    code: string;
    length: number;
    speedMs: number;
    matchedProduct?: any;
    timestamp: string;
  } | null>(null);
  const scanStartTimeRef = React.useRef<number | null>(null);
  const [lastBackupTime, setLastBackupTime] = useState<string | null>(() => 
    typeof window !== 'undefined' ? localStorage.getItem('webrajya_last_backup_date') : null
  );

  // Gemini AI Key State
  const { geminiApiKey, openaiApiKey, aiProvider, setGeminiApiKey, setOpenaiApiKey, setAiProvider } = usePurchaseStore();
  const [apiKeyInput, setApiKeyInput] = useState(geminiApiKey);
  const [openaiKeyInput, setOpenaiKeyInput] = useState(openaiApiKey);
  const [showApiKey, setShowApiKey] = useState(false);
  const [isTestingAi, setIsTestingAi] = useState(false);
  
  // Local form states
  const [profileForm, setProfileForm] = useState(shopProfile);
  const [printForm, setPrintForm] = useState(printSettings);
  const [billingForm, setBillingForm] = useState(billingSettings);
  const [supaForm, setSupaForm] = useState(supabaseConfig);
  const [profileErrors, setProfileErrors] = useState<Record<string, string>>({});
  const [isDirty, setIsDirty] = useState(false);
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [printSaveStatus, setPrintSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const saveTimeoutRef = React.useRef<NodeJS.Timeout | null>(null);
  const [bridgeStatus, setBridgeStatus] = useState<{
    checking: boolean;
    checked: boolean;
    online: boolean;
    printers: string[];
  }>({ checking: false, checked: false, online: false, printers: [] });
  const [isPrintServer, setIsPrintServer] = useState<boolean>(() => isPrintServerEnabled());
  const [sendToPrintServer, setSendToPrintServer] = useState<boolean>(() => isSendToPrintServerEnabled());
  const [mobileDark, setMobileDark] = useState<boolean>(() => isMobileDarkModeEnabled());

  const handleCheckLocalBridge = async () => {
    setBridgeStatus((prev) => ({ ...prev, checking: true }));
    const res = await checkLocalBridgeHealth(printForm.localBridgeUrl || DEFAULT_LOCAL_BRIDGE_URL);
    setBridgeStatus({
      checking: false,
      checked: true,
      online: res.online,
      printers: res.printers
    });
    if (res.online) {
      onToast('success', 'Print Bridge Online', `Found ${res.printers.length} printer(s) ready for silent printing.`);
    } else {
      onToast('info', 'Print Bridge Offline', 'Run "node scripts/print-bridge.mjs" on this PC or use Chrome --kiosk-printing.');
    }
  };

  useEffect(() => {
    setBillingForm(billingSettings);
  }, [billingSettings]);

  const handleToggleBillingSetting = async (key: keyof BillingSettings, value: any) => {
    const updated = { ...billingForm, [key]: value };
    setBillingForm(updated);
    await saveBillingSettings(updated);
    onToast('success', 'Setting Saved', 'Invoice & billing mode configuration updated.');
  };

  const handleTestGeminiKey = async () => {
    const key = apiKeyInput.trim();
    if (!key) {
      onToast('error', 'API Key Missing', 'Please paste your Google Gemini API key first.');
      return;
    }
    setIsTestingAi(true);
    try {
      // 1. First validate API key against Google's models endpoint
      const listUrl = `https://generativelanguage.googleapis.com/v1beta/models?key=${key}`;
      const listRes = await fetch(listUrl);
      if (listRes.ok) {
        onToast('success', 'Gemini AI Connected!', 'Successfully validated your Google Gemini API key with Google AI Studio.');
        setIsTestingAi(false);
        return;
      }

      // 2. If list fails, try generation with active candidate models
      const candidates = ['gemini-2.5-flash', 'gemini-1.5-flash', 'gemini-2.5-flash-lite'];
      let succeeded = false;
      let lastErr = '';

      for (const model of candidates) {
        try {
          const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${key}`;
          const res = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [{ parts: [{ text: 'Ping' }] }],
              generationConfig: { maxOutputTokens: 5 }
            })
          });
          if (res.ok) {
            succeeded = true;
            onToast('success', 'Gemini AI Connected!', `Connected successfully using ${model}.`);
            break;
          } else {
            lastErr = await res.text();
          }
        } catch (e: any) {
          lastErr = e?.message || '';
        }
      }

      if (!succeeded) {
        onToast('error', 'Validation Failed', `Google API error: ${lastErr.slice(0, 120)}`);
      }
    } catch (err: any) {
      onToast('error', 'Connection Error', err?.message || 'Failed to reach Google Gemini API');
    } finally {
      setIsTestingAi(false);
    }
  };

  const handleSaveGeminiKey = async () => {
    const key = apiKeyInput.trim();
    const oaiKey = openaiKeyInput.trim();
    setGeminiApiKey(key);
    setOpenaiApiKey(oaiKey);
    const updated: BillingSettings = {
      ...billingForm,
      geminiApiKey: key,
      openaiApiKey: oaiKey,
      aiProvider,
    };
    setBillingForm(updated);
    try {
      await saveBillingSettings(updated);
      onToast('success', 'AI Configuration Saved', 'Saved directly to Supabase database and synced to all devices.');
    } catch (err: any) {
      onToast('error', 'Supabase Save Failed', err?.message || 'Could not save AI keys to Supabase.');
    }
  };

  const { hasNativePrompt, isInstalled, isStandalone, isIos, promptInstall } = usePwaInstall();
  const [isInstallModalOpen, setIsInstallModalOpen] = useState(false);
  const [installModalTab, setInstallModalTab] = useState<'windows' | 'pwa'>('windows');

  // Electron Native Windows App state
  const isInsideElectron = typeof window !== 'undefined' && !!window.electronAPI?.isElectron;
  const [nativePrinters, setNativePrinters] = useState<Array<{ name: string; displayName: string; isDefault: boolean }>>([]);
  const [printServerInfo, setPrintServerInfo] = useState<PrintServerInfo | null>(null);
  const [selectedNativePrinter, setSelectedNativePrinter] = useState<string>(
    () => (typeof window !== 'undefined' ? localStorage.getItem('webrajya_electron_printer') || '' : '')
  );
  const [isTestingNativePrint, setIsTestingNativePrint] = useState(false);

  // USB Thermal Hardware Pairing State
  const [usbStatus, setUsbStatus] = useState(getUsbPrinterStatus());
  const [isPairingUsb, setIsPairingUsb] = useState(false);
  const [isTestingUsb, setIsTestingUsb] = useState(false);

  // Wireless Bluetooth Hardware Pairing State (Mobile / Handheld)
  const [bluetoothConnected, setBluetoothConnected] = useState(isBluetoothPrinterConnected());
  const [bluetoothDeviceName, setBluetoothDeviceName] = useState(getConnectedBluetoothName());
  const [isPairingBluetooth, setIsPairingBluetooth] = useState(false);
  const [isTestingBluetooth, setIsTestingBluetooth] = useState(false);

  useEffect(() => {
    loadSettings();
    setUsbStatus(getUsbPrinterStatus());
    setBluetoothConnected(isBluetoothPrinterConnected());
    setBluetoothDeviceName(getConnectedBluetoothName());

    const handleBtStatus = (e: any) => {
      setBluetoothConnected(!!e.detail?.connected);
      setBluetoothDeviceName(e.detail?.deviceName || null);
    };
    window.addEventListener('webrajya_bluetooth_status', handleBtStatus);

    if (isInsideElectron && window.electronAPI) {
      window.electronAPI.getPrinters().then((printers) => {
        setNativePrinters(printers);
      }).catch(err => console.warn('Could not fetch native printers:', err));
      window.electronAPI.getPrintServerInfo?.().then((info) => {
        setPrintServerInfo(info);
      }).catch(() => {});
    }

    return () => {
      window.removeEventListener('webrajya_bluetooth_status', handleBtStatus);
    };
  }, [isInsideElectron]);

  const handleSelectNativePrinter = (printerName: string) => {
    setSelectedNativePrinter(printerName);
    if (typeof window !== 'undefined') {
      localStorage.setItem('webrajya_electron_printer', printerName);
    }
    onToast('success', 'Windows Printer Set', printerName ? `Assigned to: ${printerName}` : 'Using Windows Default Printer');
  };

  const handleTestNativePrint = async () => {
    if (!window.electronAPI) return;
    setIsTestingNativePrint(true);
    try {
      const testHtml = `
        <!DOCTYPE html>
        <html>
        <head>
          <style>
            body { font-family: monospace; font-size: 11px; margin: 0; padding: 12px; }
            .c { text-align: center; }
            .b { font-weight: bold; }
            .line { border-bottom: 1px dashed #000; margin: 8px 0; }
          </style>
        </head>
        <body>
          <div class="c b">*** WEBRAJYA INVOICE ***</div>
          <div class="c">${shopProfile.shopName || 'Retail Store'}</div>
          <div class="line"></div>
          <div>TEST PRINT: Native Windows Silent Spooler</div>
          <div>TARGET PRINTER: ${selectedNativePrinter || 'System Default'}</div>
          <div>STATUS: 100% Zero-Click Silent Mode</div>
          <div>TIME: ${new Date().toLocaleTimeString()}</div>
          <div class="line"></div>
          <div class="c b">*** PRINTER READY FOR BILLING ***</div>
        </body>
        </html>
      `;
      const res = await window.electronAPI.printSilent({
        html: testHtml,
        is80mm: true,
        deviceName: selectedNativePrinter || undefined,
        printerName: selectedNativePrinter || undefined
      });
      if (res.success) {
        onToast('success', 'Silent Test Printed!', `Sent to ${selectedNativePrinter || 'Default Printer'}`);
      } else {
        onToast('error', 'Silent Print Failed', res.error || 'Unknown error');
      }
    } catch (e: any) {
      onToast('error', 'Print Error', e.message);
    } finally {
      setIsTestingNativePrint(false);
    }
  };

  const handlePairUsb = async () => {
    setIsPairingUsb(true);
    const res = await pairUsbPrinter();
    setIsPairingUsb(false);
    setUsbStatus(getUsbPrinterStatus());
    if (res.success) {
      onToast('success', 'USB Printer Paired!', `Connected to ${res.deviceName || 'Thermal Printer'}`);
    } else {
      onToast('error', 'Pairing Failed', res.error);
    }
  };

  const handleTestUsbPrint = async () => {
    setIsTestingUsb(true);
    const res = await testUsbPrinter(shopProfile.shopName);
    setIsTestingUsb(false);
    if (res.success) {
      onToast('success', 'Test Receipt Printed!', 'Hardware communication verified.');
    } else {
      onToast('error', 'Print Failed', res.error);
    }
  };

  const handleTestCut = async () => {
    const res = await testUsbCut();
    if (res.success) {
      onToast('success', 'Auto-Cut Triggered', 'Cutter command sent to printer.');
    } else {
      onToast('error', 'Cut Failed', res.error);
    }
  };

  const handleTestCashDrawer = async () => {
    const res = await testUsbCashDrawer();
    if (res.success) {
      onToast('success', 'Cash Drawer Pulse Sent', 'Pulse command sent to drawer pin.');
    } else {
      onToast('error', 'Drawer Pulse Failed', res.error);
    }
  };

  const handlePairBluetooth = async () => {
    if (!isBluetoothSupported()) {
      onToast('error', 'Bluetooth Unavailable', 'Web Bluetooth requires Chrome on Android or a supported browser over HTTPS.');
      return;
    }
    setIsPairingBluetooth(true);
    const res = await connectBluetoothPrinter();
    setIsPairingBluetooth(false);
    setBluetoothConnected(isBluetoothPrinterConnected());
    setBluetoothDeviceName(getConnectedBluetoothName());
    if (res.success) {
      onToast('success', 'Bluetooth Printer Paired!', `Connected to ${res.deviceName || 'Wireless Printer'}`);
    } else {
      onToast('error', 'Bluetooth Pairing Failed', res.error);
    }
  };

  const handleDisconnectBluetooth = async () => {
    await disconnectBluetoothPrinter();
    setBluetoothConnected(false);
    setBluetoothDeviceName(null);
    onToast('info', 'Bluetooth Disconnected', 'Printer connection released.');
  };

  const handleTestBluetoothPrint = async () => {
    setIsTestingBluetooth(true);
    const res = await printTestBluetooth(shopProfile.shopName || 'WEBRAJYA POS');
    setIsTestingBluetooth(false);
    if (res.success) {
      onToast('success', 'Bluetooth Test Printed!', 'Wirelessly transmitted ESC/POS receipt.');
    } else {
      onToast('error', 'Bluetooth Print Failed', res.error);
    }
  };

  useEffect(() => {
    return () => {
      if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);
    };
  }, []);

  useEffect(() => {
    if (!isDirty) {
      setProfileForm(shopProfile);
    }
    setPrintForm(printSettings);
    setSupaForm(supabaseConfig);
  }, [shopProfile, printSettings, supabaseConfig, isDirty]);

  const handleProfileChange = (field: keyof typeof profileForm, value: string) => {
    const next = { ...profileForm, [field]: value };
    setProfileForm(next);
    setIsDirty(true);
    if (profileErrors[field]) {
      setProfileErrors((prev) => {
        const copy = { ...prev };
        delete copy[field];
        return copy;
      });
    }
  };

  const handleProfileBlur = () => {
    // Save happens only when the user clicks the Save button
  };

  const handleSaveShopProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);
    const result = ShopProfileSchema.safeParse(profileForm);
    if (!result.success) {
      const errors: Record<string, string> = {};
      result.error.issues.forEach((err) => {
        if (err.path[0]) errors[err.path[0].toString()] = err.message;
      });
      setProfileErrors(errors);
      const firstError = result.error.issues[0]?.message || 'Please check required fields';
      onToast('error', 'Validation Notice', firstError);
      return;
    }
    setProfileErrors({});
    setSaveStatus('saving');
    try {
      await saveShopProfile(profileForm);
      setIsDirty(false);
      setSaveStatus('saved');
      onToast('success', 'Shop Profile Saved', 'Saved to database.', true);
      setTimeout(() => setSaveStatus('idle'), 3000);
    } catch (err: any) {
      setSaveStatus('error');
      onToast('error', 'Not Saved', err?.message || 'Failed to save Shop Profile to database.');
    }
  };

  const handleSavePrintSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setPrintSaveStatus('saving');
    try {
      await savePrintSettings(printForm);
      setPrintSaveStatus('saved');
      const sizeName = printForm.paperSize === '80mm' || printForm.paperSize === 'Thermal'
        ? '80mm Receipt Roll'
        : printForm.paperSize === 'A4'
        ? 'A4 Full Page'
        : 'A5 Standard';
      const engineName = printForm.printEngine === 'usb' ? 'Direct USB' : printForm.printEngine === 'bluetooth' ? 'Wireless Bluetooth' : printForm.printEngine === 'browser' ? 'Browser Kiosk' : 'Auto Dual-Mode';
      onToast('success', 'Print Settings Saved', `Saved to database (${sizeName} • ${engineName})`, true);
      setTimeout(() => setPrintSaveStatus('idle'), 3000);
    } catch (err: any) {
      setPrintSaveStatus('error');
      onToast('error', 'Not Saved', err?.message || 'Failed to save Print Settings to database.');
    }
  };

  const handleSelectPaperSize = async (size: PaperSize) => {
    const updated = { ...printForm, paperSize: size };
    setPrintForm(updated);
    await savePrintSettings(updated);
    const sizeName = size === '80mm' ? '80mm Receipt Roll' : size === 'A4' ? 'A4 Full Sheet' : 'A5 Half-Sheet';
    onToast('success', 'Paper Format Updated', `Default set to: ${sizeName}`);
  };

  const handleSelectPrintEngine = async (engine: PrintEngine) => {
    const updated = { ...printForm, printEngine: engine };
    setPrintForm(updated);
    await savePrintSettings(updated);
    const engineName = engine === 'usb' ? 'Direct USB Cable' : engine === 'bluetooth' ? 'Wireless Bluetooth' : engine === 'browser' ? 'Browser Kiosk' : 'Auto Dual-Mode';
    onToast('success', 'Print Engine Updated', `Mode set to: ${engineName}`);
  };

  const handleSaveSupabaseConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    await saveSupabaseConfig(supaForm);
    onToast('success', 'Supabase Config Saved', 'Supabase endpoint updated');
  };

  const handleTestConnection = async () => {
    const res = await testConnection(supaForm.url, supaForm.anonKey);
    if (res.success) {
      onToast('success', 'Connection Successful', res.message);
    } else {
      onToast('error', 'Connection Failed', res.message);
    }
  };

  const handleSyncToCloud = async () => {
    onToast('info', 'Sync Started', 'Pushing local products and invoices to Supabase...');
    const prodRes = await syncProducts(true);
    const invRes = await syncInvoices(true);
    
    if (prodRes.success && invRes.success) {
      onToast('success', 'Sync Complete!', `${prodRes.message} | ${invRes.message}`);
    } else {
      onToast('error', 'Sync Partial Error', `${prodRes.message || ''} ${invRes.message || ''}`);
    }
  };

  const handleDownloadBackup = async () => {
    const jsonStr = await exportBackupJSON();
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `WebRajya_Backup_${new Date().toISOString().slice(0,10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    const nowIso = new Date().toISOString();
    if (typeof window !== 'undefined') {
      localStorage.setItem('webrajya_last_backup_date', nowIso);
      setLastBackupTime(nowIso);
    }
    onToast('success', 'Backup Exported', 'Downloaded full JSON database backup file.');
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (event) => {
      const content = event.target?.result as string;
      const res = await importBackupJSON(content);
      if (res.success) {
        onToast('success', 'Database Restored!', res.message);
      } else {
        onToast('error', 'Import Failed', res.message);
      }
    };
    reader.readAsText(file);
  };

  const handleClearDemoData = async () => {
    if (confirm('Are you sure you want to delete all demo data and reset local cache? This will clear all local demo products, invoices, and customers, and resync cleanly with Supabase.')) {
      await clearAllDemoData();
      await loadProducts(true);
      await loadInvoices();
      await useCustomerStore.getState().loadCustomers(true);
      onToast('success', 'Demo Data Cleared & Cloud Resynced', 'Clean state synchronized with Supabase.');
    }
  };

  const renderOfficialAppsBanner = () => (
    isInsideElectron ? (
      <div className="p-4 rounded-2xl bg-gradient-to-r from-[#0F172A] to-[#1E3A8A] text-white flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-sm border border-blue-900/40">
        <div className="flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-[#FDFBF7] p-1 shrink-0 overflow-hidden shadow-xs">
            <img src="/logo.png" alt="WebRajya Logo" className="w-full h-full object-contain" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-semibold uppercase tracking-wider bg-emerald-600 px-2 py-0.5 rounded text-white flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-[#FDFBF7] animate-pulse"></span>
                Windows Desktop App Active
              </span>
              <span className="text-xs font-semibold text-white">WebRajya Native Edition</span>
            </div>
            <p className="text-[11px] text-blue-100/80 mt-0.5">
              Running with native Windows print spooler access & 0-click silent printing.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <a
            href="/brochure.html"
            target="_blank"
            rel="noopener noreferrer"
            className="px-3 py-1.5 rounded-lg bg-[#FDFBF7]/10 hover:bg-[#FDFBF7]/20 text-xs font-bold text-white border border-white/20 flex items-center gap-1.5 transition-colors cursor-pointer"
            title="Open Printable A4 Product Brochure"
          >
            <FileText className="w-3.5 h-3.5 text-blue-200" />
            <span>Sales Brochure</span>
          </a>
          <span className="px-3 py-1.5 rounded-lg bg-[#FDFBF7]/10 text-xs font-bold text-blue-200 border border-white/15">
            Desktop Client v1.0.0
          </span>
        </div>
      </div>
    ) : (
      <div className="p-4 rounded-2xl bg-gradient-to-r from-[#123B70] to-[#1E3A8A] text-white flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-sm border border-blue-900/40">
        <div className="flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-[#FDFBF7] p-1 shrink-0 overflow-hidden shadow-xs">
            <img src="/logo.png" alt="WebRajya Logo" className="w-full h-full object-contain" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-semibold uppercase tracking-wider bg-[#B45309] px-2 py-0.5 rounded text-white">
                Official Apps
              </span>
              <span className="text-xs font-semibold text-white">Get WebRajya for Windows & Mobile</span>
            </div>
            <p className="text-[11px] text-blue-100/80 mt-0.5">
              Download Windows .exe for 0-click silent printing, or install Chrome PWA on mobile/tablet.
            </p>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0 w-full sm:w-auto">
          <a
            href="/brochure.html"
            target="_blank"
            rel="noopener noreferrer"
            className="px-3.5 py-2 bg-[#FDFBF7]/10 hover:bg-[#FDFBF7]/20 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 border border-white/20 transition-colors cursor-pointer"
            title="Open Printable A4 Product Brochure"
          >
            <FileText className="w-4 h-4 text-blue-200" />
            <span>Sales Brochure</span>
          </a>

          <button
            type="button"
            onClick={() => {
              setInstallModalTab(typeof navigator !== 'undefined' && /win/i.test(navigator.userAgent) ? 'windows' : 'pwa');
              setIsInstallModalOpen(true);
            }}
            className="w-full sm:w-auto px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-semibold flex items-center justify-center gap-2 shadow-xs transition-colors shrink-0 cursor-pointer active:scale-95"
          >
            <Download className="w-4 h-4 text-emerald-200" />
            <span>{isInstalled || isStandalone ? 'App Ready • Open Info' : 'Download / Install App'}</span>
          </button>
        </div>
      </div>
    )
  );

  const handleHardwareScanKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!scanStartTimeRef.current) {
      scanStartTimeRef.current = Date.now();
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      const code = hardwareScanInput.trim().replace(/[\s\r\n\t>]+/g, '');
      if (!code) return;
      const speed = scanStartTimeRef.current ? Math.max(1, Date.now() - scanStartTimeRef.current) : 10;
      scanStartTimeRef.current = null;

      // Find matching product in catalog
      const clean = code.toLowerCase();
      const match = products.find(p => {
        const b = (p.barcode || '').trim().toLowerCase();
        const s = (p.sku || '').trim().toLowerCase();
        const alt = (p.alternateBarcodes || []).map(x => x.trim().toLowerCase());
        return b === clean || s === clean || alt.includes(clean);
      });

      if (match) {
        playBeep();
        onToast('success', 'Hardware Scanner Test: Product Matched!', `Found "${match.name}" (${match.sku})`);
      } else {
        playBeep();
        onToast('info', 'Hardware Scanner Test: Code Captured', `Scanned ${code} (${code.length} digits) - No product matched yet.`);
      }

      setLastHardwareScan({
        code,
        length: code.length,
        speedMs: speed,
        matchedProduct: match,
        timestamp: new Date().toLocaleTimeString()
      });
      setHardwareScanInput('');
    }
  };

  const settingCategories = [
    {
      id: 'general' as const,
      group: 'POS & Order Rules',
      title: 'General Settings',
      subtitle: 'Security PIN, tables, KOT, daily tokens, parcel charges, and defaults.',
      icon: <Settings className="w-5 h-5" strokeWidth={1.5} />,
      iconBg: '',
      meta: billingForm.enableTableManagement !== false ? 'Tables ON' : 'Tables OFF',
      details: [
        `PIN Lock: ${billingForm.pinLockEnabled ? 'ON' : 'OFF'}`,
        `KOT: ${billingForm.enableKotSystem === true ? 'ON' : 'OFF'}`,
        `Token: ${billingForm.enableTokenSystem === true ? 'ON' : 'OFF'}`
      ]
    },
    {
      id: 'billing' as const,
      group: 'POS & Order Rules',
      title: 'Invoice & Tax Modes',
      subtitle: 'Default GST vs Simple Cash Memo and WhatsApp receipt format.',
      icon: <Receipt className="w-5 h-5" strokeWidth={1.5} />,
      iconBg: '',
      meta: billingForm.defaultInvoiceType === 'gst' ? 'GST ON' : 'GST OFF',
      details: [
        billingForm.defaultInvoiceType === 'gst' ? 'Tax Invoice' : 'Simple Cash Memo',
        `WhatsApp: ${(billingForm.whatsappFormat || 'text').toUpperCase()}`
      ]
    },
    {
      id: 'print' as const,
      group: 'Printing & Hardware',
      title: 'Print & Paper Settings',
      subtitle: '80mm/58mm/A5 paper, Phone-to-PC remote print, Silent Bridge & bill layout.',
      icon: <Printer className="w-5 h-5" strokeWidth={1.5} />,
      iconBg: '',
      meta: printSettings?.paperSize || '80mm',
      details: [
        `Auto-Cut: ${printSettings?.autoCutPaper !== false ? 'ON' : 'OFF'}`,
        'Phone-to-PC Print',
        'Bill & KOT Layout'
      ]
    },
    {
      id: 'sound' as const,
      group: 'Printing & Hardware',
      title: 'Sound & Audio Effects',
      subtitle: 'Enable or mute tap beeps and cash register chimes at the counter.',
      icon: soundOn ? <Volume2 className="w-5 h-5" strokeWidth={1.5} /> : <VolumeX className="w-5 h-5" strokeWidth={1.5} />,
      iconBg: '',
      meta: soundOn ? 'Sound ON' : 'Muted',
      details: [soundOn ? 'Tap Beep Active' : 'All Sounds Muted', 'Cash Chime']
    },
    {
      id: 'shop' as const,
      group: 'Shop & Staff',
      title: 'Restaurant Profile',
      subtitle: 'Restaurant name, address, phone, GSTIN, UPI ID, bank details & terms.',
      icon: <Store className="w-5 h-5" strokeWidth={1.5} />,
      iconBg: '',
      meta: shopProfile.invoicePrefix || 'INV-',
      details: [shopProfile.shopName || 'My Restaurant', shopProfile.phone || 'Phone not set']
    },
    {
      id: 'staff' as const,
      group: 'Shop & Staff',
      title: 'Staff & Roles',
      subtitle: 'Create Waiter, Cashier, and Manager logins with custom PINs and permissions.',
      icon: <ShieldCheck className="w-5 h-5" strokeWidth={1.5} />,
      iconBg: '',
      meta: 'RBAC',
      details: ['Waiter / Cashier / Manager', 'Section Permissions']
    },
    {
      id: 'backup' as const,
      group: 'System, Data & Help',
      title: 'Local Backup & Restore',
      subtitle: 'Export or restore your full database as a JSON file on this PC.',
      icon: <Download className="w-5 h-5" strokeWidth={1.5} />,
      iconBg: '',
      meta: 'Local Disk',
      details: ['JSON v2.0 Export', '1-Click Restore']
    },
    {
      id: 'shortcuts' as const,
      group: 'System, Data & Help',
      title: 'POS Shortcuts & Hotkeys',
      subtitle: 'Quick keyboard hotkeys for searching dishes, saving, and printing bills.',
      icon: <Keyboard className="w-5 h-5" strokeWidth={1.5} />,
      iconBg: '',
      meta: 'F2 – F11',
      details: ['F2 Search', 'F7 Save • F9 Print']
    },
    {
      id: 'docs' as const,
      group: 'System, Data & Help',
      title: 'User Manual & Installer',
      subtitle: 'Read or download all client guides, backup docs, and Windows .exe installer.',
      icon: <BookOpen className="w-5 h-5" strokeWidth={1.5} />,
      iconBg: '',
      meta: 'Docs + .exe',
      details: ['5 Client Guides', 'Windows Setup']
    }
  ];

  const settingGroups = [
    'POS & Order Rules',
    'Printing & Hardware',
    'Shop & Staff',
    'System, Data & Help'
  ] as const;

  return (
    <div className="max-w-4xl md:max-w-6xl lg:max-w-7xl mx-auto space-y-4 font-sans text-[#1F1B16] pb-24 md:pb-6">
      {/* CASE 1: Main Settings Hub Menu (activeTab === null) */}
      {activeTab === null && (
        <div className="space-y-4 animate-in fade-in duration-150">
          {/* Header Card */}
          <div className="bg-[#FDFBF7] border border-[#1F1B16]/10 rounded-xl p-4 sm:p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <div className="w-10 h-10 rounded-xl bg-[#F7F4EE] border border-[#1F1B16]/10 flex items-center justify-center text-[#5E554A] shrink-0">
                  <Store className="w-5 h-5" strokeWidth={1.5} />
                </div>
                <div>
                  <h2 className="text-[16px] font-semibold text-[#1F1B16]">
                    Settings
                  </h2>
                  <p className="text-[12px] text-[#7B7266] mt-0.5">
                    Restaurant details, billing, printers, and backups
                  </p>
                </div>
              </div>

              {/* Desktop Quick Status Bar */}
              <div className="hidden md:flex items-center gap-2 shrink-0">
                <div className="px-3 py-1.5 rounded-lg bg-[#F7F4EE] border border-[#1F1B16]/10 flex items-center gap-2 text-[12px]">
                  <span className="w-2 h-2 rounded-full bg-[#16A34A]" />
                  <span className="text-[#7B7266]">Billing:</span>
                  <span className="font-medium text-[#1F1B16]">{billingForm.defaultInvoiceType === 'gst' ? 'GST' : 'Simple'}</span>
                </div>
                <div className="px-3 py-1.5 rounded-lg bg-[#F7F4EE] border border-[#1F1B16]/10 flex items-center gap-2 text-[12px]">
                  <Printer className="w-3.5 h-3.5 text-[#7B7266]" strokeWidth={1.5} />
                  <span className="text-[#7B7266]">Printer:</span>
                  <span className="font-medium text-[#1F1B16]">{printSettings?.paperSize || 'A5'}</span>
                </div>
                <div className="px-3 py-1.5 rounded-lg bg-[#F7F4EE] border border-[#1F1B16]/10 flex items-center gap-2 text-[12px]">
                  {soundOn ? <Volume2 className="w-3.5 h-3.5 text-[#5E554A]" strokeWidth={1.5} /> : <VolumeX className="w-3.5 h-3.5 text-[#7B7266]" strokeWidth={1.5} />}
                  <span className="text-[#7B7266]">Audio:</span>
                  <span className="font-medium text-[#1F1B16]">{soundOn ? 'On' : 'Muted'}</span>
                </div>
              </div>
            </div>
          </div>

          {/* ========================================================================= */}
          {/* CATEGORISED SETTINGS HUB (Mobile + Desktop)                               */}
          {/* ========================================================================= */}
          <div className="space-y-6">
            {settingGroups.map((groupName) => {
              const items = settingCategories.filter((c) => c.group === groupName);
              return (
                <div key={groupName} className="space-y-2.5">
                  <div className="flex items-center gap-2 px-1">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[#7B7266]">
                      {groupName}
                    </span>
                    <div className="h-px flex-1 bg-[#1F1B16]/10" />
                  </div>

                  {/* Mobile 1-Column List */}
                  <div className="space-y-2.5 md:hidden">
                    {items.map((cat) => (
                      <div
                        key={cat.id}
                        onClick={() => {
                          if (typeof navigator !== 'undefined' && navigator.vibrate) {
                            try { navigator.vibrate(15); } catch (_) {}
                          }
                          setActiveTab(cat.id);
                        }}
                        className="p-4 bg-[#FDFBF7] hover:bg-[#F7F4EE] border border-[#1F1B16]/12 hover:border-[#B45309]/40 rounded-2xl cursor-pointer transition-colors shadow-2xs hover:shadow-xs active:scale-[0.99] flex items-center justify-between gap-3 group"
                      >
                        <div className="flex items-center gap-3.5 min-w-0">
                          <div className={`w-11 h-11 rounded-xl border flex items-center justify-center shrink-0 shadow-2xs ${cat.iconBg} group-hover:scale-105 transition-transform`}>
                            {cat.icon}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <h3 className="text-sm font-semibold text-[#1F1B16] group-hover:text-[#B45309] transition-colors truncate">
                                {cat.title}
                              </h3>
                              {cat.meta && (
                                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#F7F4EE] text-[#5E554A] border border-[#1F1B16]/15 shrink-0 hidden sm:inline-block">
                                  {cat.meta}
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-[#7B7266] mt-0.5 leading-relaxed line-clamp-1">
                              {cat.subtitle}
                            </p>
                          </div>
                        </div>
                        <div className="w-8 h-8 rounded-lg flex items-center justify-center text-[#7B7266] group-hover:text-[#B45309] group-hover:translate-x-1 transition-colors shrink-0">
                          <ChevronRight className="w-5 h-5" />
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Desktop Cards */}
                  <div className="hidden md:grid md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {items.map((cat) => (
                      <div
                        key={cat.id}
                        onClick={() => setActiveTab(cat.id)}
                        className="p-5 min-h-[168px] bg-[#FDFBF7] hover:bg-[#FDFBF7] border border-[#1F1B16]/10 hover:border-[#1F1B16]/25 rounded-2xl cursor-pointer transition-colors shadow-[0_1px_2px_rgba(0,0,0,0.03)] flex flex-col justify-between gap-4"
                      >
                        <div className="space-y-3">
                          <div className="flex items-center justify-between gap-2">
                            <div className="w-10 h-10 rounded-xl bg-[#F7F4EE] border border-[#1F1B16]/10 flex items-center justify-center shrink-0 text-[#5E554A]">
                              {cat.icon}
                            </div>
                            {cat.meta && (
                              <span className="px-2.5 py-1 rounded-lg bg-[#F7F4EE] border border-[#1F1B16]/10 text-[11px] font-mono font-medium text-[#5E554A]">
                                {cat.meta}
                              </span>
                            )}
                          </div>

                          <div>
                            <h3 className="text-[15px] font-semibold text-[#1F1B16]">
                              {cat.title}
                            </h3>
                            <p className="text-[12px] text-[#7B7266] leading-relaxed mt-1">
                              {cat.subtitle}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-3 border-t border-[#1F1B16]/8">
                          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                            {cat.details?.slice(0, 3).map((d) => (
                              <span
                                key={d}
                                className="text-[11px] text-[#5E554A] bg-[#F7F4EE] px-2 py-0.5 rounded truncate max-w-[140px]"
                              >
                                {d}
                              </span>
                            ))}
                          </div>
                          <ChevronRight className="w-4 h-4 text-[#7B7266] shrink-0" strokeWidth={1.5} />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* CASE 2: Active Sub-Setting Detail (activeTab !== null) */}
      {activeTab !== null && (
        <div className="space-y-4 animate-in fade-in duration-150">
          {/* Top Sticky Navigation Bar with Back Button */}
          <div className="flex items-center justify-between bg-[#FDFBF7] border border-[#1F1B16]/12 rounded-2xl px-4 py-3 shadow-xs sticky top-0 z-20">
            <button
              type="button"
              onClick={() => {
                if (typeof navigator !== 'undefined' && navigator.vibrate) {
                  try { navigator.vibrate(15); } catch (_) {}
                }
                setActiveTab(null);
              }}
              className="flex items-center gap-2 px-3.5 py-1.5 bg-[#F7F4EE] hover:bg-[#EFE9DF] text-[#B45309] rounded-xl text-xs font-semibold transition-colors cursor-pointer shadow-2xs active:scale-95"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back to Settings</span>
            </button>

            {/* Desktop-only Quick Category Switcher (hidden on mobile) */}
            <div className="hidden md:flex items-center gap-1 bg-[#F7F4EE] p-1 rounded-xl border border-[#1F1B16]/10">
              {settingCategories.map((cat) => {
                const isActive = activeTab === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setActiveTab(cat.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-[#FDFBF7] text-[#B45309] shadow-xs border border-[#1F1B16]/15'
                        : 'text-[#7B7266] hover:text-[#1F1B16] hover:bg-[#FDFBF7]/60'
                    }`}
                  >
                    <span className="scale-90">{cat.icon}</span>
                    <span>{cat.title.split(' ')[0]}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-[#1F1B16] uppercase tracking-wider flex items-center gap-1.5">
                {activeTab === 'general' && <><Settings className="w-4 h-4 text-[#B45309]" /> General Settings</>}
                {activeTab === 'staff' && <><ShieldCheck className="w-4 h-4 text-[#7C3AED]" /> Staff & Roles (Admin Panel)</>}
                {activeTab === 'shop' && <><Store className="w-4 h-4 text-[#B45309]" /> Shop Profile</>}
                {activeTab === 'billing' && <><Receipt className="w-4 h-4 text-[#16A34A]" /> Invoice & Tax Modes</>}
                {activeTab === 'print' && <><Printer className="w-4 h-4 text-[#D97706]" /> Print & Paper</>}
                {activeTab === 'backup' && <><Download className="w-4 h-4 text-[#7C3AED]" /> Backup & Restore</>}
                {activeTab === 'sound' && <><Volume2 className="w-4 h-4 text-[#4F46E5]" /> Sound & Audio</>}
                {activeTab === 'shortcuts' && <><Keyboard className="w-4 h-4 text-[#B45309]" /> POS Shortcuts & Hotkeys</>}
                {activeTab === 'docs' && <><BookOpen className="w-4 h-4 text-[#5E554A]" /> User Manual &amp; Installer</>}
              </span>
            </div>
          </div>

          {/* Form Container */}
          <div className="bg-[#FDFBF7] border border-[#1F1B16]/12 rounded-2xl p-4 sm:p-6 text-xs shadow-xs">
        {/* 0. GENERAL SETTINGS (ALL TOGGLES IN LIST FORM) */}
        {activeTab === 'general' && (
          <div className="max-w-4xl space-y-4">
            <div className="border-b border-[#1F1B16]/12 pb-2">
              <h3 className="text-sm font-semibold text-[#1F1B16] uppercase tracking-wider">
                General Settings — All Controls & ON/OFF Toggles
              </h3>
              <p className="text-xs text-[#7B7266] mt-0.5">
                All billing rules, stock restrictions, SP sync, and POS toggles in one list. Changes sync automatically to Supabase.
              </p>
            </div>

            <div className="bg-[#FDFBF7] border border-[#1F1B16]/12 rounded-xl divide-y divide-[#1F1B16]/10 shadow-2xs overflow-hidden">
              <div className="px-4 py-2 bg-[#F7F4EE] text-[11px] font-bold uppercase tracking-wider text-[#7B7266]">
                1. Sync &amp; Security
              </div>
              {/* Online Cloud Sync Mode (Always Online) */}
              <div className="px-4 py-3.5 flex flex-wrap items-center justify-between gap-4 bg-emerald-50/40">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <Wifi className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span className="text-sm font-semibold text-[#1F1B16]">
                      Cloud Sync Mode (Supabase)
                    </span>
                    <span className="text-[10px] px-2 py-0.5 rounded-full font-bold uppercase bg-emerald-100 text-emerald-800 border border-emerald-200">
                      Online Only
                    </span>
                  </div>
                  <p className="text-xs text-[#7B7266] mt-0.5">
                    Always connected to Supabase for live multi-device billing, menu, and order sync.
                  </p>
                </div>
              </div>

              {/* PIN Lock Protection Row */}
              <div className="px-4 py-3.5 flex flex-wrap items-center justify-between gap-4 bg-[#F7F4EE]/70">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <Lock className="w-4 h-4 text-[#B45309] shrink-0" />
                    <span className="text-sm font-semibold text-[#1F1B16]">
                      PIN Lock (Products, Stock & Settings)
                    </span>
                    <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold uppercase ${
                      billingForm.pinLockEnabled && billingForm.adminPinHash
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : 'bg-slate-100 text-slate-600 border border-slate-200'
                    }`}>
                      {billingForm.pinLockEnabled && billingForm.adminPinHash ? 'ON (Locked)' : 'OFF'}
                    </span>
                  </div>
                  <p className="text-xs text-[#7B7266] mt-0.5">
                    Require your admin PIN every time someone opens Products, Stock, or Settings.
                  </p>
                </div>
                <div className="flex items-center gap-2.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setCurrentPinInput('');
                      setNewPinInput('');
                      setConfirmPinInput('');
                      setPinFormError('');
                      setIsSetPinModalOpen(true);
                    }}
                    className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#FDFBF7] border border-[#1F1B16]/15 text-[#1F1B16] hover:bg-slate-50 cursor-pointer"
                  >
                    {billingForm.adminPinHash ? 'Change PIN' : 'Set PIN'}
                  </button>
                  <label className="relative inline-flex items-center cursor-pointer shrink-0">
                    <input
                      type="checkbox"
                      checked={Boolean(billingForm.pinLockEnabled && billingForm.adminPinHash)}
                      onChange={(e) => {
                        const nextChecked = e.target.checked;
                        if (nextChecked) {
                          if (!billingForm.adminPinHash) {
                            setCurrentPinInput('');
                            setNewPinInput('');
                            setConfirmPinInput('');
                            setPinFormError('');
                            setIsSetPinModalOpen(true);
                            return;
                          }
                          handleToggleBillingSetting('pinLockEnabled', true);
                        } else {
                          if (billingForm.adminPinHash) {
                            setPendingPinDisable(true);
                          } else {
                            handleToggleBillingSetting('pinLockEnabled', false);
                          }
                        }
                      }}
                      className="sr-only peer"
                    />
                    <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-[#FDFBF7] after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-colors peer-checked:bg-[#B45309]"></div>
                  </label>
                </div>
              </div>

              {/* Admin Login Password Row */}
              <div className="px-4 py-3.5 flex flex-wrap items-center justify-between gap-4 bg-[#FAF5FF]/60">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-[#7C3AED] shrink-0" />
                    <span className="text-sm font-semibold text-[#1F1B16]">
                      Admin Login Password
                    </span>
                    <span className="text-[10px] px-2 py-0.5 rounded-full font-bold uppercase bg-purple-50 text-purple-700 border border-purple-200">
                      {billingForm.adminPasswordHash ? 'Custom Set' : 'Default'}
                    </span>
                  </div>
                  <p className="text-xs text-[#7B7266] mt-0.5">
                    Change the password used by Admin to sign in to WebRajya Invoice. Syncs across all devices.
                  </p>
                </div>
                <div className="flex items-center gap-2.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setCurrentAdminPwd('');
                      setNewAdminPwd('');
                      setConfirmAdminPwd('');
                      setAdminPwdError('');
                      setIsAdminPwdModalOpen(true);
                    }}
                    className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#FDFBF7] border border-[#1F1B16]/15 text-[#1F1B16] hover:bg-slate-50 cursor-pointer"
                  >
                    Change Admin Password
                  </button>
                </div>
              </div>

              <div className="px-4 py-2 bg-[#F7F4EE] text-[11px] font-bold uppercase tracking-wider text-[#7B7266]">
                2. Restaurant &amp; Order Flow
              </div>
              {[
                {
                  key: 'enableTableManagement' as const,
                  title: 'Table Management (Dining Floor & Tables)',
                  desc: 'Show the Tables tab and Dine-In table selection on the Order / POS screen.',
                  checked: billingForm.enableTableManagement !== false,
                  onLabel: 'ON',
                  offLabel: 'OFF'
                },
                {
                  key: 'enableKotSystem' as const,
                  title: 'KOT System (Kitchen Order Tickets)',
                  desc: 'Enable KOT button, Send to kitchen, Kitchen Display, and KOT printing.',
                  checked: billingForm.enableKotSystem === true,
                  onLabel: 'ON',
                  offLabel: 'OFF'
                },
                {
                  key: 'enableTokenSystem' as const,
                  title: 'Daily Token System (Starts from 1 Each Day)',
                  desc: 'Assigns a sequential token number (#1, #2, #3...) to orders & bills and prints it on receipts & KOTs. Resets to 1 automatically every day.',
                  checked: billingForm.enableTokenSystem === true,
                  onLabel: 'ON',
                  offLabel: 'OFF'
                },
                {
                  key: 'enableTableQrOrdering' as const,
                  title: 'Table QR Digital Menu & Self-Ordering',
                  desc: 'Show printable Table QR codes in Tables and let dine-in customers scan to browse the menu and place orders straight into Phone Orders.',
                  checked: billingForm.enableTableQrOrdering === true,
                  onLabel: 'ON',
                  offLabel: 'OFF'
                },
                {
                  key: 'autoPrintOnPaymentSelect' as const,
                  title: '1-Tap Payment Auto-Print (KOT & Bill)',
                  desc: 'Tapping Cash, UPI, or Card immediately prints KOT + Bill and disables the separate Print bill button.',
                  checked: billingForm.autoPrintOnPaymentSelect === true,
                  onLabel: 'ON',
                  offLabel: 'OFF'
                }
              ].map((item) => (
                <div key={item.key} className="px-4 py-3.5 flex items-center justify-between gap-4 hover:bg-[#F7F4EE] transition-colors">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-[#1F1B16]">{item.title}</span>
                      <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold uppercase ${
                        item.checked
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : 'bg-slate-100 text-slate-600 border border-slate-200'
                      }`}>
                        {item.checked ? item.onLabel : item.offLabel}
                      </span>
                    </div>
                    <p className="text-xs text-[#7B7266] mt-0.5">{item.desc}</p>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer shrink-0">
                    <input
                      type="checkbox"
                      checked={item.checked}
                      onChange={(e) => handleToggleBillingSetting(item.key, e.target.checked)}
                      className="sr-only peer"
                    />
                    <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-[#FDFBF7] after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-colors peer-checked:bg-[#B45309]"></div>
                  </label>
                </div>
              ))}

              <div className="px-4 py-2 bg-[#F7F4EE] text-[11px] font-bold uppercase tracking-wider text-[#7B7266]">
                3. Packing &amp; Delivery Charges
              </div>
              {/* Two Editable Parcel Charge Options (1 Plate / 2 Plates) */}
              <div className="px-4 py-3.5 flex flex-wrap items-center justify-between gap-4 hover:bg-[#F7F4EE] transition-colors">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-semibold text-[#1F1B16]">Parcel Charge Options (1 Plate / 2 Plates)</span>
                    <span className="text-[10px] px-2 py-0.5 rounded-full font-bold uppercase bg-amber-50 text-amber-800 border border-amber-200">
                      ₹{Math.max(0, Number(billingForm.parcelCharge1Plate ?? 5))} / ₹{Math.max(0, Number(billingForm.parcelCharge2Plates ?? 10))}
                    </span>
                  </div>
                  <p className="text-xs text-[#7B7266] mt-0.5">
                    Two editable parcel charges shown on the POS order screen (e.g. ₹5 for 1 plate, ₹10 for 2 plates).
                  </p>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <label className="flex items-center gap-1.5 text-xs font-semibold text-[#5E554A]">
                    <span>1 Plate ₹</span>
                    <input
                      type="number"
                      min={0}
                      step={1}
                      value={billingForm.parcelCharge1Plate ?? 5}
                      onChange={(e) => {
                        const val = Math.max(0, Number(e.target.value) || 0);
                        handleToggleBillingSetting('parcelCharge1Plate', val);
                      }}
                      className="w-20 px-2.5 py-1.5 rounded-lg border border-[#1F1B16]/15 text-sm font-mono font-bold text-[#1F1B16] text-right focus:outline-none focus:border-[#B45309]"
                    />
                  </label>
                  <label className="flex items-center gap-1.5 text-xs font-semibold text-[#5E554A]">
                    <span>2 Plates ₹</span>
                    <input
                      type="number"
                      min={0}
                      step={1}
                      value={billingForm.parcelCharge2Plates ?? 10}
                      onChange={(e) => {
                        const val = Math.max(0, Number(e.target.value) || 0);
                        handleToggleBillingSetting('parcelCharge2Plates', val);
                      }}
                      className="w-20 px-2.5 py-1.5 rounded-lg border border-[#1F1B16]/15 text-sm font-mono font-bold text-[#1F1B16] text-right focus:outline-none focus:border-[#B45309]"
                    />
                  </label>
                </div>
              </div>

              {/* Delivery Packing Charge (₹) Row */}
              <div className="px-4 py-3.5 flex flex-wrap items-center justify-between gap-4 hover:bg-[#F7F4EE] transition-colors">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-[#1F1B16]">Delivery Packing Charge (₹)</span>
                    <span className="text-[10px] px-2 py-0.5 rounded-full font-bold uppercase bg-amber-50 text-amber-800 border border-amber-200">
                      ₹{Math.max(0, Number(billingForm.deliveryPackingCharge ?? 10))}
                    </span>
                  </div>
                  <p className="text-xs text-[#7B7266] mt-0.5">
                    Automatically added to every Delivery order. Set to 0 to disable packing charges.
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-xs font-bold text-[#5E554A]">₹</span>
                  <input
                    type="number"
                    min={0}
                    step={1}
                    value={billingForm.deliveryPackingCharge ?? 10}
                    onChange={(e) => {
                      const val = Math.max(0, Number(e.target.value) || 0);
                      handleToggleBillingSetting('deliveryPackingCharge', val);
                    }}
                    className="w-24 px-3 py-1.5 rounded-lg border border-[#1F1B16]/15 text-sm font-mono font-bold text-[#1F1B16] text-right focus:outline-none focus:border-[#B45309]"
                  />
                </div>
              </div>

              <div className="px-4 py-2 bg-[#F7F4EE] text-[11px] font-bold uppercase tracking-wider text-[#7B7266]">
                4. Defaults &amp; Audio
              </div>
              {/* Default Invoice Type Row */}
              <div className="px-4 py-3.5 flex items-center justify-between gap-4 hover:bg-[#F7F4EE] transition-colors">
                <div>
                  <div className="text-sm font-semibold text-[#1F1B16]">Default Invoice Mode</div>
                  <p className="text-xs text-[#7B7266] mt-0.5">Choose whether new bills start in GST Tax Invoice or Simple Cash Bill mode.</p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleToggleBillingSetting('defaultInvoiceType', 'gst')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                      billingForm.defaultInvoiceType === 'gst'
                        ? 'bg-[#B45309] text-white'
                        : 'bg-slate-100 text-[#5E554A] hover:bg-slate-200'
                    }`}
                  >
                    GST
                  </button>
                  <button
                    type="button"
                    onClick={() => handleToggleBillingSetting('defaultInvoiceType', 'simple')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                      billingForm.defaultInvoiceType === 'simple'
                        ? 'bg-[#B45309] text-white'
                        : 'bg-slate-100 text-[#5E554A] hover:bg-slate-200'
                    }`}
                  >
                    Simple
                  </button>
                </div>
              </div>

              {/* WhatsApp Format Row */}
              <div className="px-4 py-3.5 flex items-center justify-between gap-4 hover:bg-[#F7F4EE] transition-colors">
                <div>
                  <div className="text-sm font-semibold text-[#1F1B16]">WhatsApp Receipt Format</div>
                  <p className="text-xs text-[#7B7266] mt-0.5">Format sent when sharing bills on WhatsApp.</p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {(['text', 'pdf', 'image'] as const).map((fmt) => (
                    <button
                      key={fmt}
                      type="button"
                      onClick={() => handleToggleBillingSetting('whatsappFormat', fmt)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold uppercase cursor-pointer transition-colors ${
                        billingForm.whatsappFormat === fmt
                          ? 'bg-[#B45309] text-white'
                          : 'bg-slate-100 text-[#5E554A] hover:bg-slate-200'
                      }`}
                    >
                      {fmt}
                    </button>
                  ))}
                </div>
              </div>

              {/* Sound Effects Row */}
              <div className="px-4 py-3.5 flex items-center justify-between gap-4 hover:bg-[#F7F4EE] transition-colors">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-[#1F1B16]">POS Sound & Beep Effects</span>
                    <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold uppercase ${
                      soundOn
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : 'bg-slate-100 text-slate-600 border border-slate-200'
                    }`}>
                      {soundOn ? 'ON' : 'OFF'}
                    </span>
                  </div>
                  <p className="text-xs text-[#7B7266] mt-0.5">Audio feedback for barcode scans, item adds, and checkout chimes.</p>
                </div>
                <label className="relative inline-flex items-center cursor-pointer shrink-0">
                  <input
                    type="checkbox"
                    checked={soundOn}
                    onChange={(e) => {
                      const nextState = e.target.checked;
                      setSoundEnabled(nextState);
                      setSoundOn(nextState);
                      void handleToggleBillingSetting('soundEnabled', nextState);
                      if (nextState) playBeep();
                      onToast('info', 'Sound Settings', nextState ? 'Audio feedback enabled' : 'Audio muted');
                    }}
                    className="sr-only peer"
                  />
                  <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-[#FDFBF7] after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-colors peer-checked:bg-[#B45309]"></div>
                </label>
              </div>

              {/* Mobile-Only Dark Mode Row */}
              <div className="px-4 py-3.5 flex items-center justify-between gap-4 hover:bg-[#F7F4EE] transition-colors">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-semibold text-[#1F1B16]">Mobile Dark Mode (Phone Only)</span>
                    <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold uppercase ${
                      mobileDark
                        ? 'bg-amber-100 text-[#B45309] border border-amber-300'
                        : 'bg-slate-100 text-slate-600 border border-slate-200'
                    }`}>
                      {mobileDark ? 'DARK ON' : 'LIGHT'}
                    </span>
                  </div>
                  <p className="text-xs text-[#7B7266] mt-0.5">
                    Applies dark theme only on mobile phones (&lt; 768px). Desktop Counter PC stays light.
                  </p>
                </div>
                <label className="relative inline-flex items-center cursor-pointer shrink-0">
                  <input
                    type="checkbox"
                    checked={mobileDark}
                    onChange={(e) => {
                      const next = e.target.checked;
                      setMobileDarkModeEnabled(next);
                      setMobileDark(next);
                      onToast(
                        'success',
                        next ? 'Mobile Dark Mode ON' : 'Mobile Dark Mode OFF',
                        next ? 'Dark theme enabled on phone screens.' : 'Light theme restored on phone screens.',
                        true
                      );
                    }}
                    className="sr-only peer"
                  />
                  <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-[#FDFBF7] after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-colors peer-checked:bg-[#B45309]"></div>
                </label>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'staff' && (
          <StaffRolesPanel onToast={onToast} />
        )}

        {activeTab === 'shop' && (
          <form onSubmit={handleSaveShopProfile} className="max-w-3xl space-y-4">
            <div className="flex items-center justify-between border-b border-[#1F1B16]/12 pb-2">
              <div>
                <h3 className="text-sm font-semibold text-[#1F1B16] uppercase tracking-wider">
                  Retail Shop Details & Invoice Header
                </h3>
                <p className="text-[11px] text-[#7B7266] mt-0.5">
                  Fields marked with <strong className="text-red-600 font-semibold">* (Compulsory)</strong> in red must be filled. All others are optional.
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {saveStatus === 'saving' && (
                  <span className="flex items-center gap-1 text-[11px] font-bold text-[#B45309] bg-[#F7F4EE] border border-[#BFDBFE] px-2.5 py-0.5 rounded-full animate-pulse">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#B45309]"></span>
                    Saving...
                  </span>
                )}
                {saveStatus === 'saved' && (
                  <span className="flex items-center gap-1 text-[11px] font-bold text-[#15803D] bg-[#F0FDF4] border border-[#BBF7D0] px-2.5 py-0.5 rounded-full transition-colors">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#16A34A]" />
                    Auto-saved
                  </span>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 sm:gap-4">
              <div className="col-span-1 sm:col-span-2">
                <label className="block text-xs font-bold text-[#1F1B16] mb-1">
                  Shop Name <span className="text-red-600 font-semibold text-sm">*</span> <span className="text-red-600 text-[10px] font-semibold uppercase tracking-wider">(Compulsory)</span>
                </label>
                <input
                  type="text"
                  required
                  value={profileForm.shopName}
                  onChange={(e) => handleProfileChange('shopName', e.target.value)}
                  onBlur={handleProfileBlur}
                  placeholder="e.g. WebRajya Retail Store"
                  className={`w-full px-3 py-2 bg-[#FDFBF7] rounded-lg text-[#1F1B16] focus:outline-none font-bold text-sm border transition-colors ${
                    !profileForm.shopName.trim()
                      ? 'border-red-400 focus:border-red-600 focus:ring-1 focus:ring-red-400 bg-red-50/15'
                      : 'border-[#1F1B16]/12 focus:border-[#B45309]'
                  }`}
                />
                {profileErrors.shopName && <p className="text-[#B91C1C] text-[11px] font-mono mt-0.5 font-bold">{profileErrors.shopName}</p>}
              </div>

              <div className="col-span-1 sm:col-span-2">
                <label className="block text-xs font-bold text-[#1F1B16] mb-1">
                  Tagline / Subheading <span className="text-[#7B7266] text-[11px] font-normal">(Optional)</span>
                </label>
                <input
                  type="text"
                  value={profileForm.tagline}
                  onChange={(e) => handleProfileChange('tagline', e.target.value)}
                  onBlur={handleProfileBlur}
                  placeholder="e.g. Mens Clothing & Retail Store"
                  className="w-full px-3 py-2 bg-[#FDFBF7] border border-[#1F1B16]/12 rounded-lg text-[#1F1B16] focus:outline-none focus:border-[#B45309]"
                />
              </div>

              <div className="col-span-1 sm:col-span-2">
                <label className="block text-xs font-bold text-[#1F1B16] mb-1">
                  Address <span className="text-red-600 font-semibold text-sm">*</span> <span className="text-red-600 text-[10px] font-semibold uppercase tracking-wider">(Compulsory)</span>
                </label>
                <textarea
                  rows={2}
                  required
                  value={profileForm.address}
                  onChange={(e) => handleProfileChange('address', e.target.value)}
                  onBlur={handleProfileBlur}
                  placeholder="Shop No., Market / Street, City, State - PIN"
                  className={`w-full px-3 py-2 bg-[#FDFBF7] rounded-lg text-[#1F1B16] focus:outline-none border transition-colors ${
                    !profileForm.address.trim()
                      ? 'border-red-400 focus:border-red-600 focus:ring-1 focus:ring-red-400 bg-red-50/15'
                      : 'border-[#1F1B16]/12 focus:border-[#B45309]'
                  }`}
                />
                {profileErrors.address && <p className="text-[#B91C1C] text-[11px] font-mono mt-0.5 font-bold">{profileErrors.address}</p>}
              </div>

              <div>
                <label className="block text-xs font-bold text-[#1F1B16] mb-1">
                  Phone Number <span className="text-red-600 font-semibold text-sm">*</span> <span className="text-red-600 text-[10px] font-semibold uppercase tracking-wider">(Compulsory)</span>
                </label>
                <input
                  type="text"
                  required
                  value={profileForm.phone}
                  onChange={(e) => handleProfileChange('phone', e.target.value)}
                  onBlur={handleProfileBlur}
                  placeholder="e.g. 9425174721 or +91 94251 74721"
                  className={`w-full px-3 py-2 bg-[#FDFBF7] rounded-lg text-[#1F1B16] focus:outline-none font-mono border transition-colors ${
                    !profileForm.phone.trim()
                      ? 'border-red-400 focus:border-red-600 focus:ring-1 focus:ring-red-400 bg-red-50/15'
                      : 'border-[#1F1B16]/12 focus:border-[#B45309]'
                  }`}
                />
                {profileErrors.phone && <p className="text-[#B91C1C] text-[11px] font-mono mt-0.5 font-bold">{profileErrors.phone}</p>}
              </div>

              <div>
                <label className="block text-xs font-bold text-[#1F1B16] mb-1">
                  GSTIN (15 Digits) <span className="text-[#7B7266] text-[11px] font-normal">(Optional for Non-GST)</span>
                </label>
                <input
                  type="text"
                  value={profileForm.gstin}
                  onChange={(e) => handleProfileChange('gstin', e.target.value.toUpperCase())}
                  onBlur={handleProfileBlur}
                  placeholder="e.g. 23AAAAA0000A1Z5 (Leave blank if non-GST)"
                  className="w-full px-3 py-2 bg-[#FDFBF7] border border-[#1F1B16]/12 rounded-lg text-[#1F1B16] focus:outline-none focus:border-[#B45309] uppercase font-bold text-[#B45309] font-mono"
                />
                {profileErrors.gstin && <p className="text-[#B91C1C] text-[11px] font-mono mt-0.5 font-bold">{profileErrors.gstin}</p>}
              </div>

              <div>
                <label className="block text-xs font-bold text-[#1F1B16] mb-1">
                  State / Union Territory <span className="text-[#7B7266] text-[11px] font-normal">(Optional)</span>
                </label>
                <input
                  type="text"
                  value={profileForm.state || ''}
                  onChange={(e) => handleProfileChange('state', e.target.value)}
                  onBlur={handleProfileBlur}
                  placeholder="e.g. Madhya Pradesh (23)"
                  className="w-full px-3 py-2 bg-[#FDFBF7] border border-[#1F1B16]/12 rounded-lg text-[#1F1B16] focus:outline-none focus:border-[#B45309]"
                />
                {profileErrors.state && <p className="text-[#B91C1C] text-[11px] font-mono mt-0.5 font-bold">{profileErrors.state}</p>}
              </div>

              <div>
                <label className="block text-xs font-bold text-[#1F1B16] mb-1">
                  Pincode <span className="text-[#7B7266] text-[11px] font-normal">(Optional)</span>
                </label>
                <input
                  type="text"
                  value={profileForm.pincode || ''}
                  onChange={(e) => handleProfileChange('pincode', e.target.value)}
                  onBlur={handleProfileBlur}
                  placeholder="e.g. 480661"
                  className="w-full px-3 py-2 bg-[#FDFBF7] border border-[#1F1B16]/12 rounded-lg text-[#1F1B16] focus:outline-none focus:border-[#B45309] font-mono"
                />
                {profileErrors.pincode && <p className="text-[#B91C1C] text-[11px] font-mono mt-0.5 font-bold">{profileErrors.pincode}</p>}
              </div>

              <div>
                <label className="block text-xs font-bold text-[#1F1B16] mb-1">
                  Invoice Number Prefix <span className="text-red-600 font-semibold text-sm">*</span> <span className="text-red-600 text-[10px] font-semibold uppercase tracking-wider">(Compulsory)</span>
                </label>
                <input
                  type="text"
                  required
                  value={profileForm.invoicePrefix}
                  onChange={(e) => handleProfileChange('invoicePrefix', e.target.value)}
                  onBlur={handleProfileBlur}
                  placeholder="e.g. CTC- or INV-"
                  className={`w-full px-3 py-2 bg-[#FDFBF7] rounded-lg text-[#1F1B16] focus:outline-none font-mono border transition-colors ${
                    !profileForm.invoicePrefix.trim()
                      ? 'border-red-400 focus:border-red-600 focus:ring-1 focus:ring-red-400 bg-red-50/15'
                      : 'border-[#1F1B16]/12 focus:border-[#B45309]'
                  }`}
                />
                {profileErrors.invoicePrefix && <p className="text-[#B91C1C] text-[11px] font-mono mt-0.5 font-bold">{profileErrors.invoicePrefix}</p>}
              </div>

              <div>
                <label className="block text-xs font-bold text-[#1F1B16] mb-1">
                  UPI Payment ID (for Invoice QR) <span className="text-[#7B7266] text-[11px] font-normal">(Optional)</span>
                </label>
                <input
                  type="text"
                  value={profileForm.upiId}
                  onChange={(e) => handleProfileChange('upiId', e.target.value)}
                  onBlur={handleProfileBlur}
                  className="w-full px-3 py-2 bg-[#FDFBF7] border border-[#1F1B16]/12 rounded-lg text-[#1F1B16] focus:outline-none focus:border-[#B45309] font-mono"
                  placeholder="e.g. yourshop@upi or 9876543210@paytm"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#1F1B16] mb-1">
                  Bank Name <span className="text-[#7B7266] text-[11px] font-normal">(Optional)</span>
                </label>
                <input
                  type="text"
                  value={profileForm.bankName}
                  onChange={(e) => handleProfileChange('bankName', e.target.value)}
                  onBlur={handleProfileBlur}
                  placeholder="e.g. State Bank of India"
                  className="w-full px-3 py-2 bg-[#FDFBF7] border border-[#1F1B16]/12 rounded-lg text-[#1F1B16] focus:outline-none focus:border-[#B45309]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#1F1B16] mb-1">
                  Bank Account Number <span className="text-[#7B7266] text-[11px] font-normal">(Optional)</span>
                </label>
                <input
                  type="text"
                  value={profileForm.accountNo}
                  onChange={(e) => handleProfileChange('accountNo', e.target.value)}
                  onBlur={handleProfileBlur}
                  placeholder="e.g. 34567890123"
                  className="w-full px-3 py-2 bg-[#FDFBF7] border border-[#1F1B16]/12 rounded-lg text-[#1F1B16] focus:outline-none focus:border-[#B45309] font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#1F1B16] mb-1">
                  IFSC Code <span className="text-[#7B7266] text-[11px] font-normal">(Optional)</span>
                </label>
                <input
                  type="text"
                  value={profileForm.ifscCode || ''}
                  onChange={(e) => handleProfileChange('ifscCode', e.target.value.toUpperCase())}
                  onBlur={handleProfileBlur}
                  className="w-full px-3 py-2 bg-[#FDFBF7] border border-[#1F1B16]/12 rounded-lg text-[#1F1B16] focus:outline-none focus:border-[#B45309] font-mono uppercase"
                  placeholder="e.g. SBIN0001234"
                />
              </div>
            </div>

            <div className="pt-4 border-t border-[#1F1B16]/12 flex items-center justify-between">
              <button
                type="submit"
                disabled={saveStatus === 'saving'}
                className={`px-5 py-2.5 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer disabled:opacity-60 ${
                  saveStatus === 'saved'
                    ? 'bg-[#15803D] hover:bg-[#166534]'
                    : saveStatus === 'error'
                    ? 'bg-red-600 hover:bg-red-700'
                    : 'bg-[#B45309] hover:bg-[#92400E]'
                }`}
              >
                {saveStatus === 'saved' ? (
                  <>
                    <CheckCircle2 className="w-4 h-4" /> Saved to Database
                  </>
                ) : saveStatus === 'saving' ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" /> Saving...
                  </>
                ) : saveStatus === 'error' ? (
                  <>
                    <Save className="w-4 h-4" /> Not Saved — Retry
                  </>
                ) : (
                  <>
                    <Save className="w-4 h-4" /> Save Shop Profile
                  </>
                )}
              </button>
              <span className="text-[11px] text-[#7B7266]">
                {saveStatus === 'saved'
                  ? 'All shop profile changes are saved in Supabase.'
                  : saveStatus === 'error'
                  ? 'Save failed — check internet/Supabase connection.'
                  : 'Tap Save Shop Profile to save changes to database.'}
              </span>
            </div>
          </form>
        )}

        {activeTab === 'billing' && (
          <div className="max-w-3xl space-y-6">
            <div>
              <div className="flex items-center justify-between border-b border-[#1F1B16]/12 pb-2 mb-3">
                <h3 className="text-sm font-semibold text-[#1F1B16] uppercase tracking-wider">
                  Default Counter Document Mode
                </h3>
                <span className="flex items-center gap-1 text-[11px] font-bold text-[#15803D] bg-[#F0FDF4] border border-[#BBF7D0] px-2.5 py-0.5 rounded-full">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#16A34A]" /> Auto-saved
                </span>
              </div>
              <p className="text-xs text-[#7B7266] mb-3">
                Choose the primary document mode pre-selected every time you open the billing counter.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* GST Tax Invoice Card */}
                <div
                  onClick={() => handleToggleBillingSetting('defaultInvoiceType', 'gst')}
                  className={`p-4 rounded-xl border-2 cursor-pointer transition-colors flex flex-col justify-between ${
                    billingForm.defaultInvoiceType === 'gst'
                      ? 'border-[#15803D] bg-[#F0FDF4] shadow-xs ring-2 ring-[#15803D]/20'
                      : 'border-[#1F1B16]/12 bg-[#FDFBF7] hover:border-[#94A3B8] hover:bg-[#F7F4EE]'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2">
                        <Receipt className={`w-5 h-5 ${billingForm.defaultInvoiceType === 'gst' ? 'text-[#15803D]' : 'text-[#7B7266]'}`} />
                        <span className="font-semibold text-sm text-[#1F1B16]">GST Tax Invoice (Rule 46)</span>
                      </div>
                      {billingForm.defaultInvoiceType === 'gst' && (
                        <CheckCircle2 className="w-5 h-5 text-[#15803D]" />
                      )}
                    </div>
                    <p className="text-xs text-[#5E554A] leading-relaxed">
                      Official tax bill with CGST + SGST or IGST tax calculations, HSN summaries, and GSTR-1 compliance.
                    </p>
                  </div>
                </div>

                {/* Simple Retail Cash Memo Card */}
                <div
                  onClick={() => handleToggleBillingSetting('defaultInvoiceType', 'simple')}
                  className={`p-4 rounded-xl border-2 cursor-pointer transition-colors flex flex-col justify-between ${
                    billingForm.defaultInvoiceType === 'simple'
                      ? 'border-[#B45309] bg-[#F7F4EE] shadow-xs ring-2 ring-[#2563EB]/20'
                      : 'border-[#1F1B16]/12 bg-[#FDFBF7] hover:border-[#94A3B8] hover:bg-[#F7F4EE]'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2">
                        <ShoppingBag className={`w-5 h-5 ${billingForm.defaultInvoiceType === 'simple' ? 'text-[#B45309]' : 'text-[#7B7266]'}`} />
                        <span className="font-semibold text-sm text-[#1F1B16]">Simple Retail Cash Memo</span>
                      </div>
                      {billingForm.defaultInvoiceType === 'simple' && (
                        <CheckCircle2 className="w-5 h-5 text-[#B45309]" />
                      )}
                    </div>
                    <p className="text-xs text-[#5E554A] leading-relaxed">
                      Clean and fast retail cash memo without GST percentages or HSN clutter. Ideal for fast counter walk-ins.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* WhatsApp & Digital Bill Dispatch Settings */}
            <div>
              <div className="border-b border-[#1F1B16]/12 pb-2 mb-3">
                <h3 className="text-sm font-semibold text-[#1F1B16] uppercase tracking-wider flex items-center gap-2">
                  <MessageCircle className="w-4 h-4 text-[#16A34A]" />
                  WhatsApp & Digital Bill Dispatch
                </h3>
              </div>
              <p className="text-xs text-[#7B7266] mb-3">
                Select what format is dispatched when clicking the WhatsApp button at the counter or in mobile checkout.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {/* 1. Text Message */}
                <div
                  onClick={() => handleToggleBillingSetting('whatsappFormat', 'text')}
                  className={`p-3.5 rounded-xl border-2 cursor-pointer transition-colors flex flex-col justify-between ${
                    (billingForm.whatsappFormat || 'text') === 'text'
                      ? 'border-[#16A34A] bg-[#F0FDF4] shadow-xs ring-2 ring-[#16A34A]/20'
                      : 'border-[#1F1B16]/12 bg-[#FDFBF7] hover:border-[#94A3B8] hover:bg-[#F7F4EE]'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <div className="flex items-center gap-2">
                        <MessageCircle className={`w-4 h-4 ${(billingForm.whatsappFormat || 'text') === 'text' ? 'text-[#16A34A]' : 'text-[#7B7266]'}`} />
                        <span className="font-semibold text-xs text-[#1F1B16]">Text Message</span>
                      </div>
                      {(billingForm.whatsappFormat || 'text') === 'text' && (
                        <CheckCircle2 className="w-4 h-4 text-[#16A34A]" />
                      )}
                    </div>
                    <p className="text-[11px] text-[#5E554A] leading-relaxed">
                      Instant itemized bill text summary prefilled in customer chat. Zero data download required for customer.
                    </p>
                  </div>
                </div>

                {/* 2. PDF Document */}
                <div
                  onClick={() => handleToggleBillingSetting('whatsappFormat', 'pdf')}
                  className={`p-3.5 rounded-xl border-2 cursor-pointer transition-colors flex flex-col justify-between ${
                    billingForm.whatsappFormat === 'pdf'
                      ? 'border-[#B45309] bg-[#F7F4EE] shadow-xs ring-2 ring-[#2563EB]/20'
                      : 'border-[#1F1B16]/12 bg-[#FDFBF7] hover:border-[#94A3B8] hover:bg-[#F7F4EE]'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <div className="flex items-center gap-2">
                        <FileText className={`w-4 h-4 ${billingForm.whatsappFormat === 'pdf' ? 'text-[#B45309]' : 'text-[#7B7266]'}`} />
                        <span className="font-semibold text-xs text-[#1F1B16]">PDF Invoice</span>
                      </div>
                      {billingForm.whatsappFormat === 'pdf' && (
                        <CheckCircle2 className="w-4 h-4 text-[#B45309]" />
                      )}
                    </div>
                    <p className="text-[11px] text-[#5E554A] leading-relaxed">
                      Generates a formal GST Tax Invoice or Thermal Receipt PDF attached directly via Web Share API or download.
                    </p>
                  </div>
                </div>

                {/* 3. Receipt Image */}
                <div
                  onClick={() => handleToggleBillingSetting('whatsappFormat', 'image')}
                  className={`p-3.5 rounded-xl border-2 cursor-pointer transition-colors flex flex-col justify-between ${
                    billingForm.whatsappFormat === 'image'
                      ? 'border-[#7C3AED] bg-[#F5F3FF] shadow-xs ring-2 ring-[#7C3AED]/20'
                      : 'border-[#1F1B16]/12 bg-[#FDFBF7] hover:border-[#94A3B8] hover:bg-[#F7F4EE]'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <div className="flex items-center gap-2">
                        <ImageIcon className={`w-4 h-4 ${billingForm.whatsappFormat === 'image' ? 'text-[#7C3AED]' : 'text-[#7B7266]'}`} />
                        <span className="font-semibold text-xs text-[#1F1B16]">Receipt Image</span>
                      </div>
                      {billingForm.whatsappFormat === 'image' && (
                        <CheckCircle2 className="w-4 h-4 text-[#7C3AED]" />
                      )}
                    </div>
                    <p className="text-[11px] text-[#5E554A] leading-relaxed">
                      Crisp 2x retina PNG snapshot. Fast to share on mobile or paste (Ctrl+V) directly into WhatsApp Web.
                    </p>
                  </div>
                </div>
              </div>

              {/* PDF / Image Style Selector (A5 vs 80mm) */}
              {(billingForm.whatsappFormat === 'pdf' || billingForm.whatsappFormat === 'image') && (
                <div className="mt-3 p-3.5 bg-[#FDFBF7] border border-[#1F1B16]/12 rounded-xl flex items-center justify-between shadow-2xs">
                  <div>
                    <div className="text-xs font-bold text-[#1F1B16]">
                      {billingForm.whatsappFormat === 'pdf' ? 'PDF Document Layout Style' : 'Image Receipt Layout Style'}
                    </div>
                    <div className="text-[11px] text-[#7B7266]">
                      Choose whether {billingForm.whatsappFormat === 'pdf' ? 'PDFs' : 'Images'} use the formal full A5 layout or 80mm thermal roll format.
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 bg-[#F7F4EE] p-1 rounded-lg">
                    <button
                      type="button"
                      onClick={() => handleToggleBillingSetting('whatsappPdfStyle', 'a5')}
                      className={`px-3 py-1 rounded text-xs font-bold transition-colors cursor-pointer ${
                        (billingForm.whatsappPdfStyle || 'a5') === 'a5'
                          ? 'bg-[#FDFBF7] text-[#B45309] shadow-xs'
                          : 'text-[#7B7266] hover:text-[#1F1B16]'
                      }`}
                    >
                      A5 Official
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleBillingSetting('whatsappPdfStyle', 'thermal_80mm')}
                      className={`px-3 py-1 rounded text-xs font-bold transition-colors cursor-pointer ${
                        billingForm.whatsappPdfStyle === 'thermal_80mm'
                          ? 'bg-[#FDFBF7] text-[#B45309] shadow-xs'
                          : 'text-[#7B7266] hover:text-[#1F1B16]'
                      }`}
                    >
                      80mm Thermal
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === 'print' && (
          <form onSubmit={handleSavePrintSettings} className="max-w-5xl space-y-5">
            {/* Clean 4-Tab Print Sub-Navigation */}
            <div className="flex flex-wrap items-center gap-1.5 p-1.5 bg-[#F7F4EE] border border-[#1F1B16]/12 rounded-2xl">
              {[
                { id: 'paper' as const, label: '1. Paper & Printer' },
                { id: 'remote' as const, label: '2. Phone-to-PC Print' },
                { id: 'layout' as const, label: '3. Bill & Token Layout' },
                { id: 'kot' as const, label: `4. KOT Print${billingForm.enableKotSystem === true ? '' : ' (OFF)'}` }
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setPrintSubTab(tab.id)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                    printSubTab === tab.id
                      ? 'bg-[#1F1B16] text-white shadow-xs'
                      : 'text-[#5E554A] hover:text-[#1F1B16] hover:bg-white/70'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {printSubTab === 'paper' && (
            <div className="space-y-6">
              {/* Live Silent Print Status Banner */}
              {(() => {
                const isSilentReady = isInsideElectron || bridgeStatus.online || usbStatus.isConnected || bluetoothConnected || sendToPrintServer;
                const activeMethod = isInsideElectron
                  ? 'Windows Native App (.exe) — Zero Print Dialog'
                  : bridgeStatus.online
                  ? `Local Print Bridge Online (${bridgeStatus.printers.length} printer${bridgeStatus.printers.length === 1 ? '' : 's'})`
                  : usbStatus.isConnected
                  ? `WebUSB Paired (${usbStatus.deviceName || 'Thermal Printer'})`
                  : bluetoothConnected
                  ? `Bluetooth Paired (${bluetoothDeviceName || 'Printer'})`
                  : sendToPrintServer
                  ? 'Phone-to-PC Remote Print Active'
                  : 'Browser Print Dialog Mode (Chrome popup will appear unless Print Bridge, --kiosk-printing, or .exe is active)';
                return (
                  <div className={`p-3.5 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${
                    isSilentReady
                      ? 'bg-emerald-50/70 border-emerald-200'
                      : 'bg-amber-50/80 border-amber-200'
                  }`}>
                    <div className="flex items-center gap-2.5">
                      <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${isSilentReady ? 'bg-emerald-600' : 'bg-amber-500'}`} />
                      <div>
                        <div className="text-xs font-semibold text-[#1F1B16]">
                          Silent Print Status: {isSilentReady ? 'Ready (0-Click)' : 'Dialog Mode'}
                        </div>
                        <div className="text-[11px] text-[#5E554A]">{activeMethod}</div>
                      </div>
                    </div>
                    {!isSilentReady && (
                      <button
                        type="button"
                        onClick={handleCheckLocalBridge}
                        disabled={bridgeStatus.checking}
                        className="px-3 py-1.5 bg-[#1F1B16] text-white rounded-xl text-[11px] font-semibold shrink-0 cursor-pointer"
                      >
                        {bridgeStatus.checking ? 'Checking...' : 'Check Print Bridge'}
                      </button>
                    )}
                  </div>
                );
              })()}
            <div>
              <h3 className="text-sm font-semibold text-[#1F1B16] uppercase tracking-wider border-b border-[#1F1B16]/12 pb-2 mb-3">
                Default Invoice Paper Size & Format
              </h3>
              <p className="text-xs text-[#7B7266] mb-4">
                Select the default paper format used for all invoice prints, billing shortcuts [F9], and receipts.
              </p>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {/* 80mm Receipt Roll */}
                <div
                  onClick={() => handleSelectPaperSize('80mm')}
                  className={`p-4 rounded-xl border-2 cursor-pointer transition-colors flex flex-col justify-between ${
                    printForm.paperSize === '80mm' || printForm.paperSize === 'Thermal'
                      ? 'border-[#B45309] bg-[#F7F4EE] shadow-xs ring-2 ring-[#2563EB]/20'
                      : 'border-[#1F1B16]/12 bg-[#FDFBF7] hover:border-[#94A3B8] hover:bg-[#F7F4EE]'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2">
                        <Receipt className={`w-5 h-5 ${printForm.paperSize === '80mm' || printForm.paperSize === 'Thermal' ? 'text-[#B45309]' : 'text-[#7B7266]'}`} />
                        <span className="font-semibold text-sm text-[#1F1B16]">80mm Receipt Roll</span>
                      </div>
                      {(printForm.paperSize === '80mm' || printForm.paperSize === 'Thermal') && (
                        <CheckCircle2 className="w-5 h-5 text-[#B45309]" />
                      )}
                    </div>
                    <span className="inline-block px-2 py-0.5 text-[10px] font-bold bg-[#DBEAFE] text-[#1E40AF] rounded mb-2">
                      Thermal / Plain Receipt
                    </span>
                    <p className="text-xs text-[#5E554A] leading-relaxed">
                      Compact 80mm (3-inch) roll paper format. Ideal for high-speed retail billing, thermal receipt printers, and plain counter slips.
                    </p>
                  </div>
                  <div className="mt-4 pt-2 border-t border-[#1F1B16]/12/60 text-[10px] font-mono font-bold text-[#7B7266]">
                    Width: 80mm (Continuous)
                  </div>
                </div>

                {/* A5 Landscape / Half-Letter */}
                <div
                  onClick={() => handleSelectPaperSize('A5')}
                  className={`p-4 rounded-xl border-2 cursor-pointer transition-colors flex flex-col justify-between ${
                    printForm.paperSize === 'A5'
                      ? 'border-[#B45309] bg-[#F7F4EE] shadow-xs ring-2 ring-[#2563EB]/20'
                      : 'border-[#1F1B16]/12 bg-[#FDFBF7] hover:border-[#94A3B8] hover:bg-[#F7F4EE]'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2">
                        <FileText className={`w-5 h-5 ${printForm.paperSize === 'A5' ? 'text-[#B45309]' : 'text-[#7B7266]'}`} />
                        <span className="font-semibold text-sm text-[#1F1B16]">A5 Half-Sheet</span>
                      </div>
                      {printForm.paperSize === 'A5' && (
                        <CheckCircle2 className="w-5 h-5 text-[#B45309]" />
                      )}
                    </div>
                    <span className="inline-block px-2 py-0.5 text-[10px] font-bold bg-[#E0E7FF] text-[#3730A3] rounded mb-2">
                      Standard Retail
                    </span>
                    <p className="text-xs text-[#5E554A] leading-relaxed">
                      Standard wholesale A5 retail format. Includes full item breakdown, HSN codes, Scheme discounts, and bank details.
                    </p>
                  </div>
                  <div className="mt-4 pt-2 border-t border-[#1F1B16]/12/60 text-[10px] font-mono font-bold text-[#7B7266]">
                    Dimensions: 148 × 210 mm
                  </div>
                </div>

                {/* A4 Full Sheet */}
                <div
                  onClick={() => handleSelectPaperSize('A4')}
                  className={`p-4 rounded-xl border-2 cursor-pointer transition-colors flex flex-col justify-between ${
                    printForm.paperSize === 'A4'
                      ? 'border-[#B45309] bg-[#F7F4EE] shadow-xs ring-2 ring-[#2563EB]/20'
                      : 'border-[#1F1B16]/12 bg-[#FDFBF7] hover:border-[#94A3B8] hover:bg-[#F7F4EE]'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2">
                        <Printer className={`w-5 h-5 ${printForm.paperSize === 'A4' ? 'text-[#B45309]' : 'text-[#7B7266]'}`} />
                        <span className="font-semibold text-sm text-[#1F1B16]">A4 Full Sheet</span>
                      </div>
                      {printForm.paperSize === 'A4' && (
                        <CheckCircle2 className="w-4 h-4 text-[#B45309]" />
                      )}
                    </div>
                    <span className="inline-block px-2 py-0.5 text-[10px] font-bold bg-[#F7F4EE] text-[#5E554A] rounded mb-2">
                      Accounting / Filing
                    </span>
                    <p className="text-xs text-[#5E554A] leading-relaxed">
                      Full-page standard office sheet. Spacious layout for large invoices with 30+ items, GST summary slabs, and formal tax audit records.
                    </p>
                  </div>
                  <div className="mt-4 pt-2 border-t border-[#1F1B16]/12/60 text-[10px] font-mono font-bold text-[#7B7266]">
                    Dimensions: 210 × 297 mm
                  </div>
                </div>
              </div>
            </div>

            {/* Silent Print Engine Selection */}
            <div>
              <h3 className="text-sm font-semibold text-[#1F1B16] uppercase tracking-wider border-b border-[#1F1B16]/12 pb-2 mb-3 flex items-center gap-2">
                <Zap className="w-4 h-4 text-[#B45309]" />
                Silent Printing Engine & Hardware Mode
              </h3>
              <p className="text-xs text-[#7B7266] mb-3">
                Choose how WebRajya communicates with your receipt printer to bypass the Chrome print dialog.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
                {/* Auto Dual-Mode */}
                <div
                  onClick={() => handleSelectPrintEngine('auto')}
                  className={`p-3.5 rounded-xl border-2 cursor-pointer transition-colors flex flex-col justify-between ${
                    (printForm.printEngine || 'auto') === 'auto'
                      ? 'border-[#B45309] bg-[#F7F4EE] shadow-xs ring-2 ring-[#2563EB]/20'
                      : 'border-[#1F1B16]/12 bg-[#FDFBF7] hover:border-[#94A3B8] hover:bg-[#F7F4EE]'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <div className="flex items-center gap-2">
                        <Zap className={`w-4 h-4 ${(printForm.printEngine || 'auto') === 'auto' ? 'text-[#B45309]' : 'text-[#7B7266]'}`} />
                        <span className="font-semibold text-xs text-[#1F1B16]">Auto Dual-Mode</span>
                      </div>
                      {(printForm.printEngine || 'auto') === 'auto' && (
                        <CheckCircle2 className="w-4 h-4 text-[#B45309]" />
                      )}
                    </div>
                    <span className="inline-block px-1.5 py-0.5 text-[9px] font-semibold uppercase bg-[#DCFCE7] text-[#15803D] rounded mb-1.5">
                      Recommended
                    </span>
                    <p className="text-[11px] text-[#5E554A] leading-relaxed">
                      Automatically prints 100% silently via USB or Bluetooth if connected; gracefully falls back to browser/kiosk print.
                    </p>
                  </div>
                </div>

                {/* Direct USB WebUSB */}
                <div
                  onClick={() => handleSelectPrintEngine('usb')}
                  className={`p-3.5 rounded-xl border-2 cursor-pointer transition-colors flex flex-col justify-between ${
                    printForm.printEngine === 'usb'
                      ? 'border-[#B45309] bg-[#F7F4EE] shadow-xs ring-2 ring-[#2563EB]/20'
                      : 'border-[#1F1B16]/12 bg-[#FDFBF7] hover:border-[#94A3B8] hover:bg-[#F7F4EE]'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <div className="flex items-center gap-2">
                        <Usb className={`w-4 h-4 ${printForm.printEngine === 'usb' ? 'text-[#B45309]' : 'text-[#7B7266]'}`} />
                        <span className="font-semibold text-xs text-[#1F1B16]">Direct USB Cable</span>
                      </div>
                      {printForm.printEngine === 'usb' && (
                        <CheckCircle2 className="w-4 h-4 text-[#B45309]" />
                      )}
                    </div>
                    <span className="inline-block px-1.5 py-0.5 text-[9px] font-semibold uppercase bg-[#DBEAFE] text-[#1E40AF] rounded mb-1.5">
                      Zero Print Dialog
                    </span>
                    <p className="text-[11px] text-[#5E554A] leading-relaxed">
                      Sends raw ESC/POS binary bytes straight over the USB wire. Triggers instant printing, auto-cutter, and cash drawer kick.
                    </p>
                  </div>
                </div>

                {/* Wireless Bluetooth */}
                <div
                  onClick={() => handleSelectPrintEngine('bluetooth')}
                  className={`p-3.5 rounded-xl border-2 cursor-pointer transition-colors flex flex-col justify-between ${
                    printForm.printEngine === 'bluetooth'
                      ? 'border-[#7C3AED] bg-[#FAF5FF] shadow-xs ring-2 ring-[#7C3AED]/20'
                      : 'border-[#1F1B16]/12 bg-[#FDFBF7] hover:border-[#94A3B8] hover:bg-[#F7F4EE]'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <div className="flex items-center gap-2">
                        <Bluetooth className={`w-4 h-4 ${printForm.printEngine === 'bluetooth' ? 'text-[#7C3AED]' : 'text-[#7B7266]'}`} />
                        <span className="font-semibold text-xs text-[#1F1B16]">Wireless Bluetooth</span>
                      </div>
                      {printForm.printEngine === 'bluetooth' && (
                        <CheckCircle2 className="w-4 h-4 text-[#7C3AED]" />
                      )}
                    </div>
                    <span className="inline-block px-1.5 py-0.5 text-[9px] font-semibold uppercase bg-[#EDE9FE] text-[#6D28D9] rounded mb-1.5">
                      Mobile & Tablet
                    </span>
                    <p className="text-[11px] text-[#5E554A] leading-relaxed">
                      Connects wirelessly over Web Bluetooth to portable 58mm or 80mm ESC/POS printers. Perfect for phone billing counters.
                    </p>
                  </div>
                </div>

                {/* Browser Kiosk Mode */}
                <div
                  onClick={() => handleSelectPrintEngine('browser')}
                  className={`p-3.5 rounded-xl border-2 cursor-pointer transition-colors flex flex-col justify-between ${
                    printForm.printEngine === 'browser'
                      ? 'border-[#B45309] bg-[#F7F4EE] shadow-xs ring-2 ring-[#2563EB]/20'
                      : 'border-[#1F1B16]/12 bg-[#FDFBF7] hover:border-[#94A3B8] hover:bg-[#F7F4EE]'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <div className="flex items-center gap-2">
                        <Printer className={`w-4 h-4 ${printForm.printEngine === 'browser' ? 'text-[#B45309]' : 'text-[#7B7266]'}`} />
                        <span className="font-semibold text-xs text-[#1F1B16]">Browser / Kiosk</span>
                      </div>
                      {printForm.printEngine === 'browser' && (
                        <CheckCircle2 className="w-4 h-4 text-[#B45309]" />
                      )}
                    </div>
                    <span className="inline-block px-1.5 py-0.5 text-[9px] font-semibold uppercase bg-[#F7F4EE] text-[#5E554A] rounded mb-1.5">
                      Standard Spooler
                    </span>
                    <p className="text-[11px] text-[#5E554A] leading-relaxed">
                      Uses the operating system's standard print driver. Silent when Chrome is launched with the <code className="text-[#B45309] font-bold">--kiosk-printing</code> flag.
                    </p>
                  </div>
                </div>
              </div>

              {/* Windows Native Silent Spooler Card (when running inside Desktop App) */}
              {isInsideElectron && (
                <div className="p-4 bg-gradient-to-r from-blue-50 to-indigo-50 border-2 border-blue-200 rounded-2xl space-y-3.5 mb-4 shadow-xs">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-blue-200/60">
                    <div className="flex items-center gap-2.5">
                      <div className="p-2 rounded-xl bg-blue-600 text-white shadow-xs">
                        <Monitor className="w-5 h-5" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-xs text-[#1F1B16]">
                            Windows Native Silent Printer
                          </span>
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-100 text-[#15803D]">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                            0-Click Spooler Active
                          </span>
                        </div>
                        <p className="text-[11px] text-[#7B7266] mt-0.5">
                          Direct hardware spooler integration. Bypasses all browser dialogs completely.
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={handleTestNativePrint}
                      disabled={isTestingNativePrint}
                      className="px-3.5 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 shadow-xs transition-colors shrink-0 cursor-pointer active:scale-95"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>{isTestingNativePrint ? 'Testing...' : 'Test Windows Silent Print'}</span>
                    </button>
                  </div>

                  <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3 pt-1">
                    <label className="text-xs font-bold text-[#1F1B16] shrink-0">Target Windows Printer:</label>
                    <select
                      value={selectedNativePrinter}
                      onChange={(e) => handleSelectNativePrinter(e.target.value)}
                      className="w-full sm:w-80 px-3 py-1.5 bg-[#FDFBF7] border border-[#1F1B16]/15 rounded-lg text-xs font-bold text-[#1F1B16] focus:outline-none focus:border-[#B45309]"
                    >
                      <option value="">System Default Printer (Automatic)</option>
                      {nativePrinters.map((p) => (
                        <option key={p.name} value={p.name}>
                          {p.displayName || p.name} {p.isDefault ? '(Default)' : ''}
                        </option>
                      ))}
                    </select>
                    <span className="text-[11px] text-[#7B7266]">
                      {nativePrinters.length > 0 ? `${nativePrinters.length} printer(s) detected` : 'Detecting printers...'}
                    </span>
                  </div>
                </div>
              )}

              {/* USB Thermal Printer Hardware Pairing Box */}
              <div className="p-4 bg-[#F7F4EE] border border-[#1F1B16]/15 rounded-2xl space-y-3.5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#1F1B16]/10">
                  <div className="flex items-center gap-2.5">
                    <div className={`p-2 rounded-xl ${usbStatus.isConnected ? 'bg-emerald-100 text-[#15803D]' : 'bg-slate-200 text-slate-600'}`}>
                      <Usb className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-xs text-[#1F1B16]">
                          USB Thermal Receipt Printer
                        </span>
                        {usbStatus.isConnected ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-100 text-[#15803D]">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                            Connected
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-200 text-slate-700">
                            Not Paired / Unplugged
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-[#7B7266] mt-0.5">
                        {usbStatus.deviceName ? `Active Device: ${usbStatus.deviceName}` : 'Connect your 80mm thermal printer via USB cable to enable 1-click silent printing.'}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={handlePairUsb}
                    disabled={isPairingUsb}
                    className="px-4 py-2 bg-[#B45309] hover:bg-[#92400E] disabled:opacity-50 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 shadow-xs transition-colors shrink-0 cursor-pointer active:scale-95"
                  >
                    <Usb className="w-3.5 h-3.5" />
                    <span>{isPairingUsb ? 'Pairing...' : usbStatus.isConnected ? 'Re-pair USB Printer' : 'Pair USB Printer'}</span>
                  </button>
                </div>

                {/* Diagnostics and Hardware Control Action Buttons */}
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-bold text-[#7B7266] mr-1">Hardware Tests:</span>
                  <button
                    type="button"
                    onClick={handleTestUsbPrint}
                    disabled={isTestingUsb}
                    className="px-3 py-1.5 bg-[#FDFBF7] hover:bg-[#F7F4EE] text-[#1F1B16] border border-[#1F1B16]/15 rounded-lg text-[11px] font-bold flex items-center gap-1.5 transition-colors cursor-pointer active:scale-95"
                  >
                    <Printer className="w-3.5 h-3.5 text-[#B45309]" />
                    <span>{isTestingUsb ? 'Printing...' : 'Test Print Receipt'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleTestCut}
                    className="px-3 py-1.5 bg-[#FDFBF7] hover:bg-[#F7F4EE] text-[#1F1B16] border border-[#1F1B16]/15 rounded-lg text-[11px] font-bold flex items-center gap-1.5 transition-colors cursor-pointer active:scale-95"
                  >
                    <Scissors className="w-3.5 h-3.5 text-[#D97706]" />
                    <span>Test Auto-Cut</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleTestCashDrawer}
                    className="px-3 py-1.5 bg-[#FDFBF7] hover:bg-[#F7F4EE] text-[#1F1B16] border border-[#1F1B16]/15 rounded-lg text-[11px] font-bold flex items-center gap-1.5 transition-colors cursor-pointer active:scale-95"
                  >
                    <DollarSign className="w-3.5 h-3.5 text-[#15803D]" />
                    <span>Kick Cash Drawer</span>
                  </button>
                </div>

                {/* Hardware Feature Checkboxes */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-[#1F1B16]/10">
                  <label className="flex items-center gap-2.5 p-2 bg-[#FDFBF7] rounded-lg border border-[#1F1B16]/10 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={printForm.autoCutPaper ?? true}
                      onChange={(e) => setPrintForm({ ...printForm, autoCutPaper: e.target.checked })}
                      className="rounded border-[#1F1B16]/12 text-[#B45309] focus:ring-[#2563EB]"
                    />
                    <div>
                      <div className="font-bold text-[11px] text-[#1F1B16]">Auto-Cut Paper (GS V)</div>
                      <div className="text-[10px] text-[#7B7266]">Triggers hardware cutter after bill ends</div>
                    </div>
                  </label>

                  <label className="flex items-center gap-2.5 p-2 bg-[#FDFBF7] rounded-lg border border-[#1F1B16]/10 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={printForm.openCashDrawer ?? false}
                      onChange={(e) => setPrintForm({ ...printForm, openCashDrawer: e.target.checked })}
                      className="rounded border-[#1F1B16]/12 text-[#B45309] focus:ring-[#2563EB]"
                    />
                    <div>
                      <div className="font-bold text-[11px] text-[#1F1B16]">Pop Open Cash Drawer (ESC p)</div>
                      <div className="text-[10px] text-[#7B7266]">Sends electrical pulse to drawer pin 2</div>
                    </div>
                  </label>
                </div>
              </div>

              {/* Wireless Bluetooth Thermal Printer Hardware Pairing Box (Mobile & Tablet) */}
              <div className="p-4 bg-[#FAF5FF] border border-purple-200 rounded-2xl space-y-3.5 mt-3 shadow-xs">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-purple-100">
                  <div className="flex items-center gap-2.5">
                    <div className={`p-2 rounded-xl ${bluetoothConnected ? 'bg-purple-600 text-white shadow-xs' : 'bg-purple-100 text-purple-700'}`}>
                      <Bluetooth className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-xs text-[#1F1B16]">
                          Wireless Bluetooth Thermal Printer (Mobile / Handheld)
                        </span>
                        {bluetoothConnected ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-purple-100 text-purple-700">
                            <span className="w-1.5 h-1.5 rounded-full bg-purple-600 animate-pulse"></span>
                            Connected
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-200 text-slate-700">
                            Not Connected
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-[#7B7266] mt-0.5">
                        {bluetoothDeviceName ? `Active Device: ${bluetoothDeviceName}` : 'Pair with portable 58mm or 80mm Bluetooth receipt printer for wireless mobile counter billing.'}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={handlePairBluetooth}
                      disabled={isPairingBluetooth}
                      className="px-4 py-2 bg-[#7C3AED] hover:bg-[#6D28D9] disabled:opacity-50 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 shadow-xs transition-colors cursor-pointer active:scale-95"
                    >
                      <Bluetooth className="w-3.5 h-3.5" />
                      <span>{isPairingBluetooth ? 'Scanning...' : bluetoothConnected ? 'Re-pair Bluetooth' : 'Pair Bluetooth Printer'}</span>
                    </button>
                    {bluetoothConnected && (
                      <button
                        type="button"
                        onClick={handleDisconnectBluetooth}
                        className="px-3 py-2 bg-gray-200 hover:bg-gray-300 text-gray-700 rounded-xl text-xs font-bold transition-colors cursor-pointer active:scale-95"
                      >
                        Disconnect
                      </button>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-bold text-[#7B7266] mr-1">Bluetooth Tests:</span>
                  <button
                    type="button"
                    onClick={handleTestBluetoothPrint}
                    disabled={isTestingBluetooth || !bluetoothConnected}
                    className="px-3 py-1.5 bg-[#FDFBF7] hover:bg-[#F7F4EE] disabled:opacity-40 text-[#1F1B16] border border-[#1F1B16]/15 rounded-lg text-[11px] font-bold flex items-center gap-1.5 transition-colors cursor-pointer active:scale-95"
                  >
                    <Printer className="w-3.5 h-3.5 text-[#7C3AED]" />
                    <span>{isTestingBluetooth ? 'Sending...' : 'Test Bluetooth Print'}</span>
                  </button>
                </div>
              </div>
            </div>
            </div>
            )}

            {printSubTab === 'remote' && (
              <div className="space-y-4">
              {/* Phone-to-PC Remote Silent Printing (Cloud Relay over Wi-Fi / Internet) */}
              <div className="p-4 bg-[#FFFBEB] border border-[#E5AD45]/40 rounded-2xl space-y-3 shadow-xs">
                <div className="flex items-start gap-2.5 pb-2 border-b border-[#E5AD45]/25">
                  <div className="p-2 rounded-xl bg-[#B45309] text-white shrink-0">
                    <Wifi className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="font-semibold text-xs text-[#1F1B16]">
                      Phone-to-PC Remote Printing (USB Printer Shared Over Wi-Fi)
                    </div>
                    <p className="text-[11px] text-[#5E554A] mt-0.5">
                      Order from any phone on the same Wi-Fi (even if your printer has no Wi-Fi) and print automatically on the Counter PC&apos;s USB printer.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="flex items-center justify-between gap-3 p-3 bg-white border border-[#E5AD45]/30 rounded-xl cursor-pointer">
                    <div>
                      <div className="text-xs font-semibold text-[#1F1B16]">This PC is the Print Server</div>
                      <div className="text-[11px] text-[#5E554A]">Turn ON only on the Counter PC connected to the USB printer</div>
                    </div>
                    <input
                      type="checkbox"
                      checked={isPrintServer}
                      onChange={(e) => {
                        const next = e.target.checked;
                        setPrintServerEnabled(next);
                        setIsPrintServer(next);
                        if (next) setSendToPrintServer(false);
                        onToast(
                          'success',
                          next ? 'Print Server Enabled' : 'Print Server Disabled',
                          next
                            ? 'This PC will automatically print orders sent from phones.'
                            : 'This PC will no longer auto-print remote phone orders.'
                        );
                      }}
                      className="w-5 h-5 accent-[#B45309] rounded cursor-pointer shrink-0"
                    />
                  </label>

                  <label className="flex items-center justify-between gap-3 p-3 bg-white border border-[#E5AD45]/30 rounded-xl cursor-pointer">
                    <div>
                      <div className="text-xs font-semibold text-[#1F1B16]">Send Prints to Counter PC</div>
                      <div className="text-[11px] text-[#5E554A]">Turn ON on phones so bills &amp; KOTs print on the Counter PC</div>
                    </div>
                    <input
                      type="checkbox"
                      checked={sendToPrintServer}
                      onChange={(e) => {
                        const next = e.target.checked;
                        setSendToPrintServerEnabled(next);
                        setSendToPrintServer(next);
                        if (next) setIsPrintServer(false);
                        onToast(
                          'success',
                          next ? 'Phone Remote Print Enabled' : 'Phone Remote Print Disabled',
                          next
                            ? 'Orders placed on this device will print automatically on the Counter PC.'
                            : 'This device will use its own local print dialog.'
                        );
                      }}
                      className="w-5 h-5 accent-[#B45309] rounded cursor-pointer shrink-0"
                    />
                  </label>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <span className="text-[11px] text-[#7B7266]">
                    Requires <code className="bg-amber-100 px-1 rounded font-mono">setupsql/18_print_jobs.sql</code> run once in Supabase.
                  </span>
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await sendTestRemotePrintJob(
                        shopProfile.shopName || 'WEBRAJYA POS',
                        printForm.preferredPrinterName
                      );
                      if (res.success) {
                        onToast('success', 'Test Job Sent', 'Check your Counter PC USB printer.');
                      } else {
                        onToast(
                          'error',
                          'Remote Print Test Failed',
                          res.error?.includes('print_jobs')
                            ? 'Run setupsql/18_print_jobs.sql in Supabase SQL Editor first.'
                            : res.error || 'Could not reach Supabase.'
                        );
                      }
                    }}
                    className="px-3 py-1.5 bg-[#B45309] hover:bg-[#92400E] text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>Test Remote Print to Counter PC</span>
                  </button>
                </div>
              </div>
              </div>
            )}

            {printSubTab === 'paper' && (
              <div className="space-y-4">
              {/* Windows Local Silent Print Bridge (127.0.0.1:9191) */}
              <div className="p-4 bg-[#F0FDF4] border border-emerald-200 rounded-2xl space-y-3 mt-3 shadow-xs">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-emerald-100">
                  <div className="flex items-center gap-2.5">
                    <div className={`p-2 rounded-xl ${bridgeStatus.online ? 'bg-emerald-600 text-white' : 'bg-emerald-100 text-emerald-700'}`}>
                      <Printer className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-semibold text-xs text-[#1F1B16]">
                          Windows Silent Print Bridge (Bypass Print Dialog)
                        </span>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          bridgeStatus.online
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-slate-200 text-slate-700'
                        }`}>
                          {bridgeStatus.online ? `Online (${bridgeStatus.printers.length} printers)` : bridgeStatus.checked ? 'Offline' : 'Not Checked'}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#5E554A] mt-0.5">
                        Step 1: Install Node.js. Step 2: Download &amp; double-click <strong>WebRajya-Silent-Print-Setup.bat</strong> on Windows to print directly to <strong>{printForm.preferredPrinterName || 'BILLING'}</strong> with zero Chrome dialog.
                      </p>
                      <div className="flex flex-wrap items-center gap-2 mt-2">
                        <a
                          href="https://nodejs.org/en/download"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-3 py-1.5 bg-white hover:bg-emerald-50 border border-emerald-300 text-[#1F1B16] rounded-lg text-[11px] font-semibold inline-flex items-center gap-1.5"
                        >
                          <ExternalLink className="w-3.5 h-3.5 text-emerald-700" />
                          <span>1. Download Node.js (Windows)</span>
                        </a>
                        <a
                          href="/downloads/WebRajya-Silent-Print-Setup.bat"
                          download="WebRajya-Silent-Print-Setup.bat"
                          className="px-3 py-1.5 bg-[#1F1B16] hover:bg-[#2E2821] text-white rounded-lg text-[11px] font-semibold inline-flex items-center gap-1.5"
                        >
                          <Download className="w-3.5 h-3.5 text-[#E5AD45]" />
                          <span>2. Download Silent Print (.bat)</span>
                        </a>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={handleCheckLocalBridge}
                      disabled={bridgeStatus.checking}
                      className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${bridgeStatus.checking ? 'animate-spin' : ''}`} />
                      <span>{bridgeStatus.checking ? 'Checking...' : 'Check Bridge'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const bytes = buildTestReceiptEscPos(shopProfile.shopName || 'WEBRAJYA POS');
                        let b64 = '';
                        for (let i = 0; i < bytes.length; i++) b64 += String.fromCharCode(bytes[i]);
                        const res = await sendToLocalPrintBridge({
                          html: '<div>TEST</div>',
                          escposBase64: btoa(b64),
                          printerName: printForm.preferredPrinterName || undefined,
                          bridgeUrl: printForm.localBridgeUrl || DEFAULT_LOCAL_BRIDGE_URL
                        });
                        if (res.success) {
                          onToast('success', 'Silent Test Sent!', `Printed directly to ${printForm.preferredPrinterName || 'Default Printer'}.`);
                        } else {
                          onToast('error', 'Bridge Test Failed', res.error || 'Start scripts/install-windows-silent-print.bat on Windows first.');
                        }
                      }}
                      className="px-3.5 py-2 bg-white hover:bg-emerald-50 text-emerald-800 border border-emerald-300 rounded-xl text-xs font-bold cursor-pointer"
                    >
                      Test Silent Print
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-[#5E554A] mb-1">
                      Windows Printer Name (e.g. BILLING)
                    </label>
                    {bridgeStatus.printers.length > 0 ? (
                      <select
                        value={printForm.preferredPrinterName || ''}
                        onChange={(e) => setPrintForm({ ...printForm, preferredPrinterName: e.target.value })}
                        className="w-full h-9 px-2.5 bg-white border border-emerald-200 rounded-lg text-xs font-bold text-[#1F1B16]"
                      >
                        <option value="">System Default Printer</option>
                        {bridgeStatus.printers.map((p) => (
                          <option key={p} value={p}>{p}</option>
                        ))}
                      </select>
                    ) : (
                      <input
                        type="text"
                        value={printForm.preferredPrinterName ?? ''}
                        onChange={(e) => setPrintForm({ ...printForm, preferredPrinterName: e.target.value })}
                        placeholder="BILLING (or leave blank for default)"
                        className="w-full h-9 px-2.5 bg-white border border-emerald-200 rounded-lg text-xs font-bold text-[#1F1B16]"
                      />
                    )}
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-[#5E554A] mb-1">
                      Bridge / Counter PC LAN URL
                    </label>
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        value={printForm.localBridgeUrl ?? DEFAULT_LOCAL_BRIDGE_URL}
                        onChange={(e) => {
                          const val = e.target.value;
                          setPrintForm({ ...printForm, localBridgeUrl: val });
                          try { localStorage.setItem('webrajya_lan_bridge_url', val.trim()); } catch {}
                        }}
                        placeholder="http://192.168.1.10:9191"
                        className="flex-1 h-9 px-2.5 bg-white border border-emerald-200 rounded-lg text-xs font-mono text-[#1F1B16]"
                      />
                      {!isInsideElectron && (
                        <button
                          type="button"
                          onClick={async () => {
                            const url = (printForm.localBridgeUrl || DEFAULT_LOCAL_BRIDGE_URL).trim();
                            try { localStorage.setItem('webrajya_lan_bridge_url', url); } catch {}
                            const res = await checkLocalBridgeHealth(url);
                            if (res.online) {
                              setBridgeStatus({ checking: false, checked: true, online: true, printers: res.printers });
                              onToast('success', 'Counter PC Connected!', `Found ${res.printers.length} printer(s) at ${url}`);
                            } else {
                              onToast('error', 'Counter PC Unreachable', `Check that both devices are on the same Wi-Fi and ${url} is open.`);
                            }
                          }}
                          className="h-9 px-3 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-[11px] font-bold shrink-0 cursor-pointer"
                        >
                          Connect &amp; Save
                        </button>
                      )}
                    </div>
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-[#5E554A] mb-1">
                      Wi-Fi Thermal IP (Port 9100, Optional)
                    </label>
                    <input
                      type="text"
                      defaultValue={typeof window !== 'undefined' ? localStorage.getItem('webrajya_tcp_printer_ip') || '' : ''}
                      onChange={(e) => {
                        try { localStorage.setItem('webrajya_tcp_printer_ip', e.target.value.trim()); } catch {}
                      }}
                      placeholder="192.168.1.100"
                      className="w-full h-9 px-2.5 bg-white border border-emerald-200 rounded-lg text-xs font-mono text-[#1F1B16]"
                    />
                  </div>
                </div>

                {isInsideElectron && printServerInfo && (
                  <div className="p-2.5 bg-white/90 border border-emerald-200 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="text-[11px] text-[#1F1B16]">
                      <span className="font-bold text-emerald-800">Built-In Print Server Active (No extra app needed):</span>{' '}
                      <code className="font-mono font-bold bg-emerald-50 px-1.5 py-0.5 rounded text-emerald-900">
                        {printServerInfo.lanUrls[0] || printServerInfo.localUrl}
                      </code>
                      <span className="text-[#5E554A] ml-1.5">Enter this URL on your iPad / Android to print offline over Wi-Fi.</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const targetUrl = printServerInfo.lanUrls[0] || printServerInfo.localUrl;
                        navigator.clipboard?.writeText(targetUrl).catch(() => {});
                        onToast('success', 'LAN Print URL Copied', targetUrl);
                      }}
                      className="px-2.5 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-lg text-[11px] font-bold shrink-0 cursor-pointer"
                    >
                      Copy LAN URL
                    </button>
                  </div>
                )}
              </div>

              {/* Chrome Kiosk Silent Print Helper Card */}
              <div className="p-3 bg-[#FFFBEB] border border-[#FDE68A] rounded-xl flex items-start gap-2.5 mt-3">
                <Info className="w-4 h-4 text-[#B45309] shrink-0 mt-0.5" />
                <div className="text-[11px] text-[#78350F] leading-relaxed">
                  <strong className="text-[#92400E]">Chrome Kiosk Silent Printing Shortcut:</strong> On Windows PCs, you can right-click your WebRajya Chrome desktop shortcut → <strong>Properties</strong> → add <code className="bg-amber-100 px-1 py-0.5 rounded font-mono font-bold text-[#92400E]">--kiosk-printing</code> at the end of the Target field. This will make even regular browser prints silent with zero dialog popups.
                </div>
              </div>

              {/* Windows .exe Native App Promo Card (when in web browser) */}
              {!isInsideElectron && (
                <div className="p-4 bg-gradient-to-r from-slate-900 to-[#123B70] text-white rounded-2xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3.5 mt-3 shadow-xs border border-blue-900/50">
                  <div className="flex items-center gap-3">
                    <div className="p-2.5 rounded-xl bg-blue-500/20 text-blue-300 border border-blue-400/20 shrink-0">
                      <Monitor className="w-5 h-5 text-blue-300" />
                    </div>
                    <div>
                      <div className="font-semibold text-xs text-white flex items-center gap-2">
                        <span>Want 100% 0-Click Silent Printing without WebUSB prompts?</span>
                        <span className="text-[9px] font-semibold uppercase bg-emerald-500 text-white px-1.5 py-0.5 rounded">
                          Recommended
                        </span>
                      </div>
                      <div className="text-[11px] text-blue-200/80 mt-0.5">
                        Download WebRajya for Windows (.exe) — connects directly to your Windows printer spooler for instant thermal bills.
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('backup')}
                    className="w-full sm:w-auto px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-semibold shrink-0 transition-colors flex items-center justify-center gap-2 shadow-xs cursor-pointer active:scale-95"
                  >
                    <Download className="w-4 h-4 text-emerald-200" />
                    <span>Download Installers (Developer Lock)</span>
                  </button>
                </div>
              )}
            </div>
            )}

            {(printSubTab === 'layout' || printSubTab === 'kot') && (
            <div className="space-y-5">
            {printSubTab === 'kot' && billingForm.enableKotSystem !== true && (
              <div className="p-5 bg-[#F7F4EE] border border-[#1F1B16]/12 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-semibold text-[#1F1B16]">KOT System is Currently OFF</div>
                  <div className="text-xs text-[#7B7266] mt-0.5">
                    Turn ON &quot;KOT System (Kitchen Order Tickets)&quot; in General Settings to customise and preview Kitchen KOT slips.
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('general')}
                  className="px-4 py-2 bg-[#1F1B16] text-white rounded-xl text-xs font-semibold shrink-0 cursor-pointer"
                >
                  Open General Settings
                </button>
              </div>
            )}

            {/* Restaurant Bill, KOT & Token Print Customization */}
            {(printSubTab === 'layout' || billingForm.enableKotSystem === true) && (
            <div className="p-4 bg-[#FAF8F5] border border-[#1F1B16]/12 rounded-xl space-y-4">
              <div className="border-b border-[#1F1B16]/12 pb-2">
                <h3 className="text-sm font-semibold text-[#1F1B16] uppercase tracking-wider">
                  Bill, KOT &amp; Token Format Settings
                </h3>
                <p className="text-[11px] text-[#7B7266] mt-0.5">
                  Manage everything that prints on Customer Bills, Kitchen KOTs, and Daily Token slips.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#1F1B16] mb-1">
                    Print KOT on Bill Print (F9)
                  </label>
                  <select
                    value={printForm.autoPrintKotOnBill || 'unsent_only'}
                    onChange={(e) =>
                      setPrintForm({
                        ...printForm,
                        autoPrintKotOnBill: e.target.value as 'off' | 'unsent_only' | 'full_order'
                      })
                    }
                    className="w-full h-9 px-3 bg-[#FDFBF7] border border-[#1F1B16]/12 rounded-lg text-xs font-bold text-[#1F1B16]"
                  >
                    <option value="unsent_only">Unsent KOT Items Only (Bill → Cut → KOT → Cut)</option>
                    <option value="full_order">Full Order KOT (Bill → Cut → KOT → Cut)</option>
                    <option value="off">OFF (Print Customer Bill Only)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#1F1B16] mb-1">
                    KOT Header Title
                  </label>
                  <input
                    type="text"
                    value={printForm.kotTitle ?? 'KITCHEN ORDER TICKET'}
                    onChange={(e) => setPrintForm({ ...printForm, kotTitle: e.target.value })}
                    placeholder="KITCHEN ORDER TICKET"
                    className="w-full h-9 px-3 bg-[#FDFBF7] border border-[#1F1B16]/12 rounded-lg text-xs font-bold text-[#1F1B16]"
                  />
                </div>
              </div>

              {/* Token Format Customization */}
              <div className="p-3 bg-[#FDFBF7] border border-[#1F1B16]/12 rounded-xl space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#1F1B16] uppercase tracking-wide">
                    Token Format &amp; Preview
                  </span>
                  <span className="px-2.5 py-1 rounded-md bg-[#1F1B16] text-white font-mono text-xs font-bold tracking-wider">
                    {(printForm.tokenLabel ?? 'TOKEN').trim() || 'TOKEN'}{' '}
                    {(printForm.tokenPrefix ?? '#')}
                    {String(1).padStart(Math.max(1, Number(printForm.tokenZeroPad || 1)), '0')}
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-bold text-[#5E554A] mb-1">Token Label</label>
                    <input
                      type="text"
                      value={printForm.tokenLabel ?? 'TOKEN'}
                      onChange={(e) => setPrintForm({ ...printForm, tokenLabel: e.target.value })}
                      placeholder="TOKEN"
                      className="w-full h-8 px-2.5 bg-[#F7F4EE] border border-[#1F1B16]/15 rounded-lg text-xs font-bold text-[#1F1B16]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-[#5E554A] mb-1">Prefix</label>
                    <input
                      type="text"
                      value={printForm.tokenPrefix ?? '#'}
                      onChange={(e) => setPrintForm({ ...printForm, tokenPrefix: e.target.value })}
                      placeholder="#"
                      className="w-full h-8 px-2.5 bg-[#F7F4EE] border border-[#1F1B16]/15 rounded-lg text-xs font-mono font-bold text-[#1F1B16]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-[#5E554A] mb-1">Number Digits</label>
                    <select
                      value={printForm.tokenZeroPad ?? 1}
                      onChange={(e) => setPrintForm({ ...printForm, tokenZeroPad: Number(e.target.value) || 1 })}
                      className="w-full h-8 px-2.5 bg-[#F7F4EE] border border-[#1F1B16]/15 rounded-lg text-xs font-bold text-[#1F1B16]"
                    >
                      <option value={1}>1 digit (1, 2, 3)</option>
                      <option value={2}>2 digits (01, 02, 03)</option>
                      <option value={3}>3 digits (001, 002, 003)</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Full Bill Customisation (Header, Shop Info Overrides, Font Size & Footer) */}
              <div className="p-3 bg-[#FDFBF7] border border-[#1F1B16]/12 rounded-xl space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-semibold text-[#1F1B16]">Bill Customisation (Header, Details &amp; Footer)</div>
                    <p className="text-[11px] text-[#7B7266]">Leave Shop fields blank to use your Shop Profile automatically. Leave Header Title blank to hide "RETAIL CASH MEMO".</p>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-bold text-[#5E554A] mb-1">Bill Header Title</label>
                    <input
                      type="text"
                      value={printForm.billHeaderTitle ?? ''}
                      onChange={(e) => setPrintForm({ ...printForm, billHeaderTitle: e.target.value })}
                      placeholder="Blank = hidden (or e.g. BILL)"
                      className="w-full h-8 px-2.5 bg-[#F7F4EE] border border-[#1F1B16]/15 rounded-lg text-xs font-bold text-[#1F1B16]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-[#5E554A] mb-1">Bill Shop Name (Override)</label>
                    <input
                      type="text"
                      value={printForm.billShopNameOverride ?? ''}
                      onChange={(e) => setPrintForm({ ...printForm, billShopNameOverride: e.target.value })}
                      placeholder={shopProfile.shopName || 'Shop Name'}
                      className="w-full h-8 px-2.5 bg-[#F7F4EE] border border-[#1F1B16]/15 rounded-lg text-xs font-bold text-[#1F1B16]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-[#5E554A] mb-1">Bill Phone (Override)</label>
                    <input
                      type="text"
                      value={printForm.billPhoneOverride ?? ''}
                      onChange={(e) => setPrintForm({ ...printForm, billPhoneOverride: e.target.value })}
                      placeholder={shopProfile.phone || 'Phone Number'}
                      className="w-full h-8 px-2.5 bg-[#F7F4EE] border border-[#1F1B16]/15 rounded-lg text-xs font-bold text-[#1F1B16]"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-bold text-[#5E554A] mb-1">Bill Address (Override)</label>
                    <input
                      type="text"
                      value={printForm.billAddressOverride ?? ''}
                      onChange={(e) => setPrintForm({ ...printForm, billAddressOverride: e.target.value })}
                      placeholder={shopProfile.address || 'Shop Address'}
                      className="w-full h-8 px-2.5 bg-[#F7F4EE] border border-[#1F1B16]/15 rounded-lg text-xs font-bold text-[#1F1B16]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-[#5E554A] mb-1">Receipt Font Size</label>
                    <select
                      value={printForm.billFontSize ?? 'normal'}
                      onChange={(e) => setPrintForm({ ...printForm, billFontSize: e.target.value as 'compact' | 'normal' | 'large' })}
                      className="w-full h-8 px-2.5 bg-[#F7F4EE] border border-[#1F1B16]/15 rounded-lg text-xs font-bold text-[#1F1B16]"
                    >
                      <option value="compact">Compact (10px)</option>
                      <option value="normal">Normal (11px)</option>
                      <option value="large">Large (12.5px)</option>
                    </select>
                  </div>
                  <div className="sm:col-span-2 lg:col-span-3">
                    <label className="block text-[11px] font-bold text-[#5E554A] mb-1">Bill Footer / Thank You Text</label>
                    <input
                      type="text"
                      value={printForm.billFooterText ?? 'Thank you! Visit Again.'}
                      onChange={(e) => setPrintForm({ ...printForm, billFooterText: e.target.value })}
                      placeholder="Thank you! Visit Again."
                      className="w-full h-8 px-2.5 bg-[#F7F4EE] border border-[#1F1B16]/15 rounded-lg text-xs font-bold text-[#1F1B16]"
                    />
                  </div>
                </div>
              </div>

              {/* Master Bill Controls + Sync to All Phones */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                <span className="text-xs font-bold text-[#1F1B16]">Every-Point Bill Controls</span>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setPrintForm({
                      ...printForm,
                      billHeaderTitle: '',
                      billShowToken: true,
                      billShowDateTime: true,
                      billShowDiscount: true,
                      billShowParcelCharge: true,
                      showGstBreakdown: true,
                      billShowPaymentMode: false,
                      billShowCopyLabel: false,
                      billShowOrderTypeTable: false,
                      billShowWaiterName: false,
                      billShowCustomerInfo: false,
                      billShowMrpColumn: false,
                      billShowRateColumn: false,
                      billShowItemMeta: false,
                      billShowPosRcm: false,
                      billShowAmountInWords: false,
                      billShowPaidLine: false,
                      billShowMrpSavings: false,
                      billShowStateLine: false,
                      showBankDetails: false,
                      showTerms: false,
                    })}
                    className="px-2.5 py-1.5 rounded-lg bg-[#1F1B16] text-[#F7F4EE] text-[11px] font-semibold cursor-pointer"
                  >
                    Clean Minimal
                  </button>
                  <button
                    type="button"
                    onClick={() => setPrintForm({
                      ...printForm,
                      billShowToken: true,
                      billShowDateTime: true,
                      billShowPaymentMode: true,
                      billShowCopyLabel: true,
                      billShowOrderTypeTable: true,
                      billShowWaiterName: true,
                      billShowCustomerInfo: true,
                      billShowDiscount: true,
                      billShowParcelCharge: true,
                      billShowMrpColumn: true,
                      billShowRateColumn: true,
                      billShowItemMeta: true,
                      billShowPosRcm: true,
                      billShowAmountInWords: true,
                      billShowPaidLine: true,
                      billShowMrpSavings: true,
                      billShowStateLine: true,
                      showGstBreakdown: true,
                      showBankDetails: true,
                      showTerms: true,
                    })}
                    className="px-2.5 py-1.5 rounded-lg bg-[#FDFBF7] border border-[#1F1B16]/20 text-[#1F1B16] text-[11px] font-semibold cursor-pointer"
                  >
                    Select All
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await savePrintSettings(printForm);
                      await saveBillingSettings(billingForm);
                      onToast('success', 'Synced to All Phones', 'Bill & POS settings pushed to Supabase for all devices.');
                    }}
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold cursor-pointer"
                  >
                    Save &amp; Sync All Phones
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 pt-1">
                {([
                  { key: 'billShowToken' as const, label: 'Bill: Token Number', defaultOn: true },
                  { key: 'billShowDateTime' as const, label: 'Bill: Date & Time', defaultOn: true },
                  { key: 'billShowPaymentMode' as const, label: 'Bill: Payment Mode', defaultOn: false },
                  { key: 'billShowOrderTypeTable' as const, label: 'Bill: Table / Order Type', defaultOn: false },
                  { key: 'billShowWaiterName' as const, label: 'Bill: Waiter Name', defaultOn: false },
                  { key: 'billShowCustomerInfo' as const, label: 'Bill: Customer Details', defaultOn: false },
                  { key: 'billShowMrpColumn' as const, label: 'Bill: MRP Column', defaultOn: false },
                  { key: 'billShowRateColumn' as const, label: 'Bill: Rate Column', defaultOn: false },
                  { key: 'billShowItemMeta' as const, label: 'Bill: Pack & HSN Meta', defaultOn: false },
                  { key: 'billShowPosRcm' as const, label: 'Bill: POS & RCM Line', defaultOn: false },
                  { key: 'billShowStateLine' as const, label: 'Bill: State Line', defaultOn: false },
                  { key: 'billShowCopyLabel' as const, label: 'Bill: Copy Label', defaultOn: false },
                  { key: 'billShowPaidLine' as const, label: 'Bill: Paid Amount Line', defaultOn: false },
                  { key: 'billShowAmountInWords' as const, label: 'Bill: Amount in Words', defaultOn: false },
                  { key: 'billShowMrpSavings' as const, label: 'Bill: You Saved on MRP', defaultOn: false },
                  { key: 'showGstBreakdown' as const, label: 'Bill: Tax Breakdown Table', defaultOn: false },
                  { key: 'showBankDetails' as const, label: 'Bill: UPI / Bank Details', defaultOn: false },
                  { key: 'showTerms' as const, label: 'Bill: Terms & Conditions', defaultOn: false },
                  ...(billingForm.enableKotSystem === true
                    ? [
                        { key: 'kotShowToken' as const, label: 'KOT: Token Number', defaultOn: true },
                        { key: 'kotShowTableInfo' as const, label: 'KOT: Table / Order Type', defaultOn: true },
                        { key: 'kotShowWaiterName' as const, label: 'KOT: Waiter Name', defaultOn: true },
                        { key: 'kotShowTime' as const, label: 'KOT: Order Time', defaultOn: true },
                        { key: 'kotShowNotes' as const, label: 'KOT: Cooking Notes', defaultOn: true },
                        { key: 'kotAutoCut' as const, label: 'KOT: Auto-Cut Paper', defaultOn: true },
                      ]
                    : []),
                ]).map((opt) => {
                  const isChecked = opt.defaultOn
                    ? printForm[opt.key] !== false
                    : printForm[opt.key] === true;
                  return (
                    <label
                      key={opt.key}
                      className="flex items-center gap-2.5 p-2.5 bg-[#FDFBF7] border border-[#1F1B16]/12 rounded-lg cursor-pointer text-xs font-bold text-[#1F1B16]"
                    >
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={(e) => setPrintForm({ ...printForm, [opt.key]: e.target.checked })}
                        className="rounded border-[#1F1B16]/12 text-[#B45309] focus:ring-[#2563EB]"
                      />
                      <span>{opt.label}</span>
                    </label>
                  );
                })}
              </div>

              {/* Live Bill & KOT Preview */}
              {(() => {
                const tokenText = `${(printForm.tokenLabel ?? 'TOKEN').trim() || 'TOKEN'} ${printForm.tokenPrefix ?? '#'}${String(1).padStart(Math.max(1, Number(printForm.tokenZeroPad || 1)), '0')}`;
                const is58 = printForm.paperSize === '58mm';
                const previewWidthClass = is58 ? 'max-w-[230px]' : 'max-w-[290px]';
                const isKotOn = billingForm.enableKotSystem === true;

                return (
                  <div className="pt-3 border-t border-[#1F1B16]/12 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#1F1B16] uppercase tracking-wide">
                        Live Print Preview ({printForm.paperSize || '80mm'})
                      </span>
                      <span className="text-[11px] text-[#7B7266]">
                        Matches actual thermal print output
                      </span>
                    </div>

                    <div className={`grid grid-cols-1 ${isKotOn ? 'md:grid-cols-2' : ''} gap-4`}>
                      {/* 1. Customer Bill Preview */}
                      <div className="bg-slate-100/80 border border-[#1F1B16]/12 rounded-xl p-3 flex flex-col items-center">
                        <div className="text-[10px] font-semibold uppercase tracking-wider text-[#5E554A] mb-2">
                          Customer Bill Preview
                        </div>
                        <div data-receipt-preview="true" className={`w-full ${previewWidthClass} bg-white border border-slate-300 shadow-sm p-3 font-mono text-[10px] text-black leading-snug space-y-1.5`}>
                          <div className="text-center font-bold text-[12px] uppercase">
                            {(printForm.billShopNameOverride || '').trim() || shopProfile.shopName || 'WebRajya Kitchen'}
                          </div>
                          {((printForm.billAddressOverride || '').trim() || shopProfile.address) && (
                            <div className="text-center text-[9px] text-black">{(printForm.billAddressOverride || '').trim() || shopProfile.address}</div>
                          )}
                          {((printForm.billPhoneOverride || '').trim() || shopProfile.phone) && (
                            <div className="text-center text-[9px] text-black">Ph: {(printForm.billPhoneOverride || '').trim() || shopProfile.phone}</div>
                          )}
                          {(printForm.billHeaderTitle || '').trim() && (
                            <div className="text-center">
                              <span className="inline-block border border-black px-1.5 py-0.5 text-[9px] font-bold uppercase">
                                {printForm.billHeaderTitle?.trim()}
                              </span>
                            </div>
                          )}

                          {printForm.billShowToken !== false && (
                            <div className="text-center font-semibold text-[13px] border-2 border-black py-0.5 tracking-wider">
                              {tokenText}
                            </div>
                          )}

                          <div className="pt-1 flex justify-between text-[9px]">
                            <span>Bill: #{shopProfile.invoicePrefix || 'INV-'}001</span>
                            {printForm.billShowDateTime !== false && <span>12:45 PM</span>}
                          </div>
                          {printForm.billShowOrderTypeTable === true && (
                            <div className="flex justify-between text-[9px]">
                              <span>Type: DINE IN</span>
                              <span>Table: T-3</span>
                            </div>
                          )}
                          {printForm.billShowWaiterName === true && (
                            <div className="text-[9px]">Waiter: Rahul</div>
                          )}
                          {printForm.billShowCustomerInfo === true && (
                            <div className="pt-1 text-[9px]">
                              Party: <strong>AMIT SHARMA</strong> (9876543210)
                            </div>
                          )}

                          <div className="py-1 space-y-0.5 text-[9.5px]">
                            <div className="flex justify-between font-bold">
                              <span>Item</span>
                              <span>Amt</span>
                            </div>
                            <div className="flex justify-between">
                              <span>Paneer Tikka × 1</span>
                              <span>240.00</span>
                            </div>
                            <div className="flex justify-between">
                              <span>Butter Naan × 2</span>
                              <span>110.00</span>
                            </div>
                          </div>

                          <div className="space-y-0.5 text-[9.5px]">
                            <div className="flex justify-between">
                              <span>Subtotal</span>
                              <span>350.00</span>
                            </div>
                            {printForm.showGstBreakdown && (
                              <div className="flex justify-between text-[9px] text-black">
                                <span>CGST 2.5% + SGST 2.5%</span>
                                <span>17.50</span>
                              </div>
                            )}
                            <div className="flex justify-between font-semibold text-[11px] pt-1">
                              <span>NET PAYABLE</span>
                              <span>₹{printForm.showGstBreakdown ? '368.00' : '350.00'}</span>
                            </div>
                          </div>

                          {printForm.showBankDetails === true && (
                            <div className="pt-1 text-center text-[8.5px]">
                              UPI: {shopProfile.upiId || 'merchant@upi'} • Scan &amp; Pay
                            </div>
                          )}
                          {(printForm.billFooterText ?? 'Thank you! Visit Again.').trim() && (
                            <div className="pt-1 text-center text-[9px] font-bold">
                              {(printForm.billFooterText ?? 'Thank you! Visit Again.').trim()}
                            </div>
                          )}
                          {printForm.autoCutPaper && (
                            <div className="text-center text-[8px] text-slate-500 pt-0.5">
                              ✂ --- AUTO CUT ---
                            </div>
                          )}
                        </div>
                      </div>

                      {/* 2. Kitchen KOT Preview (only shown when KOT System is ON) */}
                      {isKotOn && (
                      <div className="bg-slate-100/80 border border-[#1F1B16]/12 rounded-xl p-3 flex flex-col items-center">
                        <div className="text-[10px] font-semibold uppercase tracking-wider text-[#5E554A] mb-2">
                          Kitchen KOT Preview
                        </div>
                        {printForm.autoPrintKotOnBill === 'off' ? (
                          <div className="w-full max-w-[260px] bg-[#FDFBF7] border border-dashed border-slate-300 rounded-lg p-6 text-center text-xs text-slate-500 my-auto">
                            KOT on Bill Print is set to <strong>OFF</strong>. Standalone KOTs still use these settings.
                          </div>
                        ) : (
                          <div className={`w-full ${previewWidthClass} bg-[#FDFBF7] border border-slate-300 shadow-sm p-3 font-mono text-[10px] text-black leading-snug space-y-1.5`}>
                            <div className="text-center font-bold text-[12px]">
                              {(printForm.kotTitle ?? 'KITCHEN ORDER TICKET').trim() || 'KITCHEN ORDER TICKET'}
                            </div>
                            {printForm.kotShowToken !== false && (
                              <div className="text-center font-semibold text-[14px] border-2 border-black py-0.5 tracking-wider">
                                {tokenText}
                              </div>
                            )}
                            <div className="text-center font-bold text-[10px]">
                              KOT-001 • KITCHEN
                            </div>
                            <div className="border-t border-dashed border-slate-400 pt-1 space-y-0.5 text-[9.5px]">
                              {printForm.kotShowTableInfo !== false && (
                                <div>
                                  <strong>Type:</strong> DINE IN • <strong>Table:</strong> T-3
                                </div>
                              )}
                              {printForm.kotShowWaiterName !== false && (
                                <div>
                                  <strong>Waiter:</strong> Rahul
                                </div>
                              )}
                              {printForm.kotShowTime !== false && (
                                <div className="text-[9px]">
                                  <strong>Time:</strong> 12:45:10 PM
                                </div>
                              )}
                            </div>

                            <div className="border-t border-b border-dashed border-slate-400 py-1.5 space-y-1 text-[11px] font-bold">
                              <div className="flex justify-between">
                                <span>Paneer Tikka</span>
                                <span>x1</span>
                              </div>
                              {printForm.kotShowNotes !== false && (
                                <div className="text-[9px] italic font-normal pl-2">
                                  Note: Less spicy
                                </div>
                              )}
                              <div className="flex justify-between">
                                <span>Butter Naan</span>
                                <span>x2</span>
                              </div>
                            </div>

                            {printForm.kotShowNotes !== false && (
                              <div className="text-[9px]">
                                <strong>Note:</strong> Serve hot together
                              </div>
                            )}
                            {printForm.kotAutoCut !== false && (
                              <div className="text-center text-[8px] text-slate-400 pt-0.5">
                                ✂ --- AUTO CUT ---
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                      )}
                    </div>
                  </div>
                );
              })()}
            </div>
            )}
            </div>
            )}

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="submit"
                  disabled={printSaveStatus === 'saving'}
                  className={`px-5 py-2.5 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer disabled:opacity-60 ${
                    printSaveStatus === 'saved'
                      ? 'bg-[#15803D] hover:bg-[#166534]'
                      : printSaveStatus === 'error'
                      ? 'bg-red-600 hover:bg-red-700'
                      : 'bg-[#B45309] hover:bg-[#92400E]'
                  }`}
                >
                  {printSaveStatus === 'saved' ? (
                    <>
                      <CheckCircle2 className="w-4 h-4" /> Saved to Database
                    </>
                  ) : printSaveStatus === 'saving' ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" /> Saving...
                    </>
                  ) : printSaveStatus === 'error' ? (
                    <>
                      <Save className="w-4 h-4" /> Not Saved — Retry
                    </>
                  ) : (
                    <>
                      <Save className="w-4 h-4" /> Save Print Settings
                    </>
                  )}
                </button>
                {printSaveStatus === 'saved' && (
                  <span className="text-xs font-semibold text-[#15803D]">✓ Print settings saved to Supabase</span>
                )}
                {printSaveStatus === 'error' && (
                  <span className="text-xs font-semibold text-red-600">Not saved — check Supabase connection</span>
                )}
              </div>
          </form>
        )}

        {activeTab === 'backup' && (
          <div className="max-w-2xl space-y-6">
            <h3 className="text-sm font-semibold text-[#1F1B16] uppercase tracking-wider border-b border-[#1F1B16]/12 pb-2">
              Database Backup & JSON Data Management
            </h3>

            {/* Last Backup Status Indicator */}
            <div className="flex items-center justify-between p-3.5 bg-[#FDFBF7] border border-[#1F1B16]/12 rounded-xl shadow-xs">
              <div className="flex items-center gap-3">
                <ShieldCheck className={`w-5 h-5 shrink-0 ${lastBackupTime ? 'text-[#15803D]' : 'text-amber-500'}`} />
                <div>
                  <div className="text-xs font-bold text-[#1F1B16]">
                    {lastBackupTime 
                      ? `Last Backup: ${new Date(lastBackupTime).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}`
                      : 'No backup downloaded yet'}
                  </div>
                  <div className="text-[11px] text-[#7B7266]">
                    {lastBackupTime ? 'Your local IndexedDB data was safely saved to disk.' : 'Recommended: Take a manual JSON backup every 7 days.'}
                  </div>
                </div>
              </div>
              <span className={`px-2.5 py-1 rounded-md text-[10px] font-semibold shrink-0 ${lastBackupTime ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>
                {lastBackupTime ? 'Active Protection' : 'Backup Needed'}
              </span>
            </div>

            <div className="p-4 bg-[#F7F4EE] border border-[#1F1B16]/12 rounded-xl space-y-3">
              <div className="font-bold text-[#1F1B16]">Export Complete JSON Database Backup</div>
              <p className="text-[11px] text-[#7B7266]">Download all local products, invoices, stock movements, and settings into a single JSON file for safe offline keeping.</p>
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={handleDownloadBackup}
                  className="px-4 py-2 bg-[#B45309] hover:bg-[#92400E] text-white rounded-lg text-xs font-bold flex items-center gap-1.5 shadow-xs cursor-pointer"
                >
                  <Download className="w-4 h-4" /> Download Backup (.json)
                </button>
                <button
                  onClick={async () => {
                    try {
                      const res = await exportFullMasterExcelWorkbook();
                      onToast('success', 'Master Excel Exported', `${res.filename} (${res.sheets} sheets) saved.`);
                    } catch (err: any) {
                      onToast('error', 'Excel Export Failed', err?.message || 'Could not generate .xlsx workbook.');
                    }
                  }}
                  className="px-4 py-2 bg-[#15803D] hover:bg-[#166534] text-white rounded-lg text-xs font-bold flex items-center gap-1.5 shadow-xs cursor-pointer"
                >
                  <Download className="w-4 h-4" /> Export Full Excel Workbook (.xlsx)
                </button>
              </div>
            </div>

            <div className="p-4 bg-[#F7F4EE] border border-[#1F1B16]/12 rounded-xl space-y-3">
              <div className="font-bold text-[#1F1B16]">Restore Database from Backup JSON or Excel (.xlsx)</div>
              <p className="text-[11px] text-[#7B7266]">Upload a previously exported WebRajya JSON backup or Master Excel (.xlsx) workbook to restore your catalog, customers, and suppliers offline.</p>
              <div className="flex flex-wrap gap-2">
                <label className="inline-flex items-center gap-2 px-4 py-2 bg-[#FDFBF7] hover:bg-[#F7F4EE] text-[#1F1B16] border border-[#1F1B16]/12 rounded-lg text-xs font-bold cursor-pointer shadow-xs">
                  <Upload className="w-4 h-4 text-[#15803D]" /> Select Backup JSON File
                  <input type="file" accept=".json" onChange={handleFileUpload} className="hidden" />
                </label>
                <label className="inline-flex items-center gap-2 px-4 py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-200 rounded-lg text-xs font-bold cursor-pointer shadow-xs">
                  <Upload className="w-4 h-4 text-emerald-700" /> Restore from Excel (.xlsx)
                  <input
                    type="file"
                    accept=".xlsx,.xls"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (!file) return;
                      try {
                        const res = await importFullMasterExcelWorkbook(file);
                        await loadProducts(true);
                        await useCustomerStore.getState().loadCustomers();
                        onToast(
                          'success',
                          'Excel Restore Complete',
                          `Restored ${res.productsUpdated} products, ${res.customersUpdated} customers, ${res.suppliersUpdated} suppliers.`
                        );
                      } catch (err: any) {
                        onToast('error', 'Excel Restore Failed', err?.message || 'Invalid .xlsx workbook.');
                      }
                    }}
                    className="hidden"
                  />
                </label>
              </div>
            </div>

            <ProtectedInstallersCard onToast={onToast} />

            <div className="p-4 bg-[#F7F4EE] border border-[#1F1B16]/12 rounded-xl space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="font-semibold text-[13px] text-[#1F1B16] flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-[#16A34A]" />
                  <span>72-Month GST &amp; Income Tax Retention Lock (Active)</span>
                </div>
                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                  Zero Hard Delete
                </span>
              </div>
              <p className="text-[11px] text-[#5E554A] leading-relaxed">
                Under Section 36 of the CGST Act, 2017, issued invoices, KOTs, and audit logs are retained for 72 months (6 years). Bulk deletion and invoice wiping are permanently disabled. Export a local JSON backup regularly and store a copy on an external drive.
              </p>
            </div>
          </div>
        )}

        {activeTab === 'sound' && (
          <div className="max-w-2xl space-y-6">
            <h3 className="text-sm font-semibold text-[#1F1B16] uppercase tracking-wider border-b border-[#1F1B16]/12 pb-2">
              Sensory Audio Cues & Sound Effects
            </h3>

            <div className="p-4 bg-[#F7F4EE] border border-[#1F1B16]/12 rounded-xl space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-blue-100 text-[#B45309] flex items-center justify-center shrink-0">
                    {soundOn ? <Volume2 className="w-5 h-5" /> : <VolumeX className="w-5 h-5" />}
                  </div>
                  <div>
                    <div className="font-bold text-[#1F1B16]">Audio Feedback & Sound Effects</div>
                    <div className="text-[11px] text-[#7B7266]">Synthesized Web Audio API feedback for barcode scans, item additions, and cash chimes.</div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    const nextState = !soundOn;
                    setSoundEnabled(nextState);
                    setSoundOn(nextState);
                    void handleToggleBillingSetting('soundEnabled', nextState);
                    if (nextState) playBeep();
                    onToast('info', 'Sound Settings', nextState ? 'Audio feedback enabled' : 'Audio muted');
                  }}
                  className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer shrink-0 ${
                    soundOn ? 'bg-[#15803D] text-white shadow-xs' : 'bg-gray-200 text-gray-700'
                  }`}
                >
                  {soundOn ? 'SOUND: ON' : 'SOUND: MUTED'}
                </button>
              </div>

              <div className="pt-3 border-t border-[#1F1B16]/12">
                <div className="text-xs font-bold text-[#1F1B16] mb-2">Test Audio Cues</div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => playBeep()}
                    className="px-3 py-1.5 bg-[#FDFBF7] hover:bg-[#F7F4EE] text-[#B45309] border border-[#BFDBFE] rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-2xs"
                  >
                    <Volume2 className="w-3.5 h-3.5" /> Barcode Beep (880Hz)
                  </button>
                  <button
                    type="button"
                    onClick={() => playCashChime()}
                    className="px-3 py-1.5 bg-[#FDFBF7] hover:bg-[#F0FDF4] text-[#15803D] border border-[#86EFAC] rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-2xs"
                  >
                    <Volume2 className="w-3.5 h-3.5" /> Sale Complete Chime
                  </button>
                  <button
                    type="button"
                    onClick={() => playError()}
                    className="px-3 py-1.5 bg-[#FDFBF7] hover:bg-[#FEF2F2] text-[#DC2626] border border-[#FCA5A5] rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-2xs"
                  >
                    <Volume2 className="w-3.5 h-3.5" /> Alert / Error Tone
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'shortcuts' && (
          <div className="max-w-4xl space-y-6">
            <div className="flex items-center justify-between border-b border-[#1F1B16]/12 pb-2">
              <div>
                <h3 className="text-sm font-semibold text-[#1F1B16] uppercase tracking-wider flex items-center gap-2">
                  <Keyboard className="w-4 h-4 text-blue-600" /> POS Hotkeys & Cashier Quick Reference
                </h3>
                <p className="text-[11px] text-[#7B7266] mt-0.5">
                  Full reference guide for high-speed cashier billing, keyboard hotkeys, and barcode navigation.
                </p>
              </div>
              <span className="text-[10px] font-semibold uppercase px-2.5 py-0.5 rounded-full border bg-blue-50 text-blue-700 border-blue-200">
                F2 – F11 Active
              </span>
            </div>

            {/* Quick Summary Banner */}
            <div className="p-4 bg-gradient-to-r from-blue-50/80 to-indigo-50/80 border border-blue-200/80 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                  <Keyboard className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="text-xs font-bold text-blue-950">Zero-Mouse Billing Engine</h4>
                  <p className="text-[11px] text-blue-900/80 mt-0.5">
                    Cashiers can complete a full billing transaction in under 5 seconds using only the keyboard and barcode scanner.
                  </p>
                </div>
              </div>
              {typeof window !== 'undefined' && !window.electronAPI?.isElectron && (
                <a
                  href={WINDOWS_EXE_URL}
                  className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold inline-flex items-center gap-1.5 shrink-0 shadow-xs transition-colors cursor-pointer"
                  title="Download WebRajya for Windows (.exe)"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download Windows App</span>
                </a>
              )}
            </div>

            {/* Hotkeys Grid */}
            <div className="space-y-3">
              <h4 className="text-xs font-semibold text-[#1F1B16] uppercase tracking-wider">
                Keyboard Hotkeys (F2 to F11)
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {[
                  {
                    key: 'F2',
                    label: 'New Bill',
                    color: 'bg-blue-600 text-white',
                    desc: 'Opens remark prompt / resets billing cart to start a new sale transaction cleanly.'
                  },
                  {
                    key: 'F3',
                    label: '+ Client / Customer',
                    color: 'bg-slate-700 text-white',
                    desc: 'Quickly select an existing customer or register a new client with GSTIN, phone & address.'
                  },
                  {
                    key: 'F4',
                    label: 'Search Product Catalog',
                    color: 'bg-slate-700 text-white',
                    desc: 'Opens full product picker with category filter, search, price & live stock balance.'
                  },
                  {
                    key: 'F6',
                    label: 'Toggle GST Mode',
                    color: 'bg-emerald-600 text-white',
                    desc: 'Instant toggle between GST Tax Invoice (with CGST/SGST/IGST) and Simple Estimate Bill.'
                  },
                  {
                    key: 'F7',
                    label: 'Only Save (No Print)',
                    color: 'bg-emerald-600 text-white',
                    desc: 'Saves invoice to database, reduces product inventory, without opening printer dialog.'
                  },
                  {
                    key: 'F8',
                    label: 'Quick Settle (Cash/UPI)',
                    color: 'bg-emerald-600 text-white',
                    desc: 'Opens instant payment settlement modal with Cash, UPI, Split payment and tender change.'
                  },
                  {
                    key: 'F9',
                    label: 'Save & Print Bill',
                    color: 'bg-amber-500 text-white',
                    desc: 'Saves bill, adjusts stock, and dispatches instant print job to configured thermal/A5 printer.'
                  },
                  {
                    key: 'F10',
                    label: 'Hold / Park Draft',
                    color: 'bg-rose-600 text-white',
                    desc: 'Parks the current bill in memory so you can serve another customer, then resume anytime.'
                  },
                  {
                    key: 'F11',
                    label: 'Clear Bill',
                    color: 'bg-rose-600 text-white',
                    desc: 'Completely empties current items cart after confirmation.'
                  }
                ].map((item) => (
                  <div
                    key={item.key}
                    className="p-3 bg-[#F7F4EE] border border-[#1F1B16]/10 hover:border-[#1F1B16]/15 rounded-xl flex items-start gap-3 transition-colors"
                  >
                    <div className={`px-2.5 py-1 rounded-lg text-xs font-semibold font-mono shadow-xs shrink-0 ${item.color}`}>
                      {item.key}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="font-bold text-xs text-[#1F1B16]">{item.label}</div>
                      <div className="text-[11px] text-[#7B7266] mt-0.5 leading-relaxed">{item.desc}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Workflow Tips Card */}
            <div className="p-4 bg-[#FDFBF7] border border-[#1F1B16]/12 rounded-2xl space-y-3">
              <h4 className="text-xs font-semibold text-[#1F1B16] uppercase tracking-wider flex items-center gap-1.5">
                <Zap className="w-4 h-4 text-amber-500" />
                Barcode Gun & Fast Cashier Pro-Tips
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs text-[#334155]">
                <div className="p-3 bg-amber-50/50 border border-amber-200/70 rounded-xl space-y-1">
                  <div className="font-bold text-[#1F1B16] flex items-center gap-1.5">
                    <span>🔫 Barcode Scanner</span>
                  </div>
                  <p className="text-[11px] text-[#7B7266] leading-relaxed">
                    Point & scan any product barcode. The item is automatically added to cart. Scanning again increments quantity by 1.
                  </p>
                </div>

                <div className="p-3 bg-blue-50/50 border border-blue-200/70 rounded-xl space-y-1">
                  <div className="font-bold text-[#1F1B16] flex items-center gap-1.5">
                    <span>↵ Enter Key Navigation</span>
                  </div>
                  <p className="text-[11px] text-[#7B7266] leading-relaxed">
                    Press Enter after barcode or product selection to jump straight into Qty, Rate, and Discount fields without reaching for the mouse.
                  </p>
                </div>

                <div className="p-3 bg-emerald-50/50 border border-emerald-200/70 rounded-xl space-y-1">
                  <div className="font-bold text-[#1F1B16] flex items-center gap-1.5">
                    <span>⚡ Instant Settlement</span>
                  </div>
                  <p className="text-[11px] text-[#7B7266] leading-relaxed">
                    Press <span className="font-bold text-emerald-700">F8</span> then press Enter to immediately confirm cash payment, or press <span className="font-bold text-amber-700">F9</span> to instantly print.
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'docs' && (
          <DocsAndInstallerTab onToast={onToast} />
        )}
      </div>

      {/* Secondary Bottom Return Button */}
      <div className="flex justify-start pt-1">
        <button
          type="button"
          onClick={() => {
            window.scrollTo({ top: 0, behavior: 'smooth' });
            setActiveTab(null);
          }}
          className="flex items-center gap-2 px-4 py-2.5 bg-[#FDFBF7] hover:bg-[#F7F4EE] border border-[#1F1B16]/12 text-[#5E554A] hover:text-[#1F1B16] rounded-xl text-xs font-bold transition-colors cursor-pointer shadow-2xs active:scale-95"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Settings Menu</span>
        </button>
      </div>
    </div>
  )}

  {/* PWA / Windows App Installation Modal */}
      <PwaInstallModal
        isOpen={isInstallModalOpen}
        onClose={() => setIsInstallModalOpen(false)}
        onInstall={promptInstall}
        hasNativePrompt={hasNativePrompt}
        isInstalled={isInstalled}
        isIos={isIos}
        initialTab={installModalTab}
      />

      {/* Barcode & Serial Label Sticker Modal */}
      <BarcodeGeneratorModal
        isOpen={isBarcodeModalOpen}
        onClose={() => setIsBarcodeModalOpen(false)}
        products={products}
        shopProfile={shopProfile}
        onToast={onToast}
      />

      {/* Set / Change Admin PIN Modal */}
      <Modal
        isOpen={isSetPinModalOpen}
        onClose={() => setIsSetPinModalOpen(false)}
        title={billingForm.adminPinHash ? 'Change Admin PIN' : 'Set Admin PIN'}
        subtitle="Protects Products, Stock, and Settings every time they are opened"
        maxWidth="sm"
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setPinFormError('');
            if (billingForm.adminPinHash) {
              if (!currentPinInput.trim()) {
                setPinFormError('Please enter your current PIN.');
                return;
              }
              const currentHash = await hashPassword(currentPinInput.trim());
              if (!constantTimeEqual(currentHash.toLowerCase(), billingForm.adminPinHash.toLowerCase())) {
                setPinFormError('Current PIN is incorrect.');
                return;
              }
            }
            const cleanNew = newPinInput.trim();
            if (!/^\d{4,6}$/.test(cleanNew)) {
              setPinFormError('PIN must be 4 to 6 digits (numbers only).');
              return;
            }
            if (cleanNew !== confirmPinInput.trim()) {
              setPinFormError('New PIN and Confirm PIN do not match.');
              return;
            }
            const newHash = await hashPassword(cleanNew);
            const updated: BillingSettings = {
              ...billingForm,
              adminPinHash: newHash,
              pinLockEnabled: true
            };
            setBillingForm(updated);
            await saveBillingSettings(updated);
            setIsSetPinModalOpen(false);
            onToast('success', 'PIN Saved & Enabled', 'Products, Stock, and Settings are now PIN protected.');
          }}
          className="space-y-3.5 font-sans text-[#1F1B16]"
        >
          {billingForm.adminPinHash && (
            <div>
              <label className="block text-xs font-bold uppercase text-[#5E554A] mb-1">
                Current PIN
              </label>
              <input
                type="password"
                inputMode="numeric"
                autoFocus
                maxLength={6}
                value={currentPinInput}
                onChange={(e) => setCurrentPinInput(e.target.value.replace(/\D/g, ''))}
                placeholder="••••"
                className="w-full h-10 px-3 bg-[#FDFBF7] border border-[#1F1B16]/15 rounded-lg text-center font-mono font-semibold tracking-[0.35em] focus:border-[#B45309] focus:outline-none"
              />
            </div>
          )}
          <div>
            <label className="block text-xs font-bold uppercase text-[#5E554A] mb-1">
              New PIN (4–6 Digits)
            </label>
            <input
              type="password"
              inputMode="numeric"
              autoFocus={!billingForm.adminPinHash}
              maxLength={6}
              value={newPinInput}
              onChange={(e) => setNewPinInput(e.target.value.replace(/\D/g, ''))}
              placeholder="••••"
              className="w-full h-10 px-3 bg-[#FDFBF7] border border-[#1F1B16]/15 rounded-lg text-center font-mono font-semibold tracking-[0.35em] focus:border-[#B45309] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-bold uppercase text-[#5E554A] mb-1">
              Confirm New PIN
            </label>
            <input
              type="password"
              inputMode="numeric"
              maxLength={6}
              value={confirmPinInput}
              onChange={(e) => setConfirmPinInput(e.target.value.replace(/\D/g, ''))}
              placeholder="••••"
              className="w-full h-10 px-3 bg-[#FDFBF7] border border-[#1F1B16]/15 rounded-lg text-center font-mono font-semibold tracking-[0.35em] focus:border-[#B45309] focus:outline-none"
            />
          </div>
          {pinFormError && (
            <p className="text-xs font-bold text-[#DC2626]">{pinFormError}</p>
          )}
          <div className="flex justify-end gap-2 pt-2 border-t border-[#1F1B16]/10">
            <button
              type="button"
              onClick={() => setIsSetPinModalOpen(false)}
              className="px-4 py-2 rounded-lg text-xs font-bold text-[#5E554A] bg-slate-100 hover:bg-slate-200 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg text-xs font-semibold text-white bg-[#B45309] hover:bg-[#92400E] cursor-pointer"
            >
              Save & Enable PIN
            </button>
          </div>
        </form>
      </Modal>

      {/* Verify Current PIN before Disabling PIN Lock */}
      <PinUnlockModal
        isOpen={pendingPinDisable}
        title="Disable PIN Lock"
        subtitle="Enter your current PIN to turn off PIN protection"
        expectedPinHash={billingForm.adminPinHash || ''}
        onClose={() => setPendingPinDisable(false)}
        onSuccess={() => {
          setPendingPinDisable(false);
          handleToggleBillingSetting('pinLockEnabled', false);
        }}
      />

      {/* Change Admin Login Password Modal */}
      <Modal
        isOpen={isAdminPwdModalOpen}
        onClose={() => setIsAdminPwdModalOpen(false)}
        title="Change Admin Password"
        subtitle="Updates the Admin sign-in password across all connected devices"
        maxWidth="sm"
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setAdminPwdError('');
            const cur = currentAdminPwd.trim();
            const nxt = newAdminPwd.trim();
            const conf = confirmAdminPwd.trim();
            if (!cur) {
              setAdminPwdError('Please enter your current Admin password.');
              return;
            }
            const curHash = await hashPassword(cur);
            const expectedCurHash = (
              billingForm.adminPasswordHash ||
              '0c97ca9ae7626bacd5c02bf1b64715c1f8f5018828fc3ff7c2186cc4a3848283'
            ).toLowerCase();
            if (!constantTimeEqual(curHash.toLowerCase(), expectedCurHash)) {
              setAdminPwdError('Current Admin password is incorrect.');
              return;
            }
            if (nxt.length < 4) {
              setAdminPwdError('New password must be at least 4 characters.');
              return;
            }
            if (nxt !== conf) {
              setAdminPwdError('New password and Confirm password do not match.');
              return;
            }
            const newHash = await hashPassword(nxt);
            const updated: BillingSettings = {
              ...billingForm,
              adminPasswordHash: newHash,
            };
            setBillingForm(updated);
            await saveBillingSettings(updated);

            // Also keep any 'admin' row in staff_users in sync if present
            const client = getSupabaseClient();
            if (client) {
              void Promise.resolve(
                client
                  .from('staff_users')
                  .update({ password_hash: newHash, updated_at: new Date().toISOString() })
                  .ilike('name', 'admin')
              ).catch(() => {});
            }

            setIsAdminPwdModalOpen(false);
            onToast('success', 'Admin Password Updated', 'New Admin login password saved and synced.');
          }}
          className="space-y-3.5 font-sans text-[#1F1B16]"
        >
          <div>
            <label className="block text-xs font-bold uppercase text-[#5E554A] mb-1">
              Current Admin Password
            </label>
            <input
              type="password"
              autoFocus
              value={currentAdminPwd}
              onChange={(e) => setCurrentAdminPwd(e.target.value)}
              placeholder="Enter current password"
              className="w-full h-10 px-3 bg-[#FDFBF7] border border-[#1F1B16]/15 rounded-lg font-mono text-sm focus:border-[#7C3AED] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-bold uppercase text-[#5E554A] mb-1">
              New Admin Password
            </label>
            <input
              type="password"
              value={newAdminPwd}
              onChange={(e) => setNewAdminPwd(e.target.value)}
              placeholder="Minimum 4 characters"
              className="w-full h-10 px-3 bg-[#FDFBF7] border border-[#1F1B16]/15 rounded-lg font-mono text-sm focus:border-[#7C3AED] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-bold uppercase text-[#5E554A] mb-1">
              Confirm New Password
            </label>
            <input
              type="password"
              value={confirmAdminPwd}
              onChange={(e) => setConfirmAdminPwd(e.target.value)}
              placeholder="Re-enter new password"
              className="w-full h-10 px-3 bg-[#FDFBF7] border border-[#1F1B16]/15 rounded-lg font-mono text-sm focus:border-[#7C3AED] focus:outline-none"
            />
          </div>
          {adminPwdError && (
            <p className="text-xs font-bold text-[#DC2626]">{adminPwdError}</p>
          )}
          <div className="flex justify-end gap-2 pt-2 border-t border-[#1F1B16]/10">
            <button
              type="button"
              onClick={() => setIsAdminPwdModalOpen(false)}
              className="px-4 py-2 rounded-lg text-xs font-bold text-[#5E554A] bg-slate-100 hover:bg-slate-200 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg text-xs font-semibold text-white bg-[#7C3AED] hover:bg-[#6D28D9] cursor-pointer"
            >
              Save New Password
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

