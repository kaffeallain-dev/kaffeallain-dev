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
  Calendar,
  Lock,
  Flame,
  ArrowLeftRight,
  Scale
} from 'lucide-react';
import { format, startOfDay, subDays } from 'date-fns';
import { fr, enUS } from 'date-fns/locale';
import { ConsumptionRecord, FoodItemTemplate, UserProfile } from '../../../types';
import {
  RecommendationEngine,
  InsightTimeWindow
} from '../../../lib/RecommendationEngine';
import { commonFoods } from '../../../data/foodDatabase';
import { getCompositeMeals } from '../../../data/compositeMeals';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { useI18n } from '../../../lib/i18n';
import { computeProInsights } from '../proInsightsEngine';
import {
  getActiveMonthlyRecapWindow,
  isMonthlyRecapBannerDismissed,
  dismissMonthlyRecapBanner
} from '../../recap/monthlyRecapEngine';
import { COACHING_DISCLAIMER, COACHING_DISCLAIMER_FR } from '../../../lib/nutritionGuidelines';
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

    // If a meal has >= 5 calories but missing or all-zero macros, macro detail is missing (unknown), not 0g.
    // Very tiny 1-4 kcal items (e.g., black coffee / diet soda) do not get flagged as missing macros.
    if (!allFinite || (Number.isFinite(cals) && cals >= 5 && macroSum === 0)) {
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
  isPro?: boolean;
  onRequestUpgrade?: (featureLabel?: string) => void;
  getIdToken?: () => Promise<string | null>;
  forceMonthlyRecapPreview?: boolean;
  /** Optional deterministic timestamp for tests. */
  now?: Date | number;
}

function formatMealCategoryLabel(category: string | undefined, lang: AppLanguage): string {
  const cat = category || 'Lunch';
  if (lang !== 'fr') return cat;
  if (cat === 'Breakfast') return 'Petit-déjeuner';
  if (cat === 'Dinner') return 'Dîner';
  if (cat === 'Snacks') return 'Collations';
  return 'Déjeuner';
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
  isPro = false,
  onRequestUpgrade,
  getIdToken,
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

  const allFoodsForInsights = useMemo(
    () => [...commonFoods, ...getCompositeMeals()],
    []
  );

  useEffect(() => {
    setCompletedDatesMap(getCompletedDatesForOwner(activeOwnerId, settings?.completedLogDates));
    setEngagementState(loadEngagementState(activeOwnerId));
    setAiEnhancedCoach(null);
    setAiCoachNotice(null);
    setNextMealOffset(0);
  }, [activeOwnerId, settings?.completedLogDates]);

  useEffect(() => {
    if (!isPro && Boolean(onRequestUpgrade) && timeWindow === '30d') {
      setTimeWindow('7d');
    }
  }, [isPro, onRequestUpgrade, timeWindow]);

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
        allFoodsForInsights,
        {
          timeWindow,
          lang,
          now: referenceNowTs
        }
      ),
    [safeConsumptions, settings?.profile, allFoodsForInsights, timeWindow, lang, referenceNowTs]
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

  useEffect(() => {
    setAiEnhancedCoach(null);
    setAiCoachNotice(null);
  }, [timeWindow, lang, safeConsumptions.length]);

  const patternResult = useMemo(
    () =>
      detectEatingPatterns({
        consumptions: safeConsumptions,
        profile: settings?.profile,
        profileEvaluation,
        timeWindow,
        lang,
        completedLogDates: completedDatesMap,
        availableFoods: allFoodsForInsights,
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
      allFoodsForInsights,
      engagementState.savedFoodIds,
      engagementState.dismissedFoodIds,
      referenceNowTs
    ]
  );

  const proInsights = useMemo(
    () =>
      computeProInsights({
        windowLogs,
        allLogs: safeConsumptions,
        todayKey,
        completedLogDates: completedDatesMap,
        profile: settings?.profile,
        profileEvaluation,
        availableFoods: allFoodsForInsights,
        longestWindowRun: patternResult.longestLoggedRun
      }),
    [
      windowLogs,
      safeConsumptions,
      todayKey,
      completedDatesMap,
      settings?.profile,
      profileEvaluation,
      allFoodsForInsights,
      patternResult.longestLoggedRun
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
    if (!isPro && onRequestUpgrade) {
      onRequestUpgrade(lang === 'fr' ? 'Coach nutritionnel IA' : 'AI Nutrition Coach Narration');
      return;
    }
    if (aiCoachLoading) return;
    setAiCoachLoading(true);
    setAiCoachNotice(null);
    const res = await requestHybridNutritionCoach({
      patterns: patternResult,
      goal: settings?.profile?.primaryGoal || null,
      timeWindow,
      lang,
      getIdToken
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
      className="min-h-full bg-[#071610] insights-editorial-canvas text-[#F8FAFC] px-4 sm:px-5 pt-[calc(1rem+env(safe-area-inset-top,0px))] pb-44 select-none"
    >
      <div className="max-w-2xl mx-auto space-y-5">
        {/* TOP CHRONOLOGICAL TIMEFRAME SEGMENTED CONTROL: Today | 7 Days | 14 Days | 30 Days */}
        <header>
          <div
            data-testid="time-window-selector"
            role="group"
            aria-label={lang === 'fr' ? 'Période d’analyse' : 'Insight time window'}
            className="grid grid-cols-4 gap-1 bg-[#121619] p-1 rounded-full border border-white/[0.08]"
          >
            {segmentedTabs.map(win => {
              const active = timeWindow === win.id;
              const isLocked30d = win.id === '30d' && !isPro && Boolean(onRequestUpgrade);
              return (
                <button
                  key={win.id}
                  type="button"
                  data-testid={`window-btn-${win.id}`}
                  aria-pressed={active}
                  aria-label={
                    isLocked30d
                      ? lang === 'fr'
                        ? '30 jours (PRO — débloquer)'
                        : '30 Days (PRO — upgrade to unlock)'
                      : win.label
                  }
                  onClick={() => {
                    if (isLocked30d && onRequestUpgrade) {
                      onRequestUpgrade(lang === 'fr' ? 'Tendances sur 30 jours' : 'Extended 30-Day Patterns');
                      return;
                    }
                    setTimeWindow(win.id);
                  }}
                  className={`min-h-[38px] px-1.5 sm:px-2.5 py-1.5 rounded-full text-[11px] sm:text-xs transition-all whitespace-nowrap truncate inline-flex items-center justify-center gap-1 ${
                    active
                      ? 'bg-[#F8FAFC] text-[#0B0E11] font-extrabold shadow-xs'
                      : 'text-[#94A3B8] hover:text-[#F8FAFC] font-semibold'
                  }`}
                >
                  <span>{win.label}</span>
                  {isLocked30d && <Lock className="w-3 h-3 text-amber-400 shrink-0" aria-hidden="true" />}
                </button>
              );
            })}
          </div>
        </header>

        {/* End-of-Month Rewind Banner (Last day of month + first 5 days of new month) */}
        {monthlyRecapWindow.isUnlocked && !recapBannerDismissed && onOpenMonthlyRecap && (
          <div
            data-testid="insights-monthly-recap-banner"
            className="rounded-2xl bg-gradient-to-br from-[#1C1812] to-[#121619] border border-[#F59E0B]/40 p-4 flex items-center justify-between gap-3"
          >
            <div className="min-w-0 space-y-1">
              <p className="text-[10.5px] font-bold uppercase tracking-[0.12em] text-[#FBBF24]">
                {t('monthly_recap_pro_badge')}
              </p>
              <p className="font-display text-sm sm:text-[15px] font-extrabold text-[#F8FAFC] leading-snug">
                {t('monthly_recap_banner_title', {
                  month: lang === 'fr' ? monthlyRecapWindow.monthLabelFr : monthlyRecapWindow.monthLabelEn
                })}
              </p>
              <p className="text-xs text-[#94A3B8] leading-snug">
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
                className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#F59E0B] hover:bg-amber-400 text-[#0B0E11] font-extrabold text-xs inline-flex items-center gap-1 transition-colors whitespace-nowrap"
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
                className="text-[11px] font-semibold text-[#94A3B8] hover:text-[#F8FAFC]"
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
              className="bg-[#121619] border border-[#34D399]/40 text-[#F8FAFC] p-3.5 rounded-2xl flex items-center gap-3"
            >
              <div className="bg-[#34D399]/15 p-2 rounded-xl shrink-0">
                <CheckCircle2 className="w-5 h-5 text-[#34D399]" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-[#34D399] truncate">
                  {t('meal_logged_badge', { name: lastLoggedFood || '' })}
                </p>
                <p className="text-xs font-medium text-[#CBD5E1]">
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
            className="bg-[#121619] border border-white/[0.08] rounded-2xl p-5 sm:p-6 space-y-4"
          >
            <div className="space-y-2">
              <p className="text-[10.5px] font-bold uppercase tracking-[0.12em] text-[#8E9BA8]">
                {lang === 'fr' ? 'APERÇU' : 'OVERVIEW'}
              </p>
              <h1
                data-testid="weekly-insight-headline"
                className="font-display text-xl sm:text-2xl font-extrabold tracking-[-0.02em] text-[#F8FAFC] leading-snug"
              >
                {emptyStateHeading}
              </h1>
              <p
                data-testid="insights-missing-info"
                className="text-[13px] text-[#94A3B8] leading-relaxed"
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
              className="bg-[#121619] border border-white/[0.08] rounded-2xl p-4 sm:p-5 space-y-4"
            >
              {/* Eyebrow + Metadata Tag */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[10.5px] font-bold uppercase tracking-[0.12em] text-[#8E9BA8]">
                  {lang === 'fr' ? 'RÉSUMÉ' : 'SUMMARY'}
                </span>
                <div className="inline-flex flex-wrap items-center gap-1.5 rounded-full bg-[#0B0E11] border border-white/[0.08] px-3 py-1 text-[11px] font-semibold text-[#CBD5E1] tabular-nums">
                  <span>{headerProgressLabel}</span>
                  <span aria-hidden="true" className="text-[#64748B]">·</span>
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
                      <span aria-hidden="true" className="text-[#64748B]">·</span>
                      <span data-testid="weekly-insight-goal-badge" className="text-[#34D399]">
                        {lang === 'fr' ? 'Objectif :' : 'Goal:'} {weeklyInsight.translatedGoal}
                      </span>
                    </>
                  )}
                </div>
              </div>

              {/* Primary Cumulative Headline + Logged Pace Subtitle (Zero Target/Budget) */}
              <div className="space-y-1.5">
                <h1
                  data-testid="insights-cumulative-headline"
                  className="font-display text-[24px] sm:text-[28px] font-black tracking-[-0.025em] text-[#F8FAFC] leading-[1.15] tabular-nums"
                >
                  {heroCumulativeHeadline}
                </h1>

                <p
                  data-testid="insights-logged-estimate-line"
                  className="text-[13px] font-medium text-[#94A3B8] tabular-nums"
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
                <div className="bg-[#0B0E11] border border-white/[0.06] rounded-xl p-2.5 sm:p-3 flex flex-col justify-between min-w-0">
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-display text-[17px] sm:text-[20px] font-extrabold tracking-tight text-[#F8FAFC] truncate">
                      {loggedDaysCount} / {windowDaysCount}
                    </span>
                    <span
                      className="w-4 h-4 rounded-full bg-[#34D399] text-[#071610] inline-flex items-center justify-center shrink-0"
                      aria-hidden="true"
                    >
                      <Check className="w-2.5 h-2.5 stroke-[3.2]" />
                    </span>
                  </div>
                  <span className="text-[9.5px] sm:text-[10px] font-semibold uppercase tracking-[0.03em] text-[#8E9BA8] mt-1.5 leading-tight">
                    {lang === 'fr' ? 'Jours suivis' : 'Days Logged'}
                  </span>
                </div>

                <div className="bg-[#0B0E11] border border-white/[0.06] rounded-xl p-2.5 sm:p-3 flex flex-col justify-between min-w-0">
                  <span className="font-display text-[17px] sm:text-[20px] font-extrabold tracking-tight text-[#F8FAFC] whitespace-nowrap">
                    {avgLoggedDayCalories !== null
                      ? `${displayCalories.toLocaleString('en-US')}`
                      : '—'}
                    {avgLoggedDayCalories !== null && (
                      <span className="text-[10px] sm:text-[11px] font-semibold text-[#8E9BA8] ml-0.5">
                        kcal
                      </span>
                    )}
                  </span>
                  <span className="text-[9.5px] sm:text-[10px] font-semibold uppercase tracking-[0.03em] text-[#8E9BA8] mt-1.5 leading-tight">
                    {windowDaysCount === 1
                      ? lang === 'fr'
                        ? 'Enregistré'
                        : 'Logged Today'
                      : lang === 'fr'
                      ? 'Moy. / j. suivi'
                      : 'Avg / Logged Day'}
                  </span>
                </div>

                <div className="bg-[#0B0E11] border border-white/[0.06] rounded-xl p-2.5 sm:p-3 flex flex-col justify-between min-w-0">
                  <span className="font-display text-[17px] sm:text-[20px] font-extrabold tracking-tight text-[#F8FAFC] whitespace-nowrap">
                    {totalWindowCalories.toLocaleString('en-US')}
                    <span className="text-[10px] sm:text-[11px] font-semibold text-[#8E9BA8] ml-0.5">
                      kcal
                    </span>
                  </span>
                  <span className="text-[9.5px] sm:text-[10px] font-semibold uppercase tracking-[0.03em] text-[#8E9BA8] mt-1.5 leading-tight">
                    {lang === 'fr' ? 'Total suivi' : 'Total Logged'}
                  </span>
                </div>
              </div>

              {/* One Concise Grounded Observation (or Unknown-Ingredient Notice) */}
              {weeklyInsight.matchedMealsCount === 0 ? (
                <div
                  data-testid="insights-no-recommendation-card"
                  className="bg-[#0B0E11] border border-white/[0.06] border-l-2 border-l-[#64748B] rounded-xl p-3.5 space-y-2"
                >
                  <p
                    data-testid="weekly-insight-summary"
                    className="text-[13px] text-[#CBD5E1] leading-relaxed"
                  >
                    {conciseObservation}
                  </p>
                </div>
              ) : (
                <p
                  data-testid="weekly-insight-summary"
                  className="bg-[#0B0E11] border border-white/[0.06] border-l-2 border-l-[#34D399] rounded-xl px-3.5 py-3 text-[13px] text-[#E2E8F0] leading-relaxed"
                >
                  {conciseObservation}
                </p>
              )}

              {/* Plain Meal Count Summary (zero technical jargon in primary view) */}
              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 pt-0.5 text-[11px] text-[#8E9BA8] tabular-nums">
                <span data-testid="weekly-insight-headline" className="font-semibold text-[#CBD5E1]">
                  {plainHeadline}
                </span>
                <span className="text-[#8E9BA8]">
                  {weeklyInsight.windowLabel} · {loggedDaysCount}/{windowDaysCount}{' '}
                  {lang === 'fr' ? 'j' : 'd'}
                </span>
              </div>

              {/* Reversible "Finished logging for today" control + Personal Daily Reference ONLY when explicitly finished */}
              {todayLogs.length > 0 && (
                <div className="pt-3 border-t border-white/[0.08] space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      data-testid="insights-finish-day-toggle"
                      aria-pressed={isTodayFinished}
                      onClick={handleToggleFinishToday}
                      className={`min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 border transition-colors ${
                        isTodayFinished
                          ? 'bg-[#34D399]/15 border-[#34D399]/60 text-[#34D399]'
                          : 'bg-[#0B0E11] border-white/[0.12] text-[#E2E8F0] hover:border-[#34D399]/50'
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
                      className="bg-[#0B0E11] border border-white/[0.08] rounded-xl p-3 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs tabular-nums">
                        <span className="font-bold text-[#F8FAFC]">
                          {lang === 'fr' ? 'Bilan de journée terminée' : 'Finished day check-in'}
                        </span>
                        <span className="font-extrabold text-[#34D399]">
                          ~{completedTodayComparison.loggedCalories.toLocaleString('en-US')} / ~
                          {completedTodayComparison.referenceCalories.toLocaleString('en-US')} kcal
                        </span>
                      </div>
                      <div className="w-full h-2 rounded-full bg-white/[0.08] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[#34D399] transition-all duration-300"
                          style={{
                            width: `${Math.min(100, completedTodayComparison.progressPercent ?? 0)}%`
                          }}
                        />
                      </div>
                      {completedTodayComparison.plainSummary && (
                        <p className="text-[11px] text-[#94A3B8] leading-snug">
                          {completedTodayComparison.plainSummary}
                        </p>
                      )}
                    </div>
                  )}

                  {isTodayFinished && !completedTodayComparison.isComparable && (
                    <p
                      data-testid="insights-finished-no-personal-ref"
                      className="text-[11px] text-[#94A3B8] leading-snug"
                    >
                      {profileEvaluation.explanation}
                    </p>
                  )}
                </div>
              )}
            </motion.section>

            {/* SECTION 2: YOUR DAILY COACH (Distinct Cool Indigo-Slate Guidance Card) */}
            <section
              data-testid="insights-daily-coach-card"
              className="bg-[#131722] border border-[#818CF8]/25 rounded-2xl p-4 sm:p-5 space-y-3.5"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-8 h-8 rounded-xl bg-[#818CF8]/15 border border-[#818CF8]/25 flex items-center justify-center shrink-0">
                    <Sparkles className="w-4 h-4 text-[#A5B4FC]" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[10.5px] font-bold uppercase tracking-[0.12em] text-[#A5B4FC] leading-none">
                      {lang === 'fr' ? 'COACH DU JOUR' : 'DAILY COACH'}
                    </p>
                    <h2 className="font-display text-[17px] font-extrabold text-[#F8FAFC] leading-tight mt-0.5 truncate">
                      {lang === 'fr' ? 'Votre Coach du Jour' : 'Your Daily Coach'}
                    </h2>
                  </div>
                </div>
                <button
                  type="button"
                  data-testid="coach-ai-enhance-btn"
                  disabled={aiCoachLoading}
                  onClick={handleRequestAiCoach}
                  className="min-h-[34px] px-2.5 py-1 rounded-xl bg-[#0D1018] border border-[#818CF8]/30 hover:border-[#A5B4FC]/60 text-[11px] font-bold text-[#C7D2FE] inline-flex items-center gap-1 transition-colors disabled:opacity-50 shrink-0"
                >
                  {!isPro && onRequestUpgrade ? (
                    <Lock className="w-3 h-3 text-amber-400 shrink-0" />
                  ) : (
                    <RefreshCw className={`w-3 h-3 ${aiCoachLoading ? 'animate-spin' : ''}`} />
                  )}
                  <span>
                    {aiCoachLoading
                      ? lang === 'fr'
                        ? 'Actualisation…'
                        : 'Refreshing…'
                      : !isPro && onRequestUpgrade
                        ? lang === 'fr'
                          ? 'Coach IA · PRO'
                          : 'AI Coach · PRO'
                        : lang === 'fr'
                          ? 'Reformuler'
                          : 'Fresh phrasing'}
                  </span>
                </button>
              </div>

              <div className="space-y-3">
                <div className="bg-[#0D1018] border border-white/[0.06] rounded-xl px-3.5 py-3 space-y-2.5">
                  <div>
                    <p className="text-[10.5px] font-bold uppercase tracking-[0.1em] text-[#34D399] inline-flex items-center gap-1.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#34D399]" aria-hidden="true" />
                      <span>{lang === 'fr' ? 'Ce que j’ai remarqué' : 'What I noticed'}</span>
                    </p>
                    <p className="text-[13.5px] font-semibold text-[#F8FAFC] leading-relaxed mt-1">
                      {activeCoach.whatINoticed}
                    </p>
                  </div>
                  <div className="pt-2 border-t border-white/[0.06]">
                    <p className="text-[10.5px] font-bold uppercase tracking-[0.1em] text-[#A5B4FC] inline-flex items-center gap-1.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#818CF8]" aria-hidden="true" />
                      <span>{lang === 'fr' ? 'Pourquoi c’est utile' : 'Why it matters'}</span>
                    </p>
                    <p className="text-[12.5px] text-[#CBD5E1] leading-relaxed mt-1">
                      {activeCoach.whyItMatters}
                    </p>
                  </div>
                </div>

                <div className="bg-[#F59E0B]/[0.09] border border-[#F59E0B]/25 rounded-xl px-3.5 py-2.5">
                  <p className="text-[10.5px] font-bold uppercase tracking-[0.1em] text-[#FBBF24]">
                    {lang === 'fr' ? 'Une idée à essayer' : 'One thing you can try'}
                  </p>
                  <p className="text-[13px] text-[#FEF3C7] font-semibold leading-relaxed mt-1">
                    {activeCoach.oneThingToTry}
                  </p>
                </div>
              </div>

              <p className="text-[11px] text-[#8E9BA8] leading-snug">
                {lang === 'fr'
                  ? 'Optionnel : Google Gemini AI reformule ce résumé avec vos totaux et plats fréquents uniquement (sans nom ni e-mail).'
                  : 'Optional: Google Gemini AI rephrases this summary using only counts and frequent dish names (no name or email).'}
              </p>

              {aiCoachNotice && (
                <p data-testid="coach-ai-fallback-notice" role="status" aria-live="polite" className="text-[11px] text-[#CBD5E1]">
                  {aiCoachNotice}
                </p>
              )}

              <div className="flex items-center justify-between gap-2 pt-0.5">
                <span className="text-[11px] text-[#94A3B8]">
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
                        : 'bg-[#0D1018] text-[#CBD5E1] border-white/[0.1] hover:border-[#34D399]/50'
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
                        : 'bg-[#0D1018] text-[#94A3B8] border-white/[0.1] hover:border-amber-400/40'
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
                className="bg-[#121619] border border-white/[0.08] rounded-2xl p-4 sm:p-5 space-y-3.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="space-y-0.5">
                    <p className="text-[10.5px] font-bold uppercase tracking-[0.12em] text-[#8E9BA8]">
                      {lang === 'fr' ? 'JOURNAL' : 'LOG'}
                    </p>
                    <h2 className="font-display text-[17px] font-extrabold text-[#F8FAFC]">
                      {lang === 'fr' ? 'Repas enregistrés aujourd’hui' : 'Today’s Logged Meals'}
                    </h2>
                    <p className="text-xs text-[#94A3B8] tabular-nums">
                      {windowDaySlots[0]?.fullLabel}
                    </p>
                  </div>
                  <span className="px-2.5 py-1 rounded-full bg-[#0B0E11] border border-white/[0.08] text-xs font-bold text-[#F8FAFC] tabular-nums shrink-0">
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
                    className="w-full min-h-[44px] rounded-xl bg-[#0B0E11] border border-[#34D399]/40 px-3.5 py-2.5 flex items-center justify-between gap-3 text-left transition-colors"
                  >
                    <span className="text-xs font-bold text-[#F8FAFC]">{windowDaySlots[0].fullLabel}</span>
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
                      className="bg-[#0B0E11] border border-white/[0.06] rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-[#F8FAFC] truncate">{meal.name}</p>
                        <p className="text-[11px] text-[#8E9BA8]">{formatMealCategoryLabel(meal.mealCategory, lang)}</p>
                      </div>
                      <span className="text-xs font-extrabold text-[#F8FAFC] tabular-nums shrink-0">
                        ~{Math.round(meal.calories)}{' '}
                        <span className="text-[10.5px] font-semibold text-[#8E9BA8]">kcal</span>
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            ) : (
              <section
                data-testid="insights-7day-timeline"
                className="bg-[#121619] border border-white/[0.08] rounded-2xl p-4 sm:p-5 space-y-3.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="space-y-0.5">
                    <p className="text-[10.5px] font-bold uppercase tracking-[0.12em] text-[#8E9BA8]">
                      {lang === 'fr' ? 'RYTHME' : 'RHYTHM'}
                    </p>
                    <h2 className="font-display text-[17px] font-extrabold text-[#F8FAFC]">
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
                    <p className="text-xs text-[#94A3B8]">
                      {lang === 'fr'
                        ? 'Touchez un jour pour voir ses repas enregistrés'
                        : 'Tap any day bar to inspect its logged entries'}
                    </p>
                  </div>
                  <span className="px-2.5 py-1 rounded-full bg-[#0B0E11] border border-white/[0.08] text-[11px] font-extrabold text-[#34D399] tabular-nums shrink-0">
                    {loggedDaysCount}/{windowDaysCount}
                  </span>
                </div>

                {/* Two-Week Split derived from the exact same 14 windowDaySlots */}
                {twoWeekSplit && (
                  <div
                    data-testid="insights-14d-trend-card"
                    className="bg-[#0B0E11] border border-white/[0.06] rounded-xl p-3 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs font-bold">
                      <span className="inline-flex items-center gap-1.5 text-[#34D399]">
                        <TrendingUp className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>{lang === 'fr' ? 'Rythme sur 2 semaines' : 'Two-week logging rhythm'}</span>
                      </span>
                      <span data-testid="insights-habit-status" className="text-[#F8FAFC] tabular-nums">
                        {lang === 'fr'
                          ? `S1 ${twoWeekSplit.week1LoggedCount}/7 · S2 ${twoWeekSplit.week2LoggedCount}/7`
                          : `W1 ${twoWeekSplit.week1LoggedCount}/7 · W2 ${twoWeekSplit.week2LoggedCount}/7`}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#94A3B8] leading-snug">{twoWeekSplit.habitShiftNote}</p>
                  </div>
                )}

                {/* Tappable Bar Chart: Exact 7 slots for 7d, 14 slots for 14d, 30 slots for 30d (ZERO budget line) */}
                <div
                  data-testid="insights-activity-chart"
                  className={`relative pt-3 ${timeWindow === '14d' || timeWindow === '30d' ? 'overflow-x-auto pb-1' : ''}`}
                >
                  <div
                    className={
                      timeWindow === '30d'
                        ? 'min-w-[660px]'
                        : timeWindow === '14d'
                        ? 'min-w-[420px]'
                        : 'w-full'
                    }
                  >
                    <div className="relative h-[132px] w-full flex items-end">
                      <div
                        className={
                          timeWindow === '30d'
                            ? 'relative z-20 grid grid-cols-[repeat(30,minmax(0,1fr))] gap-[3px] w-full h-full items-end'
                            : timeWindow === '14d'
                            ? 'relative z-20 grid grid-cols-[repeat(14,minmax(0,1fr))] gap-1 w-full h-full items-end'
                            : 'relative z-20 grid grid-cols-7 gap-1.5 sm:gap-2 w-full h-full items-end'
                        }
                      >
                        {windowDaySlots.map(day => {
                          const isSelected = selectedDaySlot?.dateKey === day.dateKey;
                          const barHeightPct =
                            day.isLoggedDay && day.calories !== null
                              ? Math.min(82, Math.max(22, Math.round((day.calories / chartScaleMax) * 82)))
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
                                isSelected ? 'opacity-100' : 'opacity-90 hover:opacity-100'
                              }`}
                            >
                              {day.isLoggedDay && day.calories !== null ? (
                                <>
                                  {timeWindow === '7d' && (
                                    <span className="text-[10px] font-bold text-[#F8FAFC] tabular-nums whitespace-nowrap mb-1 leading-none">
                                      {day.calories.toLocaleString('en-US')}
                                    </span>
                                  )}
                                  <div
                                    className={`w-full rounded-t-md transition-all flex items-center justify-center ${
                                      isSelected
                                        ? 'bg-[#34D399] ring-2 ring-[#F8FAFC]/85'
                                        : 'bg-[#34D399]/80'
                                    }`}
                                    style={{ height: `${barHeightPct}%`, minHeight: '22px' }}
                                  >
                                    {timeWindow === '7d' && (
                                      <span
                                        className="w-3.5 h-3.5 rounded-full bg-[#0B0E11] text-[#34D399] inline-flex items-center justify-center shrink-0"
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
                                      ? 'border-[#34D399] bg-[#182220]'
                                      : 'border-slate-600/55 bg-[#0B0E11]'
                                  }`}
                                >
                                  {timeWindow !== '30d' && (
                                    <span className="text-[8px] font-medium text-[#64748B] truncate">—</span>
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
                          ? 'border-t border-white/[0.1] pt-1.5 flex items-center justify-between text-[10px] text-[#94A3B8] tabular-nums'
                          : timeWindow === '14d'
                          ? 'border-t border-white/[0.1] pt-1.5 grid grid-cols-[repeat(14,minmax(0,1fr))] gap-1'
                          : 'border-t border-white/[0.1] pt-1.5 grid grid-cols-7 gap-1.5 sm:gap-2'
                      }
                    >
                      {timeWindow === '30d' ? (
                        <>
                          <span>{windowDaySlots[0]?.fullLabel}</span>
                          <span>{windowDaySlots[14]?.fullLabel}</span>
                          <span className="font-bold text-[#F8FAFC]">{windowDaySlots[29]?.fullLabel}</span>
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
                                  ? 'text-[#F8FAFC] font-bold'
                                  : 'text-[#8E9BA8]'
                              }`}
                            >
                              {timeWindow === '14d' ? day.compactNumber : day.shortLabel}
                            </span>
                          );
                        })
                      )}
                    </div>
                  </div>
                </div>

                {/* Selected Day Detail Panel */}
                {selectedDaySlot && (
                  <div
                    data-testid="insights-selected-day-detail"
                    data-date-key={selectedDaySlot.dateKey}
                    className="bg-[#0B0E11] border border-white/[0.08] rounded-xl p-3 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs tabular-nums">
                      <span className="font-bold text-[#F8FAFC]">{selectedDaySlot.fullLabel}</span>
                      {selectedDaySlot.isLoggedDay && selectedDaySlot.calories !== null ? (
                        <span className="font-extrabold text-[#34D399]">
                          ~{selectedDaySlot.calories.toLocaleString('en-US')} kcal · {selectedDaySlot.mealCount}{' '}
                          {selectedDaySlot.mealCount === 1 ? t('unit_meal') : t('unit_meals')}
                        </span>
                      ) : (
                        <span className="font-semibold text-[#94A3B8]">
                          {lang === 'fr' ? 'Aucune entrée enregistrée' : 'No entries logged'}
                        </span>
                      )}
                    </div>

                    {selectedDaySlot.isLoggedDay ? (
                      <ul className="space-y-1">
                        {selectedDaySlot.meals.slice(0, 4).map(meal => (
                          <li
                            key={meal.id}
                            className="flex items-center justify-between gap-2 text-xs text-[#CBD5E1]"
                          >
                            <span className="truncate">{meal.name}</span>
                            <span className="text-[#94A3B8] font-medium tabular-nums shrink-0">
                              ~{Math.round(meal.calories)} kcal
                            </span>
                          </li>
                        ))}
                        {selectedDaySlot.meals.length > 4 && (
                          <li className="text-[11px] font-medium text-[#8E9BA8] pt-0.5 tabular-nums">
                            {lang === 'fr'
                              ? `+${selectedDaySlot.meals.length - 4} autre(s)`
                              : `+${selectedDaySlot.meals.length - 4} more`}
                          </li>
                        )}
                      </ul>
                    ) : (
                      <p className="text-[11px] text-[#94A3B8] leading-snug">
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
                  className="text-[11px] text-[#8E9BA8] leading-snug tabular-nums"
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
              className="bg-[#121619] border border-white/[0.08] rounded-2xl p-4 sm:p-5 space-y-3.5"
            >
              <div className="space-y-0.5">
                <p className="text-[10.5px] font-bold uppercase tracking-[0.12em] text-[#8E9BA8]">
                  {lang === 'fr' ? 'MACRONUTRIMENTS' : 'MACRO MIX'}
                </p>
                <h2 className="font-display text-[17px] font-extrabold text-[#F8FAFC]">
                  {lang === 'fr' ? 'Répartition Énergétique des Macros' : 'Macro Energy Share'}
                </h2>
                <p data-testid="insights-macro-scope" className="text-xs text-[#94A3B8]">
                  {lang === 'fr'
                    ? 'Part énergétique de vos repas enregistrés'
                    : 'Energy share from your logged meals'}
                </p>
              </div>

              {macroBreakdown.hasMacroData ? (
                <>
                  <div
                    data-testid="insights-macro-segmented-bar"
                    className="w-full h-3 rounded-full overflow-hidden flex bg-[#0B0E11] gap-0.5 p-0.5"
                    role="img"
                    aria-label={`${t('carbs')} ${macroBreakdown.carbsPct}%, ${t('protein')} ${macroBreakdown.proteinPct}%, ${t('fat')} ${macroBreakdown.fatPct}%`}
                  >
                    {macroBreakdown.carbsPct > 0 && (
                      <div className="h-full rounded-l-full bg-[#34D399]" style={{ width: `${macroBreakdown.carbsPct}%` }} />
                    )}
                    {macroBreakdown.proteinPct > 0 && (
                      <div className="h-full bg-[#F59E0B]" style={{ width: `${macroBreakdown.proteinPct}%` }} />
                    )}
                    {macroBreakdown.fatPct > 0 && (
                      <div className="h-full rounded-r-full bg-[#38BDF8]" style={{ width: `${macroBreakdown.fatPct}%` }} />
                    )}
                  </div>

                  <div className="grid grid-cols-3 gap-2 sm:gap-2.5 tabular-nums">
                    <div
                      data-testid="insights-macro-carbs"
                      className="bg-[#0B0E11] border border-white/[0.06] border-t-2 border-t-[#34D399] rounded-xl p-2.5 sm:p-3 space-y-1.5 min-w-0"
                    >
                      <div className="flex flex-col items-start gap-1 min-w-0">
                        <span className="text-[10.5px] font-semibold text-[#94A3B8] truncate w-full">
                          {t('carbs')}
                        </span>
                        <span className="px-1.5 py-0.5 rounded bg-[#34D399]/15 text-[10px] font-extrabold text-[#6EE7B7]">
                          {macroBreakdown.carbsPct}%
                        </span>
                      </div>
                      <p className="font-display text-lg sm:text-xl font-black text-[#F8FAFC] leading-none">
                        ~{macroBreakdown.avgCarbsGrams}g
                      </p>
                      <p className="text-[10px] text-[#8E9BA8] leading-snug">
                        {lang === 'fr' ? 'moy. / repas' : 'avg / meal'}
                      </p>
                    </div>

                    <div
                      data-testid="insights-macro-protein"
                      className="bg-[#0B0E11] border border-white/[0.06] border-t-2 border-t-[#F59E0B] rounded-xl p-2.5 sm:p-3 space-y-1.5 min-w-0"
                    >
                      <div className="flex flex-col items-start gap-1 min-w-0">
                        <span className="text-[10.5px] font-semibold text-[#94A3B8] truncate w-full">
                          {t('protein')}
                        </span>
                        <span className="px-1.5 py-0.5 rounded bg-[#F59E0B]/15 text-[10px] font-extrabold text-[#FCD34D]">
                          {macroBreakdown.proteinPct}%
                        </span>
                      </div>
                      <p className="font-display text-lg sm:text-xl font-black text-[#F8FAFC] leading-none">
                        ~{macroBreakdown.avgProteinGrams}g
                      </p>
                      <p className="text-[10px] text-[#8E9BA8] leading-snug">
                        {lang === 'fr' ? 'moy. / repas' : 'avg / meal'}
                      </p>
                    </div>

                    <div
                      data-testid="insights-macro-fat"
                      className="bg-[#0B0E11] border border-white/[0.06] border-t-2 border-t-[#38BDF8] rounded-xl p-2.5 sm:p-3 space-y-1.5 min-w-0"
                    >
                      <div className="flex flex-col items-start gap-1 min-w-0">
                        <span className="text-[10.5px] font-semibold text-[#94A3B8] truncate w-full">
                          {t('fat')}
                        </span>
                        <span className="px-1.5 py-0.5 rounded bg-[#38BDF8]/15 text-[10px] font-extrabold text-[#7DD3FC]">
                          {macroBreakdown.fatPct}%
                        </span>
                      </div>
                      <p className="font-display text-lg sm:text-xl font-black text-[#F8FAFC] leading-none">
                        ~{macroBreakdown.avgFatGrams}g
                      </p>
                      <p className="text-[10px] text-[#8E9BA8] leading-snug">
                        {lang === 'fr' ? 'moy. / repas' : 'avg / meal'}
                      </p>
                    </div>
                  </div>
                </>
              ) : (
                <p
                  data-testid="insights-missing-macros-only"
                  className="bg-[#0B0E11] border border-white/[0.06] rounded-xl px-3.5 py-2.5 text-xs text-[#94A3B8] leading-relaxed"
                >
                  {lang === 'fr'
                    ? 'Les détails de macronutriments manquent pour ces repas enregistrés — les valeurs manquantes restent inconnues et ne sont pas comptées comme 0 g.'
                    : 'Macro details are missing for these logged entries—missing nutrients stay unknown and are not counted as 0g.'}
                </p>
              )}

              {macroBreakdown.hasMacroData && macroBreakdown.missingMacroMealsCount > 0 && (
                <p
                  data-testid="insights-missing-macros-note"
                  className="text-[11px] text-[#8E9BA8] leading-snug"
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
                className="bg-[#121619] border border-white/[0.08] rounded-2xl p-4 sm:p-5 space-y-3.5"
              >
                <div className="space-y-0.5">
                  <p className="text-[10.5px] font-bold uppercase tracking-[0.12em] text-[#8E9BA8]">
                    {lang === 'fr' ? 'CONTRIBUTEURS' : 'TOP SOURCES'}
                  </p>
                  <h2 className="font-display text-[17px] font-extrabold text-[#F8FAFC]">
                    {lang === 'fr' ? 'Principales Sources de Calories' : 'Top Calorie Drivers'}
                  </h2>
                  <p className="text-xs text-[#94A3B8]">
                    {lang === 'fr'
                      ? 'Part des calories enregistrées sur cette période'
                      : 'Share of logged calories in this window'}
                  </p>
                </div>

                <ul className="space-y-3">
                  {topCalorieDrivers.map((dish, idx) => (
                    <li
                      key={dish.name}
                      className="bg-[#0B0E11] border border-white/[0.06] rounded-xl p-3 space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2.5">
                        <div className="flex items-start gap-2.5 min-w-0">
                          <span
                            className={`w-6 h-6 rounded-lg text-[11px] font-black tabular-nums flex items-center justify-center shrink-0 mt-0.5 ${
                              idx === 0
                                ? 'bg-[#F59E0B]/15 border border-[#F59E0B]/35 text-[#FBBF24]'
                                : 'bg-white/[0.06] border border-white/[0.08] text-[#CBD5E1]'
                            }`}
                            aria-hidden="true"
                          >
                            {idx + 1}
                          </span>
                          <div className="min-w-0">
                            <p className="text-[13.5px] font-bold text-[#F8FAFC] leading-snug truncate">
                              {dish.name}
                            </p>
                            <p className="text-[11px] font-medium text-[#8E9BA8] tabular-nums">
                              {dish.count}× · {dish.roundedCalories.toLocaleString('en-US')} kcal
                            </p>
                          </div>
                        </div>
                        <span
                          className={`font-display text-sm font-black tabular-nums whitespace-nowrap shrink-0 ${
                            idx === 0 ? 'text-[#FBBF24]' : 'text-[#F8FAFC]'
                          }`}
                        >
                          {dish.sharePct.toFixed(1)}%
                          <span className="sr-only"> {lang === 'fr' ? 'du total' : 'of total'}</span>
                        </span>
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-white/[0.08] overflow-hidden">
                        <div
                          className={`h-full rounded-full ${idx === 0 ? 'bg-[#F59E0B]' : 'bg-[#34D399]'}`}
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
                className="bg-[#171513] border border-[#F59E0B]/25 rounded-2xl p-4 sm:p-5 space-y-3"
              >
                {localMealIdea.kind === 'swap' ? (
                  <div data-testid="insights-smart-swap-card" className="space-y-3">
                    <div className="flex items-center gap-2.5">
                      <span className="w-8 h-8 rounded-xl bg-[#F59E0B]/15 border border-[#F59E0B]/25 flex items-center justify-center shrink-0">
                        <Lightbulb className="w-4 h-4 text-[#FBBF24]" aria-hidden="true" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-[10.5px] font-bold uppercase tracking-[0.12em] text-[#FBBF24] leading-none">
                          {lang === 'fr' ? 'ALTERNATIVE LOCALE' : 'SMART SWAP'}
                        </p>
                        <h2 className="font-display text-[17px] font-extrabold text-[#F8FAFC] leading-tight mt-0.5">
                          {localMealIdea.title}
                        </h2>
                      </div>
                    </div>

                    <div className="space-y-3">
                      <div className="grid grid-cols-[1fr_auto_1fr] items-stretch gap-2">
                        <div className="min-w-0 rounded-xl bg-[#0E0D0C] border border-white/[0.06] p-3 space-y-1 flex flex-col justify-between">
                          <span className="text-[10px] font-bold uppercase tracking-[0.08em] text-[#8E9BA8]">
                            {lang === 'fr' ? 'Actuel' : 'Instead of'}
                          </span>
                          <p className="text-[12.5px] font-bold text-[#CBD5E1] leading-snug">
                            {localMealIdea.beforeLabel}
                          </p>
                          <p className="text-xs font-semibold text-[#8E9BA8] tabular-nums">
                            ~{localMealIdea.beforeKcal} kcal
                          </p>
                        </div>

                        <div className="flex items-center justify-center">
                          <ArrowRight className="w-4 h-4 text-[#FBBF24] shrink-0" aria-hidden="true" />
                        </div>

                        <div className="min-w-0 rounded-xl bg-[#1F1B16] border border-[#34D399]/35 p-3 space-y-1 flex flex-col justify-between">
                          <span className="text-[10px] font-bold uppercase tracking-[0.08em] text-[#34D399]">
                            {lang === 'fr' ? 'Option' : 'Try'}
                          </span>
                          <p className="text-[12.5px] font-bold text-[#F8FAFC] leading-snug">
                            {localMealIdea.afterLabel}
                          </p>
                          <p className="text-xs font-bold text-[#34D399] tabular-nums">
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
                        className="text-xs text-[#CBD5E1] leading-relaxed"
                      >
                        {localMealIdea.bottomTip}
                      </p>
                    </div>
                  </div>
                ) : (
                  <div data-testid="insights-digestion-recovery-card" className="space-y-3">
                    <div className="space-y-1.5">
                      <p className="text-[10.5px] font-bold uppercase tracking-[0.12em] text-[#FBBF24] flex items-center gap-1.5">
                        <Droplets className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>{localMealIdea.title}</span>
                      </p>
                      <p className="text-[13px] text-[#F1F5F9] font-medium leading-relaxed">
                        {localMealIdea.intro}
                      </p>
                    </div>
                    <ul className="space-y-2">
                      {localMealIdea.tips.map((tip, idx) => (
                        <li
                          key={idx}
                          className="bg-[#0E0D0C] border border-white/[0.07] rounded-xl px-3.5 py-2.5 text-xs text-[#CBD5E1] leading-relaxed flex items-start gap-2.5"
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
                className="bg-[#121619] border border-white/[0.08] rounded-2xl p-4 sm:p-5 space-y-3.5"
              >
                <div className="space-y-0.5">
                  <p className="text-[10.5px] font-bold uppercase tracking-[0.12em] text-[#8E9BA8]">
                    {lang === 'fr' ? 'TENDANCES' : 'PATTERNS'}
                  </p>
                  <h2 className="font-display text-[17px] font-extrabold text-[#F8FAFC]">
                    {lang === 'fr' ? 'Vos Habitudes Alimentaires' : 'Your Food Patterns'}
                  </h2>
                  <p className="text-xs text-[#94A3B8]">
                    {lang === 'fr'
                      ? 'Repérées à partir de vos plats confirmés sur cette période'
                      : 'Spotted from your confirmed meals in this window'}
                  </p>
                </div>
                <div className="grid grid-cols-1 gap-2.5">
                  {patternResult.patterns.slice(0, 4).map(pattern => (
                    <div
                      key={pattern.id}
                      data-testid={`pattern-card-${pattern.category}`}
                      className={`bg-[#0B0E11] border border-white/[0.06] border-l-2 rounded-xl px-3.5 py-3 space-y-2 ${
                        pattern.tone === 'amber'
                          ? 'border-l-[#F59E0B]'
                          : pattern.tone === 'sky'
                            ? 'border-l-[#38BDF8]'
                            : 'border-l-[#34D399]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-[13px] font-bold text-[#F8FAFC] leading-snug">{pattern.title}</span>
                        <span
                          className={`text-xs font-extrabold shrink-0 tabular-nums whitespace-nowrap ${
                            pattern.tone === 'amber'
                              ? 'text-[#FBBF24]'
                              : pattern.tone === 'sky'
                                ? 'text-[#7DD3FC]'
                                : 'text-[#34D399]'
                          }`}
                        >
                          {pattern.shortMetric}
                        </span>
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-white/[0.08] overflow-hidden">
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
                      <p className="text-[11px] text-[#94A3B8] leading-snug">{pattern.detail}</p>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* SECTION 4: ★ YOUR NEXT MEAL SPOTLIGHT ★ (Distinct Warm-Bronze Card, Own Insight Callout & Inviting Tactile Animation) */}
            {activeNextMeal && (
              <section
                data-testid="insights-next-meal-card"
                className="insights-next-meal-spotlight border border-[#F59E0B]/40 rounded-2xl p-4 sm:p-5 space-y-3.5 shadow-[0_14px_38px_-14px_rgba(245,158,11,0.22)] relative overflow-hidden"
              >
                <div className="flex items-start justify-between gap-2.5">
                  <div className="space-y-1 min-w-0">
                    <div className="inline-flex items-center gap-1.5">
                      <span
                        className="w-2 h-2 rounded-full bg-[#FBBF24] insights-live-dot shrink-0"
                        aria-hidden="true"
                      />
                      <span className="text-[10.5px] font-extrabold uppercase tracking-[0.14em] text-[#FCD34D]">
                        {lang === 'fr' ? 'IDÉE REPAS DU MOMENT' : 'NEXT MEAL PICK'}
                      </span>
                    </div>
                    <h2 className="font-display text-[18px] sm:text-[19px] font-extrabold text-[#FFFBEB] leading-tight">
                      {lang === 'fr' ? 'Votre Prochain Repas' : 'Your Next Meal'}
                    </h2>
                    <p className="text-xs text-[#D6C7B2]">
                      {lang === 'fr'
                        ? 'Suggestion du catalogue local MboaFit'
                        : 'Suggestion from the local MboaFit catalogue'}
                    </p>
                  </div>
                  <button
                    type="button"
                    data-testid="next-meal-save-btn"
                    aria-pressed={isNextMealSaved}
                    onClick={handleToggleSaveNextMeal}
                    className={`min-h-[36px] px-2.5 py-1 rounded-xl border text-[11px] font-bold inline-flex items-center gap-1 transition-colors shrink-0 ${
                      isNextMealSaved
                        ? 'bg-[#F59E0B]/20 border-[#FBBF24] text-[#FDE68A]'
                        : 'bg-[#120E0B]/70 border-[#F59E0B]/30 text-[#E7D8C3] hover:border-[#FBBF24]/70'
                    }`}
                  >
                    <Bookmark className={`w-3.5 h-3.5 ${isNextMealSaved ? 'fill-[#FDE68A]' : ''}`} />
                    <span>
                      {isNextMealSaved
                        ? lang === 'fr'
                          ? 'Enregistré'
                          : 'Saved'
                        : lang === 'fr'
                          ? 'Garder'
                          : 'Save'}
                    </span>
                  </button>
                </div>

                <AnimatePresence mode="wait">
                  <motion.div
                    key={activeNextMeal.food.id}
                    initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
                    transition={prefersReducedMotion ? { duration: 0 } : { duration: 0.22, ease: 'easeOut' }}
                    className="bg-[#120E0B]/75 border border-[#F59E0B]/20 rounded-xl p-4 space-y-3"
                  >
                    {/* Dish Name + Prominent Calorie Badge */}
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 space-y-0.5">
                        <h3
                          data-testid="next-meal-food-name"
                          className="font-display text-[20px] sm:text-[22px] font-black tracking-[-0.02em] text-[#FFFBEB] leading-tight"
                        >
                          {activeNextMeal.food.name}
                        </h3>
                        <p className="text-xs font-medium text-[#C7B8A5]">
                          {activeNextMeal.suggestedServing}
                        </p>
                      </div>
                      <span className="px-3 py-1.5 rounded-xl bg-[#F59E0B]/15 border border-[#F59E0B]/40 text-sm font-black text-[#FCD34D] tabular-nums whitespace-nowrap shrink-0">
                        ~{activeNextMeal.estimatedCalories}
                        <span className="text-[10.5px] font-bold text-[#FDE68A]/80 ml-0.5">kcal</span>
                      </span>
                    </div>

                    {/* Macro Pills & Trait Badges */}
                    <div className="flex flex-wrap items-center gap-1.5 tabular-nums">
                      <span
                        className="px-2 py-0.5 rounded-md bg-white/[0.06] border border-white/[0.08] text-[11px] font-bold text-[#F5EDE1]"
                        aria-label={`${Math.round(activeNextMeal.protein)} ${lang === 'fr' ? 'grammes de protéines' : 'grams protein'}`}
                      >
                        {Math.round(activeNextMeal.protein)}g{' '}
                        <span className="text-[#FBBF24] font-semibold">{lang === 'fr' ? 'prot.' : 'P'}</span>
                      </span>
                      <span
                        className="px-2 py-0.5 rounded-md bg-white/[0.06] border border-white/[0.08] text-[11px] font-bold text-[#F5EDE1]"
                        aria-label={`${Math.round(activeNextMeal.carbs)} ${lang === 'fr' ? 'grammes de glucides' : 'grams carbs'}`}
                      >
                        {Math.round(activeNextMeal.carbs)}g{' '}
                        <span className="text-[#6EE7B7] font-semibold">{lang === 'fr' ? 'gluc.' : 'C'}</span>
                      </span>
                      <span
                        className="px-2 py-0.5 rounded-md bg-white/[0.06] border border-white/[0.08] text-[11px] font-bold text-[#F5EDE1]"
                        aria-label={`${Math.round(activeNextMeal.fat)} ${lang === 'fr' ? 'grammes de lipides' : 'grams fat'}`}
                      >
                        {Math.round(activeNextMeal.fat)}g{' '}
                        <span className="text-[#7DD3FC] font-semibold">{lang === 'fr' ? 'lip.' : 'F'}</span>
                      </span>
                      {activeNextMeal.tags.map(tag => (
                        <span
                          key={tag}
                          className="px-2 py-0.5 rounded-full bg-[#F59E0B]/12 border border-[#F59E0B]/25 text-[10.5px] font-bold text-[#FDE68A]"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>

                    {/* Dedicated Mini-Insight Callout */}
                    <div
                      data-testid="next-meal-insight-callout"
                      className="bg-[#2B1F12]/90 border border-[#F59E0B]/25 border-l-[3px] border-l-[#F59E0B] rounded-xl px-3.5 py-2.5 space-y-1"
                    >
                      <p className="text-[10.5px] font-extrabold uppercase tracking-[0.12em] text-[#FBBF24] inline-flex items-center gap-1.5">
                        <Sparkles className="w-3 h-3 shrink-0" aria-hidden="true" />
                        <span>{lang === 'fr' ? 'Pourquoi ce plat' : 'Why this fits you'}</span>
                      </p>
                      <p className="text-[13px] font-medium text-[#FEF3C7] leading-relaxed">
                        {activeNextMeal.reason}
                      </p>
                    </div>

                    {/* Inviting Tactile Action Row */}
                    <div className="flex flex-wrap items-center gap-2 pt-0.5">
                      {onLogFood && (
                        <motion.button
                          type="button"
                          data-testid="next-meal-log-btn"
                          whileTap={prefersReducedMotion ? undefined : { scale: 0.97 }}
                          whileHover={prefersReducedMotion ? undefined : { y: -1 }}
                          onClick={() => onLogFood(activeNextMeal.food)}
                          className={`flex-1 min-h-[44px] px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#F59E0B] via-[#FBBF24] to-[#F59E0B] text-[#1A1105] text-[13px] font-extrabold inline-flex items-center justify-center gap-2 shadow-lg shadow-amber-500/20 relative overflow-hidden cursor-pointer ${
                            prefersReducedMotion ? '' : 'insights-cta-sheen'
                          }`}
                        >
                          <span className="relative z-10">
                            {lang === 'fr' ? 'Noter ce repas' : 'Log this meal'}
                          </span>
                          <ArrowRight
                            className={`w-4 h-4 relative z-10 ${prefersReducedMotion ? '' : 'insights-arrow-nudge'}`}
                            aria-hidden="true"
                          />
                        </motion.button>
                      )}
                      {patternResult.nextMealSuggestions.length > 1 && (
                        <button
                          type="button"
                          data-testid="next-meal-another-btn"
                          onClick={() => setNextMealOffset(prev => prev + 1)}
                          className="min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#1F1711] hover:bg-[#2A2017] border border-[#F59E0B]/30 text-[#FDE68A] text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                        >
                          <RefreshCw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span>{lang === 'fr' ? 'Autre idée' : 'Another idea'}</span>
                        </button>
                      )}
                    </div>
                  </motion.div>
                </AnimatePresence>
              </section>
            )}

            {/* SECTION 5: YOUR WEEKLY REVIEW (Launches Real 5-Slide Animated Weekly Recap) */}
            {onOpenWeeklyRecap && (
              <section
                data-testid="insights-weekly-review-card"
                className="bg-gradient-to-br from-[#161B24] via-[#171B20] to-[#1E1A12] border border-[#D9A036]/40 rounded-2xl p-4 sm:p-5 flex items-center justify-between gap-3"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-[0.1em] text-[#F5D076]">
                    <Calendar className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{lang === 'fr' ? 'Votre Bilan Hebdomadaire' : 'Your Weekly Review'}</span>
                    <span className="px-1.5 py-0.5 rounded-md bg-[#D9A036]/15 border border-[#D9A036]/35 text-[#F5D076] text-[9px] font-extrabold tracking-wide">
                      {lang === 'fr' ? 'PRO · 5 cartes' : 'PRO · 5 slides'}
                    </span>
                  </div>
                  <h2 className="font-display text-[15px] sm:text-base font-extrabold text-[#F8FAFC] leading-snug">
                    {lang === 'fr'
                      ? 'Revivez vos 7 derniers jours en 5 cartes'
                      : 'Replay your last 7 days in 5 interactive slides'}
                  </h2>
                  <p className="text-xs text-[#94A3B8] leading-snug">
                    {lang === 'fr'
                      ? 'Rythme, plats favoris, évolution et défi pratique basés sur vos vrais repas.'
                      : 'Activity rhythm, top dishes, changes, and next challenge from your real meals.'}
                  </p>
                </div>
                <button
                  type="button"
                  data-testid="insights-open-weekly-recap-btn"
                  aria-label={lang === 'fr' ? 'Ouvrir votre bilan hebdomadaire' : 'Open your weekly review'}
                  onClick={onOpenWeeklyRecap}
                  className="min-h-[42px] px-3.5 py-2 rounded-xl bg-[#F5D076] hover:bg-[#FDE68A] text-[#17120A] text-xs font-extrabold inline-flex items-center gap-1 shrink-0 transition-colors"
                >
                  <span>{lang === 'fr' ? 'Ouvrir' : 'Open'}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </section>
            )}

            {/* SECTION 6: GROUNDED PRO INSIGHTS (Only shown when PRO active or upgrade path wired) */}
            {(isPro || Boolean(onRequestUpgrade)) && (
              <div className="space-y-3 pt-1" data-testid="insights-pro-suite">
                <div className="flex items-center gap-2.5 px-1">
                  <span className="text-[10.5px] font-extrabold uppercase tracking-[0.14em] text-[#F5D076]">
                    {lang === 'fr' ? 'ANALYSES PRO' : 'PRO INTELLIGENCE'}
                  </span>
                  <span className="h-px flex-1 bg-white/[0.08]" aria-hidden="true" />
                </div>

                {/* PRO Card 1: Drinks & Liquid Calories Breakdown (4-way + ethanol gap) */}
                <section
                  data-testid="pro-insight-drinks"
                  className={`bg-[#121619] border border-white/[0.08] rounded-2xl p-4 sm:p-5 space-y-3 ${
                    isPro ? 'border-t-2 border-t-[#D9A036]/55' : ''
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-7 h-7 rounded-lg bg-[#38BDF8]/12 border border-[#38BDF8]/25 flex items-center justify-center shrink-0">
                        <Droplets className="w-3.5 h-3.5 text-[#7DD3FC]" aria-hidden="true" />
                      </span>
                      <h2 className="font-display text-sm font-extrabold text-[#F8FAFC] truncate">
                        {lang === 'fr' ? 'Boissons & calories liquides' : 'Drinks & Liquid Calories'}
                      </h2>
                    </div>
                    <span className="px-2 py-0.5 rounded-full bg-[#D9A036]/15 border border-[#D9A036]/35 text-[10px] font-extrabold text-[#F5D076] shrink-0">
                      PRO
                    </span>
                  </div>
                  {isPro ? (
                    proInsights.drinks.totalLogs > 0 ? (
                      <div className="space-y-2.5 text-xs text-[#CBD5E1] tabular-nums">
                        <div className="grid grid-cols-3 gap-2">
                          <div className="bg-[#0B0E11] border border-white/[0.06] rounded-xl px-2.5 py-2">
                            <p className="font-display text-base font-black text-[#F8FAFC]">
                              {proInsights.drinks.totalLogs}
                            </p>
                            <p className="text-[10px] uppercase tracking-[0.06em] text-[#8E9BA8] font-semibold truncate">
                              {lang === 'fr' ? 'Boissons' : 'Drinks'}
                            </p>
                          </div>
                          <div className="bg-[#0B0E11] border border-white/[0.06] rounded-xl px-2.5 py-2">
                            <p className="font-display text-base font-black text-[#F8FAFC]">
                              ~{proInsights.drinks.totalCalories.toLocaleString('en-US')}
                            </p>
                            <p className="text-[10px] uppercase tracking-[0.06em] text-[#8E9BA8] font-semibold truncate">
                              kcal
                            </p>
                          </div>
                          <div className="bg-[#0B0E11] border border-white/[0.06] rounded-xl px-2.5 py-2">
                            <p className="font-display text-base font-black text-[#7DD3FC]">
                              {proInsights.drinks.shareOfWindowCaloriesPct !== null
                                ? `${proInsights.drinks.shareOfWindowCaloriesPct}%`
                                : '—'}
                            </p>
                            <p className="text-[10px] uppercase tracking-[0.06em] text-[#8E9BA8] font-semibold truncate">
                              {lang === 'fr' ? 'Part' : 'Share'}
                            </p>
                          </div>
                        </div>
                        <div className="h-2.5 w-full rounded-full bg-[#0B0E11] overflow-hidden flex p-0.5 gap-0.5" aria-hidden="true">
                          {proInsights.drinks.waterOrLightCount > 0 && (
                            <div
                              style={{ width: `${(proInsights.drinks.waterOrLightCount / proInsights.drinks.totalLogs) * 100}%` }}
                              className="bg-[#34D399] rounded-full"
                            />
                          )}
                          {proInsights.drinks.sweetenedCount > 0 && (
                            <div
                              style={{ width: `${(proInsights.drinks.sweetenedCount / proInsights.drinks.totalLogs) * 100}%` }}
                              className="bg-[#F59E0B] rounded-full"
                            />
                          )}
                          {proInsights.drinks.alcoholicCount > 0 && (
                            <div
                              style={{ width: `${(proInsights.drinks.alcoholicCount / proInsights.drinks.totalLogs) * 100}%` }}
                              className="bg-[#F5D076] rounded-full"
                            />
                          )}
                          {proInsights.drinks.otherDrinkCount > 0 && (
                            <div
                              style={{ width: `${(proInsights.drinks.otherDrinkCount / proInsights.drinks.totalLogs) * 100}%` }}
                              className="bg-[#38BDF8] rounded-full"
                            />
                          )}
                        </div>
                        <p className="text-[11.5px] text-[#94A3B8] leading-relaxed">
                          {lang === 'fr'
                            ? `${proInsights.drinks.waterOrLightCount} eau/légère · ${proInsights.drinks.sweetenedCount} sucrée(s) · ${proInsights.drinks.alcoholicCount} alcoolisée(s).`
                            : `${proInsights.drinks.waterOrLightCount} water/light · ${proInsights.drinks.sweetenedCount} sweetened · ${proInsights.drinks.alcoholicCount} alcoholic.`}
                        </p>
                        {proInsights.drinks.estimatedAlcoholNonMacroKcal >= 15 && (
                          <p className="text-[11px] text-[#F5D076] leading-snug">
                            {lang === 'fr'
                              ? `Dont ~${proInsights.drinks.estimatedAlcoholNonMacroKcal.toLocaleString('en-US')} kcal issues de l’alcool (hors glucides/protéines/lipides).`
                              : `Includes ~${proInsights.drinks.estimatedAlcoholNonMacroKcal.toLocaleString('en-US')} kcal estimated from alcohol beyond protein/carbs/fat.`}
                          </p>
                        )}
                      </div>
                    ) : (
                      <p className="text-xs text-[#94A3B8] leading-relaxed">
                        {lang === 'fr'
                          ? 'Aucune boisson enregistrée sur cette période — pensez à noter eau, jus, sodas et bières.'
                          : 'No drink entries logged in this period — log water, juices, sodas, or beers to track liquid calories separately.'}
                      </p>
                    )
                  ) : (
                    <div className="flex items-center justify-between gap-3 pt-0.5">
                      <p className="text-xs text-[#94A3B8] leading-snug">
                        {lang === 'fr'
                          ? 'Séparez eau, boissons sucrées, bières et calories d’alcool.'
                          : 'Split water/light, sweetened drinks, beer/alcohol, and ethanol kcal.'}
                      </p>
                      <button
                        type="button"
                        aria-label={lang === 'fr' ? 'Débloquer l’analyse boissons PRO' : 'Unlock Drinks & Liquid Breakdown'}
                        onClick={() => onRequestUpgrade?.(lang === 'fr' ? 'Analyse boissons PRO' : 'Drinks & Liquid Breakdown')}
                        className="min-h-[36px] px-3 py-1 rounded-xl bg-[#D9A036]/15 border border-[#D9A036]/40 text-[#F5D076] text-xs font-bold inline-flex items-center gap-1 shrink-0"
                      >
                        <Lock className="w-3 h-3" aria-hidden="true" />
                        <span>{lang === 'fr' ? 'Débloquer' : 'Unlock'}</span>
                      </button>
                    </div>
                  )}
                </section>

                {/* PRO Card 2: Meal Timing & Distinct Category Rhythm */}
                <section
                  data-testid="pro-insight-timing"
                  className={`bg-[#121619] border border-white/[0.08] rounded-2xl p-4 sm:p-5 space-y-3 ${
                    isPro ? 'border-t-2 border-t-[#D9A036]/55' : ''
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-7 h-7 rounded-lg bg-[#F5D076]/12 border border-[#F5D076]/25 flex items-center justify-center shrink-0">
                        <Sparkles className="w-3.5 h-3.5 text-[#F5D076]" aria-hidden="true" />
                      </span>
                      <h2 className="font-display text-sm font-extrabold text-[#F8FAFC] truncate">
                        {lang === 'fr' ? 'Horaires & moments des repas' : 'Meal Timing & Category Rhythm'}
                      </h2>
                    </div>
                    <span className="px-2 py-0.5 rounded-full bg-[#D9A036]/15 border border-[#D9A036]/35 text-[10px] font-extrabold text-[#F5D076] shrink-0">
                      PRO
                    </span>
                  </div>
                  {isPro ? (
                    proInsights.timing.earliestClock && proInsights.timing.latestClock ? (
                      <div className="space-y-2.5 text-xs text-[#CBD5E1] tabular-nums">
                        <div className="bg-[#0B0E11] border border-white/[0.06] rounded-xl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
                          <span className="font-display text-base font-black text-[#F8FAFC]">
                            {proInsights.timing.earliestClock} → {proInsights.timing.latestClock}
                          </span>
                          {proInsights.timing.medianSpanHours !== null && (
                            <span className="px-2 py-0.5 rounded-full bg-[#F5D076]/15 text-[10.5px] font-bold text-[#F5D076]">
                              {lang === 'fr'
                                ? `~${proInsights.timing.medianSpanHours} h/j méd.`
                                : `~${proInsights.timing.medianSpanHours}h median`}
                            </span>
                          )}
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                          {proInsights.timing.categoryDayCounts.map(item => (
                            <div
                              key={item.category}
                              className="rounded-xl bg-[#0B0E11] border border-white/[0.06] px-2.5 py-2"
                            >
                              <p className="text-[10px] font-semibold text-[#8E9BA8] truncate">
                                {formatMealCategoryLabel(item.category, lang)}
                              </p>
                              <p className="text-xs font-extrabold text-[#F8FAFC] mt-0.5">
                                {lang === 'fr'
                                  ? `${item.daysCount}/${proInsights.timing.loggedDaysCount} j`
                                  : `${item.daysCount}/${proInsights.timing.loggedDaysCount} active d`}
                              </p>
                            </div>
                          ))}
                        </div>
                        {proInsights.timing.lateEveningCount > 0 && (
                          <p className="text-[11px] text-[#94A3B8]">
                            {lang === 'fr'
                              ? `Saisies après 21h00 : ${proInsights.timing.lateEveningCount} (${proInsights.timing.lateEveningPct} %).`
                              : `Entries at or after 21:00: ${proInsights.timing.lateEveningCount} (${proInsights.timing.lateEveningPct}%).`}
                          </p>
                        )}
                      </div>
                    ) : (
                      <p className="text-xs text-[#94A3B8]">
                        {lang === 'fr'
                          ? 'Pas encore assez d’horaires enregistrés sur cette période.'
                          : 'Not enough timestamped entries in this window yet.'}
                      </p>
                    )
                  ) : (
                    <div className="flex items-center justify-between gap-3 pt-0.5">
                      <p className="text-xs text-[#94A3B8] leading-snug">
                        {lang === 'fr'
                          ? 'Amplitude quotidienne, moments notés et repas après 21h.'
                          : 'See median eating window, active-day slots, and late evening share.'}
                      </p>
                      <button
                        type="button"
                        aria-label={lang === 'fr' ? 'Débloquer les horaires des repas PRO' : 'Unlock Meal Timing Window'}
                        onClick={() => onRequestUpgrade?.(lang === 'fr' ? 'Rythme horaire PRO' : 'Meal Timing Insights')}
                        className="min-h-[36px] px-3 py-1 rounded-xl bg-[#D9A036]/15 border border-[#D9A036]/40 text-[#F5D076] text-xs font-bold inline-flex items-center gap-1 shrink-0"
                      >
                        <Lock className="w-3 h-3" aria-hidden="true" />
                        <span>{lang === 'fr' ? 'Débloquer' : 'Unlock'}</span>
                      </button>
                    </div>
                  )}
                </section>

                {/* PRO Card 3: Weekday vs Weekend Logged Pace (kcal, protein, drink & fried rates) */}
                <section
                  data-testid="pro-insight-weekday"
                  className={`bg-[#121619] border border-white/[0.08] rounded-2xl p-4 sm:p-5 space-y-3 ${
                    isPro ? 'border-t-2 border-t-[#D9A036]/55' : ''
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-7 h-7 rounded-lg bg-[#34D399]/12 border border-[#34D399]/25 flex items-center justify-center shrink-0">
                        <TrendingUp className="w-3.5 h-3.5 text-[#34D399]" aria-hidden="true" />
                      </span>
                      <h2 className="font-display text-sm font-extrabold text-[#F8FAFC] truncate">
                        {lang === 'fr' ? 'Semaine vs week-end' : 'Weekdays vs Weekends'}
                      </h2>
                    </div>
                    <span className="px-2 py-0.5 rounded-full bg-[#D9A036]/15 border border-[#D9A036]/35 text-[10px] font-extrabold text-[#F5D076] shrink-0">
                      PRO
                    </span>
                  </div>
                  {isPro ? (
                    <div className="space-y-2 text-xs text-[#CBD5E1] leading-relaxed tabular-nums">
                      {proInsights.weekdayVsWeekend.weekdayAvgCalories !== null &&
                      proInsights.weekdayVsWeekend.weekendAvgCalories !== null ? (
                        <div className="grid grid-cols-2 gap-2">
                          <div className="bg-[#0B0E11] border border-white/[0.06] rounded-xl p-3 space-y-1">
                            <p className="text-[10px] font-bold uppercase tracking-[0.08em] text-[#8E9BA8]">
                              {lang === 'fr'
                                ? `Semaine (${proInsights.weekdayVsWeekend.weekdayDays} j)`
                                : `Weekdays (${proInsights.weekdayVsWeekend.weekdayDays}d)`}
                            </p>
                            <p className="font-display text-lg font-black text-[#F8FAFC] leading-none">
                              ~{proInsights.weekdayVsWeekend.weekdayAvgCalories.toLocaleString('en-US')}
                              <span className="text-[10.5px] font-semibold text-[#8E9BA8] ml-0.5">kcal</span>
                            </p>
                            <p className="text-[11px] font-semibold text-[#34D399]">
                              {proInsights.weekdayVsWeekend.weekdayAvgProtein ?? 0}g {lang === 'fr' ? 'prot./j' : 'protein/d'}
                            </p>
                          </div>
                          <div className="bg-[#0B0E11] border border-white/[0.06] rounded-xl p-3 space-y-1">
                            <p className="text-[10px] font-bold uppercase tracking-[0.08em] text-[#8E9BA8]">
                              {lang === 'fr'
                                ? `Week-end (${proInsights.weekdayVsWeekend.weekendDays} j)`
                                : `Weekends (${proInsights.weekdayVsWeekend.weekendDays}d)`}
                            </p>
                            <p className="font-display text-lg font-black text-[#F8FAFC] leading-none">
                              ~{proInsights.weekdayVsWeekend.weekendAvgCalories.toLocaleString('en-US')}
                              <span className="text-[10.5px] font-semibold text-[#8E9BA8] ml-0.5">kcal</span>
                            </p>
                            <p className="text-[11px] font-semibold text-[#FBBF24]">
                              {proInsights.weekdayVsWeekend.weekendAvgProtein ?? 0}g {lang === 'fr' ? 'prot./j' : 'protein/d'}
                            </p>
                          </div>
                        </div>
                      ) : (
                        <p>
                          {proInsights.weekdayVsWeekend.weekdayAvgCalories !== null
                            ? lang === 'fr'
                              ? `Semaine uniquement : ~${proInsights.weekdayVsWeekend.weekdayAvgCalories.toLocaleString('en-US')} kcal (${proInsights.weekdayVsWeekend.weekdayAvgProtein ?? 0}g prot.)/jour suivi (${proInsights.weekdayVsWeekend.weekdayDays} j). Enregistrez un jour de week-end pour comparer.`
                              : `Weekdays only so far: ~${proInsights.weekdayVsWeekend.weekdayAvgCalories.toLocaleString('en-US')} kcal (${proInsights.weekdayVsWeekend.weekdayAvgProtein ?? 0}g protein) per logged day (${proInsights.weekdayVsWeekend.weekdayDays}d). Log a weekend day to compare.`
                            : proInsights.weekdayVsWeekend.weekendAvgCalories !== null
                              ? lang === 'fr'
                                ? `Week-end uniquement : ~${proInsights.weekdayVsWeekend.weekendAvgCalories.toLocaleString('en-US')} kcal (${proInsights.weekdayVsWeekend.weekendAvgProtein ?? 0}g prot.)/jour suivi (${proInsights.weekdayVsWeekend.weekendDays} j). Enregistrez un jour de semaine pour comparer.`
                                : `Weekends only so far: ~${proInsights.weekdayVsWeekend.weekendAvgCalories.toLocaleString('en-US')} kcal (${proInsights.weekdayVsWeekend.weekendAvgProtein ?? 0}g protein) per logged day (${proInsights.weekdayVsWeekend.weekendDays}d). Log a weekday to compare.`
                              : lang === 'fr'
                                ? 'Pas assez de jours enregistrés pour comparer semaine et week-end.'
                                : 'Not enough logged days yet to compare weekdays and weekends.'}
                        </p>
                      )}
                      {proInsights.weekdayVsWeekend.weekdayDays > 0 &&
                        proInsights.weekdayVsWeekend.weekendDays > 0 && (
                          <p className="text-[11px] text-[#94A3B8]">
                            {lang === 'fr'
                              ? `Boissons sucrées/alcoolisées : ${proInsights.weekdayVsWeekend.weekdayDrinkRate}/j en semaine vs ${proInsights.weekdayVsWeekend.weekendDrinkRate}/j le week-end · Fritures : ${proInsights.weekdayVsWeekend.weekdayFriedRate}/j vs ${proInsights.weekdayVsWeekend.weekendFriedRate}/j.`
                              : `Sweet/alcohol drinks: ${proInsights.weekdayVsWeekend.weekdayDrinkRate}/d weekdays vs ${proInsights.weekdayVsWeekend.weekendDrinkRate}/d weekends · Fried items: ${proInsights.weekdayVsWeekend.weekdayFriedRate}/d vs ${proInsights.weekdayVsWeekend.weekendFriedRate}/d.`}
                          </p>
                        )}
                      {!proInsights.weekdayVsWeekend.isReliableComparison &&
                        (proInsights.weekdayVsWeekend.weekdayDays > 0 || proInsights.weekdayVsWeekend.weekendDays > 0) && (
                          <p className="text-[11px] text-[#8E9BA8]">
                            {lang === 'fr'
                              ? 'Au moins 2 jours de chaque côté rendent la comparaison plus fiable.'
                              : 'Logging at least 2 days on each side makes this comparison steadier.'}
                          </p>
                        )}
                    </div>
                  ) : (
                    <div className="flex items-center justify-between gap-3 pt-0.5">
                      <p className="text-xs text-[#94A3B8] leading-snug">
                        {lang === 'fr'
                          ? 'Comparez calories, protéines, boissons et fritures semaine vs week-end.'
                          : 'Compare weekday vs weekend calories, protein, drinks, and fried habits.'}
                      </p>
                      <button
                        type="button"
                        aria-label={lang === 'fr' ? 'Débloquer semaine vs week-end PRO' : 'Unlock Weekdays vs Weekends'}
                        onClick={() => onRequestUpgrade?.(lang === 'fr' ? 'Comparatif semaine/week-end' : 'Weekday vs Weekend Trends')}
                        className="min-h-[36px] px-3 py-1 rounded-xl bg-[#D9A036]/15 border border-[#D9A036]/40 text-[#F5D076] text-xs font-bold inline-flex items-center gap-1 shrink-0"
                      >
                        <Lock className="w-3 h-3" aria-hidden="true" />
                        <span>{lang === 'fr' ? 'Débloquer' : 'Unlock'}</span>
                      </button>
                    </div>
                  )}
                </section>

                {/* PRO Card 4: Top Macro Contributors & Personal Staples */}
                <section
                  data-testid="pro-insight-macros"
                  className={`bg-[#121619] border border-white/[0.08] rounded-2xl p-4 sm:p-5 space-y-3 ${
                    isPro ? 'border-t-2 border-t-[#D9A036]/55' : ''
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-7 h-7 rounded-lg bg-[#34D399]/12 border border-[#34D399]/25 flex items-center justify-center shrink-0">
                        <Leaf className="w-3.5 h-3.5 text-[#34D399]" aria-hidden="true" />
                      </span>
                      <h2 className="font-display text-sm font-extrabold text-[#F8FAFC] truncate">
                        {lang === 'fr' ? 'Principaux apports & habitudes' : 'Top Macro Contributors'}
                      </h2>
                    </div>
                    <span className="px-2 py-0.5 rounded-full bg-[#D9A036]/15 border border-[#D9A036]/35 text-[10px] font-extrabold text-[#F5D076] shrink-0">
                      PRO
                    </span>
                  </div>
                  {isPro ? (
                    <div className="space-y-2 text-xs text-[#CBD5E1] tabular-nums">
                      <div className="bg-[#0B0E11] border border-white/[0.06] rounded-xl px-3 py-2.5 space-y-0.5">
                        <p className="text-[10px] font-bold uppercase tracking-[0.08em] text-[#FBBF24]">
                          {lang === 'fr' ? 'Top sources de protéines' : 'Top protein sources'}
                        </p>
                        <p className="leading-snug text-[#F1F5F9]">
                          {proInsights.topContributors.protein.length > 0
                            ? proInsights.topContributors.protein
                                .map(p => `${p.name} (${p.totalProtein}g · ${p.count}×)`)
                                .join(' · ')
                            : lang === 'fr'
                              ? 'Aucune donnée protéine enregistrée sur cette période.'
                              : 'No protein-contributing entries in this window yet.'}
                        </p>
                      </div>
                      <div className="bg-[#0B0E11] border border-white/[0.06] rounded-xl px-3 py-2.5 space-y-0.5">
                        <p className="text-[10px] font-bold uppercase tracking-[0.08em] text-[#34D399]">
                          {lang === 'fr' ? 'Légumes feuilles & fibres' : 'Greens & fiber contributors'}
                        </p>
                        <p className="leading-snug text-[#F1F5F9]">
                          {proInsights.topContributors.fiberOrGreens.length > 0
                            ? proInsights.topContributors.fiberOrGreens
                                .map(f => `${f.name}${f.totalFiber > 0 ? ` (${f.totalFiber}g)` : ''} · ${f.count}×`)
                                .join(' · ')
                            : lang === 'fr'
                              ? 'Ajoutez ndolé, eru ou légumes pour suivre vos fibres.'
                              : 'Log leafy greens, beans, or fruits to surface fiber staples.'}
                        </p>
                      </div>
                      {proInsights.topContributors.liquidCalories.length > 0 && (
                        <div className="bg-[#0B0E11] border border-white/[0.06] rounded-xl px-3 py-2.5 space-y-0.5">
                          <p className="text-[10px] font-bold uppercase tracking-[0.08em] text-[#7DD3FC]">
                            {lang === 'fr' ? 'Principales boissons caloriques' : 'Top liquid calories'}
                          </p>
                          <p className="leading-snug text-[#F1F5F9]">
                            {proInsights.topContributors.liquidCalories
                              .map(d => `${d.name} (~${d.totalCalories.toLocaleString('en-US')} kcal · ${d.count}×)`)
                              .join(' · ')}
                          </p>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="flex items-center justify-between gap-3 pt-0.5">
                      <p className="text-xs text-[#94A3B8] leading-snug">
                        {lang === 'fr'
                          ? 'Classement de vos plats riches en protéines, fibres et boissons.'
                          : 'See your top protein, greens/fiber, and liquid-calorie contributors.'}
                      </p>
                      <button
                        type="button"
                        aria-label={lang === 'fr' ? 'Débloquer top apports PRO' : 'Unlock Top Macro Contributors'}
                        onClick={() => onRequestUpgrade?.(lang === 'fr' ? 'Principaux apports PRO' : 'Top Macro Contributors')}
                        className="min-h-[36px] px-3 py-1 rounded-xl bg-[#D9A036]/15 border border-[#D9A036]/40 text-[#F5D076] text-xs font-bold inline-flex items-center gap-1 shrink-0"
                      >
                        <Lock className="w-3 h-3" aria-hidden="true" />
                        <span>{lang === 'fr' ? 'Débloquer' : 'Unlock'}</span>
                      </button>
                    </div>
                  )}
                </section>

                {/* PRO Card 5: Catalogue-Backed Local Swap Pairings */}
                <section
                  data-testid="pro-insight-swaps"
                  className={`bg-[#121619] border border-white/[0.08] rounded-2xl p-4 sm:p-5 space-y-3 ${
                    isPro ? 'border-t-2 border-t-[#D9A036]/55' : ''
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-7 h-7 rounded-lg bg-[#F5D076]/12 border border-[#F5D076]/25 flex items-center justify-center shrink-0">
                        <ArrowLeftRight className="w-3.5 h-3.5 text-[#F5D076]" aria-hidden="true" />
                      </span>
                      <h2 className="font-display text-sm font-extrabold text-[#F8FAFC] truncate">
                        {lang === 'fr' ? 'Échanges locaux ciblés' : 'Local Swap Pairings'}
                      </h2>
                    </div>
                    <span className="px-2 py-0.5 rounded-full bg-[#D9A036]/15 border border-[#D9A036]/35 text-[10px] font-extrabold text-[#F5D076] shrink-0">
                      PRO
                    </span>
                  </div>
                  {isPro ? (
                    proInsights.localSwaps.length > 0 ? (
                      <div className="space-y-2 text-xs text-[#CBD5E1] tabular-nums">
                        {proInsights.localSwaps.map(swap => (
                          <div
                            key={`${swap.fromName}-${swap.toFoodId}`}
                            className="rounded-xl bg-[#0B0E11] border border-white/[0.06] p-3 space-y-1"
                          >
                            <div className="flex items-center justify-between gap-2 flex-wrap">
                              <span className="font-semibold text-[#94A3B8]">
                                {swap.fromName} <span className="text-[#FBBF24]">→</span>{' '}
                                <span className="text-[#F8FAFC] font-bold">{swap.toName}</span>
                              </span>
                              <span className="px-2 py-0.5 rounded-full bg-[#F5D076]/15 text-[11px] font-extrabold text-[#F5D076]">
                                {swap.kcalDelta >= 0 ? `+${swap.kcalDelta}` : swap.kcalDelta} kcal
                                {swap.proteinDelta !== 0
                                  ? ` · ${swap.proteinDelta > 0 ? `+${swap.proteinDelta}` : swap.proteinDelta}g prot.`
                                  : ''}
                              </span>
                            </div>
                            <p className="text-[11px] text-[#8E9BA8]">
                              {swap.toServing} (~{swap.toCalories} kcal{swap.toPrepMethod ? ` · ${swap.toPrepMethod}` : ''})
                            </p>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs text-[#94A3B8] leading-relaxed">
                        {lang === 'fr'
                          ? 'Vos choix récents sont déjà légers ou trop variés pour proposer un échange pertinent.'
                          : 'Your recent picks are already light or balanced—no extra swaps needed right now.'}
                      </p>
                    )
                  ) : (
                    <div className="flex items-center justify-between gap-3 pt-0.5">
                      <p className="text-xs text-[#94A3B8] leading-snug">
                        {lang === 'fr'
                          ? 'Alternatives camerounaises réelles selon votre préparation et vos préférences.'
                          : 'Real local swaps matching your dietary profile and cooking style.'}
                      </p>
                      <button
                        type="button"
                        aria-label={lang === 'fr' ? 'Débloquer les échanges locaux PRO' : 'Unlock Local Swap Pairings'}
                        onClick={() => onRequestUpgrade?.(lang === 'fr' ? 'Échanges locaux PRO' : 'Local Swap Pairings')}
                        className="min-h-[36px] px-3 py-1 rounded-xl bg-[#D9A036]/15 border border-[#D9A036]/40 text-[#F5D076] text-xs font-bold inline-flex items-center gap-1 shrink-0"
                      >
                        <Lock className="w-3 h-3" aria-hidden="true" />
                        <span>{lang === 'fr' ? 'Débloquer' : 'Unlock'}</span>
                      </button>
                    </div>
                  )}
                </section>

                {/* PRO Card 6: Finished-Day Pace & Rolling Weight Trend */}
                <section
                  data-testid="pro-insight-pace"
                  className={`bg-[#121619] border border-white/[0.08] rounded-2xl p-4 sm:p-5 space-y-3 ${
                    isPro ? 'border-t-2 border-t-[#D9A036]/55' : ''
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-7 h-7 rounded-lg bg-[#34D399]/12 border border-[#34D399]/25 flex items-center justify-center shrink-0">
                        <Scale className="w-3.5 h-3.5 text-[#34D399]" aria-hidden="true" />
                      </span>
                      <h2 className="font-display text-sm font-extrabold text-[#F8FAFC] truncate">
                        {lang === 'fr' ? 'Rythme des jours terminés & poids' : 'Finished-Day Pace & Weight Trend'}
                      </h2>
                    </div>
                    <span className="px-2 py-0.5 rounded-full bg-[#D9A036]/15 border border-[#D9A036]/35 text-[10px] font-extrabold text-[#F5D076] shrink-0">
                      PRO
                    </span>
                  </div>
                  {isPro ? (
                    <div className="space-y-2 text-xs text-[#CBD5E1] leading-relaxed tabular-nums">
                      {proInsights.paceAndWeight.isPersonalized && proInsights.paceAndWeight.targetCalories !== null ? (
                        proInsights.paceAndWeight.completedLoggedDays > 0 ? (
                          <div className="space-y-2">
                            <div className="grid grid-cols-3 gap-2">
                              <div className="bg-[#0B0E11] border border-white/[0.06] rounded-xl px-2.5 py-2">
                                <p className="font-display text-base font-black text-[#34D399]">
                                  {proInsights.paceAndWeight.within10Pct}
                                </p>
                                <p className="text-[10px] uppercase tracking-[0.06em] text-[#8E9BA8] font-semibold truncate">
                                  ±10%
                                </p>
                              </div>
                              <div className="bg-[#0B0E11] border border-white/[0.06] rounded-xl px-2.5 py-2">
                                <p className="font-display text-base font-black text-[#FBBF24]">
                                  {proInsights.paceAndWeight.above10Pct}
                                </p>
                                <p className="text-[10px] uppercase tracking-[0.06em] text-[#8E9BA8] font-semibold truncate">
                                  {lang === 'fr' ? 'Au-dessus' : 'Above'}
                                </p>
                              </div>
                              <div className="bg-[#0B0E11] border border-white/[0.06] rounded-xl px-2.5 py-2">
                                <p className="font-display text-base font-black text-[#7DD3FC]">
                                  {proInsights.paceAndWeight.below10Pct}
                                </p>
                                <p className="text-[10px] uppercase tracking-[0.06em] text-[#8E9BA8] font-semibold truncate">
                                  {lang === 'fr' ? 'Plus léger' : 'Lighter'}
                                </p>
                              </div>
                            </div>
                            <p className="text-[11px] text-[#94A3B8]">
                              {lang === 'fr'
                                ? `${proInsights.paceAndWeight.completedLoggedDays} journée(s) terminée(s) · repère ~${proInsights.paceAndWeight.targetCalories.toLocaleString('en-US')} kcal.`
                                : `${proInsights.paceAndWeight.completedLoggedDays} finished day(s) · reference ~${proInsights.paceAndWeight.targetCalories.toLocaleString('en-US')} kcal.`}
                            </p>
                          </div>
                        ) : (
                          <p className="text-[#CBD5E1]">
                            {lang === 'fr'
                              ? `Marquez vos journées complètes comme « Terminée » pour voir combien suivent votre repère (~${proInsights.paceAndWeight.targetCalories.toLocaleString('en-US')} kcal).`
                              : `Mark complete days as finished to track how many align with your ~${proInsights.paceAndWeight.targetCalories.toLocaleString('en-US')} kcal reference.`}
                          </p>
                        )
                      ) : (
                        <p className="text-[#94A3B8]">
                          {proInsights.paceAndWeight.completedLoggedDays > 0
                            ? lang === 'fr'
                              ? `${proInsights.paceAndWeight.completedLoggedDays} journée(s) marquée(s) terminée(s). Complétez votre profil santé adulte pour activer la comparaison au repère.`
                              : `${proInsights.paceAndWeight.completedLoggedDays} finished day(s) marked. Complete your adult profile to enable personalized reference pacing.`
                            : lang === 'fr'
                              ? 'Complétez votre profil santé adulte et marquez vos journées terminées pour suivre ce rythme.'
                              : 'Complete your adult profile and mark finished days to unlock reference pacing.'}
                        </p>
                      )}
                      {proInsights.paceAndWeight.weight.hasRollingTrend &&
                      proInsights.paceAndWeight.weight.rollingDeltaKg !== null ? (
                        <p className="inline-flex items-center px-2.5 py-1 rounded-lg bg-[#34D399]/12 border border-[#34D399]/25 text-[11px] text-[#6EE7B7] font-semibold">
                          {lang === 'fr'
                            ? `Tendance poids médiane (${proInsights.paceAndWeight.weight.entryCount} pesées sur ${proInsights.paceAndWeight.weight.spanDays} j) : ${proInsights.paceAndWeight.weight.rollingDeltaKg > 0 ? `+${proInsights.paceAndWeight.weight.rollingDeltaKg}` : proInsights.paceAndWeight.weight.rollingDeltaKg} kg (dernier : ${proInsights.paceAndWeight.weight.latestWeightKg} kg).`
                            : `Rolling weight median (${proInsights.paceAndWeight.weight.entryCount} entries over ${proInsights.paceAndWeight.weight.spanDays}d): ${proInsights.paceAndWeight.weight.rollingDeltaKg > 0 ? `+${proInsights.paceAndWeight.weight.rollingDeltaKg}` : proInsights.paceAndWeight.weight.rollingDeltaKg} kg (latest: ${proInsights.paceAndWeight.weight.latestWeightKg} kg).`}
                        </p>
                      ) : (
                        <p className="text-[11px] text-[#8E9BA8]">
                          {lang === 'fr'
                            ? `Pesées enregistrées : ${proInsights.paceAndWeight.weight.entryCount} (tendance affichée à partir de 3 pesées sur ≥7 jours).`
                            : `Weight entries logged: ${proInsights.paceAndWeight.weight.entryCount} (rolling median unlocks with 3+ weigh-ins across ≥7 days).`}
                        </p>
                      )}
                    </div>
                  ) : (
                    <div className="flex items-center justify-between gap-3 pt-0.5">
                      <p className="text-xs text-[#94A3B8] leading-snug">
                        {lang === 'fr'
                          ? 'Alignement des jours terminés et évolution médiane du poids.'
                          : 'Track finished-day alignment and rolling weight median trends.'}
                      </p>
                      <button
                        type="button"
                        aria-label={lang === 'fr' ? 'Débloquer rythme et poids PRO' : 'Unlock Finished-Day Pace & Weight'}
                        onClick={() => onRequestUpgrade?.(lang === 'fr' ? 'Rythme & tendance poids' : 'Finished-Day Pace & Weight')}
                        className="min-h-[36px] px-3 py-1 rounded-xl bg-[#D9A036]/15 border border-[#D9A036]/40 text-[#F5D076] text-xs font-bold inline-flex items-center gap-1 shrink-0"
                      >
                        <Lock className="w-3 h-3" aria-hidden="true" />
                        <span>{lang === 'fr' ? 'Débloquer' : 'Unlock'}</span>
                      </button>
                    </div>
                  )}
                </section>

                {/* PRO Card 7: Active Streak vs Best & 30-Day Activity Heatmap */}
                <section
                  data-testid="pro-insight-heatmap"
                  className={`bg-[#121619] border border-white/[0.08] rounded-2xl p-4 sm:p-5 space-y-3 ${
                    isPro ? 'border-t-2 border-t-[#D9A036]/55' : ''
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-7 h-7 rounded-lg bg-[#F59E0B]/12 border border-[#F59E0B]/25 flex items-center justify-center shrink-0">
                        <Flame className="w-3.5 h-3.5 text-[#FBBF24]" aria-hidden="true" />
                      </span>
                      <h2 className="font-display text-sm font-extrabold text-[#F8FAFC] truncate">
                        {lang === 'fr' ? 'Série & calendrier 30 jours' : 'Active Streak & 30-Day Heatmap'}
                      </h2>
                    </div>
                    <span className="px-2 py-0.5 rounded-full bg-[#D9A036]/15 border border-[#D9A036]/35 text-[10px] font-extrabold text-[#F5D076] shrink-0">
                      PRO
                    </span>
                  </div>
                  {isPro ? (
                    <div className="space-y-2.5 text-xs text-[#CBD5E1] tabular-nums">
                      <div className="grid grid-cols-3 gap-2">
                        <div className="bg-[#0B0E11] border border-white/[0.06] rounded-xl px-2.5 py-2">
                          <p className="font-display text-base font-black text-[#FBBF24]">
                            {proInsights.streakAndHeatmap.currentStreakDays}d
                          </p>
                          <p className="text-[10px] uppercase tracking-[0.06em] text-[#8E9BA8] font-semibold truncate">
                            {lang === 'fr' ? 'Série' : 'Streak'}
                          </p>
                        </div>
                        <div className="bg-[#0B0E11] border border-white/[0.06] rounded-xl px-2.5 py-2">
                          <p className="font-display text-base font-black text-[#F8FAFC]">
                            {proInsights.streakAndHeatmap.best30dStreakDays}d
                          </p>
                          <p className="text-[10px] uppercase tracking-[0.06em] text-[#8E9BA8] font-semibold truncate">
                            {lang === 'fr' ? 'Record 30j' : '30d best'}
                          </p>
                        </div>
                        <div className="bg-[#0B0E11] border border-white/[0.06] rounded-xl px-2.5 py-2">
                          <p className="font-display text-base font-black text-[#34D399]">
                            {proInsights.streakAndHeatmap.logged30dCount}/30
                          </p>
                          <p className="text-[10px] uppercase tracking-[0.06em] text-[#8E9BA8] font-semibold truncate">
                            {lang === 'fr' ? 'Actifs' : 'Active d'}
                          </p>
                        </div>
                      </div>
                      <div
                        className="grid grid-cols-10 gap-1.5"
                        role="group"
                        aria-label={lang === 'fr' ? 'Calendrier d’activité sur 30 jours' : '30-day logging heatmap'}
                      >
                        {proInsights.streakAndHeatmap.last30Days.map(cell => (
                          <div
                            key={cell.dateKey}
                            title={`${cell.dateKey}: ${cell.isLogged ? `${cell.count} logged (~${cell.calories} kcal)` : 'Unlogged'}`}
                            aria-label={`${cell.dateKey}: ${cell.isLogged ? `${cell.count} meals, ${cell.calories} kcal` : 'unlogged'}${cell.isCompleted ? ', finished' : ''}`}
                            className={`h-6 rounded-md text-[10px] font-bold flex items-center justify-center transition-colors ${
                              cell.intensity === 0
                                ? 'bg-[#0B0E11] text-[#64748B] border border-white/[0.07]'
                                : cell.intensity === 1
                                  ? 'bg-emerald-900/80 text-[#A7F3D0]'
                                  : cell.intensity === 2
                                    ? 'bg-emerald-600/85 text-white'
                                    : 'bg-[#34D399] text-[#071610]'
                            } ${cell.isCompleted ? 'ring-1 ring-[#F5D076]' : ''} ${
                              cell.isToday && !cell.isCompleted ? 'ring-1 ring-[#F8FAFC]/70' : ''
                            }`}
                          >
                            {cell.dayNumber}
                          </div>
                        ))}
                      </div>
                      <div className="flex flex-wrap items-center gap-3 text-[10px] text-[#94A3B8]">
                        <span className="inline-flex items-center gap-1">
                          <span className="w-2.5 h-2.5 rounded-xs bg-[#0B0E11] border border-white/[0.1]" aria-hidden="true" />
                          {lang === 'fr' ? 'Non noté' : 'Unlogged'}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <span className="w-2.5 h-2.5 rounded-xs bg-[#34D399]" aria-hidden="true" />
                          {lang === 'fr' ? 'Noté' : 'Logged'}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <span className="w-2.5 h-2.5 rounded-xs bg-emerald-700 ring-1 ring-[#F5D076]" aria-hidden="true" />
                          {lang === 'fr' ? 'Terminé' : 'Finished'}
                        </span>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between gap-3 pt-0.5">
                      <p className="text-xs text-[#94A3B8] leading-snug">
                        {lang === 'fr'
                          ? 'Série active, record et grille mensuelle de régularité sur 30 jours.'
                          : 'View active streak, best run, and your 30-day logging heatmap.'}
                      </p>
                      <button
                        type="button"
                        aria-label={lang === 'fr' ? 'Débloquer le calendrier 30 jours PRO' : 'Unlock 30-Day Heatmap'}
                        onClick={() => onRequestUpgrade?.(lang === 'fr' ? 'Calendrier 30 jours PRO' : '30-Day Heatmap & Streak')}
                        className="min-h-[36px] px-3 py-1 rounded-xl bg-[#D9A036]/15 border border-[#D9A036]/40 text-[#F5D076] text-xs font-bold inline-flex items-center gap-1 shrink-0"
                      >
                        <Lock className="w-3 h-3" aria-hidden="true" />
                        <span>{lang === 'fr' ? 'Débloquer' : 'Unlock'}</span>
                      </button>
                    </div>
                  )}
                </section>
              </div>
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
              className="w-full min-h-[44px] px-4 py-2.5 rounded-2xl bg-[#121619] hover:bg-[#191F24] border border-white/[0.08] text-xs font-bold text-[#CBD5E1] flex items-center justify-between gap-2 transition-colors"
            >
              <span>
                {showDetails
                  ? t('insights_hide_details_macros')
                  : t('insights_show_details_macros')}
              </span>
              {showDetails ? (
                <ChevronUp className="w-4 h-4 text-[#94A3B8] shrink-0" />
              ) : (
                <ChevronDown className="w-4 h-4 text-[#94A3B8] shrink-0" />
              )}
            </button>

            {showDetails && (
              <div data-testid="insights-details-panel" className="space-y-3">
                {/* Logged-only truthfulness note */}
                <section
                  data-testid="insights-macros-card"
                  className="bg-[#121619] border border-white/[0.08] rounded-2xl p-4 space-y-2"
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-2 tabular-nums">
                    <div>
                      <p className="text-xs font-semibold text-[#94A3B8]">
                        {windowDaysCount === 1
                          ? t('insights_logged_total_today')
                          : t('insights_avg_per_logged_day', { days: loggedDaysCount })}
                      </p>
                      <p className="font-display text-lg font-extrabold text-[#F8FAFC] mt-0.5">
                        ~{displayCalories.toLocaleString('en-US')} kcal
                        <span className="font-sans text-xs font-medium text-[#94A3B8] ml-1.5">
                          ({t('insights_logged_estimate_label')})
                        </span>
                      </p>
                    </div>
                  </div>
                  <p
                    data-testid="weekly-insight-denominator"
                    className="text-xs font-semibold text-[#CBD5E1] tabular-nums"
                  >
                    {weeklyInsight.denominatorText}
                  </p>
                  <p
                    data-testid="insights-logged-only-note"
                    className="text-xs text-[#94A3B8] leading-relaxed"
                  >
                    {t('insights_logged_only_note')}
                  </p>
                </section>

                {/* Incomplete / Unknown Ingredient Disclosure */}
                {weeklyInsight.unknownIngredientMealsCount > 0 && (
                  <section
                    data-testid="incomplete-data-banner"
                    className="bg-[#1B1610] border border-[#F59E0B]/40 rounded-2xl p-4 flex items-start gap-3"
                  >
                    <div className="p-2 rounded-xl bg-[#F59E0B]/15 text-[#FBBF24] shrink-0 mt-0.5">
                      <Info className="w-4 h-4" />
                    </div>
                    <div className="space-y-1 text-xs leading-relaxed">
                      <h2 className="font-bold text-[#FEF3C7]">
                        {t('insights_incomplete_data_title')}
                      </h2>
                      <p className="text-[#FDE68A]/85">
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
                  className="bg-[#121619] border border-white/[0.08] rounded-2xl p-4 space-y-2"
                >
                  <div className="flex items-center gap-1.5 text-xs font-bold text-[#CBD5E1]">
                    <HelpCircle className="w-4 h-4 text-[#94A3B8] shrink-0" />
                    <span>{t('insights_why_seeing_this')}</span>
                  </div>
                  <ul className="space-y-1.5 text-xs text-[#94A3B8] leading-relaxed list-disc pl-4">
                    {weeklyInsight.whyAmISeeingThis.map((bullet, idx) => (
                      <li key={idx}>{bullet}</li>
                    ))}
                  </ul>
                </section>
              </div>
            )}
          </div>
        )}

        <p
          data-testid="medical-disclaimer"
          className="text-[11px] text-[#7F8EA0] text-center leading-relaxed px-2"
        >
          {lang === 'fr' ? COACHING_DISCLAIMER_FR : COACHING_DISCLAIMER}
        </p>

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
