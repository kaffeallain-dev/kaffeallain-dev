import type { FoodItemTemplate } from '../types';

export interface SanitizedCoachRequestPayload {
  lang: 'en' | 'fr';
  goal: string | null;
  timeWindow: 'today' | '7d' | '14d' | '30d';
  loggedMealsCount: number;
  loggedDaysCount: number;
  unloggedDaysCount: number;
  sweetenedDrinksCount: number;
  friedMealsCount: number;
  vegetableMealsCount: number;
  proteinRichMealsCount: number;
  frequentDishes: string[];
  deterministicSummary: {
    signalType: string;
    whatINoticed: string;
    whyItMatters: string;
    oneThingToTry: string;
  };
  allowedFoods: Array<{ id: string; name: string; calories: number; serving: string }>;
}

export interface ValidatedAiCoachResponse {
  whatINoticed: string;
  whyItMatters: string;
  oneThingToTry: string;
  recommendedFoodId?: string;
}

const UNSAFE_OR_DIAGNOSTIC_PATTERNS = [
  /\bdiagnos/i,
  /\bprescrib/i,
  /\bstarve\b/i,
  /\bfast for \d+ days/i,
  /\bskip (all )?meals\b/i,
  /\b500 kcal\b/i,
  /\b800 kcal\b/i,
  /\byou have (diabetes|anemia|deficiency|eating disorder|hypertension)\b/i,
  /\bvous souffrez de\b/i,
  /\bjeûner plusieurs jours\b/i
];

function cleanShortString(input: unknown, maxLen: number): string {
  if (typeof input !== 'string') return '';
  return input.replace(/[\r\n\t]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, maxLen);
}

function clampNonNegativeInt(input: unknown, max: number): number {
  const num = Number(input);
  if (!Number.isFinite(num) || num < 0) return 0;
  return Math.min(max, Math.round(num));
}

/**
 * Strips any unknown/PII fields and constrains allowed foods strictly to the official MboaFit catalogue.
 */
export function sanitizeCoachRequestPayload(
  rawBody: unknown,
  catalogue: FoodItemTemplate[]
): { ok: true; payload: SanitizedCoachRequestPayload } | { ok: false; error: string } {
  if (!rawBody || typeof rawBody !== 'object' || Array.isArray(rawBody)) {
    return { ok: false, error: 'Invalid coaching request body.' };
  }
  const body = rawBody as Record<string, unknown>;
  const lang: 'en' | 'fr' = body.lang === 'fr' ? 'fr' : 'en';
  const rawWindow = body.timeWindow;
  const timeWindow: 'today' | '7d' | '14d' | '30d' =
    rawWindow === 'today' || rawWindow === '14d' || rawWindow === '30d' ? rawWindow : '7d';

  const allowedGoals = new Set([
    'Lose Weight',
    'Maintain Weight',
    'Gain Weight',
    'Build Muscle',
    'Eat Healthier',
    'Explore'
  ]);
  const goal =
    typeof body.goal === 'string' && allowedGoals.has(body.goal) ? body.goal : null;

  const frequentDishes = Array.isArray(body.frequentDishes)
    ? body.frequentDishes
        .filter((d): d is string => typeof d === 'string')
        .map(d => cleanShortString(d, 48))
        .filter(Boolean)
        .slice(0, 5)
    : [];

  const rawDet =
    body.deterministicSummary && typeof body.deterministicSummary === 'object'
      ? (body.deterministicSummary as Record<string, unknown>)
      : null;
  if (!rawDet) {
    return { ok: false, error: 'Missing deterministic summary context.' };
  }

  const deterministicSummary = {
    signalType: cleanShortString(rawDet.signalType, 32) || 'gentle_start',
    whatINoticed: cleanShortString(rawDet.whatINoticed, 220),
    whyItMatters: cleanShortString(rawDet.whyItMatters, 220),
    oneThingToTry: cleanShortString(rawDet.oneThingToTry, 220)
  };
  if (!deterministicSummary.whatINoticed || !deterministicSummary.oneThingToTry) {
    return { ok: false, error: 'Incomplete deterministic summary context.' };
  }

  const catalogById = new Map(catalogue.map(f => [f.id, f]));
  const rawAllowedIds = Array.isArray(body.allowedFoodIds)
    ? body.allowedFoodIds.filter((id): id is string => typeof id === 'string').slice(0, 8)
    : [];

  const allowedFoods = rawAllowedIds
    .map(id => catalogById.get(id))
    .filter((f): f is FoodItemTemplate => Boolean(f))
    .map(f => ({
      id: f.id,
      name: f.name,
      calories: Math.round(f.calories),
      serving: f.servingSizeText
    }));

  return {
    ok: true,
    payload: {
      lang,
      goal,
      timeWindow,
      loggedMealsCount: clampNonNegativeInt(body.loggedMealsCount, 500),
      loggedDaysCount: clampNonNegativeInt(body.loggedDaysCount, 30),
      unloggedDaysCount: clampNonNegativeInt(body.unloggedDaysCount, 30),
      sweetenedDrinksCount: clampNonNegativeInt(body.sweetenedDrinksCount, 200),
      friedMealsCount: clampNonNegativeInt(body.friedMealsCount, 200),
      vegetableMealsCount: clampNonNegativeInt(body.vegetableMealsCount, 200),
      proteinRichMealsCount: clampNonNegativeInt(body.proteinRichMealsCount, 200),
      frequentDishes,
      deterministicSummary,
      allowedFoods
    }
  };
}

/**
 * Validates structured AI output before accepting it on server or client.
 * Rejects malformed objects, empty strings, unsafe/diagnostic phrasing, or unapproved food IDs.
 */
export function validateAiCoachOutput(
  raw: unknown,
  allowedFoodIds: Set<string>
): { ok: true; value: ValidatedAiCoachResponse } | { ok: false; reason: string } {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, reason: 'NON_OBJECT' };
  }
  const obj = raw as Record<string, unknown>;
  const whatINoticed = cleanShortString(obj.whatINoticed, 220);
  const whyItMatters = cleanShortString(obj.whyItMatters, 220);
  const oneThingToTry = cleanShortString(obj.oneThingToTry, 240);

  if (whatINoticed.length < 12 || whyItMatters.length < 12 || oneThingToTry.length < 12) {
    return { ok: false, reason: 'MISSING_OR_SHORT_FIELDS' };
  }

  const combined = `${whatINoticed} ${whyItMatters} ${oneThingToTry}`;
  if (UNSAFE_OR_DIAGNOSTIC_PATTERNS.some(rx => rx.test(combined))) {
    return { ok: false, reason: 'UNSAFE_CONTENT' };
  }

  let recommendedFoodId: string | undefined;
  if (typeof obj.recommendedFoodId === 'string' && obj.recommendedFoodId.trim().length > 0) {
    const candidate = obj.recommendedFoodId.trim();
    if (allowedFoodIds.size > 0 && !allowedFoodIds.has(candidate)) {
      return { ok: false, reason: 'UNAPPROVED_FOOD_ID' };
    }
    recommendedFoodId = candidate;
  }

  return {
    ok: true,
    value: {
      whatINoticed,
      whyItMatters,
      oneThingToTry,
      ...(recommendedFoodId ? { recommendedFoodId } : {})
    }
  };
}

export class BoundedTtlCache<T> {
  private readonly store = new Map<string, { value: T; expiresAt: number }>();

  constructor(private readonly ttlMs: number, private readonly maxEntries: number) {}

  get(key: string, now = Date.now()): T | null {
    const entry = this.store.get(key);
    if (!entry) return null;
    if (entry.expiresAt <= now) {
      this.store.delete(key);
      return null;
    }
    return entry.value;
  }

  set(key: string, value: T, now = Date.now()): void {
    if (this.store.size >= this.maxEntries) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey) this.store.delete(oldestKey);
    }
    this.store.set(key, { value, expiresAt: now + this.ttlMs });
  }
}
