import { commonFoods } from '../../data/foodDatabase';
import { shiftLocalDateKey, toLocalDateKey, parseLocalDateKey } from '../../lib/dateUtils';
import { RecommendationEngine } from '../../lib/RecommendationEngine';
import type {
  ConsumptionRecord,
  FoodItemTemplate,
  MealCategory,
  UserProfile
} from '../../types';
import {
  foldText,
  isAlcoholicDrink,
  isFoodBlockedByDietaryPreference,
  isSweetenedDrink,
  isVegetableOrLeafyDish,
  isWaterOrUnsweetenedDrink
} from '../nutrition/foodClassifiers';
import type { PersonalNutritionEvaluation } from '../nutrition/nutritionIntelligenceEngine';

export interface DrinkBreakdownInsight {
  totalLogs: number;
  totalCalories: number;
  shareOfWindowCaloriesPct: number | null;
  waterOrLightCount: number;
  sweetenedCount: number;
  alcoholicCount: number;
  otherDrinkCount: number;
  sweetOrAlcoholCalories: number;
  alcoholicCalories: number;
  estimatedAlcoholNonMacroKcal: number;
}

export interface CategoryDayStat {
  category: MealCategory;
  daysCount: number;
  entryCount: number;
}

export interface MealTimingInsight {
  earliestClock: string | null;
  latestClock: string | null;
  medianSpanHours: number | null;
  topMealCategory: MealCategory | null;
  loggedDaysCount: number;
  lateEveningCount: number;
  lateEveningPct: number;
  categoryDayCounts: CategoryDayStat[];
}

export interface WeekdayWeekendInsight {
  weekdayDays: number;
  weekendDays: number;
  weekdayAvgCalories: number | null;
  weekendAvgCalories: number | null;
  weekdayAvgProtein: number | null;
  weekendAvgProtein: number | null;
  weekdayDrinkRate: number | null;
  weekendDrinkRate: number | null;
  weekdayFriedRate: number | null;
  weekendFriedRate: number | null;
  isReliableComparison: boolean;
}

export interface TopMacroContributor {
  name: string;
  count: number;
  totalCalories: number;
  totalProtein: number;
  totalFiber: number;
}

export interface TopContributorsInsight {
  protein: TopMacroContributor[];
  fiberOrGreens: TopMacroContributor[];
  liquidCalories: TopMacroContributor[];
}

export interface LocalSwapSuggestion {
  fromName: string;
  fromCount: number;
  fromAvgCalories: number;
  fromAvgProtein: number;
  isDrinkSwap: boolean;
  toFoodId: string;
  toName: string;
  toServing: string;
  toCalories: number;
  toProtein: number;
  toPrepMethod?: string;
  kcalDelta: number;
  proteinDelta: number;
}

export interface WeightTrendProStats {
  entryCount: number;
  spanDays: number;
  hasRollingTrend: boolean;
  rollingDeltaKg: number | null;
  latestWeightKg: number | null;
}

export interface PaceAndWeightInsight {
  isPersonalized: boolean;
  targetCalories: number | null;
  completedLoggedDays: number;
  within10Pct: number;
  above10Pct: number;
  below10Pct: number;
  weight: WeightTrendProStats;
}

export interface HeatmapDayCell {
  dateKey: string;
  dayNumber: number;
  count: number;
  calories: number;
  isLogged: boolean;
  isCompleted: boolean;
  isToday: boolean;
  intensity: 0 | 1 | 2 | 3;
}

export interface StreakHeatmapInsight {
  currentStreakDays: number;
  best30dStreakDays: number;
  bestWindowStreakDays: number;
  logged30dCount: number;
  completed30dCount: number;
  last30Days: HeatmapDayCell[];
}

export interface ProInsightsSummary {
  drinks: DrinkBreakdownInsight;
  timing: MealTimingInsight;
  weekdayVsWeekend: WeekdayWeekendInsight;
  topContributors: TopContributorsInsight;
  localSwaps: LocalSwapSuggestion[];
  paceAndWeight: PaceAndWeightInsight;
  streakAndHeatmap: StreakHeatmapInsight;
}

const MEAL_CATEGORIES: MealCategory[] = ['Breakfast', 'Lunch', 'Dinner', 'Snacks'];
const FRIED_KEYWORDS = ['fried', 'frit', 'puff', 'beignet', 'chips', 'frites', 'dodo', 'accra', 'makala'];

function isFriedLog(log: ConsumptionRecord, template?: FoodItemTemplate): boolean {
  if (template?.preparationMethod === 'Fried') return true;
  const name = foldText(log.name);
  return FRIED_KEYWORDS.some(k => name.includes(k));
}

function formatClock(totalMinutes: number): string {
  const h = Math.floor(totalMinutes / 60) % 24;
  const m = totalMinutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 0) {
    return (sorted[mid - 1] + sorted[mid]) / 2;
  }
  return sorted[mid];
}

function buildFoodLookupMap(foods: FoodItemTemplate[]): Map<string, FoodItemTemplate> {
  const map = new Map<string, FoodItemTemplate>();
  for (const food of foods) {
    if (food?.id) map.set(food.id, food);
  }
  return map;
}

function matchLogTemplate(
  log: ConsumptionRecord,
  foodsById: Map<string, FoodItemTemplate>,
  availableFoods: FoodItemTemplate[]
): FoodItemTemplate | undefined {
  if (log.foodId && foodsById.has(log.foodId)) {
    return foodsById.get(log.foodId);
  }
  return RecommendationEngine.matchLogToCatalogue(log, availableFoods);
}

/**
 * Computes all 7 grounded MboaFit PRO insights deterministically from confirmed logs,
 * user dietary restrictions, completed-day flags, and weigh-ins (never inventing unlogged days).
 */
export function computeProInsights(params: {
  windowLogs: ConsumptionRecord[];
  allLogs: ConsumptionRecord[];
  windowDateKeys?: string[];
  todayKey: string;
  completedLogDates: Record<string, boolean>;
  profile?: UserProfile;
  profileEvaluation: PersonalNutritionEvaluation;
  availableFoods?: FoodItemTemplate[];
  longestWindowRun?: number;
}): ProInsightsSummary {
  const {
    windowLogs,
    allLogs,
    todayKey,
    completedLogDates,
    profile,
    profileEvaluation,
    availableFoods = commonFoods,
    longestWindowRun = 0
  } = params;

  const foodsById = buildFoodLookupMap(availableFoods);

  // --- 1, 2, 4: Drinks breakdown, Meal timing, and Dish grouping across windowLogs ---
  let totalWindowCalories = 0;
  let totalDrinkLogs = 0;
  let drinkCalories = 0;
  let waterOrLightCount = 0;
  let sweetenedCount = 0;
  let alcoholicCount = 0;
  let otherDrinkCount = 0;
  let sweetOrAlcoholCalories = 0;
  let alcoholicCalories = 0;
  let estimatedAlcoholNonMacroKcal = 0;

  let minMinute = Number.POSITIVE_INFINITY;
  let maxMinute = -1;
  let lateEveningCount = 0;
  const catDays = new Map<MealCategory, Set<string>>();
  const catCounts = new Map<MealCategory, number>();
  for (const cat of MEAL_CATEGORIES) {
    catDays.set(cat, new Set());
    catCounts.set(cat, 0);
  }

  const dayBuckets = new Map<
    string,
    {
      dateKey: string;
      calories: number;
      protein: number;
      sweetOrAlcoholDrinks: number;
      friedCount: number;
      minMin: number;
      maxMin: number;
      entryCount: number;
    }
  >();

  interface GroupAcc {
    name: string;
    foodId?: string;
    count: number;
    totalCalories: number;
    totalProtein: number;
    totalFiber: number;
    isVegOrGreens: boolean;
    isDrink: boolean;
    isSweetOrAlcohol: boolean;
    isWaterOrLight: boolean;
    isFried: boolean;
    category?: string;
  }
  const dishGroups = new Map<string, GroupAcc>();

  for (const log of windowLogs) {
    if (!log || typeof log !== 'object') continue;
    const template = matchLogTemplate(log, foodsById, availableFoods);
    const name = (log.name || template?.name || '').trim();
    if (!name) continue;

    const cal = Math.max(0, Number(log.calories) || 0);
    const protein = Math.max(0, Number(log.protein) || 0);
    const carbs = Number(log.carbs);
    const fat = Number(log.fat);
    const fiber =
      typeof log.fiber === 'number' && Number.isFinite(log.fiber) && log.fiber >= 0
        ? log.fiber
        : typeof template?.fiber === 'number' && Number.isFinite(template.fiber)
          ? template.fiber * Math.max(0.25, Number(log.servings) || 1)
          : 0;
    const sugar = log.sugar ?? template?.sugar;
    const category = log.category || template?.category;

    totalWindowCalories += cal;

    const isAlcohol = isAlcoholicDrink(name, category);
    const isWaterLight = !isAlcohol && isWaterOrUnsweetenedDrink(name, sugar, cal, category);
    const isSweet = !isAlcohol && !isWaterLight && isSweetenedDrink(name, sugar, cal, category);
    const isDrink = category === 'Drinks' || isAlcohol || isWaterLight || isSweet;

    if (isDrink) {
      totalDrinkLogs += 1;
      drinkCalories += Math.round(cal);
      if (isAlcohol) {
        alcoholicCount += 1;
        alcoholicCalories += Math.round(cal);
        sweetOrAlcoholCalories += Math.round(cal);
        if (
          Number.isFinite(protein) &&
          Number.isFinite(carbs) &&
          Number.isFinite(fat) &&
          carbs >= 0 &&
          fat >= 0
        ) {
          const macroKcal = protein * 4 + carbs * 4 + fat * 9;
          estimatedAlcoholNonMacroKcal += Math.max(0, Math.round(cal - macroKcal));
        }
      } else if (isWaterLight) {
        waterOrLightCount += 1;
      } else if (isSweet) {
        sweetenedCount += 1;
        sweetOrAlcoholCalories += Math.round(cal);
      } else {
        otherDrinkCount += 1;
      }
    }

    const dt = new Date(log.timestamp);
    const mins = dt.getHours() * 60 + dt.getMinutes();
    if (mins < minMinute) minMinute = mins;
    if (mins > maxMinute) maxMinute = mins;
    if (dt.getHours() >= 21) lateEveningCount += 1;

    const dk = toLocalDateKey(log.timestamp);
    const rawCat = log.mealCategory;
    const mc: MealCategory = MEAL_CATEGORIES.includes(rawCat) ? rawCat : 'Snacks';
    catDays.get(mc)!.add(dk);
    catCounts.set(mc, (catCounts.get(mc) || 0) + 1);

    const fried = isFriedLog(log, template);
    const bucket = dayBuckets.get(dk) || {
      dateKey: dk,
      calories: 0,
      protein: 0,
      sweetOrAlcoholDrinks: 0,
      friedCount: 0,
      minMin: Number.POSITIVE_INFINITY,
      maxMin: -1,
      entryCount: 0
    };
    bucket.calories += cal;
    bucket.protein += protein;
    if (isAlcohol || isSweet) bucket.sweetOrAlcoholDrinks += 1;
    if (fried) bucket.friedCount += 1;
    if (mins < bucket.minMin) bucket.minMin = mins;
    if (mins > bucket.maxMin) bucket.maxMin = mins;
    bucket.entryCount += 1;
    dayBuckets.set(dk, bucket);

    const key = foldText(name);
    const isVeg =
      (template ? RecommendationEngine.isKnownVegetableOrPlantFood(template) : false) ||
      isVegetableOrLeafyDish(name, fiber, category);
    const prev = dishGroups.get(key) || {
      name,
      foodId: template?.id || log.foodId,
      count: 0,
      totalCalories: 0,
      totalProtein: 0,
      totalFiber: 0,
      isVegOrGreens: isVeg,
      isDrink,
      isSweetOrAlcohol: isAlcohol || isSweet,
      isWaterOrLight: isWaterLight,
      isFried: fried,
      category
    };
    prev.count += 1;
    prev.totalCalories += cal;
    prev.totalProtein += protein;
    prev.totalFiber += fiber;
    prev.isVegOrGreens = prev.isVegOrGreens || isVeg;
    prev.isFried = prev.isFried || fried;
    dishGroups.set(key, prev);
  }

  const shareOfWindowCaloriesPct =
    totalWindowCalories > 0 && drinkCalories > 0
      ? Math.min(100, Math.round((drinkCalories / totalWindowCalories) * 100))
      : null;

  // Timing summary
  const daySpansHours: number[] = [];
  for (const b of dayBuckets.values()) {
    if (b.entryCount >= 2 && b.maxMin >= b.minMin) {
      daySpansHours.push((b.maxMin - b.minMin) / 60);
    }
  }
  const medianSpanHours =
    daySpansHours.length > 0 ? Math.round(median(daySpansHours) * 10) / 10 : null;

  const categoryDayCounts: CategoryDayStat[] = MEAL_CATEGORIES.map(category => ({
    category,
    daysCount: catDays.get(category)!.size,
    entryCount: catCounts.get(category) || 0
  }));

  const sortedCats = [...categoryDayCounts].sort((a, b) =>
    b.entryCount !== a.entryCount ? b.entryCount - a.entryCount : b.daysCount - a.daysCount
  );
  const topMealCategory = sortedCats[0] && sortedCats[0].entryCount > 0 ? sortedCats[0].category : null;

  // --- 3. Weekday vs Weekend ---
  const weekdayBuckets: typeof dayBuckets extends Map<string, infer V> ? V[] : never = [];
  const weekendBuckets: typeof dayBuckets extends Map<string, infer V> ? V[] : never = [];
  for (const b of dayBuckets.values()) {
    const parsed = parseLocalDateKey(b.dateKey);
    if (!parsed) continue;
    const dow = parsed.getDay();
    if (dow === 0 || dow === 6) {
      weekendBuckets.push(b);
    } else {
      weekdayBuckets.push(b);
    }
  }

  const avgOf = (list: typeof weekdayBuckets, pick: (x: (typeof weekdayBuckets)[number]) => number, decimals = 0) => {
    if (list.length === 0) return null;
    const raw = list.reduce((sum, item) => sum + pick(item), 0) / list.length;
    if (decimals === 0) return Math.round(raw);
    const factor = 10 ** decimals;
    return Math.round(raw * factor) / factor;
  };

  // --- 4. Top Macro Contributors ---
  const allGroups = Array.from(dishGroups.values());
  const toContributor = (g: GroupAcc): TopMacroContributor => ({
    name: g.name,
    count: g.count,
    totalCalories: Math.round(g.totalCalories),
    totalProtein: Math.round(g.totalProtein),
    totalFiber: Math.round(g.totalFiber * 10) / 10
  });

  const topProtein = allGroups
    .filter(g => g.totalProtein > 0)
    .sort((a, b) => b.totalProtein - a.totalProtein || b.count - a.count)
    .slice(0, 3)
    .map(toContributor);

  const topFiberOrGreens = allGroups
    .filter(g => g.totalFiber > 0 || g.isVegOrGreens)
    .sort((a, b) => b.totalFiber - a.totalFiber || b.count - a.count || b.totalCalories - a.totalCalories)
    .slice(0, 3)
    .map(toContributor);

  const topLiquidCalories = allGroups
    .filter(g => g.isDrink && g.totalCalories > 0)
    .sort((a, b) => b.totalCalories - a.totalCalories || b.count - a.count)
    .slice(0, 3)
    .map(toContributor);

  // --- 5. Catalogue-Backed Local Swap Pairings (honoring dietary restrictions & allergies) ---
  const allowedCatalog = availableFoods.filter(
    f =>
      f &&
      typeof f.name === 'string' &&
      f.name.trim().length > 0 &&
      typeof f.servingSizeText === 'string' &&
      f.servingSizeText.trim().length > 0 &&
      Number.isFinite(f.calories) &&
      !isFoodBlockedByDietaryPreference(
        `${f.name} ${(f.aliases || []).join(' ')}`,
        f.category,
        profile?.preferences,
        profile?.healthConditions
      )
  );

  const swapCandidatesRanked = [...allGroups].sort(
    (a, b) => b.totalCalories - a.totalCalories || b.count - a.count
  );
  const localSwaps: LocalSwapSuggestion[] = [];
  const usedTargetFoodIds = new Set<string>();

  for (const group of swapCandidatesRanked) {
    if (localSwaps.length >= 3) break;
    const avgCalories = Math.round(group.totalCalories / Math.max(1, group.count));
    const avgProtein = Math.round(group.totalProtein / Math.max(1, group.count));
    const groupFold = foldText(group.name);

    if (group.isWaterOrLight && avgCalories <= 15) continue;

    if (group.isSweetOrAlcohol || group.isDrink) {
      if (avgCalories < 45) continue;
      const drinkMatches = allowedCatalog
        .filter(
          c =>
            (c.category === 'Drinks' || isWaterOrUnsweetenedDrink(c.name, c.sugar, c.calories, c.category)) &&
            isWaterOrUnsweetenedDrink(c.name, c.sugar, c.calories, c.category) &&
            c.calories <= avgCalories - 30 &&
            c.id !== group.foodId &&
            foldText(c.name) !== groupFold &&
            !usedTargetFoodIds.has(c.id)
        )
        .sort((a, b) => a.calories - b.calories);

      const target = drinkMatches[0];
      if (!target) continue;
      usedTargetFoodIds.add(target.id);
      localSwaps.push({
        fromName: group.name,
        fromCount: group.count,
        fromAvgCalories: avgCalories,
        fromAvgProtein: avgProtein,
        isDrinkSwap: true,
        toFoodId: target.id,
        toName: target.name,
        toServing: target.servingSizeText,
        toCalories: Math.round(target.calories),
        toProtein: Math.round(target.protein),
        toPrepMethod: target.preparationMethod,
        kcalDelta: Math.round(target.calories - avgCalories),
        proteinDelta: Math.round(target.protein - avgProtein)
      });
      continue;
    }

    if (avgCalories < 220) continue;

    const solidMatches = allowedCatalog
      .filter(c => {
        if (c.category === 'Drinks') return false;
        if (c.calories < 120) return false;
        if (c.id === group.foodId || foldText(c.name) === groupFold) return false;
        if (usedTargetFoodIds.has(c.id)) return false;

        if (group.isFried) {
          if (c.preparationMethod === 'Fried') return false;
          return c.calories <= avgCalories - 40 || (c.calories <= avgCalories + 40 && c.protein >= avgProtein + 5);
        }

        const lowerCal = c.calories <= avgCalories - 80 && c.protein >= avgProtein - 3;
        const higherProt = c.protein >= avgProtein + 8 && c.calories <= avgCalories + 80;
        return lowerCal || higherProt;
      })
      .sort((a, b) => {
        const scoreA = (avgCalories - a.calories) + (a.protein - avgProtein) * 18;
        const scoreB = (avgCalories - b.calories) + (b.protein - avgProtein) * 18;
        return scoreB - scoreA;
      });

    const target = solidMatches[0];
    if (!target) continue;
    usedTargetFoodIds.add(target.id);
    localSwaps.push({
      fromName: group.name,
      fromCount: group.count,
      fromAvgCalories: avgCalories,
      fromAvgProtein: avgProtein,
      isDrinkSwap: false,
      toFoodId: target.id,
      toName: target.name,
      toServing: target.servingSizeText,
      toCalories: Math.round(target.calories),
      toProtein: Math.round(target.protein),
      toPrepMethod: target.preparationMethod,
      kcalDelta: Math.round(target.calories - avgCalories),
      proteinDelta: Math.round(target.protein - avgProtein)
    });
  }

  // --- 6. Completed-Day Target Pace & Rolling Weight Trend ---
  const isPersonalized = Boolean(
    profileEvaluation.isPersonalized &&
      typeof profileEvaluation.targetCalories === 'number' &&
      Number.isFinite(profileEvaluation.targetCalories) &&
      profileEvaluation.targetCalories > 0
  );
  const targetCalories = isPersonalized ? profileEvaluation.targetCalories : null;

  let completedLoggedDays = 0;
  let within10Pct = 0;
  let above10Pct = 0;
  let below10Pct = 0;

  for (const b of dayBuckets.values()) {
    if (completedLogDates[b.dateKey] !== true) continue;
    completedLoggedDays += 1;
    if (targetCalories !== null) {
      if (Math.abs(b.calories - targetCalories) <= targetCalories * 0.1) {
        within10Pct += 1;
      } else if (b.calories > targetCalories * 1.1) {
        above10Pct += 1;
      } else {
        below10Pct += 1;
      }
    }
  }

  const validWeights = (profile?.weightHistory || [])
    .filter(
      e =>
        e &&
        typeof e.timestamp === 'number' &&
        Number.isFinite(e.timestamp) &&
        typeof e.weightKg === 'number' &&
        Number.isFinite(e.weightKg) &&
        e.weightKg >= 30 &&
        e.weightKg <= 300
    )
    .sort((a, b) => a.timestamp - b.timestamp);

  const weightCount = validWeights.length;
  const weightSpanDays =
    weightCount >= 2
      ? Math.max(0, Math.round((validWeights[weightCount - 1].timestamp - validWeights[0].timestamp) / 86_400_000))
      : 0;
  const hasRollingTrend = weightCount >= 3 && weightSpanDays >= 7;
  let rollingDeltaKg: number | null = null;
  if (hasRollingTrend) {
    const firstHalf = validWeights.slice(0, Math.floor(weightCount / 2)).map(w => w.weightKg);
    const secondHalf = validWeights.slice(Math.ceil(weightCount / 2)).map(w => w.weightKg);
    rollingDeltaKg = Math.round((median(secondHalf) - median(firstHalf)) * 10) / 10;
  }

  // --- 7. Active Streak vs. Best & 30-Day Heatmap Calendar (using allLogs) ---
  const allDayStats = new Map<string, { count: number; calories: number }>();
  for (const log of allLogs) {
    if (!log || typeof log.timestamp !== 'number' || !Number.isFinite(log.timestamp)) continue;
    const dk = toLocalDateKey(log.timestamp);
    const cur = allDayStats.get(dk) || { count: 0, calories: 0 };
    cur.count += 1;
    cur.calories += Math.max(0, Number(log.calories) || 0);
    allDayStats.set(dk, cur);
  }

  const yesterdayKey = shiftLocalDateKey(todayKey, -1);
  let cursorKey = allDayStats.has(todayKey)
    ? todayKey
    : allDayStats.has(yesterdayKey)
      ? yesterdayKey
      : '';
  let currentStreakDays = 0;
  let safetyGuard = 0;
  while (cursorKey && allDayStats.has(cursorKey) && safetyGuard < 3650) {
    currentStreakDays += 1;
    cursorKey = shiftLocalDateKey(cursorKey, -1);
    safetyGuard += 1;
  }

  const last30Days: HeatmapDayCell[] = [];
  let best30dStreakDays = 0;
  let running30d = 0;
  let logged30dCount = 0;
  let completed30dCount = 0;

  for (let i = 29; i >= 0; i--) {
    const dateKey = shiftLocalDateKey(todayKey, -i);
    const stat = allDayStats.get(dateKey);
    const count = stat?.count || 0;
    const calories = Math.round(stat?.calories || 0);
    const isLogged = count > 0;
    const isCompleted = isLogged && completedLogDates[dateKey] === true;
    const intensity: 0 | 1 | 2 | 3 = !isLogged ? 0 : count >= 3 ? 3 : count === 2 ? 2 : 1;

    if (isLogged) {
      logged30dCount += 1;
      running30d += 1;
      if (running30d > best30dStreakDays) best30dStreakDays = running30d;
      if (isCompleted) completed30dCount += 1;
    } else {
      running30d = 0;
    }

    const parsed = parseLocalDateKey(dateKey);
    last30Days.push({
      dateKey,
      dayNumber: parsed ? parsed.getDate() : 0,
      count,
      calories,
      isLogged,
      isCompleted,
      isToday: dateKey === todayKey,
      intensity
    });
  }

  return {
    drinks: {
      totalLogs: totalDrinkLogs,
      totalCalories: drinkCalories,
      shareOfWindowCaloriesPct,
      waterOrLightCount,
      sweetenedCount,
      alcoholicCount,
      otherDrinkCount,
      sweetOrAlcoholCalories,
      alcoholicCalories,
      estimatedAlcoholNonMacroKcal
    },
    timing: {
      earliestClock: Number.isFinite(minMinute) ? formatClock(minMinute) : null,
      latestClock: maxMinute >= 0 ? formatClock(maxMinute) : null,
      medianSpanHours,
      topMealCategory,
      loggedDaysCount: dayBuckets.size,
      lateEveningCount,
      lateEveningPct: windowLogs.length > 0 ? Math.round((lateEveningCount / windowLogs.length) * 100) : 0,
      categoryDayCounts
    },
    weekdayVsWeekend: {
      weekdayDays: weekdayBuckets.length,
      weekendDays: weekendBuckets.length,
      weekdayAvgCalories: avgOf(weekdayBuckets, b => b.calories),
      weekendAvgCalories: avgOf(weekendBuckets, b => b.calories),
      weekdayAvgProtein: avgOf(weekdayBuckets, b => b.protein),
      weekendAvgProtein: avgOf(weekendBuckets, b => b.protein),
      weekdayDrinkRate: avgOf(weekdayBuckets, b => b.sweetOrAlcoholDrinks, 1),
      weekendDrinkRate: avgOf(weekendBuckets, b => b.sweetOrAlcoholDrinks, 1),
      weekdayFriedRate: avgOf(weekdayBuckets, b => b.friedCount, 1),
      weekendFriedRate: avgOf(weekendBuckets, b => b.friedCount, 1),
      isReliableComparison: weekdayBuckets.length >= 2 && weekendBuckets.length >= 2
    },
    topContributors: {
      protein: topProtein,
      fiberOrGreens: topFiberOrGreens,
      liquidCalories: topLiquidCalories
    },
    localSwaps,
    paceAndWeight: {
      isPersonalized,
      targetCalories,
      completedLoggedDays,
      within10Pct,
      above10Pct,
      below10Pct,
      weight: {
        entryCount: weightCount,
        spanDays: weightSpanDays,
        hasRollingTrend,
        rollingDeltaKg,
        latestWeightKg:
          weightCount > 0 ? Math.round(validWeights[weightCount - 1].weightKg * 10) / 10 : null
      }
    },
    streakAndHeatmap: {
      currentStreakDays,
      best30dStreakDays,
      bestWindowStreakDays: longestWindowRun,
      logged30dCount,
      completed30dCount,
      last30Days
    }
  };
}
