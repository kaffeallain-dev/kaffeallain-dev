import { useState, useRef, useCallback, useEffect } from 'react';
import {
  CameraEngine,
  CameraEngineOptions,
  CameraHardwareCapabilities,
  LiveFrameMetrics,
  ProcessedImageResult
} from './CameraEngine';

export interface CameraEngineState {
  hasPermission: boolean | null;
  status: 'INITIAL' | 'UNAVAILABLE' | 'DENIED' | 'GRANTED';
  isProcessing: boolean;
  facingMode: 'user' | 'environment';
  stream: MediaStream | null;
  capabilities: CameraHardwareCapabilities;
  torchOn: boolean;
  zoom: number;
  exposureCompensation: number;
  streamInterrupted: boolean;
  liveMetrics: LiveFrameMetrics | null;
}

const DEFAULT_CAPABILITIES: CameraHardwareCapabilities = {
  torch: false,
  zoom: null,
  focusMode: false,
  exposureCompensation: null,
  pointsOfInterest: false
};

export function useCameraEngine(engineOptions?: { pauseLiveAnalysis?: boolean }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const pauseLiveAnalysisRef = useRef<boolean>(Boolean(engineOptions?.pauseLiveAnalysis));
  pauseLiveAnalysisRef.current = Boolean(engineOptions?.pauseLiveAnalysis);

  const [state, setState] = useState<CameraEngineState>({
    hasPermission: null,
    status: 'INITIAL',
    isProcessing: false,
    facingMode: 'environment',
    stream: null,
    capabilities: DEFAULT_CAPABILITIES,
    torchOn: false,
    zoom: 1,
    exposureCompensation: 0,
    streamInterrupted: false,
    liveMetrics: null
  });

  const isMountedRef = useRef<boolean>(true);
  const activeStreamRef = useRef<MediaStream | null>(null);
  const facingModeRef = useRef<'user' | 'environment'>('environment');
  const abortControllerRef = useRef<AbortController | null>(null);
  const permissionRequestSeqRef = useRef<number>(0);
  const isCapturingRef = useRef<boolean>(false);
  const trackEndedCleanupRef = useRef<(() => void) | null>(null);

  const releaseActiveStream = useCallback(() => {
    if (trackEndedCleanupRef.current) {
      trackEndedCleanupRef.current();
      trackEndedCleanupRef.current = null;
    }
    if (activeStreamRef.current) {
      CameraEngine.stopTracks(activeStreamRef.current);
      activeStreamRef.current = null;
    }
    if (videoRef.current && videoRef.current.srcObject) {
      videoRef.current.srcObject = null;
    }
  }, []);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      permissionRequestSeqRef.current += 1;
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
        abortControllerRef.current = null;
      }
      releaseActiveStream();
    };
  }, [releaseActiveStream]);

  // Stable identity (no facingMode dependency) so callers never double-acquire on camera flip
  const requestPermissions = useCallback(async (overrideFacingMode?: 'user' | 'environment') => {
    permissionRequestSeqRef.current += 1;
    const requestSeq = permissionRequestSeqRef.current;
    const targetFacingMode =
      overrideFacingMode === 'user' || overrideFacingMode === 'environment'
        ? overrideFacingMode
        : facingModeRef.current;

    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    const ac = new AbortController();
    abortControllerRef.current = ac;

    try {
      const stream = await CameraEngine.requestStream(targetFacingMode, { signal: ac.signal });

      // Late stream resolving after unmount, cancellation, or a newer request:
      if (!isMountedRef.current || ac.signal.aborted || requestSeq !== permissionRequestSeqRef.current) {
        CameraEngine.stopTracks(stream);
        return;
      }

      if (trackEndedCleanupRef.current) {
        trackEndedCleanupRef.current();
        trackEndedCleanupRef.current = null;
      }
      if (activeStreamRef.current && activeStreamRef.current !== stream) {
        CameraEngine.stopTracks(activeStreamRef.current);
      }
      activeStreamRef.current = stream;

      // Detect unexpected OS/browser track interruption (e.g. phone call or background revocation)
      const videoTrack = typeof stream.getVideoTracks === 'function' ? stream.getVideoTracks()[0] : null;
      if (videoTrack && typeof videoTrack.addEventListener === 'function') {
        const handleTrackEnded = () => {
          if (!isMountedRef.current || activeStreamRef.current !== stream) return;
          setState(prev => ({
            ...prev,
            streamInterrupted: true,
            torchOn: false,
            liveMetrics: null
          }));
        };
        videoTrack.addEventListener('ended', handleTrackEnded);
        trackEndedCleanupRef.current = () => {
          videoTrack.removeEventListener('ended', handleTrackEnded);
        };
      }

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }

      const capabilities = CameraEngine.getTrackCapabilities(stream);
      let rawTrackZoom = 1;
      try {
        const settingsZoom = (videoTrack as any)?.getSettings?.()?.zoom;
        if (typeof settingsZoom === 'number' && Number.isFinite(settingsZoom)) {
          rawTrackZoom = settingsZoom;
        }
      } catch {
        // Ignore
      }
      const initialZoom = capabilities.zoom
        ? Math.max(capabilities.zoom.min, Math.min(capabilities.zoom.max, rawTrackZoom))
        : 1;

      setState(prev => ({
        ...prev,
        hasPermission: true,
        status: 'GRANTED',
        stream,
        capabilities,
        torchOn: false,
        zoom: initialZoom,
        exposureCompensation: 0,
        streamInterrupted: false,
        liveMetrics: null
      }));
    } catch (err: any) {
      if (ac.signal.aborted || !isMountedRef.current || requestSeq !== permissionRequestSeqRef.current) {
        return;
      }
      console.warn("Camera permission denied or not available", err);
      const mappedStatus = CameraEngine.mapAcquisitionError(err);
      setState(prev => ({
        ...prev,
        hasPermission: false,
        status: mappedStatus,
        capabilities: DEFAULT_CAPABILITIES,
        torchOn: false,
        streamInterrupted: false
      }));
    }
  }, []);

  useEffect(() => {
    if (state.stream && videoRef.current && videoRef.current.srcObject !== state.stream) {
      videoRef.current.srcObject = state.stream;
    }
  }, [state.stream, state.status]);

  useEffect(() => {
    return () => {
      if (state.stream) {
        CameraEngine.stopTracks(state.stream);
      }
    };
  }, [state.stream]);

  // Periodic lightweight live frame quality monitor (lighting & blur) while camera is active in photo mode
  useEffect(() => {
    if (state.status !== 'GRANTED' || !state.stream || state.streamInterrupted) return;

    const timer = setInterval(() => {
      if (
        !isMountedRef.current ||
        !videoRef.current ||
        pauseLiveAnalysisRef.current ||
        (typeof document !== 'undefined' && document.hidden)
      ) {
        return;
      }
      const metrics = CameraEngine.analyzeVideoFrame(videoRef.current);
      if (metrics) {
        setState(prev => {
          const prevM = prev.liveMetrics;
          if (
            prevM &&
            prevM.isReady === metrics.isReady &&
            prevM.isTooDark === metrics.isTooDark &&
            prevM.isTooBright === metrics.isTooBright &&
            prevM.isBlurry === metrics.isBlurry &&
            Math.abs(prevM.brightness - metrics.brightness) < 4 &&
            Math.abs(prevM.blurScore - metrics.blurScore) < 6
          ) {
            return prev;
          }
          return { ...prev, liveMetrics: metrics };
        });
      }
    }, 750);

    return () => clearInterval(timer);
  }, [state.status, state.stream, state.streamInterrupted]);

  const toggleTorch = useCallback(async (): Promise<boolean> => {
    const streamAtStart = activeStreamRef.current;
    if (!streamAtStart || !state.capabilities.torch) return false;
    const nextTorch = !state.torchOn;
    const applied = await CameraEngine.setTorch(streamAtStart, nextTorch);
    if (applied && isMountedRef.current && activeStreamRef.current === streamAtStart) {
      setState(prev => ({ ...prev, torchOn: nextTorch }));
    }
    return applied;
  }, [state.capabilities.torch, state.torchOn]);

  const setZoomLevel = useCallback(async (nextZoom: number): Promise<boolean> => {
    const streamAtStart = activeStreamRef.current;
    if (!streamAtStart || !state.capabilities.zoom) return false;
    const clamped = Math.max(
      state.capabilities.zoom.min,
      Math.min(state.capabilities.zoom.max, nextZoom)
    );
    const applied = await CameraEngine.setZoom(streamAtStart, clamped);
    if (applied && isMountedRef.current && activeStreamRef.current === streamAtStart) {
      setState(prev => ({ ...prev, zoom: clamped }));
    }
    return applied;
  }, [state.capabilities.zoom]);

  const setExposureLevel = useCallback(async (nextValue: number): Promise<boolean> => {
    const streamAtStart = activeStreamRef.current;
    if (!streamAtStart || !state.capabilities.exposureCompensation) return false;
    const { min, max } = state.capabilities.exposureCompensation;
    const clamped = Math.max(min, Math.min(max, nextValue));
    const applied = await CameraEngine.setExposureCompensation(streamAtStart, clamped);
    if (applied && isMountedRef.current && activeStreamRef.current === streamAtStart) {
      setState(prev => ({ ...prev, exposureCompensation: clamped }));
    }
    return applied;
  }, [state.capabilities.exposureCompensation]);

  const focusAtPoint = useCallback(async (normX: number, normY: number): Promise<boolean> => {
    if (!activeStreamRef.current) return false;
    return CameraEngine.focusAtPoint(activeStreamRef.current, normX, normY);
  }, []);

  const toggleCameraType = useCallback(() => {
    const nextFacingMode = facingModeRef.current === 'user' ? 'environment' : 'user';
    facingModeRef.current = nextFacingMode;
    permissionRequestSeqRef.current += 1;
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    releaseActiveStream();
    setState(prev => ({
      ...prev,
      stream: null,
      capabilities: DEFAULT_CAPABILITIES,
      torchOn: false,
      zoom: 1,
      exposureCompensation: 0,
      streamInterrupted: false,
      liveMetrics: null,
      facingMode: nextFacingMode
    }));
    void requestPermissions(nextFacingMode);
  }, [releaseActiveStream, requestPermissions]);

  const takePicture = useCallback(async (options?: CameraEngineOptions): Promise<ProcessedImageResult | null> => {
    if (isCapturingRef.current || !videoRef.current) return null;

    isCapturingRef.current = true;
    try {
      setState(prev => ({ ...prev, isProcessing: true }));
      const result = await CameraEngine.captureFromVideo(videoRef.current, options);
      return result;
    } catch (error) {
      console.error("[useCameraEngine] Error taking picture:", error);
      throw error;
    } finally {
      isCapturingRef.current = false;
      if (isMountedRef.current) {
        setState(prev => ({ ...prev, isProcessing: false }));
      }
    }
  }, []);

  const pickFromGallery = useCallback(async (options?: CameraEngineOptions): Promise<ProcessedImageResult | null> => {
    if (isCapturingRef.current) return null;

    isCapturingRef.current = true;
    try {
      setState(prev => ({ ...prev, isProcessing: true }));
      const result = await CameraEngine.pickFromGallery(options);
      return result;
    } catch (error) {
      console.error("[useCameraEngine] Error picking from gallery:", error);
      throw error;
    } finally {
      isCapturingRef.current = false;
      if (isMountedRef.current) {
        setState(prev => ({ ...prev, isProcessing: false }));
      }
    }
  }, []);

  return {
    videoRef,
    state,
    requestPermissions,
    toggleCameraType,
    toggleTorch,
    setZoomLevel,
    setExposureLevel,
    focusAtPoint,
    takePicture,
    pickFromGallery
  };
}

export { CameraSession } from './CameraEngine';
