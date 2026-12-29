# WebRajya Invoice POS (PRO POS)

High-speed, **100% offline-first** Retail & Restaurant Billing POS, Inventory, GST Invoicing, Built-In Silent Print Server, and Multi-Device Sync system—designed to run fluently across **Windows, MacBook, Android, iPad/Tablet, and Web Browsers**.

---

## Direct Downloads (GitHub Releases)

> **Note:** Installers are automatically built by GitHub Actions ([`build-apps.yml`](.github/workflows/build-apps.yml)) on every push to `main`.

| Platform | File | Direct Download Link |
| :--- | :--- | :--- |
| **Windows (64-bit)** | `WebRajya-Invoice-Setup.exe` | [Download Windows Installer (.exe)](https://github.com/infowebrajya-creator/pos2/releases/latest/download/WebRajya-Invoice-Setup.exe) |
| **MacBook (Apple Silicon / Intel)** | `WebRajya-Invoice-POS-Mac.dmg` | [Download MacBook Installer (.dmg)](https://github.com/infowebrajya-creator/pos2/releases/latest/download/WebRajya-Invoice-POS-Mac.dmg) |
| **Android Phone / Tablet / POS** | `WebRajya-POS-Android.apk` | [Download Android App (.apk)](https://github.com/infowebrajya-creator/pos2/releases/latest/download/WebRajya-POS-Android.apk) |
| **iPad / iOS / Web Browser** | Offline PWA (`sw.js`) | Open your hosted URL in Safari/Chrome → **Add to Home Screen** |

- **All Releases Page:** https://github.com/infowebrajya-creator/pos2/releases
- **GitHub Actions Build Artifacts:** https://github.com/infowebrajya-creator/pos2/actions

---

## Core Features

### 1. Built-In Silent Print Server (JSPrintManager-Style, Zero Extra Software)
- **Zero Print Popups:** Tap **Print** or press **`F9`** to print thermal (`58mm` / `80mm`) or `A5` bills and KOTs immediately without browser print dialogs.
- **Embedded in Desktop App:** The Windows/MacBook Electron app runs a built-in LAN Silent Print Server (`0.0.0.0:9191`) with a System Tray icon and **Auto-Start on Login**.
- **Offline iPad / Android → Counter PC Printing:** Connect iPad, Android, or browser devices to your Counter PC over local Wi-Fi using **Settings → Print → Connect & Save** (works 100% without internet).
- **Direct Wi-Fi Thermal Printer (TCP Port 9100):** Stream raw ESC/POS directly to any network thermal printer IP (e.g. `192.168.1.100:9100`) without OS printer drivers.

### 2. 100% Offline-First Architecture
- Powered by **Dexie (IndexedDB)** for instant local billing, stock updates, customer Khata, batches, and KOTs even with zero internet.
- **Workbox PWA Precaching (`vite-plugin-pwa`):** Pre-caches all app bundles (`dist/sw.js`) so iPad and browser PWAs work offline in Airplane Mode.
- **Optional Cloud Sync:** Syncs across multiple counters & phones via Supabase when online.

### 3. Full Offline Excel Manager (`.xlsx`)
- **In-App Excel Grid Editor:** Open **Menu → Excel Sheet** to edit product names, barcodes, categories, MRP, purchase/sale rates, GST %, and stock using keyboard arrows/`Enter` on PC or touch on iPad/Android, plus bulk **+5% Rate** adjustments.
- **8-Sheet Master Export & Restore:** Export or restore `Products`, `Batches`, `Customers`, `Suppliers`, `Invoices`, `Invoice Items`, `Purchases`, and `Expenses` in a single `.xlsx` workbook under **Settings → Backup & Restore**.

### 4. Owner Live Control Center (Manage from Phone)
- Tap **Owner** in the top bar (or **More → Owner Live View** on mobile) to monitor **Today's Sales**, **Cash vs. UPI/Card split**, **Active Tables/KOTs**, **Low Stock Alerts**, **Customer Khata Dues**, and trigger **1-Tap Silent Reprints** or **Master Excel Exports**.

### 5. Keyboard-First Speed
- `F2` New Bill • `F3` Customer • `F4` Search Product • `F6` Toggle GST • `F7` Save Only • `F8` Quick Pay • `F9` Save & Silent Print • `F10` Hold Draft • `F11` Clear Bill.

---

## Local Development & Build Commands

```bash
# Install dependencies
npm install

# Run web app in dev mode (with LAN access)
npm run dev

# Run standalone Silent Print Bridge (for browser dev testing)
PRINT_BRIDGE_LAN=1 npm run print-bridge

# Run Electron desktop app in dev mode
npm run electron:dev

# Build Windows NSIS installer (.exe)
npm run dist:win

# Build MacBook installer (.dmg)
npm run dist:mac

# Build web bundle & sync Android Capacitor project
npm run android:sync

# Run verification test suite
npm test
```
