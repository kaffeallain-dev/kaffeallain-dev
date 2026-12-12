import type { FoodItemTemplate } from '../types';

export interface RawGeminiDetectedFood {
  detectedName: string;
  confidence: number;
  estimatedAreaPercentage?: number;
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

function extractVolumeHintMl(text: string): number | null {
  const lower = text.toLowerCase();
  const mlMatch = lower.match(/\b(125|150|250|300|330|500|650)\s*ml\b/);
  if (mlMatch) return parseInt(mlMatch[1], 10);
  if (/\b1\.5\s*l\b|\b1500\s*ml\b/.test(lower)) return 1500;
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
  catalog: FoodItemTemplate[]
): string | null {
  const combined = `${normalizedName} ${normalizeToken(portionHint)}`.trim();
  const vol = extractVolumeHintMl(combined);
  const hasId = (id: string) => catalog.some(f => f.id === id);

  // Coca-Cola Zero / Diet
  if (/\b(coca cola zero|coke zero|coca zero|diet coke|diet cola|diet soda|coca sans sucre)\b/.test(combined)) {
    const id = vol === 500 ? 'dr20' : 'dr19';
    if (hasId(id)) return id;
  }

  // Coca-Cola regular
  if (/\b(coca cola|coke|coca)\b/.test(combined) && !/\bzero\b|\bdiet\b/.test(combined)) {
    const id = vol === 500 || /\bbottle\b|\bbouteille\b/.test(combined)
      ? 'dr17'
      : vol === 250 || /\bglass\b|\bverre\b/.test(combined)
        ? 'dr18'
        : 'dr16';
    if (hasId(id)) return id;
  }

  // Guinness
  if (/\bguinness\b/.test(combined) && !/\bmalta\b/.test(combined)) {
    const id = vol === 650 || /\bbig\b|\bgrande\b|\blarge\b/.test(combined) ? 'alc2' : 'alc1';
    if (hasId(id)) return id;
  }

  // Malta Guinness / Maltina
  if (/\b(malta guinness|maltina|malta)\b/.test(combined) && hasId('dr30')) {
    return 'dr30';
  }

  // Top soda (Cameroon)
  if (/\b(top grenadine|top ananas|top orange|top pamplemousse|top citron|top soda|grand top|jus top)\b/.test(combined) || normalizedName === 'top') {
    const id = vol === 650 ? 'dr22' : vol === 250 ? 'dr23' : 'dr21';
    if (hasId(id)) return id;
  }

  // Fanta
  if (/\bfanta\b|\borange soda\b/.test(combined)) {
    const id = vol === 500 || /\bbottle\b|\bbouteille\b/.test(combined) ? 'dr25' : 'dr24';
    if (hasId(id)) return id;
  }

  // Sprite
  if (/\bsprite\b|\b7up\b|\blemon lime soda\b/.test(combined)) {
    const id = vol === 500 || /\bbottle\b|\bbouteille\b/.test(combined) ? 'dr27' : 'dr26';
    if (hasId(id)) return id;
  }

  // Planet / Djino / Vimto
  if (/\b(planet|djino|d jino|vimto)\b/.test(combined)) {
    const id = vol === 500 || /\bbottle\b|\bbouteille\b/.test(combined) ? 'dr29' : 'dr28';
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
  if (/\b(smirnoff ice|booster|sweet cider)\b/.test(combined) && hasId('alc18')) {
    return 'alc18';
  }
  if (/\b(palm wine|matango|mimbo|vin de palme)\b/.test(combined)) {
    return vol === 500 ? (hasId('alc16') ? 'alc16' : null) : (hasId('alc15') ? 'alc15' : null);
  }
  if (/\b(red wine|white wine|vin rouge|vin blanc)\b/.test(combined) && hasId('alc17')) {
    return 'alc17';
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
  if (/\b(bottled water|mineral water|tangui|supermont|source du pays|eau minerale|water bottle)\b/.test(combined) && hasId('dr37')) {
    return 'dr37';
  }
  if (/\b(milo|ovaltine|hot chocolate|chocolat chaud)\b/.test(combined) && hasId('dr39')) {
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

function scoreCatalogItem(normalizedQuery: string, queryTokens: string[], item: FoodItemTemplate): number {
  const normName = normalizeToken(item.name);
  const normAliases = (item.aliases || []).map(normalizeToken).filter(Boolean);

  if (normName === normalizedQuery) return 1.0;
  if (normAliases.includes(normalizedQuery)) return 0.95;

  // Starts-with or clean containment match
  if (normName.startsWith(`${normalizedQuery} `) || normName.includes(`(${normalizedQuery}`)) return 0.88;
  if (normAliases.some(a => a === normalizedQuery || a.startsWith(`${normalizedQuery} `))) return 0.85;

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
  const recall = overlap / Math.max(1, normName.split(' ').length);
  return Number(((precision * 0.65) + (recall * 0.25)).toFixed(3));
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

    const normalizedQuery = normalizeToken(detectedName);
    const queryTokens = normalizedQuery.split(' ').filter(t => t.length >= 2);

    // 1. Check explicit brand/local alias match first
    const brandId = resolveBrandAliasId(normalizedQuery, portionHint, catalog);
    let primaryFood: FoodItemTemplate | null = brandId
      ? catalog.find(f => f.id === brandId) || null
      : null;

    // 2. Score all catalog items for primary fallback + top-3 swap alternatives
    const scored = catalog
      .map(item => ({ item, score: scoreCatalogItem(normalizedQuery, queryTokens, item) }))
      .filter(s => s.score >= 0.45)
      .sort((a, b) => b.score - a.score);

    if (!primaryFood && scored.length > 0 && scored[0].score >= 0.72) {
      primaryFood = scored[0].item;
    }

    const alternatives = scored
      .filter(s => !primaryFood || s.item.id !== primaryFood.id)
      .slice(0, 3)
      .map(s => ({ foodId: s.item.id, name: s.item.name }));

    // If primaryFood has explicit alternatives in the same category, pad up to 3 swap chips
    if (primaryFood && alternatives.length < 3) {
      const sameCategoryPeers = catalog
        .filter(
          f =>
            f.id !== primaryFood!.id &&
            f.category === primaryFood!.category &&
            !alternatives.some(a => a.foodId === f.id)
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
        category,
        suggestedPortionLabel: portionHint || primaryFood.servingSizeText,
        matched: true,
        matchedFoodId: primaryFood.id,
        matchedFoodName: primaryFood.name,
        alternatives: alternatives.slice(0, 3)
      });
    } else {
      // Graceful uncatalogued fallback — NEVER drop or error out a recognized real food/drink
      const estCalories = Math.round(clampFiniteNonNegative(raw.estimatedCalories, 150, 2500));
      const estProtein = clampFiniteNonNegative(raw.estimatedProtein, 4, 200);
      const estCarbs = clampFiniteNonNegative(raw.estimatedCarbs, 20, 350);
      const estFat = clampFiniteNonNegative(raw.estimatedFat, 5, 180);
      const safePortionLabel = portionHint || (category.toLowerCase().includes('drink') || category.toLowerCase().includes('beverage') ? '1 bottle/glass' : '1 serving');

      results.push({
        detectedName,
        confidence,
        estimatedAreaPercentage,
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
