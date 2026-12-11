import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import {
  ChevronLeft,
  Swords,
  Zap,
  Shield,
  Leaf,
  Crosshair,
  Volume2,
  VolumeX,
  RotateCcw,
  ArrowRight,
  Flame,
  Trophy,
  HelpCircle,
  X
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { ConsumptionRecord, FoodItemTemplate } from '../types';
import { commonFoods } from '../data/foodDatabase';
import { useI18n } from '../lib/i18n';
import { usePrefersReducedMotion } from '../lib/usePrefersReducedMotion';
import {
  ARENA_BOSSES,
  ArenaBoss,
  ArenaProgress,
  BattleState,
  ChopCard,
  ChopCardSuit,
  SniperEvaluation,
  SniperRound,
  createBattleState,
  createSniperRound,
  evaluateSniperShot,
  executeBossTurn,
  forgeDeckFromMeals,
  getCurrentBossIntent,
  loadArenaProgress,
  resolveCardPlay,
  saveArenaProgress
} from '../features/arena/chopDeckEngine';
import { ArenaSound, triggerHaptic } from '../features/arena/arenaSound';

export type ArenaMode = 'battle' | 'sniper';

export interface MboaArenaViewProps {
  ownerId?: string | null;
  todayMeals: ConsumptionRecord[];
  allMeals: ConsumptionRecord[];
  catalogue?: FoodItemTemplate[];
  initialMode?: ArenaMode;
  onClose: () => void;
  onLogMealShortcut?: () => void;
}

function BossCrest({ boss }: { boss: ArenaBoss }) {
  return (
    <svg
      viewBox="0 0 80 80"
      className="w-16 h-16 shrink-0"
      aria-hidden="true"
    >
      <rect
        x="4"
        y="4"
        width="72"
        height="72"
        rx="18"
        fill="#0F2920"
        stroke={boss.accentColor}
        strokeWidth="2.5"
      />
      {boss.floor === 1 && (
        <g stroke={boss.accentColor} strokeWidth="3" fill="none" strokeLinecap="round">
          <circle cx="40" cy="40" r="18" />
          <path d="M40 28v12l8 6" />
          <path d="M24 22l-6-4M56 22l6-4" />
        </g>
      )}
      {boss.floor === 2 && (
        <g stroke={boss.accentColor} strokeWidth="3" fill="none" strokeLinecap="round" strokeLinejoin="round">
          <path d="M44 16L24 44h16l-4 20 20-28H40l4-20z" />
        </g>
      )}
      {boss.floor === 3 && (
        <g stroke={boss.accentColor} strokeWidth="3" fill="none" strokeLinecap="round">
          <path d="M22 54V36a18 18 0 0136 0v18l-6-5-6 5-6-5-6 5-6-5-6 5z" />
          <circle cx="33" cy="36" r="2.5" fill={boss.accentColor} />
          <circle cx="47" cy="36" r="2.5" fill={boss.accentColor} />
        </g>
      )}
      {boss.floor === 4 && (
        <g stroke={boss.accentColor} strokeWidth="3" fill="none" strokeLinecap="round" strokeLinejoin="round">
          <polygon points="40,16 62,28 58,56 40,64 22,56 18,28" />
          <path d="M30 38h20M34 48h12" />
        </g>
      )}
      {boss.floor === 5 && (
        <g stroke={boss.accentColor} strokeWidth="3" fill="none" strokeLinecap="round" strokeLinejoin="round">
          <path d="M18 54L24 26l16 12 16-12 6 28H18z" />
          <path d="M22 60h36" />
        </g>
      )}
    </svg>
  );
}

function getSuitVisuals(suit: ChopCardSuit, lang: 'en' | 'fr') {
  switch (suit) {
    case 'strike':
      return {
        label: lang === 'fr' ? 'Frappe' : 'Strike',
        accentText: 'text-red-700',
        border: 'border-red-200',
        iconBg: 'bg-red-50 text-red-600',
        Icon: Swords
      };
    case 'surge':
      return {
        label: lang === 'fr' ? 'Élan' : 'Surge',
        accentText: 'text-amber-700',
        border: 'border-amber-200',
        iconBg: 'bg-amber-50 text-amber-600',
        Icon: Zap
      };
    case 'armor':
      return {
        label: lang === 'fr' ? 'Garde' : 'Armor',
        accentText: 'text-sky-700',
        border: 'border-sky-200',
        iconBg: 'bg-sky-50 text-sky-600',
        Icon: Shield
      };
    case 'restore':
      return {
        label: lang === 'fr' ? 'Soin' : 'Restore',
        accentText: 'text-emerald-700',
        border: 'border-emerald-200',
        iconBg: 'bg-emerald-50 text-emerald-600',
        Icon: Leaf
      };
  }
}

export function MboaArenaView({
  ownerId,
  todayMeals,
  allMeals,
  catalogue = commonFoods,
  initialMode = 'battle',
  onClose,
  onLogMealShortcut
}: MboaArenaViewProps) {
  const { t, lang } = useI18n();
  const prefersReducedMotion = usePrefersReducedMotion();

  const [mode, setMode] = useState<ArenaMode>(initialMode);
  const [progress, setProgress] = useState<ArenaProgress>(() => loadArenaProgress(ownerId));
  const [selectedFloor, setSelectedFloor] = useState<number>(() => loadArenaProgress(ownerId).highestFloor);
  const [equipCritRelic, setEquipCritRelic] = useState(false);
  const [showRules, setShowRules] = useState(false);

  // Sync progress cleanly when switching accounts
  useEffect(() => {
    const loaded = loadArenaProgress(ownerId);
    setProgress(loaded);
    setSelectedFloor(loaded.highestFloor);
    setEquipCritRelic(false);
    setBattle(null);
  }, [ownerId]);

  const updateProgress = useCallback(
    (updater: (prev: ArenaProgress) => ArenaProgress) => {
      setProgress(prev => {
        const next = updater(prev);
        saveArenaProgress(ownerId, next);
        return next;
      });
    },
    [ownerId]
  );

  // Forge playable deck from active user's logged meals + training dishes
  const { deck: forgedDeck, userForgedCount } = useMemo(
    () => forgeDeckFromMeals(todayMeals, allMeals, catalogue),
    [todayMeals, allMeals, catalogue]
  );

  // --- CHOP-DECK BATTLE STATE ---
  const [battle, setBattle] = useState<BattleState | null>(null);
  const [isBossActing, setIsBossActing] = useState(false);
  const [bossShakeKey, setBossShakeKey] = useState(0);
  const [playerShakeKey, setPlayerShakeKey] = useState(0);
  const bossTurnTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (bossTurnTimerRef.current) {
        clearTimeout(bossTurnTimerRef.current);
      }
    };
  }, []);

  const handleStartBattle = (floorToPlay = selectedFloor) => {
    if (bossTurnTimerRef.current) {
      clearTimeout(bossTurnTimerRef.current);
      bossTurnTimerRef.current = null;
    }
    setIsBossActing(false);
    const useRelic = equipCritRelic && progress.critRelics > 0;
    if (useRelic) {
      updateProgress(prev => ({ ...prev, critRelics: Math.max(0, prev.critRelics - 1) }));
      setEquipCritRelic(false);
    }
    const nextBattle = createBattleState({
      floor: floorToPlay,
      deck: forgedDeck,
      useCritRelic: useRelic
    });
    setBattle(nextBattle);
    ArenaSound.playCard(progress.soundEnabled);
    triggerHaptic(12, prefersReducedMotion);
  };

  const handlePlayCard = (card: ChopCard) => {
    if (!battle || battle.status !== 'PLAYING' || isBossActing) return;
    if (battle.energy < card.cost) return;

    const next = resolveCardPlay(battle, card.uid);
    setBattle(next);

    const hasCrit = next.events.some(e => e.tone === 'crit' || e.tone === 'combo');
    if (next.status === 'VICTORY') {
      setBossShakeKey(k => k + 1);
      ArenaSound.playVictory(progress.soundEnabled);
      triggerHaptic([20, 40, 30], prefersReducedMotion);
      updateProgress(prev => ({
        ...prev,
        highestFloor: Math.min(ARENA_BOSSES.length, Math.max(prev.highestFloor, next.floor + 1)),
        bossesDefeated: Math.max(prev.bossesDefeated, next.floor),
        totalBattlesWon: prev.totalBattlesWon + 1
      }));
      return;
    }

    if (card.damage > 0 || next.cardsPlayedThisTurn === 3) {
      setBossShakeKey(k => k + 1);
      ArenaSound.playStrike(progress.soundEnabled, hasCrit);
      triggerHaptic(hasCrit ? [15, 25, 15] : 10, prefersReducedMotion);
    } else if (card.suit === 'armor') {
      ArenaSound.playShield(progress.soundEnabled);
      triggerHaptic(10, prefersReducedMotion);
    } else if (card.suit === 'restore') {
      ArenaSound.playHeal(progress.soundEnabled);
      triggerHaptic(10, prefersReducedMotion);
    } else {
      ArenaSound.playCard(progress.soundEnabled);
    }
  };

  const handleEndTurn = () => {
    if (!battle || battle.status !== 'PLAYING' || isBossActing) return;
    setIsBossActing(true);
    const delayMs = prefersReducedMotion ? 40 : 480;
    bossTurnTimerRef.current = setTimeout(() => {
      setBattle(current => {
        if (!current || current.status !== 'PLAYING') return current;
        const afterBoss = executeBossTurn(current);
        const tookHit = afterBoss.events.some(e => e.tone === 'boss_hit');
        if (afterBoss.status === 'DEFEAT') {
          setPlayerShakeKey(k => k + 1);
          ArenaSound.playDefeat(progress.soundEnabled);
          triggerHaptic([35, 30, 35], prefersReducedMotion);
        } else if (tookHit) {
          setPlayerShakeKey(k => k + 1);
          ArenaSound.playBossHit(progress.soundEnabled);
          triggerHaptic(20, prefersReducedMotion);
        } else {
          ArenaSound.playShield(progress.soundEnabled);
        }
        return afterBoss;
      });
      setIsBossActing(false);
    }, delayMs);
  };

  // --- ESTIMATE SNIPER STATE ---
  const SNIPER_SECONDS = 5;
  const [sniperRound, setSniperRound] = useState<SniperRound | null>(null);
  const [sniperGuess, setSniperGuess] = useState<number>(350);
  const [sniperTimeLeft, setSniperTimeLeft] = useState<number>(SNIPER_SECONDS);
  const [sniperResult, setSniperResult] = useState<SniperEvaluation | null>(null);
  const [sniperSessionScore, setSniperSessionScore] = useState<number>(0);
  const [sniperStreak, setSniperStreak] = useState<number>(0);
  const sniperGuessRef = useRef<number>(350);
  sniperGuessRef.current = sniperGuess;

  const startNextSniperRound = useCallback(
    (excludeId?: string) => {
      const round = createSniperRound(catalogue, excludeId);
      setSniperRound(round);
      setSniperGuess(round.initialGuess);
      setSniperTimeLeft(SNIPER_SECONDS);
      setSniperResult(null);
      ArenaSound.playCard(progress.soundEnabled);
    },
    [catalogue, progress.soundEnabled]
  );

  const lockSniperShot = useCallback(
    (guessVal: number, round: SniperRound) => {
      const evaluation = evaluateSniperShot(guessVal, round.actualCalories);
      setSniperResult(evaluation);
      ArenaSound.playSniper(progress.soundEnabled, evaluation.tier);
      triggerHaptic(evaluation.tier === 'bullseye' ? [15, 25, 20] : 10, prefersReducedMotion);

      const nextStreak = evaluation.tier === 'miss' ? 0 : sniperStreak + 1;
      const nextScore = sniperSessionScore + evaluation.points;
      setSniperStreak(nextStreak);
      setSniperSessionScore(nextScore);

      updateProgress(prev => ({
        ...prev,
        bestSniperStreak: Math.max(prev.bestSniperStreak, nextStreak),
        sniperHighScore: Math.max(prev.sniperHighScore, nextScore),
        critRelics: evaluation.earnedCritRelic
          ? Math.min(9, prev.critRelics + 1)
          : prev.critRelics
      }));
    },
    [progress.soundEnabled, prefersReducedMotion, sniperStreak, sniperSessionScore, updateProgress]
  );

  // Sniper countdown timer (clean interval with guaranteed cleanup)
  useEffect(() => {
    if (mode !== 'sniper' || !sniperRound || sniperResult) return;
    const interval = setInterval(() => {
      setSniperTimeLeft(prev => {
        const next = Math.max(0, Number((prev - 0.1).toFixed(1)));
        if (next <= 0) {
          clearInterval(interval);
          lockSniperShot(sniperGuessRef.current, sniperRound);
          return 0;
        }
        return next;
      });
    }, 100);
    return () => clearInterval(interval);
  }, [mode, sniperRound, sniperResult, lockSniperShot]);

  const toggleSound = () => {
    updateProgress(prev => ({ ...prev, soundEnabled: !prev.soundEnabled }));
  };

  const bossIntent = battle ? getCurrentBossIntent(battle) : null;
  const bossHpPct = battle ? Math.max(0, Math.round((battle.bossHp / battle.boss.maxHp) * 100)) : 100;
  const playerHpPct = battle ? Math.max(0, Math.round((battle.playerHp / battle.playerMaxHp) * 100)) : 100;

  return (
    <div
      data-testid="mboa-arena-view"
      data-reduced-motion={prefersReducedMotion ? 'true' : 'false'}
      className="h-full w-full flex flex-col bg-[#0B1F18] text-slate-50 overflow-hidden select-none"
    >
      {/* Top Bar: Clean 3-Zone Game HUD */}
      <header className="px-4 pt-safe-top bg-[#081712] border-b border-emerald-900/70 shrink-0">
        <div className="h-14 flex items-center justify-between gap-3">
          <button
            type="button"
            data-testid="arena-close-btn"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] -ml-2 px-2 flex items-center gap-1 text-emerald-200 hover:text-white transition-colors rounded-xl"
            aria-label={t('arena_exit')}
          >
            <ChevronLeft className="w-5 h-5" />
            <span className="text-xs font-semibold whitespace-nowrap">{t('arena_exit')}</span>
          </button>

          <h1 className="text-sm font-extrabold tracking-tight text-white truncate">
            {t('arena_title')}
          </h1>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              data-testid="arena-rules-btn"
              onClick={() => setShowRules(prev => !prev)}
              aria-label={t('arena_rules_btn')}
              className="min-h-[44px] min-w-[44px] flex items-center justify-center text-emerald-200 hover:text-white rounded-xl transition-colors"
            >
              <HelpCircle className="w-4 h-4" />
            </button>
            <button
              type="button"
              data-testid="arena-sound-btn"
              onClick={toggleSound}
              aria-label={progress.soundEnabled ? t('arena_mute') : t('arena_unmute')}
              className="min-h-[44px] min-w-[44px] flex items-center justify-center text-emerald-200 hover:text-white rounded-xl transition-colors"
            >
              {progress.soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4 text-slate-400" />}
            </button>
          </div>
        </div>
      </header>

      {/* Collapsible Rules Drawer */}
      <AnimatePresence>
        {showRules && (
          <motion.div
            initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="bg-[#102C22] border-b border-emerald-800/70 px-4 py-3 text-xs text-emerald-100/90 space-y-1.5 shrink-0"
          >
            <div className="flex items-center justify-between gap-2">
              <p className="font-bold text-white">{t('arena_rules_title')}</p>
              <button
                type="button"
                onClick={() => setShowRules(false)}
                aria-label={t('dismiss')}
                className="p-1 text-emerald-300 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p>{t('arena_rules_suits')}</p>
            <p>{t('arena_rules_combos')}</p>
            <p>{t('arena_rules_sniper')}</p>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Mode Switcher Bar (Visible in Lobby / Sniper; hidden during active boss combat so HUD stays uncluttered) */}
      {(!battle || battle.status === 'TITLE_MENU') && (
        <div className="px-4 pt-3 pb-1 shrink-0">
          <div
            role="tablist"
            aria-label={t('arena_title')}
            className="grid grid-cols-2 gap-1 p-1 bg-[#081712] border border-emerald-900/70 rounded-xl"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'battle'}
              data-testid="arena-mode-battle"
              onClick={() => {
                setMode('battle');
                setSniperRound(null);
                setSniperResult(null);
              }}
              className={`min-h-[42px] px-3 py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                mode === 'battle'
                  ? 'bg-emerald-600 text-white'
                  : 'text-emerald-200/80 hover:text-white'
              }`}
            >
              <Swords className="w-4 h-4 shrink-0" />
              <span>{t('arena_mode_boss_rush')}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'sniper'}
              data-testid="arena-mode-sniper"
              onClick={() => {
                setMode('sniper');
                setBattle(null);
              }}
              className={`min-h-[42px] px-3 py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                mode === 'sniper'
                  ? 'bg-amber-600 text-white'
                  : 'text-emerald-200/80 hover:text-white'
              }`}
            >
              <Crosshair className="w-4 h-4 shrink-0" />
              <span>{t('arena_mode_sniper')}</span>
            </button>
          </div>
        </div>
      )}

      {/* Main Scrollable Arena Canvas */}
      <div className="flex-1 overflow-y-auto px-4 py-4">
        {/* ================= MODE 1: CHOP-DECK BOSS RUSH ================= */}
        {mode === 'battle' && !battle && (
          <div data-testid="arena-battle-lobby" className="space-y-5 pb-8">
            {/* Compact Unboxed Progress Metadata */}
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-emerald-200/90 tabular-nums">
              <span>{t('arena_floor_progress', { floor: progress.highestFloor, max: ARENA_BOSSES.length })}</span>
              <span aria-hidden="true">·</span>
              <span>{t('arena_wins_count', { count: progress.totalBattlesWon })}</span>
              <span aria-hidden="true">·</span>
              <span>{t('arena_relics_count', { count: progress.critRelics })}</span>
            </div>

            {/* Boss Floor Selector */}
            <section className="space-y-2.5">
              <h2 className="text-xs font-bold text-emerald-200 tracking-tight">
                {t('arena_select_boss')}
              </h2>
              <div className="space-y-2">
                {ARENA_BOSSES.map(boss => {
                  const unlocked = boss.floor <= progress.highestFloor;
                  const active = selectedFloor === boss.floor;
                  const defeated = boss.floor <= progress.bossesDefeated;
                  return (
                    <button
                      key={boss.id}
                      type="button"
                      disabled={!unlocked}
                      data-testid={`arena-floor-${boss.floor}`}
                      onClick={() => setSelectedFloor(boss.floor)}
                      className={`w-full min-h-[64px] p-3 rounded-2xl border text-left flex items-center justify-between gap-3 transition-colors ${
                        active
                          ? 'bg-[#14372B] border-emerald-400/80 text-white'
                          : unlocked
                          ? 'bg-[#0F2920] border-emerald-900/80 text-emerald-100 hover:border-emerald-700'
                          : 'bg-[#0A1C16] border-emerald-950 text-slate-500 opacity-60 cursor-not-allowed'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-bold truncate">
                          {lang === 'fr' ? boss.nameFr : boss.nameEn}
                        </p>
                        <p className="text-xs text-emerald-200/75 mt-0.5 tabular-nums">
                          {lang === 'fr' ? boss.titleFr : boss.titleEn} · HP {boss.maxHp}
                          {defeated ? ` · ${t('arena_defeated_tag')}` : !unlocked ? ` · ${t('arena_locked_tag')}` : ''}
                        </p>
                      </div>
                      <span
                        className="text-xs font-extrabold tabular-nums shrink-0"
                        style={{ color: unlocked ? boss.accentColor : undefined }}
                      >
                        F{boss.floor}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Forged Deck Summary from Real Logged Meals */}
            <section className="bg-[#0F2920] border border-emerald-900/80 rounded-2xl p-4 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold text-white">
                    {t('arena_your_chop_deck')}
                  </h2>
                  <p className="text-xs text-emerald-200/80 mt-0.5 leading-snug">
                    {userForgedCount > 0
                      ? t('arena_forged_from_logs', { count: userForgedCount })
                      : t('arena_forged_training_only')}
                  </p>
                </div>
                {onLogMealShortcut && (
                  <button
                    type="button"
                    onClick={onLogMealShortcut}
                    className="min-h-[36px] px-2.5 py-1 text-xs font-semibold text-emerald-300 hover:text-white underline underline-offset-2 shrink-0"
                  >
                    {t('log_food_btn')}
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2">
                {forgedDeck.slice(0, 6).map(card => {
                  const vis = getSuitVisuals(card.suit, lang);
                  return (
                    <div
                      key={card.uid}
                      className="bg-[#0B1F18] border border-emerald-900/70 rounded-xl px-3 py-2 text-xs space-y-0.5"
                    >
                      <p className="font-bold text-white truncate">{card.dishName}</p>
                      <p className="text-[11px] text-emerald-200/75 tabular-nums">
                        {vis.label}
                        {card.fromUserLog ? ` · +25%` : ''}
                      </p>
                    </div>
                  );
                })}
              </div>

              {/* Optional Crit Relic Toggle earned from Estimate Sniper */}
              {progress.critRelics > 0 && (
                <button
                  type="button"
                  data-testid="arena-equip-relic-btn"
                  aria-pressed={equipCritRelic}
                  onClick={() => setEquipCritRelic(prev => !prev)}
                  className={`w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border text-xs font-bold flex items-center justify-between gap-2 transition-colors ${
                    equipCritRelic
                      ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                      : 'bg-[#0B1F18] border-emerald-800/80 text-emerald-100 hover:border-amber-500/60'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <Flame className="w-4 h-4 text-amber-400 shrink-0" />
                    <span>{t('arena_use_crit_relic', { count: progress.critRelics })}</span>
                  </span>
                  <span>{equipCritRelic ? t('arena_equipped') : t('arena_equip')}</span>
                </button>
              )}
            </section>

            {/* Primary Start Battle CTA */}
            <button
              type="button"
              data-testid="arena-start-battle-btn"
              onClick={() => handleStartBattle(selectedFloor)}
              className="w-full min-h-[54px] px-5 py-3.5 rounded-2xl bg-emerald-500 hover:bg-emerald-400 active:scale-[0.98] text-[#062218] font-extrabold text-base flex items-center justify-center gap-2 transition-all"
            >
              <Swords className="w-5 h-5" />
              <span>{t('arena_start_battle')}</span>
            </button>
          </div>
        )}

        {/* ================= ACTIVE BOSS COMBAT TABLE ================= */}
        {mode === 'battle' && battle && (
          <div data-testid="arena-battle-active" className="space-y-4 pb-6">
            {/* Boss Stage */}
            <motion.section
              key={`boss-stage-${bossShakeKey}`}
              animate={
                !prefersReducedMotion && bossShakeKey > 0
                  ? { x: [0, -7, 7, -4, 4, 0] }
                  : { x: 0 }
              }
              transition={{ duration: 0.24 }}
              className="relative bg-[#102C22] border border-emerald-800/80 rounded-2xl p-4 space-y-3"
            >
              {/* Floating Combat Banner & Boss Damage Popups */}
              <div className="min-h-[20px] flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums">
                <span className="font-semibold text-emerald-200/80">
                  {t('arena_turn_label', { turn: battle.turn })} · F{battle.floor}/{ARENA_BOSSES.length}
                </span>
                <div className="flex items-center gap-2">
                  {battle.events
                    .filter(e => e.target === 'banner' || e.target === 'boss')
                    .slice(-2)
                    .map(evt => (
                      <motion.span
                        key={evt.id}
                        initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 6, scale: 0.92 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        transition={{ duration: 0.16 }}
                        data-testid="arena-combat-popup"
                        className={`font-extrabold ${
                          evt.tone === 'crit'
                            ? 'text-amber-300'
                            : evt.tone === 'combo'
                            ? 'text-emerald-300'
                            : evt.tone === 'shield'
                            ? 'text-sky-300'
                            : 'text-red-300'
                        }`}
                      >
                        {evt.text}
                      </motion.span>
                    ))}
                </div>
              </div>

              <div className="flex items-center gap-3.5">
                <BossCrest boss={battle.boss} />
                <div className="flex-1 min-w-0 space-y-2">
                  <div>
                    <h2
                      data-testid="arena-boss-name"
                      className="text-base font-extrabold text-white truncate"
                    >
                      {lang === 'fr' ? battle.boss.nameFr : battle.boss.nameEn}
                    </h2>
                    <div className="flex items-center justify-between text-xs text-emerald-100/90 tabular-nums mt-0.5">
                      <span data-testid="arena-boss-hp">
                        HP: {battle.bossHp}/{battle.boss.maxHp}
                      </span>
                      {battle.bossShield > 0 && (
                        <span className="text-sky-300 font-bold">
                          {t('arena_shield_short')} {battle.bossShield}
                        </span>
                      )}
                    </div>
                  </div>

                  <div
                    className="h-2.5 w-full bg-[#071611] rounded-full overflow-hidden"
                    role="progressbar"
                    aria-valuenow={battle.bossHp}
                    aria-valuemin={0}
                    aria-valuemax={battle.boss.maxHp}
                  >
                    <div
                      className="h-full bg-red-500 transition-transform duration-200 origin-left"
                      style={{ transform: `scaleX(${bossHpPct / 100})` }}
                    />
                  </div>
                </div>
              </div>

              {/* Boss Telegraphed Intent */}
              {bossIntent && battle.status === 'PLAYING' && (
                <div
                  data-testid="arena-boss-intent"
                  className="pt-2 border-t border-emerald-900/80 flex items-center justify-between gap-2 text-xs"
                >
                  <span className="text-emerald-200/80 font-medium">
                    {t('arena_boss_next_move')}
                  </span>
                  <span className="font-bold text-amber-300 tabular-nums">
                    {lang === 'fr' ? bossIntent.labelFr : bossIntent.labelEn} ·{' '}
                    {bossIntent.type === 'guard'
                      ? `+${bossIntent.value} ${t('arena_shield_short')}`
                      : `${bossIntent.value} ${t('arena_dmg_short')}`}
                  </span>
                </div>
              )}
            </motion.section>

            {/* Player Status Strip */}
            <motion.section
              key={`player-strip-${playerShakeKey}`}
              animate={
                !prefersReducedMotion && playerShakeKey > 0
                  ? { x: [0, -6, 6, -3, 0] }
                  : { x: 0 }
              }
              transition={{ duration: 0.22 }}
              className="bg-[#0F2920] border border-emerald-900/80 rounded-2xl p-3.5 space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2 text-xs tabular-nums">
                <span data-testid="arena-player-hp" className="font-bold text-white">
                  {t('arena_you')} · HP {battle.playerHp}/{battle.playerMaxHp}
                </span>
                <div className="flex items-center gap-3">
                  <span data-testid="arena-player-shield" className="font-bold text-sky-300">
                    {t('arena_shield_short')}: {battle.playerShield}
                  </span>
                  <span data-testid="arena-player-energy" className="font-extrabold text-amber-300">
                    {t('arena_energy_short')}: {battle.energy}/{battle.maxEnergy}
                  </span>
                </div>
              </div>

              <div className="h-2 w-full bg-[#071611] rounded-full overflow-hidden">
                <div
                  className="h-full bg-emerald-400 transition-transform duration-200 origin-left"
                  style={{ transform: `scaleX(${playerHpPct / 100})` }}
                />
              </div>

              {/* Active Buffs / Combo Chain Counter + 1-Line Combat Log */}
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-emerald-200/90">
                <span data-testid="arena-combat-log" className="truncate">
                  {lang === 'fr' ? battle.lastLogFr : battle.lastLogEn}
                </span>
                <div className="flex items-center gap-2 shrink-0 tabular-nums font-bold">
                  {battle.spiceChargeActive && (
                    <span className="text-emerald-300">{t('arena_herb_boost_ready')}</span>
                  )}
                  {battle.critRelicActive && (
                    <span className="text-amber-300">{t('arena_crit_ready')}</span>
                  )}
                  <span className="text-emerald-200/75">
                    {t('arena_overdrive_meter', { n: Math.min(3, battle.cardsPlayedThisTurn) })}
                  </span>
                </div>
              </div>
            </motion.section>

            {/* Player Hand (Meal Cards) */}
            {battle.status === 'PLAYING' && (
              <section className="space-y-3">
                <div className="flex items-center justify-between text-xs text-emerald-200/80 tabular-nums">
                  <span>{t('arena_your_hand')}</span>
                  <span>
                    {t('arena_deck_counts', { draw: battle.deck.length, discard: battle.discard.length })}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  {battle.hand.map(card => {
                    const playable = !isBossActing && battle.energy >= card.cost;
                    const vis = getSuitVisuals(card.suit, lang);
                    const SuitIcon = vis.Icon;
                    const comboHint =
                      (card.suit === 'strike' && battle.lastSuitPlayed === 'surge')
                        ? 'SPICE CHAIN +40%'
                        : (card.suit === 'armor' && battle.lastSuitPlayed === 'restore')
                        ? 'HERITAGE GUARD +6'
                        : null;

                    return (
                      <motion.button
                        key={card.uid}
                        type="button"
                        disabled={!playable}
                        data-testid={`arena-card-${card.suit}`}
                        whileTap={playable && !prefersReducedMotion ? { scale: 0.96 } : undefined}
                        transition={{ duration: 0.12 }}
                        onClick={() => handlePlayCard(card)}
                        className={`min-h-[126px] p-3 rounded-2xl border text-left flex flex-col justify-between gap-2 transition-all ${
                          playable
                            ? `bg-[#FAFDFB] text-slate-900 ${vis.border} hover:-translate-y-0.5 cursor-pointer`
                            : 'bg-[#122B22] text-slate-400 border-emerald-950 opacity-55 cursor-not-allowed'
                        }`}
                      >
                        <div className="space-y-1">
                          <div className="flex items-center justify-between gap-1.5">
                            <span className={`inline-flex items-center gap-1 text-[11px] font-bold ${playable ? vis.accentText : 'text-slate-400'}`}>
                              <SuitIcon className="w-3.5 h-3.5 shrink-0" />
                              <span>{vis.label}</span>
                            </span>
                            <span className="text-xs font-extrabold tabular-nums">
                              {card.cost}⚡
                            </span>
                          </div>
                          <p className="text-xs font-extrabold leading-snug line-clamp-2">
                            {card.dishName}
                          </p>
                        </div>

                        <div className="space-y-1">
                          {comboHint && playable && (
                            <p className="text-[10px] font-extrabold text-amber-700">
                              {comboHint}
                            </p>
                          )}
                          <p className="text-[11px] font-bold tabular-nums leading-tight">
                            {card.suit === 'strike' && `${card.damage} ${t('arena_dmg_short')}`}
                            {card.suit === 'surge' && `${card.damage} ${t('arena_dmg_short')} · +1⚡ · +1`}
                            {card.suit === 'armor' && `+${card.shield} ${t('arena_shield_short')} · ${card.damage} ${t('arena_dmg_short')}`}
                            {card.suit === 'restore' && `+${card.heal} HP · +${card.shield} ${t('arena_shield_short')} · ×1.5`}
                          </p>
                          <p className={`text-[10px] tabular-nums ${playable ? 'text-slate-500' : 'text-slate-500'}`}>
                            {card.fromUserLog ? t('arena_from_your_log') : t('arena_training_card')}
                          </p>
                        </div>
                      </motion.button>
                    );
                  })}
                </div>

                {/* End Turn / Retreat Controls */}
                <div className="flex items-center gap-2.5 pt-1">
                  <button
                    type="button"
                    data-testid="arena-end-turn-btn"
                    disabled={isBossActing}
                    onClick={handleEndTurn}
                    className="flex-1 min-h-[48px] px-4 py-3 rounded-2xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 font-extrabold text-sm flex items-center justify-center gap-2 transition-colors"
                  >
                    <span>{isBossActing ? t('arena_boss_acting') : t('arena_end_turn')}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setBattle(null)}
                    className="min-h-[48px] px-4 py-3 rounded-2xl bg-[#102C22] border border-emerald-800/80 text-emerald-100 hover:text-white text-xs font-bold transition-colors"
                  >
                    {t('arena_retreat')}
                  </button>
                </div>
              </section>
            )}

            {/* Victory / Defeat Result Card */}
            {(battle.status === 'VICTORY' || battle.status === 'DEFEAT') && (
              <motion.section
                data-testid={battle.status === 'VICTORY' ? 'arena-victory-card' : 'arena-defeat-card'}
                initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2 }}
                className="bg-[#123126] border border-emerald-700/80 rounded-2xl p-5 text-center space-y-4"
              >
                <div className="w-12 h-12 mx-auto rounded-2xl bg-emerald-950 flex items-center justify-center">
                  {battle.status === 'VICTORY' ? (
                    <Trophy className="w-6 h-6 text-amber-400" />
                  ) : (
                    <RotateCcw className="w-6 h-6 text-red-400" />
                  )}
                </div>

                <div className="space-y-1">
                  <h3 className="text-xl font-extrabold text-white">
                    {battle.status === 'VICTORY' ? t('arena_victory_title') : t('arena_defeat_title')}
                  </h3>
                  <p className="text-xs text-emerald-100/85">
                    {lang === 'fr' ? battle.lastLogFr : battle.lastLogEn}
                  </p>
                </div>

                <div className="flex items-center justify-center gap-4 text-xs text-emerald-200 tabular-nums">
                  <span>{t('arena_stat_turns', { n: battle.turn })}</span>
                  <span aria-hidden="true">·</span>
                  <span>{t('arena_stat_damage', { n: battle.totalDamageDealt })}</span>
                  <span aria-hidden="true">·</span>
                  <span>{t('arena_stat_combos', { n: battle.combosTriggered })}</span>
                </div>

                <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
                  {battle.status === 'VICTORY' && battle.floor < ARENA_BOSSES.length && (
                    <button
                      type="button"
                      data-testid="arena-next-floor-btn"
                      onClick={() => {
                        const nextFloor = Math.min(ARENA_BOSSES.length, battle.floor + 1);
                        setSelectedFloor(nextFloor);
                        handleStartBattle(nextFloor);
                      }}
                      className="flex-1 min-h-[48px] px-4 py-3 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-[#062218] font-extrabold text-sm flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <span>{t('arena_next_floor')}</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  )}
                  <button
                    type="button"
                    data-testid="arena-play-again-btn"
                    onClick={() => handleStartBattle(battle.floor)}
                    className="flex-1 min-h-[48px] px-4 py-3 rounded-2xl bg-white text-slate-900 hover:bg-emerald-50 font-extrabold text-sm transition-colors"
                  >
                    {t('arena_play_again')}
                  </button>
                </div>
              </motion.section>
            )}
          </div>
        )}

        {/* ================= MODE 2: ESTIMATE SNIPER ================= */}
        {mode === 'sniper' && (
          <div data-testid="arena-sniper-view" className="space-y-5 pb-8">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-emerald-200/90 tabular-nums">
              <span>{t('arena_sniper_score', { score: sniperSessionScore })}</span>
              <span aria-hidden="true">·</span>
              <span>{t('arena_sniper_streak', { streak: sniperStreak })}</span>
              <span aria-hidden="true">·</span>
              <span>{t('arena_sniper_best', { best: progress.sniperHighScore })}</span>
            </div>

            {!sniperRound ? (
              <section className="bg-[#0F2920] border border-emerald-900/80 rounded-2xl p-5 space-y-4">
                <div className="space-y-1.5">
                  <h2 className="text-lg font-extrabold text-white">
                    {t('arena_sniper_intro_title')}
                  </h2>
                  <p className="text-xs text-emerald-100/85 leading-relaxed">
                    {t('arena_sniper_intro_desc')}
                  </p>
                </div>
                <p className="text-xs text-amber-300 font-semibold">
                  {t('arena_sniper_relic_hint')}
                </p>
                <button
                  type="button"
                  data-testid="sniper-start-btn"
                  onClick={() => startNextSniperRound()}
                  className="w-full min-h-[52px] px-5 py-3.5 rounded-2xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-base flex items-center justify-center gap-2 transition-colors"
                >
                  <Crosshair className="w-5 h-5" />
                  <span>{t('arena_sniper_start')}</span>
                </button>
              </section>
            ) : (
              <section className="bg-[#0F2920] border border-emerald-900/80 rounded-2xl p-5 space-y-5">
                {/* Countdown Bar */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-bold tabular-nums">
                    <span className="text-emerald-200/80">{t('arena_sniper_timer_label')}</span>
                    <span className={sniperTimeLeft <= 1.5 && !sniperResult ? 'text-red-400' : 'text-amber-300'}>
                      {sniperTimeLeft.toFixed(1)}s
                    </span>
                  </div>
                  <div className="h-2 w-full bg-[#071611] rounded-full overflow-hidden">
                    <div
                      className={`h-full origin-left transition-transform duration-100 ${
                        sniperTimeLeft <= 1.5 && !sniperResult ? 'bg-red-500' : 'bg-amber-400'
                      }`}
                      style={{ transform: `scaleX(${sniperTimeLeft / SNIPER_SECONDS})` }}
                    />
                  </div>
                </div>

                {/* Dish Target */}
                <div className="space-y-1 text-center">
                  <h2
                    data-testid="sniper-dish-name"
                    className="text-xl font-extrabold text-white text-balance"
                  >
                    {sniperRound.dish.name}
                  </h2>
                  <p className="text-xs text-emerald-200/85">
                    {t('arena_sniper_serving_basis', { serving: sniperRound.servingBasis })}
                  </p>
                </div>

                {/* Live Guess Display & Controls */}
                <div className="space-y-4">
                  <div className="text-center">
                    <p
                      data-testid="sniper-guess-value"
                      className="text-4xl font-extrabold text-amber-300 tabular-nums"
                    >
                      ~{sniperGuess} <span className="text-base font-bold text-emerald-200">kcal</span>
                    </p>
                  </div>

                  {!sniperResult && (
                    <>
                      <input
                        type="range"
                        data-testid="sniper-slider"
                        min={sniperRound.minGuess}
                        max={sniperRound.maxGuess}
                        step={10}
                        value={sniperGuess}
                        onChange={e => setSniperGuess(Number(e.target.value))}
                        aria-label={t('arena_sniper_slider_aria')}
                        className="w-full h-3 accent-amber-400 cursor-pointer"
                      />

                      <div className="grid grid-cols-2 gap-2.5">
                        <button
                          type="button"
                          onClick={() => setSniperGuess(g => Math.max(sniperRound.minGuess, g - 50))}
                          className="min-h-[44px] rounded-xl bg-[#0B1F18] border border-emerald-800/80 text-emerald-100 font-bold text-sm tabular-nums hover:border-emerald-600"
                        >
                          -50 kcal
                        </button>
                        <button
                          type="button"
                          onClick={() => setSniperGuess(g => Math.min(sniperRound.maxGuess, g + 50))}
                          className="min-h-[44px] rounded-xl bg-[#0B1F18] border border-emerald-800/80 text-emerald-100 font-bold text-sm tabular-nums hover:border-emerald-600"
                        >
                          +50 kcal
                        </button>
                      </div>

                      <button
                        type="button"
                        data-testid="sniper-lock-btn"
                        onClick={() => lockSniperShot(sniperGuess, sniperRound)}
                        className="w-full min-h-[52px] px-5 py-3.5 rounded-2xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-base flex items-center justify-center gap-2 transition-colors"
                      >
                        <Crosshair className="w-5 h-5" />
                        <span>{t('arena_sniper_lock')}</span>
                      </button>
                    </>
                  )}
                </div>

                {/* Result Reveal */}
                {sniperResult && (
                  <motion.div
                    data-testid="sniper-result-card"
                    initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.16 }}
                    className="pt-4 border-t border-emerald-800/80 space-y-3 text-center"
                  >
                    <p
                      data-testid="sniper-tier-label"
                      className={`text-lg font-extrabold ${
                        sniperResult.tier === 'bullseye'
                          ? 'text-amber-300'
                          : sniperResult.tier === 'hit'
                          ? 'text-emerald-300'
                          : 'text-slate-300'
                      }`}
                    >
                      {sniperResult.tier === 'bullseye'
                        ? t('arena_sniper_bullseye')
                        : sniperResult.tier === 'hit'
                        ? t('arena_sniper_hit')
                        : t('arena_sniper_miss')}
                    </p>

                    <p className="text-sm text-white font-semibold tabular-nums">
                      {t('arena_sniper_catalogue_reveal', {
                        kcal: sniperResult.actualCalories,
                        pts: sniperResult.points
                      })}
                    </p>

                    {sniperResult.earnedCritRelic && (
                      <p className="text-xs font-bold text-amber-300">
                        {t('arena_sniper_relic_earned')}
                      </p>
                    )}

                    <p className="text-[11px] text-emerald-200/75 leading-snug">
                      {t('nutrition_variability_note')}
                    </p>

                    <button
                      type="button"
                      data-testid="sniper-next-btn"
                      onClick={() => startNextSniperRound(sniperRound.dish.id)}
                      className="w-full min-h-[48px] px-4 py-3 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-[#062218] font-extrabold text-sm flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <span>{t('arena_sniper_next')}</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </motion.div>
                )}
              </section>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export default MboaArenaView;
