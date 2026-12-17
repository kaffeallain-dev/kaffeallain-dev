import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  X,
  Zap,
  Image as ImageIcon,
  RefreshCcw,
  WifiOff,
  ScanBarcode,
  Camera as CameraIcon,
  Compass,
  Clock,
  Focus,
  Check,
  Search,
  Loader2,
  AlertCircle,
  Trash2
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { useCameraEngine } from '../features/vision/presentation/acquisition/useCameraEngine';
import { ProcessedImageResult } from '../features/vision/presentation/acquisition/CameraEngine';
import {
  usePhoneSensors,
  triggerHaptic,
  isMotionAutoCaptureReady
} from '../features/vision/presentation/acquisition/usePhoneSensors';
import {
  lookupBarcodeProduct,
  BarcodeLookupMatch,
  BarcodeLookupResult
} from '../features/vision/data/barcodeLookup';
import {
  EnqueuePendingScanFailureReason,
  EnqueuePendingScanResult,
  MAX_PENDING_SCANS,
  PendingScanItem
} from '../features/vision/data/pendingScanQueue';
import { useNetworkProfile } from '../lib/networkProfile';
import { useI18n } from '../lib/i18n';
import { usePrefersReducedMotion } from '../lib/usePrefersReducedMotion';

interface Props {
  onCapture: (image: ProcessedImageResult) => void;
  onClose: () => void;
  onManualEntry?: () => void;
  onQueueOfflinePhoto?: (image: ProcessedImageResult) => EnqueuePendingScanResult | boolean | void;
  onReplaceOldestOfflinePhoto?: (
    expectedOldestId: string,
    image: ProcessedImageResult,
    expectedOwnerId?: string
  ) => EnqueuePendingScanResult;
  onManagePendingScans?: () => void;
  onRemovePendingScan?: (id: string) => void;
  activeOwnerId?: string;
  pendingScans?: PendingScanItem[];
  onBarcodeDetected?: (barcodeValue: string) => void;
  onBarcodeProductConfirm?: (product: BarcodeLookupMatch) => void;
  pendingCount?: number;
  /** Optional dependency injection for isolated barcode lookup tests. */
  lookupBarcodeFn?: typeof lookupBarcodeProduct;
}

type CaptureMode = 'photo' | 'barcode';

const AUTO_LOCK_DURATION_MS = 1100;
const AUTO_LOCK_TICK_MS = 100;

export function CameraScreen({
  onCapture,
  onClose,
  onManualEntry,
  onQueueOfflinePhoto,
  onReplaceOldestOfflinePhoto,
  onManagePendingScans,
  activeOwnerId,
  pendingScans = [],
  onBarcodeDetected,
  onBarcodeProductConfirm,
  pendingCount = 0,
  lookupBarcodeFn = lookupBarcodeProduct
}: Props) {
  const {
    videoRef,
    state,
    requestPermissions,
    takePicture,
    toggleCameraType,
    toggleTorch,
    setZoomLevel,
    pickFromGallery
  } = useCameraEngine();
  const { t } = useI18n();
  const network = useNetworkProfile();
  const prefersReducedMotion = usePrefersReducedMotion();

  const [captureMode, setCaptureMode] = useState<CaptureMode>('photo');
  const [queuedFeedback, setQueuedFeedback] = useState<{ deduplicated: boolean } | null>(null);
  const [offlineSaveError, setOfflineSaveError] = useState<{
    reason: EnqueuePendingScanFailureReason;
    existingCount: number;
    maxScans: number;
    image: ProcessedImageResult;
    ownerId?: string;
    expectedOldestId: string | null;
  } | null>(null);
  const [autoCaptureEnabled, setAutoCaptureEnabled] = useState(false);
  const [autoLockProgress, setAutoLockProgress] = useState(0);
  const [shutterFlash, setShutterFlash] = useState(false);
  const [manualBarcodeInput, setManualBarcodeInput] = useState('');
  const [barcodeLoading, setBarcodeLoading] = useState(false);
  const [barcodeLookupResult, setBarcodeLookupResult] = useState<BarcodeLookupResult | null>(null);

  const autoCaptureFiredRef = useRef(false);
  const lastLookedUpBarcodeRef = useRef<string | null>(null);
  const barcodeLookupSeqRef = useRef<number>(0);
  const barcodeAbortRef = useRef<AbortController | null>(null);
  const isMountedRef = useRef<boolean>(true);
  const captureModeRef = useRef<CaptureMode>('photo');
  const captureInFlightRef = useRef<boolean>(false);
  const shutterFlashTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const queuedFeedbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    captureModeRef.current = captureMode;
  }, [captureMode]);

  // Clear transient offline capture/error state whenever the active account changes
  useEffect(() => {
    setOfflineSaveError(null);
    setQueuedFeedback(null);
    if (queuedFeedbackTimerRef.current !== null) {
      clearTimeout(queuedFeedbackTimerRef.current);
      queuedFeedbackTimerRef.current = null;
    }
  }, [activeOwnerId]);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      barcodeLookupSeqRef.current += 1;
      if (barcodeAbortRef.current) {
        barcodeAbortRef.current.abort();
        barcodeAbortRef.current = null;
      }
      if (shutterFlashTimerRef.current !== null) {
        clearTimeout(shutterFlashTimerRef.current);
        shutterFlashTimerRef.current = null;
      }
      if (queuedFeedbackTimerRef.current !== null) {
        clearTimeout(queuedFeedbackTimerRef.current);
        queuedFeedbackTimerRef.current = null;
      }
    };
  }, []);

  const { sensors, requestSensorPermission, clearDetectedBarcode } = usePhoneSensors({
    enabled: state.status === 'GRANTED',
    barcodeScanActive: captureMode === 'barcode',
    videoRef
  });

  const invalidateBarcodeLookup = useCallback(() => {
    barcodeLookupSeqRef.current += 1;
    if (barcodeAbortRef.current) {
      barcodeAbortRef.current.abort();
      barcodeAbortRef.current = null;
    }
  }, []);

  const runBarcodeLookup = useCallback(
    async (rawCode: string) => {
      const trimmed = rawCode.trim();
      if (!trimmed) return;

      invalidateBarcodeLookup();
      const seq = barcodeLookupSeqRef.current;
      const controller = new AbortController();
      barcodeAbortRef.current = controller;

      lastLookedUpBarcodeRef.current = trimmed;
      setBarcodeLoading(true);
      setBarcodeLookupResult(null);

      try {
        const res = await lookupBarcodeFn(trimmed, {
          timeoutMs: 5000,
          signal: controller.signal
        });
        if (
          !isMountedRef.current ||
          seq !== barcodeLookupSeqRef.current ||
          captureModeRef.current !== 'barcode' ||
          controller.signal.aborted
        ) {
          return;
        }
        setBarcodeLookupResult(res);
      } catch {
        if (
          !isMountedRef.current ||
          seq !== barcodeLookupSeqRef.current ||
          captureModeRef.current !== 'barcode' ||
          controller.signal.aborted
        ) {
          return;
        }
        setBarcodeLookupResult({
          found: false,
          barcode: trimmed,
          reason: 'ERROR'
        });
      } finally {
        if (seq === barcodeLookupSeqRef.current) {
          if (barcodeAbortRef.current === controller) {
            barcodeAbortRef.current = null;
          }
          if (isMountedRef.current) {
            setBarcodeLoading(false);
          }
        }
      }
    },
    [invalidateBarcodeLookup, lookupBarcodeFn]
  );

  useEffect(() => {
    if (captureMode !== 'barcode') return;
    const raw = sensors.detectedBarcode?.rawValue;
    if (raw && raw !== lastLookedUpBarcodeRef.current) {
      setManualBarcodeInput(raw);
      void runBarcodeLookup(raw);
    }
  }, [captureMode, sensors.detectedBarcode, runBarcodeLookup]);

  const resetBarcodeFlow = useCallback(() => {
    invalidateBarcodeLookup();
    lastLookedUpBarcodeRef.current = null;
    setBarcodeLookupResult(null);
    setBarcodeLoading(false);
    clearDetectedBarcode();
  }, [invalidateBarcodeLookup, clearDetectedBarcode]);

  const switchToPlateSnap = useCallback(() => {
    resetBarcodeFlow();
    captureModeRef.current = 'photo';
    setCaptureMode('photo');
  }, [resetBarcodeFlow]);

  const switchToBarcodeMode = useCallback(() => {
    resetBarcodeFlow();
    captureModeRef.current = 'barcode';
    setCaptureMode('barcode');
  }, [resetBarcodeFlow]);

  useEffect(() => {
    requestPermissions();
  }, [requestPermissions]);

  const zoomPresets = useMemo(() => {
    if (!state.capabilities.zoom) return [];
    const { min, max } = state.capabilities.zoom;
    const candidates = [1, 1.5, 2, 3].filter(v => v >= min && v <= max);
    if (candidates.length === 0) return [Number(min.toFixed(1))];
    return candidates;
  }, [state.capabilities.zoom]);

  const effectivePendingCount = pendingScans.length > 0 ? pendingScans.length : pendingCount;

  const applyLocalQueueOutcome = useCallback(
    (
      img: ProcessedImageResult,
      outcome: EnqueuePendingScanResult | boolean | void,
      ownerAtAction?: string
    ) => {
      if (!isMountedRef.current) return;
      if (queuedFeedbackTimerRef.current !== null) {
        clearTimeout(queuedFeedbackTimerRef.current);
        queuedFeedbackTimerRef.current = null;
      }

      const isStructuredResult =
        Boolean(outcome) && typeof outcome === 'object' && 'ok' in (outcome as any);

      if (outcome === false) {
        const oldestId = pendingScans.length > 0 ? pendingScans[pendingScans.length - 1].id : null;
        setQueuedFeedback(null);
        setOfflineSaveError({
          reason: 'STORAGE_FULL',
          existingCount: effectivePendingCount,
          maxScans: MAX_PENDING_SCANS,
          image: img,
          ownerId: ownerAtAction ?? activeOwnerId,
          expectedOldestId: oldestId
        });
        return;
      }

      if (isStructuredResult && !(outcome as EnqueuePendingScanResult).ok) {
        const fail = outcome as Extract<EnqueuePendingScanResult, { ok: false }>;
        const queueForOldest = fail.queue.length > 0 ? fail.queue : pendingScans;
        const oldestId =
          queueForOldest.length > 0 ? queueForOldest[queueForOldest.length - 1].id : null;
        setQueuedFeedback(null);
        setOfflineSaveError({
          reason: fail.reason,
          existingCount: fail.existingCount,
          maxScans: fail.maxScans,
          image: img,
          ownerId: ownerAtAction ?? activeOwnerId,
          expectedOldestId: oldestId
        });
        return;
      }

      const deduplicated =
        isStructuredResult &&
        Boolean((outcome as Extract<EnqueuePendingScanResult, { ok: true }>).deduplicated);

      setOfflineSaveError(null);
      triggerHaptic([20, 30, 20]);
      setQueuedFeedback({ deduplicated });
      queuedFeedbackTimerRef.current = setTimeout(() => {
        queuedFeedbackTimerRef.current = null;
        if (isMountedRef.current) {
          setQueuedFeedback(null);
        }
      }, 3000);
    },
    [pendingScans, effectivePendingCount, activeOwnerId]
  );

  const savePhotoLocally = useCallback(
    (img: ProcessedImageResult, ownerAtAction?: string) => {
      if (!isMountedRef.current || !onQueueOfflinePhoto) return;
      let outcome: EnqueuePendingScanResult | boolean | void;
      try {
        outcome = onQueueOfflinePhoto(img);
      } catch {
        outcome = false;
      }
      applyLocalQueueOutcome(img, outcome, ownerAtAction);
    },
    [onQueueOfflinePhoto, applyLocalQueueOutcome]
  );

  const submitCapturedImage = useCallback(
    (img: ProcessedImageResult) => {
      if (!isMountedRef.current) return;
      if (!network.isOnline && onQueueOfflinePhoto) {
        savePhotoLocally(img, activeOwnerId);
        return;
      }
      setOfflineSaveError(null);
      onCapture(img);
    },
    [network.isOnline, onQueueOfflinePhoto, savePhotoLocally, activeOwnerId, onCapture]
  );

  const handleRetryOfflineSave = useCallback(() => {
    if (!offlineSaveError || !onQueueOfflinePhoto) return;
    // Stay strictly local when retrying an offline save, even if connectivity returns
    savePhotoLocally(offlineSaveError.image, offlineSaveError.ownerId);
  }, [offlineSaveError, onQueueOfflinePhoto, savePhotoLocally]);

  const handleRemoveOldestAndRetry = useCallback(() => {
    if (!offlineSaveError || !onReplaceOldestOfflinePhoto) return;
    const targetOldestId =
      offlineSaveError.expectedOldestId ??
      (pendingScans.length > 0 ? pendingScans[pendingScans.length - 1].id : null);
    if (!targetOldestId) return;

    // Atomic single-write replacement in localStorage — never deletes before saving and stays local even after reconnect
    let outcome: EnqueuePendingScanResult;
    try {
      outcome = onReplaceOldestOfflinePhoto(
        targetOldestId,
        offlineSaveError.image,
        offlineSaveError.ownerId
      );
    } catch {
      outcome = {
        ok: false,
        reason: 'STORAGE_UNAVAILABLE',
        existingCount: offlineSaveError.existingCount,
        maxScans: offlineSaveError.maxScans,
        queue: pendingScans
      };
    }

    applyLocalQueueOutcome(offlineSaveError.image, outcome, offlineSaveError.ownerId);
  }, [offlineSaveError, onReplaceOldestOfflinePhoto, pendingScans, applyLocalQueueOutcome]);

  const handleCapture = useCallback(async () => {
    if (captureInFlightRef.current || captureModeRef.current === 'barcode') return;
    captureInFlightRef.current = true;
    try {
      triggerHaptic(25);
      if (!prefersReducedMotion) {
        setShutterFlash(true);
        if (shutterFlashTimerRef.current !== null) {
          clearTimeout(shutterFlashTimerRef.current);
        }
        shutterFlashTimerRef.current = setTimeout(() => {
          shutterFlashTimerRef.current = null;
          if (isMountedRef.current) {
            setShutterFlash(false);
          }
        }, 160);
      }
      const img = await takePicture({
        targetWidth: network.captureProfile.targetWidth,
        compressQuality: network.captureProfile.compressQuality
      });
      if (img && isMountedRef.current) {
        submitCapturedImage(img);
      }
    } catch {
      // Non-fatal: useCameraEngine resets isProcessing cleanly
    } finally {
      captureInFlightRef.current = false;
    }
  }, [
    prefersReducedMotion,
    takePicture,
    network.captureProfile.targetWidth,
    network.captureProfile.compressQuality,
    submitCapturedImage
  ]);

  const handleGallery = async () => {
    if (captureInFlightRef.current) return;
    captureInFlightRef.current = true;
    try {
      const img = await pickFromGallery({
        targetWidth: network.captureProfile.targetWidth,
        compressQuality: network.captureProfile.compressQuality
      });
      if (img && isMountedRef.current) {
        submitCapturedImage(img);
      }
    } catch {
      // Non-fatal: picker cancelled or failed
    } finally {
      captureInFlightRef.current = false;
    }
  };

  const handleTorchToggle = async () => {
    triggerHaptic(15);
    await toggleTorch();
  };

  const handleZoomSelect = async (preset: number) => {
    triggerHaptic(10);
    await setZoomLevel(preset);
  };

  const handleAutoCaptureToggle = () => {
    triggerHaptic(15);
    autoCaptureFiredRef.current = false;
    setAutoLockProgress(0);
    setAutoCaptureEnabled(prev => !prev);
  };

  const isSteadyReadyForAuto = isMotionAutoCaptureReady({
    sensorsActive: sensors.sensorsActive,
    isSteady: sensors.isSteady,
    tiltGuidance: sensors.tiltGuidance,
    liveMetricsReady: Boolean(state.liveMetrics?.isReady)
  });

  // Motion-assisted steady auto-capture lock-in timer
  useEffect(() => {
    if (
      !autoCaptureEnabled ||
      captureMode !== 'photo' ||
      state.status !== 'GRANTED' ||
      state.isProcessing ||
      queuedFeedback ||
      !isSteadyReadyForAuto
    ) {
      setAutoLockProgress(0);
      autoCaptureFiredRef.current = false;
      return;
    }

    const step = (AUTO_LOCK_TICK_MS / AUTO_LOCK_DURATION_MS) * 100;
    const timer = setInterval(() => {
      setAutoLockProgress(prev => {
        const next = Math.min(100, prev + step);
        if (next >= 100 && !autoCaptureFiredRef.current) {
          autoCaptureFiredRef.current = true;
          handleCapture();
        }
        return next;
      });
    }, AUTO_LOCK_TICK_MS);

    return () => clearInterval(timer);
  }, [
    autoCaptureEnabled,
    captureMode,
    state.status,
    state.isProcessing,
    queuedFeedback,
    isSteadyReadyForAuto,
    handleCapture
  ]);

  // Determine the single clearest real-time sensor/network guidance prompt
  const guidance = useMemo(() => {
    if (captureMode === 'barcode') {
      return {
        tone: 'neutral' as const,
        text: t('camera_barcode_prompt')
      };
    }
    if (autoCaptureEnabled && autoLockProgress > 0) {
      return {
        tone: 'good' as const,
        text: t('camera_auto_lock_ready')
      };
    }
    if (!network.isOnline) {
      return {
        tone: 'warn' as const,
        text: t('camera_offline_queue_hint')
      };
    }
    if (state.liveMetrics?.isTooDark && !state.torchOn) {
      return {
        tone: 'warn' as const,
        text: state.capabilities.torch
          ? t('camera_low_light_torch')
          : t('camera_low_light_move')
      };
    }
    if (sensors.sensorsActive && !sensors.isSteady) {
      return {
        tone: 'warn' as const,
        text: t('camera_hold_steady')
      };
    }
    if (sensors.sensorsActive && sensors.tiltGuidance === 'too_steep') {
      return {
        tone: 'warn' as const,
        text: t('camera_tilt_over_plate')
      };
    }
    if (state.liveMetrics?.isBlurry) {
      return {
        tone: 'warn' as const,
        text: t('camera_focus_blur_hint')
      };
    }
    if (state.liveMetrics?.isReady && sensors.isSteady) {
      return {
        tone: 'good' as const,
        text: t('camera_ready_to_capture')
      };
    }
    return {
      tone: 'neutral' as const,
      text: t('camera_position_food')
    };
  }, [
    captureMode,
    autoCaptureEnabled,
    autoLockProgress,
    network.isOnline,
    state.liveMetrics,
    state.torchOn,
    state.capabilities.torch,
    sensors.sensorsActive,
    sensors.isSteady,
    sensors.tiltGuidance,
    t
  ]);

  const cornerColorClass =
    guidance.tone === 'good'
      ? 'border-emerald-400'
      : guidance.tone === 'warn'
        ? 'border-amber-400'
        : 'border-emerald-400/80';

  const ringRadius = 38;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringDashOffset = ringCircumference * (1 - autoLockProgress / 100);

  return (
    <div data-testid="camera-screen" className="absolute inset-0 bg-black z-50 flex flex-col">
      {/* Top Controls with Dual-Mode Plate Snap / Barcode Pill */}
      <div className="absolute top-0 left-0 right-0 px-4 pt-10 pb-3 flex flex-col gap-2 z-20 bg-gradient-to-b from-black/80 via-black/45 to-transparent">
        <div className="flex justify-between items-center gap-2">
          <button
            type="button"
            onClick={onClose}
            aria-label={t('camera_close') || 'Close'}
            title={t('camera_close') || 'Close'}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center bg-black/45 rounded-full text-white backdrop-blur-md hover:bg-black/65 active:scale-95 transition-all shrink-0"
          >
            <X size={22} />
          </button>

          {/* Clean 2-tab pill: Plate Snap (default) + Barcode */}
          <div
            data-testid="camera-mode-switcher"
            role="group"
            className="inline-flex items-center gap-1 bg-black/60 border border-white/15 backdrop-blur-md p-1 rounded-full"
          >
            <button
              type="button"
              data-testid="camera-mode-photo"
              aria-pressed={captureMode === 'photo'}
              onClick={switchToPlateSnap}
              className={`min-h-[36px] px-3.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                captureMode === 'photo'
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'text-white/75 hover:text-white'
              }`}
            >
              <CameraIcon size={14} />
              <span>{t('camera_mode_plate_snap')}</span>
            </button>
            <button
              type="button"
              data-testid="camera-mode-barcode"
              aria-pressed={captureMode === 'barcode'}
              onClick={switchToBarcodeMode}
              className={`min-h-[36px] px-3.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                captureMode === 'barcode'
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'text-white/75 hover:text-white'
              }`}
            >
              <ScanBarcode size={14} />
              <span>{t('camera_mode_barcode')}</span>
            </button>
          </div>

          {/* Real Hardware Torch / Flash Control — ONLY rendered when active video track supports torch */}
          {state.capabilities.torch ? (
            <button
              type="button"
              data-testid="camera-torch-btn"
              onClick={handleTorchToggle}
              aria-pressed={state.torchOn}
              aria-label={state.torchOn ? t('camera_torch_off') : t('camera_torch_on')}
              title={state.torchOn ? t('camera_torch_off') : t('camera_torch_on')}
              className={`min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full backdrop-blur-md active:scale-95 transition-all shrink-0 ${
                state.torchOn
                  ? 'bg-amber-400 text-gray-950'
                  : 'bg-black/45 text-white hover:bg-black/65'
              }`}
            >
              <Zap size={20} className={state.torchOn ? 'fill-current' : undefined} />
            </button>
          ) : (
            <div className="min-h-[44px] min-w-[44px] shrink-0" aria-hidden="true" />
          )}
        </div>

        {/* Compact Network / Pending Status Line */}
        <div className="flex flex-col items-center text-center min-w-0">
          {!network.isOnline ? (
            <span
              data-testid="camera-network-status"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-300"
            >
              <WifiOff size={13} className="shrink-0" />
              <span>{t('camera_status_offline')}</span>
            </span>
          ) : network.captureProfile.isCompactMode ? (
            <span
              data-testid="camera-network-status"
              className="text-xs font-medium text-emerald-200"
            >
              {t('camera_status_compact_network')}
            </span>
          ) : pendingCount > 0 ? (
            <span
              data-testid="camera-pending-indicator"
              className="inline-flex items-center gap-1 text-xs font-medium text-emerald-200"
            >
              <Clock size={12} className="shrink-0" />
              <span>{t('camera_pending_count', { n: pendingCount })}</span>
            </span>
          ) : null}

          {sensors.needsSensorPermission && state.status === 'GRANTED' && captureMode === 'photo' && (
            <button
              type="button"
              onClick={requestSensorPermission}
              className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-white/90 underline underline-offset-2"
            >
              <Compass size={12} />
              <span>{t('camera_enable_tilt_sensor')}</span>
            </button>
          )}
        </div>
      </div>

      {/* Camera Viewfinder */}
      <div className="flex-1 relative overflow-hidden bg-gray-900 rounded-3xl m-2 mt-24 mb-36">
        {state.status === 'UNAVAILABLE' ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center z-30 bg-gray-900">
            <p className="text-white mb-2 font-bold text-lg">{t('camera_unavailable_title')}</p>
            <p className="text-gray-400 mb-6 text-sm">{t('camera_unavailable_desc')}</p>
            <div className="flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={requestPermissions}
                className="min-h-[44px] bg-emerald-600 text-white px-5 py-2 rounded-full font-bold shadow-lg shadow-emerald-500/20 active:scale-95 transition-transform text-sm"
              >
                {t('camera_retry')}
              </button>
              <button
                type="button"
                onClick={handleGallery}
                className="min-h-[44px] bg-gray-800 text-white px-5 py-2 rounded-full font-bold border border-gray-700 active:scale-95 transition-transform text-sm"
              >
                {t('camera_upload_photo')}
              </button>
              {onManualEntry && (
                <button
                  type="button"
                  onClick={onManualEntry}
                  className="min-h-[44px] bg-gray-700 hover:bg-gray-600 text-white px-5 py-2 rounded-full font-bold border border-gray-600 active:scale-95 transition-transform text-sm"
                >
                  {t('camera_enter_manually')}
                </button>
              )}
            </div>
          </div>
        ) : state.status === 'DENIED' ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center z-30 bg-gray-900">
            <p className="text-white mb-2 font-bold text-lg">{t('camera_denied_title')}</p>
            <p className="text-gray-400 mb-6 text-sm">{t('camera_denied_desc')}</p>
            <div className="flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={requestPermissions}
                className="min-h-[44px] bg-emerald-600 text-white px-5 py-2 rounded-full font-bold shadow-lg shadow-emerald-500/20 active:scale-95 transition-transform text-sm"
              >
                {t('camera_retry')}
              </button>
              <button
                type="button"
                onClick={handleGallery}
                className="min-h-[44px] bg-gray-800 text-white px-5 py-2 rounded-full font-bold border border-gray-700 active:scale-95 transition-transform text-sm"
              >
                {t('camera_upload_photo')}
              </button>
              {onManualEntry && (
                <button
                  type="button"
                  onClick={onManualEntry}
                  className="min-h-[44px] bg-gray-700 hover:bg-gray-600 text-white px-5 py-2 rounded-full font-bold border border-gray-600 active:scale-95 transition-transform text-sm"
                >
                  {t('camera_enter_manually')}
                </button>
              )}
            </div>
          </div>
        ) : state.status === 'INITIAL' ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center z-30 bg-gray-900">
            <p className="text-white font-bold text-lg">{t('camera_starting')}</p>
          </div>
        ) : (
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            className="absolute inset-0 w-full h-full object-cover"
          />
        )}

        {/* Native Shutter Flash Feedback (compositor opacity only) */}
        <AnimatePresence>
          {shutterFlash && !prefersReducedMotion && (
            <motion.div
              initial={{ opacity: 0.7 }}
              animate={{ opacity: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16, ease: 'easeOut' }}
              className="absolute inset-0 bg-white pointer-events-none z-40"
            />
          )}
        </AnimatePresence>

        {/* Viewfinder Reticle & Sensor Guidance Overlay */}
        <div className="absolute inset-0 pointer-events-none flex flex-col items-center justify-between py-5 px-4">
          {/* Actionable Sensor Guidance Prompt */}
          <div className="w-full flex flex-col items-center gap-2 z-10">
            <p
              data-testid="camera-guidance-text"
              className={`px-3.5 py-1.5 rounded-xl bg-black/60 backdrop-blur-sm text-center text-xs font-semibold leading-snug max-w-[90%] transition-colors duration-200 ${
                guidance.tone === 'warn'
                  ? 'text-amber-200'
                  : guidance.tone === 'good'
                    ? 'text-emerald-300'
                    : 'text-white/90'
              }`}
            >
              {guidance.text}
            </p>

            {/* Quick 1-tap Torch Action when sensor detects dark meal */}
            {state.liveMetrics?.isTooDark && !state.torchOn && state.capabilities.torch && (
              <button
                type="button"
                onClick={handleTorchToggle}
                className="pointer-events-auto min-h-[36px] px-3 py-1 rounded-xl bg-amber-400 text-gray-950 text-xs font-bold shadow-sm active:scale-95 transition-transform"
              >
                {t('camera_torch_on')}
              </button>
            )}
          </div>

          {/* Reticle Box with subtle steady-lock scale */}
          <motion.div
            animate={
              prefersReducedMotion
                ? undefined
                : {
                    scale: autoLockProgress > 0 ? 0.96 : 1
                  }
            }
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className={`relative transition-all duration-200 ${
              captureMode === 'barcode' ? 'w-[84%] h-[34%]' : 'w-[80%] h-[58%]'
            } border border-white/25 rounded-3xl`}
          >
            <div className={`w-8 h-8 border-t-2 border-l-2 ${cornerColorClass} absolute top-0 left-0 rounded-tl-3xl transition-colors`} />
            <div className={`w-8 h-8 border-t-2 border-r-2 ${cornerColorClass} absolute top-0 right-0 rounded-tr-3xl transition-colors`} />
            <div className={`w-8 h-8 border-b-2 border-l-2 ${cornerColorClass} absolute bottom-0 left-0 rounded-bl-3xl transition-colors`} />
            <div className={`w-8 h-8 border-b-2 border-r-2 ${cornerColorClass} absolute bottom-0 right-0 rounded-br-3xl transition-colors`} />

            {/* Subtle Tilt Level Line when phone gyroscope is active */}
            {sensors.sensorsActive && captureMode === 'photo' && (
              <div
                data-testid="camera-tilt-indicator"
                className="absolute inset-0 flex items-center justify-center"
              >
                <div
                  className={`w-10 h-0.5 rounded-full transition-colors ${
                    sensors.tiltGuidance === 'too_steep' ? 'bg-amber-400/90' : 'bg-emerald-400/80'
                  }`}
                  style={{
                    transform: `rotate(${Math.max(-25, Math.min(25, -(sensors.rollDeg || 0)))}deg)`
                  }}
                />
              </div>
            )}
          </motion.div>

          {/* Hardware Zoom, Motion Auto-Snap & Mode Controls */}
          <div className="w-full flex flex-col items-center gap-2 z-10">
            <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-2">
              {/* Motion-assisted steady auto-capture toggle */}
              {state.status === 'GRANTED' && captureMode === 'photo' && (
                <button
                  type="button"
                  data-testid="camera-auto-capture-btn"
                  aria-pressed={autoCaptureEnabled}
                  aria-label={t('camera_auto_capture_aria')}
                  onClick={handleAutoCaptureToggle}
                  className={`min-h-[36px] px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 backdrop-blur-md active:scale-95 transition-all ${
                    autoCaptureEnabled
                      ? 'bg-emerald-500 text-white shadow-sm shadow-emerald-500/30'
                      : 'bg-black/55 text-white/85 hover:text-white'
                  }`}
                >
                  <Focus size={14} />
                  <span>{autoCaptureEnabled ? t('camera_auto_capture_on') : t('camera_auto_capture_off')}</span>
                </button>
              )}

              {/* Hardware Zoom Controls (shown only when phone camera supports zoom) */}
              {zoomPresets.length > 1 && state.status === 'GRANTED' && (
                <div
                  data-testid="camera-zoom-controls"
                  role="group"
                  aria-label={t('camera_zoom_label')}
                  className="inline-flex items-center gap-1 bg-black/55 backdrop-blur-md p-1 rounded-xl"
                >
                  {zoomPresets.map(preset => {
                    const isActive = Math.abs(state.zoom - preset) < 0.2;
                    return (
                      <button
                        key={preset}
                        type="button"
                        data-testid={`camera-zoom-${preset}`}
                        onClick={() => handleZoomSelect(preset)}
                        className={`min-h-[34px] min-w-[40px] px-2.5 rounded-lg text-xs font-bold tabular-nums transition-colors ${
                          isActive
                            ? 'bg-emerald-500 text-white'
                            : 'text-white/80 hover:text-white'
                        }`}
                      >
                        {preset}×
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Manual Barcode Lookup Bar (works on every browser, even without native BarcodeDetector) */}
            {captureMode === 'barcode' && !barcodeLookupResult && !barcodeLoading && (
              <div className="pointer-events-auto w-full max-w-sm bg-gray-950/85 border border-white/15 backdrop-blur-md rounded-2xl p-3 space-y-2">
                {!sensors.barcodeSupported && (
                  <p data-testid="camera-barcode-unsupported" className="text-[11px] text-amber-200 leading-snug">
                    {t('camera_barcode_unsupported_hint')}
                  </p>
                )}
                <form
                  onSubmit={e => {
                    e.preventDefault();
                    runBarcodeLookup(manualBarcodeInput);
                  }}
                  className="flex items-center gap-2"
                >
                  <div className="relative flex-1 min-w-0">
                    <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400" />
                    <input
                      type="text"
                      inputMode="numeric"
                      data-testid="camera-barcode-manual-input"
                      value={manualBarcodeInput}
                      onChange={e => setManualBarcodeInput(e.target.value)}
                      placeholder={t('camera_barcode_manual_placeholder')}
                      aria-label={t('camera_barcode_manual_placeholder')}
                      className="w-full pl-8 pr-2.5 py-2 rounded-xl bg-gray-900 border border-white/15 text-xs text-white placeholder-gray-400 focus:outline-none focus:border-emerald-400"
                    />
                  </div>
                  <button
                    type="submit"
                    data-testid="camera-barcode-lookup-submit"
                    disabled={manualBarcodeInput.replace(/\D+/g, '').length < 8}
                    className="min-h-[36px] px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:bg-gray-700 disabled:text-gray-400 text-white text-xs font-bold transition-colors shrink-0"
                  >
                    {t('camera_barcode_lookup_btn')}
                  </button>
                </form>
              </div>
            )}
          </div>
        </div>

        {/* Barcode Lookup Loading / Result / Not-Found Card */}
        <AnimatePresence>
          {captureMode === 'barcode' && (barcodeLoading || barcodeLookupResult) && (
            <motion.div
              initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 12 }}
              transition={{ duration: prefersReducedMotion ? 0 : 0.2, ease: [0.16, 1, 0.3, 1] }}
              data-testid="camera-barcode-result"
              className="absolute inset-x-4 bottom-4 z-30 bg-gray-950/95 border border-emerald-500/50 rounded-2xl p-4 text-white space-y-3 shadow-xl"
            >
              {barcodeLoading ? (
                <div className="flex items-center justify-between gap-3 py-1">
                  <div className="flex items-center gap-3 min-w-0">
                    <Loader2 size={18} className="animate-spin text-emerald-400 shrink-0" />
                    <p className="text-xs font-semibold text-emerald-100 truncate">
                      {t('camera_barcode_searching')}
                    </p>
                  </div>
                  <button
                    type="button"
                    data-testid="camera-barcode-cancel-btn"
                    onClick={resetBarcodeFlow}
                    className="min-h-[36px] px-3 py-1.5 rounded-xl bg-gray-800 hover:bg-gray-700 text-gray-200 text-xs font-semibold transition-colors shrink-0"
                  >
                    {t('btn_cancel')}
                  </button>
                </div>
              ) : barcodeLookupResult && barcodeLookupResult.found ? (
                <>
                  <div className="space-y-1">
                    <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wide bg-emerald-500/20 text-emerald-300 border border-emerald-400/30">
                      {barcodeLookupResult.source === 'CATALOG_MATCH'
                        ? t('camera_barcode_catalog_badge')
                        : t('camera_barcode_off_badge')}
                    </span>
                    <p className="text-sm font-bold text-white leading-snug">
                      {barcodeLookupResult.productName}
                    </p>
                    <p className="text-xs text-emerald-200">
                      {barcodeLookupResult.servingLabel} · ~{barcodeLookupResult.calories} kcal · P {barcodeLookupResult.protein}g · C {barcodeLookupResult.carbs}g · F {barcodeLookupResult.fat}g
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      data-testid="camera-barcode-confirm-btn"
                      onClick={() => {
                        const match = barcodeLookupResult;
                        resetBarcodeFlow();
                        if (onBarcodeProductConfirm) {
                          onBarcodeProductConfirm(match);
                        } else if (onBarcodeDetected) {
                          onBarcodeDetected(match.barcode);
                        } else if (onManualEntry) {
                          onManualEntry();
                        }
                      }}
                      className="flex-1 min-h-[44px] px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <Check size={14} />
                      <span>{t('camera_barcode_confirm_log')}</span>
                    </button>
                    <button
                      type="button"
                      data-testid="camera-barcode-scan-again"
                      onClick={resetBarcodeFlow}
                      className="min-h-[44px] px-3 py-2 rounded-xl bg-gray-800 hover:bg-gray-700 text-gray-200 text-xs font-semibold transition-colors"
                    >
                      {t('camera_barcode_scan_again')}
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <div>
                    <p className="text-xs font-bold text-amber-300">{t('camera_barcode_not_found_title')}</p>
                    {barcodeLookupResult?.barcode && (
                      <p className="text-xs font-mono text-gray-400 mt-0.5">{barcodeLookupResult.barcode}</p>
                    )}
                    <p className="text-xs text-gray-300 mt-1 leading-snug">{t('camera_barcode_not_found_desc')}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      data-testid="camera-barcode-snap-instead"
                      onClick={switchToPlateSnap}
                      className="flex-1 min-h-[44px] px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <CameraIcon size={14} />
                      <span>{t('camera_barcode_snap_instead')}</span>
                    </button>
                    <button
                      type="button"
                      data-testid="camera-barcode-scan-again"
                      onClick={resetBarcodeFlow}
                      className="min-h-[44px] px-3 py-2 rounded-xl bg-gray-800 hover:bg-gray-700 text-gray-200 text-xs font-semibold transition-colors"
                    >
                      {t('camera_barcode_scan_again')}
                    </button>
                  </div>
                </>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Offline Photo Saved Confirmation Toast (only rendered after verified persistence) */}
        <AnimatePresence>
          {queuedFeedback && (
            <motion.div
              initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 12 }}
              transition={{ duration: prefersReducedMotion ? 0 : 0.2, ease: [0.16, 1, 0.3, 1] }}
              data-testid="camera-offline-queued-toast"
              role="status"
              className="absolute inset-x-4 bottom-4 z-30 bg-emerald-950/95 border border-emerald-500/50 rounded-2xl p-3.5 text-white space-y-2 shadow-xl"
            >
              <p className="text-xs font-bold text-emerald-200">
                {queuedFeedback.deduplicated
                  ? t('camera_offline_already_saved_title')
                  : t('camera_offline_saved_title')}
              </p>
              <p className="text-xs text-white/90 leading-snug">{t('camera_offline_saved_desc')}</p>
              {onManualEntry && (
                <button
                  type="button"
                  onClick={onManualEntry}
                  className="text-xs font-bold text-emerald-300 underline underline-offset-2"
                >
                  {t('camera_enter_manually')}
                </button>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Offline Photo Storage Failure Card (preserves existing saved photos & captured image) */}
        <AnimatePresence>
          {offlineSaveError && (
            <motion.div
              initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 12 }}
              transition={{ duration: prefersReducedMotion ? 0 : 0.2, ease: [0.16, 1, 0.3, 1] }}
              data-testid="camera-offline-save-error"
              role="alert"
              className="absolute inset-x-3 sm:inset-x-4 bottom-4 z-30 bg-gray-950/95 border border-amber-400/60 rounded-2xl p-3.5 text-white space-y-3 shadow-2xl"
            >
              <div className="flex items-start gap-2.5">
                <img
                  src={offlineSaveError.image.image}
                  alt={t('camera_offline_preserved_photo_alt')}
                  className="w-11 h-11 rounded-xl object-cover border border-white/20 shrink-0 bg-gray-900"
                />
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-bold text-amber-300 inline-flex items-center gap-1.5">
                      <AlertCircle size={14} className="shrink-0" />
                      <span>{t('camera_offline_save_failed_title')}</span>
                    </p>
                    <button
                      type="button"
                      onClick={() => setOfflineSaveError(null)}
                      aria-label={t('dismiss')}
                      className="text-gray-400 hover:text-white p-1 rounded-lg"
                    >
                      <X size={14} />
                    </button>
                  </div>
                  <p className="text-[11px] text-gray-200 leading-snug">
                    {offlineSaveError.reason === 'QUEUE_FULL'
                      ? t('camera_offline_queue_full_desc', {
                          n: offlineSaveError.existingCount,
                          max: offlineSaveError.maxScans
                        })
                      : offlineSaveError.reason === 'CORRUPT_STORAGE'
                      ? t('camera_offline_corrupt_storage_desc')
                      : offlineSaveError.reason === 'STALE_ACTION'
                      ? t('camera_offline_stale_action_desc')
                      : offlineSaveError.reason === 'STORAGE_UNAVAILABLE'
                      ? t('camera_offline_storage_unavailable_desc')
                      : offlineSaveError.existingCount > 0
                      ? t('camera_offline_storage_full_desc', { n: offlineSaveError.existingCount })
                      : t('camera_offline_storage_full_empty_desc')}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  data-testid="camera-offline-retry-save"
                  onClick={handleRetryOfflineSave}
                  className="flex-1 min-h-[44px] px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-colors whitespace-nowrap"
                >
                  {t('camera_offline_retry_save_btn')}
                </button>
                {onManualEntry && (
                  <button
                    type="button"
                    data-testid="camera-offline-manual-log"
                    onClick={() => {
                      setOfflineSaveError(null);
                      onManualEntry();
                    }}
                    className="flex-1 min-h-[44px] px-3 py-2 rounded-xl bg-gray-800 hover:bg-gray-700 text-white text-xs font-semibold transition-colors whitespace-nowrap"
                  >
                    {t('camera_enter_manually')}
                  </button>
                )}
              </div>

              {(Boolean(onReplaceOldestOfflinePhoto) && (pendingScans.length > 0 || Boolean(offlineSaveError.expectedOldestId))) ||
              (onManagePendingScans && offlineSaveError.existingCount > 0) ? (
                <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-white/10">
                  {onReplaceOldestOfflinePhoto &&
                    (pendingScans.length > 0 || Boolean(offlineSaveError.expectedOldestId)) && (
                      <button
                        type="button"
                        data-testid="camera-offline-remove-oldest"
                        onClick={handleRemoveOldestAndRetry}
                        className="min-h-[40px] px-3 py-1.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-amber-200 text-[11px] font-bold inline-flex items-center gap-1.5 transition-colors"
                      >
                        <Trash2 size={13} />
                        <span>{t('camera_offline_remove_oldest_btn')}</span>
                      </button>
                    )}
                  {onManagePendingScans && offlineSaveError.existingCount > 0 && (
                    <button
                      type="button"
                      data-testid="camera-offline-manage-storage"
                      onClick={() => {
                        setOfflineSaveError(null);
                        onManagePendingScans();
                      }}
                      className="min-h-[40px] px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 text-gray-100 text-[11px] font-semibold transition-colors"
                    >
                      {t('camera_offline_manage_storage_btn', { n: offlineSaveError.existingCount })}
                    </button>
                  )}
                </div>
              ) : null}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Bottom Controls */}
      <div className="absolute bottom-0 left-0 right-0 h-36 flex justify-around items-center px-8 pb-8 z-20">
        <button
          type="button"
          onClick={handleGallery}
          aria-label={t('camera_gallery') || 'Choose from gallery'}
          title={t('camera_gallery') || 'Choose from gallery'}
          className="min-h-[48px] min-w-[48px] flex items-center justify-center bg-gray-800 rounded-full text-white hover:bg-gray-700 active:scale-95 transition-all"
        >
          <ImageIcon size={22} />
        </button>

        <div className="relative flex items-center justify-center">
          {/* Motion Auto-Capture Progress Ring */}
          {autoCaptureEnabled && autoLockProgress > 0 && (
            <svg
              data-testid="camera-auto-lock-ring"
              className="absolute -inset-1.5 w-[92px] h-[92px] -rotate-90 pointer-events-none"
              viewBox="0 0 88 88"
              aria-hidden="true"
            >
              <circle
                cx="44"
                cy="44"
                r={ringRadius}
                fill="none"
                stroke="rgba(255,255,255,0.2)"
                strokeWidth="4"
              />
              <circle
                cx="44"
                cy="44"
                r={ringRadius}
                fill="none"
                stroke="#34D399"
                strokeWidth="4"
                strokeLinecap="round"
                strokeDasharray={ringCircumference}
                strokeDashoffset={ringDashOffset}
                className="transition-[stroke-dashoffset] duration-100 ease-linear"
              />
            </svg>
          )}

          <button
            type="button"
            data-testid="camera-capture-btn"
            onClick={handleCapture}
            disabled={state.isProcessing || captureMode === 'barcode'}
            aria-label={
              !network.isOnline ? t('camera_save_offline_aria') : t('camera_capture') || 'Capture photo'
            }
            title={
              !network.isOnline ? t('camera_save_offline_aria') : t('camera_capture') || 'Capture photo'
            }
            className={`w-20 h-20 rounded-full flex items-center justify-center p-1 transition-opacity ${
              captureMode === 'barcode' ? 'bg-white/30 opacity-50 cursor-not-allowed' : 'bg-white'
            }`}
          >
            <div
              className={`w-full h-full rounded-full border-4 bg-white shadow-lg transition-transform active:scale-95 flex items-center justify-center ${
                !network.isOnline ? 'border-amber-400' : 'border-emerald-500'
              }`}
            >
              {!network.isOnline && <WifiOff size={22} className="text-amber-600" />}
            </div>
          </button>
        </div>

        <button
          type="button"
          onClick={toggleCameraType}
          aria-label={t('camera_switch') || 'Switch camera'}
          title={t('camera_switch') || 'Switch camera'}
          className="min-h-[48px] min-w-[48px] flex items-center justify-center bg-gray-800 rounded-full text-white hover:bg-gray-700 active:scale-95 transition-all"
        >
          <RefreshCcw size={22} />
        </button>
      </div>
    </div>
  );
}
