import type { AppLanguage, ConsumptionRecord, FoodItemTemplate, UserProfile } from '../../types';
import { commonFoods } from '../../data/foodDatabase';
import { RecommendationEngine, type InsightTimeWindow } from '../../lib/RecommendationEngine';
import { toLocalDateKey, shiftLocalDateKey } from '../../lib/dateUtils';
import type { PersonalNutritionEvaluation } from './nutritionIntelligenceEngine';

export type PatternCategory =
  | 'frequent_meal'
  | 'sugary_drinks'
  | 'vegetables'
  | 'protein'
  | 'fried_foods'
  | 'portions'
  | 'consistency'
  | 'shift'
  | 'completed_days';

export interface FoodPatternCard {
  id: string;
  category: PatternCategory;
  title: string;
  shortMetric: string;
  detail: string;
  /** 0..1 visual bar ratio for clean UI rendering */
  ratio: number;
  tone: 'emerald' | 'amber' | 'sky' | 'neutral';
}

export interface DailyCoachRecommendation {
  id: string;
  signalType:
    | 'sugary_drinks'
    | 'fried_balance'
    | 'protein_boost'
    | 'greens_variety'
    | 'consistent_logging'
    | 'repeated_dish'
    | 'completed_day_pace'
    | 'gentle_start';
  whatINoticed: string;
  whyItMatters: string;
  oneThingToTry: string;
  recommendedFoodId?: string;
}

export interface NextMealSuggestionItem {
  food: FoodItemTemplate;
  suggestedServing: string;
  estimatedCalories: number;
  protein: number;
  carbs: number;
  fat: number;
  reason: string;
  tags: string[];
}

export interface PatternDetectionResult {
  timeWindow: InsightTimeWindow;
  windowDays: number;
  loggedMealsCount: number;
  loggedDaysCount: number;
  unloggedDaysCount: number;
  frequentMeals: Array<{ name: string; count: number; avgCalories: number }>;
  sweetenedDrinksCount: number;
  sweetenedDrinkDaysCount: number;
  vegetableMealsCount: number;
  proteinRichMealsCount: number;
  friedMealsCount: number;
  largePortionCount: number;
  completedDaysCount: number;
  longestLoggedRun: number;
  patterns: FoodPatternCard[];
  dailyCoach: DailyCoachRecommendation;
  nextMealSuggestions: NextMealSuggestionItem[];
}

const SWEETENED_DRINK_KEYWORDS = [
  'coca-cola',
  'coca cola',
  'coke',
  'fanta',
  'sprite',
  'top ',
  'top grenadine',
  'top ananas',
  'top orange',
  'top pamplemousse',
  'planet',
  'djino',
  'vimto',
  'malta',
  'maltina',
  'soda',
  'sweetened',
  'jus sucré',
  'boisson sucrée',
  'ginger beer',
  'energy drink',
  'red bull'
];

const UNSWEETENED_OR_ZERO_KEYWORDS = [
  'zero',
  'zéro',
  'diet',
  'light',
  'sugar free',
  'sans sucre',
  'water',
  'eau',
  'unsweetened'
];

const PORK_KEYWORDS = ['pork', 'porc', 'bacon', 'ham', 'jambon', 'sausage', 'saucisse'];
const MEAT_FISH_KEYWORDS = [
  'beef',
  'boeuf',
  'bœuf',
  'chicken',
  'poulet',
  'fish',
  'poisson',
  'mackerel',
  'maquereau',
  'tilapia',
  'goat',
  'chèvre',
  'pork',
  'porc',
  'meat',
  'viande',
  'suya',
  'soya',
  'kati kati',
  'kati-kati',
  'mbongo',
  'shrimp',
  'crevette',
  'crayfish',
  'écrevisse',
  'ndole',
  'ndolé',
  'eru',
  'pepper soup',
  'tripe',
  'gizzard',
  'gésier',
  'egg',
  'oeuf',
  'œuf'
];
const DAIRY_KEYWORDS = ['milk', 'lait', 'cheese', 'fromage', 'yogurt', 'yaourt', 'butter', 'beurre', 'cream'];
const FRIED_KEYWORDS = ['fried', 'frit', 'puff', 'beignet', 'chips', 'frites', 'dodo', 'accra', 'makala'];

export function isSweetenedDrinkLog(log: ConsumptionRecord, template?: FoodItemTemplate): boolean {
  const name = (log.name || '').toLowerCase();
  if (UNSWEETENED_OR_ZERO_KEYWORDS.some(k => name.includes(k))) return false;
  if (SWEETENED_DRINK_KEYWORDS.some(k => name.includes(k))) return true;
  if (template?.category === 'Drinks') {
    const sugar = Number(template.sugar || 0);
    const cal = Number(template.calories || log.calories || 0);
    if (sugar >= 12 || (cal >= 90 && !name.includes('milk') && !name.includes('lait') && !name.includes('beer') && !name.includes('bière') && !name.includes('guinness') && !name.includes('castel') && !name.includes('33 export'))) {
      return true;
    }
  }
  return false;
}

function isFriedLog(log: ConsumptionRecord, template?: FoodItemTemplate): boolean {
  const name = (log.name || '').toLowerCase();
  if (template?.preparationMethod === 'Fried') return true;
  return FRIED_KEYWORDS.some(k => name.includes(k));
}

function isProteinRichLog(log: ConsumptionRecord, template?: FoodItemTemplate): boolean {
  const protein = Number(log.protein) || Number(template?.protein) || 0;
  if (protein >= 18) return true;
  if (template?.category === 'Protein Sources') return true;
  return false;
}

function matchesDietaryRestrictions(food: FoodItemTemplate, preferences: string[] | undefined): boolean {
  if (!Array.isArray(preferences) || preferences.length === 0) return true;
  const prefs = preferences.map(p => p.toLowerCase().trim());
  const text = `${food.name} ${(food.aliases || []).join(' ')} ${food.category || ''}`.toLowerCase();

  if (prefs.some(p => p.includes('no pork') || p.includes('halal') || p.includes('sans porc'))) {
    if (PORK_KEYWORDS.some(k => text.includes(k))) return false;
    if (text.includes('beer') || text.includes('bière') || text.includes('guinness') || text.includes('castel') || text.includes('33 export') || text.includes('wine') || text.includes('vin')) {
      if (prefs.some(p => p.includes('halal'))) return false;
    }
  }
  if (prefs.some(p => p.includes('vegetarian') || p.includes('végétarien'))) {
    const nonVeg = MEAT_FISH_KEYWORDS.filter(k => k !== 'egg' && k !== 'oeuf' && k !== 'œuf');
    if (nonVeg.some(k => text.includes(k))) return false;
  }
  if (prefs.some(p => p.includes('vegan') || p.includes('végan') || p.includes('végétalien'))) {
    if (MEAT_FISH_KEYWORDS.some(k => text.includes(k)) || DAIRY_KEYWORDS.some(k => text.includes(k))) {
      return false;
    }
  }
  if (prefs.some(p => p.includes('dairy-free') || p.includes('sans lactose') || p.includes('no dairy'))) {
    if (DAIRY_KEYWORDS.some(k => text.includes(k))) return false;
  }
  return true;
}

function getWindowDaysCount(window: InsightTimeWindow): number {
  if (window === 'today') return 1;
  if (window === '14d') return 14;
  if (window === '30d') return 30;
  return 7;
}

/**
 * Deterministic, testable eating pattern detector.
 * - Strictly analyzes confirmed logged meals in the selected local-date window.
 * - Never treats unlogged days as 0 kcal or assumes skipped meals.
 * - Never infers deficiencies from incomplete logs.
 */
export function detectEatingPatterns(params: {
  consumptions: ConsumptionRecord[];
  profile: UserProfile | undefined;
  profileEvaluation: PersonalNutritionEvaluation;
  timeWindow: InsightTimeWindow;
  lang: AppLanguage;
  completedLogDates?: Record<string, boolean>;
  availableFoods?: FoodItemTemplate[];
  savedFoodIds?: string[];
  dismissedFoodIds?: string[];
  now?: number;
}): PatternDetectionResult {
  const {
    consumptions,
    profile,
    profileEvaluation,
    timeWindow,
    lang,
    completedLogDates = {},
    availableFoods = commonFoods,
    savedFoodIds = [],
    dismissedFoodIds = [],
    now = Date.now()
  } = params;

  const windowDays = getWindowDaysCount(timeWindow);
  const todayKey = toLocalDateKey(now);
  const windowDateKeys: string[] = [];
  for (let i = windowDays - 1; i >= 0; i--) {
    windowDateKeys.push(shiftLocalDateKey(todayKey, -i));
  }
  const windowKeySet = new Set(windowDateKeys);

  const safeLogs = (consumptions || []).filter(
    c =>
      c &&
      typeof c === 'object' &&
      typeof c.name === 'string' &&
      c.name.trim().length > 0 &&
      typeof c.timestamp === 'number' &&
      Number.isFinite(c.timestamp)
  );

  const windowLogs = safeLogs.filter(c => windowKeySet.has(toLocalDateKey(c.timestamp)));

  const dayBuckets = new Map<string, ConsumptionRecord[]>();
  for (const log of windowLogs) {
    const dk = toLocalDateKey(log.timestamp);
    const list = dayBuckets.get(dk) || [];
    list.push(log);
    dayBuckets.set(dk, list);
  }

  const loggedDaysCount = dayBuckets.size;
  const unloggedDaysCount = Math.max(0, windowDays - loggedDaysCount);
  const loggedMealsCount = windowLogs.length;

  // Compute longest consecutive logged-day run within window
  let longestLoggedRun = 0;
  let currentRun = 0;
  for (const dk of windowDateKeys) {
    if (dayBuckets.has(dk)) {
      currentRun += 1;
      if (currentRun > longestLoggedRun) longestLoggedRun = currentRun;
    } else {
      currentRun = 0;
    }
  }

  // Classify each logged entry
  const dishCounts = new Map<string, { displayName: string; count: number; totalCal: number }>();
  let sweetenedDrinksCount = 0;
  const sweetenedDrinkDays = new Set<string>();
  let vegetableMealsCount = 0;
  let proteinRichMealsCount = 0;
  let friedMealsCount = 0;
  let largePortionCount = 0;
  let matchedCount = 0;

  for (const log of windowLogs) {
    const dk = toLocalDateKey(log.timestamp);
    const template = RecommendationEngine.matchLogToCatalogue(log, availableFoods);
    if (template) matchedCount++;

    const normName = log.name.trim().toLowerCase();
    const existing = dishCounts.get(normName) || { displayName: log.name.trim(), count: 0, totalCal: 0 };
    existing.count += 1;
    existing.totalCal += Number(log.calories) || 0;
    dishCounts.set(normName, existing);

    if (isSweetenedDrinkLog(log, template)) {
      sweetenedDrinksCount += 1;
      sweetenedDrinkDays.add(dk);
    }
    if (template && (RecommendationEngine.isKnownVegetableOrPlantFood(template) || RecommendationEngine.isKnownVegetableOrPlantFood(log))) {
      vegetableMealsCount += 1;
    }
    if (isProteinRichLog(log, template)) {
      proteinRichMealsCount += 1;
    }
    if (isFriedLog(log, template)) {
      friedMealsCount += 1;
    }
    if (Number(log.servings) >= 1.75) {
      largePortionCount += 1;
    }
  }

  const frequentMeals = Array.from(dishCounts.values())
    .sort((a, b) => (b.count !== a.count ? b.count - a.count : b.totalCal - a.totalCal))
    .slice(0, 5)
    .map(d => ({
      name: d.displayName,
      count: d.count,
      avgCalories: Math.round(d.totalCal / Math.max(1, d.count))
    }));

  // Completed-day comparison (ONLY for explicitly marked completed days with valid personalized target)
  const completedLoggedDays = windowDateKeys.filter(
    dk => completedLogDates[dk] === true && dayBuckets.has(dk)
  );
  const completedDaysCount = completedLoggedDays.length;

  let completedWithinRange = 0;
  let completedAboveRef = 0;
  if (profileEvaluation.isPersonalized && profileEvaluation.targetCalories !== null && completedDaysCount > 0) {
    const ref = profileEvaluation.targetCalories;
    const tol = Math.max(120, Math.round(ref * 0.1));
    for (const dk of completedLoggedDays) {
      const dayCals = (dayBuckets.get(dk) || []).reduce((s, r) => s + (Number(r.calories) || 0), 0);
      if (dayCals > ref + tol) completedAboveRef += 1;
      else if (Math.abs(dayCals - ref) <= tol) completedWithinRange += 1;
    }
  }

  // Build visual Pattern Cards (short labels, friendly EN/FR copy, zero jargon)
  const patterns: FoodPatternCard[] = [];

  if (loggedDaysCount > 0) {
    patterns.push({
      id: 'pattern-consistency',
      category: 'consistency',
      title: lang === 'fr' ? 'Rythme de suivi' : 'Logging rhythm',
      shortMetric:
        windowDays === 1
          ? lang === 'fr'
            ? `${loggedMealsCount} repas saisi${loggedMealsCount > 1 ? 's' : ''}`
            : `${loggedMealsCount} ${loggedMealsCount === 1 ? 'meal' : 'meals'} logged`
          : lang === 'fr'
            ? `${loggedDaysCount} jour${loggedDaysCount > 1 ? 's' : ''} actif${loggedDaysCount > 1 ? 's' : ''}`
            : `${loggedDaysCount} active ${loggedDaysCount === 1 ? 'day' : 'days'}`,
      detail:
        longestLoggedRun >= 2
          ? lang === 'fr'
            ? `Meilleure série : ${longestLoggedRun} jours de suite sur cette période.`
            : `Best streak in this window: ${longestLoggedRun} days in a row.`
          : lang === 'fr'
            ? 'Chaque repas noté vous aide à repérer vos vraies habitudes.'
            : 'Every logged meal helps uncover your everyday patterns.',
      ratio: Math.min(1, loggedDaysCount / Math.max(1, windowDays)),
      tone: 'emerald'
    });
  }

  if (frequentMeals.length > 0 && frequentMeals[0].count >= 2) {
    const top = frequentMeals[0];
    patterns.push({
      id: 'pattern-frequent-meal',
      category: 'frequent_meal',
      title: lang === 'fr' ? 'Plat le plus fréquent' : 'Most frequent dish',
      shortMetric: `${top.name} · ${top.count}x`,
      detail:
        lang === 'fr'
          ? `Moyenne d’environ ~${top.avgCalories} kcal par saisie enregistrée.`
          : `Averaging around ~${top.avgCalories} kcal per logged serving.`,
      ratio: Math.min(1, top.count / Math.max(2, loggedMealsCount)),
      tone: 'sky'
    });
  }

  if (sweetenedDrinksCount >= 2) {
    patterns.push({
      id: 'pattern-sugary-drinks',
      category: 'sugary_drinks',
      title: lang === 'fr' ? 'Boissons sucrées répétées' : 'Repeated sweet drinks',
      shortMetric:
        lang === 'fr'
          ? `${sweetenedDrinksCount} fois (${sweetenedDrinkDays.size} j)`
          : `${sweetenedDrinksCount} times (${sweetenedDrinkDays.size}d)`,
      detail:
        lang === 'fr'
          ? 'Les boissons sucrées reviennent souvent dans vos saisies récentes.'
          : 'Sweetened drinks showed up repeatedly in your recent logs.',
      ratio: Math.min(1, sweetenedDrinksCount / Math.max(2, loggedMealsCount)),
      tone: 'amber'
    });
  }

  if (matchedCount > 0 && vegetableMealsCount > 0) {
    patterns.push({
      id: 'pattern-vegetables',
      category: 'vegetables',
      title: lang === 'fr' ? 'Légumes & feuilles' : 'Greens & plants',
      shortMetric:
        lang === 'fr'
          ? `${vegetableMealsCount} repas`
          : `${vegetableMealsCount} ${vegetableMealsCount === 1 ? 'meal' : 'meals'}`,
      detail:
        lang === 'fr'
          ? 'Vos saisies incluent des plats avec légumes feuilles, légumes ou légumineuses.'
          : 'Your logs include dishes with leafy greens, vegetables, or legumes.',
      ratio: Math.min(1, vegetableMealsCount / Math.max(1, matchedCount)),
      tone: 'emerald'
    });
  }

  if (proteinRichMealsCount > 0) {
    patterns.push({
      id: 'pattern-protein',
      category: 'protein',
      title: lang === 'fr' ? 'Repas riches en protéines' : 'Protein-rich choices',
      shortMetric:
        lang === 'fr'
          ? `${proteinRichMealsCount} repas`
          : `${proteinRichMealsCount} ${proteinRichMealsCount === 1 ? 'meal' : 'meals'}`,
      detail:
        lang === 'fr'
          ? 'Inclut vos plats enregistrés apportant au moins ~18 g de protéines.'
          : 'Includes your logged dishes providing at least ~18g of protein.',
      ratio: Math.min(1, proteinRichMealsCount / Math.max(1, loggedMealsCount)),
      tone: 'sky'
    });
  }

  if (friedMealsCount >= 2) {
    patterns.push({
      id: 'pattern-fried',
      category: 'fried_foods',
      title: lang === 'fr' ? 'Plats frits fréquents' : 'Frequent fried items',
      shortMetric:
        lang === 'fr'
          ? `${friedMealsCount} saisies`
          : `${friedMealsCount} logs`,
      detail:
        lang === 'fr'
          ? 'Alterner avec des préparations grillées ou bouillies allège facilement la semaine.'
          : 'Mixing in grilled or boiled dishes is an easy way to balance your week.',
      ratio: Math.min(1, friedMealsCount / Math.max(2, loggedMealsCount)),
      tone: 'amber'
    });
  }

  if (largePortionCount >= 2) {
    patterns.push({
      id: 'pattern-portions',
      category: 'portions',
      title: lang === 'fr' ? 'Grandes portions répétées' : 'Repeated large portions',
      shortMetric:
        lang === 'fr'
          ? `${largePortionCount} repas`
          : `${largePortionCount} meals`,
      detail:
        lang === 'fr'
          ? 'Plusieurs repas enregistrés dépassent 1,75 portion standard.'
          : 'Several logged meals were saved at 1.75x or more of a standard serving.',
      ratio: Math.min(1, largePortionCount / Math.max(2, loggedMealsCount)),
      tone: 'neutral'
    });
  }

  if (completedDaysCount > 0 && profileEvaluation.isPersonalized && profileEvaluation.targetCalories !== null) {
    patterns.push({
      id: 'pattern-completed-days',
      category: 'completed_days',
      title: lang === 'fr' ? 'Journées terminées' : 'Finished days',
      shortMetric:
        lang === 'fr'
          ? `${completedDaysCount} journée${completedDaysCount > 1 ? 's' : ''}`
          : `${completedDaysCount} ${completedDaysCount === 1 ? 'day' : 'days'}`,
      detail:
        completedWithinRange > 0
          ? lang === 'fr'
            ? `${completedWithinRange} sur ${completedDaysCount} proche(s) de votre repère (~${profileEvaluation.targetCalories.toLocaleString()} kcal).`
            : `${completedWithinRange} of ${completedDaysCount} finished close to your ~${profileEvaluation.targetCalories.toLocaleString()} kcal reference.`
          : lang === 'fr'
            ? `Comparaison basée uniquement sur les journées que vous avez marquées comme terminées.`
            : `Comparison is shown only for days you explicitly marked as finished logging.`,
      ratio: Math.min(1, completedDaysCount / Math.max(1, loggedDaysCount)),
      tone: 'emerald'
    });
  }

  // Build ranked Cameroonian catalogue Next Meal suggestions (respecting preferences/restrictions & history)
  const nextMealSuggestions = buildNextMealSuggestions({
    windowLogs,
    profile,
    lang,
    availableFoods,
    savedFoodIds,
    dismissedFoodIds,
    sweetenedDrinksCount,
    friedMealsCount,
    vegetableMealsCount,
    proteinRichMealsCount
  });

  // Build ONE friendly, structured Daily Coach recommendation (What I noticed / Why it matters / One thing you can try)
  const dailyCoach = buildDailyCoach({
    lang,
    profile,
    profileEvaluation,
    windowLogs,
    loggedDaysCount,
    frequentMeals,
    sweetenedDrinksCount,
    friedMealsCount,
    vegetableMealsCount,
    proteinRichMealsCount,
    matchedCount,
    completedDaysCount,
    completedAboveRef,
    topSuggestion: nextMealSuggestions[0]
  });

  return {
    timeWindow,
    windowDays,
    loggedMealsCount,
    loggedDaysCount,
    unloggedDaysCount,
    frequentMeals,
    sweetenedDrinksCount,
    sweetenedDrinkDaysCount: sweetenedDrinkDays.size,
    vegetableMealsCount,
    proteinRichMealsCount,
    friedMealsCount,
    largePortionCount,
    completedDaysCount,
    longestLoggedRun,
    patterns: patterns.slice(0, 5),
    dailyCoach,
    nextMealSuggestions
  };
}

function buildNextMealSuggestions(params: {
  windowLogs: ConsumptionRecord[];
  profile: UserProfile | undefined;
  lang: AppLanguage;
  availableFoods: FoodItemTemplate[];
  savedFoodIds: string[];
  dismissedFoodIds: string[];
  sweetenedDrinksCount: number;
  friedMealsCount: number;
  vegetableMealsCount: number;
  proteinRichMealsCount: number;
}): NextMealSuggestionItem[] {
  const {
    windowLogs,
    profile,
    lang,
    availableFoods,
    savedFoodIds,
    dismissedFoodIds,
    friedMealsCount,
    vegetableMealsCount,
    proteinRichMealsCount
  } = params;

  const catalog = (availableFoods && availableFoods.length > 0 ? availableFoods : commonFoods).filter(
    f =>
      f &&
      typeof f.name === 'string' &&
      f.name.trim().length > 0 &&
      Number.isFinite(f.calories) &&
      f.calories >= 140 &&
      f.calories <= 820 &&
      f.category !== 'Drinks' &&
      typeof f.servingSizeText === 'string' &&
      f.servingSizeText.trim().length > 0
  );

  const dismissedSet = new Set(dismissedFoodIds);
  const savedSet = new Set(savedFoodIds);
  const recentIds = new Set(windowLogs.map(l => l.foodId).filter(Boolean) as string[]);
  const recentNames = new Set(windowLogs.map(l => (l.name || '').toLowerCase().trim()));
  const goal = profile?.primaryGoal || null;

  const preferredPool = catalog.filter(
    f => !dismissedSet.has(f.id) && matchesDietaryRestrictions(f, profile?.preferences)
  );
  const effectivePool =
    preferredPool.length >= 3
      ? preferredPool
      : catalog.filter(f => matchesDietaryRestrictions(f, profile?.preferences));

  const scored = effectivePool.map(food => {
    let score = 50;
    const name = food.name.toLowerCase();
    const isVeg = RecommendationEngine.isKnownVegetableOrPlantFood(food);
    const isFried = food.preparationMethod === 'Fried' || FRIED_KEYWORDS.some(k => name.includes(k));
    const isProtein = (food.protein || 0) >= 18;
    const isTraditionalStaple =
      food.category === 'Traditional Dishes' ||
      food.category === 'Soups' ||
      food.category === 'Campus Meals' ||
      food.category === 'Protein Sources' ||
      ['eru', 'ndole', 'ndolé', 'koki', 'achu', 'rice and beans', 'corn chaff', 'grilled fish', 'plantain', 'okok', 'kati kati', 'poulet', 'folere'].some(
        k => name.includes(k)
      );

    if (isTraditionalStaple) score += 14;
    if (savedSet.has(food.id)) score += 6;
    if (recentIds.has(food.id) || recentNames.has(name)) score -= 24;

    if (goal === 'Lose Weight') {
      if (!isFried && food.calories <= 520) score += 18;
      if (isProtein && food.calories <= 500) score += 12;
      if (isVeg) score += 10;
    } else if (goal === 'Build Muscle') {
      if (isProtein) score += 24;
      if (food.calories >= 320 && food.calories <= 680) score += 8;
    } else if (goal === 'Gain Weight') {
      if (food.calories >= 450) score += 18;
      if (isProtein) score += 10;
    } else if (goal === 'Eat Healthier' || goal === 'Maintain Weight' || goal === 'Explore' || !goal) {
      if (isVeg) score += 14;
      if (!isFried) score += 10;
      if (isProtein) score += 10;
    }

    if (friedMealsCount >= 1 && !isFried) score += 14;
    if (vegetableMealsCount === 0 && windowLogs.length >= 2 && isVeg) score += 14;
    if (proteinRichMealsCount === 0 && windowLogs.length >= 2 && isProtein) score += 14;

    // Build concise, friendly local explanation strictly referencing catalogue facts
    const tags: string[] = [];
    if (isProtein) tags.push(lang === 'fr' ? 'Riche en protéines' : 'Protein-rich');
    if (isVeg) tags.push(lang === 'fr' ? 'Légumes / fibres' : 'Greens / fiber');
    if (!isFried && food.calories <= 480) tags.push(lang === 'fr' ? 'Option plus légère' : 'Lighter prep');

    let reason: string;
    if (goal === 'Build Muscle' && isProtein) {
      reason =
        lang === 'fr'
          ? `Apporte ~${Math.round(food.protein)} g de protéines dans un plat local familier pour soutenir votre objectif.`
          : `Brings ~${Math.round(food.protein)}g of protein in a familiar local dish that supports your goal.`;
    } else if (goal === 'Lose Weight' && !isFried && food.calories <= 520) {
      reason =
        lang === 'fr'
          ? `Plat local rassasiant autour de ~${Math.round(food.calories)} kcal, facile à intégrer dans une journée équilibrée.`
          : `A filling local choice around ~${Math.round(food.calories)} kcal that fits smoothly into a lighter day.`;
    } else if (friedMealsCount >= 1 && !isFried) {
      reason =
        lang === 'fr'
          ? `Une préparation plus légère pour changer des plats frits notés récemment.`
          : `A lighter preparation to balance out the fried items in your recent logs.`;
    } else if (isVeg) {
      reason =
        lang === 'fr'
          ? `Ajoute des feuilles, légumes ou légumineuses locaux à votre semaine.`
          : `Adds local leafy greens, vegetables, or legumes to your week.`;
    } else if (isProtein) {
      reason =
        lang === 'fr'
          ? `Option nourrissante avec ~${Math.round(food.protein)} g de protéines pour rester rassasié plus longtemps.`
          : `A nourishing plate with ~${Math.round(food.protein)}g of protein to help keep you full longer.`;
    } else {
      reason =
        lang === 'fr'
          ? `Un classique local simple à enregistrer (~${Math.round(food.calories)} kcal par portion du catalogue).`
          : `A familiar local staple (~${Math.round(food.calories)} kcal per standard catalogue serving).`;
    }

    return {
      food,
      score,
      suggestedServing: food.servingSizeText,
      estimatedCalories: Math.round(food.calories),
      protein: Math.round(food.protein || 0),
      carbs: Math.round(food.carbs || 0),
      fat: Math.round(food.fat || 0),
      reason,
      tags: tags.slice(0, 2)
    };
  });

  scored.sort((a, b) => (b.score !== a.score ? b.score - a.score : a.estimatedCalories - b.estimatedCalories));
  return scored.slice(0, 8).map(({ score: _score, ...item }) => item);
}

function buildDailyCoach(params: {
  lang: AppLanguage;
  profile: UserProfile | undefined;
  profileEvaluation: PersonalNutritionEvaluation;
  windowLogs: ConsumptionRecord[];
  loggedDaysCount: number;
  frequentMeals: Array<{ name: string; count: number; avgCalories: number }>;
  sweetenedDrinksCount: number;
  friedMealsCount: number;
  vegetableMealsCount: number;
  proteinRichMealsCount: number;
  matchedCount: number;
  completedDaysCount: number;
  completedAboveRef: number;
  topSuggestion?: NextMealSuggestionItem;
}): DailyCoachRecommendation {
  const {
    lang,
    profile,
    profileEvaluation,
    windowLogs,
    loggedDaysCount,
    frequentMeals,
    sweetenedDrinksCount,
    friedMealsCount,
    vegetableMealsCount,
    proteinRichMealsCount,
    matchedCount,
    completedDaysCount,
    completedAboveRef,
    topSuggestion
  } = params;

  const suggestionName = topSuggestion?.food.name || (lang === 'fr' ? 'Poisson braisé' : 'Grilled Fish');

  // 1. Repeated sweetened drinks
  if (sweetenedDrinksCount >= 2) {
    return {
      id: 'coach-sugary-drinks',
      signalType: 'sugary_drinks',
      whatINoticed:
        lang === 'fr'
          ? `Vous avez enregistré ${sweetenedDrinksCount} boissons sucrées sur cette période.`
          : `You logged ${sweetenedDrinksCount} sweetened drinks in this period.`,
      whyItMatters:
        lang === 'fr'
          ? 'Les boissons sucrées ajoutent vite de l’énergie sans vraiment rassasier.'
          : 'Sweetened drinks add extra calories quickly without keeping you full for long.',
      oneThingToTry:
        lang === 'fr'
          ? 'Essayez de remplacer une boisson sucrée sur deux par de l’eau fraîche ou du foléré peu sucré.'
          : 'Try swapping one sweet drink for cold water or lightly sweetened foléré next time.',
      recommendedFoodId: topSuggestion?.food.id
    };
  }

  // 2. Repeated fried foods
  if (friedMealsCount >= 2) {
    return {
      id: 'coach-fried-balance',
      signalType: 'fried_balance',
      whatINoticed:
        lang === 'fr'
          ? `${friedMealsCount} de vos repas enregistrés récemment étaient des préparations frites.`
          : `${friedMealsCount} of your recently logged items were fried preparations.`,
      whyItMatters:
        lang === 'fr'
          ? 'La friture augmente vite la densité calorique, même pour une portion habituelle.'
          : 'Frying raises calorie density quickly, even when the portion looks moderate.',
      oneThingToTry:
        lang === 'fr'
          ? `Pour votre prochain repas, testez une option grillée ou mijotée comme ${suggestionName}.`
          : `For your next meal, try a grilled or boiled local option like ${suggestionName}.`,
      recommendedFoodId: topSuggestion?.food.id
    };
  }

  // 3. Completed days above personalized reference (ONLY when user marked day complete!)
  if (
    completedDaysCount > 0 &&
    completedAboveRef > 0 &&
    profileEvaluation.isPersonalized &&
    profileEvaluation.targetCalories !== null
  ) {
    return {
      id: 'coach-completed-day-pace',
      signalType: 'completed_day_pace',
      whatINoticed:
        lang === 'fr'
          ? `Sur ${completedAboveRef} journée(s) marquée(s) comme terminée(s), vos entrées ont dépassé votre repère quotidien (~${profileEvaluation.targetCalories.toLocaleString()} kcal).`
          : `On ${completedAboveRef} finished day(s), your logged meals came in above your daily reference (~${profileEvaluation.targetCalories.toLocaleString()} kcal).`,
      whyItMatters:
        lang === 'fr'
          ? 'Ajuster un seul accompagnement ou une portion suffit souvent à retrouver un rythme confortable.'
          : 'Adjusting just one side portion or drink is often enough to stay comfortable without strict dieting.',
      oneThingToTry:
        lang === 'fr'
          ? `Gardez votre plat préféré et essayez ${suggestionName} ou une portion un peu plus légère d’accompagnement.`
          : `Keep enjoying your favourites and try ${suggestionName} or a slightly smaller starch portion next time.`,
      recommendedFoodId: topSuggestion?.food.id
    };
  }

  // 4. Add greens/vegetable variety when matched catalogue logs >= 2 and none logged yet
  if (matchedCount >= 2 && vegetableMealsCount === 0) {
    return {
      id: 'coach-greens-variety',
      signalType: 'greens_variety',
      whatINoticed:
        lang === 'fr'
          ? 'Vos plats du catalogue enregistrés récemment contenaient peu de feuilles ou de légumes.'
          : 'Your recently matched catalogue dishes did not include leafy greens or vegetables yet.',
      whyItMatters:
        lang === 'fr'
          ? 'Les légumes feuilles et légumineuses apportent fibres et volume pour mieux tenir entre les repas.'
          : 'Leafy greens and legumes add fiber and fullness without heavy extra calories.',
      oneThingToTry:
        lang === 'fr'
          ? `Ajoutez un plat comme le ndolé, l’eru, le koki ou une portion de légumes avec votre prochain repas.`
          : `Try adding a local green dish like ndolé, eru, koki, or steamed greens alongside your next meal.`,
      recommendedFoodId: topSuggestion?.food.id
    };
  }

  // 5. Protein boost for Build Muscle / active logging
  if (windowLogs.length >= 2 && proteinRichMealsCount === 0) {
    const goalHintEn =
      profile?.primaryGoal === 'Build Muscle' ? 'especially for your muscle-building goal' : 'to help you stay satisfied longer';
    const goalHintFr =
      profile?.primaryGoal === 'Build Muscle' ? 'surtout pour votre objectif de prise de muscle' : 'pour rester rassasié plus longtemps';
    return {
      id: 'coach-protein-boost',
      signalType: 'protein_boost',
      whatINoticed:
        lang === 'fr'
          ? 'Vos derniers repas enregistrés étaient surtout centrés sur les féculents.'
          : 'Your recently logged meals leaned mostly toward starches and carbs.',
      whyItMatters:
        lang === 'fr'
          ? `Ajouter une source de protéines aide à équilibrer l’assiette, ${goalHintFr}.`
          : `Including a protein source helps balance your plate, ${goalHintEn}.`,
      oneThingToTry:
        lang === 'fr'
          ? `Essayez d’ajouter du poisson braisé, des œufs, des haricots ou ${suggestionName} au prochain repas.`
          : `Try pairing your next meal with grilled fish, eggs, beans, or ${suggestionName}.`,
      recommendedFoodId: topSuggestion?.food.id
    };
  }

  // 6. Frequent favourite dish recognition
  if (frequentMeals.length > 0 && frequentMeals[0].count >= 2) {
    const top = frequentMeals[0];
    return {
      id: 'coach-repeated-dish',
      signalType: 'repeated_dish',
      whatINoticed:
        lang === 'fr'
          ? `${top.name} est revenu ${top.count} fois dans vos saisies récentes.`
          : `${top.name} showed up ${top.count} times in your recent logs.`,
      whyItMatters:
        lang === 'fr'
          ? 'Connaître vos plats habituels permet de faire de petits réglages simples sans changer toute votre routine.'
          : 'Spotting your go-to dishes makes small upgrades effortless without changing your whole routine.',
      oneThingToTry:
        lang === 'fr'
          ? `Alternez une fois cette semaine avec ${suggestionName} pour varier vos nutriments.`
          : `Try rotating in ${suggestionName} once this week to add variety.`,
      recommendedFoodId: topSuggestion?.food.id
    };
  }

  // 7. Consistent logging encouragement
  if (loggedDaysCount >= 3) {
    return {
      id: 'coach-consistent-logging',
      signalType: 'consistent_logging',
      whatINoticed:
        lang === 'fr'
          ? `Vous avez enregistré vos repas sur ${loggedDaysCount} jours dans cette période.`
          : `You logged meals on ${loggedDaysCount} days in this period.`,
      whyItMatters:
        lang === 'fr'
          ? 'Noter régulièrement vos vrais repas rend vos tendances beaucoup plus fiables.'
          : 'Steady logging makes your personal food patterns much clearer and more useful.',
      oneThingToTry:
        lang === 'fr'
          ? 'Quand votre journée est finie, appuyez sur « J’ai fini d’enregistrer aujourd’hui » pour voir votre bilan complet.'
          : 'When you finish eating for the day, tap "Finished logging for today" to see your complete daily check-in.',
      recommendedFoodId: topSuggestion?.food.id
    };
  }

  // 8. Gentle starter tip
  return {
    id: 'coach-gentle-start',
    signalType: 'gentle_start',
    whatINoticed:
      lang === 'fr'
        ? `Vous avez enregistré ${windowLogs.length} repas sur cette période.`
        : `You have ${windowLogs.length} logged ${windowLogs.length === 1 ? 'meal' : 'meals'} in this window.`,
    whyItMatters:
      lang === 'fr'
        ? 'Quelques jours de suivi suffisent pour repérer vos plats favoris et vos meilleures habitudes.'
        : 'Just a few days of logging reveal your go-to dishes and simple everyday wins.',
    oneThingToTry:
      lang === 'fr'
        ? `Continuez à votre rythme — ou essayez ${suggestionName} pour votre prochain repas.`
        : `Keep logging at your own pace — or try ${suggestionName} for your next meal.`,
    recommendedFoodId: topSuggestion?.food.id
  };
}
