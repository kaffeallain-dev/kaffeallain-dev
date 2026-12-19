import {
  safeStorageGetItem,
  safeStorageRemoveItem,
  safeStorageSetItem
} from '../../lib/safeStorage';
import { normalizeOwnerKey } from './proEntitlement';
import { commonFoods } from '../../data/foodDatabase';

export type FreeScanWindow = 'lifetime' | 'daily' | 'weekly' | 'monthly';

export interface FreeScanPolicy {
  limit: number;
  window: FreeScanWindow;
}

export interface FreeScanUsageRecord {
  periodKey: string;
  used: number;
}

export interface FreeScanQuotaSnapshot {
  limit: number;
  window: FreeScanWindow;
  used: number;
  remaining: number;
  allowed: boolean;
  periodKey: string;
  isUnlimited: boolean;
}

export interface FreemiumComparisonRow {
  id: string;
  labelEn: string;
  labelFr: string;
  freeEn: string;
  freeFr: string;
  mediumEn: string;
  mediumFr: string;
  proEn: string;
  proFr: string;
  freeIncluded: 'yes' | 'limited' | 'no';
  mediumIncluded: 'yes' | 'limited' | 'no';
}

export const DEFAULT_FREE_SCAN_LIMIT = 5;
export const DEFAULT_FREE_SCAN_WINDOW: FreeScanWindow = 'lifetime';
export const MIN_FREE_SCAN_LIMIT = 0;
export const MAX_FREE_SCAN_LIMIT = 50;
export const FREE_SCAN_STORAGE_PREFIX = 'mboafit_free_scans_';
export const FREE_SCAN_POLICY_CACHE_KEY = 'mboafit_free_scan_policy_v1';

const VALID_WINDOWS = new Set<FreeScanWindow>(['lifetime', 'daily', 'weekly', 'monthly']);

export function isValidFreeScanWindow(value: unknown): value is FreeScanWindow {
  return typeof value === 'string' && VALID_WINDOWS.has(value as FreeScanWindow);
}

export function normalizeFreeScanPolicy(
  input: unknown,
  fallback: FreeScanPolicy = {
    limit: DEFAULT_FREE_SCAN_LIMIT,
    window: DEFAULT_FREE_SCAN_WINDOW
  }
): FreeScanPolicy {
  const safeFallbackLimit = Number.isFinite(fallback.limit)
    ? Math.max(MIN_FREE_SCAN_LIMIT, Math.min(MAX_FREE_SCAN_LIMIT, Math.floor(fallback.limit)))
    : DEFAULT_FREE_SCAN_LIMIT;
  const safeFallbackWindow = isValidFreeScanWindow(fallback.window)
    ? fallback.window
    : DEFAULT_FREE_SCAN_WINDOW;

  if (!input || typeof input !== 'object') {
    return { limit: safeFallbackLimit, window: safeFallbackWindow };
  }

  const raw = input as Record<string, unknown>;
  const rawLimit =
    typeof raw.limit === 'number'
      ? raw.limit
      : typeof raw.limit === 'string' && raw.limit.trim().length > 0
        ? Number(raw.limit)
        : Number.NaN;

  const limit = Number.isFinite(rawLimit)
    ? Math.max(MIN_FREE_SCAN_LIMIT, Math.min(MAX_FREE_SCAN_LIMIT, Math.floor(rawLimit)))
    : safeFallbackLimit;

  const window = isValidFreeScanWindow(raw.window) ? raw.window : safeFallbackWindow;

  return { limit, window };
}

/**
 * Computes a deterministic UTC period identifier for quota tracking.
 */
export function getFreeScanPeriodKey(
  window: FreeScanWindow,
  nowMs: number = Date.now()
): string {
  if (window === 'lifetime') return 'lifetime';

  const d = new Date(Number.isFinite(nowMs) ? nowMs : Date.now());
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');

  if (window === 'daily') {
    return `${y}-${m}-${day}`;
  }
  if (window === 'monthly') {
    return `${y}-${m}`;
  }

  // ISO 8601 UTC week ('YYYY-Www')
  const utcDate = new Date(Date.UTC(y, d.getUTCMonth(), d.getUTCDate()));
  const dayNum = utcDate.getUTCDay() || 7;
  utcDate.setUTCDate(utcDate.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(utcDate.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((utcDate.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7);
  return `${utcDate.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

export function computeFreeScanQuota(params: {
  used: number;
  periodKey?: string | null;
  policy: FreeScanPolicy;
  isPro: boolean;
  nowMs?: number;
}): FreeScanQuotaSnapshot {
  const policy = normalizeFreeScanPolicy(params.policy);
  const currentPeriodKey = getFreeScanPeriodKey(policy.window, params.nowMs);
  const rawUsed =
    typeof params.used === 'number' && Number.isFinite(params.used) && params.used >= 0
      ? Math.floor(params.used)
      : 0;
  const effectiveUsed =
    params.periodKey && params.periodKey !== currentPeriodKey ? 0 : rawUsed;

  if (params.isPro) {
    return {
      limit: policy.limit,
      window: policy.window,
      used: effectiveUsed,
      remaining: policy.limit,
      allowed: true,
      periodKey: currentPeriodKey,
      isUnlimited: true
    };
  }

  const remaining = Math.max(0, policy.limit - effectiveUsed);
  return {
    limit: policy.limit,
    window: policy.window,
    used: effectiveUsed,
    remaining,
    allowed: remaining > 0,
    periodKey: currentPeriodKey,
    isUnlimited: false
  };
}

function getLocalUsageKey(ownerId?: string | null): string {
  return `${FREE_SCAN_STORAGE_PREFIX}${normalizeOwnerKey(ownerId)}`;
}

export function readLocalFreeScanUsage(ownerId?: string | null): FreeScanUsageRecord | null {
  try {
    const raw = safeStorageGetItem(getLocalUsageKey(ownerId));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (
      parsed &&
      typeof parsed === 'object' &&
      typeof parsed.periodKey === 'string' &&
      parsed.periodKey.length > 0 &&
      typeof parsed.used === 'number' &&
      Number.isFinite(parsed.used) &&
      parsed.used >= 0
    ) {
      return {
        periodKey: parsed.periodKey,
        used: Math.floor(parsed.used)
      };
    }
  } catch {
    // Ignore malformed local storage
  }
  return null;
}

export function recordLocalFreeScan(
  ownerId: string | null | undefined,
  policy: FreeScanPolicy,
  nowMs: number = Date.now()
): FreeScanUsageRecord {
  const normalized = normalizeFreeScanPolicy(policy);
  const currentPeriodKey = getFreeScanPeriodKey(normalized.window, nowMs);
  const prev = readLocalFreeScanUsage(ownerId);
  const prevUsed = prev && prev.periodKey === currentPeriodKey ? prev.used : 0;
  const next: FreeScanUsageRecord = {
    periodKey: currentPeriodKey,
    used: prevUsed + 1
  };
  try {
    safeStorageSetItem(getLocalUsageKey(ownerId), JSON.stringify(next));
  } catch {
    // Ignore storage errors
  }
  return next;
}

export function resetLocalFreeScanUsage(ownerId?: string | null): void {
  try {
    safeStorageRemoveItem(getLocalUsageKey(ownerId));
  } catch {
    // Ignore storage errors
  }
}

export function readCachedFreeScanPolicy(): FreeScanPolicy {
  try {
    const raw = safeStorageGetItem(FREE_SCAN_POLICY_CACHE_KEY);
    if (!raw) {
      return {
        limit: DEFAULT_FREE_SCAN_LIMIT,
        window: DEFAULT_FREE_SCAN_WINDOW
      };
    }
    return normalizeFreeScanPolicy(JSON.parse(raw));
  } catch {
    return {
      limit: DEFAULT_FREE_SCAN_LIMIT,
      window: DEFAULT_FREE_SCAN_WINDOW
    };
  }
}

export function writeCachedFreeScanPolicy(policy: FreeScanPolicy): void {
  const normalized = normalizeFreeScanPolicy(policy);
  try {
    safeStorageSetItem(FREE_SCAN_POLICY_CACHE_KEY, JSON.stringify(normalized));
  } catch {
    // Ignore storage errors
  }
}

export function formatFreeScanWindowShort(window: FreeScanWindow, lang: 'en' | 'fr'): string {
  if (window === 'daily') return lang === 'fr' ? '/jour' : '/day';
  if (window === 'weekly') return lang === 'fr' ? '/sem.' : '/wk';
  if (window === 'monthly') return lang === 'fr' ? '/mois' : '/mo';
  return '';
}

export function formatFreeScanResetHint(window: FreeScanWindow, lang: 'en' | 'fr'): string {
  if (window === 'daily') {
    return lang === 'fr'
      ? 'Limite réinitialisée chaque jour (UTC).'
      : 'Allowance resets daily (UTC).';
  }
  if (window === 'weekly') {
    return lang === 'fr'
      ? 'Limite réinitialisée chaque semaine (UTC).'
      : 'Allowance resets weekly (UTC).';
  }
  if (window === 'monthly') {
    return lang === 'fr'
      ? 'Limite réinitialisée chaque mois (UTC).'
      : 'Allowance resets monthly (UTC).';
  }
  return lang === 'fr'
    ? 'Pack de départ gratuit inclus à l’essai (sans expiration).'
    : 'Included starter pack (no expiry).';
}

export function getFreemiumComparisonRows(policy: FreeScanPolicy): FreemiumComparisonRow[] {
  const normalized = normalizeFreeScanPolicy(policy);
  let scanFreeEn = 'PRO only';
  let scanFreeFr = 'PRO uniquement';
  let scanIncluded: 'yes' | 'limited' | 'no' = 'no';

  if (normalized.limit > 0) {
    scanIncluded = 'limited';
    if (normalized.window === 'lifetime') {
      scanFreeEn = `${normalized.limit} free`;
      scanFreeFr = `${normalized.limit} gratuits`;
    } else if (normalized.window === 'daily') {
      scanFreeEn = `${normalized.limit}/day`;
      scanFreeFr = `${normalized.limit}/jour`;
    } else if (normalized.window === 'weekly') {
      scanFreeEn = `${normalized.limit}/week`;
      scanFreeFr = `${normalized.limit}/sem.`;
    } else {
      scanFreeEn = `${normalized.limit}/month`;
      scanFreeFr = `${normalized.limit}/mois`;
    }
  }

  return [
    {
      id: 'ai_photo_scans',
      labelEn: 'AI Meal Photo Scans',
      labelFr: 'Scans photo de repas IA',
      freeEn: scanFreeEn,
      freeFr: scanFreeFr,
      mediumEn: 'Unlimited',
      mediumFr: 'Illimités',
      proEn: 'Unlimited',
      proFr: 'Illimités',
      freeIncluded: scanIncluded,
      mediumIncluded: 'yes'
    },
    {
      id: 'local_catalog',
      labelEn: `${commonFoods.length} Cameroonian Dishes & Search`,
      labelFr: `${commonFoods.length} plats camerounais & recherche`,
      freeEn: 'Included',
      freeFr: 'Inclus',
      mediumEn: 'Included',
      mediumFr: 'Inclus',
      proEn: 'Included',
      proFr: 'Inclus',
      freeIncluded: 'yes',
      mediumIncluded: 'yes'
    },
    {
      id: 'barcode_custom',
      labelEn: 'Barcode Scanner & Custom Foods',
      labelFr: 'Code-barres & aliments perso',
      freeEn: 'Included',
      freeFr: 'Inclus',
      mediumEn: 'Included',
      mediumFr: 'Inclus',
      proEn: 'Included',
      proFr: 'Inclus',
      freeIncluded: 'yes',
      mediumIncluded: 'yes'
    },
    {
      id: 'daily_targets',
      labelEn: 'Daily Target, Macros & 7-Day Rhythm',
      labelFr: 'Objectif, macros & rythme 7 j',
      freeEn: 'Included',
      freeFr: 'Inclus',
      mediumEn: 'Included',
      mediumFr: 'Inclus',
      proEn: 'Included',
      proFr: 'Inclus',
      freeIncluded: 'yes',
      mediumIncluded: 'yes'
    },
    {
      id: 'offline_export',
      labelEn: 'Offline Queue, CSV & JSON Export',
      labelFr: 'File hors ligne & export CSV/JSON',
      freeEn: 'Included',
      freeFr: 'Inclus',
      mediumEn: 'Included',
      mediumFr: 'Inclus',
      proEn: 'Included',
      proFr: 'Inclus',
      freeIncluded: 'yes',
      mediumIncluded: 'yes'
    },
    {
      id: 'pro_camera',
      labelEn: 'Label OCR, Menu, Visual Q&A & Burst',
      labelFr: 'OCR, menu, Q&R visuelle & rafale',
      freeEn: 'Trial',
      freeFr: 'Essai',
      mediumEn: 'OCR/Menu/Q&A',
      mediumFr: 'OCR/Menu/Q&R',
      proEn: '+ Burst/EV',
      proFr: '+ Rafale/EV',
      freeIncluded: 'no',
      mediumIncluded: 'limited'
    },
    {
      id: 'recaps',
      labelEn: 'Weekly (5 Slides) & 3D Monthly Recap',
      labelFr: 'Récap hebdo (5 cartes) & mensuel 3D',
      freeEn: 'Card 1',
      freeFr: 'Carte 1',
      mediumEn: 'Card 1',
      mediumFr: 'Carte 1',
      proEn: 'Full + Archive',
      proFr: 'Complet + Archives',
      freeIncluded: 'limited',
      mediumIncluded: 'limited'
    },
    {
      id: 'ai_coach',
      labelEn: 'AI Nutrition Coach (Fresh Phrasing)',
      labelFr: 'Coach nutrition IA (reformulation)',
      freeEn: 'PRO',
      freeFr: 'PRO',
      mediumEn: 'PRO',
      mediumFr: 'PRO',
      proEn: 'Included',
      proFr: 'Inclus',
      freeIncluded: 'no',
      mediumIncluded: 'no'
    },
    {
      id: 'trends_30d',
      labelEn: '30-Day Heatmap, Streak & Trends',
      labelFr: 'Calendrier 30 j, série & tendances',
      freeEn: '7–14 days',
      freeFr: '7–14 jours',
      mediumEn: '7–14 days',
      mediumFr: '7–14 jours',
      proEn: '30d + Split',
      proFr: '30 j + Écart',
      freeIncluded: 'limited',
      mediumIncluded: 'limited'
    },
    {
      id: 'drinks_timing',
      labelEn: 'Drinks, Timing, Top Macros & Swaps',
      labelFr: 'Boissons, horaires, macros & choix',
      freeEn: 'PRO',
      freeFr: 'PRO',
      mediumEn: 'PRO',
      mediumFr: 'PRO',
      proEn: 'Included',
      proFr: 'Inclus',
      freeIncluded: 'no',
      mediumIncluded: 'no'
    },
    {
      id: 'pace_weight',
      labelEn: 'Finished-Day Pace & Weight Trend',
      labelFr: 'Rythme jours finis & tendance poids',
      freeEn: 'PRO',
      freeFr: 'PRO',
      mediumEn: 'PRO',
      mediumFr: 'PRO',
      proEn: 'Included',
      proFr: 'Inclus',
      freeIncluded: 'no',
      mediumIncluded: 'no'
    }
  ];
}
