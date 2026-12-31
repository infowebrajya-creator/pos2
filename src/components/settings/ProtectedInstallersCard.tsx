import React, { useState } from 'react';
import { Download, Lock, Unlock, Monitor, Laptop, Smartphone } from 'lucide-react';
import {
  WINDOWS_EXE_URL,
  MAC_DMG_URL,
  ANDROID_APK_URL,
  verifyDeveloperDownloadPassword,
} from '../../utils/constants';

interface ProtectedInstallersCardProps {
  onToast: (type: 'success' | 'error' | 'info', title: string, desc?: string) => void;
}

export const ProtectedInstallersCard: React.FC<ProtectedInstallersCardProps> = ({ onToast }) => {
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

  return (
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
    </div>
  );
};
