import React, { useMemo, useState } from "react";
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
  Swords
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { format, isToday, isYesterday, addDays, subDays } from "date-fns";
import { fr } from "date-fns/locale";
import { getProfileCompletion, isProfileSufficientForTarget, evaluateDailyTargetNotice } from "../lib/personalization";
import { commonFoods } from "../data/foodDatabase";
import { useI18n } from "../lib/i18n";
import { usePrefersReducedMotion } from "../lib/usePrefersReducedMotion";
import { PendingScanItem } from "../features/vision/data/pendingScanQueue";
import { ARENA_BOSSES, forgeDeckFromMeals, loadArenaProgress } from "../features/arena/chopDeckEngine";

export default function DashboardView({
  onLogFood,
  onOpenSettings,
  onOpenOnboarding,
  onStartScan,
  onOpenArena,
  pendingScans = [],
  isOnline = true,
  onAnalyzePendingScan,
  onRemovePendingScan,
}: {
  onLogFood: (meal: MealCategory, food?: any, record?: any) => void;
  onOpenSettings: () => void;
  onOpenOnboarding?: () => void;
  onStartScan?: () => void;
  onOpenArena?: () => void;
  pendingScans?: PendingScanItem[];
  isOnline?: boolean;
  onAnalyzePendingScan?: (item: PendingScanItem) => void;
  onRemovePendingScan?: (id: string) => void;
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

  const totalCalories = selectedDateConsumptions.reduce(
    (sum, item) => sum + item.calories,
    0,
  );
  const remainingCalories = Math.max(0, settings.dailyGoal - totalCalories);
  const progressPercentage = Math.min(
    100,
    (totalCalories / settings.dailyGoal) * 100,
  );

  const [isPromptDismissed, setIsPromptDismissed] = useState<boolean>(() => {
    return typeof window !== 'undefined' && localStorage.getItem('mboafit_profile_prompt_dismissed') === 'true';
  });

  const handleDismissPrompt = () => {
    setIsPromptDismissed(true);
    if (typeof window !== 'undefined') {
      localStorage.setItem('mboafit_profile_prompt_dismissed', 'true');
    }
  };

  const mealCategories: MealCategory[] = [
    "Breakfast",
    "Lunch",
    "Dinner",
    "Snacks",
  ];

  const getProgressBg = () => {
    if (progressPercentage <= 50) return "bg-emerald-500";
    if (progressPercentage <= 85) return "bg-emerald-400";
    if (progressPercentage <= 100) return "bg-amber-400";
    return "bg-red-500";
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
    const progress = loadArenaProgress(settings.id || 'guest');
    const { userForgedCount } = forgeDeckFromMeals(selectedDateConsumptions, allConsumptions, commonFoods);
    return {
      floor: progress.highestFloor,
      forgedCount: userForgedCount
    };
  }, [settings.id, selectedDateConsumptions, allConsumptions]);

  return (
    <div className="min-h-screen bg-gray-50 pb-36">
      <div className="bg-emerald-600 px-4 pt-safe-top pb-6 rounded-b-[2rem] shadow-sm">
        <div className="flex justify-between items-center max-w-lg mx-auto w-full pt-4">
          <button
            type="button"
            onClick={() => setSelectedDate(subDays(selectedDate, 1))}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center text-emerald-100 hover:bg-emerald-700 active:scale-95 rounded-full transition-all"
            aria-label="Previous day"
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
                className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-semibold text-white bg-emerald-700/75 hover:bg-emerald-700 px-2.5 py-1 rounded-lg transition-colors"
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
            className="min-h-[44px] min-w-[44px] flex items-center justify-center text-emerald-100 hover:bg-emerald-700 active:scale-95 rounded-full transition-all disabled:opacity-30 disabled:hover:bg-transparent"
            aria-label="Next day"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        </div>
      </div>

      <div className="max-w-lg mx-auto px-4 -mt-4">
        {/* SNAP A MEAL */}
        {isToday(selectedDate) && (
          <div className="mb-4">
            <motion.button 
              type="button"
              whileTap={prefersReducedMotion ? undefined : { scale: 0.98 }}
              transition={{ duration: 0.14 }}
              onClick={() => (onStartScan ? onStartScan() : onLogFood(getCurrentMealCategory()))}
              className="w-full min-h-[56px] bg-emerald-600 hover:bg-emerald-700 text-white shadow-lg shadow-emerald-200/50 rounded-2xl p-4 flex items-center justify-center gap-3 transition-colors"
            >
              <Camera className="w-6 h-6" />
              <span className="font-bold text-lg tracking-tight">{t('snap_a_meal')}</span>
            </motion.button>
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
                        alt="Saved meal photo"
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
                              ? 'bg-emerald-600 hover:bg-emerald-700 text-white active:scale-95'
                              : 'bg-gray-100 text-gray-400 cursor-not-allowed'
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
                          className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl text-gray-400 hover:text-red-600 hover:bg-gray-100 transition-colors"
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
          <div className="mb-5 bg-white rounded-2xl p-3.5 border border-emerald-100 shadow-xs flex items-center justify-between gap-3">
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
              dailyGoal: settings.dailyGoal,
              lang
            });
            return (
              <div 
                className="bg-white rounded-3xl p-5 border border-gray-100 shadow-sm"
                aria-label={isProfileSufficient 
                  ? t('aria_personalized_calorie_goal', { goal: settings.dailyGoal }) 
                  : t('aria_reference_calorie_goal', { goal: settings.dailyGoal })}
              >
                <div className="flex justify-between items-end mb-2">
                  <div>
                    <div className="text-2xl font-extrabold text-gray-900 tracking-tight tabular-nums">
                      ~{Math.round(totalCalories)} <span className="text-sm font-semibold text-gray-500">kcal</span>
                    </div>
                    <div className="text-xs font-medium text-gray-500 mt-0.5 tabular-nums">
                      {t('insights_logged_estimate_label')}
                      {isProfileSufficient && selectedDateConsumptions.length >= 2 && totalCalories <= settings.dailyGoal
                        ? ` · ~${Math.round(remainingCalories)} ${t('remaining')}`
                        : ''}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-xs font-semibold text-gray-500 mb-1">
                      {isProfileSufficient ? t('goal_personalized_badge') : t('goal_reference_badge')}
                    </div>
                    {isProfileSufficient && (
                      <div className="text-sm font-bold text-gray-900 tabular-nums">~{settings.dailyGoal} kcal</div>
                    )}
                  </div>
                </div>
                
                {/* Show target comparison bar ONLY for a valid personalized adult target on non-partial days */}
                {isProfileSufficient && selectedDateConsumptions.length >= 2 && (
                  <div className="h-3 bg-gray-100 rounded-full overflow-hidden mt-4">
                    <motion.div
                      className={`h-full ${getProgressBg()} origin-left`}
                      initial={prefersReducedMotion ? false : { scaleX: 0 }}
                      animate={{ scaleX: progressPercentage / 100 }}
                      transition={{ duration: prefersReducedMotion ? 0 : 0.6, ease: [0.16, 1, 0.3, 1] }}
                    />
                  </div>
                )}

                {/* Neutral in-app above-target notice ONLY for valid personalized target — no restriction or partial-day alerts */}
                {targetNotice.showNotice && targetNotice.message && (
                  <div
                    data-testid="dashboard-above-target-notice"
                    role="status"
                    className="mt-3 px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-medium text-slate-700"
                  >
                    {targetNotice.message}
                  </div>
                )}
                
                <div className="mt-4 pt-3 border-t border-gray-100 flex items-center justify-between">
                  <span className="text-xs text-gray-500 font-medium truncate max-w-[170px]">
                    {settings.profile?.primaryGoal 
                      ? (settings.profile.primaryGoal === 'Lose Weight' ? t('goal_lose_weight') :
                         settings.profile.primaryGoal === 'Gain Weight' ? t('goal_gain_weight') :
                         settings.profile.primaryGoal === 'Build Muscle' ? t('goal_build_muscle') :
                         settings.profile.primaryGoal === 'Maintain Weight' ? t('goal_maintain_weight') :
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
                  {Boolean(settings.onboardingCompleted || (settings.profile as any)?.onboardingCompleted || (typeof window !== 'undefined' && localStorage.getItem('mboafit_onboarding_completed') === 'true')) ? (
                    <button
                      type="button"
                      onClick={onOpenSettings}
                      className="text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 px-3 py-1.5 rounded-xl shadow-xs transition-colors shrink-0"
                    >
                      {t('edit_profile')}
                    </button>
                  ) : (
                    onOpenOnboarding && (
                      <button
                        type="button"
                        onClick={onOpenOnboarding}
                        className="text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 px-3 py-1.5 rounded-xl shadow-xs transition-colors shrink-0"
                      >
                        {t('relaunch_onboarding')}
                      </button>
                    )
                  )}
                  <button
                    type="button"
                    onClick={handleDismissPrompt}
                    className="p-1 text-emerald-700/60 hover:text-emerald-900 rounded-lg hover:bg-emerald-100/50 transition-colors"
                    aria-label={t('btn_dismiss')}
                    title={t('btn_dismiss')}
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}
        </section>

        {/* TODAY'S MEALS */}
        <section className="mb-6">
          <h2 className="text-sm font-bold text-gray-600 tracking-tight mb-3">{t('todays_meals')}</h2>
          {selectedDateConsumptions.length === 0 ? (
            <div className="bg-white rounded-3xl p-6 border border-gray-100 shadow-sm text-center">
              <div className="w-12 h-12 bg-emerald-50 rounded-full flex items-center justify-center mx-auto mb-3">
                <Camera className="w-6 h-6 text-emerald-600" />
              </div>
              <h3 className="font-bold text-gray-900 text-base mb-2">{t('snap_first_meal_title')}</h3>
              <p className="text-sm text-gray-500 leading-relaxed">
                {t('snap_first_meal_desc')}
              </p>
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
                                className="text-xs font-bold text-emerald-600 hover:text-emerald-700 flex items-center transition-colors"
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
                <span className="text-xs font-medium text-gray-400">{t('view_in_meals')}</span>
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
                          <Plus className="w-4 h-4 text-gray-400 group-hover:text-emerald-600" />
                        </div>
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          </section>
        )}

        {/* MBOA ARENA SINGLE-PLAYER GAME LAUNCHER */}
        {onOpenArena && (
          <section className="mb-6">
            <div
              data-testid="dashboard-arena-card"
              className="bg-[#0B1F18] text-white rounded-3xl p-5 border border-emerald-900/80 shadow-sm space-y-3"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 space-y-1">
                  <h2 className="text-base font-extrabold text-white tracking-tight flex items-center gap-2">
                    <Swords className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span>{t('arena_home_title')}</span>
                  </h2>
                  <p className="text-xs text-emerald-200/85 tabular-nums">
                    {t('arena_home_meta', {
                      floor: arenaSummary.floor,
                      max: ARENA_BOSSES.length,
                      forged: arenaSummary.forgedCount
                    })}
                  </p>
                </div>
                <button
                  type="button"
                  data-testid="dashboard-arena-play-btn"
                  onClick={onOpenArena}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 active:scale-95 text-[#062218] text-xs font-extrabold whitespace-nowrap shrink-0 transition-all"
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
