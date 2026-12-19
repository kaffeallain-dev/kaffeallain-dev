import { FoodItemTemplate } from '../../../../types';
import { FoodKnowledge } from '../../../../nutrition/knowledge/types/FoodKnowledge';
import { RecognizedItemDetails } from './FoodRecognitionPipelineTypes';
import {
  calculateGramScaledNutrients,
  GramScaledNutritionResult,
  parseServingGrams
} from '../../../../lib/nutritionScaling';

/**
 * Explicit mapping of composite/combo dishes in the MboaFit catalogue to their
 * constituent component IDs so composite dishes and their components cannot be counted together.
 */
export const COMPOSITE_COMPONENT_MAP: Record<string, string[]> = {
  cp2: ['st15', 'sp11'], // Rice and Stew -> Rice (White, Boiled), Tomato Stew
  cp9: ['st15'], // Rice and Beans -> Rice (White, Boiled) (+ beans via token check)
  cp11: ['sp2', 'st1'], // Eru and Water Fufu -> Eru, Water Fufu
  cp12: ['sp1', 'td5', 'st10', 'st11'], // Ndole and Plantain -> Ndolé, Ndole with Meat, Plantains
  td5: ['sp1'], // Ndole with Meat -> Ndolé
  cp6: ['st10', 'st11'], // Beans and Plantain -> Plantains
  bf4: ['sf5'], // Puff Puff and Beans -> Puff Puff
  cp18: ['bf2', 'sf5'], // Pap and Puff Puff -> Pap, Puff Puff
  cp16: ['bf10', 'bf11'], // Beans and Bread (Haricot-Pain) -> Baguette, Butter Bread
  bf1: ['bf10', 'bf7', 'bf8', 'pr10'], // Bread and Omelette -> Baguette, Eggs
  bf5: ['bf10'], // Tea and Bread -> Baguette
  bf9: ['bf10'], // Hot Chocolate and Bread -> Baguette
  bf13: ['bf10', 'pr11'], // Sardine and Bread -> Baguette, Canned Sardines
  cp21: ['fr6', 'bf10'], // Avocado and Bread -> Avocado, Baguette
  cp1: ['bf7', 'bf8', 'pr10'], // Indomie and Egg -> Eggs
  cp5: ['sp11'], // Spaghetti and Stew -> Tomato Stew
  cp8: ['st14', 'bf7', 'bf8', 'pr10'], // Mashed Potatoes and Eggs -> Irish Potatoes, Eggs
  cp10: ['st4', 'sf9', 'sn2'], // Garri and Groundnut -> Garri, Groundnuts
  sf4: ['st10', 'st11', 'fr9'], // Roasted Plantain with Plum -> Plantains, African Plum
  cp17: ['bf7', 'bf8', 'pr10'], // Spaghetti Omelette -> Eggs
  'comp-gari-eru': ['st4', 'sp2'] // Gari & Eru -> Garri, Eru
};

export interface CompositeComponentConflict {
  compositeId: string;
  compositeName: string;
  componentId: string;
  componentName: string;
}

function normalizeBaseToken(name: string): string {
  return (name || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractCompositeClauses(name: string): string[] {
  const cleaned = normalizeBaseToken(name);
  if (!/\b(and|with|et|avec)\b|&/.test(cleaned)) return [];
  return cleaned
    .split(/\s*(?:\band\b|\bwith\b|\bet\b|\bavec\b|&)\s*/i)
    .map(part => part.trim())
    .filter(part => part.length >= 3);
}

function isDirectComponentOfComposite(
  composite: FoodItemTemplate,
  component: FoodItemTemplate
): boolean {
  if (!composite || !component || composite.id === component.id) return false;

  const mappedComponents = COMPOSITE_COMPONENT_MAP[composite.id];
  if (mappedComponents && mappedComponents.includes(component.id)) {
    return true;
  }

  // Dynamic check for any composite / combo dish with explicit "and"/"with"/"&" clauses
  const clauses = extractCompositeClauses(composite.name);
  if (clauses.length < 2) return false;

  // Component itself should not be another multi-part combo unless explicitly mapped above
  if (extractCompositeClauses(component.name).length >= 2) return false;

  const compBase = normalizeBaseToken(component.name);
  const compAliases = (component.aliases || []).map(normalizeBaseToken);
  const compTokens = [compBase, ...compAliases].filter(t => t.length >= 3);

  return clauses.some(clause =>
    compTokens.some(token => {
      if (token === clause) return true;
      // Match singular/plural base (e.g., "plantain" vs "plantains", "egg" vs "eggs", "stew" vs "tomato stew")
      const singularClause = clause.endsWith('s') ? clause.slice(0, -1) : clause;
      const singularToken = token.endsWith('s') ? token.slice(0, -1) : token;
      if (singularClause === singularToken && singularClause.length >= 3) return true;
      if (token.endsWith(` ${clause}`) || token.startsWith(`${clause} `)) return true;
      return false;
    })
  );
}

/**
 * Checks whether selecting `candidateId` conflicts with any food ID already in `otherFoodIds`
 * by combining a composite dish and one of its components (preventing double counting).
 */
export function findCompositeComponentConflict(
  candidateId: string,
  otherFoodIds: string[],
  catalog: FoodItemTemplate[]
): CompositeComponentConflict | null {
  const candidate = catalog.find(f => f.id === candidateId);
  if (!candidate) return null;

  for (const otherId of otherFoodIds) {
    if (!otherId || otherId === candidateId) continue;
    const other = catalog.find(f => f.id === otherId);
    if (!other) continue;

    if (isDirectComponentOfComposite(candidate, other)) {
      return {
        compositeId: candidate.id,
        compositeName: candidate.name,
        componentId: other.id,
        componentName: other.name
      };
    }
    if (isDirectComponentOfComposite(other, candidate)) {
      return {
        compositeId: other.id,
        compositeName: other.name,
        componentId: candidate.id,
        componentName: candidate.name
      };
    }
  }

  return null;
}

/**
 * Finds all composite-vs-component overlap conflicts across currently matched scan items.
 */
export function findCompositeConflictsInItems(
  items: RecognizedItemDetails[],
  catalog: FoodItemTemplate[]
): Array<CompositeComponentConflict & { indexA: number; indexB: number }> {
  const conflicts: Array<CompositeComponentConflict & { indexA: number; indexB: number }> = [];
  for (let i = 0; i < items.length; i++) {
    const idA = items[i]?.nutritionStatus === 'matched' ? items[i]?.foodKnowledge?.id : null;
    if (!idA) continue;
    for (let j = i + 1; j < items.length; j++) {
      const idB = items[j]?.nutritionStatus === 'matched' ? items[j]?.foodKnowledge?.id : null;
      if (!idB) continue;
      const conflict = findCompositeComponentConflict(idA, [idB], catalog);
      if (conflict) {
        conflicts.push({ ...conflict, indexA: i, indexB: j });
      }
    }
  }
  return conflicts;
}

/**
 * Determines whether a recognized scan item is a strong, unambiguous canonical catalogue match
 * eligible for immediate preselection in scan review (still requiring explicit portion confirmation
 * and explicit save, and never inferring grams from a photo).
 */
export function isStrongUnambiguousCanonicalMatch(
  item: RecognizedItemDetails,
  allItems: RecognizedItemDetails[],
  catalog: FoodItemTemplate[]
): { isStrong: boolean; catalogFood: FoodItemTemplate | null } {
  if (!item || !item.match) return { isStrong: false, catalogFood: null };
  if (item.match.decision !== 'HIGH_CONFIDENCE') return { isStrong: false, catalogFood: null };
  if (!item.match.foodKnowledgeId) return { isStrong: false, catalogFood: null };

  const isCanonicalMatchType =
    item.match.matchType === 'EXACT_NAME' || item.match.matchType === 'EXACT_ALIAS';
  if (!isCanonicalMatchType) return { isStrong: false, catalogFood: null };

  const visionConfidence = item.detectionConfidence ?? item.match.visionConfidence ?? 0;
  const matchConfidence = item.match.matchConfidence ?? 0;
  if (visionConfidence < 0.85 || matchConfidence < 0.8) {
    return { isStrong: false, catalogFood: null };
  }

  const catalogFood = catalog.find(f => f.id === item.match.foodKnowledgeId) || null;
  if (!catalogFood) return { isStrong: false, catalogFood: null };

  // Do NOT auto-preselect if another detected item on the same plate could form a composite/component overlap
  // (e.g. separate "white rice" + "stewed beans", or "rice and stew" + "white rice").
  const otherCandidateIds = allItems
    .filter(other => other !== item)
    .flatMap(other => [
      other.match?.foodKnowledgeId,
      ...(other.match?.fallbackSuggestions || []).map(s => s.foodKnowledgeId)
    ])
    .filter((id): id is string => Boolean(id));

  if (findCompositeComponentConflict(catalogFood.id, otherCandidateIds, catalog)) {
    return { isStrong: false, catalogFood: null };
  }

  return { isStrong: true, catalogFood };
}

/**
 * Converts a MboaFit catalogue FoodItemTemplate into the FoodKnowledge shape
 * used by the vision/recommendation pipeline while preserving its documented serving basis.
 */
export function mapCatalogFoodToKnowledge(knowledge: FoodItemTemplate): FoodKnowledge {
  const goalCompatibility: Record<string, { level: 'Excellent' | 'Moderate' | 'Poor'; reason: string }> =
    knowledge.goalCompatibility ? { ...knowledge.goalCompatibility } : {};
  return {
    id: knowledge.id,
    name: knowledge.name,
    aliases: knowledge.aliases || [],
    searchKeywords: [],
    category: knowledge.category || 'Other',
    mealType: ['Lunch', 'Dinner'],
    country: 'Cameroon',
    regions: [],
    servingSizes: { medium: knowledge.servingSizeText || '1 serving' },
    nutrition: {
      calories: knowledge.calories,
      protein: knowledge.protein,
      carbohydrates: knowledge.carbs,
      fat: knowledge.fat,
      fiber: knowledge.fiber || 0,
      sugar: knowledge.sugar || 0,
      sodium: knowledge.sodium || 0
    },
    foodIntelligence: { concerns: knowledge.concerns || [] },
    goalCompatibility,
    scores: {
      healthScore: (() => {
        const raw = knowledge.healthScore;
        if (typeof raw !== 'number' || !Number.isFinite(raw)) return 7;
        const normalized = raw > 10 ? raw / 10 : raw;
        return Math.max(1, Math.min(10, Math.round(normalized * 10) / 10));
      })(),
      satietyScore: (() => {
        const raw = knowledge.satietyScore;
        if (typeof raw !== 'number' || !Number.isFinite(raw)) return 7;
        const normalized = raw > 10 ? raw / 10 : raw;
        return Math.max(1, Math.min(10, Math.round(normalized * 10) / 10));
      })()
    },
    foodRelationships: { betterAlternatives: knowledge.alternatives || [] },
    aiCoaching: []
  } as unknown as FoodKnowledge;
}

/**
 * Builds a confirmable FoodKnowledge representation for an uncatalogued food/drink
 * estimate (e.g., detected item or Open Food Facts barcode product not yet in commonFoods).
 * Uses explicit serving-unit metadata so nutrition scales transparently on user confirmation.
 */
export function buildUncataloguedFoodKnowledge(
  name: string,
  estimate: {
    portionLabel: string;
    calories: number;
    protein: number;
    carbs: number;
    fat: number;
  },
  options?: { id?: string; category?: string }
): FoodKnowledge {
  const safeName = (name || 'Detected item').trim();
  const slug = safeName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'item';
  return {
    id: options?.id || `est-${slug}`,
    name: safeName,
    aliases: [],
    searchKeywords: [],
    category: options?.category || 'Estimated',
    mealType: ['Lunch', 'Dinner', 'Snacks'],
    country: 'Cameroon',
    regions: [],
    servingSizes: { medium: estimate.portionLabel || '1 standard serving' },
    nutrition: {
      calories: Math.max(0, Math.round(estimate.calories || 0)),
      protein: Math.max(0, Math.round((estimate.protein || 0) * 10) / 10),
      carbohydrates: Math.max(0, Math.round((estimate.carbs || 0) * 10) / 10),
      fat: Math.max(0, Math.round((estimate.fat || 0) * 10) / 10),
      fiber: 0,
      sugar: 0,
      sodium: 0
    },
    foodIntelligence: { concerns: [] },
    goalCompatibility: {},
    scores: { healthScore: 6, satietyScore: 6 },
    foodRelationships: { betterAlternatives: [] },
    aiCoaching: []
  } as unknown as FoodKnowledge;
}

/**
 * Computes canonical gram-scaled nutrition for a confirmed scan item using its documented
 * serving/100g gram basis (or explicit user-supplied reference serving weight when missing).
 */
export function getScanItemNutrition(item: RecognizedItemDetails): GramScaledNutritionResult {
  if (!item.foodKnowledge || !item.foodKnowledge.nutrition) {
    return { valid: false, error: 'INVALID_NUTRIENTS' };
  }

  const n = item.foodKnowledge.nutrition;
  return calculateGramScaledNutrients(
    {
      calories: n.calories,
      protein: n.protein,
      carbs: n.carbohydrates,
      fat: n.fat,
      fiber: n.fiber,
      sugar: n.sugar,
      sodium: n.sodium,
      potassium: n.potassium,
      calcium: n.calcium,
      iron: n.iron,
      vitaminC: n.vitaminC,
      vitaminA: n.vitaminA,
      servingSizeText: item.foodKnowledge.servingSizes?.medium
    },
    item.estimatedPortion.estimatedWeight,
    item.estimatedPortion.referenceServingGrams
  );
}

/**
 * Returns true ONLY if the user has explicitly confirmed BOTH the food identity
 * AND a valid positive finite portion with a valid nutrient scaling basis.
 */
export function isScanItemReadyForLogging(item: RecognizedItemDetails): boolean {
  if (item.nutritionStatus !== 'matched' || !item.foodKnowledge) {
    return false;
  }
  if (!item.estimatedPortion.isConfirmed) {
    return false;
  }
  return getScanItemNutrition(item).valid;
}

/**
 * Extracts plausible catalogue components from a mixed dish label (e.g. "Rice And Beans With Sausage")
 * purely as user-selectable options in the split/choose panel — never auto-selected or silently substituted.
 */
export function findRelatedCatalogComponents(
  detectedLabel: string,
  catalog: FoodItemTemplate[],
  maxResults: number = 6
): { matches: FoodItemTemplate[]; unmatchedTerms: string[] } {
  const cleaned = (detectedLabel || '').toLowerCase().trim();
  if (!cleaned) return { matches: [], unmatchedTerms: [] };

  const stopWords = new Set(['with', 'and', 'et', 'avec', 'de', 'du', 'des', 'la', 'le', 'les', 'au', 'aux', 'of', 'in', 'on', 'a', 'the', 'plate', 'bowl', 'dish', 'meal', 'served']);

  // Split by common mixed-dish separators ("with", "avec", ",", "+", "&")
  const clauses = cleaned
    .split(/\s*(?:,|\+|&|\bwith\b|\bavec\b)\s*/i)
    .map(c => c.trim())
    .filter(Boolean);

  const subTerms = cleaned
    .split(/\s*(?:,|\+|&|\bwith\b|\bavec\b|\band\b|\bet\b)\s*/i)
    .map(c => c.trim())
    .filter(t => t.length >= 3 && !stopWords.has(t));

  const seenIds = new Set<string>();
  const matches: FoodItemTemplate[] = [];

  const tryAdd = (food: FoodItemTemplate) => {
    if (!seenIds.has(food.id) && matches.length < maxResults) {
      seenIds.add(food.id);
      matches.push(food);
    }
  };

  // First check full clauses (e.g. "rice and beans" in "rice and beans with sausage")
  for (const clause of clauses) {
    for (const food of catalog) {
      const nameLower = food.name.toLowerCase();
      const aliasHit = (food.aliases || []).some(a => a.toLowerCase() === clause);
      if (nameLower === clause || aliasHit) {
        tryAdd(food);
      }
    }
  }

  // Next check individual terms against catalogue names/aliases
  const unmatchedTerms: string[] = [];
  for (const term of subTerms) {
    const termMatches = catalog.filter(food => {
      const nameLower = food.name.toLowerCase();
      if (nameLower === term || nameLower.startsWith(`${term} `) || nameLower.startsWith(`${term} (`)) {
        return true;
      }
      return (food.aliases || []).some(a => a.toLowerCase() === term);
    });

    if (termMatches.length > 0) {
      // Prioritize items with documented gram weights first
      termMatches
        .sort((a, b) => (parseServingGrams(b.servingSizeText) ? 1 : 0) - (parseServingGrams(a.servingSizeText) ? 1 : 0))
        .slice(0, 2)
        .forEach(tryAdd);
    } else {
      // Check if term is already covered by a matched combo (e.g. "beans" covered by "Rice and Beans")
      const coveredByCombo = matches.some(m => m.name.toLowerCase().includes(term));
      if (!coveredByCombo) {
        unmatchedTerms.push(term);
      }
    }
  }

  return { matches, unmatchedTerms };
}
