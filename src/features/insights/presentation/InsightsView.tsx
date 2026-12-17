import React, { useState, useEffect, useMemo } from 'react';
import { useData } from '../../../context/DataContext';
import {
  ArrowRight,
  Bookmark,
  ChevronDown,
  ChevronUp,
  Check,
  CheckCircle2,
  Info,
  HelpCircle,
  Leaf,
  Lightbulb,
  Droplets,
  TrendingUp,
  Sparkles,
  ThumbsUp,
  ThumbsDown,
  RefreshCw,
  Calendar
} from 'lucide-react';
import { format, startOfDay, subDays } from 'date-fns';
import { fr, enUS } from 'date-fns/locale';
import { ConsumptionRecord, FoodItemTemplate, UserProfile } from '../../../types';
import {
  RecommendationEngine,
  InsightTimeWindow
} from '../../../lib/RecommendationEngine';
import { commonFoods } from '../../../data/foodDatabase';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { useI18n } from '../../../lib/i18n';
import {
  getActiveMonthlyRecapWindow,
  isMonthlyRecapBannerDismissed,
  dismissMonthlyRecapBanner
} from '../../recap/monthlyRecapEngine';
import {
  evaluatePersonalNutritionProfile,
  evaluateCompletedDayComparison,
  getCompletedDatesForOwner,
  setDayMarkedComplete
} from '../../nutrition/nutritionIntelligenceEngine';
import {
  detectEatingPatterns,
  type DailyCoachRecommendation
} from '../../nutrition/patternDetectionEngine';
import { requestHybridNutritionCoach } from '../../nutrition/aiCoachClient';
import {
  loadEngagementState,
  recordCoachFeedback,
  toggleSavedFood,
  type CoachFeedbackVote
} from '../../engagement/engagementStore';

type GoalType = NonNullable<UserProfile['primaryGoal']>;
type AppLanguage = 'en' | 'fr';

/**
 * Formats a Date or epoch timestamp into a local calendar YYYY-MM-DD key
 * so midnight boundaries (23:59 vs 00:01) strictly respect the user's local day.
 */
export function toLocalDateKey(input: Date | number): string {
  const d = input instanceof Date ? input : new Date(input);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export interface MacroEnergyBreakdown {
  hasMacroData: boolean;
  mealsWithMacrosCount: number;
  missingMacroMealsCount: number;
  totalCarbsGrams: number;
  totalProteinGrams: number;
  totalFatGrams: number;
  avgCarbsGrams: number;
  avgProteinGrams: number;
  avgFatGrams: number;
  carbsKcal: number;
  proteinKcal: number;
  fatKcal: number;
  totalMacroKcal: number;
  carbsPct: number;
  proteinPct: number;
  fatPct: number;
}

/**
 * Computes macro energy shares using Atwater factors (4 kcal/g carbs, 4 kcal/g protein, 9 kcal/g fat).
 * Meals with positive calories but missing/all-zero macro values are excluded from the split rather
 * than treated as 0g so incomplete nutrition entries never distort percentages.
 */
export function computeMacroEnergyBreakdown(logs: ConsumptionRecord[]): MacroEnergyBreakdown {
  let mealsWithMacrosCount = 0;
  let missingMacroMealsCount = 0;
  let totalCarbsGrams = 0;
  let totalProteinGrams = 0;
  let totalFatGrams = 0;

  for (const meal of logs) {
    const cals = Number(meal.calories);
    const p = typeof meal.protein === 'number' && Number.isFinite(meal.protein) && meal.protein >= 0 ? meal.protein : null;
    const c = typeof meal.carbs === 'number' && Number.isFinite(meal.carbs) && meal.carbs >= 0 ? meal.carbs : null;
    const f = typeof meal.fat === 'number' && Number.isFinite(meal.fat) && meal.fat >= 0 ? meal.fat : null;

    const allFinite = p !== null && c !== null && f !== null;
    const macroSum = (p ?? 0) + (c ?? 0) + (f ?? 0);

    // If a meal has >0 calories but missing or all-zero macros, macro detail is missing (unknown), not 0g.
    if (!allFinite || (Number.isFinite(cals) && cals > 0 && macroSum === 0)) {
      missingMacroMealsCount += 1;
      continue;
    }

    // Zero-calorie drinks (e.g., water, diet soda) have valid 0/0/0 macros but contribute 0 macro energy.
    if (macroSum === 0) {
      continue;
    }

    mealsWithMacrosCount += 1;
    totalProteinGrams += p;
    totalCarbsGrams += c;
    totalFatGrams += f;
  }

  const carbsKcal = totalCarbsGrams * 4;
  const proteinKcal = totalProteinGrams * 4;
  const fatKcal = totalFatGrams * 9;
  const totalMacroKcal = carbsKcal + proteinKcal + fatKcal;

  if (mealsWithMacrosCount === 0 || totalMacroKcal <= 0) {
    return {
      hasMacroData: false,
      mealsWithMacrosCount: 0,
      missingMacroMealsCount,
      totalCarbsGrams: 0,
      totalProteinGrams: 0,
      totalFatGrams: 0,
      avgCarbsGrams: 0,
      avgProteinGrams: 0,
      avgFatGrams: 0,
      carbsKcal: 0,
      proteinKcal: 0,
      fatKcal: 0,
      totalMacroKcal: 0,
      carbsPct: 0,
      proteinPct: 0,
      fatPct: 0
    };
  }

  const rawCarbsPct = (carbsKcal / totalMacroKcal) * 100;
  const rawProteinPct = (proteinKcal / totalMacroKcal) * 100;
  const rawFatPct = (fatKcal / totalMacroKcal) * 100;

  // Largest-remainder rounding so shares always sum cleanly to 100%
  const shares = [
    { key: 'carbs' as const, floor: Math.floor(rawCarbsPct), rem: rawCarbsPct - Math.floor(rawCarbsPct) },
    { key: 'protein' as const, floor: Math.floor(rawProteinPct), rem: rawProteinPct - Math.floor(rawProteinPct) },
    { key: 'fat' as const, floor: Math.floor(rawFatPct), rem: rawFatPct - Math.floor(rawFatPct) }
  ];
  const remainder = 100 - shares.reduce((sum, s) => sum + s.floor, 0);
  const sortedByRem = [...shares].sort((a, b) => b.rem - a.rem);
  for (let i = 0; i < remainder && i < sortedByRem.length; i++) {
    sortedByRem[i].floor += 1;
  }

  const carbsPct = shares.find(s => s.key === 'carbs')!.floor;
  const proteinPct = shares.find(s => s.key === 'protein')!.floor;
  const fatPct = shares.find(s => s.key === 'fat')!.floor;

  return {
    hasMacroData: true,
    mealsWithMacrosCount,
    missingMacroMealsCount,
    totalCarbsGrams,
    totalProteinGrams,
    totalFatGrams,
    avgCarbsGrams: Math.round(totalCarbsGrams / mealsWithMacrosCount),
    avgProteinGrams: Math.round(totalProteinGrams / mealsWithMacrosCount),
    avgFatGrams: Math.round(totalFatGrams / mealsWithMacrosCount),
    carbsKcal,
    proteinKcal,
    fatKcal,
    totalMacroKcal,
    carbsPct,
    proteinPct,
    fatPct
  };
}

function usePrefersReducedMotion(): boolean {
  const motionHookPref = useReducedMotion();
  const [mediaQueryPref, setMediaQueryPref] = useState<boolean>(() => {
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    }
    return false;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setMediaQueryPref(mq.matches);
    const handler = (e: MediaQueryListEvent) => setMediaQueryPref(e.matches);
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', handler);
      return () => mq.removeEventListener('change', handler);
    }
  }, []);

  return Boolean(motionHookPref || mediaQueryPref);
}

export interface InsightsViewProps {
  onLogFood?: (food?: FoodItemTemplate) => void;
  onOpenMonthlyRecap?: (year: number, monthIndex: number) => void;
  onOpenWeeklyRecap?: () => void;
  onOpenSettings?: () => void;
  forceMonthlyRecapPreview?: boolean;
  /** Optional deterministic timestamp for tests. */
  now?: Date | number;
}

interface SwapIdea {
  kind: 'swap';
  title: string;
  beforeLabel: string;
  beforeKcal: number;
  afterLabel: string;
  afterKcal: number;
  savingsKcal: number;
  bottomTip: string;
}

interface BalanceIdea {
  kind: 'balance';
  title: string;
  intro: string;
  tips: string[];
}

type LocalMealIdea = SwapIdea | BalanceIdea;

const STEW_KEYWORDS = ['stew', 'sauce tomate', 'spaghetti', 'rice and stew', 'poulet dg', 'mbongo', 'ragoût'];
const SWALLOW_LEAFY_KEYWORDS = ['eru', 'ndole', 'ndolé', 'fufu', 'garri', 'achu', 'taro', 'okok', 'koki', 'egusi', 'bobolo', 'miondo'];
const GRILLED_KEYWORDS = ['soya', 'suya', 'fish', 'poisson', 'brais', 'grilled', 'roast', 'grill'];

const HEAVY_OILY_KEYWORDS = [
  'fried', 'frit', 'beignet', 'puff', 'eru', 'ndole', 'ndolé', 'achu',
  'poulet dg', 'stew', 'sauce', 'oil', 'huile', 'shawarma', 'burger',
  'chips', 'frites', 'koki', 'okok', 'egusi', 'fufu', 'garri', 'indomie', 'spaghetti',
  'mayonnaise', 'mayo', 'butter', 'margarine', 'chin-chin', 'chin chin', 'croquettes'
];
const SUGARY_DRINK_KEYWORDS = [
  'soda', 'coca', 'cola', 'coke', 'fanta', 'sprite', 'juice', 'jus', 'malta', 'maltina',
  'energy drink', 'soft drink', 'boisson sucr', 'sweet', 'sucr', 'biscuit',
  'cake', 'gâteau', 'donut', 'milkshake', 'ice cream', 'malt',
  'top grenadine', 'top ananas', 'top orange', 'top pamplemousse', 'top soda',
  'planet', 'djino', "d'jino", 'vimto', 'foléré', 'folere', 'bissap', 'gnamakoudji', 'milo'
];
const ALCOHOL_KEYWORDS = [
  'guinness', 'beer', 'bière', 'biere', 'castel', 'mutzig', 'beaufort',
  'kadji', 'isenbeck', '33 export', 'palm wine', 'matango', 'mimbo',
  'wine', 'vin ', 'cider', 'cidre', 'smirnoff', 'booster', 'stout', 'lager'
];

function isZeroOrLightDrink(lower: string): boolean {
  return (
    lower.includes('zero') ||
    lower.includes('diet') ||
    lower.includes('lightly sweetened') ||
    lower.includes('peu sucr')
  );
}

/**
 * Returns at most ONE grounded, practical local meal idea for the active window.
 * - When catalog-matched meals exist, offers one local swap tied to the logged dishes.
 * - When meals are unmatched (unknown ingredients), withholds calorie-swap claims and only
 *   offers a gentle hydration/digestion comfort idea if rich/sweet/alcohol entries were logged.
 */
function buildSingleLocalMealIdea(
  windowLogs: ConsumptionRecord[],
  matchedMealsCount: number,
  explicitGoal: GoalType | undefined,
  lang: AppLanguage
): LocalMealIdea | null {
  if (windowLogs.length === 0) return null;

  if (matchedMealsCount > 0) {
    const stewMeals: ConsumptionRecord[] = [];
    const swallowMeals: ConsumptionRecord[] = [];
    const grilledMeals: ConsumptionRecord[] = [];
    const sweetDrinkMeals: ConsumptionRecord[] = [];

    for (const meal of windowLogs) {
      const lower = meal.name.toLowerCase();
      if (STEW_KEYWORDS.some(k => lower.includes(k))) stewMeals.push(meal);
      if (SWALLOW_LEAFY_KEYWORDS.some(k => lower.includes(k))) swallowMeals.push(meal);
      if (GRILLED_KEYWORDS.some(k => lower.includes(k))) grilledMeals.push(meal);
      if (!isZeroOrLightDrink(lower) && SUGARY_DRINK_KEYWORDS.some(k => lower.includes(k))) {
        sweetDrinkMeals.push(meal);
      }
    }

    const title = lang === 'fr' ? 'Idée de Repas Local' : 'Local Meal Idea';

    if (stewMeals.length > 0 && stewMeals.length >= swallowMeals.length && stewMeals.length >= grilledMeals.length) {
      const beforeKcal = Math.max(
        380,
        Math.round(stewMeals.reduce((sum, m) => sum + (Number(m.calories) || 0), 0) / stewMeals.length)
      );
      const savingsKcal = Math.min(240, Math.max(120, Math.round(beforeKcal * 0.4)));
      const afterKcal = Math.max(220, beforeKcal - savingsKcal);
      return {
        kind: 'swap',
        title,
        beforeLabel: lang === 'fr' ? 'Sauce tomate riche en huile' : 'Regular stew with heavy oil',
        beforeKcal,
        afterLabel: lang === 'fr' ? 'Égoutter l’huile + légumes vapeur' : 'Skim oil + add steamed greens',
        afterKcal,
        savingsKcal,
        bottomTip:
          lang === 'fr'
            ? 'Ajouter 2 cuillères de légumes vapeur allège la sauce sans réduire la taille de votre assiette.'
            : 'Adding 2 spoons of steamed greens lightens the stew without reducing plate size.'
      };
    }

    if (swallowMeals.length > 0 && swallowMeals.length >= grilledMeals.length) {
      const beforeKcal = Math.max(
        480,
        Math.round(swallowMeals.reduce((sum, m) => sum + (Number(m.calories) || 0), 0) / swallowMeals.length)
      );
      const savingsKcal = Math.min(260, Math.max(150, Math.round(beforeKcal * 0.28)));
      const afterKcal = Math.max(280, beforeKcal - savingsKcal);
      return {
        kind: 'swap',
        title,
        beforeLabel: lang === 'fr' ? 'Sauce feuilles avec huile flottante' : 'Leafy stew with floating palm oil',
        beforeKcal,
        afterLabel: lang === 'fr' ? 'Servir au cœur des feuilles + 1 boule' : 'Scoop leafy middle + 1 wrap fufu',
        afterKcal,
        savingsKcal,
        bottomTip:
          lang === 'fr'
            ? 'Laisser l’huile en surface allège naturellement le plat tout en gardant les feuilles et les protéines.'
            : 'Leaving floating oil behind trims dense oil calories while keeping the greens and fullness.'
      };
    }

    if (sweetDrinkMeals.length > 0 && grilledMeals.length === 0) {
      const beforeKcal = Math.max(
        120,
        Math.round(sweetDrinkMeals.reduce((sum, m) => sum + (Number(m.calories) || 0), 0) / sweetDrinkMeals.length)
      );
      const afterKcal = 15;
      const savingsKcal = Math.max(100, beforeKcal - afterKcal);
      return {
        kind: 'swap',
        title,
        beforeLabel: lang === 'fr' ? 'Boisson sucrée avec le repas' : 'Sugary drink with meal',
        beforeKcal,
        afterLabel: lang === 'fr' ? 'Eau fraîche ou foléré peu sucré' : 'Cold water or light foléré',
        afterKcal,
        savingsKcal,
        bottomTip:
          lang === 'fr'
            ? 'Remplacer les boissons sucrées par de l’eau fraîche garde la même assiette tout en allégeant les sucres liquides.'
            : 'Swapping liquid calories for cold water or light foléré keeps your plate size unchanged.'
      };
    }

    if (grilledMeals.length > 0) {
      const beforeKcal = Math.max(
        420,
        Math.round(grilledMeals.reduce((sum, m) => sum + (Number(m.calories) || 0), 0) / grilledMeals.length)
      );
      const savingsKcal = Math.min(200, Math.max(130, Math.round(beforeKcal * 0.3)));
      const afterKcal = Math.max(240, beforeKcal - savingsKcal);
      return {
        kind: 'swap',
        title,
        beforeLabel: lang === 'fr' ? 'Grillade + frites ou mayonnaise' : 'Grilled plate with fried sides or mayo',
        beforeKcal,
        afterLabel: lang === 'fr' ? 'Grillade + oignons crus & plantain braisé' : 'Grilled protein + onions & roasted plantain',
        afterKcal,
        savingsKcal,
        bottomTip:
          lang === 'fr'
            ? 'Les oignons crus, tomates et plantain braisé apportent du croquant et de la satiété avec moins d’huile.'
            : 'Crisp onions, tomatoes, and roasted plantain keep fullness steady with less frying oil.'
      };
    }

    const avgMealKcal = Math.max(
      360,
      Math.round(windowLogs.reduce((sum, m) => sum + (Number(m.calories) || 0), 0) / windowLogs.length)
    );
    const savingsKcal = Math.min(180, Math.max(110, Math.round(avgMealKcal * 0.28)));
    const afterKcal = Math.max(220, avgMealKcal - savingsKcal);
    return {
      kind: 'swap',
      title,
      beforeLabel: lang === 'fr' ? 'Assiette habituelle riche en huile' : 'Everyday plate with extra cooking oil',
      beforeKcal: avgMealKcal,
      afterLabel: lang === 'fr' ? '1 cuillère d’huile en moins + légumes' : '1 less oil spoon + steamed greens',
      afterKcal,
      savingsKcal,
      bottomTip:
        lang === 'fr'
          ? 'Ajouter 2 cuillères de légumes vapeur garde le volume de l’assiette tout en allégeant l’huile.'
          : 'Adding 2 spoons of steamed greens keeps plate volume steady while trimming extra oil.'
    };
  }

  // Fallback for unmatched rich/sweet/alcohol logs: at most one gentle balance/digestion idea
  let hasRichMeals = false;
  let hasSweetDrinks = false;
  let hasAlcohol = false;

  for (const meal of windowLogs) {
    const lower = meal.name.toLowerCase();
    const calories = Number(meal.calories) || 0;
    const fat = Number(meal.fat) || 0;
    if (HEAVY_OILY_KEYWORDS.some(k => lower.includes(k)) || calories >= 650 || fat >= 24) {
      hasRichMeals = true;
    }
    if (!isZeroOrLightDrink(lower) && SUGARY_DRINK_KEYWORDS.some(k => lower.includes(k))) {
      hasSweetDrinks = true;
    }
    if (ALCOHOL_KEYWORDS.some(k => lower.includes(k))) {
      hasAlcohol = true;
    }
  }

  if (!hasRichMeals && !hasSweetDrinks && !hasAlcohol) return null;

  const isLoseWeight = explicitGoal === 'Lose Weight';
  const title =
    lang === 'fr' ? 'Conseil d’Équilibre & Digestion' : 'Gentle Balance & Digestion Tip';

  const intro =
    hasAlcohol && hasRichMeals
      ? lang === 'fr'
        ? 'Vous avez enregistré des plats copieux et des boissons alcoolisées récemment. Une bonne hydratation soutient votre confort digestif :'
        : 'You logged hearty meals alongside alcoholic drinks recently. Extra hydration supports comfort and recovery:'
      : hasAlcohol
      ? lang === 'fr'
        ? 'Des boissons alcoolisées apparaissent dans vos repas récents. Alterner avec de l’eau aide à rester bien hydraté :'
        : 'Alcoholic drinks showed up in your recent logs. Alternating with plain water supports steady hydration:'
      : hasRichMeals && hasSweetDrinks
      ? lang === 'fr'
        ? 'Vous avez enregistré quelques plats plus riches ou boissons sucrées récemment. Pour un bon confort digestif :'
        : 'You logged a few richer meals or sweet drinks recently. To feel lighter and support smooth digestion:'
      : hasSweetDrinks
      ? lang === 'fr'
        ? 'Quelques boissons ou encas sucrés apparaissent dans vos repas récents. Pour garder une bonne hydratation :'
        : 'Sweet drinks or treats showed up in your recent logs. For steadier comfort and hydration:'
      : lang === 'fr'
      ? 'Vous avez savouré des plats locaux copieux récemment. Pour un bon confort digestif :'
      : 'You enjoyed a few hearty or richer local meals recently. To feel lighter and support smooth digestion:';

  const tips =
    lang === 'fr'
      ? [
          ...(hasAlcohol
            ? ['Alternez chaque bière ou verre d’alcool avec un grand verre d’eau fraîche.']
            : []),
          'Buvez un grand verre d’eau fraîche ou une infusion tiède gingembre-citron pour soutenir votre hydratation.',
          'Accompagnez votre prochain repas de fruits locaux hydratants (papaye, pastèque) ou de légumes vapeur (waterleaf, chou).',
          'Faites une marche tranquille de 15 minutes après le repas pour digérer confortablement.',
          ...(isLoseWeight
            ? ['Alléger légèrement la portion suivante ou choisir de l’eau plate accompagne naturellement votre rythme de perte de poids.']
            : [])
        ]
      : [
          ...(hasAlcohol
            ? ['Alternate each beer or alcoholic drink with a full glass of plain water.']
            : []),
          'Drink a full glass of water or warm ginger-lemon water to refresh hydration and support smooth digestion.',
          'Pair your next meal with hydrating local fruit (pawpaw, watermelon) or steamed greens (waterleaf, cabbage).',
          'Take a relaxed 15-minute walk after eating to help heavier meals settle comfortably.',
          ...(isLoseWeight
            ? ['Keeping your next portion slightly lighter or choosing plain water fits naturally with your weight loss pace.']
            : [])
        ];

  return { kind: 'balance', title, intro, tips };
}

function getHeaderProgressLabel(
  explicitGoal: GoalType | undefined,
  lang: AppLanguage
): string {
  if (explicitGoal === 'Lose Weight') {
    return lang === 'fr' ? 'Suivi Perte de Poids' : 'Weight Loss Progress';
  }
  if (explicitGoal === 'Build Muscle') {
    return lang === 'fr' ? 'Suivi Prise de Muscle' : 'Muscle Habit Progress';
  }
  if (explicitGoal === 'Gain Weight') {
    return lang === 'fr' ? 'Suivi Prise de Poids' : 'Steady Fuel Progress';
  }
  if (explicitGoal === 'Maintain Weight') {
    return lang === 'fr' ? 'Suivi Équilibre' : 'Steady Balance Progress';
  }
  if (explicitGoal === 'Eat Healthier') {
    return lang === 'fr' ? 'Suivi Alimentation Saine' : 'Mindful Eating Progress';
  }
  return lang === 'fr' ? 'Rythme d’Enregistrement' : 'Logging Rhythm';
}

interface DayWindowSlot {
  date: Date;
  dateKey: string;
  shortLabel: string;
  compactNumber: string;
  fullLabel: string;
  isToday: boolean;
  meals: ConsumptionRecord[];
  isLoggedDay: boolean;
  calories: number | null;
  mealCount: number;
}

export function InsightsView({
  onLogFood,
  onOpenMonthlyRecap,
  onOpenWeeklyRecap,
  onOpenSettings,
  forceMonthlyRecapPreview = false,
  now
}: InsightsViewProps) {
  const { allConsumptions = [], settings = { id: 'default', dailyGoal: 2000 }, updateSettings } = useData() || {};
  const { t, lang } = useI18n();
  const dateLocale = lang === 'fr' ? fr : enUS;
  const prefersReducedMotion = usePrefersReducedMotion();

  const [timeWindow, setTimeWindow] = useState<InsightTimeWindow>('7d');
  const [selectedDateKey, setSelectedDateKey] = useState<string | null>(null);
  const [showDetails, setShowDetails] = useState(false);
  const [showFeedbackBanner, setShowFeedbackBanner] = useState(false);
  const [lastLoggedFood, setLastLoggedFood] = useState<string | null>(null);

  const referenceNowTs = now instanceof Date ? now.getTime() : typeof now === 'number' ? now : Date.now();
  const activeOwnerId = settings?.id && settings.id !== 'default' ? settings.id : 'guest';

  const [completedDatesMap, setCompletedDatesMap] = useState<Record<string, boolean>>(() =>
    getCompletedDatesForOwner(activeOwnerId, settings?.completedLogDates)
  );
  const [engagementState, setEngagementState] = useState(() => loadEngagementState(activeOwnerId));
  const [nextMealOffset, setNextMealOffset] = useState(0);
  const [aiEnhancedCoach, setAiEnhancedCoach] = useState<DailyCoachRecommendation | null>(null);
  const [aiCoachLoading, setAiCoachLoading] = useState(false);
  const [aiCoachNotice, setAiCoachNotice] = useState<string | null>(null);

  useEffect(() => {
    setCompletedDatesMap(getCompletedDatesForOwner(activeOwnerId, settings?.completedLogDates));
    setEngagementState(loadEngagementState(activeOwnerId));
    setAiEnhancedCoach(null);
    setAiCoachNotice(null);
    setNextMealOffset(0);
  }, [activeOwnerId, settings?.completedLogDates]);

  const monthlyRecapWindow = useMemo(
    () =>
      getActiveMonthlyRecapWindow(new Date(referenceNowTs), {
        forcePreview: forceMonthlyRecapPreview
      }),
    [referenceNowTs, forceMonthlyRecapPreview]
  );

  const [recapBannerDismissed, setRecapBannerDismissed] = useState<boolean>(() =>
    monthlyRecapWindow.isUnlocked
      ? isMonthlyRecapBannerDismissed(activeOwnerId, monthlyRecapWindow.monthKey)
      : false
  );

  useEffect(() => {
    setRecapBannerDismissed(
      monthlyRecapWindow.isUnlocked
        ? isMonthlyRecapBannerDismissed(activeOwnerId, monthlyRecapWindow.monthKey)
        : false
    );
  }, [activeOwnerId, monthlyRecapWindow.isUnlocked, monthlyRecapWindow.monthKey]);

  const safeConsumptions = useMemo(
    () =>
      (allConsumptions || []).filter(
        c =>
          c &&
          typeof c === 'object' &&
          typeof c.name === 'string' &&
          c.name.trim().length > 0 &&
          typeof c.timestamp === 'number' &&
          Number.isFinite(c.timestamp)
      ),
    [allConsumptions]
  );

  const todayAnchor = useMemo(() => startOfDay(new Date(referenceNowTs)), [referenceNowTs]);
  const todayKey = useMemo(() => toLocalDateKey(todayAnchor), [todayAnchor]);

  const todayLogs = useMemo(
    () => safeConsumptions.filter(c => toLocalDateKey(c.timestamp) === todayKey),
    [safeConsumptions, todayKey]
  );

  useEffect(() => {
    if (todayLogs.length > 0) {
      const sorted = [...todayLogs].sort((a, b) => b.timestamp - a.timestamp);
      const latest = sorted[0];
      if (Date.now() - latest.timestamp < 10000) {
        setLastLoggedFood(latest.name || (lang === 'fr' ? 'Repas' : 'Meal'));
        setShowFeedbackBanner(true);
        const timer = setTimeout(() => setShowFeedbackBanner(false), 6000);
        return () => clearTimeout(timer);
      }
    }
  }, [todayLogs.length, lang]);

  // Core grounded metadata (logged entries only; unlogged days always unknown, never 0 kcal; no target passed)
  const weeklyInsight = useMemo(
    () =>
      RecommendationEngine.buildWeeklyInsight(
        safeConsumptions,
        settings?.profile,
        undefined,
        commonFoods,
        {
          timeWindow,
          lang,
          now: referenceNowTs
        }
      ),
    [safeConsumptions, settings?.profile, timeWindow, lang, referenceNowTs]
  );

  // Single unified local calendar window for summary, totals, charts, top foods, macros, and day detail
  const windowDaysCount =
    timeWindow === 'today' ? 1 : timeWindow === '14d' ? 14 : timeWindow === '30d' ? 30 : 7;

  const windowDaySlots = useMemo<DayWindowSlot[]>(() => {
    const byDateKey = new Map<string, ConsumptionRecord[]>();
    for (const rec of safeConsumptions) {
      const key = toLocalDateKey(rec.timestamp);
      const existing = byDateKey.get(key);
      if (existing) {
        existing.push(rec);
      } else {
        byDateKey.set(key, [rec]);
      }
    }

    return Array.from({ length: windowDaysCount }, (_, idx) => {
      const daysAgo = windowDaysCount - 1 - idx;
      const d = subDays(todayAnchor, daysAgo);
      const dateKey = toLocalDateKey(d);
      const meals = [...(byDateKey.get(dateKey) || [])].sort((a, b) => b.timestamp - a.timestamp);
      const isLoggedDay = meals.length > 0;
      const calories = isLoggedDay
        ? Math.round(meals.reduce((sum, item) => sum + (Number(item.calories) || 0), 0))
        : null;

      return {
        date: d,
        dateKey,
        shortLabel: format(d, 'EEE', { locale: dateLocale }),
        compactNumber: format(d, 'd', { locale: dateLocale }),
        fullLabel: format(d, lang === 'fr' ? 'EEE d MMM' : 'EEE, MMM d', { locale: dateLocale }),
        isToday: dateKey === todayKey,
        meals,
        isLoggedDay,
        calories,
        mealCount: meals.length
      };
    });
  }, [safeConsumptions, windowDaysCount, todayAnchor, todayKey, dateLocale, lang]);

  const windowLogs = useMemo(
    () => windowDaySlots.flatMap(slot => slot.meals),
    [windowDaySlots]
  );

  const loggedSlots = useMemo(
    () => windowDaySlots.filter(slot => slot.isLoggedDay),
    [windowDaySlots]
  );

  const loggedDaysCount = loggedSlots.length;
  const unloggedDaysCount = Math.max(0, windowDaysCount - loggedDaysCount);
  const loggedMealsCount = windowLogs.length;

  const totalWindowCalories = useMemo(
    () => Math.round(windowLogs.reduce((sum, m) => sum + (Number(m.calories) || 0), 0)),
    [windowLogs]
  );

  const avgLoggedDayCalories =
    loggedDaysCount > 0 ? Math.round(totalWindowCalories / loggedDaysCount) : null;

  const displayCalories =
    windowDaysCount === 1 ? totalWindowCalories : (avgLoggedDayCalories ?? 0);

  const avgPerMealCalories =
    loggedMealsCount > 0 ? Math.round(totalWindowCalories / loggedMealsCount) : 0;

  // Keep selected day bar synchronized with the active window (default to latest logged day, else today)
  useEffect(() => {
    setSelectedDateKey(prev => {
      if (prev && windowDaySlots.some(s => s.dateKey === prev)) {
        return prev;
      }
      const latestLogged = [...windowDaySlots].reverse().find(s => s.isLoggedDay);
      return latestLogged?.dateKey ?? windowDaySlots[windowDaySlots.length - 1]?.dateKey ?? null;
    });
  }, [windowDaySlots]);

  const selectedDaySlot = useMemo(
    () =>
      windowDaySlots.find(s => s.dateKey === selectedDateKey) ??
      [...windowDaySlots].reverse().find(s => s.isLoggedDay) ??
      windowDaySlots[windowDaySlots.length - 1] ??
      null,
    [windowDaySlots, selectedDateKey]
  );

  // Bar scale strictly relative to logged days in the selected window (never against any daily target/budget)
  const maxLoggedDayCalories = useMemo(
    () => loggedSlots.reduce((max, s) => Math.max(max, s.calories ?? 0), 0),
    [loggedSlots]
  );
  const chartScaleMax = Math.max(maxLoggedDayCalories, 200);

  // Accurate macro energy shares (4/4/9 kcal/g), excluding meals with missing macros instead of counting 0g
  const macroBreakdown = useMemo(
    () => computeMacroEnergyBreakdown(windowLogs),
    [windowLogs]
  );

  // Plain truthful headline preserved for accessibility & grounding contract
  const plainHeadline = useMemo(() => {
    if (loggedMealsCount === 0) {
      return t('insights_plain_headline_empty', {
        window: weeklyInsight.windowLabel.toLowerCase()
      });
    }
    const mealUnit = loggedMealsCount === 1 ? t('unit_meal') : t('unit_meals');
    if (windowDaysCount === 1) {
      return t('insights_plain_headline_today', {
        meals: loggedMealsCount,
        mealUnit
      });
    }
    const dayUnit =
      loggedDaysCount === 1 ? t('insights_day_singular') : t('insights_day_plural');
    return t('insights_plain_headline_multi', {
      meals: loggedMealsCount,
      mealUnit,
      days: loggedDaysCount,
      dayUnit
    });
  }, [loggedMealsCount, loggedDaysCount, windowDaysCount, weeklyInsight.windowLabel, t]);

  // Hero cumulative headline
  const heroCumulativeHeadline = useMemo(() => {
    if (loggedMealsCount === 0) {
      return plainHeadline;
    }
    const kcalFormatted = totalWindowCalories.toLocaleString('en-US');
    if (timeWindow === 'today') {
      return lang === 'fr'
        ? `Vous avez enregistré ${kcalFormatted} kcal aujourd’hui`
        : `You logged ${kcalFormatted} kcal today`;
    }
    const dayUnit =
      loggedDaysCount === 1
        ? lang === 'fr'
          ? 'jour'
          : 'day'
        : lang === 'fr'
        ? 'jours'
        : 'days';
    return lang === 'fr'
      ? `Vous avez enregistré ${kcalFormatted} kcal sur ${loggedDaysCount} ${dayUnit}`
      : `You logged ${kcalFormatted} kcal over ${loggedDaysCount} ${dayUnit}`;
  }, [loggedMealsCount, loggedDaysCount, totalWindowCalories, timeWindow, plainHeadline, lang]);

  // Top Calorie Drivers strictly within the selected window
  const topCalorieDrivers = useMemo(() => {
    const map = new Map<string, { name: string; count: number; totalCalories: number }>();
    for (const rec of windowLogs) {
      const key = rec.name.trim().toLowerCase();
      const existing = map.get(key);
      const kcal = Number(rec.calories) || 0;
      if (existing) {
        existing.count += 1;
        existing.totalCalories += kcal;
      } else {
        map.set(key, {
          name: rec.name.trim(),
          count: 1,
          totalCalories: kcal
        });
      }
    }
    const denominator = Math.max(1, totalWindowCalories);
    return Array.from(map.values())
      .sort((a, b) => b.totalCalories - a.totalCalories || b.count - a.count || a.name.localeCompare(b.name))
      .slice(0, 5)
      .map(item => ({
        ...item,
        roundedCalories: Math.round(item.totalCalories),
        sharePct: (item.totalCalories / denominator) * 100
      }));
  }, [windowLogs, totalWindowCalories]);

  // One concise grounded observation for the active window
  const conciseObservation = useMemo(() => {
    if (loggedMealsCount === 0) {
      return weeklyInsight.missingInfoText || weeklyInsight.summary;
    }
    if (weeklyInsight.matchedMealsCount === 0 && weeklyInsight.missingInfoText) {
      return weeklyInsight.missingInfoText;
    }

    const distinctDishNames = topCalorieDrivers.slice(0, 2).map(d => d.name);
    const dishesText =
      distinctDishNames.length === 2
        ? `${distinctDishNames[0]} & ${distinctDishNames[1]}`
        : distinctDishNames[0] || (lang === 'fr' ? 'vos plats' : 'your meals');

    if (timeWindow === 'today') {
      return lang === 'fr'
        ? `Repas enregistrés aujourd’hui : ${dishesText} (~${totalWindowCalories.toLocaleString('en-US')} kcal enregistrées).`
        : `Logged today: ${dishesText} (~${totalWindowCalories.toLocaleString('en-US')} kcal logged).`;
    }

    return lang === 'fr'
      ? `Plats les plus présents : ${dishesText} (~${avgPerMealCalories} kcal en moyenne par repas enregistré).`
      : `Most logged here: ${dishesText} (~${avgPerMealCalories} kcal avg per logged meal).`;
  }, [
    loggedMealsCount,
    weeklyInsight.matchedMealsCount,
    weeklyInsight.missingInfoText,
    weeklyInsight.summary,
    topCalorieDrivers,
    timeWindow,
    totalWindowCalories,
    avgPerMealCalories,
    lang
  ]);

  // At most ONE local meal idea
  const localMealIdea = useMemo(
    () =>
      buildSingleLocalMealIdea(
        windowLogs,
        weeklyInsight.matchedMealsCount,
        weeklyInsight.explicitGoal,
        lang
      ),
    [windowLogs, weeklyInsight.matchedMealsCount, weeklyInsight.explicitGoal, lang]
  );

  // Two-week split derived strictly from the exact same 14-day windowDaySlots
  const twoWeekSplit = useMemo(() => {
    if (timeWindow !== '14d' || windowDaySlots.length !== 14) return null;
    const week1Slots = windowDaySlots.slice(0, 7);
    const week2Slots = windowDaySlots.slice(7, 14);
    const week1LoggedCount = week1Slots.filter(s => s.isLoggedDay).length;
    const week2LoggedCount = week2Slots.filter(s => s.isLoggedDay).length;

    let habitShiftNote: string;
    if (week2LoggedCount > week1LoggedCount) {
      habitShiftNote =
        lang === 'fr'
          ? `Vous avez enregistré ${week2LoggedCount} jour(s) cette semaine contre ${week1LoggedCount} la semaine précédente.`
          : `You logged ${week2LoggedCount} day(s) this week compared with ${week1LoggedCount} the week before.`;
    } else if (week2LoggedCount === week1LoggedCount) {
      habitShiftNote =
        lang === 'fr'
          ? `Rythme régulier : ${week2LoggedCount} jour(s) enregistré(s) sur chacune des deux semaines.`
          : `Steady rhythm: ${week2LoggedCount} logged day(s) in each of the last two weeks.`;
    } else {
      habitShiftNote =
        lang === 'fr'
          ? `${week1LoggedCount} jour(s) enregistré(s) la semaine précédente et ${week2LoggedCount} cette semaine.`
          : `${week1LoggedCount} logged day(s) last week and ${week2LoggedCount} so far this week.`;
    }

    return { week1LoggedCount, week2LoggedCount, habitShiftNote };
  }, [timeWindow, windowDaySlots, lang]);

  const headerProgressLabel = getHeaderProgressLabel(weeklyInsight.explicitGoal, lang);

  // Personalised nutrition profile & reversible "Finished logging for today" comparison
  const profileEvaluation = useMemo(
    () => evaluatePersonalNutritionProfile(settings?.profile, lang, settings?.dailyGoal),
    [settings?.profile, settings?.dailyGoal, lang]
  );

  const isTodayFinished = Boolean(completedDatesMap[todayKey]);
  const todayLoggedCalories = useMemo(
    () => Math.round(todayLogs.reduce((s, r) => s + (Number(r.calories) || 0), 0)),
    [todayLogs]
  );

  const completedTodayComparison = useMemo(
    () =>
      evaluateCompletedDayComparison({
        isDayFinished: isTodayFinished,
        loggedCalories: todayLoggedCalories,
        loggedMealsCount: todayLogs.length,
        profileEvaluation,
        lang
      }),
    [isTodayFinished, todayLoggedCalories, todayLogs.length, profileEvaluation, lang]
  );

  const patternResult = useMemo(
    () =>
      detectEatingPatterns({
        consumptions: safeConsumptions,
        profile: settings?.profile,
        profileEvaluation,
        timeWindow,
        lang,
        completedLogDates: completedDatesMap,
        availableFoods: commonFoods,
        savedFoodIds: engagementState.savedFoodIds,
        dismissedFoodIds: engagementState.dismissedFoodIds,
        now: referenceNowTs
      }),
    [
      safeConsumptions,
      settings?.profile,
      profileEvaluation,
      timeWindow,
      lang,
      completedDatesMap,
      engagementState.savedFoodIds,
      engagementState.dismissedFoodIds,
      referenceNowTs
    ]
  );

  const activeCoach = aiEnhancedCoach || patternResult.dailyCoach;
  const activeCoachVote: CoachFeedbackVote | undefined = engagementState.coachFeedback[activeCoach.id];
  const activeNextMeal =
    patternResult.nextMealSuggestions.length > 0
      ? patternResult.nextMealSuggestions[nextMealOffset % patternResult.nextMealSuggestions.length]
      : null;
  const isNextMealSaved = activeNextMeal
    ? engagementState.savedFoodIds.includes(activeNextMeal.food.id)
    : false;

  const handleToggleFinishToday = () => {
    const nextFinished = !isTodayFinished;
    const updatedMap = setDayMarkedComplete(activeOwnerId, todayKey, nextFinished);
    setCompletedDatesMap({ ...updatedMap });
    if (typeof updateSettings === 'function' && settings) {
      void updateSettings({
        ...settings,
        completedLogDates: { ...updatedMap }
      });
    }
  };

  const handleCoachVote = (vote: CoachFeedbackVote) => {
    const updated = recordCoachFeedback(activeOwnerId, activeCoach.id, vote);
    setEngagementState({ ...updated });
  };

  const handleRequestAiCoach = async () => {
    if (aiCoachLoading) return;
    setAiCoachLoading(true);
    setAiCoachNotice(null);
    const res = await requestHybridNutritionCoach({
      patterns: patternResult,
      goal: settings?.profile?.primaryGoal || null,
      timeWindow,
      lang
    });
    setAiCoachLoading(false);
    if (res.source === 'ai_enhanced') {
      setAiEnhancedCoach(res.coach);
    } else {
      setAiCoachNotice(
        res.fallbackReason === 'offline'
          ? lang === 'fr'
            ? 'Hors ligne — conseil calculé localement sur votre appareil.'
            : 'Offline — showing your local recommendation.'
          : lang === 'fr'
            ? 'Conseil local affiché (service IA indisponible pour le moment).'
            : 'Showing your local recommendation (AI wording unavailable right now).'
      );
    }
  };

  const handleToggleSaveNextMeal = () => {
    if (!activeNextMeal) return;
    const updated = toggleSavedFood(activeOwnerId, activeNextMeal.food.id);
    setEngagementState({ ...updated });
  };

  const motionProps = prefersReducedMotion
    ? {}
    : {
        initial: { opacity: 0, y: 8 },
        animate: { opacity: 1, y: 0 },
        transition: { duration: 0.18 }
      };

  const segmentedTabs: Array<{ id: InsightTimeWindow; label: string }> = [
    { id: 'today', label: lang === 'fr' ? 'Aujourd’hui' : 'Today' },
    { id: '7d', label: lang === 'fr' ? '7 jours' : '7 Days' },
    { id: '14d', label: lang === 'fr' ? '14 jours' : '14 Days' },
    { id: '30d', label: lang === 'fr' ? '30 jours' : '30 Days' }
  ];

  const isEmptyWindow = loggedMealsCount === 0;

  useEffect(() => {
    if (isEmptyWindow) {
      setShowDetails(false);
    }
  }, [isEmptyWindow]);

  const emptyStateHeading = useMemo(() => {
    if (timeWindow === 'today') {
      return lang === 'fr' ? 'Aucun repas enregistré aujourd’hui' : 'No meals logged today';
    }
    if (timeWindow === '14d') {
      return lang === 'fr'
        ? 'Aucun repas enregistré ces 14 derniers jours'
        : 'No meals logged in the last 14 days';
    }
    if (timeWindow === '30d') {
      return lang === 'fr'
        ? 'Aucun repas enregistré ces 30 derniers jours'
        : 'No meals logged in the last 30 days';
    }
    return lang === 'fr'
      ? 'Aucun repas enregistré ces 7 derniers jours'
      : 'No meals logged in the last 7 days';
  }, [timeWindow, lang]);

  const emptyStateExplanation = useMemo(() => {
    if (timeWindow === 'today') {
      return lang === 'fr'
        ? 'Enregistrez un repas pour voir vos calories, macros et repères du jour.'
        : 'Log a meal to see today’s calories, macros, and local food insights.';
    }
    if (timeWindow === '14d') {
      return lang === 'fr'
        ? 'Enregistrez un repas pour suivre votre rythme sur 14 jours et vos repères locaux.'
        : 'Log a meal to start tracking your 14-day eating rhythm and local meal insights.';
    }
    if (timeWindow === '30d') {
      return lang === 'fr'
        ? 'Enregistrez un repas pour suivre vos habitudes sur 30 jours et vos idées de plats locaux.'
        : 'Log a meal to uncover your 30-day eating patterns and local dish ideas.';
    }
    return lang === 'fr'
      ? 'Enregistrez un repas pour suivre votre rythme sur 7 jours et vos repères locaux.'
      : 'Log a meal to start tracking your 7-day eating rhythm and local meal insights.';
  }, [timeWindow, lang]);

  return (
    <div
      data-testid="insights-view"
      data-reduced-motion={prefersReducedMotion ? 'true' : 'false'}
      className="min-h-full bg-[#071610] text-[#F4F7F5] px-4 sm:px-5 pt-4 pb-44 select-none"
    >
      <div className="max-w-2xl mx-auto space-y-4">
        {/* TOP CHRONOLOGICAL TIMEFRAME SEGMENTED CONTROL: Today | 7 Days | 14 Days | 30 Days */}
        <header>
          <div
            data-testid="time-window-selector"
            role="group"
            aria-label={lang === 'fr' ? 'Période d’analyse' : 'Insight time window'}
            className="grid grid-cols-4 gap-1 bg-[#0B1F17] p-1 rounded-full border border-[#153427]"
          >
            {segmentedTabs.map(win => {
              const active = timeWindow === win.id;
              return (
                <button
                  key={win.id}
                  type="button"
                  data-testid={`window-btn-${win.id}`}
                  aria-pressed={active}
                  onClick={() => setTimeWindow(win.id)}
                  className={`min-h-[38px] px-3 py-1.5 rounded-full text-xs sm:text-[13px] transition-colors whitespace-nowrap truncate ${
                    active
                      ? 'bg-[#34D399] text-[#071610] font-extrabold shadow-xs'
                      : 'text-[#9BB5A8] hover:text-[#F4F7F5] font-semibold'
                  }`}
                >
                  {win.label}
                </button>
              );
            })}
          </div>
        </header>

        {/* End-of-Month Rewind Banner (Last day of month + first 5 days of new month) */}
        {monthlyRecapWindow.isUnlocked && !recapBannerDismissed && onOpenMonthlyRecap && (
          <div
            data-testid="insights-monthly-recap-banner"
            className="rounded-2xl bg-[#0E241B] border border-[#F59E0B]/45 p-4 flex items-center justify-between gap-3"
          >
            <div className="min-w-0 space-y-1">
              <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#F59E0B]">
                {t('monthly_recap_pro_badge')}
              </p>
              <h2 className="text-sm font-extrabold text-[#F4F7F5] leading-snug">
                {t('monthly_recap_banner_title', {
                  month: lang === 'fr' ? monthlyRecapWindow.monthLabelFr : monthlyRecapWindow.monthLabelEn
                })}
              </h2>
              <p className="text-xs text-[#9BB5A8] leading-snug">
                {t('monthly_recap_banner_desc')}
              </p>
            </div>
            <div className="flex flex-col items-end gap-2 shrink-0">
              <button
                type="button"
                data-testid="insights-monthly-recap-open-btn"
                onClick={() =>
                  onOpenMonthlyRecap(monthlyRecapWindow.targetYear, monthlyRecapWindow.targetMonthIndex)
                }
                className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#F59E0B] hover:bg-amber-400 text-[#071610] font-extrabold text-xs inline-flex items-center gap-1 transition-colors whitespace-nowrap"
              >
                <span>{t('monthly_recap_banner_cta')}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setRecapBannerDismissed(true);
                  dismissMonthlyRecapBanner(activeOwnerId, monthlyRecapWindow.monthKey);
                }}
                className="text-[11px] font-semibold text-[#9BB5A8] hover:text-[#F4F7F5]"
              >
                {t('dismiss')}
              </button>
            </div>
          </div>
        )}

        {/* Live Meal Update Feedback Banner */}
        <AnimatePresence>
          {showFeedbackBanner && (
            <motion.div
              initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="bg-[#0E241B] border border-[#34D399]/50 text-[#F4F7F5] p-3.5 rounded-2xl flex items-center gap-3"
            >
              <div className="bg-[#34D399]/15 p-2 rounded-xl shrink-0">
                <CheckCircle2 className="w-5 h-5 text-[#34D399]" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-[#34D399] truncate">
                  {t('meal_logged_badge', { name: lastLoggedFood || '' })}
                </p>
                <p className="text-xs font-medium text-[#9BB5A8]">
                  {t('insight_change_desc', { name: lastLoggedFood || '' })}
                </p>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {isEmptyWindow ? (
          /* SIMPLIFIED EMPTY STATE: Short localized heading, short explanation, single Log Food CTA (zero 0/0 technical details, charts, or empty macro toggle) */
          <motion.section
            {...motionProps}
            data-testid="insights-empty-today"
            className="bg-[#0E241B] border border-[#153427] rounded-2xl p-5 space-y-3.5"
          >
            <div className="space-y-1.5">
              <h1
                data-testid="weekly-insight-headline"
                className="text-lg sm:text-xl font-extrabold tracking-tight text-[#F4F7F5] leading-snug"
              >
                {emptyStateHeading}
              </h1>
              <p
                data-testid="insights-missing-info"
                className="text-xs sm:text-[13px] text-[#9BB5A8] leading-relaxed"
              >
                {emptyStateExplanation}
              </p>
            </div>

            {onLogFood && (
              <div className="pt-1">
                <button
                  type="button"
                  data-testid="insights-empty-log-cta"
                  onClick={() => onLogFood()}
                  className="min-h-[44px] px-4 py-2.5 bg-[#34D399] hover:bg-emerald-300 active:scale-[0.98] text-[#071610] text-xs font-extrabold rounded-xl transition-all inline-flex items-center gap-1.5"
                >
                  <span>{t('log_food_btn')}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </motion.section>
        ) : (
          <>
            {/* CARD 1: HERO SUMMARY (STRICTLY LOGGED ENTRIES — ZERO TARGETS/BUDGETS) */}
            <motion.section
              {...motionProps}
              data-testid="insights-hero-takeaway"
              className="bg-[#0E241B] border border-[#153427] rounded-2xl p-4 sm:p-5 space-y-3.5"
            >
              {/* Metadata Tag */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex flex-wrap items-center gap-1.5 rounded-full bg-[#133024] border border-[#1D4434] px-3 py-1 text-[11px] font-semibold text-[#F4F7F5] tabular-nums">
                  <span>{headerProgressLabel}</span>
                  <span aria-hidden="true" className="text-[#9BB5A8]">·</span>
                  <span>
                    {loggedDaysCount}{' '}
                    {loggedDaysCount === 1
                      ? lang === 'fr'
                        ? 'jour enregistré'
                        : 'Day Logged'
                      : lang === 'fr'
                      ? 'jours enregistrés'
                      : 'Days Logged'}
                  </span>
                  {weeklyInsight.explicitGoal && weeklyInsight.translatedGoal && (
                    <>
                      <span aria-hidden="true" className="text-[#9BB5A8]">·</span>
                      <span data-testid="weekly-insight-goal-badge" className="text-[#34D399]">
                        {lang === 'fr' ? 'Objectif :' : 'Goal:'} {weeklyInsight.translatedGoal}
                      </span>
                    </>
                  )}
                </div>
              </div>

              {/* Primary Cumulative Headline + Logged Pace Subtitle (Zero Target/Budget) */}
              <div className="space-y-1">
                <h1
                  data-testid="insights-cumulative-headline"
                  className="text-[21px] sm:text-2xl font-extrabold tracking-tight text-[#F4F7F5] leading-snug tabular-nums"
                >
                  {heroCumulativeHeadline}
                </h1>

                <p
                  data-testid="insights-logged-estimate-line"
                  className="text-xs sm:text-[13px] font-medium text-[#9BB5A8] tabular-nums"
                >
                  {timeWindow === 'today'
                    ? lang === 'fr'
                      ? `Estimation enregistrée aujourd’hui : ~${displayCalories.toLocaleString('en-US')} kcal`
                      : `Logged estimate today: ~${displayCalories.toLocaleString('en-US')} kcal`
                    : lang === 'fr'
                    ? `Estimation enregistrée : ~${displayCalories.toLocaleString('en-US')} kcal/jour suivi`
                    : `Logged estimate: ~${displayCalories.toLocaleString('en-US')} kcal/logged day`}
                </p>
              </div>

              {/* 3-Column Numerical KPI Strip */}
              <div
                data-testid="insights-kpi-strip"
                className="grid grid-cols-3 gap-2 sm:gap-2.5 tabular-nums"
              >
                <div className="bg-[#0A1D15] border border-[#153427] rounded-xl p-2.5 sm:p-3 flex flex-col justify-between min-w-0">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-sm sm:text-base font-extrabold text-[#F4F7F5] truncate">
                      {loggedDaysCount} / {windowDaysCount}
                    </span>
                    <span
                      className="w-4 h-4 rounded-full bg-[#34D399] text-[#071610] inline-flex items-center justify-center shrink-0"
                      aria-hidden="true"
                    >
                      <Check className="w-2.5 h-2.5 stroke-[3.2]" />
                    </span>
                  </div>
                  <span className="text-[10px] sm:text-[11px] font-medium text-[#9BB5A8] mt-1 truncate">
                    {lang === 'fr' ? 'Jours suivis' : 'Days Logged'}
                  </span>
                </div>

                <div className="bg-[#0A1D15] border border-[#153427] rounded-xl p-2.5 sm:p-3 flex flex-col justify-between min-w-0">
                  <span className="text-sm sm:text-base font-extrabold text-[#F4F7F5] truncate">
                    {avgLoggedDayCalories !== null
                      ? `${displayCalories.toLocaleString('en-US')} kcal`
                      : '—'}
                  </span>
                  <span className="text-[10px] sm:text-[11px] font-medium text-[#9BB5A8] mt-1 truncate">
                    {windowDaysCount === 1
                      ? lang === 'fr'
                        ? 'Enregistré'
                        : 'Logged Today'
                      : lang === 'fr'
                      ? 'Moy. / j. suivi'
                      : 'Avg / Logged Day'}
                  </span>
                </div>

                <div className="bg-[#0A1D15] border border-[#153427] rounded-xl p-2.5 sm:p-3 flex flex-col justify-between min-w-0">
                  <span className="text-sm sm:text-base font-extrabold text-[#F4F7F5] truncate">
                    {totalWindowCalories.toLocaleString('en-US')} kcal
                  </span>
                  <span className="text-[10px] sm:text-[11px] font-medium text-[#9BB5A8] mt-1 truncate">
                    {lang === 'fr' ? 'Total suivi' : 'Total Logged'}
                  </span>
                </div>
              </div>

              {/* One Concise Grounded Observation (or Unknown-Ingredient Notice) */}
              {weeklyInsight.matchedMealsCount === 0 ? (
                <div
                  data-testid="insights-no-recommendation-card"
                  className="bg-[#0A1D15] border border-[#153427] rounded-xl p-3.5 space-y-2"
                >
                  <p
                    data-testid="weekly-insight-summary"
                    className="text-xs text-[#9BB5A8] leading-relaxed"
                  >
                    {conciseObservation}
                  </p>
                </div>
              ) : (
                <p
                  data-testid="weekly-insight-summary"
                  className="bg-[#0A1D15] border border-[#153427] rounded-xl px-3.5 py-2.5 text-xs text-[#CBE0D5] leading-relaxed"
                >
                  {conciseObservation}
                </p>
              )}

              {/* Plain Meal Count Summary (zero technical jargon in primary view) */}
              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 pt-0.5 text-[11px] text-[#9BB5A8] tabular-nums">
                <span data-testid="weekly-insight-headline" className="font-semibold text-[#CBE0D5]">
                  {plainHeadline}
                </span>
                <span className="text-[#88A597]">
                  {weeklyInsight.windowLabel} · {loggedDaysCount}/{windowDaysCount}{' '}
                  {lang === 'fr' ? 'j' : 'd'}
                </span>
              </div>

              {/* Reversible "Finished logging for today" control + Personal Daily Reference ONLY when explicitly finished */}
              {todayLogs.length > 0 && (
                <div className="pt-2 border-t border-[#153427] space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      data-testid="insights-finish-day-toggle"
                      aria-pressed={isTodayFinished}
                      onClick={handleToggleFinishToday}
                      className={`min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 border transition-colors ${
                        isTodayFinished
                          ? 'bg-[#34D399]/15 border-[#34D399]/60 text-[#34D399]'
                          : 'bg-[#0A1D15] border-[#1D4434] text-[#CBE0D5] hover:border-[#34D399]/50'
                      }`}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        {isTodayFinished
                          ? lang === 'fr'
                            ? 'Journée marquée terminée (annuler)'
                            : 'Finished logging today (undo)'
                          : lang === 'fr'
                            ? 'J’ai fini d’enregistrer aujourd’hui'
                            : 'Finished logging for today'}
                      </span>
                    </button>

                    {!profileEvaluation.isPersonalized && profileEvaluation.needsProfileCompletion && onOpenSettings && (
                      <button
                        type="button"
                        data-testid="insights-complete-profile-cta"
                        onClick={onOpenSettings}
                        className="text-[11px] font-bold text-[#34D399] hover:text-emerald-300 underline"
                      >
                        {lang === 'fr' ? 'Compléter mon profil' : 'Complete profile'}
                      </button>
                    )}
                  </div>

                  {/* Personal Daily Reference & Progress Indicator: shown ONLY when today is explicitly finished AND profile is valid personalized adult */}
                  {completedTodayComparison.isComparable && completedTodayComparison.referenceCalories !== null && (
                    <div
                      data-testid="insights-completed-day-progress"
                      className="bg-[#0A1D15] border border-[#1D4434] rounded-xl p-3 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs tabular-nums">
                        <span className="font-bold text-[#F4F7F5]">
                          {lang === 'fr' ? 'Bilan de journée terminée' : 'Finished day check-in'}
                        </span>
                        <span className="font-extrabold text-[#34D399]">
                          ~{completedTodayComparison.loggedCalories.toLocaleString('en-US')} / ~
                          {completedTodayComparison.referenceCalories.toLocaleString('en-US')} kcal
                        </span>
                      </div>
                      <div className="w-full h-2 rounded-full bg-[#132E22] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[#34D399] transition-all duration-300"
                          style={{
                            width: `${Math.min(100, completedTodayComparison.progressPercent ?? 0)}%`
                          }}
                        />
                      </div>
                      {completedTodayComparison.plainSummary && (
                        <p className="text-[11px] text-[#9BB5A8] leading-snug">
                          {completedTodayComparison.plainSummary}
                        </p>
                      )}
                    </div>
                  )}

                  {isTodayFinished && !completedTodayComparison.isComparable && (
                    <p
                      data-testid="insights-finished-no-personal-ref"
                      className="text-[11px] text-[#9BB5A8] leading-snug"
                    >
                      {profileEvaluation.explanation}
                    </p>
                  )}
                </div>
              )}
            </motion.section>

            {/* SECTION 2: YOUR DAILY COACH (What I noticed / Why it matters / One thing you can try) */}
            <section
              data-testid="insights-daily-coach-card"
              className="bg-[#0E241B] border border-[#153427] rounded-2xl p-4 sm:p-5 space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[#34D399] shrink-0" aria-hidden="true" />
                  <h2 className="text-base font-extrabold text-[#F4F7F5]">
                    {lang === 'fr' ? 'Votre Coach du Jour' : 'Your Daily Coach'}
                  </h2>
                </div>
                <button
                  type="button"
                  data-testid="coach-ai-enhance-btn"
                  disabled={aiCoachLoading}
                  onClick={handleRequestAiCoach}
                  className="min-h-[32px] px-2.5 py-1 rounded-xl bg-[#0A1D15] border border-[#1D4434] hover:border-[#34D399]/60 text-[11px] font-bold text-[#34D399] inline-flex items-center gap-1 transition-colors disabled:opacity-50"
                >
                  <RefreshCw className={`w-3 h-3 ${aiCoachLoading ? 'animate-spin' : ''}`} />
                  <span>
                    {aiCoachLoading
                      ? lang === 'fr'
                        ? 'Actualisation…'
                        : 'Refreshing…'
                      : lang === 'fr'
                        ? 'Reformuler'
                        : 'Fresh phrasing'}
                  </span>
                </button>
              </div>

              <div className="space-y-2.5 bg-[#0A1D15] border border-[#153427] rounded-xl p-3.5">
                <div>
                  <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#34D399]">
                    {lang === 'fr' ? 'Ce que j’ai remarqué' : 'What I noticed'}
                  </p>
                  <p className="text-xs sm:text-[13px] text-[#F4F7F5] leading-relaxed mt-0.5">
                    {activeCoach.whatINoticed}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#9BB5A8]">
                    {lang === 'fr' ? 'Pourquoi c’est utile' : 'Why it matters'}
                  </p>
                  <p className="text-xs text-[#CBE0D5] leading-relaxed mt-0.5">
                    {activeCoach.whyItMatters}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#F59E0B]">
                    {lang === 'fr' ? 'Une idée à essayer' : 'One thing you can try'}
                  </p>
                  <p className="text-xs text-[#F4F7F5] font-medium leading-relaxed mt-0.5">
                    {activeCoach.oneThingToTry}
                  </p>
                </div>
              </div>

              {aiCoachNotice && (
                <p data-testid="coach-ai-fallback-notice" className="text-[11px] text-[#9BB5A8]">
                  {aiCoachNotice}
                </p>
              )}

              <div className="flex items-center justify-between gap-2 pt-0.5">
                <span className="text-[11px] text-[#9BB5A8]">
                  {lang === 'fr' ? 'Ce conseil vous est utile ?' : 'Was this helpful?'}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    data-testid="coach-feedback-helpful"
                    aria-pressed={activeCoachVote === 'helpful'}
                    onClick={() => handleCoachVote('helpful')}
                    className={`min-h-[34px] px-2.5 py-1 rounded-xl border text-[11px] font-bold inline-flex items-center gap-1 transition-colors ${
                      activeCoachVote === 'helpful'
                        ? 'bg-[#34D399] text-[#071610] border-[#34D399]'
                        : 'bg-[#0A1D15] text-[#CBE0D5] border-[#153427] hover:border-[#34D399]/50'
                    }`}
                  >
                    <ThumbsUp className="w-3 h-3" />
                    <span>{lang === 'fr' ? 'Utile' : 'Helpful'}</span>
                  </button>
                  <button
                    type="button"
                    data-testid="coach-feedback-not-helpful"
                    aria-pressed={activeCoachVote === 'not_helpful'}
                    onClick={() => handleCoachVote('not_helpful')}
                    className={`min-h-[34px] px-2.5 py-1 rounded-xl border text-[11px] font-bold inline-flex items-center gap-1 transition-colors ${
                      activeCoachVote === 'not_helpful'
                        ? 'bg-amber-400/20 text-amber-200 border-amber-400/50'
                        : 'bg-[#0A1D15] text-[#9BB5A8] border-[#153427] hover:border-amber-400/40'
                    }`}
                  >
                    <ThumbsDown className="w-3 h-3" />
                    <span>{lang === 'fr' ? 'Moins utile' : 'Not helpful'}</span>
                  </button>
                </div>
              </div>
            </section>

            {/* CARD 2: UNIFIED WINDOW CHART & TAPPABLE DAY DETAIL (1 Day | 7 Days | 14 Days) */}
            {timeWindow === 'today' ? (
              <section
                data-testid="insights-today-meals-list"
                className="bg-[#0E241B] border border-[#153427] rounded-2xl p-4 sm:p-5 space-y-3.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="space-y-0.5">
                    <h2 className="text-base font-extrabold text-[#F4F7F5]">
                      {lang === 'fr' ? 'Repas enregistrés aujourd’hui' : 'Today’s Logged Meals'}
                    </h2>
                    <p className="text-xs text-[#9BB5A8] tabular-nums">
                      {windowDaySlots[0]?.fullLabel} · {totalWindowCalories.toLocaleString('en-US')} kcal
                    </p>
                  </div>
                  <span className="text-xs font-bold text-[#34D399] tabular-nums shrink-0">
                    {loggedMealsCount}{' '}
                    {loggedMealsCount === 1 ? t('unit_meal') : t('unit_meals')}
                  </span>
                </div>

                {/* Tappable single Today summary bar */}
                {windowDaySlots[0] && (
                  <button
                    type="button"
                    data-testid="chart-bar-logged"
                    data-date-key={windowDaySlots[0].dateKey}
                    aria-pressed={selectedDaySlot?.dateKey === windowDaySlots[0].dateKey}
                    onClick={() => setSelectedDateKey(windowDaySlots[0].dateKey)}
                    className="w-full min-h-[44px] rounded-xl bg-[#0A1D15] border border-[#34D399]/50 px-3.5 py-2.5 flex items-center justify-between gap-3 text-left transition-colors"
                  >
                    <span className="text-xs font-bold text-[#F4F7F5]">{windowDaySlots[0].fullLabel}</span>
                    <span className="text-xs font-extrabold text-[#34D399] tabular-nums">
                      {windowDaySlots[0].calories?.toLocaleString('en-US')} kcal · {windowDaySlots[0].mealCount}{' '}
                      {windowDaySlots[0].mealCount === 1 ? t('unit_meal') : t('unit_meals')}
                    </span>
                  </button>
                )}

                <ul className="space-y-2">
                  {windowDaySlots[0]?.meals.map(meal => (
                    <li
                      key={meal.id}
                      className="bg-[#0A1D15] border border-[#153427] rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-[#F4F7F5] truncate">{meal.name}</p>
                        <p className="text-[11px] text-[#9BB5A8]">{meal.mealCategory}</p>
                      </div>
                      <span className="text-xs font-bold text-[#34D399] tabular-nums shrink-0">
                        ~{Math.round(meal.calories)} kcal
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            ) : (
              <section
                data-testid="insights-7day-timeline"
                className="bg-[#0E241B] border border-[#153427] rounded-2xl p-4 sm:p-5 space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="space-y-0.5">
                    <h2 className="text-base font-extrabold text-[#F4F7F5]">
                      {timeWindow === '30d'
                        ? lang === 'fr'
                          ? 'Activité enregistrée sur 30 jours'
                          : '30-Day Logged Activity'
                        : timeWindow === '14d'
                        ? lang === 'fr'
                          ? 'Activité enregistrée sur 14 jours'
                          : '14-Day Logged Activity'
                        : lang === 'fr'
                        ? 'Activité enregistrée sur 7 jours'
                        : '7-Day Logged Activity'}
                    </h2>
                    <p className="text-xs text-[#9BB5A8]">
                      {lang === 'fr'
                        ? 'Touchez un jour pour voir ses repas enregistrés'
                        : 'Tap any day bar to inspect its logged entries'}
                    </p>
                  </div>
                  <span className="text-[11px] font-bold text-[#34D399] tabular-nums shrink-0">
                    {loggedDaysCount}/{windowDaysCount}
                  </span>
                </div>

                {/* Two-Week Split derived from the exact same 14 windowDaySlots */}
                {twoWeekSplit && (
                  <div
                    data-testid="insights-14d-trend-card"
                    className="bg-[#0A1D15] border border-[#153427] rounded-xl p-3 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs font-bold">
                      <span className="inline-flex items-center gap-1.5 text-[#34D399]">
                        <TrendingUp className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>{lang === 'fr' ? 'Rythme sur 2 semaines' : 'Two-week logging rhythm'}</span>
                      </span>
                      <span data-testid="insights-habit-status" className="text-[#F4F7F5] tabular-nums">
                        {lang === 'fr'
                          ? `S1 ${twoWeekSplit.week1LoggedCount}/7 · S2 ${twoWeekSplit.week2LoggedCount}/7`
                          : `W1 ${twoWeekSplit.week1LoggedCount}/7 · W2 ${twoWeekSplit.week2LoggedCount}/7`}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#9BB5A8] leading-snug">{twoWeekSplit.habitShiftNote}</p>
                  </div>
                )}

                {/* Tappable Bar Chart: Exact 7 slots for 7d, 14 slots for 14d, 30 slots for 30d (ZERO budget line) */}
                <div data-testid="insights-activity-chart" className="relative pt-3">
                  <div className="relative h-[132px] w-full flex items-end">
                    <div
                      className={
                        timeWindow === '30d'
                          ? 'relative z-20 grid grid-cols-[repeat(30,minmax(0,1fr))] gap-[2px] w-full h-full items-end'
                          : timeWindow === '14d'
                          ? 'relative z-20 grid grid-cols-[repeat(14,minmax(0,1fr))] gap-1 w-full h-full items-end'
                          : 'relative z-20 grid grid-cols-7 gap-1.5 sm:gap-2 w-full h-full items-end'
                      }
                    >
                      {windowDaySlots.map(day => {
                        const isSelected = selectedDaySlot?.dateKey === day.dateKey;
                        const barHeightPct =
                          day.isLoggedDay && day.calories !== null
                            ? Math.min(96, Math.max(24, Math.round((day.calories / chartScaleMax) * 100)))
                            : 0;

                        return (
                          <button
                            key={day.dateKey}
                            type="button"
                            data-testid={day.isLoggedDay ? 'chart-bar-logged' : 'chart-bar-unlogged'}
                            data-date-key={day.dateKey}
                            aria-pressed={isSelected}
                            onClick={() => setSelectedDateKey(day.dateKey)}
                            aria-label={
                              day.isLoggedDay && day.calories !== null
                                ? `${day.fullLabel}: ${day.calories} kcal, ${day.mealCount} ${
                                    day.mealCount === 1 ? t('unit_meal') : t('unit_meals')
                                  }`
                                : `${day.fullLabel}: ${lang === 'fr' ? 'aucune entrée (inconnu)' : 'no entries (unknown)'}`
                            }
                            className={`flex flex-col items-center justify-end h-full min-w-0 min-h-[44px] rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-[#34D399] transition-opacity ${
                              isSelected ? 'opacity-100' : 'opacity-85 hover:opacity-100'
                            }`}
                          >
                            {day.isLoggedDay && day.calories !== null ? (
                              <>
                                {timeWindow === '7d' && (
                                  <span className="text-[9px] sm:text-[10px] font-bold text-[#F4F7F5] tabular-nums whitespace-nowrap mb-1 leading-none">
                                    {day.calories.toLocaleString('en-US')}
                                  </span>
                                )}
                                <div
                                  className={`w-full rounded-t-md transition-all flex items-center justify-center ${
                                    isSelected
                                      ? 'bg-[#34D399] ring-2 ring-[#F4F7F5]/75'
                                      : 'bg-[#34D399]/75'
                                  }`}
                                  style={{ height: `${barHeightPct}%`, minHeight: '22px' }}
                                >
                                  {timeWindow === '7d' && (
                                    <span
                                      className="w-3.5 h-3.5 rounded-full bg-[#071610] text-[#34D399] inline-flex items-center justify-center shrink-0"
                                      aria-hidden="true"
                                    >
                                      <Check className="w-2.5 h-2.5 stroke-[3.2]" />
                                    </span>
                                  )}
                                </div>
                              </>
                            ) : (
                              <div
                                className={`w-full h-[24px] rounded-md border border-dashed flex items-center justify-center px-0.5 ${
                                  isSelected
                                    ? 'border-[#34D399] bg-[#133024]'
                                    : 'border-[#2C5443] bg-[#0A1D15]/45'
                                }`}
                              >
                                {timeWindow !== '30d' && (
                                  <span className="text-[8px] font-medium text-[#8BA699] truncate">—</span>
                                )}
                              </div>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Baseline Axis & Day Labels */}
                  <div
                    className={
                      timeWindow === '30d'
                        ? 'border-t border-[#1A3B2C] pt-1.5 flex items-center justify-between text-[10px] text-[#9BB5A8] tabular-nums'
                        : timeWindow === '14d'
                        ? 'border-t border-[#1A3B2C] pt-1.5 grid grid-cols-[repeat(14,minmax(0,1fr))] gap-1'
                        : 'border-t border-[#1A3B2C] pt-1.5 grid grid-cols-7 gap-1.5 sm:gap-2'
                    }
                  >
                    {timeWindow === '30d' ? (
                      <>
                        <span>{windowDaySlots[0]?.fullLabel}</span>
                        <span>{windowDaySlots[14]?.fullLabel}</span>
                        <span className="font-bold text-[#F4F7F5]">{windowDaySlots[29]?.fullLabel}</span>
                      </>
                    ) : (
                      windowDaySlots.map(day => {
                        const isSelected = selectedDaySlot?.dateKey === day.dateKey;
                        return (
                          <span
                            key={`${day.dateKey}-lbl`}
                            className={`text-center text-[10px] font-medium truncate tabular-nums ${
                              isSelected
                                ? 'text-[#34D399] font-bold'
                                : day.isToday
                                ? 'text-[#F4F7F5] font-bold'
                                : 'text-[#9BB5A8]'
                            }`}
                          >
                            {timeWindow === '14d' ? day.compactNumber : day.shortLabel}
                          </span>
                        );
                      })
                    )}
                  </div>
                </div>

                {/* Selected Day Detail Panel */}
                {selectedDaySlot && (
                  <div
                    data-testid="insights-selected-day-detail"
                    data-date-key={selectedDaySlot.dateKey}
                    className="bg-[#0A1D15] border border-[#153427] rounded-xl p-3 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs tabular-nums">
                      <span className="font-bold text-[#F4F7F5]">{selectedDaySlot.fullLabel}</span>
                      {selectedDaySlot.isLoggedDay && selectedDaySlot.calories !== null ? (
                        <span className="font-extrabold text-[#34D399]">
                          ~{selectedDaySlot.calories.toLocaleString('en-US')} kcal · {selectedDaySlot.mealCount}{' '}
                          {selectedDaySlot.mealCount === 1 ? t('unit_meal') : t('unit_meals')}
                        </span>
                      ) : (
                        <span className="font-semibold text-[#9BB5A8]">
                          {lang === 'fr' ? 'Aucune entrée enregistrée' : 'No entries logged'}
                        </span>
                      )}
                    </div>

                    {selectedDaySlot.isLoggedDay ? (
                      <ul className="space-y-1">
                        {selectedDaySlot.meals.slice(0, 4).map(meal => (
                          <li
                            key={meal.id}
                            className="flex items-center justify-between gap-2 text-[11px] text-[#CBE0D5]"
                          >
                            <span className="truncate">{meal.name}</span>
                            <span className="text-[#9BB5A8] tabular-nums shrink-0">
                              ~{Math.round(meal.calories)} kcal
                            </span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-[11px] text-[#9BB5A8] leading-snug">
                        {lang === 'fr'
                          ? 'Les jours sans entrée restent inconnus et ne sont jamais comptés comme 0 kcal.'
                          : 'Unlogged days remain unknown and are never counted as 0 kcal.'}
                      </p>
                    )}
                  </div>
                )}

                {/* Honest Unlogged Caption (Zero deficit / budget language) */}
                <p
                  data-testid="insights-chart-caption"
                  className="text-[11px] text-[#9BB5A8] leading-snug tabular-nums"
                >
                  {unloggedDaysCount > 0
                    ? lang === 'fr'
                      ? `${unloggedDaysCount} ${
                          unloggedDaysCount === 1 ? 'jour non enregistré (inconnu)' : 'jours non enregistrés (inconnus)'
                        } sur ${windowDaysCount} · Les moyennes reposent uniquement sur les jours suivis.`
                      : `${unloggedDaysCount} unlogged ${
                          unloggedDaysCount === 1 ? 'day (unknown)' : 'days (unknown)'
                        } out of ${windowDaysCount} · Averages use logged days only.`
                    : lang === 'fr'
                    ? `${windowDaysCount} jours sur ${windowDaysCount} enregistrés sur cette période.`
                    : `All ${windowDaysCount} days in this window have logged entries.`}
                </p>
              </section>
            )}

            {/* CARD 3: NUTRIENT ENERGY SHARE (4/4/9 KCAL/G; NEVER COUNTS MISSING NUTRIENTS AS 0G OR DIAGNOSES LOW INTAKE) */}
            <section
              data-testid="insights-nutrient-balance-card"
              className="bg-[#0E241B] border border-[#153427] rounded-2xl p-4 sm:p-5 space-y-3.5"
            >
              <div className="space-y-0.5">
                <h2 className="text-base font-extrabold text-[#F4F7F5]">
                  {lang === 'fr' ? 'Répartition Énergétique des Macros' : 'Macro Energy Share'}
                </h2>
                <p data-testid="insights-macro-scope" className="text-xs text-[#9BB5A8]">
                  {lang === 'fr'
                    ? 'Part énergétique de vos repas enregistrés'
                    : 'Energy share from your logged meals'}
                </p>
              </div>

              {macroBreakdown.hasMacroData ? (
                <>
                  <div
                    data-testid="insights-macro-segmented-bar"
                    className="w-full h-2.5 rounded-full overflow-hidden flex bg-[#0A1D15] gap-0.5"
                    role="img"
                    aria-label={`${t('carbs')} ${macroBreakdown.carbsPct}%, ${t('protein')} ${macroBreakdown.proteinPct}%, ${t('fat')} ${macroBreakdown.fatPct}%`}
                  >
                    {macroBreakdown.carbsPct > 0 && (
                      <div className="h-full bg-[#34D399]" style={{ width: `${macroBreakdown.carbsPct}%` }} />
                    )}
                    {macroBreakdown.proteinPct > 0 && (
                      <div className="h-full bg-[#F59E0B]" style={{ width: `${macroBreakdown.proteinPct}%` }} />
                    )}
                    {macroBreakdown.fatPct > 0 && (
                      <div className="h-full bg-[#38BDF8]" style={{ width: `${macroBreakdown.fatPct}%` }} />
                    )}
                  </div>

                  <div className="grid grid-cols-3 gap-2 sm:gap-2.5 tabular-nums">
                    <div
                      data-testid="insights-macro-carbs"
                      className="bg-[#0A1D15] border border-[#153427] rounded-xl p-2.5 sm:p-3 space-y-1 min-w-0"
                    >
                      <div className="flex items-center gap-1.5 text-[10px] sm:text-[11px] font-semibold text-[#9BB5A8] truncate">
                        <span className="w-1.5 h-1.5 rounded-full bg-[#34D399] shrink-0" aria-hidden="true" />
                        <span className="truncate">
                          {t('carbs')} · {macroBreakdown.carbsPct}%
                        </span>
                      </div>
                      <p className="text-base sm:text-lg font-extrabold text-[#F4F7F5]">
                        ~{macroBreakdown.avgCarbsGrams}g
                      </p>
                      <p className="text-[10px] text-[#9BB5A8] leading-snug">
                        {lang === 'fr' ? 'moy. / repas' : 'avg / meal'}
                      </p>
                    </div>

                    <div
                      data-testid="insights-macro-protein"
                      className="bg-[#0A1D15] border border-[#153427] rounded-xl p-2.5 sm:p-3 space-y-1 min-w-0"
                    >
                      <div className="flex items-center gap-1.5 text-[10px] sm:text-[11px] font-semibold text-[#9BB5A8] truncate">
                        <span className="w-1.5 h-1.5 rounded-full bg-[#F59E0B] shrink-0" aria-hidden="true" />
                        <span className="truncate">
                          {t('protein')} · {macroBreakdown.proteinPct}%
                        </span>
                      </div>
                      <p className="text-base sm:text-lg font-extrabold text-[#F4F7F5]">
                        ~{macroBreakdown.avgProteinGrams}g
                      </p>
                      <p className="text-[10px] text-[#9BB5A8] leading-snug">
                        {lang === 'fr' ? 'moy. / repas' : 'avg / meal'}
                      </p>
                    </div>

                    <div
                      data-testid="insights-macro-fat"
                      className="bg-[#0A1D15] border border-[#153427] rounded-xl p-2.5 sm:p-3 space-y-1 min-w-0"
                    >
                      <div className="flex items-center gap-1.5 text-[10px] sm:text-[11px] font-semibold text-[#9BB5A8] truncate">
                        <span className="w-1.5 h-1.5 rounded-full bg-[#38BDF8] shrink-0" aria-hidden="true" />
                        <span className="truncate">
                          {t('fat')} · {macroBreakdown.fatPct}%
                        </span>
                      </div>
                      <p className="text-base sm:text-lg font-extrabold text-[#F4F7F5]">
                        ~{macroBreakdown.avgFatGrams}g
                      </p>
                      <p className="text-[10px] text-[#9BB5A8] leading-snug">
                        {lang === 'fr' ? 'moy. / repas' : 'avg / meal'}
                      </p>
                    </div>
                  </div>
                </>
              ) : (
                <p
                  data-testid="insights-missing-macros-only"
                  className="bg-[#0A1D15] border border-[#153427] rounded-xl px-3.5 py-2.5 text-xs text-[#9BB5A8] leading-relaxed"
                >
                  {lang === 'fr'
                    ? 'Les détails de macronutriments manquent pour ces repas enregistrés — les valeurs manquantes restent inconnues et ne sont pas comptées comme 0 g.'
                    : 'Macro details are missing for these logged entries—missing nutrients stay unknown and are not counted as 0g.'}
                </p>
              )}

              {macroBreakdown.hasMacroData && macroBreakdown.missingMacroMealsCount > 0 && (
                <p
                  data-testid="insights-missing-macros-note"
                  className="text-[11px] text-[#9BB5A8] leading-snug"
                >
                  {lang === 'fr'
                    ? `${macroBreakdown.missingMacroMealsCount} repas enregistré(s) sans détail de macros exclu(s) du calcul (jamais compté(s) comme 0 g).`
                    : `${macroBreakdown.missingMacroMealsCount} logged ${
                        macroBreakdown.missingMacroMealsCount === 1 ? 'meal' : 'meals'
                      } without macro details excluded from this split (never treated as 0g).`}
                </p>
              )}
            </section>

            {/* CARD 4: TOP CALORIE DRIVERS (RANKED WITHIN THE ACTIVE WINDOW) */}
            {topCalorieDrivers.length > 0 && (
              <section
                data-testid="insights-top-dishes-card"
                className="bg-[#0E241B] border border-[#153427] rounded-2xl p-4 sm:p-5 space-y-3.5"
              >
                <div className="space-y-0.5">
                  <h2 className="text-base font-extrabold text-[#F4F7F5]">
                    {lang === 'fr' ? 'Principales Sources de Calories' : 'Top Calorie Drivers'}
                  </h2>
                  <p className="text-xs text-[#9BB5A8]">
                    {lang === 'fr'
                      ? 'Part des calories enregistrées sur cette période'
                      : 'Share of logged calories in this window'}
                  </p>
                </div>

                <ul className="space-y-3.5">
                  {topCalorieDrivers.map(dish => (
                    <li key={dish.name} className="space-y-1.5">
                      <div className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-baseline gap-2 text-xs sm:text-[13px]">
                        <span className="font-bold text-[#F4F7F5] truncate">{dish.name}</span>
                        <span className="text-[#9BB5A8] font-medium tabular-nums whitespace-nowrap">
                          {dish.count}× · {dish.roundedCalories.toLocaleString('en-US')} kcal
                        </span>
                        <span className="font-bold text-[#F4F7F5] tabular-nums whitespace-nowrap">
                          {dish.sharePct.toFixed(1)}% {lang === 'fr' ? 'du total' : 'of total'}
                        </span>
                      </div>
                      <div className="w-full h-2 rounded-full bg-[#132E22] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[#34D399]"
                          style={{ width: `${Math.max(4, Math.min(100, dish.sharePct))}%` }}
                        />
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {/* CARD 5: AT MOST ONE USEFUL LOCAL MEAL IDEA */}
            {localMealIdea && (
              <section
                data-testid="insights-local-idea-card"
                data-idea-kind={localMealIdea.kind}
                className="bg-[#0E241B] border border-[#153427] rounded-2xl p-4 sm:p-5 space-y-3"
              >
                {localMealIdea.kind === 'swap' ? (
                  <div data-testid="insights-smart-swap-card" className="space-y-3">
                    <div className="flex items-center gap-2">
                      <Lightbulb className="w-4 h-4 text-[#F59E0B] shrink-0" aria-hidden="true" />
                      <h2 className="text-base font-extrabold text-[#F4F7F5]">
                        {localMealIdea.title}
                      </h2>
                    </div>

                    <div className="bg-[#0A1D15] border border-[#153427] rounded-xl p-3.5 space-y-3">
                      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2.5">
                        <div className="min-w-0 space-y-0.5">
                          <p className="text-xs sm:text-[13px] font-bold text-[#F4F7F5] leading-snug">
                            {localMealIdea.beforeLabel}
                          </p>
                          <p className="text-xs font-medium text-[#9BB5A8] tabular-nums">
                            ~{localMealIdea.beforeKcal} kcal
                          </p>
                        </div>

                        <ArrowRight className="w-4 h-4 text-[#9BB5A8] shrink-0" aria-hidden="true" />

                        <div className="min-w-0 space-y-0.5">
                          <p className="text-xs sm:text-[13px] font-bold text-[#F4F7F5] leading-snug">
                            {localMealIdea.afterLabel}
                          </p>
                          <p className="text-xs font-medium text-[#9BB5A8] tabular-nums">
                            ~{localMealIdea.afterKcal} kcal
                          </p>
                        </div>
                      </div>

                      <div>
                        <span
                          data-testid="insights-swap-savings-badge"
                          className="inline-flex items-center px-3 py-1 rounded-full bg-[#34D399] text-[#071610] text-[11px] font-extrabold tabular-nums"
                        >
                          {lang === 'fr'
                            ? `Économise ~${localMealIdea.savingsKcal} kcal par repas`
                            : `Saves ~${localMealIdea.savingsKcal} kcal per meal`}
                        </span>
                      </div>

                      <p
                        data-testid="insights-mindful-tip"
                        className="text-xs text-[#9BB5A8] leading-relaxed"
                      >
                        {localMealIdea.bottomTip}
                      </p>
                    </div>
                  </div>
                ) : (
                  <div data-testid="insights-digestion-recovery-card" className="space-y-3">
                    <div className="space-y-1">
                      <p className="text-xs font-bold text-[#F59E0B] flex items-center gap-1.5">
                        <Droplets className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span>{localMealIdea.title}</span>
                      </p>
                      <p className="text-xs text-[#CBE0D5] font-medium leading-relaxed">
                        {localMealIdea.intro}
                      </p>
                    </div>
                    <ul className="space-y-2">
                      {localMealIdea.tips.map((tip, idx) => (
                        <li
                          key={idx}
                          className="bg-[#0A1D15] border border-[#153427] rounded-xl px-3 py-2 text-xs text-[#9BB5A8] leading-relaxed flex items-start gap-2"
                        >
                          <Leaf className="w-3.5 h-3.5 text-[#34D399] shrink-0 mt-0.5" aria-hidden="true" />
                          <span>{tip}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </section>
            )}

            {/* SECTION 3B: VISUAL FOOD PATTERNS CARDS */}
            {patternResult.patterns.length > 0 && (
              <section
                data-testid="insights-food-patterns-card"
                className="bg-[#0E241B] border border-[#153427] rounded-2xl p-4 sm:p-5 space-y-3"
              >
                <div className="space-y-0.5">
                  <h2 className="text-base font-extrabold text-[#F4F7F5]">
                    {lang === 'fr' ? 'Vos Habitudes Alimentaires' : 'Your Food Patterns'}
                  </h2>
                  <p className="text-xs text-[#9BB5A8]">
                    {lang === 'fr'
                      ? 'Repérées à partir de vos plats confirmés sur cette période'
                      : 'Spotted from your confirmed meals in this window'}
                  </p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {patternResult.patterns.slice(0, 4).map(pattern => (
                    <div
                      key={pattern.id}
                      data-testid={`pattern-card-${pattern.category}`}
                      className="bg-[#0A1D15] border border-[#153427] rounded-xl p-3 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[#F4F7F5] truncate">{pattern.title}</span>
                        <span
                          className={`text-[11px] font-extrabold shrink-0 tabular-nums ${
                            pattern.tone === 'amber'
                              ? 'text-[#F59E0B]'
                              : pattern.tone === 'sky'
                                ? 'text-[#38BDF8]'
                                : 'text-[#34D399]'
                          }`}
                        >
                          {pattern.shortMetric}
                        </span>
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-[#132E22] overflow-hidden">
                        <div
                          className={`h-full rounded-full ${
                            pattern.tone === 'amber'
                              ? 'bg-[#F59E0B]'
                              : pattern.tone === 'sky'
                                ? 'bg-[#38BDF8]'
                                : 'bg-[#34D399]'
                          }`}
                          style={{ width: `${Math.max(12, Math.round(pattern.ratio * 100))}%` }}
                        />
                      </div>
                      <p className="text-[11px] text-[#9BB5A8] leading-snug">{pattern.detail}</p>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* SECTION 4: YOUR NEXT MEAL (Cameroonian Catalogue Suggestions with Show Another / Save / Log Review) */}
            {activeNextMeal && (
              <section
                data-testid="insights-next-meal-card"
                className="bg-[#0E241B] border border-[#153427] rounded-2xl p-4 sm:p-5 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="space-y-0.5">
                    <h2 className="text-base font-extrabold text-[#F4F7F5]">
                      {lang === 'fr' ? 'Votre Prochain Repas' : 'Your Next Meal'}
                    </h2>
                    <p className="text-xs text-[#9BB5A8]">
                      {lang === 'fr'
                        ? 'Idée tirée du catalogue local MboaFit'
                        : 'Idea from the local MboaFit catalogue'}
                    </p>
                  </div>
                  <button
                    type="button"
                    data-testid="next-meal-save-btn"
                    aria-pressed={isNextMealSaved}
                    onClick={handleToggleSaveNextMeal}
                    className={`min-h-[36px] px-2.5 py-1 rounded-xl border text-[11px] font-bold inline-flex items-center gap-1 transition-colors shrink-0 ${
                      isNextMealSaved
                        ? 'bg-[#34D399]/15 border-[#34D399] text-[#34D399]'
                        : 'bg-[#0A1D15] border-[#153427] text-[#CBE0D5] hover:border-[#34D399]/50'
                    }`}
                  >
                    <Bookmark className="w-3.5 h-3.5" />
                    <span>
                      {isNextMealSaved
                        ? lang === 'fr'
                          ? 'Enregistré'
                          : 'Saved'
                        : lang === 'fr'
                          ? 'Garder'
                          : 'Save for later'}
                    </span>
                  </button>
                </div>

                <div className="bg-[#0A1D15] border border-[#153427] rounded-xl p-3.5 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 data-testid="next-meal-food-name" className="text-sm sm:text-base font-extrabold text-[#F4F7F5]">
                        {activeNextMeal.food.name}
                      </h3>
                      <p className="text-xs text-[#9BB5A8] mt-0.5">
                        {activeNextMeal.suggestedServing}
                      </p>
                    </div>
                    <span className="px-2.5 py-1 rounded-lg bg-[#133024] border border-[#1D4434] text-xs font-extrabold text-[#34D399] tabular-nums shrink-0">
                      ~{activeNextMeal.estimatedCalories} kcal
                    </span>
                  </div>

                  <p className="text-xs text-[#CBE0D5] leading-relaxed">
                    {activeNextMeal.reason}
                  </p>

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {onLogFood && (
                      <button
                        type="button"
                        data-testid="next-meal-log-btn"
                        onClick={() => onLogFood(activeNextMeal.food)}
                        className="flex-1 min-h-[40px] px-3.5 py-2 rounded-xl bg-[#34D399] hover:bg-emerald-300 text-[#071610] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition-colors"
                      >
                        <span>{lang === 'fr' ? 'Noter ce repas' : 'Log this meal'}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    )}
                    {patternResult.nextMealSuggestions.length > 1 && (
                      <button
                        type="button"
                        data-testid="next-meal-another-btn"
                        onClick={() => setNextMealOffset(prev => prev + 1)}
                        className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#0E241B] hover:bg-[#133024] border border-[#1D4434] text-[#CBE0D5] text-xs font-bold transition-colors"
                      >
                        {lang === 'fr' ? 'Autre idée' : 'Show another idea'}
                      </button>
                    )}
                  </div>
                </div>
              </section>
            )}

            {/* SECTION 5: YOUR WEEKLY REVIEW (Launches Real 5-Slide Animated Weekly Recap) */}
            {onOpenWeeklyRecap && (
              <section
                data-testid="insights-weekly-review-card"
                className="bg-gradient-to-br from-[#0E241B] to-[#123326] border border-[#34D399]/35 rounded-2xl p-4 sm:p-5 flex items-center justify-between gap-3"
              >
                <div className="min-w-0 space-y-1">
                  <div className="inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-[#34D399]">
                    <Calendar className="w-3.5 h-3.5" />
                    <span>{lang === 'fr' ? 'Votre Bilan Hebdomadaire' : 'Your Weekly Review'}</span>
                  </div>
                  <h2 className="text-sm sm:text-base font-extrabold text-[#F4F7F5] leading-snug">
                    {lang === 'fr'
                      ? 'Revivez vos 7 derniers jours en 5 cartes'
                      : 'Replay your last 7 days in 5 interactive slides'}
                  </h2>
                  <p className="text-xs text-[#9BB5A8] leading-snug">
                    {lang === 'fr'
                      ? 'Rythme, plats favoris, évolution et défi pratique basés sur vos vrais repas.'
                      : 'Activity rhythm, top dishes, changes, and next challenge from your real meals.'}
                  </p>
                </div>
                <button
                  type="button"
                  data-testid="insights-open-weekly-recap-btn"
                  onClick={onOpenWeeklyRecap}
                  className="min-h-[42px] px-3.5 py-2 rounded-xl bg-[#34D399] hover:bg-emerald-300 text-[#071610] text-xs font-extrabold inline-flex items-center gap-1 shrink-0 transition-colors"
                >
                  <span>{lang === 'fr' ? 'Ouvrir' : 'Open'}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </section>
            )}
          </>
        )}

        {/* COLLAPSIBLE EVIDENCE & DATA TRANSPARENCY DRAWER (Hidden on empty views; collapsed by default on populated views) */}
        {!isEmptyWindow && (
          <div className="space-y-3">
            <button
              type="button"
              data-testid="insights-details-toggle"
              aria-expanded={showDetails}
              onClick={() => setShowDetails(prev => !prev)}
              className="w-full min-h-[44px] px-4 py-2.5 rounded-2xl bg-[#0E241B] hover:bg-[#133024] border border-[#153427] text-xs font-bold text-[#CBE0D5] flex items-center justify-between gap-2 transition-colors"
            >
              <span>
                {showDetails
                  ? t('insights_hide_details_macros')
                  : t('insights_show_details_macros')}
              </span>
              {showDetails ? (
                <ChevronUp className="w-4 h-4 text-[#34D399] shrink-0" />
              ) : (
                <ChevronDown className="w-4 h-4 text-[#34D399] shrink-0" />
              )}
            </button>

            {showDetails && (
              <div data-testid="insights-details-panel" className="space-y-3">
                {/* Logged-only truthfulness note */}
                <section
                  data-testid="insights-macros-card"
                  className="bg-[#0E241B] border border-[#153427] rounded-2xl p-4 space-y-2"
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-2 tabular-nums">
                    <div>
                      <p className="text-xs font-semibold text-[#9BB5A8]">
                        {windowDaysCount === 1
                          ? t('insights_logged_total_today')
                          : t('insights_avg_per_logged_day', { days: loggedDaysCount })}
                      </p>
                      <p className="text-lg font-extrabold text-[#F4F7F5] mt-0.5">
                        ~{displayCalories.toLocaleString('en-US')} kcal
                        <span className="text-xs font-medium text-[#9BB5A8] ml-1.5">
                          ({t('insights_logged_estimate_label')})
                        </span>
                      </p>
                    </div>
                  </div>
                  <p
                    data-testid="weekly-insight-denominator"
                    className="text-xs font-semibold text-[#CBE0D5] tabular-nums"
                  >
                    {weeklyInsight.denominatorText}
                  </p>
                  <p
                    data-testid="insights-logged-only-note"
                    className="text-xs text-[#9BB5A8] leading-relaxed"
                  >
                    {t('insights_logged_only_note')}
                  </p>
                </section>

                {/* Incomplete / Unknown Ingredient Disclosure */}
                {weeklyInsight.unknownIngredientMealsCount > 0 && (
                  <section
                    data-testid="incomplete-data-banner"
                    className="bg-[#18261B] border border-[#F59E0B]/45 rounded-2xl p-4 flex items-start gap-3"
                  >
                    <div className="p-2 rounded-xl bg-[#F59E0B]/15 text-[#F59E0B] shrink-0 mt-0.5">
                      <Info className="w-4 h-4" />
                    </div>
                    <div className="space-y-1 text-xs leading-relaxed">
                      <h3 className="font-bold text-amber-100">
                        {t('insights_incomplete_data_title')}
                      </h3>
                      <p className="text-amber-100/85">
                        {t('insights_incomplete_data_desc', {
                          unclassified: weeklyInsight.unknownIngredientMealsCount
                        })}
                      </p>
                    </div>
                  </section>
                )}

                {/* "Why am I seeing this?" Evidence Breakdown */}
                <section
                  data-testid="weekly-insight-why"
                  className="bg-[#0E241B] border border-[#153427] rounded-2xl p-4 space-y-2"
                >
                  <div className="flex items-center gap-1.5 text-xs font-bold text-[#34D399]">
                    <HelpCircle className="w-4 h-4 text-[#34D399] shrink-0" />
                    <span>{t('insights_why_seeing_this')}</span>
                  </div>
                  <ul className="space-y-1.5 text-xs text-[#9BB5A8] leading-relaxed list-disc pl-4">
                    {weeklyInsight.whyAmISeeingThis.map((bullet, idx) => (
                      <li key={idx}>{bullet}</li>
                    ))}
                  </ul>
                </section>
              </div>
            )}
          </div>
        )}

        {/* Bottom Clearance Spacer so Fixed Bottom Nav & Floating Camera Button never cover controls */}
        <div
          data-testid="insights-bottom-clearance"
          className="h-[calc(6rem+env(safe-area-inset-bottom,0px))] w-full shrink-0"
          aria-hidden="true"
        />
      </div>
    </div>
  );
}

export default InsightsView;
