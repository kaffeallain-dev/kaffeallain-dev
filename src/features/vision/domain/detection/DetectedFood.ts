export interface BoundingBox {
  xMin: number;
  yMin: number;
  xMax: number;
  yMax: number;
}

export interface DetectedFoodAlternative {
  foodId: string;
  name: string;
}

export interface UncataloguedFoodEstimate {
  portionLabel: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  isEstimate: true;
}

export interface DetectedFood {
  detectionId: string;
  foodName: string;
  confidence: number;
  boundingBox: BoundingBox;
  /** Native Gemini spatial box [yMin, xMin, yMax, xMax] normalized to 0..1000 */
  box2d?: [number, number, number, number];
  cookingStyle?: string;
  visibleIngredients?: string[];
  estimatedWeight: number | null; // Never invented from single-photo pixels
  portion: 'Small' | 'Medium' | 'Large' | null;
  isUnknown?: boolean;
  category?: string;
  matched?: boolean;
  matchedFoodId?: string;
  matchedFoodName?: string;
  suggestedPortionLabel?: string;
  alternatives?: DetectedFoodAlternative[];
  uncataloguedEstimate?: UncataloguedFoodEstimate;
}

export interface FoodDetectionRequest {
  imageUri: string;
  imageWidth: number;
  imageHeight: number;
  base64Data?: string; // Optional for cloud fallback
  mimeType?: string;
  userHint?: string;
  timeoutMs?: number;
  maxRetries?: number;
  retryDelayMs?: number;
  signal?: AbortSignal;
  onRetry?: (attempt: number, maxAttempts: number) => void;
}

export interface FoodDetectionResponse {
  detections: DetectedFood[];
  processingTimeMs: number;
  source: 'LOCAL_TFLITE' | 'CLOUD_VISION';
  status?: 'MATCHED' | 'PARTIAL_ESTIMATE' | 'UNRECOGNIZED';
  statusMessage?: string;
  modelUsed?: string;
}

export type FoodDetectionErrorCode =
  | 'NETWORK_ERROR'
  | 'HTTP_ERROR'
  | 'INVALID_RESPONSE'
  | 'MISSING_IMAGE'
  | 'ABORTED';

export class FoodDetectionServiceError extends Error {
  public readonly code: FoodDetectionErrorCode;
  public readonly statusCode?: number;
  public readonly retryable: boolean;

  constructor(
    message: string,
    code: FoodDetectionErrorCode,
    statusCode?: number,
    retryable: boolean = true
  ) {
    super(message);
    this.name = 'FoodDetectionServiceError';
    this.code = code;
    this.statusCode = statusCode;
    this.retryable = retryable;
  }
}
