import React, { useState, useMemo, useEffect, useRef } from 'react';
import { useData } from '../context/DataContext';
import { MealCategory, FoodItemTemplate, CustomFoodTemplate, ConsumptionRecord } from '../types';
import { commonFoods } from '../data/foodDatabase';
import { getCompositeMeals } from '../data/compositeMeals';
import { Search, ChevronLeft, ChevronDown, ChevronUp, Check, Plus, Save, Zap, Target, Clock, X, Mic, Sparkles, Globe, Loader2, ExternalLink } from 'lucide-react';
import { RecommendationEngine } from '../lib/RecommendationEngine';
import {
  PortionPreset,
  parseServingGrams,
  parseServingVolumeMl,
  getEffectiveMultiplier,
  formatServingDescription,
  calculateScaledNutrients,
  isValidServingMultiplier,
  createCustomPortionState,
  editCustomServings,
  editCustomGrams,
  switchCustomPortionMode,
  stepCustomServings,
  stepCustomGrams,
  type CustomPortionState
} from '../lib/nutritionScaling';
import { useI18n } from '../lib/i18n';
import { COACHING_DISCLAIMER, COACHING_DISCLAIMER_FR } from '../lib/nutritionGuidelines';
import {
  parseCustomFoodDraft,
  hasCatalogueGuidance,
  getRecentFoodsFromHistory,
  searchCatalogueFoods,
  normalizeFoodSearchText,
  describeFoodServingBasis
} from '../lib/manualFood';
import {
  getTimeAwareRepeatMeals,
  RepeatMealCandidate
} from '../lib/engagementHelpers';
import {
  parseMealDescription,
  lookupFoodWithGoogleSearch,
  buildFoodTemplateFromGrounded,
  type GroundedFoodLookupResult,
  type ParsedMealItem
} from '../features/vision/data/googleVisualClient';

export default function LogFoodView({
  initialMeal,
  initialFood,
  initialRecord,
  onBack,
  onMealLogged,
  now
}: {
  initialMeal: MealCategory;
  initialFood?: FoodItemTemplate | null;
  initialRecord?: ConsumptionRecord | null;
  onBack: () => void;
  onMealLogged?: (record: ConsumptionRecord) => void;
  now?: Date;
}) {
  const { t, lang } = useI18n();
  const { settings, addConsumption, updateConsumption, customFoods, allConsumptions, addCustomFood, selectedDate } = useData();
  const [mealCategory, setMealCategory] = useState<MealCategory>(() => {
    if (initialRecord) return initialRecord.mealCategory;
    if (initialMeal && initialMeal !== 'Snacks') return initialMeal;
    const hour = new Date().getHours();
    if (hour >= 5 && hour < 11) return 'Breakfast';
    if (hour >= 11 && hour < 16) return 'Lunch';
    if (hour >= 16 && hour < 22) return 'Dinner';
    return 'Snacks';
  });
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState<string>('ALL');
  const [showAiDescribe, setShowAiDescribe] = useState(false);
  const [describeInput, setDescribeInput] = useState('');
  const [isParsingMeal, setIsParsingMeal] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);
  const [parsedMealItems, setParsedMealItems] = useState<ParsedMealItem[]>([]);
  const [isListeningVoice, setIsListeningVoice] = useState(false);
  const speechRecRef = useRef<any>(null);
  const [isGroundingSearch, setIsGroundingSearch] = useState(false);
  const [groundedResult, setGroundedResult] = useState<GroundedFoodLookupResult | null>(null);
  const [groundedError, setGroundedError] = useState<string | null>(null);
  const speechSupported = useMemo(() => {
    if (typeof window === 'undefined') return false;
    return Boolean((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition);
  }, []);

  const allAvailableFoods = useMemo(() => {
    return [...customFoods, ...commonFoods, ...getCompositeMeals()];
  }, [customFoods]);

  const [selectedFood, setSelectedFood] = useState<FoodItemTemplate | null>(() => {
    if (initialRecord && typeof initialRecord === 'object' && typeof initialRecord.name === 'string' && initialRecord.name.trim().length > 0) {
      const normInitial = normalizeFoodSearchText(initialRecord.name);
      const match = [...customFoods, ...commonFoods, ...getCompositeMeals()].find(
        f => (f.id && f.id === initialRecord.foodId) || (normalizeFoodSearchText(f.name) === normInitial)
      );
      if (match) {
        return match;
      }
      const safeSrv = initialRecord.servings > 0 ? initialRecord.servings : 1;
      return {
        id: initialRecord.foodId || initialRecord.id,
        name: initialRecord.name,
        calories: (initialRecord.calories || 0) / safeSrv,
        protein: (initialRecord.protein || 0) / safeSrv,
        carbs: (initialRecord.carbs || 0) / safeSrv,
        fat: (initialRecord.fat || 0) / safeSrv,
        servingSizeText: initialRecord.servingSizeText || '1 serving',
        category: 'Logged Food'
      } as FoodItemTemplate;
    }
    if (initialFood && typeof initialFood === 'object' && typeof initialFood.name === 'string' && initialFood.name.trim().length > 0) {
      return initialFood;
    }
    return null;
  });

  const [portionSize, setPortionSize] = useState<PortionPreset>(() => {
    if (initialRecord) {
      if (initialRecord.servings === 0.5) return 'Small';
      if (initialRecord.servings === 1.0) return 'Medium';
      if (initialRecord.servings === 1.5) return 'Large';
      if (initialRecord.servings === 2.0) return 'Double';
      return 'Custom';
    }
    return 'Medium';
  });

  const baseGrams = useMemo(() => {
    return selectedFood ? parseServingGrams(selectedFood.servingSizeText) : null;
  }, [selectedFood]);

  const baseVolumeMl = useMemo(() => {
    return selectedFood ? parseServingVolumeMl(selectedFood.servingSizeText) : null;
  }, [selectedFood]);

  const [customPortion, setCustomPortion] = useState<CustomPortionState>(() => {
    const initialSrv = initialRecord ? initialRecord.servings : 1;
    const initialBg = selectedFood ? parseServingGrams(selectedFood.servingSizeText) : null;
    return createCustomPortionState(initialSrv, initialBg, 'servings');
  });

  const handleSelectFood = (food: FoodItemTemplate) => {
    setSelectedFood(food);
    setPortionSize('Medium');
    setShowMoreIntel(false);
    const bg = parseServingGrams(food.servingSizeText);
    setCustomPortion(createCustomPortionState(1, bg, 'servings'));
  };

  useEffect(() => {
    if (!initialRecord) return;
    setMealCategory(initialRecord.mealCategory);
    const normInitial = normalizeFoodSearchText(initialRecord.name || '');
    const matched = allAvailableFoods.find(
      f => (f.id && f.id === initialRecord.foodId) || normalizeFoodSearchText(f.name) === normInitial
    );
    const resolvedFood: FoodItemTemplate =
      matched ||
      ({
        id: initialRecord.foodId || initialRecord.id,
        name: initialRecord.name,
        calories: (initialRecord.calories || 0) / (initialRecord.servings > 0 ? initialRecord.servings : 1),
        protein: (initialRecord.protein || 0) / (initialRecord.servings > 0 ? initialRecord.servings : 1),
        carbs: (initialRecord.carbs || 0) / (initialRecord.servings > 0 ? initialRecord.servings : 1),
        fat: (initialRecord.fat || 0) / (initialRecord.servings > 0 ? initialRecord.servings : 1),
        servingSizeText: initialRecord.servingSizeText || '1 serving',
        category: 'Logged Food'
      } as FoodItemTemplate);
    setSelectedFood(resolvedFood);
    const srv = initialRecord.servings;
    if (srv === 0.5) setPortionSize('Small');
    else if (srv === 1.0) setPortionSize('Medium');
    else if (srv === 1.5) setPortionSize('Large');
    else if (srv === 2.0) setPortionSize('Double');
    else setPortionSize('Custom');
    setCustomPortion(
      createCustomPortionState(srv, parseServingGrams(resolvedFood.servingSizeText), 'servings')
    );
  }, [initialRecord?.id]);

  const prevInitialFoodIdRef = useRef<string | undefined>(initialFood?.id);
  useEffect(() => {
    if (initialFood && initialFood.id !== prevInitialFoodIdRef.current) {
      prevInitialFoodIdRef.current = initialFood.id;
      handleSelectFood(initialFood);
    } else if (!initialFood) {
      prevInitialFoodIdRef.current = undefined;
    }
  }, [initialFood]);

  const customInputMode = customPortion.mode;
  const servings = customPortion.servings;
  const customGramsInput = customPortion.grams;

  const effectiveMultiplier = useMemo(() => {
    if (portionSize === 'Custom') {
      return customPortion.multiplier !== null && isValidServingMultiplier(customPortion.multiplier)
        ? customPortion.multiplier
        : null;
    }
    return getEffectiveMultiplier(portionSize, servings, baseGrams, 'servings');
  }, [portionSize, customPortion.multiplier, servings, baseGrams]);
  const isValidPortion = effectiveMultiplier !== null && isValidServingMultiplier(effectiveMultiplier);

  const handleSwitchToGrams = () => {
    setCustomPortion(prev => switchCustomPortionMode(prev, 'grams', baseGrams));
  };

  const handleSwitchToServings = () => {
    setCustomPortion(prev => switchCustomPortionMode(prev, 'servings', baseGrams));
  };

  const handleServingsChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setCustomPortion(prev => editCustomServings(prev, val, baseGrams));
  };

  const handleGramsChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setCustomPortion(prev => editCustomGrams(prev, val, baseGrams));
  };

  const handleStepServings = (delta: number) => {
    setCustomPortion(prev => stepCustomServings(prev, delta, baseGrams));
  };

  const handleStepGrams = (delta: number) => {
    setCustomPortion(prev => stepCustomGrams(prev, delta, baseGrams));
  };

  const scaledNutrients = useMemo(() => {
    if (!selectedFood || !isValidPortion || effectiveMultiplier === null) {
      return { calories: 0, protein: 0, carbs: 0, fat: 0 };
    }
    return calculateScaledNutrients(selectedFood, effectiveMultiplier);
  }, [selectedFood, effectiveMultiplier, isValidPortion]);

  const [isCreatingCustom, setIsCreatingCustom] = useState(false);
  const [showMoreIntel, setShowMoreIntel] = useState(false);
  const [customName, setCustomName] = useState('');
  const [customCals, setCustomCals] = useState('');
  const [customProtein, setCustomProtein] = useState('');
  const [customCarbs, setCustomCarbs] = useState('');
  const [customFat, setCustomFat] = useState('');
  const [customServingSize, setCustomServingSize] = useState(t('manual_default_serving'));
  const customDraft = parseCustomFoodDraft({ name: customName, calories: customCals, protein: customProtein, carbs: customCarbs, fat: customFat, servingSizeText: customServingSize });

  useEffect(() => {
    return () => {
      if (speechRecRef.current) {
        try {
          speechRecRef.current.stop();
        } catch {
          // Ignore stop errors on unmount
        }
        speechRecRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    setGroundedResult(null);
    setGroundedError(null);
  }, [searchQuery]);

  const handleToggleVoiceInput = () => {
    if (typeof window === 'undefined') return;
    const SpeechRec = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRec) return;

    if (isListeningVoice && speechRecRef.current) {
      try {
        speechRecRef.current.stop();
      } catch {
        // Ignore stop errors
      }
      setIsListeningVoice(false);
      return;
    }

    try {
      const rec = new SpeechRec();
      rec.lang = lang === 'fr' ? 'fr-FR' : 'en-US';
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      rec.onresult = (event: any) => {
        const transcript = event?.results?.[0]?.[0]?.transcript;
        if (typeof transcript === 'string' && transcript.trim()) {
          setDescribeInput(prev => (prev.trim() ? `${prev.trim()} ${transcript.trim()}` : transcript.trim()));
          setParseError(null);
        }
      };
      rec.onerror = () => {
        setIsListeningVoice(false);
        setParseError(
          lang === 'fr'
            ? 'Dictée vocale indisponible — tapez votre repas ci-dessus.'
            : 'Voice dictation unavailable — type your meal above.'
        );
      };
      rec.onend = () => {
        setIsListeningVoice(false);
        speechRecRef.current = null;
      };
      speechRecRef.current = rec;
      setIsListeningVoice(true);
      setParseError(null);
      rec.start();
    } catch {
      setIsListeningVoice(false);
    }
  };

  const handleParseMealDescription = async () => {
    const trimmed = describeInput.trim();
    if (trimmed.length < 3 || isParsingMeal) return;
    setIsParsingMeal(true);
    setParseError(null);
    const res = await parseMealDescription({ text: trimmed, lang });
    setIsParsingMeal(false);
    if (!res.ok) {
      setParseError(res.error);
      setParsedMealItems([]);
      return;
    }
    if (res.data.items.length === 0) {
      setParseError(
        lang === 'fr'
          ? 'Aucun aliment reconnu. Essayez avec plus de détails.'
          : 'No foods identified. Try describing the meal with more detail.'
      );
      setParsedMealItems([]);
      return;
    }
    setParsedMealItems(res.data.items);
  };

  const handleSelectParsedItem = (item: ParsedMealItem) => {
    if (item.matchedFoodId) {
      const match = allAvailableFoods.find(f => f.id === item.matchedFoodId);
      if (match) {
        handleSelectFood(match);
        return;
      }
    }
    handleSelectFood({
      id: `parsed-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: item.name,
      category: 'Custom',
      calories: Math.round(item.calories),
      protein: item.protein,
      carbs: item.carbs,
      fat: item.fat,
      servingSizeText: item.servingLabel || '1 serving',
      confidenceLevel: item.matched ? 'High' : 'Medium',
      preparationNotes: item.matched
        ? 'Matched to MboaFit catalogue from meal description — confirm portion.'
        : 'Estimated from meal description via Gemini AI — verify values before saving.'
    });
  };

  const handleGoogleSearchLookup = async () => {
    const q = searchQuery.trim();
    if (q.length < 2 || isGroundingSearch) return;
    setIsGroundingSearch(true);
    setGroundedError(null);
    setGroundedResult(null);
    const res = await lookupFoodWithGoogleSearch({ query: q, lang });
    setIsGroundingSearch(false);
    if (!res.ok) {
      setGroundedError(res.error);
      return;
    }
    setGroundedResult(res.data);
  };

  const prevOwnerIdRef = useRef(settings.id);
  useEffect(() => {
    if (prevOwnerIdRef.current !== settings.id) {
      prevOwnerIdRef.current = settings.id;
      setSelectedFood(null);
      setSearchQuery('');
      setDescribeInput('');
      setParsedMealItems([]);
      setParseError(null);
      setGroundedResult(null);
      setGroundedError(null);
      setIsCreatingCustom(false);
      setCustomName('');
      setCustomCals('');
      setCustomProtein('');
      setCustomCarbs('');
      setCustomFat('');
    }
  }, [settings.id]);

  const recentFoods = useMemo(() => {
    if (searchQuery.trim()) return [];
    return getRecentFoodsFromHistory(allConsumptions, allAvailableFoods, 6);
  }, [allConsumptions, allAvailableFoods, searchQuery]);

  const quickLogFoods = useMemo(() => {
    if (searchQuery.trim()) return [];
    const recentIdSet = new Set(recentFoods.map(f => f.id));
    return allAvailableFoods
      .filter(f => f.popularity === 'Very Common' && !recentIdSet.has(f.id))
      .slice(0, 25);
  }, [allAvailableFoods, recentFoods, searchQuery]);

  const searchResults = useMemo(() => {
    return searchCatalogueFoods(searchQuery, allAvailableFoods, 30);
  }, [searchQuery, allAvailableFoods]);

  const timeAwareRepeat = useMemo(() => {
    if (searchQuery.trim()) return { window: 'midday' as const, items: [] as RepeatMealCandidate[] };
    return getTimeAwareRepeatMeals(allConsumptions, {
      ownerId: settings.id || 'guest',
      now,
      limit: 4
    });
  }, [allConsumptions, settings.id, searchQuery, now]);

  const getAnchoredTimestamp = () => {
    const base = selectedDate instanceof Date && !Number.isNaN(selectedDate.getTime())
      ? new Date(selectedDate)
      : new Date();
    const clock = now instanceof Date ? now : new Date();
    base.setHours(clock.getHours(), clock.getMinutes(), clock.getSeconds(), clock.getMilliseconds());
    return base.getTime();
  };

  const handleOneTapRepeat = async (item: RepeatMealCandidate) => {
    const newRecord: ConsumptionRecord = {
      id: crypto.randomUUID(),
      name: item.name,
      calories: item.calories,
      protein: item.protein,
      carbs: item.carbs,
      fat: item.fat,
      servings: item.servings,
      mealCategory: item.mealCategory,
      timestamp: getAnchoredTimestamp(),
      foodId: item.foodId,
      servingSizeText: item.servingSizeText
    };
    await addConsumption(newRecord);
    onMealLogged?.(newRecord);
    onBack();
  };

  const handleLogFood = async () => {
    if (!selectedFood || !isValidPortion || effectiveMultiplier === null) return;

    if (initialRecord) {
      await updateConsumption({
        ...initialRecord,
        name: selectedFood.name,
        calories: scaledNutrients.calories,
        protein: scaledNutrients.protein,
        carbs: scaledNutrients.carbs,
        fat: scaledNutrients.fat,
        servings: effectiveMultiplier,
        mealCategory,
        foodId: selectedFood.id,
        servingSizeText: selectedFood.servingSizeText
      });
    } else {
      const created: ConsumptionRecord = {
        id: crypto.randomUUID(),
        name: selectedFood.name,
        calories: scaledNutrients.calories,
        protein: scaledNutrients.protein,
        carbs: scaledNutrients.carbs,
        fat: scaledNutrients.fat,
        servings: effectiveMultiplier,
        mealCategory,
        timestamp: getAnchoredTimestamp(),
        foodId: selectedFood.id,
        servingSizeText: selectedFood.servingSizeText
      };
      await addConsumption(created);
      onMealLogged?.(created);
    }
    onBack();
  };

  const handleCreateCustom = async () => {
    if (!customDraft) return;
    const newFood: CustomFoodTemplate = {
      ...customDraft,
      id: crypto.randomUUID(),
      category: 'Custom',
      isCustom: true,
      createdAt: Date.now()
    };

    await addCustomFood(newFood);
    handleSelectFood(newFood);
    setIsCreatingCustom(false);
    setSearchQuery('');
  };

  if (isCreatingCustom) {
    return (
      <div className="max-w-md mx-auto w-full bg-white min-h-full">
        <header className="px-6 py-4 border-b border-gray-100 flex items-center gap-4 sticky top-0 bg-white z-10">
          <button
            type="button"
            aria-label={t('btn_back')}
            onClick={() => setIsCreatingCustom(false)}
            className="p-2 -ml-2 text-gray-400 hover:text-gray-900 transition-colors"
          >
            <ChevronLeft className="w-6 h-6" />
          </button>
          <h1 className="text-xl font-bold text-gray-900">{t('manual_custom_food')}</h1>
        </header>

        <div className="p-6 space-y-6">
          <div className="space-y-4">
            <label htmlFor="custom-food-name" className="block text-sm font-semibold text-gray-700">{t('manual_food_name')}</label>
            <input
              id="custom-food-name"
              type="text"
              aria-label={t('manual_food_name')} maxLength={200} placeholder={t('manual_name_placeholder')}
              value={customName}
              onChange={(e) => setCustomName(e.target.value)}
              className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl text-gray-900 focus:outline-none focus:ring-2 focus:ring-emerald-700 focus:bg-white transition-all"
              
            />
          </div>
          <div className="space-y-4">
            <label htmlFor="custom-food-calories" className="block text-sm font-semibold text-gray-700">{t('calories')}</label>
            <input
              id="custom-food-calories"
              type="number"
              aria-label={t('calories')} step="any" min="0" placeholder="350"
              value={customCals}
              onChange={(e) => setCustomCals(e.target.value)}
              className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl text-gray-900 focus:outline-none focus:ring-2 focus:ring-emerald-700 focus:bg-white transition-all"
            />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div className="space-y-4">
              <label htmlFor="custom-food-protein" className="block text-sm font-semibold text-gray-700">{t('manual_protein_g')}</label>
              <input
                id="custom-food-protein"
                type="number"
                aria-label={t('manual_protein_g')} step="any" min="0" placeholder="10"
                value={customProtein}
                onChange={(e) => setCustomProtein(e.target.value)}
                className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl text-gray-900 focus:outline-none focus:ring-2 focus:ring-emerald-700 focus:bg-white transition-all"
              />
            </div>
            <div className="space-y-4">
              <label htmlFor="custom-food-carbs" className="block text-sm font-semibold text-gray-700">{t('manual_carbs_g')}</label>
              <input
                id="custom-food-carbs"
                type="number"
                aria-label={t('manual_carbs_g')} step="any" min="0" placeholder="45"
                value={customCarbs}
                onChange={(e) => setCustomCarbs(e.target.value)}
                className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl text-gray-900 focus:outline-none focus:ring-2 focus:ring-emerald-700 focus:bg-white transition-all"
              />
            </div>
            <div className="space-y-4">
              <label htmlFor="custom-food-fat" className="block text-sm font-semibold text-gray-700">{t('manual_fat_g')}</label>
              <input
                id="custom-food-fat"
                type="number"
                aria-label={t('manual_fat_g')} step="any" min="0" placeholder="5"
                value={customFat}
                onChange={(e) => setCustomFat(e.target.value)}
                className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl text-gray-900 focus:outline-none focus:ring-2 focus:ring-emerald-700 focus:bg-white transition-all"
              />
            </div>
          </div>
          <div className="space-y-4">
            <label htmlFor="custom-food-serving" className="block text-sm font-semibold text-gray-700">{t('manual_serving_size')}</label>
            <input
              id="custom-food-serving"
              type="text"
              aria-label={t('manual_serving_size')} maxLength={100} placeholder={t('manual_serving_placeholder')}
              value={customServingSize}
              onChange={(e) => setCustomServingSize(e.target.value)}
              className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl text-gray-900 focus:outline-none focus:ring-2 focus:ring-emerald-700 focus:bg-white transition-all"
            />
          </div>

          {customName.trim() && customCals && !customDraft && (
            <p role="alert" className="text-sm text-red-700">{t('manual_invalid_custom')}</p>
          )}
          <button
            type="button"
            onClick={handleCreateCustom}
            disabled={!customDraft}
            className="w-full mt-6 bg-gray-900 hover:bg-gray-800 text-white font-bold py-4 px-6 rounded-xl transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
          >
            <Save className="w-5 h-5" />
            {t('manual_save_select')}
          </button>
        </div>
      </div>
    );
  }

  if (selectedFood) {
    const totalCals = scaledNutrients.calories;
    const totalProt = Math.round(scaledNutrients.protein);
    const totalCarb = Math.round(scaledNutrients.carbs);
    const totalFat = Math.round(scaledNutrients.fat);
    const scaledServingDesc = effectiveMultiplier !== null
      ? formatServingDescription(selectedFood.servingSizeText, effectiveMultiplier, baseGrams)
      : selectedFood.servingSizeText || '1 serving';
    const servingBasisInfo = describeFoodServingBasis(selectedFood, lang);

    return (
      <div className="max-w-md mx-auto w-full bg-white min-h-full pb-32">
        <header className="px-6 py-4 border-b border-gray-100 flex items-center gap-4 bg-white sticky top-0 z-10">
          <button
            type="button"
            aria-label={t('btn_back')}
            onClick={() => {
              if ((initialFood && selectedFood?.id === initialFood.id) || initialRecord) {
                onBack();
              } else {
                setSelectedFood(null);
              }
            }} 
            className="p-2 -ml-2 text-gray-400 hover:text-gray-900 transition-colors"
          >
             <ChevronLeft className="w-6 h-6" />
          </button>
          <h1 className="text-xl font-bold text-gray-900">{initialRecord ? t('manual_edit_meal') : t('manual_add_food')}</h1>
        </header>

        <div className="p-6 space-y-6">
          <div>
            <h2 className="text-2xl font-bold text-gray-900 mb-1 tracking-tight">{selectedFood.name}</h2>
            {baseVolumeMl !== null && (
              <p className="text-xs font-semibold text-emerald-700 mb-1">
                {Math.round(baseVolumeMl * (effectiveMultiplier ?? 1))} ml
              </p>
            )}
            {((selectedFood as any).isComposite || selectedFood.foodType === 'Combo') && (selectedFood as any).components && (
              <p className="text-sm text-gray-500 mb-2 font-medium">
                {(selectedFood as any).components.join(' served with ')}
              </p>
            )}
            <p className={`font-medium text-sm inline-block px-3 py-1 rounded-lg mb-3 mt-1 ${
              isValidPortion ? 'text-emerald-700 bg-emerald-50' : 'text-red-700 bg-red-50'
            }`}>
              {isValidPortion
                ? t('manual_estimated_for_portion', { portion: scaledServingDesc, kcal: totalCals })
                : t('manual_valid_portion')}
            </p>

            {/* Recorded Serving Basis & Source Transparency Card */}
            <div
              data-testid="food-serving-basis-card"
              className="mb-5 rounded-xl border border-emerald-100 bg-emerald-50/40 p-3.5 space-y-1"
            >
              <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-800">
                {t('manual_serving_basis_title')}
              </p>
              <p data-testid="food-serving-basis-text" className="text-xs font-semibold text-gray-900">
                {servingBasisInfo.basisLine}
              </p>
              <p data-testid="food-source-transparency-note" className="text-xs text-gray-600 leading-relaxed">
                {servingBasisInfo.sourceNote}
              </p>
            </div>
            
            {(() => {
              const userGoal = settings.profile?.primaryGoal;
              const hasGuidance = !customFoods.some(food => food.id === selectedFood.id) &&
                hasCatalogueGuidance(selectedFood, [...commonFoods, ...getCompositeMeals()]);
              if (!hasGuidance || !userGoal) {
                return (
                  <div className="mb-6 rounded-xl border border-gray-200 bg-gray-50 p-4" role="note">
                    <p className="text-sm font-semibold text-gray-900">{t('manual_no_assessment')}</p>
                    <p className="mt-1 text-sm leading-relaxed text-gray-700">
                      {t(!hasGuidance ? 'manual_custom_guidance_note' : 'manual_no_goal_note')}
                    </p>
                  </div>
                );
              }
              const comp = RecommendationEngine.evaluateGoalCompatibility(selectedFood, userGoal);
              const intel = RecommendationEngine.analyzeFood(selectedFood);
              
              const formatGoal = (g: string) => {
                if (g === 'Lose Weight') return t('goal_lose_weight').toUpperCase();
                if (g === 'Build Muscle') return t('goal_build_muscle').toUpperCase();
                if (g === 'Gain Weight') return t('goal_gain_weight').toUpperCase();
                if (g === 'Maintain Weight') return t('goal_maintain_weight').toUpperCase();
                return t('goal_eat_healthier').toUpperCase();
              };
              
              const levelText = lang === 'fr'
                ? `${comp.level === 'Excellent' ? 'EXCELLENT' : comp.level === 'Moderate' ? 'MODÉRÉ' : 'LIMITÉ'} POUR`
                : `${comp.level.toUpperCase()} FOR`;
              
              const getIntelSections = () => {
                  const sections = [];
                  
                  if (intel.bestFor && intel.bestFor.length > 0) {
                    sections.push({ id: 'bestFor', title: t('manual_best_for'), type: 'tags', data: intel.bestFor });
                  }
                  if (intel.goodSourceOf && intel.goodSourceOf.length > 0) {
                    sections.push({ id: 'goodSourceOf', title: t('manual_good_source_of'), type: 'tags', data: intel.goodSourceOf });
                  }
                  
                  const makeItBetter = [];
                  if (intel.betterAlternative && intel.betterAlternative !== 'None') {
                    makeItBetter.push(intel.betterAlternative);
                  }
                  if (selectedFood.preparationNotes) {
                    makeItBetter.push(selectedFood.preparationNotes);
                  }
                  if (makeItBetter.length > 0) {
                    sections.push({ id: 'makeItBetter', title: t('manual_make_it_better'), type: 'text', data: makeItBetter.join(' • '), color: 'text-emerald-700' });
                  }
                  
                  if (intel.suggestedPairing && intel.suggestedPairing !== 'None') {
                    sections.push({ id: 'pairing', title: t('manual_pairing'), type: 'text', data: intel.suggestedPairing, color: 'text-blue-700' });
                  }
                  
                  if (intel.potentialConcerns && intel.potentialConcerns.length > 0) {
                    sections.push({ id: 'concerns', title: t('manual_potential_concerns'), type: 'text', data: intel.potentialConcerns.join(', '), color: 'text-amber-700' });
                  }
                  
                  if (userGoal === 'Lose Weight') {
                     const order = ['bestFor', 'makeItBetter', 'concerns', 'pairing', 'goodSourceOf'];
                     sections.sort((a,b) => order.indexOf(a.id) - order.indexOf(b.id));
                  } else if (userGoal === 'Build Muscle') {
                     const order = ['goodSourceOf', 'pairing', 'bestFor', 'makeItBetter', 'concerns'];
                     sections.sort((a,b) => order.indexOf(a.id) - order.indexOf(b.id));
                  } else if (userGoal === 'Gain Weight') {
                     const order = ['pairing', 'goodSourceOf', 'bestFor', 'makeItBetter', 'concerns'];
                     sections.sort((a,b) => order.indexOf(a.id) - order.indexOf(b.id));
                  }
                  
                  return sections;
              };
              
              const sections = getIntelSections();
              const hasIntel = sections.length > 0 || intel.recommendedFrequency;

              return (
                <div className="flex flex-col gap-3 mb-6">
                  <div className={`p-4 rounded-xl border flex flex-col gap-1 ${
                    comp.level === 'Excellent' ? 'bg-emerald-50/50 border-emerald-100' :
                    comp.level === 'Moderate' ? 'bg-blue-50/50 border-blue-100' :
                    'bg-amber-50/50 border-amber-100'
                  }`}>
                    <div className="flex items-center gap-2 mb-1">
                      <Target className={`w-4 h-4 ${
                        comp.level === 'Excellent' ? 'text-emerald-600' :
                        comp.level === 'Moderate' ? 'text-blue-600' :
                        'text-amber-600'
                      }`} />
                      <span className={`text-xs font-bold uppercase tracking-wider ${
                        comp.level === 'Excellent' ? 'text-emerald-700' :
                        comp.level === 'Moderate' ? 'text-blue-700' :
                        'text-amber-700'
                      }`}>
                        {levelText} {formatGoal(userGoal)}
                      </span>
                    </div>
                    <p className="text-sm text-gray-700 leading-snug">{comp.reason}</p>
                  </div>
                  
                  {hasIntel && (
                    <div className="bg-gray-50 rounded-xl border border-gray-100 overflow-hidden">
                      <button
                        type="button"
                        onClick={() => setShowMoreIntel(prev => !prev)}
                        aria-expanded={showMoreIntel}
                        className="w-full px-4 py-3 flex items-center justify-between text-left hover:bg-gray-100/70 transition-colors"
                      >
                        <span className="text-sm font-bold text-gray-900 flex items-center gap-2">
                          <Zap className="w-4 h-4 text-emerald-500" />
                          {t('manual_catalogue_notes_title')}
                        </span>
                        {showMoreIntel ? (
                          <ChevronUp className="w-4 h-4 text-gray-500 shrink-0" />
                        ) : (
                          <ChevronDown className="w-4 h-4 text-gray-500 shrink-0" />
                        )}
                      </button>

                      {showMoreIntel && (
                        <div className="px-4 pb-4 pt-1 grid grid-cols-1 gap-y-4 text-sm border-t border-gray-100">
                          {sections.map(sec => (
                            <div key={sec.id}>
                              <span className={`text-xs font-semibold uppercase tracking-wider block mb-1 ${sec.color || 'text-gray-500'}`}>
                                {sec.title}
                              </span>
                              {sec.type === 'tags' ? (
                                <div className="flex flex-wrap gap-1">
                                  {(sec.data as string[]).map((item, i) => (
                                    <span key={i} className="px-2 py-0.5 bg-white border rounded-md text-gray-700 text-xs shadow-sm">{item}</span>
                                  ))}
                                </div>
                              ) : (
                                <p className="text-gray-700 text-sm leading-relaxed">{sec.data}</p>
                              )}
                            </div>
                          ))}

                          {intel.recommendedFrequency && (
                            <div className="flex justify-between items-center bg-white p-3 rounded-lg border border-gray-100 shadow-sm mt-1">
                              <span className="text-xs font-semibold text-gray-500 uppercase tracking-wider">{t('manual_frequency')}</span>
                              <span className={`text-xs font-bold px-2 py-1 rounded-md ${
                                intel.recommendedFrequency === 'Daily' ? 'bg-emerald-100 text-emerald-700' :
                                intel.recommendedFrequency === 'Occasional' ? 'bg-blue-100 text-blue-700' :
                                'bg-amber-100 text-amber-700'
                              }`}>{intel.recommendedFrequency}</span>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })()}
          </div>

          <div data-testid="food-macros-estimates" className="bg-gray-50 p-4 rounded-xl border border-gray-100 space-y-2.5">
            <p className="text-xs font-bold text-gray-600 uppercase tracking-wider text-center">
              {t('manual_estimated_macros_for', { portion: scaledServingDesc })}
            </p>
            <div className="grid grid-cols-3 gap-2">
              <div className="text-center">
                <p className="text-gray-500 text-xs font-semibold uppercase tracking-wider mb-1">{t('protein')}</p>
                <p className="font-bold text-gray-900">~{totalProt}g</p>
              </div>
              <div className="text-center border-l border-r border-gray-200">
                <p className="text-gray-500 text-xs font-semibold uppercase tracking-wider mb-1">{t('carbs')}</p>
                <p className="font-bold text-gray-900">~{totalCarb}g</p>
              </div>
              <div className="text-center">
                <p className="text-gray-500 text-xs font-semibold uppercase tracking-wider mb-1">{t('fat')}</p>
                <p className="font-bold text-gray-900">~{totalFat}g</p>
              </div>
            </div>
            <p data-testid="medical-disclaimer" className="text-[11px] text-gray-600 text-center pt-1 leading-snug">
              {lang === 'fr' ? COACHING_DISCLAIMER_FR : COACHING_DISCLAIMER}
            </p>
          </div>

          <div className="space-y-4">
            <p id="portion-size-label" className="block text-sm font-semibold text-gray-700">{t('portion_size')}</p>
            <div role="group" aria-labelledby="portion-size-label" className="grid grid-cols-2 gap-2.5">
              {(['Small', 'Medium', 'Large', 'Double'] as const).map(size => {
                const multi = size === 'Small' ? 0.5 : size === 'Medium' ? 1.0 : size === 'Large' ? 1.5 : 2.0;
                const cals = Math.round(selectedFood.calories * multi);
                const sizeLabel = size === 'Small' ? t('portion_small') : size === 'Medium' ? t('portion_medium') : size === 'Large' ? t('portion_large') : t('portion_double');
                return (
                  <button
                    key={size}
                    type="button"
                    aria-pressed={portionSize === size}
                    onClick={() => {
                      setPortionSize(size);
                      setCustomPortion(prev => createCustomPortionState(multi, baseGrams, prev.mode));
                    }}
                    className={`py-3 px-2 rounded-xl border flex flex-col items-center justify-center transition-colors ${
                      portionSize === size 
                        ? 'border-emerald-500 bg-emerald-50 text-emerald-700 font-semibold shadow-xs' 
                        : 'border-gray-200 text-gray-600 hover:bg-gray-50'
                    }`}
                  >
                    <span className="font-bold text-xs sm:text-sm mb-0.5">{sizeLabel}</span>
                    <span className="text-[11px] font-medium mb-1 text-center truncate max-w-full">
                      {size === 'Small' ? '½' : size === 'Medium' ? '1x' : size === 'Large' ? '1½' : '2x'}
                      {baseGrams ? ` · ${Math.round(baseGrams * multi)}g` : ''}
                    </span>
                    <span className="text-xs font-bold">~{cals} kcal</span>
                  </button>
                );
              })}
            </div>
            
            <div className="mt-3 flex flex-col gap-2">
              <button 
                type="button"
                aria-pressed={portionSize === 'Custom'}
                onClick={() => setPortionSize('Custom')}
                className={`text-sm font-semibold w-full py-3.5 rounded-xl border transition-colors flex justify-between items-center px-4 ${
                  portionSize === 'Custom' 
                    ? 'border-emerald-500 bg-emerald-50 text-emerald-700 shadow-xs' 
                    : 'border-gray-200 text-gray-600 hover:bg-gray-50'
                }`}
              >
                <span>{t('portion_custom')}</span>
                {portionSize === 'Custom' ? (
                  <span className={`font-bold ${isValidPortion ? 'text-emerald-700' : 'text-red-700'}`}>
                    {customInputMode === 'grams' && baseGrams
                      ? (isValidPortion ? `${customGramsInput || 0}g` : t('invalid_grams'))
                      : (isValidPortion ? `${servings} ${parseFloat(servings) === 1 ? t('serving_singular') : t('servings')}` : t('invalid_servings'))}
                  </span>
                ) : (
                  <span className="text-gray-500 font-normal">{t('tap_to_edit')}</span>
                )}
              </button>

              {portionSize === 'Custom' && (
                <div className="bg-gray-50 p-4 rounded-2xl border border-gray-100 space-y-3 mt-1">
                  {baseGrams && baseGrams > 0 ? (
                    <div role="group" aria-label={t('portion_custom')} className="flex bg-white p-1 rounded-xl border border-gray-200 max-w-xs mx-auto gap-1">
                      <button
                        type="button"
                        aria-pressed={customInputMode === 'servings'}
                        onClick={handleSwitchToServings}
                        className={`flex-1 py-1.5 px-3 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                          customInputMode === 'servings'
                            ? 'bg-emerald-700 text-white shadow-xs'
                            : 'text-gray-600 hover:text-gray-900'
                        }`}
                      >
                        {t('by_servings')}
                      </button>
                      <button
                        type="button"
                        aria-pressed={customInputMode === 'grams'}
                        onClick={handleSwitchToGrams}
                        className={`flex-1 py-1.5 px-3 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                          customInputMode === 'grams'
                            ? 'bg-emerald-700 text-white shadow-xs'
                            : 'text-gray-600 hover:text-gray-900'
                        }`}
                      >
                        {`${t('grams')} (${baseGrams}g)`}
                      </button>
                    </div>
                  ) : null}

                  {customInputMode === 'servings' ? (
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 sm:gap-3">
                        <button 
                          type="button"
                          aria-label={lang === 'fr' ? 'Diminuer d’un quart de portion' : 'Decrease by a quarter serving'}
                          onClick={() => handleStepServings(-0.25)} 
                          className="w-12 h-12 shrink-0 rounded-xl bg-white border border-gray-200 flex items-center justify-center font-bold text-gray-700 hover:bg-gray-50 shadow-xs transition-colors"
                        >
                          -
                        </button>
                        <div className={`flex-1 flex items-center gap-2 bg-white border ${!isValidPortion ? 'border-red-400 focus-within:ring-2 focus-within:ring-red-400' : 'border-gray-200 focus-within:ring-2 focus-within:ring-emerald-700'} rounded-xl px-3 py-2.5 transition-all`}>
                          <input
                            type="text"
                            inputMode="decimal"
                            aria-label={t('by_servings')}
                            aria-invalid={!isValidPortion}
                            aria-describedby={!isValidPortion ? 'logfood-portion-error' : undefined}
                            value={servings}
                            onChange={handleServingsChange}
                            placeholder="1"
                            className="w-full text-right font-bold text-lg text-gray-900 bg-transparent focus:outline-none min-w-0 tabular-nums"
                          />
                          <span className="shrink-0 text-xs text-gray-500 font-semibold select-none">{t('servings')}</span>
                        </div>
                        <button 
                          type="button"
                          aria-label={lang === 'fr' ? 'Augmenter d’un quart de portion' : 'Increase by a quarter serving'}
                          onClick={() => handleStepServings(0.25)} 
                          className="w-12 h-12 shrink-0 rounded-xl bg-white border border-gray-200 flex items-center justify-center font-bold text-gray-700 hover:bg-gray-50 shadow-xs transition-colors"
                        >
                          +
                        </button>
                      </div>
                      {baseGrams && baseGrams > 0 && isValidPortion && (
                        <p className="text-[11px] text-center text-gray-500 mt-1">
                          {t('equivalent_label', { g: Math.round((effectiveMultiplier || 0) * baseGrams) })}
                        </p>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 sm:gap-3">
                        <button 
                          type="button"
                          aria-label={lang === 'fr' ? 'Diminuer de 25 grammes' : 'Decrease by 25 grams'}
                          onClick={() => handleStepGrams(-25)} 
                          className="w-14 h-12 shrink-0 rounded-xl bg-white border border-gray-200 flex items-center justify-center font-bold text-xs text-gray-700 hover:bg-gray-50 shadow-xs transition-colors"
                        >
                          -25g
                        </button>
                        <div className={`flex-1 flex items-center gap-2 bg-white border ${!isValidPortion ? 'border-red-400 focus-within:ring-2 focus-within:ring-red-400' : 'border-gray-200 focus-within:ring-2 focus-within:ring-emerald-700'} rounded-xl px-3 py-2.5 transition-all`}>
                          <input
                            type="text"
                            inputMode="decimal"
                            aria-label={t('grams')}
                            aria-invalid={!isValidPortion}
                            aria-describedby={!isValidPortion ? 'logfood-portion-error' : undefined}
                            value={customGramsInput}
                            onChange={handleGramsChange}
                            placeholder={baseGrams ? baseGrams.toString() : "100"}
                            className="w-full text-right font-bold text-lg text-gray-900 bg-transparent focus:outline-none min-w-0 tabular-nums"
                          />
                          <span className="shrink-0 text-xs text-gray-500 font-semibold select-none">{t('grams')}</span>
                        </div>
                        <button 
                          type="button"
                          aria-label={lang === 'fr' ? 'Augmenter de 25 grammes' : 'Increase by 25 grams'}
                          onClick={() => handleStepGrams(25)} 
                          className="w-14 h-12 shrink-0 rounded-xl bg-white border border-gray-200 flex items-center justify-center font-bold text-xs text-gray-700 hover:bg-gray-50 shadow-xs transition-colors"
                        >
                          +25g
                        </button>
                      </div>
                      {baseGrams && isValidPortion && (
                        <p className="text-[11px] text-center text-gray-500 mt-1">
                          {t('ratio_label', { base: baseGrams, ratio: parseFloat((effectiveMultiplier || 0).toFixed(2)) })}
                        </p>
                      )}
                    </div>
                  )}

                  {!isValidPortion && (
                    <p id="logfood-portion-error" role="alert" className="text-xs font-semibold text-red-700 text-center py-1">
                      {t('invalid_portion_greater_zero')}
                    </p>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="space-y-4">
            <p id="meal-category-label" className="block text-xs font-semibold text-gray-600 uppercase tracking-wider mb-2">{t('when_did_you_have_this')}</p>
            <div role="group" aria-labelledby="meal-category-label" className="grid grid-cols-2 gap-3">
              {(['Breakfast', 'Lunch', 'Dinner', 'Snacks'] as MealCategory[]).map(meal => {
                const mealKey = meal === 'Breakfast' ? 'meal_breakfast' : meal === 'Lunch' ? 'meal_lunch' : meal === 'Dinner' ? 'meal_dinner' : 'meal_snacks';
                return (
                  <button
                    key={meal}
                    type="button"
                    aria-pressed={mealCategory === meal}
                    onClick={() => setMealCategory(meal)}
                    className={`py-3 px-4 rounded-xl font-medium text-sm transition-colors border ${
                      mealCategory === meal 
                        ? 'border-emerald-500 bg-emerald-50 text-emerald-700' 
                        : 'border-gray-200 text-gray-600 hover:bg-gray-50'
                    }`}
                  >
                    {t(mealKey)}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="pt-6">
            <div className="flex justify-between items-end mb-4">
              <span className="text-gray-600 font-medium">{t('manual_estimated_calories')}</span>
              <span className="text-3xl font-bold text-gray-900">
                {isValidPortion ? `~${scaledNutrients.calories} kcal` : '—'}
              </span>
            </div>
            <button
              type="button"
              onClick={handleLogFood}
              disabled={!isValidPortion}
              className="w-full bg-emerald-700 hover:bg-emerald-800 text-white font-bold py-4 px-6 rounded-xl transition-colors disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center gap-2 shadow-sm"
            >
              <Check className="w-5 h-5" />
              {initialRecord ? t('save_changes') : t('save_meal')}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-md mx-auto w-full bg-white flex flex-col h-full min-h-full pb-32">
      <header className="px-6 py-4 pt-safe-top border-b border-gray-100 flex items-center justify-between bg-white sticky top-0 z-10">
        <div className="flex items-center gap-4">
          <button
            type="button"
            aria-label={t('btn_back')}
            onClick={onBack}
            className="p-2 -ml-2 text-gray-500 hover:text-gray-900 transition-colors"
          >
            <ChevronLeft className="w-6 h-6" />
          </button>
          <h1 className="text-xl font-bold text-gray-900">{t('log_meal')}</h1>
        </div>
        <button 
          type="button"
          aria-label={t('manual_create_custom')}
          onClick={() => {
            setCustomName(searchQuery);
            setIsCreatingCustom(true);
          }} 
          className="text-emerald-700 hover:bg-emerald-50 p-2 rounded-xl transition-colors shrink-0"
        >
          <Plus className="w-6 h-6" />
        </button>
      </header>

      <div className="p-6 flex-1 flex flex-col">
        <div className="relative mb-3">
          <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
            <Search className="h-5 w-5 text-gray-500" />
          </div>
          <input
            type="text"
            aria-label={t('search_food')}
            placeholder={t('search_food')}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-11 pr-11 py-3.5 bg-gray-50 border border-gray-200 rounded-2xl text-gray-900 focus:outline-none focus:ring-2 focus:ring-emerald-700 focus:bg-white transition-colors"
          />
          {searchQuery && (
            <button
              type="button"
              data-testid="clear-search-btn"
              aria-label={t('manual_clear_search')}
              onClick={() => setSearchQuery('')}
              className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-gray-500 hover:text-gray-700"
            >
              <X className="h-5 w-5" />
            </button>
          )}
        </div>

        {/* Quick Describe / Voice Meal Bar */}
        <div
          data-testid="logfood-ai-describe-bar"
          className="mb-3 rounded-2xl border border-emerald-100 bg-emerald-50/40 overflow-hidden"
        >
          <button
            type="button"
            onClick={() => setShowAiDescribe(prev => !prev)}
            aria-expanded={showAiDescribe}
            className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-emerald-50 transition-colors min-h-[42px]"
          >
            <span className="flex items-center gap-2 text-xs font-bold text-emerald-900 min-w-0">
              <Sparkles className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
              <span className="truncate">
                {lang === 'fr'
                  ? 'Décrire un repas (IA / voix)'
                  : 'Quick describe meal (AI / voice)'}
              </span>
            </span>
            {showAiDescribe ? (
              <ChevronUp className="w-4 h-4 text-emerald-700 shrink-0" />
            ) : (
              <ChevronDown className="w-4 h-4 text-emerald-700 shrink-0" />
            )}
          </button>

          {showAiDescribe && (
            <div className="px-3.5 pb-3.5 pt-1 space-y-2.5 border-t border-emerald-100/80">
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={describeInput}
                  onChange={(e) => setDescribeInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      void handleParseMealDescription();
                    }
                  }}
                  maxLength={240}
                  aria-label={
                    lang === 'fr'
                      ? 'Décrivez votre repas avec les quantités'
                      : 'Describe your meal with quantities'
                  }
                  placeholder={
                    lang === 'fr'
                      ? 'ex. 2 beignets avec un bol de haricots...'
                      : 'e.g. 2 puff-puff with a bowl of beans...'
                  }
                  className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-white border border-gray-200 text-xs text-gray-900 focus:outline-none focus:ring-2 focus:ring-emerald-700"
                />
                {speechSupported && (
                  <button
                    type="button"
                    data-testid="logfood-voice-btn"
                    onClick={handleToggleVoiceInput}
                    aria-pressed={isListeningVoice}
                    aria-label={
                      isListeningVoice
                        ? lang === 'fr'
                          ? 'Arrêter la dictée vocale'
                          : 'Stop voice dictation'
                        : lang === 'fr'
                          ? 'Dicter le repas'
                          : 'Dictate meal'
                    }
                    className={`w-10 h-10 shrink-0 rounded-xl border flex items-center justify-center transition-colors ${
                      isListeningVoice
                        ? 'bg-red-600 text-white border-red-600'
                        : 'bg-white text-emerald-700 border-emerald-200 hover:bg-emerald-50'
                    }`}
                  >
                    <Mic className="w-4 h-4" />
                  </button>
                )}
                <button
                  type="button"
                  disabled={isParsingMeal || describeInput.trim().length < 3}
                  onClick={() => void handleParseMealDescription()}
                  className="h-10 px-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-xs font-bold shrink-0 flex items-center gap-1.5 transition-colors"
                >
                  {isParsingMeal ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <span>{lang === 'fr' ? 'Analyser' : 'Parse'}</span>
                  )}
                </button>
              </div>

              {isListeningVoice && (
                <p role="status" className="text-[11px] font-semibold text-red-700">
                  {lang === 'fr'
                    ? 'Écoute en cours… parlez clairement puis arrêtez.'
                    : 'Listening… speak your meal clearly.'}
                </p>
              )}

              {parseError && (
                <p role="alert" className="text-[11px] font-medium text-red-700">
                  {parseError}
                </p>
              )}

              {parsedMealItems.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-[11px] text-gray-600">
                    {lang === 'fr'
                      ? 'Appuyez sur un élément pour ajuster la portion et enregistrer :'
                      : 'Tap an item to adjust its portion and log it:'}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {parsedMealItems.map((item, idx) => (
                      <button
                        key={`${item.name}-${idx}`}
                        type="button"
                        data-testid="logfood-parsed-chip"
                        onClick={() => handleSelectParsedItem(item)}
                        className="px-2.5 py-1.5 rounded-xl bg-white border border-emerald-200 hover:bg-emerald-50 text-left text-xs transition-colors min-h-[36px]"
                      >
                        <span className="font-bold text-gray-900">{item.name}</span>
                        <span className="text-gray-500 ml-1.5 tabular-nums">
                          ~{Math.round(item.calories)} kcal
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {speechSupported && (
                <p className="text-[10px] text-gray-500 leading-snug">
                  {lang === 'fr'
                    ? 'La dictée utilise la reconnaissance vocale de votre navigateur — aucun audio n’est stocké par MboaFit.'
                    : 'Dictation uses your browser speech recognition — MboaFit does not store audio.'}
                </p>
              )}
            </div>
          )}
        </div>

        {/* Category Filter Strip + Create Custom Button */}
        <div className="mb-4 space-y-2.5">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 -mx-1 px-1">
            {[
              { id: 'ALL', en: 'All', fr: 'Tout' },
              { id: 'Traditional Dishes', en: 'Traditional', fr: 'Traditionnels' },
              { id: 'Soups', en: 'Soups', fr: 'Sauces' },
              { id: 'Starches', en: 'Starches', fr: 'Féculents' },
              { id: 'Street Foods', en: 'Street', fr: 'Rue' },
              { id: 'Breakfast Foods', en: 'Breakfast', fr: 'Matin' },
              { id: 'Drinks', en: 'Drinks', fr: 'Boissons' },
              { id: 'Snacks', en: 'Snacks', fr: 'Collations' },
              { id: 'Fruits', en: 'Fruits', fr: 'Fruits' },
              { id: 'Protein Sources', en: 'Protein', fr: 'Protéines' }
            ].map(chip => {
              const active = selectedCategoryFilter === chip.id;
              return (
                <button
                  key={chip.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setSelectedCategoryFilter(chip.id)}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap border transition-colors shrink-0 ${
                    active
                      ? 'bg-emerald-700 text-white border-emerald-700'
                      : 'bg-gray-50 text-gray-600 border-gray-200 hover:bg-gray-100'
                  }`}
                >
                  {lang === 'fr' ? chip.fr : chip.en}
                </button>
              );
            })}
          </div>
          <div className="flex items-center justify-end">
            <button
              type="button"
              data-testid="open-custom-food-btn"
              onClick={() => {
                setCustomName(searchQuery.trim());
                setIsCreatingCustom(true);
              }}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50/80 hover:bg-emerald-100 border border-emerald-200/70 px-3 py-2 rounded-xl transition-colors min-h-[38px]"
            >
              <Plus className="w-3.5 h-3.5" />
              {t('manual_create_custom')}
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto -mx-6 px-6">
          {selectedCategoryFilter !== 'ALL' && !searchQuery.trim() && (
            <div className="space-y-2 pb-10">
              <h2 className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-2.5">
                {selectedCategoryFilter}
              </h2>
              <ul className="space-y-2">
                {allAvailableFoods
                  .filter(f => (f.category || 'Other') === selectedCategoryFilter)
                  .map(food => (
                    <li key={`cat-${food.id}`}>
                      <button
                        type="button"
                        onClick={() => handleSelectFood(food)}
                        className="w-full flex justify-between items-center p-4 bg-gray-50 rounded-xl hover:bg-emerald-50 transition-colors text-left group min-h-[56px]"
                      >
                        <div className="flex-1 pr-4 min-w-0">
                          <p className="font-semibold text-gray-900 group-hover:text-emerald-900 truncate">{food.name}</p>
                          <p className="text-sm text-gray-500 group-hover:text-emerald-600 mt-0.5 truncate">
                            {food.servingSizeText} &middot; ~{food.calories} kcal
                          </p>
                        </div>
                      </button>
                    </li>
                  ))}
              </ul>
            </div>
          )}

          {selectedCategoryFilter === 'ALL' && !searchQuery.trim() && timeAwareRepeat.items.length > 0 && (
            <section
              data-testid="one-tap-repeat-strip"
              data-time-window={timeAwareRepeat.window}
              aria-label={
                timeAwareRepeat.window === 'morning'
                  ? t('repeat_strip_title_morning')
                  : timeAwareRepeat.window === 'midday'
                    ? t('repeat_strip_title_midday')
                    : t('repeat_strip_title_evening')
              }
              className="mb-6"
            >
              <div className="flex items-baseline justify-between gap-2 mb-2">
                <h2 className="text-xs font-bold text-emerald-800 tracking-tight flex items-center gap-1.5">
                  <Zap className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                  <span>
                    {timeAwareRepeat.window === 'morning'
                      ? t('repeat_strip_title_morning')
                      : timeAwareRepeat.window === 'midday'
                        ? t('repeat_strip_title_midday')
                        : t('repeat_strip_title_evening')}
                  </span>
                </h2>
                <span className="text-[11px] text-gray-500">
                  {t('repeat_strip_hint')}
                </span>
              </div>
              <div className="flex items-stretch gap-2 overflow-x-auto pb-1 -mx-1 px-1">
                {timeAwareRepeat.items.map(item => (
                  <button
                    key={`repeat-${item.id}`}
                    type="button"
                    data-testid="one-tap-repeat-btn"
                    onClick={() => handleOneTapRepeat(item)}
                    className="min-h-[48px] px-3.5 py-2 rounded-2xl bg-emerald-700 hover:bg-emerald-800 active:scale-[0.98] text-white text-left shrink-0 max-w-[190px] transition-all duration-150 shadow-xs flex flex-col justify-center"
                  >
                    <span className="text-xs font-bold truncate block w-full">{item.name}</span>
                    <span className="text-[11px] text-emerald-100 tabular-nums whitespace-nowrap">
                      ~{item.calories} kcal · +1
                    </span>
                  </button>
                ))}
              </div>
            </section>
          )}

          {selectedCategoryFilter === 'ALL' && !searchQuery.trim() && (
            <section
              data-testid="recent-foods-section"
              aria-label={t('manual_recent_foods')}
              className="mb-6"
            >
              <div className="flex items-baseline justify-between gap-2 mb-2.5">
                <h2 className="text-xs font-bold text-gray-600 uppercase tracking-wider flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-emerald-700" />
                  {t('manual_recent_foods')}
                </h2>
                <span className="text-[11px] text-gray-500">
                  {t('manual_recent_foods_hint')}
                </span>
              </div>

              {recentFoods.length > 0 ? (
                <ul className="space-y-2">
                  {recentFoods.map(food => (
                    <li key={`recent-${food.id}`}>
                      <button
                        type="button"
                        data-testid="recent-food-item"
                        onClick={() => handleSelectFood(food)}
                        className="w-full flex justify-between items-center p-3.5 bg-emerald-50/50 rounded-xl hover:bg-emerald-50 transition-colors text-left border border-emerald-100/80 hover:border-emerald-200 min-h-[56px]"
                      >
                        <div className="flex-1 pr-3 min-w-0">
                          <p className="font-semibold text-gray-900 truncate">{food.name}</p>
                          <p className="text-xs text-gray-500 mt-0.5 truncate">
                            {food.servingSizeText} &middot; ~{food.calories} kcal
                          </p>
                        </div>
                        <span className="text-xs font-semibold text-emerald-700 shrink-0">
                          {t('portion_size')} &rarr;
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <div
                  data-testid="recent-foods-empty"
                  className="p-3.5 rounded-xl bg-gray-50 border border-gray-100 text-xs text-gray-500"
                >
                  {t('manual_recent_empty')}
                </div>
              )}
            </section>
          )}

          {selectedCategoryFilter === 'ALL' && !searchQuery.trim() && quickLogFoods.length > 0 && (
            <div className="mb-6">
              <h2 className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-2.5 flex items-center gap-2">
                {t('quick_add')}
              </h2>
              <ul className="space-y-2">
                {quickLogFoods.map(food => (
                  <li key={`quick-${food.id}`}>
                    <button
                      type="button"
                      onClick={() => handleSelectFood(food)}
                      className="w-full flex justify-between items-center p-4 bg-white border border-gray-100 rounded-xl hover:border-amber-200 hover:bg-amber-50 transition-colors text-left shadow-sm min-h-[56px]"
                    >
                      <div className="flex-1 pr-4 min-w-0">
                        <p className="font-semibold text-gray-900 truncate">{food.name}</p>
                        <p className="text-sm text-gray-500 mt-0.5 truncate">
                          {food.servingSizeText} &middot; ~{food.calories} kcal
                        </p>
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {!searchQuery.trim() && recentFoods.length === 0 && quickLogFoods.length === 0 && (
            <div className="text-center py-8">
              <p className="text-gray-600">{t('manual_search_hint')}</p>
            </div>
          )}

          {searchQuery.trim().length >= 2 && (
            <div className="mb-4 space-y-2.5">
              <button
                type="button"
                data-testid="logfood-google-search-btn"
                disabled={isGroundingSearch}
                onClick={() => void handleGoogleSearchLookup()}
                className="w-full min-h-[42px] px-3.5 py-2.5 rounded-xl border border-emerald-200 bg-white hover:bg-emerald-50 text-emerald-800 text-xs font-bold flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
              >
                {isGroundingSearch ? (
                  <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                ) : (
                  <Globe className="w-4 h-4 shrink-0" />
                )}
                <span>
                  {lang === 'fr'
                    ? `Rechercher « ${searchQuery.trim()} » avec Google Search`
                    : `Look up "${searchQuery.trim()}" with Google Search`}
                </span>
              </button>

              {groundedError && (
                <p role="alert" className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl px-3 py-2">
                  {groundedError}
                </p>
              )}

              {groundedResult && (
                <div
                  data-testid="logfood-google-result-card"
                  className="p-3.5 rounded-2xl border border-emerald-200 bg-emerald-50/60 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-gray-900 truncate">{groundedResult.name}</p>
                      <p className="text-xs text-gray-600">{groundedResult.servingSizeText}</p>
                    </div>
                    <span className="text-xs font-extrabold text-emerald-800 bg-white border border-emerald-200 px-2 py-1 rounded-lg shrink-0 tabular-nums">
                      ~{Math.round(groundedResult.calories)} kcal
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-center bg-white/80 rounded-xl p-2 border border-emerald-100 text-[11px]">
                    <div>
                      <p className="text-gray-500 uppercase font-semibold">{t('protein')}</p>
                      <p className="font-bold text-gray-900 tabular-nums">~{groundedResult.protein}g</p>
                    </div>
                    <div className="border-x border-emerald-100">
                      <p className="text-gray-500 uppercase font-semibold">{t('carbs')}</p>
                      <p className="font-bold text-gray-900 tabular-nums">~{groundedResult.carbs}g</p>
                    </div>
                    <div>
                      <p className="text-gray-500 uppercase font-semibold">{t('fat')}</p>
                      <p className="font-bold text-gray-900 tabular-nums">~{groundedResult.fat}g</p>
                    </div>
                  </div>
                  {groundedResult.summary && (
                    <p className="text-xs text-gray-700 leading-snug">{groundedResult.summary}</p>
                  )}
                  {groundedResult.sources.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {groundedResult.sources.slice(0, 3).map((src, i) => (
                        <a
                          key={`${src.uri}-${i}`}
                          href={src.uri}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-800 bg-white border border-emerald-200 px-2 py-1 rounded-full hover:bg-emerald-100 max-w-full"
                        >
                          <span className="truncate max-w-[160px]">{src.title}</span>
                          <ExternalLink className="w-2.5 h-2.5 shrink-0" />
                        </a>
                      ))}
                    </div>
                  )}
                  <button
                    type="button"
                    data-testid="logfood-google-select-btn"
                    onClick={() => handleSelectFood(buildFoodTemplateFromGrounded(groundedResult))}
                    className="w-full min-h-[40px] rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold transition-colors"
                  >
                    {lang === 'fr'
                      ? 'Sélectionner et ajuster la portion'
                      : 'Select & adjust portion'}
                  </button>
                </div>
              )}
            </div>
          )}

          {searchQuery.trim() && searchResults.length === 0 && (
            <div data-testid="no-search-results" role="status" className="text-center py-10">
              <h2 className="text-lg font-bold text-gray-900 mb-2">{t('manual_no_matching_food')}</h2>
              <p className="text-gray-500 mb-6">{t('manual_try_name')}</p>
              <button
                type="button"
                data-testid="empty-create-custom-btn"
                onClick={() => {
                  setCustomName(searchQuery.trim());
                  setIsCreatingCustom(true);
                }}
                className="text-emerald-700 font-semibold hover:text-emerald-800 flex items-center justify-center gap-1 mx-auto bg-emerald-50 px-4 py-2.5 rounded-xl min-h-[44px]"
              >
                <Plus className="w-4 h-4" />
                {t('manual_create_custom')}
              </button>
            </div>
          )}

          {searchQuery.trim() && searchResults.length > 0 && (
            <div className="space-y-6 pb-10">
              {Array.from(new Set(searchResults.map(f => f.category || 'Other'))).map(cat => {
                const group = searchResults.filter(f => (f.category || 'Other') === cat);
                if (group.length === 0) return null;
                return (
                  <div key={cat}>
                    <h2 className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-2.5">
                      {cat}
                    </h2>
                    <ul className="space-y-2">
                      {group.map(food => {
                        const isCombo = (food as FoodItemTemplate & { isComposite?: boolean }).isComposite || food.foodType === 'Combo';
                        return (
                          <li key={food.id}>
                            <button
                              type="button"
                              data-testid="search-result-item"
                              onClick={() => handleSelectFood(food)}
                              className="w-full flex justify-between items-center p-4 bg-gray-50 rounded-xl hover:bg-emerald-50 transition-colors text-left group min-h-[56px]"
                            >
                              <div className="flex-1 pr-4 min-w-0">
                                <p className="font-semibold text-gray-900 group-hover:text-emerald-900 flex items-center gap-2 flex-wrap">
                                  <span>{food.name}</span>
                                  {isCombo && (
                                    <span className="text-[9px] font-bold uppercase tracking-wider text-amber-700 bg-amber-100 px-1.5 py-0.5 rounded shrink-0">
                                      Combo
                                    </span>
                                  )}
                                </p>
                                <p className="text-sm text-gray-500 group-hover:text-emerald-600 mt-0.5 truncate">
                                  {food.servingSizeText} &middot; ~{food.calories} kcal
                                </p>
                              </div>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
