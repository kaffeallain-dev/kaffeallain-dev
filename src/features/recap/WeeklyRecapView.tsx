import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  X,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  Sparkles,
  Check,
  Utensils,
  Calendar,
  TrendingUp,
  Award,
  Lock
} from 'lucide-react';
import type { ConsumptionRecord, FoodItemTemplate, UserProfile } from '../../types';
import { useI18n } from '../../lib/i18n';
import { usePrefersReducedMotion } from '../../lib/usePrefersReducedMotion';
import { buildRealWeeklyRecap } from './weeklyRecapEngine';
import {
  acceptWeeklyChallenge,
  loadEngagementState
} from '../engagement/engagementStore';

interface WeeklyRecapViewProps {
  consumptions: ConsumptionRecord[];
  profile?: UserProfile;
  completedLogDates?: Record<string, boolean>;
  ownerId?: string;
  isPro?: boolean;
  onRequestUpgrade?: (featureLabel?: string) => void;
  onClose: () => void;
  onLogFood?: (food?: FoodItemTemplate) => void;
  now?: number;
}

function useAnimatedCount(target: number, disabled: boolean): number {
  const [value, setValue] = useState<number>(disabled ? target : 0);

  useEffect(() => {
    if (disabled || typeof window === 'undefined' || typeof window.requestAnimationFrame !== 'function') {
      setValue(target);
      return;
    }
    let rafId = 0;
    const duration = 520;
    const start = performance.now();
    const tick = (nowTs: number) => {
      const progress = Math.min(1, (nowTs - start) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      setValue(Math.round(target * eased));
      if (progress < 1) {
        rafId = window.requestAnimationFrame(tick);
      }
    };
    rafId = window.requestAnimationFrame(tick);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [target, disabled]);

  return value;
}

const TOTAL_SLIDES = 5;

export default function WeeklyRecapView({
  consumptions,
  profile,
  completedLogDates,
  ownerId = 'guest',
  isPro = true,
  onRequestUpgrade,
  onClose,
  onLogFood,
  now
}: WeeklyRecapViewProps) {
  const { lang } = useI18n();
  const reduceMotion = usePrefersReducedMotion();

  const [slideIndex, setSlideIndex] = useState(0);
  const [direction, setDirection] = useState<1 | -1>(1);
  const [challengeAccepted, setChallengeAccepted] = useState<boolean>(() => {
    const state = loadEngagementState(ownerId);
    return Boolean(state.activeChallenge && !state.activeChallenge.completedAt);
  });

  const recap = useMemo(() => {
    const engagement = loadEngagementState(ownerId);
    return buildRealWeeklyRecap({
      consumptions,
      profile,
      completedLogDates,
      lang,
      savedFoodIds: engagement.savedFoodIds,
      dismissedFoodIds: engagement.dismissedFoodIds,
      now
    });
  }, [consumptions, profile, completedLogDates, lang, ownerId, now]);

  const animatedMeals = useAnimatedCount(recap.mealsCount, reduceMotion);
  const animatedDays = useAnimatedCount(recap.loggedDaysCount, reduceMotion);
  const animatedTotalKcal = useAnimatedCount(recap.totalCalories, reduceMotion);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (recap.isEmpty) return;
      if (e.key === 'ArrowRight') {
        setDirection(1);
        setSlideIndex(prev => Math.min(TOTAL_SLIDES - 1, prev + 1));
      } else if (e.key === 'ArrowLeft') {
        setDirection(-1);
        setSlideIndex(prev => Math.max(0, prev - 1));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, recap.isEmpty]);

  const goNext = () => {
    if (slideIndex < TOTAL_SLIDES - 1) {
      setDirection(1);
      setSlideIndex(s => s + 1);
    } else {
      onClose();
    }
  };

  const goPrev = () => {
    if (slideIndex > 0) {
      setDirection(-1);
      setSlideIndex(s => s - 1);
    }
  };

  const handleReplay = () => {
    setDirection(-1);
    setSlideIndex(0);
  };

  const handleAcceptChallenge = () => {
    acceptWeeklyChallenge(ownerId, recap.challenge);
    setChallengeAccepted(true);
  };

  const maxDayKcal = Math.max(400, ...recap.daySeries.map(d => d.calories));

  const slideVariants = {
    enter: (dir: number) => (reduceMotion ? { opacity: 0 } : { opacity: 0, x: dir > 0 ? 28 : -28 }),
    center: { opacity: 1, x: 0 },
    exit: (dir: number) => (reduceMotion ? { opacity: 0 } : { opacity: 0, x: dir > 0 ? -28 : 28 })
  };

  return (
    <div
      data-testid="real-weekly-recap-view"
      className="fixed inset-0 z-50 bg-[#071610] text-emerald-50 flex flex-col h-[100dvh] w-full max-w-md mx-auto overflow-hidden"
      style={{ paddingBottom: 'max(16px, env(safe-area-inset-bottom))' }}
    >
      {/* Top Story Progress Bar + Header */}
      <div className="px-4 pt-4 pb-2 shrink-0 space-y-3">
        {!recap.isEmpty && (
          <div
            role="group"
            className="grid grid-cols-5 gap-1.5"
            aria-label={lang === 'fr' ? 'Progression du bilan' : 'Recap progress'}
          >
            {Array.from({ length: TOTAL_SLIDES }).map((_, idx) => (
              <button
                key={idx}
                type="button"
                aria-label={lang === 'fr' ? `Diapositive ${idx + 1}` : `Slide ${idx + 1}`}
                aria-current={idx === slideIndex ? 'step' : undefined}
                onClick={() => {
                  setDirection(idx >= slideIndex ? 1 : -1);
                  setSlideIndex(idx);
                }}
                className="h-1.5 rounded-full bg-emerald-950 overflow-hidden"
              >
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    idx <= slideIndex ? 'bg-[#34D399] w-full' : 'w-0 bg-emerald-700'
                  }`}
                />
              </button>
            ))}
          </div>
        )}

        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h1 className="text-[11px] font-bold uppercase tracking-wider text-emerald-400">
              {lang === 'fr' ? 'Bilan hebdomadaire MboaFit' : 'MboaFit Weekly Review'}
            </h1>
            <p className="text-xs text-emerald-200/80 font-medium truncate">{recap.periodLabel}</p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {!recap.isEmpty && slideIndex > 0 && (
              <button
                type="button"
                data-testid="weekly-recap-replay"
                onClick={handleReplay}
                aria-label={lang === 'fr' ? 'Rejouer' : 'Replay'}
                className="min-w-[38px] min-h-[38px] rounded-xl bg-[#0E241B] border border-[#153427] flex items-center justify-center text-emerald-200 hover:text-white"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              data-testid="weekly-recap-close"
              onClick={onClose}
              aria-label={lang === 'fr' ? 'Fermer' : 'Close'}
              className="min-w-[38px] min-h-[38px] rounded-xl bg-[#0E241B] border border-[#153427] flex items-center justify-center text-emerald-200 hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Main Slide Body */}
      <div className="flex-1 overflow-y-auto px-4 py-2 flex flex-col justify-center">
        {recap.isEmpty ? (
          <div
            data-testid="weekly-recap-empty"
            className="bg-[#0E241B] border border-[#153427] rounded-3xl p-6 text-center space-y-4 my-auto"
          >
            <div className="w-12 h-12 rounded-2xl bg-emerald-500/15 border border-emerald-400/25 flex items-center justify-center mx-auto text-[#34D399]">
              <Calendar className="w-6 h-6" />
            </div>
            <h2 className="text-xl font-extrabold text-white">
              {lang === 'fr' ? 'Aucun repas enregistré cette semaine' : 'No meals logged this week yet'}
            </h2>
            <p className="text-sm text-emerald-100/80 leading-relaxed">
              {lang === 'fr'
                ? 'Votre bilan hebdomadaire utilise uniquement vos vrais repas confirmés. Enregistrez votre premier repas pour débloquer votre résumé.'
                : 'Your weekly review is built only from your real confirmed meals. Log your first meal to unlock your personal recap.'}
            </p>
            <div className="flex flex-col gap-2 pt-2">
              {onLogFood && (
                <button
                  type="button"
                  data-testid="weekly-recap-empty-log-btn"
                  onClick={() => {
                    onClose();
                    onLogFood();
                  }}
                  className="w-full min-h-[46px] rounded-2xl bg-[#34D399] hover:bg-emerald-300 text-[#071610] font-extrabold text-sm transition-colors"
                >
                  {lang === 'fr' ? 'Enregistrer un repas' : 'Log a meal'}
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="w-full min-h-[42px] rounded-2xl bg-[#071610] border border-[#153427] text-emerald-200 font-semibold text-xs"
              >
                {lang === 'fr' ? 'Retour aux analyses' : 'Back to Insights'}
              </button>
            </div>
          </div>
        ) : (
          <AnimatePresence mode={reduceMotion ? 'sync' : 'wait'} custom={direction} initial={false}>
            <motion.div
              key={slideIndex}
              custom={direction}
              variants={slideVariants}
              initial={reduceMotion ? false : 'enter'}
              animate="center"
              exit={reduceMotion ? undefined : 'exit'}
              transition={{ duration: reduceMotion ? 0 : 0.24, ease: 'easeOut' }}
              className="my-auto"
            >
              {/* Deep Weekly Recap PRO Gate for slides 2-5 */}
              {slideIndex > 0 && !isPro && onRequestUpgrade ? (
                <div
                  data-testid="weekly-recap-pro-lock"
                  className="bg-[#0E241B] border border-amber-400/40 rounded-3xl p-6 text-center space-y-4"
                >
                  <div className="w-12 h-12 rounded-2xl bg-amber-500/15 border border-amber-400/30 flex items-center justify-center mx-auto text-amber-300">
                    <Lock className="w-6 h-6" />
                  </div>
                  <h2 className="text-xl font-extrabold text-white">
                    {lang === 'fr' ? 'Bilan détaillé · MboaFit PRO' : 'Deep Weekly Recap · MboaFit PRO'}
                  </h2>
                  <p className="text-sm text-emerald-100/80 leading-relaxed">
                    {lang === 'fr'
                      ? 'Débloquez vos plats favoris, vos tendances hebdomadaires, vos recommandations et votre défi de la semaine.'
                      : 'Unlock your top dishes, weekly eating patterns, personalized ideas, and weekly focus challenge.'}
                  </p>
                  <button
                    type="button"
                    data-testid="weekly-recap-unlock-btn"
                    onClick={() =>
                      onRequestUpgrade(lang === 'fr' ? 'Bilan hebdomadaire détaillé' : 'Deep Weekly Recap')
                    }
                    className="w-full min-h-[46px] rounded-2xl bg-[#34D399] hover:bg-emerald-300 text-[#071610] font-extrabold text-sm transition-colors"
                  >
                    {lang === 'fr' ? 'Débloquer MboaFit PRO' : 'Unlock MboaFit PRO'}
                  </button>
                </div>
              ) : null}

              {/* SLIDE 1: Your week in MboaFit */}
              {slideIndex === 0 && (
                <div
                  data-testid="weekly-recap-slide-0"
                  className="bg-[#0E241B] border border-[#153427] rounded-3xl p-6 space-y-5"
                >
                  <div className="flex items-center gap-2 text-[#34D399] text-xs font-bold uppercase tracking-wider">
                    <Sparkles className="w-4 h-4" />
                    <span>{lang === 'fr' ? '1 / 5 · Votre semaine' : '1 / 5 · Your week in MboaFit'}</span>
                  </div>

                  <h2 className="text-2xl font-extrabold text-white leading-tight">
                    {lang === 'fr'
                      ? `Vous avez enregistré ${animatedMeals} repas sur ${animatedDays} jour${recap.loggedDaysCount > 1 ? 's' : ''}`
                      : `You logged ${animatedMeals} ${recap.mealsCount === 1 ? 'meal' : 'meals'} across ${animatedDays} ${recap.loggedDaysCount === 1 ? 'day' : 'days'}`}
                  </h2>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="bg-[#071610] border border-[#153427] rounded-2xl p-4">
                      <p className="text-[11px] font-semibold text-emerald-300/80 uppercase">
                        {lang === 'fr' ? 'Total saisi' : 'Total logged'}
                      </p>
                      <p className="text-2xl font-black text-white tabular-nums mt-1">
                        ~{animatedTotalKcal.toLocaleString()}
                      </p>
                      <p className="text-xs text-emerald-300/80">kcal</p>
                    </div>
                    <div className="bg-[#071610] border border-[#153427] rounded-2xl p-4">
                      <p className="text-[11px] font-semibold text-emerald-300/80 uppercase">
                        {lang === 'fr' ? 'Moy. / jour actif' : 'Avg / logged day'}
                      </p>
                      <p className="text-2xl font-black text-[#34D399] tabular-nums mt-1">
                        {recap.avgLoggedDayCalories !== null
                          ? `~${recap.avgLoggedDayCalories.toLocaleString()}`
                          : '—'}
                      </p>
                      <p className="text-xs text-emerald-300/80">kcal</p>
                    </div>
                  </div>

                  <p className="text-xs text-emerald-200/80 leading-relaxed">
                    {recap.unloggedDaysCount > 0
                      ? lang === 'fr'
                        ? `${recap.unloggedDaysCount} jour(s) sans saisie restent inconnus — jamais comptés comme 0 kcal.`
                        : `${recap.unloggedDaysCount} unlogged ${recap.unloggedDaysCount === 1 ? 'day stays' : 'days stay'} unknown — never counted as 0 kcal.`
                      : lang === 'fr'
                        ? 'Vous avez saisi au moins un repas chaque jour de cette semaine.'
                        : 'You logged at least one meal on every day this week.'}
                  </p>
                </div>
              )}

              {/* SLIDE 2: Logging activity & consistency */}
              {(isPro || !onRequestUpgrade) && slideIndex === 1 && (
                <div
                  data-testid="weekly-recap-slide-1"
                  className="bg-[#0E241B] border border-[#153427] rounded-3xl p-6 space-y-5"
                >
                  <div className="flex items-center gap-2 text-[#34D399] text-xs font-bold uppercase tracking-wider">
                    <Calendar className="w-4 h-4" />
                    <span>{lang === 'fr' ? '2 / 5 · Rythme de la semaine' : '2 / 5 · Activity & consistency'}</span>
                  </div>

                  <h2 className="text-xl font-extrabold text-white leading-tight">
                    {recap.longestRun >= 2
                      ? lang === 'fr'
                        ? `Belle régularité : ${recap.longestRun} jours de suite`
                        : `Strong rhythm: ${recap.longestRun} days in a row`
                      : lang === 'fr'
                        ? `${recap.loggedDaysCount} jour(s) enregistré(s) sur 7`
                        : `${recap.loggedDaysCount} active ${recap.loggedDaysCount === 1 ? 'day' : 'days'} out of 7`}
                  </h2>

                  {/* Animated 7-day bar chart */}
                  <div className="bg-[#071610] border border-[#153427] rounded-2xl p-4">
                    <div className="grid grid-cols-7 gap-2 items-end h-36">
                      {recap.daySeries.map((slot, idx) => {
                        const heightPct = slot.hasLogs
                          ? Math.max(18, Math.round((slot.calories / maxDayKcal) * 100))
                          : 14;
                        return (
                          <div key={slot.dateKey} className="flex flex-col items-center justify-end h-full gap-1.5">
                            {slot.hasLogs ? (
                              <motion.div
                                initial={reduceMotion ? false : { scaleY: 0 }}
                                animate={{ scaleY: 1 }}
                                transition={{ delay: idx * 0.05, duration: 0.35, ease: 'easeOut' }}
                                style={{ height: `${heightPct}%`, transformOrigin: 'bottom' }}
                                className="w-full rounded-t-lg bg-[#34D399]"
                                title={`${slot.shortLabel}: ~${slot.calories} kcal`}
                              />
                            ) : (
                              <div
                                style={{ height: '16%' }}
                                className="w-full rounded-t-lg border border-dashed border-emerald-700/70 bg-emerald-950/30"
                                title={lang === 'fr' ? 'Non enregistré' : 'Unlogged'}
                              />
                            )}
                            <span className="text-[10px] font-bold text-emerald-200/80">{slot.shortLabel}</span>
                          </div>
                        );
                      })}
                    </div>
                    <div className="mt-3 flex items-center justify-between text-[11px] text-emerald-300/80">
                      <span>{lang === 'fr' ? 'Vert : jours enregistrés' : 'Green: logged days'}</span>
                      <span>{lang === 'fr' ? 'Pointillés : inconnus' : 'Dashed: unlogged'}</span>
                    </div>
                  </div>
                </div>
              )}

              {/* SLIDE 3: Most frequently recorded foods */}
              {(isPro || !onRequestUpgrade) && slideIndex === 2 && (
                <div
                  data-testid="weekly-recap-slide-2"
                  className="bg-[#0E241B] border border-[#153427] rounded-3xl p-6 space-y-5"
                >
                  <div className="flex items-center gap-2 text-[#34D399] text-xs font-bold uppercase tracking-wider">
                    <Utensils className="w-4 h-4" />
                    <span>{lang === 'fr' ? '3 / 5 · Vos plats les plus fréquents' : '3 / 5 · Most frequent foods'}</span>
                  </div>

                  <h2 className="text-xl font-extrabold text-white leading-tight">
                    {recap.topFoods[0]
                      ? lang === 'fr'
                        ? `${recap.topFoods[0].name} en tête cette semaine`
                        : `${recap.topFoods[0].name} led your week`
                      : lang === 'fr'
                        ? 'Vos plats enregistrés'
                        : 'Your recorded dishes'}
                  </h2>

                  <div className="space-y-3">
                    {recap.topFoods.map((food, idx) => (
                      <div key={food.name} className="bg-[#071610] border border-[#153427] rounded-2xl p-3.5 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-bold text-white truncate">{food.name}</span>
                          <span className="text-xs font-extrabold text-[#34D399] shrink-0 tabular-nums">
                            {food.count}x · ~{food.avgCalories} kcal
                          </span>
                        </div>
                        <div className="w-full h-2 rounded-full bg-emerald-950 overflow-hidden">
                          <motion.div
                            initial={reduceMotion ? false : { width: 0 }}
                            animate={{ width: `${Math.max(15, Math.round(food.shareRatio * 100))}%` }}
                            transition={{ delay: idx * 0.08, duration: 0.38 }}
                            className="h-full rounded-full bg-gradient-to-r from-[#34D399] to-emerald-400"
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* SLIDE 4: What changed compared with previous week */}
              {(isPro || !onRequestUpgrade) && slideIndex === 3 && (
                <div
                  data-testid="weekly-recap-slide-3"
                  className="bg-[#0E241B] border border-[#153427] rounded-3xl p-6 space-y-5"
                >
                  <div className="flex items-center gap-2 text-[#34D399] text-xs font-bold uppercase tracking-wider">
                    <TrendingUp className="w-4 h-4" />
                    <span>{lang === 'fr' ? '4 / 5 · Évolution sur 2 semaines' : '4 / 5 · Compared with last week'}</span>
                  </div>

                  {recap.comparison.isComparable ? (
                    <>
                      <h2 className="text-xl font-extrabold text-white leading-tight">
                        {lang === 'fr' ? 'Ce qui a évolué cette semaine' : 'What shifted this week'}
                      </h2>
                      <div className="space-y-2.5" data-testid="weekly-recap-comparison-highlights">
                        {recap.comparison.highlights.map((line, i) => (
                          <div
                            key={i}
                            className="bg-[#071610] border border-[#153427] rounded-2xl p-3.5 flex items-start gap-2.5"
                          >
                            <span className="w-2 h-2 rounded-full bg-[#34D399] mt-1.5 shrink-0" />
                            <p className="text-sm text-emerald-50 leading-relaxed">{line}</p>
                          </div>
                        ))}
                      </div>
                    </>
                  ) : (
                    <div data-testid="weekly-recap-comparison-omitted" className="space-y-3">
                      <h2 className="text-xl font-extrabold text-white leading-tight">
                        {lang === 'fr' ? 'Pas encore assez de données pour comparer' : 'Not enough history to compare yet'}
                      </h2>
                      <p className="text-sm text-emerald-100/85 leading-relaxed bg-[#071610] border border-[#153427] rounded-2xl p-4">
                        {recap.comparison.omittedReason}
                      </p>
                    </div>
                  )}
                </div>
              )}

              {/* SLIDE 5: Next practical challenge + Local meal suggestions */}
              {(isPro || !onRequestUpgrade) && slideIndex === 4 && (
                <div
                  data-testid="weekly-recap-slide-4"
                  className="bg-[#0E241B] border border-[#153427] rounded-3xl p-6 space-y-4"
                >
                  <div className="flex items-center gap-2 text-[#FCD34D] text-xs font-bold uppercase tracking-wider">
                    <Award className="w-4 h-4" />
                    <span>{lang === 'fr' ? '5 / 5 · Votre prochaine étape' : '5 / 5 · Your next practical step'}</span>
                  </div>

                  <div className="bg-[#071610] border border-emerald-500/30 rounded-2xl p-4 space-y-2.5">
                    <h2 className="text-lg font-extrabold text-white leading-snug">
                      {lang === 'fr' ? recap.challenge.titleFr : recap.challenge.titleEn}
                    </h2>
                    <p className="text-xs text-emerald-200/85 leading-relaxed">
                      {lang === 'fr' ? recap.challenge.descriptionFr : recap.challenge.descriptionEn}
                    </p>
                    <button
                      type="button"
                      data-testid="weekly-recap-accept-challenge"
                      onClick={handleAcceptChallenge}
                      disabled={challengeAccepted}
                      className={`w-full min-h-[42px] rounded-xl font-extrabold text-xs flex items-center justify-center gap-1.5 transition-colors ${
                        challengeAccepted
                          ? 'bg-emerald-900/60 text-emerald-200 border border-emerald-700'
                          : 'bg-[#34D399] hover:bg-emerald-300 text-[#071610]'
                      }`}
                    >
                      <Check className="w-4 h-4" />
                      {challengeAccepted
                        ? lang === 'fr'
                          ? 'Défi personnel activé'
                          : 'Personal challenge active'
                        : lang === 'fr'
                          ? 'Essayer ce défi cette semaine'
                          : 'Try this challenge this week'}
                    </button>
                  </div>

                  {recap.mealSuggestions.length > 0 && (
                    <div className="space-y-2">
                      <p className="text-xs font-bold text-emerald-300 uppercase tracking-wider">
                        {lang === 'fr' ? 'Idées locales pour cette semaine' : 'Local meal ideas for this week'}
                      </p>
                      {recap.mealSuggestions.slice(0, 2).map(s => (
                        <div
                          key={s.food.id}
                          className="bg-[#071610] border border-[#153427] rounded-2xl p-3 flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-white truncate">{s.food.name}</p>
                            <p className="text-[11px] text-emerald-300/80 truncate">
                              {s.suggestedServing} · ~{s.estimatedCalories} kcal
                            </p>
                          </div>
                          {onLogFood && (
                            <button
                              type="button"
                              onClick={() => {
                                onClose();
                                onLogFood(s.food);
                              }}
                              className="px-3 py-2 rounded-xl bg-emerald-600/25 border border-emerald-500/40 text-emerald-200 hover:bg-emerald-600/40 text-xs font-bold shrink-0"
                            >
                              {lang === 'fr' ? 'Noter' : 'Log'}
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </motion.div>
          </AnimatePresence>
        )}
      </div>

      {/* Bottom Controls */}
      {!recap.isEmpty && (
        <div className="px-4 pt-2 pb-2 shrink-0 flex items-center gap-2.5">
          <button
            type="button"
            data-testid="weekly-recap-prev"
            disabled={slideIndex === 0}
            onClick={goPrev}
            className="min-h-[46px] px-4 rounded-2xl bg-[#0E241B] border border-[#153427] text-emerald-200 disabled:opacity-40 font-bold text-xs inline-flex items-center gap-1"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>{lang === 'fr' ? 'Précédent' : 'Back'}</span>
          </button>
          <button
            type="button"
            data-testid="weekly-recap-next"
            onClick={goNext}
            className="flex-1 min-h-[46px] px-4 rounded-2xl bg-[#34D399] hover:bg-emerald-300 text-[#071610] font-extrabold text-sm inline-flex items-center justify-center gap-1.5 transition-colors"
          >
            <span>
              {slideIndex < TOTAL_SLIDES - 1
                ? lang === 'fr'
                  ? 'Continuer'
                  : 'Continue'
                : lang === 'fr'
                  ? 'Terminer'
                  : 'Done'}
            </span>
            {slideIndex < TOTAL_SLIDES - 1 && <ChevronRight className="w-4 h-4" />}
          </button>
        </div>
      )}
    </div>
  );
}
