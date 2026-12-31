import React, { useState } from 'react';
import {
  FileText,
  Download,
  Printer,
  Copy,
  Check,
  Monitor,
  BookOpen,
  ShieldCheck,
  Terminal,
  CheckCircle2,
  FileSpreadsheet,
  Lock,
  Unlock,
  Smartphone,
  Laptop,
} from 'lucide-react';
import {
  WINDOWS_EXE_URL,
  MAC_DMG_URL,
  ANDROID_APK_URL,
  verifyDeveloperDownloadPassword,
} from '../../utils/constants';
import {
  markdownToHtml,
  downloadAsWordDoc,
  downloadAsPdf,
} from '../../utils/docExporter';
import { useSettingsStore } from '../../store/useSettingsStore';
import { useStaffStore } from '../../store/useStaffStore';

import userManualMd from '../../../docs/RESTAURANT_POS_USER_MANUAL.md?raw';
import backupGuideMd from '../../../docs/BACKUP_AND_RECOVERY_GUIDE.md?raw';
import printGuideMd from '../../../docs/PRINT_TESTING_GUIDE.md?raw';
import billingSpecMd from '../../../docs/BILLING_ENGINE_SPEC.md?raw';
import commercialAgreementMd from '../../../docs/WHITE_LABEL_COMMERCIAL_AGREEMENT.md?raw';

interface DocsAndInstallerTabProps {
  onToast: (type: 'success' | 'error' | 'info', title: string, desc?: string) => void;
}

interface ClientDocument {
  id: string;
  title: string;
  filename: string;
  badge: string;
  description: string;
  content: string;
}

const CLIENT_DOCUMENTS: ClientDocument[] = [
  {
    id: 'user-manual',
    title: 'Restaurant POS User Manual',
    filename: 'RESTAURANT_POS_USER_MANUAL.md',
    badge: 'Primary Guide',
    description: 'Login, Dine-In (Tables + KOT + Hold + Bill), Takeaway, Menu, Settings, Hotkeys & Troubleshooting.',
    content: userManualMd,
  },
  {
    id: 'backup-guide',
    title: 'Backup & Recovery Guide',
    filename: 'BACKUP_AND_RECOVERY_GUIDE.md',
    badge: 'Data Safety',
    description: 'Step-by-step instructions for local JSON database backups and 1-click restore.',
    content: backupGuideMd,
  },
  {
    id: 'print-guide',
    title: 'Thermal Print & KOT Testing Guide',
    filename: 'PRINT_TESTING_GUIDE.md',
    badge: 'Hardware',
    description: '80mm / 58mm thermal setup, silent printing, and Bill → Auto-Cut → KOT verification.',
    content: printGuideMd,
  },
  {
    id: 'billing-spec',
    title: 'Billing & Tax Engine Spec',
    filename: 'BILLING_ENGINE_SPEC.md',
    badge: 'Reference',
    description: 'Invoice numbering, Simple vs GST calculation rules, and rounding behavior.',
    content: billingSpecMd,
  },
  {
    id: 'commercial-agreement',
    title: 'White-Label Commercial Agreement',
    filename: 'WHITE_LABEL_COMMERCIAL_AGREEMENT.md',
    badge: 'Legal',
    description: 'Standard client handover and licensing agreement template.',
    content: commercialAgreementMd,
  },
];

export const DocsAndInstallerTab: React.FC<DocsAndInstallerTabProps> = ({ onToast }) => {
  const { billingSettings } = useSettingsStore();
  const { staff, loadStaff } = useStaffStore();
  const [selectedDocId, setSelectedDocId] = useState<string>(CLIENT_DOCUMENTS[0].id);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [isCheckingExe, setIsCheckingExe] = useState(false);
  const [devPasswordInput, setDevPasswordInput] = useState('');
  const [isDownloadsUnlocked, setIsDownloadsUnlocked] = useState(false);

  const handleUnlockDownloads = (e: React.FormEvent) => {
    e.preventDefault();
    if (verifyDeveloperDownloadPassword(devPasswordInput)) {
      setIsDownloadsUnlocked(true);
      setDevPasswordInput('');
      onToast('success', 'Developer Downloads Unlocked', 'You can now download Windows, Mac, and Android installers.');
    } else {
      onToast('error', 'Invalid Developer Password', 'Only authorized developers can download installers.');
    }
  };

  const triggerProtectedDownload = (url: string, label: string) => {
    if (!isDownloadsUnlocked) {
      onToast('error', 'Password Required', 'Enter the developer password to unlock installer downloads.');
      return;
    }
    const a = document.createElement('a');
    a.href = url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    onToast('success', 'Download Started', `${label} installer download started.`);
  };
  const [isExportingPdf, setIsExportingPdf] = useState(false);

  React.useEffect(() => {
    void loadStaff();
  }, [loadStaff]);

  const isCustomAdminPwd = Boolean(billingSettings?.adminPasswordHash);
  const activeStaffNames = staff.filter((s) => s.isActive !== false).map((s) => s.name);

  const selectedDoc = CLIENT_DOCUMENTS.find((d) => d.id === selectedDocId) || CLIENT_DOCUMENTS[0];

  const handleCopy = async (key: string, value: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      onToast('success', 'Copied', `${label} copied to clipboard.`);
      setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 2000);
    } catch {
      onToast('error', 'Copy Failed', 'Could not access clipboard.');
    }
  };

  const handleDownloadPdf = async (doc: ClientDocument) => {
    setIsExportingPdf(true);
    try {
      await downloadAsPdf([doc]);
      onToast('success', 'PDF Downloaded', `${doc.title}.pdf saved.`);
    } catch {
      onToast('error', 'PDF Export Failed', 'Could not generate PDF file.');
    } finally {
      setIsExportingPdf(false);
    }
  };

  const handleDownloadDoc = (doc: ClientDocument) => {
    downloadAsWordDoc([doc]);
    onToast('success', 'Word Document Downloaded', `${doc.title}.doc saved.`);
  };

  const handleDownloadAllPdf = async () => {
    setIsExportingPdf(true);
    try {
      await downloadAsPdf(CLIENT_DOCUMENTS, 'WebRajya-Restaurant-POS-All-Documents.pdf');
      onToast('success', 'All Docs PDF Ready', 'Combined PDF with all 5 documents downloaded.');
    } catch {
      onToast('error', 'PDF Export Failed', 'Could not generate combined PDF.');
    } finally {
      setIsExportingPdf(false);
    }
  };

  const handleDownloadAllDoc = () => {
    downloadAsWordDoc(CLIENT_DOCUMENTS, 'WebRajya-Restaurant-POS-All-Documents.doc');
    onToast('success', 'All Docs Word File Ready', 'Combined .doc file with all 5 documents downloaded.');
  };

  const handlePrintDoc = (doc: ClientDocument) => {
    const printWin = window.open('', '_blank', 'width=840,height=900');
    if (!printWin) {
      onToast('error', 'Popup Blocked', 'Allow popups to print this document.');
      return;
    }
    const renderedHtml = markdownToHtml(doc.content);
    printWin.document.write(`
      <!doctype html>
      <html>
        <head>
          <title>${doc.title}</title>
          <style>
            body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #1F1B16; padding: 32px; max-width: 820px; margin: 0 auto; line-height: 1.55; font-size: 13px; }
            @media print { body { padding: 12px; } }
          </style>
        </head>
        <body>
          ${renderedHtml}
          <script>window.onload = () => { window.print(); };</script>
        </body>
      </html>
    `);
    printWin.document.close();
  };

  const handleDownloadWindowsInstaller = async () => {
    setIsCheckingExe(true);
    try {
      const res = await fetch('/downloads/WebRajya-Invoice-Setup.exe', { method: 'HEAD' });
      const contentType = res.headers.get('content-type') || '';
      if (res.ok && !contentType.includes('text/html')) {
        const a = document.createElement('a');
        a.href = '/downloads/WebRajya-Invoice-Setup.exe';
        a.download = 'WebRajya-Invoice-Setup.exe';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        onToast('success', 'Downloading Installer', 'WebRajya-Invoice-Setup.exe download started.');
      } else {
        onToast(
          'info',
          'Build Windows Installer First',
          'Run "npm run dist:win" to generate release/WebRajya-Invoice-Setup.exe (or copy it to public/downloads/).'
        );
      }
    } catch {
      onToast(
        'info',
        'Build Windows Installer First',
        'Run "npm run dist:win" to generate release/WebRajya-Invoice-Setup.exe.'
      );
    } finally {
      setIsCheckingExe(false);
    }
  };

  return (
    <div className="max-w-5xl space-y-6 text-[#1F1B16]">
      {/* Section Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#1F1B16]/10 pb-3">
        <div>
          <h3 className="text-[15px] font-semibold text-[#1F1B16] flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-[#5E554A]" strokeWidth={1.5} />
            <span>User Manual, Client Docs & Windows Installer</span>
          </h3>
          <p className="text-[12px] text-[#7B7266] mt-0.5">
            Read, download, or print all client documentation and access the Windows desktop installer offline.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleDownloadAllDoc}
            className="px-3.5 py-2 bg-[#F7F4EE] hover:bg-[#EFE9DD] border border-[#1F1B16]/15 text-[#1F1B16] rounded-lg text-[12px] font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" strokeWidth={1.5} />
            <span>Download All (.doc)</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadAllPdf}
            disabled={isExportingPdf}
            className="px-3.5 py-2 bg-[#1F1B16] hover:bg-[#332D25] disabled:opacity-60 text-[#FDFBF7] rounded-lg text-[12px] font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <Download className="w-3.5 h-3.5" strokeWidth={1.5} />
            <span>{isExportingPdf ? 'Generating...' : 'Download All (.pdf)'}</span>
          </button>
        </div>
      </div>

      {/* Developer-Protected Multi-Platform App Installers Card */}
      <div className="bg-[#F7F4EE] border border-[#1F1B16]/12 rounded-xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-[#FDFBF7] border border-[#1F1B16]/10 flex items-center justify-center text-[#1F1B16] shrink-0">
              {isDownloadsUnlocked ? (
                <Unlock className="w-5 h-5 text-[#15803D]" strokeWidth={1.5} />
              ) : (
                <Lock className="w-5 h-5 text-[#B45309]" strokeWidth={1.5} />
              )}
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h4 className="text-[14px] font-semibold text-[#1F1B16]">
                  Download POS Installers (Windows, MacBook &amp; Android)
                </h4>
                <span className={`text-[11px] font-medium px-2 py-0.5 rounded-full border ${
                  isDownloadsUnlocked
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-amber-50 border-amber-200 text-amber-800'
                }`}>
                  {isDownloadsUnlocked ? 'Developer Unlocked' : 'Developer Password Required'}
                </span>
              </div>
              <p className="text-[12px] text-[#7B7266] mt-1 leading-relaxed">
                100% offline installers with built-in silent print server. Protected by developer password.
              </p>
            </div>
          </div>

          {isDownloadsUnlocked && (
            <button
              type="button"
              onClick={() => setIsDownloadsUnlocked(false)}
              className="px-3 py-1.5 bg-[#FDFBF7] hover:bg-[#EFE9DD] border border-[#1F1B16]/15 text-[#1F1B16] rounded-lg text-[11px] font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
            >
              <Lock className="w-3.5 h-3.5" /> Lock Downloads
            </button>
          )}
        </div>

        {!isDownloadsUnlocked ? (
          <form onSubmit={handleUnlockDownloads} className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 bg-[#FDFBF7] border border-[#1F1B16]/12 rounded-xl p-3">
            <input
              type="password"
              value={devPasswordInput}
              onChange={(e) => setDevPasswordInput(e.target.value)}
              placeholder="Enter Developer Password to unlock downloads..."
              data-no-uppercase="true"
              className="flex-1 h-9 px-3 bg-white border border-[#1F1B16]/15 rounded-lg text-xs font-mono text-[#1F1B16] focus:outline-none focus:border-[#B45309]"
            />
            <button
              type="submit"
              className="h-9 px-4 bg-[#1F1B16] hover:bg-[#332D25] text-white rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
            >
              <Unlock className="w-3.5 h-3.5" /> Unlock Downloads
            </button>
          </form>
        ) : (
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <button
                type="button"
                onClick={() => triggerProtectedDownload(WINDOWS_EXE_URL, 'Windows (.exe)')}
                className="p-3 bg-[#FDFBF7] hover:bg-white border border-[#1F1B16]/15 rounded-xl text-left flex items-center justify-between gap-2 cursor-pointer transition-colors"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <Monitor className="w-5 h-5 text-[#123B70] shrink-0" />
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[#1F1B16]">Windows App (.exe)</div>
                    <div className="text-[10px] text-[#7B7266] truncate">64-bit NSIS Installer</div>
                  </div>
                </div>
                <Download className="w-4 h-4 text-[#15803D] shrink-0" />
              </button>

              <button
                type="button"
                onClick={() => triggerProtectedDownload(MAC_DMG_URL, 'MacBook (.dmg)')}
                className="p-3 bg-[#FDFBF7] hover:bg-white border border-[#1F1B16]/15 rounded-xl text-left flex items-center justify-between gap-2 cursor-pointer transition-colors"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <Laptop className="w-5 h-5 text-[#1F1B16] shrink-0" />
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[#1F1B16]">MacBook App (.dmg)</div>
                    <div className="text-[10px] text-[#7B7266] truncate">Apple Silicon / Intel</div>
                  </div>
                </div>
                <Download className="w-4 h-4 text-[#15803D] shrink-0" />
              </button>

              <button
                type="button"
                onClick={() => triggerProtectedDownload(ANDROID_APK_URL, 'Android (.apk)')}
                className="p-3 bg-[#FDFBF7] hover:bg-white border border-[#1F1B16]/15 rounded-xl text-left flex items-center justify-between gap-2 cursor-pointer transition-colors"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <Smartphone className="w-5 h-5 text-[#15803D] shrink-0" />
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[#1F1B16]">Android App (.apk)</div>
                    <div className="text-[10px] text-[#7B7266] truncate">Phone / Tablet / POS</div>
                  </div>
                </div>
                <Download className="w-4 h-4 text-[#15803D] shrink-0" />
              </button>
            </div>
            <div className="text-[11px] text-[#5E554A] bg-[#FDFBF7] border border-[#1F1B16]/10 rounded-lg px-3 py-2">
              <strong>MacBook Tip:</strong> If Safari shows &quot;damaged&quot; on first open, drag to Applications and run{' '}
              <code className="font-mono bg-[#F7F4EE] px-1 py-0.5 rounded">xattr -cr &quot;/Applications/WebRajya Invoice POS.app&quot;</code>
            </div>
          </div>
        )}

        {/* Build & Print Bridge Commands */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-[#1F1B16]/10">
          <div className="bg-[#FDFBF7] border border-[#1F1B16]/10 rounded-lg p-3 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-[#7B7266] flex items-center gap-1.5">
                <Terminal className="w-3.5 h-3.5" strokeWidth={1.5} />
                <span>Build Windows Installer (.exe)</span>
              </div>
              <code className="block text-[12px] font-mono text-[#1F1B16] mt-1 truncate">
                npm run dist:win
              </code>
              <span className="block text-[11px] text-[#7B7266] mt-0.5 truncate">
                Output: release/WebRajya-Invoice-Setup.exe
              </span>
            </div>
            <button
              type="button"
              onClick={() => handleCopy('dist-win', 'npm run dist:win', 'Build command')}
              className="px-2.5 py-1.5 rounded-md bg-[#F7F4EE] hover:bg-[#EFE9DD] border border-[#1F1B16]/10 text-[11px] font-medium text-[#1F1B16] inline-flex items-center gap-1 shrink-0 cursor-pointer"
            >
              {copiedKey === 'dist-win' ? <Check className="w-3.5 h-3.5 text-[#16A34A]" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedKey === 'dist-win' ? 'Copied' : 'Copy'}</span>
            </button>
          </div>

          <div className="bg-[#FDFBF7] border border-[#1F1B16]/10 rounded-lg p-3 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-[#7B7266] flex items-center gap-1.5">
                <Printer className="w-3.5 h-3.5" strokeWidth={1.5} />
                <span>Optional Browser Silent Print Bridge</span>
              </div>
              <code className="block text-[12px] font-mono text-[#1F1B16] mt-1 truncate">
                node scripts/print-bridge.mjs
              </code>
              <span className="block text-[11px] text-[#7B7266] mt-0.5 truncate">
                Local URL: http://127.0.0.1:9191
              </span>
            </div>
            <button
              type="button"
              onClick={() => handleCopy('bridge', 'node scripts/print-bridge.mjs', 'Print bridge command')}
              className="px-2.5 py-1.5 rounded-md bg-[#F7F4EE] hover:bg-[#EFE9DD] border border-[#1F1B16]/10 text-[11px] font-medium text-[#1F1B16] inline-flex items-center gap-1 shrink-0 cursor-pointer"
            >
              {copiedKey === 'bridge' ? <Check className="w-3.5 h-3.5 text-[#16A34A]" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedKey === 'bridge' ? 'Copied' : 'Copy'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Client Handover Credentials & Quick Checklist */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div className="bg-[#FDFBF7] border border-[#1F1B16]/10 rounded-xl p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-[13px] font-semibold text-[#1F1B16]">
              <ShieldCheck className="w-4 h-4 text-[#5E554A]" strokeWidth={1.5} />
              <span>Login Credentials (From Settings)</span>
            </div>
            <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-[#F7F4EE] border border-[#1F1B16]/10 text-[#5E554A]">
              Login by Name
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2 pt-0.5">
            <div className="bg-[#F7F4EE] border border-[#1F1B16]/8 rounded-lg px-3 py-2">
              <div className="text-[11px] text-[#7B7266]">Admin Login ID (Name)</div>
              <div className="text-[12px] font-mono font-medium text-[#1F1B16] select-all">admin</div>
            </div>
            <div className="bg-[#F7F4EE] border border-[#1F1B16]/8 rounded-lg px-3 py-2">
              <div className="text-[11px] text-[#7B7266]">Admin Password</div>
              <div className="text-[12px] font-medium text-[#1F1B16]">
                {isCustomAdminPwd ? 'Custom Set (in General Settings)' : 'Default (Change in General Settings)'}
              </div>
            </div>
          </div>
          <div className="text-[11px] text-[#7B7266]">
            Staff Logins ({activeStaffNames.length} active):{' '}
            <span className="text-[#1F1B16] font-medium">
              {activeStaffNames.length > 0 ? activeStaffNames.join(', ') : 'None yet — add in Settings → Staff & Roles'}
            </span>
          </div>
        </div>

        <div className="bg-[#FDFBF7] border border-[#1F1B16]/10 rounded-xl p-4 space-y-1.5">
          <div className="flex items-center gap-2 text-[13px] font-semibold text-[#1F1B16]">
            <CheckCircle2 className="w-4 h-4 text-[#16A34A]" strokeWidth={1.5} />
            <span>Client Delivery Checklist</span>
          </div>
          <ul className="text-[12px] text-[#5E554A] space-y-1 pt-0.5">
            <li>1. Deliver <code className="font-mono text-[11px] bg-[#F7F4EE] px-1 py-0.5 rounded">WebRajya-Invoice-Setup.exe</code></li>
            <li>2. Share Restaurant POS User Manual &amp; Backup Guide</li>
            <li>3. Configure Restaurant Profile, GST Mode &amp; Printer</li>
            <li>4. Create Staff PINs &amp; take initial JSON backup</li>
          </ul>
        </div>
      </div>

      {/* Document Library: Selector + Live Reader */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left: Document List */}
        <div className="lg:col-span-4 space-y-2">
          <div className="text-[12px] font-semibold text-[#5E554A] px-1">
            All Client Documents ({CLIENT_DOCUMENTS.length})
          </div>
          {CLIENT_DOCUMENTS.map((doc) => {
            const isSelected = doc.id === selectedDoc.id;
            return (
              <div
                key={doc.id}
                onClick={() => setSelectedDocId(doc.id)}
                className={`p-3.5 rounded-xl border cursor-pointer transition-all ${
                  isSelected
                    ? 'bg-[#FDFBF7] border-[#1F1B16]/35 shadow-[0_1px_3px_rgba(0,0,0,0.06)]'
                    : 'bg-[#F7F4EE]/70 border-[#1F1B16]/10 hover:bg-[#FDFBF7]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <FileText className="w-4 h-4 text-[#5E554A] shrink-0" strokeWidth={1.5} />
                    <span className="text-[13px] font-semibold text-[#1F1B16] truncate">
                      {doc.title}
                    </span>
                  </div>
                  <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-[#FDFBF7] border border-[#1F1B16]/10 text-[#5E554A] shrink-0">
                    {doc.badge}
                  </span>
                </div>
                <p className="text-[11px] text-[#7B7266] mt-1.5 leading-relaxed">
                  {doc.description}
                </p>
              </div>
            );
          })}
        </div>

        {/* Right: Document Reader & Actions */}
        <div className="lg:col-span-8 bg-[#FDFBF7] border border-[#1F1B16]/12 rounded-xl flex flex-col overflow-hidden">
          <div className="px-4 py-3 border-b border-[#1F1B16]/10 bg-[#F7F4EE] flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-[13px] font-semibold text-[#1F1B16] truncate">
                {selectedDoc.title}
              </div>
              <div className="text-[11px] font-mono text-[#7B7266] truncate">
                docs/{selectedDoc.filename}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => handlePrintDoc(selectedDoc)}
                className="px-2.5 py-1.5 rounded-lg bg-[#FDFBF7] hover:bg-white border border-[#1F1B16]/12 text-[12px] font-medium text-[#1F1B16] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" strokeWidth={1.5} />
                <span>Print</span>
              </button>
              <button
                type="button"
                onClick={() => handleDownloadDoc(selectedDoc)}
                className="px-3 py-1.5 rounded-lg bg-[#FDFBF7] hover:bg-white border border-[#1F1B16]/15 text-[12px] font-medium text-[#1F1B16] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5" strokeWidth={1.5} />
                <span>Download .doc</span>
              </button>
              <button
                type="button"
                onClick={() => handleDownloadPdf(selectedDoc)}
                disabled={isExportingPdf}
                className="px-3 py-1.5 rounded-lg bg-[#1F1B16] hover:bg-[#332D25] disabled:opacity-60 text-[#FDFBF7] text-[12px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" strokeWidth={1.5} />
                <span>Download .pdf</span>
              </button>
            </div>
          </div>

          <div className="p-5 max-h-[520px] overflow-y-auto bg-[#FDFBF7] text-[13px] text-[#1F1B16] leading-relaxed">
            <div dangerouslySetInnerHTML={{ __html: markdownToHtml(selectedDoc.content) }} />
          </div>
        </div>
      </div>
    </div>
  );
};
