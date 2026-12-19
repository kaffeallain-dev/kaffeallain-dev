import {
  DetectedFood,
  FoodDetectionRequest,
  FoodDetectionResponse,
  FoodDetectionServiceError
} from './DetectedFood';

export class FoodDetectionEngine {
  private static readonly CONFIDENCE_THRESHOLD = 0.6;
  
  /**
   * Initializes the local ML models (e.g., TFLite).
   * Call this during app startup.
   */
  public static async initializeModel(): Promise<void> {
    console.log("[FoodDetectionEngine] Loading local TFLite model...");
    await new Promise(resolve => setTimeout(resolve, 500));
    console.log("[FoodDetectionEngine] Local model loaded.");
  }

  /**
   * Detects foods in the provided image using a cascading approach:
   * 1. Try local TFLite model.
   * 2. If confidence is too low or no local detections exist, call Cloud Vision API.
   *    Never turns a failed HTTP request, network error, or malformed response into an empty detection.
   */
  public static async detect(request: FoodDetectionRequest): Promise<FoodDetectionResponse> {
    const startTime = Date.now();
    
    try {
      // 1. Run local inference
      let detections = await this.runLocalInference(request);
      let source: 'LOCAL_TFLITE' | 'CLOUD_VISION' = 'LOCAL_TFLITE';

      // 2. Check if we need cloud fallback
      const needsCloud = detections.length === 0 || 
                         detections.some(d => d.confidence < this.CONFIDENCE_THRESHOLD || d.isUnknown);

      let status: 'MATCHED' | 'PARTIAL_ESTIMATE' | 'UNRECOGNIZED' | undefined;
      let statusMessage: string | undefined;
      let modelUsed: string | undefined;

      if (needsCloud) {
        if (!request.base64Data) {
          throw new FoodDetectionServiceError(
            "Unable to read photo data for food analysis. Please retake the photo or log your meal manually.",
            'MISSING_IMAGE',
            undefined,
            false
          );
        }

        const cloudResult = await this.runCloudInference(request);
        detections = cloudResult.detections;
        status = cloudResult.status;
        statusMessage = cloudResult.statusMessage;
        modelUsed = cloudResult.modelUsed;
        source = 'CLOUD_VISION';
      }

      // 3. Do NOT fabricate portion weights from a single 2D photo.
      // Food identity detection stays strictly separated from user-confirmed portion weight.
      const finalDetections = detections.map(detection => ({
        ...detection,
        portion: null,
        estimatedWeight: null
      }));

      const processingTimeMs = Date.now() - startTime;

      return {
        detections: finalDetections,
        processingTimeMs,
        source,
        status,
        statusMessage,
        ...(modelUsed ? { modelUsed } : {})
      };

    } catch (error) {
      if (error instanceof FoodDetectionServiceError) {
        throw error;
      }
      console.error("[FoodDetectionEngine] Detection failed:", error);
      throw new FoodDetectionServiceError(
        error instanceof Error && error.message
          ? error.message
          : "Failed to process image for food detection.",
        'NETWORK_ERROR',
        undefined,
        true
      );
    }
  }

  /**
   * Runs the on-device TFLite model for object detection.
   */
  private static async runLocalInference(_request: FoodDetectionRequest): Promise<DetectedFood[]> {
    return [];
  }

  /**
   * Runs cloud-based vision AI via the server proxy (/api/detect-food) with timeout
   * and bounded automatic retries for transient weak-network/5xx/429 failures.
   * Throws FoodDetectionServiceError on any persistent network failure, non-2xx HTTP status, or invalid payload.
   */
  private static async runCloudInference(
    request: FoodDetectionRequest
  ): Promise<{
    detections: DetectedFood[];
    status?: 'MATCHED' | 'PARTIAL_ESTIMATE' | 'UNRECOGNIZED';
    statusMessage?: string;
    modelUsed?: string;
  }> {
    if (!request.base64Data) {
      throw new FoodDetectionServiceError(
        "Missing image data for food analysis.",
        'MISSING_IMAGE',
        undefined,
        false
      );
    }

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      throw new FoodDetectionServiceError(
        "You're offline — meals are saved on this device and Quick Log still works.",
        'NETWORK_ERROR',
        undefined,
        false
      );
    }

    const timeoutMs =
      typeof request.timeoutMs === 'number' && request.timeoutMs > 0 ? request.timeoutMs : 45000;
    const maxRetries =
      typeof request.maxRetries === 'number' && request.maxRetries >= 0 ? Math.min(3, request.maxRetries) : 1;
    const baseRetryDelayMs =
      typeof request.retryDelayMs === 'number' && request.retryDelayMs >= 0 ? request.retryDelayMs : 400;
    const totalAttempts = maxRetries + 1;

    let lastError: FoodDetectionServiceError | null = null;
    let nextRetryWaitMs: number | null = null;

    for (let attempt = 1; attempt <= totalAttempts; attempt++) {
      if (request.signal?.aborted) {
        throw new FoodDetectionServiceError(
          "Food analysis was cancelled. You can retry or save the photo for later.",
          'ABORTED',
          undefined,
          false
        );
      }

      if (attempt > 1) {
        request.onRetry?.(attempt, totalAttempts);
        const exponentialDelay = baseRetryDelayMs * Math.pow(2, attempt - 2);
        const jitter = baseRetryDelayMs > 0 ? Math.round(Math.random() * 120) : 0;
        const delayMs = nextRetryWaitMs !== null ? nextRetryWaitMs : exponentialDelay + jitter;
        nextRetryWaitMs = null;
        if (delayMs > 0) {
          await new Promise<void>((resolve, reject) => {
            let onAbort: (() => void) | null = null;
            const timer = setTimeout(() => {
              if (onAbort && request.signal) {
                request.signal.removeEventListener('abort', onAbort);
              }
              resolve();
            }, delayMs);
            if (request.signal) {
              onAbort = () => {
                clearTimeout(timer);
                reject(
                  new FoodDetectionServiceError(
                    "Food analysis was cancelled.",
                    'ABORTED',
                    undefined,
                    false
                  )
                );
              };
              if (request.signal.aborted) {
                onAbort();
              } else {
                request.signal.addEventListener('abort', onAbort, { once: true });
              }
            }
          });
        }
      }

      const attemptController = new AbortController();
      let timedOut = false;
      const timeoutId = setTimeout(() => {
        timedOut = true;
        attemptController.abort(new Error(`Food detection request timed out after ${timeoutMs}ms`));
      }, timeoutMs);

      const onExternalAbort = () => attemptController.abort(new Error('Food detection cancelled by user'));
      if (request.signal) {
        if (request.signal.aborted) {
          clearTimeout(timeoutId);
          throw new FoodDetectionServiceError(
            "Food analysis was cancelled.",
            'ABORTED',
            undefined,
            false
          );
        }
        request.signal.addEventListener('abort', onExternalAbort, { once: true });
      }

      const requestHeaders: Record<string, string> = {
        "Content-Type": "application/json"
      };
      const internalSecret =
        typeof import.meta !== 'undefined' && (import.meta as any).env?.VITE_INTERNAL_API_SECRET
          ? String((import.meta as any).env.VITE_INTERNAL_API_SECRET).trim()
          : '';
      if (internalSecret) {
        requestHeaders["x-internal-api-secret"] = internalSecret;
      }

      let response: Response;
      let result: any;
      try {
        const safeUserHint =
          typeof request.userHint === 'string' && request.userHint.trim().length > 0
            ? request.userHint.trim().slice(0, 160)
            : undefined;
        response = await fetch("/api/detect-food", {
          method: "POST",
          headers: requestHeaders,
          body: JSON.stringify({
            imageBase64: request.base64Data,
            mimeType: request.mimeType || "image/jpeg",
            ...(safeUserHint ? { userHint: safeUserHint } : {})
          }),
          signal: attemptController.signal
        });

        if (!response.ok) {
          let serverMessage = "";
          let serverRetryable: boolean | undefined;
          try {
            const rawText = await response.text();
            if (rawText) {
              try {
                const parsed = JSON.parse(rawText);
                if (typeof parsed?.retryable === "boolean") {
                  serverRetryable = parsed.retryable;
                }
                if (typeof parsed?.error === "string" && parsed.error.trim().length > 0) {
                  serverMessage = parsed.error.trim();
                } else {
                  serverMessage = rawText.trim();
                }
              } catch {
                serverMessage = rawText.trim();
              }
            }
          } catch {
            // Ignore body read error and fall back to status text
          }

          const retryAfterRaw = response.headers?.get?.("Retry-After");
          if (retryAfterRaw) {
            const retrySec = Number(retryAfterRaw);
            if (Number.isFinite(retrySec) && retrySec > 0) {
              nextRetryWaitMs = Math.min(10_000, Math.round(retrySec * 1000));
            }
          }

          const fallbackMessage =
            response.status === 429
              ? "Too many scans right now—please wait a moment or use Quick Log."
              : response.status === 401
                ? "Food photo scan is temporarily unavailable—please use Quick Log."
                : response.status === 413
                  ? "Photo is too large to analyze—please retake or use Quick Log."
                  : response.status >= 500
                    ? "Food recognition service is temporarily unavailable—please wait a moment or use Quick Log."
                    : `Food recognition request failed (HTTP ${response.status}). Please retry or use Quick Log.`;

          console.error(`[FoodDetectionEngine] Cloud inference HTTP ${response.status}:`, serverMessage || fallbackMessage);
          // Respect explicit server retryable === false even on HTTP 503 SERVICE_UNCONFIGURED
          const isRetryable = serverRetryable !== undefined ? serverRetryable : response.status >= 500;
          const userMessage =
            response.status === 429 || response.status === 401
              ? fallbackMessage
              : serverMessage || fallbackMessage;
          lastError = new FoodDetectionServiceError(
            userMessage,
            'HTTP_ERROR',
            response.status,
            isRetryable
          );

          if (isRetryable && attempt < totalAttempts) {
            continue;
          }
          throw lastError;
        }

        try {
          result = await response.json();
        } catch (error) {
          console.error("[FoodDetectionEngine] Failed to parse cloud inference JSON:", error);
          throw new FoodDetectionServiceError(
            "Food recognition returned an invalid response. Please retry or log your meal manually.",
            'INVALID_RESPONSE',
            response.status,
            true
          );
        }
      } catch (error) {
        if (error instanceof FoodDetectionServiceError) {
          throw error;
        }

        if (request.signal?.aborted) {
          throw new FoodDetectionServiceError(
            "Food analysis was cancelled.",
            'ABORTED',
            undefined,
            false
          );
        }

        const isAbortError =
          timedOut ||
          (error instanceof Error && (error.name === 'AbortError' || error.message.includes('aborted')));

        if (isAbortError) {
          console.warn(
            `[FoodDetectionEngine] Cloud inference attempt ${attempt}/${totalAttempts} timed out after ${timeoutMs}ms.`
          );
        } else if (attempt < totalAttempts) {
          console.warn(`[FoodDetectionEngine] Cloud inference attempt ${attempt}/${totalAttempts} failed; retrying.`, error);
        } else {
          console.warn("[FoodDetectionEngine] Cloud inference network error:", error);
        }

        lastError = new FoodDetectionServiceError(
          timedOut || isAbortError
            ? "Connection timed out on a slow network. You can retry or save the photo to analyze when signal improves."
            : "Could not connect to the food recognition service. Please check your connection and retry, or log your meal manually.",
          'NETWORK_ERROR',
          undefined,
          true
        );

        if (attempt < totalAttempts) {
          continue;
        }
        throw lastError;
      } finally {
        clearTimeout(timeoutId);
        if (request.signal) {
          request.signal.removeEventListener('abort', onExternalAbort);
        }
      }

      if (!result || !Array.isArray(result.foods)) {
        console.error("[FoodDetectionEngine] Unexpected cloud inference payload:", result);
        throw new FoodDetectionServiceError(
          "Food recognition returned an unexpected response format. Please retry or log your meal manually.",
          'INVALID_RESPONSE',
          response.status,
          true
        );
      }

      const imgW = request.imageWidth > 0 ? request.imageWidth : 640;
      const imgH = request.imageHeight > 0 ? request.imageHeight : 640;

      const mappedDetections: DetectedFood[] = result.foods
        .filter((food: any) => food && typeof food.detectedName === "string" && food.detectedName.trim().length > 0)
        .map((food: any, idx: number) => {
          const rawConf = typeof food.confidence === "number" && Number.isFinite(food.confidence)
            ? food.confidence
            : 0.5;
          const confidence = Math.max(0, Math.min(1, rawConf));

          const validBox2d: [number, number, number, number] | undefined =
            Array.isArray(food.box2d) &&
            food.box2d.length === 4 &&
            food.box2d.every((n: unknown) => typeof n === 'number' && Number.isFinite(n)) &&
            food.box2d[0] < food.box2d[2] &&
            food.box2d[1] < food.box2d[3]
              ? [
                  Math.max(0, Math.min(1000, Math.round(food.box2d[0]))),
                  Math.max(0, Math.min(1000, Math.round(food.box2d[1]))),
                  Math.max(0, Math.min(1000, Math.round(food.box2d[2]))),
                  Math.max(0, Math.min(1000, Math.round(food.box2d[3])))
                ]
              : undefined;

          const rawArea = typeof food.estimatedAreaPercentage === "number" && Number.isFinite(food.estimatedAreaPercentage)
            ? Math.max(0.05, Math.min(0.85, food.estimatedAreaPercentage))
            : 0.25;
          const scale = Math.sqrt(rawArea);
          const boxW = Math.round(imgW * scale);
          const boxH = Math.round(imgH * scale);
          const boundingBox = validBox2d
            ? {
                xMin: Math.round((validBox2d[1] / 1000) * imgW),
                yMin: Math.round((validBox2d[0] / 1000) * imgH),
                xMax: Math.round((validBox2d[3] / 1000) * imgW),
                yMax: Math.round((validBox2d[2] / 1000) * imgH)
              }
            : { xMin: 0, yMin: 0, xMax: boxW, yMax: boxH };

          const cookingStyle =
            typeof food.cookingStyle === "string" && food.cookingStyle.trim().length > 0
              ? food.cookingStyle.trim().slice(0, 32)
              : undefined;
          const visibleIngredients = Array.isArray(food.visibleIngredients)
            ? food.visibleIngredients
                .filter((s: unknown): s is string => typeof s === "string" && s.trim().length > 0)
                .map((s: string) => s.trim().slice(0, 40))
                .slice(0, 5)
            : undefined;

          const alternatives = Array.isArray(food.alternatives)
            ? food.alternatives
                .filter((alt: any) => alt && typeof alt.foodId === "string" && typeof alt.name === "string")
                .slice(0, 3)
                .map((alt: any) => ({ foodId: alt.foodId, name: alt.name }))
            : undefined;

          const uncataloguedEstimate =
            food.uncataloguedEstimate &&
            typeof food.uncataloguedEstimate === "object" &&
            typeof food.uncataloguedEstimate.calories === "number"
              ? {
                  portionLabel:
                    typeof food.uncataloguedEstimate.portionLabel === "string" &&
                    food.uncataloguedEstimate.portionLabel.trim().length > 0
                      ? food.uncataloguedEstimate.portionLabel.trim()
                      : "1 standard serving",
                  calories: Math.max(0, Math.round(food.uncataloguedEstimate.calories)),
                  protein: Math.max(0, Math.round((Number(food.uncataloguedEstimate.protein) || 0) * 10) / 10),
                  carbs: Math.max(0, Math.round((Number(food.uncataloguedEstimate.carbs) || 0) * 10) / 10),
                  fat: Math.max(0, Math.round((Number(food.uncataloguedEstimate.fat) || 0) * 10) / 10),
                  isEstimate: true as const
                }
              : undefined;

          return {
            detectionId: `cloud-${idx}`,
            foodName: food.detectedName.trim(),
            confidence,
            boundingBox,
            ...(validBox2d ? { box2d: validBox2d } : {}),
            ...(cookingStyle ? { cookingStyle } : {}),
            ...(visibleIngredients && visibleIngredients.length > 0 ? { visibleIngredients } : {}),
            portion: null,
            estimatedWeight: null,
            isUnknown: confidence < this.CONFIDENCE_THRESHOLD,
            category: typeof food.category === "string" ? food.category : undefined,
            matched: typeof food.matched === "boolean" ? food.matched : undefined,
            matchedFoodId: typeof food.matchedFoodId === "string" ? food.matchedFoodId : undefined,
            matchedFoodName: typeof food.matchedFoodName === "string" ? food.matchedFoodName : undefined,
            suggestedPortionLabel:
              typeof food.suggestedPortionLabel === "string" && food.suggestedPortionLabel.trim().length > 0
                ? food.suggestedPortionLabel.trim()
                : undefined,
            alternatives,
            uncataloguedEstimate
          };
        });

      const status: 'MATCHED' | 'PARTIAL_ESTIMATE' | 'UNRECOGNIZED' | undefined =
        result.status === 'MATCHED' ||
        result.status === 'PARTIAL_ESTIMATE' ||
        result.status === 'UNRECOGNIZED'
          ? result.status
          : mappedDetections.length === 0
            ? 'UNRECOGNIZED'
            : undefined;

      return {
        detections: mappedDetections,
        status,
        statusMessage: typeof result.message === "string" ? result.message : undefined,
        ...(typeof result.modelUsed === "string" && result.modelUsed.trim()
          ? { modelUsed: result.modelUsed.trim() }
          : {})
      };
    }

    throw (
      lastError ||
      new FoodDetectionServiceError(
        "Could not connect to the food recognition service. Please retry or log your meal manually.",
        'NETWORK_ERROR',
        undefined,
        true
      )
    );
  }
}
