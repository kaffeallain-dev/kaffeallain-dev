import type { ProcessedImageResult } from '../presentation/acquisition/CameraEngine';

export interface PendingScanItem {
  id: string;
  ownerId: string;
  capturedAt: number;
  image: ProcessedImageResult;
  note?: string;
}

export const MAX_PENDING_SCANS = 5;

function getStorageKey(ownerId?: string | null): string {
  const safeOwner = ownerId && ownerId.trim().length > 0 ? ownerId.trim() : 'guest';
  return `mboafit_pending_scans_${safeOwner}`;
}

export function loadPendingScans(ownerId?: string | null): PendingScanItem[] {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return [];
    const raw = window.localStorage.getItem(getStorageKey(ownerId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item: any) =>
          item &&
          typeof item.id === 'string' &&
          typeof item.capturedAt === 'number' &&
          item.image &&
          typeof item.image.image === 'string' &&
          item.image.image.length > 0
      )
      .sort((a, b) => b.capturedAt - a.capturedAt);
  } catch {
    return [];
  }
}

function savePendingScans(ownerId: string | null | undefined, items: PendingScanItem[]): boolean {
  let storage: Storage | null = null;
  try {
    storage = typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return false;
  }
  if (!storage) return false;
  const key = getStorageKey(ownerId);
  const trimmed = items.slice(0, MAX_PENDING_SCANS);

  // Attempt write; if browser quota is tight, drop oldest pending scans until it fits
  for (let count = trimmed.length; count >= 0; count--) {
    try {
      const slice = trimmed.slice(0, count);
      if (slice.length === 0) {
        storage.removeItem(key);
      } else {
        storage.setItem(key, JSON.stringify(slice));
      }
      return true;
    } catch {
      // QuotaExceededError — try keeping fewer items
    }
  }
  return false;
}

export function enqueuePendingScan(
  ownerId: string | null | undefined,
  image: ProcessedImageResult,
  note?: string
): PendingScanItem | null {
  const safeOwner = ownerId && ownerId.trim().length > 0 ? ownerId.trim() : 'guest';
  const item: PendingScanItem = {
    id: `scan-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    ownerId: safeOwner,
    capturedAt: Date.now(),
    image,
    note
  };

  const existing = loadPendingScans(safeOwner);
  const next = [item, ...existing].slice(0, MAX_PENDING_SCANS);
  const ok = savePendingScans(safeOwner, next);
  return ok ? item : null;
}

export function removePendingScan(ownerId: string | null | undefined, id: string): PendingScanItem[] {
  const existing = loadPendingScans(ownerId);
  const next = existing.filter(item => item.id !== id);
  savePendingScans(ownerId, next);
  return next;
}

export function clearPendingScans(ownerId?: string | null): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.removeItem(getStorageKey(ownerId));
  } catch {
    // Ignore storage removal errors
  }
}
