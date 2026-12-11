/// <reference types="vite/client" />

export type FictionalRecapScenarioId = 'comparable' | 'sparse';

export interface FictionalMealIdea {
  nameEn: string;
  nameFr: string;
  servingBasisEn: string;
  servingBasisFr: string;
  estimatedCalories: number;
  noteEn: string;
  noteFr: string;
}

export interface FictionalHistoricalComparison {
  labelEn: string;
  labelFr: string;
  detailEn: string;
  detailFr: string;
}

export interface FictionalRecapScenario {
  id: FictionalRecapScenarioId;
  isFictional: true;
  isComparable: boolean;
  tabLabelEn: string;
  tabLabelFr: string;
  periodLabelEn: string;
  periodLabelFr: string;
  loggedMealsCount: number;
  loggedDaysCount: number;
  unloggedDaysCount: number;
  avgLoggedDayCalories: number;
  activityHeadlineEn: string;
  activityHeadlineFr: string;
  activityDetailEn: string;
  activityDetailFr: string;
  /** Present ONLY in the explicitly comparable fictional example (strictly 1 comparison). */
  historicalComparison: FictionalHistoricalComparison | null;
  comparisonOmittedReasonEn: string | null;
  comparisonOmittedReasonFr: string | null;
  mealIdea: FictionalMealIdea;
}

/**
 * Strictly dev-only preview guard.
 * - Off by default even in development unless ?recapDemo=1 is explicitly provided.
 * - Always returns false in production builds (import.meta.env.DEV !== true).
 */
export function isRecapDemoEnabled(options?: {
  isDevBuild?: boolean;
  search?: string;
}): boolean {
  const isDev =
    typeof options?.isDevBuild === 'boolean'
      ? options.isDevBuild
      : Boolean(import.meta.env && import.meta.env.DEV);

  if (!isDev) {
    return false;
  }

  const searchStr =
    typeof options?.search === 'string'
      ? options.search
      : typeof window !== 'undefined' && window.location
      ? window.location.search
      : '';

  if (!searchStr) {
    return false;
  }

  try {
    return new URLSearchParams(searchStr).get('recapDemo') === '1';
  } catch {
    return false;
  }
}

export const FICTIONAL_RECAP_SCENARIOS: Record<
  FictionalRecapScenarioId,
  FictionalRecapScenario
> = {
  comparable: {
    id: 'comparable',
    isFictional: true,
    isComparable: true,
    tabLabelEn: 'Comparable example',
    tabLabelFr: 'Exemple comparable',
    periodLabelEn: 'Fictional week: Nov 9 – Nov 15',
    periodLabelFr: 'Semaine fictive : 9 – 15 nov.',
    loggedMealsCount: 11,
    loggedDaysCount: 5,
    unloggedDaysCount: 2,
    avgLoggedDayCalories: 1840,
    activityHeadlineEn: '11 logged entries across 5 of 7 days',
    activityHeadlineFr: '11 entrées enregistrées sur 5 jours sur 7',
    activityDetailEn:
      'Logged calorie estimate: ~1,840 kcal per logged day. The 2 unlogged days remain unknown, and entry counts do not establish full-day completeness.',
    activityDetailFr:
      'Estimation calorique enregistrée : ~1 840 kcal par jour enregistré. Les 2 jours non enregistrés restent inconnus et le nombre d’entrées n’établit pas des journées complètes.',
    historicalComparison: {
      labelEn: 'Comparison vs prior fictional week (Nov 2 – Nov 8)',
      labelFr: 'Comparaison vs semaine fictive précédente (2 – 8 nov.)',
      detailEn:
        '5 of 7 logged days compared with 4 of 7 logged days in the prior fictional week (+1 logged day). Both fictional weeks are explicitly comparable.',
      detailFr:
        '5 jours enregistrés sur 7 contre 4 jours enregistrés sur 7 la semaine fictive précédente (+1 jour enregistré). Les deux semaines fictives sont explicitement comparables.'
    },
    comparisonOmittedReasonEn: null,
    comparisonOmittedReasonFr: null,
    mealIdea: {
      nameEn: 'Ndolé & Boiled Plantain',
      nameFr: 'Ndolé et Plantain Bouilli',
      servingBasisEn: '1 plate (~350g)',
      servingBasisFr: '1 assiette (~350g)',
      estimatedCalories: 620,
      noteEn:
        'Traditional bitterleaf and groundnut stew served with boiled plantain. Values are estimates that vary by ingredients, preparation, and serving.',
      noteFr:
        'Ragoût traditionnel de feuilles amères aux arachides avec plantain bouilli. Les valeurs sont des estimations qui varient selon les ingrédients, la préparation et la portion.'
    }
  },
  sparse: {
    id: 'sparse',
    isFictional: true,
    isComparable: false,
    tabLabelEn: 'Sparse example',
    tabLabelFr: 'Exemple partiel',
    periodLabelEn: 'Fictional week: Nov 9 – Nov 15',
    periodLabelFr: 'Semaine fictive : 9 – 15 nov.',
    loggedMealsCount: 2,
    loggedDaysCount: 2,
    unloggedDaysCount: 5,
    avgLoggedDayCalories: 710,
    activityHeadlineEn: '2 logged entries across 2 of 7 days',
    activityHeadlineFr: '2 entrées enregistrées sur 2 jours sur 7',
    activityDetailEn:
      'Logged calorie estimate: ~710 kcal per logged day. The 5 unlogged days remain unknown, and entry counts do not establish full-day completeness.',
    activityDetailFr:
      'Estimation calorique enregistrée : ~710 kcal par jour enregistré. Les 5 jours non enregistrés restent inconnus et le nombre d’entrées n’établit pas des journées complètes.',
    historicalComparison: null,
    comparisonOmittedReasonEn:
      'Historical comparison omitted: this sparse fictional example has only 2 of 7 logged days, which is not comparable against a prior week.',
    comparisonOmittedReasonFr:
      'Comparaison historique omise : cet exemple fictif partiel compte seulement 2 jours enregistrés sur 7, ce qui n’est pas comparable à une semaine précédente.',
    mealIdea: {
      nameEn: 'Grilled Fish (Poisson Braisé) & Miondo',
      nameFr: 'Poisson Braisé et Miondo',
      servingBasisEn: '1 serving (~320g)',
      servingBasisFr: '1 portion (~320g)',
      estimatedCalories: 490,
      noteEn:
        'Charcoal-grilled spiced fish paired with cassava baton (miondo). Values are estimates that vary by ingredients, preparation, and serving.',
      noteFr:
        'Poisson braisé aux épices accompagné de bâton de manioc (miondo). Les valeurs sont des estimations qui varient selon les ingrédients, la préparation et la portion.'
    }
  }
};
