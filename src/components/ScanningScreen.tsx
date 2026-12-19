import React, { useEffect, useState } from 'react';
import { ProcessedImageResult } from '../features/vision/presentation/acquisition/CameraEngine';
import { useI18n } from '../lib/i18n';
import { usePrefersReducedMotion } from '../lib/usePrefersReducedMotion';

interface Props {
  image: ProcessedImageResult | null;
  retryStatus?: { attempt: number; maxAttempts: number } | null;
  isCompactNetwork?: boolean;
  onCancelAndSaveForLater?: () => void;
  onDiscard?: () => void;
}

export function ScanningScreen({
  image,
  retryStatus,
  isCompactNetwork = false,
  onCancelAndSaveForLater,
  onDiscard
}: Props) {
  const { t, lang } = useI18n();
  const prefersReducedMotion = usePrefersReducedMotion();
  const [elapsedSec, setElapsedSec] = useState(0);

  useEffect(() => {
    setElapsedSec(0);
    const timer = setInterval(() => {
      setElapsedSec(s => s + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [image?.image]);

  return (
    <div
      data-testid="scanning-screen"
      className="absolute inset-0 bg-slate-950 z-50 flex flex-col justify-center items-center px-6"
    >
      {image && (
        <div className="absolute inset-0 opacity-25" aria-hidden="true">
          <img src={image.image} alt="" aria-hidden="true" className="w-full h-full object-cover blur-md" />
        </div>
      )}

      {/* Calm Photo Frame + CSS-Only Skeleton Shimmer */}
      <div className="relative z-10 w-64 space-y-4">
        <div
          data-testid="scanning-shimmer-frame"
          className={`relative w-64 h-64 rounded-3xl overflow-hidden bg-slate-900 border border-white/15 shadow-xl ${
            prefersReducedMotion ? '' : 'mboa-shimmer'
          }`}
        >
          {image ? (
            <img src={image.image} alt={t('scanning_meal_photo_alt')} className="w-full h-full object-cover opacity-90" />
          ) : (
            <div className="w-full h-full bg-slate-800" />
          )}
        </div>

        {/* Calm Skeleton Result Rows (CSS-only shimmer) */}
        <div
          data-testid="scanning-skeleton-card"
          aria-hidden="true"
          className="rounded-2xl bg-white/10 border border-white/10 p-3.5 space-y-2.5 backdrop-blur-xs"
        >
          <div className={`relative h-3.5 w-3/4 rounded-md bg-white/20 overflow-hidden ${prefersReducedMotion ? '' : 'mboa-shimmer'}`} />
          <div className={`relative h-2.5 w-1/2 rounded-md bg-white/15 overflow-hidden ${prefersReducedMotion ? '' : 'mboa-shimmer'}`} />
        </div>
      </div>

      <div className="relative z-10 mt-6 text-center max-w-xs space-y-2">
        <div role="status" aria-live="polite" className="space-y-2">
          <h1 data-testid="scanning-step-title" className="text-white text-lg font-bold tracking-tight">
            {t('scan_step_identifying')}
          </h1>
          <p className="text-emerald-100/90 text-xs leading-relaxed">
            {retryStatus
              ? t('scan_retrying_network', {
                  attempt: retryStatus.attempt,
                  total: retryStatus.maxAttempts
                })
              : isCompactNetwork
                ? t('scan_compact_upload_sub')
                : t('scan_analyzing_photo_sub')}
          </p>
        </div>
        {elapsedSec >= 3 && (
          <p aria-live="off" className="text-[11px] text-emerald-300/80 tabular-nums">
            {lang === 'fr' ? `Analyse en cours… ${elapsedSec} s` : `Analyzing… ${elapsedSec}s`}
          </p>
        )}

        {(onCancelAndSaveForLater || onDiscard) && (
          <div className="pt-4 flex flex-wrap items-center justify-center gap-2">
            {onCancelAndSaveForLater && (
              <button
                type="button"
                data-testid="scanning-save-later-btn"
                onClick={onCancelAndSaveForLater}
                className="min-h-[48px] px-4 py-2.5 rounded-2xl bg-white/12 hover:bg-white/20 border border-white/20 text-white text-xs font-semibold transition-colors duration-150"
              >
                {t('scan_save_for_later_btn')}
              </button>
            )}
            {onDiscard && (
              <button
                type="button"
                data-testid="scanning-cancel-btn"
                onClick={onDiscard}
                className="min-h-[48px] px-4 py-2.5 rounded-2xl bg-black/40 hover:bg-black/60 border border-white/15 text-gray-300 text-xs font-semibold transition-colors duration-150"
              >
                {t('btn_cancel')}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
