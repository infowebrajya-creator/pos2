const MOBILE_DARK_MODE_KEY = 'webrajya_mobile_dark_mode';

export function isMobileDarkModeEnabled(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return localStorage.getItem(MOBILE_DARK_MODE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function applyMobileDarkModeClass(enabled = isMobileDarkModeEnabled()): void {
  if (typeof document === 'undefined') return;
  document.documentElement.classList.toggle('mobile-dark', enabled);
}

export function setMobileDarkModeEnabled(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(MOBILE_DARK_MODE_KEY, enabled ? 'true' : 'false');
  } catch {}
  applyMobileDarkModeClass(enabled);
  window.dispatchEvent(new CustomEvent('webrajya:mobile-theme-changed', { detail: { enabled } }));
}
