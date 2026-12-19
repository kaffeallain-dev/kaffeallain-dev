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
  Trash2,
  Grid3x3,
  Layers,
  Lock,
  Sun,
  FileText,
  UtensilsCrossed,
  MessageSquarePlus,
  SlidersHorizontal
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
import type { LegalPageId } from '../data/legalConfig';
import {
  formatFreeScanResetHint,
  type FreeScanQuotaSnapshot
} from '../features/entitlements/scanQuota';
import {
  scanNutritionLabel,
  scanVisualMenu,
  buildFoodTemplateFromLabel,
  buildFoodTemplateFromMenuItem,
  type NutritionLabelScanResult,
  type MenuScanResult
} from '../features/vision/data/googleVisualClient';
import type { FoodItemTemplate } from '../types';
import { commonFoods } from '../data/foodDatabase';

interface Props {
  onCapture: (image: ProcessedImageResult, options?: { userHint?: string }) => void;
  onClose: () => void;
  onManualEntry?: () => void;
  onLabelFoodConfirm?: (food: FoodItemTemplate) => void;
  onMenuFoodSelect?: (food: FoodItemTemplate) => void;
  onConsumeFreeAiScan?: () => void;
  userGoal?: string | null;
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
  /** Whether the active owner has MboaFit PRO unlocked. */
  isPro?: boolean;
  /** Remaining free AI meal photo scan allowance for non-PRO accounts. */
  freeScanQuota?: FreeScanQuotaSnapshot | null;
  /** Opens upgrade/beta-slot modal when a Free user taps a PRO camera control. */
  onRequestUpgrade?: (featureLabel?: string) => void;
  /** Optional dependency injection for isolated barcode lookup tests. */
  lookupBarcodeFn?: typeof lookupBarcodeProduct;
  /** Optional handler to open legal pages (Privacy Policy, etc.). */
  onOpenLegal?: (pageId: LegalPageId) => void;
}

type CaptureMode = 'photo' | 'label' | 'menu' | 'barcode';

const AUTO_LOCK_DURATION_MS = 1100;
const AUTO_LOCK_TICK_MS = 100;

export function CameraScreen({
  onCapture,
  onClose,
  onManualEntry,
  onLabelFoodConfirm,
  onMenuFoodSelect,
  onConsumeFreeAiScan,
  userGoal = null,
  onQueueOfflinePhoto,
  onReplaceOldestOfflinePhoto,
  onManagePendingScans,
  activeOwnerId,
  pendingScans = [],
  onBarcodeDetected,
  onBarcodeProductConfirm,
  pendingCount = 0,
  isPro = false,
  freeScanQuota = null,
  onRequestUpgrade,
  lookupBarcodeFn = lookupBarcodeProduct,
  onOpenLegal
}: Props) {
  const [captureMode, setCaptureMode] = useState<CaptureMode>('photo');
  const {
    videoRef,
    state,
    requestPermissions,
    takePicture,
    toggleCameraType,
    toggleTorch,
    setZoomLevel,
    setExposureLevel,
    focusAtPoint,
    pickFromGallery
  } = useCameraEngine({ pauseLiveAnalysis: captureMode === 'barcode' });
  const { t, lang } = useI18n();
  const network = useNetworkProfile();
  const prefersReducedMotion = usePrefersReducedMotion();

  const [queuedFeedback, setQueuedFeedback] = useState<{ deduplicated: boolean } | null>(null);
  const [captureErrorMsg, setCaptureErrorMsg] = useState<string | null>(null);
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
  const [smartBurstEnabled, setSmartBurstEnabled] = useState(false);
  const [gridEnabled, setGridEnabled] = useState(false);
  const [focusReticle, setFocusReticle] = useState<{ xPct: number; yPct: number } | null>(null);
  const [manualBarcodeInput, setManualBarcodeInput] = useState('');
  const [barcodeLoading, setBarcodeLoading] = useState(false);
  const [barcodeLookupResult, setBarcodeLookupResult] = useState<BarcodeLookupResult | null>(null);
  const [showPlateHint, setShowPlateHint] = useState(false);
  const [showProTools, setShowProTools] = useState(false);
  const [plateHint, setPlateHint] = useState('');
  const [visualToolLoading, setVisualToolLoading] = useState<'label' | 'menu' | null>(null);
  const [visualToolError, setVisualToolError] = useState<string | null>(null);
  const [labelResult, setLabelResult] = useState<NutritionLabelScanResult | null>(null);
  const [menuResult, setMenuResult] = useState<MenuScanResult | null>(null);
  const visualAbortRef = useRef<AbortController | null>(null);

  const autoCaptureFiredRef = useRef(false);
  const lastLookedUpBarcodeRef = useRef<{ code: string; ts: number } | null>(null);
  const barcodeLookupSeqRef = useRef<number>(0);
  const barcodeAbortRef = useRef<AbortController | null>(null);
  const isMountedRef = useRef<boolean>(true);
  const isClosingRef = useRef<boolean>(false);
  const activeOwnerIdRef = useRef<string | undefined>(activeOwnerId);
  activeOwnerIdRef.current = activeOwnerId;
  const captureModeRef = useRef<CaptureMode>('photo');
  const captureInFlightRef = useRef<boolean>(false);
  const shutterFlashTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const queuedFeedbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const focusReticleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pinchStartRef = useRef<{ distance: number; zoom: number } | null>(null);
  const pinchRafRef = useRef<number | null>(null);

  useEffect(() => {
    captureModeRef.current = captureMode;
  }, [captureMode]);

  // Clear transient offline/PRO state whenever active account or PRO tier changes
  useEffect(() => {
    setOfflineSaveError(null);
    setQueuedFeedback(null);
    setCaptureErrorMsg(null);
    setAutoCaptureEnabled(false);
    if (!isPro) {
      setSmartBurstEnabled(false);
    }
    if (queuedFeedbackTimerRef.current !== null) {
      clearTimeout(queuedFeedbackTimerRef.current);
      queuedFeedbackTimerRef.current = null;
    }
  }, [activeOwnerId, isPro]);

  useEffect(() => {
    isMountedRef.current = true;
    isClosingRef.current = false;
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
      if (focusReticleTimerRef.current !== null) {
        clearTimeout(focusReticleTimerRef.current);
        focusReticleTimerRef.current = null;
      }
      if (pinchRafRef.current !== null && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(pinchRafRef.current);
        pinchRafRef.current = null;
      }
    };
  }, []);

  const { sensors, requestSensorPermission, clearDetectedBarcode } = usePhoneSensors({
    enabled: state.status === 'GRANTED',
    barcodeScanActive: captureMode === 'barcode',
    barcodePaused: barcodeLoading || Boolean(barcodeLookupResult),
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

      lastLookedUpBarcodeRef.current = { code: trimmed, ts: Date.now() };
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
    if (captureMode !== 'barcode' || barcodeLoading || barcodeLookupResult) return;
    const raw = sensors.detectedBarcode?.rawValue;
    if (!raw) return;
    const last = lastLookedUpBarcodeRef.current;
    if (last && last.code === raw && Date.now() - last.ts < 3000) {
      return;
    }
    setManualBarcodeInput(raw);
    void runBarcodeLookup(raw);
  }, [captureMode, barcodeLoading, barcodeLookupResult, sensors.detectedBarcode, runBarcodeLookup]);

  const resetBarcodeFlow = useCallback(() => {
    invalidateBarcodeLookup();
    if (lastLookedUpBarcodeRef.current) {
      lastLookedUpBarcodeRef.current = { code: lastLookedUpBarcodeRef.current.code, ts: Date.now() };
    }
    setManualBarcodeInput('');
    setBarcodeLookupResult(null);
    setBarcodeLoading(false);
    clearDetectedBarcode();
  }, [invalidateBarcodeLookup, clearDetectedBarcode]);

  const resetVisualToolState = useCallback(() => {
    if (visualAbortRef.current) {
      visualAbortRef.current.abort();
      visualAbortRef.current = null;
    }
    setVisualToolLoading(null);
    setVisualToolError(null);
    setLabelResult(null);
    setMenuResult(null);
  }, []);

  const switchToPlateSnap = useCallback(() => {
    resetBarcodeFlow();
    resetVisualToolState();
    captureModeRef.current = 'photo';
    setCaptureMode('photo');
  }, [resetBarcodeFlow, resetVisualToolState]);

  const switchToLabelMode = useCallback(() => {
    resetBarcodeFlow();
    resetVisualToolState();
    captureModeRef.current = 'label';
    setCaptureMode('label');
  }, [resetBarcodeFlow, resetVisualToolState]);

  const switchToMenuMode = useCallback(() => {
    resetBarcodeFlow();
    resetVisualToolState();
    captureModeRef.current = 'menu';
    setCaptureMode('menu');
  }, [resetBarcodeFlow, resetVisualToolState]);

  const switchToBarcodeMode = useCallback(() => {
    resetBarcodeFlow();
    resetVisualToolState();
    captureModeRef.current = 'barcode';
    setCaptureMode('barcode');
  }, [resetBarcodeFlow, resetVisualToolState]);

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

  const runLabelOrMenuAnalysis = useCallback(
    async (mode: 'label' | 'menu', img: ProcessedImageResult) => {
      if (visualAbortRef.current) {
        visualAbortRef.current.abort();
      }
      const controller = new AbortController();
      visualAbortRef.current = controller;
      setVisualToolLoading(mode);
      setVisualToolError(null);
      setLabelResult(null);
      setMenuResult(null);

      try {
        if (mode === 'label') {
          const res = await scanNutritionLabel({
            imageDataUrl: img.image,
            lang,
            signal: controller.signal
          });
          if (!isMountedRef.current || controller.signal.aborted || captureModeRef.current !== 'label') return;
          if (!res.ok) {
            setVisualToolError(res.error);
          } else {
            setLabelResult(res.data);
            if (res.data.found) onConsumeFreeAiScan?.();
          }
        } else {
          const res = await scanVisualMenu({
            imageDataUrl: img.image,
            lang,
            goal: userGoal,
            signal: controller.signal
          });
          if (!isMountedRef.current || controller.signal.aborted || captureModeRef.current !== 'menu') return;
          if (!res.ok) {
            setVisualToolError(res.error);
          } else {
            setMenuResult(res.data);
            if (res.data.items.length > 0) onConsumeFreeAiScan?.();
          }
        }
      } finally {
        if (visualAbortRef.current === controller) {
          visualAbortRef.current = null;
        }
        if (isMountedRef.current) {
          setVisualToolLoading(null);
        }
      }
    },
    [lang, onConsumeFreeAiScan, userGoal]
  );

  const submitCapturedImage = useCallback(
    (img: ProcessedImageResult) => {
      if (!isMountedRef.current) return;
      const activeMode = captureModeRef.current;
      if (activeMode === 'label' || activeMode === 'menu') {
        void runLabelOrMenuAnalysis(activeMode, img);
        return;
      }
      if (!network.isOnline && onQueueOfflinePhoto) {
        savePhotoLocally(img, activeOwnerId);
        return;
      }
      setOfflineSaveError(null);
      const trimmedHint = plateHint.trim().slice(0, 160);
      onCapture(img, trimmedHint ? { userHint: trimmedHint } : undefined);
    },
    [network.isOnline, onQueueOfflinePhoto, savePhotoLocally, activeOwnerId, onCapture, plateHint, runLabelOrMenuAnalysis]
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

  const isScanLimitReached = Boolean(
    !isPro &&
      network.isOnline &&
      (captureMode === 'photo' || captureMode === 'label' || captureMode === 'menu') &&
      freeScanQuota &&
      !freeScanQuota.isUnlimited &&
      !freeScanQuota.allowed
  );

  const handleCapture = useCallback(async () => {
    if (isScanLimitReached) {
      onRequestUpgrade?.(lang === 'fr' ? 'Scans photo IA illimités' : 'Unlimited AI Photo Scans');
      return;
    }
    if (captureInFlightRef.current || captureModeRef.current === 'barcode' || isClosingRef.current) return;
    captureInFlightRef.current = true;
    const ownerAtStart = activeOwnerIdRef.current;
    setCaptureErrorMsg(null);
    try {
      triggerHaptic(25);
      const img = await takePicture({
        targetWidth: network.captureProfile.targetWidth,
        compressQuality: network.captureProfile.compressQuality,
        burstCount: smartBurstEnabled && isPro ? 3 : 1
      });
      if (!isMountedRef.current || isClosingRef.current || ownerAtStart !== activeOwnerIdRef.current) {
        return;
      }
      if (img) {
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
        submitCapturedImage(img);
      }
    } catch {
      if (isMountedRef.current && !isClosingRef.current) {
        setCaptureErrorMsg(
          lang === 'fr'
            ? 'Impossible de capturer la photo. Réessayez ou importez depuis la galerie.'
            : 'Could not capture frame right now. Please try again or upload a photo.'
        );
      }
    } finally {
      captureInFlightRef.current = false;
    }
  }, [
    prefersReducedMotion,
    takePicture,
    network.captureProfile.targetWidth,
    network.captureProfile.compressQuality,
    smartBurstEnabled,
    isPro,
    submitCapturedImage,
    lang
  ]);

  const handleGallery = async () => {
    if (isScanLimitReached) {
      onRequestUpgrade?.(lang === 'fr' ? 'Scans photo IA illimités' : 'Unlimited AI Photo Scans');
      return;
    }
    if (captureInFlightRef.current || isClosingRef.current) return;
    captureInFlightRef.current = true;
    const ownerAtStart = activeOwnerIdRef.current;
    setCaptureErrorMsg(null);
    try {
      const img = await pickFromGallery({
        targetWidth: network.captureProfile.targetWidth,
        compressQuality: network.captureProfile.compressQuality
      });
      if (img && isMountedRef.current && !isClosingRef.current && ownerAtStart === activeOwnerIdRef.current) {
        submitCapturedImage(img);
      }
    } catch {
      if (isMountedRef.current && !isClosingRef.current) {
        setCaptureErrorMsg(
          lang === 'fr'
            ? 'Impossible de lire cette image. Essayez une autre photo.'
            : 'Unable to load that image. Please pick another photo.'
        );
      }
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

  const handleSmartBurstToggle = () => {
    triggerHaptic(15);
    if (!isPro) {
      if (onRequestUpgrade) {
        onRequestUpgrade(lang === 'fr' ? 'Caméra PRO · Rafale intelligente' : 'Pro Camera · Smart Best-Frame Burst');
      }
      return;
    }
    setSmartBurstEnabled(prev => !prev);
  };

  const handleViewfinderTapFocus = (e: React.MouseEvent<HTMLVideoElement>) => {
    if (state.status !== 'GRANTED') return;
    const videoEl = e.currentTarget;
    const rect = videoEl.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const rawTapX = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const rawTapY = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));

    // Compensate for object-cover cropping and selfie mirror
    let focusX = rawTapX;
    let focusY = rawTapY;
    if (videoEl.videoWidth > 0 && videoEl.videoHeight > 0) {
      const videoAspect = videoEl.videoWidth / videoEl.videoHeight;
      const boxAspect = rect.width / rect.height;
      if (videoAspect > boxAspect) {
        const visibleFraction = boxAspect / videoAspect;
        focusX = (1 - visibleFraction) / 2 + rawTapX * visibleFraction;
      } else if (boxAspect > videoAspect) {
        const visibleFraction = videoAspect / boxAspect;
        focusY = (1 - visibleFraction) / 2 + rawTapY * visibleFraction;
      }
    }
    if (state.facingMode === 'user') {
      focusX = 1 - focusX;
    }
    const normX = Math.max(0, Math.min(1, focusX));
    const normY = Math.max(0, Math.min(1, focusY));

    triggerHaptic(10);
    setFocusReticle({ xPct: rawTapX * 100, yPct: rawTapY * 100 });
    if (focusReticleTimerRef.current !== null) {
      clearTimeout(focusReticleTimerRef.current);
    }
    focusReticleTimerRef.current = setTimeout(() => {
      focusReticleTimerRef.current = null;
      if (isMountedRef.current) setFocusReticle(null);
    }, 900);
    void focusAtPoint(normX, normY);
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length === 2 && state.capabilities.zoom) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      pinchStartRef.current = { distance: Math.hypot(dx, dy), zoom: state.zoom };
    }
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length === 2 && pinchStartRef.current && state.capabilities.zoom) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const dist = Math.hypot(dx, dy);
      if (pinchStartRef.current.distance > 10) {
        const targetZoom = pinchStartRef.current.zoom * (dist / pinchStartRef.current.distance);
        if (pinchRafRef.current !== null && typeof cancelAnimationFrame === 'function') {
          cancelAnimationFrame(pinchRafRef.current);
        }
        if (typeof requestAnimationFrame === 'function') {
          pinchRafRef.current = requestAnimationFrame(() => {
            pinchRafRef.current = null;
            void setZoomLevel(targetZoom);
          });
        } else {
          void setZoomLevel(targetZoom);
        }
      }
    }
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length < 2) {
      pinchStartRef.current = null;
    }
  };

  const isSteadyReadyForAuto = isMotionAutoCaptureReady({
    sensorsActive: sensors.sensorsActive,
    isSteady: sensors.isSteady,
    tiltGuidance: sensors.tiltGuidance,
    liveMetricsReady: Boolean(state.liveMetrics?.isReady)
  });

  // Motion-assisted steady auto-capture lock-in timer (impure capture moved out of state updater)
  useEffect(() => {
    if (
      !autoCaptureEnabled ||
      captureMode !== 'photo' ||
      state.status !== 'GRANTED' ||
      state.streamInterrupted ||
      state.isProcessing ||
      queuedFeedback ||
      offlineSaveError ||
      !isSteadyReadyForAuto
    ) {
      setAutoLockProgress(0);
      autoCaptureFiredRef.current = false;
      return;
    }

    const step = (AUTO_LOCK_TICK_MS / AUTO_LOCK_DURATION_MS) * 100;
    const timer = setInterval(() => {
      setAutoLockProgress(prev => Math.min(100, prev + step));
    }, AUTO_LOCK_TICK_MS);

    return () => clearInterval(timer);
  }, [
    autoCaptureEnabled,
    captureMode,
    state.status,
    state.streamInterrupted,
    state.isProcessing,
    queuedFeedback,
    offlineSaveError,
    isSteadyReadyForAuto
  ]);

  useEffect(() => {
    if (
      autoCaptureEnabled &&
      autoLockProgress >= 100 &&
      !autoCaptureFiredRef.current &&
      !state.isProcessing &&
      !offlineSaveError &&
      !state.streamInterrupted
    ) {
      autoCaptureFiredRef.current = true;
      void handleCapture();
    }
  }, [
    autoCaptureEnabled,
    autoLockProgress,
    state.isProcessing,
    offlineSaveError,
    state.streamInterrupted,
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
    if (captureMode === 'label') {
      return {
        tone: 'neutral' as const,
        text:
          lang === 'fr'
            ? 'Cadrez nettement le tableau nutritionnel imprimé'
            : 'Frame the printed Nutrition Facts table clearly'
      };
    }
    if (captureMode === 'menu') {
      return {
        tone: 'neutral' as const,
        text:
          lang === 'fr'
            ? 'Cadrez un menu, un tableau ou vos ingrédients'
            : 'Frame a menu, food-stand board, or ingredients'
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
    if (state.liveMetrics?.isTooBright) {
      return {
        tone: 'warn' as const,
        text:
          lang === 'fr'
            ? 'Lumière très forte — inclinez légèrement pour éviter les reflets.'
            : 'Bright glare detected — tilt slightly to avoid reflection.'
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
    t,
    lang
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
  const hasActiveProTool =
    autoCaptureEnabled || (smartBurstEnabled && isPro) || gridEnabled || plateHint.trim().length > 0;

  return (
    <div data-testid="camera-screen" className="absolute inset-0 bg-black z-50 flex flex-col">
      <h1 className="sr-only">{lang === 'fr' ? 'Scanner un repas' : 'Scan a meal'}</h1>

      {/* Minimalist Top Bar: Close · Quiet Status · Torch & Pro Tools Toggle */}
      <div className="shrink-0 px-4 pt-4 sm:pt-5 pb-2 flex items-center justify-between gap-2 z-20 bg-gradient-to-b from-black/75 to-transparent">
        <button
          type="button"
          onClick={() => {
            isClosingRef.current = true;
            onClose();
          }}
          aria-label={t('camera_close') || 'Close'}
          title={t('camera_close') || 'Close'}
          className="min-h-[42px] min-w-[42px] flex items-center justify-center bg-black/45 rounded-full text-white backdrop-blur-md hover:bg-black/65 active:scale-95 transition-all shrink-0"
        >
          <X size={21} />
        </button>

        {/* Single quiet status chip (only shown when relevant) */}
        <div className="flex items-center justify-center min-w-0 flex-1 px-1">
          {!network.isOnline ? (
            <span
              data-testid="camera-network-status"
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-500/20 border border-amber-400/40 text-[11px] font-semibold text-amber-200 backdrop-blur-md"
            >
              <WifiOff size={12} className="shrink-0" />
              <span className="truncate">{t('camera_status_offline')}</span>
            </span>
          ) : network.captureProfile.isCompactMode ? (
            <span
              data-testid="camera-network-status"
              className="inline-flex items-center px-2.5 py-1 rounded-full bg-black/45 text-[11px] font-medium text-emerald-200 backdrop-blur-md truncate"
            >
              {t('camera_status_compact_network')}
            </span>
          ) : effectivePendingCount > 0 ? (
            <span
              data-testid="camera-pending-indicator"
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-black/45 text-[11px] font-medium text-emerald-200 backdrop-blur-md"
            >
              <Clock size={12} className="shrink-0" />
              <span>{t('camera_pending_count', { n: effectivePendingCount })}</span>
            </span>
          ) : !isPro && captureMode !== 'barcode' && freeScanQuota && !freeScanQuota.isUnlimited ? (
            <span
              data-testid="camera-free-scans-pill"
              className={`inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-bold border backdrop-blur-md ${
                freeScanQuota.remaining <= 1
                  ? 'bg-amber-500/20 text-amber-200 border-amber-400/45'
                  : 'bg-black/45 text-emerald-200 border-white/15'
              }`}
            >
              {freeScanQuota.remaining}/{freeScanQuota.limit}{' '}
              {lang === 'fr' ? 'gratuits' : 'free'}
            </span>
          ) : null}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {/* Real Hardware Torch / Flash Control — ONLY rendered when active video track supports torch */}
          {state.capabilities.torch && (
            <button
              type="button"
              data-testid="camera-torch-btn"
              onClick={handleTorchToggle}
              aria-pressed={state.torchOn}
              aria-label={state.torchOn ? t('camera_torch_off') : t('camera_torch_on')}
              title={state.torchOn ? t('camera_torch_off') : t('camera_torch_on')}
              className={`min-h-[42px] min-w-[42px] flex items-center justify-center rounded-full backdrop-blur-md active:scale-95 transition-all shrink-0 ${
                state.torchOn
                  ? 'bg-amber-400 text-gray-950'
                  : 'bg-black/45 text-white hover:bg-black/65'
              }`}
            >
              <Zap size={19} className={state.torchOn ? 'fill-current' : undefined} />
            </button>
          )}

          {/* Single Pro Tools Drawer Toggle (keeps viewfinder clean on open) */}
          {captureMode === 'photo' && (
            <button
              type="button"
              data-testid="camera-tools-toggle"
              aria-expanded={showProTools}
              aria-label={lang === 'fr' ? 'Options avancées caméra' : 'Camera pro tools'}
              title={lang === 'fr' ? 'Options avancées' : 'Pro tools'}
              onClick={() => setShowProTools(prev => !prev)}
              className={`relative min-h-[42px] min-w-[42px] flex items-center justify-center rounded-full backdrop-blur-md active:scale-95 transition-all shrink-0 ${
                showProTools
                  ? 'bg-emerald-700 text-white'
                  : 'bg-black/45 text-white hover:bg-black/65'
              }`}
            >
              <SlidersHorizontal size={18} />
              {hasActiveProTool && !showProTools && (
                <span
                  aria-hidden="true"
                  className="absolute top-2 right-2 w-2 h-2 rounded-full bg-emerald-400 ring-2 ring-black"
                />
              )}
            </button>
          )}
        </div>
      </div>

      {/* Camera Viewfinder */}
      <div
        className="flex-1 relative overflow-hidden bg-gray-900 rounded-3xl mx-2 touch-none"
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
      >
        {isScanLimitReached && freeScanQuota ? (
          <div
            data-testid="camera-scan-limit-overlay"
            role="status"
            className="absolute inset-0 z-40 bg-[#071610]/95 backdrop-blur-sm flex flex-col items-center justify-center p-6 text-center gap-3.5"
          >
            <div className="w-12 h-12 rounded-2xl bg-[#0C3325] border border-[#D9A036]/50 flex items-center justify-center text-[#F5D076]">
              <Lock size={22} />
            </div>
            <div className="space-y-1.5 max-w-xs">
              <h2 className="text-base font-extrabold text-white leading-snug">
                {freeScanQuota.limit === 0
                  ? lang === 'fr'
                    ? 'Les scans photo IA sont réservés à PRO'
                    : 'AI photo scans are PRO-only'
                  : lang === 'fr'
                    ? `Vos ${freeScanQuota.limit} scans photo gratuits ont été utilisés (${freeScanQuota.used}/${freeScanQuota.limit})`
                    : `Free AI photo scans used (${freeScanQuota.used}/${freeScanQuota.limit})`}
              </h2>
              <p className="text-xs text-emerald-100/85 leading-relaxed">
                {formatFreeScanResetHint(freeScanQuota.window, lang)}{' '}
                {lang === 'fr'
                  ? `Le scan de code-barres, les ${commonFoods.length} plats camerounais et la saisie manuelle restent 100 % gratuits.`
                  : `Barcode scanning, ${commonFoods.length} Cameroonian dishes, and manual logging remain 100% free.`}
              </p>
            </div>
            <div className="w-full max-w-xs space-y-2 pt-1">
              {onRequestUpgrade && (
                <button
                  type="button"
                  data-testid="camera-limit-upgrade-btn"
                  onClick={() =>
                    onRequestUpgrade(
                      lang === 'fr' ? 'Scans photo IA illimités' : 'Unlimited AI Photo Scans'
                    )
                  }
                  className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[#D9A036] hover:bg-amber-400 text-[#08241A] font-extrabold text-xs sm:text-sm transition-colors"
                >
                  {lang === 'fr' ? 'Débloquer les scans illimités (PRO)' : 'Unlock unlimited scans (PRO)'}
                </button>
              )}
              <button
                type="button"
                data-testid="camera-limit-barcode-btn"
                onClick={switchToBarcodeMode}
                className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[#0C3325] hover:bg-emerald-900 border border-emerald-700/70 text-emerald-100 font-bold text-xs transition-colors"
              >
                {lang === 'fr' ? 'Scanner un code-barres (gratuit)' : 'Scan barcode (free)'}
              </button>
              {onManualEntry && (
                <button
                  type="button"
                  data-testid="camera-limit-manual-btn"
                  onClick={onManualEntry}
                  className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white font-semibold text-xs transition-colors"
                >
                  {lang === 'fr' ? 'Saisir un repas manuellement (gratuit)' : 'Log meal manually (free)'}
                </button>
              )}
            </div>
          </div>
        ) : state.status === 'UNAVAILABLE' ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center z-30 bg-gray-900">
            <p className="text-white mb-2 font-bold text-lg">{t('camera_unavailable_title')}</p>
            <p className="text-gray-400 mb-6 text-sm">{t('camera_unavailable_desc')}</p>
            <div className="flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={() => requestPermissions()}
                className="min-h-[44px] bg-emerald-700 text-white px-5 py-2 rounded-full font-bold shadow-lg shadow-emerald-700/20 active:scale-95 transition-transform text-sm"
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
                onClick={() => requestPermissions()}
                className="min-h-[44px] bg-emerald-700 text-white px-5 py-2 rounded-full font-bold shadow-lg shadow-emerald-700/20 active:scale-95 transition-transform text-sm"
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
            onClick={handleViewfinderTapFocus}
            className={`absolute inset-0 w-full h-full object-cover cursor-crosshair ${
              state.facingMode === 'user' ? 'scale-x-[-1]' : ''
            }`}
          />
        )}

        {/* Rule-of-Thirds Plate Framing Grid */}
        {gridEnabled && state.status === 'GRANTED' && captureMode === 'photo' && (
          <div data-testid="camera-framing-grid" className="absolute inset-0 pointer-events-none z-10">
            <div className="absolute inset-x-0 top-1/3 h-px bg-white/25" />
            <div className="absolute inset-x-0 top-2/3 h-px bg-white/25" />
            <div className="absolute inset-y-0 left-1/3 w-px bg-white/25" />
            <div className="absolute inset-y-0 left-2/3 w-px bg-white/25" />
          </div>
        )}

        {/* Tap-to-Focus Reticle */}
        {focusReticle && (
          <div
            data-testid="camera-focus-reticle"
            style={{ left: `${focusReticle.xPct}%`, top: `${focusReticle.yPct}%` }}
            className="absolute -translate-x-1/2 -translate-y-1/2 w-14 h-14 rounded-2xl border-2 border-emerald-400 shadow-lg pointer-events-none z-20 animate-ping"
          />
        )}

        {/* Stream Interrupted Recovery Overlay */}
        {state.streamInterrupted && state.status === 'GRANTED' && (
          <div
            data-testid="camera-stream-interrupted"
            className="absolute inset-0 z-30 bg-black/80 flex flex-col items-center justify-center p-6 text-center gap-3"
          >
            <p className="text-white font-bold text-base">
              {lang === 'fr' ? 'Caméra interrompue' : 'Camera paused'}
            </p>
            <p className="text-gray-300 text-xs max-w-xs">
              {lang === 'fr'
                ? 'Le flux caméra a été mis en pause par votre appareil. Appuyez pour reprendre.'
                : 'Your device paused the camera stream. Tap below to resume.'}
            </p>
            <button
              type="button"
              data-testid="camera-resume-stream-btn"
              onClick={() => requestPermissions()}
              className="min-h-[44px] px-5 py-2 rounded-full bg-emerald-700 hover:bg-emerald-600 text-white text-sm font-bold transition-colors"
            >
              {lang === 'fr' ? 'Reprendre la caméra' : 'Resume Camera'}
            </button>
          </div>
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

          {/* Subtle Floating Corner Framing Guide (unobstructed viewfinder) */}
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
              captureMode === 'barcode' ? 'w-[82%] h-[32%]' : 'w-[76%] h-[54%]'
            }`}
          >
            <div className={`w-7 h-7 border-t-2 border-l-2 ${cornerColorClass} absolute top-0 left-0 rounded-tl-2xl transition-colors`} />
            <div className={`w-7 h-7 border-t-2 border-r-2 ${cornerColorClass} absolute top-0 right-0 rounded-tr-2xl transition-colors`} />
            <div className={`w-7 h-7 border-b-2 border-l-2 ${cornerColorClass} absolute bottom-0 left-0 rounded-bl-2xl transition-colors`} />
            <div className={`w-7 h-7 border-b-2 border-r-2 ${cornerColorClass} absolute bottom-0 right-0 rounded-br-2xl transition-colors`} />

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

          {/* Clean Viewfinder Footer: Minimal Zoom + Collapsible Pro Tools Tray */}
          <div className="w-full flex flex-col items-center gap-2 z-10">
            {/* Hardware Zoom Controls (minimal, right like iPhone/Pixel) */}
            {zoomPresets.length > 1 && state.status === 'GRANTED' && (
              <div
                data-testid="camera-zoom-controls"
                role="group"
                aria-label={t('camera_zoom_label')}
                className="pointer-events-auto inline-flex items-center gap-1 bg-black/50 backdrop-blur-md p-1 rounded-full"
              >
                {zoomPresets.map(preset => {
                  const isActive = Math.abs(state.zoom - preset) < 0.2;
                  return (
                    <button
                      key={preset}
                      type="button"
                      data-testid={`camera-zoom-${preset}`}
                      onClick={() => handleZoomSelect(preset)}
                      className={`min-h-[30px] min-w-[36px] px-2.5 rounded-full text-[11px] font-bold tabular-nums transition-colors ${
                        isActive
                          ? 'bg-white text-gray-950'
                          : 'text-white/85 hover:text-white'
                      }`}
                    >
                      {preset}×
                    </button>
                  );
                })}
              </div>
            )}

            {/* Expandable Pro Tools Tray (hidden by default for clutter-free basic snap) */}
            {captureMode === 'photo' && showProTools && (
              <div
                data-testid="camera-tools-panel"
                className="pointer-events-auto w-full max-w-sm bg-black/75 border border-white/15 backdrop-blur-md rounded-2xl p-2.5 space-y-2"
              >
                <div className="flex flex-wrap items-center justify-center gap-1.5">
                  {state.status === 'GRANTED' && (
                    <>
                      <button
                        type="button"
                        data-testid="camera-auto-capture-btn"
                        aria-pressed={autoCaptureEnabled}
                        aria-label={t('camera_auto_capture_aria')}
                        onClick={handleAutoCaptureToggle}
                        className={`min-h-[36px] px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 active:scale-95 transition-all ${
                          autoCaptureEnabled
                            ? 'bg-emerald-700 text-white'
                            : 'bg-white/10 text-white/90 hover:bg-white/20'
                        }`}
                      >
                        <Focus size={14} />
                        <span>{autoCaptureEnabled ? t('camera_auto_capture_on') : t('camera_auto_capture_off')}</span>
                      </button>

                      <button
                        type="button"
                        data-testid="camera-smart-burst-btn"
                        aria-pressed={smartBurstEnabled && isPro}
                        onClick={handleSmartBurstToggle}
                        className={`min-h-[36px] px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 active:scale-95 transition-all ${
                          smartBurstEnabled && isPro
                            ? 'bg-emerald-700 text-white'
                            : 'bg-white/10 text-white/90 hover:bg-white/20'
                        }`}
                      >
                        {!isPro && onRequestUpgrade ? (
                          <Lock size={12} className="text-amber-400" />
                        ) : (
                          <Layers size={14} />
                        )}
                        <span>{lang === 'fr' ? 'Rafale' : 'Burst'}</span>
                      </button>

                      <button
                        type="button"
                        data-testid="camera-grid-btn"
                        aria-pressed={gridEnabled}
                        aria-label={lang === 'fr' ? 'Grille de cadrage' : 'Framing grid'}
                        onClick={() => {
                          triggerHaptic(10);
                          setGridEnabled(prev => !prev);
                        }}
                        className={`min-h-[36px] px-2.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1 active:scale-95 transition-all ${
                          gridEnabled
                            ? 'bg-emerald-700 text-white'
                            : 'bg-white/10 text-white/90 hover:bg-white/20'
                        }`}
                      >
                        <Grid3x3 size={14} />
                        <span>{lang === 'fr' ? 'Grille' : 'Grid'}</span>
                      </button>
                    </>
                  )}

                  <button
                    type="button"
                    data-testid="camera-hint-toggle"
                    aria-pressed={showPlateHint}
                    onClick={() => setShowPlateHint(prev => !prev)}
                    className={`min-h-[36px] px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-1 active:scale-95 transition-all ${
                      showPlateHint || plateHint.trim()
                        ? 'bg-emerald-700 text-white'
                        : 'bg-white/10 text-white/90 hover:bg-white/20'
                    }`}
                  >
                    <MessageSquarePlus size={14} />
                    <span>{lang === 'fr' ? 'Indice' : 'Add note'}</span>
                  </button>

                  {state.capabilities.exposureCompensation && state.status === 'GRANTED' && (
                    <div
                      data-testid="camera-ev-controls"
                      role="group"
                      aria-label={lang === 'fr' ? 'Exposition lumineuse' : 'Exposure'}
                      className="inline-flex items-center gap-1 bg-white/10 px-2 py-0.5 rounded-xl text-white"
                    >
                      <Sun size={13} className="text-amber-300 shrink-0" />
                      <button
                        type="button"
                        onClick={() => {
                          const step = state.capabilities.exposureCompensation!.step || 0.5;
                          void setExposureLevel(state.exposureCompensation - step);
                        }}
                        className="min-h-[30px] min-w-[26px] rounded-lg hover:bg-white/15 text-xs font-bold"
                        aria-label={lang === 'fr' ? 'Assombrir' : 'Decrease exposure'}
                      >
                        −
                      </button>
                      <span className="text-[11px] font-bold tabular-nums min-w-[34px] text-center">
                        {state.exposureCompensation > 0
                          ? `+${state.exposureCompensation.toFixed(1)}`
                          : state.exposureCompensation.toFixed(1)}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          const step = state.capabilities.exposureCompensation!.step || 0.5;
                          void setExposureLevel(state.exposureCompensation + step);
                        }}
                        className="min-h-[30px] min-w-[26px] rounded-lg hover:bg-white/15 text-xs font-bold"
                        aria-label={lang === 'fr' ? 'Éclaircir' : 'Increase exposure'}
                      >
                        +
                      </button>
                    </div>
                  )}

                  {sensors.needsSensorPermission && state.status === 'GRANTED' && (
                    <button
                      type="button"
                      onClick={requestSensorPermission}
                      className="min-h-[36px] px-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-[11px] font-semibold text-white/90 inline-flex items-center gap-1"
                    >
                      <Compass size={13} />
                      <span>{t('camera_enable_tilt_sensor')}</span>
                    </button>
                  )}
                </div>

                {showPlateHint && (
                  <input
                    type="text"
                    data-testid="camera-hint-input"
                    maxLength={160}
                    value={plateHint}
                    onChange={e => setPlateHint(e.target.value)}
                    placeholder={
                      lang === 'fr'
                        ? 'Ex. : cuit à l’huile de palme, poulet...'
                        : 'e.g. cooked with palm oil, chicken inside...'
                    }
                    aria-label={lang === 'fr' ? 'Indice pour la reconnaissance' : 'Optional note for recognition'}
                    className="w-full min-h-[38px] px-3 py-1.5 rounded-xl bg-black/70 border border-white/20 text-xs text-white placeholder-gray-300 focus:outline-none focus:ring-2 focus:ring-emerald-400"
                  />
                )}
              </div>
            )}

            {/* Label OCR / Menu Scan Live Overlay */}
            {(captureMode === 'label' || captureMode === 'menu') &&
              (visualToolLoading || visualToolError || labelResult || menuResult) && (
                <div
                  data-testid={captureMode === 'label' ? 'camera-label-result' : 'camera-menu-result'}
                  className="pointer-events-auto w-full max-w-sm max-h-[260px] overflow-y-auto bg-gray-950/95 border border-emerald-500/40 rounded-2xl p-3.5 space-y-2.5 text-white shadow-2xl"
                >
                  {visualToolLoading ? (
                    <div className="flex items-center justify-center gap-2 py-3 text-xs text-emerald-200 font-semibold">
                      <Loader2 size={16} className="animate-spin" />
                      <span>
                        {visualToolLoading === 'label'
                          ? lang === 'fr'
                            ? 'Lecture de l’étiquette avec Gemini Vision...'
                            : 'Reading nutrition label with Gemini Vision...'
                          : lang === 'fr'
                            ? 'Analyse du menu avec Gemini Vision...'
                            : 'Scanning menu & ingredients with Gemini Vision...'}
                      </span>
                    </div>
                  ) : visualToolError ? (
                    <div className="space-y-2">
                      <p role="alert" className="text-xs text-amber-200 leading-snug">
                        {visualToolError}
                      </p>
                      <button
                        type="button"
                        onClick={resetVisualToolState}
                        className="min-h-[38px] px-3 py-1.5 rounded-xl bg-gray-800 hover:bg-gray-700 text-xs font-semibold text-white"
                      >
                        {lang === 'fr' ? 'Réessayer' : 'Try again'}
                      </button>
                    </div>
                  ) : labelResult ? (
                    labelResult.found ? (
                      <div className="space-y-2">
                        <div>
                          <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                            {lang === 'fr' ? 'Étiquette lue (estimation IA à vérifier)' : 'Nutrition Label OCR (verify values)'}
                          </p>
                          <p className="text-sm font-bold leading-snug">
                            {labelResult.brand ? `${labelResult.productName} (${labelResult.brand})` : labelResult.productName}
                          </p>
                          <p className="text-xs text-emerald-200 tabular-nums">
                            {labelResult.servingSizeText} · ~{labelResult.calories} kcal · P {labelResult.protein}g · C {labelResult.carbs}g · F {labelResult.fat}g
                          </p>
                          {(labelResult.sugar !== undefined || labelResult.fiber !== undefined || labelResult.sodiumMg !== undefined) && (
                            <p className="text-[11px] text-gray-300 tabular-nums">
                              {labelResult.sugar !== undefined ? `${lang === 'fr' ? 'Sucre' : 'Sugar'} ${labelResult.sugar}g ` : ''}
                              {labelResult.fiber !== undefined ? `· ${lang === 'fr' ? 'Fibres' : 'Fiber'} ${labelResult.fiber}g ` : ''}
                              {labelResult.sodiumMg !== undefined ? `· Sodium ${labelResult.sodiumMg}mg` : ''}
                            </p>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            data-testid="camera-label-confirm-btn"
                            onClick={() => {
                              const food = buildFoodTemplateFromLabel(labelResult);
                              resetVisualToolState();
                              if (onLabelFoodConfirm) onLabelFoodConfirm(food);
                              else onManualEntry?.();
                            }}
                            className="flex-1 min-h-[40px] px-3 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-600 text-xs font-bold inline-flex items-center justify-center gap-1"
                          >
                            <Check size={14} />
                            <span>{lang === 'fr' ? 'Ajuster & noter' : 'Adjust & log'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={resetVisualToolState}
                            className="min-h-[40px] px-3 py-1.5 rounded-xl bg-gray-800 hover:bg-gray-700 text-xs font-semibold"
                          >
                            {lang === 'fr' ? 'Refaire' : 'Retake'}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        <p className="text-xs text-amber-200 font-semibold">
                          {lang === 'fr'
                            ? 'Aucun tableau nutritionnel lisible détecté.'
                            : 'No readable Nutrition Facts table detected.'}
                        </p>
                        <button
                          type="button"
                          onClick={resetVisualToolState}
                          className="min-h-[38px] px-3 py-1.5 rounded-xl bg-gray-800 hover:bg-gray-700 text-xs font-semibold"
                        >
                          {lang === 'fr' ? 'Reprendre la photo' : 'Retake photo'}
                        </button>
                      </div>
                    )
                  ) : menuResult ? (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                          {lang === 'fr' ? 'Éléments détectés (touchez pour noter)' : 'Detected items (tap to log)'}
                        </p>
                        <button
                          type="button"
                          onClick={resetVisualToolState}
                          aria-label={t('dismiss')}
                          className="text-gray-400 hover:text-white p-0.5"
                        >
                          <X size={14} />
                        </button>
                      </div>
                      {menuResult.summary && (
                        <p className="text-[11px] text-gray-300 leading-snug">{menuResult.summary}</p>
                      )}
                      {menuResult.items.length === 0 ? (
                        <p className="text-xs text-amber-200">
                          {lang === 'fr' ? 'Aucun plat ou ingrédient lisible.' : 'No readable dishes or ingredients found.'}
                        </p>
                      ) : (
                        <div className="space-y-1.5">
                          {menuResult.items.map((item, idx) => (
                            <button
                              key={`${item.name}-${idx}`}
                              type="button"
                              data-testid="camera-menu-item-btn"
                              onClick={() => {
                                const food = buildFoodTemplateFromMenuItem(item);
                                resetVisualToolState();
                                if (onMenuFoodSelect) onMenuFoodSelect(food);
                                else onManualEntry?.();
                              }}
                              className="w-full text-left px-2.5 py-2 rounded-xl bg-gray-900 hover:bg-gray-800 border border-white/10 transition-colors flex items-center justify-between gap-2"
                            >
                              <div className="min-w-0">
                                <p className="text-xs font-bold text-white truncate">{item.name}</p>
                                <p className="text-[10px] text-gray-300 truncate">
                                  {item.servingSizeText}
                                  {item.prepHint ? ` · ${item.prepHint}` : ''}
                                </p>
                              </div>
                              <span className="text-[11px] font-bold text-emerald-300 tabular-nums shrink-0">
                                ~{item.calories} kcal
                              </span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  ) : null}
                </div>
              )}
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
                    disabled={(() => {
                      const len = manualBarcodeInput.replace(/\D+/g, '').length;
                      return len < 8 || len > 14;
                    })()}
                    className="min-h-[36px] px-3 rounded-xl bg-emerald-700 hover:bg-emerald-600 disabled:bg-gray-700 disabled:text-gray-400 text-white text-xs font-bold transition-colors shrink-0"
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
                        : `${t('camera_barcode_off_badge')} · ODbL 1.0`}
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
                      className="flex-1 min-h-[44px] px-3 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors"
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
                    <p className="text-xs font-bold text-amber-300">
                      {barcodeLookupResult && !barcodeLookupResult.found && barcodeLookupResult.reason === 'OFFLINE'
                        ? lang === 'fr' ? 'Hors connexion' : 'Offline'
                        : barcodeLookupResult && !barcodeLookupResult.found && barcodeLookupResult.reason === 'TIMEOUT'
                          ? lang === 'fr' ? 'Délai dépassé' : 'Lookup timed out'
                          : barcodeLookupResult && !barcodeLookupResult.found && barcodeLookupResult.reason === 'INVALID_BARCODE'
                            ? lang === 'fr' ? 'Code-barres invalide' : 'Invalid barcode'
                            : t('camera_barcode_not_found_title')}
                    </p>
                    {barcodeLookupResult?.barcode && (
                      <p className="text-xs font-mono text-gray-400 mt-0.5">{barcodeLookupResult.barcode}</p>
                    )}
                    <p className="text-xs text-gray-300 mt-1 leading-snug">
                      {barcodeLookupResult && !barcodeLookupResult.found && barcodeLookupResult.reason === 'OFFLINE'
                        ? lang === 'fr'
                          ? 'Reconnectez-vous ou prenez une photo du plat pour le sauvegarder hors ligne.'
                          : 'Reconnect to look up packaged barcodes, or switch to Plate Snap to save a photo offline.'
                        : barcodeLookupResult && !barcodeLookupResult.found && barcodeLookupResult.reason === 'TIMEOUT'
                          ? lang === 'fr'
                            ? 'La recherche a pris trop de temps. Réessayez ou prenez le produit en photo.'
                            : 'Barcode search timed out on a slow connection. Retry or snap the package instead.'
                          : barcodeLookupResult && !barcodeLookupResult.found && barcodeLookupResult.reason === 'INVALID_BARCODE'
                            ? lang === 'fr'
                              ? 'Entrez entre 8 et 14 chiffres ou scannez directement le code-barres.'
                              : 'Enter an 8 to 14 digit barcode or aim at the product barcode.'
                            : t('camera_barcode_not_found_desc')}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      data-testid="camera-barcode-snap-instead"
                      onClick={switchToPlateSnap}
                      className="flex-1 min-h-[44px] px-3 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <CameraIcon size={14} />
                      <span>{t('camera_barcode_snap_instead')}</span>
                    </button>
                    <button
                      type="button"
                      data-testid="camera-barcode-to-label-btn"
                      onClick={switchToLabelMode}
                      className="min-h-[44px] px-3 py-2 rounded-xl bg-[#0C3325] hover:bg-emerald-900 border border-emerald-500/40 text-emerald-100 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <FileText size={14} />
                      <span>{lang === 'fr' ? 'Lire l’étiquette' : 'Scan Label'}</span>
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
        {/* Non-fatal Camera Capture Error Banner */}
        <AnimatePresence>
          {captureErrorMsg && (
            <motion.div
              initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              role="alert"
              className="absolute inset-x-4 bottom-4 z-30 bg-gray-950/95 border border-red-400/50 rounded-2xl p-3 text-white flex items-center justify-between gap-2 shadow-xl"
            >
              <span className="text-xs text-red-200">{captureErrorMsg}</span>
              <button
                type="button"
                onClick={() => setCaptureErrorMsg(null)}
                aria-label={t('dismiss')}
                className="text-gray-400 hover:text-white p-1 rounded-lg shrink-0"
              >
                <X size={14} />
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Bottom Ergonomic Dock: Mode Dial (Thumb Zone) + Basic Snap Shutter Row + Micro Privacy */}
      <div className="shrink-0 px-4 pt-3 pb-4 sm:pb-6 flex flex-col items-center gap-3 bg-black z-20">
        {/* Clean Mode Switcher in Thumb Zone (like iPhone / Pixel Camera) */}
        <div
          data-testid="camera-mode-switcher"
          role="group"
          aria-label={lang === 'fr' ? 'Mode caméra' : 'Camera mode'}
          className="flex items-center justify-center gap-1 sm:gap-2 max-w-full"
        >
          {[
            { id: 'photo' as const, label: lang === 'fr' ? 'Plat' : 'Plate', icon: CameraIcon, onClick: switchToPlateSnap },
            { id: 'label' as const, label: lang === 'fr' ? 'Étiquette' : 'Label', icon: FileText, onClick: switchToLabelMode },
            { id: 'menu' as const, label: 'Menu', icon: UtensilsCrossed, onClick: switchToMenuMode },
            { id: 'barcode' as const, label: lang === 'fr' ? 'Code' : 'Code', icon: ScanBarcode, onClick: switchToBarcodeMode }
          ].map(m => {
            const active = captureMode === m.id;
            const Icon = m.icon;
            return (
              <button
                key={m.id}
                type="button"
                data-testid={`camera-mode-${m.id}`}
                aria-pressed={active}
                onClick={() => {
                  if (m.id !== 'photo') setShowProTools(false);
                  m.onClick();
                }}
                className={`min-h-[32px] px-3 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-white/15 text-emerald-300'
                    : 'text-white/60 hover:text-white'
                }`}
              >
                <Icon size={13} className="shrink-0" />
                <span>{m.label}</span>
              </button>
            );
          })}
        </div>

        {/* Shutter Row: Gallery · Basic Snap Shutter · Flip Camera */}
        <div className="w-full max-w-xs flex justify-between items-center px-2">
          <button
            type="button"
            onClick={handleGallery}
            aria-label={t('camera_gallery') || 'Choose from gallery'}
            title={t('camera_gallery') || 'Choose from gallery'}
            className="min-h-[48px] min-w-[48px] flex items-center justify-center bg-white/10 border border-white/10 rounded-full text-white hover:bg-white/20 active:scale-95 transition-all"
          >
            <ImageIcon size={21} />
          </button>

          <div className="relative flex items-center justify-center">
            {/* Motion Auto-Capture Progress Ring */}
            {autoCaptureEnabled && autoLockProgress > 0 && (
              <svg
                data-testid="camera-auto-lock-ring"
                className="absolute -inset-1.5 w-[88px] h-[88px] -rotate-90 pointer-events-none"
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
              disabled={state.status !== 'GRANTED' || state.streamInterrupted || state.isProcessing || captureMode === 'barcode'}
              aria-label={
                !network.isOnline ? t('camera_save_offline_aria') : t('camera_capture') || 'Capture photo'
              }
              title={
                !network.isOnline ? t('camera_save_offline_aria') : t('camera_capture') || 'Capture photo'
              }
              className={`w-[76px] h-[76px] rounded-full flex items-center justify-center p-1 transition-opacity ${
                captureMode === 'barcode' || state.status !== 'GRANTED' || state.streamInterrupted
                  ? 'bg-white/30 opacity-50 cursor-not-allowed'
                  : 'bg-white'
              }`}
            >
              <span
                className={`w-full h-full rounded-full border-4 bg-white shadow-lg transition-transform active:scale-95 flex items-center justify-center ${
                  !network.isOnline ? 'border-amber-400' : 'border-emerald-600'
                }`}
              >
                {!network.isOnline && <WifiOff size={20} className="text-amber-600" />}
              </span>
            </button>
          </div>

          <button
            type="button"
            disabled={state.isProcessing || state.status === 'INITIAL'}
            onClick={toggleCameraType}
            aria-label={t('camera_switch') || 'Switch camera'}
            title={t('camera_switch') || 'Switch camera'}
            className="min-h-[48px] min-w-[48px] flex items-center justify-center bg-white/10 border border-white/10 rounded-full text-white hover:bg-white/20 disabled:opacity-40 active:scale-95 transition-all"
          >
            <RefreshCcw size={21} />
          </button>
        </div>

        {/* Ultra-quiet single-line privacy link (keeps legal disclosure without clutter) */}
        <p className="inline-flex items-center gap-1.5 text-[10px] text-gray-400 leading-none text-center">
          <span>
            {lang === 'fr'
              ? 'EXIF supprimées · IA sécurisée serveur'
              : 'EXIF stripped · Server-only AI'}
          </span>
          {onOpenLegal && (
            <button
              type="button"
              onClick={() => onOpenLegal('privacy')}
              className="underline text-emerald-300/90 hover:text-white font-semibold"
            >
              {lang === 'fr' ? 'Confidentialité' : 'Privacy'}
            </button>
          )}
        </p>
      </div>
    </div>
  );
}
