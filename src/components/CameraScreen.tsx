import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  X,
  Zap,
  ZapOff,
  Image as ImageIcon,
  RefreshCcw,
  WifiOff,
  ScanBarcode,
  Camera as CameraIcon,
  Compass,
  Clock,
  Focus
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { useCameraEngine } from '../features/vision/presentation/acquisition/useCameraEngine';
import { ProcessedImageResult } from '../features/vision/presentation/acquisition/CameraEngine';
import {
  usePhoneSensors,
  triggerHaptic,
  isMotionAutoCaptureReady
} from '../features/vision/presentation/acquisition/usePhoneSensors';
import { useNetworkProfile } from '../lib/networkProfile';
import { useI18n } from '../lib/i18n';
import { usePrefersReducedMotion } from '../lib/usePrefersReducedMotion';

interface Props {
  onCapture: (image: ProcessedImageResult) => void;
  onClose: () => void;
  onManualEntry?: () => void;
  onQueueOfflinePhoto?: (image: ProcessedImageResult) => void;
  onBarcodeDetected?: (barcodeValue: string) => void;
  pendingCount?: number;
}

type CaptureMode = 'photo' | 'barcode';

const AUTO_LOCK_DURATION_MS = 1100;
const AUTO_LOCK_TICK_MS = 100;

export function CameraScreen({
  onCapture,
  onClose,
  onManualEntry,
  onQueueOfflinePhoto,
  onBarcodeDetected,
  pendingCount = 0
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
  const [queuedFeedback, setQueuedFeedback] = useState(false);
  const [autoCaptureEnabled, setAutoCaptureEnabled] = useState(false);
  const [autoLockProgress, setAutoLockProgress] = useState(0);
  const [shutterFlash, setShutterFlash] = useState(false);

  const autoCaptureFiredRef = useRef(false);

  const { sensors, requestSensorPermission, clearDetectedBarcode } = usePhoneSensors({
    enabled: state.status === 'GRANTED',
    barcodeScanActive: captureMode === 'barcode',
    videoRef
  });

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

  const submitCapturedImage = useCallback(
    (img: ProcessedImageResult) => {
      if (!network.isOnline && onQueueOfflinePhoto) {
        triggerHaptic([20, 30, 20]);
        onQueueOfflinePhoto(img);
        setQueuedFeedback(true);
        setTimeout(() => setQueuedFeedback(false), 3000);
        return;
      }
      onCapture(img);
    },
    [network.isOnline, onQueueOfflinePhoto, onCapture]
  );

  const handleCapture = useCallback(async () => {
    triggerHaptic(25);
    if (!prefersReducedMotion) {
      setShutterFlash(true);
      setTimeout(() => setShutterFlash(false), 160);
    }
    const img = await takePicture({
      targetWidth: network.captureProfile.targetWidth,
      compressQuality: network.captureProfile.compressQuality
    });
    if (img) {
      submitCapturedImage(img);
    }
  }, [
    prefersReducedMotion,
    takePicture,
    network.captureProfile.targetWidth,
    network.captureProfile.compressQuality,
    submitCapturedImage
  ]);

  const handleGallery = async () => {
    const img = await pickFromGallery({
      targetWidth: network.captureProfile.targetWidth,
      compressQuality: network.captureProfile.compressQuality
    });
    if (img) {
      submitCapturedImage(img);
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
      {/* Top Controls */}
      <div className="absolute top-0 left-0 right-0 px-4 pt-12 pb-4 flex justify-between items-center z-20 bg-gradient-to-b from-black/75 via-black/40 to-transparent">
        <button
          type="button"
          onClick={onClose}
          aria-label={t('camera_close') || 'Close'}
          title={t('camera_close') || 'Close'}
          className="min-h-[44px] min-w-[44px] flex items-center justify-center bg-black/40 rounded-full text-white backdrop-blur-md hover:bg-black/60 active:scale-95 transition-all"
        >
          <X size={22} />
        </button>

        {/* Center Compact Network / Mode Indicator (clean unboxed text) */}
        <div className="flex flex-col items-center text-center min-w-0 px-2">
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

          {sensors.needsSensorPermission && state.status === 'GRANTED' && (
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

        {/* Real Hardware Torch / Flash Control */}
        <button
          type="button"
          data-testid="camera-torch-btn"
          onClick={handleTorchToggle}
          disabled={!state.capabilities.torch}
          aria-pressed={state.torchOn}
          aria-label={
            state.capabilities.torch
              ? state.torchOn
                ? t('camera_torch_off')
                : t('camera_torch_on')
              : t('camera_torch_unavailable')
          }
          title={
            state.capabilities.torch
              ? state.torchOn
                ? t('camera_torch_off')
                : t('camera_torch_on')
              : t('camera_torch_unavailable')
          }
          className={`min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full backdrop-blur-md active:scale-95 transition-all ${
            state.torchOn
              ? 'bg-amber-400 text-gray-950'
              : state.capabilities.torch
                ? 'bg-black/40 text-white hover:bg-black/60'
                : 'bg-black/25 text-white/35 cursor-not-allowed'
          }`}
        >
          {state.torchOn ? <Zap size={20} className="fill-current" /> : state.capabilities.torch ? <Zap size={20} /> : <ZapOff size={20} />}
        </button>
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

            {/* Mode Switcher: Meal Photo vs On-Device Barcode */}
            {sensors.barcodeSupported && state.status === 'GRANTED' && (
              <div
                data-testid="camera-mode-switcher"
                role="group"
                className="pointer-events-auto inline-flex items-center gap-1 bg-black/60 backdrop-blur-md p-1 rounded-xl"
              >
                <button
                  type="button"
                  data-testid="camera-mode-photo"
                  aria-pressed={captureMode === 'photo'}
                  onClick={() => {
                    clearDetectedBarcode();
                    setCaptureMode('photo');
                  }}
                  className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                    captureMode === 'photo'
                      ? 'bg-emerald-600 text-white'
                      : 'text-white/75 hover:text-white'
                  }`}
                >
                  <CameraIcon size={14} />
                  <span>{t('camera_mode_meal')}</span>
                </button>
                <button
                  type="button"
                  data-testid="camera-mode-barcode"
                  aria-pressed={captureMode === 'barcode'}
                  onClick={() => setCaptureMode('barcode')}
                  className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                    captureMode === 'barcode'
                      ? 'bg-emerald-600 text-white'
                      : 'text-white/75 hover:text-white'
                  }`}
                >
                  <ScanBarcode size={14} />
                  <span>{t('camera_mode_barcode')}</span>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Detected Barcode Action Card (On-Device Native BarcodeDetector) */}
        <AnimatePresence>
          {captureMode === 'barcode' && sensors.detectedBarcode && (
            <motion.div
              initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 12 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              data-testid="camera-barcode-result"
              className="absolute inset-x-4 bottom-4 z-30 bg-gray-950/95 border border-emerald-500/50 rounded-2xl p-4 text-white space-y-3 shadow-xl"
            >
              <div>
                <p className="text-xs font-semibold text-emerald-300">{t('camera_barcode_detected_title')}</p>
                <p className="text-base font-bold font-mono tabular-nums mt-0.5">{sensors.detectedBarcode.rawValue}</p>
                <p className="text-xs text-gray-300 mt-1 leading-snug">{t('camera_barcode_detected_desc')}</p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const value = sensors.detectedBarcode!.rawValue;
                    clearDetectedBarcode();
                    if (onBarcodeDetected) {
                      onBarcodeDetected(value);
                    } else if (onManualEntry) {
                      onManualEntry();
                    }
                  }}
                  className="flex-1 min-h-[44px] px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors"
                >
                  {t('camera_barcode_log_btn')}
                </button>
                <button
                  type="button"
                  onClick={clearDetectedBarcode}
                  className="min-h-[44px] px-3 py-2 rounded-xl bg-gray-800 hover:bg-gray-700 text-gray-200 text-xs font-semibold transition-colors"
                >
                  {t('camera_barcode_scan_again')}
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Offline Photo Saved Confirmation Toast */}
        <AnimatePresence>
          {queuedFeedback && (
            <motion.div
              initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 12 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              data-testid="camera-offline-queued-toast"
              role="status"
              className="absolute inset-x-4 bottom-4 z-30 bg-emerald-950/95 border border-emerald-500/50 rounded-2xl p-3.5 text-white space-y-2 shadow-xl"
            >
              <p className="text-xs font-bold text-emerald-200">{t('camera_offline_saved_title')}</p>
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
