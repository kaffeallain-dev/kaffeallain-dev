import { FoodItemTemplate } from '../../../types';
import { commonFoods } from '../../../data/foodDatabase';
import { matchDetectedFoodsToCatalog } from '../../../server/detectFoodCatalogMatcher';

export interface BarcodeLookupMatch {
  found: true;
  barcode: string;
  source: 'CATALOG_MATCH' | 'OPEN_FOOD_FACTS';
  catalogFood?: FoodItemTemplate;
  productName: string;
  brands?: string;
  servingLabel: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  sugar?: number;
  isEstimate: boolean;
}

export interface BarcodeLookupMiss {
  found: false;
  barcode: string;
  reason: 'INVALID_BARCODE' | 'NOT_FOUND' | 'OFFLINE' | 'TIMEOUT' | 'ABORTED' | 'ERROR';
}

export type BarcodeLookupResult = BarcodeLookupMatch | BarcodeLookupMiss;

export interface ParsedServingAmount {
  amount: number;
  unit: 'ml' | 'g';
  isMultipackSingleUnit: boolean;
}

const MAX_PLAUSIBLE_KCAL_PER_100 = 950; // Pure oil is ~900 kcal/100g
const MAX_PLAUSIBLE_KCAL_PER_SERVING = 5000;
const MAX_SINGLE_DRINK_CONTAINER_ML = 750;
const MAX_SINGLE_FOOD_PACK_G = 500;
const KJ_PER_KCAL = 4.184;

/**
 * Strips non-digit characters and validates standard retail barcode lengths (8..14 digits).
 */
export function sanitizeBarcode(raw: string): string | null {
  if (typeof raw !== 'string') return null;
  const digits = raw.replace(/\D+/g, '').trim();
  if (digits.length < 8 || digits.length > 14) return null;
  return digits;
}

function parsePositiveNumber(val: unknown): number | null {
  if (typeof val === 'number' && Number.isFinite(val) && val >= 0) return val;
  if (typeof val === 'string') {
    const normalized = val.trim().replace(',', '.');
    const n = parseFloat(normalized);
    if (Number.isFinite(n) && n >= 0) return n;
  }
  return null;
}

function convertUnitToBase(value: number, rawUnit: string): { amount: number; unit: 'ml' | 'g' } | null {
  if (!Number.isFinite(value) || value <= 0) return null;
  const unit = rawUnit.toLowerCase();
  if (unit === 'ml') return { amount: value, unit: 'ml' };
  if (unit === 'cl') return { amount: value * 10, unit: 'ml' };
  if (unit === 'dl') return { amount: value * 100, unit: 'ml' };
  if (unit === 'l') return { amount: value * 1000, unit: 'ml' };
  if (unit === 'g' || unit === 'gr') return { amount: value, unit: 'g' };
  if (unit === 'kg') return { amount: value * 1000, unit: 'g' };
  return null;
}

/**
 * Parses a serving size or package quantity string (supporting French comma decimals
 * such as "1,5 L" and multipack strings such as "6 x 330 ml" -> single unit 330 ml).
 */
export function parseServingAmountMlOrG(text?: string | null): ParsedServingAmount | null {
  if (!text || typeof text !== 'string') return null;
  const normalized = text.replace(/(\d),(\d)/g, '$1.$2');

  // Multipack pattern first (e.g., "6 x 330 ml", "6×33cl", "4 x 125g"): extract single unit!
  const multipackMatch = normalized.match(
    /\b\d+\s*[x×*]\s*(\d+(?:\.\d+)?)\s*(ml|cl|dl|l|kg|gr|g)\b/i
  );
  if (multipackMatch) {
    const val = parseFloat(multipackMatch[1]);
    const converted = convertUnitToBase(val, multipackMatch[2]);
    if (converted) {
      return {
        amount: Math.round(converted.amount * 100) / 100,
        unit: converted.unit,
        isMultipackSingleUnit: true
      };
    }
  }

  // Standard single quantity (check longer units before single-letter units)
  const singleMatch = normalized.match(/(\d+(?:\.\d+)?)\s*(ml|cl|dl|kg|gr|l|g)\b/i);
  if (singleMatch) {
    const val = parseFloat(singleMatch[1]);
    const converted = convertUnitToBase(val, singleMatch[2]);
    if (converted) {
      return {
        amount: Math.round(converted.amount * 100) / 100,
        unit: converted.unit,
        isMultipackSingleUnit: false
      };
    }
  }

  return null;
}

function roundMacro(val: number): number {
  return Math.round(Math.max(0, val) * 10) / 10;
}

/**
 * Computes accurate serving nutrition from Open Food Facts nutriments without fabricating
 * missing values, misreading kJ as kcal, treating missing per-serving macros as 0g when
 * per-100g macros exist, or scaling bulk/multipack containers into a single serving.
 */
export function computeOpenFoodFactsNutrition(product: {
  serving_size?: unknown;
  serving_quantity?: unknown;
  quantity?: unknown;
  nutriments?: Record<string, unknown>;
}): {
  servingLabel: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  sugar?: number;
} | null {
  const nutriments = product.nutriments || {};
  const servingSize = typeof product.serving_size === 'string' ? product.serving_size.trim() : '';
  const quantity = typeof product.quantity === 'string' ? product.quantity.trim() : '';
  const servingQuantityNum = parsePositiveNumber(product.serving_quantity);

  // Extract kcal (prefer explicit energy-kcal; only convert explicit energy-kj / 4.184 if kcal absent)
  const rawKcalServing = parsePositiveNumber(nutriments['energy-kcal_serving']);
  const rawKjServing = parsePositiveNumber(nutriments['energy-kj_serving']);
  const kcalServingCandidate =
    rawKcalServing !== null
      ? rawKcalServing
      : rawKjServing !== null
      ? rawKjServing / KJ_PER_KCAL
      : null;

  const rawKcal100 =
    parsePositiveNumber(nutriments['energy-kcal_100g']) ??
    parsePositiveNumber(nutriments['energy-kcal_value']) ??
    parsePositiveNumber(nutriments['energy-kcal']);
  const rawKj100 =
    parsePositiveNumber(nutriments['energy-kj_100g']) ??
    (nutriments['energy_unit'] === 'kJ' ? parsePositiveNumber(nutriments['energy_100g']) : null);
  const kcal100Candidate =
    rawKcal100 !== null
      ? rawKcal100
      : rawKj100 !== null
      ? rawKj100 / KJ_PER_KCAL
      : nutriments['energy_unit'] === 'kcal'
        ? parsePositiveNumber(nutriments['energy_100g'])
        : null;

  // Reject physically impossible / corrupted nutrition values instead of fabricating
  const kcal100 =
    kcal100Candidate !== null && kcal100Candidate <= MAX_PLAUSIBLE_KCAL_PER_100
      ? kcal100Candidate
      : null;
  const kcalServing =
    kcalServingCandidate !== null && kcalServingCandidate <= MAX_PLAUSIBLE_KCAL_PER_SERVING
      ? kcalServingCandidate
      : null;

  const parseSafeMacro100 = (key: string): number | null => {
    const v = parsePositiveNumber(nutriments[key]);
    if (v === null || v > 100) return null;
    return v;
  };

  const proteinServing = parsePositiveNumber(nutriments['proteins_serving']);
  const protein100 = parseSafeMacro100('proteins_100g');
  const carbsServing = parsePositiveNumber(nutriments['carbohydrates_serving']);
  const carbs100 = parseSafeMacro100('carbohydrates_100g');
  const fatServing = parsePositiveNumber(nutriments['fat_serving']);
  const fat100 = parseSafeMacro100('fat_100g');
  const sugarServing = parsePositiveNumber(nutriments['sugars_serving']);
  const sugar100 = parseSafeMacro100('sugars_100g');

  const parsedServingSize = parseServingAmountMlOrG(servingSize);
  const parsedQuantity = parseServingAmountMlOrG(quantity);

  // Case 1: Explicit per-serving calories are present, plausible, and don't contradict non-zero per-100g
  const contradictoryZeroServing =
    kcalServing === 0 && kcal100 !== null && kcal100 > 5 && (!parsedServingSize || parsedServingSize.amount >= 10);
  if (kcalServing !== null && !contradictoryZeroServing) {
    // Derive serving amount (g/ml) so any omitted *_serving macro can be scaled from *_100g
    let servingAmount: number | null = null;
    if (parsedServingSize && parsedServingSize.amount > 0 && parsedServingSize.amount <= 1500) {
      servingAmount = parsedServingSize.amount;
    } else if (servingQuantityNum !== null && servingQuantityNum > 0 && servingQuantityNum <= 1500) {
      servingAmount = servingQuantityNum;
    } else if (kcal100 !== null && kcal100 > 0 && kcalServing > 0) {
      const inferred = (kcalServing / kcal100) * 100;
      if (inferred >= 5 && inferred <= 1500) {
        servingAmount = inferred;
      }
    }

    const factor = servingAmount !== null ? servingAmount / 100 : null;
    const resolveServingMacro = (srv: number | null, per100: number | null): number => {
      if (srv !== null) return roundMacro(srv);
      if (per100 !== null && factor !== null) return roundMacro(per100 * factor);
      return 0;
    };

    const calories = Math.round(kcalServing);
    const protein = resolveServingMacro(proteinServing, protein100);
    const carbs = resolveServingMacro(carbsServing, carbs100);
    const fat = resolveServingMacro(fatServing, fat100);
    const sugar =
      sugarServing !== null
        ? roundMacro(sugarServing)
        : sugar100 !== null && factor !== null
        ? roundMacro(sugar100 * factor)
        : undefined;

    // Guard against contradictory 0 kcal with substantial macronutrient grams
    const macroEnergy = protein * 4 + carbs * 4 + fat * 9;
    if (calories === 0 && macroEnergy >= 25) {
      return null;
    }

    const displayServing =
      servingSize ||
      (servingAmount !== null
        ? `${Math.round(servingAmount)}${parsedServingSize?.unit || parsedQuantity?.unit || 'g'}`
        : '1 serving');

    return {
      servingLabel: displayServing,
      calories,
      protein,
      carbs,
      fat,
      sugar
    };
  }

  // Case 2: Scale from per-100g / per-100ml nutriments using verified single-serving or single-container size
  if (kcal100 !== null) {
    let factor = 1;
    let displayServing = parsedQuantity?.unit === 'ml' ? '100 ml' : '100 g';

    if (parsedServingSize && parsedServingSize.amount > 0 && parsedServingSize.amount <= 1000) {
      factor = parsedServingSize.amount / 100;
      displayServing = servingSize || `${parsedServingSize.amount} ${parsedServingSize.unit}`;
    } else if (servingQuantityNum !== null && servingQuantityNum > 0 && servingQuantityNum <= 1000) {
      factor = servingQuantityNum / 100;
      const inferredUnit = parsedQuantity?.unit === 'ml' ? 'ml' : 'g';
      displayServing = servingSize || `${Math.round(servingQuantityNum)} ${inferredUnit}`;
    } else if (parsedQuantity) {
      const maxSingle =
        parsedQuantity.unit === 'ml' ? MAX_SINGLE_DRINK_CONTAINER_ML : MAX_SINGLE_FOOD_PACK_G;
      if (parsedQuantity.isMultipackSingleUnit && parsedQuantity.amount <= maxSingle) {
        factor = parsedQuantity.amount / 100;
        displayServing = `1 × ${parsedQuantity.amount}${parsedQuantity.unit}`;
      } else if (!parsedQuantity.isMultipackSingleUnit && parsedQuantity.amount <= maxSingle) {
        factor = parsedQuantity.amount / 100;
        displayServing = quantity;
      } else {
        // Family / bulk container (e.g. 1.5 L bottle or 1 kg pack) with no serving_size:
        // Never pretend the entire bulk pack is 1 serving — display honest per-100ml / per-100g values!
        factor = 1;
        displayServing = parsedQuantity.unit === 'ml' ? '100 ml' : '100 g';
      }
    } else {
      displayServing = '100g / 100ml';
    }

    const calories = Math.round(kcal100 * factor);
    const protein = roundMacro((protein100 ?? 0) * factor);
    const carbs = roundMacro((carbs100 ?? 0) * factor);
    const fat = roundMacro((fat100 ?? 0) * factor);
    const sugar = sugar100 !== null ? roundMacro(sugar100 * factor) : undefined;

    const macroEnergy = protein * 4 + carbs * 4 + fat * 9;
    if (calories === 0 && macroEnergy >= 25) {
      return null;
    }

    return {
      servingLabel: displayServing,
      calories,
      protein,
      carbs,
      fat,
      sugar
    };
  }

  return null;
}

/**
 * Looks up a packaged drink or snack barcode using the free Open Food Facts API v2
 * with a bounded timeout (default 5s). Maps known Cameroonian/local brands (Coca-Cola,
 * Guinness, Top, Malta, Fanta, etc.) to MboaFit's local foodDatabase.ts when possible,
 * otherwise returns Open Food Facts serving info for explicit user confirmation.
 */
const BARCODE_CACHE_TTL_MS = 10 * 60 * 1000;
const barcodeClientCache = new Map<string, { result: BarcodeLookupResult; expiresAt: number }>();

export function clearBarcodeLookupCache(): void {
  barcodeClientCache.clear();
}

export async function lookupBarcodeProduct(
  rawBarcode: string,
  options?: {
    timeoutMs?: number;
    fetchImpl?: typeof fetch;
    catalog?: FoodItemTemplate[];
    signal?: AbortSignal;
  }
): Promise<BarcodeLookupResult> {
  const cleanBarcode = sanitizeBarcode(rawBarcode);
  if (!cleanBarcode) {
    return { found: false, barcode: (rawBarcode || '').trim(), reason: 'INVALID_BARCODE' };
  }

  if (options?.signal?.aborted) {
    return { found: false, barcode: cleanBarcode, reason: 'ABORTED' };
  }

  if (!options?.fetchImpl && !options?.catalog) {
    const cached = barcodeClientCache.get(cleanBarcode);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.result;
    }
  }

  if (typeof navigator !== 'undefined' && navigator.onLine === false && !options?.fetchImpl) {
    return { found: false, barcode: cleanBarcode, reason: 'OFFLINE' };
  }

  const timeoutMs =
    typeof options?.timeoutMs === 'number' && options.timeoutMs > 0 ? options.timeoutMs : 5000;
  const fetchFn = options?.fetchImpl ?? fetch;
  const catalog = options?.catalog ?? commonFoods;

  const controller = new AbortController();
  let timedOut = false;
  let externallyAborted = false;

  const onExternalAbort = () => {
    externallyAborted = true;
    controller.abort();
  };
  if (options?.signal) {
    options.signal.addEventListener('abort', onExternalAbort, { once: true });
  }

  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  const directOffUrl = `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(
    cleanBarcode
  )}.json?fields=product_name,product_name_fr,product_name_en,generic_name,brands,nutriments,serving_size,serving_quantity,quantity`;

  try {
    let response: Response | null = null;
    if (!options?.fetchImpl && typeof window !== 'undefined') {
      try {
        const proxyRes = await fetchFn(`/api/barcode/${encodeURIComponent(cleanBarcode)}`, {
          method: 'GET',
          headers: { Accept: 'application/json' },
          signal: controller.signal
        });
        if (proxyRes.ok || proxyRes.status === 404) {
          response = proxyRes;
        }
      } catch {
        if (controller.signal.aborted) throw new Error('Aborted');
      }
    }

    if (!response && (Boolean(options?.fetchImpl) || typeof window === 'undefined')) {
      response = await fetchFn(directOffUrl, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: controller.signal
      });
    }

    if (!response) {
      return {
        found: false,
        barcode: cleanBarcode,
        reason: 'ERROR'
      };
    }

    if (!response.ok) {
      return {
        found: false,
        barcode: cleanBarcode,
        reason: response.status === 404 ? 'NOT_FOUND' : 'ERROR'
      };
    }

    const payload: any = await response.json();
    if (!payload || payload.status !== 1 || !payload.product) {
      return { found: false, barcode: cleanBarcode, reason: 'NOT_FOUND' };
    }

    const product = payload.product;
    const rawName =
      (typeof product.product_name === 'string' && product.product_name.trim()) ||
      (typeof product.product_name_fr === 'string' && product.product_name_fr.trim()) ||
      (typeof product.product_name_en === 'string' && product.product_name_en.trim()) ||
      (typeof product.generic_name === 'string' && product.generic_name.trim()) ||
      '';
    const brands = typeof product.brands === 'string' ? product.brands.trim() : '';
    const servingSize = typeof product.serving_size === 'string' ? product.serving_size.trim() : '';
    const quantity = typeof product.quantity === 'string' ? product.quantity.trim() : '';
    const combinedLabel = [brands, rawName].filter(Boolean).join(' ').trim() || rawName || brands;

    if (!combinedLabel) {
      return { found: false, barcode: cleanBarcode, reason: 'NOT_FOUND' };
    }

    const parsedQty = parseServingAmountMlOrG(quantity);
    const catalogPortionHint =
      servingSize ||
      (parsedQty?.isMultipackSingleUnit ? `${parsedQty.amount}${parsedQty.unit}` : quantity) ||
      undefined;

    const computed = computeOpenFoodFactsNutrition(product);

    // 1. Attempt to map known local brands (Coca-Cola 330ml, Guinness, Top, Malta, Fanta, etc.) when volume & sugar agree
    const [catalogMatch] = matchDetectedFoodsToCatalog(
      [
        {
          detectedName: combinedLabel,
          confidence: 0.95,
          suggestedPortionLabel: catalogPortionHint
        }
      ],
      catalog
    );

    if (catalogMatch?.matched && catalogMatch.matchedFoodId) {
      const matchedFood = catalog.find(f => f.id === catalogMatch.matchedFoodId);
      if (matchedFood) {
        const matchedVol = parseServingAmountMlOrG(matchedFood.servingSizeText);
        const offVol = parseServingAmountMlOrG(servingSize || quantity);
        const volumeConflicts =
          matchedVol?.unit === 'ml' &&
          offVol?.unit === 'ml' &&
          !offVol.isMultipackSingleUnit &&
          Math.abs(matchedVol.amount - offVol.amount) / Math.max(1, offVol.amount) > 0.2;
        const offKcal100 = parsePositiveNumber(product.nutriments?.['energy-kcal_100g']);
        const sugarDietConflict =
          offKcal100 !== null && offKcal100 <= 5 && matchedFood.calories >= 30;

        if (!volumeConflicts && !sugarDietConflict) {
          const matchResult: BarcodeLookupMatch = {
            found: true,
            barcode: cleanBarcode,
            source: 'CATALOG_MATCH',
            catalogFood: matchedFood,
            productName: matchedFood.name,
            brands: brands || undefined,
            servingLabel: matchedFood.servingSizeText || '1 serving',
            calories: matchedFood.calories,
            protein: matchedFood.protein,
            carbs: matchedFood.carbs,
            fat: matchedFood.fat,
            sugar: matchedFood.sugar,
            isEstimate: true
          };
          if (!options?.fetchImpl && !options?.catalog) {
            barcodeClientCache.set(cleanBarcode, {
              result: matchResult,
              expiresAt: Date.now() + BARCODE_CACHE_TTL_MS
            });
          }
          return matchResult;
        }
      }
    }

    // 2. Fall back to verified Open Food Facts serving calculations (never fabricate)
    if (!computed) {
      return { found: false, barcode: cleanBarcode, reason: 'NOT_FOUND' };
    }

    const displayName = rawName || combinedLabel;
    const offResult: BarcodeLookupMatch = {
      found: true,
      barcode: cleanBarcode,
      source: 'OPEN_FOOD_FACTS',
      productName:
        brands && !displayName.toLowerCase().includes(brands.toLowerCase())
          ? `${displayName} (${brands})`
          : displayName,
      brands: brands || undefined,
      servingLabel: computed.servingLabel,
      calories: computed.calories,
      protein: computed.protein,
      carbs: computed.carbs,
      fat: computed.fat,
      sugar: computed.sugar,
      isEstimate: true
    };
    if (!options?.fetchImpl && !options?.catalog) {
      barcodeClientCache.set(cleanBarcode, {
        result: offResult,
        expiresAt: Date.now() + BARCODE_CACHE_TTL_MS
      });
    }
    return offResult;
  } catch (err: any) {
    if (externallyAborted || options?.signal?.aborted) {
      return { found: false, barcode: cleanBarcode, reason: 'ABORTED' };
    }
    if (timedOut || err?.name === 'AbortError') {
      return { found: false, barcode: cleanBarcode, reason: 'TIMEOUT' };
    }
    return { found: false, barcode: cleanBarcode, reason: 'ERROR' };
  } finally {
    clearTimeout(timer);
    if (options?.signal) {
      options.signal.removeEventListener('abort', onExternalAbort);
    }
  }
}
