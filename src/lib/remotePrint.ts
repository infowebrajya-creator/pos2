import { getSupabaseClient } from './supabase';
import { tryLocalBridgePrint } from './silentPrintManager';
import { tryAndroidNativePrint } from './androidNativePrinter';
import type { PrintSettings } from '../types';

const PRINT_SERVER_KEY = 'webrajya_is_print_server';
const SEND_TO_PRINT_SERVER_KEY = 'webrajya_send_to_print_server';

export interface RemotePrintJobRow {
  id: string;
  store_id?: string;
  job_type: 'bill' | 'kot';
  invoice_number?: string | null;
  token_number?: number | null;
  html_payload: string;
  escpos_base64?: string | null;
  paper_size?: '80mm' | '58mm' | 'A5';
  printer_name?: string | null;
  source_device?: string | null;
  status: 'pending' | 'printing' | 'printed' | 'failed';
  error_message?: string | null;
  created_at?: string;
  printed_at?: string | null;
}

export function isPrintServerEnabled(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return localStorage.getItem(PRINT_SERVER_KEY) === 'true';
  } catch {
    return false;
  }
}

export function setPrintServerEnabled(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(PRINT_SERVER_KEY, enabled ? 'true' : 'false');
    // A device cannot simultaneously be the Print Server and forward jobs away from itself
    if (enabled) {
      localStorage.setItem(SEND_TO_PRINT_SERVER_KEY, 'false');
    }
  } catch {}
}

export function isSendToPrintServerEnabled(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    if (localStorage.getItem(PRINT_SERVER_KEY) === 'true') return false;
    const saved = localStorage.getItem(SEND_TO_PRINT_SERVER_KEY);
    if (saved === 'true') return true;
    if (saved === 'false') return false;
    // Default ON on mobile devices so iOS/Android never pops up AirPrint/mobile print dialog
    const ua = typeof navigator !== 'undefined' ? navigator.userAgent || '' : '';
    return /iPhone|iPad|iPod|Android/i.test(ua) || window.innerWidth < 768;
  } catch {
    return false;
  }
}

export function setSendToPrintServerEnabled(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(SEND_TO_PRINT_SERVER_KEY, enabled ? 'true' : 'false');
    if (enabled) {
      localStorage.setItem(PRINT_SERVER_KEY, 'false');
    }
  } catch {}
}

function getSourceDeviceLabel(): string {
  if (typeof navigator === 'undefined') return 'Device';
  const ua = navigator.userAgent || '';
  if (/iPhone|iPad|iPod/i.test(ua)) return 'iPhone/iPad';
  if (/Android/i.test(ua)) return 'Android Phone';
  if (/Windows/i.test(ua)) return 'Windows PC';
  if (/Mac/i.test(ua)) return 'Mac';
  return 'Web Device';
}

function emitRemotePrintEvent(detail: {
  ok: boolean;
  jobType: 'bill' | 'kot';
  invoiceNumber?: string | null;
  tokenNumber?: number | null;
  sourceDevice?: string | null;
  error?: string;
}) {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('webrajya:remote-print-status', { detail }));
  }
}

/**
 * Enqueue a print job from a phone/client into Supabase `print_jobs`
 * so the Counter PC Print Server prints it silently on the USB printer.
 */
export async function enqueueRemotePrintJob(params: {
  jobType: 'bill' | 'kot';
  invoiceNumber?: string;
  tokenNumber?: number;
  htmlPayload: string;
  escposBase64?: string;
  paperSize?: '80mm' | '58mm' | 'A5';
  printerName?: string;
  bridgeUrl?: string;
}): Promise<{ success: boolean; id?: string; error?: string }> {
  // 0. Native Android Direct Thermal Print (TCP Port 9100 or Bluetooth SPP - no PC needed!)
  if (params.escposBase64 && (await tryAndroidNativePrint(params.escposBase64))) {
    return { success: true, id: `android_native_${Date.now()}` };
  }

  // 1. Offline-first LAN Print Server (Counter PC Electron / Print Bridge over local Wi-Fi)
  const savedBridgeUrl =
    params.bridgeUrl ||
    (typeof window !== 'undefined' ? localStorage.getItem('webrajya_lan_bridge_url') || '' : '');
  if (savedBridgeUrl && /^https?:\/\//i.test(savedBridgeUrl)) {
    const isThermal = (params.paperSize || '80mm') !== 'A5';
    const ok = await tryLocalBridgePrint(
      params.htmlPayload,
      {
        silentPrintMode: 'local_bridge',
        localBridgeUrl: savedBridgeUrl,
        preferredPrinterName: params.printerName,
      } as PrintSettings,
      params.escposBase64
    );
    if (ok) {
      return { success: true, id: `lan_${Date.now()}` };
    }
    if (!isThermal) {
      // keep falling back to cloud if LAN bridge was offline
    }
  }

  // 2. Fallback to Supabase cloud print_jobs queue when online
  const client = getSupabaseClient();
  if (!client) {
    return { success: false, error: 'Counter PC LAN Print Server unreachable & Cloud sync not connected' };
  }

  try {
    const { data, error } = await client
      .from('print_jobs')
      .insert({
        store_id: 'main',
        job_type: params.jobType,
        invoice_number: params.invoiceNumber || null,
        token_number: params.tokenNumber ?? null,
        html_payload: params.htmlPayload,
        escpos_base64: params.escposBase64 || null,
        paper_size: params.paperSize || '80mm',
        printer_name: params.printerName || null,
        source_device: getSourceDeviceLabel(),
        status: 'pending'
      })
      .select('id')
      .single();

    if (error) {
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('webrajya:remote-print-enqueue-error', { detail: { error: error.message } }));
      }
      return { success: false, error: error.message };
    }
    return { success: true, id: data?.id };
  } catch (err: any) {
    const msg = err?.message || 'Failed to enqueue print job';
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('webrajya:remote-print-enqueue-error', { detail: { error: msg } }));
    }
    return { success: false, error: msg };
  }
}

async function printHtmlOnCounterPc(
  html: string,
  paperSize: '80mm' | '58mm' | 'A5' = '80mm',
  printSettings?: PrintSettings,
  escposBase64?: string | null,
  allowBrowserDialog = false
): Promise<{ success: boolean; error?: string }> {
  // 1. Try Local Silent Print Bridge (raw ESC/POS or HTML -> zero dialog on Windows/Mac)
  if (await tryLocalBridgePrint(html, printSettings, escposBase64 || undefined)) {
    return { success: true };
  }

  const isThermal = paperSize === '80mm' || paperSize === '58mm';

  // 2. Try native Electron silent print
  if (typeof window !== 'undefined' && window.electronAPI?.isElectron) {
    try {
      const savedPrinter = localStorage.getItem('webrajya_electron_printer') || '';
      const res = await window.electronAPI.printSilent({
        html,
        is80mm: isThermal,
        deviceName: savedPrinter || undefined,
        printerName: savedPrinter || undefined,
        pageSize: isThermal ? { width: paperSize === '58mm' ? 58000 : 80000, height: 297000 } : 'A5'
      });
      if (res && res.success === false) {
        return { success: false, error: res.error || 'Electron silent print failed' };
      }
      return { success: true };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Electron silent print error' };
    }
  }

  // 3. Browser hidden iframe print (only when explicitly allowed or manual Reprint)
  if (!allowBrowserDialog) {
    return {
      success: false,
      error: 'Silent Print Bridge offline. Start Print Bridge (127.0.0.1:9191) or use the Windows .exe app.'
    };
  }

  if (typeof document !== 'undefined') {
    return new Promise((resolve) => {
      try {
        const iframe = document.createElement('iframe');
        iframe.style.position = 'fixed';
        iframe.style.right = '0';
        iframe.style.bottom = '0';
        iframe.style.width = '0';
        iframe.style.height = '0';
        iframe.style.border = '0';
        iframe.style.visibility = 'hidden';
        document.body.appendChild(iframe);

        const doc = iframe.contentWindow?.document;
        if (!doc) {
          iframe.remove();
          return resolve({ success: false, error: 'Unable to open print iframe' });
        }
        doc.open();
        doc.write(html);
        doc.close();
        const hasAutoPrintScript = html.includes('window.print()');
        setTimeout(() => {
          try {
            if (!hasAutoPrintScript) {
              iframe.contentWindow?.focus();
              iframe.contentWindow?.print();
            }
            resolve({ success: true });
          } catch (e: any) {
            resolve({ success: false, error: e?.message || 'Browser print failed' });
          } finally {
            setTimeout(() => {
              if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
            }, 3000);
          }
        }, 250);
      } catch (err: any) {
        resolve({ success: false, error: err?.message || 'Print iframe error' });
      }
    });
  }

  return { success: false, error: 'No print runtime available' };
}

const activeJobIds = new Set<string>();

/**
 * Claim and print a pending remote print job on the Counter PC.
 */
export async function processRemotePrintJob(
  row: RemotePrintJobRow,
  printSettings?: PrintSettings
): Promise<void> {
  if (!isPrintServerEnabled()) return;
  if (!row?.id || row.status !== 'pending') return;
  if (activeJobIds.has(row.id)) return;

  const client = getSupabaseClient();
  if (!client) return;

  activeJobIds.add(row.id);
  try {
    // Atomically claim the job so two tabs/PCs never double-print
    const { data: claimed, error: claimErr } = await client
      .from('print_jobs')
      .update({ status: 'printing' })
      .eq('id', row.id)
      .eq('status', 'pending')
      .select('id')
      .maybeSingle();

    if (claimErr || !claimed) {
      return;
    }

    const res = await printHtmlOnCounterPc(
      row.html_payload,
      row.paper_size || '80mm',
      printSettings,
      row.escpos_base64
    );

    if (res.success) {
      await client
        .from('print_jobs')
        .update({
          status: 'printed',
          printed_at: new Date().toISOString(),
          error_message: null
        })
        .eq('id', row.id);

      emitRemotePrintEvent({
        ok: true,
        jobType: row.job_type,
        invoiceNumber: row.invoice_number,
        tokenNumber: row.token_number,
        sourceDevice: row.source_device
      });
    } else {
      await client
        .from('print_jobs')
        .update({
          status: 'failed',
          error_message: res.error || 'Print failed'
        })
        .eq('id', row.id);

      emitRemotePrintEvent({
        ok: false,
        jobType: row.job_type,
        invoiceNumber: row.invoice_number,
        tokenNumber: row.token_number,
        sourceDevice: row.source_device,
        error: res.error
      });
    }
  } finally {
    activeJobIds.delete(row.id);
  }
}

/**
 * On Counter PC connect/reconnect, print any pending jobs from the last 5 minutes.
 */
export async function flushPendingRemotePrintJobs(printSettings?: PrintSettings): Promise<void> {
  if (!isPrintServerEnabled()) return;
  const client = getSupabaseClient();
  if (!client) return;

  const fiveMinAgo = new Date(Date.now() - 5 * 60 * 1000).toISOString();
  const { data, error } = await client
    .from('print_jobs')
    .select('*')
    .eq('status', 'pending')
    .gte('created_at', fiveMinAgo)
    .order('created_at', { ascending: true })
    .limit(20);

  if (error || !Array.isArray(data)) return;
  for (const row of data) {
    await processRemotePrintJob(row as RemotePrintJobRow, printSettings);
  }
}

/**
 * Send a quick test receipt from Phone -> Supabase -> Counter PC USB printer.
 */
export async function sendTestRemotePrintJob(shopName = 'WEBRAJYA POS', printerName?: string): Promise<{ success: boolean; error?: string }> {
  const html = `<!doctype html><html><body style="font-family:monospace;font-size:12px;color:#000;width:72mm;margin:0;padding:4mm;">
    <div style="text-align:center;font-weight:bold;font-size:15px;">${shopName}</div>
    <div style="text-align:center;margin:4px 0;border-top:1px dashed #000;border-bottom:1px dashed #000;padding:4px 0;font-weight:bold;">REMOTE PRINT TEST OK</div>
    <div>From: ${getSourceDeviceLabel()}</div>
    <div>Time: ${new Date().toLocaleTimeString('en-IN')}</div>
    <div style="margin-top:6px;text-align:center;">Phone-to-PC Printing Connected!</div>
  </body></html>`;
  return enqueueRemotePrintJob({
    jobType: 'bill',
    invoiceNumber: 'TEST-REMOTE',
    htmlPayload: html,
    paperSize: '80mm',
    printerName
  });
}

/**
 * Fetch recent phone/remote print jobs for the dedicated Phone Orders screen on Counter PC.
 */
export async function fetchRecentRemotePrintJobs(limit = 60): Promise<{
  jobs: RemotePrintJobRow[];
  error?: string;
}> {
  const client = getSupabaseClient();
  if (!client) {
    return { jobs: [], error: 'Cloud sync is not connected' };
  }
  try {
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const { data, error } = await client
      .from('print_jobs')
      .select('*')
      .gte('created_at', since)
      .order('created_at', { ascending: false })
      .limit(limit);
    if (error) return { jobs: [], error: error.message };
    return { jobs: (Array.isArray(data) ? data : []) as RemotePrintJobRow[] };
  } catch (err: any) {
    return { jobs: [], error: err?.message || 'Failed to load phone orders' };
  }
}

/**
 * Reprint or retry a specific remote print job directly on the Counter PC.
 */
export async function reprintRemoteJobOnPc(
  row: RemotePrintJobRow,
  printSettings?: PrintSettings
): Promise<{ success: boolean; error?: string }> {
  const res = await printHtmlOnCounterPc(
    row.html_payload,
    row.paper_size || '80mm',
    printSettings,
    row.escpos_base64,
    true
  );
  const client = getSupabaseClient();
  if (client && row.id) {
    await client
      .from('print_jobs')
      .update(
        res.success
          ? { status: 'printed', printed_at: new Date().toISOString(), error_message: null }
          : { status: 'failed', error_message: res.error || 'Reprint failed' }
      )
      .eq('id', row.id);
  }
  return res;
}

/**
 * Clear test jobs or all jobs from the Counter PC Phone Orders queue.
 */
export async function clearRemotePrintJobs(mode: 'test' | 'all'): Promise<{ success: boolean; error?: string }> {
  const client = getSupabaseClient();
  if (!client) return { success: false, error: 'Cloud sync is not connected' };
  try {
    const query = client.from('print_jobs').delete();
    const { error } = mode === 'test'
      ? await query.eq('invoice_number', 'TEST-REMOTE')
      : await query.neq('id', '00000000-0000-0000-0000-000000000000');
    if (error) return { success: false, error: error.message };
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Failed to clear print jobs' };
  }
}
