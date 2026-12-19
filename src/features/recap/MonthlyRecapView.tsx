import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  X,
  ChevronLeft,
  ChevronRight,
  Sparkles,
  Lock,
  Crown,
  Check,
  Calendar,
  Utensils,
  TrendingUp,
  Compass,
  RotateCw,
  Archive
} from 'lucide-react';
import { ConsumptionRecord } from '../../types';
import { useI18n } from '../../lib/i18n';
import { useDialogFocusTrap } from '../../lib/useDialogFocusTrap';
import {
  buildMonthlyRecapData,
  getAvailableArchiveMonths,
  getSavedNextMonthFocus,
  markMonthlyRecapViewed,
  saveMonthlyRecapSnapshot,
  saveNextMonthFocus,
  getMonthLabel
} from './monthlyRecapEngine';
import {
  hasProEarlyAccessInterest,
  saveProEarlyAccessInterest
} from '../entitlements/proEntitlement';

interface Props {
  ownerId: string;
  allConsumptions: ConsumptionRecord[];
  primaryGoal?: string;
  targetYear: number;
  targetMonthIndex: number;
  isPro: boolean;
  onClose: () => void;
  onQuickLogShortcut?: () => void;
  onRequestUpgrade?: (featureLabel?: string) => void;
}

const TOTAL_CARDS = 4;

export default function MonthlyRecapView({
  ownerId,
  allConsumptions,
  primaryGoal,
  targetYear,
  targetMonthIndex,
  isPro,
  onClose,
  onQuickLogShortcut,
  onRequestUpgrade
}: Props) {
  const { t, lang } = useI18n();
  const [activeTab, setActiveTab] = useState<'cards' | 'archive'>('cards');
  const [selectedPeriod, setSelectedPeriod] = useState<{ year: number; monthIndex: number }>({
    year: targetYear,
    monthIndex: targetMonthIndex
  });
  const [cardIndex, setCardIndex] = useState<number>(0);
  const [flippedMap, setFlippedMap] = useState<Record<number, boolean>>({});
  const [showEarlyAccessSheet, setShowEarlyAccessSheet] = useState<boolean>(false);
  const [earlyAccessJoined, setEarlyAccessJoined] = useState<boolean>(() =>
    hasProEarlyAccessInterest(ownerId)
  );
  const [savedFocus, setSavedFocus] = useState<string | null>(null);

  const touchStartXRef = useRef<number | null>(null);
  const earlyAccessDialogRef = useRef<HTMLDivElement>(null);

  useDialogFocusTrap(showEarlyAccessSheet, earlyAccessDialogRef, () => {
    setShowEarlyAccessSheet(false);
  });

  const recap = useMemo(
    () =>
      buildMonthlyRecapData(allConsumptions, {
        year: selectedPeriod.year,
        monthIndex: selectedPeriod.monthIndex,
        ownerId,
        primaryGoal
      }),
    [allConsumptions, selectedPeriod.year, selectedPeriod.monthIndex, ownerId, primaryGoal]
  );

  const archiveMonths = useMemo(
    () => getAvailableArchiveMonths(allConsumptions),
    [allConsumptions]
  );

  useEffect(() => {
    setSelectedPeriod({ year: targetYear, monthIndex: targetMonthIndex });
    setCardIndex(0);
    setFlippedMap({});
  }, [targetYear, targetMonthIndex]);

  useEffect(() => {
    setSavedFocus(getSavedNextMonthFocus(ownerId, recap.monthKey));
    setEarlyAccessJoined(hasProEarlyAccessInterest(ownerId));
    if (recap.hasEnoughData) {
      markMonthlyRecapViewed(ownerId, recap.monthKey);
      saveMonthlyRecapSnapshot(ownerId, {
        monthKey: recap.monthKey,
        year: recap.year,
        monthIndex: recap.monthIndex,
        monthLabelEn: recap.monthLabelEn,
        monthLabelFr: recap.monthLabelFr,
        activeDays: recap.activeDays,
        totalMeals: recap.totalMeals,
        topDishName: recap.topDishes[0]?.name || null,
        updatedAt: Date.now()
      });
    }
  }, [ownerId, recap]);

  const monthDisplay = lang === 'fr' ? recap.monthLabelFr : recap.monthLabelEn;
  const isCurrentCardLocked = cardIndex > 0 && !isPro;
  const isCurrentCardFlipped = Boolean(flippedMap[cardIndex]);

  const handleToggleFlip = () => {
    if (isCurrentCardLocked) {
      setShowEarlyAccessSheet(true);
      return;
    }
    setFlippedMap(prev => ({ ...prev, [cardIndex]: !prev[cardIndex] }));
  };

  const handlePrevCard = () => {
    setCardIndex(prev => Math.max(0, prev - 1));
  };

  const handleNextCard = () => {
    setCardIndex(prev => Math.min(TOTAL_CARDS - 1, prev + 1));
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartXRef.current = e.touches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    const startX = touchStartXRef.current;
    touchStartXRef.current = null;
    if (startX === null) return;
    const endX = e.changedTouches[0]?.clientX ?? startX;
    const delta = endX - startX;
    if (delta <= -45) handleNextCard();
    else if (delta >= 45) handlePrevCard();
  };

  const handleSaveFocus = () => {
    const focusTitle = lang === 'fr' ? recap.focusHabit.titleFr : recap.focusHabit.titleEn;
    saveNextMonthFocus(ownerId, recap.monthKey, focusTitle);
    setSavedFocus(focusTitle);
  };

  const handleJoinEarlyAccess = () => {
    saveProEarlyAccessInterest(ownerId);
    setEarlyAccessJoined(true);
  };

  const cardMeta = [
    {
      badge: t('monthly_recap_free_badge'),
      title: t('monthly_recap_card1_title'),
      sub: t('monthly_recap_card1_sub'),
      icon: Calendar,
      locked: false
    },
    {
      badge: t('monthly_recap_pro_badge'),
      title: t('monthly_recap_card2_title'),
      sub: t('monthly_recap_card2_sub'),
      icon: Utensils,
      locked: !isPro
    },
    {
      badge: t('monthly_recap_pro_badge'),
      title: t('monthly_recap_card3_title'),
      sub: t('monthly_recap_card3_sub'),
      icon: TrendingUp,
      locked: !isPro
    },
    {
      badge: t('monthly_recap_pro_badge'),
      title: t('monthly_recap_card4_title'),
      sub: t('monthly_recap_card4_sub'),
      icon: Compass,
      locked: !isPro
    }
  ][cardIndex];

  const CardIcon = cardMeta.icon;

  return (
    <div
      data-testid="monthly-recap-view"
      className="h-full w-full flex flex-col bg-[#08241A] text-emerald-50 overflow-hidden"
    >
      {/* Top Bar */}
      <div className="px-4 pt-safe-top pt-4 pb-3 flex items-center justify-between border-b border-emerald-900/70 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-[#0C3325] border border-[#D9A036]/40 flex items-center justify-center shrink-0">
            <Crown size={16} className="text-[#D9A036]" />
          </div>
          <div className="min-w-0">
            <h1 className="text-base font-extrabold text-white truncate">
              {t('monthly_recap_title', { month: monthDisplay })}
            </h1>
            <p className="text-[11px] text-[#34D399] font-semibold">
              {isPro ? t('monthly_recap_pro_badge') : t('monthly_recap_free_badge')}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={t('recap_close')}
          data-testid="monthly-recap-close-btn"
          className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full bg-[#0C3325] border border-emerald-800/70 text-emerald-100 hover:bg-emerald-900/70 transition-colors"
        >
          <X size={20} />
        </button>
      </div>

      {/* PRO Archive Tabs */}
      {isPro && (
        <div className="px-4 pt-3 shrink-0">
          <div className="inline-flex w-full bg-[#0C3325] p-1 rounded-2xl border border-emerald-800/60">
            <button
              type="button"
              data-testid="monthly-recap-tab-cards"
              onClick={() => setActiveTab('cards')}
              className={`flex-1 min-h-[38px] rounded-xl text-xs font-bold transition-colors ${
                activeTab === 'cards'
                  ? 'bg-[#34D399] text-[#08241A]'
                  : 'text-emerald-200 hover:text-white'
              }`}
            >
              {t('monthly_recap_cards_tab')}
            </button>
            <button
              type="button"
              data-testid="monthly-recap-tab-archive"
              onClick={() => setActiveTab('archive')}
              className={`flex-1 min-h-[38px] rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors ${
                activeTab === 'archive'
                  ? 'bg-[#D9A036] text-[#08241A]'
                  : 'text-emerald-200 hover:text-white'
              }`}
            >
              <Archive size={13} />
              <span>{t('monthly_recap_archive_tab')}</span>
            </button>
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 overflow-y-auto px-4 py-4 pb-[calc(2rem+env(safe-area-inset-bottom,0px))] flex flex-col">
        {activeTab === 'archive' && isPro ? (
          <div data-testid="monthly-recap-archive-list" className="space-y-3">
            {archiveMonths.length === 0 ? (
              <div className="bg-[#0C3325] border border-emerald-800/70 rounded-3xl p-6 text-center space-y-2">
                <Archive size={28} className="mx-auto text-[#D9A036]" />
                <p className="text-sm font-semibold text-emerald-100">
                  {t('monthly_recap_archive_empty')}
                </p>
              </div>
            ) : (
              archiveMonths.map(entry => {
                const isSelected =
                  entry.year === selectedPeriod.year && entry.monthIndex === selectedPeriod.monthIndex;
                return (
                  <button
                    key={entry.monthKey}
                    type="button"
                    data-testid={`monthly-archive-item-${entry.monthKey}`}
                    onClick={() => {
                      setSelectedPeriod({ year: entry.year, monthIndex: entry.monthIndex });
                      setCardIndex(0);
                      setFlippedMap({});
                      setActiveTab('cards');
                    }}
                    className={`w-full text-left p-4 rounded-2xl border transition-colors flex items-center justify-between ${
                      isSelected
                        ? 'bg-[#0C3325] border-[#D9A036] text-white'
                        : 'bg-[#0C3325]/80 border-emerald-800/60 text-emerald-100 hover:border-[#34D399]/60'
                    }`}
                  >
                    <div>
                      <p className="font-bold text-sm">
                        {getMonthLabel(entry.year, entry.monthIndex, lang)}
                      </p>
                      <p className="text-xs text-emerald-300/80 mt-0.5">
                        {entry.mealCount} {entry.mealCount === 1 ? t('unit_meal') : t('unit_meals')}
                      </p>
                    </div>
                    <ChevronRight size={18} className="text-[#D9A036]" />
                  </button>
                );
              })
            )}
          </div>
        ) : !recap.hasEnoughData ? (
          /* Empty Month State (0 logged meals) */
          <div
            data-testid="monthly-recap-empty-state"
            className="flex-1 flex flex-col items-center justify-center text-center px-4 space-y-4"
          >
            <div className="w-16 h-16 rounded-3xl bg-[#0C3325] border border-[#34D399]/30 flex items-center justify-center">
              <Sparkles size={28} className="text-[#34D399]" />
            </div>
            <h2 className="text-lg font-extrabold text-white leading-snug">
              {t('monthly_recap_empty_title')}
            </h2>
            <p className="text-xs text-emerald-200/85 max-w-xs leading-relaxed">
              {t('monthly_recap_empty_desc')}
            </p>
            {onQuickLogShortcut && (
              <button
                type="button"
                onClick={onQuickLogShortcut}
                className="min-h-[44px] px-6 py-2.5 rounded-2xl bg-[#34D399] hover:bg-emerald-300 text-[#08241A] font-extrabold text-sm transition-colors"
              >
                {t('log_food_btn')}
              </button>
            )}
          </div>
        ) : (
          /* Interactive 4-Card 3D Flip Deck */
          <div
            className="flex-1 flex flex-col justify-between gap-4"
            onTouchStart={handleTouchStart}
            onTouchEnd={handleTouchEnd}
          >
            {/* Card Progress Dots */}
            <div className="flex items-center justify-between px-1">
              <span className="text-xs font-bold text-emerald-300/90 tabular-nums">
                {t('monthly_recap_card_of', { current: cardIndex + 1, total: TOTAL_CARDS })}
              </span>
              <div className="flex items-center gap-1" role="tablist" aria-label={lang === 'fr' ? 'Cartes du bilan' : 'Recap cards'}>
                {[0, 1, 2, 3].map(idx => {
                  const lockedDot = idx > 0 && !isPro;
                  return (
                    <button
                      key={idx}
                      type="button"
                      role="tab"
                      data-testid={`monthly-recap-dot-${idx}`}
                      aria-label={lang === 'fr' ? `Carte ${idx + 1}` : `Card ${idx + 1}`}
                      aria-selected={cardIndex === idx}
                      onClick={() => setCardIndex(idx)}
                      className="py-2 px-0.5 flex items-center justify-center"
                    >
                      <span
                        className={`block h-2 rounded-full transition-all ${
                          cardIndex === idx
                            ? lockedDot
                              ? 'w-7 bg-[#D9A036]'
                              : 'w-7 bg-[#34D399]'
                            : 'w-2 bg-emerald-600 hover:bg-emerald-500'
                        }`}
                      />
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 3D Flip Card Stage */}
            <div className="relative recap-perspective flex-1 min-h-[380px] max-h-[460px] w-full">
              {isCurrentCardLocked ? (
                /* Frosted Emerald & Gold PRO Unlock Overlay for Free Users on Cards 2-4 */
                <div
                  data-testid={`monthly-recap-pro-lock-${cardIndex}`}
                  className="relative h-full w-full rounded-3xl bg-gradient-to-br from-[#0C3325] via-[#09281D] to-[#123D2D] border border-[#D9A036]/55 p-6 flex flex-col justify-between shadow-2xl overflow-hidden"
                >
                  {/* Subtle Gold Sparkle Accents */}
                  <div className="pointer-events-none absolute top-4 right-5 w-2.5 h-2.5 rounded-full bg-[#D9A036] recap-sparkle" />
                  <div className="pointer-events-none absolute bottom-20 left-6 w-2 h-2 rounded-full bg-[#34D399] recap-sparkle" />

                  <div className="space-y-3">
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-extrabold tracking-wider bg-[#D9A036]/20 text-[#FCD34D] border border-[#D9A036]/45">
                      <Crown size={12} />
                      <span>{t('monthly_recap_pro_badge')}</span>
                    </span>
                    <div className="flex items-center gap-3 pt-1">
                      <div className="w-11 h-11 rounded-2xl bg-[#08241A]/80 border border-[#D9A036]/40 flex items-center justify-center shrink-0">
                        <Lock size={20} className="text-[#D9A036]" />
                      </div>
                      <div>
                        <h2 className="text-lg font-extrabold text-white leading-tight">
                          {cardMeta.title}
                        </h2>
                        <p className="text-xs text-emerald-200/80 mt-0.5">{cardMeta.sub}</p>
                      </div>
                    </div>
                  </div>

                  {/* Frosted Preview Teaser Rows */}
                  <div className="my-4 space-y-2.5 rounded-2xl bg-[#08241A]/65 backdrop-blur-md border border-emerald-700/40 p-4">
                    <p className="text-xs font-bold text-[#FCD34D]">
                      {t('monthly_recap_pro_lock_title')}
                    </p>
                    <p className="text-xs text-emerald-100/85 leading-relaxed">
                      {t('monthly_recap_pro_lock_desc')}
                    </p>
                  </div>

                  <button
                    type="button"
                    data-testid="monthly-recap-pro-unlock-btn"
                    onClick={() => {
                      if (onRequestUpgrade) {
                        onRequestUpgrade(lang === 'fr' ? 'Récapitulatif mensuel 3D' : '3D Monthly Recap');
                      } else {
                        setShowEarlyAccessSheet(true);
                      }
                    }}
                    className="w-full min-h-[48px] rounded-2xl bg-gradient-to-r from-[#D9A036] to-[#EAB308] hover:brightness-105 text-[#08241A] font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-lg transition-all"
                  >
                    <Sparkles size={16} />
                    <span>{t('monthly_recap_pro_cta')}</span>
                  </button>
                </div>
              ) : (
                <>
                {/* Interactive GPU-Accelerated 3D Flip Card */}
                <div
                  role="button"
                  tabIndex={0}
                  aria-pressed={isCurrentCardFlipped}
                  aria-label={`${cardMeta.title} — ${lang === 'fr' ? 'Toucher pour retourner la carte' : 'Tap to flip card'}`}
                  data-testid={`monthly-recap-card-${cardIndex}`}
                  data-flipped={isCurrentCardFlipped ? 'true' : 'false'}
                  onClick={handleToggleFlip}
                  onKeyDown={e => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handleToggleFlip();
                    }
                  }}
                  className={`recap-card-3d cursor-pointer rounded-3xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#34D399] ${
                    isCurrentCardFlipped ? 'is-flipped' : ''
                  }`}
                >
                  {/* FRONT FACE */}
                  <div className="recap-face rounded-3xl bg-gradient-to-br from-[#0C3325] via-[#0B2D21] to-[#08241A] border border-[#34D399]/35 p-6 flex flex-col justify-between shadow-2xl overflow-hidden">
                    <div className="pointer-events-none absolute top-5 right-6 w-2.5 h-2.5 rounded-full bg-[#34D399] recap-sparkle" />
                    <div className="pointer-events-none absolute top-14 right-12 w-1.5 h-1.5 rounded-full bg-[#D9A036] recap-sparkle" />

                    <div className="flex items-center justify-between">
                      <span
                        className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-extrabold tracking-wider ${
                          cardIndex === 0
                            ? 'bg-[#34D399]/15 text-[#34D399] border border-[#34D399]/40'
                            : 'bg-[#D9A036]/20 text-[#FCD34D] border border-[#D9A036]/45'
                        }`}
                      >
                        {cardIndex === 0 ? <Sparkles size={12} /> : <Crown size={12} />}
                        <span>{cardMeta.badge}</span>
                      </span>
                      <span className="text-[11px] font-semibold text-emerald-300/80">
                        {monthDisplay}
                      </span>
                    </div>

                    <div className="my-auto py-6 text-center space-y-4">
                      <div className="w-16 h-16 mx-auto rounded-3xl bg-[#08241A] border border-[#34D399]/35 flex items-center justify-center shadow-inner">
                        <CardIcon size={30} className={cardIndex === 0 ? 'text-[#34D399]' : 'text-[#D9A036]'} />
                      </div>
                      <h2 className="text-2xl font-extrabold text-white leading-tight">
                        {cardMeta.title}
                      </h2>
                      <p className="text-sm text-emerald-200/85 max-w-[260px] mx-auto leading-relaxed">
                        {cardMeta.sub}
                      </p>
                    </div>

                    <div className="flex items-center justify-center gap-2 py-2.5 rounded-2xl bg-[#08241A]/75 border border-emerald-800/60 text-xs font-bold text-[#34D399]">
                      <RotateCw size={14} />
                      <span>{t('monthly_recap_tap_to_flip')}</span>
                    </div>
                  </div>

                  {/* BACK FACE (REVEALED CONTENT) */}
                  <div className="recap-face recap-face-back rounded-3xl bg-[#0C3325] border border-[#34D399]/50 p-6 flex flex-col justify-between shadow-2xl overflow-y-auto">
                    {cardIndex === 0 && (
                      <div data-testid="monthly-recap-card1-back" className="space-y-4">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#34D399]">
                            {t('monthly_recap_card1_title')}
                          </span>
                          <Sparkles size={16} className="text-[#D9A036] recap-sparkle" />
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                          <div className="rounded-2xl bg-[#08241A] border border-emerald-800/70 p-4">
                            <p className="text-[11px] font-semibold text-emerald-300/80">
                              {t('monthly_recap_active_days_label')}
                            </p>
                            <p className="text-3xl font-black text-[#34D399] mt-1 tabular-nums">
                              {recap.activeDays}
                              <span className="text-sm font-semibold text-emerald-400/70">
                                /{recap.daysInMonth}
                              </span>
                            </p>
                          </div>
                          <div className="rounded-2xl bg-[#08241A] border border-emerald-800/70 p-4">
                            <p className="text-[11px] font-semibold text-emerald-300/80">
                              {t('monthly_recap_total_meals_label')}
                            </p>
                            <p className="text-3xl font-black text-[#D9A036] mt-1 tabular-nums">
                              {recap.totalMeals}
                            </p>
                          </div>
                        </div>
                        <div className="rounded-2xl bg-[#08241A]/80 border border-emerald-800/60 p-4 space-y-1.5">
                          <p className="text-sm font-extrabold text-white leading-snug">
                            {lang === 'fr' ? recap.milestoneHeadlineFr : recap.milestoneHeadlineEn}
                          </p>
                          <p className="text-xs text-emerald-200/85 leading-relaxed">
                            {lang === 'fr' ? recap.milestoneSubFr : recap.milestoneSubEn}
                          </p>
                        </div>
                      </div>
                    )}

                    {cardIndex === 1 && (
                      <div data-testid="monthly-recap-card2-back" className="space-y-4">
                        <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#D9A036]">
                          {t('monthly_recap_top_dishes_label')}
                        </span>
                        <div className="space-y-2">
                          {recap.topDishes.map((dish, i) => (
                            <div
                              key={dish.name}
                              className="flex items-center justify-between gap-2 rounded-2xl bg-[#08241A] border border-emerald-800/70 px-3.5 py-2.5"
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <span className="w-6 h-6 rounded-lg bg-[#D9A036]/20 text-[#FCD34D] text-xs font-extrabold flex items-center justify-center shrink-0">
                                  {i + 1}
                                </span>
                                <span className="text-xs font-bold text-white truncate">
                                  {dish.name}
                                </span>
                              </div>
                              <span className="text-xs font-extrabold text-[#34D399] tabular-nums shrink-0">
                                ×{dish.count}
                              </span>
                            </div>
                          ))}
                        </div>
                        <div className="rounded-2xl bg-[#08241A]/80 border border-emerald-800/60 p-3.5 space-y-1">
                          <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-300/80">
                            {t('monthly_recap_drinks_pattern_label')}
                          </p>
                          <p className="text-xs text-emerald-100 leading-relaxed">
                            {lang === 'fr' ? recap.signatureNoteFr : recap.signatureNoteEn}
                          </p>
                        </div>
                      </div>
                    )}

                    {cardIndex === 2 && (
                      <div data-testid="monthly-recap-card3-back" className="space-y-3">
                        <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#34D399]">
                          {t('monthly_recap_card3_title')}
                        </span>
                        <div className="space-y-2.5">
                          {recap.progressSignals.map(sig => (
                            <div
                              key={sig.id}
                              className="rounded-2xl bg-[#08241A] border border-emerald-800/70 p-3.5 space-y-1"
                            >
                              <p className="text-xs font-extrabold text-[#34D399]">
                                {lang === 'fr' ? sig.labelFr : sig.labelEn}
                              </p>
                              <p className="text-xs text-emerald-100/90 leading-relaxed">
                                {lang === 'fr' ? sig.detailFr : sig.detailEn}
                              </p>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {cardIndex === 3 && (
                      <div
                        data-testid="monthly-recap-card4-back"
                        className="space-y-3.5 pb-16"
                      >
                        <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#D9A036]">
                          {t('monthly_recap_card4_title')}
                        </span>
                        <div className="rounded-2xl bg-[#08241A] border border-[#D9A036]/40 p-4 space-y-2">
                          <h3 className="text-sm font-extrabold text-white leading-snug">
                            {lang === 'fr' ? recap.focusHabit.titleFr : recap.focusHabit.titleEn}
                          </h3>
                          <p className="text-xs text-emerald-100/90 leading-relaxed">
                            {lang === 'fr' ? recap.focusHabit.actionFr : recap.focusHabit.actionEn}
                          </p>
                          <p className="text-[11px] text-emerald-300/80 leading-relaxed pt-1 border-t border-emerald-900/70">
                            {lang === 'fr' ? recap.focusHabit.reasonFr : recap.focusHabit.reasonEn}
                          </p>
                        </div>
                      </div>
                    )}

                    <div className="pt-3 flex items-center justify-center gap-1.5 text-[11px] font-semibold text-emerald-300/75">
                      <RotateCw size={12} />
                      <span>{t('monthly_recap_tap_to_flip_back')}</span>
                    </div>
                  </div>
                </div>
                {cardIndex === 3 && isCurrentCardFlipped && (
                  <div className="absolute bottom-12 inset-x-6 z-20">
                    <button
                      type="button"
                      data-testid="monthly-recap-save-focus-btn"
                      onClick={handleSaveFocus}
                      className={`w-full min-h-[44px] rounded-2xl font-extrabold text-xs flex items-center justify-center gap-2 transition-colors ${
                        savedFocus
                          ? 'bg-emerald-800/80 text-[#6EE7B7] border border-[#6EE7B7]/50'
                          : 'bg-[#34D399] hover:bg-emerald-300 text-[#08241A]'
                      }`}
                    >
                      <Check size={15} />
                      <span>
                        {savedFocus
                          ? t('monthly_recap_focus_saved')
                          : t('monthly_recap_save_focus_btn')}
                      </span>
                    </button>
                  </div>
                )}
                </>
              )}
            </div>

            {/* Bottom Prev / Next Controls & Invariant Footnote */}
            <div className="space-y-3 pt-1 shrink-0">
              <div className="flex items-center justify-between gap-3">
                <button
                  type="button"
                  data-testid="monthly-recap-prev-btn"
                  onClick={handlePrevCard}
                  disabled={cardIndex === 0}
                  className="min-h-[44px] flex-1 rounded-2xl bg-[#0C3325] border border-emerald-800/70 text-emerald-100 disabled:opacity-35 font-bold text-xs inline-flex items-center justify-center gap-1.5 transition-colors"
                >
                  <ChevronLeft size={16} />
                  <span>{t('recap_prev')}</span>
                </button>
                <button
                  type="button"
                  data-testid="monthly-recap-next-btn"
                  onClick={cardIndex === TOTAL_CARDS - 1 ? onClose : handleNextCard}
                  className="min-h-[44px] flex-1 rounded-2xl bg-[#34D399] hover:bg-emerald-300 text-[#08241A] font-extrabold text-xs inline-flex items-center justify-center gap-1.5 transition-colors"
                >
                  <span>{cardIndex === TOTAL_CARDS - 1 ? t('recap_done') : t('recap_next')}</span>
                  {cardIndex < TOTAL_CARDS - 1 && <ChevronRight size={16} />}
                </button>
              </div>
              <p className="text-[10px] text-center text-emerald-300/65 leading-snug">
                {t('monthly_recap_logged_only_footer')}
              </p>
            </div>
          </div>
        )}
      </div>

      {/* iFrame-Safe Inline Early Access Modal (NO window.open, NO external checkout) */}
      {showEarlyAccessSheet && (
        <div
          data-testid="monthly-recap-early-access-modal"
          onClick={() => setShowEarlyAccessSheet(false)}
          className="absolute inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-end sm:items-center justify-center p-4"
        >
          <div
            ref={earlyAccessDialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="early-access-title"
            aria-describedby="early-access-desc"
            onClick={e => e.stopPropagation()}
            className="w-full max-w-sm rounded-3xl bg-[#0C3325] border border-[#D9A036]/55 p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-[#D9A036]/20 border border-[#D9A036]/50 flex items-center justify-center shrink-0">
                  <Crown size={20} className="text-[#D9A036]" />
                </div>
                <h2 id="early-access-title" className="text-base font-extrabold text-white leading-tight">
                  {t('monthly_recap_early_access_title')}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowEarlyAccessSheet(false)}
                aria-label={t('dismiss')}
                className="p-1.5 rounded-full text-emerald-200 hover:bg-emerald-900/70"
              >
                <X size={18} />
              </button>
            </div>

            <p id="early-access-desc" className="text-xs text-emerald-100/90 leading-relaxed">
              {t('monthly_recap_early_access_desc')}
            </p>

            {earlyAccessJoined ? (
              <div
                data-testid="monthly-recap-early-access-confirmed"
                role="status"
                className="rounded-2xl bg-[#08241A] border border-[#34D399]/50 p-3.5 flex items-center gap-2 text-xs font-bold text-[#34D399]"
              >
                <Check size={16} className="shrink-0" />
                <span>{t('monthly_recap_early_access_joined')}</span>
              </div>
            ) : (
              <button
                type="button"
                data-testid="monthly-recap-early-access-confirm-btn"
                onClick={handleJoinEarlyAccess}
                className="w-full min-h-[46px] rounded-2xl bg-[#D9A036] hover:bg-amber-400 text-[#08241A] font-extrabold text-sm transition-colors"
              >
                {t('monthly_recap_early_access_confirm')}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
