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
  | 'CORRUPT_STORAGE'
  | 'STALE_ACTION'
  | 'INVALID_IMAGE';

export type EnqueuePendingScanResult =
  | {
      ok: true;
      item: PendingScanItem;
      deduplicated: boolean;
      replacedOldestId?: string | null;
      queue: PendingScanItem[];
    }
  | {
      ok: false;
      reason: EnqueuePendingScanFailureReason;
      existingCount: number;
      maxScans: number;
      queue: PendingScanItem[];
    };

export interface ReplaceOldestPendingScanParams {
  ownerId: string | null | undefined;
  expectedOwnerId?: string | null;
  expectedOldestId: string;
  image: ProcessedImageResult;
  note?: string;
}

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
 * Computes a fast, deterministic content summary for telemetry/metadata.
 * Note: Duplicate detection ALWAYS requires full image equality (never fingerprint-only),
 * so matching fingerprints or legacy entries without fingerprints can never collide.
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

function isValidPendingScanItem(
  item: unknown,
  expectedOwner?: string
): item is PendingScanItem {
  if (!item || typeof item !== 'object') return false;
  const candidate = item as Record<string, unknown>;
  if (typeof candidate.id !== 'string' || candidate.id.trim().length === 0) return false;
  if (typeof candidate.capturedAt !== 'number' || !Number.isFinite(candidate.capturedAt)) {
    return false;
  }
  const img = candidate.image as Record<string, unknown> | null | undefined;
  if (!img || typeof img !== 'object' || typeof img.image !== 'string' || img.image.length === 0) {
    return false;
  }
  if (expectedOwner !== undefined && candidate.ownerId !== undefined) {
    if (
      typeof candidate.ownerId !== 'string' ||
      normalizeOwnerId(candidate.ownerId) !== expectedOwner
    ) {
      return false;
    }
  }
  return true;
}

function sortQueueNewestFirst(items: PendingScanItem[]): PendingScanItem[] {
  return [...items].sort((a, b) => b.capturedAt - a.capturedAt);
}

type StrictQueueReadResult =
  | {
      ok: true;
      items: PendingScanItem[];
      raw: string | null;
    }
  | {
      ok: false;
      reason: 'STORAGE_UNAVAILABLE' | 'CORRUPT_STORAGE';
      raw: string | null;
    };

function parseStoredQueueStrict(
  raw: string | null,
  expectedOwner: string
): StrictQueueReadResult {
  if (raw === null) {
    return { ok: true, items: [], raw: null };
  }
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return { ok: false, reason: 'CORRUPT_STORAGE', raw };
    }
    const validItems: PendingScanItem[] = [];
    for (const entry of parsed) {
      if (!isValidPendingScanItem(entry, expectedOwner)) {
        return { ok: false, reason: 'CORRUPT_STORAGE', raw };
      }
      validItems.push(entry);
    }
    return {
      ok: true,
      items: sortQueueNewestFirst(validItems),
      raw
    };
  } catch {
    return { ok: false, reason: 'CORRUPT_STORAGE', raw };
  }
}

function readStoredQueueStrict(
  storage: Storage,
  key: string,
  expectedOwner: string
): StrictQueueReadResult {
  let raw: string | null;
  try {
    raw = storage.getItem(key);
  } catch {
    return { ok: false, reason: 'STORAGE_UNAVAILABLE', raw: null };
  }
  return parseStoredQueueStrict(raw, expectedOwner);
}

function parseStoredQueueLenient(raw: string | null): PendingScanItem[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return sortQueueNewestFirst(parsed.filter(item => isValidPendingScanItem(item)));
  } catch {
    return [];
  }
}

function findExactDuplicate(
  queue: PendingScanItem[],
  image: ProcessedImageResult
): PendingScanItem | undefined {
  return queue.find(entry => entry.image.image === image.image);
}

function verifyStoredQueueAfterWrite(
  storage: Storage,
  key: string,
  safeOwner: string,
  expectedNext: PendingScanItem[],
  removedId?: string
): { ok: true; queue: PendingScanItem[] } | { ok: false } {
  const verifiedRead = readStoredQueueStrict(storage, key, safeOwner);
  if (!verifiedRead.ok) {
    return { ok: false };
  }
  const verifiedQueue = verifiedRead.items;
  if (verifiedQueue.length !== expectedNext.length) {
    return { ok: false };
  }
  if (removedId && verifiedQueue.some(entry => entry.id === removedId)) {
    return { ok: false };
  }
  const allPresentWithExactImage = expectedNext.every(expected => {
    const found = verifiedQueue.find(entry => entry.id === expected.id);
    return Boolean(found && found.image.image === expected.image.image);
  });
  if (!allPresentWithExactImage) {
    return { ok: false };
  }
  return { ok: true, queue: verifiedQueue };
}

function tryRestorePreviousRaw(storage: Storage, key: string, previousRaw: string | null): void {
  try {
    const currentRaw = storage.getItem(key);
    if (previousRaw !== null && currentRaw !== previousRaw) {
      storage.setItem(key, previousRaw);
    }
  } catch {
    // Best-effort restore only; never remove existing data
  }
}

export function loadPendingScans(ownerId?: string | null): PendingScanItem[] {
  const storage = getLocalStorageSafely();
  if (!storage) return [];
  try {
    return parseStoredQueueLenient(storage.getItem(getStorageKey(ownerId)));
  } catch {
    return [];
  }
}

/**
 * Enqueues a meal photo for offline/deferred analysis with strict data protection:
 * - Never discards previously queued photos when storage, queue capacity, or stored data fails.
 * - Deduplicates identical photos using strict full image equality (immune to fingerprint collisions).
 * - Verifies successful read-back from browser storage before reporting ok: true.
 */
export function enqueuePendingScanWithStatus(
  ownerId: string | null | undefined,
  image: ProcessedImageResult,
  note?: string
): EnqueuePendingScanResult {
  const safeOwner = normalizeOwnerId(ownerId);

  if (!image || typeof image.image !== 'string' || image.image.trim().length === 0) {
    const existing = loadPendingScans(safeOwner);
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
      existingCount: 0,
      maxScans: MAX_PENDING_SCANS,
      queue: []
    };
  }

  const key = getStorageKey(safeOwner);
  const strictRead = readStoredQueueStrict(storage, key, safeOwner);
  if ('reason' in strictRead) {
    return {
      ok: false,
      reason: strictRead.reason,
      existingCount: 0,
      maxScans: MAX_PENDING_SCANS,
      queue: []
    };
  }

  const existing = strictRead.items;
  const previousRaw = strictRead.raw;

  // Deduplicate retries using strict full image equality (even when fingerprints match or are absent)
  const duplicate = findExactDuplicate(existing, image);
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

  const maxExistingTs = existing.reduce((max, entry) => Math.max(max, entry.capturedAt), 0);
  const item: PendingScanItem = {
    id: `scan-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    ownerId: safeOwner,
    capturedAt: Math.max(Date.now(), maxExistingTs),
    image,
    note,
    fingerprint: computePendingScanFingerprint(image)
  };

  const next = [item, ...existing];
  const serialized = JSON.stringify(next);

  try {
    storage.setItem(key, serialized);
  } catch (err) {
    tryRestorePreviousRaw(storage, key, previousRaw);
    const reason: EnqueuePendingScanFailureReason = isQuotaError(err)
      ? 'STORAGE_FULL'
      : 'STORAGE_UNAVAILABLE';
    return {
      ok: false,
      reason,
      existingCount: existing.length,
      maxScans: MAX_PENDING_SCANS,
      queue: existing
    };
  }

  const verified = verifyStoredQueueAfterWrite(storage, key, safeOwner, next);
  if (!verified.ok) {
    tryRestorePreviousRaw(storage, key, previousRaw);
    return {
      ok: false,
      reason: 'STORAGE_FULL',
      existingCount: existing.length,
      maxScans: MAX_PENDING_SCANS,
      queue: existing
    };
  }

  return {
    ok: true,
    item,
    deduplicated: false,
    queue: verified.queue
  };
}

/**
 * Atomically replaces the expected oldest saved meal photo with a new capture in memory
 * and commits it via a SINGLE localStorage.setItem call + read-back verification:
 * - Validates current owner against expectedOwnerId (when supplied).
 * - Strictly reads the current stored queue (never overwrites unreadable/corrupt storage).
 * - Validates expectedOldestId matches the current oldest entry (rejects stale actions).
 * - Checks full-image duplicate equality across all existing photos BEFORE replacing so duplicates
 *   never discard the oldest photo.
 * - Never deletes before saving: quota/write failures leave every existing photo intact.
 */
export function replaceOldestPendingScanWithStatus(
  params: ReplaceOldestPendingScanParams
): EnqueuePendingScanResult {
  const { ownerId, expectedOwnerId, expectedOldestId, image, note } = params;
  const safeOwner = normalizeOwnerId(ownerId);

  if (expectedOwnerId !== undefined && normalizeOwnerId(expectedOwnerId) !== safeOwner) {
    const current = loadPendingScans(safeOwner);
    return {
      ok: false,
      reason: 'STALE_ACTION',
      existingCount: current.length,
      maxScans: MAX_PENDING_SCANS,
      queue: current
    };
  }

  if (!image || typeof image.image !== 'string' || image.image.trim().length === 0) {
    const current = loadPendingScans(safeOwner);
    return {
      ok: false,
      reason: 'INVALID_IMAGE',
      existingCount: current.length,
      maxScans: MAX_PENDING_SCANS,
      queue: current
    };
  }

  const storage = getLocalStorageSafely();
  if (!storage) {
    return {
      ok: false,
      reason: 'STORAGE_UNAVAILABLE',
      existingCount: 0,
      maxScans: MAX_PENDING_SCANS,
      queue: []
    };
  }

  const key = getStorageKey(safeOwner);
  const strictRead = readStoredQueueStrict(storage, key, safeOwner);
  if ('reason' in strictRead) {
    return {
      ok: false,
      reason: strictRead.reason,
      existingCount: 0,
      maxScans: MAX_PENDING_SCANS,
      queue: []
    };
  }

  const existing = strictRead.items;
  const previousRaw = strictRead.raw;

  if (!expectedOldestId || existing.length === 0) {
    return {
      ok: false,
      reason: 'STALE_ACTION',
      existingCount: existing.length,
      maxScans: MAX_PENDING_SCANS,
      queue: existing
    };
  }

  const currentOldest = existing[existing.length - 1];
  if (!currentOldest || currentOldest.id !== expectedOldestId) {
    return {
      ok: false,
      reason: 'STALE_ACTION',
      existingCount: existing.length,
      maxScans: MAX_PENDING_SCANS,
      queue: existing
    };
  }

  // Exact full-image duplicate check across all existing entries: never discard oldest on duplicate!
  const duplicate = findExactDuplicate(existing, image);
  if (duplicate) {
    return {
      ok: true,
      item: duplicate,
      deduplicated: true,
      replacedOldestId: null,
      queue: existing
    };
  }

  const remaining = existing.filter(entry => entry.id !== expectedOldestId);
  if (remaining.length >= MAX_PENDING_SCANS) {
    return {
      ok: false,
      reason: 'QUEUE_FULL',
      existingCount: existing.length,
      maxScans: MAX_PENDING_SCANS,
      queue: existing
    };
  }

  const maxExistingTs = existing.reduce((max, entry) => Math.max(max, entry.capturedAt), 0);
  const item: PendingScanItem = {
    id: `scan-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    ownerId: safeOwner,
    capturedAt: Math.max(Date.now(), maxExistingTs),
    image,
    note,
    fingerprint: computePendingScanFingerprint(image)
  };

  const next = [item, ...remaining];
  const serialized = JSON.stringify(next);

  // Single atomic localStorage.setItem commit (never removeItem / delete-before-save)
  try {
    storage.setItem(key, serialized);
  } catch (err) {
    tryRestorePreviousRaw(storage, key, previousRaw);
    const reason: EnqueuePendingScanFailureReason = isQuotaError(err)
      ? 'STORAGE_FULL'
      : 'STORAGE_UNAVAILABLE';
    return {
      ok: false,
      reason,
      existingCount: existing.length,
      maxScans: MAX_PENDING_SCANS,
      queue: existing
    };
  }

  const verified = verifyStoredQueueAfterWrite(storage, key, safeOwner, next, expectedOldestId);
  if (!verified.ok) {
    tryRestorePreviousRaw(storage, key, previousRaw);
    return {
      ok: false,
      reason: 'STORAGE_FULL',
      existingCount: existing.length,
      maxScans: MAX_PENDING_SCANS,
      queue: existing
    };
  }

  return {
    ok: true,
    item,
    deduplicated: false,
    replacedOldestId: expectedOldestId,
    queue: verified.queue
  };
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

/**
 * Separate explicit manual removal of a saved pending photo (e.g., from Dashboard management UI).
 */
export function removePendingScan(ownerId: string | null | undefined, id: string): PendingScanItem[] {
  const safeOwner = normalizeOwnerId(ownerId);
  const storage = getLocalStorageSafely();
  if (!storage) return [];

  const key = getStorageKey(safeOwner);
  const strictRead = readStoredQueueStrict(storage, key, safeOwner);
  if (!strictRead.ok) {
    // Preserve readable valid entries rather than blanking UI state when storage has a corrupt entry
    return loadPendingScans(safeOwner);
  }

  const existing = strictRead.items;
  const next = existing.filter(item => item.id !== id);
  if (next.length === existing.length) {
    return existing;
  }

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
