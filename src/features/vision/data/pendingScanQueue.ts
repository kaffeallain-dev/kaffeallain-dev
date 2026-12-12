import type { ProcessedImageResult } from '../presentation/acquisition/CameraEngine';

export interface PendingScanItem {
  id: string;
  ownerId: string;
  capturedAt: number;
  image: ProcessedImageResult;
  note?: string;
  fingerprint?: string;
}

export type EnqueuePendingScanFailureReason =
  | 'QUEUE_FULL'
  | 'STORAGE_FULL'
  | 'STORAGE_UNAVAILABLE'
  | 'INVALID_IMAGE';

export type EnqueuePendingScanResult =
  | {
      ok: true;
      item: PendingScanItem;
      deduplicated: boolean;
      queue: PendingScanItem[];
    }
  | {
      ok: false;
      reason: EnqueuePendingScanFailureReason;
      existingCount: number;
      maxScans: number;
      queue: PendingScanItem[];
    };

export const MAX_PENDING_SCANS = 5;

function normalizeOwnerId(ownerId?: string | null): string {
  return ownerId && ownerId.trim().length > 0 ? ownerId.trim() : 'guest';
}

function getStorageKey(ownerId?: string | null): string {
  return `mboafit_pending_scans_${normalizeOwnerId(ownerId)}`;
}

function getLocalStorageSafely(): Storage | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    return window.localStorage;
  } catch {
    return null;
  }
}

function isQuotaError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { name?: string; code?: number; message?: string };
  if (
    e.name === 'QuotaExceededError' ||
    e.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
    e.code === 22 ||
    e.code === 1014
  ) {
    return true;
  }
  const msg = typeof e.message === 'string' ? e.message.toLowerCase() : '';
  return msg.includes('quota') || msg.includes('storage') || msg.includes('full');
}

/**
 * Computes a fast, deterministic content fingerprint for an image capture so retries
 * never queue duplicate copies of the same photo.
 */
export function computePendingScanFingerprint(image: ProcessedImageResult): string {
  const data = typeof image?.image === 'string' ? image.image : '';
  const len = data.length;
  const head = data.slice(0, 64);
  const midStart = len > 128 ? Math.floor(len / 2) - 32 : 0;
  const mid = len > 128 ? data.slice(midStart, midStart + 64) : '';
  const tail = len > 64 ? data.slice(-64) : '';
  return `${len}:${image.width || 0}x${image.height || 0}:${head}:${mid}:${tail}`;
}

function parseStoredQueue(raw: string | null): PendingScanItem[] {
  if (!raw) return [];
  try {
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

export function loadPendingScans(ownerId?: string | null): PendingScanItem[] {
  const storage = getLocalStorageSafely();
  if (!storage) return [];
  try {
    return parseStoredQueue(storage.getItem(getStorageKey(ownerId)));
  } catch {
    return [];
  }
}

/**
 * Enqueues a meal photo for offline/deferred analysis with strict data protection:
 * - Never discards previously queued photos when storage or queue capacity is full.
 * - Deduplicates identical photos during retries without creating duplicates.
 * - Verifies successful read-back from browser storage before reporting ok: true.
 */
export function enqueuePendingScanWithStatus(
  ownerId: string | null | undefined,
  image: ProcessedImageResult,
  note?: string
): EnqueuePendingScanResult {
  const safeOwner = normalizeOwnerId(ownerId);
  const existing = loadPendingScans(safeOwner);

  if (!image || typeof image.image !== 'string' || image.image.trim().length === 0) {
    return {
      ok: false,
      reason: 'INVALID_IMAGE',
      existingCount: existing.length,
      maxScans: MAX_PENDING_SCANS,
      queue: existing
    };
  }

  const storage = getLocalStorageSafely();
  if (!storage) {
    return {
      ok: false,
      reason: 'STORAGE_UNAVAILABLE',
      existingCount: existing.length,
      maxScans: MAX_PENDING_SCANS,
      queue: existing
    };
  }

  const fingerprint = computePendingScanFingerprint(image);

  // Deduplicate retries: if this exact photo is already saved, return the existing item
  const duplicate = existing.find(
    entry =>
      entry.image.image === image.image ||
      (entry.fingerprint &&
        entry.fingerprint === fingerprint &&
        entry.image.image.length === image.image.length)
  );
  if (duplicate) {
    return {
      ok: true,
      item: duplicate,
      deduplicated: true,
      queue: existing
    };
  }

  // Never silently discard older queued photos when the queue is at capacity
  if (existing.length >= MAX_PENDING_SCANS) {
    return {
      ok: false,
      reason: 'QUEUE_FULL',
      existingCount: existing.length,
      maxScans: MAX_PENDING_SCANS,
      queue: existing
    };
  }

  const item: PendingScanItem = {
    id: `scan-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    ownerId: safeOwner,
    capturedAt: Date.now(),
    image,
    note,
    fingerprint
  };

  const key = getStorageKey(safeOwner);
  let previousRaw: string | null = null;
  try {
    previousRaw = storage.getItem(key);
  } catch {
    return {
      ok: false,
      reason: 'STORAGE_UNAVAILABLE',
      existingCount: existing.length,
      maxScans: MAX_PENDING_SCANS,
      queue: existing
    };
  }

  const next = [item, ...existing];
  const serialized = JSON.stringify(next);

  try {
    storage.setItem(key, serialized);
  } catch (err) {
    // Preserve previously queued photos strictly intact on write failure
    try {
      if (previousRaw !== null && storage.getItem(key) !== previousRaw) {
        storage.setItem(key, previousRaw);
      }
    } catch {
      // Best-effort restore if storage was partially modified
    }
    const reason: EnqueuePendingScanFailureReason = isQuotaError(err)
      ? 'STORAGE_FULL'
      : 'STORAGE_UNAVAILABLE';
    return {
      ok: false,
      reason,
      existingCount: existing.length,
      maxScans: MAX_PENDING_SCANS,
      queue: loadPendingScans(safeOwner)
    };
  }

  // Verify successful read-back so we NEVER report success unless both the new item
  // and every previously queued photo are actually persisted.
  try {
    const verifyRaw = storage.getItem(key);
    const verifiedQueue = parseStoredQueue(verifyRaw);
    const hasNewItem = verifiedQueue.some(entry => entry.id === item.id);
    const allPreviousPreserved = existing.every(prev =>
      verifiedQueue.some(entry => entry.id === prev.id)
    );

    if (!hasNewItem || !allPreviousPreserved) {
      if (previousRaw !== null) {
        try {
          storage.setItem(key, previousRaw);
        } catch {
          // Ignore secondary restore failure
        }
      }
      return {
        ok: false,
        reason: 'STORAGE_FULL',
        existingCount: existing.length,
        maxScans: MAX_PENDING_SCANS,
        queue: loadPendingScans(safeOwner)
      };
    }

    return {
      ok: true,
      item,
      deduplicated: false,
      queue: verifiedQueue
    };
  } catch {
    return {
      ok: false,
      reason: 'STORAGE_UNAVAILABLE',
      existingCount: existing.length,
      maxScans: MAX_PENDING_SCANS,
      queue: existing
    };
  }
}

/**
 * Convenience wrapper returning the saved PendingScanItem on verified persistence,
 * or null if storage/queue is full or unavailable (preserving all existing items).
 */
export function enqueuePendingScan(
  ownerId: string | null | undefined,
  image: ProcessedImageResult,
  note?: string
): PendingScanItem | null {
  const result = enqueuePendingScanWithStatus(ownerId, image, note);
  return result.ok ? result.item : null;
}

export function removePendingScan(ownerId: string | null | undefined, id: string): PendingScanItem[] {
  const safeOwner = normalizeOwnerId(ownerId);
  const existing = loadPendingScans(safeOwner);
  const next = existing.filter(item => item.id !== id);
  const storage = getLocalStorageSafely();
  if (!storage) return existing;

  const key = getStorageKey(safeOwner);
  try {
    if (next.length === 0) {
      storage.removeItem(key);
    } else {
      storage.setItem(key, JSON.stringify(next));
    }
    return next;
  } catch {
    return existing;
  }
}

export function clearPendingScans(ownerId?: string | null): void {
  const storage = getLocalStorageSafely();
  if (!storage) return;
  try {
    storage.removeItem(getStorageKey(ownerId));
  } catch {
    // Ignore storage removal errors
  }
}
