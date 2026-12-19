import type { FoodItemTemplate } from '../types';
import {
  sanitizeBox2d,
  sanitizeCookingStyle,
  sanitizeVisibleIngredients,
  type BoundingBox2d
} from './googleVisualHelpers';

export interface RawGeminiDetectedFood {
  detectedName: string;
  confidence: number;
  estimatedAreaPercentage?: number;
  box_2d?: unknown;
  box2d?: unknown;
  cookingStyle?: string;
  visibleIngredients?: unknown;
  category?: string;
  suggestedPortionLabel?: string;
  estimatedCalories?: number;
  estimatedProtein?: number;
  estimatedCarbs?: number;
  estimatedFat?: number;
}

export interface UncataloguedNutritionEstimate {
  portionLabel: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  isEstimate: true;
}

export interface EnrichedDetectedFood extends RawGeminiDetectedFood {
  box2d?: BoundingBox2d;
  cookingStyle?: string;
  visibleIngredients?: string[];
  matched: boolean;
  matchedFoodId?: string;
  matchedFoodName?: string;
  alternatives: Array<{ foodId: string; name: string }>;
  uncataloguedEstimate?: UncataloguedNutritionEstimate;
}

function normalizeToken(value: string): string {
  return (value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractVolumeHintMl(rawText: string): number | null {
  const lower = (rawText || '').toLowerCase().replace(/(\d),(\d)/g, '$1.$2');
  const litersMatch = lower.match(/\b(\d+(?:\.\d+)?)\s*l\b/);
  if (litersMatch) {
    const liters = parseFloat(litersMatch[1]);
    if (Number.isFinite(liters) && liters > 0) return Math.round(liters * 1000);
  }
  const dlMatch = lower.match(/\b(\d+(?:\.\d+)?)\s*dl\b/);
  if (dlMatch) {
    const dl = parseFloat(dlMatch[1]);
    if (Number.isFinite(dl) && dl > 0) return Math.round(dl * 100);
  }
  const clMatch = lower.match(/\b(\d+(?:\.\d+)?)\s*cl\b/);
  if (clMatch) {
    const cl = parseFloat(clMatch[1]);
    if (Number.isFinite(cl) && cl > 0) return Math.round(cl * 10);
  }
  const mlMatch = lower.match(/\b(125|150|250|300|330|500|650|1000|1500)\s*ml\b/);
  if (mlMatch) return parseInt(mlMatch[1], 10);
  if (/\bbig\b|\bgrande\b|\blarge\b|\b650\b/.test(lower)) return 650;
  if (/\bsmall\b|\bpetite\b|\bcan\b|\bcanette\b|\b330\b/.test(lower)) return 330;
  if (/\bpet\b|\bplastic\b|\b500\b/.test(lower)) return 500;
  if (/\bglass\b|\bverre\b|\bcup\b|\btasse\b|\b250\b/.test(lower)) return 250;
  return null;
}

/**
 * Deterministic brand/local alias rules for packaged beverages, beers & cooking add-ons
 * so snaps like "Coke", "Coca-Cola bottle", "Big Guinness", "Small Guinness", "Top Grenadine",
 * "33 Export", "Palm Oil", etc. always land cleanly on the right catalog item.
 */
function resolveBrandAliasId(
  normalizedName: string,
  portionHint: string,
  rawName: string,
  catalog: FoodItemTemplate[]
): string | null {
  const combined = `${normalizedName} ${normalizeToken(portionHint)}`.trim();
  const vol = extractVolumeHintMl(`${rawName} ${portionHint}`);
  const hasId = (id: string) => catalog.some(f => f.id === id);

  // Exclude bulk/family bottles (>750ml) from matching single-can/500ml catalog rows
  const isBulkVolume = vol !== null && vol >= 1000;
  const isZeroOrLight = /\b(zero|diet|light|sans sucre|sugar free|no sugar|max)\b/.test(combined);

  // Coca-Cola Zero / Diet / Light / Sans Sucre
  if (/\b(coca cola|coke|coca|cola)\b/.test(combined) && isZeroOrLight) {
    if (isBulkVolume) return null;
    const id = vol === 500 ? 'dr20' : 'dr19';
    if (hasId(id)) return id;
  }

  // Coca-Cola regular
  if (/\b(coca cola|coke|coca)\b/.test(combined) && !isZeroOrLight) {
    if (isBulkVolume) return null;
    const id =
      vol === 330
        ? 'dr16'
        : vol === 500 || (vol === null && /\bbottle\b|\bbouteille\b/.test(combined))
          ? 'dr17'
          : vol === 250 || /\bglass\b|\bverre\b/.test(combined)
            ? 'dr18'
            : 'dr16';
    if (hasId(id)) return id;
  }

  // Guinness (guard against non-alcoholic 0.0 / zero)
  if (/\bguinness\b/.test(combined) && !/\bmalta\b|\b0\s*0\b|\bzero\b|\bsans alcool\b|\bnon alcoholic\b/.test(combined)) {
    const id = vol === 650 || /\bbig\b|\bgrande\b|\blarge\b/.test(combined) ? 'alc2' : 'alc1';
    if (hasId(id)) return id;
  }

  // Malta Guinness / Maltina
  if (/\b(malta guinness|maltina|malta)\b/.test(combined) && hasId('dr30')) {
    return 'dr30';
  }

  // Top soda (Cameroon)
  if (/\b(top grenadine|top ananas|top orange|top pamplemousse|top citron|top soda|grand top|jus top)\b/.test(combined) || normalizedName === 'top') {
    if (isBulkVolume) return null;
    const id = vol === 650 ? 'dr22' : vol === 250 ? 'dr23' : 'dr21';
    if (hasId(id)) return id;
  }

  // Fanta
  if (/\bfanta\b|\borange soda\b/.test(combined)) {
    if (isZeroOrLight || isBulkVolume) return null;
    const id = vol === 500 || (vol === null && /\bbottle\b|\bbouteille\b/.test(combined)) ? 'dr25' : 'dr24';
    if (hasId(id)) return id;
  }

  // Sprite
  if (/\bsprite\b|\b7up\b|\blemon lime soda\b/.test(combined)) {
    if (isZeroOrLight || isBulkVolume) return null;
    const id = vol === 500 || (vol === null && /\bbottle\b|\bbouteille\b/.test(combined)) ? 'dr27' : 'dr26';
    if (hasId(id)) return id;
  }

  // Planet / Djino / Vimto
  if (/\b(planet|djino|d jino|vimto)\b/.test(combined)) {
    if (isZeroOrLight || isBulkVolume) return null;
    const id = vol === 500 || (vol === null && /\bbottle\b|\bbouteille\b/.test(combined)) ? 'dr29' : 'dr28';
    if (hasId(id)) return id;
  }

  // Cameroonian Beers
  if (/\b33 export\b|\bbi.?re 33\b/.test(combined)) {
    return vol === 650 ? (hasId('alc4') ? 'alc4' : null) : (hasId('alc3') ? 'alc3' : null);
  }
  if (/\bcastel\b/.test(combined)) {
    return vol === 650 ? (hasId('alc6') ? 'alc6' : null) : (hasId('alc5') ? 'alc5' : null);
  }
  if (/\bmutzig\b/.test(combined)) {
    return vol === 650 ? (hasId('alc8') ? 'alc8' : null) : (hasId('alc7') ? 'alc7' : null);
  }
  if (/\bbeaufort\b/.test(combined)) {
    return vol === 650 ? (hasId('alc10') ? 'alc10' : null) : (hasId('alc9') ? 'alc9' : null);
  }
  if (/\bkadji\b/.test(combined)) {
    return vol === 650 ? (hasId('alc12') ? 'alc12' : null) : (hasId('alc11') ? 'alc11' : null);
  }
  if (/\bisenbeck\b/.test(combined)) {
    return vol === 650 ? (hasId('alc14') ? 'alc14' : null) : (hasId('alc13') ? 'alc13' : null);
  }
  if (/\b(smirnoff ice|booster cider|booster whisky|booster cola|sweet cider)\b/.test(combined) && !/\benergy\b/.test(combined) && hasId('alc18')) {
    return 'alc18';
  }
  if (/\b(palm wine|matango|mimbo|vin de palme)\b/.test(combined)) {
    return vol === 500 ? (hasId('alc16') ? 'alc16' : null) : (hasId('alc15') ? 'alc15' : null);
  }
  if (/\b(red wine|white wine|vin rouge|vin blanc)\b/.test(combined) && !/\b(vinegar|vinaigre|sauce)\b/.test(combined) && hasId('alc17')) {
    return 'alc17';
  }

  // Coconut water before plain bottled water
  if (/\b(coconut water|eau de coco)\b/.test(combined)) {
    return hasId('fr10') ? 'fr10' : null;
  }

  // Foléré / Hibiscus / Ginger / Water
  if (/\b(folere|bissap|hibiscus juice|zobo)\b/.test(combined)) {
    const isLight = /\blight\b|\blow sugar\b|\bpeu sucr|\bunsweet/.test(combined);
    if (isLight) return vol === 500 && hasId('dr34') ? 'dr34' : hasId('dr33') ? 'dr33' : null;
    return vol === 500 && hasId('dr32') ? 'dr32' : hasId('dr31') ? 'dr31' : null;
  }
  if (/\b(gnamakoudji|ginger juice|jus de gingembre|tangawisi)\b/.test(combined) && hasId('dr35')) {
    return 'dr35';
  }
  if (
    /\b(bottled water|mineral water|tangui|supermont|source du pays|eau minerale|water bottle)\b/.test(combined) &&
    !/\b(coconut|coco|sparkling|tonic|flavored|flavoured)\b/.test(combined) &&
    hasId('dr37')
  ) {
    return 'dr37';
  }
  if (/\b(milo|ovaltine|hot chocolate|chocolat chaud)\b/.test(combined) && !/\b(cereal|bar|bars|biscuit|cookies?|nugget)\b/.test(combined) && hasId('dr39')) {
    return 'dr39';
  }
  if (/\b(palm oil|red oil|huile rouge|huile de palme)\b/.test(combined)) {
    return /\bladle\b|\blouche\b/.test(combined) && hasId('add2') ? 'add2' : hasId('add1') ? 'add1' : null;
  }
  if (/\b(vegetable oil|groundnut oil|cooking oil|huile vegetale|mayor oil)\b/.test(combined) && hasId('add3')) {
    return 'add3';
  }
  if (/\b(piment|pepper sauce|hot sauce|chili sauce)\b/.test(combined) && hasId('add4')) {
    return 'add4';
  }

  return null;
}

function scoreCatalogItem(normalizedQuery: string, queryTokens: string[], item: FoodItemTemplate, isBulkOrSpecialVariant: boolean): number {
  const normName = normalizeToken(item.name);
  const normAliases = (item.aliases || []).map(normalizeToken).filter(Boolean);

  if (!isBulkOrSpecialVariant) {
    if (normName === normalizedQuery) return 1.0;
    if (normAliases.includes(normalizedQuery)) return 0.95;
    if (normName.startsWith(`${normalizedQuery} `) || normName.includes(`(${normalizedQuery}`)) return 0.88;
    if (normAliases.some(a => a === normalizedQuery || a.startsWith(`${normalizedQuery} `))) return 0.85;
  }

  if (queryTokens.length === 0) return 0;
  const targetTokens = new Set([
    ...normName.split(' '),
    ...normAliases.flatMap(a => a.split(' '))
  ].filter(t => t.length >= 2));

  let overlap = 0;
  for (const t of queryTokens) {
    if (targetTokens.has(t)) overlap += 1;
  }
  if (overlap === 0) return 0;

  const precision = overlap / queryTokens.length;
  const recall = Math.min(1, overlap / Math.max(1, normName.split(' ').length));
  const rawScore = Number(((precision * 0.65) + (recall * 0.25)).toFixed(3));
  return isBulkOrSpecialVariant ? Math.min(0.65, rawScore) : rawScore;
}

function clampFiniteNonNegative(value: unknown, fallback: number, max: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) return fallback;
  return Math.min(max, Math.round(value * 10) / 10);
}

/**
 * Maps detected food/drink items from Gemini Vision to MboaFit's catalogue (`commonFoods`).
 * - Matches Cameroonian dishes, packaged drinks (Coca-Cola, Guinness, Top, etc.), beers, snacks, and cooking add-ons.
 * - Provides top-3 closest alternatives for 1-tap swap chips in the review UI.
 * - For real foods/drinks NOT in the catalogue, returns a clean confirmable `uncataloguedEstimate` (`matched: false`)
 *   instead of throwing an error or dropping the item.
 */
export function matchDetectedFoodsToCatalog(
  rawFoods: RawGeminiDetectedFood[],
  catalog: FoodItemTemplate[]
): EnrichedDetectedFood[] {
  const results: EnrichedDetectedFood[] = [];

  for (const raw of rawFoods || []) {
    if (!raw || typeof raw.detectedName !== 'string' || !raw.detectedName.trim()) continue;

    const detectedName = raw.detectedName.trim();
    const confidence =
      typeof raw.confidence === 'number' && Number.isFinite(raw.confidence)
        ? Math.max(0, Math.min(1, raw.confidence))
        : 0.6;
    const estimatedAreaPercentage =
      typeof raw.estimatedAreaPercentage === 'number' && Number.isFinite(raw.estimatedAreaPercentage)
        ? Math.max(0.05, Math.min(0.95, raw.estimatedAreaPercentage))
        : 0.25;
    const category = typeof raw.category === 'string' && raw.category.trim() ? raw.category.trim() : 'other';
    const portionHint = typeof raw.suggestedPortionLabel === 'string' ? raw.suggestedPortionLabel.trim() : '';
    const box2d = sanitizeBox2d(raw.box_2d ?? raw.box2d);
    const cookingStyle = sanitizeCookingStyle(raw.cookingStyle);
    const visibleIngredients = sanitizeVisibleIngredients(raw.visibleIngredients);
    const visualMeta = {
      ...(box2d ? { box2d } : {}),
      ...(cookingStyle ? { cookingStyle } : {}),
      ...(visibleIngredients ? { visibleIngredients } : {})
    };

    const normalizedQuery = normalizeToken(detectedName);
    const queryTokens = normalizedQuery.split(' ').filter(t => t.length >= 2);
    const vol = extractVolumeHintMl(`${detectedName} ${portionHint}`);
    const isSpecialVariant =
      (vol !== null && vol >= 1000) ||
      /\b(cereal|biscuit|vinegar|vinaigre|0\s*0|non alcoholic|sans alcool|coconut|energy)\b/.test(normalizedQuery) ||
      (/\b(fanta|sprite|planet|djino|vimto|7up)\b/.test(normalizedQuery) &&
        /\b(zero|diet|light|sans sucre|sugar free|no sugar)\b/.test(normalizedQuery));

    // 1. Check explicit brand/local alias match first
    const brandId = resolveBrandAliasId(normalizedQuery, portionHint, detectedName, catalog);
    let primaryFood: FoodItemTemplate | null = brandId
      ? catalog.find(f => f.id === brandId) || null
      : null;

    // 2. Score all catalog items for primary fallback + top-3 swap alternatives
    const scored = catalog
      .map(item => ({ item, score: scoreCatalogItem(normalizedQuery, queryTokens, item, isSpecialVariant) }))
      .filter(s => s.score >= 0.45)
      .sort((a, b) => b.score - a.score);

    if (!primaryFood && !isSpecialVariant && scored.length > 0 && scored[0].score >= 0.72) {
      primaryFood = scored[0].item;
    }

    const alternatives: Array<{ foodId: string; name: string }> = [];
    const seenAltIds = new Set<string>(primaryFood ? [primaryFood.id] : []);

    // Prefer explicit catalog alternatives first
    if (primaryFood && Array.isArray(primaryFood.alternatives)) {
      for (const altRef of primaryFood.alternatives) {
        if (alternatives.length >= 3) break;
        const normAltRef = normalizeToken(altRef);
        const foundAlt = catalog.find(
          f =>
            !seenAltIds.has(f.id) &&
            (f.id === altRef || normalizeToken(f.name) === normAltRef)
        );
        if (foundAlt) {
          seenAltIds.add(foundAlt.id);
          alternatives.push({ foodId: foundAlt.id, name: foundAlt.name });
        }
      }
    }

    for (const s of scored) {
      if (alternatives.length >= 3) break;
      if (!seenAltIds.has(s.item.id)) {
        seenAltIds.add(s.item.id);
        alternatives.push({ foodId: s.item.id, name: s.item.name });
      }
    }

    // Pad remaining slots with same-category peers
    if (primaryFood && alternatives.length < 3) {
      const sameCategoryPeers = catalog
        .filter(
          f =>
            !seenAltIds.has(f.id) &&
            f.category === primaryFood!.category
        )
        .slice(0, 3 - alternatives.length)
        .map(f => ({ foodId: f.id, name: f.name }));
      alternatives.push(...sameCategoryPeers);
    }

    if (primaryFood) {
      results.push({
        detectedName,
        confidence,
        estimatedAreaPercentage,
        ...visualMeta,
        category,
        suggestedPortionLabel: portionHint || primaryFood.servingSizeText,
        matched: true,
        matchedFoodId: primaryFood.id,
        matchedFoodName: primaryFood.name,
        alternatives: alternatives.slice(0, 3)
      });
    } else {
      const hasValidCalories =
        typeof raw.estimatedCalories === 'number' &&
        Number.isFinite(raw.estimatedCalories) &&
        raw.estimatedCalories > 0;
      const safePortionLabel =
        portionHint ||
        (category.toLowerCase().includes('drink') || category.toLowerCase().includes('beverage')
          ? '1 bottle/glass'
          : '1 serving');

      if (!hasValidCalories) {
        results.push({
          detectedName,
          confidence,
          estimatedAreaPercentage,
          ...visualMeta,
          category,
          suggestedPortionLabel: safePortionLabel,
          matched: false,
          alternatives: alternatives.slice(0, 3)
        });
      } else {
        const estCalories = Math.round(clampFiniteNonNegative(raw.estimatedCalories, 0, 2500));
        const estProtein = clampFiniteNonNegative(raw.estimatedProtein, 0, 200);
        const estCarbs = clampFiniteNonNegative(raw.estimatedCarbs, 0, 350);
        const estFat = clampFiniteNonNegative(raw.estimatedFat, 0, 180);

        results.push({
          detectedName,
          confidence,
          estimatedAreaPercentage,
          ...visualMeta,
          category,
          suggestedPortionLabel: safePortionLabel,
          estimatedCalories: estCalories,
          estimatedProtein: estProtein,
          estimatedCarbs: estCarbs,
          estimatedFat: estFat,
          matched: false,
          alternatives: alternatives.slice(0, 3),
          uncataloguedEstimate: {
            portionLabel: safePortionLabel,
            calories: estCalories,
            protein: estProtein,
            carbs: estCarbs,
            fat: estFat,
            isEstimate: true
          }
        });
      }
    }
  }

  return results;
}

export function buildDetectFoodPayload(
  rawFoods: RawGeminiDetectedFood[],
  catalog: FoodItemTemplate[]
): {
  foods: EnrichedDetectedFood[];
  status: 'MATCHED' | 'PARTIAL_ESTIMATE' | 'UNRECOGNIZED';
  message?: string;
} {
  const enriched = matchDetectedFoodsToCatalog(rawFoods, catalog);
  if (enriched.length === 0) {
    return {
      foods: [],
      status: 'UNRECOGNIZED',
      message: "Couldn't clearly see food or a drink — try better lighting or search manually."
    };
  }
  const hasUncatalogued = enriched.some(f => !f.matched);
  return {
    foods: enriched,
    status: hasUncatalogued ? 'PARTIAL_ESTIMATE' : 'MATCHED'
  };
}
