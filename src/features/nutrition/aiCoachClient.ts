import type { AppLanguage } from '../../types';
import type { InsightTimeWindow } from '../../lib/RecommendationEngine';
import type { DailyCoachRecommendation, PatternDetectionResult } from './patternDetectionEngine';
import { validateAiCoachOutput } from '../../server/nutritionCoachGuards';

export interface HybridCoachResult {
  source: 'ai_enhanced' | 'deterministic_fallback';
  coach: DailyCoachRecommendation;
  fallbackReason?: 'offline' | 'timeout' | 'http_error' | 'malformed_response' | 'network_error';
}

const inFlightRequests = new Map<string, Promise<HybridCoachResult>>();

function buildRequestKey(payload: Record<string, unknown>): string {
  try {
    return JSON.stringify(payload);
  } catch {
    return String(Date.now());
  }
}

/**
 * Opt-in client for hybrid Gemini nutrition coaching (/api/nutrition-coach).
 * - NEVER auto-called on Insights open; only triggered by an explicit user tap.
 * - Sends zero PII (only aggregated deterministic counts + approved catalogue IDs).
 * - Automatically returns the deterministic local recommendation when offline, timed out,
 *   unavailable, or if the AI returns malformed/unapproved content.
 */
export async function requestHybridNutritionCoach(params: {
  patterns: PatternDetectionResult;
  goal: string | null;
  timeWindow: InsightTimeWindow;
  lang: AppLanguage;
  getIdToken?: () => Promise<string | null>;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}): Promise<HybridCoachResult> {
  const {
    patterns,
    goal,
    timeWindow,
    lang,
    getIdToken,
    timeoutMs = 7500,
    fetchImpl = typeof fetch === 'function' ? fetch : undefined
  } = params;

  const fallbackCoach = patterns.dailyCoach;

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return {
      source: 'deterministic_fallback',
      coach: fallbackCoach,
      fallbackReason: 'offline'
    };
  }

  if (!fetchImpl) {
    return {
      source: 'deterministic_fallback',
      coach: fallbackCoach,
      fallbackReason: 'network_error'
    };
  }

  const allowedFoodIds = patterns.nextMealSuggestions.slice(0, 6).map(s => s.food.id);
  const allowedIdSet = new Set(allowedFoodIds);

  const requestBody = {
    lang,
    goal,
    timeWindow,
    loggedMealsCount: patterns.loggedMealsCount,
    loggedDaysCount: patterns.loggedDaysCount,
    unloggedDaysCount: patterns.unloggedDaysCount,
    sweetenedDrinksCount: patterns.sweetenedDrinksCount,
    friedMealsCount: patterns.friedMealsCount,
    vegetableMealsCount: patterns.vegetableMealsCount,
    proteinRichMealsCount: patterns.proteinRichMealsCount,
    frequentDishes: patterns.frequentMeals.slice(0, 4).map(f => f.name),
    deterministicSummary: {
      signalType: fallbackCoach.signalType,
      whatINoticed: fallbackCoach.whatINoticed,
      whyItMatters: fallbackCoach.whyItMatters,
      oneThingToTry: fallbackCoach.oneThingToTry
    },
    allowedFoodIds
  };

  const dedupeKey = buildRequestKey(requestBody);
  const existing = inFlightRequests.get(dedupeKey);
  if (existing) return existing;

  const run = (async (): Promise<HybridCoachResult> => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json'
      };
      const secret = (import.meta as any)?.env?.VITE_INTERNAL_API_SECRET;
      if (typeof secret === 'string' && secret.trim()) {
        headers['x-internal-api-secret'] = secret.trim();
      }
      if (typeof getIdToken === 'function') {
        try {
          const token = await getIdToken();
          if (typeof token === 'string' && token.trim()) {
            headers['Authorization'] = `Bearer ${token.trim()}`;
          }
        } catch {
          // Best effort auth header attachment
        }
      }

      const res = await fetchImpl('/api/nutrition-coach', {
        method: 'POST',
        headers,
        body: JSON.stringify(requestBody),
        signal: controller.signal
      });

      if (!res.ok) {
        return {
          source: 'deterministic_fallback',
          coach: fallbackCoach,
          fallbackReason: 'http_error'
        };
      }

      let data: unknown;
      try {
        data = await res.json();
      } catch {
        return {
          source: 'deterministic_fallback',
          coach: fallbackCoach,
          fallbackReason: 'malformed_response'
        };
      }

      const validated = validateAiCoachOutput(data, allowedIdSet);
      if (!('value' in validated)) {
        return {
          source: 'deterministic_fallback',
          coach: fallbackCoach,
          fallbackReason: 'malformed_response'
        };
      }

      return {
        source: 'ai_enhanced',
        coach: {
          ...fallbackCoach,
          whatINoticed: validated.value.whatINoticed,
          whyItMatters: validated.value.whyItMatters,
          oneThingToTry: validated.value.oneThingToTry,
          recommendedFoodId: validated.value.recommendedFoodId || fallbackCoach.recommendedFoodId
        }
      };
    } catch (err: any) {
      const isAbort = err?.name === 'AbortError';
      return {
        source: 'deterministic_fallback',
        coach: fallbackCoach,
        fallbackReason: isAbort ? 'timeout' : 'network_error'
      };
    } finally {
      clearTimeout(timer);
      inFlightRequests.delete(dedupeKey);
    }
  })();

  inFlightRequests.set(dedupeKey, run);
  return run;
}
