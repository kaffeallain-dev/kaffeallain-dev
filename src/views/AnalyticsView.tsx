import React, { useState, useEffect, useMemo } from 'react';
import { useData } from '../context/DataContext';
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
  CheckCircle2,
  Calendar,
  Info,
  HelpCircle
} from 'lucide-react';
import { format, subDays } from 'date-fns';
import { fr, enUS } from 'date-fns/locale';
import { FoodItemTemplate } from '../types';
import {
  RecommendationEngine,
  InsightTimeWindow
} from '../lib/RecommendationEngine';
import { commonFoods } from '../data/foodDatabase';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { useI18n } from '../lib/i18n';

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

export interface AnalyticsViewProps {
  onLogFood?: (food?: FoodItemTemplate) => void;
  /** Optional deterministic timestamp for tests. */
  now?: Date | number;
}

export default function AnalyticsView({
  onLogFood,
  now
}: AnalyticsViewProps) {
  const { allConsumptions = [], settings = { id: 'default', dailyGoal: 2000 } } = useData() || {};
  const { t, lang } = useI18n();
  const dateLocale = lang === 'fr' ? fr : enUS;
  const prefersReducedMotion = usePrefersReducedMotion();

  const [timeWindow, setTimeWindow] = useState<InsightTimeWindow>('7d');
  // Details & macros are collapsed by default on mobile for clarity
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

  // Subtle update banner when a meal is newly logged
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

  // Core grounded weekly/window summary computation (logged entries only; no daily calorie target comparisons)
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

  const totalMacroGrams = Math.max(1, displayProtein + displayCarbs + displayFat);
  const proteinPct =
    weeklyInsight.loggedMealsCount > 0 ? Math.round((displayProtein / totalMacroGrams) * 100) : 0;
  const carbsPct =
    weeklyInsight.loggedMealsCount > 0 ? Math.round((displayCarbs / totalMacroGrams) * 100) : 0;
  const fatPct =
    weeklyInsight.loggedMealsCount > 0 ? Math.max(0, 100 - proteinPct - carbsPct) : 0;

  // Last 7 days chart data (treats unlogged days as unknown, not 0 kcal; no daily calorie target line)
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
      className="min-h-full bg-[#F7F9F5] text-slate-900 px-4 sm:px-5 pt-6 pb-44 select-none"
    >
      <div className="max-w-2xl mx-auto space-y-5">
        {/* Compact Header & Time-Window Selector */}
        <header className="space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h1 className="text-2xl font-bold tracking-tight text-[#064E3B]">
                {t('insights_title')}
              </h1>
              <p className="text-sm text-slate-600 font-medium">
                {t('insights_subtitle')}
              </p>
            </div>
            {onLogFood && (
              <button
                type="button"
                onClick={() => onLogFood()}
                className="min-h-[44px] px-3.5 py-2 rounded-xl bg-white border border-emerald-200/80 text-emerald-800 text-xs font-semibold hover:bg-emerald-50/70 transition-colors flex items-center gap-1.5 shadow-2xs whitespace-nowrap shrink-0"
              >
                <Utensils className="w-3.5 h-3.5 text-emerald-600" />
                <span>{t('log_food_btn')}</span>
              </button>
            )}
          </div>

          {/* Time Window Selector */}
          <div
            data-testid="time-window-selector"
            role="group"
            aria-label={lang === 'fr' ? 'Période d’analyse' : 'Insight time window'}
            className="inline-flex flex-wrap items-center gap-1 bg-white p-1 rounded-2xl border border-emerald-200/70 shadow-2xs"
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
                  className={`min-h-[40px] px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
                    active
                      ? 'bg-[#064E3B] text-white shadow-2xs'
                      : 'text-slate-600 hover:text-emerald-900 hover:bg-emerald-50/60'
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
              className="bg-emerald-900 text-white p-4 rounded-2xl shadow-sm flex items-center gap-3"
            >
              <div className="bg-emerald-800 p-2 rounded-xl shrink-0">
                <CheckCircle2 className="w-5 h-5 text-emerald-300" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-emerald-200 truncate">
                  {t('meal_logged_badge', { name: lastLoggedFood || '' })}
                </p>
                <p className="text-sm font-medium text-white">
                  {t('insight_change_desc', { name: lastLoggedFood || '' })}
                </p>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* PRIMARY CARD: One Plain Headline + Short Next Action + Collapsed-by-Default Details Toggle */}
        <motion.section
          {...motionProps}
          data-testid={weeklyInsight.loggedMealsCount === 0 ? 'insights-empty-today' : 'insights-hero-takeaway'}
          className="bg-[#064E3B] text-white rounded-3xl p-5 sm:p-6 shadow-sm space-y-4"
        >
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-emerald-200 font-medium">
              <span data-testid="weekly-insight-denominator" className="tabular-nums">
                {weeklyInsight.denominatorText}
              </span>
              {weeklyInsight.explicitGoal && weeklyInsight.translatedGoal && (
                <span
                  data-testid="weekly-insight-goal-badge"
                  className="text-emerald-100 font-semibold"
                >
                  {weeklyInsight.translatedGoal}
                </span>
              )}
            </div>

            {/* Plain Scannable Headline */}
            <h2
              data-testid="weekly-insight-headline"
              className="text-2xl font-bold tracking-tight text-white leading-snug"
            >
              {plainHeadline}
            </h2>

            {/* Logged Calorie Estimate Line (strictly logged entries; never compares to daily calorie targets) */}
            {weeklyInsight.loggedMealsCount > 0 && (
              <p
                data-testid="insights-logged-estimate-line"
                className="text-sm text-emerald-100/95 font-medium tabular-nums"
              >
                {t('insights_logged_estimate_label')}: ~{displayCalories} kcal
                {weeklyInsight.windowDays > 1
                  ? lang === 'fr'
                    ? ' / jour enregistré'
                    : ' / logged day'
                  : ''}
              </p>
            )}
          </div>

          {/* Factual Logged Summary & Direct Log Action */}
          <div
            data-testid="insights-short-next-action"
            className="bg-emerald-950/50 border border-emerald-800/60 rounded-2xl p-4 space-y-3"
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
                className="text-xs text-emerald-100/95 leading-relaxed"
              >
                {weeklyInsight.missingInfoText || weeklyInsight.summary}
              </p>
              {onLogFood && (
                <button
                  type="button"
                  onClick={() => onLogFood()}
                  className="min-h-[44px] px-4 py-2 bg-white text-[#064E3B] hover:bg-emerald-50 text-xs font-bold rounded-xl transition-colors inline-flex items-center gap-1.5"
                >
                  <span>{t('log_food_btn')}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Collapsed-by-default Details & Macros Toggle */}
          <button
            type="button"
            data-testid="insights-details-toggle"
            aria-expanded={showDetails}
            onClick={() => setShowDetails(prev => !prev)}
            className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-emerald-900/60 hover:bg-emerald-900/80 border border-emerald-800/70 text-xs font-semibold text-emerald-100 flex items-center justify-between gap-2 transition-colors"
          >
            <span>
              {showDetails
                ? t('insights_hide_details_macros')
                : t('insights_show_details_macros')}
            </span>
            {showDetails ? (
              <ChevronUp className="w-4 h-4 text-emerald-300 shrink-0" />
            ) : (
              <ChevronDown className="w-4 h-4 text-emerald-300 shrink-0" />
            )}
          </button>
        </motion.section>

        {/* COLLAPSIBLE DETAILS & MACROS PANEL (Collapsed by default on mobile) */}
        {showDetails && (
          <div data-testid="insights-details-panel" className="space-y-4">
            {/* Logged Estimates & Macro Breakdown */}
            {weeklyInsight.loggedMealsCount > 0 && (
              <section
                data-testid="insights-macros-card"
                className="bg-white rounded-3xl p-5 border border-emerald-100 shadow-2xs space-y-4"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2 tabular-nums">
                  <div>
                    <p className="text-xs font-semibold text-slate-500">
                      {weeklyInsight.windowDays === 1
                        ? t('insights_logged_total_today')
                        : t('insights_avg_per_logged_day', { days: weeklyInsight.loggedDaysCount })}
                    </p>
                    <p className="text-2xl font-bold text-[#064E3B] mt-0.5">
                      ~{displayCalories} kcal
                      <span className="text-xs font-medium text-slate-500 ml-1.5">
                        ({t('insights_logged_estimate_label')})
                      </span>
                    </p>
                  </div>
                </div>

                <p
                  data-testid="insights-logged-only-note"
                  className="text-xs text-slate-500 leading-relaxed"
                >
                  {t('insights_logged_only_note')}
                </p>

                {/* Estimated Macro Cards */}
                <div className="grid grid-cols-3 gap-2.5 tabular-nums">
                  <div className="bg-[#F7F9F5] rounded-2xl p-3 border border-emerald-100/80">
                    <div className="flex items-center justify-between text-[11px] text-slate-600">
                      <span>{t('protein')}</span>
                      <span>{proteinPct}%</span>
                    </div>
                    <p className="text-sm font-bold text-slate-900 mt-0.5">~{displayProtein}g</p>
                    <div className="w-full bg-slate-200 h-1 rounded-full mt-1.5 overflow-hidden">
                      <div className="bg-amber-500 h-full rounded-full" style={{ width: `${proteinPct}%` }} />
                    </div>
                  </div>

                  <div className="bg-[#F7F9F5] rounded-2xl p-3 border border-emerald-100/80">
                    <div className="flex items-center justify-between text-[11px] text-slate-600">
                      <span>{t('carbs')}</span>
                      <span>{carbsPct}%</span>
                    </div>
                    <p className="text-sm font-bold text-slate-900 mt-0.5">~{displayCarbs}g</p>
                    <div className="w-full bg-slate-200 h-1 rounded-full mt-1.5 overflow-hidden">
                      <div className="bg-emerald-500 h-full rounded-full" style={{ width: `${carbsPct}%` }} />
                    </div>
                  </div>

                  <div className="bg-[#F7F9F5] rounded-2xl p-3 border border-emerald-100/80">
                    <div className="flex items-center justify-between text-[11px] text-slate-600">
                      <span>{t('fat')}</span>
                      <span>{fatPct}%</span>
                    </div>
                    <p className="text-sm font-bold text-slate-900 mt-0.5">~{displayFat}g</p>
                    <div className="w-full bg-slate-200 h-1 rounded-full mt-1.5 overflow-hidden">
                      <div className="bg-sky-500 h-full rounded-full" style={{ width: `${fatPct}%` }} />
                    </div>
                  </div>
                </div>
              </section>
            )}

            {/* Incomplete / Unknown Ingredient Disclosure */}
            {weeklyInsight.unknownIngredientMealsCount > 0 && (
              <section
                data-testid="incomplete-data-banner"
                className="bg-[#FFFBEB] border border-amber-200/80 rounded-2xl p-4 flex items-start gap-3"
              >
                <div className="p-2 rounded-xl bg-amber-100/80 text-amber-800 shrink-0 mt-0.5">
                  <Info className="w-4 h-4" />
                </div>
                <div className="space-y-1 text-xs leading-relaxed">
                  <h3 className="font-bold text-amber-950">
                    {t('insights_incomplete_data_title')}
                  </h3>
                  <p className="text-amber-900/90">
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
              className="bg-white rounded-3xl p-5 border border-slate-200/80 shadow-2xs space-y-2.5"
            >
              <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-950">
                <HelpCircle className="w-4 h-4 text-emerald-700 shrink-0" />
                <span>{t('insights_why_seeing_this')}</span>
              </div>
              <ul className="space-y-1.5 text-xs text-slate-600 leading-relaxed list-disc pl-4">
                {weeklyInsight.whyAmISeeingThis.map((bullet, idx) => (
                  <li key={idx}>{bullet}</li>
                ))}
              </ul>
            </section>

            {/* Last 7 Days Chart (Unlogged days explicitly treated as unknown, not 0 kcal) */}
            <section
              data-testid="insights-weekly-section"
              className="bg-white rounded-3xl p-5 border border-slate-200/80 shadow-2xs space-y-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <Calendar className="w-4 h-4 text-emerald-700" />
                    <h3 className="text-sm font-bold text-slate-900">
                      {t('week_at_glance')}
                    </h3>
                  </div>
                  <p className="text-xs font-semibold text-emerald-900">
                    {avgWeeklyCalories7d !== null
                      ? lang === 'fr'
                        ? `~${avgWeeklyCalories7d} kcal/jour enregistré · ${t('insights_logged_estimate_label')} (${daysWithData7d}/7j)`
                        : `~${avgWeeklyCalories7d} kcal/logged day · ${t('insights_logged_estimate_label')} (${daysWithData7d}/7d)`
                      : t('building_weekly_pattern')}
                  </p>
                </div>
                <span className="text-xs font-semibold text-slate-500 tabular-nums shrink-0">
                  {daysWithData7d}/7
                </span>
              </div>

              <p className="text-xs text-slate-600 leading-relaxed">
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
                      tick={{ fontSize: 11, fill: '#64748B', fontWeight: 600 }}
                      dy={8}
                    />
                    <Tooltip
                      cursor={{ fill: '#F1F5F9', radius: 8 }}
                      content={({ active, payload }) => {
                        if (active && payload && payload.length) {
                          const data = payload[0].payload;
                          return (
                            <div className="bg-slate-900 text-white text-xs py-2 px-3 rounded-xl shadow-lg tabular-nums">
                              <p className="font-bold mb-0.5">{data.name}</p>
                              {data.isLoggedDay ? (
                                <p>
                                  ~{data.calories} kcal ({t('insights_logged_estimate_label')})
                                </p>
                              ) : (
                                <p className="text-slate-300">{t('no_data_logged')}</p>
                              )}
                            </div>
                          );
                        }
                        return null;
                      }}
                    />
                    <Bar dataKey="calories" radius={[6, 6, 6, 6]} maxBarSize={28} minPointSize={4}>
                      {calorieData.map((entry, index) => {
                        let fill = '#10B981';
                        if (!entry.isLoggedDay) {
                          fill = '#E2E8F0';
                        } else if (entry.isToday) {
                          fill = '#059669';
                        }
                        return <Cell key={`cell-${index}`} fill={fill} />;
                      })}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-4 text-xs text-slate-500 pt-1">
                <div className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-emerald-500 inline-block" />
                  <span>{t('chart_logged')}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-slate-200 inline-block" />
                  <span>{t('chart_no_data')}</span>
                </div>
              </div>
            </section>
          </div>
        )}

        {/* Bottom Clearance Spacer so Fixed Bottom Nav & Floating Camera Button never cover controls */}
        <div data-testid="insights-bottom-clearance" className="h-24 w-full shrink-0" aria-hidden="true" />
      </div>
    </div>
  );
}
