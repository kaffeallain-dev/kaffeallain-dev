import { ConsumptionRecord } from '../../types';
import { safeStorageGetItem, safeStorageSetItem } from '../../lib/safeStorage';
import { normalizeOwnerKey } from '../entitlements/proEntitlement';
import { loadChopLabProgress } from '../arena/chopLabEngine';
import {
  foldText,
  isSolidComboNotDrink,
  isAlcoholicDrink,
  isWaterOrUnsweetenedDrink,
  isSweetenedDrink,
  isVegetableOrLeafyDish,
  isProteinRichMeal
} from '../nutrition/foodClassifiers';

export interface ActiveMonthlyRecapWindow {
  isUnlocked: boolean;
  isGraceWindow: boolean;
  isLastDayOfMonth: boolean;
  targetYear: number;
  targetMonthIndex: number; // 0..11
  monthKey: string; // YYYY-MM
  monthLabelEn: string;
  monthLabelFr: string;
  daysInTargetMonth: number;
}

export interface MonthlyTopDish {
  name: string;
  count: number;
}

export interface MonthlyProgressSignal {
  id: string;
  labelEn: string;
  labelFr: string;
  detailEn: string;
  detailFr: string;
}

export interface MonthlyFocusHabit {
  id: string;
  titleEn: string;
  titleFr: string;
  actionEn: string;
  actionFr: string;
  reasonEn: string;
  reasonFr: string;
}

export interface MonthlyRecapData {
  ownerId: string;
  monthKey: string;
  year: number;
  monthIndex: number;
  monthLabelEn: string;
  monthLabelFr: string;
  daysInMonth: number;
  hasEnoughData: boolean;
  // Card 1 — Your Month in Motion (FREE)
  activeDays: number;
  totalMeals: number;
  milestoneHeadlineEn: string;
  milestoneHeadlineFr: string;
  milestoneSubEn: string;
  milestoneSubFr: string;
  // Card 2 — Your Signature Table (PRO)
  topDishes: MonthlyTopDish[];
  drinkLogsCount: number;
  sugaryOrAlcoholCount: number;
  waterOrLightDrinkCount: number;
  topMealCategory: string;
  signatureNoteEn: string;
  signatureNoteFr: string;
  // Card 3 — Proof You're Improving (PRO)
  earlyActiveDays: number;
  lateActiveDays: number;
  proteinOrGreensCount: number;
  chopLabTipsSaved: number;
  progressSignals: MonthlyProgressSignal[];
  // Card 4 — Next Month's Focus (PRO)
  focusHabit: MonthlyFocusHabit;
}

export interface MonthlyRecapArchiveSnapshot {
  monthKey: string;
  year: number;
  monthIndex: number;
  monthLabelEn: string;
  monthLabelFr: string;
  activeDays: number;
  totalMeals: number;
  topDishName: string | null;
  savedFocusEn?: string;
  savedFocusFr?: string;
  updatedAt: number;
}

const MONTH_NAMES_EN = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

const MONTH_NAMES_FR = [
  'Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin',
  'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'
];

const DRINK_PATTERN = /\b(coca|coke|fanta|sprite|top|planet|djino|vimto|malta|maltina|guinness|33 export|castel|mutzig|beaufort|kadji|isenbeck|palm wine|matango|wine|vin|booster|smirnoff|beer|biere|soda|juice|jus|folere|hibiscus|ginger|gnamakoudji|tea|coffee|nescafe|milo|ovaltine|water(?!\s*fufu)|eau|kossam|milk|lait|smoothie)\b/i;
const SUGARY_OR_ALCOHOL_PATTERN = /\b(coca-cola(?!\s*zero)|coke(?!\s*zero)|fanta|sprite|top|planet|djino|vimto|malta|maltina|guinness(?!\s*0\.0)|33 export|castel|mutzig|beaufort|kadji|isenbeck|palm wine|matango|wine|vin|booster|smirnoff|beer|biere|sweetened|sucre|soda|sweet|ginger juice|jus de gingembre|gnamakoudji)\b/i;
const LIGHT_DRINK_PATTERN = /\b(water(?!\s*fufu)|eau|zero|diet|lightly sweetened|unsweetened|nature)\b/i;
const PROTEIN_GREENS_PATTERN = /\b(eru|ndole|ndolé|okok|kati kati|fish|poisson|maquereau|tilapia|chicken|poulet|egg|oeuf|omelette|beans|haricot|koki|soya|suya|beef|meat|viande|sardine|okra|gombo|spinach|folong|huckleberry|njama|avocado|avocat|salad|vegetable|legume|légume)\b/i;
const OILY_HEAVY_PATTERN = /\b(palm oil|huile|fried|frit|puff puff|beignet|mayonnaise|mayo|chin-chin|eru|ndole|ndolé|achu|mbongo|shawarma|soya)\b/i;

/**
 * Returns the exact last calendar day (28, 29, 30, or 31) of the given local year and 0-based monthIndex.
 */
export function getLastDayOfMonth(year: number, monthIndex: number): number {
  return new Date(year, monthIndex + 1, 0).getDate();
}

export function formatMonthKey(year: number, monthIndex: number): string {
  const mm = String(monthIndex + 1).padStart(2, '0');
  return `${year}-${mm}`;
}

export function getMonthLabel(year: number, monthIndex: number, lang: 'en' | 'fr' = 'en'): string {
  const safeIndex = ((monthIndex % 12) + 12) % 12;
  const names = lang === 'fr' ? MONTH_NAMES_FR : MONTH_NAMES_EN;
  return `${names[safeIndex]} ${year}`;
}

export function getMonthNameOnly(monthIndex: number, lang: 'en' | 'fr' = 'en'): string {
  const safeIndex = ((monthIndex % 12) + 12) % 12;
  const names = lang === 'fr' ? MONTH_NAMES_FR : MONTH_NAMES_EN;
  return names[safeIndex];
}

/**
 * Determines whether the Monthly Rewind is unlocked for `referenceDate` (local time).
 * - Unlocks on the actual last calendar day of the month (28, 29 leap year, 30, or 31).
 * - Remains pinned during days 1..5 of the following month (pointing to the completed previous month).
 * - Dev-only `forcePreview` bypasses the calendar window and targets the reference date's month.
 */
export function getActiveMonthlyRecapWindow(
  referenceDate: Date = new Date(),
  options?: { forcePreview?: boolean }
): ActiveMonthlyRecapWindow {
  const year = referenceDate.getFullYear();
  const monthIndex = referenceDate.getMonth();
  const day = referenceDate.getDate();
  const lastDay = getLastDayOfMonth(year, monthIndex);

  if (day === lastDay) {
    return {
      isUnlocked: true,
      isGraceWindow: false,
      isLastDayOfMonth: true,
      targetYear: year,
      targetMonthIndex: monthIndex,
      monthKey: formatMonthKey(year, monthIndex),
      monthLabelEn: getMonthNameOnly(monthIndex, 'en'),
      monthLabelFr: getMonthNameOnly(monthIndex, 'fr'),
      daysInTargetMonth: lastDay
    };
  }

  if (day >= 1 && day <= 5) {
    const prevDate = new Date(year, monthIndex - 1, 1);
    const prevYear = prevDate.getFullYear();
    const prevMonth = prevDate.getMonth();
    const prevDays = getLastDayOfMonth(prevYear, prevMonth);
    return {
      isUnlocked: true,
      isGraceWindow: true,
      isLastDayOfMonth: false,
      targetYear: prevYear,
      targetMonthIndex: prevMonth,
      monthKey: formatMonthKey(prevYear, prevMonth),
      monthLabelEn: getMonthNameOnly(prevMonth, 'en'),
      monthLabelFr: getMonthNameOnly(prevMonth, 'fr'),
      daysInTargetMonth: prevDays
    };
  }

  if (options?.forcePreview) {
    return {
      isUnlocked: true,
      isGraceWindow: false,
      isLastDayOfMonth: false,
      targetYear: year,
      targetMonthIndex: monthIndex,
      monthKey: formatMonthKey(year, monthIndex),
      monthLabelEn: getMonthNameOnly(monthIndex, 'en'),
      monthLabelFr: getMonthNameOnly(monthIndex, 'fr'),
      daysInTargetMonth: lastDay
    };
  }

  return {
    isUnlocked: false,
    isGraceWindow: false,
    isLastDayOfMonth: false,
    targetYear: year,
    targetMonthIndex: monthIndex,
    monthKey: formatMonthKey(year, monthIndex),
    monthLabelEn: getMonthNameOnly(monthIndex, 'en'),
    monthLabelFr: getMonthNameOnly(monthIndex, 'fr'),
    daysInTargetMonth: lastDay
  };
}

function selectGoalAlignedFocus(
  primaryGoal: string | undefined,
  topDishNames: string[],
  sugaryOrAlcoholCount: number,
  proteinOrGreensCount: number,
  totalMeals: number
): MonthlyFocusHabit {
  const goal = (primaryGoal || '').toLowerCase();
  const joinedTop = topDishNames.join(' ').toLowerCase();

  if (sugaryOrAlcoholCount >= 3 && (goal.includes('lose') || goal.includes('health') || !goal)) {
    return {
      id: 'swap_sweet_drink',
      titleEn: 'Swap 2 sweet or evening drinks for water or light foléré',
      titleFr: 'Remplacez 2 boissons sucrées ou du soir par de l’eau ou du foléré léger',
      actionEn: 'Keep a chilled bottle of water or lightly sweetened hibiscus/ginger drink ready alongside dinner.',
      actionFr: 'Gardez de l’eau fraîche ou un foléré peu sucré à portée de main pendant le dîner.',
      reasonEn: `You logged ${sugaryOrAlcoholCount} sweet or alcoholic drinks this month — small drink swaps are the easiest win without changing your favorite dishes.`,
      reasonFr: `Vous avez enregistré ${sugaryOrAlcoholCount} boissons sucrées ou alcoolisées ce mois-ci — un ajustement simple sans renoncer à vos plats.`
    };
  }

  if (goal.includes('lose')) {
    if (/(eru|ndol|okok|achu|stew|sauce)/.test(joinedTop)) {
      return {
        id: 'trim_surface_oil',
        titleEn: 'Scoop less surface palm oil & pair with boiled starch',
        titleFr: 'Limitez l’huile en surface et privilégiez le féculent bouilli',
        actionEn: 'When enjoying Eru, Ndolé, or stews, spoon from the leafy base and keep fufu/garri to 1 measured wrap.',
        actionFr: 'Avec l’Eru, le Ndolé ou les sauces, servez davantage de légumes et gardez 1 boule mesurée de fufu ou garri.',
        reasonEn: 'Preserves full Cameroonian flavor and fullness while naturally lightening energy density.',
        reasonFr: 'Préserve toute la saveur camerounaise et la satiété tout en allégeant naturellement l’assiette.'
      };
    }
    return {
      id: 'half_plate_greens',
      titleEn: 'Pair everyday staples with protein + greens',
      titleFr: 'Associez vos féculents du quotidien aux protéines et légumes',
      actionEn: 'Add a boiled egg, grilled fish, beans, or steamed greens next to rice, bread, or plantain.',
      actionFr: 'Ajoutez un œuf dur, du poisson braisé, des haricots ou des légumes à côté du riz, du pain ou du plantain.',
      reasonEn: 'Higher protein and fiber help you stay satisfied longer between meals.',
      reasonFr: 'Plus de protéines et de fibres prolongent la satiété entre les repas.'
    };
  }

  if (goal.includes('muscle') || goal.includes('gain')) {
    return {
      id: 'protein_anchor_daily',
      titleEn: 'Anchor 2 meals daily with local protein staples',
      titleFr: 'Ancrez 2 repas par jour autour d’une protéine locale',
      actionEn: 'Pair boiled plantain, rice, or corn chaff with grilled mackerel, eggs, beans, chicken, or groundnuts.',
      actionFr: 'Associez plantain bouilli, riz ou corn chaff avec maquereau braisé, œufs, haricots, poulet ou arachides.',
      reasonEn: 'Consistent local protein supports steady recovery and strength building.',
      reasonFr: 'Un apport régulier en protéines locales soutient l’énergie et la récupération.'
    };
  }

  if (proteinOrGreensCount < Math.max(2, Math.floor(totalMeals * 0.35))) {
    return {
      id: 'add_local_greens',
      titleEn: 'Bring one leafy green or bean dish into your weekly rotation',
      titleFr: 'Ajoutez un plat de légumes-feuilles ou haricots chaque semaine',
      actionEn: 'Rotate Ndolé, Eru, njama-njama, okra soup, or haricot-plantain at least twice a week.',
      actionFr: 'Alternez Ndolé, Eru, njama-njama, sauce gombo ou haricot-plantain au moins deux fois par semaine.',
      reasonEn: 'Adds natural micronutrients and fiber while staying 100% true to local cooking.',
      reasonFr: 'Apporte fibres et micronutriments naturels tout en restant fidèle à la cuisine locale.'
    };
  }

  return {
    id: 'steady_rhythm',
    titleEn: 'Keep your calm quick check-in rhythm',
    titleFr: 'Gardez votre rythme calme de suivi rapide',
    actionEn: 'Use 1-Tap Repeat or Plate Snap on your usual breakfast and lunch staples to stay mindful effortlessly.',
    actionFr: 'Utilisez la répétition en 1 tap ou Photo Assiette sur vos repas habituels pour rester régulier sans effort.',
    reasonEn: 'Showing up calmly—without perfection pressure—builds lasting food awareness.',
    reasonFr: 'La régularité en douceur—sans pression—construit des habitudes durables.'
  };
}

/**
 * Computes the complete 4-card End-of-Month Recap strictly locally and deterministically
 * from the active owner's real logged meals in `[year, monthIndex]`.
 *
 * SAFETY INVARIANTS:
 * - Zero AI calls.
 * - NEVER treats unlogged days as 0 kcal.
 * - NEVER claims meal/day counts prove full-day completeness.
 * - NEVER includes daily calorie target comparisons or deficit percentages.
 */
export function buildMonthlyRecapData(
  allConsumptions: ConsumptionRecord[],
  options: {
    year: number;
    monthIndex: number;
    ownerId?: string | null;
    primaryGoal?: string;
    chopLabTipsSaved?: number;
  }
): MonthlyRecapData {
  const ownerId = normalizeOwnerKey(options.ownerId);
  const { year, monthIndex } = options;
  const daysInMonth = getLastDayOfMonth(year, monthIndex);
  const monthKey = formatMonthKey(year, monthIndex);
  const monthLabelEn = getMonthNameOnly(monthIndex, 'en');
  const monthLabelFr = getMonthNameOnly(monthIndex, 'fr');

  const monthRecords = (allConsumptions || []).filter(rec => {
    if (!rec || typeof rec.timestamp !== 'number' || !Number.isFinite(rec.timestamp)) return false;
    const d = new Date(rec.timestamp);
    return d.getFullYear() === year && d.getMonth() === monthIndex;
  });

  const activeDaySet = new Set<number>();
  const earlyDaySet = new Set<number>();
  const lateDaySet = new Set<number>();
  const dishCounts = new Map<string, { displayName: string; count: number }>();
  const categoryCounts = new Map<string, number>();

  let drinkLogsCount = 0;
  let sugaryOrAlcoholCount = 0;
  let waterOrLightDrinkCount = 0;
  let proteinOrGreensCount = 0;
  let earlyHeavyCount = 0;
  let lateHeavyCount = 0;
  let earlyMealsCount = 0;
  let lateMealsCount = 0;

  for (const rec of monthRecords) {
    const d = new Date(rec.timestamp);
    const dayOfMonth = d.getDate();
    activeDaySet.add(dayOfMonth);
    if (dayOfMonth <= 15) {
      earlyDaySet.add(dayOfMonth);
      earlyMealsCount += 1;
    } else {
      lateDaySet.add(dayOfMonth);
      lateMealsCount += 1;
    }

    const cleanName = (rec.name || '').trim();
    if (cleanName) {
      const foldedName = foldText(cleanName);
      const prevDish = dishCounts.get(foldedName);
      if (prevDish) {
        prevDish.count += 1;
      } else {
        dishCounts.set(foldedName, { displayName: cleanName, count: 1 });
      }
    }

    const cat = rec.mealCategory || 'Lunch';
    categoryCounts.set(cat, (categoryCounts.get(cat) || 0) + 1);

    const isSolidCombo = isSolidComboNotDrink(cleanName, rec.mealCategory);
    if (!isSolidCombo && (DRINK_PATTERN.test(cleanName) || isAlcoholicDrink(cleanName, rec.category) || rec.mealCategory === 'Snacks' && (isWaterOrUnsweetenedDrink(cleanName, rec.sugar, rec.calories, rec.category) || isSweetenedDrink(cleanName, rec.sugar, rec.calories, rec.category)))) {
      drinkLogsCount += 1;
      if (isWaterOrUnsweetenedDrink(cleanName, rec.sugar, rec.calories, rec.category) || LIGHT_DRINK_PATTERN.test(cleanName)) {
        waterOrLightDrinkCount += 1;
      } else if (isSweetenedDrink(cleanName, rec.sugar, rec.calories, rec.category) || isAlcoholicDrink(cleanName, rec.category) || SUGARY_OR_ALCOHOL_PATTERN.test(cleanName)) {
        sugaryOrAlcoholCount += 1;
      }
    }

    if (
      PROTEIN_GREENS_PATTERN.test(cleanName) ||
      isVegetableOrLeafyDish(cleanName, rec.fiber, rec.category) ||
      isProteinRichMeal(rec.protein, rec.calories, cleanName, rec.category)
    ) {
      proteinOrGreensCount += 1;
    }

    const isHeavyOrSweet =
      OILY_HEAVY_PATTERN.test(cleanName) ||
      (!isSolidCombo && (SUGARY_OR_ALCOHOL_PATTERN.test(cleanName) || isSweetenedDrink(cleanName, rec.sugar, rec.calories, rec.category) || isAlcoholicDrink(cleanName, rec.category)));
    if (isHeavyOrSweet) {
      if (dayOfMonth <= 15) earlyHeavyCount += 1;
      else lateHeavyCount += 1;
    }
  }

  const activeDays = activeDaySet.size;
  const totalMeals = monthRecords.length;
  const hasEnoughData = totalMeals >= 1;

  const topDishes: MonthlyTopDish[] = [...dishCounts.values()]
    .sort((a, b) => b.count - a.count || a.displayName.localeCompare(b.displayName))
    .slice(0, 3)
    .map(d => ({ name: d.displayName, count: d.count }));

  const topMealCategory =
    [...categoryCounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || 'Lunch';
  const topMealCategoryFr =
    topMealCategory === 'Breakfast'
      ? 'le petit-déjeuner'
      : topMealCategory === 'Dinner'
        ? 'le dîner'
        : topMealCategory === 'Snacks'
          ? 'les collations'
          : 'le déjeuner';

  let milestoneHeadlineEn = `You showed up on ${activeDays} ${activeDays === 1 ? 'day' : 'days'} in ${monthLabelEn}`;
  let milestoneHeadlineFr = `Vous avez pris soin de noter ${activeDays} ${activeDays === 1 ? 'jour' : 'jours'} en ${monthLabelFr}`;
  let milestoneSubEn =
    activeDays >= 12
      ? 'Strong, steady rhythm — logging your everyday plates is becoming second nature.'
      : activeDays >= 4
        ? 'Great momentum! Every check-in sharpens your eye for portions and balance.'
        : 'A solid beginning — even a handful of logged meals reveals useful patterns.';
  let milestoneSubFr =
    activeDays >= 12
      ? 'Rythme solide et régulier — noter vos plats du quotidien devient un réflexe.'
      : activeDays >= 4
        ? 'Bel élan ! Chaque repas noté affine vos repères de portions et d’équilibre.'
        : 'Un bon début — même quelques repas enregistrés révèlent déjà des tendances utiles.';

  const signatureNoteEn =
    drinkLogsCount > 0
      ? sugaryOrAlcoholCount > waterOrLightDrinkCount
        ? `You logged ${drinkLogsCount} drink${drinkLogsCount === 1 ? '' : 's'} (${sugaryOrAlcoholCount} sweetened or alcoholic) — great awareness of liquid calories.`
        : waterOrLightDrinkCount > sugaryOrAlcoholCount
          ? `You logged ${drinkLogsCount} drink${drinkLogsCount === 1 ? '' : 's'}, leaning toward lighter hydration choices.`
          : `You logged ${drinkLogsCount} drink${drinkLogsCount === 1 ? '' : 's'} with an even mix of sweet and lighter options.`
      : `Most of your logged moments happened around ${topMealCategory} — try snapping drinks too for a fuller picture.`;

  const signatureNoteFr =
    drinkLogsCount > 0
      ? sugaryOrAlcoholCount > waterOrLightDrinkCount
        ? `Vous avez enregistré ${drinkLogsCount} boisson(s) (dont ${sugaryOrAlcoholCount} sucrée(s) ou alcoolisée(s)) — belle lucidité sur les boissons.`
        : waterOrLightDrinkCount > sugaryOrAlcoholCount
          ? `Vous avez enregistré ${drinkLogsCount} boisson(s), avec une belle part d’options légères.`
          : `Vous avez enregistré ${drinkLogsCount} boisson(s), avec un équilibre entre options sucrées et légères.`
      : `La plupart de vos enregistrements concernent ${topMealCategoryFr} — pensez aussi à noter vos boissons.`;

  const chopLabTipsSaved =
    typeof options.chopLabTipsSaved === 'number'
      ? options.chopLabTipsSaved
      : loadChopLabProgress(ownerId).savedTips.length;

  const progressSignals: MonthlyProgressSignal[] = [];

  if (lateDaySet.size > earlyDaySet.size) {
    progressSignals.push({
      id: 'consistency_up',
      labelEn: 'Stronger second-half consistency',
      labelFr: 'Meilleure régularité en fin de mois',
      detailEn: `${lateDaySet.size} active days in the second half vs ${earlyDaySet.size} early in the month.`,
      detailFr: `${lateDaySet.size} jours actifs en 2e moitié contre ${earlyDaySet.size} en début de mois.`
    });
  } else {
    progressSignals.push({
      id: 'consistency_steady',
      labelEn: 'Logged rhythm across the month',
      labelFr: 'Rythme de suivi sur le mois',
      detailEn: `${activeDays} active days logged (${earlyDaySet.size} early · ${lateDaySet.size} late).`,
      detailFr: `${activeDays} jours actifs enregistrés (${earlyDaySet.size} au début · ${lateDaySet.size} en fin de mois).`
    });
  }

  if (proteinOrGreensCount > 0) {
    progressSignals.push({
      id: 'protein_greens',
      labelEn: 'Protein & local greens on your plate',
      labelFr: 'Protéines & légumes locaux au menu',
      detailEn: `${proteinOrGreensCount} logged meal${proteinOrGreensCount === 1 ? '' : 's'} featured solid protein or local greens.`,
      detailFr: `${proteinOrGreensCount} repas enregistré(s) incluaient protéines ou légumes-feuilles.`
    });
  }

  if (earlyMealsCount > 0 && lateMealsCount > 0) {
    const earlyRate = earlyHeavyCount / earlyMealsCount;
    const lateRate = lateHeavyCount / lateMealsCount;
    if (lateRate <= earlyRate) {
      progressSignals.push({
        id: 'lighter_late_month',
        labelEn: 'Balanced oil & drink choices late-month',
        labelFr: 'Choix plus équilibrés en fin de mois',
        detailEn: 'Fewer heavy-oil or sugary/alcoholic entries in the second half of your logged meals.',
        detailFr: 'Moins d’entrées riches en huile ou sucrées/alcoolisées en seconde moitié de mois.'
      });
    }
  }

  if (chopLabTipsSaved > 0) {
    progressSignals.push({
      id: 'choplab_playbook',
      labelEn: 'Chop Lab Playbook habits growing',
      labelFr: 'Carnet Chop Lab enrichi',
      detailEn: `${chopLabTipsSaved} practical Cameroonian plate tip${chopLabTipsSaved === 1 ? '' : 's'} saved in your Playbook.`,
      detailFr: `${chopLabTipsSaved} repère(s) pratique(s) enregistré(s) dans votre Carnet.`
    });
  }

  const focusHabit = selectGoalAlignedFocus(
    options.primaryGoal,
    topDishes.map(d => d.name),
    sugaryOrAlcoholCount,
    proteinOrGreensCount,
    totalMeals
  );

  return {
    ownerId,
    monthKey,
    year,
    monthIndex,
    monthLabelEn,
    monthLabelFr,
    daysInMonth,
    hasEnoughData,
    activeDays,
    totalMeals,
    milestoneHeadlineEn,
    milestoneHeadlineFr,
    milestoneSubEn,
    milestoneSubFr,
    topDishes,
    drinkLogsCount,
    sugaryOrAlcoholCount,
    waterOrLightDrinkCount,
    topMealCategory,
    signatureNoteEn,
    signatureNoteFr,
    earlyActiveDays: earlyDaySet.size,
    lateActiveDays: lateDaySet.size,
    proteinOrGreensCount,
    chopLabTipsSaved,
    progressSignals: progressSignals.slice(0, 3),
    focusHabit
  };
}

// ============================================================================
// OWNER-SCOPED STORAGE (Guest vs Firebase UID strictly isolated)
// ============================================================================

function dismissedKey(ownerId: string | null | undefined, monthKey: string): string {
  return `mboafit_monthly_recap_dismissed_${normalizeOwnerKey(ownerId)}_${monthKey}`;
}

function viewedKey(ownerId: string | null | undefined, monthKey: string): string {
  return `mboafit_monthly_recap_viewed_${normalizeOwnerKey(ownerId)}_${monthKey}`;
}

function focusKey(ownerId: string | null | undefined, monthKey: string): string {
  return `mboafit_monthly_recap_focus_${normalizeOwnerKey(ownerId)}_${monthKey}`;
}

function archiveKey(ownerId: string | null | undefined): string {
  return `mboafit_monthly_recap_archive_${normalizeOwnerKey(ownerId)}`;
}

export function isMonthlyRecapBannerDismissed(ownerId: string | null | undefined, monthKey: string): boolean {
  return safeStorageGetItem(dismissedKey(ownerId, monthKey)) === 'true';
}

export function dismissMonthlyRecapBanner(ownerId: string | null | undefined, monthKey: string): void {
  safeStorageSetItem(dismissedKey(ownerId, monthKey), 'true');
}

export function hasViewedMonthlyRecap(ownerId: string | null | undefined, monthKey: string): boolean {
  return safeStorageGetItem(viewedKey(ownerId, monthKey)) === 'true';
}

export function markMonthlyRecapViewed(ownerId: string | null | undefined, monthKey: string): void {
  safeStorageSetItem(viewedKey(ownerId, monthKey), 'true');
}

export function saveNextMonthFocus(
  ownerId: string | null | undefined,
  monthKey: string,
  focusTitle: string
): void {
  safeStorageSetItem(focusKey(ownerId, monthKey), focusTitle);
}

export function getSavedNextMonthFocus(
  ownerId: string | null | undefined,
  monthKey: string
): string | null {
  return safeStorageGetItem(focusKey(ownerId, monthKey));
}

export function loadMonthlyRecapArchive(ownerId: string | null | undefined): MonthlyRecapArchiveSnapshot[] {
  const raw = safeStorageGetItem(archiveKey(ownerId));
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item: any): item is MonthlyRecapArchiveSnapshot =>
        item && typeof item.monthKey === 'string' && typeof item.year === 'number' && typeof item.monthIndex === 'number'
    );
  } catch {
    return [];
  }
}

export function saveMonthlyRecapSnapshot(
  ownerId: string | null | undefined,
  snapshot: MonthlyRecapArchiveSnapshot
): MonthlyRecapArchiveSnapshot[] {
  const existing = loadMonthlyRecapArchive(ownerId).filter(s => s.monthKey !== snapshot.monthKey);
  const next = [snapshot, ...existing]
    .sort((a, b) => b.monthKey.localeCompare(a.monthKey))
    .slice(0, 24);
  safeStorageSetItem(archiveKey(ownerId), JSON.stringify(next));
  return next;
}

/**
 * Discovers all distinct months in `allConsumptions` so PRO users can browse past
 * completed months in the Monthly Archive cleanly.
 */
export function getAvailableArchiveMonths(
  allConsumptions: ConsumptionRecord[]
): Array<{ year: number; monthIndex: number; monthKey: string; mealCount: number }> {
  const map = new Map<string, { year: number; monthIndex: number; monthKey: string; mealCount: number }>();
  for (const rec of allConsumptions || []) {
    if (!rec || typeof rec.timestamp !== 'number' || !Number.isFinite(rec.timestamp)) continue;
    const d = new Date(rec.timestamp);
    const year = d.getFullYear();
    const monthIndex = d.getMonth();
    const key = formatMonthKey(year, monthIndex);
    const existing = map.get(key);
    if (existing) {
      existing.mealCount += 1;
    } else {
      map.set(key, { year, monthIndex, monthKey: key, mealCount: 1 });
    }
  }
  return [...map.values()].sort((a, b) => b.monthKey.localeCompare(a.monthKey));
}
