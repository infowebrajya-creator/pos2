const { app, BrowserWindow, ipcMain, Menu, Tray, nativeImage } = require('electron');
const path = require('path');
const fs = require('fs');
const http = require('http');
const net = require('net');
const os = require('os');
const { execFile } = require('child_process');

const PRINT_SERVER_PORT = Number(process.env.PRINT_BRIDGE_PORT || 9191);

let mainWindow = null;
let tray = null;
let printServer = null;
let isQuitting = false;
let lanSyncState = null;

function getLanSyncFilePath() {
  return path.join(app.getPath('userData'), 'lan-sync-state.json');
}

function loadLanSyncState() {
  if (lanSyncState) return lanSyncState;
  try {
    const p = getLanSyncFilePath();
    if (fs.existsSync(p)) {
      lanSyncState = JSON.parse(fs.readFileSync(p, 'utf8'));
      return lanSyncState;
    }
  } catch { /* ignore */ }
  lanSyncState = {
    updatedAt: '',
    products: [],
    diningTables: [],
    kots: [],
    invoices: [],
    customers: [],
    qrOrders: []
  };
  return lanSyncState;
}

function mergeById(existing = [], incoming = [], maxItems = 1000) {
  const map = new Map();
  for (const item of existing) {
    if (item && item.id) map.set(String(item.id), item);
  }
  for (const item of incoming) {
    if (!item || !item.id) continue;
    const id = String(item.id);
    const prev = map.get(id);
    if (!prev) {
      map.set(id, item);
    } else {
      const prevTs = prev.updatedAt || prev.createdAt || '';
      const nextTs = item.updatedAt || item.createdAt || '';
      if (!prevTs || nextTs >= prevTs) {
        map.set(id, item);
      }
    }
  }
  const merged = Array.from(map.values());
  return merged.slice(0, maxItems);
}

function saveLanSyncState(next) {
  lanSyncState = next;
  try {
    fs.writeFileSync(getLanSyncFilePath(), JSON.stringify(next), 'utf8');
  } catch { /* ignore */ }
}

function resolveAssetPath(filename) {
  const distCandidate = path.join(__dirname, '../dist', filename);
  if (fs.existsSync(distCandidate)) return distCandidate;
  const publicCandidate = path.join(__dirname, '../public', filename);
  if (fs.existsSync(publicCandidate)) return publicCandidate;
  return distCandidate;
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1366,
    height: 800,
    minWidth: 1024,
    minHeight: 700,
    title: 'PRO POS by WebRajya',
    icon: resolveAssetPath('icon.ico'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: false
    },
    show: false,
    autoHideMenuBar: true
  });

  // Remove default menu bar for clean POS kiosk appearance
  Menu.setApplicationMenu(null);

  // Load Vite dev server if running in development, or dist/index.html in production
  const devServerUrl = process.env.VITE_DEV_SERVER_URL || 'http://localhost:5174';
  const isDev = process.env.NODE_ENV === 'development';

  const distPath = path.join(__dirname, '../dist/index.html');
  if (!isDev && fs.existsSync(distPath)) {
    mainWindow.loadFile(distPath);
  } else {
    mainWindow.loadURL(devServerUrl).catch(() => {
      // Fallback to local dist if dev server not running
      if (fs.existsSync(distPath)) {
        mainWindow.loadFile(distPath);
      }
    });
  }

  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
    mainWindow.maximize();
  });

  mainWindow.on('close', (event) => {
    if (!isQuitting && tray) {
      event.preventDefault();
      mainWindow.hide();
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

function getLanUrls() {
  const urls = [];
  try {
    const nets = os.networkInterfaces();
    for (const iface of Object.values(nets)) {
      for (const addr of iface || []) {
        if (addr.family === 'IPv4' && !addr.internal) {
          urls.push(`http://${addr.address}:${PRINT_SERVER_PORT}`);
        }
      }
    }
  } catch { /* ignore */ }
  return urls;
}

async function getNativePrinters() {
  if (!mainWindow || mainWindow.isDestroyed()) return [];
  try {
    const printers = await mainWindow.webContents.getPrintersAsync();
    return printers.map(p => ({
      name: p.name,
      displayName: p.displayName || p.name,
      description: p.description || '',
      isDefault: p.isDefault,
      status: p.status
    }));
  } catch (err) {
    console.error('[Electron] Error fetching printers:', err);
    return [];
  }
}

function printRawEscPos(escposBase64, printerName) {
  return new Promise((resolve, reject) => {
    const tmpDir = os.tmpdir();
    const stamp = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const binPath = path.join(tmpDir, `webrajya_escpos_${stamp}.bin`);
    fs.writeFileSync(binPath, Buffer.from(escposBase64, 'base64'));
    const cleanup = () => { try { fs.unlinkSync(binPath); } catch {} };

    if (process.platform === 'win32') {
      const escapedPrinter = (printerName || '').replace(/'/g, "''");
      const escapedPath = binPath.replace(/'/g, "''");
      const ps = [
        "$ErrorActionPreference = 'Stop';",
        `$printer = '${escapedPrinter}';`,
        "if (-not $printer) { $printer = (Get-CimInstance Win32_Printer | Where-Object { $_.Default -eq $true } | Select-Object -First 1 -ExpandProperty Name); }",
        "if (-not $printer) { throw 'No default Windows printer found'; }",
        "Add-Type -TypeDefinition @'",
        "using System;",
        "using System.Runtime.InteropServices;",
        "public class RawPrinterHelper {",
        "  [StructLayout(LayoutKind.Sequential, CharSet=CharSet.Ansi)]",
        "  public class DOCINFOA { [MarshalAs(UnmanagedType.LPStr)] public string pDocName; [MarshalAs(UnmanagedType.LPStr)] public string pOutputFile; [MarshalAs(UnmanagedType.LPStr)] public string pDataType; }",
        "  [DllImport(\"winspool.Drv\", EntryPoint=\"OpenPrinterA\", SetLastError=true, CharSet=CharSet.Ansi)] public static extern bool OpenPrinter(string szPrinter, out IntPtr hPrinter, IntPtr pd);",
        "  [DllImport(\"winspool.Drv\", EntryPoint=\"ClosePrinter\", SetLastError=true)] public static extern bool ClosePrinter(IntPtr hPrinter);",
        "  [DllImport(\"winspool.Drv\", EntryPoint=\"StartDocPrinterA\", SetLastError=true, CharSet=CharSet.Ansi)] public static extern bool StartDocPrinter(IntPtr hPrinter, Int32 level, [In, MarshalAs(UnmanagedType.LPStruct)] DOCINFOA di);",
        "  [DllImport(\"winspool.Drv\", EntryPoint=\"EndDocPrinter\", SetLastError=true)] public static extern bool EndDocPrinter(IntPtr hPrinter);",
        "  [DllImport(\"winspool.Drv\", EntryPoint=\"StartPagePrinter\", SetLastError=true)] public static extern bool StartPagePrinter(IntPtr hPrinter);",
        "  [DllImport(\"winspool.Drv\", EntryPoint=\"EndPagePrinter\", SetLastError=true)] public static extern bool EndPagePrinter(IntPtr hPrinter);",
        "  [DllImport(\"winspool.Drv\", EntryPoint=\"WritePrinter\", SetLastError=true)] public static extern bool WritePrinter(IntPtr hPrinter, IntPtr pBytes, Int32 dwCount, out Int32 dwWritten);",
        "  public static bool SendBytesToPrinter(string szPrinterName, byte[] bytes) {",
        "    IntPtr hPrinter = IntPtr.Zero;",
        "    DOCINFOA di = new DOCINFOA { pDocName = \"WebRajyaPOS\", pDataType = \"RAW\" };",
        "    if (!OpenPrinter(szPrinterName.Normalize(), out hPrinter, IntPtr.Zero)) return false;",
        "    bool ok = false;",
        "    if (StartDocPrinter(hPrinter, 1, di)) {",
        "      if (StartPagePrinter(hPrinter)) {",
        "        IntPtr pUnmanagedBytes = Marshal.AllocCoTaskMem(bytes.Length);",
        "        Marshal.Copy(bytes, 0, pUnmanagedBytes, bytes.Length);",
        "        int written = 0;",
        "        ok = WritePrinter(hPrinter, pUnmanagedBytes, bytes.Length, out written);",
        "        Marshal.FreeCoTaskMem(pUnmanagedBytes);",
        "        EndPagePrinter(hPrinter);",
        "      }",
        "      EndDocPrinter(hPrinter);",
        "    }",
        "    ClosePrinter(hPrinter);",
        "    return ok;",
        "  }",
        "}",
        "'@;",
        `$bytes = [System.IO.File]::ReadAllBytes('${escapedPath}');`,
        "if (-not [RawPrinterHelper]::SendBytesToPrinter($printer, $bytes)) { throw ('RawPrinterHelper failed for printer: ' + $printer); }"
      ].join(' ');
      execFile('powershell.exe', ['-NoProfile', '-Command', ps], { timeout: 12000 }, (err) => {
        cleanup();
        if (err) return reject(err);
        resolve();
      });
      return;
    }

    const args = printerName ? ['-d', printerName, '-o', 'raw', binPath] : ['-o', 'raw', binPath];
    execFile('lp', args, { timeout: 10000 }, (err) => {
      cleanup();
      if (err) return reject(err);
      resolve();
    });
  });
}

function printTcpEscPos(escposBase64, host, port = 9100) {
  return new Promise((resolve, reject) => {
    const cleanHost = String(host || '').trim();
    const cleanPort = Number(port) || 9100;
    if (!cleanHost) return reject(new Error('Missing TCP printer IP'));

    const client = new net.Socket();
    let settled = false;
    client.setTimeout(5000);

    client.on('timeout', () => {
      if (!settled) {
        settled = true;
        client.destroy();
        reject(new Error(`TCP printer ${cleanHost}:${cleanPort} timed out`));
      }
    });

    client.on('error', (err) => {
      if (!settled) {
        settled = true;
        client.destroy();
        reject(err);
      }
    });

    client.connect(cleanPort, cleanHost, () => {
      const buf = Buffer.from(escposBase64, 'base64');
      client.write(buf, () => {
        if (!settled) {
          settled = true;
          client.end();
          resolve();
        }
      });
    });
  });
}

function printSilentHtml(options = {}) {
  return new Promise((resolve) => {
    let resolved = false;
    const printWindow = new BrowserWindow({
      show: false,
      webPreferences: {
        nodeIntegration: false,
        contextIsolation: true
      }
    });

    const cleanup = () => {
      if (!printWindow.isDestroyed()) {
        printWindow.close();
      }
    };

    const timeoutTimer = setTimeout(() => {
      if (!resolved) {
        resolved = true;
        cleanup();
        console.warn('[Electron] Silent print timed out after 8s');
        resolve({ success: false, error: 'Printer spooler response timeout' });
      }
    }, 8000);

    const htmlContent = options.html || '<html><body>Empty</body></html>';
    printWindow.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(htmlContent)}`);

    printWindow.webContents.on('did-fail-load', () => {
      if (!resolved) {
        resolved = true;
        clearTimeout(timeoutTimer);
        cleanup();
        resolve({ success: false, error: 'Failed to load receipt HTML in spooler window' });
      }
    });

    printWindow.webContents.on('did-finish-load', () => {
      setTimeout(() => {
        if (resolved) return;
        const printOpts = {
          silent: true,
          printBackground: true,
          deviceName: options.deviceName || options.printerName || '',
          margins: { marginType: 'none' },
          pageSize: options.pageSize || (options.is80mm ? { width: 80000, height: 297000 } : 'A5')
        };

        printWindow.webContents.print(printOpts, (success, failureReason) => {
          if (!resolved) {
            resolved = true;
            clearTimeout(timeoutTimer);
            cleanup();
            if (!success) {
              console.error('[Electron] Silent print failed:', failureReason);
              resolve({ success: false, error: failureReason });
            } else {
              resolve({ success: true });
            }
          }
        });
      }, 100);
    });
  });
}

function startEmbeddedPrintServer() {
  if (printServer) return;
  printServer = http.createServer(async (req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    res.setHeader('Access-Control-Allow-Private-Network', 'true');

    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }

    if (req.method === 'GET' && req.url === '/health') {
      const printers = (await getNativePrinters()).map(p => p.name);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        ok: true,
        platform: process.platform,
        printers,
        lanUrls: getLanUrls()
      }));
      return;
    }

    if (req.method === 'POST' && req.url === '/print') {
      let body = '';
      req.on('data', (chunk) => {
        body += chunk;
        if (body.length > 5 * 1024 * 1024) req.destroy();
      });
      req.on('end', async () => {
        try {
          const payload = JSON.parse(body || '{}');
          if (!payload.html && !payload.escposBase64) {
            res.writeHead(400, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ ok: false, error: 'Missing html or escposBase64' }));
            return;
          }

          if (payload.escposBase64 && payload.tcpHost) {
            await printTcpEscPos(payload.escposBase64, payload.tcpHost, payload.tcpPort || 9100);
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ ok: true, mode: 'tcp_9100' }));
            return;
          }

          if (payload.escposBase64) {
            await printRawEscPos(payload.escposBase64, payload.printerName);
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ ok: true }));
            return;
          }

          const result = await printSilentHtml({
            html: payload.html,
            printerName: payload.printerName,
            is80mm: payload.is80mm !== false,
            pageSize: payload.pageSize
          });

          if (!result.success) {
            res.writeHead(500, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ ok: false, error: result.error || 'Silent print failed' }));
            return;
          }

          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ ok: true }));
        } catch (err) {
          res.writeHead(500, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ ok: false, error: err?.message || 'Silent print failed' }));
        }
      });
      return;
    }

    if (req.method === 'GET' && req.url === '/sync/snapshot') {
      const state = loadLanSyncState();
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true, updatedAt: state.updatedAt, state }));
      return;
    }

    if (req.method === 'POST' && req.url === '/sync/push') {
      let body = '';
      req.on('data', (chunk) => {
        body += chunk;
        if (body.length > 15 * 1024 * 1024) req.destroy();
      });
      req.on('end', () => {
        try {
          const payload = JSON.parse(body || '{}');
          const cur = loadLanSyncState();
          const now = new Date().toISOString();
          const next = {
            updatedAt: now,
            products: Array.isArray(payload.products) ? mergeById(cur.products, payload.products, 5000) : cur.products,
            diningTables: Array.isArray(payload.diningTables) ? mergeById(cur.diningTables, payload.diningTables, 200) : cur.diningTables,
            kots: Array.isArray(payload.kots) ? mergeById(cur.kots, payload.kots, 400) : cur.kots,
            invoices: Array.isArray(payload.invoices) ? mergeById(cur.invoices, payload.invoices, 300) : cur.invoices,
            customers: Array.isArray(payload.customers) ? mergeById(cur.customers, payload.customers, 3000) : cur.customers,
            qrOrders: Array.isArray(payload.qrOrders) ? mergeById(cur.qrOrders, payload.qrOrders, 150) : cur.qrOrders,
          };
          saveLanSyncState(next);
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ ok: true, updatedAt: now }));
        } catch (err) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ ok: false, error: err?.message || 'Invalid sync payload' }));
        }
      });
      return;
    }

    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: false, error: 'Not found' }));
  });

  printServer.on('error', (err) => {
    console.warn(`[Electron] Embedded Print Server error on port ${PRINT_SERVER_PORT}:`, err?.message || err);
  });

  printServer.listen(PRINT_SERVER_PORT, '0.0.0.0', () => {
    console.log(`[Electron] Embedded Silent Print Server listening on port ${PRINT_SERVER_PORT}`);
  });
}

function createTray() {
  try {
    const iconPath = resolveAssetPath('pwa-192x192.png');
    const fallbackIcon = resolveAssetPath('icon.ico');
    const chosen = fs.existsSync(iconPath) ? iconPath : fallbackIcon;
    if (!fs.existsSync(chosen)) return;

    const image = nativeImage.createFromPath(chosen).resize({ width: 18, height: 18 });
    tray = new Tray(image);
    tray.setToolTip('PRO POS by WebRajya - Silent Print Server');

    const updateTrayMenu = () => {
      const lanUrls = getLanUrls();
      const primaryUrl = lanUrls[0] || `http://127.0.0.1:${PRINT_SERVER_PORT}`;
      const loginSettings = app.getLoginItemSettings ? app.getLoginItemSettings() : { openAtLogin: false };

      const menu = Menu.buildFromTemplate([
        {
          label: 'Open PRO POS',
          click: () => {
            if (mainWindow) {
              mainWindow.show();
              mainWindow.focus();
            } else {
              createWindow();
            }
          }
        },
        { label: `Print Server: ${primaryUrl}`, enabled: false },
        { type: 'separator' },
        {
          label: 'Auto-Start on Login',
          type: 'checkbox',
          checked: Boolean(loginSettings.openAtLogin),
          click: (item) => {
            if (app.setLoginItemSettings) {
              app.setLoginItemSettings({ openAtLogin: item.checked });
            }
          }
        },
        { type: 'separator' },
        {
          label: 'Quit POS',
          click: () => {
            isQuitting = true;
            app.quit();
          }
        }
      ]);
      tray.setContextMenu(menu);
    };

    updateTrayMenu();
    tray.on('double-click', () => {
      if (mainWindow) {
        mainWindow.show();
        mainWindow.focus();
      }
    });
  } catch (err) {
    console.warn('[Electron] Tray initialization skipped:', err?.message || err);
  }
}

const gotSingleLock = app.requestSingleInstanceLock();
if (!gotSingleLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (!mainWindow.isVisible()) mainWindow.show();
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });
}

app.on('before-quit', () => {
  isQuitting = true;
  if (printServer) {
    try { printServer.close(); } catch {}
  }
});

app.whenReady().then(() => {
  createWindow();
  startEmbeddedPrintServer();
  createTray();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    } else if (mainWindow) {
      mainWindow.show();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin' && !tray) {
    app.quit();
  }
});

// IPC Handler: Get list of all native printers installed in Windows / OS
ipcMain.handle('get-printers', async () => {
  return getNativePrinters();
});

// IPC Handler: Get embedded LAN Silent Print Server URLs & status
ipcMain.handle('get-print-server-info', async () => {
  return {
    running: Boolean(printServer && printServer.listening),
    port: PRINT_SERVER_PORT,
    localUrl: `http://127.0.0.1:${PRINT_SERVER_PORT}`,
    lanUrls: getLanUrls()
  };
});

// Disable background throttling for ultra-responsive POS performance
app.commandLine.appendSwitch('disable-background-timer-throttling');
app.commandLine.appendSwitch('disable-backgrounding-occluded-windows');
app.commandLine.appendSwitch('disable-renderer-backgrounding');

// IPC Handler: 100% True Native Silent Printing (Bypasses any print dialog)
ipcMain.handle('print-silent', async (_event, options = {}) => {
  return printSilentHtml(options);
});

// IPC Handler: Window controls
ipcMain.handle('minimize-window', () => {
  if (mainWindow) mainWindow.minimize();
});

ipcMain.handle('maximize-window', () => {
  if (mainWindow) {
    if (mainWindow.isMaximized()) {
      mainWindow.unmaximize();
    } else {
      mainWindow.maximize();
    }
  }
});

ipcMain.handle('close-window', () => {
  if (mainWindow) mainWindow.close();
});

// IPC Handler: Save automatic local JSON backup to Documents/WebRajya-POS-Backups
ipcMain.handle('save-local-backup', async (_event, payload = {}) => {
  try {
    const backupDir = path.join(app.getPath('documents'), 'WebRajya-POS-Backups');
    if (!fs.existsSync(backupDir)) {
      fs.mkdirSync(backupDir, { recursive: true });
    }
    const stamp = new Date().toISOString().slice(0, 10);
    const filePath = path.join(backupDir, `webrajya-pos-backup-${stamp}.json`);
    fs.writeFileSync(filePath, JSON.stringify(payload, null, 2), 'utf8');
    return { success: true, filePath };
  } catch (err) {
    return { success: false, error: err?.message || 'Failed to write local backup' };
  }
});
