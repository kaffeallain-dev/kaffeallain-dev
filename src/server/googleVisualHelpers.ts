import type { FoodItemTemplate } from '../types';
import {
  matchDetectedFoodsToCatalog,
  type RawGeminiDetectedFood
} from './detectFoodCatalogMatcher';

export type BoundingBox2d = [number, number, number, number]; // [yMin, xMin, yMax, xMax] normalized 0..1000

export interface GroundingSourceLink {
  title: string;
  uri: string;
}

export interface NutritionLabelScanResult {
  found: boolean;
  productName: string;
  brand?: string;
  servingSizeText: string;
  servingsPerContainer?: number;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  sugar?: number;
  fiber?: number;
  sodiumMg?: number;
  confidence: number;
  notes?: string;
}

export interface MenuScanItem {
  name: string;
  category: string;
  servingSizeText: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  prepHint?: string;
  matched: boolean;
  matchedFoodId?: string;
  matchedFoodName?: string;
  isEstimate: true;
}

export interface MenuScanResult {
  sourceType: 'menu' | 'ingredients' | 'board' | 'unknown';
  summary?: string;
  items: MenuScanItem[];
}

export interface GroundedFoodLookupResult {
  found: boolean;
  name: string;
  servingSizeText: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  sugar?: number;
  fiber?: number;
  summary?: string;
  sources: GroundingSourceLink[];
  searchQueries: string[];
  isEstimate: true;
}

export interface ParsedMealItem {
  name: string;
  quantityMultiplier: number;
  servingLabel: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  matched: boolean;
  matchedFoodId?: string;
  matchedFoodName?: string;
  isEstimate: true;
}

export interface ParsedMealTextResult {
  found: boolean;
  items: ParsedMealItem[];
}

function clampFinite(value: unknown, min: number, max: number, fallback = 0): number {
  const num = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : NaN;
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, num));
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function cleanSingleLine(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

/**
 * Validates Gemini's native `[yMin, xMin, yMax, xMax]` bounding box normalized to 0..1000.
 */
export function sanitizeBox2d(raw: unknown): BoundingBox2d | undefined {
  if (!Array.isArray(raw) || raw.length !== 4) return undefined;
  const nums = raw.map(v => (typeof v === 'number' ? v : typeof v === 'string' ? Number(v) : NaN));
  if (nums.some(n => !Number.isFinite(n))) return undefined;

  const yMin = Math.round(Math.max(0, Math.min(1000, nums[0])));
  const xMin = Math.round(Math.max(0, Math.min(1000, nums[1])));
  const yMax = Math.round(Math.max(0, Math.min(1000, nums[2])));
  const xMax = Math.round(Math.max(0, Math.min(1000, nums[3])));

  if (yMin >= yMax || xMin >= xMax) return undefined;
  if (yMax - yMin < 10 || xMax - xMin < 10) return undefined;

  return [yMin, xMin, yMax, xMax];
}

export function sanitizeUserHint(raw: unknown): string {
  return cleanSingleLine(raw, 160);
}

export function sanitizeVisibleIngredients(raw: unknown): string[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    const cleaned = cleanSingleLine(item, 40);
    if (!cleaned) continue;
    const key = cleaned.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(cleaned);
    if (out.length >= 5) break;
  }
  return out.length > 0 ? out : undefined;
}

export function sanitizeCookingStyle(raw: unknown): string | undefined {
  const cleaned = cleanSingleLine(raw, 32);
  return cleaned || undefined;
}

/**
 * Extracts and parses a JSON object from raw text, fenced ```json blocks, or mixed prose+JSON output
 * (useful when combining Google Search grounding tools with JSON responses).
 */
export function parseJsonObjectFromText(text: string): Record<string, unknown> | null {
  if (typeof text !== 'string') return null;
  const trimmed = text.trim();
  if (!trimmed) return null;

  const tryParse = (candidate: string): Record<string, unknown> | null => {
    try {
      const parsed = JSON.parse(candidate);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
    } catch {
      // Ignore invalid JSON candidate
    }
    return null;
  };

  const direct = tryParse(trimmed);
  if (direct) return direct;

  const fenceMatch = /```(?:json)?\s*([\s\S]*?)```/i.exec(trimmed);
  if (fenceMatch && fenceMatch[1]) {
    const fenced = tryParse(fenceMatch[1].trim());
    if (fenced) return fenced;
  }

  const firstBrace = trimmed.indexOf('{');
  const lastBrace = trimmed.lastIndexOf('}');
  if (firstBrace >= 0 && lastBrace > firstBrace) {
    return tryParse(trimmed.slice(firstBrace, lastBrace + 1));
  }

  return null;
}

export function sanitizeNutritionLabelPayload(raw: unknown): NutritionLabelScanResult {
  const obj = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const productName = cleanSingleLine(obj.productName, 120);
  const brand = cleanSingleLine(obj.brand, 60) || undefined;
  const servingSizeText = cleanSingleLine(obj.servingSizeText, 80) || '1 serving';
  const notes = cleanSingleLine(obj.notes, 180) || undefined;

  const caloriesRaw =
    typeof obj.calories === 'number'
      ? obj.calories
      : typeof obj.calories === 'string'
        ? Number(obj.calories)
        : NaN;
  const hasValidCalories = Number.isFinite(caloriesRaw) && caloriesRaw >= 0;
  const found = Boolean(obj.found !== false && hasValidCalories && (productName || caloriesRaw > 0));

  const optionalRounded = (val: unknown, max: number): number | undefined => {
    const n = typeof val === 'number' ? val : typeof val === 'string' ? Number(val) : NaN;
    if (!Number.isFinite(n) || n < 0) return undefined;
    return round1(Math.min(max, n));
  };

  const servingsPerContainer = (() => {
    const n =
      typeof obj.servingsPerContainer === 'number'
        ? obj.servingsPerContainer
        : typeof obj.servingsPerContainer === 'string'
          ? Number(obj.servingsPerContainer)
          : NaN;
    if (!Number.isFinite(n) || n < 0.25) return undefined;
    return round1(Math.min(200, n));
  })();

  if (!found) {
    return {
      found: false,
      productName: productName || '',
      servingSizeText,
      calories: 0,
      protein: 0,
      carbs: 0,
      fat: 0,
      confidence: 0,
      notes
    };
  }

  return {
    found: true,
    productName: productName || 'Packaged product',
    ...(brand ? { brand } : {}),
    servingSizeText,
    ...(servingsPerContainer !== undefined ? { servingsPerContainer } : {}),
    calories: Math.round(clampFinite(caloriesRaw, 0, 5000, 0)),
    protein: round1(clampFinite(obj.protein, 0, 500, 0)),
    carbs: round1(clampFinite(obj.carbs, 0, 500, 0)),
    fat: round1(clampFinite(obj.fat, 0, 500, 0)),
    ...(optionalRounded(obj.sugar, 500) !== undefined ? { sugar: optionalRounded(obj.sugar, 500) } : {}),
    ...(optionalRounded(obj.fiber, 500) !== undefined ? { fiber: optionalRounded(obj.fiber, 500) } : {}),
    ...(optionalRounded(obj.sodiumMg, 20000) !== undefined
      ? { sodiumMg: Math.round(clampFinite(obj.sodiumMg, 0, 20000, 0)) }
      : {}),
    confidence: round1(clampFinite(obj.confidence, 0, 1, 0.7)),
    ...(notes ? { notes } : {})
  };
}

export function sanitizeMenuScanPayload(
  raw: unknown,
  catalog: FoodItemTemplate[]
): MenuScanResult {
  const obj = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const allowedSources = new Set(['menu', 'ingredients', 'board', 'unknown']);
  const rawSource = typeof obj.sourceType === 'string' ? obj.sourceType.trim().toLowerCase() : 'unknown';
  const sourceType = (allowedSources.has(rawSource) ? rawSource : 'unknown') as MenuScanResult['sourceType'];
  const summary = cleanSingleLine(obj.summary, 200) || undefined;
  const rawItems = Array.isArray(obj.items) ? obj.items.slice(0, 8) : [];

  const catalogById = new Map<string, FoodItemTemplate>();
  for (const food of catalog) catalogById.set(food.id, food);

  const items: MenuScanItem[] = [];
  for (const entry of rawItems) {
    if (!entry || typeof entry !== 'object') continue;
    const rec = entry as Record<string, unknown>;
    const name = cleanSingleLine(rec.name, 90);
    if (!name) continue;
    const category = cleanSingleLine(rec.category, 40) || 'Other';
    const servingSizeText = cleanSingleLine(rec.servingSizeText, 60) || '1 serving';
    const prepHint = cleanSingleLine(rec.prepHint, 40) || undefined;

    const rawCandidate: RawGeminiDetectedFood = {
      detectedName: name,
      confidence: 0.85,
      category,
      suggestedPortionLabel: servingSizeText,
      estimatedCalories: clampFinite(rec.estimatedCalories, 0, 2500, 0),
      estimatedProtein: round1(clampFinite(rec.estimatedProtein, 0, 200, 0)),
      estimatedCarbs: round1(clampFinite(rec.estimatedCarbs, 0, 350, 0)),
      estimatedFat: round1(clampFinite(rec.estimatedFat, 0, 180, 0))
    };

    const [matched] = matchDetectedFoodsToCatalog([rawCandidate], catalog);
    const catalogFood =
      matched?.matched && matched.matchedFoodId ? catalogById.get(matched.matchedFoodId) : undefined;

    if (catalogFood) {
      items.push({
        name: catalogFood.name,
        category: catalogFood.category || category,
        servingSizeText: catalogFood.servingSizeText || servingSizeText,
        calories: Math.round(catalogFood.calories),
        protein: round1(catalogFood.protein),
        carbs: round1(catalogFood.carbs),
        fat: round1(catalogFood.fat),
        ...(prepHint || catalogFood.preparationMethod
          ? { prepHint: prepHint || catalogFood.preparationMethod }
          : {}),
        matched: true,
        matchedFoodId: catalogFood.id,
        matchedFoodName: catalogFood.name,
        isEstimate: true
      });
    } else {
      items.push({
        name,
        category,
        servingSizeText,
        calories: Math.round(clampFinite(rec.estimatedCalories, 0, 2500, 0)),
        protein: round1(clampFinite(rec.estimatedProtein, 0, 200, 0)),
        carbs: round1(clampFinite(rec.estimatedCarbs, 0, 350, 0)),
        fat: round1(clampFinite(rec.estimatedFat, 0, 180, 0)),
        ...(prepHint ? { prepHint } : {}),
        matched: false,
        isEstimate: true
      });
    }
  }

  return {
    sourceType,
    ...(summary ? { summary } : {}),
    items
  };
}

/**
 * Extracts verified, deduplicated HTTPS citation links from Gemini Google Search grounding metadata.
 */
export function extractGroundingSources(response: any): GroundingSourceLink[] {
  const chunks = response?.candidates?.[0]?.groundingMetadata?.groundingChunks;
  if (!Array.isArray(chunks)) return [];

  const seen = new Set<string>();
  const sources: GroundingSourceLink[] = [];

  for (const chunk of chunks) {
    const uriRaw = chunk?.web?.uri;
    if (typeof uriRaw !== 'string') continue;
    const uri = uriRaw.trim();
    if (!uri.startsWith('https://')) continue;
    try {
      const parsed = new URL(uri);
      if (parsed.protocol !== 'https:') continue;
      const canonical = parsed.toString();
      if (seen.has(canonical)) continue;
      seen.add(canonical);
      const title = cleanSingleLine(chunk?.web?.title, 80) || parsed.hostname;
      sources.push({ title, uri: canonical });
      if (sources.length >= 5) break;
    } catch {
      // Ignore malformed URIs
    }
  }

  return sources;
}

export function sanitizeGroundedFoodLookup(
  raw: unknown,
  sources: GroundingSourceLink[],
  queries?: unknown
): GroundedFoodLookupResult {
  const obj = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const name = cleanSingleLine(obj.name, 100);
  const servingSizeText = cleanSingleLine(obj.servingSizeText, 80) || '1 standard serving';
  const summary = cleanSingleLine(obj.summary, 220) || undefined;

  const caloriesRaw =
    typeof obj.calories === 'number'
      ? obj.calories
      : typeof obj.calories === 'string'
        ? Number(obj.calories)
        : NaN;
  const found = Boolean(obj.found !== false && name && Number.isFinite(caloriesRaw) && caloriesRaw >= 0);

  const searchQueries = Array.isArray(queries)
    ? queries
        .map(q => cleanSingleLine(q, 80))
        .filter(Boolean)
        .slice(0, 4)
    : [];

  const optionalNum = (val: unknown, max: number): number | undefined => {
    const n = typeof val === 'number' ? val : typeof val === 'string' ? Number(val) : NaN;
    if (!Number.isFinite(n) || n < 0) return undefined;
    return round1(Math.min(max, n));
  };

  if (!found) {
    return {
      found: false,
      name: name || '',
      servingSizeText,
      calories: 0,
      protein: 0,
      carbs: 0,
      fat: 0,
      ...(summary ? { summary } : {}),
      sources: sources.slice(0, 5),
      searchQueries,
      isEstimate: true
    };
  }

  return {
    found: true,
    name,
    servingSizeText,
    calories: Math.round(clampFinite(caloriesRaw, 0, 5000, 0)),
    protein: round1(clampFinite(obj.protein, 0, 500, 0)),
    carbs: round1(clampFinite(obj.carbs, 0, 500, 0)),
    fat: round1(clampFinite(obj.fat, 0, 500, 0)),
    ...(optionalNum(obj.sugar, 500) !== undefined ? { sugar: optionalNum(obj.sugar, 500) } : {}),
    ...(optionalNum(obj.fiber, 500) !== undefined ? { fiber: optionalNum(obj.fiber, 500) } : {}),
    ...(summary ? { summary } : {}),
    sources: sources.slice(0, 5),
    searchQueries,
    isEstimate: true
  };
}

const UNSAFE_MEDICAL_PATTERN = /\b(diagnos(?:e|is|ed)|prescrib(?:e|ed|ing)|cure(?:s|d)?|treat(?:s|ed|ment)?\s+(?:diabetes|hypertension|cancer|disease)|stop taking (?:your )?medication)\b/i;

export function sanitizeVisualQaAnswer(rawText: string, lang: 'en' | 'fr' = 'en'): string {
  if (typeof rawText !== 'string') return '';
  const cleaned = rawText
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/\*\*/g, '')
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return '';
  if (UNSAFE_MEDICAL_PATTERN.test(cleaned)) {
    return lang === 'fr'
      ? 'Je peux uniquement décrire ce qui est visible sur votre assiette et proposer des idées alimentaires générales (pas d’avis médical).'
      : 'I can only describe what is visible on your plate and share general everyday food ideas (not medical advice).';
  }
  return cleaned.length > 480 ? `${cleaned.slice(0, 477).trimEnd()}...` : cleaned;
}

export function sanitizeParsedMealText(
  raw: unknown,
  catalog: FoodItemTemplate[]
): ParsedMealTextResult {
  const obj = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const rawItems = Array.isArray(obj.items) ? obj.items.slice(0, 6) : [];
  const catalogById = new Map<string, FoodItemTemplate>();
  for (const food of catalog) catalogById.set(food.id, food);

  const items: ParsedMealItem[] = [];
  for (const entry of rawItems) {
    if (!entry || typeof entry !== 'object') continue;
    const rec = entry as Record<string, unknown>;
    const name = cleanSingleLine(rec.name, 90);
    if (!name) continue;
    const quantityMultiplier = round1(clampFinite(rec.quantityMultiplier, 0.25, 10, 1));
    const servingLabel = cleanSingleLine(rec.servingLabel, 60) || '1 serving';

    const rawCandidate: RawGeminiDetectedFood = {
      detectedName: name,
      confidence: 0.9,
      suggestedPortionLabel: servingLabel,
      estimatedCalories: clampFinite(rec.estimatedCalories, 0, 2500, 0),
      estimatedProtein: round1(clampFinite(rec.estimatedProtein, 0, 200, 0)),
      estimatedCarbs: round1(clampFinite(rec.estimatedCarbs, 0, 350, 0)),
      estimatedFat: round1(clampFinite(rec.estimatedFat, 0, 180, 0))
    };

    const [matched] = matchDetectedFoodsToCatalog([rawCandidate], catalog);
    const catalogFood =
      matched?.matched && matched.matchedFoodId ? catalogById.get(matched.matchedFoodId) : undefined;

    if (catalogFood) {
      items.push({
        name: catalogFood.name,
        quantityMultiplier,
        servingLabel: catalogFood.servingSizeText || servingLabel,
        calories: Math.round(catalogFood.calories * quantityMultiplier),
        protein: round1(catalogFood.protein * quantityMultiplier),
        carbs: round1(catalogFood.carbs * quantityMultiplier),
        fat: round1(catalogFood.fat * quantityMultiplier),
        matched: true,
        matchedFoodId: catalogFood.id,
        matchedFoodName: catalogFood.name,
        isEstimate: true
      });
    } else {
      items.push({
        name,
        quantityMultiplier,
        servingLabel,
        calories: Math.round(clampFinite(rec.estimatedCalories, 0, 2500, 0) * quantityMultiplier),
        protein: round1(clampFinite(rec.estimatedProtein, 0, 200, 0) * quantityMultiplier),
        carbs: round1(clampFinite(rec.estimatedCarbs, 0, 350, 0) * quantityMultiplier),
        fat: round1(clampFinite(rec.estimatedFat, 0, 180, 0) * quantityMultiplier),
        matched: false,
        isEstimate: true
      });
    }
  }

  return {
    found: items.length > 0,
    items
  };
}
