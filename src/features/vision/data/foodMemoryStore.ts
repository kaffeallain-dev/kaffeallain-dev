import { normalizeOwnerKey } from '../../nutrition/nutritionIntelligenceEngine';

export interface FoodMemoryRecord {
  catalogueFoodId: string;
  foodName: string;
  detectedLabels: string[];
  usualGrams: number;
  usualUnitLabel: string;
  usualPresetKey?: string;
  usualServings: number;
  confirmCount: number;
  lastUsedAt: number;
  pairings: Record<string, number>;
}

export interface FoodMemoryStoreState {
  version: 1;
  ownerId: string;
  records: Record<string, FoodMemoryRecord>;
  labelToFoodId: Record<string, string>;
}

export interface ConfirmedScanItemMemoryInput {
  detectedLabel?: string;
  catalogueFoodId?: string;
  foodName: string;
  grams?: number;
  unitLabel?: string;
  presetKey?: string;
  servings?: number;
}

export interface UsualPortionSuggestion {
  catalogueFoodId: string;
  foodName: string;
  usualGrams: number;
  usualUnitLabel: string;
  usualPresetKey?: string;
  usualServings: number;
  confirmCount: number;
  sourceNoteEn: string;
  sourceNoteFr: string;
}

const FOOD_MEMORY_STORAGE_PREFIX = 'mboafit_food_memory_';
const MAX_RECORDS_PER_OWNER = 80;

function getStorageKey(ownerId?: string | null): string {
  return `${FOOD_MEMORY_STORAGE_PREFIX}${normalizeOwnerKey(ownerId)}`;
}

function normalizeLabel(label: string): string {
  return label
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function createEmptyState(ownerId: string): FoodMemoryStoreState {
  return {
    version: 1,
    ownerId,
    records: {},
    labelToFoodId: {}
  };
}

export function loadFoodMemoryState(ownerId?: string | null): FoodMemoryStoreState {
  const owner = normalizeOwnerKey(ownerId);
  const key = getStorageKey(owner);
  try {
    if (typeof localStorage === 'undefined') return createEmptyState(owner);
    const raw = localStorage.getItem(key);
    if (!raw) return createEmptyState(owner);
    const parsed = JSON.parse(raw);
    if (
      !parsed ||
      typeof parsed !== 'object' ||
      parsed.ownerId !== owner ||
      !parsed.records ||
      typeof parsed.records !== 'object'
    ) {
      return createEmptyState(owner);
    }
    return {
      version: 1,
      ownerId: owner,
      records: parsed.records,
      labelToFoodId: parsed.labelToFoodId && typeof parsed.labelToFoodId === 'object' ? parsed.labelToFoodId : {}
    };
  } catch {
    return createEmptyState(owner);
  }
}

function saveFoodMemoryState(state: FoodMemoryStoreState): boolean {
  const key = getStorageKey(state.ownerId);
  try {
    if (typeof localStorage === 'undefined') return false;
    // Prune oldest records if exceeding limit and clean orphaned label mappings
    const entries = Object.entries(state.records);
    if (entries.length > MAX_RECORDS_PER_OWNER) {
      entries.sort((a, b) => (b[1].lastUsedAt || 0) - (a[1].lastUsedAt || 0));
      state.records = Object.fromEntries(entries.slice(0, MAX_RECORDS_PER_OWNER));
      const keptKeys = new Set(Object.keys(state.records));
      for (const [labelKey, foodId] of Object.entries(state.labelToFoodId)) {
        if (!keptKeys.has(foodId)) {
          delete state.labelToFoodId[labelKey];
        }
      }
    }
    localStorage.setItem(key, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

/**
 * Records confirmed meal items for a specific owner.
 * - Strictly stores metadata only (ZERO raw photos or image data URLs).
 * - Never auto-applies across different accounts or Guest vs UID.
 */
export function recordConfirmedScanMeal(
  ownerId: string | null | undefined,
  items: ConfirmedScanItemMemoryInput[],
  now = Date.now()
): FoodMemoryStoreState {
  const owner = normalizeOwnerKey(ownerId);
  const state = loadFoodMemoryState(owner);

  const validItems = (items || []).filter(
    it =>
      it &&
      typeof it.foodName === 'string' &&
      it.foodName.trim().length > 0 &&
      typeof (it.catalogueFoodId || it.foodName) === 'string'
  );
  if (validItems.length === 0) return state;

  const itemKeys = validItems.map(it => it.catalogueFoodId || normalizeLabel(it.foodName));

  for (let i = 0; i < validItems.length; i++) {
    const it = validItems[i];
    const foodKey = itemKeys[i];
    const prev = state.records[foodKey];
    const safeGrams =
      typeof it.grams === 'number' && Number.isFinite(it.grams) && it.grams > 0
        ? Math.round(it.grams)
        : prev?.usualGrams || 0;
    const safeServings =
      typeof it.servings === 'number' && Number.isFinite(it.servings) && it.servings > 0
        ? Math.round(it.servings * 100) / 100
        : prev?.usualServings || 1;
    const unitLabel = (it.unitLabel || '').trim() || prev?.usualUnitLabel || '1 serving';

    const detectedLabels = new Set<string>(prev?.detectedLabels || []);
    if (it.detectedLabel && it.detectedLabel.trim()) {
      const norm = normalizeLabel(it.detectedLabel);
      detectedLabels.add(norm);
      state.labelToFoodId[norm] = foodKey;
    }

    const pairings: Record<string, number> = { ...(prev?.pairings || {}) };
    for (let j = 0; j < validItems.length; j++) {
      if (i === j) continue;
      const otherName = validItems[j].foodName.trim();
      if (otherName) {
        pairings[otherName] = (pairings[otherName] || 0) + 1;
      }
    }

    // Smoothly track user's typical grams when confirmed multiple times (weighted toward latest confirmation)
    const nextGrams =
      prev && prev.usualGrams > 0 && safeGrams > 0
        ? Math.round(prev.usualGrams * 0.4 + safeGrams * 0.6)
        : safeGrams;

    state.records[foodKey] = {
      catalogueFoodId: foodKey,
      foodName: it.foodName.trim(),
      detectedLabels: Array.from(detectedLabels).slice(-6),
      usualGrams: nextGrams,
      usualUnitLabel: unitLabel,
      usualPresetKey: it.presetKey || prev?.usualPresetKey,
      usualServings: safeServings,
      confirmCount: (prev?.confirmCount || 0) + 1,
      lastUsedAt: now,
      pairings
    };
  }

  saveFoodMemoryState(state);
  return state;
}

/**
 * Looks up a user's learned usual portion for a catalogue food or previously corrected detected label.
 * Always returns explicit provenance text ("From your past confirmed logs — not measured from this photo").
 */
export function getUsualPortionSuggestion(
  ownerId: string | null | undefined,
  params: { catalogueFoodId?: string; foodName?: string; detectedLabel?: string }
): UsualPortionSuggestion | null {
  const state = loadFoodMemoryState(ownerId);
  let record: FoodMemoryRecord | undefined;

  if (params.catalogueFoodId && state.records[params.catalogueFoodId]) {
    record = state.records[params.catalogueFoodId];
  }
  if (!record && params.detectedLabel) {
    const mappedId = state.labelToFoodId[normalizeLabel(params.detectedLabel)];
    if (mappedId && state.records[mappedId]) {
      record = state.records[mappedId];
    }
  }
  if (!record && params.foodName) {
    const norm = normalizeLabel(params.foodName);
    record = Object.values(state.records).find(r => normalizeLabel(r.foodName) === norm);
  }

  if (!record || record.confirmCount < 1) return null;
  if (record.usualGrams <= 0 && (!record.usualUnitLabel || record.usualServings <= 0)) return null;

  return {
    catalogueFoodId: record.catalogueFoodId,
    foodName: record.foodName,
    usualGrams: record.usualGrams,
    usualUnitLabel: record.usualUnitLabel,
    usualPresetKey: record.usualPresetKey,
    usualServings: record.usualServings,
    confirmCount: record.confirmCount,
    sourceNoteEn: `Based on ${record.confirmCount} past confirmed ${record.confirmCount === 1 ? 'log' : 'logs'} (not measured from this photo).`,
    sourceNoteFr: `Basé sur ${record.confirmCount} saisie${record.confirmCount > 1 ? 's' : ''} confirmée${record.confirmCount > 1 ? 's' : ''} (non mesuré sur cette photo).`
  };
}

export function getRecurringPairings(
  ownerId: string | null | undefined,
  catalogueFoodId: string
): string[] {
  const state = loadFoodMemoryState(ownerId);
  const record = state.records[catalogueFoodId];
  if (!record || !record.pairings) return [];
  return Object.entries(record.pairings)
    .filter(([, count]) => count >= 2)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([name]) => name);
}

export function getFoodMemoryCount(ownerId?: string | null): number {
  const state = loadFoodMemoryState(ownerId);
  return Object.keys(state.records).length;
}

export function clearFoodMemory(ownerId?: string | null): void {
  const key = getStorageKey(ownerId);
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(key);
    }
  } catch {
    // Ignore storage errors
  }
}
