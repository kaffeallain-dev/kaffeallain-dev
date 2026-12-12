import { safeStorageGetItem, safeStorageSetItem } from '../../lib/safeStorage';

export interface ProEntitlementState {
  ownerId: string;
  isPro: boolean;
  source: 'default_free' | 'dev_preview' | 'firestore';
}

const DEV_PRO_OVERRIDE_PREFIX = 'mboafit_dev_pro_preview_';
const DEV_FORCE_RECAP_PREFIX = 'mboafit_dev_force_recap_';
const EARLY_ACCESS_PREFIX = 'mboafit_pro_early_access_';

export function normalizeOwnerKey(ownerId?: string | null): string {
  const cleaned = typeof ownerId === 'string' ? ownerId.trim() : '';
  return cleaned.length > 0 ? cleaned : 'guest';
}

export function isDevPreviewAllowed(): boolean {
  try {
    return Boolean((import.meta as any)?.env?.DEV);
  } catch {
    return false;
  }
}

/**
 * Reads the dev-only PRO preview override for a specific owner.
 * Always returns false in production builds.
 */
export function getDevProPreviewOverride(ownerId?: string | null): boolean {
  if (!isDevPreviewAllowed()) return false;
  const key = `${DEV_PRO_OVERRIDE_PREFIX}${normalizeOwnerKey(ownerId)}`;
  return safeStorageGetItem(key) === 'true';
}

/**
 * Sets the dev-only PRO preview override for a specific owner.
 * No-op in production builds.
 */
export function setDevProPreviewOverride(ownerId: string | null | undefined, enabled: boolean): void {
  if (!isDevPreviewAllowed()) return;
  const key = `${DEV_PRO_OVERRIDE_PREFIX}${normalizeOwnerKey(ownerId)}`;
  safeStorageSetItem(key, enabled ? 'true' : 'false');
}

/**
 * Reads the dev-only "force Monthly Recap unlocked" preview flag.
 * Always returns false in production builds.
 */
export function getDevForceRecapPreview(ownerId?: string | null): boolean {
  if (!isDevPreviewAllowed()) return false;
  const key = `${DEV_FORCE_RECAP_PREFIX}${normalizeOwnerKey(ownerId)}`;
  return safeStorageGetItem(key) === 'true';
}

/**
 * Toggles the dev-only "force Monthly Recap unlocked" preview flag.
 * No-op in production builds.
 */
export function setDevForceRecapPreview(ownerId: string | null | undefined, enabled: boolean): void {
  if (!isDevPreviewAllowed()) return;
  const key = `${DEV_FORCE_RECAP_PREFIX}${normalizeOwnerKey(ownerId)}`;
  safeStorageSetItem(key, enabled ? 'true' : 'false');
}

/**
 * Canonical PRO entitlement resolver per active owner (guest or signed-in Firebase uid).
 * Defaults strictly to `isPro: false` in production; ready to wire to Firestore user
 * subscription claims without any third-party payment SDK dependencies.
 */
export function getProEntitlement(
  ownerId?: string | null,
  options?: { firestoreIsPro?: boolean; forceDevOverride?: boolean }
): ProEntitlementState {
  const normalizedOwner = normalizeOwnerKey(ownerId);

  if (options?.firestoreIsPro === true) {
    return {
      ownerId: normalizedOwner,
      isPro: true,
      source: 'firestore'
    };
  }

  if (typeof options?.forceDevOverride === 'boolean') {
    return {
      ownerId: normalizedOwner,
      isPro: options.forceDevOverride,
      source: options.forceDevOverride ? 'dev_preview' : 'default_free'
    };
  }

  if (isDevPreviewAllowed() && getDevProPreviewOverride(normalizedOwner)) {
    return {
      ownerId: normalizedOwner,
      isPro: true,
      source: 'dev_preview'
    };
  }

  return {
    ownerId: normalizedOwner,
    isPro: false,
    source: 'default_free'
  };
}

export function isOwnerPro(
  ownerId?: string | null,
  options?: { firestoreIsPro?: boolean; forceDevOverride?: boolean }
): boolean {
  return getProEntitlement(ownerId, options).isPro;
}

/**
 * Records local iframe-safe early-access interest for MboaFit PRO scoped strictly to ownerId.
 */
export function saveProEarlyAccessInterest(ownerId?: string | null): void {
  const key = `${EARLY_ACCESS_PREFIX}${normalizeOwnerKey(ownerId)}`;
  safeStorageSetItem(key, 'true');
}

export function hasProEarlyAccessInterest(ownerId?: string | null): boolean {
  const key = `${EARLY_ACCESS_PREFIX}${normalizeOwnerKey(ownerId)}`;
  return safeStorageGetItem(key) === 'true';
}
