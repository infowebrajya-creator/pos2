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
const HOST = '127.0.0.1';

function setCorsHeaders(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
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
        const target = printerName || '';
        const ps = target
          ? `Get-Content -Path '${binPath}' -Encoding Byte -Raw | Out-Printer -Name '${target.replace(/'/g, "''")}'`
          : `Get-Content -Path '${binPath}' -Encoding Byte -Raw | Out-Printer`;
        execFile('powershell.exe', ['-NoProfile', '-Command', ps], { timeout: 10000 }, (err) => {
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
});
