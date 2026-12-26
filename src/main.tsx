import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { App } from './App.tsx'
import { ErrorBoundary } from './components/common/ErrorBoundary.tsx'
import { applyMobileDarkModeClass } from './lib/mobileTheme.ts'

applyMobileDarkModeClass();

// Guarantee offline local database persistence against browser auto-eviction
if (typeof navigator !== 'undefined' && navigator.storage && navigator.storage.persist) {
  navigator.storage.persist().then((isPersisted) => {
    if (isPersisted) {
      console.log('[Storage] Persistent storage granted by browser.');
    }
  }).catch(() => {});
}

// Global tap-to-select-all on editable inputs across the entire app
if (typeof document !== 'undefined') {
  const SELECTABLE_TYPES = new Set(['number', 'text', 'search', 'tel', 'email', 'url', 'password']);

  const selectAll = (el: HTMLInputElement) => {
    try {
      el.select();
    } catch { /* ignore */ }
  };

  document.addEventListener('focusin', (e) => {
    const target = e.target;
    if (
      target instanceof HTMLInputElement &&
      SELECTABLE_TYPES.has(target.type) &&
      !target.readOnly &&
      !target.disabled &&
      target.value.length > 0
    ) {
      setTimeout(() => {
        if (document.activeElement === target) selectAll(target);
      }, 0);
    }
  });

  document.addEventListener('mouseup', (e) => {
    const target = e.target;
    if (
      target instanceof HTMLInputElement &&
      SELECTABLE_TYPES.has(target.type) &&
      !target.readOnly &&
      !target.disabled &&
      document.activeElement === target &&
      target.value.length > 0
    ) {
      setTimeout(() => {
        if (document.activeElement === target) selectAll(target);
      }, 0);
    }
  });

  // Global auto-uppercase for all text inputs & textareas (from Login to Settings),
  // excluding passwords, URLs, numbers, and date/time pickers.
  const SKIP_UPPERCASE_TYPES = new Set([
    'password',
    'number',
    'url',
    'date',
    'time',
    'datetime-local',
    'file',
    'checkbox',
    'radio',
    'range',
    'color'
  ]);

  const nativeInputSetter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
  const nativeTextAreaSetter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set;

  document.addEventListener(
    'input',
    (e) => {
      const target = e.target;
      if (!(target instanceof HTMLInputElement) && !(target instanceof HTMLTextAreaElement)) return;
      if (target.readOnly || target.disabled) return;
      if (target instanceof HTMLInputElement && SKIP_UPPERCASE_TYPES.has(target.type)) return;
      if (target.id === 'pos-login-password' || target.dataset.noUppercase === 'true') return;
      const val = target.value;
      if (!val || /^https?:\/\//i.test(val)) return;
      const upper = val.toUpperCase();
      if (val !== upper) {
        const start = target.selectionStart;
        const end = target.selectionEnd;
        // Use the native prototype setter so React's _valueTracker still detects the change and fires onChange
        const setter = target instanceof HTMLTextAreaElement ? nativeTextAreaSetter : nativeInputSetter;
        if (setter) {
          setter.call(target, upper);
        } else {
          target.value = upper;
        }
        if (start !== null && end !== null) {
          try {
            target.setSelectionRange(start, end);
          } catch { /* ignore */ }
        }
      }
    },
    true
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
)
