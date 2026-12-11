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
  loadPendingScans,
  enqueuePendingScan,
  removePendingScan
} from './features/vision/data/pendingScanQueue';
import { safeStorageGetItem, safeStorageSetItem } from './lib/safeStorage';

type Tab = 'Home' | 'Meals' | 'Analytics' | 'Settings';
type ViewState = 'WELCOME' | 'ONBOARDING' | 'DASHBOARD' | 'CAMERA' | 'SCANNING' | 'RESULTS' | 'SUMMARY' | 'ARENA';

function MainApp() {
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
  const [scanRetryStatus, setScanRetryStatus] = useState<{ attempt: number; maxAttempts: number } | null>(null);
  const [activePendingScanId, setActivePendingScanId] = useState<string | null>(null);
  const [pendingScans, setPendingScans] = useState<PendingScanItem[]>([]);
  const [undoToast, setUndoToast] = useState<{
    recordIds: string[];
    label: string;
    offlineSaved?: boolean;
  } | null>(null);

  const isDeliberateReopenRef = useRef(false);
  const scanAbortControllerRef = useRef<AbortController | null>(null);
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
      if (undoToastTimerRef.current) {
        clearTimeout(undoToastTimerRef.current);
      }
    };
  }, []);

  const activeOwnerId = settings.id || 'guest';

  // Sync owner-scoped pending meal photos & clear transient scan state on account switch (strict guest/account isolation)
  useEffect(() => {
    setPendingScans(loadPendingScans(activeOwnerId));
    setCapturedImage(null);
    setRecognitionResult(null);
    setScanError(null);
    setScanRetryStatus(null);
    setActivePendingScanId(null);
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
    setScanRetryStatus(null);
    setActivePendingScanId(null);
    setViewState('CAMERA');
  };

  const handleQueueOfflinePhoto = (image: ProcessedImageResult) => {
    enqueuePendingScan(activeOwnerId, image);
    setPendingScans(loadPendingScans(activeOwnerId));
  };

  const handleRemovePendingScan = (id: string) => {
    const nextQueue = removePendingScan(activeOwnerId, id);
    setPendingScans(nextQueue);
  };

  const handleCancelScanAndQueue = () => {
    if (scanAbortControllerRef.current) {
      scanAbortControllerRef.current.abort();
      scanAbortControllerRef.current = null;
    }
    setScanRetryStatus(null);
    if (capturedImage && !activePendingScanId) {
      handleQueueOfflinePhoto(capturedImage);
    }
    setActivePendingScanId(null);
    setViewState('DASHBOARD');
  };

  const handleImageCaptured = async (image: ProcessedImageResult, pendingId?: string) => {
    if (scanAbortControllerRef.current) {
      scanAbortControllerRef.current.abort();
    }

    // Immediate offline short-circuit: never show a stuck spinner when navigator.onLine is false
    if (!network.isOnline || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
      setCapturedImage(image);
      setActivePendingScanId(pendingId || null);
      setScanRetryStatus(null);
      setScanError(t('offline_banner_text'));
      setViewState('CAMERA');
      return;
    }

    const controller = new AbortController();
    scanAbortControllerRef.current = controller;

    setCapturedImage(image);
    setActivePendingScanId(pendingId || null);
    setScanRetryStatus(null);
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

      const result = await FoodRecognitionPipeline.process(image, {
        userProfile,
        foodIndex,
        fetchFoodKnowledgeById,
        timeoutMs: network.captureProfile.timeoutMs,
        maxRetries: network.captureProfile.maxRetries,
        retryDelayMs: network.captureProfile.retryDelayMs,
        signal: controller.signal,
        onRetry: (attempt, maxAttempts) => {
          setScanRetryStatus({ attempt, maxAttempts });
        }
      });

      if (controller.signal.aborted) {
        return;
      }

      if (pendingId) {
        setPendingScans(removePendingScan(activeOwnerId, pendingId));
      }

      setScanRetryStatus(null);
      setActivePendingScanId(null);
      setScanError(null);
      setRecognitionResult(result);
      setViewState('RESULTS');
    } catch (error: any) {
      if (controller.signal.aborted) {
        return;
      }
      console.warn("Pipeline failed", error);
      setScanRetryStatus(null);
      setScanError(error?.message || t('recognition_error_desc'));
      setViewState('CAMERA');
    } finally {
      if (scanAbortControllerRef.current === controller) {
        scanAbortControllerRef.current = null;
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
    if (!recognitionResult) {
      setViewState('DASHBOARD');
      return;
    }

    const readyItems = recognitionResult.items.filter(isScanItemReadyForLogging);
    if (readyItems.length === 0) {
      setViewState('RESULTS');
      return;
    }

    const savedRecords: ConsumptionRecord[] = [];
    for (const item of readyItems) {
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
        servingSizeText: item.foodKnowledge.servingSizes?.medium
      };
      await addConsumption(rec);
      savedRecords.push(rec);
    }

    if (savedRecords.length === 0) {
      setViewState('RESULTS');
      return;
    }

    setViewState('DASHBOARD');
    setCapturedImage(null);
    setRecognitionResult(null);
    showInlineUndoToast(savedRecords, !network.isOnline);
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
                    className="bg-white border-t border-gray-100 min-h-[80px] flex justify-around items-center px-3 sm:px-6 pt-1 pb-[calc(0.5rem+env(safe-area-inset-bottom,0px))] relative z-10 shrink-0"
                  >
                    <button 
                      type="button"
                      onClick={() => setCurrentTab('Home')} 
                      className={`relative min-h-[44px] min-w-[44px] p-2 flex flex-col items-center justify-center min-w-0 active:scale-95 transition-all ${currentTab === 'Home' ? 'text-emerald-600' : 'text-gray-400 hover:text-gray-600'}`}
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
                      className={`relative min-h-[44px] min-w-[44px] p-2 flex flex-col items-center justify-center mr-6 sm:mr-8 min-w-0 active:scale-95 transition-all ${currentTab === 'Meals' ? 'text-emerald-600' : 'text-gray-400 hover:text-emerald-600'}`}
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
                      className={`relative min-h-[44px] min-w-[44px] p-2 flex flex-col items-center justify-center ml-6 sm:ml-8 min-w-0 active:scale-95 transition-all ${currentTab === 'Analytics' ? 'text-emerald-600' : 'text-gray-400 hover:text-gray-600'}`}
                    >
                      <PieChart size={22} />
                      <span className="text-[10px] mt-1 font-medium truncate max-w-[64px]">{t('nav_insights')}</span>
                      {currentTab === 'Analytics' && (
                        <motion.span
                          layoutId={prefersReducedMotion ? undefined : 'activeNavBar'}
                          className="absolute bottom-0.5 w-5 h-0.5 rounded-full bg-emerald-600"
                          transition={{ type: 'spring', stiffness: 500, damping: 35 }}
                        />
                      )}
                    </button>
                    <button 
                      type="button"
                      onClick={() => setCurrentTab('Settings')} 
                      className={`relative min-h-[44px] min-w-[44px] p-2 flex flex-col items-center justify-center min-w-0 active:scale-95 transition-all ${currentTab === 'Settings' ? 'text-emerald-600' : 'text-gray-400 hover:text-gray-600'}`}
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
                  <div className="absolute bottom-[calc(60px+env(safe-area-inset-bottom,0px))] left-1/2 -translate-x-1/2 z-20">
                    <motion.button 
                      type="button"
                      whileTap={prefersReducedMotion ? undefined : { scale: 0.92 }}
                      transition={{ duration: 0.15 }}
                      onClick={handleStartScan}
                      aria-label={t('scan_photo')}
                      className="bg-emerald-600 hover:bg-emerald-700 text-white p-4 rounded-full shadow-lg shadow-emerald-600/30 flex items-center justify-center border-4 border-white transition-colors"
                    >
                      <Camera size={26} className="fill-emerald-600" />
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
            </AnimatePresence>
          </div>

          {/* Recoverable Vision Pipeline Error State */}
          {scanError && (
            <div className="absolute inset-0 z-[60] bg-black/75 backdrop-blur-xs flex items-center justify-center p-6 animate-in fade-in">
              <div 
                className="bg-white rounded-3xl p-6 max-w-sm w-full shadow-2xl border border-gray-100 space-y-4"
                role="alertdialog"
                aria-modal="true"
              >
                <div className="flex items-start gap-3">
                  <div className="p-3 bg-amber-100 text-amber-600 rounded-2xl shrink-0">
                    <AlertCircle className="w-6 h-6" />
                  </div>
                  <div>
                    <h3 className="text-lg font-bold text-gray-900">{t('recognition_unavailable')}</h3>
                    <p className="text-sm text-gray-600 mt-1 leading-relaxed">
                      {scanError || t('recognition_error_desc')}
                    </p>
                  </div>
                </div>
                <div className="flex flex-col sm:flex-row gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setScanError(null);
                      if (capturedImage) {
                        handleImageCaptured(capturedImage);
                      }
                    }}
                    className="w-full sm:flex-1 py-3 px-4 rounded-xl border border-gray-200 text-gray-700 font-semibold hover:bg-gray-50 transition-colors text-center order-2 sm:order-1"
                  >
                    {capturedImage ? t('retry_analysis') : t('retry_photo')}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setScanError(null);
                      setViewState('DASHBOARD');
                      setLogMealContext({ meal: 'Lunch', food: null });
                      setCurrentTab('Meals');
                    }}
                    className="w-full sm:flex-1 py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold transition-colors shadow-sm text-center order-1 sm:order-2"
                  >
                    {t('log_manually')}
                  </button>
                </div>
                {capturedImage && (
                  <div className="flex items-center justify-between gap-2 pt-1 border-t border-gray-100">
                    <button
                      type="button"
                      data-testid="scan-error-save-later-btn"
                      onClick={() => {
                        if (!activePendingScanId) {
                          handleQueueOfflinePhoto(capturedImage);
                        }
                        setScanError(null);
                        setActivePendingScanId(null);
                        setViewState('DASHBOARD');
                      }}
                      className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 hover:text-emerald-800 py-1.5"
                    >
                      <Clock className="w-3.5 h-3.5" />
                      <span>{t('scan_save_for_later_btn')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setScanError(null)}
                      className="text-xs font-semibold text-gray-500 hover:text-gray-700 py-1.5"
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
