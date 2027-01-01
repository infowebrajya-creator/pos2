import { Capacitor, registerPlugin } from '@capacitor/core';

interface ThermalPrinterPluginInterface {
  printTcp(opts: { host: string; port?: number; escposBase64: string }): Promise<{ ok: boolean }>;
  listBluetoothPrinters(): Promise<{ devices: Array<{ name: string; address: string }> }>;
  printBluetooth(opts: { address: string; escposBase64: string }): Promise<{ ok: boolean }>;
}

const ThermalPrinter = registerPlugin<ThermalPrinterPluginInterface>('ThermalPrinter');

export function isAndroidNativeApp(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
}

export async function listAndroidBluetoothPrinters(): Promise<Array<{ name: string; address: string }>> {
  if (!isAndroidNativeApp()) return [];
  try {
    const res = await ThermalPrinter.listBluetoothPrinters();
    return Array.isArray(res?.devices) ? res.devices : [];
  } catch {
    return [];
  }
}

export async function tryAndroidNativePrint(escposBase64?: string): Promise<boolean> {
  if (!isAndroidNativeApp() || !escposBase64) return false;
  try {
    const tcpHost = (localStorage.getItem('webrajya_tcp_printer_ip') || '').trim();
    if (tcpHost) {
      const res = await ThermalPrinter.printTcp({ host: tcpHost, port: 9100, escposBase64 });
      if (res?.ok) return true;
    }
    const btAddress = (localStorage.getItem('webrajya_android_bt_address') || '').trim();
    if (btAddress) {
      const res = await ThermalPrinter.printBluetooth({ address: btAddress, escposBase64 });
      if (res?.ok) return true;
    }
  } catch (err) {
    console.warn('[AndroidNativePrint] Error:', err);
  }
  return false;
}
