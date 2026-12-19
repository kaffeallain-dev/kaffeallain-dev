import type { FoodItemTemplate } from '../../../types';
import type {
  GroundedFoodLookupResult,
  MenuScanItem,
  MenuScanResult,
  NutritionLabelScanResult,
  ParsedMealItem,
  ParsedMealTextResult
} from '../../../server/googleVisualHelpers';

export type {
  GroundedFoodLookupResult,
  MenuScanItem,
  MenuScanResult,
  NutritionLabelScanResult,
  ParsedMealItem,
  ParsedMealTextResult
};

export interface VisualCapabilitiesResponse {
  ok: boolean;
  geminiConfigured: boolean;
  primaryModel: string;
  fallbackModel: string;
  features: {
    spatialBoxes: boolean;
    labelOcr: boolean;
    menuScan: boolean;
    googleSearchGrounding: boolean;
    visualQa: boolean;
    mealTextParser: boolean;
  };
}

function buildVisualHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json'
  };
  try {
    const internalSecret =
      typeof import.meta !== 'undefined' && (import.meta as any).env?.VITE_INTERNAL_API_SECRET
        ? String((import.meta as any).env.VITE_INTERNAL_API_SECRET).trim()
        : '';
    if (internalSecret) {
      headers['x-internal-api-secret'] = internalSecret;
    }
  } catch {
    // Ignore env access outside Vite
  }
  return headers;
}

export function extractBase64Payload(dataUrlOrBase64: string): { base64Data: string; mimeType: string } {
  if (!dataUrlOrBase64) return { base64Data: '', mimeType: 'image/jpeg' };
  const match = /^data:(image\/[a-zA-Z0-9.+-]+);base64,(.*)$/s.exec(dataUrlOrBase64);
  if (match) {
    return { mimeType: match[1], base64Data: match[2] };
  }
  const idx = dataUrlOrBase64.indexOf(',');
  if (idx >= 0) {
    return { mimeType: 'image/jpeg', base64Data: dataUrlOrBase64.slice(idx + 1) };
  }
  return { mimeType: 'image/jpeg', base64Data: dataUrlOrBase64 };
}

export async function fetchVisualCapabilities(): Promise<VisualCapabilitiesResponse | null> {
  try {
    const res = await fetch('/api/visual/capabilities');
    if (!res.ok) return null;
    const data = await res.json();
    if (!data || typeof data.geminiConfigured !== 'boolean') return null;
    return data as VisualCapabilitiesResponse;
  } catch {
    return null;
  }
}

export async function scanNutritionLabel(params: {
  imageDataUrl: string;
  lang: 'en' | 'fr';
  signal?: AbortSignal;
}): Promise<{ ok: boolean; data?: NutritionLabelScanResult & { modelUsed?: string }; error?: string }> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return {
      ok: false,
      error:
        params.lang === 'fr'
          ? 'Hors ligne — la lecture d’étiquette nécessite une connexion.'
          : 'Offline — scanning a nutrition label requires an internet connection.'
    };
  }
  const { base64Data, mimeType } = extractBase64Payload(params.imageDataUrl);
  try {
    const res = await fetch('/api/scan-label', {
      method: 'POST',
      headers: buildVisualHeaders(),
      body: JSON.stringify({ imageBase64: base64Data, mimeType, lang: params.lang }),
      signal: params.signal
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return {
        ok: false,
        error:
          data?.error ||
          (params.lang === 'fr'
            ? 'Impossible de lire cette étiquette pour le moment.'
            : 'Could not read this nutrition label right now.')
      };
    }
    return { ok: true, data: data as NutritionLabelScanResult & { modelUsed?: string } };
  } catch (err: any) {
    if (err?.name === 'AbortError') {
      return { ok: false, error: params.lang === 'fr' ? 'Scan annulé.' : 'Scan cancelled.' };
    }
    return {
      ok: false,
      error:
        params.lang === 'fr'
          ? 'Connexion impossible au scanner d’étiquette.'
          : 'Could not connect to the label scanner.'
    };
  }
}

export async function scanVisualMenu(params: {
  imageDataUrl: string;
  lang: 'en' | 'fr';
  goal?: string | null;
  signal?: AbortSignal;
}): Promise<{ ok: boolean; data?: MenuScanResult & { modelUsed?: string }; error?: string }> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return {
      ok: false,
      error:
        params.lang === 'fr'
          ? 'Hors ligne — le scan de menu nécessite une connexion.'
          : 'Offline — menu scanning requires an internet connection.'
    };
  }
  const { base64Data, mimeType } = extractBase64Payload(params.imageDataUrl);
  try {
    const res = await fetch('/api/scan-menu', {
      method: 'POST',
      headers: buildVisualHeaders(),
      body: JSON.stringify({
        imageBase64: base64Data,
        mimeType,
        lang: params.lang,
        ...(params.goal ? { goal: params.goal } : {})
      }),
      signal: params.signal
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return {
        ok: false,
        error:
          data?.error ||
          (params.lang === 'fr'
            ? 'Impossible d’analyser ce menu pour le moment.'
            : 'Could not read this menu right now.')
      };
    }
    return { ok: true, data: data as MenuScanResult & { modelUsed?: string } };
  } catch (err: any) {
    if (err?.name === 'AbortError') {
      return { ok: false, error: params.lang === 'fr' ? 'Scan annulé.' : 'Scan cancelled.' };
    }
    return {
      ok: false,
      error:
        params.lang === 'fr'
          ? 'Connexion impossible au scanner de menu.'
          : 'Could not connect to the menu scanner.'
    };
  }
}

export async function askVisualPhotoQuestion(params: {
  imageDataUrl: string;
  question: string;
  detectedItems?: string[];
  lang: 'en' | 'fr';
  signal?: AbortSignal;
}): Promise<{ ok: boolean; answer?: string; modelUsed?: string; error?: string }> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return {
      ok: false,
      error:
        params.lang === 'fr'
          ? 'Hors ligne — les questions visuelles nécessitent une connexion.'
          : 'Offline — visual Q&A requires an internet connection.'
    };
  }
  const { base64Data, mimeType } = extractBase64Payload(params.imageDataUrl);
  try {
    const res = await fetch('/api/visual-qa', {
      method: 'POST',
      headers: buildVisualHeaders(),
      body: JSON.stringify({
        imageBase64: base64Data,
        mimeType,
        question: params.question,
        detectedItems: params.detectedItems || [],
        lang: params.lang
      }),
      signal: params.signal
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || typeof data?.answer !== 'string') {
      return {
        ok: false,
        error:
          data?.error ||
          (params.lang === 'fr'
            ? 'Impossible de répondre à cette question maintenant.'
            : 'Could not answer that question right now.')
      };
    }
    return { ok: true, answer: data.answer, modelUsed: data.modelUsed };
  } catch (err: any) {
    if (err?.name === 'AbortError') {
      return { ok: false, error: params.lang === 'fr' ? 'Requête annulée.' : 'Request cancelled.' };
    }
    return {
      ok: false,
      error:
        params.lang === 'fr'
          ? 'Erreur de connexion au service visuel.'
          : 'Network error reaching visual assistant.'
    };
  }
}

export async function lookupFoodWithGoogleSearch(params: {
  query: string;
  lang: 'en' | 'fr';
  signal?: AbortSignal;
}): Promise<{ ok: boolean; data?: GroundedFoodLookupResult & { modelUsed?: string }; error?: string }> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return {
      ok: false,
      error:
        params.lang === 'fr'
          ? 'Hors ligne — la recherche Google nécessite une connexion.'
          : 'Offline — Google Search lookup requires an internet connection.'
    };
  }
  try {
    const res = await fetch('/api/lookup-food-grounded', {
      method: 'POST',
      headers: buildVisualHeaders(),
      body: JSON.stringify({ query: params.query, lang: params.lang }),
      signal: params.signal
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return {
        ok: false,
        error:
          data?.error ||
          (params.lang === 'fr'
            ? 'Recherche Google indisponible pour le moment.'
            : 'Google Search lookup is temporarily unavailable.')
      };
    }
    return { ok: true, data: data as GroundedFoodLookupResult & { modelUsed?: string } };
  } catch (err: any) {
    if (err?.name === 'AbortError') {
      return { ok: false, error: params.lang === 'fr' ? 'Recherche annulée.' : 'Lookup cancelled.' };
    }
    return {
      ok: false,
      error:
        params.lang === 'fr'
          ? 'Erreur réseau pendant la recherche Google.'
          : 'Network error during Google Search lookup.'
    };
  }
}

export async function parseMealDescription(params: {
  text: string;
  lang: 'en' | 'fr';
  signal?: AbortSignal;
}): Promise<{ ok: boolean; data?: ParsedMealTextResult & { modelUsed?: string }; error?: string }> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return {
      ok: false,
      error:
        params.lang === 'fr'
          ? 'Hors ligne — utilisez la recherche locale.'
          : 'Offline — use local search instead.'
    };
  }
  try {
    const res = await fetch('/api/parse-meal-text', {
      method: 'POST',
      headers: buildVisualHeaders(),
      body: JSON.stringify({ text: params.text, lang: params.lang }),
      signal: params.signal
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return {
        ok: false,
        error:
          data?.error ||
          (params.lang === 'fr'
            ? 'Analyse impossible pour le moment.'
            : 'Could not parse that meal description right now.')
      };
    }
    return { ok: true, data: data as ParsedMealTextResult & { modelUsed?: string } };
  } catch (err: any) {
    if (err?.name === 'AbortError') {
      return { ok: false, error: params.lang === 'fr' ? 'Analyse annulée.' : 'Cancelled.' };
    }
    return {
      ok: false,
      error:
        params.lang === 'fr'
          ? 'Erreur réseau pendant l’analyse du repas.'
          : 'Network error parsing meal description.'
    };
  }
}

export function buildFoodTemplateFromLabel(label: NutritionLabelScanResult): FoodItemTemplate {
  return {
    id: `label-${Date.now()}`,
    name: label.brand ? `${label.productName} (${label.brand})` : label.productName,
    category: 'Custom',
    calories: Math.round(label.calories),
    protein: label.protein,
    carbs: label.carbs,
    fat: label.fat,
    ...(label.sugar !== undefined ? { sugar: label.sugar } : {}),
    ...(label.fiber !== undefined ? { fiber: label.fiber } : {}),
    ...(label.sodiumMg !== undefined ? { sodium: label.sodiumMg } : {}),
    servingSizeText: label.servingSizeText || '1 serving',
    confidenceLevel: label.confidence >= 0.8 ? 'High' : 'Medium',
    preparationNotes: label.notes || 'Scanned from Nutrition Facts label via Gemini Vision — verify before saving.'
  };
}

export function buildFoodTemplateFromGrounded(
  item: GroundedFoodLookupResult
): FoodItemTemplate {
  return {
    id: `google-search-${Date.now()}`,
    name: item.name,
    category: 'Custom',
    calories: Math.round(item.calories),
    protein: item.protein,
    carbs: item.carbs,
    fat: item.fat,
    ...(item.sugar !== undefined ? { sugar: item.sugar } : {}),
    ...(item.fiber !== undefined ? { fiber: item.fiber } : {}),
    servingSizeText: item.servingSizeText || '1 serving',
    confidenceLevel: 'Medium',
    preparationNotes:
      item.summary || 'Estimated via Google Search grounding — verify portions and label values.'
  };
}

export function buildFoodTemplateFromMenuItem(item: MenuScanItem): FoodItemTemplate {
  return {
    id: item.matchedFoodId || `menu-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: item.name,
    category: item.category || 'Other',
    calories: Math.round(item.calories),
    protein: item.protein,
    carbs: item.carbs,
    fat: item.fat,
    servingSizeText: item.servingSizeText || '1 serving',
    preparationMethod: item.prepHint,
    confidenceLevel: item.matched ? 'High' : 'Medium',
    preparationNotes: item.matched
      ? 'Matched to MboaFit catalogue from menu scan — confirm portion size.'
      : 'Estimated from visual menu/ingredient scan — confirm values before saving.'
  };
}
