import React from 'react';
import { ProcessedImageResult } from '../features/vision/presentation/acquisition/CameraEngine';
import { useI18n } from '../lib/i18n';
import { usePrefersReducedMotion } from '../lib/usePrefersReducedMotion';

interface Props {
  image: ProcessedImageResult | null;
  retryStatus?: { attempt: number; maxAttempts: number } | null;
  isCompactNetwork?: boolean;
  onCancelAndSaveForLater?: () => void;
}

export function ScanningScreen({
  image,
  retryStatus,
  isCompactNetwork = false,
  onCancelAndSaveForLater
}: Props) {
  const { t } = useI18n();
  const prefersReducedMotion = usePrefersReducedMotion();

  return (
    <div
      data-testid="scanning-screen"
      className="absolute inset-0 bg-slate-950 z-50 flex flex-col justify-center items-center px-6"
    >
      {image && (
        <div className="absolute inset-0 opacity-25">
          <img src={image.image} alt="Scan target" className="w-full h-full object-cover blur-md" />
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
            <img src={image.image} alt="Scan target" className="w-full h-full object-cover opacity-90" />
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
        <h2 data-testid="scanning-step-title" className="text-white text-lg font-bold tracking-tight">
          {t('scan_step_identifying')}
        </h2>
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

        {onCancelAndSaveForLater && (
          <div className="pt-4">
            <button
              type="button"
              data-testid="scanning-save-later-btn"
              onClick={onCancelAndSaveForLater}
              className="min-h-[48px] px-4 py-2.5 rounded-2xl bg-white/12 hover:bg-white/20 border border-white/20 text-white text-xs font-semibold transition-colors duration-150"
            >
              {t('scan_save_for_later_btn')}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
