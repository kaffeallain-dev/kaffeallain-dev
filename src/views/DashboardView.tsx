import React, { useEffect, useMemo, useState } from "react";
import { useData } from "../context/DataContext";
import { useAuth } from "../context/AuthContext";
import { MealCategory, FoodItemTemplate } from "../types";
import {
  Plus,
  ChevronLeft,
  ChevronRight,
  Zap,
  Camera,
  Target,
  X,
  LogIn,
  Clock,
  Trash2,
  WifiOff,
  RotateCcw,
  Sparkles,
  Droplets,
  Bookmark,
  CheckCircle2
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { format, isToday, isYesterday, addDays, subDays } from "date-fns";
import { fr } from "date-fns/locale";
import { getProfileCompletion, isProfileSufficientForTarget, evaluateDailyTargetNotice } from "../lib/personalization";
import { commonFoods } from "../data/foodDatabase";
import { useI18n } from "../lib/i18n";
import { usePrefersReducedMotion } from "../lib/usePrefersReducedMotion";
import { PendingScanItem } from "../features/vision/data/pendingScanQueue";
import { loadChopLabProgress, MAX_DAILY_SESSIONS } from "../features/arena/chopLabEngine";
import {
  buildRollingLoggedDaysRhythm,
  getDeterministicDishFact,
  getArenaConsistencySummary
} from "../lib/engagementHelpers";
import { safeStorageGetItem, safeStorageSetItem } from "../lib/safeStorage";
import {
  getActiveMonthlyRecapWindow,
  isMonthlyRecapBannerDismissed,
  dismissMonthlyRecapBanner
} from "../features/recap/monthlyRecapEngine";
import {
  loadEngagementState,
  completeWeeklyChallenge,
  toggleSavedFood,
  type OwnerEngagementState
} from "../features/engagement/engagementStore";
import type { FreeScanQuotaSnapshot } from "../features/entitlements/scanQuota";

export default function DashboardView({
  onLogFood,
  onOpenSettings,
  onOpenOnboarding,
  onStartScan,
  onOpenArena,
  onOpenMonthlyRecap,
  forceMonthlyRecapPreview = false,
  pendingScans = [],
  isOnline = true,
  onAnalyzePendingScan,
  onRemovePendingScan,
  freeScanQuota = null,
}: {
  onLogFood: (meal: MealCategory, food?: any, record?: any) => void;
  onOpenSettings: () => void;
  onOpenOnboarding?: () => void;
  onStartScan?: () => void;
  onOpenArena?: () => void;
  onOpenMonthlyRecap?: (year: number, monthIndex: number) => void;
  forceMonthlyRecapPreview?: boolean;
  pendingScans?: PendingScanItem[];
  isOnline?: boolean;
  onAnalyzePendingScan?: (item: PendingScanItem) => void;
  onRemovePendingScan?: (id: string) => void;
  freeScanQuota?: FreeScanQuotaSnapshot | null;
}) {
  const { t, lang } = useI18n();
  const prefersReducedMotion = usePrefersReducedMotion();
  const { user, signInWithGoogle } = useAuth();
  const dateLocale = lang === 'fr' ? fr : undefined;
  const {
    settings,
    selectedDate,
    setSelectedDate,
    selectedDateConsumptions,
    allConsumptions,
    customFoods,
  } = useData();

  const safeDailyGoal =
    Number.isFinite(settings.dailyGoal) && settings.dailyGoal > 0 ? settings.dailyGoal : 2000;
  const totalCalories = selectedDateConsumptions.reduce(
    (sum, item) => sum + (Number(item.calories) || 0),
    0,
  );
  const remainingCalories = Math.max(0, safeDailyGoal - totalCalories);
  const rawProgressPercentage = (totalCalories / safeDailyGoal) * 100;
  const progressPercentage = Math.min(100, rawProgressPercentage);
  const macroTotals = useMemo(
    () =>
      selectedDateConsumptions.reduce(
        (acc, item) => ({
          protein: acc.protein + (Number(item.protein) || 0),
          carbs: acc.carbs + (Number(item.carbs) || 0),
          fat: acc.fat + (Number(item.fat) || 0)
        }),
        { protein: 0, carbs: 0, fat: 0 }
      ),
    [selectedDateConsumptions]
  );

  const activeOwnerId = settings.id || 'guest';
  const profilePromptDismissKey = `mboafit_profile_prompt_dismissed_${activeOwnerId}`;

  const [isPromptDismissed, setIsPromptDismissed] = useState<boolean>(() => {
    return (
      safeStorageGetItem(profilePromptDismissKey) === 'true' ||
      (!user && safeStorageGetItem('mboafit_profile_prompt_dismissed') === 'true')
    );
  });
  const [dismissedFactKey, setDismissedFactKey] = useState<string | null>(null);

  const monthlyRecapWindow = useMemo(
    () => getActiveMonthlyRecapWindow(new Date(), { forcePreview: forceMonthlyRecapPreview }),
    [forceMonthlyRecapPreview]
  );
  const [isRecapBannerDismissed, setIsRecapBannerDismissed] = useState<boolean>(() =>
    isMonthlyRecapBannerDismissed(activeOwnerId, monthlyRecapWindow.monthKey)
  );
  const [engagementState, setEngagementState] = useState<OwnerEngagementState>(() =>
    loadEngagementState(activeOwnerId)
  );

  // Reload owner-scoped prompt dismissal cleanly on Guest <-> Firebase UID switch
  useEffect(() => {
    setIsPromptDismissed(
      safeStorageGetItem(profilePromptDismissKey) === 'true' ||
        (!user && safeStorageGetItem('mboafit_profile_prompt_dismissed') === 'true')
    );
    setIsRecapBannerDismissed(
      isMonthlyRecapBannerDismissed(activeOwnerId, monthlyRecapWindow.monthKey)
    );
    setEngagementState(loadEngagementState(activeOwnerId));
    setDismissedFactKey(null);
  }, [profilePromptDismissKey, user, activeOwnerId, monthlyRecapWindow.monthKey]);

  const handleDismissPrompt = () => {
    setIsPromptDismissed(true);
    safeStorageSetItem(profilePromptDismissKey, 'true');
  };

  const handleDismissRecapBanner = () => {
    setIsRecapBannerDismissed(true);
    dismissMonthlyRecapBanner(activeOwnerId, monthlyRecapWindow.monthKey);
  };

  const mealCategories: MealCategory[] = [
    "Breakfast",
    "Lunch",
    "Dinner",
    "Snacks",
  ];

  const getProgressBg = () => {
    if (rawProgressPercentage <= 85) return "bg-emerald-600";
    if (rawProgressPercentage <= 100) return "bg-emerald-500";
    return "bg-amber-500";
  };

  const getDisplayDate = () => {
    if (isToday(selectedDate)) return t('today');
    if (isYesterday(selectedDate)) return t('yesterday');
    return format(selectedDate, lang === 'fr' ? "EEEE d MMMM" : "EEEE, MMM do", { locale: dateLocale });
  };

  const quickAddItems = useMemo(() => {
    const allAvailableFoods = [...customFoods, ...commonFoods];
    const counts = allConsumptions.reduce((acc, curr) => {
      acc[curr.name] = (acc[curr.name] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);
    
    const recentNames = Object.keys(counts).sort((a, b) => counts[b] - counts[a]);
    const items: FoodItemTemplate[] = [];
    
    for (const name of recentNames) {
      if (items.length >= 3) break;
      const food = allAvailableFoods.find(f => f.name === name);
      if (food && !items.find(i => i.name === food.name)) {
        items.push(food);
      }
    }
    
    if (items.length < 3) {
      const defaults = ["Indomie and Egg", "Beans and Bread (Haricot-Pain)", "Rice and Stew", "Puff Puff and Beans"];
      for (const name of defaults) {
        if (items.length >= 3) break;
        const food = allAvailableFoods.find(f => f.name === name);
        if (food && !items.find(i => i.name === food.name)) {
          items.push(food);
        }
      }
    }
    return items;
  }, [allConsumptions, customFoods]);

  const getCurrentMealCategory = (): MealCategory => {
    const hour = new Date().getHours();
    if (hour >= 5 && hour < 11) return "Breakfast";
    if (hour >= 11 && hour < 15) return "Lunch";
    if (hour >= 15 && hour < 22) return "Dinner";
    return "Snacks";
  };

  const profileCompletion = getProfileCompletion(settings.profile);
  const isProfileIncomplete = profileCompletion.percentage < 100;

  const arenaSummary = useMemo(() => {
    const progress = loadChopLabProgress(settings.id || 'guest', selectedDate);
    const consistency = getArenaConsistencySummary(allConsumptions, selectedDate);
    return {
      sessionsToday: progress.sessionsCompletedToday,
      savedTipsCount: progress.savedTips.length,
      activeDaysLast7: consistency.activeDaysLast7
    };
  }, [settings.id, allConsumptions, selectedDate]);

  const rollingRhythm = useMemo(
    () => buildRollingLoggedDaysRhythm(allConsumptions, { referenceDate: selectedDate, lang }),
    [allConsumptions, selectedDate, lang]
  );

  // Deterministic 1-line dish fact from local knowledge base for the most recently logged matching dish on selectedDate
  const activeDishFact = useMemo(() => {
    for (const item of selectedDateConsumptions) {
      const fact = getDeterministicDishFact(item.foodId || item.name) || getDeterministicDishFact(item.name);
      if (fact) {
        return { key: `${item.id}:${fact.dishId}`, fact };
      }
    }
    return null;
  }, [selectedDateConsumptions]);

  const savedMealTemplates = useMemo(() => {
    if (!engagementState.savedFoodIds.length) return [];
    const lookup = new Map<string, FoodItemTemplate>();
    for (const f of [...customFoods, ...commonFoods]) {
      lookup.set(f.id, f);
    }
    return engagementState.savedFoodIds
      .map((id) => lookup.get(id))
      .filter((f): f is FoodItemTemplate => Boolean(f))
      .slice(0, 3);
  }, [engagementState.savedFoodIds, customFoods]);

  return (
    <div className="min-h-full bg-[var(--mboa-bg-canvas)] pb-36 pb-[calc(9.5rem+env(safe-area-inset-bottom,0px))]">
      <div className="bg-[#064E3B] px-4 pt-safe-top pb-9 rounded-b-[2rem] shadow-sm">
        <div className="flex justify-between items-center max-w-lg mx-auto w-full pt-4">
          <button
            type="button"
            onClick={() => setSelectedDate(subDays(selectedDate, 1))}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center text-emerald-100 hover:bg-emerald-900/60 active:scale-95 rounded-full transition-all"
            aria-label={lang === 'fr' ? 'Jour précédent' : 'Previous day'}
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <div className="text-center min-w-0 px-2">
            <h1 className="text-white font-extrabold text-xl tracking-tight">
              {getDisplayDate()}
            </h1>
            <p className="text-emerald-100/90 text-xs font-semibold tracking-wide mt-0.5">
              {format(selectedDate, "MMMM yyyy", { locale: dateLocale })}
            </p>
            {!isToday(selectedDate) && (
              <button
                type="button"
                data-testid="dashboard-back-to-today"
                onClick={() => setSelectedDate(new Date())}
                className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-semibold text-white bg-emerald-800/80 hover:bg-emerald-800 px-2.5 py-1 rounded-lg transition-colors"
              >
                <RotateCcw className="w-3 h-3" />
                <span>{t('back_to_today')}</span>
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={() => setSelectedDate(addDays(selectedDate, 1))}
            disabled={isToday(selectedDate)}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center text-emerald-100 hover:bg-emerald-900/60 active:scale-95 rounded-full transition-all disabled:opacity-30 disabled:hover:bg-transparent"
            aria-label={lang === 'fr' ? 'Jour suivant' : 'Next day'}
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        </div>
      </div>

      <div className="max-w-lg mx-auto px-4 -mt-4 space-y-4">
        {/* END-OF-MONTH REWIND READY BANNER (Last day of month + first 5 days of new month) */}
        {monthlyRecapWindow.isUnlocked && !isRecapBannerDismissed && onOpenMonthlyRecap && (
          <div
            data-testid="dashboard-monthly-recap-banner"
            className="rounded-3xl bg-gradient-to-br from-[#08241A] via-[#0C3325] to-[#114231] border border-[#D9A036]/55 p-4 text-emerald-50 shadow-lg relative overflow-hidden"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-start gap-3 min-w-0">
                <div className="w-10 h-10 rounded-2xl bg-[#D9A036]/20 border border-[#D9A036]/45 flex items-center justify-center shrink-0 mt-0.5">
                  <Sparkles className="w-5 h-5 text-[#D9A036]" />
                </div>
                <div className="min-w-0">
                  <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#FCD34D]">
                    {t('monthly_recap_pro_badge')}
                  </p>
                  <h2 className="text-sm font-extrabold text-white leading-snug mt-0.5">
                    {t('monthly_recap_banner_title', {
                      month: lang === 'fr' ? monthlyRecapWindow.monthLabelFr : monthlyRecapWindow.monthLabelEn
                    })}
                  </h2>
                  <p className="text-xs text-emerald-200/85 mt-1 leading-snug">
                    {t('monthly_recap_banner_desc')}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleDismissRecapBanner}
                aria-label={t('dismiss')}
                className="p-1.5 rounded-full text-emerald-300/80 hover:text-white hover:bg-emerald-900/70 shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="mt-3 flex justify-end">
              <button
                type="button"
                data-testid="dashboard-monthly-recap-open-btn"
                onClick={() =>
                  onOpenMonthlyRecap(monthlyRecapWindow.targetYear, monthlyRecapWindow.targetMonthIndex)
                }
                className="min-h-[40px] px-4 py-2 rounded-xl bg-[#34D399] hover:bg-emerald-300 text-[#08241A] font-extrabold text-xs inline-flex items-center gap-1.5 transition-colors"
              >
                <span>{t('monthly_recap_banner_cta')}</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* CALM OFFLINE BANNER WITH DIRECT QUICK LOG BUTTON */}
        {!isOnline && (
          <div
            data-testid="dashboard-offline-status"
            role="status"
            className="bg-emerald-950 text-emerald-50 rounded-2xl px-4 py-3 border border-emerald-800/80 flex items-center justify-between gap-3 text-xs shadow-xs"
          >
            <span className="inline-flex items-start gap-2 font-semibold leading-snug min-w-0">
              <WifiOff className="w-4 h-4 text-[#34D399] shrink-0 mt-0.5" />
              <span>{t('offline_banner_text')}</span>
            </span>
            <button
              type="button"
              data-testid="offline-quick-log-btn"
              onClick={() => onLogFood(getCurrentMealCategory())}
              className="min-h-[40px] px-3 py-1.5 rounded-xl bg-[#34D399] hover:bg-emerald-300 active:scale-95 text-[#052016] text-xs font-extrabold whitespace-nowrap shrink-0 transition-all"
            >
              {t('offline_quick_log_btn')}
            </button>
          </div>
        )}

        {/* SNAP A MEAL */}
        {isToday(selectedDate) && (
          <div>
            <button 
              type="button"
              onClick={() => (onStartScan ? onStartScan() : onLogFood(getCurrentMealCategory()))}
              className="w-full min-h-[56px] bg-[#047857] hover:bg-[#065F46] active:scale-[0.98] text-white ring-4 ring-[var(--mboa-bg-canvas)] shadow-sm rounded-2xl p-4 flex items-center justify-center gap-3 transition-all duration-150"
            >
              <Camera className="w-6 h-6" />
              <span className="font-bold text-lg tracking-tight">{t('snap_a_meal')}</span>
              {freeScanQuota && !freeScanQuota.isUnlimited && (
                <span
                  data-testid="dashboard-free-scans-badge"
                  className="ml-1 px-2 py-0.5 rounded-full text-[11px] font-bold tabular-nums bg-white/15 text-white shrink-0"
                >
                  {freeScanQuota.remaining > 0
                    ? `${freeScanQuota.remaining}/${freeScanQuota.limit}`
                    : `0/${freeScanQuota.limit} · PRO`}
                </span>
              )}
            </button>
          </div>
        )}

        {/* PENDING OFFLINE / SAVED MEAL PHOTOS RECOVERY */}
        <AnimatePresence>
          {pendingScans.length > 0 && (
            <motion.section
              data-testid="pending-scans-section"
              initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReducedMotion ? undefined : { opacity: 0, y: -6 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="mb-5 bg-white rounded-2xl p-4 border border-emerald-200/80 shadow-xs space-y-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h2 className="text-sm font-bold text-gray-900 flex items-center gap-1.5">
                    <Clock className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>{t('pending_scans_title')} ({pendingScans.length})</span>
                  </h2>
                  <p className="text-xs text-gray-500 mt-0.5 leading-snug">
                    {isOnline ? t('pending_scans_desc_online') : t('pending_scans_desc_offline')}
                  </p>
                </div>
                {!isOnline && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 shrink-0">
                    <WifiOff className="w-3.5 h-3.5" />
                  </span>
                )}
              </div>

              <ul className="divide-y divide-gray-100">
                {pendingScans.map((item) => (
                  <li
                    key={item.id}
                    data-testid={`pending-scan-item-${item.id}`}
                    className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <img
                        src={item.image.image}
                        alt={t('pending_scan_photo_alt', {
                          time: format(new Date(item.capturedAt), lang === 'fr' ? 'HH:mm' : 'h:mm a')
                        })}
                        className="w-12 h-12 rounded-xl object-cover border border-gray-200 shrink-0 bg-gray-100"
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-gray-800 truncate tabular-nums">
                          {t('pending_scan_saved_at', {
                            time: format(new Date(item.capturedAt), lang === 'fr' ? 'HH:mm' : 'h:mm a')
                          })}
                        </p>
                        <p className="text-[11px] text-gray-500 tabular-nums">
                          {item.image.width}×{item.image.height}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {onAnalyzePendingScan && (
                        <button
                          type="button"
                          data-testid={`pending-scan-analyze-${item.id}`}
                          disabled={!isOnline}
                          onClick={() => onAnalyzePendingScan(item)}
                          className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-bold transition-colors ${
                            isOnline
                              ? 'bg-emerald-700 hover:bg-emerald-800 text-white active:scale-95'
                              : 'bg-gray-100 text-gray-500 cursor-not-allowed'
                          }`}
                        >
                          {isOnline ? t('pending_scan_analyze_btn') : t('pending_scan_offline_btn')}
                        </button>
                      )}
                      {onRemovePendingScan && (
                        <button
                          type="button"
                          data-testid={`pending-scan-remove-${item.id}`}
                          aria-label={t('pending_scan_remove_aria')}
                          onClick={() => onRemovePendingScan(item.id)}
                          className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl text-gray-500 hover:text-red-700 hover:bg-gray-100 transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </motion.section>
          )}
        </AnimatePresence>

        {/* OPTIONAL SIGN IN BAR (NON-BLOCKING — FULL HOME VISIBLE BEFORE LOGIN) */}
        {!user && (
          <div className="mb-5 bg-white rounded-2xl p-3.5 border border-emerald-100 shadow-xs flex flex-wrap items-center justify-between gap-2.5">
            <div className="min-w-0">
              <p className="text-xs font-bold text-gray-900 truncate">{t('local_mode')}</p>
              <p className="text-[11px] text-gray-500 leading-snug">{t('local_mode_desc')}</p>
            </div>
            <button
              type="button"
              onClick={signInWithGoogle}
              className="shrink-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-xs font-bold transition-colors"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>{t('sign_in_google')}</span>
            </button>
          </div>
        )}

        {/* TODAY'S NUTRITION */}
        <section className="mb-6">
          {(() => {
            const isProfileSufficient = isProfileSufficientForTarget(settings.profile);
            const targetNotice = evaluateDailyTargetNotice({
              loggedCalories: totalCalories,
              loggedMealsCount: selectedDateConsumptions.length,
              profile: settings.profile,
              dailyGoal: safeDailyGoal,
              lang
            });
            const ringRadius = 22;
            const ringCircumference = 2 * Math.PI * ringRadius;
            const ringFraction = isProfileSufficient && selectedDateConsumptions.length >= 2
              ? Math.max(0, Math.min(1, progressPercentage / 100))
              : 0;
            const ringDashOffset = ringCircumference * (1 - ringFraction);

            return (
              <div 
                className="bg-white rounded-3xl p-5 border border-gray-100 shadow-sm"
                aria-label={isProfileSufficient 
                  ? t('aria_personalized_calorie_goal', { goal: safeDailyGoal }) 
                  : t('aria_reference_calorie_goal', { goal: safeDailyGoal })}
              >
                <div className="flex justify-between items-center gap-3 mb-2">
                  <div className="flex items-center gap-3 min-w-0">
                    {isProfileSufficient && selectedDateConsumptions.length >= 2 && (
                      <svg
                        data-testid="dashboard-calorie-ring"
                        width="54"
                        height="54"
                        viewBox="0 0 54 54"
                        className="shrink-0 -rotate-90"
                        aria-hidden="true"
                      >
                        <circle
                          cx="27"
                          cy="27"
                          r={ringRadius}
                          fill="none"
                          strokeWidth="5"
                          className="mboa-ring-track"
                        />
                        <circle
                          cx="27"
                          cy="27"
                          r={ringRadius}
                          fill="none"
                          stroke={rawProgressPercentage > 100 ? '#D97706' : '#059669'}
                          strokeWidth="5"
                          strokeLinecap="round"
                          strokeDasharray={ringCircumference}
                          strokeDashoffset={ringDashOffset}
                          className="mboa-ring-progress"
                        />
                      </svg>
                    )}
                    <div className="min-w-0">
                      <div className="text-2xl font-extrabold text-gray-900 tracking-tight tabular-nums">
                        ~{Math.round(totalCalories)} <span className="text-sm font-semibold text-gray-500">kcal</span>
                      </div>
                      <div className="text-xs font-medium text-gray-500 mt-0.5 tabular-nums">
                        {t('insights_logged_estimate_label')}
                        {isProfileSufficient && selectedDateConsumptions.length >= 2 && totalCalories <= safeDailyGoal
                          ? ` · ~${Math.round(remainingCalories)} ${t('remaining')}`
                          : ''}
                      </div>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-xs font-semibold text-gray-500 mb-1">
                      {isProfileSufficient ? t('goal_personalized_badge') : t('goal_reference_badge')}
                    </div>
                    {isProfileSufficient && (
                      <div className="text-sm font-bold text-gray-900 tabular-nums">~{safeDailyGoal} kcal</div>
                    )}
                  </div>
                </div>

                {selectedDateConsumptions.length > 0 && (
                  <div
                    data-testid="dashboard-macro-pills"
                    className="flex flex-wrap items-center gap-1.5 mt-2 tabular-nums"
                  >
                    <span className="px-2 py-0.5 rounded-full bg-gray-100 text-[11px] font-semibold text-gray-700">
                      P ~{Math.round(macroTotals.protein)}g
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-gray-100 text-[11px] font-semibold text-gray-700">
                      {lang === 'fr' ? 'G' : 'C'} ~{Math.round(macroTotals.carbs)}g
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-gray-100 text-[11px] font-semibold text-gray-700">
                      {lang === 'fr' ? 'L' : 'F'} ~{Math.round(macroTotals.fat)}g
                    </span>
                  </div>
                )}
                
                {/* Show target comparison bar ONLY for a valid personalized adult target on non-partial days */}
                {isProfileSufficient && selectedDateConsumptions.length >= 2 && (
                  <div className="h-2.5 bg-gray-100 rounded-full overflow-hidden mt-4">
                    <div
                      data-testid="dashboard-calorie-bar-fill"
                      className={`h-full ${getProgressBg()} origin-left mboa-bar-progress`}
                      style={{ transform: `scaleX(${Math.max(0, Math.min(1, progressPercentage / 100))})` }}
                    />
                  </div>
                )}

                {/* Supportive Gentle Recovery Note for Lose Weight above personalized target; calm neutral notice for other goals */}
                {targetNotice.showNotice && targetNotice.message && (
                  settings.profile?.primaryGoal === 'Lose Weight' ? (
                    <div
                      data-testid="dashboard-above-target-notice"
                      role="status"
                      className="mt-3 p-4 rounded-2xl bg-amber-50/90 border border-amber-200/90 space-y-2"
                    >
                      <div
                        data-testid="dashboard-gentle-recovery-note"
                        className="flex items-center gap-1.5 text-xs font-extrabold text-amber-900"
                      >
                        <Droplets className="w-4 h-4 text-emerald-700 shrink-0" aria-hidden="true" />
                        <span>{t('dashboard_recovery_title')}</span>
                      </div>
                      <p className="text-xs font-semibold text-amber-950/90 leading-relaxed">
                        {t('dashboard_recovery_body')}
                      </p>
                      <ul className="space-y-1 text-[11px] text-emerald-950/85 list-disc pl-4 leading-relaxed">
                        <li>{t('dashboard_recovery_tip_water')}</li>
                        <li>{t('dashboard_recovery_tip_next')}</li>
                        <li>{t('dashboard_recovery_tip_walk')}</li>
                      </ul>
                    </div>
                  ) : (
                    <div
                      data-testid="dashboard-above-target-notice"
                      role="status"
                      className="mt-3 px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-medium text-slate-700"
                    >
                      {targetNotice.message}
                    </div>
                  )
                )}
                
                <div className="mt-4 pt-3 border-t border-gray-100 flex items-center justify-between gap-2">
                  <span className="text-xs text-gray-500 font-medium truncate min-w-0 flex-1">
                    {settings.profile?.primaryGoal 
                      ? (settings.profile.primaryGoal === 'Lose Weight' ? t('goal_lose_weight') :
                         settings.profile.primaryGoal === 'Gain Weight' ? t('goal_gain_weight') :
                         settings.profile.primaryGoal === 'Build Muscle' ? t('goal_build_muscle') :
                         settings.profile.primaryGoal === 'Maintain Weight' ? t('goal_maintain_weight') :
                         settings.profile.primaryGoal === 'Explore' ? (lang === 'fr' ? 'Explorer mes habitudes' : 'Explore & understand') :
                         t('goal_eat_healthier'))
                      : t('no_goal_set')}
                  </span>
                  {onOpenOnboarding && (
                    <button
                      type="button"
                      onClick={onOpenOnboarding}
                      className="text-xs font-bold text-emerald-700 hover:text-emerald-800 bg-emerald-50 hover:bg-emerald-100 px-3 py-1.5 rounded-xl transition-colors flex items-center gap-1.5 shrink-0"
                    >
                      <Target className="w-3.5 h-3.5 text-emerald-600" />
                      {t('customize_goal_wizard')}
                    </button>
                  )}
                </div>
              </div>
            );
          })()}

            {!isPromptDismissed && isProfileIncomplete && (
              <div className="mt-3 p-3 bg-emerald-50/70 rounded-xl border border-emerald-100 flex items-center justify-between gap-2">
                <div className="flex-1 min-w-0 pr-1">
                  <p className="text-xs text-emerald-900 font-medium leading-snug">
                    {t('complete_profile_wizard_prompt')}
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {Boolean(settings.onboardingCompleted || (settings.profile as any)?.onboardingCompleted || (!user && safeStorageGetItem('mboafit_onboarding_completed') === 'true')) ? (
                    <button
                      type="button"
                      onClick={onOpenSettings}
                      className="text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-800 px-3 py-1.5 rounded-xl shadow-xs transition-colors shrink-0"
                    >
                      {t('edit_profile')}
                    </button>
                  ) : (
                    onOpenOnboarding && (
                      <button
                        type="button"
                        onClick={onOpenOnboarding}
                        className="text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-800 px-3 py-1.5 rounded-xl shadow-xs transition-colors shrink-0"
                      >
                        {t('relaunch_onboarding')}
                      </button>
                    )
                  )}
                  <button
                    type="button"
                    onClick={handleDismissPrompt}
                    className="p-1 text-emerald-700 hover:text-emerald-900 rounded-lg hover:bg-emerald-100/50 transition-colors"
                    aria-label={t('btn_dismiss')}
                    title={t('btn_dismiss')}
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}
        </section>

        {/* NON-PUNITIVE 7-DAY ROLLING "LOGGED DAYS" RHYTHM BAR */}
        <section
          data-testid="logged-days-rhythm-bar"
          aria-label={t('rhythm_title')}
          className="mb-4 bg-white rounded-3xl p-4 border border-gray-100 shadow-sm space-y-3"
        >
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="text-sm font-bold text-gray-800 tracking-tight">
              {t('rhythm_title')}
            </h2>
            <span
              data-testid="rhythm-active-count"
              className="text-xs font-semibold text-emerald-700 tabular-nums"
            >
              {t('rhythm_active_days', {
                active: rollingRhythm.activeDaysCount,
                unit: rollingRhythm.activeDaysCount === 1 ? t('rhythm_day_singular') : t('rhythm_day_plural')
              })}
            </span>
          </div>

          <div className="grid grid-cols-7 gap-2 text-center">
            {rollingRhythm.days.map(day => (
              <div
                key={day.dateStr}
                data-testid={`rhythm-day-${day.dateStr}`}
                data-logged={day.hasLoggedMeal ? 'true' : 'false'}
                aria-label={
                  day.hasLoggedMeal
                    ? t('rhythm_logged_aria', { date: day.dateStr, count: day.loggedMealsCount })
                    : t('rhythm_not_logged_aria', { date: day.dateStr })
                }
                className="flex flex-col items-center gap-1.5"
              >
                <span
                  className={`w-6 h-6 rounded-full transition-colors duration-200 flex items-center justify-center ${
                    day.hasLoggedMeal
                      ? 'bg-emerald-600'
                      : 'border-2 border-dashed border-slate-300 bg-transparent'
                  }`}
                />
                <span
                  className={`text-[11px] font-semibold tabular-nums ${
                    day.isToday ? 'text-emerald-800' : 'text-gray-500'
                  }`}
                >
                  {day.shortLabel}
                </span>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-gray-500 pt-1 border-t border-gray-100">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-600 inline-block" aria-hidden="true" />
              <span>{t('rhythm_legend_logged')}</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full border border-dashed border-slate-400 inline-block" aria-hidden="true" />
              <span>{t('rhythm_legend_not_logged')}</span>
            </span>
          </div>
        </section>

        {/* DETERMINISTIC 1-LINE LOCAL DISH FACT (ZERO AI / ZERO CLOUD TOKENS) */}
        {activeDishFact && dismissedFactKey !== activeDishFact.key && (
          <section
            data-testid="dish-fact-card"
            data-dish-id={activeDishFact.fact.dishId}
            className="mb-4 bg-emerald-50/70 rounded-2xl p-4 border border-emerald-200/80 flex items-start justify-between gap-3"
          >
            <div className="min-w-0 space-y-1">
              <p className="text-xs font-bold text-emerald-900">
                {t('dish_fact_title')} · {activeDishFact.fact.dishName}
              </p>
              <p className="text-xs text-emerald-900/90 leading-relaxed">
                {lang === 'fr' ? activeDishFact.fact.factFr : activeDishFact.fact.factEn}
              </p>
            </div>
            <button
              type="button"
              data-testid="dish-fact-dismiss-btn"
              onClick={() => setDismissedFactKey(activeDishFact.key)}
              aria-label={t('btn_dismiss')}
              className="min-h-[44px] min-w-[44px] -mr-2 -mt-2 flex items-center justify-center rounded-xl text-emerald-700 hover:bg-emerald-100 transition-colors shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </section>
        )}

        {/* TODAY'S MEALS */}
        <section className="mb-6">
          <h2 className="text-sm font-bold text-gray-600 tracking-tight mb-3">{t('todays_meals')}</h2>
          {selectedDateConsumptions.length === 0 ? (
            <div
              data-testid="dashboard-empty-meals-card"
              className="bg-white rounded-3xl p-6 border border-gray-100 shadow-sm text-center space-y-4"
            >
              <div className="space-y-1.5">
                <h3 className="font-bold text-gray-900 text-base">{t('snap_first_meal_title')}</h3>
                <p className="text-sm text-gray-500 leading-relaxed">
                  {t('snap_first_meal_desc')}
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <button
                  type="button"
                  data-testid="empty-scan-plate-btn"
                  onClick={() => (onStartScan ? onStartScan() : onLogFood(getCurrentMealCategory()))}
                  className="min-h-[48px] px-4 py-2.5 rounded-2xl bg-[#064E3B] hover:bg-[#053D2E] active:scale-[0.98] text-[#FAF8F3] text-sm font-bold inline-flex items-center justify-center gap-2 transition-all duration-150"
                >
                  <Camera className="w-4 h-4 shrink-0" />
                  <span className="whitespace-nowrap">{t('empty_scan_plate_btn')}</span>
                </button>
                <button
                  type="button"
                  data-testid="empty-quick-log-btn"
                  onClick={() => onLogFood(getCurrentMealCategory())}
                  className="min-h-[48px] px-4 py-2.5 rounded-2xl bg-emerald-50 hover:bg-emerald-100 active:scale-[0.98] text-emerald-900 border border-emerald-200 text-sm font-bold inline-flex items-center justify-center gap-2 transition-all duration-150"
                >
                  <Plus className="w-4 h-4 shrink-0" />
                  <span className="whitespace-nowrap">{t('empty_quick_log_btn')}</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="bg-white rounded-3xl p-3 border border-gray-100 shadow-sm">
              <ul className="divide-y divide-gray-50">
                {mealCategories.map(meal => {
                  const items = selectedDateConsumptions.filter(c => c.mealCategory === meal);
                  if (items.length === 0) return null;
                  const mealKey = meal === 'Breakfast' ? 'meal_breakfast' : meal === 'Lunch' ? 'meal_lunch' : meal === 'Dinner' ? 'meal_dinner' : 'meal_snacks';
                  return (
                    <li key={meal} className="p-3">
                      <h3 className="font-bold text-gray-900 text-sm mb-3">{t(mealKey)}</h3>
                      <ul className="space-y-4">
                        {items.map(item => (
                          <li key={item.id} className="flex flex-col gap-1">
                            <div className="flex justify-between items-center gap-2">
                              <span className="text-sm font-semibold text-gray-800">{item.name}</span>
                              <span className="text-xs font-bold text-emerald-700 tabular-nums shrink-0">
                                ~{Math.round(item.calories)} kcal
                              </span>
                            </div>
                            <div className="flex justify-between items-center">
                              <span className="text-xs text-gray-500 tabular-nums">
                                {item.servings} {item.servings === 1 ? t('serving_singular') : t('servings')}
                              </span>
                              <button
                                type="button"
                                onClick={() => onLogFood(meal, null, item)}
                                className="text-xs font-bold text-emerald-700 hover:text-emerald-800 flex items-center transition-colors"
                              >
                                {t('review_estimate')}
                              </button>
                            </div>
                          </li>
                        ))}
                      </ul>
                    </li>
                  );
                })}
              </ul>
              <div className="p-3 bg-gray-50 rounded-2xl mt-1 flex justify-between items-center border border-gray-100">
                <span className="text-xs font-semibold text-gray-600 tabular-nums">
                  {t('meals_logged_today', { n: selectedDateConsumptions.length, unit: selectedDateConsumptions.length === 1 ? t('unit_meal') : t('unit_meals') })}
                </span>
                <button
                  type="button"
                  onClick={() => onLogFood(getCurrentMealCategory())}
                  className="text-xs font-semibold text-emerald-700 hover:underline transition-colors"
                >
                  {t('view_in_meals')}
                </button>
              </div>
            </div>
          )}
        </section>

        {/* QUICK ADD */}
        {isToday(selectedDate) && quickAddItems.length > 0 && (
          <section className="mb-6">
            <h2 className="text-sm font-bold text-gray-600 tracking-tight flex items-center gap-1.5 mb-3">
              <Zap className="w-4 h-4 text-emerald-500" /> {t('quick_add')}
            </h2>
            <div className="bg-white rounded-3xl shadow-sm border border-gray-100 overflow-hidden">
              <ul className="divide-y divide-gray-50">
                {quickAddItems.map((food) => (
                  <li key={`qa-${food.id}`}>
                    <button
                      type="button"
                      onClick={() => onLogFood(getCurrentMealCategory(), food)}
                      className="w-full min-h-[60px] flex justify-between items-center p-4 hover:bg-gray-50 active:scale-[0.99] transition-all text-left group"
                    >
                      <div className="flex-1 min-w-0 pr-4">
                        <p className="font-semibold text-gray-900 text-sm truncate">{food.name}</p>
                        <p className="text-xs text-gray-500 mt-0.5 truncate">{food.servingSizeText}</p>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <span className="font-bold text-gray-700 text-xs tabular-nums">
                          ~{Math.round(food.calories)} kcal
                        </span>
                        <div className="w-9 h-9 rounded-full border border-gray-200 flex items-center justify-center group-hover:border-emerald-500 group-hover:bg-emerald-50 transition-all bg-white">
                          <Plus className="w-4 h-4 text-gray-500 group-hover:text-emerald-700" />
                        </div>
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          </section>
        )}

        {/* ACTIVE PERSONAL WEEKLY CHALLENGE (SHOWN ONLY WHEN USER ACCEPTED ONE) */}
        {engagementState.activeChallenge && (
          <section className="mb-6">
            <div
              data-testid="dashboard-active-challenge-card"
              className="bg-white rounded-3xl p-4 border border-emerald-200/80 shadow-sm flex items-center justify-between gap-3"
            >
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">
                  {lang === 'fr' ? 'Défi personnel de la semaine' : 'Personal weekly focus'}
                </p>
                <p className="text-sm font-bold text-gray-900 mt-0.5 leading-snug">
                  {lang === 'fr'
                    ? engagementState.activeChallenge.titleFr
                    : engagementState.activeChallenge.titleEn}
                </p>
              </div>
              {engagementState.activeChallenge.completedAt ? (
                <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-50 text-emerald-700 text-xs font-bold shrink-0">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{lang === 'fr' ? 'Fait' : 'Done'}</span>
                </span>
              ) : (
                <button
                  type="button"
                  data-testid="dashboard-complete-challenge-btn"
                  onClick={() => setEngagementState(completeWeeklyChallenge(activeOwnerId))}
                  className="min-h-[40px] px-3 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold shrink-0 transition-colors"
                >
                  {lang === 'fr' ? 'Marquer fait' : 'Mark done'}
                </button>
              )}
            </div>
          </section>
        )}

        {/* SAVED MEAL IDEAS (SHOWN ONLY WHEN USER SAVED DISHES) */}
        {isToday(selectedDate) && savedMealTemplates.length > 0 && (
          <section className="mb-6">
            <h2 className="text-sm font-bold text-gray-600 tracking-tight flex items-center gap-1.5 mb-3">
              <Bookmark className="w-4 h-4 text-emerald-600" />
              <span>{lang === 'fr' ? 'Idées de repas enregistrées' : 'Saved meal ideas'}</span>
            </h2>
            <div
              data-testid="dashboard-saved-meals-card"
              className="bg-white rounded-3xl shadow-sm border border-gray-100 overflow-hidden"
            >
              <ul className="divide-y divide-gray-50">
                {savedMealTemplates.map((food) => (
                  <li key={`saved-${food.id}`} className="flex items-center justify-between gap-2 p-3.5">
                    <button
                      type="button"
                      onClick={() => onLogFood(getCurrentMealCategory(), food)}
                      className="flex-1 min-w-0 text-left hover:opacity-80 transition-opacity"
                    >
                      <p className="font-semibold text-gray-900 text-sm truncate">{food.name}</p>
                      <p className="text-xs text-gray-500 mt-0.5 truncate tabular-nums">
                        {food.servingSizeText} · ~{Math.round(food.calories)} kcal
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => setEngagementState(toggleSavedFood(activeOwnerId, food.id))}
                      aria-label={lang === 'fr' ? 'Retirer des favoris' : 'Remove saved meal'}
                      className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl text-gray-500 hover:text-gray-700 hover:bg-gray-100 shrink-0"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          </section>
        )}

        {/* CHOP LAB: DAILY MASTERY LAUNCHER */}
        {onOpenArena && (
          <section className="mb-6">
            <div
              data-testid="dashboard-arena-card"
              className="bg-[#08241A] text-white rounded-3xl p-5 border border-emerald-900/80 shadow-sm space-y-3"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 space-y-1">
                  <h2 className="text-base font-extrabold text-white tracking-tight flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-[#34D399] shrink-0" />
                    <span>{t('arena_home_title')}</span>
                  </h2>
                  <p className="text-xs text-emerald-200/85 tabular-nums">
                    {t('arena_consistency_meta', {
                      sessions: arenaSummary.sessionsToday,
                      max: MAX_DAILY_SESSIONS,
                      saved: arenaSummary.savedTipsCount,
                      days: arenaSummary.activeDaysLast7
                    })}
                  </p>
                </div>
                <button
                  type="button"
                  data-testid="dashboard-arena-play-btn"
                  onClick={onOpenArena}
                  className="min-h-[48px] px-4 py-2 rounded-xl bg-[#34D399] hover:bg-emerald-300 active:scale-95 text-[#052016] text-xs font-extrabold whitespace-nowrap shrink-0 transition-all duration-150"
                >
                  {t('arena_home_play_btn')}
                </button>
              </div>
              <p className="text-xs text-emerald-100/80 leading-relaxed">
                {t('arena_home_desc')}
              </p>
            </div>
          </section>
        )}

      </div>
    </div>
  );
}
