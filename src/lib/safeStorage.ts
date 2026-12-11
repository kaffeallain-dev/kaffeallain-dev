/**
 * Safe browser localStorage helpers.
 * Prevents SecurityError / QuotaExceededError crashes inside strict cross-origin
 * mobile iframes or private browsing sessions where accessing `window.localStorage`
 * throws synchronously.
 */

function resolveStorage(): Storage | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // Access denied in restricted iframe/privacy context
  }
  try {
    if (typeof globalThis !== 'undefined' && (globalThis as any).localStorage) {
      return (globalThis as any).localStorage as Storage;
    }
  } catch {
    // Access denied
  }
  return null;
}

export function safeStorageGetItem(key: string): string | null {
  const storage = resolveStorage();
  if (!storage) return null;
  try {
    return storage.getItem(key);
  } catch {
    return null;
  }
}

export function safeStorageSetItem(key: string, value: string): boolean {
  const storage = resolveStorage();
  if (!storage) return false;
  try {
    storage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

export function safeStorageRemoveItem(key: string): boolean {
  const storage = resolveStorage();
  if (!storage) return false;
  try {
    storage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}
