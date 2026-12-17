import type { AppLanguage, UserProfile, WeightEntry } from '../../types';
import {
  calculateDailyTargetDetailed,
  getProfileCompletion,
  type DailyTargetDetailedResult,
  type GoalValidationIssue
} from '../../lib/personalization';

export type SupportedUserGoal = NonNullable<UserProfile['primaryGoal']>;

export interface GoalOptionDescriptor {
  id: SupportedUserGoal;
  labelEn: string;
  labelFr: string;
  descriptionEn: string;
  descriptionFr: string;
}

export const SUPPORTED_USER_GOALS: GoalOptionDescriptor[] = [
  {
    id: 'Lose Weight',
    labelEn: 'Lose weight',
    labelFr: 'Perdre du poids',
    descriptionEn: 'Gentle, sustainable calorie reduction with filling local meals',
    descriptionFr: 'Réduction calorique douce et durable avec des plats locaux rassasiants'
  },
  {
    id: 'Maintain Weight',
    labelEn: 'Maintain weight',
    labelFr: 'Maintenir mon poids',
    descriptionEn: 'Keep steady daily energy and balanced portions',
    descriptionFr: 'Garder une énergie stable au quotidien avec des portions équilibrées'
  },
  {
    id: 'Gain Weight',
    labelEn: 'Gain weight',
    labelFr: 'Prendre du poids',
    descriptionEn: 'Gradual, nourishing energy surplus using local staples',
    descriptionFr: 'Surplus énergétique progressif avec des plats nourrissants'
  },
  {
    id: 'Build Muscle',
    labelEn: 'Build muscle',
    labelFr: 'Prendre du muscle',
    descriptionEn: 'Protein-focused local meals and steady lean energy',
    descriptionFr: 'Repas locaux riches en protéines et énergie maîtrisée'
  },
  {
    id: 'Eat Healthier',
    labelEn: 'Eat healthier',
    labelFr: 'Manger plus sainement',
    descriptionEn: 'More variety, leafy greens, balanced plates, and mindful drinks',
    descriptionFr: 'Plus de variété, légumes feuilles, assiettes équilibrées et boissons modérées'
  },
  {
    id: 'Explore',
    labelEn: 'Explore without a specific goal',
    labelFr: 'Explorer sans objectif précis',
    descriptionEn: 'Track freely and understand your everyday eating patterns',
    descriptionFr: 'Suivre librement et mieux comprendre vos habitudes au quotidien'
  }
];

export type PersonalNutritionStatus =
  | 'personalized'
  | 'excluded_minor'
  | 'excluded_pregnancy'
  | 'incomplete';

export interface WeightTrendSummary {
  hasTrend: boolean;
  entryCount: number;
  latestWeightKg: number | null;
  deltaKg: number | null;
  spanDays: number;
  summaryText: string | null;
}

export interface PersonalNutritionEvaluation {
  status: PersonalNutritionStatus;
  isPersonalized: boolean;
  targetCalories: number | null;
  tdee: number | null;
  bmr: number | null;
  goal: SupportedUserGoal | null;
  goalLabel: string | null;
  explanation: string;
  safetyNote: string | null;
  needsProfileCompletion: boolean;
  completionPercentage: number;
  missingFieldLabels: string[];
  issues: GoalValidationIssue[];
  detailed: DailyTargetDetailedResult;
  weightTrend: WeightTrendSummary;
}

export interface CompletedDayComparison {
  isComparable: boolean;
  isDayFinished: boolean;
  loggedCalories: number;
  referenceCalories: number | null;
  progressPercent: number | null;
  deltaCalories: number | null;
  status: 'unavailable' | 'within_range' | 'above_reference' | 'below_reference';
  plainSummary: string | null;
}

const COMPLETED_DATES_STORAGE_PREFIX = 'mboafit_completed_log_days_';

export function normalizeOwnerKey(ownerId?: string | null): string {
  const cleaned = typeof ownerId === 'string' ? ownerId.trim() : '';
  return cleaned.length > 0 ? cleaned : 'guest';
}

export function getGoalLabel(goal: UserProfile['primaryGoal'] | null | undefined, lang: AppLanguage): string | null {
  if (!goal) return null;
  const match = SUPPORTED_USER_GOALS.find(g => g.id === goal);
  if (!match) return goal;
  return lang === 'fr' ? match.labelFr : match.labelEn;
}

function getActivityLabel(activity: string | null | undefined, lang: AppLanguage): string {
  if (!activity) return lang === 'fr' ? 'votre niveau d’activité' : 'your activity level';
  const map: Record<string, { en: string; fr: string }> = {
    Sedentary: { en: 'mostly seated daily activity', fr: 'une activité quotidienne plutôt sédentaire' },
    'Lightly Active': { en: 'light daily activity', fr: 'une activité légère' },
    'Moderately Active': { en: 'moderate daily activity', fr: 'une activité modérée' },
    'Very Active': { en: 'high daily activity', fr: 'une activité intense' }
  };
  const found = map[activity];
  return found ? found[lang] : activity;
}

function mapMissingFieldLabel(field: string, lang: AppLanguage): string {
  const map: Record<string, { en: string; fr: string }> = {
    age: { en: 'Age', fr: 'Âge' },
    sex: { en: 'Sex', fr: 'Sexe' },
    heightCm: { en: 'Height', fr: 'Taille' },
    weightKg: { en: 'Weight', fr: 'Poids' },
    activityLevel: { en: 'Activity level', fr: 'Niveau d’activité' },
    targetWeightKg: { en: 'Target weight', fr: 'Poids cible' },
    primaryGoal: { en: 'Goal', fr: 'Objectif' },
    healthConditions: { en: 'Health profile', fr: 'Situation de santé' }
  };
  return map[field]?.[lang] || field;
}

export function evaluateWeightTrend(
  weightHistory: WeightEntry[] | undefined,
  lang: AppLanguage
): WeightTrendSummary {
  const valid = (weightHistory || [])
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

  if (valid.length === 0) {
    return {
      hasTrend: false,
      entryCount: 0,
      latestWeightKg: null,
      deltaKg: null,
      spanDays: 0,
      summaryText: null
    };
  }

  const first = valid[0];
  const last = valid[valid.length - 1];
  const spanDays = Math.max(0, Math.round((last.timestamp - first.timestamp) / (24 * 60 * 60 * 1000)));
  if (valid.length < 2 || spanDays < 1) {
    return {
      hasTrend: false,
      entryCount: valid.length,
      latestWeightKg: Math.round(last.weightKg * 10) / 10,
      deltaKg: null,
      spanDays,
      summaryText: null
    };
  }

  const deltaKg = Math.round((last.weightKg - first.weightKg) * 10) / 10;
  const absDelta = Math.abs(deltaKg).toFixed(1);
  let summaryText: string;
  if (Math.abs(deltaKg) < 0.2) {
    summaryText =
      lang === 'fr'
        ? `Poids enregistré stable autour de ${last.weightKg.toFixed(1)} kg sur ${spanDays} jours.`
        : `Logged weight has stayed steady around ${last.weightKg.toFixed(1)} kg over ${spanDays} days.`;
  } else if (deltaKg < 0) {
    summaryText =
      lang === 'fr'
        ? `Poids enregistré : -${absDelta} kg sur ${spanDays} jours (dernier : ${last.weightKg.toFixed(1)} kg).`
        : `Logged weight: -${absDelta} kg over ${spanDays} days (latest: ${last.weightKg.toFixed(1)} kg).`;
  } else {
    summaryText =
      lang === 'fr'
        ? `Poids enregistré : +${absDelta} kg sur ${spanDays} jours (dernier : ${last.weightKg.toFixed(1)} kg).`
        : `Logged weight: +${absDelta} kg over ${spanDays} days (latest: ${last.weightKg.toFixed(1)} kg).`;
  }

  return {
    hasTrend: true,
    entryCount: valid.length,
    latestWeightKg: Math.round(last.weightKg * 10) / 10,
    deltaKg,
    spanDays,
    summaryText
  };
}

/**
 * Central personalised nutrition evaluator.
 * - Uses only explicitly supplied user details (never invents missing inputs).
 * - Excludes minors (<18) and pregnancy/breastfeeding from automated calorie/weight targets.
 * - Produces plain-language EN/FR explanations rather than medical claims or raw formulas.
 */
export function evaluatePersonalNutritionProfile(
  profile: UserProfile | undefined,
  lang: AppLanguage = 'en',
  dailyGoalOverride?: number
): PersonalNutritionEvaluation {
  const detailed = calculateDailyTargetDetailed(profile);
  const completion = getProfileCompletion(profile);
  const goal = (profile?.primaryGoal as SupportedUserGoal | undefined) || null;
  const goalLabel = getGoalLabel(goal, lang);
  const weightTrend = evaluateWeightTrend(profile?.weightHistory, lang);

  if (detailed.isExcluded && detailed.excludedReason === 'pregnancy_or_breastfeeding') {
    return {
      status: 'excluded_pregnancy',
      isPersonalized: false,
      targetCalories: null,
      tdee: null,
      bmr: null,
      goal,
      goalLabel,
      explanation:
        lang === 'fr'
          ? 'Les objectifs caloriques automatiques sont désactivés pendant la grossesse ou l’allaitement. Vous pouvez continuer à enregistrer vos repas librement.'
          : 'Automated calorie targets are turned off during pregnancy or breastfeeding. You can still log your meals freely.',
      safetyNote:
        lang === 'fr'
          ? 'Pour un suivi nutritionnel adapté pendant cette période, suivez l’avis de votre professionnel de santé.'
          : 'For tailored nutrition guidance during this period, please follow your healthcare professional’s advice.',
      needsProfileCompletion: false,
      completionPercentage: completion.percentage,
      missingFieldLabels: [],
      issues: detailed.issues,
      detailed,
      weightTrend
    };
  }

  if (detailed.isExcluded && detailed.excludedReason === 'minor') {
    return {
      status: 'excluded_minor',
      isPersonalized: false,
      targetCalories: null,
      tdee: null,
      bmr: null,
      goal,
      goalLabel,
      explanation:
        lang === 'fr'
          ? 'Les objectifs caloriques automatiques sont réservés aux adultes (18 ans et plus). Vous pouvez suivre vos repas et découvrir vos habitudes sans objectif chiffré.'
          : 'Automated calorie targets are only calculated for adults (18+). You can still log meals and explore your food habits freely.',
      safetyNote:
        lang === 'fr'
          ? 'Les besoins nutritionnels des moins de 18 ans évoluent avec la croissance et nécessitent un avis médical si besoin.'
          : 'Nutrition needs under 18 change with growth and are best guided by a parent or health professional.',
      needsProfileCompletion: false,
      completionPercentage: completion.percentage,
      missingFieldLabels: [],
      issues: detailed.issues,
      detailed,
      weightTrend
    };
  }

  if (!detailed.valid || !detailed.isPersonalized) {
    const missingFields = Array.from(
      new Set(detailed.issues.map(i => mapMissingFieldLabel(i.field, lang)))
    );
    return {
      status: 'incomplete',
      isPersonalized: false,
      targetCalories: null,
      tdee: null,
      bmr: null,
      goal,
      goalLabel,
      explanation:
        lang === 'fr'
          ? 'Complétez votre profil (âge, sexe, taille, poids et activité) pour calculer votre référence énergétique quotidienne. MboaFit n’invente jamais vos mesures.'
          : 'Complete your profile (age, sex, height, weight, and activity) to estimate your personal daily energy reference. MboaFit never guesses missing details.',
      safetyNote: null,
      needsProfileCompletion: true,
      completionPercentage: completion.percentage,
      missingFieldLabels: missingFields,
      issues: detailed.issues,
      detailed,
      weightTrend
    };
  }

  const effectiveTarget =
    typeof dailyGoalOverride === 'number' &&
    Number.isFinite(dailyGoalOverride) &&
    dailyGoalOverride >= detailed.floor &&
    dailyGoalOverride <= detailed.ceiling
      ? Math.round(dailyGoalOverride)
      : detailed.targetCalories;

  const activityText = getActivityLabel(profile?.activityLevel, lang);
  let goalAdjustmentText: string;
  if (goal === 'Lose Weight') {
    goalAdjustmentText =
      lang === 'fr'
        ? 'avec une légère réduction progressive pour votre objectif de perte de poids'
        : 'with a moderate, steady reduction for your weight-loss goal';
  } else if (goal === 'Gain Weight') {
    goalAdjustmentText =
      lang === 'fr'
        ? 'avec un léger surplus progressif pour votre objectif de prise de poids'
        : 'with a gentle surplus for your weight-gain goal';
  } else if (goal === 'Build Muscle') {
    goalAdjustmentText =
      lang === 'fr'
        ? 'avec un léger surplus orienté vers la prise de muscle'
        : 'with a light surplus focused on building muscle';
  } else if (goal === 'Explore') {
    goalAdjustmentText =
      lang === 'fr'
        ? 'comme repère d’équilibre pendant que vous explorez vos habitudes'
        : 'as a balanced everyday reference while you explore your habits';
  } else {
    goalAdjustmentText =
      lang === 'fr'
        ? 'pour rester proche de votre équilibre énergétique quotidien'
        : 'to stay close to your everyday energy balance';
  }

  const explanation =
    lang === 'fr'
      ? `Estimé à ~${effectiveTarget.toLocaleString()} kcal/jour à partir de votre profil (${profile?.age} ans, ${profile?.heightCm} cm, ${profile?.weightKg} kg, ${activityText}), ${goalAdjustmentText}. C’est un repère approximatif que vous pouvez ajuster à tout moment.`
      : `Estimated at ~${effectiveTarget.toLocaleString()} kcal/day from your profile (age ${profile?.age}, ${profile?.heightCm} cm, ${profile?.weightKg} kg, ${activityText}), ${goalAdjustmentText}. This is an everyday estimate you can update anytime.`;

  return {
    status: 'personalized',
    isPersonalized: true,
    targetCalories: effectiveTarget,
    tdee: detailed.tdee,
    bmr: detailed.bmr,
    goal,
    goalLabel,
    explanation,
    safetyNote:
      lang === 'fr'
        ? 'Estimation générale de bien-être, et non un avis médical.'
        : 'General wellness estimate — not medical advice.',
    needsProfileCompletion: false,
    completionPercentage: completion.percentage,
    missingFieldLabels: [],
    issues: [],
    detailed,
    weightTrend
  };
}

/**
 * Strictly owner-isolated reversible "Finished logging for today" storage helpers.
 */
export function getCompletedDatesForOwner(
  ownerId: string | null | undefined,
  persistedMap?: Record<string, boolean>
): Record<string, boolean> {
  const key = `${COMPLETED_DATES_STORAGE_PREFIX}${normalizeOwnerKey(ownerId)}`;
  let localMap: Record<string, boolean> = {};
  try {
    if (typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem(key);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          for (const [k, v] of Object.entries(parsed)) {
            if (/^\d{4}-\d{2}-\d{2}$/.test(k) && v === true) {
              localMap[k] = true;
            }
          }
        }
      }
    }
  } catch {
    localMap = {};
  }

  if (persistedMap && typeof persistedMap === 'object') {
    for (const [k, v] of Object.entries(persistedMap)) {
      if (/^\d{4}-\d{2}-\d{2}$/.test(k)) {
        if (v === true) localMap[k] = true;
      }
    }
  }

  return localMap;
}

export function isDayMarkedComplete(
  ownerId: string | null | undefined,
  dateKey: string,
  persistedMap?: Record<string, boolean>
): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return false;
  const map = getCompletedDatesForOwner(ownerId, persistedMap);
  return map[dateKey] === true;
}

export function setDayMarkedComplete(
  ownerId: string | null | undefined,
  dateKey: string,
  completed: boolean
): Record<string, boolean> {
  const owner = normalizeOwnerKey(ownerId);
  const key = `${COMPLETED_DATES_STORAGE_PREFIX}${owner}`;
  const current = getCompletedDatesForOwner(owner);
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) {
    if (completed) {
      current[dateKey] = true;
    } else {
      delete current[dateKey];
    }
  }
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(key, JSON.stringify(current));
    }
  } catch {
    // Graceful no-op if storage unavailable
  }
  return current;
}

export function clearCompletedDatesForOwner(ownerId: string | null | undefined): void {
  const key = `${COMPLETED_DATES_STORAGE_PREFIX}${normalizeOwnerKey(ownerId)}`;
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(key);
    }
  } catch {
    // Ignore storage errors
  }
}

/**
 * Evaluates comparison against a user's personal daily reference ONLY when:
 * 1. The user explicitly marked that day as "Finished logging for today", AND
 * 2. The user has a valid personalized adult profile, AND
 * 3. At least one meal was logged on that day.
 */
export function evaluateCompletedDayComparison(params: {
  isDayFinished: boolean;
  loggedCalories: number;
  loggedMealsCount: number;
  profileEvaluation: PersonalNutritionEvaluation;
  lang: AppLanguage;
}): CompletedDayComparison {
  const { isDayFinished, loggedCalories, loggedMealsCount, profileEvaluation, lang } = params;

  if (
    !isDayFinished ||
    !profileEvaluation.isPersonalized ||
    profileEvaluation.targetCalories === null ||
    loggedMealsCount <= 0
  ) {
    return {
      isComparable: false,
      isDayFinished,
      loggedCalories: Math.round(loggedCalories),
      referenceCalories: null,
      progressPercent: null,
      deltaCalories: null,
      status: 'unavailable',
      plainSummary: null
    };
  }

  const ref = profileEvaluation.targetCalories;
  const roundedLogged = Math.round(loggedCalories);
  const delta = roundedLogged - ref;
  const progressPercent = Math.min(140, Math.max(0, Math.round((roundedLogged / ref) * 100)));

  // Within +/- 10% of daily reference is considered on-track
  const tolerance = Math.max(120, Math.round(ref * 0.1));
  let status: CompletedDayComparison['status'] = 'within_range';
  let plainSummary: string;

  if (delta > tolerance) {
    status = 'above_reference';
    plainSummary =
      lang === 'fr'
        ? `Journée terminée à ~${roundedLogged.toLocaleString()} kcal (repère quotidien : ~${ref.toLocaleString()} kcal).`
        : `Finished day at ~${roundedLogged.toLocaleString()} kcal (daily reference: ~${ref.toLocaleString()} kcal).`;
  } else if (delta < -tolerance) {
    status = 'below_reference';
    plainSummary =
      lang === 'fr'
        ? `Journée terminée à ~${roundedLogged.toLocaleString()} kcal (repère quotidien : ~${ref.toLocaleString()} kcal).`
        : `Finished day at ~${roundedLogged.toLocaleString()} kcal (daily reference: ~${ref.toLocaleString()} kcal).`;
  } else {
    status = 'within_range';
    plainSummary =
      lang === 'fr'
        ? `Journée terminée tout près de votre repère quotidien (~${roundedLogged.toLocaleString()} / ~${ref.toLocaleString()} kcal).`
        : `Finished day close to your daily reference (~${roundedLogged.toLocaleString()} / ~${ref.toLocaleString()} kcal).`;
  }

  return {
    isComparable: true,
    isDayFinished: true,
    loggedCalories: roundedLogged,
    referenceCalories: ref,
    progressPercent,
    deltaCalories: delta,
    status,
    plainSummary
  };
}
