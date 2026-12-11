import React, { useState, useEffect } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  ArrowRight,
  Globe,
  LogIn,
  UserCheck,
  X
} from 'lucide-react';
import { useI18n } from '../lib/i18n';
import { useAuth } from '../context/AuthContext';
import { safeStorageSetItem } from '../lib/safeStorage';

export const WELCOME_HERO_WEBP = '/assets/welcome-hero-ndole.webp';
export const WELCOME_HERO_JPG = '/assets/welcome-hero-ndole.jpg';
export const WELCOME_HERO_ORIGINAL_PNG =
  '/assets/aistudio/exec-bb4b4ff8-9c32-4684-80ac-8911e9a65a97_ee5d9895.png';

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

export interface WelcomeScreenProps {
  onProceedToOnboarding: () => void;
  onDismissToDashboard: () => void;
  isReplay?: boolean;
}

export default function WelcomeScreen({
  onProceedToOnboarding,
  onDismissToDashboard,
  isReplay = false
}: WelcomeScreenProps) {
  const { t, lang, setLanguage } = useI18n();
  const auth = useAuth();
  const prefersReducedMotion = usePrefersReducedMotion();

  const [step, setStep] = useState<'INTRO' | 'AUTH_CHOICE'>('INTRO');
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [heroSrc, setHeroSrc] = useState<string>(WELCOME_HERO_JPG);
  const [imageLoaded, setImageLoaded] = useState<boolean>(false);

  const markWelcomeSeen = () => {
    safeStorageSetItem('mboafit_welcome_seen', 'true');
  };

  const handleStartClick = () => {
    markWelcomeSeen();
    setStep('AUTH_CHOICE');
  };

  const handleContinueAsGuest = () => {
    markWelcomeSeen();
    onProceedToOnboarding();
  };

  const handleGoogleSignIn = async () => {
    markWelcomeSeen();
    if (!auth?.signInWithGoogle) {
      onProceedToOnboarding();
      return;
    }
    setIsSigningIn(true);
    try {
      await auth.signInWithGoogle();
      onProceedToOnboarding();
    } catch {
      // Handled by AuthContext
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleQuickDismiss = () => {
    markWelcomeSeen();
    onDismissToDashboard();
  };

  // Keyboard support: Escape returns from AUTH_CHOICE to INTRO, or dismisses replay
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (step === 'AUTH_CHOICE') {
          setStep('INTRO');
        } else if (isReplay) {
          markWelcomeSeen();
          onDismissToDashboard();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [step, isReplay, onDismissToDashboard]);

  // Layered opening motion curves (static immediately when prefers-reduced-motion is active)
  const settleEase: [number, number, number, number] = [0.16, 1, 0.3, 1];

  const heroImageMotion = prefersReducedMotion
    ? { initial: false as const, animate: { scale: 1, y: 0, opacity: 1 } }
    : {
        initial: { scale: 1.07, y: 8, opacity: 0.88 },
        animate: { scale: 1, y: 0, opacity: 1 },
        transition: { duration: 1.15, ease: settleEase }
      };

  const overlayMotion = prefersReducedMotion
    ? { initial: false as const, animate: { opacity: 1 } }
    : {
        initial: { opacity: 0.65 },
        animate: { opacity: 1 },
        transition: { duration: 0.65, ease: settleEase }
      };

  const topBarMotion = prefersReducedMotion
    ? { initial: false as const, animate: { opacity: 1, y: 0 } }
    : {
        initial: { opacity: 0, y: -6 },
        animate: { opacity: 1, y: 0 },
        transition: { duration: 0.45, delay: 0.04, ease: settleEase }
      };

  const kickerMotion = prefersReducedMotion
    ? { initial: false as const, animate: { opacity: 1, y: 0 } }
    : {
        initial: { opacity: 0, y: 10 },
        animate: { opacity: 1, y: 0 },
        transition: { duration: 0.5, delay: 0.1, ease: settleEase }
      };

  const headlineMotion = prefersReducedMotion
    ? { initial: false as const, animate: { opacity: 1, y: 0 } }
    : {
        initial: { opacity: 0, y: 12 },
        animate: { opacity: 1, y: 0 },
        transition: { duration: 0.55, delay: 0.17, ease: settleEase }
      };

  const ctaMotion = prefersReducedMotion
    ? { initial: false as const, animate: { opacity: 1, y: 0 } }
    : {
        initial: { opacity: 0, y: 12 },
        animate: { opacity: 1, y: 0 },
        transition: { duration: 0.55, delay: 0.24, ease: settleEase }
      };

  return (
    <div
      data-testid="welcome-screen"
      data-reduced-motion={prefersReducedMotion ? 'true' : 'false'}
      className="relative h-full w-full bg-[#061811] text-[#FAF8F3] flex flex-col justify-between overflow-hidden select-none"
    >
      {/* Layer 1: Full-Bleed Editorial Hero Photograph with Gentle Opening Push-In */}
      <div className="absolute inset-0 z-0 overflow-hidden bg-[#071D15]">
        <motion.div
          {...heroImageMotion}
          data-testid="welcome-hero-motion-layer"
          className="w-full h-full will-change-transform"
        >
          <picture>
            {heroSrc === WELCOME_HERO_JPG && (
              <source srcSet={WELCOME_HERO_WEBP} type="image/webp" />
            )}
            <img
              data-testid="welcome-hero-image"
              data-original-asset={WELCOME_HERO_ORIGINAL_PNG}
              src={heroSrc}
              alt={
                lang === 'fr'
                  ? 'Bol traditionnel camerounais de Ndolé aux crevettes grillées et plantains dorés'
                  : 'Traditional Cameroonian bowl of Ndolé with grilled shrimp and caramelized ripe plantains'
              }
              referrerPolicy="no-referrer"
              loading="eager"
              decoding="async"
              onLoad={() => setImageLoaded(true)}
              onError={() => {
                if (heroSrc !== WELCOME_HERO_ORIGINAL_PNG) {
                  setHeroSrc(WELCOME_HERO_ORIGINAL_PNG);
                }
              }}
              className="w-full h-full object-cover object-[50%_34%] sm:object-[50%_36%]"
            />
          </picture>
        </motion.div>

        {/* Layer 2: Measured Editorial Contrast Scrims (Deep Forest-Green & Warm Undertone) */}
        <motion.div
          {...overlayMotion}
          aria-hidden="true"
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'linear-gradient(180deg, rgba(4,18,12,0.72) 0%, rgba(4,18,12,0.18) 26%, rgba(5,22,15,0.42) 50%, rgba(5,21,15,0.92) 72%, rgba(4,16,11,0.98) 100%)'
          }}
        />
      </div>

      {/* Top Bar: Clean Wordmark, Language Switcher & Skip/Return Action */}
      <motion.header
        {...topBarMotion}
        className="relative z-20 flex items-center justify-between gap-3 px-5 pt-5 sm:pt-7 shrink-0"
      >
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-[#FAF8F3]/12 backdrop-blur-md border border-[#FAF8F3]/20 text-[#FAF8F3] flex items-center justify-center font-bold text-sm tracking-tight">
            M
          </div>
          <span className="text-lg font-bold tracking-tight text-[#FAF8F3] whitespace-nowrap">
            MboaFit
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            data-testid="welcome-lang-toggle"
            onClick={() => setLanguage(lang === 'en' ? 'fr' : 'en')}
            className="min-h-[44px] px-3 py-1.5 rounded-xl bg-[#071F16]/70 hover:bg-[#0A291E]/85 backdrop-blur-md border border-[#FAF8F3]/20 text-xs font-semibold text-[#FAF8F3] transition-colors inline-flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FAF8F3] whitespace-nowrap shrink-0"
          >
            <Globe className="w-3.5 h-3.5 text-[#A7F3D0]" />
            <span>{lang === 'en' ? 'FR' : 'EN'}</span>
          </button>

          <button
            type="button"
            data-testid="welcome-skip-to-app-btn"
            onClick={handleQuickDismiss}
            aria-label={isReplay ? t('welcome_back_to_app') : t('welcome_skip_to_app')}
            className="min-h-[44px] px-3.5 py-1.5 rounded-xl bg-[#071F16]/70 hover:bg-[#0A291E]/85 backdrop-blur-md border border-[#FAF8F3]/20 text-xs font-semibold text-[#E2ECE5] hover:text-white transition-colors inline-flex items-center gap-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FAF8F3] whitespace-nowrap shrink-0"
          >
            <span>{isReplay ? t('welcome_back_to_app') : t('btn_skip')}</span>
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </motion.header>

      {/* Bottom Editorial Foreground Sheet: Staggered Typography & Interactive Controls */}
      <main
        data-image-ready={imageLoaded ? 'true' : 'pending'}
        className="relative z-20 mt-auto px-6 pb-7 pt-10 space-y-5"
      >
        <div className="space-y-2.5">
          {/* Unboxed Editorial Kicker */}
          <motion.p
            {...kickerMotion}
            className="text-xs font-semibold tracking-wide text-[#D9C398]"
          >
            {t('welcome_badge')}
          </motion.p>

          {/* Editorial Headline */}
          <motion.h1
            {...headlineMotion}
            className="text-[26px] sm:text-[28px] font-bold tracking-tight text-[#FAF8F3] leading-[1.15]"
            style={{ textWrap: 'balance' } as React.CSSProperties}
          >
            {t('welcome_title')}
          </motion.h1>

          {/* Concise Bilingual Description */}
          <motion.p
            {...headlineMotion}
            className="text-sm text-[#D5E2DA] leading-relaxed"
          >
            {t('welcome_subtitle')}
          </motion.p>
        </div>

        {step === 'INTRO' ? (
          <motion.div {...ctaMotion} className="space-y-3.5 pt-1">
            {/* Quiet Unboxed Editorial Capabilities Line (Zero-Pill Discipline) */}
            <p className="text-xs text-[#A3B8AC] leading-normal">
              {lang === 'fr'
                ? 'Suivi photo & manuel · Portions confirmées · Stockage local ou synchronisation cloud'
                : 'Photo & manual logging · User-confirmed portions · Private local or cloud sync'}
            </p>

            {/* Primary Start CTA */}
            <button
              type="button"
              data-testid="welcome-start-btn"
              onClick={handleStartClick}
              className="w-full min-h-[52px] py-3.5 px-6 rounded-2xl bg-[#FAF8F3] hover:bg-[#EFECE4] active:scale-[0.99] text-[#052E1C] font-bold text-base transition-all duration-150 flex items-center justify-center gap-2 shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981] focus-visible:ring-offset-2 focus-visible:ring-offset-[#061811]"
            >
              <span>{t('welcome_start_btn')}</span>
              <ArrowRight className="w-5 h-5 text-[#059669]" />
            </button>

            {isReplay && (
              <button
                type="button"
                data-testid="welcome-return-btn"
                onClick={handleQuickDismiss}
                className="w-full min-h-[44px] py-2 text-xs font-semibold text-[#D5E2DA] hover:text-white transition-colors text-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FAF8F3] rounded-xl"
              >
                {t('welcome_back_to_app')}
              </button>
            )}
          </motion.div>
        ) : (
          /* Step 2: Sign in with Google or Continue as Guest -> Optional Profile Setup */
          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2, ease: settleEase }}
            data-testid="welcome-auth-choice-panel"
            className="bg-[#FAF8F3] text-slate-900 rounded-3xl p-4 sm:p-5 border border-[#E5E0D5] shadow-xl space-y-2.5 max-h-[68vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-bold text-[#064E3B]">
                {t('welcome_choose_how_to_begin')}
              </p>
              <button
                type="button"
                onClick={() => setStep('INTRO')}
                aria-label={t('btn_back')}
                className="text-xs font-semibold text-slate-500 hover:text-slate-800 px-2 py-1 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#064E3B]"
              >
                {t('btn_back')}
              </button>
            </div>

            <div
              data-testid="welcome-auth-choice-explanation"
              className="rounded-2xl bg-[#F2EDE2]/90 border border-[#E2DDD0] p-3 space-y-1.5 text-[11.5px] sm:text-xs text-slate-700 leading-snug"
            >
              <p data-testid="welcome-explain-signin">{t('welcome_auth_explain_signin')}</p>
              <p data-testid="welcome-explain-guest">{t('welcome_auth_explain_guest')}</p>
              <p data-testid="welcome-explain-profile">{t('welcome_auth_explain_profile')}</p>
            </div>

            <button
              type="button"
              data-testid="welcome-google-signin-btn"
              disabled={isSigningIn}
              onClick={handleGoogleSignIn}
              className="w-full min-h-[48px] py-3 px-4 rounded-xl bg-white hover:bg-slate-50 text-slate-900 font-semibold text-sm border border-slate-200/90 transition-colors flex items-center justify-center gap-2 shadow-2xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#064E3B]"
            >
              <LogIn className="w-4 h-4 text-[#059669]" />
              <span>{t('sign_in_google')}</span>
            </button>

            <button
              type="button"
              data-testid="welcome-continue-guest-btn"
              onClick={handleContinueAsGuest}
              className="w-full min-h-[48px] py-3 px-4 rounded-xl bg-[#064E3B] hover:bg-[#053D2E] text-[#FAF8F3] font-bold text-sm transition-colors flex items-center justify-center gap-2 shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#059669]"
            >
              <UserCheck className="w-4 h-4 text-[#6EE7B7]" />
              <span>{t('welcome_continue_guest')}</span>
              <ArrowRight className="w-4 h-4" />
            </button>

            <button
              type="button"
              data-testid="welcome-direct-home-btn"
              onClick={handleQuickDismiss}
              className="w-full min-h-[44px] py-2 text-xs font-semibold text-slate-600 hover:text-slate-900 transition-colors text-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#064E3B] rounded-xl"
            >
              {isReplay ? t('welcome_back_to_app') : t('welcome_skip_to_app')}
            </button>
          </motion.div>
        )}
      </main>
    </div>
  );
}
