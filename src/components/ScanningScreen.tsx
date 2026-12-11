import React from 'react';
import { motion } from 'motion/react';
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
    <div className="absolute inset-0 bg-gray-900 z-50 flex flex-col justify-center items-center px-6">
      {image && (
        <div className="absolute inset-0 opacity-40">
          <img src={image.image} alt="Scan target" className="w-full h-full object-cover blur-sm" />
        </div>
      )}

      <div className="relative z-10 w-64 h-64 rounded-3xl overflow-hidden shadow-2xl shadow-emerald-500/20">
        {image ? (
          <img src={image.image} alt="Scan target" className="w-full h-full object-cover" />
        ) : (
          <div className="w-full h-full bg-gray-800"></div>
        )}

        {/* Scanning Line Animation (compositor-only, respects reduced motion) */}
        {!prefersReducedMotion && (
          <motion.div
            initial={{ y: -24 }}
            animate={{ y: 272 }}
            transition={{ duration: 1.5, repeat: Infinity, ease: 'linear' }}
            className="absolute top-0 left-0 right-0 h-1 bg-emerald-400 shadow-[0_0_15px_rgba(52,211,153,0.8)] will-change-transform"
          />
        )}
      </div>

      <div className="relative z-10 mt-8 text-center max-w-xs space-y-2">
        <h2 className="text-white text-lg font-bold">{t('scan_analyzing_photo')}</h2>
        <p className="text-emerald-200/90 text-xs leading-relaxed">
          {retryStatus
            ? t('scan_retrying_network', {
                attempt: retryStatus.attempt,
                total: retryStatus.maxAttempts
              })
            : isCompactNetwork
              ? t('scan_compact_upload_sub')
              : t('scan_analyzing_photo_sub')}
        </p>

        {!prefersReducedMotion && (
          <div className="flex space-x-1 justify-center items-center pt-1">
            <motion.div
              animate={{ opacity: [0.3, 1, 0.3] }}
              transition={{ repeat: Infinity, duration: 1, delay: 0 }}
              className="w-2 h-2 bg-emerald-400 rounded-full"
            />
            <motion.div
              animate={{ opacity: [0.3, 1, 0.3] }}
              transition={{ repeat: Infinity, duration: 1, delay: 0.2 }}
              className="w-2 h-2 bg-emerald-400 rounded-full"
            />
            <motion.div
              animate={{ opacity: [0.3, 1, 0.3] }}
              transition={{ repeat: Infinity, duration: 1, delay: 0.4 }}
              className="w-2 h-2 bg-emerald-400 rounded-full"
            />
          </div>
        )}

        {onCancelAndSaveForLater && (
          <div className="pt-4">
            <button
              type="button"
              data-testid="scanning-save-later-btn"
              onClick={onCancelAndSaveForLater}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-white text-xs font-semibold transition-colors"
            >
              {t('scan_save_for_later_btn')}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
