export type GoalValidationIssueCode =
  | 'MISSING_AGE'
  | 'MINOR_EXCLUDED'
  | 'INVALID_AGE'
  | 'MISSING_HEIGHT'
  | 'INVALID_HEIGHT'
  | 'MISSING_WEIGHT'
  | 'INVALID_WEIGHT'
  | 'MISSING_SEX'
  | 'UNSUPPORTED_SEX_FOR_EQUATION'
  | 'MISSING_ACTIVITY'
  | 'INVALID_ACTIVITY'
  | 'PREGNANCY_OR_BREASTFEEDING_EXCLUDED'
  | 'INVALID_TARGET_WEIGHT'
  | 'GOAL_TARGET_WEIGHT_CONFLICT'
  | 'EXTREME_TARGET_WEIGHT'
  | 'EXTREME_DEADLINE';

export interface GoalValidationIssue {
  code: GoalValidationIssueCode;
  field: 'age' | 'heightCm' | 'weightKg' | 'sex' | 'activityLevel' | 'healthConditions' | 'targetWeightKg' | 'primaryGoal';
  severity: 'error' | 'excluded';
  messageEn: string;
  messageFr: string;
}

export interface GoalProfileValidationResult {
  valid: boolean;
  isExcluded: boolean;
  excludedReason: 'minor' | 'pregnancy_or_breastfeeding' | null;
  normalizedSex: 'Male' | 'Female' | null;
  normalizedActivity: 'Sedentary' | 'Lightly Active' | 'Moderately Active' | 'Very Active' | null;
  activityMultiplier: number | null;
  issues: GoalValidationIssue[];
}

export interface DailyTargetDetailedResult {
  valid: boolean;
  isPersonalized: boolean;
  targetSource: 'personalized' | 'general_reference';
  targetCalories: number;
  tdee: number | null;
  bmr: number | null;
  floor: number;
  ceiling: number;
  isExcluded: boolean;
  excludedReason: 'minor' | 'pregnancy_or_breastfeeding' | null;
  issues: GoalValidationIssue[];
}

export interface DailyTargetNoticeResult {
  showNotice: boolean;
  message: string | null;
}

export const GENERAL_REFERENCE_CALORIES = 2000;
export const ADULT_MIN_AGE = 18;
export const ADULT_MAX_AGE = 120;
export const MIN_HEIGHT_CM = 100;
export const MAX_HEIGHT_CM = 250;
export const MIN_WEIGHT_KG = 30;
export const MAX_WEIGHT_KG = 300;
export const MAX_DAILY_CALORIE_TARGET = 4500;
export const MAX_SAFE_WEEKLY_LOSS_KG = 1.0;
export const MAX_SAFE_WEEKLY_GAIN_KG = 0.75;

const PREGNANCY_BREASTFEEDING_PATTERNS = [
  /\bpregnant\b/i,
  /\bpregnancy\b/i,
  /\bbreastfeed/i,
  /\blactat/i,
  /\bnursing\b/i,
  /\benceinte\b/i,
  /\bgrossesse\b/i,
  /\ballait/i
];

function unwrapProfile(input: any): any {
  if (!input || typeof input !== 'object') return null;
  if ('profile' in input && input.profile && typeof input.profile === 'object') {
    return input.profile;
  }
  return input;
}

function normalizeBiologicalSex(raw: unknown): {
  value: 'Male' | 'Female' | null;
  state: 'valid' | 'missing' | 'unsupported';
} {
  if (raw === undefined || raw === null || (typeof raw === 'string' && raw.trim() === '')) {
    return { value: null, state: 'missing' };
  }
  if (typeof raw !== 'string') {
    return { value: null, state: 'unsupported' };
  }
  const lowered = raw.trim().toLowerCase();
  if (lowered === 'male' || lowered === 'homme' || lowered === 'm') {
    return { value: 'Male', state: 'valid' };
  }
  if (lowered === 'female' || lowered === 'femme' || lowered === 'f') {
    return { value: 'Female', state: 'valid' };
  }
  return { value: null, state: 'unsupported' };
}

function normalizeActivityLevel(raw: unknown): {
  value: 'Sedentary' | 'Lightly Active' | 'Moderately Active' | 'Very Active' | null;
  multiplier: number | null;
  state: 'valid' | 'missing' | 'invalid';
} {
  if (raw === undefined || raw === null || (typeof raw === 'string' && raw.trim() === '')) {
    return { value: null, multiplier: null, state: 'missing' };
  }
  if (typeof raw !== 'string') {
    return { value: null, multiplier: null, state: 'invalid' };
  }
  const lowered = raw.trim().toLowerCase();
  if (lowered === 'sedentary' || lowered === 'sédentaire') {
    return { value: 'Sedentary', multiplier: 1.2, state: 'valid' };
  }
  if (lowered === 'lightly active' || lowered === 'light' || lowered === 'légèrement actif') {
    return { value: 'Lightly Active', multiplier: 1.375, state: 'valid' };
  }
  if (lowered === 'moderately active' || lowered === 'moderate' || lowered === 'modérément actif') {
    return { value: 'Moderately Active', multiplier: 1.55, state: 'valid' };
  }
  if (lowered === 'very active' || lowered === 'very' || lowered === 'très actif') {
    return { value: 'Very Active', multiplier: 1.725, state: 'valid' };
  }
  return { value: null, multiplier: null, state: 'invalid' };
}

export function hasPregnancyOrBreastfeedingCondition(profInput: any): boolean {
  const prof = unwrapProfile(profInput);
  if (!prof) return false;
  if (prof.isPregnant === true || prof.isBreastfeeding === true) return true;
  const rawConditions = prof.healthConditions;
  const list: string[] = Array.isArray(rawConditions)
    ? rawConditions.filter((c): c is string => typeof c === 'string')
    : typeof rawConditions === 'string'
      ? [rawConditions]
      : [];
  return list.some(cond => PREGNANCY_BREASTFEEDING_PATTERNS.some(rx => rx.test(cond)));
}

/**
 * Validates an adult user profile for automated calorie target calculation.
 * - Never silently defaults missing age, height, weight, sex, or activity level.
 * - Excludes minors (< 18) and pregnancy/breastfeeding profiles from automated weight targets.
 * - Validates realistic ranges, goal vs target-weight consistency, and extreme deadlines/targets.
 */
export function validateGoalProfile(profInput: any): GoalProfileValidationResult {
  const prof = unwrapProfile(profInput);
  const issues: GoalValidationIssue[] = [];
  let excludedReason: 'minor' | 'pregnancy_or_breastfeeding' | null = null;

  if (!prof || typeof prof !== 'object') {
    return {
      valid: false,
      isExcluded: false,
      excludedReason: null,
      normalizedSex: null,
      normalizedActivity: null,
      activityMultiplier: null,
      issues: [
        {
          code: 'MISSING_AGE',
          field: 'age',
          severity: 'error',
          messageEn: 'Enter your age (18+) to calculate a personalized adult estimate.',
          messageFr: 'Saisissez votre âge (18 ans et plus) pour calculer une estimation adulte personnalisée.'
        }
      ]
    };
  }

  // 1. Pregnancy / breastfeeding exclusion
  if (hasPregnancyOrBreastfeedingCondition(prof)) {
    excludedReason = 'pregnancy_or_breastfeeding';
    issues.push({
      code: 'PREGNANCY_OR_BREASTFEEDING_EXCLUDED',
      field: 'healthConditions',
      severity: 'excluded',
      messageEn:
        'Automated calorie and weight targets are not calculated during pregnancy or breastfeeding. Please follow guidance from a qualified health professional.',
      messageFr:
        'Les objectifs caloriques ou de poids automatiques ne sont pas calculés pendant la grossesse ou l’allaitement. Suivez les recommandations d’un professionnel de santé.'
    });
  }

  const isBlankInput = (val: any) =>
    val === undefined || val === null || (typeof val === 'string' && val.trim() === '');

  // 2. Age validation (adults 18+ only)
  const rawAge = prof.age;
  const ageNum = typeof rawAge === 'number' ? rawAge : typeof rawAge === 'string' && rawAge.trim() !== '' ? Number(rawAge) : NaN;
  if (isBlankInput(rawAge)) {
    issues.push({
      code: 'MISSING_AGE',
      field: 'age',
      severity: 'error',
      messageEn: 'Age is required for a personalized estimate.',
      messageFr: 'L’âge est requis pour une estimation personnalisée.'
    });
  } else if (!Number.isFinite(ageNum) || ageNum <= 0 || ageNum > ADULT_MAX_AGE) {
    issues.push({
      code: 'INVALID_AGE',
      field: 'age',
      severity: 'error',
      messageEn: `Enter a valid adult age between ${ADULT_MIN_AGE} and ${ADULT_MAX_AGE}.`,
      messageFr: `Saisissez un âge adulte valide entre ${ADULT_MIN_AGE} et ${ADULT_MAX_AGE} ans.`
    });
  } else if (ageNum < ADULT_MIN_AGE) {
    if (!excludedReason) excludedReason = 'minor';
    issues.push({
      code: 'MINOR_EXCLUDED',
      field: 'age',
      severity: 'excluded',
      messageEn:
        'Automated calorie and weight targets are only available for adults (18+). You can still log meals freely using general information.',
      messageFr:
        'Les objectifs caloriques ou de poids automatiques sont réservés aux adultes (18 ans et plus). Vous pouvez continuer à enregistrer vos repas librement.'
    });
  }

  // 3. Biological sex (required for Mifflin-St Jeor — never silently map 'Other' to Female)
  const sexCheck = normalizeBiologicalSex(prof.sex);
  if (sexCheck.state === 'missing') {
    issues.push({
      code: 'MISSING_SEX',
      field: 'sex',
      severity: 'error',
      messageEn: 'Select Male or Female for the Mifflin-St Jeor calorie equation.',
      messageFr: 'Sélectionnez Homme ou Femme pour l’équation calorique Mifflin-St Jeor.'
    });
  } else if (sexCheck.state === 'unsupported') {
    issues.push({
      code: 'UNSUPPORTED_SEX_FOR_EQUATION',
      field: 'sex',
      severity: 'error',
      messageEn:
        'The standard Mifflin-St Jeor formula requires selecting Male or Female. You can keep the general reference or set a manual daily target.',
      messageFr:
        'La formule standard Mifflin-St Jeor nécessite de choisir Homme ou Femme. Vous pouvez conserver la référence générale ou définir un objectif manuel.'
    });
  }

  // 4. Height validation
  const rawHeight = prof.heightCm;
  const heightNum =
    typeof rawHeight === 'number'
      ? rawHeight
      : typeof rawHeight === 'string' && rawHeight.trim() !== ''
        ? Number(rawHeight)
        : NaN;
  if (isBlankInput(rawHeight)) {
    issues.push({
      code: 'MISSING_HEIGHT',
      field: 'heightCm',
      severity: 'error',
      messageEn: 'Height (cm) is required for a personalized estimate.',
      messageFr: 'La taille (cm) est requise pour une estimation personnalisée.'
    });
  } else if (!Number.isFinite(heightNum) || heightNum < MIN_HEIGHT_CM || heightNum > MAX_HEIGHT_CM) {
    issues.push({
      code: 'INVALID_HEIGHT',
      field: 'heightCm',
      severity: 'error',
      messageEn: `Enter a valid height between ${MIN_HEIGHT_CM} and ${MAX_HEIGHT_CM} cm.`,
      messageFr: `Saisissez une taille valide entre ${MIN_HEIGHT_CM} et ${MAX_HEIGHT_CM} cm.`
    });
  }

  // 5. Weight validation
  const rawWeight = prof.weightKg;
  const weightNum =
    typeof rawWeight === 'number'
      ? rawWeight
      : typeof rawWeight === 'string' && rawWeight.trim() !== ''
        ? Number(rawWeight)
        : NaN;
  if (isBlankInput(rawWeight)) {
    issues.push({
      code: 'MISSING_WEIGHT',
      field: 'weightKg',
      severity: 'error',
      messageEn: 'Current weight (kg) is required for a personalized estimate.',
      messageFr: 'Le poids actuel (kg) est requis pour une estimation personnalisée.'
    });
  } else if (!Number.isFinite(weightNum) || weightNum < MIN_WEIGHT_KG || weightNum > MAX_WEIGHT_KG) {
    issues.push({
      code: 'INVALID_WEIGHT',
      field: 'weightKg',
      severity: 'error',
      messageEn: `Enter a valid weight between ${MIN_WEIGHT_KG} and ${MAX_WEIGHT_KG} kg.`,
      messageFr: `Saisissez un poids valide entre ${MIN_WEIGHT_KG} et ${MAX_WEIGHT_KG} kg.`
    });
  }

  // 6. Activity level validation (never silently default to 1.2)
  const actCheck = normalizeActivityLevel(prof.activityLevel);
  if (actCheck.state === 'missing') {
    issues.push({
      code: 'MISSING_ACTIVITY',
      field: 'activityLevel',
      severity: 'error',
      messageEn: 'Select your activity level for a personalized estimate.',
      messageFr: 'Sélectionnez votre niveau d’activité pour une estimation personnalisée.'
    });
  } else if (actCheck.state === 'invalid') {
    issues.push({
      code: 'INVALID_ACTIVITY',
      field: 'activityLevel',
      severity: 'error',
      messageEn: 'Select a valid activity level.',
      messageFr: 'Sélectionnez un niveau d’activité valide.'
    });
  }

  // 7. Target weight & goal consistency validation (when targetWeightKg is provided)
  const rawTargetWeight = prof.targetWeightKg;
  if (!isBlankInput(rawTargetWeight)) {
    const targetWeightNum = Number(rawTargetWeight);
    if (!Number.isFinite(targetWeightNum) || targetWeightNum < MIN_WEIGHT_KG || targetWeightNum > MAX_WEIGHT_KG) {
      issues.push({
        code: 'INVALID_TARGET_WEIGHT',
        field: 'targetWeightKg',
        severity: 'error',
        messageEn: `Target weight must be between ${MIN_WEIGHT_KG} and ${MAX_WEIGHT_KG} kg.`,
        messageFr: `Le poids cible doit être compris entre ${MIN_WEIGHT_KG} et ${MAX_WEIGHT_KG} kg.`
      });
    } else if (Number.isFinite(weightNum) && weightNum >= MIN_WEIGHT_KG && weightNum <= MAX_WEIGHT_KG) {
      if (prof.primaryGoal === 'Lose Weight' && targetWeightNum >= weightNum) {
        issues.push({
          code: 'GOAL_TARGET_WEIGHT_CONFLICT',
          field: 'targetWeightKg',
          severity: 'error',
          messageEn: 'For a weight-loss goal, target weight should be lower than your current weight.',
          messageFr: 'Pour un objectif de perte de poids, le poids cible doit être inférieur à votre poids actuel.'
        });
      } else if (prof.primaryGoal === 'Gain Weight' && targetWeightNum <= weightNum) {
        issues.push({
          code: 'GOAL_TARGET_WEIGHT_CONFLICT',
          field: 'targetWeightKg',
          severity: 'error',
          messageEn: 'For a weight-gain goal, target weight should be higher than your current weight.',
          messageFr: 'Pour un objectif de prise de poids, le poids cible doit être supérieur à votre poids actuel.'
        });
      }

      // Check extreme target weight using target BMI if height is valid
      if (Number.isFinite(heightNum) && heightNum >= MIN_HEIGHT_CM && heightNum <= MAX_HEIGHT_CM) {
        const heightM = heightNum / 100;
        const targetBmi = targetWeightNum / (heightM * heightM);
        if (prof.primaryGoal === 'Lose Weight' && targetBmi < 17.5) {
          issues.push({
            code: 'EXTREME_TARGET_WEIGHT',
            field: 'targetWeightKg',
            severity: 'error',
            messageEn: 'This target weight is unusually low for your height. Please choose a safer, gradual target.',
            messageFr: 'Ce poids cible est anormalement bas pour votre taille. Choisissez un objectif plus sûr et progressif.'
          });
        } else if (prof.primaryGoal === 'Gain Weight' && targetBmi > 40) {
          issues.push({
            code: 'EXTREME_TARGET_WEIGHT',
            field: 'targetWeightKg',
            severity: 'error',
            messageEn: 'This target weight is unusually high for your height. Please review your target weight.',
            messageFr: 'Ce poids cible est anormalement élevé pour votre taille. Veuillez vérifier votre poids cible.'
          });
        }
      }

      // Optional deadline check if caller supplies targetWeeks or targetDate
      const hasTargetDate = !isBlankInput(prof.targetDate);
      const parsedTargetDateMs =
        hasTargetDate && (typeof prof.targetDate === 'string' || typeof prof.targetDate === 'number')
          ? new Date(prof.targetDate).getTime()
          : NaN;
      const rawWeeks =
        typeof prof.targetWeeks === 'number' && Number.isFinite(prof.targetWeeks)
          ? prof.targetWeeks
          : hasTargetDate
            ? (parsedTargetDateMs - Date.now()) / (7 * 24 * 60 * 60 * 1000)
            : null;
      if (rawWeeks !== null) {
        if (!Number.isFinite(rawWeeks)) {
          issues.push({
            code: 'EXTREME_DEADLINE',
            field: 'targetWeightKg',
            severity: 'error',
            messageEn: 'Enter a valid future goal date.',
            messageFr: 'Saisissez une date d’objectif future valide.'
          });
        } else if (rawWeeks <= 0) {
          issues.push({
            code: 'EXTREME_DEADLINE',
            field: 'targetWeightKg',
            severity: 'error',
            messageEn: 'Goal deadline must be in the future.',
            messageFr: 'L’échéance de l’objectif doit être dans le futur.'
          });
        } else {
          const weeklyRate = Math.abs(targetWeightNum - weightNum) / rawWeeks;
          if (prof.primaryGoal === 'Lose Weight' && weeklyRate > MAX_SAFE_WEEKLY_LOSS_KG) {
            issues.push({
              code: 'EXTREME_DEADLINE',
              field: 'targetWeightKg',
              severity: 'error',
              messageEn: `This timeline requires losing more than ${MAX_SAFE_WEEKLY_LOSS_KG} kg/week. Choose a longer, safer timeline.`,
              messageFr: `Ce délai exige de perdre plus de ${MAX_SAFE_WEEKLY_LOSS_KG} kg/semaine. Choisissez un délai plus progressif.`
            });
          } else if (prof.primaryGoal === 'Gain Weight' && weeklyRate > MAX_SAFE_WEEKLY_GAIN_KG) {
            issues.push({
              code: 'EXTREME_DEADLINE',
              field: 'targetWeightKg',
              severity: 'error',
              messageEn: `This timeline requires gaining more than ${MAX_SAFE_WEEKLY_GAIN_KG} kg/week. Choose a steadier timeline.`,
              messageFr: `Ce délai exige de prendre plus de ${MAX_SAFE_WEEKLY_GAIN_KG} kg/semaine. Choisissez un rythme plus progressif.`
            });
          }
        }
      }
    }
  }

  return {
    valid: issues.length === 0,
    isExcluded: excludedReason !== null,
    excludedReason,
    normalizedSex: sexCheck.value,
    normalizedActivity: actCheck.value,
    activityMultiplier: actCheck.multiplier,
    issues
  };
}

export function isProfileSufficientForTarget(prof: any): boolean {
  return validateGoalProfile(prof).valid;
}

export const hasMeaningfulPersonalization = isProfileSufficientForTarget;

export function calculateDailyTargetDetailed(profInput: any): DailyTargetDetailedResult {
  const prof = unwrapProfile(profInput);
  const validation = validateGoalProfile(prof);
  const floor = validation.normalizedSex === 'Female' ? 1200 : 1500;

  if (!validation.valid || !prof || !validation.normalizedSex || !validation.activityMultiplier) {
    return {
      valid: false,
      isPersonalized: false,
      targetSource: 'general_reference',
      targetCalories: GENERAL_REFERENCE_CALORIES,
      tdee: null,
      bmr: null,
      floor,
      ceiling: MAX_DAILY_CALORIE_TARGET,
      isExcluded: validation.isExcluded,
      excludedReason: validation.excludedReason,
      issues: validation.issues
    };
  }

  const weightKg = Number(prof.weightKg);
  const heightCm = Number(prof.heightCm);
  const age = Number(prof.age);

  const bmr =
    validation.normalizedSex === 'Male'
      ? 10 * weightKg + 6.25 * heightCm - 5 * age + 5
      : 10 * weightKg + 6.25 * heightCm - 5 * age - 161;

  const tdee = bmr * validation.activityMultiplier;
  let target = tdee;

  switch (prof.primaryGoal) {
    case 'Lose Weight': {
      // Moderate 15% deficit, capped at 500 kcal below TDEE to avoid extreme deficits
      const deficit = Math.min(500, tdee * 0.15);
      target = tdee - deficit;
      break;
    }
    case 'Gain Weight': {
      // Moderate 15% surplus, capped at 500 kcal above TDEE to avoid extreme targets
      const surplus = Math.min(500, tdee * 0.15);
      target = tdee + surplus;
      break;
    }
    case 'Build Muscle': {
      // Moderate 10% lean surplus, capped at 400 kcal above TDEE
      const surplus = Math.min(400, tdee * 0.10);
      target = tdee + surplus;
      break;
    }
    case 'Maintain Weight':
    case 'Eat Healthier':
    case 'Explore':
    default:
      target = tdee;
      break;
  }

  const clamped = Math.min(MAX_DAILY_CALORIE_TARGET, Math.max(floor, Math.round(target)));

  return {
    valid: true,
    isPersonalized: true,
    targetSource: 'personalized',
    targetCalories: clamped,
    tdee: Math.round(tdee),
    bmr: Math.round(bmr),
    floor,
    ceiling: MAX_DAILY_CALORIE_TARGET,
    isExcluded: false,
    excludedReason: null,
    issues: []
  };
}

export function calculateDailyTarget(prof: any): number {
  return calculateDailyTargetDetailed(prof).targetCalories;
}

/**
 * Evaluates whether to display the neutral in-app notice when today's logged calorie estimate
 * exceeds a valid personalized daily target.
 * - ONLY triggers for a valid personalized adult target (never for default 2000 kcal reference or excluded profiles).
 * - NEVER triggers lower-intake alerts from partial logs.
 * - NEVER suggests catch-up restriction or automatically alters the user's target.
 */
export function evaluateDailyTargetNotice(params: {
  loggedCalories: number;
  loggedMealsCount: number;
  profile: any;
  dailyGoal?: number;
  lang?: 'en' | 'fr';
}): DailyTargetNoticeResult {
  const { loggedCalories, loggedMealsCount, profile, dailyGoal, lang = 'en' } = params;
  const detailed = calculateDailyTargetDetailed(profile);
  if (!detailed.valid || !detailed.isPersonalized) {
    return { showNotice: false, message: null };
  }
  if (!Number.isFinite(loggedMealsCount) || loggedMealsCount <= 0) {
    return { showNotice: false, message: null };
  }
  const effectiveTarget =
    typeof dailyGoal === 'number' && Number.isFinite(dailyGoal) && dailyGoal > 0
      ? dailyGoal
      : detailed.targetCalories;
  if (!Number.isFinite(loggedCalories) || loggedCalories <= effectiveTarget) {
    return { showNotice: false, message: null };
  }

  return {
    showNotice: true,
    message:
      lang === 'fr'
        ? 'Votre estimation enregistrée dépasse votre cible quotidienne'
        : 'Your logged estimate is above your daily target'
  };
}

export function getProfileCompletion(prof: any): { percentage: number; missing: string[] } {
  let score = 0;
  const missing: string[] = [];

  if (prof?.primaryGoal) score += 10;
  else missing.push('Primary Goal');

  if (prof?.age) score += 10;
  else missing.push('Age');

  if (prof?.sex) score += 10;
  else missing.push('Gender');

  if (prof?.heightCm) score += 15;
  else missing.push('Height');

  if (prof?.weightKg) score += 15;
  else missing.push('Current Weight');

  if (prof?.activityLevel) score += 15;
  else missing.push('Activity Level');

  if (prof?.targetWeightKg) score += 15;
  else missing.push('Target Weight');

  const hasHealthConditions = Array.isArray(prof?.healthConditions)
    ? prof.healthConditions.length > 0
    : Boolean(prof?.healthConditions);
  if (hasHealthConditions) score += 5;
  else missing.push('Health Conditions');

  const hasPreferences = Array.isArray(prof?.preferences)
    ? prof.preferences.length > 0
    : Boolean(prof?.preferences);
  if (hasPreferences) score += 5;
  else missing.push('Preferences');

  return { percentage: score, missing };
}
