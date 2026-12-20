import React, { useState, useMemo, useEffect } from 'react';
import {
  ChevronRight,
  RefreshCcw,
  AlertCircle,
  CheckCircle,
  Plus,
  Check,
  Search,
  Split,
  Scale,
  X,
  ScanSearch,
  Globe,
  MessageCircle,
  Loader2,
  ExternalLink
} from 'lucide-react';
import { FoodRecognitionResult, RecognizedItemDetails } from '../features/vision/domain/pipeline/FoodRecognitionPipelineTypes';
import { PortionPresetKey } from '../features/vision/domain/estimation/PortionEstimationTypes';
import { PortionEstimationEngine } from '../features/vision/domain/estimation/PortionEstimationEngine';
import {
  mapCatalogFoodToKnowledge,
  buildUncataloguedFoodKnowledge,
  isScanItemReadyForLogging,
  findRelatedCatalogComponents,
  isStrongUnambiguousCanonicalMatch,
  findCompositeComponentConflict,
  findCompositeConflictsInItems
} from '../features/vision/domain/pipeline/scanPortionHelpers';
import { motion } from 'motion/react';
import { commonFoods as foodDatabase } from '../data/foodDatabase';
import {
  parseServingGrams,
  parseServingVolumeMl,
  parsePositiveGramsInput,
  deriveServingPortionOptions,
  calculateGramScaledNutrients
} from '../lib/nutritionScaling';
import { useI18n } from '../lib/i18n';
import { FoodItemTemplate } from '../types';
import {
  getLocalPortionPresets,
  getContainerPortionPresets,
  LocalPortionUnitOption,
  ContainerPortionOption
} from '../lib/engagementHelpers';
import {
  getUsualPortionSuggestion,
  type UsualPortionSuggestion
} from '../features/vision/data/foodMemoryStore';
import {
  askVisualPhotoQuestion,
  lookupFoodWithGoogleSearch,
  type GroundedFoodLookupResult
} from '../features/vision/data/googleVisualClient';

interface Props {
  result: FoodRecognitionResult;
  onConfirm: (result: FoodRecognitionResult) => void;
  onRetake: () => void;
  onManualAdd?: (food?: FoodItemTemplate | null) => void;
  ownerId?: string;
}

interface ItemUiState {
  included: boolean;
  gramsDraft: string;
  refGramsDraft: string;
  selectedPreset: PortionPresetKey;
  selectedUnitLabel: string | null;
  pickerMode: 'none' | 'choose' | 'split';
  pickerQuery: string;
  splitSelectedIds: string[];
  touchedGrams: boolean;
  touchedRefGrams: boolean;
  isPreselected: boolean;
  userConfirmedIdentity: boolean;
  ignoredUsualPrompt?: boolean;
  conflictMessage: string | null;
  conflictCompositeId: string | null;
  conflictCompositeName: string | null;
}

function createInitialUiState(item: RecognizedItemDetails, isPreselected: boolean = false, prefilledGrams: number | null = null): ItemUiState {
  const existingWeight = item.estimatedPortion.estimatedWeight;
  const existingRef = item.estimatedPortion.referenceServingGrams;
  const draft =
    existingWeight !== null && existingWeight > 0
      ? String(existingWeight)
      : prefilledGrams !== null && prefilledGrams > 0
        ? String(prefilledGrams)
        : '';
  return {
    included: true,
    gramsDraft: draft,
    refGramsDraft: existingRef !== null && existingRef !== undefined && existingRef > 0 ? String(existingRef) : '',
    selectedPreset: item.estimatedPortion.selectedPreset || (prefilledGrams ? 'regular' : 'custom'),
    selectedUnitLabel: item.estimatedPortion.confirmedUnitLabel || null,
    pickerMode: 'none',
    pickerQuery: '',
    splitSelectedIds: [],
    touchedGrams: false,
    touchedRefGrams: false,
    isPreselected,
    userConfirmedIdentity: Boolean(isPreselected && item.nutritionStatus === 'matched' && item.estimatedPortion?.isConfirmed === true),
    conflictMessage: null,
    conflictCompositeId: null,
    conflictCompositeName: null
  };
}

export function ResultsScreen({ result, onConfirm, onRetake, onManualAdd, ownerId = 'guest' }: Props) {
  const { t, lang } = useI18n();
  const [showSpatialBoxes, setShowSpatialBoxes] = useState(false);
  const [selectedBoxIdx, setSelectedBoxIdx] = useState<number | null>(null);
  const [qaOpen, setQaOpen] = useState(false);
  const [qaQuestion, setQaQuestion] = useState('');
  const [qaLoading, setQaLoading] = useState(false);
  const [qaAnswer, setQaAnswer] = useState<string | null>(null);
  const [qaError, setQaError] = useState<string | null>(null);
  const [groundingByIdx, setGroundingByIdx] = useState<
    Record<number, { loading: boolean; error?: string; data?: GroundedFoodLookupResult }>
  >({});

  const initialReview = useMemo(() => {
    const nextItems: RecognizedItemDetails[] = [];
    const nextUiStates: ItemUiState[] = [];

    for (const rawItem of result.items) {
      const cloned: RecognizedItemDetails = {
        ...rawItem,
        match: {
          ...rawItem.match,
          fallbackSuggestions: [...(rawItem.match.fallbackSuggestions || [])]
        },
        estimatedPortion: { ...rawItem.estimatedPortion }
      };

      const alreadyConfirmed =
        cloned.nutritionStatus === 'matched' &&
        Boolean(cloned.foodKnowledge) &&
        cloned.estimatedPortion?.isConfirmed === true;

      if (alreadyConfirmed) {
        nextItems.push(cloned);
        nextUiStates.push(createInitialUiState(cloned, true, cloned.estimatedPortion.estimatedWeight));
      } else {
        const strongCheck = isStrongUnambiguousCanonicalMatch(rawItem, result.items, foodDatabase);
        if (strongCheck.isStrong && strongCheck.catalogFood) {
          const catalogFood = strongCheck.catalogFood;
          const documentedGrams = parseServingGrams(catalogFood.servingSizeText);
          // Preselect ONLY strong unambiguous canonical catalogue match and show portion selector immediately
          // with editable catalogue serving estimate where documented. NEVER infer grams from photo.
          cloned.foodKnowledge = mapCatalogFoodToKnowledge(catalogFood);
          cloned.nutritionStatus = 'matched';
          cloned.match = {
            ...cloned.match,
            foodKnowledgeId: catalogFood.id,
            matchedName: catalogFood.name
          };
          cloned.estimatedPortion = {
            estimatedWeight: null,
            confidence: 0,
            portionConfidenceLevel: 'unmeasured',
            baseServingGrams: documentedGrams,
            referenceServingGrams: null,
            isConfirmed: false,
            selectedPreset: documentedGrams ? 'regular' : 'custom',
            portionDescription: t('scan_portion_unmeasured'),
            errorMargin: null
          };
          nextItems.push(cloned);
          nextUiStates.push(createInitialUiState(cloned, true, documentedGrams));
        } else {
          nextItems.push(cloned);
          nextUiStates.push(createInitialUiState(cloned, false, null));
        }
      }
    }

    return { nextItems, nextUiStates };
  }, [result.items, t]);

  const [items, setItems] = useState<RecognizedItemDetails[]>(() => initialReview.nextItems);
  const [uiStates, setUiStates] = useState<ItemUiState[]>(() => initialReview.nextUiStates);

  useEffect(() => {
    setItems(initialReview.nextItems);
    setUiStates(initialReview.nextUiStates);
  // Reset only when a new recognition result arrives, not when locale `t` changes
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [result]);

  const updateUiState = (index: number, patch: Partial<ItemUiState>) => {
    setUiStates(prev => {
      const next = [...prev];
      next[index] = { ...next[index], ...patch };
      return next;
    });
  };

  const handleCandidateSelection = (index: number, foodKnowledgeId: string) => {
    const knowledge = foodDatabase.find(f => f.id === foodKnowledgeId);
    if (!knowledge) return;

    // Prevent counting a composite dish and any of its components together across included review items
    const otherMatchedIds = items
      .filter((it, i) => i !== index && (uiStates[i]?.included ?? true) && it.nutritionStatus === 'matched' && it.foodKnowledge?.id)
      .map(it => it.foodKnowledge!.id);
    const conflict = findCompositeComponentConflict(foodKnowledgeId, otherMatchedIds, foodDatabase);
    if (conflict) {
      updateUiState(index, {
        conflictMessage: t('scan_composite_conflict_error', {
          composite: conflict.compositeName,
          component: conflict.componentName
        }),
        conflictCompositeId: conflict.compositeId,
        conflictCompositeName: conflict.compositeName
      });
      return;
    }

    const mappedKnowledge = mapCatalogFoodToKnowledge(knowledge);
    const documentedGrams = parseServingGrams(knowledge.servingSizeText);

    setItems(prev => {
      const updated = [...prev];
      const current = updated[index];
      updated[index] = {
        ...current,
        foodKnowledge: mappedKnowledge,
        nutritionStatus: 'matched',
        isUncataloguedEstimate: false,
        estimatedPortion: {
          estimatedWeight: null,
          confidence: 0,
          portionConfidenceLevel: 'unmeasured',
          baseServingGrams: documentedGrams,
          referenceServingGrams: null,
          isConfirmed: false,
          selectedPreset: documentedGrams ? 'regular' : 'custom',
          portionDescription: t('scan_portion_unmeasured'),
          errorMargin: null
        },
        match: {
          ...current.match,
          foodKnowledgeId,
          matchedName: knowledge.name
        }
      };
      return updated;
    });

    // For a matched food with documented serving weight, pre-fill editable Regular (1x) estimate
    // (still unconfirmed until user explicitly confirms portion).
    // For missing serving weight, leave grams blank — NEVER invent a default.
    updateUiState(index, {
      gramsDraft: documentedGrams ? String(documentedGrams) : '',
      refGramsDraft: '',
      selectedPreset: documentedGrams ? 'regular' : 'custom',
      selectedUnitLabel: null,
      pickerMode: 'none',
      pickerQuery: '',
      splitSelectedIds: [],
      touchedGrams: false,
      touchedRefGrams: false,
      isPreselected: false,
      userConfirmedIdentity: true,
      conflictMessage: null,
      conflictCompositeId: null,
      conflictCompositeName: null
    });
  };

  const handleUseCompositeOnly = (index: number, compositeId: string) => {
    const compositeFood = foodDatabase.find(f => f.id === compositeId);
    if (!compositeFood) return;

    const mappedKnowledge = mapCatalogFoodToKnowledge(compositeFood);
    const documentedGrams = parseServingGrams(compositeFood.servingSizeText);

    // Keep items that do NOT conflict with the chosen composite dish, replacing `index` with the composite dish
    const survivingIndices: number[] = [];
    items.forEach((it, i) => {
      if (i === index) {
        survivingIndices.push(i);
        return;
      }
      const matchedId = it.nutritionStatus === 'matched' ? it.foodKnowledge?.id : it.match.foodKnowledgeId;
      if (matchedId && findCompositeComponentConflict(compositeId, [matchedId], foodDatabase)) {
        return; // Drop overlapping component card to prevent double counting
      }
      survivingIndices.push(i);
    });

    const nextItems: RecognizedItemDetails[] = survivingIndices.map(i => {
      if (i !== index) return items[i];
      const current = items[i];
      return {
        ...current,
        foodKnowledge: mappedKnowledge,
        nutritionStatus: 'matched',
        isUncataloguedEstimate: false,
        estimatedPortion: {
          estimatedWeight: null,
          confidence: 0,
          portionConfidenceLevel: 'unmeasured',
          baseServingGrams: documentedGrams,
          referenceServingGrams: null,
          isConfirmed: false,
          selectedPreset: documentedGrams ? 'regular' : 'custom',
          portionDescription: t('scan_portion_unmeasured'),
          errorMargin: null
        },
        match: {
          ...current.match,
          foodKnowledgeId: compositeFood.id,
          matchedName: compositeFood.name
        }
      };
    });

    const nextUiStates: ItemUiState[] = survivingIndices.map(i => {
      if (i !== index) {
        return {
          ...uiStates[i],
          conflictMessage: null,
          conflictCompositeId: null,
          conflictCompositeName: null
        };
      }
      return {
        included: true,
        gramsDraft: documentedGrams ? String(documentedGrams) : '',
        refGramsDraft: '',
        selectedPreset: documentedGrams ? 'regular' : 'custom',
        selectedUnitLabel: null,
        pickerMode: 'none',
        pickerQuery: '',
        splitSelectedIds: [],
        touchedGrams: false,
        touchedRefGrams: false,
        isPreselected: false,
        userConfirmedIdentity: true,
        conflictMessage: null,
        conflictCompositeId: null,
        conflictCompositeName: null
      };
    });

    setItems(nextItems);
    setUiStates(nextUiStates);
  };

  const handleUnconfirmFood = (index: number) => {
    setItems(prev => {
      const updated = [...prev];
      updated[index] = {
        ...updated[index],
        foodKnowledge: undefined,
        nutritionStatus: 'needs_confirmation',
        isUncataloguedEstimate: false,
        estimatedPortion: PortionEstimationEngine.createUnmeasuredPortion(null)
      };
      return updated;
    });
    updateUiState(index, {
      gramsDraft: '',
      refGramsDraft: '',
      selectedPreset: 'custom',
      selectedUnitLabel: null,
      pickerMode: 'none',
      touchedGrams: false,
      touchedRefGrams: false,
      isPreselected: false,
      userConfirmedIdentity: false,
      conflictMessage: null,
      conflictCompositeId: null,
      conflictCompositeName: null
    });
  };

  const handleSelectPreset = (index: number, preset: 'small' | 'regular' | 'large', grams: number) => {
    updateUiState(index, {
      gramsDraft: String(grams),
      selectedPreset: preset,
      selectedUnitLabel: null,
      touchedGrams: true
    });
    setItems(prev => {
      const updated = [...prev];
      updated[index] = {
        ...updated[index],
        estimatedPortion: {
          ...updated[index].estimatedPortion,
          isConfirmed: false,
          selectedPreset: preset
        }
      };
      return updated;
    });
  };

  const handleToggleIncluded = (index: number) => {
    const currentUi = uiStates[index];
    if (!currentUi) return;
    updateUiState(index, { included: !currentUi.included });
  };

  const handleUseUncataloguedEstimate = (index: number) => {
    const item = items[index];
    if (!item || !item.uncataloguedEstimate) return;
    const est = item.uncataloguedEstimate;
    const estKnowledge = buildUncataloguedFoodKnowledge(item.detectedLabel, est);
    const label = est.portionLabel || '1 standard serving';

    setItems(prev => {
      const updated = [...prev];
      updated[index] = {
        ...updated[index],
        foodKnowledge: estKnowledge,
        nutritionStatus: 'matched',
        isUncataloguedEstimate: true,
        estimatedPortion: {
          estimatedWeight: 100,
          confidence: 0.45,
          portionConfidenceLevel: 'serving_estimate',
          baseServingGrams: null,
          referenceServingGrams: 100,
          confirmedServings: 1,
          confirmedUnitLabel: label,
          isConfirmed: true,
          selectedPreset: 'regular',
          portionDescription: t('scan_portion_unit_confirmed', { unit: label }),
          errorMargin: null
        }
      };
      return updated;
    });
    updateUiState(index, {
      included: true,
      gramsDraft: '100',
      refGramsDraft: '100',
      selectedPreset: 'regular',
      selectedUnitLabel: label,
      pickerMode: 'none',
      conflictMessage: null
    });
  };

  const handleSelectLocalUnit = (index: number, unit: LocalPortionUnitOption) => {
    const label = lang === 'fr' ? unit.labelFr : unit.labelEn;
    updateUiState(index, {
      gramsDraft: String(unit.grams),
      selectedPreset: unit.presetKey,
      selectedUnitLabel: label,
      touchedGrams: true
    });
    setItems(prev => {
      const updated = [...prev];
      updated[index] = {
        ...updated[index],
        estimatedPortion: {
          ...updated[index].estimatedPortion,
          isConfirmed: false,
          selectedPreset: unit.presetKey,
          confirmedUnitLabel: label
        }
      };
      return updated;
    });
  };

  const handleSelectContainerOption = (index: number, opt: ContainerPortionOption) => {
    const label = lang === 'fr' ? opt.labelFr : opt.labelEn;
    updateUiState(index, {
      gramsDraft: String(opt.targetValue),
      refGramsDraft: String(opt.referenceBasis),
      selectedPreset: opt.presetKey,
      selectedUnitLabel: label,
      touchedGrams: true,
      touchedRefGrams: true
    });
    setItems(prev => {
      const updated = [...prev];
      const baseGrams = updated[index].estimatedPortion.baseServingGrams;
      updated[index] = {
        ...updated[index],
        estimatedPortion: {
          ...updated[index].estimatedPortion,
          estimatedWeight: opt.targetValue,
          referenceServingGrams: baseGrams ? null : opt.referenceBasis,
          confirmedServings: opt.multiplier,
          confirmedUnitLabel: label,
          confidence: 0.6,
          portionConfidenceLevel: 'serving_estimate',
          selectedPreset: opt.presetKey,
          isConfirmed: true,
          portionDescription: t('scan_portion_unit_confirmed', { unit: label }),
          errorMargin: null
        }
      };
      return updated;
    });
  };

  const handleGramsDraftChange = (index: number, raw: string) => {
    updateUiState(index, {
      gramsDraft: raw,
      selectedPreset: 'custom',
      selectedUnitLabel: null,
      touchedGrams: true
    });
    setItems(prev => {
      const updated = [...prev];
      updated[index] = {
        ...updated[index],
        estimatedPortion: {
          ...updated[index].estimatedPortion,
          isConfirmed: false,
          selectedPreset: 'custom'
        }
      };
      return updated;
    });
  };

  const handleRefGramsDraftChange = (index: number, raw: string) => {
    updateUiState(index, {
      refGramsDraft: raw,
      touchedRefGrams: true
    });
    setItems(prev => {
      const updated = [...prev];
      updated[index] = {
        ...updated[index],
        estimatedPortion: {
          ...updated[index].estimatedPortion,
          isConfirmed: false
        }
      };
      return updated;
    });
  };

  const handleConfirmPortion = (index: number) => {
    const item = items[index];
    const ui = uiStates[index];
    if (!item || !item.foodKnowledge || !ui) return;

    const parsedGrams = parsePositiveGramsInput(ui.gramsDraft);
    const baseGrams = item.estimatedPortion.baseServingGrams;
    const parsedRef = baseGrams ? baseGrams : parsePositiveGramsInput(ui.refGramsDraft);

    if (parsedGrams === null || parsedRef === null) {
      updateUiState(index, { touchedGrams: true, touchedRefGrams: true });
      return;
    }

    const unitLabel = ui.selectedUnitLabel;
    const isPresetEstimate = Boolean(baseGrams) && ui.selectedPreset !== 'custom';
    const nextLevel = isPresetEstimate ? 'serving_estimate' : 'user_entered';
    const nextDescription = unitLabel
      ? t('scan_portion_unit_confirmed', { unit: unitLabel })
      : isPresetEstimate
        ? t('scan_portion_serving_estimate', { g: parsedGrams })
        : t('scan_portion_user_entered', { g: parsedGrams });

    setItems(prev => {
      const updated = [...prev];
      updated[index] = {
        ...updated[index],
        estimatedPortion: {
          ...updated[index].estimatedPortion,
          estimatedWeight: parsedGrams,
          referenceServingGrams: baseGrams ? null : parsedRef,
          confirmedUnitLabel: unitLabel,
          confidence: isPresetEstimate ? 0.5 : 0.8,
          portionConfidenceLevel: nextLevel,
          selectedPreset: ui.selectedPreset,
          isConfirmed: true,
          portionDescription: nextDescription,
          errorMargin: null
        }
      };
      return updated;
    });
  };

  const handleAcceptUsualPortion = (index: number, usual: UsualPortionSuggestion) => {
    const item = items[index];
    if (!item || !item.foodKnowledge) return;
    const baseGrams = item.estimatedPortion.baseServingGrams;
    const baseMl = parseServingVolumeMl(item.foodKnowledge.servingSizes?.medium);
    const docBasis = baseGrams ?? baseMl;
    const targetGrams = usual.usualGrams > 0 ? usual.usualGrams : docBasis || 100;
    const unitLabel = usual.usualUnitLabel || null;
    updateUiState(index, {
      gramsDraft: String(targetGrams),
      refGramsDraft: baseGrams ? '' : String(docBasis || targetGrams),
      selectedPreset: (usual.usualPresetKey as PortionPresetKey) || 'custom',
      selectedUnitLabel: unitLabel,
      touchedGrams: true,
      ignoredUsualPrompt: true
    });
    setItems(prev => {
      const updated = [...prev];
      updated[index] = {
        ...updated[index],
        estimatedPortion: {
          ...updated[index].estimatedPortion,
          estimatedWeight: targetGrams,
          referenceServingGrams: baseGrams ? null : docBasis || targetGrams,
          confirmedUnitLabel: unitLabel,
          confidence: 0.75,
          portionConfidenceLevel: 'user_entered',
          selectedPreset: (usual.usualPresetKey as PortionPresetKey) || 'custom',
          isConfirmed: true,
          portionDescription: unitLabel
            ? t('scan_portion_unit_confirmed', { unit: unitLabel })
            : t('scan_portion_user_entered', { g: targetGrams }),
          errorMargin: null
        }
      };
      return updated;
    });
  };

  const handleEditUsualPortion = (index: number, usual: UsualPortionSuggestion) => {
    const targetGrams = usual.usualGrams > 0 ? usual.usualGrams : '';
    updateUiState(index, {
      gramsDraft: targetGrams ? String(targetGrams) : uiStates[index]?.gramsDraft || '',
      selectedPreset: 'custom',
      selectedUnitLabel: usual.usualUnitLabel || null,
      touchedGrams: true,
      ignoredUsualPrompt: true
    });
  };

  const handleIgnoreUsualPortion = (index: number) => {
    updateUiState(index, { ignoredUsualPrompt: true });
  };

  const handleEditPortion = (index: number) => {
    setItems(prev => {
      const updated = [...prev];
      updated[index] = {
        ...updated[index],
        estimatedPortion: {
          ...updated[index].estimatedPortion,
          isConfirmed: false
        }
      };
      return updated;
    });
  };

  const handleRemoveItem = (index: number) => {
    setItems(prev => prev.filter((_, i) => i !== index));
    setUiStates(prev => prev.filter((_, i) => i !== index));
  };

  const handleToggleSplitCandidate = (index: number, foodId: string) => {
    const ui = uiStates[index];
    if (!ui) return;
    const exists = ui.splitSelectedIds.includes(foodId);
    if (exists) {
      updateUiState(index, {
        splitSelectedIds: ui.splitSelectedIds.filter(id => id !== foodId),
        conflictMessage: null,
        conflictCompositeId: null,
        conflictCompositeName: null
      });
      return;
    }

    // Prevent selecting a composite dish together with any of its components
    const otherMatchedIds = items
      .filter((it, i) => i !== index && (uiStates[i]?.included ?? true) && it.nutritionStatus === 'matched' && it.foodKnowledge?.id)
      .map(it => it.foodKnowledge!.id);
    const conflict = findCompositeComponentConflict(
      foodId,
      [...ui.splitSelectedIds, ...otherMatchedIds],
      foodDatabase
    );
    if (conflict) {
      updateUiState(index, {
        conflictMessage: t('scan_composite_conflict_error', {
          composite: conflict.compositeName,
          component: conflict.componentName
        }),
        conflictCompositeId: conflict.compositeId,
        conflictCompositeName: conflict.compositeName
      });
      return;
    }

    updateUiState(index, {
      splitSelectedIds: [...ui.splitSelectedIds, foodId],
      conflictMessage: null,
      conflictCompositeId: null,
      conflictCompositeName: null
    });
  };

  const handleReplaceWithComponents = (index: number) => {
    const current = items[index];
    const ui = uiStates[index];
    if (!current || !ui || ui.splitSelectedIds.length === 0) return;

    const selectedFoods = ui.splitSelectedIds
      .map(id => foodDatabase.find(f => f.id === id))
      .filter((f): f is FoodItemTemplate => Boolean(f));

    if (selectedFoods.length === 0) return;

    const replacementItems: RecognizedItemDetails[] = selectedFoods.map((food, compIdx) => {
      const documentedGrams = parseServingGrams(food.servingSizeText);
      return {
        detectionId: `${current.detectionId}-comp-${food.id}-${compIdx}`,
        detectedLabel: food.name,
        detectionConfidence: current.detectionConfidence,
        intelligence: {
          ...current.intelligence,
          detectedName: food.name,
          normalizedName: food.name.toLowerCase()
        },
        match: {
          decision: 'HIGH_CONFIDENCE',
          foodKnowledgeId: food.id,
          matchedName: food.name,
          matchConfidence: 1,
          visionConfidence: current.detectionConfidence ?? 0,
          matchType: 'EXACT_NAME',
          fallbackSuggestions: []
        },
        estimatedPortion: {
          estimatedWeight: null,
          confidence: 0,
          portionConfidenceLevel: 'unmeasured',
          baseServingGrams: documentedGrams,
          referenceServingGrams: null,
          isConfirmed: false,
          selectedPreset: documentedGrams ? 'regular' : 'custom',
          portionDescription: t('scan_portion_unmeasured'),
          errorMargin: null
        },
        foodKnowledge: mapCatalogFoodToKnowledge(food),
        nutritionStatus: 'matched'
      };
    });

    const replacementUiStates: ItemUiState[] = selectedFoods.map(food => {
      const documentedGrams = parseServingGrams(food.servingSizeText);
      return {
        included: true,
        gramsDraft: documentedGrams ? String(documentedGrams) : '',
        refGramsDraft: '',
        selectedPreset: documentedGrams ? 'regular' : 'custom',
        selectedUnitLabel: null,
        pickerMode: 'none',
        pickerQuery: '',
        splitSelectedIds: [],
        touchedGrams: false,
        touchedRefGrams: false,
        isPreselected: false,
        userConfirmedIdentity: true,
        conflictMessage: null,
        conflictCompositeId: null,
        conflictCompositeName: null
      };
    });

    // Atomically replace the original mixed-dish card with selected separate components (zero double counting)
    setItems(prev => [
      ...prev.slice(0, index),
      ...replacementItems,
      ...prev.slice(index + 1)
    ]);
    setUiStates(prev => [
      ...prev.slice(0, index),
      ...replacementUiStates,
      ...prev.slice(index + 1)
    ]);
  };

  const includedItems = useMemo(
    () => items.filter((_, idx) => (uiStates[idx]?.included ?? true)),
    [items, uiStates]
  );

  const compositeConflicts = useMemo(
    () => findCompositeConflictsInItems(includedItems, foodDatabase),
    [includedItems]
  );

  const handleConfirm = () => {
    if (compositeConflicts.length > 0) return;
    const confirmedOnly = includedItems.filter(isScanItemReadyForLogging);
    if (confirmedOnly.length === 0) return;
    onConfirm({ ...result, items: includedItems });
  };

  const hasLowQuality = result.imageQuality === 'LOW';
  const hasNoItems = items.length === 0;
  const readyCount = includedItems.filter(isScanItemReadyForLogging).length;
  const unconfirmedCount = includedItems.length - readyCount;
  const canProceed = readyCount > 0 && compositeConflicts.length === 0;

  const formatIdentityConfidence = (conf?: number) => {
    if (conf === undefined || !Number.isFinite(conf)) return t('scan_conf_unknown');
    if (conf > 0.8) return t('scan_conf_high');
    if (conf > 0.5) return t('scan_conf_medium');
    return t('scan_conf_low');
  };

  const filterCatalogue = useMemo(() => {
    const fold = (value: string) =>
      value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    return (query: string) => {
      const q = fold(query.trim());
      if (!q) return foodDatabase.slice(0, 12);
      return foodDatabase
        .filter(f => {
          if (fold(f.name).includes(q)) return true;
          return (f.aliases || []).some(a => fold(a).includes(q));
        })
        .slice(0, 15);
    };
  }, []);

  const usualSuggestionsByIdx = useMemo(() => {
    return items.map(item =>
      item.foodKnowledge
        ? getUsualPortionSuggestion(ownerId, {
            catalogueFoodId: item.foodKnowledge.id,
            foodName: item.foodKnowledge.name,
            detectedLabel: item.detectedLabel
          })
        : null
    );
  }, [ownerId, items]);

  const handleAskVisualQuestion = async (questionText?: string) => {
    const q = (questionText ?? qaQuestion).trim();
    if (q.length < 2 || qaLoading) return;
    setQaQuestion(q);
    setQaLoading(true);
    setQaError(null);
    setQaAnswer(null);
    const res = await askVisualPhotoQuestion({
      imageDataUrl: result.image.image,
      question: q,
      detectedItems: items.map(it => it.foodKnowledge?.name || it.detectedLabel).slice(0, 6),
      lang
    });
    setQaLoading(false);
    if (res.ok) setQaAnswer(res.answer);
    else setQaError(res.error);
  };

  const handleGoogleGroundItem = async (idx: number, query: string) => {
    setGroundingByIdx(prev => ({ ...prev, [idx]: { loading: true } }));
    const res = await lookupFoodWithGoogleSearch({ query, lang });
    if (res.ok) {
      setGroundingByIdx(prev => ({ ...prev, [idx]: { loading: false, data: res.data } }));
    } else {
      setGroundingByIdx(prev => ({ ...prev, [idx]: { loading: false, error: res.error } }));
    }
  };

  const handleApplyGroundedEstimate = (idx: number, grounded: GroundedFoodLookupResult) => {
    const item = items[idx];
    if (!item || !grounded.found) return;
    const est = {
      portionLabel: grounded.servingSizeText || '1 standard serving',
      calories: Math.round(grounded.calories),
      protein: grounded.protein,
      carbs: grounded.carbs,
      fat: grounded.fat,
      isEstimate: true as const
    };
    const estKnowledge = buildUncataloguedFoodKnowledge(grounded.name || item.detectedLabel, est);
    setItems(prev => {
      const updated = [...prev];
      updated[idx] = {
        ...updated[idx],
        uncataloguedEstimate: est,
        foodKnowledge: estKnowledge,
        nutritionStatus: 'matched',
        isUncataloguedEstimate: true,
        estimatedPortion: {
          estimatedWeight: 100,
          confidence: 0.55,
          portionConfidenceLevel: 'serving_estimate',
          baseServingGrams: null,
          referenceServingGrams: 100,
          confirmedServings: 1,
          confirmedUnitLabel: est.portionLabel,
          isConfirmed: true,
          selectedPreset: 'regular',
          portionDescription: t('scan_portion_unit_confirmed', { unit: est.portionLabel }),
          errorMargin: null
        }
      };
      return updated;
    });
    updateUiState(idx, {
      included: true,
      gramsDraft: '100',
      refGramsDraft: '100',
      selectedPreset: 'regular',
      selectedUnitLabel: est.portionLabel,
      userConfirmedIdentity: true
    });
  };

  const hasAnySpatialBox = items.some(it => Array.isArray(it.box2d) && it.box2d.length === 4);

  return (
    <div className="absolute inset-0 bg-white z-40 flex flex-col h-full">
      {/* Header Image with Interactive Gemini Spatial Bounding Boxes */}
      <div className="relative h-[32%] rounded-b-[40px] overflow-hidden shadow-sm shrink-0">
        <img src={result.image.image} alt={t('results_captured_meal_alt')} className="w-full h-full object-cover" />
        {hasAnySpatialBox && showSpatialBoxes && (
          <div data-testid="results-spatial-overlay" className="absolute inset-0 pointer-events-none z-10">
            {items.map((item, idx) => {
              if (!item.box2d) return null;
              const [yMin, xMin, yMax, xMax] = item.box2d;
              const isSelected = selectedBoxIdx === idx;
              return (
                <button
                  key={`box-${item.detectionId || idx}`}
                  type="button"
                  data-testid={`results-spatial-box-${idx}`}
                  onClick={() => setSelectedBoxIdx(prev => (prev === idx ? null : idx))}
                  style={{
                    top: `${yMin / 10}%`,
                    left: `${xMin / 10}%`,
                    height: `${Math.max(6, (yMax - yMin) / 10)}%`,
                    width: `${Math.max(8, (xMax - xMin) / 10)}%`
                  }}
                  aria-label={`${idx + 1}: ${item.foodKnowledge?.name || item.detectedLabel}`}
                  className={`pointer-events-auto absolute rounded-lg border-2 transition-colors ${
                    isSelected
                      ? 'border-amber-300 bg-amber-300/20'
                      : 'border-emerald-300/90 bg-emerald-400/10 hover:bg-emerald-400/20'
                  }`}
                >
                  <span
                    className={`absolute -top-5 left-0 px-1.5 py-0.5 rounded-md text-[10px] font-bold whitespace-nowrap shadow ${
                      isSelected ? 'bg-amber-300 text-gray-950' : 'bg-[#064E3B] text-white'
                    }`}
                  >
                    {idx + 1}. {item.foodKnowledge?.name || item.detectedLabel}
                  </span>
                </button>
              );
            })}
          </div>
        )}
        {hasAnySpatialBox && (
          <button
            type="button"
            data-testid="results-toggle-boxes-btn"
            aria-pressed={showSpatialBoxes}
            onClick={() => setShowSpatialBoxes(prev => !prev)}
            className="absolute top-3 right-3 z-20 min-h-[32px] px-2.5 py-1 rounded-full bg-black/65 hover:bg-black/80 text-white text-[11px] font-bold inline-flex items-center gap-1"
          >
            <ScanSearch size={13} />
            <span>{lang === 'fr' ? 'Zones' : 'Boxes'}</span>
          </button>
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-black/70 to-transparent flex flex-col justify-end p-6 pointer-events-none">
          <h1 className="text-white text-2xl font-bold">{t('scan_detected_foods')}</h1>
          <p className="text-white/85 text-sm">
            {includedItems.length === 0
              ? t('scan_no_foods_short')
              : t('scan_suggestions_summary', {
                  total: includedItems.length,
                  unit: includedItems.length === 1 ? t('scan_item_singular') : t('scan_item_plural'),
                  confirmed: readyCount
                })}
          </p>
        </div>
      </div>

      {/* List */}
      <div className="flex-1 overflow-y-auto p-5 space-y-4">
        {hasLowQuality && (
          <div role="status" className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex items-start space-x-3">
            <AlertCircle size={22} className="text-amber-600 shrink-0 mt-0.5" />
            <div>
              <h2 className="font-semibold text-amber-800">{t('scan_poor_quality_title')}</h2>
              <p className="text-sm text-amber-700">{t('scan_poor_quality_desc')}</p>
            </div>
          </div>
        )}

        {items.map((item, idx) => {
          const ui = uiStates[idx] || createInitialUiState(item);
          const primarySuggestion =
            item.match.foodKnowledgeId && item.match.matchedName
              ? { foodKnowledgeId: item.match.foodKnowledgeId, name: item.match.matchedName }
              : null;

          const alternativeSuggestions = (item.match.fallbackSuggestions || []).filter(
            s => !primarySuggestion || s.foodKnowledgeId !== primarySuggestion.foodKnowledgeId
          );

          const hasAnySuggestions = Boolean(primarySuggestion) || alternativeSuggestions.length > 0;
          const isFoodMatched = item.nutritionStatus === 'matched' && Boolean(item.foodKnowledge);
          const isPortionConfirmed = item.estimatedPortion.isConfirmed === true;
          const baseServingGrams = item.estimatedPortion.baseServingGrams;
          const portionOptions = deriveServingPortionOptions(baseServingGrams);
          const servingText = item.foodKnowledge?.servingSizes?.medium || t('manual_default_serving');
          const baseServingMl = parseServingVolumeMl(servingText);
          const localUnitOptions = item.foodKnowledge
            ? getLocalPortionPresets(
                item.foodKnowledge.name,
                servingText,
                baseServingGrams,
                item.foodKnowledge.category
              )
            : [];
          const containerUnitOptions = item.foodKnowledge
            ? getContainerPortionPresets(
                item.foodKnowledge.name,
                servingText,
                baseServingGrams,
                baseServingMl,
                item.foodKnowledge.category
              )
            : [];

          // Build Top-3 closest alternative swap chips (excluding currently confirmed food)
          const currentFoodId = item.foodKnowledge?.id || primarySuggestion?.foodKnowledgeId || null;
          const top3Alternatives = (() => {
            const seen = new Set<string>(currentFoodId ? [currentFoodId] : []);
            const chips: Array<{ foodKnowledgeId: string; name: string }> = [];
            const push = (id: string, name: string) => {
              if (!id || seen.has(id) || chips.length >= 3) return;
              seen.add(id);
              chips.push({ foodKnowledgeId: id, name });
            };
            (item.serverAlternatives || []).forEach(alt => push(alt.foodId, alt.name));
            alternativeSuggestions.forEach(alt => push(alt.foodKnowledgeId, alt.name));
            return chips;
          })();

          const parsedDraftGrams = parsePositiveGramsInput(ui.gramsDraft);
          const parsedRefGrams = baseServingGrams ? baseServingGrams : parsePositiveGramsInput(ui.refGramsDraft);

          const previewNutrition =
            isFoodMatched && item.foodKnowledge && parsedDraftGrams !== null && parsedRefGrams !== null
              ? calculateGramScaledNutrients(
                  {
                    calories: item.foodKnowledge.nutrition.calories,
                    protein: item.foodKnowledge.nutrition.protein,
                    carbs: item.foodKnowledge.nutrition.carbohydrates,
                    fat: item.foodKnowledge.nutrition.fat,
                    servingSizeText: servingText
                  },
                  parsedDraftGrams,
                  baseServingGrams ? undefined : parsedRefGrams
                )
              : null;

          const canConfirmPortion =
            isFoodMatched &&
            parsedDraftGrams !== null &&
            parsedRefGrams !== null &&
            Boolean(previewNutrition && previewNutrition.valid);

          const matchedCatalogItem = item.foodKnowledge
            ? foodDatabase.find(f => f.id === item.foodKnowledge!.id) || null
            : null;

          const relatedComponents = !isFoodMatched
            ? findRelatedCatalogComponents(item.detectedLabel, foodDatabase)
            : { matches: [], unmatchedTerms: [] };

          const pickerResults = ui.pickerMode !== 'none' ? filterCatalogue(ui.pickerQuery) : [];

          return (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: Math.min(idx * 0.08, 0.3) }}
              key={item.detectionId || idx}
              data-testid={`scan-item-card-${idx}`}
              className={`bg-white border rounded-2xl p-4 shadow-sm flex flex-col space-y-3 transition-opacity ${
                selectedBoxIdx === idx
                  ? 'border-amber-400 ring-2 ring-amber-200'
                  : ui.included
                    ? 'border-gray-100'
                    : 'border-gray-200 opacity-55'
              }`}
            >
              {/* Card Header with Multi-Item Checklist Checkbox */}
              <div className="flex items-start justify-between gap-2.5">
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={ui.included}
                  aria-label={t('scan_include_item_aria', { name: item.foodKnowledge?.name || item.detectedLabel })}
                  data-testid={`scan-item-checkbox-${idx}`}
                  onClick={() => handleToggleIncluded(idx)}
                  className={`mt-0.5 w-6 h-6 rounded-lg border-2 flex items-center justify-center shrink-0 transition-colors ${
                    ui.included
                      ? 'bg-emerald-600 border-emerald-600 text-white'
                      : 'bg-white border-gray-300 text-transparent'
                  }`}
                >
                  <Check size={14} strokeWidth={3} />
                </button>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2 className="font-semibold text-gray-800 text-base capitalize leading-snug">
                      {item.detectedLabel}
                    </h2>
                    {!ui.included && (
                      <span className="text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-full bg-gray-100 text-gray-600">
                        {t('scan_item_excluded_badge')}
                      </span>
                    )}
                    {item.isUncataloguedEstimate && (
                      <span className="text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
                        {t('scan_estimated_badge')}
                      </span>
                    )}
                  </div>

                  {/* Collapsible Technical Scan Details (keeps cards clean for quick logging) */}
                  <details className="mt-1.5 group">
                    <summary className="text-[11px] font-semibold text-gray-500 hover:text-gray-700 cursor-pointer select-none list-none inline-flex items-center gap-1">
                      <span>{lang === 'fr' ? 'Détails du scan' : 'Scan details'}</span>
                      <ChevronRight size={12} className="transition-transform group-open:rotate-90" />
                    </summary>
                    <div className="mt-1.5 space-y-1.5 text-xs">
                      {(item.cookingStyle || (item.visibleIngredients && item.visibleIngredients.length > 0)) && (
                        <div
                          data-testid="results-visual-cues"
                          className="flex flex-wrap items-center gap-1.5"
                        >
                          {item.cookingStyle && (
                            <span className="px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-[10px] font-bold text-emerald-800">
                              {item.cookingStyle}
                            </span>
                          )}
                          {(item.visibleIngredients || []).slice(0, 4).map(ing => (
                            <span
                              key={ing}
                              className="px-2 py-0.5 rounded-full bg-gray-100 text-[10px] font-medium text-gray-700"
                            >
                              {ing}
                            </span>
                          ))}
                        </div>
                      )}
                      <div className="space-y-1 text-[11px]">
                        <p className="text-gray-500" data-testid={`scan-food-id-confidence-${idx}`}>
                          <span className="font-medium text-gray-600">{t('scan_identity_confidence_label')}:</span>{' '}
                          {formatIdentityConfidence(item.detectionConfidence)}
                        </p>
                        <p className="text-gray-500" data-testid={`scan-catalogue-confidence-${idx}`}>
                          <span className="font-medium text-gray-600">
                            {lang === 'fr' ? 'Correspondance catalogue' : 'Catalogue match'}:
                          </span>{' '}
                          <span className={isFoodMatched ? 'text-emerald-700 font-medium' : 'text-amber-700 font-medium'}>
                            {isFoodMatched
                              ? item.match.matchConfidence >= 0.8
                                ? lang === 'fr'
                                  ? 'Forte'
                                  : 'Strong'
                                : lang === 'fr'
                                  ? 'Confirmée par vous'
                                  : 'Confirmed'
                              : item.match.decision === 'AMBIGUOUS'
                                ? lang === 'fr'
                                  ? 'Plusieurs options'
                                  : 'Multiple options'
                                : lang === 'fr'
                                  ? 'À confirmer'
                                  : 'Needs selection'}
                          </span>
                        </p>
                        <p className="text-gray-500" data-testid={`scan-portion-confidence-${idx}`}>
                          <span className="font-medium text-gray-600">{t('scan_portion_confidence_label')}:</span>{' '}
                          <span className={isPortionConfirmed ? 'text-emerald-700 font-medium' : 'text-amber-700 font-medium'}>
                            {isPortionConfirmed && item.estimatedPortion.confirmedUnitLabel
                              ? t('scan_portion_unit_confirmed', { unit: item.estimatedPortion.confirmedUnitLabel })
                              : isPortionConfirmed && item.estimatedPortion.estimatedWeight !== null
                                ? item.estimatedPortion.portionConfidenceLevel === 'serving_estimate'
                                  ? t('scan_portion_serving_estimate', { g: item.estimatedPortion.estimatedWeight })
                                  : t('scan_portion_user_entered', { g: item.estimatedPortion.estimatedWeight })
                                : t('scan_portion_unmeasured')}
                          </span>
                        </p>
                      </div>
                    </div>
                  </details>

                  {/* Food Match Status Row */}
                  <div className="mt-2 flex items-center flex-wrap gap-1.5">
                    {!isFoodMatched ? (
                      <>
                        <AlertCircle size={14} className="text-amber-500 shrink-0" />
                        <span className="text-xs font-medium text-amber-700">
                          {primarySuggestion
                            ? t('scan_suggested_confirm', { name: primarySuggestion.name })
                            : item.match.decision === 'AMBIGUOUS'
                              ? t('scan_multiple_matches')
                              : item.match.decision === 'UNKNOWN' && !hasAnySuggestions
                                ? t('scan_not_in_catalogue')
                                : t('scan_needs_confirmation')}
                        </span>
                      </>
                    ) : (
                      <>
                        <CheckCircle size={14} className="text-emerald-600 shrink-0" />
                        <span
                          data-testid={`scan-matched-label-${idx}`}
                          className="text-xs font-semibold text-emerald-700"
                        >
                          {ui.isPreselected
                            ? t('scan_preselected_match', { name: item.foodKnowledge?.name || '' })
                            : t('scan_food_confirmed', { name: item.foodKnowledge?.name || '' })}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleUnconfirmFood(idx)}
                          className="ml-1 text-xs font-semibold text-gray-500 hover:text-gray-700 underline"
                        >
                          {t('scan_change')}
                        </button>
                      </>
                    )}
                  </div>

                  {/* Top-3 Closest Matches 1-Tap Swap Strip (only for AI auto-matched guesses before manual selection) */}
                  {ui.included && !ui.userConfirmedIdentity && top3Alternatives.length > 0 && isFoodMatched && (
                    <div
                      data-testid={`scan-alternatives-strip-${idx}`}
                      className="mt-2 flex items-center flex-wrap gap-1.5"
                    >
                      <span className="text-[11px] text-gray-500 font-medium">
                        {t('scan_alt_switch_prefix', { name: item.foodKnowledge?.name || item.detectedLabel })}
                      </span>
                      {top3Alternatives.map(alt => (
                        <button
                          key={alt.foodKnowledgeId}
                          type="button"
                          data-testid={`scan-alt-chip-${idx}-${alt.foodKnowledgeId}`}
                          onClick={() => handleCandidateSelection(idx, alt.foodKnowledgeId)}
                          className="px-2.5 py-1 rounded-full bg-gray-100 hover:bg-emerald-100 hover:text-emerald-800 text-[11px] font-semibold text-gray-700 transition-colors"
                        >
                          {alt.name}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {items.length > 0 && (
                  <button
                    type="button"
                    aria-label={t('scan_remove_item')}
                    onClick={() => handleRemoveItem(idx)}
                    className="p-1.5 rounded-full text-gray-500 hover:text-gray-700 hover:bg-gray-100 transition-colors shrink-0"
                  >
                    <X size={16} />
                  </button>
                )}
              </div>

              {/* Composite vs Component Conflict Alert */}
              {ui.conflictMessage && (
                <div
                  data-testid={`scan-composite-conflict-${idx}`}
                  role="alert"
                  className="bg-amber-50 border border-amber-200 rounded-xl p-2.5 space-y-2"
                >
                  <p className="text-xs text-amber-900 font-medium leading-snug">
                    {ui.conflictMessage}
                  </p>
                  {ui.conflictCompositeId && ui.conflictCompositeName && ui.pickerMode !== 'split' && (
                    <button
                      type="button"
                      data-testid={`scan-use-composite-only-${idx}`}
                      onClick={() => handleUseCompositeOnly(idx, ui.conflictCompositeId!)}
                      className="px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold transition-colors"
                    >
                      {t('scan_switch_to_composite_only', { composite: ui.conflictCompositeName })}
                    </button>
                  )}
                </div>
              )}

              {/* STEP 1: Compact Chooser for Ambiguous / Unknown / Overlapping Items */}
              {!isFoodMatched && (
                <div
                  data-testid={`scan-compact-chooser-${idx}`}
                  className="pt-2.5 border-t border-gray-100 space-y-2.5"
                >
                  {hasAnySuggestions ? (
                    <>
                      <p className="text-xs text-amber-700 font-medium">
                        {primarySuggestion
                          ? t('scan_confirm_suggestion_prompt')
                          : item.match.decision === 'AMBIGUOUS'
                            ? t('scan_multiple_matches_prompt')
                            : t('scan_possible_match_prompt')}
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {primarySuggestion && (
                          <button
                            type="button"
                            onClick={() => handleCandidateSelection(idx, primarySuggestion.foodKnowledgeId)}
                            className="min-h-[36px] px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 rounded-xl text-xs font-semibold text-white transition-colors inline-flex items-center gap-1"
                          >
                            <Check size={13} />
                            {t('scan_confirm_food_btn', { name: primarySuggestion.name })}
                          </button>
                        )}
                        {alternativeSuggestions.map(suggestion => (
                          <button
                            type="button"
                            key={suggestion.foodKnowledgeId}
                            onClick={() => handleCandidateSelection(idx, suggestion.foodKnowledgeId)}
                            className="min-h-[36px] px-3 py-1.5 bg-gray-100 hover:bg-gray-200 rounded-xl text-xs font-semibold text-gray-700 transition-colors"
                          >
                            {suggestion.name}
                          </button>
                        ))}
                      </div>
                    </>
                  ) : (
                    <div className="space-y-2">
                      <p className="text-xs text-amber-700 font-medium leading-relaxed">
                        {item.uncataloguedEstimate
                          ? t('scan_uncatalogued_notice')
                          : t('scan_unknown_mixed_notice')}
                      </p>
                      {relatedComponents.matches.length > 0 && ui.pickerMode === 'none' && (
                        <div className="flex flex-wrap gap-1.5">
                          {relatedComponents.matches.slice(0, 4).map(food => (
                            <button
                              type="button"
                              key={food.id}
                              onClick={() => handleCandidateSelection(idx, food.id)}
                              className="min-h-[36px] px-2.5 py-1 rounded-xl text-xs font-semibold border border-emerald-200 bg-emerald-50/70 text-emerald-900 hover:bg-emerald-100 transition-colors"
                            >
                              {food.name}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {item.uncataloguedEstimate && (
                    <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl p-2.5 space-y-2">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-emerald-900">
                          {item.uncataloguedEstimate.portionLabel}
                        </span>
                        <span className="font-bold text-emerald-700 tabular-nums">
                          ~{item.uncataloguedEstimate.calories} kcal
                        </span>
                      </div>
                      <button
                        type="button"
                        data-testid={`scan-use-estimate-${idx}`}
                        onClick={() => handleUseUncataloguedEstimate(idx)}
                        className="w-full min-h-[38px] px-3 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold transition-colors"
                      >
                        {t('scan_use_estimate_btn', { kcal: item.uncataloguedEstimate.calories })}
                      </button>
                    </div>
                  )}

                  {(!isFoodMatched || item.isUncataloguedEstimate) && (
                    <div className="space-y-2">
                      <button
                        type="button"
                        data-testid="results-google-ground-btn"
                        disabled={Boolean(groundingByIdx[idx]?.loading)}
                        onClick={() => void handleGoogleGroundItem(idx, item.detectedLabel)}
                        className="min-h-[36px] px-3 py-1.5 rounded-xl bg-gray-50 hover:bg-gray-100 border border-gray-200 text-xs font-semibold text-gray-800 inline-flex items-center gap-1.5 transition-colors"
                      >
                        {groundingByIdx[idx]?.loading ? (
                          <Loader2 size={13} className="animate-spin text-emerald-700" />
                        ) : (
                          <Globe size={13} className="text-emerald-700" />
                        )}
                        <span>
                          {lang === 'fr' ? 'Estimer les valeurs (IA)' : 'Look up nutrition (AI)'}
                        </span>
                      </button>
                      {groundingByIdx[idx]?.error && (
                        <p role="alert" className="text-[11px] text-amber-800">
                          {groundingByIdx[idx]?.error}
                        </p>
                      )}
                      {groundingByIdx[idx]?.data && groundingByIdx[idx]?.data?.found && (
                        <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-2.5 space-y-1.5 text-xs">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-gray-900">
                              {groundingByIdx[idx]!.data!.name}
                            </span>
                            <span className="font-bold text-emerald-700 tabular-nums">
                              ~{groundingByIdx[idx]!.data!.calories} kcal
                            </span>
                          </div>
                          <p className="text-[11px] text-gray-600 tabular-nums">
                            {groundingByIdx[idx]!.data!.servingSizeText} · P {groundingByIdx[idx]!.data!.protein}g · C {groundingByIdx[idx]!.data!.carbs}g · F {groundingByIdx[idx]!.data!.fat}g
                          </p>
                          {groundingByIdx[idx]!.data!.sources.length > 0 && (
                            <div className="flex flex-wrap gap-1.5">
                              {groundingByIdx[idx]!.data!.sources.map(src => (
                                <a
                                  key={src.uri}
                                  href={src.uri}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-white border border-gray-200 text-[10px] font-semibold text-emerald-800 hover:underline max-w-[200px] truncate"
                                >
                                  <ExternalLink size={10} className="shrink-0" />
                                  <span className="truncate">{src.title}</span>
                                </a>
                              ))}
                            </div>
                          )}
                          <button
                            type="button"
                            onClick={() => handleApplyGroundedEstimate(idx, groundingByIdx[idx]!.data!)}
                            className="w-full min-h-[34px] px-3 py-1 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-bold"
                          >
                            {lang === 'fr' ? 'Appliquer cette estimation' : 'Use this estimate'}
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Explicit actions for unknown / mixed dishes: Choose match OR Split into components */}
                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() =>
                        updateUiState(idx, {
                          pickerMode: ui.pickerMode === 'choose' ? 'none' : 'choose',
                          pickerQuery: ''
                        })
                      }
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold border inline-flex items-center gap-1.5 transition-colors ${
                        ui.pickerMode === 'choose'
                          ? 'bg-emerald-700 text-white border-emerald-700'
                          : 'bg-white text-emerald-700 border-emerald-200 hover:bg-emerald-50'
                      }`}
                    >
                      <Search size={13} />
                      {t('scan_choose_catalogue_match')}
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        updateUiState(idx, {
                          pickerMode: ui.pickerMode === 'split' ? 'none' : 'split',
                          pickerQuery: ''
                        })
                      }
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold border inline-flex items-center gap-1.5 transition-colors ${
                        ui.pickerMode === 'split'
                          ? 'bg-emerald-700 text-white border-emerald-700'
                          : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-50'
                      }`}
                    >
                      <Split size={13} />
                      {t('scan_split_components')}
                    </button>
                  </div>

                  {/* Inline Catalogue Picker (Choose Single Match OR Split into Separate Components) */}
                  {ui.pickerMode !== 'none' && (
                    <div className="bg-gray-50 border border-gray-200 rounded-xl p-3 space-y-2.5">
                      {ui.pickerMode === 'split' && (
                        <p className="text-xs text-gray-600 leading-snug">
                          {t('scan_split_helper', { name: item.detectedLabel })}
                        </p>
                      )}

                      {relatedComponents.unmatchedTerms.length > 0 && (
                        <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">
                          {t('scan_unmatched_components_note', {
                            terms: relatedComponents.unmatchedTerms.join(', ')
                          })}
                        </p>
                      )}

                      {relatedComponents.matches.length > 0 && !ui.pickerQuery.trim() && (
                        <div className="flex flex-wrap gap-1.5">
                          {relatedComponents.matches.map(food => {
                            const selected = ui.splitSelectedIds.includes(food.id);
                            return (
                              <button
                                type="button"
                                key={food.id}
                                onClick={() =>
                                  ui.pickerMode === 'choose'
                                    ? handleCandidateSelection(idx, food.id)
                                    : handleToggleSplitCandidate(idx, food.id)
                                }
                                className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition-colors ${
                                  ui.pickerMode === 'split' && selected
                                    ? 'bg-emerald-700 text-white border-emerald-700'
                                    : 'bg-white text-gray-700 border-gray-200 hover:bg-emerald-50'
                                }`}
                              >
                                {ui.pickerMode === 'split' && selected ? '✓ ' : ''}
                                {food.name}
                              </button>
                            );
                          })}
                        </div>
                      )}

                      <div className="relative">
                        <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
                        <input
                          type="text"
                          value={ui.pickerQuery}
                          onChange={e => updateUiState(idx, { pickerQuery: e.target.value })}
                          placeholder={t('scan_search_catalogue')}
                          aria-label={t('scan_search_catalogue')}
                          className="w-full pl-8 pr-3 py-2 text-xs bg-white border border-gray-200 rounded-lg focus:outline-none focus:border-emerald-700"
                        />
                      </div>

                      <div className="max-h-40 overflow-y-auto space-y-1">
                        {pickerResults.length === 0 ? (
                          <p className="text-xs text-gray-500 py-2 text-center">
                            {t('scan_no_catalogue_results')}
                          </p>
                        ) : (
                          pickerResults.map(food => {
                            const selected = ui.splitSelectedIds.includes(food.id);
                            const foodGrams = parseServingGrams(food.servingSizeText);
                            return (
                              <button
                                type="button"
                                key={food.id}
                                onClick={() =>
                                  ui.pickerMode === 'choose'
                                    ? handleCandidateSelection(idx, food.id)
                                    : handleToggleSplitCandidate(idx, food.id)
                                }
                                className={`w-full text-left px-2.5 py-2 rounded-lg text-xs flex items-center justify-between transition-colors ${
                                  ui.pickerMode === 'split' && selected
                                    ? 'bg-emerald-100 text-emerald-900 font-semibold'
                                    : 'bg-white hover:bg-emerald-50 text-gray-800'
                                }`}
                              >
                                <span className="truncate pr-2">
                                  {food.name}
                                  <span className="text-gray-500 font-normal ml-1">
                                    ({food.servingSizeText}{foodGrams ? '' : ''})
                                  </span>
                                </span>
                                <span className="text-emerald-700 font-semibold shrink-0">
                                  {food.calories} kcal
                                </span>
                              </button>
                            );
                          })
                        )}
                      </div>

                      {ui.pickerMode === 'split' && (
                        <button
                          type="button"
                          disabled={ui.splitSelectedIds.length === 0}
                          onClick={() => handleReplaceWithComponents(idx)}
                          className="w-full py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:bg-gray-300 disabled:text-gray-500 text-white text-xs font-semibold transition-colors"
                        >
                          {t('scan_replace_with_components', { n: ui.splitSelectedIds.length })}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* STEP 2: Confirm Portion Weight (only after food identity is confirmed) */}
              {isFoodMatched && item.foodKnowledge && (
                <div className="pt-2.5 border-t border-gray-100 space-y-2.5">
                  {isPortionConfirmed && item.estimatedPortion.estimatedWeight !== null ? (
                    <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl p-3 flex items-center justify-between gap-2">
                      <div className="space-y-0.5 min-w-0">
                        <p className="text-xs font-semibold text-emerald-800">
                          {item.estimatedPortion.confirmedUnitLabel
                            ? t('scan_portion_unit_confirmed', { unit: item.estimatedPortion.confirmedUnitLabel })
                            : item.estimatedPortion.portionConfidenceLevel === 'serving_estimate'
                              ? t('scan_portion_serving_estimate', { g: item.estimatedPortion.estimatedWeight })
                              : t('scan_portion_user_entered', { g: item.estimatedPortion.estimatedWeight })}
                        </p>
                        {previewNutrition && previewNutrition.valid && (
                          <p className="text-xs text-emerald-700">
                            {t('scan_estimated_preview', {
                              kcal: previewNutrition.calories,
                              p: previewNutrition.protein,
                              c: previewNutrition.carbs,
                              f: previewNutrition.fat
                            })}
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => handleEditPortion(idx)}
                        className="text-xs font-semibold text-emerald-700 hover:text-emerald-900 underline shrink-0"
                      >
                        {t('scan_edit_portion')}
                      </button>
                    </div>
                  ) : (
                    <div className="bg-gray-50 border border-gray-200 rounded-xl p-3 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-semibold text-gray-800">
                          {t('scan_portion_step_title')}
                        </p>
                        {baseServingGrams !== null && (
                          <span className="text-[11px] text-gray-500">
                            {t('scan_documented_serving_label', {
                              serving: servingText,
                              g: baseServingGrams
                            })}
                          </span>
                        )}
                      </div>

                      {/* Smart Food Memory: "Use your usual portion?" (never auto-applied or claimed as photo-measured) */}
                      {(() => {
                        if (ui.ignoredUsualPrompt) return null;
                        const usual = usualSuggestionsByIdx[idx];
                        if (!usual) return null;
                        return (
                          <div
                            data-testid={`scan-usual-portion-prompt-${idx}`}
                            className="bg-emerald-50/90 border border-emerald-200 rounded-xl p-2.5 space-y-2"
                          >
                            <div className="space-y-0.5">
                              <p className="text-xs font-bold text-emerald-900">
                                {lang === 'fr'
                                  ? `Utiliser votre portion habituelle (${usual.usualUnitLabel}${usual.usualGrams > 0 ? ` · ~${usual.usualGrams}g` : ''}) ?`
                                  : `Use your usual portion (${usual.usualUnitLabel}${usual.usualGrams > 0 ? ` · ~${usual.usualGrams}g` : ''})?`}
                              </p>
                              <p className="text-[11px] text-emerald-800/90 leading-snug">
                                {lang === 'fr' ? usual.sourceNoteFr : usual.sourceNoteEn}
                              </p>
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              <button
                                type="button"
                                data-testid={`scan-usual-accept-${idx}`}
                                onClick={() => handleAcceptUsualPortion(idx, usual)}
                                className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors"
                              >
                                {lang === 'fr' ? 'Accepter' : 'Accept'}
                              </button>
                              <button
                                type="button"
                                data-testid={`scan-usual-edit-${idx}`}
                                onClick={() => handleEditUsualPortion(idx, usual)}
                                className="px-3 py-1.5 rounded-lg bg-white border border-emerald-200 text-emerald-800 hover:bg-emerald-100 text-xs font-semibold transition-colors"
                              >
                                {lang === 'fr' ? 'Modifier' : 'Edit'}
                              </button>
                              <button
                                type="button"
                                data-testid={`scan-usual-ignore-${idx}`}
                                onClick={() => handleIgnoreUsualPortion(idx)}
                                className="px-3 py-1.5 rounded-lg text-gray-600 hover:text-gray-900 text-xs font-semibold"
                              >
                                {lang === 'fr' ? 'Ignorer' : 'Ignore'}
                              </button>
                            </div>
                          </div>
                        );
                      })()}

                      {/* Optional Visual Reference Cue */}
                      <p className="text-[11px] text-gray-500 leading-snug">
                        {item.foodKnowledge.category === 'Drinks'
                          ? lang === 'fr'
                            ? 'Repère visuel : 1 verre standard ≈ 250 ml, 1 canette ≈ 330 ml, 1 bouteille moyenne ≈ 500 ml.'
                            : 'Visual guide: 1 standard glass ≈ 250ml, 1 can ≈ 330ml, 1 medium bottle ≈ 500ml.'
                          : lang === 'fr'
                            ? 'Repère visuel : 1 paume ≈ 100g de poisson/viande, 1 poing ≈ 150–200g de riz/féculent, 1 louche ≈ 120g de sauce.'
                            : 'Visual guide: 1 palm ≈ 100g fish/meat, 1 fist ≈ 150–200g rice/starch, 1 ladle ≈ 120g soup/stew.'}
                      </p>

                      {/* Case A: Documented serving weight in grams -> Small/Regular/Large estimates (0.5x / 1x / 1.5x) */}
                      {baseServingGrams !== null && portionOptions.length > 0 ? (
                        <div className="space-y-1.5">
                          <p className="text-[11px] text-gray-600">
                            {t('scan_estimates_not_measured')}
                          </p>
                          <div className="grid grid-cols-3 gap-2">
                            {portionOptions.map(opt => {
                              const label =
                                opt.key === 'small'
                                  ? t('scan_preset_small')
                                  : opt.key === 'regular'
                                    ? t('scan_preset_regular')
                                    : t('scan_preset_large');
                              const isSelected =
                                ui.selectedPreset === opt.key &&
                                parsedDraftGrams === opt.grams;
                              return (
                                <button
                                  type="button"
                                  key={opt.key}
                                  onClick={() => handleSelectPreset(idx, opt.key, opt.grams)}
                                  className={`min-h-[48px] py-2 px-2 rounded-xl border text-center transition-colors duration-150 ${
                                    isSelected
                                      ? 'bg-emerald-600 text-white border-emerald-600'
                                      : 'bg-white text-gray-700 border-gray-200 hover:border-emerald-300'
                                  }`}
                                >
                                  <div className="text-[11px] font-semibold leading-tight">{label}</div>
                                  <div className={`text-xs font-bold mt-0.5 tabular-nums ${isSelected ? 'text-emerald-50' : 'text-emerald-700'}`}>
                                    ~{opt.grams}g
                                  </div>
                                </button>
                              );
                            })}
                          </div>

                          {/* Cameroonian Local-Unit Portion Picker (grounded strictly in documented serving weight) */}
                          {localUnitOptions.length > 0 && (
                            <div data-testid={`local-unit-picker-${idx}`} className="pt-2 space-y-1.5">
                              <p className="text-[11px] font-semibold text-gray-700">
                                {t('local_units_label')}
                              </p>
                              <div className="flex flex-wrap gap-2">
                                {localUnitOptions.map(unit => {
                                  const active = parsedDraftGrams === unit.grams;
                                  return (
                                    <button
                                      key={unit.id}
                                      type="button"
                                      data-testid={`local-unit-btn-${idx}-${unit.id}`}
                                      onClick={() => handleSelectLocalUnit(idx, unit)}
                                      className={`min-h-[44px] px-3 py-1.5 rounded-xl border text-xs font-semibold transition-colors duration-150 whitespace-nowrap ${
                                        active
                                          ? 'bg-emerald-700 text-white border-emerald-700'
                                          : 'bg-white text-gray-800 border-gray-200 hover:border-emerald-400'
                                      }`}
                                    >
                                      <span>{lang === 'fr' ? unit.labelFr : unit.labelEn}</span>
                                      <span className={`ml-1.5 tabular-nums ${active ? 'text-emerald-100' : 'text-gray-500'}`}>
                                        (~{unit.grams}g)
                                      </span>
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          )}
                        </div>
                      ) : (
                        /* Case B: Drink container (ml) or unit-based serving -> 1-tap container pills without fabricating grams */
                        <div className="space-y-2.5">
                          {containerUnitOptions.length > 0 && (
                            <div data-testid={`container-unit-picker-${idx}`} className="space-y-1.5">
                              <p className="text-[11px] font-semibold text-gray-700">
                                {t('scan_container_units_label')}
                              </p>
                              <div className="flex flex-wrap gap-2">
                                {containerUnitOptions.map(opt => {
                                  const label = lang === 'fr' ? opt.labelFr : opt.labelEn;
                                  const active = ui.selectedUnitLabel === label;
                                  return (
                                    <button
                                      key={opt.id}
                                      type="button"
                                      data-testid={`container-unit-btn-${idx}-${opt.id}`}
                                      onClick={() => handleSelectContainerOption(idx, opt)}
                                      className={`min-h-[44px] px-3 py-1.5 rounded-xl border text-xs font-semibold transition-colors whitespace-nowrap ${
                                        active
                                          ? 'bg-emerald-700 text-white border-emerald-700'
                                          : 'bg-white text-gray-800 border-gray-200 hover:border-emerald-400'
                                      }`}
                                    >
                                      {label}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          )}
                          <div className="bg-amber-50 border border-amber-200 rounded-lg p-2.5 space-y-2">
                            <p className="text-xs text-amber-800 leading-snug">
                              {t('scan_missing_serving_weight_notice', { serving: servingText })}
                            </p>
                            {matchedCatalogItem && onManualAdd && (
                              <button
                                type="button"
                                onClick={() => onManualAdd(matchedCatalogItem)}
                                className="text-xs font-semibold text-emerald-700 hover:text-emerald-900 underline"
                              >
                                {t('scan_log_by_serving_btn', { serving: servingText })}
                              </button>
                            )}
                          </div>
                        </div>
                      )}

                      {/* Editable Grams Input (No silent upper cap!) */}
                      <div className="space-y-2">
                        <div>
                          <label
                            htmlFor={`scan-grams-${idx}`}
                            className="block text-[11px] font-medium text-gray-600 mb-1"
                          >
                            {t('scan_grams_input_label')}
                          </label>
                          <div className="flex items-center bg-white rounded-xl px-3 py-2 border border-gray-200 focus-within:border-emerald-700">
                            <input
                              id={`scan-grams-${idx}`}
                              type="text"
                              inputMode="decimal"
                              aria-label={`${item.foodKnowledge.name} ${t('scan_grams_input_label')}`}
                              aria-invalid={ui.touchedGrams && parsedDraftGrams === null}
                              aria-describedby={ui.touchedGrams && parsedDraftGrams === null ? `scan-grams-error-${idx}` : undefined}
                              placeholder={t('scan_grams_placeholder')}
                              value={ui.gramsDraft}
                              onChange={e => handleGramsDraftChange(idx, e.target.value)}
                              className="flex-1 bg-transparent text-sm font-semibold text-gray-900 focus:outline-none"
                            />
                            <span className="text-gray-500 font-medium text-sm ml-2">g</span>
                          </div>
                          {ui.touchedGrams && parsedDraftGrams === null && (
                            <p id={`scan-grams-error-${idx}`} className="text-xs text-red-700 mt-1" role="alert">
                              {t('scan_invalid_grams_error')}
                            </p>
                          )}
                        </div>

                        {/* Reference serving weight input ONLY when catalogue item has no documented gram weight */}
                        {baseServingGrams === null && (
                          <div>
                            <label
                              htmlFor={`scan-ref-grams-${idx}`}
                              className="block text-[11px] font-medium text-gray-600 mb-1"
                            >
                              {t('scan_reference_serving_label', { serving: servingText })}
                            </label>
                            <div className="flex items-center bg-white rounded-xl px-3 py-2 border border-gray-200 focus-within:border-emerald-700">
                              <input
                                id={`scan-ref-grams-${idx}`}
                                type="text"
                                inputMode="decimal"
                                aria-label={t('scan_reference_serving_label', { serving: servingText })}
                                aria-invalid={ui.touchedRefGrams && parsedRefGrams === null}
                                aria-describedby={ui.touchedRefGrams && parsedRefGrams === null ? `scan-ref-grams-error-${idx}` : undefined}
                                placeholder={t('scan_reference_serving_placeholder')}
                                value={ui.refGramsDraft}
                                onChange={e => handleRefGramsDraftChange(idx, e.target.value)}
                                className="flex-1 bg-transparent text-sm font-semibold text-gray-900 focus:outline-none"
                              />
                              <span className="text-gray-500 font-medium text-sm ml-2">g</span>
                            </div>
                            {ui.touchedRefGrams && parsedRefGrams === null && (
                              <p id={`scan-ref-grams-error-${idx}`} className="text-xs text-red-700 mt-1" role="alert">
                                {t('scan_invalid_reference_grams_error')}
                              </p>
                            )}
                          </div>
                        )}
                      </div>

                      {parsedDraftGrams !== null &&
                        (parsedDraftGrams > 1200 || ((baseServingGrams ?? baseServingMl) !== null && parsedDraftGrams > (baseServingGrams ?? baseServingMl)! * 3.5)) && (() => {
                          const warningUnit = baseServingGrams === null && baseServingMl !== null ? 'ml' : 'g';
                          return (
                            <div
                              data-testid={`scan-portion-warning-${idx}`}
                              role="status"
                              className="bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-2 text-[11px] text-amber-900 font-medium leading-snug"
                            >
                              {lang === 'fr'
                                ? `Portion inhabituellement élevée (${parsedDraftGrams}${warningUnit}). Vérifiez le chiffre avant de confirmer si ce n’est pas un plat partagé.`
                                : `Unusually large portion (${parsedDraftGrams}${warningUnit}). Double-check the number before confirming unless this is a shared serving.`}
                            </div>
                          );
                        })()}

                      {previewNutrition && previewNutrition.valid && (
                        <p className="text-xs text-emerald-700 font-medium">
                          {t('scan_estimated_preview', {
                            kcal: previewNutrition.calories,
                            p: previewNutrition.protein,
                            c: previewNutrition.carbs,
                            f: previewNutrition.fat
                          })}
                        </p>
                      )}

                      <button
                        type="button"
                        disabled={!canConfirmPortion}
                        onClick={() => handleConfirmPortion(idx)}
                        className="w-full min-h-[48px] py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-gray-300 disabled:text-gray-500 text-white text-xs font-bold transition-colors duration-150 inline-flex items-center justify-center gap-1.5"
                      >
                        <Check size={14} />
                        {canConfirmPortion && parsedDraftGrams !== null
                          ? t('scan_confirm_portion_btn', { g: parsedDraftGrams })
                          : t('scan_confirm_portion_disabled_btn')}
                      </button>
                    </div>
                  )}
                </div>
              )}
            </motion.div>
          );
        })}

        {hasNoItems && (
          <div
            data-testid="scan-empty-recovery"
            className="bg-emerald-50/60 border border-emerald-100 rounded-2xl p-6 text-center space-y-3"
          >
            <AlertCircle size={38} className="mx-auto text-emerald-600" />
            <h3 className="text-gray-900 font-bold text-base">
              {t('scan_empty_recovery_title')}
            </h3>
            <p className="text-sm text-gray-600 leading-relaxed">
              {result.statusMessage || t('scan_empty_recovery_desc')}
            </p>
            <div className="pt-1 flex justify-center">
              <button
                type="button"
                data-testid="scan-empty-quick-log-btn"
                onClick={() => onManualAdd?.(null)}
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-sm inline-flex items-center gap-2 transition-colors"
              >
                <Search size={16} />
                <span>{t('scan_empty_quick_log_btn')}</span>
              </button>
            </div>
          </div>
        )}

        {/* Add Missing Food Button */}
        <div className="pt-1 flex justify-center">
          <button
            type="button"
            onClick={() => onManualAdd?.(null)}
            className="flex items-center text-emerald-700 font-medium text-sm hover:text-emerald-800 transition-colors bg-emerald-50 px-4 py-2 rounded-full"
          >
            <Plus size={16} className="mr-1" />
            {t('scan_add_missing_food')}
          </button>
        </div>

        {/* Ask MboaFit Visual Photo Q&A (tucked calmly below detected food cards) */}
        <div
          data-testid="results-visual-qa"
          className="rounded-2xl border border-gray-200 bg-gray-50/80 overflow-hidden"
        >
          <button
            type="button"
            aria-expanded={qaOpen}
            onClick={() => setQaOpen(prev => !prev)}
            className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left text-xs font-bold text-gray-800 hover:bg-gray-100 transition-colors"
          >
            <span className="inline-flex items-center gap-1.5">
              <MessageCircle size={14} className="text-emerald-700 shrink-0" />
              <span>{lang === 'fr' ? 'Poser une question sur cette assiette' : 'Ask about this plate'}</span>
            </span>
            <span className="text-[11px] font-semibold text-emerald-700">
              {qaOpen ? (lang === 'fr' ? 'Masquer' : 'Hide') : lang === 'fr' ? 'Ouvrir' : 'Ask'}
            </span>
          </button>
          {qaOpen && (
            <div className="px-3.5 pb-3.5 pt-1 space-y-2.5 border-t border-gray-200/70">
              <div className="flex flex-wrap gap-1.5">
                {(lang === 'fr'
                  ? [
                      'Y a-t-il des signes d’huile ajoutée ?',
                      'Comment équilibrer ce repas ?',
                      'Quelle cuisson voyez-vous ?'
                    ]
                  : [
                      'Is this visibly oily?',
                      'How can I balance this plate?',
                      'What cooking style do you see?'
                    ]
                ).map(chip => (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => void handleAskVisualQuestion(chip)}
                    className="px-2.5 py-1 rounded-full bg-white border border-gray-200 hover:border-emerald-400 text-[11px] font-semibold text-gray-700 transition-colors"
                  >
                    {chip}
                  </button>
                ))}
              </div>
              <form
                onSubmit={e => {
                  e.preventDefault();
                  void handleAskVisualQuestion();
                }}
                className="flex gap-2"
              >
                <input
                  type="text"
                  maxLength={160}
                  value={qaQuestion}
                  onChange={e => setQaQuestion(e.target.value)}
                  placeholder={lang === 'fr' ? 'Votre question...' : 'Ask a short visual question...'}
                  aria-label={lang === 'fr' ? 'Question sur cette assiette' : 'Question about this plate'}
                  className="flex-1 min-w-0 min-h-[38px] px-3 rounded-xl bg-white border border-gray-200 text-xs text-gray-900 focus:outline-none focus:ring-2 focus:ring-emerald-700"
                />
                <button
                  type="submit"
                  disabled={qaLoading || qaQuestion.trim().length < 2}
                  className="min-h-[38px] px-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-xs font-bold shrink-0"
                >
                  {qaLoading ? <Loader2 size={14} className="animate-spin" /> : lang === 'fr' ? 'Envoyer' : 'Ask'}
                </button>
              </form>
              {qaError && (
                <p role="alert" className="text-[11px] text-amber-800 font-medium">
                  {qaError}
                </p>
              )}
              {qaAnswer && (
                <p data-testid="results-visual-qa-answer" className="text-xs text-gray-800 bg-white border border-emerald-200 rounded-xl p-2.5 leading-relaxed">
                  {qaAnswer}
                </p>
              )}
            </div>
          )}
        </div>

        {/* Subtle Kitchen Scale Note (moved below cards so food selection comes first) */}
        {!hasNoItems && (
          <div className="flex items-start gap-2 px-1 text-[11px] text-gray-500 leading-snug">
            <Scale size={14} className="text-emerald-700 shrink-0 mt-0.5" />
            <p>{t('scan_kitchen_scale_tip')}</p>
          </div>
        )}
      </div>

      {/* Footer Actions */}
      <div className="p-5 pb-10 bg-white border-t border-gray-100 flex flex-col space-y-3 shrink-0">
        {compositeConflicts.length > 0 && (
          <p data-testid="scan-footer-composite-conflict" className="text-center text-amber-700 text-xs font-semibold" role="alert">
            {t('scan_composite_conflict_footer')}
          </p>
        )}
        {compositeConflicts.length === 0 && !canProceed && !hasNoItems && !hasLowQuality && (
          <p role="status" className="text-center text-amber-700 text-xs font-medium">
            {t('scan_confirm_both_prompt')}
          </p>
        )}
        {canProceed && unconfirmedCount > 0 && (
          <p className="text-center text-gray-500 text-xs">
            {t('scan_unconfirmed_excluded_note', { n: unconfirmedCount })}
          </p>
        )}
        <div className="flex space-x-3">
          <button
            type="button"
            onClick={onRetake}
            className="flex-1 min-h-[48px] py-3 rounded-2xl border-2 border-gray-200 text-gray-700 font-semibold flex justify-center items-center transition-colors duration-150"
          >
            <RefreshCcw size={18} className="mr-2" />
            {t('scan_retake')}
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={!canProceed}
            className="flex-1 min-h-[48px] py-3 rounded-2xl bg-emerald-700 hover:bg-emerald-800 text-white font-semibold flex justify-center items-center shadow-sm disabled:bg-gray-300 disabled:text-gray-500 disabled:shadow-none transition-colors duration-150"
          >
            {t('scan_view_analysis')}
            <ChevronRight size={18} className="ml-1" />
          </button>
        </div>
      </div>
    </div>
  );
}
