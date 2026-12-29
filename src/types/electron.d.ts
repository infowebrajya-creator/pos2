export interface NativePrinterInfo {
  name: string;
  displayName: string;
  description: string;
  isDefault: boolean;
  status: number;
}

export interface PrintServerInfo {
  running: boolean;
  port: number;
  localUrl: string;
  lanUrls: string[];
}

export interface ElectronApi {
  isElectron: boolean;
  platform: string;
  getPrinters: () => Promise<NativePrinterInfo[]>;
  getPrintServerInfo?: () => Promise<PrintServerInfo>;
  printSilent: (options: {
    html: string;
    printerName?: string;
    deviceName?: string;
    is80mm?: boolean;
    pageSize?: any;
  }) => Promise<{ success: boolean; error?: string }>;
  saveLocalBackup?: (payload: any) => Promise<{ success: boolean; filePath?: string; error?: string }>;
  minimize: () => Promise<void>;
  maximize: () => Promise<void>;
  close: () => Promise<void>;
}

declare global {
  interface Window {
    electronAPI?: ElectronApi;
  }
}
