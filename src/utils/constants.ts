import { constantTimeEqual } from './sanitize';

export const WINDOWS_EXE_URL =
  'https://github.com/infowebrajya-creator/pos2/releases/latest/download/WebRajya-Invoice-Setup.exe';
export const MAC_DMG_URL =
  'https://github.com/infowebrajya-creator/pos2/releases/latest/download/WebRajya-Invoice-POS-Mac.dmg';
export const ANDROID_APK_URL =
  'https://github.com/infowebrajya-creator/pos2/releases/latest/download/WebRajya-POS-Android.apk';

const DEVELOPER_DOWNLOAD_PASSWORD = String.fromCharCode(
  57, 54, 51, 48, 48, 49, 51, 52, 56, 51
);

export function verifyDeveloperDownloadPassword(input: string): boolean {
  return constantTimeEqual(String(input || '').trim(), DEVELOPER_DOWNLOAD_PASSWORD);
}
