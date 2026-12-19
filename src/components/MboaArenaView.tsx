import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  BookmarkCheck,
  BookOpen,
  CheckCircle2,
  Droplets,
  Flame,
  Scale,
  Sparkles,
  Trash2,
  Utensils,
  Volume2,
  VolumeX
} from 'lucide-react';
import { ConsumptionRecord, FoodItemTemplate, UserProfile } from '../types';
import { commonFoods } from '../data/foodDatabase';
import { useI18n } from '../lib/i18n';
import { usePrefersReducedMotion } from '../lib/usePrefersReducedMotion';
import { ArenaSound, triggerHaptic } from '../features/arena/arenaSound';
import {
  CARDS_PER_SESSION,
  ChopLabCard,
  ChopLabDailyProgress,
  ChopLabEvaluation,
  ChopLabFormat,
  ChopLabGoal,
  MAX_DAILY_SESSIONS,
  evaluateChopLabAnswer,
  generateChopLabSession,
  getGoalDisplayLabel,
  loadChopLabProgress,
  recordCompletedChopLabSession,
  saveChopLabProgress,
  togglePlaybookTip
} from '../features/arena/chopLabEngine';

export interface MboaArenaViewProps {
  ownerId?: string | null;
  todayMeals: ConsumptionRecord[];
  allMeals: ConsumptionRecord[];
  activeGoal?: UserProfile['primaryGoal'];
  catalogue?: FoodItemTemplate[];
  now?: Date;
  onClose: () => void;
  onLogMealShortcut?: () => void;
}

type ChopLabTab = 'daily' | 'playbook';

function getFormatMeta(
  format: ChopLabFormat,
  t: (k: any, p?: Record<string, string | number>) => string
): { label: string; icon: React.ReactNode; accentClass: string } {
  switch (format) {
    case 'smart_plate_swap':
      return {
        label: t('choplab_format_swap'),
        icon: <Flame className="w-3.5 h-3.5 shrink-0" />,
        accentClass: 'text-[#34D399]'
      };
    case 'two_plate_showdown':
      return {
        label: t('choplab_format_showdown'),
        icon: <Scale className="w-3.5 h-3.5 shrink-0" />,
        accentClass: 'text-[#D9A036]'
      };
    case 'after_meal_digestion':
      return {
        label: t('choplab_format_digestion'),
        icon: <Droplets className="w-3.5 h-3.5 shrink-0" />,
        accentClass: 'text-sky-300'
      };
  }
}

export function MboaArenaView({
  ownerId,
  todayMeals,
  allMeals,
  activeGoal,
  catalogue = commonFoods,
  now,
  onClose,
  onLogMealShortcut
}: MboaArenaViewProps) {
  const { t, lang } = useI18n();
  const prefersReducedMotion = usePrefersReducedMotion();
  const referenceDate = useMemo(() => now ?? new Date(), [now]);

  const [progress, setProgress] = useState<ChopLabDailyProgress>(() =>
    loadChopLabProgress(ownerId, referenceDate)
  );
  const [activeTab, setActiveTab] = useState<ChopLabTab>('daily');
  const [sessionIndexSeed, setSessionIndexSeed] = useState<number>(0);

  // Merge recent meals (today first, then broader recent log) for dish prioritization
  const recentMeals = useMemo(() => {
    const seen = new Set<string>();
    const combined: ConsumptionRecord[] = [];
    for (const item of [...todayMeals, ...allMeals]) {
      if (item && item.id && !seen.has(item.id)) {
        seen.add(item.id);
        combined.push(item);
      }
    }
    return combined.slice(0, 20);
  }, [todayMeals, allMeals]);

  const [sessionCards, setSessionCards] = useState<ChopLabCard[]>(() =>
    generateChopLabSession({
      goal: activeGoal as ChopLabGoal | undefined,
      recentMeals,
      recentCardIds: progress.recentCardIds,
      recentDishKeys: progress.recentDishKeys,
      sessionSeed: progress.totalSessionsCompleted,
      catalogue
    })
  );
  const [cardIndex, setCardIndex] = useState<number>(0);
  const [evaluation, setEvaluation] = useState<ChopLabEvaluation | null>(null);
  const [sessionJustFinished, setSessionJustFinished] = useState<boolean>(false);

  // Reload strictly isolated owner progress when Guest <-> Firebase UID changes
  useEffect(() => {
    const loaded = loadChopLabProgress(ownerId, referenceDate);
    setProgress(loaded);
    setSessionCards(
      generateChopLabSession({
        goal: activeGoal as ChopLabGoal | undefined,
        recentMeals,
        recentCardIds: loaded.recentCardIds,
        recentDishKeys: loaded.recentDishKeys,
        sessionSeed: loaded.totalSessionsCompleted,
        catalogue
      })
    );
    setCardIndex(0);
    setEvaluation(null);
    setSessionJustFinished(false);
    setSessionIndexSeed(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ownerId, activeGoal]);

  const persistProgress = (next: ChopLabDailyProgress) => {
    setProgress(next);
    saveChopLabProgress(ownerId, next);
  };

  const toggleSound = () => {
    const next = { ...progress, soundEnabled: !progress.soundEnabled };
    persistProgress(next);
  };

  const activeCard = sessionCards[cardIndex] || sessionCards[0];
  const dailyCapReached =
    progress.sessionsCompletedToday >= MAX_DAILY_SESSIONS && !sessionJustFinished && cardIndex === 0 && !evaluation;
  const activeSessionNumber = Math.min(
    MAX_DAILY_SESSIONS,
    progress.sessionsCompletedToday + 1
  );

  const handleSelectOption = (optionId: string) => {
    if (!activeCard || evaluation) return;
    const result = evaluateChopLabAnswer(activeCard, optionId);
    setEvaluation(result);
    if (result.isBest) {
      ArenaSound.playHeal(progress.soundEnabled);
      triggerHaptic([14, 24, 14], prefersReducedMotion);
    } else {
      ArenaSound.playCard(progress.soundEnabled);
      triggerHaptic(12, prefersReducedMotion);
    }
  };

  const handleToggleSaveTip = (cardToSave: ChopLabCard) => {
    const { next, saved } = togglePlaybookTip(progress, cardToSave.tip);
    persistProgress(next);
    if (saved) {
      ArenaSound.playHeal(progress.soundEnabled);
      triggerHaptic(12, prefersReducedMotion);
    }
  };

  const handleRemovePlaybookTip = (tipId: string) => {
    const next: ChopLabDailyProgress = {
      ...progress,
      savedTips: progress.savedTips.filter(item => item.id !== tipId)
    };
    persistProgress(next);
  };

  const handleNextCard = () => {
    if (!evaluation) return;
    if (cardIndex + 1 < sessionCards.length) {
      setCardIndex(prev => prev + 1);
      setEvaluation(null);
      return;
    }

    // Completed all 3 cards in this session
    const updated = recordCompletedChopLabSession(progress, sessionCards, referenceDate);
    persistProgress(updated);
    setSessionJustFinished(true);
    ArenaSound.playVictory(progress.soundEnabled);
    triggerHaptic([16, 28, 22], prefersReducedMotion);
  };

  const handleStartNextSession = () => {
    if (progress.sessionsCompletedToday >= MAX_DAILY_SESSIONS) return;
    const nextSeed = progress.totalSessionsCompleted + sessionIndexSeed + 1;
    const freshCards = generateChopLabSession({
      goal: activeGoal as ChopLabGoal | undefined,
      recentMeals,
      recentCardIds: progress.recentCardIds,
      recentDishKeys: progress.recentDishKeys,
      sessionSeed: nextSeed,
      catalogue
    });
    setSessionIndexSeed(prev => prev + 1);
    setSessionCards(freshCards);
    setCardIndex(0);
    setEvaluation(null);
    setSessionJustFinished(false);
    setActiveTab('daily');
  };

  const isCurrentTipSaved = activeCard
    ? progress.savedTips.some(tip => tip.id === activeCard.tip.id)
    : false;

  const activeGoalLabel = getGoalDisplayLabel(activeGoal as ChopLabGoal | undefined, lang);
  const formatMeta = activeCard ? getFormatMeta(activeCard.format, t) : null;

  return (
    <div
      data-testid="choplab-view"
      className="h-full w-full flex flex-col bg-[#08241A] text-emerald-50 select-none overflow-hidden"
    >
      {/* Top Bar */}
      <header className="px-4 pt-safe-top bg-[#061B13] border-b border-emerald-900/70 shrink-0">
        <div className="max-w-lg mx-auto h-14 flex items-center justify-between gap-2">
          <button
            type="button"
            data-testid="choplab-exit-btn"
            onClick={onClose}
            className="min-h-[44px] px-2.5 -ml-2 rounded-xl text-emerald-200 hover:text-white hover:bg-emerald-900/60 flex items-center gap-1.5 text-sm font-bold transition-colors"
          >
            <ArrowLeft className="w-4 h-4 shrink-0" />
            <span>{t('arena_exit')}</span>
          </button>

          <h1 className="text-sm sm:text-base font-extrabold tracking-tight text-white truncate">
            {t('choplab_title')}
          </h1>

          <button
            type="button"
            data-testid="choplab-sound-btn"
            onClick={toggleSound}
            aria-label={progress.soundEnabled ? t('arena_mute') : t('arena_unmute')}
            className="min-h-[44px] min-w-[44px] -mr-2 rounded-xl text-emerald-200 hover:text-white hover:bg-emerald-900/60 flex items-center justify-center transition-colors"
          >
            {progress.soundEnabled ? (
              <Volume2 className="w-4 h-4 text-[#34D399]" />
            ) : (
              <VolumeX className="w-4 h-4 text-emerald-500" />
            )}
          </button>
        </div>
      </header>

      {/* Main Scrollable Surface */}
      <div className="flex-1 overflow-y-auto px-4 pt-4 pb-[calc(4rem+env(safe-area-inset-bottom,0px))]">
        <div className="max-w-lg mx-auto space-y-4">
          {/* Immediate Clarity Header: Active Goal + 1-Line Subtitle + Daily Session Counter */}
          <section
            data-testid="choplab-clarity-header"
            className="bg-[#0C3325] border border-emerald-800/70 rounded-3xl p-4 sm:p-5 space-y-2.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-1.5 font-bold text-[#34D399]">
                <Sparkles className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{t('choplab_active_goal_label')}:</span>
                <span data-testid="choplab-active-goal" className="text-[#D9A036]">
                  {activeGoalLabel}
                </span>
              </div>

              <span
                data-testid="choplab-session-counter"
                className="font-bold text-emerald-100 tabular-nums"
              >
                {progress.sessionsCompletedToday >= MAX_DAILY_SESSIONS
                  ? t('choplab_sessions_done_counter', {
                      done: progress.sessionsCompletedToday,
                      max: MAX_DAILY_SESSIONS
                    })
                  : t('choplab_sessions_today', {
                      current: activeSessionNumber,
                      max: MAX_DAILY_SESSIONS
                    })}
              </span>
            </div>

            <p className="text-xs sm:text-sm text-emerald-100/90 leading-relaxed font-medium">
              {t('choplab_subtitle')}
            </p>
          </section>

          {/* Clean 2-Tab Navigation: Daily Mastery | Playbook */}
          <div
            role="tablist"
            aria-label={t('choplab_title')}
            className="grid grid-cols-2 gap-1 bg-[#061B13] p-1 rounded-2xl border border-emerald-900/80"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'daily'}
              data-testid="choplab-tab-daily"
              onClick={() => setActiveTab('daily')}
              className={`min-h-[44px] px-3 py-2 rounded-xl text-xs font-extrabold transition-colors flex items-center justify-center gap-1.5 ${
                activeTab === 'daily'
                  ? 'bg-[#34D399] text-[#052016]'
                  : 'text-emerald-200/85 hover:text-white hover:bg-[#0C3325]'
              }`}
            >
              <Flame className="w-3.5 h-3.5 shrink-0" />
              <span>{t('choplab_tab_daily')}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'playbook'}
              data-testid="choplab-tab-playbook"
              onClick={() => setActiveTab('playbook')}
              className={`min-h-[44px] px-3 py-2 rounded-xl text-xs font-extrabold transition-colors flex items-center justify-center gap-1.5 ${
                activeTab === 'playbook'
                  ? 'bg-[#34D399] text-[#052016]'
                  : 'text-emerald-200/85 hover:text-white hover:bg-[#0C3325]'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5 shrink-0" />
              <span>{t('choplab_tab_playbook', { count: progress.savedTips.length })}</span>
            </button>
          </div>

          {/* TAB 1: DAILY MASTERY */}
          {activeTab === 'daily' && (
            <>
              {dailyCapReached ? (
                <section
                  data-testid="choplab-daily-cap-card"
                  className="bg-[#0C3325] border border-emerald-800/70 rounded-3xl p-6 text-center space-y-4"
                >
                  <div className="w-12 h-12 rounded-2xl bg-[#34D399]/15 border border-[#34D399]/40 text-[#34D399] mx-auto flex items-center justify-center">
                    <CheckCircle2 className="w-6 h-6" />
                  </div>
                  <div className="space-y-1.5">
                    <h2 className="text-lg font-extrabold text-white">
                      {t('choplab_daily_cap_title')}
                    </h2>
                    <p className="text-xs sm:text-sm text-emerald-100/85 leading-relaxed">
                      {t('choplab_daily_cap_desc')}
                    </p>
                  </div>
                  <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
                    <button
                      type="button"
                      data-testid="choplab-open-playbook-from-cap"
                      onClick={() => setActiveTab('playbook')}
                      className="flex-1 min-h-[48px] px-4 py-2.5 rounded-2xl bg-[#34D399] hover:bg-emerald-300 text-[#052016] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <BookOpen className="w-4 h-4 shrink-0" />
                      <span>{t('choplab_review_playbook')}</span>
                    </button>
                    {onLogMealShortcut && (
                      <button
                        type="button"
                        onClick={onLogMealShortcut}
                        className="flex-1 min-h-[48px] px-4 py-2.5 rounded-2xl bg-[#08241A] hover:bg-emerald-950 border border-emerald-700/70 text-emerald-100 text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition-colors"
                      >
                        <Utensils className="w-4 h-4 shrink-0" />
                        <span>{t('choplab_log_meal_btn')}</span>
                      </button>
                    )}
                  </div>
                </section>
              ) : sessionJustFinished ? (
                <section
                  data-testid="choplab-session-complete"
                  className="bg-[#0C3325] border border-[#34D399]/50 rounded-3xl p-6 text-center space-y-4"
                >
                  <div className="w-12 h-12 rounded-2xl bg-[#34D399]/15 border border-[#34D399]/50 text-[#34D399] mx-auto flex items-center justify-center">
                    <CheckCircle2 className="w-6 h-6" />
                  </div>
                  <div className="space-y-1.5">
                    <p className="text-xs font-bold text-[#D9A036] tabular-nums">
                      {t('choplab_sessions_done_counter', {
                        done: progress.sessionsCompletedToday,
                        max: MAX_DAILY_SESSIONS
                      })}
                    </p>
                    <h2 className="text-xl font-extrabold text-white">
                      {t('choplab_session_done_title')}
                    </h2>
                    <p className="text-xs sm:text-sm text-emerald-100/85 leading-relaxed">
                      {t('choplab_session_done_desc', { count: CARDS_PER_SESSION })}
                    </p>
                  </div>

                  <div className="flex flex-col gap-2.5 pt-1">
                    {progress.sessionsCompletedToday < MAX_DAILY_SESSIONS ? (
                      <button
                        type="button"
                        data-testid="choplab-start-next-session-btn"
                        onClick={handleStartNextSession}
                        className="w-full min-h-[48px] px-4 py-3 rounded-2xl bg-[#34D399] hover:bg-emerald-300 active:scale-[0.98] text-[#052016] text-sm font-extrabold inline-flex items-center justify-center gap-2 transition-all"
                      >
                        <span>{t('choplab_start_second_session')}</span>
                        <ArrowRight className="w-4 h-4 shrink-0" />
                      </button>
                    ) : (
                      <p className="text-xs font-semibold text-emerald-200/85 px-2">
                        {t('choplab_daily_cap_desc')}
                      </p>
                    )}

                    <button
                      type="button"
                      data-testid="choplab-review-playbook-btn"
                      onClick={() => setActiveTab('playbook')}
                      className="w-full min-h-[48px] px-4 py-2.5 rounded-2xl bg-[#08241A] hover:bg-emerald-950 border border-emerald-700/70 text-emerald-100 text-xs font-extrabold inline-flex items-center justify-center gap-2 transition-colors"
                    >
                      <BookOpen className="w-4 h-4 text-[#34D399] shrink-0" />
                      <span>{t('choplab_review_playbook')}</span>
                    </button>
                  </div>
                </section>
              ) : (
                activeCard &&
                formatMeta && (
                  <section
                    data-testid="choplab-active-card"
                    data-card-id={activeCard.id}
                    data-card-format={activeCard.format}
                    className="bg-[#0C3325] border border-emerald-800/70 rounded-3xl p-5 space-y-4"
                  >
                    {/* Card Progress & Format */}
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className={`font-bold inline-flex items-center gap-1.5 ${formatMeta.accentClass}`}>
                          {formatMeta.icon}
                          <span>{formatMeta.label}</span>
                        </span>
                        <span
                          data-testid="choplab-card-progress"
                          className="font-bold text-emerald-200/80 tabular-nums"
                        >
                          {t('choplab_card_progress', {
                            current: cardIndex + 1,
                            total: sessionCards.length
                          })}
                        </span>
                      </div>

                      {/* 3-Step Subtle Progress Track */}
                      <div className="grid grid-cols-3 gap-1.5" aria-hidden="true">
                        {sessionCards.map((c, idx) => (
                          <div
                            key={c.id}
                            className={`h-1.5 rounded-full transition-colors ${
                              idx < cardIndex
                                ? 'bg-[#34D399]'
                                : idx === cardIndex
                                ? 'bg-[#D9A036]'
                                : 'bg-emerald-950'
                            }`}
                          />
                        ))}
                      </div>
                    </div>

                    {/* Dish Header & Question */}
                    <div className="space-y-1.5">
                      {activeCard.matchesRecentMeal && (
                        <p className="text-[11px] font-bold text-[#D9A036]">
                          {t('choplab_from_recent_meals')}
                        </p>
                      )}
                      <h2
                        data-testid="choplab-dish-title"
                        className="text-lg sm:text-xl font-extrabold text-white tracking-tight leading-snug"
                      >
                        {activeCard.dishName[lang]}
                      </h2>
                      <p className="text-xs text-emerald-200/80 leading-relaxed">
                        {activeCard.contextLine[lang]}
                      </p>
                      <p
                        data-testid="choplab-card-prompt"
                        className="text-sm font-bold text-emerald-50 pt-1.5 leading-snug"
                      >
                        {activeCard.prompt[lang]}
                      </p>
                    </div>

                    {/* Tappable Options */}
                    <div className="space-y-2.5" role="radiogroup" aria-label={activeCard.prompt[lang]}>
                      {activeCard.options.map(option => {
                        const isSelected = evaluation?.selectedOptionId === option.id;
                        const showBest = Boolean(evaluation && option.isBest);
                        const showNeutralPicked = Boolean(evaluation && isSelected && !option.isBest);

                        let optionClasses =
                          'bg-[#08241A] border-emerald-800/80 hover:border-[#34D399]/70 text-emerald-50';
                        if (showBest) {
                          optionClasses = 'bg-[#34D399]/15 border-[#34D399] text-white';
                        } else if (showNeutralPicked) {
                          optionClasses = 'bg-[#D9A036]/15 border-[#D9A036] text-amber-50';
                        } else if (evaluation) {
                          optionClasses = 'bg-[#08241A]/60 border-emerald-900/60 text-emerald-200/65';
                        }

                        return (
                          <button
                            key={option.id}
                            type="button"
                            role="radio"
                            aria-checked={isSelected}
                            data-testid={`choplab-option-${option.id}`}
                            data-is-best={option.isBest ? 'true' : 'false'}
                            disabled={Boolean(evaluation)}
                            onClick={() => handleSelectOption(option.id)}
                            className={`w-full min-h-[56px] p-3.5 rounded-2xl border text-left transition-all flex items-start justify-between gap-3 ${optionClasses} ${
                              evaluation ? 'cursor-default' : 'active:scale-[0.99]'
                            }`}
                          >
                            <div className="space-y-0.5 min-w-0">
                              <p className="text-xs sm:text-sm font-bold leading-snug">
                                {option.label[lang]}
                              </p>
                              {option.sublabel && (
                                <p className="text-[11px] text-emerald-200/80 leading-snug">
                                  {option.sublabel[lang]}
                                </p>
                              )}
                            </div>
                            {showBest && (
                              <CheckCircle2 className="w-5 h-5 text-[#34D399] shrink-0 mt-0.5" />
                            )}
                          </button>
                        );
                      })}
                    </div>

                    {/* Instant Calm Learning Feedback + Save to Playbook */}
                    {evaluation && (
                      <div
                        data-testid="choplab-feedback-card"
                        role="status"
                        aria-live="polite"
                        className="bg-[#08241A] border border-emerald-700/80 rounded-2xl p-4 space-y-3"
                      >
                        <div className="space-y-1">
                          <p
                            className={`text-xs font-extrabold ${
                              evaluation.isBest ? 'text-[#34D399]' : 'text-[#D9A036]'
                            }`}
                          >
                            {evaluation.isBest
                              ? t('choplab_best_choice_label')
                              : t('choplab_good_takeaway_label')}
                          </p>
                          <p className="text-xs sm:text-sm text-white font-semibold leading-relaxed">
                            {evaluation.feedback[lang]}
                          </p>
                        </div>

                        <div className="pt-2 border-t border-emerald-900/80 space-y-1">
                          <p className="text-[11px] font-extrabold text-[#D9A036]">
                            {t('choplab_why_this_works')}
                          </p>
                          <p
                            data-testid="choplab-why-it-works"
                            className="text-xs text-emerald-100/90 leading-relaxed"
                          >
                            {evaluation.whyItWorks[lang]}
                          </p>
                        </div>

                        <div className="flex flex-col sm:flex-row gap-2 pt-1">
                          <button
                            type="button"
                            aria-pressed={isCurrentTipSaved}
                            data-testid="choplab-save-tip-btn"
                            onClick={() => handleToggleSaveTip(activeCard)}
                            className={`flex-1 min-h-[46px] px-3.5 py-2.5 rounded-xl border text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition-colors ${
                              isCurrentTipSaved
                                ? 'bg-[#D9A036]/20 border-[#D9A036] text-[#D9A036]'
                                : 'bg-[#0C3325] border-emerald-700/80 hover:border-[#34D399] text-emerald-100'
                            }`}
                          >
                            {isCurrentTipSaved ? (
                              <BookmarkCheck className="w-4 h-4 shrink-0" />
                            ) : (
                              <Bookmark className="w-4 h-4 shrink-0" />
                            )}
                            <span>
                              {isCurrentTipSaved
                                ? t('choplab_saved_playbook')
                                : t('choplab_save_playbook')}
                            </span>
                          </button>

                          <button
                            type="button"
                            data-testid="choplab-next-card-btn"
                            onClick={handleNextCard}
                            className="flex-1 min-h-[46px] px-4 py-2.5 rounded-xl bg-[#34D399] hover:bg-emerald-300 active:scale-[0.98] text-[#052016] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition-all"
                          >
                            <span>
                              {cardIndex + 1 < sessionCards.length
                                ? t('choplab_next_card')
                                : t('choplab_finish_session')}
                            </span>
                            <ArrowRight className="w-4 h-4 shrink-0" />
                          </button>
                        </div>
                      </div>
                    )}
                  </section>
                )
              )}
            </>
          )}

          {/* TAB 2: PERSONAL PLAYBOOK */}
          {activeTab === 'playbook' && (
            <section
              data-testid="choplab-playbook-view"
              className="space-y-3.5"
            >
              <div className="bg-[#0C3325] border border-emerald-800/70 rounded-3xl p-5 space-y-1">
                <h2 className="text-base font-extrabold text-white">
                  {t('choplab_playbook_title')}
                </h2>
                <p className="text-xs text-emerald-200/80 leading-relaxed">
                  {t('choplab_playbook_subtitle')}
                </p>
              </div>

              {progress.savedTips.length === 0 ? (
                <div
                  data-testid="choplab-playbook-empty"
                  className="bg-[#0C3325] border border-emerald-800/70 rounded-3xl p-6 text-center space-y-3"
                >
                  <BookOpen className="w-8 h-8 text-[#34D399] mx-auto opacity-85" />
                  <div className="space-y-1">
                    <h3 className="text-sm font-extrabold text-white">
                      {t('choplab_playbook_empty_title')}
                    </h3>
                    <p className="text-xs text-emerald-200/80 leading-relaxed">
                      {t('choplab_playbook_empty_desc')}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('daily')}
                    className="min-h-[44px] px-4 py-2 rounded-xl bg-[#34D399] hover:bg-emerald-300 text-[#052016] text-xs font-extrabold inline-flex items-center gap-1.5 transition-colors"
                  >
                    <span>{t('choplab_playbook_back_to_lab')}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : (
                <ul className="space-y-3">
                  {progress.savedTips.map(tip => {
                    const meta = getFormatMeta(tip.format, t);
                    return (
                      <li
                        key={tip.id}
                        data-testid={`choplab-playbook-item-${tip.id}`}
                        className="bg-[#0C3325] border border-emerald-800/70 rounded-3xl p-4 space-y-2"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="space-y-0.5 min-w-0">
                            <p className={`text-[11px] font-bold inline-flex items-center gap-1 ${meta.accentClass}`}>
                              {meta.icon}
                              <span>{meta.label}</span>
                            </p>
                            <h3 className="text-sm font-extrabold text-white">
                              {tip.dishTitle[lang]}
                            </h3>
                          </div>
                          <button
                            type="button"
                            data-testid={`choplab-remove-tip-${tip.id}`}
                            aria-label={t('choplab_remove_tip_aria')}
                            onClick={() => handleRemovePlaybookTip(tip.id)}
                            className="min-h-[44px] min-w-[44px] -mr-2 -mt-2 rounded-xl text-emerald-300/70 hover:text-amber-300 hover:bg-emerald-900/60 flex items-center justify-center transition-colors shrink-0"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>

                        <p className="text-xs sm:text-sm font-semibold text-emerald-50 leading-relaxed">
                          {tip.takeaway[lang]}
                        </p>
                        <p className="text-xs text-emerald-200/80 leading-relaxed bg-[#08241A]/85 rounded-2xl p-3 border border-emerald-900/70">
                          <span className="font-bold text-[#D9A036]">
                            {t('choplab_why_this_works')}:{' '}
                          </span>
                          {tip.whyItWorks[lang]}
                        </p>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          )}
        </div>
      </div>
    </div>
  );
}

export default MboaArenaView;
