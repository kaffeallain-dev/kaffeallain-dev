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
  liveMetrics: LiveFrameMetrics | null;
}

const DEFAULT_CAPABILITIES: CameraHardwareCapabilities = {
  torch: false,
  zoom: null,
  focusMode: false
};

export function useCameraEngine() {
  const videoRef = useRef<HTMLVideoElement>(null);

  const [state, setState] = useState<CameraEngineState>({
    hasPermission: null,
    status: 'INITIAL',
    isProcessing: false,
    facingMode: 'environment',
    stream: null,
    capabilities: DEFAULT_CAPABILITIES,
    torchOn: false,
    zoom: 1,
    liveMetrics: null
  });

  const isMountedRef = useRef<boolean>(true);
  const activeStreamRef = useRef<MediaStream | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
      if (activeStreamRef.current) {
        CameraEngine.stopTracks(activeStreamRef.current);
        activeStreamRef.current = null;
      }
    };
  }, []);

  const requestPermissions = useCallback(async () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    const ac = new AbortController();
    abortControllerRef.current = ac;

    try {
      const stream = await CameraEngine.requestStream(state.facingMode, { signal: ac.signal });

      // If unmounted or cancelled while getUserMedia was resolving (late stream arrival):
      if (!isMountedRef.current || ac.signal.aborted) {
        CameraEngine.stopTracks(stream);
        return;
      }

      if (activeStreamRef.current && activeStreamRef.current !== stream) {
        CameraEngine.stopTracks(activeStreamRef.current);
      }
      activeStreamRef.current = stream;

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }

      const capabilities = CameraEngine.getTrackCapabilities(stream);
      const initialZoom = capabilities.zoom ? Math.max(capabilities.zoom.min, 1) : 1;

      setState(prev => ({
        ...prev,
        hasPermission: true,
        status: 'GRANTED',
        stream,
        capabilities,
        torchOn: false,
        zoom: initialZoom,
        liveMetrics: null
      }));
    } catch (err: any) {
      if (ac.signal.aborted || !isMountedRef.current) {
        return;
      }
      console.warn("Camera permission denied or not available", err);
      const mappedStatus = CameraEngine.mapAcquisitionError(err);
      setState(prev => ({
        ...prev,
        hasPermission: false,
        status: mappedStatus,
        capabilities: DEFAULT_CAPABILITIES,
        torchOn: false
      }));
    }
  }, [state.facingMode]);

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

  // Periodic lightweight live frame quality monitor (lighting & blur) while camera is active
  useEffect(() => {
    if (state.status !== 'GRANTED' || !state.stream) return;

    const timer = setInterval(() => {
      if (!isMountedRef.current || !videoRef.current) return;
      const metrics = CameraEngine.analyzeVideoFrame(videoRef.current);
      if (metrics) {
        setState(prev => ({ ...prev, liveMetrics: metrics }));
      }
    }, 750);

    return () => clearInterval(timer);
  }, [state.status, state.stream]);

  const toggleTorch = useCallback(async (): Promise<boolean> => {
    if (!activeStreamRef.current || !state.capabilities.torch) return false;
    const nextTorch = !state.torchOn;
    const applied = await CameraEngine.setTorch(activeStreamRef.current, nextTorch);
    if (applied && isMountedRef.current) {
      setState(prev => ({ ...prev, torchOn: nextTorch }));
    }
    return applied;
  }, [state.capabilities.torch, state.torchOn]);

  const setZoomLevel = useCallback(async (nextZoom: number): Promise<boolean> => {
    if (!activeStreamRef.current || !state.capabilities.zoom) return false;
    const clamped = Math.max(
      state.capabilities.zoom.min,
      Math.min(state.capabilities.zoom.max, nextZoom)
    );
    const applied = await CameraEngine.setZoom(activeStreamRef.current, clamped);
    if (applied && isMountedRef.current) {
      setState(prev => ({ ...prev, zoom: clamped }));
    }
    return applied;
  }, [state.capabilities.zoom]);

  const toggleCameraType = useCallback(() => {
    if (activeStreamRef.current) {
      CameraEngine.stopTracks(activeStreamRef.current);
      activeStreamRef.current = null;
    }
    setState(prev => ({
      ...prev,
      stream: null,
      capabilities: DEFAULT_CAPABILITIES,
      torchOn: false,
      zoom: 1,
      liveMetrics: null,
      facingMode: prev.facingMode === 'user' ? 'environment' : 'user'
    }));
  }, []);

  // Automatically re-acquire stream when facingMode changes after initial grant
  const prevFacingModeRef = useRef(state.facingMode);
  useEffect(() => {
    if (prevFacingModeRef.current !== state.facingMode) {
      prevFacingModeRef.current = state.facingMode;
      requestPermissions();
    }
  }, [state.facingMode, requestPermissions]);

  const takePicture = useCallback(async (options?: CameraEngineOptions): Promise<ProcessedImageResult | null> => {
    if (state.isProcessing || !videoRef.current) return null;

    try {
      setState(prev => ({ ...prev, isProcessing: true }));
      const result = await CameraEngine.captureFromVideo(videoRef.current, options);
      return result;
    } catch (error) {
      console.error("[useCameraEngine] Error taking picture:", error);
      throw error;
    } finally {
      if (isMountedRef.current) {
        setState(prev => ({ ...prev, isProcessing: false }));
      }
    }
  }, [state.isProcessing]);

  const pickFromGallery = useCallback(async (options?: CameraEngineOptions): Promise<ProcessedImageResult | null> => {
    if (state.isProcessing) return null;

    try {
      setState(prev => ({ ...prev, isProcessing: true }));
      const result = await CameraEngine.pickFromGallery(options);
      return result;
    } catch (error) {
      console.error("[useCameraEngine] Error picking from gallery:", error);
      throw error;
    } finally {
      if (isMountedRef.current) {
        setState(prev => ({ ...prev, isProcessing: false }));
      }
    }
  }, [state.isProcessing]);

  return {
    videoRef,
    state,
    requestPermissions,
    toggleCameraType,
    toggleTorch,
    setZoomLevel,
    takePicture,
    pickFromGallery
  };
}

export { CameraSession } from './CameraEngine';
