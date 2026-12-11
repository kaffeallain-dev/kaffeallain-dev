import React, { useState, useEffect, useMemo } from 'react';
import { useData } from '../../../context/DataContext';
import {
  BarChart,
  Bar,
  XAxis,
  Tooltip,
  ResponsiveContainer,
  Cell
} from 'recharts';
import {
  ArrowRight,
  Utensils,
  ChevronDown,
  ChevronUp,
  Check,
  CheckCircle2,
  Calendar,
  Info,
  HelpCircle,
  Leaf,
  Lightbulb,
  Flame,
  Droplets,
  TrendingUp
} from 'lucide-react';
import { format, subDays } from 'date-fns';
import { fr, enUS } from 'date-fns/locale';
import { ConsumptionRecord, FoodItemTemplate, UserProfile } from '../../../types';
import {
  RecommendationEngine,
  InsightTimeWindow
} from '../../../lib/RecommendationEngine';
import { commonFoods } from '../../../data/foodDatabase';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { useI18n } from '../../../lib/i18n';

type GoalType = NonNullable<UserProfile['primaryGoal']>;
type AppLanguage = 'en' | 'fr';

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
  /** Optional deterministic timestamp for tests. */
  now?: Date | number;
}

type LocalPatternGroup = 'stew' | 'heritage_swallow' | 'grilled' | 'staple_general';

interface LocalFoodInsightContent {
  group: LocalPatternGroup;
  title: string;
  subtitle: string;
  bullets: string[];
  mindfulTip: string;
}

const STEW_KEYWORDS = ['stew', 'sauce tomate', 'spaghetti', 'rice and stew', 'poulet dg', 'mbongo', 'ragoût'];
const SWALLOW_LEAFY_KEYWORDS = ['eru', 'ndole', 'ndolé', 'fufu', 'garri', 'achu', 'taro', 'okok', 'koki', 'egusi', 'bobolo', 'miondo'];
const GRILLED_KEYWORDS = ['soya', 'suya', 'fish', 'poisson', 'brais', 'grilled', 'roast', 'grill'];

const HEAVY_OILY_KEYWORDS = [
  'fried', 'frit', 'beignet', 'puff', 'eru', 'ndole', 'ndolé', 'achu',
  'poulet dg', 'stew', 'sauce', 'oil', 'huile', 'shawarma', 'burger',
  'chips', 'frites', 'koki', 'okok', 'egusi', 'fufu', 'garri', 'indomie', 'spaghetti'
];
const SUGARY_DRINK_KEYWORDS = [
  'soda', 'coca', 'cola', 'fanta', 'sprite', 'juice', 'jus', 'malta',
  'energy drink', 'soft drink', 'boisson sucr', 'sweet', 'sucr', 'biscuit',
  'cake', 'gâteau', 'donut', 'milkshake', 'ice cream', 'malt'
];

interface DigestionRecoveryGuidance {
  title: string;
  intro: string;
  tips: string[];
  hasRichMeals: boolean;
  hasSweetDrinks: boolean;
}

function buildDigestionRecoveryGuidance(
  windowLogs: ConsumptionRecord[],
  explicitGoal: GoalType | undefined,
  lang: AppLanguage
): DigestionRecoveryGuidance | null {
  if (windowLogs.length === 0) return null;

  let hasRichMeals = false;
  let hasSweetDrinks = false;

  for (const meal of windowLogs) {
    const lower = meal.name.toLowerCase();
    const calories = Number(meal.calories) || 0;
    const fat = Number(meal.fat) || 0;
    if (
      HEAVY_OILY_KEYWORDS.some(k => lower.includes(k)) ||
      calories >= 650 ||
      fat >= 24
    ) {
      hasRichMeals = true;
    }
    if (SUGARY_DRINK_KEYWORDS.some(k => lower.includes(k))) {
      hasSweetDrinks = true;
    }
  }

  if (!hasRichMeals && !hasSweetDrinks) return null;

  const isLoseWeight = explicitGoal === 'Lose Weight';

  const title =
    lang === 'fr'
      ? 'Conseil d’Équilibre & Digestion'
      : 'Gentle Balance & Digestion Tip';

  const intro =
    hasRichMeals && hasSweetDrinks
      ? lang === 'fr'
        ? 'Vous avez eu quelques plats plus riches ou boissons sucrées récemment. Pour vous sentir plus léger et soutenir une digestion douce :'
        : 'You’ve had a few richer meals or sweet drinks recently. To feel lighter and support smooth digestion:'
      : hasSweetDrinks
      ? lang === 'fr'
        ? 'Quelques boissons ou encas sucrés apparaissent dans vos repas récents. Pour garder une énergie stable et une bonne hydratation :'
        : 'Sweet drinks or treats showed up in your recent logs. For steadier comfort and hydration:'
      : lang === 'fr'
      ? 'Vous avez savouré des plats locaux copieux ou en sauce récemment. Pour un bon confort digestif :'
      : 'You’ve enjoyed a few hearty or richer local meals recently. To feel lighter and support smooth digestion:';

  const tips =
    lang === 'fr'
      ? [
          'Buvez un grand verre d’eau fraîche ou une infusion tiède gingembre-citron pour hydrater et apaiser la digestion.',
          'Accompagnez votre prochain repas de fruits locaux hydratants (papaye, pastèque) ou de légumes vapeur (waterleaf, chou).',
          'Faites une marche tranquille de 15 minutes après le repas pour digérer plus confortablement.',
          isLoseWeight
            ? 'Alléger légèrement la portion suivante ou choisir de l’eau plate à la place des boissons sucrées accompagne naturellement votre rythme de perte de poids.'
            : 'Alléger la portion suivante ou privilégier l’eau plate aide à garder un bon niveau de confort sans lourdeur.'
        ]
      : [
          'Drink a full glass of water or warm ginger-lemon water to refresh hydration and support smooth digestion.',
          'Pair your next meal with hydrating local fruit (pawpaw, watermelon) or steamed greens (waterleaf, cabbage).',
          'Take a relaxed 15-minute walk after eating to help heavier meals settle comfortably.',
          isLoseWeight
            ? 'Keeping your next portion slightly lighter or choosing plain water over sweet drinks fits naturally with your weight loss pace.'
            : 'Choosing a lighter next portion or plain water helps keep energy steady and comfortable.'
        ];

  return { title, intro, tips, hasRichMeals, hasSweetDrinks };
}

function buildLocalFoodInsight(
  windowLogs: ConsumptionRecord[],
  matchedMealsCount: number,
  explicitGoal: GoalType | undefined,
  lang: AppLanguage
): LocalFoodInsightContent | null {
  // Never fabricate food-pattern guidance when no meals are logged or all logged meals have unknown ingredients
  if (windowLogs.length === 0 || matchedMealsCount === 0) return null;

  let stewCount = 0;
  let swallowCount = 0;
  let grilledCount = 0;

  for (const meal of windowLogs) {
    const lower = meal.name.toLowerCase();
    if (STEW_KEYWORDS.some(k => lower.includes(k))) stewCount += 1;
    if (SWALLOW_LEAFY_KEYWORDS.some(k => lower.includes(k))) swallowCount += 1;
    if (GRILLED_KEYWORDS.some(k => lower.includes(k))) grilledCount += 1;
  }

  const isLoseWeight = explicitGoal === 'Lose Weight';
  const isBuildMuscle = explicitGoal === 'Build Muscle';

  if (stewCount > 0 && stewCount >= swallowCount && stewCount >= grilledCount) {
    return {
      group: 'stew',
      title: lang === 'fr' ? 'Repère Cuisine Locale' : 'Local Food Insight',
      subtitle:
        lang === 'fr'
          ? isLoseWeight
            ? 'Plats en sauce & perte de poids'
            : 'Plats en sauce du quotidien'
          : isLoseWeight
          ? 'Stew-Based Meals & Weight Loss'
          : 'Stew-Based Meals',
      bullets:
        lang === 'fr'
          ? [
              'Égouttez l’excès d’huile de la sauce — économise ~100–150 kcal par assiette.',
              'Ajoutez des légumes locaux — waterleaf, chou ou légumes verts calent pour moins de calories.',
              'Repère de portion — visez 1 louche de riz ou de spaghettis accompagnée de sauce.'
            ]
          : [
              'Skim excess stew oil — saves ~100–150 kcal per plate.',
              'Add local greens — waterleaf, cabbage, or greens fill you up on fewer calories.',
              'Portion awareness — aim for 1 ladle of rice or spaghetti paired with stew.'
            ],
      mindfulTip:
        lang === 'fr'
          ? 'Astuce pratique : ajouter 2 cuillères de légumes vapeur allège l’assiette sans réduire son volume !'
          : 'Mindful Tip: Adding 2 spoons of steamed greens cuts overall calories without reducing your plate size!'
    };
  }

  if (swallowCount > 0 && swallowCount >= grilledCount) {
    return {
      group: 'heritage_swallow',
      title: lang === 'fr' ? 'Repère Cuisine Locale' : 'Local Food Insight',
      subtitle:
        lang === 'fr'
          ? isLoseWeight
            ? 'Plats traditionnels, feuilles & satiété'
            : 'Sauces feuilles & accompagnements locaux'
          : isLoseWeight
          ? 'Heritage Leafy Plates & Weight Loss'
          : 'Leafy Stews & Local Swallows',
      bullets:
        lang === 'fr'
          ? [
              'Servez au cœur des feuilles — laisser l’huile flottante en surface économise ~120–180 kcal.',
              'Gardez vos protéines — poisson fumé, bœuf ou écrevisses prolongent la satiété.',
              'Accompagnement équilibré — privilégiez 1 boule de fufu, du plantain bouilli ou du miondo.'
            ]
          : [
              'Scoop from the leafy middle — leaving floating palm oil behind saves ~120–180 kcal.',
              'Keep your protein — smoked fish, beef, or crayfish help you stay full longer.',
              'Balanced pairing — stick to 1 wrap of fufu, boiled plantain, or miondo alongside rich sauces.'
            ],
      mindfulTip:
        lang === 'fr'
          ? 'Astuce pratique : associer une sauce riche en huile ou arachide à un accompagnement bouilli plutôt que frit allège naturellement le repas.'
          : 'Mindful Tip: Pairing rich peanut or palm-oil stews with boiled plantain or miondo instead of fried sides naturally trims excess oil.'
    };
  }

  if (grilledCount > 0) {
    return {
      group: 'grilled',
      title: lang === 'fr' ? 'Repère Cuisine Locale' : 'Local Food Insight',
      subtitle:
        lang === 'fr'
          ? isBuildMuscle
            ? 'Grillades locales & apport protéiné'
            : 'Grillades & assiettes protéinées'
          : isBuildMuscle
          ? 'Grilled Plates & Protein Balance'
          : 'Grilled Fish & Soya Plates',
      bullets:
        lang === 'fr'
          ? [
              'Conservez oignons crus, tomates et piment — beaucoup de fraîcheur et de fibres pour très peu de calories.',
              'Attention aux boissons sucrées — l’eau fraîche ou le bissap non sucré évitent ~150+ kcal liquides.',
              'Équilibrez le féculent — un demi-pain ou du plantain braisé accompagne bien la grillade.'
            ]
          : [
              'Keep raw onions, tomatoes, and pepper — high crunch and fiber for minimal calories.',
              'Watch sweet drinks — cold water or unsweetened bissap skips ~150+ liquid calories.',
              'Balance the side — half a baguette or roasted plantain pairs well with grilled protein.'
            ],
      mindfulTip:
        lang === 'fr'
          ? 'Astuce pratique : les grillades locales (soya, poisson braisé) calent durablement lorsqu’elles sont servies avec des légumes croquants.'
          : 'Mindful Tip: Local grilled dishes like soya and roasted fish keep fullness steady when paired with crisp onions and greens.'
    };
  }

  return {
    group: 'staple_general',
    title: lang === 'fr' ? 'Repère Cuisine Locale' : 'Local Food Insight',
    subtitle:
      lang === 'fr'
        ? 'Habitudes sur vos repas enregistrés'
        : 'Everyday Local Meal Patterns',
    bullets:
      lang === 'fr'
        ? [
            'L’huile de cuisson concentre vite les calories — une cuillère en moins allège l’assiette sans perdre le goût.',
            'Associez féculent + protéine (œuf, poisson, haricots) pour une énergie plus stable.',
            'Ajouter une portion de légumes locaux augmente le volume rassasiant de l’assiette.'
          ]
        : [
            'Cooking oil concentrates calories quickly — 1 less spoonful lightens a plate without losing flavor.',
            'Pair starches with protein (egg, fish, or beans) for steadier fullness between meals.',
            'Adding local greens increases plate volume and fiber without heavy extra calories.'
          ],
    mindfulTip:
      lang === 'fr'
        ? 'Astuce pratique : ajouter 2 cuillères de légumes vapeur allège l’assiette sans réduire son volume !'
        : 'Mindful Tip: Adding 2 spoons of steamed greens cuts overall calories without reducing your plate size!'
  };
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

function getEncouragementHeadline(
  loggedDaysCount: number,
  windowDays: number,
  lang: AppLanguage
): string {
  if (loggedDaysCount === 0) {
    return lang === 'fr'
      ? 'Prêt à démarrer votre rythme en douceur ?'
      : 'Ready to start your logging rhythm?';
  }
  if (windowDays === 1) {
    return lang === 'fr'
      ? 'Belle régularité aujourd’hui !'
      : 'Nice start logging today!';
  }
  if (loggedDaysCount >= Math.ceil(windowDays * 0.6)) {
    return lang === 'fr'
      ? 'Belle constance sur votre habitude !'
      : 'Steady momentum on your logging habit!';
  }
  return lang === 'fr'
    ? 'Bon début sur votre habitude !'
    : 'Good start on your logging habit!';
}

function getMacroHints(
  carbsPct: number,
  proteinPct: number,
  fatPct: number,
  windowLogs: ConsumptionRecord[],
  lang: AppLanguage
): { carbs: string; protein: string; fat: string } {
  const namesLower = windowLogs.map(m => m.name.toLowerCase()).join(' ');
  const hasRicePasta =
    namesLower.includes('rice') ||
    namesLower.includes('riz') ||
    namesLower.includes('spaghetti') ||
    namesLower.includes('pasta') ||
    namesLower.includes('indomie');

  const carbs =
    lang === 'fr'
      ? hasRicePasta
        ? 'Base d’énergie (Riz & Pâtes)'
        : 'Base d’énergie locale'
      : hasRicePasta
      ? 'Energy Base (Rice & Pasta)'
      : 'Local Energy Base';

  const protein =
    proteinPct < 18
      ? lang === 'fr'
        ? 'Ajoutez poisson ou œuf pour rester calé'
        : 'Aim for more fish or egg to stay full'
      : lang === 'fr'
      ? 'Bon soutien de satiété'
      : 'Solid fullness support';

  const fat =
    fatPct >= 34
      ? lang === 'fr'
        ? 'Sauces riches en huile'
        : 'Richer oil/sauce share'
      : lang === 'fr'
      ? 'Usage d’huile modéré'
      : 'Moderate oil use';

  return { carbs, protein, fat };
}

export function InsightsView({ onLogFood, now }: InsightsViewProps) {
  const { allConsumptions = [], settings = { id: 'default', dailyGoal: 2000 } } = useData() || {};
  const { t, lang } = useI18n();
  const dateLocale = lang === 'fr' ? fr : enUS;
  const prefersReducedMotion = usePrefersReducedMotion();

  const [timeWindow, setTimeWindow] = useState<InsightTimeWindow>('7d');
  // Details & evidence panel collapsed by default on mobile for calm clarity
  const [showDetails, setShowDetails] = useState(false);
  const [showFeedbackBanner, setShowFeedbackBanner] = useState(false);
  const [lastLoggedFood, setLastLoggedFood] = useState<string | null>(null);

  const referenceNowTs = now instanceof Date ? now.getTime() : typeof now === 'number' ? now : Date.now();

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

  const todayStr = format(new Date(referenceNowTs), 'yyyy-MM-dd');
  const todayLogs = useMemo(
    () => safeConsumptions.filter(c => format(new Date(c.timestamp), 'yyyy-MM-dd') === todayStr),
    [safeConsumptions, todayStr]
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

  // Core grounded summary computation (logged entries only; zero daily calorie target comparisons)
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

  // Strictly filtered logs within the active window
  const windowDaysCount = timeWindow === 'today' ? 1 : timeWindow === '14d' ? 14 : 7;
  const windowLogs = useMemo(() => {
    const validDates = new Set(
      Array.from({ length: windowDaysCount }, (_, i) =>
        format(subDays(new Date(referenceNowTs), i), 'yyyy-MM-dd')
      )
    );
    return safeConsumptions.filter(rec =>
      validDates.has(format(new Date(rec.timestamp), 'yyyy-MM-dd'))
    );
  }, [safeConsumptions, windowDaysCount, referenceNowTs]);

  // Plain, scannable mobile headline (e.g., "You logged 4 meals over 3 days")
  const plainHeadline = useMemo(() => {
    if (weeklyInsight.loggedMealsCount === 0) {
      return t('insights_plain_headline_empty', {
        window: weeklyInsight.windowLabel.toLowerCase()
      });
    }
    const mealUnit =
      weeklyInsight.loggedMealsCount === 1 ? t('unit_meal') : t('unit_meals');
    if (weeklyInsight.windowDays === 1) {
      return t('insights_plain_headline_today', {
        meals: weeklyInsight.loggedMealsCount,
        mealUnit
      });
    }
    const dayUnit =
      weeklyInsight.loggedDaysCount === 1
        ? t('insights_day_singular')
        : t('insights_day_plural');
    return t('insights_plain_headline_multi', {
      meals: weeklyInsight.loggedMealsCount,
      mealUnit,
      days: weeklyInsight.loggedDaysCount,
      dayUnit
    });
  }, [weeklyInsight, t]);

  // Logged estimates for the active window
  const displayCalories =
    weeklyInsight.windowDays === 1
      ? weeklyInsight.totalCalories
      : weeklyInsight.avgLoggedDayCalories ?? 0;
  const avgPerMealCalories =
    weeklyInsight.loggedMealsCount > 0
      ? Math.round(weeklyInsight.totalCalories / weeklyInsight.loggedMealsCount)
      : 0;
  const displayProtein =
    weeklyInsight.windowDays === 1
      ? weeklyInsight.totalProtein
      : weeklyInsight.avgLoggedDayProtein ?? 0;
  const displayCarbs =
    weeklyInsight.windowDays === 1
      ? weeklyInsight.totalCarbs
      : weeklyInsight.avgLoggedDayCarbs ?? 0;
  const displayFat =
    weeklyInsight.windowDays === 1
      ? weeklyInsight.totalFat
      : weeklyInsight.avgLoggedDayFat ?? 0;

  const avgMealProtein =
    weeklyInsight.loggedMealsCount > 0
      ? Math.round(weeklyInsight.totalProtein / weeklyInsight.loggedMealsCount)
      : 0;
  const avgMealCarbs =
    weeklyInsight.loggedMealsCount > 0
      ? Math.round(weeklyInsight.totalCarbs / weeklyInsight.loggedMealsCount)
      : 0;
  const avgMealFat =
    weeklyInsight.loggedMealsCount > 0
      ? Math.round(weeklyInsight.totalFat / weeklyInsight.loggedMealsCount)
      : 0;

  const totalMacroGrams = Math.max(1, displayProtein + displayCarbs + displayFat);
  const carbsPct =
    weeklyInsight.loggedMealsCount > 0 ? Math.round((displayCarbs / totalMacroGrams) * 100) : 0;
  const proteinPct =
    weeklyInsight.loggedMealsCount > 0 ? Math.round((displayProtein / totalMacroGrams) * 100) : 0;
  const fatPct =
    weeklyInsight.loggedMealsCount > 0 ? Math.max(0, 100 - carbsPct - proteinPct) : 0;

  const macroHints = useMemo(
    () => getMacroHints(carbsPct, proteinPct, fatPct, windowLogs, lang),
    [carbsPct, proteinPct, fatPct, windowLogs, lang]
  );

  // Last 7 days timeline & chart data (unlogged days explicitly unknown, never 0 kcal)
  const last7Days = useMemo(() => {
    return Array.from({ length: 7 }, (_, i) => {
      const d = subDays(new Date(referenceNowTs), 6 - i);
      return {
        date: d,
        dateStr: format(d, 'yyyy-MM-dd'),
        label: format(d, 'EEE', { locale: dateLocale }),
        isToday: i === 6
      };
    });
  }, [dateLocale, referenceNowTs]);

  const calorieData = useMemo(() => {
    return last7Days.map(day => {
      const dayItems = safeConsumptions.filter(
        c => format(new Date(c.timestamp), 'yyyy-MM-dd') === day.dateStr
      );
      const isLoggedDay = dayItems.length > 0;
      const cals = isLoggedDay
        ? Math.round(dayItems.reduce((sum, item) => sum + (Number(item.calories) || 0), 0))
        : 0;
      return {
        name: day.label,
        dateStr: day.dateStr,
        calories: cals,
        isLoggedDay,
        mealCount: dayItems.length,
        isToday: day.isToday
      };
    });
  }, [last7Days, safeConsumptions]);

  const activeDays7d = useMemo(() => calorieData.filter(d => d.isLoggedDay), [calorieData]);
  const daysWithData7d = activeDays7d.length;
  const unloggedDays7d = Math.max(0, 7 - daysWithData7d);
  const avgWeeklyCalories7d =
    daysWithData7d > 0
      ? Math.round(activeDays7d.reduce((sum, d) => sum + d.calories, 0) / daysWithData7d)
      : null;

  // Top logged dishes within the selected time window
  const topLoggedDishes = useMemo(() => {
    const counts = new Map<string, { name: string; count: number; totalCalories: number }>();
    for (const rec of windowLogs) {
      const key = rec.name.trim().toLowerCase();
      const existing = counts.get(key);
      if (existing) {
        existing.count += 1;
        existing.totalCalories += Number(rec.calories) || 0;
      } else {
        counts.set(key, {
          name: rec.name.trim(),
          count: 1,
          totalCalories: Number(rec.calories) || 0
        });
      }
    }
    return Array.from(counts.values())
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
      .slice(0, 5);
  }, [windowLogs]);

  // Natural Cameroonian human-friendly summary paragraph (strictly respects goal non-leakage & unknown-day honesty)
  const naturalSummaryText = useMemo(() => {
    if (weeklyInsight.loggedMealsCount === 0) {
      return weeklyInsight.missingInfoText || weeklyInsight.summary;
    }

    // When all logged meals are unknown/custom, keep the honest missing-info summary
    if (weeklyInsight.matchedMealsCount === 0 && weeklyInsight.missingInfoText) {
      return weeklyInsight.missingInfoText;
    }

    const distinctDishNames = topLoggedDishes.slice(0, 2).map(d => d.name);
    const dishesText =
      distinctDishNames.length === 2
        ? `${distinctDishNames[0]} & ${distinctDishNames[1]}`
        : distinctDishNames[0] || (lang === 'fr' ? 'vos plats' : 'your meals');

    if (timeWindow === 'today') {
      return lang === 'fr'
        ? `Aujourd’hui vous avez enregistré ${weeklyInsight.loggedMealsCount} ${
            weeklyInsight.loggedMealsCount === 1 ? 'repas' : 'repas'
          } (${dishesText}), pour ~${weeklyInsight.totalCalories} kcal enregistrées. Ajoutez vos prochains repas du jour quand vous êtes prêt — les repas non enregistrés restent inconnus.`
        : `Today you logged ${weeklyInsight.loggedMealsCount} ${
            weeklyInsight.loggedMealsCount === 1 ? 'meal' : 'meals'
          } (${dishesText}), totaling ~${weeklyInsight.totalCalories} logged kcal. Log your next meal whenever you’re ready—unlogged meals remain unknown and are never penalized.`;
    }

    const goalLine =
      weeklyInsight.explicitGoal === 'Lose Weight'
        ? lang === 'fr'
          ? ' Suivre la cuisine locale est votre plus grand pas vers une perte de poids naturelle !'
          : ' Tracking local food is your biggest step toward natural weight loss!'
        : '';

    if (timeWindow === '14d') {
      return lang === 'fr'
        ? `Sur 14 jours, vous avez enregistré ${weeklyInsight.loggedMealsCount} repas (${dishesText}), avec une moyenne d’environ ~${avgPerMealCalories} kcal par repas.${goalLine} Les jours non enregistrés ne sont pas pénalisés — chaque repas suivi renforce vos repères.`
        : `Across 14 days, you logged ${weeklyInsight.loggedMealsCount} meals including ${dishesText}, averaging ~${avgPerMealCalories} kcal per meal.${goalLine} Unlogged days aren’t penalized—every meal you track builds your awareness.`;
    }

    return lang === 'fr'
      ? `Vous avez enregistré ${weeklyInsight.loggedMealsCount} ${
          weeklyInsight.loggedMealsCount === 1 ? 'plat local' : 'plats locaux'
        } : ${dishesText}. Vos repas font en moyenne ~${avgPerMealCalories} kcal.${goalLine} Les jours non enregistrés ne sont pas pénalisés — chaque repas suivi renforce vos repères.`
      : `You logged ${weeklyInsight.loggedMealsCount} ${
          weeklyInsight.loggedMealsCount === 1 ? 'classic meal' : 'classic meals'
        }: ${dishesText}. Your meals averaged ~${avgPerMealCalories} kcal.${goalLine} Unlogged days aren’t penalized—every meal you track builds your awareness.`;
  }, [weeklyInsight, topLoggedDishes, timeWindow, avgPerMealCalories, lang]);

  const localFoodInsight = useMemo(
    () =>
      buildLocalFoodInsight(
        windowLogs,
        weeklyInsight.matchedMealsCount,
        weeklyInsight.explicitGoal,
        lang
      ),
    [windowLogs, weeklyInsight.matchedMealsCount, weeklyInsight.explicitGoal, lang]
  );

  // Calm digestion & balance guidance triggered by richer/oily meals or sugary drinks (no target comparisons, no shaming)
  const digestionGuidance = useMemo(
    () =>
      buildDigestionRecoveryGuidance(
        windowLogs,
        weeklyInsight.explicitGoal,
        lang
      ),
    [windowLogs, weeklyInsight.explicitGoal, lang]
  );

  // Today-specific sorted meals & gentle next-meal balance note
  const todaySortedMeals = useMemo(() => {
    return [...todayLogs].sort((a, b) => b.timestamp - a.timestamp);
  }, [todayLogs]);

  const todayBalanceTip = useMemo(() => {
    if (todaySortedMeals.length === 0) {
      return lang === 'fr'
        ? 'Enregistrez votre premier repas du jour quand vous êtes prêt — une simple photo ou recherche rapide suffit.'
        : 'Log your first meal today whenever you’re ready—a quick snap or staple search is all it takes.';
    }
    const hasSweetToday = todaySortedMeals.some(m =>
      SUGARY_DRINK_KEYWORDS.some(k => m.name.toLowerCase().includes(k))
    );
    if (hasSweetToday) {
      return lang === 'fr'
        ? 'Piste pour la suite : privilégiez l’eau fraîche ou le gingembre-citron tiède pour le reste de la journée.'
        : 'Next-meal cue: stick to plain cold water or warm ginger-lemon water for the rest of the day.';
    }
    if (proteinPct < 18) {
      return lang === 'fr'
        ? 'Piste pour le prochain repas : ajoutez un œuf, du poisson ou des haricots avec des légumes verts pour prolonger la satiété.'
        : 'Next-meal cue: adding egg, fish, or beans alongside greens will help keep fullness steady.';
    }
    return lang === 'fr'
      ? 'Piste pour le prochain repas : un bon verre d’eau et une portion de légumes locaux complètent bien votre journée.'
      : 'Next-meal cue: a glass of water and a side of local greens or pawpaw will balance out today smoothly.';
  }, [todaySortedMeals, proteinPct, lang]);

  // 14-day two-week consistency trend (Week 1 = days 8-14 ago, Week 2 = last 7 days; logged days only, never 0 kcal)
  const twoWeekTrend = useMemo(() => {
    const week1Dates = Array.from({ length: 7 }, (_, i) =>
      format(subDays(new Date(referenceNowTs), 13 - i), 'yyyy-MM-dd')
    );
    const week2Dates = Array.from({ length: 7 }, (_, i) =>
      format(subDays(new Date(referenceNowTs), 6 - i), 'yyyy-MM-dd')
    );
    const loggedDateSet = new Set(
      safeConsumptions.map(c => format(new Date(c.timestamp), 'yyyy-MM-dd'))
    );
    const week1Days = week1Dates.map(d => ({ dateStr: d, logged: loggedDateSet.has(d) }));
    const week2Days = week2Dates.map(d => ({ dateStr: d, logged: loggedDateSet.has(d) }));
    const week1LoggedCount = week1Days.filter(d => d.logged).length;
    const week2LoggedCount = week2Days.filter(d => d.logged).length;
    const total14Logged = week1LoggedCount + week2LoggedCount;

    let habitShiftNote: string;
    if (total14Logged === 0) {
      habitShiftNote =
        lang === 'fr'
          ? 'Aucun repas enregistré sur ces 14 jours — enregistrez un repas pour voir votre rythme sur deux semaines.'
          : 'No meals logged across these 14 days yet—log a meal to start seeing your two-week rhythm.';
    } else if (week2LoggedCount > week1LoggedCount) {
      habitShiftNote =
        lang === 'fr'
          ? `Belle progression : vous avez enregistré ${week2LoggedCount} jour(s) cette semaine contre ${week1LoggedCount} la semaine précédente.`
          : `Nice pickup: you logged ${week2LoggedCount} day(s) this week compared with ${week1LoggedCount} the week before.`;
    } else if (week2LoggedCount === week1LoggedCount) {
      habitShiftNote =
        lang === 'fr'
          ? `Rythme régulier : ${week2LoggedCount} jour(s) enregistré(s) sur chacune des deux semaines.`
          : `Steady consistency: ${week2LoggedCount} logged day(s) in each of the last two weeks.`;
    } else {
      habitShiftNote =
        lang === 'fr'
          ? `Vous avez enregistré ${week1LoggedCount} jour(s) la semaine précédente et ${week2LoggedCount} cette semaine. Les jours non enregistrés restent inconnus et ne sont jamais pénalisés.`
          : `You logged ${week1LoggedCount} day(s) last week and ${week2LoggedCount} so far this week. Unlogged days stay unknown and are never penalized.`;
    }

    return {
      week1Days,
      week2Days,
      week1LoggedCount,
      week2LoggedCount,
      total14Logged,
      habitShiftNote
    };
  }, [safeConsumptions, referenceNowTs, lang]);

  const headerProgressLabel = getHeaderProgressLabel(weeklyInsight.explicitGoal, lang);
  const encouragementHeadline = getEncouragementHeadline(
    weeklyInsight.loggedDaysCount,
    weeklyInsight.windowDays,
    lang
  );

  const motionProps = prefersReducedMotion
    ? {}
    : {
        initial: { opacity: 0, y: 8 },
        animate: { opacity: 1, y: 0 },
        transition: { duration: 0.18 }
      };

  return (
    <div
      data-testid="insights-view"
      data-reduced-motion={prefersReducedMotion ? 'true' : 'false'}
      className="min-h-full bg-[#08241A] text-emerald-50 px-4 sm:px-5 pt-6 pb-44 select-none"
    >
      <div className="max-w-2xl mx-auto space-y-5">
        {/* Header & Timeframe Navigation */}
        <header className="space-y-3.5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h1 className="text-2xl font-extrabold tracking-tight text-white">
                {t('insights_title')}
              </h1>
              <p className="text-sm text-emerald-200/80 font-medium">
                {t('insights_subtitle')}
              </p>
            </div>
            {onLogFood && (
              <button
                type="button"
                onClick={() => onLogFood()}
                className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[#0C3325] border border-emerald-700/70 text-[#34D399] text-xs font-bold hover:bg-[#134232] hover:text-white transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <Utensils className="w-3.5 h-3.5 text-[#34D399]" />
                <span>{t('log_food_btn')}</span>
              </button>
            )}
          </div>

          {/* Timeframe Segmented Navigation: Last 7 Days | Today | Last 14 Days */}
          <div
            data-testid="time-window-selector"
            role="group"
            aria-label={lang === 'fr' ? 'Période d’analyse' : 'Insight time window'}
            className="grid grid-cols-3 gap-1 bg-[#061B13] p-1 rounded-2xl border border-emerald-900/80"
          >
            {(
              [
                { id: '7d' as const, label: t('insights_window_7d') },
                { id: 'today' as const, label: t('insights_window_today') },
                { id: '14d' as const, label: t('insights_window_14d') }
              ]
            ).map(win => {
              const active = timeWindow === win.id;
              return (
                <button
                  key={win.id}
                  type="button"
                  data-testid={`window-btn-${win.id}`}
                  aria-pressed={active}
                  onClick={() => setTimeWindow(win.id)}
                  className={`min-h-[44px] px-2.5 py-2 rounded-xl text-xs font-bold transition-colors whitespace-nowrap truncate ${
                    active
                      ? 'bg-[#34D399] text-[#052016]'
                      : 'text-emerald-200/80 hover:text-white hover:bg-[#0C3325]'
                  }`}
                >
                  {win.label}
                </button>
              );
            })}
          </div>
        </header>

        {/* Live Meal Update Feedback Banner */}
        <AnimatePresence>
          {showFeedbackBanner && (
            <motion.div
              initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="bg-[#0C3325] border border-[#34D399]/50 text-white p-4 rounded-2xl flex items-center gap-3"
            >
              <div className="bg-[#34D399]/15 p-2 rounded-xl shrink-0">
                <CheckCircle2 className="w-5 h-5 text-[#34D399]" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-[#34D399] truncate">
                  {t('meal_logged_badge', { name: lastLoggedFood || '' })}
                </p>
                <p className="text-sm font-medium text-emerald-50">
                  {t('insight_change_desc', { name: lastLoggedFood || '' })}
                </p>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* SUMMARY HEADER CARD */}
        <motion.section
          {...motionProps}
          data-testid={weeklyInsight.loggedMealsCount === 0 ? 'insights-empty-today' : 'insights-hero-takeaway'}
          className="bg-[#0C3325] border border-emerald-800/70 rounded-3xl p-5 sm:p-6 space-y-4"
        >
          {/* Top Metadata Line (Clean Unboxed Typography) */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-bold text-[#34D399]">
              {headerProgressLabel}
            </span>
            <div className="flex items-center gap-2 text-emerald-200/85 tabular-nums">
              <span className="font-bold text-white">
                {weeklyInsight.loggedDaysCount}{' '}
                {weeklyInsight.loggedDaysCount === 1
                  ? lang === 'fr'
                    ? 'jour enregistré'
                    : 'Day Logged'
                  : lang === 'fr'
                  ? 'jours enregistrés'
                  : 'Days Logged'}
              </span>
              {weeklyInsight.explicitGoal && weeklyInsight.translatedGoal && (
                <>
                  <span aria-hidden="true">·</span>
                  <span
                    data-testid="weekly-insight-goal-badge"
                    className="font-semibold text-[#D9A036]"
                  >
                    {weeklyInsight.translatedGoal}
                  </span>
                </>
              )}
            </div>
          </div>

          {/* Truthful Plain Headline + Warm Encouragement */}
          <div className="space-y-1.5">
            <h2
              data-testid="weekly-insight-headline"
              className="text-xl sm:text-2xl font-extrabold tracking-tight text-white leading-snug text-balance"
            >
              {plainHeadline}
            </h2>
            <p className="text-sm font-semibold text-[#34D399]">
              {encouragementHeadline}
            </p>
            <p
              data-testid="weekly-insight-denominator"
              className="text-[11px] font-medium text-emerald-200/75 tabular-nums"
            >
              {weeklyInsight.denominatorText}
            </p>
          </div>

          {/* Logged Calorie Estimate Line (Logged entries only — zero target comparisons) */}
          {weeklyInsight.loggedMealsCount > 0 && (
            <p
              data-testid="insights-logged-estimate-line"
              className="text-sm font-bold text-[#D9A036] tabular-nums"
            >
              {t('insights_logged_estimate_label')}: ~{displayCalories} kcal
              {weeklyInsight.windowDays > 1
                ? lang === 'fr'
                  ? ' / jour enregistré'
                  : ' / logged day'
                : ''}
            </p>
          )}

          {/* Human-Friendly Cameroonian Narrative */}
          <div
            data-testid="insights-short-next-action"
            className="bg-[#08241A]/85 border border-emerald-800/60 rounded-2xl p-4 space-y-3"
          >
            <div
              data-testid={
                weeklyInsight.loggedMealsCount === 0
                  ? 'insights-missing-info'
                  : 'insights-no-recommendation-card'
              }
              className="space-y-3"
            >
              <p
                data-testid="weekly-insight-summary"
                className="text-xs sm:text-sm text-emerald-100/90 leading-relaxed"
              >
                {naturalSummaryText}
              </p>
              {onLogFood && (
                <button
                  type="button"
                  onClick={() => onLogFood()}
                  className="min-h-[44px] px-4 py-2 bg-[#34D399] hover:bg-emerald-300 active:scale-[0.98] text-[#052016] text-xs font-extrabold rounded-xl transition-all inline-flex items-center gap-1.5"
                >
                  <span>{t('log_food_btn')}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* TAB-SPECIFIC VISUAL BREAKDOWN: Today's Meals | 7-Day Rhythm | 14-Day 2-Week Trend */}
          {timeWindow === 'today' ? (
            <div data-testid="insights-today-meals-list" className="space-y-2.5 pt-1">
              <div className="flex items-center justify-between text-xs font-bold text-emerald-200/85">
                <span>{lang === 'fr' ? 'Repas enregistrés aujourd’hui' : 'Today’s logged meals'}</span>
                <span className="text-[#34D399] tabular-nums">
                  {todaySortedMeals.length}{' '}
                  {todaySortedMeals.length === 1 ? t('unit_meal') : t('unit_meals')}
                </span>
              </div>

              {todaySortedMeals.length > 0 ? (
                <ul className="space-y-2">
                  {todaySortedMeals.map(meal => (
                    <li
                      key={meal.id}
                      className="bg-[#08241A]/90 border border-emerald-800/70 rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-white truncate">{meal.name}</p>
                        <p className="text-[11px] text-emerald-200/75">
                          {meal.mealCategory}
                        </p>
                      </div>
                      <span className="text-xs font-bold text-[#34D399] tabular-nums shrink-0">
                        ~{Math.round(meal.calories)} kcal
                      </span>
                    </li>
                  ))}
                </ul>
              ) : null}

              <div
                data-testid="insights-today-balance-tip"
                className="bg-[#08241A] border border-[#34D399]/30 rounded-2xl px-3.5 py-2.5 text-xs text-emerald-100/90 leading-relaxed flex items-start gap-2"
              >
                <Lightbulb className="w-4 h-4 text-[#D9A036] shrink-0 mt-0.5" aria-hidden="true" />
                <span>{todayBalanceTip}</span>
              </div>
            </div>
          ) : timeWindow === '14d' ? (
            <div data-testid="insights-14d-trend-card" className="space-y-3 pt-1">
              <div className="flex items-center justify-between gap-2 text-xs font-bold">
                <span className="inline-flex items-center gap-1.5 text-[#34D399]">
                  <TrendingUp className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{lang === 'fr' ? 'Tendance sur 2 semaines' : 'Two-week consistency trend'}</span>
                </span>
                <span data-testid="insights-habit-status" className="text-white tabular-nums">
                  {lang === 'fr'
                    ? `${weeklyInsight.loggedDaysCount} jours sur 14 enregistrés`
                    : `${weeklyInsight.loggedDaysCount} of 14 days logged`}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {/* Week 1 (Prior 7 days) */}
                <div className="bg-[#08241A]/90 border border-emerald-800/70 rounded-2xl p-3 space-y-2">
                  <div className="flex items-center justify-between text-[11px] font-bold">
                    <span className="text-emerald-200/80">
                      {lang === 'fr' ? 'Semaine 1 (J-14 à J-8)' : 'Week 1 (Days 8–14 ago)'}
                    </span>
                    <span className="text-white tabular-nums">
                      {twoWeekTrend.week1LoggedCount}/7
                    </span>
                  </div>
                  <div className="grid grid-cols-7 gap-1">
                    {twoWeekTrend.week1Days.map(d => (
                      <span
                        key={d.dateStr}
                        className={`h-2.5 rounded-full ${
                          d.logged ? 'bg-[#34D399]/75' : 'bg-emerald-950 border border-emerald-800/70'
                        }`}
                        aria-hidden="true"
                      />
                    ))}
                  </div>
                </div>

                {/* Week 2 (Last 7 days) */}
                <div className="bg-[#08241A]/90 border border-emerald-800/70 rounded-2xl p-3 space-y-2">
                  <div className="flex items-center justify-between text-[11px] font-bold">
                    <span className="text-emerald-200/80">
                      {lang === 'fr' ? 'Semaine 2 (7 derniers j.)' : 'Week 2 (Last 7 days)'}
                    </span>
                    <span className="text-[#34D399] tabular-nums">
                      {twoWeekTrend.week2LoggedCount}/7
                    </span>
                  </div>
                  <div className="grid grid-cols-7 gap-1">
                    {twoWeekTrend.week2Days.map(d => (
                      <span
                        key={d.dateStr}
                        className={`h-2.5 rounded-full ${
                          d.logged ? 'bg-[#34D399]' : 'bg-emerald-950 border border-emerald-800/70'
                        }`}
                        aria-hidden="true"
                      />
                    ))}
                  </div>
                </div>
              </div>

              <p className="text-xs text-emerald-100/90 leading-relaxed">
                {twoWeekTrend.habitShiftNote}
              </p>
            </div>
          ) : (
            /* Visual 7-Day Timeline (Checkmark on Logged Days, Muted Placeholder Dot on Unlogged Days) */
            <div data-testid="insights-7day-timeline" className="space-y-2.5 pt-1">
              <div className="grid grid-cols-7 gap-1.5">
                {calorieData.map(day => (
                  <div
                    key={day.dateStr}
                    className="flex flex-col items-center gap-1.5"
                    aria-label={
                      day.isLoggedDay
                        ? `${day.name}: ${day.mealCount} ${lang === 'fr' ? 'repas enregistré(s)' : 'logged'}`
                        : `${day.name}: ${lang === 'fr' ? 'Non enregistré' : 'Not logged'}`
                    }
                  >
                    <div
                      className={`w-9 h-9 rounded-full flex items-center justify-center transition-colors ${
                        day.isLoggedDay
                          ? 'bg-[#34D399]/20 border border-[#34D399] text-[#34D399]'
                          : 'bg-[#08241A] border border-dashed border-emerald-700/70 text-emerald-700'
                      }`}
                    >
                      {day.isLoggedDay ? (
                        <Check className="w-4 h-4 stroke-[2.75]" />
                      ) : (
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-700/80" aria-hidden="true" />
                      )}
                    </div>
                    <span
                      className={`text-[11px] font-semibold ${
                        day.isToday ? 'text-white' : 'text-emerald-200/70'
                      }`}
                    >
                      {day.name}
                    </span>
                  </div>
                ))}
              </div>

              <div className="flex items-center justify-between gap-2 pt-1 text-xs font-semibold text-emerald-100/90 tabular-nums">
                <span data-testid="insights-habit-status" className="inline-flex items-center gap-1.5">
                  <span className="text-[#34D399] font-extrabold">
                    {lang === 'fr'
                      ? `${daysWithData7d} jours sur 7 enregistrés`
                      : `${daysWithData7d} of 7 days logged`}
                  </span>
                  <span aria-hidden="true" className="text-emerald-600">·</span>
                  <span className="text-emerald-200/85">
                    {lang === 'fr' ? 'Une habitude régulière se construit' : 'Building a steady habit'}
                  </span>
                </span>
              </div>
            </div>
          )}

          {/* Collapsed-by-default Evidence & Weekly Chart Toggle */}
          <button
            type="button"
            data-testid="insights-details-toggle"
            aria-expanded={showDetails}
            onClick={() => setShowDetails(prev => !prev)}
            className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[#08241A] hover:bg-[#0A2C20] border border-emerald-800/70 text-xs font-bold text-emerald-100 flex items-center justify-between gap-2 transition-colors"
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
        </motion.section>

        {/* GENTLE BALANCE & DIGESTION TIP CARD (Triggered by richer/oily meals or sugary drinks; zero target comparison, zero shaming) */}
        {digestionGuidance && (
          <section
            data-testid="insights-digestion-recovery-card"
            className="bg-[#0C3325] border border-[#D9A036]/45 rounded-3xl p-5 space-y-3"
          >
            <div className="space-y-1">
              <p className="text-xs font-bold text-[#D9A036] flex items-center gap-1.5">
                <Droplets className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{digestionGuidance.title}</span>
              </p>
              <p className="text-xs sm:text-sm text-emerald-50 font-medium leading-relaxed">
                {digestionGuidance.intro}
              </p>
            </div>
            <ul className="space-y-2">
              {digestionGuidance.tips.map((tip, idx) => (
                <li
                  key={idx}
                  className="bg-[#08241A]/85 border border-emerald-900/80 rounded-2xl px-3.5 py-2.5 text-xs text-emerald-100/95 leading-relaxed flex items-start gap-2.5"
                >
                  <Leaf className="w-3.5 h-3.5 text-[#34D399] shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{tip}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* LOCAL FOOD PATTERN INSIGHTS CARD (Calm Cameroonian-Centric Guidance) */}
        {localFoodInsight && (
          <section
            data-testid="insights-local-pattern-card"
            className="bg-[#0C3325] border border-emerald-800/70 rounded-3xl p-5 space-y-3.5"
          >
            <div className="space-y-0.5">
              <p className="text-xs font-bold text-[#D9A036] flex items-center gap-1.5">
                <Flame className="w-3.5 h-3.5 shrink-0" />
                <span>{localFoodInsight.title}</span>
              </p>
              <h3 className="text-base font-extrabold text-white">
                {localFoodInsight.subtitle}
              </h3>
            </div>

            <ul className="space-y-2.5">
              {localFoodInsight.bullets.map((bullet, idx) => (
                <li
                  key={idx}
                  className="bg-[#08241A]/85 border border-emerald-900/80 rounded-2xl px-3.5 py-2.5 text-xs sm:text-sm text-emerald-100/95 leading-relaxed flex items-start gap-2.5"
                >
                  <Leaf className="w-4 h-4 text-[#34D399] shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{bullet}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* NUTRIENT BALANCE (LOGGED MEALS) */}
        {weeklyInsight.loggedMealsCount > 0 && (
          <section
            data-testid="insights-nutrient-balance-card"
            className="bg-[#0C3325] border border-emerald-800/70 rounded-3xl p-5 space-y-3.5"
          >
            <div className="space-y-0.5">
              <h3 className="text-base font-extrabold text-white">
                {lang === 'fr' ? 'Équilibre Nutritionnel' : 'Nutrient Balance'}
              </h3>
              <p
                data-testid="insights-macro-scope"
                className="text-xs text-emerald-200/80 tabular-nums"
              >
                {t('insights_macro_scope', {
                  meals: weeklyInsight.loggedMealsCount,
                  unit: weeklyInsight.loggedMealsCount === 1 ? t('unit_meal') : t('unit_meals')
                })}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 tabular-nums">
              {/* Carbs */}
              <div className="bg-[#08241A] border border-emerald-800/70 rounded-2xl p-3.5 space-y-1.5">
                <div className="flex items-center justify-between text-xs font-bold">
                  <span className="text-emerald-200">{t('carbs')}</span>
                  <span className="text-[#34D399]">{carbsPct}%</span>
                </div>
                <p className="text-lg font-extrabold text-white">~{avgMealCarbs}g</p>
                <div className="w-full bg-emerald-950 h-1.5 rounded-full overflow-hidden">
                  <div className="bg-[#34D399] h-full rounded-full" style={{ width: `${carbsPct}%` }} />
                </div>
                <p className="text-[11px] text-emerald-200/80 leading-snug pt-0.5">
                  {macroHints.carbs}
                </p>
              </div>

              {/* Protein */}
              <div className="bg-[#08241A] border border-emerald-800/70 rounded-2xl p-3.5 space-y-1.5">
                <div className="flex items-center justify-between text-xs font-bold">
                  <span className="text-emerald-200">{t('protein')}</span>
                  <span className="text-[#D9A036]">{proteinPct}%</span>
                </div>
                <p className="text-lg font-extrabold text-white">~{avgMealProtein}g</p>
                <div className="w-full bg-emerald-950 h-1.5 rounded-full overflow-hidden">
                  <div className="bg-[#D9A036] h-full rounded-full" style={{ width: `${proteinPct}%` }} />
                </div>
                <p className="text-[11px] text-emerald-200/80 leading-snug pt-0.5">
                  {macroHints.protein}
                </p>
              </div>

              {/* Fat */}
              <div className="bg-[#08241A] border border-emerald-800/70 rounded-2xl p-3.5 space-y-1.5">
                <div className="flex items-center justify-between text-xs font-bold">
                  <span className="text-emerald-200">{t('fat')}</span>
                  <span className="text-sky-300">{fatPct}%</span>
                </div>
                <p className="text-lg font-extrabold text-white">~{avgMealFat}g</p>
                <div className="w-full bg-emerald-950 h-1.5 rounded-full overflow-hidden">
                  <div className="bg-sky-400 h-full rounded-full" style={{ width: `${fatPct}%` }} />
                </div>
                <p className="text-[11px] text-emerald-200/80 leading-snug pt-0.5">
                  {macroHints.fat}
                </p>
              </div>
            </div>
          </section>
        )}

        {/* TOP LOGGED DISHES LIST + MINDFUL TIP BANNER */}
        {topLoggedDishes.length > 0 && (
          <section
            data-testid="insights-top-dishes-card"
            className="bg-[#0C3325] border border-emerald-800/70 rounded-3xl p-5 space-y-3.5"
          >
            <div className="space-y-0.5">
              <h3 className="text-base font-extrabold text-white">
                {t('insights_top_dishes_title')}
              </h3>
              <p className="text-xs text-emerald-200/75 tabular-nums">
                {t('insights_top_dishes_scope', {
                  meals: weeklyInsight.loggedMealsCount,
                  unit: weeklyInsight.loggedMealsCount === 1 ? t('unit_meal') : t('unit_meals'),
                  days: weeklyInsight.loggedDaysCount,
                  dayUnit: weeklyInsight.loggedDaysCount === 1 ? t('insights_day_singular') : t('insights_day_plural')
                })}
              </p>
            </div>

            <ul className="divide-y divide-emerald-900/70">
              {topLoggedDishes.map(dish => (
                <li
                  key={dish.name}
                  className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3 text-sm"
                >
                  <span className="font-bold text-white truncate">{dish.name}</span>
                  <span className="text-xs font-bold text-[#34D399] tabular-nums whitespace-nowrap shrink-0">
                    {dish.count}× · ~{Math.round(dish.totalCalories / dish.count)} kcal
                  </span>
                </li>
              ))}
            </ul>

            {localFoodInsight && (
              <div
                data-testid="insights-mindful-tip"
                className="bg-[#08241A] border border-[#D9A036]/40 rounded-2xl p-3.5 flex items-start gap-2.5"
              >
                <Lightbulb className="w-4 h-4 text-[#D9A036] shrink-0 mt-0.5" aria-hidden="true" />
                <p className="text-xs text-amber-100/95 leading-relaxed font-medium">
                  {localFoodInsight.mindfulTip}
                </p>
              </div>
            )}
          </section>
        )}

        {/* COLLAPSIBLE DETAILS, EVIDENCE & 7-DAY CHART (Collapsed by default on mobile) */}
        {showDetails && (
          <div data-testid="insights-details-panel" className="space-y-4">
            {/* Logged-only truthfulness note */}
            <section
              data-testid="insights-macros-card"
              className="bg-[#0C3325] border border-emerald-800/70 rounded-3xl p-5 space-y-2.5"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2 tabular-nums">
                <div>
                  <p className="text-xs font-semibold text-emerald-200/80">
                    {weeklyInsight.windowDays === 1
                      ? t('insights_logged_total_today')
                      : t('insights_avg_per_logged_day', { days: weeklyInsight.loggedDaysCount })}
                  </p>
                  <p className="text-xl font-extrabold text-white mt-0.5">
                    ~{displayCalories} kcal
                    <span className="text-xs font-medium text-emerald-200/75 ml-1.5">
                      ({t('insights_logged_estimate_label')})
                    </span>
                  </p>
                </div>
              </div>
              <p
                data-testid="insights-logged-only-note"
                className="text-xs text-emerald-200/80 leading-relaxed"
              >
                {t('insights_logged_only_note')}
              </p>
            </section>

            {/* Incomplete / Unknown Ingredient Disclosure */}
            {weeklyInsight.unknownIngredientMealsCount > 0 && (
              <section
                data-testid="incomplete-data-banner"
                className="bg-[#1B2B1E] border border-[#D9A036]/50 rounded-2xl p-4 flex items-start gap-3"
              >
                <div className="p-2 rounded-xl bg-[#D9A036]/20 text-[#D9A036] shrink-0 mt-0.5">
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
              className="bg-[#0C3325] border border-emerald-800/70 rounded-3xl p-5 space-y-2.5"
            >
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#34D399]">
                <HelpCircle className="w-4 h-4 text-[#34D399] shrink-0" />
                <span>{t('insights_why_seeing_this')}</span>
              </div>
              <ul className="space-y-1.5 text-xs text-emerald-100/85 leading-relaxed list-disc pl-4">
                {weeklyInsight.whyAmISeeingThis.map((bullet, idx) => (
                  <li key={idx}>{bullet}</li>
                ))}
              </ul>
            </section>

            {/* Last 7 Days Chart (Unlogged days explicitly treated as unknown, never 0 kcal; zero daily target line) */}
            <section
              data-testid="insights-weekly-section"
              className="bg-[#0C3325] border border-emerald-800/70 rounded-3xl p-5 space-y-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <Calendar className="w-4 h-4 text-[#34D399]" />
                    <h3 className="text-sm font-bold text-white">
                      {t('week_at_glance')}
                    </h3>
                  </div>
                  <p className="text-xs font-semibold text-[#D9A036] tabular-nums">
                    {avgWeeklyCalories7d !== null
                      ? lang === 'fr'
                        ? `~${avgWeeklyCalories7d} kcal/jour enregistré · ${t('insights_logged_estimate_label')} (${daysWithData7d}/7j)`
                        : `~${avgWeeklyCalories7d} kcal/logged day · ${t('insights_logged_estimate_label')} (${daysWithData7d}/7d)`
                      : t('building_weekly_pattern')}
                  </p>
                </div>
                <span className="text-xs font-bold text-emerald-200 tabular-nums shrink-0">
                  {daysWithData7d}/7
                </span>
              </div>

              <p className="text-xs text-emerald-200/80 leading-relaxed">
                {unloggedDays7d > 0
                  ? t('insights_unlogged_unknown_note', { unlogged: unloggedDays7d })
                  : lang === 'fr'
                  ? 'Chacun des 7 derniers jours compte au moins une entrée enregistrée ; les repas non enregistrés restent inconnus.'
                  : 'Each of the last 7 days has at least one logged entry; any unlogged meals remain unknown.'}
              </p>

              <div className="h-44 w-full pt-1">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={calorieData} margin={{ top: 8, right: 4, left: 4, bottom: 0 }}>
                    <XAxis
                      dataKey="name"
                      axisLine={false}
                      tickLine={false}
                      tick={{ fontSize: 11, fill: '#A7F3D0', fontWeight: 600 }}
                      dy={8}
                    />
                    <Tooltip
                      cursor={{ fill: 'rgba(52, 211, 153, 0.08)', radius: 8 }}
                      content={({ active, payload }) => {
                        if (active && payload && payload.length) {
                          const data = payload[0].payload;
                          return (
                            <div className="bg-[#061B13] border border-emerald-700 text-white text-xs py-2 px-3 rounded-xl shadow-lg tabular-nums">
                              <p className="font-bold mb-0.5">{data.name}</p>
                              {data.isLoggedDay ? (
                                <p className="text-[#34D399]">
                                  ~{data.calories} kcal ({t('insights_logged_estimate_label')})
                                </p>
                              ) : (
                                <p className="text-emerald-200/75">{t('no_data_logged')}</p>
                              )}
                            </div>
                          );
                        }
                        return null;
                      }}
                    />
                    <Bar dataKey="calories" radius={[6, 6, 6, 6]} maxBarSize={28} minPointSize={4}>
                      {calorieData.map((entry, index) => {
                        let fill = '#34D399';
                        if (!entry.isLoggedDay) {
                          fill = '#164232';
                        } else if (entry.isToday) {
                          fill = '#D9A036';
                        }
                        return <Cell key={`cell-${index}`} fill={fill} />;
                      })}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-4 text-xs text-emerald-200/80 pt-1">
                <div className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-[#34D399] inline-block" />
                  <span>{t('chart_logged')}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-[#164232] border border-emerald-700 inline-block" />
                  <span>{t('chart_no_data')}</span>
                </div>
              </div>
            </section>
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
