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

export function classifyMealTilt(pitchDeg: number | null, rollDeg: number | null): TiltGuidance {
  if (pitchDeg === null || !Number.isFinite(pitchDeg)) return 'unknown';
  const absPitch = Math.abs(pitchDeg);
  const absRoll = rollDeg !== null && Number.isFinite(rollDeg) ? Math.abs(rollDeg) : 0;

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
  videoRef
}: UsePhoneSensorsOptions) {
  const [barcodeSupported] = useState<boolean>(() => isNativeBarcodeDetectorSupported());
  const [needsSensorPermission, setNeedsSensorPermission] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return typeof (window as any).DeviceOrientationEvent?.requestPermission === 'function';
  });

  const [sensorsActive, setSensorsActive] = useState(false);
  const [pitchDeg, setPitchDeg] = useState<number | null>(null);
  const [rollDeg, setRollDeg] = useState<number | null>(null);
  const [isSteady, setIsSteady] = useState<boolean>(true);
  const [detectedBarcode, setDetectedBarcode] = useState<{ rawValue: string; format: string } | null>(null);
  const [wakeLockActive, setWakeLockActive] = useState(false);

  const lastAccelRef = useRef<{ x: number; y: number; z: number } | null>(null);
  const shakeSamplesRef = useRef<number[]>([]);
  const wakeLockSentinelRef = useRef<any>(null);

  const attachSensorListeners = useCallback(() => {
    if (typeof window === 'undefined') return () => {};

    const handleOrientation = (e: DeviceOrientationEvent) => {
      if (typeof e.beta === 'number' && Number.isFinite(e.beta)) {
        setSensorsActive(true);
        setPitchDeg(Math.round(e.beta));
        setRollDeg(typeof e.gamma === 'number' && Number.isFinite(e.gamma) ? Math.round(e.gamma) : 0);
      }
    };

    const handleMotion = (e: DeviceMotionEvent) => {
      const acc = e.accelerationIncludingGravity || e.acceleration;
      if (!acc || acc.x === null || acc.y === null || acc.z === null) return;
      const x = acc.x || 0;
      const y = acc.y || 0;
      const z = acc.z || 0;

      if (lastAccelRef.current) {
        const delta =
          Math.abs(x - lastAccelRef.current.x) +
          Math.abs(y - lastAccelRef.current.y) +
          Math.abs(z - lastAccelRef.current.z);
        shakeSamplesRef.current.push(delta);
        if (shakeSamplesRef.current.length > 8) {
          shakeSamplesRef.current.shift();
        }
        const avgDelta =
          shakeSamplesRef.current.reduce((sum, v) => sum + v, 0) / shakeSamplesRef.current.length;
        setSensorsActive(true);
        // Threshold calibrated for hand tremor vs gentle holding
        setIsSteady(avgDelta < 2.2);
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
    if (!enabled || needsSensorPermission) return;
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
      setNeedsSensorPermission(false);
      return true;
    } catch {
      return false;
    }
  }, []);

  // Screen Wake Lock API while camera viewfinder is open
  useEffect(() => {
    if (!enabled || typeof navigator === 'undefined') return;
    const wakeLockApi = (navigator as any).wakeLock;
    if (!wakeLockApi || typeof wakeLockApi.request !== 'function') return;

    let cancelled = false;
    wakeLockApi
      .request('screen')
      .then((sentinel: any) => {
        if (cancelled) {
          sentinel?.release?.().catch(() => {});
          return;
        }
        wakeLockSentinelRef.current = sentinel;
        setWakeLockActive(true);
      })
      .catch(() => {
        setWakeLockActive(false);
      });

    return () => {
      cancelled = true;
      if (wakeLockSentinelRef.current) {
        wakeLockSentinelRef.current.release?.().catch(() => {});
        wakeLockSentinelRef.current = null;
      }
      setWakeLockActive(false);
    };
  }, [enabled]);

  // Native on-device BarcodeDetector API polling when in Barcode mode
  useEffect(() => {
    if (!enabled || !barcodeScanActive || !barcodeSupported) return;
    let cancelled = false;
    let detector: any = null;

    try {
      const BarcodeDetectorCtor = (window as any).BarcodeDetector;
      detector = new BarcodeDetectorCtor({
        formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'qr_code']
      });
    } catch {
      return;
    }

    const timer = setInterval(async () => {
      if (cancelled || !videoRef.current) return;
      const video = videoRef.current;
      if (video.readyState < 2 || video.videoWidth === 0) return;

      try {
        const barcodes = await detector.detect(video);
        if (!cancelled && Array.isArray(barcodes) && barcodes.length > 0) {
          const first = barcodes[0];
          if (first?.rawValue) {
            triggerHaptic([30, 40, 30]);
            setDetectedBarcode({
              rawValue: String(first.rawValue),
              format: String(first.format || 'barcode')
            });
          }
        }
      } catch {
        // Ignore transient decode frame errors
      }
    }, 450);

    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [enabled, barcodeScanActive, barcodeSupported, videoRef]);

  const clearDetectedBarcode = useCallback(() => {
    setDetectedBarcode(null);
  }, []);

  const state: PhoneSensorsState = {
    sensorsActive,
    needsSensorPermission,
    pitchDeg,
    rollDeg,
    tiltGuidance: classifyMealTilt(pitchDeg, rollDeg),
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
