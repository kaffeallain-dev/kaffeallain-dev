import React, { useState, useEffect, useRef } from 'react';
import { AuthProvider } from './context/AuthContext';
import { DataProvider, useData } from './context/DataContext';
import DashboardView from './views/DashboardView';
import LogFoodView from './views/LogFoodView';
import OnboardingView from './views/OnboardingView';
import SettingsView from './views/SettingsView';
import AnalyticsView from './views/AnalyticsView';

import { CameraScreen } from './components/CameraScreen';
import { ScanningScreen } from './components/ScanningScreen';
import { ResultsScreen } from './components/ResultsScreen';
import { SummaryScreen } from './components/SummaryScreen';
import WelcomeScreen from './components/WelcomeScreen';
import { MboaArenaView } from './components/MboaArenaView';
import { WeeklyRecapDemoView } from './components/WeeklyRecapDemoView';
import { isRecapDemoEnabled } from './features/recapDemo/fictionalRecapDemoFixtures';
import { FoodRecognitionPipeline } from './features/vision/domain/pipeline/FoodRecognitionPipeline';
import { ProcessedImageResult } from './features/vision/presentation/acquisition/CameraEngine';
import { FoodRecognitionResult } from './features/vision/domain/pipeline/FoodRecognitionPipelineTypes';
import { MealCategory, FoodItemTemplate, ConsumptionRecord } from './types';
import { Home, PieChart, Camera, User, Utensils, AlertCircle, CloudUpload, CheckCircle2, Clock, WifiOff } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { isScanItemReadyForLogging, getScanItemNutrition } from './features/vision/domain/pipeline/scanPortionHelpers';
import { useI18n } from './lib/i18n';
import { useTheme } from './lib/theme';
import { useNetworkProfile } from './lib/networkProfile';
import { usePrefersReducedMotion } from './lib/usePrefersReducedMotion';
import {
  PendingScanItem,
  EnqueuePendingScanResult,
  EnqueuePendingScanFailureReason,
  loadPendingScans,
  enqueuePendingScanWithStatus,
  replaceOldestPendingScanWithStatus,
  removePendingScan
} from './features/vision/data/pendingScanQueue';
import { safeStorageGetItem, safeStorageSetItem } from './lib/safeStorage';
import MonthlyRecapView from './features/recap/MonthlyRecapView';
import WeeklyRecapView from './features/recap/WeeklyRecapView';
import {
  getDevProPreviewOverride,
  setDevProPreviewOverride,
  isOwnerPro,
  isDevPreviewAllowed
} from './features/entitlements/proEntitlement';
import { BarcodeLookupMatch } from './features/vision/data/barcodeLookup';
import { recordConfirmedScanMeal } from './features/vision/data/foodMemoryStore';
import { getCompletedDatesForOwner } from './features/nutrition/nutritionIntelligenceEngine';

type Tab = 'Home' | 'Meals' | 'Analytics' | 'Settings';
type ViewState = 'WELCOME' | 'ONBOARDING' | 'DASHBOARD' | 'CAMERA' | 'SCANNING' | 'RESULTS' | 'SUMMARY' | 'ARENA' | 'MONTHLY_RECAP' | 'WEEKLY_RECAP';

export interface MainAppProps {
  /** Optional dependency injection for isolated synthetic pipeline tests. */
  pipelineProcessFn?: typeof FoodRecognitionPipeline.process;
}

export function MainApp({ pipelineProcessFn = FoodRecognitionPipeline.process }: MainAppProps = {}) {
  const { 
    settings, 
    updateSettings,
    isLoading,
    addConsumption, 
    deleteConsumption,
    showImportPrompt, 
    importLocalData, 
    dismissImportPrompt,
    selectedDateConsumptions,
    allConsumptions,
    syncStatus,
    syncError,
    retrySync
  } = useData();
  const { t } = useI18n();
  const { theme, isDark } = useTheme();
  const network = useNetworkProfile();
  const prefersReducedMotion = usePrefersReducedMotion();

  const [currentTab, setCurrentTab] = useState<Tab>('Home');
  const [viewState, setViewState] = useState<ViewState>('DASHBOARD');
  const [hasInitializedView, setHasInitializedView] = useState(false);
  const [isWelcomeReplay, setIsWelcomeReplay] = useState(false);
  
  const [logMealContext, setLogMealContext] = useState<{meal: MealCategory, food?: FoodItemTemplate | null, record?: ConsumptionRecord | null}>({ meal: 'Snacks' });
  
  const [capturedImage, setCapturedImage] = useState<ProcessedImageResult | null>(null);
  const [recognitionResult, setRecognitionResult] = useState<FoodRecognitionResult | null>(null);
  const [scanError, setScanError] = useState<string | null>(null);
  const [pendingSaveError, setPendingSaveError] = useState<{
    reason: EnqueuePendingScanFailureReason;
    existingCount: number;
    maxScans: number;
  } | null>(null);
  const [scanRetryStatus, setScanRetryStatus] = useState<{ attempt: number; maxAttempts: number } | null>(null);
  const [activePendingScanId, setActivePendingScanId] = useState<string | null>(null);
  const [pendingScans, setPendingScans] = useState<PendingScanItem[]>([]);
  const [undoToast, setUndoToast] = useState<{
    recordIds: string[];
    label: string;
    offlineSaved?: boolean;
  } | null>(null);
  const [monthlyRecapTarget, setMonthlyRecapTarget] = useState<{ year: number; monthIndex: number }>(() => {
    const now = new Date();
    return { year: now.getFullYear(), monthIndex: now.getMonth() };
  });
  const [devProPreview, setDevProPreview] = useState<boolean>(() =>
    getDevProPreviewOverride(settings.id || 'guest')
  );

  const isDeliberateReopenRef = useRef(false);
  const scanAbortControllerRef = useRef<AbortController | null>(null);
  const scanSessionSeqRef = useRef<number>(0);
  const inFlightScanImageRef = useRef<string | null>(null);
  const isSavingMealRef = useRef<boolean>(false);
  const undoToastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showInlineUndoToast = (records: ConsumptionRecord[], offlineSaved = false) => {
    if (undoToastTimerRef.current) {
      clearTimeout(undoToastTimerRef.current);
      undoToastTimerRef.current = null;
    }
    const label =
      records.length === 1
        ? t('toast_logged_named', { name: records[0].name })
        : records.length > 1
          ? t('toast_logged_named', { name: `${records[0].name} +${records.length - 1}` })
          : t('toast_saved_offline');
    setUndoToast({
      recordIds: records.map(r => r.id),
      label,
      offlineSaved
    });
    undoToastTimerRef.current = setTimeout(() => {
      setUndoToast(null);
      undoToastTimerRef.current = null;
    }, 3000);
  };

  const handleUndoLoggedMeal = async () => {
    if (!undoToast) return;
    if (undoToastTimerRef.current) {
      clearTimeout(undoToastTimerRef.current);
      undoToastTimerRef.current = null;
    }
    const idsToDelete = [...undoToast.recordIds];
    setUndoToast(null);
    for (const id of idsToDelete) {
      await deleteConsumption(id);
    }
  };

  useEffect(() => {
    return () => {
      scanSessionSeqRef.current += 1;
      if (scanAbortControllerRef.current) {
        scanAbortControllerRef.current.abort();
        scanAbortControllerRef.current = null;
      }
      inFlightScanImageRef.current = null;
      if (undoToastTimerRef.current) {
        clearTimeout(undoToastTimerRef.current);
      }
    };
  }, []);

  const activeOwnerId = settings.id || 'guest';
  const activeOwnerIdRef = useRef<string>(activeOwnerId);
  activeOwnerIdRef.current = activeOwnerId;
  const isProActive = isOwnerPro(activeOwnerId, {
    forceDevOverride: isDevPreviewAllowed() ? devProPreview : undefined
  });

  useEffect(() => {
    setDevProPreview(getDevProPreviewOverride(activeOwnerId));
  }, [activeOwnerId]);

  const handleOpenMonthlyRecap = (year: number, monthIndex: number) => {
    setMonthlyRecapTarget({ year, monthIndex });
    setViewState('MONTHLY_RECAP');
  };

  const handleBarcodeProductConfirm = async (product: BarcodeLookupMatch) => {
    if (isSavingMealRef.current) return;
    isSavingMealRef.current = true;
    const ownerAtStart = activeOwnerIdRef.current;
    try {
      const rec: ConsumptionRecord = {
        id: Date.now().toString() + Math.random().toString(),
        name: product.productName,
        calories: product.calories,
        protein: product.protein,
        carbs: product.carbs,
        fat: product.fat,
        servings: 1,
        mealCategory: 'Snacks',
        timestamp: Date.now(),
        foodId: product.catalogFood?.id,
        servingSizeText: product.servingLabel
      };
      await addConsumption(rec);
      if (activeOwnerIdRef.current !== ownerAtStart) return;
      setViewState('DASHBOARD');
      showInlineUndoToast([rec], !network.isOnline);
    } finally {
      isSavingMealRef.current = false;
    }
  };

  // Strict guest/account isolation: cancel active scans and clear ALL transient scan, camera,
  // error, undo toast, and meal-edit state immediately when the active owner changes.
  useEffect(() => {
    scanSessionSeqRef.current += 1;
    if (scanAbortControllerRef.current) {
      scanAbortControllerRef.current.abort();
      scanAbortControllerRef.current = null;
    }
    inFlightScanImageRef.current = null;
    isSavingMealRef.current = false;

    if (undoToastTimerRef.current) {
      clearTimeout(undoToastTimerRef.current);
      undoToastTimerRef.current = null;
    }

    setPendingScans(loadPendingScans(activeOwnerId));
    setCapturedImage(null);
    setRecognitionResult(null);
    setScanError(null);
    setPendingSaveError(null);
    setScanRetryStatus(null);
    setActivePendingScanId(null);
    setUndoToast(null);
    setLogMealContext({ meal: 'Snacks', food: null, record: null });
    setViewState(prev =>
      prev === 'CAMERA' || prev === 'SCANNING' || prev === 'RESULTS' || prev === 'SUMMARY' || prev === 'WEEKLY_RECAP' || prev === 'MONTHLY_RECAP'
        ? 'DASHBOARD'
        : prev
    );
  }, [activeOwnerId]);

  // Reliable welcome & onboarding check: first-visit welcome, returning-user bypass, and explicit replay
  useEffect(() => {
    // 1. Check if explicitly requested via URL (e.g. ?welcome=true, #welcome, ?onboarding=true or #onboarding)
    if (typeof window !== 'undefined') {
      const urlParams = new URLSearchParams(window.location.search);
      if (urlParams.get('welcome') === 'true' || window.location.hash === '#welcome') {
        setIsWelcomeReplay(true);
        setViewState('WELCOME');
        setHasInitializedView(true);
        return;
      }
      if (urlParams.get('onboarding') === 'true' || window.location.hash === '#onboarding') {
        setViewState('ONBOARDING');
        setHasInitializedView(true);
        return;
      }
    }

    // 2. Initial startup hydration & post-login check: only determine initial route once data is loaded
    if (!isLoading) {
      const ownerId = settings.id || 'guest';
      const isOwnerCompleted =
        safeStorageGetItem(`mboafit_onboarding_${ownerId}`) === 'true' ||
        (ownerId !== 'guest' && safeStorageGetItem(`onboarding_completed_${ownerId}`) === 'true') ||
        (ownerId === 'guest' && (
          safeStorageGetItem('mboafit_onboarding_completed') === 'true' ||
          safeStorageGetItem('dailycal_onboarding_completed') === 'true'
        ));
      const hasSeenWelcome = safeStorageGetItem('mboafit_welcome_seen') === 'true';
      const hasLoggedMeals = Boolean(allConsumptions && allConsumptions.length > 0);
      const isSetupDone = Boolean(
        settings.onboardingCompleted || 
        (settings.profile as any)?.onboardingCompleted || 
        settings.profile?.primaryGoal ||
        settings.profile?.weightKg ||
        settings.profile?.age ||
        isOwnerCompleted ||
        hasLoggedMeals
      );

      if (!hasInitializedView) {
        if (!isSetupDone && !hasSeenWelcome) {
          setIsWelcomeReplay(false);
          setViewState('WELCOME');
        } else {
          setViewState('DASHBOARD');
          if (isSetupDone && !settings.onboardingCompleted) {
            updateSettings({ ...settings, onboardingCompleted: true });
          }
        }
        setHasInitializedView(true);
      } else if (viewState === 'ONBOARDING' && isSetupDone && !isDeliberateReopenRef.current) {
        const isExplicitUrl = typeof window !== 'undefined' && (
          new URLSearchParams(window.location.search).get('onboarding') === 'true' || 
          window.location.hash === '#onboarding'
        );
        if (!isExplicitUrl) {
          setViewState('DASHBOARD');
        }
      }
    }
  }, [settings, isLoading, hasInitializedView, allConsumptions, viewState, updateSettings]);

  const handleOpenOnboarding = () => {
    isDeliberateReopenRef.current = true;
    setViewState('ONBOARDING');
  };

  const handleOpenWelcome = () => {
    isDeliberateReopenRef.current = true;
    setIsWelcomeReplay(true);
    setViewState('WELCOME');
  };

  const handleStartScan = () => {
    setScanError(null);
    setPendingSaveError(null);
    setScanRetryStatus(null);
    setActivePendingScanId(null);
    setViewState('CAMERA');
  };

  const handleQueueOfflinePhoto = (image: ProcessedImageResult): EnqueuePendingScanResult => {
    const ownerAtCall = activeOwnerIdRef.current;
    const result = enqueuePendingScanWithStatus(ownerAtCall, image);
    if (activeOwnerIdRef.current === ownerAtCall) {
      if (!('reason' in result) || result.reason !== 'CORRUPT_STORAGE') {
        setPendingScans(result.queue);
      }
    }
    return result;
  };

  const handleReplaceOldestOfflinePhoto = (
    expectedOldestId: string,
    image: ProcessedImageResult,
    expectedOwnerId?: string
  ): EnqueuePendingScanResult => {
    const currentOwner = activeOwnerIdRef.current;
    const result = replaceOldestPendingScanWithStatus({
      ownerId: currentOwner,
      expectedOwnerId: expectedOwnerId ?? currentOwner,
      expectedOldestId,
      image
    });
    if (activeOwnerIdRef.current === currentOwner) {
      if (!('reason' in result) || result.reason !== 'CORRUPT_STORAGE') {
        setPendingScans(result.queue);
      }
    }
    return result;
  };

  const handleRemovePendingScan = (id: string) => {
    const ownerAtCall = activeOwnerIdRef.current;
    const nextQueue = removePendingScan(ownerAtCall, id);
    if (activeOwnerIdRef.current === ownerAtCall) {
      setPendingScans(nextQueue);
    }
  };

  const handleCancelScanAndQueue = () => {
    scanSessionSeqRef.current += 1;
    if (scanAbortControllerRef.current) {
      scanAbortControllerRef.current.abort();
      scanAbortControllerRef.current = null;
    }
    inFlightScanImageRef.current = null;
    setScanRetryStatus(null);

    if (capturedImage && !activePendingScanId) {
      const saveResult = handleQueueOfflinePhoto(capturedImage);
      if ('reason' in saveResult) {
        // Never discard the captured photo or claim it was saved if browser storage is full
        setPendingSaveError({
          reason: saveResult.reason,
          existingCount: saveResult.existingCount,
          maxScans: saveResult.maxScans
        });
        setScanError(t('camera_offline_save_failed_title'));
        setViewState('CAMERA');
        return;
      }
    }
    setPendingSaveError(null);
    setActivePendingScanId(null);
    setViewState('DASHBOARD');
  };

  const handleImageCaptured = async (image: ProcessedImageResult, pendingId?: string) => {
    // Prevent duplicate simultaneous submissions of the exact same full image payload
    if (
      scanAbortControllerRef.current &&
      !scanAbortControllerRef.current.signal.aborted &&
      inFlightScanImageRef.current === image.image
    ) {
      return;
    }

    if (scanAbortControllerRef.current) {
      scanAbortControllerRef.current.abort();
      scanAbortControllerRef.current = null;
    }

    // Immediate offline short-circuit: never show a stuck spinner when navigator.onLine is false
    if (!network.isOnline || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
      inFlightScanImageRef.current = null;
      setCapturedImage(image);
      setActivePendingScanId(pendingId || null);
      setScanRetryStatus(null);
      setPendingSaveError(null);
      setScanError(t('offline_banner_text'));
      setViewState('CAMERA');
      return;
    }

    const requestOwnerId = activeOwnerIdRef.current;
    scanSessionSeqRef.current += 1;
    const requestSeq = scanSessionSeqRef.current;

    const controller = new AbortController();
    scanAbortControllerRef.current = controller;
    inFlightScanImageRef.current = image.image;

    const isStaleRequest = () =>
      controller.signal.aborted ||
      requestSeq !== scanSessionSeqRef.current ||
      activeOwnerIdRef.current !== requestOwnerId;

    setCapturedImage(image);
    setActivePendingScanId(pendingId || null);
    setScanRetryStatus(null);
    setPendingSaveError(null);
    setScanError(null);
    setViewState('SCANNING');
    
    try {
      const currentCalories = selectedDateConsumptions.reduce((sum, item) => sum + item.calories, 0);
      const currentProtein = selectedDateConsumptions.reduce((sum, item) => sum + item.protein, 0);
      const currentCarbs = selectedDateConsumptions.reduce((sum, item) => sum + item.carbs, 0);
      const currentFat = selectedDateConsumptions.reduce((sum, item) => sum + item.fat, 0);

      const targetCalories = settings.dailyGoal || 2000;
      const targetProtein = Math.round(targetCalories * 0.2 / 4); // 20% from protein
      const targetCarbs = Math.round(targetCalories * 0.5 / 4); // 50% from carbs
      const targetFat = Math.round(targetCalories * 0.3 / 9); // 30% from fat

      let primaryGoal: any = 'healthyEating';
      if (settings.profile?.primaryGoal === 'Lose Weight') primaryGoal = 'weightLoss';
      if (settings.profile?.primaryGoal === 'Gain Weight') primaryGoal = 'weightGain';
      if (settings.profile?.primaryGoal === 'Build Muscle') primaryGoal = 'muscleBuilding';
      if (settings.profile?.primaryGoal === 'Maintain Weight') primaryGoal = 'weightMaintenance';

      const userProfile = {
        primaryGoal,
        conditions: [],
        dailyTargets: {
          calories: targetCalories,
          protein: targetProtein,
          carbs: targetCarbs,
          fat: targetFat
        },
        currentIntake: {
          calories: currentCalories,
          protein: currentProtein,
          carbs: currentCarbs,
          fat: currentFat
        }
      };

      const { commonFoods } = await import('./data/foodDatabase');
      if (isStaleRequest()) {
        return;
      }

      const foodIndex = commonFoods.map(f => ({
        id: f.id,
        name: f.name,
        aliases: f.aliases || [],
        searchKeywords: [...(f.aliases || []), f.name.toLowerCase()],
        category: f.category
      }));

      const fetchFoodKnowledgeById = async (id: string) => {
        const item = commonFoods.find(f => f.id === id);
        if (!item) return null;
        return {
          id: item.id,
          name: item.name,
          aliases: item.aliases || [],
          searchKeywords: [],
          category: item.category || 'Other',
          mealType: ['Lunch', 'Dinner'],
          country: 'Cameroon',
          regions: [],
          servingSizes: { medium: item.servingSizeText || '1 serving' },
          nutrition: {
            calories: item.calories,
            protein: item.protein,
            carbohydrates: item.carbs,
            fat: item.fat,
            fiber: item.fiber || 0,
            sugar: item.sugar || 0,
            sodium: item.sodium || 0,
          },
          foodIntelligence: { concerns: item.concerns || [] },
          goalCompatibility: {},
          scores: { healthScore: 7, satietyScore: 7 },
          foodRelationships: { betterAlternatives: item.alternatives || [] },
          aiCoaching: []
        } as any;
      };

      const result = await pipelineProcessFn(image, {
        userProfile,
        foodIndex,
        fetchFoodKnowledgeById,
        timeoutMs: network.captureProfile.timeoutMs,
        maxRetries: network.captureProfile.maxRetries,
        retryDelayMs: network.captureProfile.retryDelayMs,
        signal: controller.signal,
        onRetry: (attempt, maxAttempts) => {
          if (!isStaleRequest()) {
            setScanRetryStatus({ attempt, maxAttempts });
          }
        }
      });

      if (isStaleRequest()) {
        return;
      }

      if (pendingId) {
        setPendingScans(removePendingScan(requestOwnerId, pendingId));
      }

      setScanRetryStatus(null);
      setActivePendingScanId(null);
      setPendingSaveError(null);
      setScanError(null);
      setRecognitionResult(result);
      setViewState('RESULTS');
    } catch (error: any) {
      if (isStaleRequest()) {
        return;
      }
      console.warn("Pipeline failed", error);
      setScanRetryStatus(null);
      setPendingSaveError(null);
      setScanError(error?.message || t('recognition_error_desc'));
      setViewState('CAMERA');
    } finally {
      if (scanAbortControllerRef.current === controller) {
        scanAbortControllerRef.current = null;
        inFlightScanImageRef.current = null;
      }
    }
  };

  const handleResultsConfirmed = (updatedResult: FoodRecognitionResult) => {
    if (!updatedResult.items.some(isScanItemReadyForLogging)) {
      return;
    }
    setRecognitionResult(updatedResult);
    setViewState('SUMMARY');
  };

  const handleSaveMeal = async () => {
    if (isSavingMealRef.current) return;
    if (!recognitionResult) {
      setViewState('DASHBOARD');
      return;
    }

    const readyItems = recognitionResult.items.filter(isScanItemReadyForLogging);
    if (readyItems.length === 0) {
      setViewState('RESULTS');
      return;
    }

    isSavingMealRef.current = true;
    const ownerAtStart = activeOwnerIdRef.current;

    try {
      const savedRecords: ConsumptionRecord[] = [];
      for (const item of readyItems) {
        if (activeOwnerIdRef.current !== ownerAtStart) return;
        if (!item.foodKnowledge) continue;
        const scaled = getScanItemNutrition(item);
        if (!scaled.valid) continue;

        const rec: ConsumptionRecord = {
          id: Date.now().toString() + Math.random().toString(),
          name: item.foodKnowledge.name || item.detectedLabel,
          calories: scaled.calories,
          protein: scaled.protein,
          carbs: scaled.carbs,
          fat: scaled.fat,
          servings: parseFloat(scaled.multiplier.toFixed(4)),
          mealCategory: 'Lunch',
          timestamp: Date.now(),
          foodId: item.foodKnowledge.id,
          servingSizeText: item.estimatedPortion.confirmedUnitLabel || item.foodKnowledge.servingSizes?.medium
        };
        await addConsumption(rec);
        savedRecords.push(rec);
      }

      if (activeOwnerIdRef.current !== ownerAtStart) return;

      if (savedRecords.length === 0) {
        setViewState('RESULTS');
        return;
      }

      // Learn confirmed food & portion preferences strictly per owner (zero raw photos stored)
      recordConfirmedScanMeal(
        ownerAtStart,
        readyItems
          .filter(it => Boolean(it.foodKnowledge))
          .map(it => {
            const scaled = getScanItemNutrition(it);
            return {
              detectedLabel: it.detectedLabel,
              catalogueFoodId: it.foodKnowledge!.id,
              foodName: it.foodKnowledge!.name || it.detectedLabel,
              grams: it.estimatedPortion.estimatedWeight ?? undefined,
              unitLabel: it.estimatedPortion.confirmedUnitLabel || it.foodKnowledge!.servingSizes?.medium,
              presetKey: it.estimatedPortion.selectedPreset,
              servings: scaled.valid ? scaled.multiplier : 1
            };
          })
      );

      setViewState('DASHBOARD');
      setCapturedImage(null);
      setRecognitionResult(null);
      showInlineUndoToast(savedRecords, !network.isOnline);
    } finally {
      isSavingMealRef.current = false;
    }
  };

  return (
    <div
      data-testid="app-shell"
      data-theme={theme}
      className={`flex justify-center items-center h-dvh-shell sm:p-4 transition-colors duration-200 ${
        isDark ? 'dark bg-[#040B08] text-emerald-50' : 'bg-gray-100 text-gray-900'
      }`}
    >
      <div
        className={`w-full h-full sm:w-[400px] sm:h-[800px] sm:max-h-[calc(100dvh-2rem)] sm:rounded-[40px] sm:shadow-2xl overflow-hidden relative flex flex-col sm:border-[8px] transition-colors duration-200 ${
          isDark ? 'bg-[#0D1F18] sm:border-emerald-950' : 'bg-white sm:border-gray-900'
        }`}
      >
        <div
          className={`flex-1 overflow-hidden relative flex flex-col transition-colors duration-200 ${
            isDark ? 'bg-[#07130F]' : 'bg-gray-50'
          }`}
        >
          {/* Explicit Consent Local Data Import Banner */}
          {showImportPrompt && viewState === 'DASHBOARD' && (
            <div className="bg-emerald-900 text-white p-3 mx-3 mt-2 rounded-2xl shadow-lg border border-emerald-700/50 flex flex-col gap-2 relative z-30 animate-in fade-in slide-in-from-top-2">
              <div className="flex items-start gap-2.5">
                <div className="p-2 bg-emerald-800 rounded-xl shrink-0">
                  <CloudUpload className="w-5 h-5 text-emerald-300" />
                </div>
                <div className="flex-1 min-w-0">
                  <h4 className="text-xs font-bold text-white leading-tight">{t('import_prompt_title')}</h4>
                  <p className="text-[11px] text-emerald-200 mt-0.5 leading-snug">{t('import_prompt_desc')}</p>
                </div>
              </div>
              <div className="flex items-center gap-2 justify-end pt-1">
                <button 
                  type="button" 
                  onClick={dismissImportPrompt} 
                  className="text-[11px] font-semibold text-emerald-300 hover:text-white px-2.5 py-1 rounded-lg"
                >
                  {t('btn_dismiss')}
                </button>
                <button 
                  type="button" 
                  onClick={importLocalData} 
                  className="text-[11px] font-bold bg-white text-emerald-900 hover:bg-emerald-50 px-3 py-1 rounded-lg shadow-sm"
                >
                  {t('btn_import_now')}
                </button>
              </div>
            </div>
          )}

          {/* Cloud Sync Error / Retry Banner */}
          {syncStatus === 'error' && viewState === 'DASHBOARD' && (
            <div className="bg-amber-900 text-white p-2.5 mx-3 mt-2 rounded-xl shadow-md border border-amber-700/50 flex items-center justify-between gap-2 relative z-30 animate-in fade-in">
              <div className="flex items-center gap-2 min-w-0">
                <AlertCircle className="w-4 h-4 text-amber-300 shrink-0" />
                <span className="text-[11px] text-amber-100 truncate font-medium">
                  {syncError || t('status_sync_error')}
                </span>
              </div>
              <button
                type="button"
                onClick={retrySync}
                className="text-[11px] font-bold bg-white text-amber-900 hover:bg-amber-50 px-2.5 py-1 rounded-lg shadow-xs shrink-0"
              >
                {t('btn_retry_sync')}
              </button>
            </div>
          )}

          {/* Calm Offline Banner on non-Home tabs with direct Quick Log button */}
          {!network.isOnline && viewState === 'DASHBOARD' && currentTab !== 'Home' && (
            <div
              data-testid="app-offline-banner"
              role="status"
              className="bg-emerald-950 text-emerald-50 px-3.5 py-2.5 mx-3 mt-2 rounded-2xl border border-emerald-800/80 flex items-center justify-between gap-2.5 relative z-30"
            >
              <div className="flex items-center gap-2 min-w-0">
                <WifiOff className="w-4 h-4 text-emerald-300 shrink-0" />
                <span className="text-[11px] font-semibold leading-snug">
                  {t('offline_banner_text')}
                </span>
              </div>
              {currentTab !== 'Meals' && (
                <button
                  type="button"
                  data-testid="app-offline-quick-log-btn"
                  onClick={() => {
                    setLogMealContext({ meal: 'Lunch', food: null, record: null });
                    setCurrentTab('Meals');
                  }}
                  className="min-h-[36px] px-3 py-1 rounded-xl bg-[#34D399] hover:bg-emerald-300 text-[#052016] text-[11px] font-extrabold whitespace-nowrap shrink-0 transition-colors"
                >
                  {t('offline_quick_log_btn')}
                </button>
              )}
            </div>
          )}

          <div className="flex-1 overflow-hidden relative">
            <AnimatePresence initial={false}>
              {viewState === 'WELCOME' && (
                <motion.div key="welcome" className="absolute inset-0 z-50 bg-[#F7F9F4]" initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}}>
                  <WelcomeScreen
                    isReplay={isWelcomeReplay}
                    onProceedToOnboarding={() => {
                      isDeliberateReopenRef.current = true;
                      setIsWelcomeReplay(false);
                      setViewState('ONBOARDING');
                    }}
                    onDismissToDashboard={() => {
                      isDeliberateReopenRef.current = false;
                      setIsWelcomeReplay(false);
                      if (typeof window !== 'undefined') {
                        if (window.location.hash === '#welcome') {
                          window.location.hash = '';
                        }
                        const url = new URL(window.location.href);
                        if (url.searchParams.has('welcome')) {
                          url.searchParams.delete('welcome');
                          window.history.replaceState(null, '', url.pathname + (url.search ? url.search : '') + url.hash);
                        }
                      }
                      setViewState('DASHBOARD');
                    }}
                  />
                </motion.div>
              )}

              {viewState === 'ONBOARDING' && (
                <motion.div key="onboarding" className="absolute inset-0 z-50 bg-white" initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}}>
                  <OnboardingView 
                    onComplete={() => {
                      isDeliberateReopenRef.current = false;
                      const ownerId = settings.id || 'guest';
                      safeStorageSetItem('mboafit_welcome_seen', 'true');
                      safeStorageSetItem(`mboafit_onboarding_${ownerId}`, 'true');
                      if (ownerId === 'guest') {
                        safeStorageSetItem('mboafit_onboarding_completed', 'true');
                        safeStorageSetItem('dailycal_onboarding_completed', 'true');
                      } else {
                        safeStorageSetItem(`onboarding_completed_${ownerId}`, 'true');
                      }
                      setViewState('DASHBOARD');
                    }} 
                    onClose={() => {
                      isDeliberateReopenRef.current = false;
                      safeStorageSetItem('mboafit_welcome_seen', 'true');
                      if (typeof window !== 'undefined') {
                        if (window.location.hash === '#onboarding') {
                          window.location.hash = '';
                        }
                        const url = new URL(window.location.href);
                        if (url.searchParams.has('onboarding')) {
                          url.searchParams.delete('onboarding');
                          window.history.replaceState(null, '', url.pathname + (url.search ? url.search : '') + url.hash);
                        }
                      }
                      setViewState('DASHBOARD');
                    }}
                  />
                </motion.div>
              )}

              {viewState === 'DASHBOARD' && (
                <motion.div
                  key="dashboard"
                  className="absolute inset-0 flex flex-col"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: prefersReducedMotion ? 0 : 0.18 }}
                >
                  <div className="flex-1 overflow-y-auto pb-safe">
                    <AnimatePresence initial={false}>
                      {currentTab === 'Home' && (
                        <motion.div
                          key="tab-home"
                          className="min-h-full"
                          initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={prefersReducedMotion ? undefined : { opacity: 0 }}
                          transition={{ duration: prefersReducedMotion ? 0 : 0.14, ease: [0.16, 1, 0.3, 1] }}
                        >
                          <DashboardView 
                            onLogFood={(meal, food, record) => {
                              const validFood = (food && typeof food === 'object' && 'name' in food && typeof food.name === 'string' && food.name.trim().length > 0) ? food : null;
                              const validRecord = (record && typeof record === 'object' && 'name' in record && typeof record.name === 'string' && record.name.trim().length > 0) ? record : null;
                              setLogMealContext({ meal, food: validFood, record: validRecord });
                              setCurrentTab('Meals');
                            }} 
                            onOpenSettings={() => setCurrentTab('Settings')}
                            onOpenOnboarding={handleOpenOnboarding}
                            onStartScan={handleStartScan}
                            onOpenArena={() => setViewState('ARENA')}
                            onOpenMonthlyRecap={handleOpenMonthlyRecap}
                            pendingScans={pendingScans}
                            isOnline={network.isOnline}
                            onAnalyzePendingScan={(item) => handleImageCaptured(item.image, item.id)}
                            onRemovePendingScan={handleRemovePendingScan}
                          />
                        </motion.div>
                      )}
                      {currentTab === 'Meals' && (
                        <motion.div
                          key="tab-meals"
                          className="min-h-full"
                          initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={prefersReducedMotion ? undefined : { opacity: 0 }}
                          transition={{ duration: prefersReducedMotion ? 0 : 0.14, ease: [0.16, 1, 0.3, 1] }}
                        >
                          <LogFoodView 
                            initialMeal={logMealContext.meal} 
                            initialFood={logMealContext.food} 
                            initialRecord={logMealContext.record} 
                            onBack={() => setCurrentTab('Home')}
                            onMealLogged={(rec) => showInlineUndoToast([rec], !network.isOnline)}
                          />
                        </motion.div>
                      )}
                      {currentTab === 'Analytics' && (
                        <motion.div
                          key="tab-analytics"
                          className="min-h-full"
                          initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={prefersReducedMotion ? undefined : { opacity: 0 }}
                          transition={{ duration: prefersReducedMotion ? 0 : 0.14, ease: [0.16, 1, 0.3, 1] }}
                        >
                          <AnalyticsView 
                            onLogFood={(food) => {
                              const validFood = (food && typeof food === 'object' && 'name' in food && typeof food.name === 'string' && food.name.trim().length > 0) ? food : null;
                              setLogMealContext({ meal: 'Snacks', food: validFood, record: null });
                              setCurrentTab('Meals');
                            }} 
                            onOpenMonthlyRecap={handleOpenMonthlyRecap}
                            onOpenWeeklyRecap={() => setViewState('WEEKLY_RECAP')}
                            onOpenSettings={() => setCurrentTab('Settings')}
                          />
                        </motion.div>
                      )}
                      {currentTab === 'Settings' && (
                        <motion.div
                          key="tab-settings"
                          className="min-h-full"
                          initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={prefersReducedMotion ? undefined : { opacity: 0 }}
                          transition={{ duration: prefersReducedMotion ? 0 : 0.14, ease: [0.16, 1, 0.3, 1] }}
                        >
                          <SettingsView 
                            onOpenOnboarding={handleOpenOnboarding} 
                            onOpenWelcome={handleOpenWelcome}
                            onPreviewMonthlyRecap={
                              isDevPreviewAllowed()
                                ? () => {
                                    const now = new Date();
                                    handleOpenMonthlyRecap(now.getFullYear(), now.getMonth());
                                  }
                                : undefined
                            }
                            devProPreview={devProPreview}
                            onToggleDevProPreview={
                              isDevPreviewAllowed()
                                ? (next) => {
                                    setDevProPreviewOverride(activeOwnerId, next);
                                    setDevProPreview(next);
                                  }
                                : undefined
                            }
                          />
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>

                  {/* Slim CSS-Only Inline Undo Toast (auto-dismisses in 3s; zero modal popups) */}
                  {undoToast && (
                    <div
                      data-testid="inline-undo-toast"
                      role="status"
                      aria-live="polite"
                      className="absolute bottom-[calc(6rem+env(safe-area-inset-bottom,0px))] left-4 right-4 z-30 bg-[#064E3B] text-white pl-4 pr-2 py-1.5 rounded-2xl shadow-lg border border-emerald-700/70 flex items-center justify-between gap-2 transition-opacity duration-200"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0" />
                        <span className="text-xs font-semibold truncate">
                          {undoToast.label}
                          {undoToast.offlineSaved ? ` · ${t('toast_saved_offline')}` : ''}
                        </span>
                      </div>
                      {undoToast.recordIds.length > 0 && (
                        <button
                          type="button"
                          data-testid="inline-undo-btn"
                          onClick={handleUndoLoggedMeal}
                          className="min-h-[44px] px-3 rounded-xl text-xs font-extrabold text-emerald-200 hover:text-white hover:bg-emerald-800/80 transition-colors duration-150 whitespace-nowrap shrink-0"
                        >
                          {t('toast_undo')}
                        </button>
                      )}
                    </div>
                  )}

                  {/* Bottom Navigation (safe-area aware for 360px-412px mobile devices) */}
                  <div
                    data-testid="bottom-nav"
                    className={`min-h-[76px] flex justify-around items-center px-3 sm:px-6 pt-1 pb-[calc(0.5rem+env(safe-area-inset-bottom,0px))] relative z-10 shrink-0 transition-colors ${
                      currentTab === 'Analytics'
                        ? 'bg-[#091C14]/95 backdrop-blur-md border-t border-[#153427]'
                        : 'bg-white border-t border-gray-100'
                    }`}
                  >
                    <button 
                      type="button"
                      onClick={() => setCurrentTab('Home')} 
                      className={`relative min-h-[44px] min-w-[44px] p-2 flex flex-col items-center justify-center min-w-0 active:scale-95 transition-all ${
                        currentTab === 'Home'
                          ? 'text-emerald-600'
                          : currentTab === 'Analytics'
                          ? 'text-[#9BB5A8] hover:text-[#F4F7F5]'
                          : 'text-gray-400 hover:text-gray-600'
                      }`}
                    >
                      <Home size={22} />
                      <span className="text-[10px] mt-1 font-medium truncate max-w-[64px]">{t('nav_home')}</span>
                      {currentTab === 'Home' && (
                        <motion.span
                          layoutId={prefersReducedMotion ? undefined : 'activeNavBar'}
                          className="absolute bottom-0.5 w-5 h-0.5 rounded-full bg-emerald-600"
                          transition={{ type: 'spring', stiffness: 500, damping: 35 }}
                        />
                      )}
                    </button>
                    <button 
                      type="button"
                      onClick={() => { setLogMealContext({ meal: 'Snacks', food: null, record: null }); setCurrentTab('Meals'); }} 
                      className={`relative min-h-[44px] min-w-[44px] p-2 flex flex-col items-center justify-center mr-6 sm:mr-8 min-w-0 active:scale-95 transition-all ${
                        currentTab === 'Meals'
                          ? 'text-emerald-600'
                          : currentTab === 'Analytics'
                          ? 'text-[#9BB5A8] hover:text-[#F4F7F5]'
                          : 'text-gray-400 hover:text-emerald-600'
                      }`}
                    >
                      <Utensils size={22} />
                      <span className="text-[10px] mt-1 font-medium truncate max-w-[64px]">{t('nav_meals')}</span>
                      {currentTab === 'Meals' && (
                        <motion.span
                          layoutId={prefersReducedMotion ? undefined : 'activeNavBar'}
                          className="absolute bottom-0.5 w-5 h-0.5 rounded-full bg-emerald-600"
                          transition={{ type: 'spring', stiffness: 500, damping: 35 }}
                        />
                      )}
                    </button>
                    <button 
                      type="button"
                      onClick={() => setCurrentTab('Analytics')} 
                      className={`relative min-h-[44px] min-w-[44px] p-2 flex flex-col items-center justify-center ml-6 sm:ml-8 min-w-0 active:scale-95 transition-all ${
                        currentTab === 'Analytics'
                          ? 'text-[#34D399]'
                          : 'text-gray-400 hover:text-gray-600'
                      }`}
                    >
                      <PieChart size={22} />
                      <span className="text-[10px] mt-1 font-semibold truncate max-w-[64px]">{t('nav_insights')}</span>
                      {currentTab === 'Analytics' && (
                        <motion.span
                          layoutId={prefersReducedMotion ? undefined : 'activeNavBar'}
                          className="absolute -top-1 w-8 h-0.5 rounded-full bg-[#34D399]"
                          transition={{ type: 'spring', stiffness: 500, damping: 35 }}
                        />
                      )}
                    </button>
                    <button 
                      type="button"
                      onClick={() => setCurrentTab('Settings')} 
                      className={`relative min-h-[44px] min-w-[44px] p-2 flex flex-col items-center justify-center min-w-0 active:scale-95 transition-all ${
                        currentTab === 'Settings'
                          ? 'text-emerald-600'
                          : currentTab === 'Analytics'
                          ? 'text-[#9BB5A8] hover:text-[#F4F7F5]'
                          : 'text-gray-400 hover:text-gray-600'
                      }`}
                    >
                      <User size={22} />
                      <span className="text-[10px] mt-1 font-medium truncate max-w-[64px]">{t('nav_profile')}</span>
                      {currentTab === 'Settings' && (
                        <motion.span
                          layoutId={prefersReducedMotion ? undefined : 'activeNavBar'}
                          className="absolute bottom-0.5 w-5 h-0.5 rounded-full bg-emerald-600"
                          transition={{ type: 'spring', stiffness: 500, damping: 35 }}
                        />
                      )}
                    </button>
                  </div>
                  
                  {/* Floating Scan Button */}
                  <div
                    className={`absolute left-1/2 -translate-x-1/2 z-20 transition-all ${
                      currentTab === 'Analytics'
                        ? 'bottom-[calc(38px+env(safe-area-inset-bottom,0px))]'
                        : 'bottom-[calc(60px+env(safe-area-inset-bottom,0px))]'
                    }`}
                  >
                    <motion.button 
                      type="button"
                      whileTap={prefersReducedMotion ? undefined : { scale: 0.92 }}
                      transition={{ duration: 0.15 }}
                      onClick={handleStartScan}
                      aria-label={t('scan_photo')}
                      className={`p-3.5 rounded-full flex items-center justify-center border-4 transition-colors ${
                        currentTab === 'Analytics'
                          ? 'bg-[#34D399] hover:bg-emerald-300 text-[#071610] border-[#091C14] shadow-lg shadow-[#34D399]/20'
                          : 'bg-emerald-600 hover:bg-emerald-700 text-white border-white shadow-lg shadow-emerald-600/30 p-4'
                      }`}
                    >
                      <Camera
                        size={currentTab === 'Analytics' ? 24 : 26}
                        className={currentTab === 'Analytics' ? 'stroke-[2.25]' : 'fill-emerald-600'}
                      />
                    </motion.button>
                  </div>
                </motion.div>
              )}

              {viewState === 'CAMERA' && (
                <motion.div
                  key="camera"
                  className="absolute inset-0 z-50 bg-black"
                  initial={prefersReducedMotion ? { opacity: 0 } : { y: '100%' }}
                  animate={prefersReducedMotion ? { opacity: 1 } : { y: 0 }}
                  exit={prefersReducedMotion ? { opacity: 0 } : { y: '100%' }}
                  transition={{ duration: prefersReducedMotion ? 0 : 0.28, ease: [0.16, 1, 0.3, 1] }}
                >
                  <CameraScreen 
                    onCapture={(img) => handleImageCaptured(img)} 
                    onClose={() => setViewState('DASHBOARD')} 
                    onManualEntry={() => {
                      setViewState('DASHBOARD');
                      setLogMealContext({ meal: 'Lunch', food: null, record: null });
                      setCurrentTab('Meals');
                    }}
                    onQueueOfflinePhoto={handleQueueOfflinePhoto}
                    onReplaceOldestOfflinePhoto={handleReplaceOldestOfflinePhoto}
                    onManagePendingScans={() => {
                      setViewState('DASHBOARD');
                      setCurrentTab('Home');
                    }}
                    onRemovePendingScan={handleRemovePendingScan}
                    activeOwnerId={activeOwnerId}
                    pendingScans={pendingScans}
                    onBarcodeProductConfirm={handleBarcodeProductConfirm}
                    onBarcodeDetected={() => {
                      setViewState('DASHBOARD');
                      setLogMealContext({ meal: 'Snacks', food: null, record: null });
                      setCurrentTab('Meals');
                    }}
                    pendingCount={pendingScans.length}
                  />
                </motion.div>
              )}
              {viewState === 'SCANNING' && (
                <motion.div
                  key="scanning"
                  className="absolute inset-0 z-50 bg-gray-900"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: prefersReducedMotion ? 0 : 0.18 }}
                >
                  <ScanningScreen
                    image={capturedImage}
                    retryStatus={scanRetryStatus}
                    isCompactNetwork={network.captureProfile.isCompactMode}
                    onCancelAndSaveForLater={handleCancelScanAndQueue}
                  />
                </motion.div>
              )}
              {viewState === 'RESULTS' && recognitionResult && (
                <motion.div
                  key="results"
                  className="absolute inset-0 z-50 bg-white"
                  initial={prefersReducedMotion ? { opacity: 0 } : { x: '100%' }}
                  animate={prefersReducedMotion ? { opacity: 1 } : { x: 0 }}
                  exit={prefersReducedMotion ? { opacity: 0 } : { x: '-100%' }}
                  transition={{ duration: prefersReducedMotion ? 0 : 0.25, ease: [0.16, 1, 0.3, 1] }}
                >
                  <ResultsScreen 
                    result={recognitionResult} 
                    ownerId={activeOwnerId}
                    onConfirm={handleResultsConfirmed} 
                    onRetake={() => setViewState('CAMERA')}
                    onManualAdd={(food) => {
                      const validFood = (food && typeof food === 'object' && 'name' in food && typeof food.name === 'string' && food.name.trim().length > 0) ? food : null;
                      setViewState('DASHBOARD');
                      setLogMealContext({ meal: 'Lunch', food: validFood, record: null });
                      setCurrentTab('Meals');
                    }}
                  />
                </motion.div>
              )}
              {viewState === 'SUMMARY' && recognitionResult && (
                <motion.div
                  key="summary"
                  className="absolute inset-0 z-50 bg-gray-50"
                  initial={prefersReducedMotion ? { opacity: 0 } : { x: '100%' }}
                  animate={prefersReducedMotion ? { opacity: 1 } : { x: 0 }}
                  exit={prefersReducedMotion ? { opacity: 0 } : { x: '-100%' }}
                  transition={{ duration: prefersReducedMotion ? 0 : 0.25, ease: [0.16, 1, 0.3, 1] }}
                >
                  <SummaryScreen 
                    result={recognitionResult} 
                    onSave={handleSaveMeal} 
                    onBack={() => setViewState('RESULTS')} 
                  />
                </motion.div>
              )}
              {viewState === 'ARENA' && (
                <motion.div
                  key="arena"
                  className="absolute inset-0 z-50 bg-[#0B1F18]"
                  initial={prefersReducedMotion ? { opacity: 0 } : { y: '100%' }}
                  animate={prefersReducedMotion ? { opacity: 1 } : { y: 0 }}
                  exit={prefersReducedMotion ? { opacity: 0 } : { y: '100%' }}
                  transition={{ duration: prefersReducedMotion ? 0 : 0.24, ease: [0.16, 1, 0.3, 1] }}
                >
                  <MboaArenaView
                    ownerId={activeOwnerId}
                    todayMeals={selectedDateConsumptions}
                    allMeals={allConsumptions}
                    activeGoal={settings.profile?.primaryGoal}
                    onClose={() => setViewState('DASHBOARD')}
                    onLogMealShortcut={() => {
                      setViewState('DASHBOARD');
                      setLogMealContext({ meal: 'Lunch', food: null, record: null });
                      setCurrentTab('Meals');
                    }}
                  />
                </motion.div>
              )}
              {viewState === 'MONTHLY_RECAP' && (
                <motion.div
                  key="monthly-recap"
                  className="absolute inset-0 z-50 bg-[#08241A]"
                  initial={prefersReducedMotion ? { opacity: 0 } : { y: '100%' }}
                  animate={prefersReducedMotion ? { opacity: 1 } : { y: 0 }}
                  exit={prefersReducedMotion ? { opacity: 0 } : { y: '100%' }}
                  transition={{ duration: prefersReducedMotion ? 0 : 0.26, ease: [0.16, 1, 0.3, 1] }}
                >
                  <MonthlyRecapView
                    ownerId={activeOwnerId}
                    allConsumptions={allConsumptions}
                    primaryGoal={settings.profile?.primaryGoal}
                    targetYear={monthlyRecapTarget.year}
                    targetMonthIndex={monthlyRecapTarget.monthIndex}
                    isPro={isProActive}
                    onClose={() => setViewState('DASHBOARD')}
                    onQuickLogShortcut={() => {
                      setViewState('DASHBOARD');
                      setLogMealContext({ meal: 'Lunch', food: null, record: null });
                      setCurrentTab('Meals');
                    }}
                  />
                </motion.div>
              )}
              {viewState === 'WEEKLY_RECAP' && (
                <motion.div
                  key="weekly-recap"
                  className="absolute inset-0 z-50 bg-[#071610]"
                  initial={prefersReducedMotion ? { opacity: 0 } : { y: '100%' }}
                  animate={prefersReducedMotion ? { opacity: 1 } : { y: 0 }}
                  exit={prefersReducedMotion ? { opacity: 0 } : { y: '100%' }}
                  transition={{ duration: prefersReducedMotion ? 0 : 0.26, ease: [0.16, 1, 0.3, 1] }}
                >
                  <WeeklyRecapView
                    ownerId={activeOwnerId}
                    consumptions={allConsumptions}
                    profile={settings.profile}
                    completedLogDates={getCompletedDatesForOwner(activeOwnerId, settings.completedLogDates)}
                    onClose={() => setViewState('DASHBOARD')}
                    onLogFood={(food) => {
                      const validFood = (food && typeof food === 'object' && 'name' in food && typeof food.name === 'string' && food.name.trim().length > 0) ? food : null;
                      setViewState('DASHBOARD');
                      setLogMealContext({ meal: 'Lunch', food: validFood, record: null });
                      setCurrentTab('Meals');
                    }}
                  />
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Recoverable Vision Pipeline & Offline Storage Error State */}
          {scanError && (
            <div
              data-testid="scan-error-dialog"
              className="absolute inset-0 z-[60] bg-black/75 backdrop-blur-xs flex items-center justify-center p-4 sm:p-6 animate-in fade-in"
            >
              <div 
                className="bg-white rounded-3xl p-5 sm:p-6 max-w-sm w-full shadow-2xl border border-gray-100 space-y-4"
                role="alertdialog"
                aria-modal="true"
              >
                <div className="flex items-start gap-3">
                  {capturedImage ? (
                    <img
                      src={capturedImage.image}
                      alt={t('camera_offline_preserved_photo_alt')}
                      data-testid="scan-error-preserved-preview"
                      className="w-12 h-12 rounded-2xl object-cover border border-gray-200 shrink-0 bg-gray-100"
                    />
                  ) : (
                    <div className="p-3 bg-amber-100 text-amber-600 rounded-2xl shrink-0">
                      <AlertCircle className="w-6 h-6" />
                    </div>
                  )}
                  <div className="min-w-0">
                    <h3 className="text-base sm:text-lg font-bold text-gray-900">
                      {pendingSaveError ? t('camera_offline_save_failed_title') : t('recognition_unavailable')}
                    </h3>
                    <p className="text-sm text-gray-600 mt-1 leading-relaxed">
                      {pendingSaveError
                        ? pendingSaveError.reason === 'QUEUE_FULL'
                          ? t('camera_offline_queue_full_desc', {
                              n: pendingSaveError.existingCount,
                              max: pendingSaveError.maxScans
                            })
                          : pendingSaveError.reason === 'CORRUPT_STORAGE'
                          ? t('camera_offline_corrupt_storage_desc')
                          : pendingSaveError.reason === 'STALE_ACTION'
                          ? t('camera_offline_stale_action_desc')
                          : pendingSaveError.reason === 'STORAGE_UNAVAILABLE'
                          ? t('camera_offline_storage_unavailable_desc')
                          : pendingSaveError.existingCount > 0
                          ? t('camera_offline_storage_full_desc', { n: pendingSaveError.existingCount })
                          : t('camera_offline_storage_full_empty_desc')
                        : scanError || t('recognition_error_desc')}
                    </p>
                    {capturedImage && !pendingSaveError && (
                      <p className="text-xs text-emerald-700 font-medium mt-1.5">
                        {t('scan_error_photo_preserved_hint')}
                      </p>
                    )}
                  </div>
                </div>
                <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
                  <button
                    type="button"
                    data-testid="scan-error-retry-btn"
                    onClick={() => {
                      setScanError(null);
                      setPendingSaveError(null);
                      if (capturedImage) {
                        handleImageCaptured(capturedImage, activePendingScanId || undefined);
                      }
                    }}
                    className="w-full sm:flex-1 min-h-[44px] py-2.5 px-4 rounded-xl border border-gray-200 text-gray-800 font-semibold hover:bg-gray-50 transition-colors text-center text-sm order-2 sm:order-1"
                  >
                    {capturedImage ? t('retry_analysis') : t('retry_photo')}
                  </button>
                  <button
                    type="button"
                    data-testid="scan-error-manual-btn"
                    onClick={() => {
                      setScanError(null);
                      setPendingSaveError(null);
                      setViewState('DASHBOARD');
                      setLogMealContext({ meal: 'Lunch', food: null, record: null });
                      setCurrentTab('Meals');
                    }}
                    className="w-full sm:flex-1 min-h-[44px] py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold transition-colors shadow-sm text-center text-sm order-1 sm:order-2"
                  >
                    {t('log_manually')}
                  </button>
                </div>
                {capturedImage && (
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-gray-100">
                    <button
                      type="button"
                      data-testid="scan-error-save-later-btn"
                      onClick={() => {
                        if (!activePendingScanId) {
                          const res = handleQueueOfflinePhoto(capturedImage);
                          if ('reason' in res) {
                            setPendingSaveError({
                              reason: res.reason,
                              existingCount: res.existingCount,
                              maxScans: res.maxScans
                            });
                            return;
                          }
                        }
                        setPendingSaveError(null);
                        setScanError(null);
                        setActivePendingScanId(null);
                        setViewState('DASHBOARD');
                      }}
                      className="inline-flex items-center gap-1.5 min-h-[40px] text-xs font-bold text-emerald-700 hover:text-emerald-800 py-1.5"
                    >
                      <Clock className="w-3.5 h-3.5" />
                      <span>
                        {pendingSaveError ? t('camera_offline_retry_save_btn') : t('scan_save_for_later_btn')}
                      </span>
                    </button>
                    {pendingSaveError && pendingScans.length > 0 && (
                      <button
                        type="button"
                        data-testid="scan-error-manage-storage-btn"
                        onClick={() => {
                          setPendingSaveError(null);
                          setScanError(null);
                          setViewState('DASHBOARD');
                          setCurrentTab('Home');
                        }}
                        className="min-h-[40px] text-xs font-bold text-amber-700 hover:text-amber-800 py-1.5"
                      >
                        {t('camera_offline_manage_storage_btn', { n: pendingScans.length })}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setPendingSaveError(null);
                        setScanError(null);
                      }}
                      className="min-h-[40px] text-xs font-semibold text-gray-500 hover:text-gray-700 py-1.5"
                    >
                      {t('retry_photo')}
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Safe Area Notch Mock */}
        <div className="hidden sm:block absolute top-0 left-1/2 -translate-x-1/2 w-32 h-6 bg-gray-900 rounded-b-3xl z-[100]"></div>
      </div>
    </div>
  );
}

export default function App() {
  const [showRecapDemo, setShowRecapDemo] = useState<boolean>(() => isRecapDemoEnabled());

  if (showRecapDemo) {
    return (
      <WeeklyRecapDemoView
        onExit={() => {
          if (typeof window !== 'undefined' && window.history?.replaceState) {
            const url = new URL(window.location.href);
            url.searchParams.delete('recapDemo');
            window.history.replaceState({}, '', url.pathname + url.search + url.hash);
          }
          setShowRecapDemo(false);
        }}
      />
    );
  }

  return (
    <AuthProvider>
      <DataProvider>
        <MainApp />
      </DataProvider>
    </AuthProvider>
  );
}
