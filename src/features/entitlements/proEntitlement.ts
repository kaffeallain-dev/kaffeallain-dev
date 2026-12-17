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

export type FeatureKey =
  | 'core_logging'
  | 'manual_search'
  | 'camera_scan'
  | 'daily_overview'
  | 'basic_patterns'
  | 'weekly_recap_summary'
  | 'smart_food_memory'
  | 'deep_weekly_recap'
  | 'monthly_recap_cards'
  | 'monthly_recap_archive'
  | 'ai_coach_narration'
  | 'extended_30d_patterns';

export type FeatureTier = 'free' | 'premium';

/**
 * Central access matrix separating always-free core tracking features from
 * future premium companion capabilities. Existing free features are never removed.
 */
export const FEATURE_ACCESS_MATRIX: Record<FeatureKey, FeatureTier> = {
  core_logging: 'free',
  manual_search: 'free',
  camera_scan: 'free',
  daily_overview: 'free',
  basic_patterns: 'free',
  weekly_recap_summary: 'free',
  smart_food_memory: 'free',
  deep_weekly_recap: 'premium',
  monthly_recap_cards: 'premium',
  monthly_recap_archive: 'premium',
  ai_coach_narration: 'premium',
  extended_30d_patterns: 'premium'
};

export interface FeatureAccessDecision {
  feature: FeatureKey;
  tier: FeatureTier;
  allowed: boolean;
  reason: 'free_tier' | 'firestore_entitlement' | 'dev_preview' | 'requires_premium';
}

/**
 * Modular entitlement gate for feature checks.
 * Never treats browser localStorage as verified payment proof: in production,
 * `isDevPreviewAllowed()` is false so only verified server/Firestore entitlement
 * flags (`firestoreIsPro`) can grant premium access.
 */
export function canAccessFeature(
  ownerId: string | null | undefined,
  feature: FeatureKey,
  options?: { firestoreIsPro?: boolean; forceDevOverride?: boolean }
): FeatureAccessDecision {
  const tier = FEATURE_ACCESS_MATRIX[feature];
  if (tier === 'free') {
    return {
      feature,
      tier,
      allowed: true,
      reason: 'free_tier'
    };
  }

  const entitlement = getProEntitlement(ownerId, options);
  if (entitlement.isPro && entitlement.source === 'firestore') {
    return {
      feature,
      tier,
      allowed: true,
      reason: 'firestore_entitlement'
    };
  }

  if (entitlement.isPro && entitlement.source === 'dev_preview') {
    return {
      feature,
      tier,
      allowed: true,
      reason: 'dev_preview'
    };
  }

  return {
    feature,
    tier,
    allowed: false,
    reason: 'requires_premium'
  };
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

