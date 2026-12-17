import { normalizeOwnerKey } from '../nutrition/nutritionIntelligenceEngine';

export type CoachFeedbackVote = 'helpful' | 'not_helpful';

export interface WeeklyChallengeState {
  id: string;
  titleEn: string;
  titleFr: string;
  descriptionEn: string;
  descriptionFr: string;
  acceptedAt: number;
  completedAt?: number;
}

export interface GentleReminderPreference {
  enabled: boolean;
  preferredWindow: 'lunch' | 'dinner' | 'both';
}

export interface OwnerEngagementState {
  version: 1;
  ownerId: string;
  savedFoodIds: string[];
  dismissedFoodIds: string[];
  coachFeedback: Record<string, CoachFeedbackVote>;
  activeChallenge: WeeklyChallengeState | null;
  reminder: GentleReminderPreference;
}

const ENGAGEMENT_STORAGE_PREFIX = 'mboafit_engagement_state_';

function getStorageKey(ownerId?: string | null): string {
  return `${ENGAGEMENT_STORAGE_PREFIX}${normalizeOwnerKey(ownerId)}`;
}

function createDefaultState(ownerId: string): OwnerEngagementState {
  return {
    version: 1,
    ownerId,
    savedFoodIds: [],
    dismissedFoodIds: [],
    coachFeedback: {},
    activeChallenge: null,
    reminder: {
      enabled: false,
      preferredWindow: 'dinner'
    }
  };
}

export function loadEngagementState(ownerId?: string | null): OwnerEngagementState {
  const owner = normalizeOwnerKey(ownerId);
  const key = getStorageKey(owner);
  try {
    if (typeof localStorage === 'undefined') return createDefaultState(owner);
    const raw = localStorage.getItem(key);
    if (!raw) return createDefaultState(owner);
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || parsed.ownerId !== owner) {
      return createDefaultState(owner);
    }
    return {
      version: 1,
      ownerId: owner,
      savedFoodIds: Array.isArray(parsed.savedFoodIds) ? parsed.savedFoodIds.filter((s: unknown) => typeof s === 'string') : [],
      dismissedFoodIds: Array.isArray(parsed.dismissedFoodIds) ? parsed.dismissedFoodIds.filter((s: unknown) => typeof s === 'string') : [],
      coachFeedback: parsed.coachFeedback && typeof parsed.coachFeedback === 'object' ? parsed.coachFeedback : {},
      activeChallenge: parsed.activeChallenge && typeof parsed.activeChallenge === 'object' ? parsed.activeChallenge : null,
      reminder:
        parsed.reminder && typeof parsed.reminder === 'object'
          ? {
              enabled: Boolean(parsed.reminder.enabled),
              preferredWindow:
                parsed.reminder.preferredWindow === 'lunch' || parsed.reminder.preferredWindow === 'both'
                  ? parsed.reminder.preferredWindow
                  : 'dinner'
            }
          : { enabled: false, preferredWindow: 'dinner' }
    };
  } catch {
    return createDefaultState(owner);
  }
}

function saveEngagementState(state: OwnerEngagementState): void {
  const key = getStorageKey(state.ownerId);
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(key, JSON.stringify(state));
    }
  } catch {
    // Graceful no-op when storage unavailable
  }
}

export function toggleSavedFood(ownerId: string | null | undefined, foodId: string): OwnerEngagementState {
  const state = loadEngagementState(ownerId);
  if (!foodId) return state;
  if (state.savedFoodIds.includes(foodId)) {
    state.savedFoodIds = state.savedFoodIds.filter(id => id !== foodId);
  } else {
    state.savedFoodIds = [foodId, ...state.savedFoodIds].slice(0, 30);
    // Un-dismiss if the user explicitly saves it
    state.dismissedFoodIds = state.dismissedFoodIds.filter(id => id !== foodId);
  }
  saveEngagementState(state);
  return state;
}

export function dismissMealSuggestion(ownerId: string | null | undefined, foodId: string): OwnerEngagementState {
  const state = loadEngagementState(ownerId);
  if (!foodId) return state;
  if (!state.dismissedFoodIds.includes(foodId)) {
    state.dismissedFoodIds = [foodId, ...state.dismissedFoodIds].slice(0, 40);
  }
  saveEngagementState(state);
  return state;
}

export function recordCoachFeedback(
  ownerId: string | null | undefined,
  tipId: string,
  vote: CoachFeedbackVote
): OwnerEngagementState {
  const state = loadEngagementState(ownerId);
  if (!tipId) return state;
  state.coachFeedback = {
    ...state.coachFeedback,
    [tipId]: vote
  };
  saveEngagementState(state);
  return state;
}

export function acceptWeeklyChallenge(
  ownerId: string | null | undefined,
  challenge: Omit<WeeklyChallengeState, 'acceptedAt'>
): OwnerEngagementState {
  const state = loadEngagementState(ownerId);
  state.activeChallenge = {
    ...challenge,
    acceptedAt: Date.now()
  };
  saveEngagementState(state);
  return state;
}

export function completeWeeklyChallenge(ownerId: string | null | undefined): OwnerEngagementState {
  const state = loadEngagementState(ownerId);
  if (state.activeChallenge) {
    state.activeChallenge = {
      ...state.activeChallenge,
      completedAt: Date.now()
    };
  }
  saveEngagementState(state);
  return state;
}

export function setReminderPreference(
  ownerId: string | null | undefined,
  reminder: GentleReminderPreference
): OwnerEngagementState {
  const state = loadEngagementState(ownerId);
  state.reminder = reminder;
  saveEngagementState(state);
  return state;
}

export function clearEngagementState(ownerId?: string | null): void {
  const key = getStorageKey(ownerId);
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(key);
    }
  } catch {
    // Ignore storage errors
  }
}
