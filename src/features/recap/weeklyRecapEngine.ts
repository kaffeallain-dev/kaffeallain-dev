import type { AppLanguage, ConsumptionRecord, FoodItemTemplate, UserProfile } from '../../types';
import { commonFoods } from '../../data/foodDatabase';
import { toLocalDateKey, shiftLocalDateKey, parseLocalDateKey } from '../../lib/dateUtils';
import { evaluatePersonalNutritionProfile } from '../nutrition/nutritionIntelligenceEngine';
import { detectEatingPatterns, type NextMealSuggestionItem } from '../nutrition/patternDetectionEngine';

export interface WeeklyRecapDaySlot {
  dateKey: string;
  shortLabel: string;
  calories: number;
  mealsCount: number;
  hasLogs: boolean;
}

export interface WeeklyRecapTopFood {
  name: string;
  count: number;
  avgCalories: number;
  shareRatio: number;
}

export interface WeeklyRecapComparison {
  isComparable: boolean;
  prevLoggedDaysCount: number;
  prevMealsCount: number;
  loggedDaysDelta: number | null;
  mealsDelta: number | null;
  avgLoggedDayCaloriesDelta: number | null;
  sweetDrinksDelta: number | null;
  vegMealsDelta: number | null;
  highlights: string[];
  omittedReason: string | null;
}

export interface WeeklyRecapChallenge {
  id: string;
  titleEn: string;
  titleFr: string;
  descriptionEn: string;
  descriptionFr: string;
}

export interface RealWeeklyRecapModel {
  isRealData: true;
  isEmpty: boolean;
  isSparse: boolean;
  periodLabel: string;
  dateKeys: string[];
  daySeries: WeeklyRecapDaySlot[];
  loggedDaysCount: number;
  unloggedDaysCount: number;
  mealsCount: number;
  totalCalories: number;
  avgLoggedDayCalories: number | null;
  longestRun: number;
  topFoods: WeeklyRecapTopFood[];
  comparison: WeeklyRecapComparison;
  challenge: WeeklyRecapChallenge;
  mealSuggestions: NextMealSuggestionItem[];
}

function getShortDayLabel(dateKey: string, lang: AppLanguage): string {
  const dt = parseLocalDateKey(dateKey);
  if (!dt) return dateKey.slice(5);
  const en = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const fr = ['Dim', 'Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam'];
  return (lang === 'fr' ? fr : en)[dt.getDay()] || dateKey.slice(5);
}

function formatRangeLabel(firstKey: string, lastKey: string, lang: AppLanguage): string {
  const first = parseLocalDateKey(firstKey);
  const last = parseLocalDateKey(lastKey);
  if (!first || !last) return `${firstKey} – ${lastKey}`;
  const monthsEn = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const monthsFr = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
  const months = lang === 'fr' ? monthsFr : monthsEn;
  return `${first.getDate()} ${months[first.getMonth()]} – ${last.getDate()} ${months[last.getMonth()]}`;
}

/**
 * Builds a real, data-driven 7-day Weekly Recap strictly from confirmed user meals.
 * - Unlogged days are NEVER treated as 0 kcal.
 * - Week-over-week comparison is ONLY produced when BOTH current and previous 7-day windows
 *   have at least 2 logged days; otherwise it is honestly omitted with a clear explanation.
 */
export function buildRealWeeklyRecap(params: {
  consumptions: ConsumptionRecord[];
  profile: UserProfile | undefined;
  completedLogDates?: Record<string, boolean>;
  lang: AppLanguage;
  availableFoods?: FoodItemTemplate[];
  savedFoodIds?: string[];
  dismissedFoodIds?: string[];
  now?: number;
}): RealWeeklyRecapModel {
  const {
    consumptions,
    profile,
    completedLogDates = {},
    lang,
    availableFoods = commonFoods,
    savedFoodIds = [],
    dismissedFoodIds = [],
    now = Date.now()
  } = params;

  const todayKey = toLocalDateKey(now);
  const currentKeys: string[] = [];
  for (let i = 6; i >= 0; i--) {
    currentKeys.push(shiftLocalDateKey(todayKey, -i));
  }
  const prevKeys: string[] = [];
  for (let i = 13; i >= 7; i--) {
    prevKeys.push(shiftLocalDateKey(todayKey, -i));
  }

  const currentKeySet = new Set(currentKeys);
  const prevKeySet = new Set(prevKeys);

  const safeLogs = (consumptions || []).filter(
    c =>
      c &&
      typeof c === 'object' &&
      typeof c.name === 'string' &&
      c.name.trim().length > 0 &&
      typeof c.timestamp === 'number' &&
      Number.isFinite(c.timestamp)
  );

  const currentLogs = safeLogs.filter(c => currentKeySet.has(toLocalDateKey(c.timestamp)));
  const prevLogs = safeLogs.filter(c => prevKeySet.has(toLocalDateKey(c.timestamp)));

  const byDay = new Map<string, ConsumptionRecord[]>();
  for (const log of currentLogs) {
    const dk = toLocalDateKey(log.timestamp);
    const arr = byDay.get(dk) || [];
    arr.push(log);
    byDay.set(dk, arr);
  }

  const daySeries: WeeklyRecapDaySlot[] = currentKeys.map(dk => {
    const items = byDay.get(dk) || [];
    const hasLogs = items.length > 0;
    const calories = hasLogs
      ? Math.round(items.reduce((s, r) => s + (Number(r.calories) || 0), 0))
      : 0;
    return {
      dateKey: dk,
      shortLabel: getShortDayLabel(dk, lang),
      calories,
      mealsCount: items.length,
      hasLogs
    };
  });

  const loggedDaysCount = daySeries.filter(d => d.hasLogs).length;
  const unloggedDaysCount = 7 - loggedDaysCount;
  const mealsCount = currentLogs.length;
  const totalCalories = Math.round(currentLogs.reduce((s, r) => s + (Number(r.calories) || 0), 0));
  const avgLoggedDayCalories = loggedDaysCount > 0 ? Math.round(totalCalories / loggedDaysCount) : null;

  let longestRun = 0;
  let run = 0;
  for (const slot of daySeries) {
    if (slot.hasLogs) {
      run += 1;
      if (run > longestRun) longestRun = run;
    } else {
      run = 0;
    }
  }

  const profileEval = evaluatePersonalNutritionProfile(profile, lang);
  const currentPatterns = detectEatingPatterns({
    consumptions: currentLogs,
    profile,
    profileEvaluation: profileEval,
    timeWindow: '7d',
    lang,
    completedLogDates,
    availableFoods,
    savedFoodIds,
    dismissedFoodIds,
    now
  });

  const prevAnchorDate = parseLocalDateKey(shiftLocalDateKey(todayKey, -7));
  const prevNow = prevAnchorDate ? prevAnchorDate.getTime() : now - 7 * 24 * 60 * 60 * 1000;
  const prevPatterns = detectEatingPatterns({
    consumptions: prevLogs,
    profile,
    profileEvaluation: profileEval,
    timeWindow: '7d',
    lang,
    completedLogDates,
    availableFoods,
    savedFoodIds,
    dismissedFoodIds,
    now: prevNow
  });

  const maxFoodCount = Math.max(1, currentPatterns.frequentMeals[0]?.count || 1);
  const topFoods: WeeklyRecapTopFood[] = currentPatterns.frequentMeals.slice(0, 4).map(f => ({
    name: f.name,
    count: f.count,
    avgCalories: f.avgCalories,
    shareRatio: Math.min(1, f.count / maxFoodCount)
  }));

  // Strict comparability check: require >= 2 logged days in BOTH weeks
  const prevLoggedDaysCount = prevPatterns.loggedDaysCount;
  const prevMealsCount = prevLogs.length;
  const prevTotalCalories = Math.round(prevLogs.reduce((s, r) => s + (Number(r.calories) || 0), 0));
  const prevAvgCalories = prevLoggedDaysCount > 0 ? Math.round(prevTotalCalories / prevLoggedDaysCount) : null;

  const isComparable = loggedDaysCount >= 2 && prevLoggedDaysCount >= 2;
  let comparison: WeeklyRecapComparison;

  if (!isComparable) {
    comparison = {
      isComparable: false,
      prevLoggedDaysCount,
      prevMealsCount,
      loggedDaysDelta: null,
      mealsDelta: null,
      avgLoggedDayCaloriesDelta: null,
      sweetDrinksDelta: null,
      vegMealsDelta: null,
      highlights: [],
      omittedReason:
        lang === 'fr'
          ? `Comparaison avec la semaine précédente masquée : il faut au moins 2 jours enregistrés sur chacune des deux semaines (cette semaine : ${loggedDaysCount} j, semaine dernière : ${prevLoggedDaysCount} j). Les jours non enregistrés ne sont jamais comptés comme 0 kcal.`
          : `Week-over-week comparison is skipped because both weeks need at least 2 logged days (this week: ${loggedDaysCount}d, last week: ${prevLoggedDaysCount}d). Unlogged days are never counted as 0 kcal.`
    };
  } else {
    const loggedDaysDelta = loggedDaysCount - prevLoggedDaysCount;
    const mealsDelta = mealsCount - prevMealsCount;
    const avgLoggedDayCaloriesDelta =
      avgLoggedDayCalories !== null && prevAvgCalories !== null ? avgLoggedDayCalories - prevAvgCalories : null;
    const sweetDrinksDelta = currentPatterns.sweetenedDrinksCount - prevPatterns.sweetenedDrinksCount;
    const vegMealsDelta = currentPatterns.vegetableMealsCount - prevPatterns.vegetableMealsCount;

    const highlights: string[] = [];

    if (loggedDaysDelta > 0) {
      highlights.push(
        lang === 'fr'
          ? `+${loggedDaysDelta} jour(s) suivi(s) de plus que la semaine dernière (${loggedDaysCount} contre ${prevLoggedDaysCount}).`
          : `You logged on ${loggedDaysDelta} more ${loggedDaysDelta === 1 ? 'day' : 'days'} than last week (${loggedDaysCount} vs ${prevLoggedDaysCount}).`
      );
    } else if (loggedDaysDelta < 0) {
      highlights.push(
        lang === 'fr'
          ? `${loggedDaysCount} jour(s) enregistré(s) cette semaine contre ${prevLoggedDaysCount} la semaine dernière.`
          : `You logged on ${loggedDaysCount} days this week compared with ${prevLoggedDaysCount} last week.`
      );
    } else {
      highlights.push(
        lang === 'fr'
          ? `Même régularité : ${loggedDaysCount} jours enregistrés sur les deux semaines.`
          : `Steady consistency: ${loggedDaysCount} logged days in both weeks.`
      );
    }

    const currDrinkRate = currentPatterns.sweetenedDrinksCount / Math.max(1, loggedDaysCount);
    const prevDrinkRate = prevPatterns.sweetenedDrinksCount / Math.max(1, prevLoggedDaysCount);
    const rateNoteEn =
      loggedDaysCount !== prevLoggedDaysCount
        ? ` (${currDrinkRate.toFixed(1)}/day vs ${prevDrinkRate.toFixed(1)}/day)`
        : '';
    const rateNoteFr =
      loggedDaysCount !== prevLoggedDaysCount
        ? ` (${currDrinkRate.toFixed(1)}/j vs ${prevDrinkRate.toFixed(1)}/j)`
        : '';

    if (sweetDrinksDelta < 0) {
      highlights.push(
        lang === 'fr'
          ? `${Math.abs(sweetDrinksDelta)} boisson(s) sucrée(s) enregistrée(s) en moins que la semaine dernière${rateNoteFr}.`
          : `${Math.abs(sweetDrinksDelta)} fewer sweetened ${Math.abs(sweetDrinksDelta) === 1 ? 'drink' : 'drinks'} logged than last week${rateNoteEn}.`
      );
    } else if (sweetDrinksDelta > 0) {
      highlights.push(
        lang === 'fr'
          ? `+${sweetDrinksDelta} boisson(s) sucrée(s) enregistrée(s) par rapport à la semaine dernière${rateNoteFr}.`
          : `${sweetDrinksDelta} more sweetened ${sweetDrinksDelta === 1 ? 'drink' : 'drinks'} logged than last week${rateNoteEn}.`
      );
    }

    if (vegMealsDelta > 0) {
      highlights.push(
        lang === 'fr'
          ? `+${vegMealsDelta} plat(s) avec légumes ou feuilles locales par rapport à la semaine dernière.`
          : `+${vegMealsDelta} more dish(es) with local greens or vegetables than last week.`
      );
    }

    if (avgLoggedDayCaloriesDelta !== null && Math.abs(avgLoggedDayCaloriesDelta) >= 80) {
      const sign = avgLoggedDayCaloriesDelta > 0 ? '+' : '';
      highlights.push(
        lang === 'fr'
          ? `Moyenne par jour enregistré : ${sign}${avgLoggedDayCaloriesDelta} kcal par rapport à la semaine dernière (entrées saisies uniquement).`
          : `Average per logged day shifted by ${sign}${avgLoggedDayCaloriesDelta} kcal vs last week (logged entries only).`
      );
    }

    comparison = {
      isComparable: true,
      prevLoggedDaysCount,
      prevMealsCount,
      loggedDaysDelta,
      mealsDelta,
      avgLoggedDayCaloriesDelta,
      sweetDrinksDelta,
      vegMealsDelta,
      highlights: highlights.slice(0, 3),
      omittedReason: null
    };
  }

  // Pick a practical, friendly next-week challenge grounded in real patterns
  let challenge: WeeklyRecapChallenge;
  if (currentPatterns.sweetenedDrinksCount >= 2) {
    challenge = {
      id: `ch-swap-sweet-drink-${todayKey}`,
      titleEn: 'Swap 2 sweet drinks for water or foléré',
      titleFr: 'Remplacer 2 boissons sucrées par de l’eau ou du foléré',
      descriptionEn: 'An easy habit that cuts quick liquid sugar without changing your favourite plates.',
      descriptionFr: 'Un geste simple qui réduit les sucres liquides sans changer vos plats préférés.'
    };
  } else if (currentPatterns.friedMealsCount >= 2) {
    challenge = {
      id: `ch-lighter-prep-${todayKey}`,
      titleEn: 'Choose 2 grilled or boiled local dishes',
      titleFr: 'Choisir 2 plats locaux grillés ou bouillis',
      descriptionEn: 'Mix grilled fish, boiled plantains, or steamed koki into your week.',
      descriptionFr: 'Alternez avec du poisson braisé, des plantains bouillis ou du koki vapeur.'
    };
  } else if (currentPatterns.vegetableMealsCount === 0 && currentPatterns.matchedCount >= 2) {
    challenge = {
      id: `ch-add-greens-${todayKey}`,
      titleEn: 'Add local greens to 2 meals this week',
      titleFr: 'Ajouter des feuilles ou légumes à 2 repas cette semaine',
      descriptionEn: 'Ndolé, eru, njama njama, or a simple veggie side brings great fiber and fullness.',
      descriptionFr: 'Ndolé, eru, njama njama ou légumes sautés apportent fibres et satiété.'
    };
  } else {
    challenge = {
      id: `ch-steady-logs-${todayKey}`,
      titleEn: 'Log meals on 4 days next week',
      titleFr: 'Enregistrer vos repas sur 4 jours la semaine prochaine',
      descriptionEn: 'Even quick 10-second entries help MboaFit surface sharper local meal ideas.',
      descriptionFr: 'Même une saisie rapide aide MboaFit à vous proposer de meilleures idées locales.'
    };
  }

  return {
    isRealData: true,
    isEmpty: mealsCount === 0,
    isSparse: loggedDaysCount < 2,
    periodLabel: formatRangeLabel(currentKeys[0], currentKeys[currentKeys.length - 1], lang),
    dateKeys: currentKeys,
    daySeries,
    loggedDaysCount,
    unloggedDaysCount,
    mealsCount,
    totalCalories,
    avgLoggedDayCalories,
    longestRun,
    topFoods,
    comparison,
    challenge,
    mealSuggestions: currentPatterns.nextMealSuggestions.slice(0, 3)
  };
}
