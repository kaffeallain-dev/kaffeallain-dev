import {   MealAnalysisResult,   UserHealthProfile,
  RecognizedFoodItem 
} from '../../../recommendation/domain/integration/VisionMealIntegrationTypes';
import { FoodIndexEntry, MatchResult } from '../matching/FoodMatchingTypes';
import { ProcessedImageResult } from '../../presentation/acquisition/CameraEngine';
import { EstimatedPortionResult } from '../estimation/PortionEstimationTypes';
import { FoodKnowledge } from '../../../../nutrition/knowledge/types/FoodKnowledge';

export interface FoodRecognitionConfig {
  userProfile: UserHealthProfile;
  foodIndex: FoodIndexEntry[];
  /**
   * Repository lookup function to resolve a full FoodKnowledge 
   * object from an ID returned by the matching engine.
   */
  fetchFoodKnowledgeById: (id: string) => Promise<FoodKnowledge | null>;
  userHint?: string;
  timeoutMs?: number;
  maxRetries?: number;
  retryDelayMs?: number;
  signal?: AbortSignal;
  onRetry?: (attempt: number, maxAttempts: number) => void;
}

import { FoodIntelligenceResult } from '../intelligence/FoodIntelligenceTypes';
import { DetectedFoodAlternative, UncataloguedFoodEstimate } from '../detection/DetectedFood';

export interface RecognizedItemDetails {
  detectionId: string;
  detectedLabel: string;
  detectionConfidence?: number;
  intelligence: FoodIntelligenceResult;
  match: MatchResult;
  estimatedPortion: EstimatedPortionResult;
  foodKnowledge?: FoodKnowledge; 
  nutritionStatus: "matched" | "needs_confirmation";
  suggestedPortionLabel?: string;
  box2d?: [number, number, number, number];
  cookingStyle?: string;
  visibleIngredients?: string[];
  serverMatchedFoodId?: string;
  serverAlternatives?: DetectedFoodAlternative[];
  uncataloguedEstimate?: UncataloguedFoodEstimate;
  isUncataloguedEstimate?: boolean;
}

export type ImageQualityLevel = "HIGH" | "MEDIUM" | "LOW";

export interface FoodRecognitionResult {
  image: ProcessedImageResult;
  items: RecognizedItemDetails[];
  analysis: MealAnalysisResult | null;
  processingTimeMs: number;
  imageQuality?: ImageQualityLevel;
  status?: 'MATCHED' | 'PARTIAL_ESTIMATE' | 'UNRECOGNIZED';
  statusMessage?: string;
  modelUsed?: string;
}
