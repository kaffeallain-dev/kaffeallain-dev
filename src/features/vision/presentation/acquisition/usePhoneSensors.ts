import { useState, useEffect, useRef, useCallback, type RefObject } from 'react';

export type TiltGuidance = 'unknown' | 'overhead_good' | 'angled_good' | 'too_steep';

export interface PhoneSensorsState {
  /** Whether DeviceOrientation/DeviceMotion events have delivered readings */
  sensorsActive: boolean;
  /** True on iOS 13+ when a user gesture is required before sensor access */
  needsSensorPermission: boolean;
  /** Pitch angle in degrees (beta: 0 = flat overhead, 90 = upright) */
  pitchDeg: number | null;
  /** Roll angle in degrees (gamma) */
  rollDeg: number | null;
  /** Practical meal-framing angle guidance */
  tiltGuidance: TiltGuidance;
  /** Whether phone accelerometer detects steady hands (low shake) */
  isSteady: boolean;
  /** True when native BarcodeDetector API is supported on this phone browser */
  barcodeSupported: boolean;
  /** Most recently scanned barcode value in barcode mode */
  detectedBarcode: { rawValue: string; format: string } | null;
  /** Whether screen Wake Lock is active while scanning */
  wakeLockActive: boolean;
}

export function triggerHaptic(pattern: number | number[] = 25): void {
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate(pattern);
    } catch {
      // Ignore haptics errors on unsupported devices
    }
  }
}

export function classifyMealTilt(
  pitchDeg: number | null,
  rollDeg: number | null,
  screenOrientationAngle: number = 0
): TiltGuidance {
  if (pitchDeg === null || !Number.isFinite(pitchDeg)) return 'unknown';
  const isLandscape = Math.abs(screenOrientationAngle % 180) === 90;
  const effectivePitch = isLandscape && rollDeg !== null && Number.isFinite(rollDeg) ? rollDeg : pitchDeg;
  const effectiveRoll = isLandscape ? pitchDeg : rollDeg;
  const absPitch = Math.abs(effectivePitch);
  const absRoll = effectiveRoll !== null && Number.isFinite(effectiveRoll) ? Math.abs(effectiveRoll) : 0;

  // Overhead flat-lay (0°–32°) or clean 45° table shot (32°–68°)
  if (absPitch <= 32 && absRoll <= 28) return 'overhead_good';
  if (absPitch <= 68 && absRoll <= 35) return 'angled_good';
  return 'too_steep';
}

export function isNativeBarcodeDetectorSupported(): boolean {
  return typeof window !== 'undefined' && typeof (window as any).BarcodeDetector === 'function';
}

export function isMotionAutoCaptureReady(params: {
  sensorsActive: boolean;
  isSteady: boolean;
  tiltGuidance: TiltGuidance;
  liveMetricsReady: boolean;
}): boolean {
  if (!params.liveMetricsReady) return false;
  if (!params.sensorsActive) return true;
  return params.isSteady && params.tiltGuidance !== 'too_steep';
}

interface UsePhoneSensorsOptions {
  enabled: boolean;
  barcodeScanActive: boolean;
  barcodePaused?: boolean;
  videoRef: RefObject<HTMLVideoElement | null>;
}

/**
 * Connects to real mobile browser hardware APIs:
 * - DeviceOrientationEvent (gyroscope tilt guidance for plate framing)
 * - DeviceMotionEvent (accelerometer hand-stability detection)
 * - Native BarcodeDetector API (on-device packaged food barcode scanning)
 * - Screen Wake Lock API (keeps screen awake during capture)
 */
export function usePhoneSensors({
  enabled,
  barcodeScanActive,
  barcodePaused = false,
  videoRef
}: UsePhoneSensorsOptions) {
  const [barcodeSupported, setBarcodeSupported] = useState<boolean>(() => isNativeBarcodeDetectorSupported());
  const [needsSensorPermission, setNeedsSensorPermission] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return (
      typeof (window as any).DeviceOrientationEvent?.requestPermission === 'function' ||
      typeof (window as any).DeviceMotionEvent?.requestPermission === 'function'
    );
  });

  const [sensorsActive, setSensorsActive] = useState(false);
  const [pitchDeg, setPitchDeg] = useState<number | null>(null);
  const [rollDeg, setRollDeg] = useState<number | null>(null);
  const [isSteady, setIsSteady] = useState<boolean>(true);
  const [detectedBarcode, setDetectedBarcode] = useState<{ rawValue: string; format: string } | null>(null);
  const [wakeLockActive, setWakeLockActive] = useState(false);

  const isMountedRef = useRef<boolean>(true);
  const lastAccelRef = useRef<{ x: number; y: number; z: number } | null>(null);
  const shakeSamplesRef = useRef<number[]>([]);
  const wakeLockSentinelRef = useRef<any>(null);
  const wakeLockInFlightRef = useRef<boolean>(false);
  const lastBarcodeEmitRef = useRef<{ value: string; ts: number } | null>(null);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    const bd = typeof window !== 'undefined' ? (window as any).BarcodeDetector : undefined;
    if (bd && typeof bd.getSupportedFormats === 'function') {
      bd.getSupportedFormats()
        .then((formats: string[]) => {
          if (!isMountedRef.current || !Array.isArray(formats)) return;
          const wanted = ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128'];
          if (!formats.some(f => wanted.includes(f))) {
            setBarcodeSupported(false);
          }
        })
        .catch(() => {});
    }
  }, []);

  const attachSensorListeners = useCallback(() => {
    if (typeof window === 'undefined') return () => {};

    let lastOrientUpdate = 0;
    let lastMotionUpdate = 0;
    let lastPitch: number | null = null;
    let lastRoll: number | null = null;
    let lastSteady: boolean | null = null;

    const handleOrientation = (e: DeviceOrientationEvent) => {
      if (typeof e.beta !== 'number' || !Number.isFinite(e.beta)) return;
      const nowTs = Date.now();
      if (nowTs - lastOrientUpdate < 150) return;
      lastOrientUpdate = nowTs;

      const nextPitch = Math.round(e.beta);
      const nextRoll = typeof e.gamma === 'number' && Number.isFinite(e.gamma) ? Math.round(e.gamma) : 0;
      if (nextPitch !== lastPitch || nextRoll !== lastRoll) {
        lastPitch = nextPitch;
        lastRoll = nextRoll;
        setSensorsActive(true);
        setPitchDeg(nextPitch);
        setRollDeg(nextRoll);
      }
    };

    const handleMotion = (e: DeviceMotionEvent) => {
      const acc = e.accelerationIncludingGravity || e.acceleration;
      if (!acc || acc.x === null || acc.y === null || acc.z === null) return;
      const x = acc.x || 0;
      const y = acc.y || 0;
      const z = acc.z || 0;

      if (lastAccelRef.current) {
        const rawDelta =
          Math.abs(x - lastAccelRef.current.x) +
          Math.abs(y - lastAccelRef.current.y) +
          Math.abs(z - lastAccelRef.current.z);
        const intervalMs = typeof e.interval === 'number' && e.interval > 0 ? e.interval : 16.67;
        const delta = rawDelta * (16.67 / intervalMs);
        shakeSamplesRef.current.push(delta);
        if (shakeSamplesRef.current.length > 8) {
          shakeSamplesRef.current.shift();
        }
        const nowTs = Date.now();
        if (nowTs - lastMotionUpdate >= 150) {
          lastMotionUpdate = nowTs;
          const avgDelta =
            shakeSamplesRef.current.reduce((sum, v) => sum + v, 0) / shakeSamplesRef.current.length;
          const nextSteady = avgDelta < 2.2;
          setSensorsActive(true);
          if (nextSteady !== lastSteady) {
            lastSteady = nextSteady;
            setIsSteady(nextSteady);
          }
        }
      }
      lastAccelRef.current = { x, y, z };
    };

    window.addEventListener('deviceorientation', handleOrientation);
    window.addEventListener('devicemotion', handleMotion);

    return () => {
      window.removeEventListener('deviceorientation', handleOrientation);
      window.removeEventListener('devicemotion', handleMotion);
    };
  }, []);

  // Automatically attach orientation & motion listeners on Android/desktop browsers that don't require an iOS gesture gate
  useEffect(() => {
    if (!enabled) {
      lastAccelRef.current = null;
      shakeSamplesRef.current = [];
      setSensorsActive(false);
      setDetectedBarcode(null);
      return;
    }
    if (needsSensorPermission) return;
    return attachSensorListeners();
  }, [enabled, needsSensorPermission, attachSensorListeners]);

  const requestSensorPermission = useCallback(async (): Promise<boolean> => {
    if (typeof window === 'undefined') return false;
    try {
      const orientApi = (window as any).DeviceOrientationEvent;
      if (typeof orientApi?.requestPermission === 'function') {
        const res = await orientApi.requestPermission();
        if (res !== 'granted') return false;
      }
      const motionApi = (window as any).DeviceMotionEvent;
      if (typeof motionApi?.requestPermission === 'function') {
        await motionApi.requestPermission().catch(() => {});
      }
      if (isMountedRef.current) {
        setNeedsSensorPermission(false);
      }
      return true;
    } catch {
      return false;
    }
  }, []);

  // Screen Wake Lock API while camera viewfinder is open (re-acquires on visibility return)
  useEffect(() => {
    if (!enabled || typeof navigator === 'undefined') return;
    const wakeLockApi = (navigator as any).wakeLock;
    if (!wakeLockApi || typeof wakeLockApi.request !== 'function') return;

    let cancelled = false;
    const acquireWakeLock = () => {
      if (cancelled || wakeLockSentinelRef.current || wakeLockInFlightRef.current) return;
      wakeLockInFlightRef.current = true;
      wakeLockApi
        .request('screen')
        .then((sentinel: any) => {
          wakeLockInFlightRef.current = false;
          if (cancelled) {
            sentinel?.release?.().catch(() => {});
            return;
          }
          wakeLockSentinelRef.current = sentinel;
          setWakeLockActive(true);
          if (typeof sentinel?.addEventListener === 'function') {
            sentinel.addEventListener('release', () => {
              if (wakeLockSentinelRef.current === sentinel) {
                wakeLockSentinelRef.current = null;
              }
              if (!cancelled) setWakeLockActive(false);
            });
          }
        })
        .catch(() => {
          wakeLockInFlightRef.current = false;
          if (!cancelled) setWakeLockActive(false);
        });
    };

    const handleVisibilityChange = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        acquireWakeLock();
      }
    };

    acquireWakeLock();
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibilityChange);
    }

    return () => {
      cancelled = true;
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibilityChange);
      }
      if (wakeLockSentinelRef.current) {
        wakeLockSentinelRef.current.release?.().catch(() => {});
        wakeLockSentinelRef.current = null;
      }
      setWakeLockActive(false);
    };
  }, [enabled]);

  // Native on-device BarcodeDetector API polling when in Barcode mode (guarded against overlapping async calls & haptic spam)
  useEffect(() => {
    if (!enabled || !barcodeScanActive || barcodePaused || !barcodeSupported) return;
    let cancelled = false;
    let detectInFlight = false;
    let detector: any = null;

    try {
      const BarcodeDetectorCtor = (window as any).BarcodeDetector;
      detector = new BarcodeDetectorCtor({
        formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128']
      });
    } catch {
      return;
    }

    const timer = setInterval(async () => {
      if (cancelled || detectInFlight || !videoRef.current) return;
      const video = videoRef.current;
      if (video.readyState < 2 || video.videoWidth === 0) return;

      detectInFlight = true;
      try {
        const barcodes = await detector.detect(video);
        if (!cancelled && Array.isArray(barcodes) && barcodes.length > 0) {
          const first = barcodes[0];
          const rawValue = first?.rawValue ? String(first.rawValue).trim() : '';
          if (rawValue) {
            const nowTs = Date.now();
            const last = lastBarcodeEmitRef.current;
            if (last && last.value === rawValue && nowTs - last.ts < 3000) {
              return;
            }
            lastBarcodeEmitRef.current = { value: rawValue, ts: nowTs };
            triggerHaptic([30, 40, 30]);
            setDetectedBarcode({
              rawValue,
              format: String(first.format || 'barcode')
            });
          }
        }
      } catch {
        // Ignore transient decode frame errors
      } finally {
        detectInFlight = false;
      }
    }, 450);

    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [enabled, barcodeScanActive, barcodePaused, barcodeSupported, videoRef]);

  const clearDetectedBarcode = useCallback(() => {
    setDetectedBarcode(null);
  }, []);

  const orientationAngle =
    typeof window !== 'undefined' && typeof (window as any).screen?.orientation?.angle === 'number'
      ? (window as any).screen.orientation.angle
      : 0;

  const state: PhoneSensorsState = {
    sensorsActive,
    needsSensorPermission,
    pitchDeg,
    rollDeg,
    tiltGuidance: classifyMealTilt(pitchDeg, rollDeg, orientationAngle),
    isSteady,
    barcodeSupported,
    detectedBarcode,
    wakeLockActive
  };

  return {
    sensors: state,
    requestSensorPermission,
    clearDetectedBarcode
  };
}
