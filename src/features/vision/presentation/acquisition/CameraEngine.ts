import { ImageQualityValidator } from '../../data/processing/ImageQualityValidator';
import { getAdaptiveCaptureProfile } from '../../../../lib/networkProfile';

export const MAX_UPLOAD_EDGE = 1024;
export const DEFAULT_UPLOAD_JPEG_QUALITY = 0.75;

/**
 * Computes aspect-ratio-preserving dimensions capped at maxEdge (default 1024px)
 * on the longest edge so uploads stay lightweight on 3G/4G connections.
 */
export function computeCompressedDimensions(
  width: number,
  height: number,
  maxEdge: number = MAX_UPLOAD_EDGE
): { width: number; height: number } {
  const safeW = Number.isFinite(width) && width > 0 ? width : 1;
  const safeH = Number.isFinite(height) && height > 0 ? height : 1;
  const limit = Number.isFinite(maxEdge) && maxEdge > 0 ? Math.min(maxEdge, MAX_UPLOAD_EDGE) : MAX_UPLOAD_EDGE;
  const longest = Math.max(safeW, safeH);
  if (longest <= limit) {
    return { width: Math.round(safeW), height: Math.round(safeH) };
  }
  const ratio = limit / longest;
  return {
    width: Math.max(1, Math.round(safeW * ratio)),
    height: Math.max(1, Math.round(safeH * ratio))
  };
}

export interface ProcessedImageResult {
  image: string; // Base64 Data URL
  width: number;
  height: number;
  orientation: number;
  quality: number;
  blurScore: number;
  brightnessScore: number;
  estimatedBytes?: number;
  captureTier?: 'offline' | 'weak' | 'moderate' | 'good';
}

export interface CameraHardwareCapabilities {
  torch: boolean;
  zoom: { min: number; max: number; step: number } | null;
  focusMode: boolean;
  exposureCompensation?: { min: number; max: number; step: number } | null;
  pointsOfInterest?: boolean;
}

export interface LiveFrameMetrics {
  brightness: number;
  blurScore: number;
  isTooDark: boolean;
  isTooBright: boolean;
  isBlurry: boolean;
  isReady: boolean;
}

export interface CameraEngineOptions {
  targetWidth?: number;
  targetHeight?: number;
  compressQuality?: number;
  checkQuality?: boolean;
  /** When > 1, captures a rapid burst of frames and picks the sharpest/best-exposed one. */
  burstCount?: number;
  /** Delay between burst frames in ms (default 65ms). */
  burstIntervalMs?: number;
}

export interface CameraEngineLifecycleCallbacks {
  onStatusChange?: (status: 'INITIAL' | 'UNAVAILABLE' | 'DENIED' | 'GRANTED', hasPermission: boolean | null) => void;
  onStream?: (stream: MediaStream | null) => void;
}

export class CameraSession {
  public status: 'INITIAL' | 'UNAVAILABLE' | 'DENIED' | 'GRANTED' = 'INITIAL';
  public hasPermission: boolean | null = null;
  public stream: MediaStream | null = null;
  public isMounted: boolean = true;
  private abortController: AbortController | null = null;
  private callbacks?: CameraEngineLifecycleCallbacks;

  constructor(callbacks?: CameraEngineLifecycleCallbacks) {
    this.callbacks = callbacks;
  }

  public async start(facingMode: 'user' | 'environment' = 'environment'): Promise<MediaStream | null> {
    if (this.abortController) {
      this.abortController.abort();
    }
    const ac = new AbortController();
    this.abortController = ac;

    try {
      const stream = await CameraEngine.requestStream(facingMode, { signal: ac.signal });

      // Late stream resolving after unmount or cancellation:
      if (!this.isMounted || ac.signal.aborted) {
        CameraEngine.stopTracks(stream);
        return null;
      }

      if (this.stream && this.stream !== stream) {
        CameraEngine.stopTracks(this.stream);
      }
      this.stream = stream;
      this.status = 'GRANTED';
      this.hasPermission = true;
      this.callbacks?.onStatusChange?.('GRANTED', true);
      this.callbacks?.onStream?.(stream);
      return stream;
    } catch (err: any) {
      if (!this.isMounted || ac.signal.aborted) {
        return null;
      }
      this.status = CameraEngine.mapAcquisitionError(err);
      this.hasPermission = false;
      this.callbacks?.onStatusChange?.(this.status, false);
      throw err;
    }
  }

  public unmount(): void {
    this.isMounted = false;
    if (this.abortController) {
      this.abortController.abort();
    }
    if (this.stream) {
      CameraEngine.stopTracks(this.stream);
      this.stream = null;
      this.callbacks?.onStream?.(null);
    }
  }
}

export class CameraEngine {
  public static async requestStream(
    facingMode: 'user' | 'environment' = 'environment',
    options?: { signal?: AbortSignal }
  ): Promise<MediaStream> {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      const err = new Error("getUserMedia is not supported or not available in this environment.");
      (err as any).name = 'NotFoundError';
      throw err;
    }

    if (options?.signal?.aborted) {
      const err = new Error("Camera request aborted");
      (err as any).name = 'AbortError';
      throw err;
    }

    let stream: MediaStream;
    try {
      // Request crisp framing constraints first; gracefully fall back to simple facingMode on restricted devices
      stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: facingMode },
          width: { ideal: 1280 },
          height: { ideal: 960 }
        },
        audio: false
      });
    } catch (err: any) {
      if (options?.signal?.aborted) {
        const abortErr = new Error("Camera request aborted");
        (abortErr as any).name = 'AbortError';
        throw abortErr;
      }
      if (err && (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError')) {
        throw err;
      }
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode }
      });
    }

    if (options?.signal?.aborted) {
      this.stopTracks(stream);
      const err = new Error("Camera request aborted");
      (err as any).name = 'AbortError';
      throw err;
    }

    // Attempt to enable continuous autofocus / auto-exposure when the hardware track supports it
    await this.enableOptimalFocus(stream);

    if (options?.signal?.aborted) {
      this.stopTracks(stream);
      const err = new Error("Camera request aborted");
      (err as any).name = 'AbortError';
      throw err;
    }

    return stream;
  }

  public static getTrackCapabilities(stream: MediaStream | null | undefined): CameraHardwareCapabilities {
    const empty: CameraHardwareCapabilities = {
      torch: false,
      zoom: null,
      focusMode: false,
      exposureCompensation: null,
      pointsOfInterest: false
    };
    if (!stream || typeof stream.getVideoTracks !== 'function') return empty;
    const track = stream.getVideoTracks()[0];
    if (!track || typeof track.getCapabilities !== 'function') return empty;

    try {
      const caps = track.getCapabilities() as any;
      const torch = Boolean(caps?.torch);
      const zoom =
        caps?.zoom &&
        typeof caps.zoom.min === 'number' &&
        typeof caps.zoom.max === 'number' &&
        caps.zoom.max > caps.zoom.min
          ? {
              min: caps.zoom.min,
              max: Math.min(caps.zoom.max, 4),
              step: typeof caps.zoom.step === 'number' && caps.zoom.step > 0 ? caps.zoom.step : 0.1
            }
          : null;
      const focusMode =
        Array.isArray(caps?.focusMode) && caps.focusMode.includes('continuous');
      const exposureCompensation =
        caps?.exposureCompensation &&
        typeof caps.exposureCompensation.min === 'number' &&
        typeof caps.exposureCompensation.max === 'number' &&
        caps.exposureCompensation.max > caps.exposureCompensation.min
          ? {
              min: caps.exposureCompensation.min,
              max: caps.exposureCompensation.max,
              step:
                typeof caps.exposureCompensation.step === 'number' && caps.exposureCompensation.step > 0
                  ? caps.exposureCompensation.step
                  : 0.5
            }
          : null;
      const pointsOfInterest = Boolean(
        caps?.pointsOfInterest ||
        (Array.isArray(caps?.focusMode) && (caps.focusMode.includes('single-shot') || caps.focusMode.includes('manual')))
      );

      return { torch, zoom, focusMode, exposureCompensation, pointsOfInterest };
    } catch {
      return empty;
    }
  }

  public static async enableOptimalFocus(stream: MediaStream | null | undefined): Promise<void> {
    if (!stream || typeof stream.getVideoTracks !== 'function') return;
    const track = stream.getVideoTracks()[0];
    if (!track || typeof track.getCapabilities !== 'function' || typeof track.applyConstraints !== 'function') {
      return;
    }

    try {
      const caps = track.getCapabilities() as any;
      const advanced: Record<string, any> = {};
      if (Array.isArray(caps?.focusMode) && caps.focusMode.includes('continuous')) {
        advanced.focusMode = 'continuous';
      }
      if (Array.isArray(caps?.exposureMode) && caps.exposureMode.includes('continuous')) {
        advanced.exposureMode = 'continuous';
      }
      if (Object.keys(advanced).length > 0) {
        await track.applyConstraints({ advanced: [advanced] } as any);
      }
    } catch {
      // Non-fatal: device does not accept advanced focus/exposure constraints
    }
  }

  public static async setTorch(stream: MediaStream | null | undefined, enabled: boolean): Promise<boolean> {
    if (!stream || typeof stream.getVideoTracks !== 'function') return false;
    const track = stream.getVideoTracks()[0];
    if (!track || (track as any).readyState === 'ended' || typeof track.applyConstraints !== 'function') return false;

    const caps = this.getTrackCapabilities(stream);
    if (!caps.torch) return false;

    try {
      await track.applyConstraints({
        advanced: [{ torch: enabled }]
      } as any);
      return true;
    } catch (err) {
      console.warn('[CameraEngine] Failed to toggle torch:', err);
      return false;
    }
  }

  public static async setZoom(stream: MediaStream | null | undefined, zoomValue: number): Promise<boolean> {
    if (!stream || typeof stream.getVideoTracks !== 'function') return false;
    const track = stream.getVideoTracks()[0];
    if (!track || (track as any).readyState === 'ended' || typeof track.applyConstraints !== 'function') return false;

    const caps = this.getTrackCapabilities(stream);
    if (!caps.zoom) return false;

    const clamped = Math.max(caps.zoom.min, Math.min(caps.zoom.max, zoomValue));
    try {
      await track.applyConstraints({
        advanced: [{ zoom: clamped }]
      } as any);
      return true;
    } catch (err) {
      console.warn('[CameraEngine] Failed to apply zoom:', err);
      return false;
    }
  }

  public static async setExposureCompensation(
    stream: MediaStream | null | undefined,
    value: number
  ): Promise<boolean> {
    if (!stream || typeof stream.getVideoTracks !== 'function') return false;
    const track = stream.getVideoTracks()[0];
    if (!track || (track as any).readyState === 'ended' || typeof track.applyConstraints !== 'function') return false;

    const caps = this.getTrackCapabilities(stream);
    if (!caps.exposureCompensation) return false;

    const clamped = Math.max(
      caps.exposureCompensation.min,
      Math.min(caps.exposureCompensation.max, value)
    );
    try {
      await track.applyConstraints({
        advanced: [{ exposureCompensation: clamped }]
      } as any);
      return true;
    } catch (err) {
      console.warn('[CameraEngine] Failed to apply exposure compensation:', err);
      return false;
    }
  }

  private static focusRestoreTimer: ReturnType<typeof setTimeout> | null = null;

  /**
   * Requests tap-to-focus at normalized coordinates (0..1, 0..1) on supported hardware tracks,
   * and restores continuous autofocus afterward so moving the phone re-focuses naturally.
   */
  public static async focusAtPoint(
    stream: MediaStream | null | undefined,
    normX: number,
    normY: number
  ): Promise<boolean> {
    if (!stream || typeof stream.getVideoTracks !== 'function') return false;
    const track = stream.getVideoTracks()[0];
    if (!track || (track as any).readyState === 'ended' || typeof track.applyConstraints !== 'function') return false;

    const x = Math.max(0, Math.min(1, Number.isFinite(normX) ? normX : 0.5));
    const y = Math.max(0, Math.min(1, Number.isFinite(normY) ? normY : 0.5));

    if (this.focusRestoreTimer !== null) {
      clearTimeout(this.focusRestoreTimer);
      this.focusRestoreTimer = null;
    }

    const scheduleContinuousRestore = () => {
      try {
        const caps = typeof track.getCapabilities === 'function' ? (track.getCapabilities() as any) : null;
        if (Array.isArray(caps?.focusMode) && caps.focusMode.includes('continuous')) {
          this.focusRestoreTimer = setTimeout(() => {
            this.focusRestoreTimer = null;
            if ((track as any).readyState !== 'ended') {
              void track.applyConstraints({ advanced: [{ focusMode: 'continuous' }] } as any).catch(() => {});
            }
          }, 3500);
          (this.focusRestoreTimer as any)?.unref?.();
        }
      } catch {
        // Ignore
      }
    };

    try {
      await track.applyConstraints({
        advanced: [{ pointsOfInterest: [{ x, y }], focusMode: 'single-shot' }]
      } as any);
      scheduleContinuousRestore();
      return true;
    } catch {
      try {
        await track.applyConstraints({
          advanced: [{ pointsOfInterest: [{ x, y }] }]
        } as any);
        return true;
      } catch {
        return false;
      }
    }
  }

  private static sampleCanvas: HTMLCanvasElement | null = null;

  public static analyzeCanvasSource(
    source: HTMLVideoElement | HTMLCanvasElement,
    sourceWidth: number,
    sourceHeight: number
  ): LiveFrameMetrics | null {
    if (typeof document === 'undefined' || sourceWidth <= 0 || sourceHeight <= 0) {
      return null;
    }
    try {
      const sampleWidth = 96;
      const sampleHeight = Math.max(48, Math.round((sourceHeight / sourceWidth) * sampleWidth));
      if (!this.sampleCanvas) {
        this.sampleCanvas = document.createElement('canvas');
      }
      const canvas = this.sampleCanvas;
      if (canvas.width !== sampleWidth) canvas.width = sampleWidth;
      if (canvas.height !== sampleHeight) canvas.height = sampleHeight;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return null;

      ctx.drawImage(source, 0, 0, sampleWidth, sampleHeight);
      const imageData = ctx.getImageData(0, 0, sampleWidth, sampleHeight);

      const brightness = ImageQualityValidator.calculateBrightness(
        imageData.data,
        sampleWidth,
        sampleHeight
      );
      const blurScore = ImageQualityValidator.calculateBlur(
        imageData.data,
        sampleWidth,
        sampleHeight
      );

      const isTooDark = brightness < 52;
      const isTooBright = brightness > 235;
      const isBlurry = blurScore < 65;

      return {
        brightness: Math.round(brightness),
        blurScore: Math.round(blurScore),
        isTooDark,
        isTooBright,
        isBlurry,
        isReady: !isTooDark && !isTooBright && !isBlurry
      };
    } catch {
      return null;
    }
  }

  /**
   * Samples a lightweight 96px frame directly from the live video element to measure
   * real-time lighting and sharpness before the user captures a meal photo.
   * Reuses a cached offscreen canvas to avoid GC churn during live polling.
   */
  public static analyzeVideoFrame(videoEl: HTMLVideoElement | null): LiveFrameMetrics | null {
    if (
      !videoEl ||
      typeof document === 'undefined' ||
      videoEl.videoWidth === 0 ||
      videoEl.videoHeight === 0 ||
      videoEl.readyState < 2
    ) {
      return null;
    }
    return this.analyzeCanvasSource(videoEl, videoEl.videoWidth, videoEl.videoHeight);
  }

  public static stopTracks(stream: MediaStream | null | undefined): void {
    if (!stream) return;
    try {
      const tracks = typeof stream.getTracks === 'function' ? stream.getTracks() : [];
      for (const track of tracks) {
        if (track && typeof track.stop === 'function') {
          track.stop();
        }
      }
    } catch (err) {
      console.warn('Error stopping media stream tracks:', err);
    }
  }

  public static mapAcquisitionError(err: any): 'DENIED' | 'UNAVAILABLE' {
    if (err && (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError')) {
      return 'DENIED';
    }
    return 'UNAVAILABLE';
  }

  private static async resizeImage(
    dataUrl: string,
    targetWidth: number,
    compressQuality: number
  ): Promise<{ uri: string; width: number; height: number }> {
    const cappedMaxEdge = Math.min(Math.max(1, targetWidth || MAX_UPLOAD_EDGE), MAX_UPLOAD_EDGE);
    const safeQuality = Math.max(0.4, Math.min(0.95, compressQuality || DEFAULT_UPLOAD_JPEG_QUALITY));

    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        const naturalW = img.naturalWidth || img.width;
        const naturalH = img.naturalHeight || img.height;
        const { width: newWidth, height: newHeight } = computeCompressedDimensions(
          naturalW,
          naturalH,
          cappedMaxEdge
        );

        const canvas = document.createElement('canvas');
        canvas.width = newWidth;
        canvas.height = newHeight;

        const ctx = canvas.getContext('2d');
        if (!ctx) return reject("No canvas context");

        // Modern browsers honor EXIF orientation automatically when drawing <img> onto <canvas>
        ctx.drawImage(img, 0, 0, newWidth, newHeight);
        const uri = canvas.toDataURL('image/jpeg', safeQuality);
        resolve({ uri, width: newWidth, height: newHeight });
      };
      img.onerror = reject;
      img.src = dataUrl;
    });
  }

  public static async processRawImage(
    dataUrl: string,
    width: number,
    height: number,
    options?: CameraEngineOptions
  ): Promise<ProcessedImageResult> {
    const adaptive = getAdaptiveCaptureProfile();
    const requestedEdge = options?.targetWidth ?? adaptive.targetWidth ?? MAX_UPLOAD_EDGE;
    const targetWidth = Math.min(requestedEdge, MAX_UPLOAD_EDGE);
    const compressQuality =
      options?.compressQuality ??
      Math.min(adaptive.compressQuality ?? DEFAULT_UPLOAD_JPEG_QUALITY, DEFAULT_UPLOAD_JPEG_QUALITY);
    const checkQuality = options?.checkQuality ?? true;

    const processedImage = await this.resizeImage(dataUrl, targetWidth, compressQuality);

    let qualityStats = { blurScore: 1000, brightnessScore: 120, quality: 1.0 };

    if (checkQuality) {
      qualityStats = await ImageQualityValidator.analyzeImage(processedImage.uri);
    }

    const base64Part = processedImage.uri.split(',')[1] || '';
    const estimatedBytes = Math.round((base64Part.length * 3) / 4);

    return {
      image: processedImage.uri,
      width: processedImage.width,
      height: processedImage.height,
      orientation: 0,
      quality: qualityStats.quality,
      blurScore: qualityStats.blurScore,
      brightnessScore: qualityStats.brightnessScore,
      estimatedBytes,
      captureTier: adaptive.tier
    };
  }

  /**
   * Scores a candidate live frame for best-shot selection (higher = sharper & better exposed).
   */
  public static scoreFrameForBurst(metrics: LiveFrameMetrics | null): number {
    if (!metrics) return 0;
    const sharpnessPart = Math.min(200, Math.max(0, metrics.blurScore));
    // Ideal brightness around 125; penalize under- or over-exposure
    const brightnessPenalty = Math.abs(metrics.brightness - 125) * 0.6;
    const readyBonus = metrics.isReady ? 40 : 0;
    return sharpnessPart - brightnessPenalty + readyBonus;
  }

  public static async captureFromVideo(
    videoEl: HTMLVideoElement,
    options?: CameraEngineOptions & { signal?: AbortSignal }
  ): Promise<ProcessedImageResult> {
    if (videoEl.videoWidth === 0 || videoEl.videoHeight === 0) {
      let attempts = 0;
      while ((videoEl.videoWidth === 0 || videoEl.videoHeight === 0) && attempts < 40) {
        if (options?.signal?.aborted) {
          throw new Error('Capture cancelled');
        }
        await new Promise(resolve => setTimeout(resolve, 50));
        attempts++;
      }
      if (videoEl.videoWidth === 0 || videoEl.videoHeight === 0) {
        throw new Error('Video has no dimensions yet, camera is still starting...');
      }
    }

    const adaptive = getAdaptiveCaptureProfile();
    const requestedEdge = options?.targetWidth ?? adaptive.targetWidth ?? MAX_UPLOAD_EDGE;
    const cappedMaxEdge = Math.min(Math.max(1, requestedEdge), MAX_UPLOAD_EDGE);
    const compressQuality = Math.max(
      0.4,
      Math.min(
        0.95,
        options?.compressQuality ??
          Math.min(adaptive.compressQuality ?? DEFAULT_UPLOAD_JPEG_QUALITY, DEFAULT_UPLOAD_JPEG_QUALITY)
      )
    );
    const { width: targetW, height: targetH } = computeCompressedDimensions(
      videoEl.videoWidth,
      videoEl.videoHeight,
      cappedMaxEdge
    );

    const burstCount = Math.max(1, Math.min(5, Math.floor(options?.burstCount ?? 1)));
    const burstIntervalMs = Math.max(20, Math.min(200, Math.floor(options?.burstIntervalMs ?? 65)));

    const workCanvas = document.createElement('canvas');
    workCanvas.width = targetW;
    workCanvas.height = targetH;
    const workCtx = workCanvas.getContext('2d');
    if (!workCtx) throw new Error('Could not get canvas context');

    const bestCanvas = burstCount > 1 ? document.createElement('canvas') : workCanvas;
    if (burstCount > 1) {
      bestCanvas.width = targetW;
      bestCanvas.height = targetH;
    }
    const bestCtx = burstCount > 1 ? bestCanvas.getContext('2d') : workCtx;

    let bestMetrics: LiveFrameMetrics | null = null;
    let bestScore = -Infinity;

    const waitNextFrame = async () => {
      const rVfc = (videoEl as any).requestVideoFrameCallback;
      if (typeof rVfc === 'function') {
        await Promise.race([
          new Promise<void>(resolve => rVfc.call(videoEl, () => resolve())),
          new Promise<void>(resolve => setTimeout(resolve, burstIntervalMs))
        ]);
      } else {
        await new Promise<void>(resolve => setTimeout(resolve, burstIntervalMs));
      }
    };

    for (let i = 0; i < burstCount; i++) {
      if (options?.signal?.aborted) {
        throw new Error('Capture cancelled');
      }
      workCtx.drawImage(videoEl, 0, 0, targetW, targetH);
      // Score the exact frozen workCanvas frame (eliminates live-video skew and 4x JPEG decode)
      const metrics = this.analyzeCanvasSource(workCanvas, targetW, targetH);
      const score = burstCount > 1 ? this.scoreFrameForBurst(metrics) : 1;

      if (bestMetrics === null || score > bestScore) {
        bestScore = score;
        bestMetrics = metrics;
        if (burstCount > 1 && bestCtx && bestCanvas !== workCanvas) {
          bestCtx.drawImage(workCanvas, 0, 0);
        }
      }

      if (i < burstCount - 1) {
        await waitNextFrame();
      }
    }

    const finalUri = bestCanvas.toDataURL('image/jpeg', compressQuality);
    const base64Part = finalUri.split(',')[1] || '';
    const estimatedBytes = Math.round((base64Part.length * 3) / 4);

    let quality = 1.0;
    if (bestMetrics) {
      if (bestMetrics.isTooDark || bestMetrics.isTooBright) quality -= 0.3;
      if (bestMetrics.isBlurry) quality -= 0.4;
      quality = Math.max(0, Math.min(1.0, quality));
    }

    return {
      image: finalUri,
      width: targetW,
      height: targetH,
      orientation: 0,
      quality,
      blurScore: bestMetrics?.blurScore ?? 500,
      brightnessScore: bestMetrics?.brightness ?? 120,
      estimatedBytes,
      captureTier: adaptive.tier
    };
  }

  public static async pickFromGallery(
    options?: CameraEngineOptions
  ): Promise<ProcessedImageResult | null> {
    return new Promise((resolve) => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = 'image/*';

      let settled = false;
      let focusFallbackTimer: ReturnType<typeof setTimeout> | null = null;

      const finish = (value: ProcessedImageResult | null) => {
        if (settled) return;
        settled = true;
        if (focusFallbackTimer !== null) {
          clearTimeout(focusFallbackTimer);
          focusFallbackTimer = null;
        }
        if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
          window.removeEventListener('focus', onWindowFocus);
        }
        input.removeEventListener('cancel', onCancel);
        resolve(value);
      };

      const onCancel = () => {
        finish(null);
      };

      const onWindowFocus = () => {
        if (settled) return;
        if (focusFallbackTimer !== null) {
          clearTimeout(focusFallbackTimer);
        }
        focusFallbackTimer = setTimeout(() => {
          if (!settled && (!input.files || input.files.length === 0)) {
            finish(null);
          }
        }, 1200);
      };

      input.addEventListener('cancel', onCancel, { once: true });
      if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
        window.addEventListener('focus', onWindowFocus);
      }

      input.onchange = (e: Event) => {
        if (focusFallbackTimer !== null) {
          clearTimeout(focusFallbackTimer);
          focusFallbackTimer = null;
        }
        const file = (e.target as HTMLInputElement).files?.[0];
        if (!file) return finish(null);

        const processImgSource = (src: string, revoke?: () => void) => {
          const img = new Image();
          img.onload = async () => {
            try {
              const processed = await this.processRawImage(src, img.width, img.height, options);
              finish(processed);
            } catch {
              finish(null);
            } finally {
              revoke?.();
            }
          };
          img.onerror = () => {
            revoke?.();
            finish(null);
          };
          img.src = src;
        };

        if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
          try {
            const objUrl = URL.createObjectURL(file);
            processImgSource(objUrl, () => URL.revokeObjectURL(objUrl));
            return;
          } catch {
            // Fall through to FileReader
          }
        }

        const reader = new FileReader();
        reader.onerror = () => finish(null);
        reader.onabort = () => finish(null);
        reader.onload = (re) => {
          const dataUrl = re.target?.result as string;
          if (!dataUrl) return finish(null);
          processImgSource(dataUrl);
        };
        reader.readAsDataURL(file);
      };
      input.click();
    });
  }
}
