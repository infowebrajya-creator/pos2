/**
 * WebRajya Local Silent Print Bridge (http://127.0.0.1:9191)
 * Allows the Web App (Chrome/Edge/Safari) to print receipts & KOTs silently
 * without browser print dialogs, on both Windows and macOS/Linux.
 *
 * Usage: npm run print-bridge
 */
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFile } = require('child_process');

const PORT = Number(process.env.PRINT_BRIDGE_PORT || 9191);
const LAN_MODE = process.env.PRINT_BRIDGE_LAN === '1';
const HOST = LAN_MODE ? '0.0.0.0' : '127.0.0.1';

function setCorsHeaders(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Access-Control-Allow-Private-Network', 'true');
}

function listOsPrinters() {
  return new Promise((resolve) => {
    if (process.platform === 'win32') {
      execFile(
        'powershell.exe',
        ['-NoProfile', '-Command', 'Get-Printer | Select-Object -ExpandProperty Name'],
        { timeout: 3000 },
        (err, stdout) => {
          if (err || !stdout) return resolve([]);
          resolve(stdout.split(/\r?\n/).map((s) => s.trim()).filter(Boolean));
        }
      );
      return;
    }

    execFile('lpstat', ['-p'], { timeout: 3000 }, (err, stdout) => {
      if (err || !stdout) return resolve([]);
      const names = stdout
        .split(/\r?\n/)
        .map((line) => {
          const match = line.match(/^printer\s+(\S+)/i);
          return match ? match[1] : '';
        })
        .filter(Boolean);
      resolve(names);
    });
  });
}

function printSilentFile({ html, escposBase64, printerName }) {
  return new Promise((resolve, reject) => {
    const tmpDir = os.tmpdir();
    const stamp = Date.now() + '_' + Math.random().toString(36).slice(2, 6);

    if (escposBase64) {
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
      return;
    }

    const htmlPath = path.join(tmpDir, `webrajya_receipt_${stamp}.html`);
    fs.writeFileSync(htmlPath, html || '', 'utf8');
    const cleanup = () => { setTimeout(() => { try { fs.unlinkSync(htmlPath); } catch {} }, 5000); };

    if (process.platform === 'win32') {
      const target = printerName ? ` -Name '${printerName.replace(/'/g, "''")}'` : '';
      const ps = `Start-Process -FilePath '${htmlPath}' -Verb Print${target ? '' : ''} -WindowStyle Hidden`;
      execFile('powershell.exe', ['-NoProfile', '-Command', ps], { timeout: 12000 }, (err) => {
        cleanup();
        if (err) return reject(err);
        resolve();
      });
      return;
    }

    const args = printerName ? ['-d', printerName, htmlPath] : [htmlPath];
    execFile('lp', args, { timeout: 10000 }, (err) => {
      cleanup();
      if (err) return reject(err);
      resolve();
    });
  });
}

const server = http.createServer(async (req, res) => {
  setCorsHeaders(res);

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  if (req.method === 'GET' && req.url === '/health') {
    const printers = await listOsPrinters();
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: true, platform: process.platform, printers }));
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
        await printSilentFile({
          html: payload.html,
          escposBase64: payload.escposBase64,
          printerName: payload.printerName
        });
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: true }));
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: false, error: err?.message || 'Silent print failed' }));
      }
    });
    return;
  }

  res.writeHead(404, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ ok: false, error: 'Not found' }));
});

server.listen(PORT, HOST, () => {
  console.log(`[WebRajya Print Bridge] Listening on http://${HOST}:${PORT}`);
  if (LAN_MODE) {
    const nets = os.networkInterfaces();
    for (const iface of Object.values(nets)) {
      for (const addr of iface || []) {
        if (addr.family === 'IPv4' && !addr.internal) {
          console.log(`[WebRajya Print Bridge] Wi-Fi LAN URL: http://${addr.address}:${PORT}`);
        }
      }
    }
  }
});
