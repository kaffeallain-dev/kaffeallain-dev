import { format, subDays } from 'date-fns';
import { fr } from 'date-fns/locale';
import { ConsumptionRecord, FoodItemTemplate, MealCategory } from '../types';
import { NutritionKnowledgeRepository } from '../nutrition/knowledge/repository/NutritionKnowledgeRepository';

export type DayTimeWindow = 'morning' | 'midday' | 'evening';

export interface RepeatMealCandidate {
  id: string;
  name: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  servings: number;
  mealCategory: MealCategory;
  foodId?: string;
  servingSizeText?: string;
  lastLoggedAt: number;
  windowMatch: boolean;
}

export interface LocalPortionUnitOption {
  id: string;
  labelEn: string;
  labelFr: string;
  multiplier: number;
  grams: number;
  presetKey: 'small' | 'regular' | 'large' | 'custom';
}

export interface RollingRhythmDay {
  dateStr: string;
  shortLabel: string;
  loggedMealsCount: number;
  hasLoggedMeal: boolean;
  isToday: boolean;
}

export interface RollingLoggedDaysRhythm {
  days: RollingRhythmDay[];
  activeDaysCount: number;
  totalDays: number;
}

export interface DeterministicDishFact {
  dishId: string;
  dishName: string;
  factEn: string;
  factFr: string;
  category: 'preparation' | 'pairing';
}

export interface ArenaConsistencySummary {
  activeDaysLast7: number;
  totalLoggedDays: number;
  totalLoggedMeals: number;
}

/**
 * Classifies an hour (0..23) into a student meal time window.
 * - morning: 05:00 - 10:59
 * - midday: 11:00 - 15:59
 * - evening: 16:00 - 04:59
 */
export function getDayTimeWindow(hour: number): DayTimeWindow {
  const safeHour = ((Math.floor(hour) % 24) + 24) % 24;
  if (safeHour >= 5 && safeHour < 11) return 'morning';
  if (safeHour >= 11 && safeHour < 16) return 'midday';
  return 'evening';
}

export function getMealCategoryForWindow(window: DayTimeWindow): MealCategory {
  if (window === 'morning') return 'Breakfast';
  if (window === 'midday') return 'Lunch';
  return 'Dinner';
}

function recordMatchesWindow(record: ConsumptionRecord, window: DayTimeWindow): boolean {
  if (window === 'morning' && record.mealCategory === 'Breakfast') return true;
  if (window === 'midday' && record.mealCategory === 'Lunch') return true;
  if (window === 'evening' && (record.mealCategory === 'Dinner' || record.mealCategory === 'Snacks')) return true;

  if (typeof record.timestamp === 'number' && Number.isFinite(record.timestamp)) {
    const recHour = new Date(record.timestamp).getHours();
    return getDayTimeWindow(recHour) === window;
  }
  return false;
}

/**
 * Returns the active owner's 3-4 most recent distinct meals for the current time window
 * so repeat logging takes one tap. Strictly scoped to the provided owner's consumptions
 * (and verifies ownerId if present on records). Never fabricates history for empty logs.
 */
export function getTimeAwareRepeatMeals(
  allConsumptions: ConsumptionRecord[],
  options?: {
    ownerId?: string;
    now?: Date;
    limit?: number;
  }
): { window: DayTimeWindow; items: RepeatMealCandidate[] } {
  const now = options?.now ?? new Date();
  const limit = Math.max(1, Math.min(4, options?.limit ?? 4));
  const window = getDayTimeWindow(now.getHours());
  const expectedOwner = options?.ownerId?.trim();

  const validRecords = (allConsumptions || [])
    .filter((rec): rec is ConsumptionRecord => {
      if (!rec || typeof rec !== 'object') return false;
      if (typeof rec.name !== 'string' || rec.name.trim().length === 0) return false;
      if (typeof rec.calories !== 'number' || !Number.isFinite(rec.calories) || rec.calories < 0) return false;
      if (typeof rec.timestamp !== 'number' || !Number.isFinite(rec.timestamp)) return false;
      // Strict owner isolation check if record carries an explicit userId/ownerId field
      const recOwner = (rec as ConsumptionRecord & { userId?: string }).userId;
      if (expectedOwner && recOwner && recOwner !== expectedOwner) {
        return false;
      }
      return true;
    })
    .sort((a, b) => b.timestamp - a.timestamp);

  const windowMatches: RepeatMealCandidate[] = [];
  const otherRecent: RepeatMealCandidate[] = [];
  const seenKeys = new Set<string>();

  for (const rec of validRecords) {
    const dedupeKey = `${(rec.foodId || rec.name).toLowerCase().trim()}|${rec.servings || 1}`;
    if (seenKeys.has(dedupeKey)) continue;
    seenKeys.add(dedupeKey);

    const candidate: RepeatMealCandidate = {
      id: rec.id,
      name: rec.name.trim(),
      calories: Math.round(rec.calories),
      protein: Math.round((Number(rec.protein) || 0) * 10) / 10,
      carbs: Math.round((Number(rec.carbs) || 0) * 10) / 10,
      fat: Math.round((Number(rec.fat) || 0) * 10) / 10,
      servings: Number.isFinite(rec.servings) && rec.servings > 0 ? rec.servings : 1,
      mealCategory: getMealCategoryForWindow(window),
      foodId: rec.foodId,
      servingSizeText: rec.servingSizeText,
      lastLoggedAt: rec.timestamp,
      windowMatch: recordMatchesWindow(rec, window)
    };

    if (candidate.windowMatch) {
      windowMatches.push(candidate);
    } else {
      otherRecent.push(candidate);
    }
  }

  // Prefer strictly time-window matches first; only backfill up to 3 if user has logged history in other windows
  const items = [...windowMatches];
  if (items.length < 3) {
    for (const fallback of otherRecent) {
      if (items.length >= 3) break;
      items.push(fallback);
    }
  }

  return {
    window,
    items: items.slice(0, limit)
  };
}

/**
 * Derives Cameroonian local-unit portion pills from a food's documented catalogue gram basis.
 * NEVER fabricates gram weights when baseServingGrams is null/missing.
 */
export function getLocalPortionPresets(
  foodName: string,
  servingSizeText: string | undefined,
  baseServingGrams: number | null,
  category?: string
): LocalPortionUnitOption[] {
  if (baseServingGrams === null || !Number.isFinite(baseServingGrams) || baseServingGrams <= 0) {
    return [];
  }

  const text = `${foodName || ''} ${servingSizeText || ''} ${category || ''}`.toLowerCase();
  const roundGrams = (m: number) => Math.max(10, Math.round(baseServingGrams * m));

  // Drinks, pap, porridge, yoghurt -> cup-based local units
  if (
    /\b(cup|glass|drink|juice|folere|bissap|ginger|pap|bouillie|tea|coffee|milk|smoothie|bottle|soya milk|yogurt|yoghurt)\b/.test(
      text
    )
  ) {
    return [
      { id: 'half_cup', labelEn: 'Half cup', labelFr: 'Demi-tasse', multiplier: 0.5, grams: roundGrams(0.5), presetKey: 'small' },
      { id: 'one_cup', labelEn: '1 cup', labelFr: '1 tasse', multiplier: 1.0, grams: roundGrams(1.0), presetKey: 'regular' },
      { id: 'large_cup', labelEn: 'Large cup', labelFr: 'Grande tasse', multiplier: 1.5, grams: roundGrams(1.5), presetKey: 'large' }
    ];
  }

  // Wraps, fufu, bobolo, miondo, koki, baton -> wrap / stick / 500 FCFA units
  if (/\b(fufu|bobolo|miondo|koki|wrap|stick|baton|garri|gari|couscous|taro)\b/.test(text)) {
    return [
      { id: 'one_wrap', labelEn: '1 wrap', labelFr: '1 boule / bâton', multiplier: 1.0, grams: roundGrams(1.0), presetKey: 'regular' },
      { id: 'half_wrap', labelEn: 'Half wrap', labelFr: 'Demi-boule', multiplier: 0.5, grams: roundGrams(0.5), presetKey: 'small' },
      { id: 'fcfa_500', labelEn: '500 FCFA portion', labelFr: 'Portion 500 FCFA', multiplier: 1.25, grams: roundGrams(1.25), presetKey: 'custom' }
    ];
  }

  // Soups & stews (ndolé, eru, okok, egusi, groundnut soup, mbongo, tomato stew) -> ladle / plate / 500 FCFA
  if (/\b(soup|stew|ndol|eru|okok|egusi|mbongo|okra|gombo|sauce|achu|pepper soup|beans|haricot)\b/.test(text)) {
    return [
      { id: 'one_ladle', labelEn: '1 ladle', labelFr: '1 louche', multiplier: 0.5, grams: roundGrams(0.5), presetKey: 'small' },
      { id: 'half_plate', labelEn: 'Half plate', labelFr: 'Demi-assiette', multiplier: 0.75, grams: roundGrams(0.75), presetKey: 'custom' },
      { id: 'fcfa_500', labelEn: '500 FCFA portion', labelFr: 'Portion 500 FCFA', multiplier: 1.0, grams: roundGrams(1.0), presetKey: 'regular' },
      { id: 'full_plate', labelEn: 'Full plate', labelFr: 'Assiette pleine', multiplier: 1.5, grams: roundGrams(1.5), presetKey: 'large' }
    ];
  }

  // Default Cameroonian plate dishes (rice & stew, indomie, corn chaff, plantain, spaghetti, bread)
  return [
    { id: 'half_plate', labelEn: 'Half plate', labelFr: 'Demi-assiette', multiplier: 0.5, grams: roundGrams(0.5), presetKey: 'small' },
    { id: 'fcfa_500', labelEn: '500 FCFA portion', labelFr: 'Portion 500 FCFA', multiplier: 1.0, grams: roundGrams(1.0), presetKey: 'regular' },
    { id: 'one_ladle', labelEn: '1 ladle', labelFr: '1 louche', multiplier: 0.65, grams: roundGrams(0.65), presetKey: 'custom' },
    { id: 'full_plate', labelEn: 'Full plate', labelFr: 'Assiette pleine', multiplier: 1.5, grams: roundGrams(1.5), presetKey: 'large' }
  ];
}

export interface ContainerPortionOption {
  id: string;
  labelEn: string;
  labelFr: string;
  /** Scaling multiplier relative to 1 documented catalogue serving. */
  multiplier: number;
  /** Target basis value (grams for gram-based foods, ml for liquid containers, or 100*multiplier for count-based units). */
  targetValue: number;
  /** Reference basis value for 1 catalogue serving (grams, ml, or 100 for unit-based items). */
  referenceBasis: number;
  unitKind: 'grams' | 'ml' | 'unit';
  presetKey: 'small' | 'regular' | 'large' | 'custom';
}

/**
 * Returns 1-tap local container/serving pills for drinks, beers, cooking add-ons, and dishes.
 * Uses ml containers for drinks (330ml can, 500ml bottle, 650ml bottle, 1 glass 250ml)
 * and standard local unit pills for add-ons/dishes — NEVER fabricates gram weights for drinks.
 */
export function getContainerPortionPresets(
  foodName: string,
  servingSizeText: string | undefined,
  baseServingGrams: number | null,
  baseServingMl: number | null,
  category?: string
): ContainerPortionOption[] {
  const text = `${foodName || ''} ${servingSizeText || ''} ${category || ''}`.toLowerCase();

  // 1. Drinks & alcoholic beverages with documented ml basis (no fabricated grams)
  if (baseServingMl !== null && Number.isFinite(baseServingMl) && baseServingMl > 0) {
    const isBeer = /\b(beer|biere|guinness|33 export|castel|mutzig|beaufort|kadji|isenbeck|booster|smirnoff|palm wine|matango|wine|vin|alcohol)\b/.test(text);
    const isHotOrCup = /\b(tea|coffee|nescafe|milo|ovaltine|hot chocolate|pap|bouillie|folere|hibiscus|ginger|gnamakoudji|kossam)\b/.test(text);

    if (isBeer) {
      const candidates = [
        { id: 'glass_250', labelEn: '1 Glass (250ml)', labelFr: '1 Verre (250ml)', ml: 250, presetKey: 'small' as const },
        { id: 'bottle_330', labelEn: '330ml Bottle', labelFr: 'Bouteille 330ml', ml: 330, presetKey: 'regular' as const },
        { id: 'bottle_650', labelEn: '650ml Big Bottle', labelFr: 'Grande Bouteille 650ml', ml: 650, presetKey: 'large' as const }
      ];
      return candidates.map(c => ({
        id: c.id,
        labelEn: c.labelEn,
        labelFr: c.labelFr,
        multiplier: Math.round((c.ml / baseServingMl) * 100) / 100,
        targetValue: c.ml,
        referenceBasis: baseServingMl,
        unitKind: 'ml',
        presetKey: c.presetKey
      }));
    }

    if (isHotOrCup) {
      return [
        { id: 'half_cup', labelEn: 'Half Cup', labelFr: 'Demi-tasse', multiplier: 0.5, targetValue: Math.round(baseServingMl * 0.5), referenceBasis: baseServingMl, unitKind: 'ml', presetKey: 'small' },
        { id: 'one_cup', labelEn: `1 Cup (${baseServingMl}ml)`, labelFr: `1 Tasse (${baseServingMl}ml)`, multiplier: 1.0, targetValue: baseServingMl, referenceBasis: baseServingMl, unitKind: 'ml', presetKey: 'regular' },
        { id: 'bottle_500', labelEn: '500ml Bottle', labelFr: 'Bouteille 500ml', multiplier: Math.round((500 / baseServingMl) * 100) / 100, targetValue: 500, referenceBasis: baseServingMl, unitKind: 'ml', presetKey: 'large' }
      ];
    }

    return [
      { id: 'glass_250', labelEn: '1 Glass (250ml)', labelFr: '1 Verre (250ml)', multiplier: Math.round((250 / baseServingMl) * 100) / 100, targetValue: 250, referenceBasis: baseServingMl, unitKind: 'ml', presetKey: 'small' },
      { id: 'can_330', labelEn: '330ml Can', labelFr: 'Canette 330ml', multiplier: Math.round((330 / baseServingMl) * 100) / 100, targetValue: 330, referenceBasis: baseServingMl, unitKind: 'ml', presetKey: 'regular' },
      { id: 'bottle_500', labelEn: '500ml Bottle', labelFr: 'Bouteille 500ml', multiplier: Math.round((500 / baseServingMl) * 100) / 100, targetValue: 500, referenceBasis: baseServingMl, unitKind: 'ml', presetKey: 'large' },
      { id: 'bottle_650', labelEn: '650ml Bottle', labelFr: 'Bouteille 650ml', multiplier: Math.round((650 / baseServingMl) * 100) / 100, targetValue: 650, referenceBasis: baseServingMl, unitKind: 'ml', presetKey: 'custom' }
    ];
  }

  // 2. Cooking oils, mayonnaise, butter, sugar, pepper sauce (tbsp / tsp / ladle pills)
  if (/\b(palm oil|vegetable oil|groundnut oil|mayonnaise|mayo|margarine|butter|piment|pepper sauce|sugar|sucre|cube)\b/.test(text)) {
    const basis = baseServingGrams && baseServingGrams > 0 ? baseServingGrams : 100;
    const kind: 'grams' | 'unit' = baseServingGrams && baseServingGrams > 0 ? 'grams' : 'unit';
    const isSugar = /\b(sugar|sucre|cube)\b/.test(text);
    if (isSugar) {
      return [
        { id: 'one_tsp', labelEn: '1 Tsp / Cube', labelFr: '1 c. à café / Sucre', multiplier: 1.0, targetValue: basis, referenceBasis: basis, unitKind: kind, presetKey: 'regular' },
        { id: 'two_tsp', labelEn: '2 Tsp / Cubes', labelFr: '2 c. à café / Sucres', multiplier: 2.0, targetValue: Math.round(basis * 2), referenceBasis: basis, unitKind: kind, presetKey: 'large' }
      ];
    }
    return [
      { id: 'one_tbsp', labelEn: '1 Tbsp', labelFr: '1 c. à soupe', multiplier: 1.0, targetValue: basis, referenceBasis: basis, unitKind: kind, presetKey: 'regular' },
      { id: 'two_tbsp', labelEn: '2 Tbsp', labelFr: '2 c. à soupe', multiplier: 2.0, targetValue: Math.round(basis * 2), referenceBasis: basis, unitKind: kind, presetKey: 'large' },
      { id: 'one_ladle', labelEn: '1 Small Ladle', labelFr: '1 Petite louche', multiplier: 3.0, targetValue: Math.round(basis * 3), referenceBasis: basis, unitKind: kind, presetKey: 'custom' }
    ];
  }

  // 3. Gram-based Cameroonian dishes -> delegate to getLocalPortionPresets
  if (baseServingGrams !== null && Number.isFinite(baseServingGrams) && baseServingGrams > 0) {
    return getLocalPortionPresets(foodName, servingSizeText, baseServingGrams, category).map(opt => ({
      id: opt.id,
      labelEn: opt.labelEn,
      labelFr: opt.labelFr,
      multiplier: opt.multiplier,
      targetValue: opt.grams,
      referenceBasis: baseServingGrams,
      unitKind: 'grams',
      presetKey: opt.presetKey
    }));
  }

  // 4. Unit-based items without grams or ml (e.g. "1 egg", "1 sachet", "1 standard serving")
  const servingLabel = (servingSizeText || '1 Serving').trim();
  return [
    { id: 'half_unit', labelEn: `½ × ${servingLabel}`, labelFr: `½ × ${servingLabel}`, multiplier: 0.5, targetValue: 50, referenceBasis: 100, unitKind: 'unit', presetKey: 'small' },
    { id: 'one_unit', labelEn: servingLabel, labelFr: servingLabel, multiplier: 1.0, targetValue: 100, referenceBasis: 100, unitKind: 'unit', presetKey: 'regular' },
    { id: 'double_unit', labelEn: `2 × ${servingLabel}`, labelFr: `2 × ${servingLabel}`, multiplier: 2.0, targetValue: 200, referenceBasis: 100, unitKind: 'unit', presetKey: 'large' }
  ];
}

/**
 * Builds a non-punitive 7-day rolling "Logged Days" rhythm.
 * Filled dot = at least 1 meal logged.
 * Neutral dashed dot = "Not logged" (never red, never 0 kcal, never treated as failed or complete).
 */
export function buildRollingLoggedDaysRhythm(
  allConsumptions: ConsumptionRecord[],
  options?: {
    referenceDate?: Date;
    lang?: 'en' | 'fr';
  }
): RollingLoggedDaysRhythm {
  const ref = options?.referenceDate ?? new Date();
  const lang = options?.lang ?? 'en';
  const locale = lang === 'fr' ? fr : undefined;
  const todayStr = format(ref, 'yyyy-MM-dd');

  const countsByDate = new Map<string, number>();
  for (const rec of allConsumptions || []) {
    if (!rec || typeof rec.timestamp !== 'number' || !Number.isFinite(rec.timestamp)) continue;
    const key = format(new Date(rec.timestamp), 'yyyy-MM-dd');
    countsByDate.set(key, (countsByDate.get(key) || 0) + 1);
  }

  const days: RollingRhythmDay[] = [];
  for (let offset = 6; offset >= 0; offset--) {
    const dayDate = subDays(ref, offset);
    const dateStr = format(dayDate, 'yyyy-MM-dd');
    const rawShort = format(dayDate, 'EEEEE', { locale });
    const count = countsByDate.get(dateStr) || 0;
    days.push({
      dateStr,
      shortLabel: rawShort.toUpperCase(),
      loggedMealsCount: count,
      hasLoggedMeal: count > 0,
      isToday: dateStr === todayStr
    });
  }

  return {
    days,
    activeDaysCount: days.filter(d => d.hasLoggedMeal).length,
    totalDays: 7
  };
}

const LOCALIZED_DISH_FACTS: Record<string, { factEn: string; factFr: string; category: 'preparation' | 'pairing' }> = {
  ndole: {
    factEn: 'Ndolé note: Bitterleaf and peanuts deliver fiber and protein; scooping less surface oil and pairing with boiled unripe plantain keeps portions balanced.',
    factFr: 'Repère Ndolé : Les feuilles amères et arachides apportent fibres et protéines ; limiter l’huile en surface et associer au plantain bouilli équilibre l’assiette.',
    category: 'preparation'
  },
  eru: {
    factEn: 'Eru note: Okazi and waterleaf are rich in dietary fiber; using less red palm oil and pairing with a moderate wrap of water fufu or garri keeps it lighter.',
    factFr: 'Repère Eru : L’okazi et le waterleaf sont riches en fibres ; réduire l’huile de palme rouge et choisir une boule modérée de water fufu ou garri allège le repas.',
    category: 'preparation'
  },
  puffPuff: {
    factEn: 'Puff Puff note: Deep-fried dough absorbs cooking oil quickly; pairing with beans (haricot) or swapping occasionally for roasted plantain adds fiber and protein.',
    factFr: 'Repère Beignets (Puff Puff) : La pâte frite absorbe vite l’huile ; associer aux haricots ou alterner parfois avec du plantain braisé ajoute fibres et protéines.',
    category: 'pairing'
  }
};

/**
 * Deterministic 1-line dish fact pulled strictly from the local NutritionKnowledgeRepository.
 * Zero AI coaching, zero cloud calls, zero tokens. Returns null when the dish has no deep profile.
 */
export function getDeterministicDishFact(foodNameOrId?: string | null): DeterministicDishFact | null {
  const raw = (foodNameOrId || '').trim();
  if (!raw) return null;

  // Try direct repository lookup first
  let knowledge = NutritionKnowledgeRepository.searchFood(raw);

  // Also check compound meal names containing a deep-profile dish (e.g. "Ndolé & Boiled Plantain", "Eru and Water Fufu", "Puff Puff and Beans")
  if (!knowledge) {
    const normalized = raw
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
    if (normalized.includes('ndole') || normalized.includes('bitterleaf')) {
      knowledge = NutritionKnowledgeRepository.getFood('ndole');
    } else if (normalized.includes('eru') || normalized.includes('okazi')) {
      knowledge = NutritionKnowledgeRepository.getFood('eru');
    } else if (normalized.includes('puff') || normalized.includes('beignet') || normalized.includes('makate')) {
      knowledge = NutritionKnowledgeRepository.getFood('puffPuff');
    }
  }

  if (!knowledge) return null;

  const localized = LOCALIZED_DISH_FACTS[knowledge.id];
  if (localized) {
    return {
      dishId: knowledge.id,
      dishName: knowledge.name,
      factEn: localized.factEn,
      factFr: localized.factFr,
      category: localized.category
    };
  }

  // Generic deterministic fallback from structured knowledge fields for future deep profiles
  const prepTip = knowledge.foodIntelligence?.healthierPreparation?.[0];
  const pairing = knowledge.foodRelationships?.suggestedPairings?.[0];
  const fallbackEn = prepTip
    ? `${knowledge.name} note: ${prepTip}${pairing ? `; pairs well with ${pairing.toLowerCase()}.` : '.'}`
    : pairing
    ? `${knowledge.name} note: Traditional pairing suggestion — ${pairing}.`
    : null;

  if (!fallbackEn) return null;

  return {
    dishId: knowledge.id,
    dishName: knowledge.name,
    factEn: fallbackEn,
    factFr: fallbackEn,
    category: prepTip ? 'preparation' : 'pairing'
  };
}

/**
 * Consistency-based summary for Mboa Arena: strictly anchored to showing up to log meals
 * across distinct calendar days — never tied to calorie deficits or full-day completeness.
 */
export function getArenaConsistencySummary(
  allConsumptions: ConsumptionRecord[],
  referenceDate: Date = new Date()
): ArenaConsistencySummary {
  const rhythm = buildRollingLoggedDaysRhythm(allConsumptions, { referenceDate });
  const distinctDays = new Set<string>();
  let totalLoggedMeals = 0;

  for (const rec of allConsumptions || []) {
    if (!rec || typeof rec.timestamp !== 'number' || !Number.isFinite(rec.timestamp)) continue;
    distinctDays.add(format(new Date(rec.timestamp), 'yyyy-MM-dd'));
    totalLoggedMeals += 1;
  }

  return {
    activeDaysLast7: rhythm.activeDaysCount,
    totalLoggedDays: distinctDays.size,
    totalLoggedMeals
  };
}
