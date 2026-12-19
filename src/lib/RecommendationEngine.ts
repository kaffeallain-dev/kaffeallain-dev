import { format, subDays } from 'date-fns';
import { ConsumptionRecord, UserProfile, FoodItemTemplate } from '../types';
import { commonFoods } from '../data/foodDatabase';
import { NutritionKnowledgeRepository } from '../nutrition/knowledge';
import { isSweetenedDrink, isWaterOrUnsweetenedDrink } from '../features/nutrition/foodClassifiers';

export interface GoalStatus {
  status: string;
  reason: string;
}

export interface RecommendationInsight {
  title: string;
  description: string;
}

export interface MealAnalysisResult {
  mealName: string;
  goalImpact: string;
  positiveChoice: string;
  improvement: string;
  nextSuggestion: string;
  nutritionScore: number;
}

export interface WeeklyPatternResult {
  habitScore: number;
  proteinTrend: string;
  vegetableTrend: string;
  friedFoodTrend: string;
  sugaryDrinkTrend: string;
  breakfastConsistency: string;
  weeklyFocus: string;
}

export interface RecommendationObject {
  nutritionScore: number;
  confidence: number;
  goalStatus: GoalStatus;
  biggestWin: RecommendationInsight;
  improvement: RecommendationInsight;
  nextAction: RecommendationInsight;
  educationalInsight: RecommendationInsight;
  mealAnalysis: MealAnalysisResult[];
  weeklyPattern: WeeklyPatternResult;
}

export interface FoodAnalysisResult {
  bestFor: string[];
  goodSourceOf: string[];
  potentialConcerns: string[];
  recommendedFrequency: string;
  betterAlternative: string;
  suggestedPairing: string;
  healthScore: number;
  satietyScore: number;
}

export interface DailySummaryResult {
  nutritionScore: number;
  biggestSuccess: string;
  improvement: string;
  dailyFocus: string;
  goalProgress: string;
}

export type InsightTimeWindow = '7d' | 'today' | '14d' | '30d';

export type InsightInformationStatus =
  | 'empty'
  | 'unknown_ingredients'
  | 'insufficient_days'
  | 'sufficient';

export interface WeeklyInsightNextStep {
  food: FoodItemTemplate;
  reason: string;
  servingBasis: string;
  isCatalogueBacked: boolean;
  alternatives: FoodItemTemplate[];
}

export interface WeeklyInsightResult {
  timeWindow: InsightTimeWindow;
  windowDays: number;
  windowLabel: string;
  loggedMealsCount: number;
  loggedDaysCount: number;
  unloggedDaysCount: number;
  matchedMealsCount: number;
  unknownIngredientMealsCount: number;
  knownVegetableMealsCount: number;
  knownFriedMealsCount: number;
  totalCalories: number;
  totalProtein: number;
  totalCarbs: number;
  totalFat: number;
  avgLoggedDayCalories: number | null;
  avgLoggedDayProtein: number | null;
  avgLoggedDayCarbs: number | null;
  avgLoggedDayFat: number | null;
  explicitGoal: UserProfile['primaryGoal'] | null;
  translatedGoal: string | null;
  dailyGoal: number;
  informationStatus: InsightInformationStatus;
  isSufficientForRecommendation: boolean;
  denominatorText: string;
  headline: string;
  summary: string;
  missingInfoText: string | null;
  whyAmISeeingThis: string[];
  optionalNextStep: WeeklyInsightNextStep | null;
}

export class RecommendationEngine {
  static generate(
    profile: UserProfile | undefined,
    currentDayLogs: ConsumptionRecord[],
    weeklyLogs: ConsumptionRecord[],
    dailyGoal: number
  ): RecommendationObject {
    const goal = profile?.primaryGoal || '';
    const confidence = this.calculateConfidence(profile, currentDayLogs);

    const mealAnalysis = this.analyzeMeals(currentDayLogs, goal);
    const weeklyPattern = this.analyzeWeekly(weeklyLogs, goal);
    
    const nutritionScore = this.calculateOverallScore(currentDayLogs, dailyGoal, goal);
    const goalStatus = this.evaluateGoalStatus(currentDayLogs, dailyGoal, goal);
    
    const { biggestWin, improvement, nextAction, educationalInsight } = this.generateDailyInsights(currentDayLogs, dailyGoal, goal);

    return {
      nutritionScore,
      confidence,
      goalStatus,
      biggestWin,
      improvement,
      nextAction,
      educationalInsight,
      mealAnalysis,
      weeklyPattern
    };
  }

  static isKnownCatalogueFood(
    food: FoodItemTemplate | ConsumptionRecord | null | undefined,
    availableFoods: FoodItemTemplate[] = commonFoods
  ): { isKnown: boolean; knowledge: any; matchedTemplate?: FoodItemTemplate } {
    if (!food || typeof food !== 'object' || !food.name || typeof food.name !== 'string' || !food.name.trim()) {
      return { isKnown: false, knowledge: undefined, matchedTemplate: undefined };
    }
    const anyFood = food as any;
    if (
      anyFood.isCustom === true ||
      (typeof anyFood.id === 'string' && anyFood.id.startsWith('custom-')) ||
      (typeof anyFood.foodId === 'string' && anyFood.foodId.startsWith('custom-'))
    ) {
      return { isKnown: false, knowledge: undefined, matchedTemplate: undefined };
    }

    const catalog = availableFoods && availableFoods.length > 0 ? availableFoods : commonFoods;
    const cleanName = food.name.toLowerCase().trim();
    const matchedTemplate = catalog.find(f => {
      if (!f || !f.name) return false;
      if (anyFood.id && f.id === anyFood.id) return true;
      if (anyFood.foodId && f.id === anyFood.foodId) return true;
      if (f.name.toLowerCase().trim() === cleanName) return true;
      if (Array.isArray(f.aliases) && f.aliases.some(a => a.toLowerCase().trim() === cleanName)) return true;
      return false;
    });

    const knowledge = NutritionKnowledgeRepository.searchFood(food.name);
    const isKnown = Boolean(matchedTemplate || knowledge);
    return { isKnown, knowledge, matchedTemplate };
  }

  static analyzeFood(food: FoodItemTemplate | ConsumptionRecord | null | undefined): FoodAnalysisResult {
    // Preserve crash-resistance fallback for invalid or synthetic event inputs
    if (!food || typeof food !== 'object' || !food.name || typeof food.name !== 'string' || !food.name.trim()) {
      return {
        bestFor: [],
        goodSourceOf: [],
        potentialConcerns: [],
        recommendedFrequency: 'Daily',
        betterAlternative: 'None',
        suggestedPairing: 'Water',
        healthScore: 80,
        satietyScore: 50
      };
    }

    const { isKnown, knowledge, matchedTemplate } = this.isKnownCatalogueFood(food);

    // Do NOT fabricate qualitative judgments, health scores, or daily frequency for unknown or custom foods
    if (!isKnown) {
      return {
        bestFor: [],
        goodSourceOf: [],
        potentialConcerns: [],
        recommendedFrequency: '',
        betterAlternative: 'None',
        suggestedPairing: 'None',
        healthScore: 0,
        satietyScore: 0
      };
    }
    
    if (knowledge) {
      return {
        bestFor: knowledge.foodIntelligence?.bestFor || [],
        goodSourceOf: knowledge.foodIntelligence?.goodSourceOf || [],
        potentialConcerns: knowledge.foodIntelligence?.concerns || [],
        recommendedFrequency: knowledge.foodIntelligence?.recommendedFrequency || '',
        betterAlternative: knowledge.foodRelationships?.betterAlternatives?.[0] || 'None',
        suggestedPairing: knowledge.foodRelationships?.suggestedPairings?.[0] || 'None',
        healthScore: knowledge.scores?.healthScore || 0,
        satietyScore: knowledge.scores?.satietyScore || 0
      };
    }

    const richFood: any = matchedTemplate || food;

    return {
      bestFor: richFood.bestFor || [],
      goodSourceOf: richFood.goodSourceOf || [],
      potentialConcerns: richFood.concerns || [],
      recommendedFrequency: richFood.frequency || '',
      betterAlternative: richFood.alternatives ? richFood.alternatives[0] : 'None',
      suggestedPairing: richFood.pairings ? richFood.pairings[0] : 'None',
      healthScore: richFood.healthScore || 0,
      satietyScore: richFood.satietyScore || 0
    };
  }

  static isKnownVegetableOrPlantFood(foodOrName: FoodItemTemplate | ConsumptionRecord | string): boolean {
    const rawName = typeof foodOrName === 'string' ? foodOrName : (foodOrName?.name || '');
    const name = rawName.toLowerCase().trim();
    if (!name) return false;

    const knowledge = NutritionKnowledgeRepository.searchFood(rawName);
    const category = typeof foodOrName === 'object' && 'category' in foodOrName && foodOrName.category
      ? foodOrName.category
      : (knowledge?.category || '');

    if (category === 'Vegetables' || category === 'Fruits') {
      return true;
    }

    const vegKeywords = [
      'ndolé', 'ndole', 'eru', 'okra', 'okro', 'gombo', 'folere', 'foléré',
      'njama', 'huckleberry', 'zomba', 'bitterleaf', 'waterleaf', 'salad',
      'salade', 'vegetable', 'légume', 'legume', 'veg', 'sanga', 'sangah',
      'koki', 'kondre', 'kondré', 'poulet dg', 'kwem', 'kpwem', 'cassava leaf',
      'feuille', 'mbongo', 'ekwang', 'pistachio', 'egusi', 'beans', 'haricot',
      'avocado', 'avocat', 'safou', 'plum', 'cabbage', 'chou', 'spinach',
      'épinard', 'tomato', 'tomate', 'plantain'
    ];
    return vegKeywords.some(kw => name.includes(kw));
  }

  static matchLogToCatalogue(
    log: ConsumptionRecord,
    availableFoods: FoodItemTemplate[] = commonFoods
  ): FoodItemTemplate | undefined {
    if (!log || typeof log !== 'object') return undefined;
    if ((log as any).isCustom === true || (typeof log.foodId === 'string' && log.foodId.startsWith('custom-'))) {
      return undefined;
    }
    const catalog = (availableFoods && availableFoods.length > 0) ? availableFoods : commonFoods;

    if (log.foodId && !log.foodId.startsWith('custom-')) {
      const byId = catalog.find(f => f && f.id === log.foodId);
      if (byId) return byId;
    }

    const cleanName = (log.name || '').toLowerCase().trim();
    if (!cleanName) return undefined;

    const exact = catalog.find(f => {
      if (!f || !f.name) return false;
      if (f.name.toLowerCase().trim() === cleanName) return true;
      if (Array.isArray(f.aliases) && f.aliases.some(a => a.toLowerCase().trim() === cleanName)) return true;
      return false;
    });
    if (exact) return exact;

    const knowledge = NutritionKnowledgeRepository.searchFood(log.name);
    if (knowledge) {
      const byKnowledge = catalog.find(
        f => f && (f.id === knowledge.id || f.name.toLowerCase().trim() === knowledge.name.toLowerCase().trim())
      );
      if (byKnowledge) return byKnowledge;
    }

    return undefined;
  }

  static classifyLoggedMeals(
    logs: ConsumptionRecord[],
    availableFoods: FoodItemTemplate[] = commonFoods
  ): {
    totalCount: number;
    matchedCount: number;
    unclassifiedCount: number;
    hasIncompleteIngredientData: boolean;
    knownVegetableMealsCount: number;
    knownFriedMealsCount: number;
    knownSugaryDrinksCount: number;
    vegetablePresenceState: 'PRESENT' | 'INCOMPLETE_DATA' | 'NONE_LOGGED_YET';
    matchedItems: Array<{ log: ConsumptionRecord; template: FoodItemTemplate }>;
    unclassifiedItems: ConsumptionRecord[];
  } {
    const safeLogs = (logs || []).filter(l => l && typeof l === 'object' && typeof l.name === 'string' && l.name.trim().length > 0);
    const catalog = (availableFoods && availableFoods.length > 0) ? availableFoods : commonFoods;

    const matchedItems: Array<{ log: ConsumptionRecord; template: FoodItemTemplate }> = [];
    const unclassifiedItems: ConsumptionRecord[] = [];
    let knownVegetableMealsCount = 0;
    let knownFriedMealsCount = 0;
    let knownSugaryDrinksCount = 0;

    for (const log of safeLogs) {
      const matched = this.matchLogToCatalogue(log, catalog);
      const name = (log.name || '').toLowerCase();

      if (matched) {
        matchedItems.push({ log, template: matched });
        if (this.isKnownVegetableOrPlantFood(matched) || this.isKnownVegetableOrPlantFood(log)) {
          knownVegetableMealsCount++;
        }
        const isFried =
          matched.preparationMethod === 'Fried' ||
          name.includes('fried') ||
          name.includes('puff') ||
          name.includes('beignet') ||
          name.includes('frit');
        if (isFried) knownFriedMealsCount++;

        if (isSweetenedDrink(log.name || '', log.sugar ?? matched.sugar, log.calories ?? matched.calories, log.category ?? matched.category)) {
          knownSugaryDrinksCount++;
        }
      } else {
        // Treat unknown/custom foods strictly as unknown ingredients: do not infer vegetable presence or absence,
        // and do not fabricate preparation or qualitative judgments.
        unclassifiedItems.push(log);
      }
    }

    const totalCount = safeLogs.length;
    const matchedCount = matchedItems.length;
    const unclassifiedCount = unclassifiedItems.length;
    const hasIncompleteIngredientData = unclassifiedCount > 0 || totalCount === 0;

    let vegetablePresenceState: 'PRESENT' | 'INCOMPLETE_DATA' | 'NONE_LOGGED_YET';
    if (knownVegetableMealsCount > 0) {
      vegetablePresenceState = 'PRESENT';
    } else if (unclassifiedCount > 0 || totalCount < 2) {
      // Do not infer absence of vegetables when entries are unclassified/custom or only 1 partial entry is logged
      vegetablePresenceState = 'INCOMPLETE_DATA';
    } else {
      vegetablePresenceState = 'NONE_LOGGED_YET';
    }

    return {
      totalCount,
      matchedCount,
      unclassifiedCount,
      hasIncompleteIngredientData,
      knownVegetableMealsCount,
      knownFriedMealsCount,
      knownSugaryDrinksCount,
      vegetablePresenceState,
      matchedItems,
      unclassifiedItems
    };
  }

  static getContextualRecommendation(
    profile: UserProfile | undefined,
    currentDayLogs: ConsumptionRecord[],
    weeklyLogs: ConsumptionRecord[],
    availableFoods: FoodItemTemplate[],
    options?: { optionOffset?: number; dailyGoal?: number; lang?: 'en' | 'fr' }
  ): { 
    food: FoodItemTemplate; 
    reason: string;
    confidence: "High" | "Medium" | "Low";
    actionType: "New Meal" | "Add Side" | "Swap Ingredient" | "Modify Preparation";
    alternatives: FoodItemTemplate[];
    isCatalogueBacked: boolean;
    servingBasis: string;
  } {
    const explicitGoal = profile?.primaryGoal || null;
    const lang = options?.lang || 'en';
    const safeDayLogs = (currentDayLogs || []).filter(l => l && typeof l === 'object');
    const safeWeeklyLogs = (weeklyLogs || []).filter(l => l && typeof l === 'object');
    const activeWindowLogs = safeDayLogs.length > 0 ? safeDayLogs : safeWeeklyLogs;
    const recentLogs = [...safeDayLogs, ...safeWeeklyLogs];
    const dailyGoal = options?.dailyGoal || 2000;

    const classification = this.classifyLoggedMeals(activeWindowLogs, availableFoods);
    const loggedDaysSet = new Set(
      activeWindowLogs
        .filter(l => typeof l.timestamp === 'number' && Number.isFinite(l.timestamp))
        .map(l => format(new Date(l.timestamp), 'yyyy-MM-dd'))
    );
    const activeDaysCount = Math.max(1, loggedDaysSet.size);
    const avgCalories = activeWindowLogs.reduce((sum, l) => sum + (Number(l.calories) || 0), 0) / activeDaysCount;
    const avgProtein = activeWindowLogs.reduce((sum, l) => sum + (Number(l.protein) || 0), 0) / activeDaysCount;
    const remainingCalories = Math.max(0, dailyGoal - avgCalories);

    const needsMoreVegetables =
      classification.matchedCount >= 2 && classification.knownVegetableMealsCount === 0;
    const highFried = classification.knownFriedMealsCount > 0;
    const lowProtein = classification.matchedCount > 0 && avgProtein < 40;

    const activeLoggedNames = new Set(
      activeWindowLogs.map(l => (l.name || '').toLowerCase().trim()).filter(Boolean)
    );
    const activeLoggedIds = new Set(
      classification.matchedItems.map(m => m.template.id)
    );
    const recentFoodNames = recentLogs.slice(0, 10).map(l => (l.name || '').toLowerCase().trim()).filter(Boolean);

    const catalogSource = (availableFoods && availableFoods.length > 0) ? availableFoods : commonFoods;
    const validCatalogFoods = catalogSource.filter(
      f =>
        f &&
        typeof f === 'object' &&
        typeof f.name === 'string' &&
        f.name.trim().length > 0 &&
        Number.isFinite(f.calories) &&
        f.calories > 0 &&
        typeof f.servingSizeText === 'string' &&
        f.servingSizeText.trim().length > 0
    );

    if (validCatalogFoods.length === 0) {
      const fallbackCatalogueItem = commonFoods[0];
      return {
        food: fallbackCatalogueItem,
        reason:
          lang === 'fr'
            ? 'Suggéré à partir du catalogue MboaFit comme plat local équilibré.'
            : 'Suggested from the MboaFit catalogue as a balanced local dish.',
        confidence: 'Low',
        actionType: 'New Meal',
        alternatives: commonFoods.slice(1, 4),
        isCatalogueBacked: true,
        servingBasis: fallbackCatalogueItem.servingSizeText || '1 serving'
      };
    }

    const translateGoalLabel = (g: string | null) => {
      if (!g) return '';
      if (lang === 'fr') {
        if (g === 'Lose Weight') return 'perdre du poids';
        if (g === 'Build Muscle') return 'prendre du muscle';
        if (g === 'Gain Weight') return 'prendre du poids';
        if (g === 'Maintain Weight') return 'maintenir votre poids';
        if (g === 'Eat Healthier') return 'manger plus équilibré';
        if (g === 'Explore') return 'explorer vos habitudes';
        return g.toLowerCase();
      }
      if (g === 'Explore') return 'exploring your habits';
      return g.toLowerCase();
    };

    const scoredCandidates: Array<{
      food: FoodItemTemplate;
      score: number;
      reason: string;
      actionType: "New Meal" | "Add Side" | "Swap Ingredient" | "Modify Preparation";
    }> = [];

    for (const food of validCatalogFoods) {
      let score = 50;
      const name = (food.name || '').toLowerCase().trim();
      const knowledge = NutritionKnowledgeRepository.searchFood(food.name);
      const analysis = this.analyzeFood(food);

      const authFiber = knowledge ? knowledge.nutrition.fiber : (food.fiber || 0);
      const authProtein = knowledge ? knowledge.nutrition.protein : (food.protein || 0);
      const authFat = knowledge ? knowledge.nutrition.fat : (food.fat || 0);
      const authCalories = knowledge ? knowledge.nutrition.calories : (food.calories || 0);

      const isVegetableOrLegumeRich = this.isKnownVegetableOrPlantFood(food);
      const isFiberRich =
        authFiber >= 4 ||
        (analysis.goodSourceOf && analysis.goodSourceOf.some(s => s.toLowerCase().includes('fiber')));
      const isFried =
        food.preparationMethod === 'Fried' ||
        name.includes('fried') ||
        name.includes('puff') ||
        name.includes('beignet');
      const isHighProtein =
        authProtein >= 18 ||
        (analysis.goodSourceOf && analysis.goodSourceOf.some(s => s.toLowerCase().includes('protein')));
      const isLighterPrep =
        food.preparationMethod === 'Grilled' ||
        food.preparationMethod === 'Boiled' ||
        food.preparationMethod === 'Steamed' ||
        food.preparationMethod === 'Stewed' ||
        name.includes('grilled') ||
        name.includes('boiled') ||
        (!isFried && authCalories <= 550 && authFat <= 22);

      const isDrinkOrLightSnack =
        food.category === 'Drinks' ||
        (food.category === 'Snacks' && authCalories < 220);
      if (isDrinkOrLightSnack && remainingCalories > 300) {
        score -= 25;
      }

      if (activeWindowLogs.length > 0) {
        if (remainingCalories > 0) {
          if (authCalories <= remainingCalories && authCalories >= Math.min(250, remainingCalories * 0.35)) {
            score += 18;
          } else if (authCalories > remainingCalories + 150) {
            score -= 25;
          }
        } else {
          if (authCalories <= 350) score += 15;
          else if (authCalories >= 600) score -= 25;
        }
      } else {
        if (authCalories >= 320 && authCalories <= 600) {
          score += 16;
        } else if (authCalories > 700) {
          score -= 12;
        }
      }

      // Goal alignment ONLY when an explicit goal was selected by the user
      if (explicitGoal) {
        const compatibility = this.evaluateGoalCompatibility(food, explicitGoal);
        if (compatibility.level === 'Excellent') score += 16;
        else if (compatibility.level === 'Poor') score -= 22;

        if (explicitGoal === 'Build Muscle' && isHighProtein) score += 20;
        if (explicitGoal === 'Lose Weight' && isLighterPrep && !isFried && authCalories <= 500) score += 18;
        if (explicitGoal === 'Gain Weight' && authCalories >= 480 && authProtein >= 15) score += 18;
      }

      const servingText = food.servingSizeText || (lang === 'fr' ? '1 portion' : '1 serving');
      const goalClause = explicitGoal
        ? lang === 'fr'
          ? ` pour accompagner votre objectif (${translateGoalLabel(explicitGoal)})`
          : ` toward your ${translateGoalLabel(explicitGoal)} goal`
        : '';

      let reason =
        lang === 'fr'
          ? `Apporte ~${authProtein}g de protéines et ~${authCalories} kcal par ${servingText} (estimation du catalogue)${goalClause}.`
          : `Offers ~${authProtein}g protein and ~${authCalories} kcal per ${servingText} (catalogue estimate)${goalClause}.`;
      let candidateAction: "New Meal" | "Add Side" | "Swap Ingredient" | "Modify Preparation" = "New Meal";

      if (explicitGoal === 'Build Muscle' && isHighProtein) {
        score += 14;
        reason =
          lang === 'fr'
            ? `Vos repas enregistrés apportent en moyenne ~${Math.round(avgProtein)}g de protéines/jour ; ${food.name} ajoute ~${authProtein}g de protéines et ~${authCalories} kcal par ${servingText} (estimation catalogue) pour votre objectif (${translateGoalLabel(explicitGoal)}).`
            : `Your logged meals average ~${Math.round(avgProtein)}g protein/day; ${food.name} adds ~${authProtein}g protein and ~${authCalories} kcal per ${servingText} (catalogue estimate) toward your ${translateGoalLabel(explicitGoal)} goal.`;
        candidateAction = "New Meal";
      } else if (explicitGoal === 'Lose Weight' && isLighterPrep && !isFried) {
        score += 14;
        reason =
          lang === 'fr'
            ? `Option locale rassasiante (~${authCalories} kcal, ~${authProtein}g de protéines par ${servingText}, estimation catalogue) adaptée à votre objectif (${translateGoalLabel(explicitGoal)}).`
            : `A satisfying local option (~${authCalories} kcal, ~${authProtein}g protein per ${servingText}, catalogue estimate) aligned with your ${translateGoalLabel(explicitGoal)} goal.`;
        candidateAction = "New Meal";
      } else if (explicitGoal === 'Gain Weight' && authCalories >= 450) {
        score += 14;
        reason =
          lang === 'fr'
            ? `Plat traditionnel dense en énergie (~${authCalories} kcal, ~${authProtein}g de protéines par ${servingText}, estimation catalogue) pour votre objectif (${translateGoalLabel(explicitGoal)}).`
            : `An energy-dense traditional dish (~${authCalories} kcal, ~${authProtein}g protein per ${servingText}, catalogue estimate) supporting your ${translateGoalLabel(explicitGoal)} goal.`;
        candidateAction = "New Meal";
      } else if (highFried && isLighterPrep && !isFried) {
        score += 22;
        reason =
          lang === 'fr'
            ? `Comme vos entrées récentes incluent ${classification.knownFriedMealsCount} préparation(s) frite(s), ce plat (~${authCalories} kcal par ${servingText}, estimation catalogue) offre une alternative plus légère${goalClause}.`
            : `Since your recent catalogue logs include ${classification.knownFriedMealsCount} fried item(s), this lighter preparation (~${authCalories} kcal per ${servingText}, catalogue estimate) offers a gentle balance${goalClause}.`;
        candidateAction = "Modify Preparation";
      } else if (lowProtein && isHighProtein) {
        score += 20;
        reason =
          lang === 'fr'
            ? `Vos repas enregistrés totalisent ~${Math.round(avgProtein)}g de protéines/jour ; ${food.name} apporte ~${authProtein}g de protéines par ${servingText} (estimation catalogue)${goalClause}.`
            : `Your logged meals average ~${Math.round(avgProtein)}g protein/day; ${food.name} adds ~${authProtein}g protein per ${servingText} (catalogue estimate)${goalClause}.`;
        candidateAction = "New Meal";
      } else if (needsMoreVegetables && isVegetableOrLegumeRich) {
        score += 16;
        reason =
          lang === 'fr'
            ? `Ajoute des feuilles traditionnelles, légumes ou légumineuses (~${authCalories} kcal, ~${authProtein}g de protéines par ${servingText}, estimation catalogue) pour compléter vos repas enregistrés${goalClause}.`
            : `Adds traditional leafy greens, vegetables, or legumes (~${authCalories} kcal, ~${authProtein}g protein per ${servingText}, catalogue estimate) to complement your logged meals${goalClause}.`;
        candidateAction = "New Meal";
      } else if (isHighProtein && isFiberRich) {
        score += 14;
        reason =
          lang === 'fr'
            ? `Combine protéines (~${authProtein}g) et fibres dans un plat local (~${authCalories} kcal par ${servingText}, estimation catalogue)${goalClause}.`
            : `Combines protein (~${authProtein}g) and fiber in a traditional dish (~${authCalories} kcal per ${servingText}, catalogue estimate)${goalClause}.`;
      }

      if (activeLoggedIds.has(food.id) || activeLoggedNames.has(name)) {
        score -= 60;
      } else if (recentFoodNames.includes(name)) {
        score -= 12;
      }

      scoredCandidates.push({
        food,
        score,
        reason,
        actionType: candidateAction
      });
    }

    scoredCandidates.sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return a.food.calories - b.food.calories;
    });

    const topPool = scoredCandidates.slice(0, Math.min(6, scoredCandidates.length));
    const requestedOffset = Math.max(0, options?.optionOffset ?? 0);
    const chosenIndex = topPool.length > 0 ? (requestedOffset % topPool.length) : 0;
    const chosen = topPool[chosenIndex] || scoredCandidates[0];

    const alternatives = topPool
      .filter((_, idx) => idx !== chosenIndex)
      .slice(0, 3)
      .map(c => c.food);

    let confidence: "High" | "Medium" | "Low" = "Medium";
    if (classification.totalCount >= 2 && classification.unclassifiedCount === 0) {
      confidence = "High";
    } else if (classification.totalCount === 0 || classification.matchedCount === 0) {
      confidence = "Low";
    }

    return {
      food: chosen.food,
      reason: chosen.reason,
      confidence,
      actionType: chosen.actionType,
      alternatives,
      isCatalogueBacked: true,
      servingBasis: chosen.food.servingSizeText || '1 serving'
    };
  }

  /**
   * Builds a concise, evidence-grounded insight for the active user's confirmed logged meals,
   * selected time window ('7d' | 'today' | '14d'), and explicitly supplied goal (when present).
   * - Treats unlogged days as unknown (never 0 kcal).
   * - Treats unknown/custom ingredients as unknown (never 0 vegetables or fabricated quality).
   * - Withholds confident recommendations when data is empty, unknown-only, or has too few logged days.
   * - Never displays goal-specific text when the user has not chosen a goal.
   */
  static buildWeeklyInsight(
    allConsumptions: ConsumptionRecord[],
    profile: UserProfile | undefined,
    dailyGoalInput?: number,
    availableFoods: FoodItemTemplate[] = commonFoods,
    options?: {
      timeWindow?: InsightTimeWindow;
      lang?: 'en' | 'fr';
      now?: number;
      optionOffset?: number;
    }
  ): WeeklyInsightResult {
    const timeWindow: InsightTimeWindow = options?.timeWindow || '7d';
    const lang: 'en' | 'fr' = options?.lang || 'en';
    const nowTs = options?.now ?? Date.now();
    const windowDays = timeWindow === 'today' ? 1 : timeWindow === '14d' ? 14 : timeWindow === '30d' ? 30 : 7;
    const dailyGoal = Number.isFinite(dailyGoalInput) && (dailyGoalInput as number) > 0 ? Math.round(dailyGoalInput as number) : 2000;

    const windowLabel =
      lang === 'fr'
        ? timeWindow === 'today'
          ? 'Aujourd’hui'
          : timeWindow === '14d'
          ? '14 derniers jours'
          : timeWindow === '30d'
          ? '30 derniers jours'
          : '7 derniers jours'
        : timeWindow === 'today'
        ? 'Today'
        : timeWindow === '14d'
        ? 'Last 14 days'
        : timeWindow === '30d'
        ? 'Last 30 days'
        : 'Last 7 days';

    const validDateStrs = new Set(
      Array.from({ length: windowDays }, (_, i) =>
        format(subDays(new Date(nowTs), i), 'yyyy-MM-dd')
      )
    );

    const safeConsumptions = (allConsumptions || []).filter(
      c =>
        c &&
        typeof c === 'object' &&
        typeof c.name === 'string' &&
        c.name.trim().length > 0 &&
        typeof c.timestamp === 'number' &&
        Number.isFinite(c.timestamp)
    );

    const windowLogs = safeConsumptions.filter(c =>
      validDateStrs.has(format(new Date(c.timestamp), 'yyyy-MM-dd'))
    );

    const loggedMealsCount = windowLogs.length;
    const loggedDaysSet = new Set(
      windowLogs.map(c => format(new Date(c.timestamp), 'yyyy-MM-dd'))
    );
    const loggedDaysCount = loggedDaysSet.size;
    const unloggedDaysCount = Math.max(0, windowDays - loggedDaysCount);

    const classification = this.classifyLoggedMeals(windowLogs, availableFoods);
    const matchedMealsCount = classification.matchedCount;
    const unknownIngredientMealsCount = classification.unclassifiedCount;
    const knownVegetableMealsCount = classification.knownVegetableMealsCount;
    const knownFriedMealsCount = classification.knownFriedMealsCount;

    const totalCalories = Math.round(windowLogs.reduce((s, c) => s + (Number(c.calories) || 0), 0));
    const totalProtein = Math.round(windowLogs.reduce((s, c) => s + (Number(c.protein) || 0), 0));
    const totalCarbs = Math.round(windowLogs.reduce((s, c) => s + (Number(c.carbs) || 0), 0));
    const totalFat = Math.round(windowLogs.reduce((s, c) => s + (Number(c.fat) || 0), 0));

    // Unlogged days are treated as UNKNOWN, never 0 kcal
    const avgLoggedDayCalories = loggedDaysCount > 0 ? Math.round(totalCalories / loggedDaysCount) : null;
    const avgLoggedDayProtein = loggedDaysCount > 0 ? Math.round(totalProtein / loggedDaysCount) : null;
    const avgLoggedDayCarbs = loggedDaysCount > 0 ? Math.round(totalCarbs / loggedDaysCount) : null;
    const avgLoggedDayFat = loggedDaysCount > 0 ? Math.round(totalFat / loggedDaysCount) : null;

    const explicitGoal: UserProfile['primaryGoal'] | null =
      profile?.primaryGoal && typeof profile.primaryGoal === 'string' && profile.primaryGoal.trim()
        ? profile.primaryGoal
        : null;

    const translateGoal = (g: UserProfile['primaryGoal'] | null): string | null => {
      if (!g) return null;
      if (lang === 'fr') {
        if (g === 'Lose Weight') return 'Perdre du poids';
        if (g === 'Build Muscle') return 'Prendre du muscle';
        if (g === 'Gain Weight') return 'Prendre du poids';
        if (g === 'Maintain Weight') return 'Maintenir le poids';
        if (g === 'Eat Healthier') return 'Manger plus sainement';
        if (g === 'Explore') return 'Explorer';
      }
      return g;
    };
    const translatedGoal = translateGoal(explicitGoal);

    const minDaysRequired = windowDays === 1 ? 1 : 3;
    const minMatchedRequired = windowDays === 1 ? 1 : 2;

    let informationStatus: InsightInformationStatus;
    if (loggedMealsCount === 0) {
      informationStatus = 'empty';
    } else if (matchedMealsCount === 0) {
      informationStatus = 'unknown_ingredients';
    } else if (loggedDaysCount < minDaysRequired || matchedMealsCount < minMatchedRequired) {
      informationStatus = 'insufficient_days';
    } else {
      informationStatus = 'sufficient';
    }

    const isSufficientForRecommendation = informationStatus === 'sufficient';

    const denominatorText =
      lang === 'fr'
        ? `${windowLabel} · ${loggedMealsCount} repas enregistré${loggedMealsCount > 1 ? 's' : ''} sur ${loggedDaysCount}/${windowDays} jour${windowDays > 1 ? 's' : ''} · ${matchedMealsCount}/${loggedMealsCount} associé${matchedMealsCount > 1 ? 's' : ''} au catalogue${
            unloggedDaysCount > 0
              ? ` · ${unloggedDaysCount} jour${unloggedDaysCount > 1 ? 's' : ''} non enregistré${unloggedDaysCount > 1 ? 's' : ''} (inconnu)`
              : ''
          }`
        : `${windowLabel} · ${loggedMealsCount} logged ${loggedMealsCount === 1 ? 'meal' : 'meals'} across ${loggedDaysCount}/${windowDays} ${windowDays === 1 ? 'day' : 'days'} · ${matchedMealsCount}/${loggedMealsCount} catalogue-matched${
            unloggedDaysCount > 0
              ? ` · ${unloggedDaysCount} unlogged ${unloggedDaysCount === 1 ? 'day' : 'days'} unknown`
              : ''
          }`;

    let headline = '';
    let summary = '';
    let missingInfoText: string | null = null;
    const whyAmISeeingThis: string[] = [];
    let optionalNextStep: WeeklyInsightNextStep | null = null;

    if (informationStatus === 'empty') {
      if (lang === 'fr') {
        headline = `Aucun repas confirmé sur la période (${windowLabel.toLowerCase()})`;
        summary = `0 repas enregistré sur 0/${windowDays} jour(s). Les ${unloggedDaysCount} jour(s) sans saisie sont traités comme inconnus et non comme 0 kcal.`;
        missingInfoText =
          windowDays === 1
            ? `Information manquante : aucun repas confirmé n’est enregistré aujourd’hui. Enregistrez un repas pour afficher vos totaux basés sur les entrées enregistrées.`
            : `Information manquante : aucun repas confirmé n’est enregistré sur ces ${windowDays} jours. Les jours non enregistrés restent inconnus ; enregistrez des repas pour voir vos tendances basées sur les entrées saisies.`;
        whyAmISeeingThis.push(
          `Dénominateur : 0 repas confirmé sur 0/${windowDays} jour(s) (${unloggedDaysCount} jour(s) non enregistré(s) traités comme inconnus, jamais comme 0 kcal).`,
          `Les bilans résument uniquement les entrées enregistrées ; les jours et repas non enregistrés restent inconnus.`
        );
        if (explicitGoal && translatedGoal) {
          whyAmISeeingThis.push(
            `Objectif choisi : ${translatedGoal}. Cette vue résume uniquement les entrées enregistrées sans comparaison à un objectif calorique quotidien.`
          );
        }
      } else {
        headline = `No confirmed meals logged in ${windowLabel.toLowerCase()}`;
        summary = `0 logged meals across 0/${windowDays} ${windowDays === 1 ? 'day' : 'days'}. All ${unloggedDaysCount} unlogged ${unloggedDaysCount === 1 ? 'day is' : 'days are'} treated as unknown rather than 0 kcal.`;
        missingInfoText =
          windowDays === 1
            ? `Missing information: No confirmed meals are logged today. Log a meal to view totals based on your logged entries.`
            : `Missing information: No confirmed meals are logged across these ${windowDays} days. Unlogged days remain unknown; log meals to view totals and trends based on your logged entries.`;
        whyAmISeeingThis.push(
          `Denominator: 0 confirmed meals across 0/${windowDays} ${windowDays === 1 ? 'day' : 'days'} (${unloggedDaysCount} unlogged ${unloggedDaysCount === 1 ? 'day' : 'days'} treated as unknown, not 0 kcal).`,
          `Insights summarizes logged entries only; unlogged days and meals remain unknown.`
        );
        if (explicitGoal && translatedGoal) {
          whyAmISeeingThis.push(
            `Selected goal: ${translatedGoal}. Insights summarizes logged entries only without daily calorie target comparisons.`
          );
        }
      }
    } else if (informationStatus === 'unknown_ingredients') {
      if (lang === 'fr') {
        headline = `~${avgLoggedDayCalories} kcal/jour enregistré sur ${loggedDaysCount}/${windowDays} jour(s) (ingrédients inconnus)`;
        summary = `Basé sur ${loggedMealsCount} entrée(s) enregistrée(s) (~${avgLoggedDayProtein}g protéines, ~${avgLoggedDayCarbs}g glucides, ~${avgLoggedDayFat}g lipides par jour enregistré), 0/${loggedMealsCount} plat est associé au catalogue. Les ingrédients et tout repas non enregistré restent inconnus — jamais traités comme zéro.`;
        missingInfoText = `Information manquante : ${unknownIngredientMealsCount}/${loggedMealsCount} entrée(s) sont personnalisées ou non classées sans liste d’ingrédients documentée${
          unloggedDaysCount > 0 ? `, et ${unloggedDaysCount} jour(s) sur ${windowDays} ne sont pas enregistrés (inconnus)` : ''
        }. Les totaux affichés reflètent uniquement les entrées enregistrées.`;
        whyAmISeeingThis.push(
          `Dénominateur : ${loggedMealsCount} repas confirmé(s) sur ${loggedDaysCount}/${windowDays} jour(s) (~${avgLoggedDayCalories} kcal/jour enregistré).${
            unloggedDaysCount > 0 ? ` Les ${unloggedDaysCount} jour(s) non enregistré(s) sont traités comme inconnus, non 0 kcal.` : ''
          }`,
          `Ingrédients : 0/${loggedMealsCount} repas associé au catalogue (${unknownIngredientMealsCount} entrée(s) à ingrédients inconnus). MboaFit ne suppose pas l’absence de légumes et le nombre d’entrées n’établit pas une journée complète.`
        );
        if (explicitGoal && translatedGoal) {
          whyAmISeeingThis.push(
            `Objectif choisi : ${translatedGoal}. Cette vue résume uniquement les entrées enregistrées sans comparaison à un objectif calorique quotidien.`
          );
        }
      } else {
        headline = `~${avgLoggedDayCalories} kcal/logged day across ${loggedDaysCount}/${windowDays} ${windowDays === 1 ? 'day' : 'days'} (ingredients unknown)`;
        summary = `Based on ${loggedMealsCount} logged ${loggedMealsCount === 1 ? 'entry' : 'entries'} (~${avgLoggedDayProtein}g protein, ~${avgLoggedDayCarbs}g carbs, ~${avgLoggedDayFat}g fat per logged day), 0/${loggedMealsCount} matched the catalogue. Unknown ingredients and any unlogged meals remain unknown—never zero.`;
        missingInfoText = `Missing information: All ${unknownIngredientMealsCount} logged ${unknownIngredientMealsCount === 1 ? 'entry is a' : 'entries are'} custom or unmatched food without documented ingredients${
          unloggedDaysCount > 0 ? `, and ${unloggedDaysCount} of ${windowDays} days are unlogged (unknown)` : ''
        }. Displayed totals reflect logged entries only.`;
        whyAmISeeingThis.push(
          `Denominator: ${loggedMealsCount} confirmed ${loggedMealsCount === 1 ? 'meal' : 'meals'} on ${loggedDaysCount}/${windowDays} ${windowDays === 1 ? 'day' : 'days'} (~${avgLoggedDayCalories} kcal/logged day).${
            unloggedDaysCount > 0 ? ` The ${unloggedDaysCount} unlogged ${unloggedDaysCount === 1 ? 'day is' : 'days are'} treated as unknown, not 0 kcal.` : ''
          }`,
          `Ingredients: 0/${loggedMealsCount} meals matched the MboaFit catalogue (${unknownIngredientMealsCount} with unknown ingredients). MboaFit does not infer missing vegetables, and entry counts do not establish full-day completeness.`
        );
        if (explicitGoal && translatedGoal) {
          whyAmISeeingThis.push(
            `Selected goal: ${translatedGoal}. Insights summarizes logged entries only without daily calorie target comparisons.`
          );
        }
      }
    } else if (informationStatus === 'insufficient_days') {
      if (lang === 'fr') {
        headline = `Résumé des saisies · ~${avgLoggedDayCalories} kcal/jour enregistré (${loggedDaysCount}/${windowDays} jours)`;
        summary = `Basé sur ${loggedMealsCount} entrée(s) enregistrée(s) sur ${loggedDaysCount}/${windowDays} jours (~${avgLoggedDayProtein}g protéines/jour enregistré ; ${matchedMealsCount}/${loggedMealsCount} associés au catalogue). Les ${unloggedDaysCount} jour(s) non enregistré(s) restent inconnus, non 0 kcal.`;
        missingInfoText = `Information manquante : ${unloggedDaysCount} jour(s) sur ${windowDays} ne comportent aucune saisie (inconnus). Les totaux et moyennes reflètent uniquement les ${loggedMealsCount} entrée(s) enregistrée(s) et ne supposent pas que les journées sont complètes.`;
        whyAmISeeingThis.push(
          `Dénominateur : ${loggedMealsCount} repas confirmé(s) sur ${loggedDaysCount}/${windowDays} jours (~${avgLoggedDayCalories} kcal et ~${avgLoggedDayProtein}g protéines par jour enregistré). Les ${unloggedDaysCount} jour(s) sans saisie sont traités comme inconnus.`,
          `Couverture catalogue : ${matchedMealsCount}/${loggedMealsCount} repas associés au catalogue (${knownVegetableMealsCount} avec légumes/légumineuses documentés, ${knownFriedMealsCount} frits).${
            unknownIngredientMealsCount > 0 ? ` ${unknownIngredientMealsCount} entrée personnalisée a des ingrédients inconnus.` : ''
          }`
        );
        if (explicitGoal && translatedGoal) {
          whyAmISeeingThis.push(
            `Objectif choisi : ${translatedGoal}. Cette vue résume uniquement les entrées enregistrées sans comparaison à un objectif calorique quotidien.`
          );
        }
      } else {
        headline = `Logged summary · ~${avgLoggedDayCalories} kcal/logged day (${loggedDaysCount}/${windowDays} days)`;
        summary = `Based on ${loggedMealsCount} logged ${loggedMealsCount === 1 ? 'entry' : 'entries'} across ${loggedDaysCount}/${windowDays} days (~${avgLoggedDayProtein}g protein/logged day; ${matchedMealsCount}/${loggedMealsCount} catalogue-matched). The ${unloggedDaysCount} unlogged ${unloggedDaysCount === 1 ? 'day is' : 'days are'} treated as unknown, not 0 kcal.`;
        missingInfoText = `Missing information: ${unloggedDaysCount} of ${windowDays} days have no logged entries (unknown). Totals and averages reflect the ${loggedMealsCount} logged ${loggedMealsCount === 1 ? 'entry' : 'entries'} only and do not establish full-day completeness.`;
        whyAmISeeingThis.push(
          `Denominator: ${loggedMealsCount} confirmed ${loggedMealsCount === 1 ? 'meal' : 'meals'} on ${loggedDaysCount}/${windowDays} days (~${avgLoggedDayCalories} kcal and ~${avgLoggedDayProtein}g protein per logged day). The ${unloggedDaysCount} unlogged ${unloggedDaysCount === 1 ? 'day is' : 'days are'} treated as unknown, not 0 kcal.`,
          `Catalogue evidence: ${matchedMealsCount}/${loggedMealsCount} meals matched the catalogue (${knownVegetableMealsCount} with documented vegetables/legumes, ${knownFriedMealsCount} fried).${
            unknownIngredientMealsCount > 0 ? ` ${unknownIngredientMealsCount} custom/unmatched entry has unknown ingredients.` : ''
          }`
        );
        if (explicitGoal && translatedGoal) {
          whyAmISeeingThis.push(
            `Selected goal: ${translatedGoal}. Insights summarizes logged entries only without daily calorie target comparisons.`
          );
        }
      }
    } else {
      // LOGGED ENTRIES WITH CATALOGUE MATCHES (NEVER ASSUMES FULL-DAY COMPLETENESS OR COMPARES DAILY CALORIE TARGETS)
      const mealNames = Array.from(new Set(windowLogs.map(m => m.name).filter(Boolean)));
      const mealPreview =
        mealNames.length <= 2
          ? mealNames.join(' & ')
          : `${mealNames.slice(0, 2).join(', ')} +${mealNames.length - 2}`;

      const rec = this.getContextualRecommendation(
        profile,
        windowDays === 1 ? windowLogs : [],
        windowLogs,
        availableFoods,
        { optionOffset: options?.optionOffset ?? 0, dailyGoal, lang }
      );

      optionalNextStep = {
        food: rec.food,
        reason: rec.reason,
        servingBasis: rec.servingBasis,
        isCatalogueBacked: rec.isCatalogueBacked,
        alternatives: rec.alternatives
      };

      const goalHeadlineSuffix =
        explicitGoal && translatedGoal
          ? ` · ${translatedGoal}`
          : '';

      if (lang === 'fr') {
        headline =
          windowDays === 1
            ? `~${totalCalories} kcal et ~${totalProtein}g de protéines enregistrés aujourd’hui (${loggedMealsCount} repas)${goalHeadlineSuffix}`
            : `~${avgLoggedDayCalories} kcal et ~${avgLoggedDayProtein}g de protéines/jour enregistré (${loggedDaysCount}/${windowDays} jours)${goalHeadlineSuffix}`;

        const unknownClauseFr =
          unknownIngredientMealsCount > 0
            ? ` ${unknownIngredientMealsCount} entrée(s) hors catalogue ont des ingrédients inconnus (non comptées comme absence de légumes).`
            : '';
        const unloggedClauseFr =
          unloggedDaysCount > 0
            ? ` Les ${unloggedDaysCount} jour(s) non enregistré(s) sont traités comme inconnus, non 0 kcal.`
            : ' Tout repas non enregistré reste inconnu.';

        summary = `Basé uniquement sur ${loggedMealsCount} entrée(s) enregistrée(s) (${mealPreview}) : ${knownVegetableMealsCount}/${matchedMealsCount} plat(s) du catalogue incluent des légumes, feuilles ou légumineuses et ${knownFriedMealsCount}/${matchedMealsCount} sont frits. Le nombre de repas ou de jours enregistrés n’établit pas une saisie complète.${unknownClauseFr}${unloggedClauseFr}`;

        whyAmISeeingThis.push(
          `Dénominateur : ${loggedMealsCount} repas confirmé(s) sur ${loggedDaysCount}/${windowDays} jour(s) (~${avgLoggedDayCalories} kcal, ~${avgLoggedDayProtein}g P, ~${avgLoggedDayCarbs}g G, ~${avgLoggedDayFat}g L par jour enregistré).${
            unloggedDaysCount > 0 ? ` Les ${unloggedDaysCount} jour(s) sans saisie sont traités comme inconnus, jamais comme 0 kcal.` : ''
          }`,
          `Preuves du catalogue : ${matchedMealsCount}/${loggedMealsCount} repas associés au catalogue (${knownVegetableMealsCount} avec légumes/légumineuses documentés, ${knownFriedMealsCount} frits). Les chiffres reflètent uniquement les entrées enregistrées.${
            unknownIngredientMealsCount > 0
              ? ` ${unknownIngredientMealsCount} entrée personnalisée a des ingrédients inconnus (aucun jugement qualitatif inventé).`
              : ''
          }`
        );
        if (explicitGoal && translatedGoal) {
          whyAmISeeingThis.push(
            `Objectif choisi : ${translatedGoal}. Cette vue résume uniquement les entrées enregistrées sans comparaison à un objectif calorique quotidien.`
          );
        }
      } else {
        headline =
          windowDays === 1
            ? `~${totalCalories} kcal & ~${totalProtein}g protein logged today (${loggedMealsCount} ${loggedMealsCount === 1 ? 'meal' : 'meals'})${goalHeadlineSuffix}`
            : `~${avgLoggedDayCalories} kcal & ~${avgLoggedDayProtein}g protein/logged day (${loggedDaysCount}/${windowDays} days)${goalHeadlineSuffix}`;

        const unknownClauseEn =
          unknownIngredientMealsCount > 0
            ? ` ${unknownIngredientMealsCount} unmatched ${unknownIngredientMealsCount === 1 ? 'entry has' : 'entries have'} unknown ingredients (never treated as missing vegetables).`
            : '';
        const unloggedClauseEn =
          unloggedDaysCount > 0
            ? ` The ${unloggedDaysCount} unlogged ${unloggedDaysCount === 1 ? 'day is' : 'days are'} treated as unknown, not 0 kcal.`
            : ' Any unlogged meals remain unknown.';

        summary = `Based only on ${loggedMealsCount} logged ${loggedMealsCount === 1 ? 'entry' : 'entries'} (${mealPreview}): ${knownVegetableMealsCount} of ${matchedMealsCount} catalogue-matched ${matchedMealsCount === 1 ? 'dish includes' : 'dishes include'} documented vegetables, leafy greens, or legumes, and ${knownFriedMealsCount} of ${matchedMealsCount} ${knownFriedMealsCount === 1 ? 'uses' : 'use'} fried preparation. Counts of meals or logged days do not establish full-day completeness.${unknownClauseEn}${unloggedClauseEn}`;

        whyAmISeeingThis.push(
          `Denominator: ${loggedMealsCount} confirmed ${loggedMealsCount === 1 ? 'meal' : 'meals'} across ${loggedDaysCount}/${windowDays} ${windowDays === 1 ? 'day' : 'days'} (~${avgLoggedDayCalories} kcal, ~${avgLoggedDayProtein}g P, ~${avgLoggedDayCarbs}g C, ~${avgLoggedDayFat}g F per logged day).${
            unloggedDaysCount > 0 ? ` The ${unloggedDaysCount} unlogged ${unloggedDaysCount === 1 ? 'day is' : 'days are'} treated as unknown, not 0 kcal.` : ''
          }`,
          `Catalogue evidence: ${matchedMealsCount} of ${loggedMealsCount} logged ${loggedMealsCount === 1 ? 'meal' : 'meals'} matched the catalogue (${knownVegetableMealsCount} with documented vegetables/legumes, ${knownFriedMealsCount} fried). Totals reflect logged entries only.${
            unknownIngredientMealsCount > 0
              ? ` ${unknownIngredientMealsCount} custom/unmatched entry has unknown ingredients and receives no fabricated quality judgment.`
              : ''
          }`
        );
        if (explicitGoal && translatedGoal) {
          whyAmISeeingThis.push(
            `Selected goal: ${translatedGoal}. Insights summarizes logged entries only without daily calorie target comparisons.`
          );
        }
      }
    }

    return {
      timeWindow,
      windowDays,
      windowLabel,
      loggedMealsCount,
      loggedDaysCount,
      unloggedDaysCount,
      matchedMealsCount,
      unknownIngredientMealsCount,
      knownVegetableMealsCount,
      knownFriedMealsCount,
      totalCalories,
      totalProtein,
      totalCarbs,
      totalFat,
      avgLoggedDayCalories,
      avgLoggedDayProtein,
      avgLoggedDayCarbs,
      avgLoggedDayFat,
      explicitGoal,
      translatedGoal,
      dailyGoal,
      informationStatus,
      isSufficientForRecommendation,
      denominatorText,
      headline,
      summary,
      missingInfoText,
      whyAmISeeingThis,
      optionalNextStep
    };
  }

  static evaluateGoalCompatibility(food: FoodItemTemplate | ConsumptionRecord | null | undefined, goal?: string | null) {
    // Preserve crash-resistance fallback for invalid or synthetic event inputs
    if (!food || typeof food !== 'object' || !food.name || typeof food.name !== 'string' || !food.name.trim()) {
      return {
        level: 'Moderate',
        reason: 'Select a food to evaluate goal compatibility.'
      };
    }

    const { isKnown, knowledge, matchedTemplate } = this.isKnownCatalogueFood(food);

    // Prevent fabricated or unsupported qualitative judgments about unknown or custom foods
    if (!isKnown) {
      return {
        level: 'Unknown',
        reason: 'Ingredients and preparation are not documented in the MboaFit catalogue, so no qualitative judgment is made.'
      };
    }

    // Do NOT fabricate goal-specific judgments when the user has not chosen a goal
    if (!goal || typeof goal !== 'string' || !goal.trim()) {
      return {
        level: 'None',
        reason: 'No personal goal selected.'
      };
    }

    const currentGoal = goal.trim();
    
    if (knowledge && knowledge.goalCompatibility) {
       let goalKey: keyof typeof knowledge.goalCompatibility | undefined;
       if (currentGoal === 'Lose Weight') goalKey = 'weightLoss';
       else if (currentGoal === 'Maintain Weight') goalKey = 'weightMaintenance';
       else if (currentGoal === 'Gain Weight') goalKey = 'weightGain';
       else if (currentGoal === 'Build Muscle') goalKey = 'muscleBuilding';
       else if (currentGoal === 'Eat Healthier') goalKey = 'healthyEating';

       if (goalKey && knowledge.goalCompatibility[goalKey]) {
          return knowledge.goalCompatibility[goalKey];
       }
    }

    const richFood: any = matchedTemplate || food;

    if (richFood.goalCompatibility && richFood.goalCompatibility[currentGoal]) {
       return richFood.goalCompatibility[currentGoal];
    }

    const analysis = this.analyzeFood(food);
    let level = 'Moderate';
    let reason = 'Can be enjoyed as part of a varied diet.';
    
    if (currentGoal === 'Lose Weight') {
      if (analysis.healthScore >= 80 && analysis.satietyScore >= 60) {
        level = 'Excellent';
        reason = 'Moderate energy density and helps with satiety.';
      } else if (analysis.healthScore > 0 && analysis.healthScore < 60) {
        level = 'Poor';
        reason = 'Higher in energy density per serving.';
      }
    } else if (currentGoal === 'Build Muscle') {
      if (analysis.goodSourceOf.includes('Protein') || (richFood.protein && richFood.protein >= 18)) {
        level = 'Excellent';
        reason = 'Provides protein to support muscle maintenance and growth.';
      } else if (analysis.goodSourceOf.includes('Carbohydrates')) {
        level = 'Moderate';
        reason = 'Provides carbohydrates for training energy.';
      }
    } else if (currentGoal === 'Gain Weight') {
      if (analysis.bestFor.includes('Weight Gain') || (richFood.calories && richFood.calories >= 500)) {
        level = 'Excellent';
        reason = 'Energy-dense dish that helps increase daily calorie intake.';
      } else {
        level = 'Moderate';
        reason = 'Contributes nutrients with moderate total energy.';
      }
    } else if (currentGoal === 'Eat Healthier' || currentGoal === 'Maintain Weight') {
      if (analysis.healthScore >= 80) {
         level = 'Excellent';
         reason = 'Balanced nutrient profile from the MboaFit catalogue.';
      } else {
         level = 'Moderate';
         reason = 'Fits into a balanced weekly rotation.';
      }
    }
    
    return { level, reason };
  }

  static getDailySummary(
    profile: UserProfile | undefined,
    currentDayLogs: ConsumptionRecord[],
    dailyGoal: number
  ): DailySummaryResult {
    const explicitGoal = profile?.primaryGoal || null;
    const safeLogs = (currentDayLogs || []).filter(c => c && typeof c === 'object');
    const cals = safeLogs.reduce((sum, c) => sum + (c.calories || 0), 0);
    const protein = safeLogs.reduce((sum, c) => sum + (c.protein || 0), 0);
    const classification = this.classifyLoggedMeals(safeLogs);
    const nutritionScore = this.calculateOverallScore(safeLogs, dailyGoal, explicitGoal || '');
    
    let biggestSuccess = "You logged your meals today.";
    if (protein > 50) biggestSuccess = "Solid estimated protein intake logged today.";
    else if (cals <= dailyGoal && explicitGoal === 'Lose Weight') biggestSuccess = "Logged intake is within your daily calorie reference.";
    else if (cals > dailyGoal * 0.8 && explicitGoal === 'Gain Weight') biggestSuccess = "Logged intake is approaching your calorie surplus reference.";
    
    let improvement = "Keep logging confirmed portions to track your weekly balance.";
    let dailyFocus = "";
    let goalProgress = explicitGoal ? "In Progress" : "Logged";
    
    if (safeLogs.length === 0) {
      biggestSuccess = "Ready when you are.";
      improvement = "No meals logged yet today.";
      dailyFocus = "";
      goalProgress = "Waiting for data";
    } else if (classification.matchedCount === 0) {
      // Unknown ingredients only — do not make unsupported food-group or goal claims
      improvement = "Logged entries are custom or unclassified.";
      dailyFocus = "Your estimated calories and macros are recorded. Match dishes to the MboaFit catalogue when possible to see ingredient-based suggestions.";
      goalProgress = "Partial Data";
    } else {
      if (explicitGoal === 'Lose Weight') {
        if (cals > dailyGoal) {
          improvement = "Above daily energy reference.";
          dailyFocus = `Today's logged meals total ~${Math.round(cals)} kcal vs. your ~${dailyGoal} kcal reference. If you're hungry later, a lighter steamed or grilled dish can help balance the week.`;
          goalProgress = "Above Reference";
        } else if (classification.knownVegetableMealsCount === 0 && classification.matchedCount >= 2) {
          improvement = "Optional fiber boost.";
          dailyFocus = "Across your catalogue-matched meals today, no leafy vegetable dish is logged yet. Adding a vegetable side or sauce is one optional way to add fiber.";
          goalProgress = "Supports Weight Loss";
        }
      } else if (explicitGoal === 'Build Muscle') {
        if (protein < 45) {
           improvement = "Optional protein addition.";
           dailyFocus = `Today's logged meals provide ~${Math.round(protein)}g estimated protein so far. Beans, fish, eggs, or chicken are easy local options if you want more protein.`;
           goalProgress = "Building Protein";
        } else {
           improvement = "Steady protein logged.";
           dailyFocus = `You've logged ~${Math.round(protein)}g estimated protein across ${safeLogs.length} meals today toward your muscle-building goal.`;
           goalProgress = "Supports Muscle Building";
        }
      } else if (explicitGoal === 'Gain Weight') {
        if (cals < dailyGoal * 0.8) {
           improvement = "Energy intake below target.";
           dailyFocus = `You've logged ~${Math.round(cals)} kcal so far today toward your ~${dailyGoal} kcal reference. Energy-dense local staples like groundnut sauces, avocado, or plantain can help add calories.`;
           goalProgress = "Building Surplus";
        } else {
           improvement = "Steady energy intake.";
           dailyFocus = `You've logged ~${Math.round(cals)} kcal across ${safeLogs.length} meals today toward your weight-gain goal.`;
           goalProgress = "Supports Weight Gain";
        }
      } else if (classification.knownVegetableMealsCount === 0 && classification.matchedCount >= 2) {
        dailyFocus = "Across your catalogue-matched meals today, no vegetable or leafy dish is logged yet. A traditional leafy sauce or side is one optional addition.";
      }
    }
    
    return {
      nutritionScore,
      biggestSuccess,
      improvement,
      dailyFocus,
      goalProgress
    };
  }

  // --- Internal Helpers ---
  private static calculateConfidence(profile: UserProfile | undefined, logs: ConsumptionRecord[]): number {
    let confidence = 0.5;
    if (profile?.age && profile?.weightKg && profile?.heightCm && profile?.activityLevel && profile?.primaryGoal) {
      confidence += 0.3;
    }
    const safeLogs = (logs || []).filter(c => c && typeof c === 'object');
    if (safeLogs.length > 2) {
      confidence += 0.15;
    }
    return Math.min(1.0, confidence);
  }

  private static calculateOverallScore(logs: ConsumptionRecord[], dailyGoal: number, goal: string): number {
    const safeLogs = (logs || []).filter(c => c && typeof c === 'object');
    if (safeLogs.length === 0) return 0;
    const cals = safeLogs.reduce((sum, c) => sum + (c.calories || 0), 0);
    const protein = safeLogs.reduce((sum, c) => sum + (c.protein || 0), 0);
    
    let score = 80;
    const hasSugary = safeLogs.some(c => (c.name || '').toLowerCase().includes('coke') || (c.name || '').toLowerCase().includes('soda'));
    const hasFried = safeLogs.some(c => (c.name || '').toLowerCase().includes('fried'));
    const hasVeggie = safeLogs.some(c => (c.name || '').toLowerCase().includes('salad') || (c.name || '').toLowerCase().includes('eru') || (c.name || '').toLowerCase().includes('vegetable'));
    
    if (hasSugary) score -= 15;
    if (hasFried) score -= 10;
    if (hasVeggie) score += 10;
    if (protein > 50) score += 10;
    
    if (goal === 'Lose Weight') {
      if (cals > dailyGoal) score -= 20;
      else score += 10;
    }
    return Math.max(0, Math.min(100, score));
  }

  private static evaluateGoalStatus(logs: ConsumptionRecord[], dailyGoal: number, goal: string): GoalStatus {
    const safeLogs = (logs || []).filter(c => c && typeof c === 'object');
    const cals = safeLogs.reduce((sum, c) => sum + (c.calories || 0), 0);
    const protein = safeLogs.reduce((sum, c) => sum + (c.protein || 0), 0);

    if (safeLogs.length === 0) {
      return { status: "No Data", reason: "Start logging your meals to see how they impact your goals." };
    }

    if (goal === 'Lose Weight') {
      if (cals > dailyGoal) return { status: "Slows Progress", reason: "Today's calorie intake exceeded your target." };
      return { status: "Supports Weight Loss", reason: "Today's meals remained within your calorie target." };
    }
    if (goal === 'Build Muscle') {
      if (protein > 50) return { status: "Supports Muscle Building", reason: "You consumed adequate protein to support muscle synthesis." };
      return { status: "Needs Improvement", reason: "Protein intake was a bit low for optimal muscle growth." };
    }
    if (goal === 'Gain Weight') {
      if (cals > dailyGoal * 0.9) return { status: "Supports Weight Gain", reason: "You are hitting your calorie surplus." };
      return { status: "Slows Progress", reason: "Calorie intake was too low to effectively gain weight." };
    }
    
    return { status: "Supports Health", reason: "You are maintaining healthy tracking habits." };
  }

  private static generateDailyInsights(logs: ConsumptionRecord[], dailyGoal: number, goal: string) {
    const safeLogs = (logs || []).filter(c => c && typeof c === 'object');
    if (safeLogs.length === 0) {
      return {
        biggestWin: { title: "Getting Started", description: "Every journey begins with a single step." },
        improvement: { title: "Log a Meal", description: "You haven't logged any food today." },
        nextAction: { title: "Log a meal to get started", description: "Based on what you've logged so far, we don't have enough data yet. Log a few meals to make recommendations more personal." },
        educationalInsight: { title: "Did You Know?", description: "Tracking your food is the most effective way to understand your nutrition habits." }
      };
    }

    const cals = safeLogs.reduce((sum, c) => sum + (c.calories || 0), 0);
    const protein = safeLogs.reduce((sum, c) => sum + (c.protein || 0), 0);
    const sortedLogs = [...safeLogs].sort((a, b) => b.timestamp - a.timestamp);
    const classification = this.classifyLoggedMeals(safeLogs);

    let biggestWin = { title: "Consistent Tracking", description: "You successfully logged meals today." };
    if (protein > 30) biggestWin = { title: "Strong Protein Intake", description: "You've included good sources of protein which helps with satiety and recovery." };
    else if (cals <= dailyGoal && goal === 'Lose Weight') biggestWin = { title: "On Track", description: "You are currently on track with your calorie target." };

    let improvement = { title: "Balanced Plate", description: "Try to ensure every meal has a good mix of nutrients." };
    let nextAction =
      classification.vegetablePresenceState === 'PRESENT'
        ? {
            title: "Steady meal balance",
            description: `Your ${safeLogs.length} logged item(s) today already include vegetables or plant-rich foods (${Math.round(cals)} kcal, ${Math.round(protein)}g protein total).`
          }
        : classification.vegetablePresenceState === 'INCOMPLETE_DATA'
        ? {
            title: "Summary of recorded macros",
            description:
              classification.unclassifiedCount > 0
                ? `You have logged ${safeLogs.length} item(s) (${Math.round(cals)} kcal, ${Math.round(protein)}g protein). Ingredient details aren't available for custom or unmatched entries, so MboaFit only summarizes your recorded macros.`
                : `You have logged 1 meal so far today (${Math.round(cals)} kcal, ${Math.round(protein)}g protein). Log additional meals when ready to see a fuller daily breakdown.`
          }
        : {
            title: "Optional variety idea",
            description: `Across your ${safeLogs.length} catalogue-matched meals today (${Math.round(cals)} kcal), no vegetable or leafy dish is recorded yet. If you like, a vegetable sauce or side can add fiber.`
          };
    let educationalInsight = { title: "Did You Know?", description: "Combining protein, complex carbs, and traditional leafy sauces supports steady energy across the day." };

    const sugaryDrink = sortedLogs.find(c => isSweetenedDrink(c.name || '', c.sugar, c.calories, c.category));
    const waterAfterSugary = sugaryDrink && sortedLogs.find(c => isWaterOrUnsweetenedDrink(c.name || '', c.sugar, c.calories, c.category) && c.timestamp > sugaryDrink.timestamp);
    const friedFood = sortedLogs.find(c => (c.name || '').toLowerCase().includes('fried') || (c.name || '').toLowerCase().includes('puff'));

    if (sugaryDrink && !waterAfterSugary) {
      improvement = { title: "Reduce Sugary Drinks", description: `${sugaryDrink.name || 'Sugary drink'} contributed unnecessary calories today.` };
      nextAction = { title: "Hydrate for your next choice", description: `You had ${sugaryDrink.name || 'a sugary drink'} earlier. Replacing your next drink with water can help stabilize your energy and reduce hidden calories.` };
      educationalInsight = { title: "Did You Know?", description: "Sugary drinks cause rapid spikes in blood sugar, often followed by crashes that increase hunger." };
    } else if (sugaryDrink && waterAfterSugary) {
      biggestWin = { title: "Hydration Focus Completed ✓", description: "You replaced a sugary drink habit by logging water." };
      improvement = { title: "Watch the Oil", description: "Try to keep meals light and avoid deep frying." };
      nextAction = { title: "Keep the momentum going", description: "You've already made a great swap with water today. Consider adding a high-fiber side to your next meal to maintain steady energy." };
      educationalInsight = { title: "Did You Know?", description: "Water helps your body process nutrients and keeps you feeling full longer." };
    } else if (friedFood) {
      improvement = { title: "Watch the Oil", description: `${friedFood.name || 'Fried food'} adds a significant amount of fat.` };
      nextAction = { title: "Opt for a lighter preparation", description: `Since you had ${friedFood.name || 'fried food'} earlier, choosing a boiled or grilled option next can naturally balance your fat intake for the day.` };
      educationalInsight = { title: "Did You Know?", description: "Frying food significantly increases its calorie density without improving how full it makes you feel." };
    } else if (protein < 20 && goal === 'Build Muscle') {
      improvement = { title: "Increase Protein", description: "Your protein intake is quite low so far today." };
      nextAction = { title: "Prioritize protein in your next meal", description: "Your logged meals are a bit low in protein right now. Adding beans, eggs, or fish will help support your muscle-building goal." };
      educationalInsight = { title: "Did You Know?", description: "Protein is the building block of muscle. Without it, workouts won't yield optimal results." };
    }

    return { biggestWin, improvement, nextAction, educationalInsight };
  }

  private static analyzeMeals(logs: ConsumptionRecord[], goal: string): MealAnalysisResult[] {
    const meals = ['Breakfast', 'Lunch', 'Dinner', 'Snacks'];
    const results: MealAnalysisResult[] = [];
    const safeLogs = (logs || []).filter(c => c && typeof c === 'object');

    for (const meal of meals) {
      const mealLogs = safeLogs.filter(c => c.mealCategory === meal);
      if (mealLogs.length === 0) continue;

      const cals = mealLogs.reduce((sum, c) => sum + (c.calories || 0), 0);
      const protein = mealLogs.reduce((sum, c) => sum + (c.protein || 0), 0);
      
      let nutritionScore = 80;
      let positiveChoice = "Good source of energy.";
      let improvement = "Consider a more balanced mix of nutrients.";
      let nextSuggestion = "Try adding a side of vegetables or fruit.";
      let goalImpact = "Neutral";

      if (protein > 15) {
        positiveChoice = "Excellent choice adding a solid source of protein.";
        nutritionScore += 10;
      }
      
      const hasVeggie = mealLogs.some(c => (c.name || '').toLowerCase().includes('salad') || (c.name || '').toLowerCase().includes('eru') || (c.name || '').toLowerCase().includes('fruit'));
      if (hasVeggie) {
         positiveChoice = "Great choice including fiber-rich or fresh foods.";
         nutritionScore += 15;
      }

      const sugaryDrink = mealLogs.find(c => isSweetenedDrink(c.name || '', c.sugar, c.calories, c.category));
      const friedFood = mealLogs.find(c => (c.name || '').toLowerCase().includes('fried'));

      if (sugaryDrink) {
        improvement = `This meal included a significant amount of sugar from ${(sugaryDrink.name || '').toLowerCase()}.`;
        nextSuggestion = "Replacing sugary drinks with water would significantly reduce calories.";
        nutritionScore -= 20;
      } else if (friedFood) {
        improvement = `This meal was heavy due to ${(friedFood.name || '').toLowerCase()}.`;
        nextSuggestion = "Choosing a grilled or boiled option next time would reduce unnecessary calories.";
        nutritionScore -= 15;
      }

      if (goal === 'Lose Weight') {
        if (cals > 800) goalImpact = "Slows Progress (High Calories)";
        else goalImpact = "Supports Weight Loss";
      } else if (goal === 'Build Muscle') {
        if (protein > 20) goalImpact = "Supports Muscle Building";
        else goalImpact = "Needs More Protein";
      }

      nutritionScore = Math.max(0, Math.min(100, nutritionScore));

      results.push({
        mealName: meal,
        goalImpact,
        positiveChoice,
        improvement,
        nextSuggestion,
        nutritionScore
      });
    }

    return results;
  }

  private static analyzeWeekly(weeklyLogs: ConsumptionRecord[], goal: string): WeeklyPatternResult {
    let habitScore = 80;
    
    let breakfastCount = 0;
    let sugaryDrinks = 0;
    let friedFoods = 0;
    let veggieCount = 0;
    let highProteinCount = 0;

    const safeLogs = (weeklyLogs || []).filter(c => c && typeof c === 'object');
    const daysLogged = new Set(safeLogs.map(c => new Date(c.timestamp).toDateString()));

    safeLogs.forEach(c => {
      if (c.mealCategory === 'Breakfast') breakfastCount++;
      const name = (c.name || '').toLowerCase();
      if (isSweetenedDrink(c.name || '', c.sugar, c.calories, c.category)) sugaryDrinks++;
      if (name.includes('fried') || name.includes('puff')) friedFoods++;
      if (name.includes('salad') || name.includes('eru') || name.includes('vegetable')) veggieCount++;
      if ((c.protein || 0) > 20) highProteinCount++;
    });

    let breakfastConsistency = breakfastCount >= daysLogged.size * 0.7 ? "Consistent" : "Inconsistent";
    let sugaryDrinkTrend = sugaryDrinks > 3 ? "High" : "Low";
    let friedFoodTrend = friedFoods > 3 ? "High" : "Moderate";
    let vegetableTrend = veggieCount >= 3 ? "Good" : "Needs Improvement";
    let proteinTrend = highProteinCount >= 4 ? "Strong" : "Average";

    if (daysLogged.size < 3) {
      habitScore -= 20;
    }
    if (sugaryDrinks > 3) habitScore -= 15;
    if (friedFoods > 3) habitScore -= 10;
    if (veggieCount >= 3) habitScore += 15;

    let weeklyFocus = "Keep up your current habits! You are maintaining a great balance.";
    if (sugaryDrinks > 3) {
      weeklyFocus = "Replace one sugary drink with water each day to significantly reduce calorie intake.";
    } else if (friedFoods > 3) {
      weeklyFocus = "Try to choose grilled or boiled options instead of fried foods a few times this week.";
    } else if (breakfastCount < daysLogged.size * 0.5) {
      weeklyFocus = "Try adding a small, quick breakfast like boiled eggs to start your day with energy.";
    }

    return {
      habitScore: Math.max(0, Math.min(100, habitScore)),
      proteinTrend,
      vegetableTrend,
      friedFoodTrend,
      sugaryDrinkTrend,
      breakfastConsistency,
      weeklyFocus
    };
  }
}
