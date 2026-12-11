import type { FoodItemTemplate, ConsumptionRecord, AppLanguage } from '../types';
import { FoodAliasRegistry } from '../features/vision/domain/matching/FoodAliasRegistry';
import { foods as knowledgeFoods } from '../nutrition/knowledge/foods';
import { parseServingGrams } from './nutritionScaling';
import { translations } from './i18n';

export interface CustomFoodDraft {
  name: string;
  calories: string;
  protein: string;
  carbs: string;
  fat: string;
  servingSizeText: string;
}

/** Validate the entire form before any local or cloud write. */
export function parseCustomFoodDraft(draft: CustomFoodDraft) {
  const name = draft.name.trim();
  const servingSizeText = draft.servingSizeText.trim();
  if (!name || name.length > 200 || !servingSizeText || servingSizeText.length > 100) return null;
  if (!draft.calories.trim()) return null;
  const calories = Number(draft.calories);
  const protein = draft.protein.trim() ? Number(draft.protein) : 0;
  const carbs = draft.carbs.trim() ? Number(draft.carbs) : 0;
  const fat = draft.fat.trim() ? Number(draft.fat) : 0;
  if (!Number.isFinite(calories) || calories <= 0) return null;
  if (![protein, carbs, fat].every(value => Number.isFinite(value) && value >= 0)) return null;
  return { name, calories, protein, carbs, fat, servingSizeText };
}

/** A user-entered name or macros alone are not evidence for a health verdict. */
export function hasCatalogueGuidance(
  food: FoodItemTemplate,
  catalogue: readonly FoodItemTemplate[],
): boolean {
  if ((food as FoodItemTemplate & { isCustom?: boolean }).isCustom) return false;
  return catalogue.some(known => known.id === food.id && known.name === food.name &&
    known.servingSizeText === food.servingSizeText &&
    ['calories', 'protein', 'carbs', 'fat'].every(key =>
      known[key as keyof FoodItemTemplate] === food[key as keyof FoodItemTemplate]));
}

/**
 * Normalizes food search text for case-insensitive, accent/diacritic-insensitive,
 * and spacing/punctuation-tolerant matching.
 */
export function normalizeFoodSearchText(text: string | null | undefined): string {
  if (typeof text !== 'string') return '';
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/œ/gi, 'oe')
    .replace(/æ/gi, 'ae')
    .toLowerCase()
    .replace(/[-_&+/(),.;:'"!?]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const REGISTRY_ALIASES = FoodAliasRegistry.getAllAliases();

/**
 * Returns all already-documented aliases, local names, and search keywords for a food item
 * from the existing food database, composite meal definitions, FoodAliasRegistry, and
 * NutritionKnowledgeRepository without inventing new translations or nutrition claims.
 */
export function getDocumentedAliasesForFood(food: FoodItemTemplate): string[] {
  if (!food || typeof food !== 'object') return [];
  const collected: string[] = [];

  if (Array.isArray(food.aliases)) {
    for (const alias of food.aliases) {
      if (typeof alias === 'string' && alias.trim()) {
        collected.push(alias.trim());
      }
    }
  }

  const maybeComposite = food as FoodItemTemplate & { components?: string[] };
  if (Array.isArray(maybeComposite.components)) {
    for (const comp of maybeComposite.components) {
      if (typeof comp === 'string' && comp.trim()) {
        collected.push(comp.trim());
      }
    }
  }

  if (food.id) {
    for (const entry of REGISTRY_ALIASES) {
      if (entry.canonicalFoodId === food.id && entry.alias) {
        collected.push(entry.alias);
      }
    }
  }

  const normFoodName = normalizeFoodSearchText(food.name);
  for (const kf of knowledgeFoods) {
    if (kf.id === food.id || normalizeFoodSearchText(kf.name) === normFoodName) {
      if (Array.isArray(kf.aliases)) {
        for (const a of kf.aliases) {
          if (typeof a === 'string' && a.trim()) collected.push(a.trim());
        }
      }
      if (Array.isArray(kf.searchKeywords)) {
        for (const kw of kf.searchKeywords) {
          if (typeof kw === 'string' && kw.trim()) collected.push(kw.trim());
        }
      }
    }
  }

  return Array.from(new Set(collected));
}

const SEARCH_STOP_WORDS = new Set([
  'and', 'with', 'et', 'avec', 'aux', 'au', 'de', 'du', 'des', 'la', 'le', 'les'
]);

/**
 * Searches available catalogue and custom foods using normalized text and
 * already-documented English/French/local aliases.
 */
export function searchCatalogueFoods(
  query: string,
  availableFoods: readonly FoodItemTemplate[],
  limit = 30
): FoodItemTemplate[] {
  const normQuery = normalizeFoodSearchText(query);
  if (!normQuery || !Array.isArray(availableFoods) || limit <= 0) return [];

  const rawTokens = normQuery.split(' ').filter(Boolean);
  const filteredTokens = rawTokens.filter(w => !SEARCH_STOP_WORDS.has(w) && w.length > 1);
  const contentTokens = filteredTokens.length > 0 ? filteredTokens : rawTokens;
  const tokenMatches = (haystack: string, tok: string): boolean => {
    if (haystack.includes(tok)) return true;
    if (tok.length > 3 && tok.endsWith('s')) {
      return haystack.includes(tok.slice(0, -1));
    }
    return false;
  };

  const scored: Array<{ food: FoodItemTemplate; score: number }> = [];

  for (const food of availableFoods) {
    if (!food || typeof food !== 'object' || typeof food.name !== 'string' || !food.name.trim()) {
      continue;
    }

    const normName = normalizeFoodSearchText(food.name);
    if (!normName) continue;

    const normAliases = getDocumentedAliasesForFood(food)
      .map(normalizeFoodSearchText)
      .filter(Boolean);

    let score = 0;
    if (normName === normQuery) {
      score = 100;
    } else if (normAliases.some(a => a === normQuery)) {
      score = 95;
    } else if (normName.startsWith(normQuery)) {
      score = 85;
    } else if (normAliases.some(a => a.startsWith(normQuery))) {
      score = 80;
    } else if (normName.includes(normQuery)) {
      score = 75;
    } else if (normAliases.some(a => a.includes(normQuery))) {
      score = 70;
    } else if (contentTokens.length >= 1) {
      const allStrings = [normName, ...normAliases];
      const matchesSingleString = allStrings.some(str =>
        contentTokens.every(tok => tokenMatches(str, tok))
      );
      if (matchesSingleString) {
        score = 65;
      } else if (contentTokens.length > 1) {
        const combined = allStrings.join(' ');
        if (contentTokens.every(tok => tokenMatches(combined, tok))) {
          score = 55;
        }
      }
    }

    if (score > 0) {
      scored.push({ food, score });
    }
  }

  const popOrder: Record<string, number> = {
    'Very Common': 0,
    'Common': 1,
    'Occasional': 2,
    'Rare': 3
  };

  const catOrder = (cat?: string) => {
    if (cat === 'Frequently Eaten by Students') return 0;
    if (cat === 'Campus Meals') return 1;
    if (cat === 'International') return 3;
    return 2;
  };

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;

    if (contentTokens.length > 1) {
      const aIsCombo = Boolean((a.food as FoodItemTemplate & { isComposite?: boolean }).isComposite || a.food.foodType === 'Combo');
      const bIsCombo = Boolean((b.food as FoodItemTemplate & { isComposite?: boolean }).isComposite || b.food.foodType === 'Combo');
      if (aIsCombo && !bIsCombo) return -1;
      if (!aIsCombo && bIsCombo) return 1;
    }

    const popA = popOrder[a.food.popularity || 'Rare'] ?? 3;
    const popB = popOrder[b.food.popularity || 'Rare'] ?? 3;
    if (popA !== popB) return popA - popB;

    const catA = catOrder(a.food.category);
    const catB = catOrder(b.food.category);
    if (catA !== catB) return catA - catB;

    return a.food.name.localeCompare(b.food.name);
  });

  return scored.slice(0, limit).map(item => item.food);
}

/**
 * Extracts a deduplicated list of recent foods derived strictly from the active user's
 * meal history (`consumptions`), ordered by latest use (`timestamp` descending).
 */
export function getRecentFoodsFromHistory(
  consumptions: readonly ConsumptionRecord[],
  availableFoods: readonly FoodItemTemplate[],
  limit = 6
): FoodItemTemplate[] {
  if (!Array.isArray(consumptions) || consumptions.length === 0 || limit <= 0) {
    return [];
  }

  const safeFoods = Array.isArray(availableFoods) ? availableFoods : [];

  const validRecords = consumptions
    .map((record, index) => ({ record, index }))
    .filter(({ record }) =>
      Boolean(
        record &&
        typeof record === 'object' &&
        typeof record.name === 'string' &&
        record.name.trim().length > 0 &&
        typeof record.timestamp === 'number' &&
        Number.isFinite(record.timestamp)
      )
    );

  // Sort strictly by latest timestamp descending (tie-breaking by earlier array index)
  validRecords.sort((a, b) => {
    if (b.record.timestamp !== a.record.timestamp) {
      return b.record.timestamp - a.record.timestamp;
    }
    return a.index - b.index;
  });

  const seenIds = new Set<string>();
  const seenNames = new Set<string>();
  const recent: FoodItemTemplate[] = [];

  for (const { record } of validRecords) {
    const normRecordName = normalizeFoodSearchText(record.name);
    if (!normRecordName) continue;

    const matchedById = record.foodId
      ? safeFoods.find(f => f && typeof f === 'object' && f.id === record.foodId)
      : undefined;
    const matchedTemplate =
      matchedById ||
      safeFoods.find(
        f =>
          f &&
          typeof f === 'object' &&
          typeof f.name === 'string' &&
          normalizeFoodSearchText(f.name) === normRecordName
      );

    const canonicalId = matchedTemplate?.id || record.foodId || '';
    const canonicalName = matchedTemplate
      ? normalizeFoodSearchText(matchedTemplate.name)
      : normRecordName;

    if (
      (canonicalId && seenIds.has(canonicalId)) ||
      (canonicalName && seenNames.has(canonicalName)) ||
      seenNames.has(normRecordName)
    ) {
      continue;
    }

    if (canonicalId) seenIds.add(canonicalId);
    if (canonicalName) seenNames.add(canonicalName);
    seenNames.add(normRecordName);

    if (matchedTemplate) {
      recent.push(matchedTemplate);
    } else {
      const safeServings =
        typeof record.servings === 'number' && Number.isFinite(record.servings) && record.servings > 0
          ? record.servings
          : 1;
      const perServingMacro = (val: number) =>
        Math.round(((typeof val === 'number' && Number.isFinite(val) && val >= 0 ? val : 0) / safeServings) * 10) / 10;
      const baseCalories = Math.round(
        (typeof record.calories === 'number' && Number.isFinite(record.calories) && record.calories >= 0
          ? record.calories
          : 0) / safeServings
      );

      recent.push({
        id: record.foodId || `recent-history-${normRecordName.replace(/\s+/g, '-')}`,
        name: record.name.trim(),
        calories: baseCalories,
        protein: perServingMacro(record.protein),
        carbs: perServingMacro(record.carbs),
        fat: perServingMacro(record.fat),
        servingSizeText:
          typeof record.servingSizeText === 'string' && record.servingSizeText.trim()
            ? record.servingSizeText.trim()
            : '1 serving',
        category: 'Custom'
      });
    }

    if (recent.length >= limit) break;
  }

  return recent;
}

export interface FoodServingBasisInfo {
  servingSizeText: string;
  baseGrams: number | null;
  hasGramBasis: boolean;
  isCustom: boolean;
  basisLine: string;
  sourceNote: string;
}

/**
 * Formats a food item's actual recorded serving basis (e.g. per 300g or per serving when
 * gram weight is not documented) and provides an honest source/variability disclosure
 * without fabricating grams or independent validation claims.
 */
export function describeFoodServingBasis(
  food: FoodItemTemplate,
  lang: AppLanguage = 'en'
): FoodServingBasisInfo {
  const dict = translations[lang] || translations.en;
  const rawServing = typeof food?.servingSizeText === 'string' ? food.servingSizeText.trim() : '';
  const servingSizeText = rawServing || dict.manual_default_serving;
  const baseGrams = parseServingGrams(servingSizeText);
  const hasGramBasis = baseGrams !== null && baseGrams > 0;
  const isCustom = Boolean(
    (food as FoodItemTemplate & { isCustom?: boolean })?.isCustom ||
    food?.category === 'Custom' ||
    food?.category === 'Logged Food'
  );
  const baseKcal = Math.round(
    typeof food?.calories === 'number' && Number.isFinite(food.calories) && food.calories >= 0
      ? food.calories
      : 0
  );

  const basisLine = hasGramBasis
    ? dict.manual_serving_basis_with_grams
        .replace('{serving}', servingSizeText)
        .replace('{kcal}', String(baseKcal))
        .replace('{g}', String(baseGrams))
    : dict.manual_serving_basis_without_grams
        .replace('{serving}', servingSizeText)
        .replace('{kcal}', String(baseKcal));

  const sourceNote = isCustom
    ? dict.manual_source_custom_unverified
    : dict.manual_source_catalogue_unverified;

  return {
    servingSizeText,
    baseGrams,
    hasGramBasis,
    isCustom,
    basisLine,
    sourceNote
  };
}


