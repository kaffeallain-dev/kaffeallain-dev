import React, { useMemo, useState } from 'react';
import { ChevronLeft, CheckCircle2, Flame, Droplet, Wheat, Activity, AlertTriangle, Loader2 } from 'lucide-react';
import { FoodRecognitionResult } from '../features/vision/domain/pipeline/FoodRecognitionPipelineTypes';
import { VisionMealIntegrationPipeline } from '../features/recommendation/domain/integration/VisionMealIntegrationPipeline';
import { isScanItemReadyForLogging, getScanItemNutrition } from '../features/vision/domain/pipeline/scanPortionHelpers';
import { motion } from 'motion/react';
import { useData } from '../context/DataContext';
import { useI18n } from '../lib/i18n';
import { COACHING_DISCLAIMER, COACHING_DISCLAIMER_FR } from '../lib/nutritionGuidelines';

interface Props {
  result: FoodRecognitionResult;
  onSave: () => Promise<void> | void;
  onBack: () => void;
}

export function SummaryScreen({ result, onSave, onBack }: Props) {
  const { settings, selectedDateConsumptions } = useData();
  const { t, lang } = useI18n();
  const [saving, setSaving] = useState(false);

  const confirmedItems = useMemo(
    () => result.items.filter(isScanItemReadyForLogging),
    [result.items]
  );

  // Compute analysis strictly from items with BOTH confirmed food identity and valid confirmed portion
  const analysis = useMemo(() => {
    const validItems = confirmedItems.map(i => ({
      foodKnowledge: i.foodKnowledge!,
      estimatedWeightGrams: i.estimatedPortion.estimatedWeight!,
      referenceServingGrams: i.estimatedPortion.referenceServingGrams
    }));

    if (validItems.length === 0) {
      return null;
    }

    const currentCalories = selectedDateConsumptions.reduce((sum, item) => sum + item.calories, 0);
    const currentProtein = selectedDateConsumptions.reduce((sum, item) => sum + item.protein, 0);
    const currentCarbs = selectedDateConsumptions.reduce((sum, item) => sum + item.carbs, 0);
    const currentFat = selectedDateConsumptions.reduce((sum, item) => sum + item.fat, 0);

    const targetCalories = settings.dailyGoal;

    let primaryGoal: any = 'healthyEating';
    if (settings.profile?.primaryGoal === 'Lose Weight') primaryGoal = 'weightLoss';
    if (settings.profile?.primaryGoal === 'Gain Weight') primaryGoal = 'weightGain';
    if (settings.profile?.primaryGoal === 'Build Muscle') primaryGoal = 'muscleBuilding';
    if (settings.profile?.primaryGoal === 'Maintain Weight') primaryGoal = 'weightMaintenance';

    const rawConditions = settings.profile?.healthConditions || [];
    const mappedConditions: Array<'diabetes' | 'highBloodPressure' | 'heartDisease'> = [];
    for (const c of rawConditions) {
      const low = String(c).toLowerCase();
      if (low.includes('diab')) mappedConditions.push('diabetes');
      if (low.includes('pressure') || low.includes('hypertens')) mappedConditions.push('highBloodPressure');
      if (low.includes('heart') || low.includes('cardio')) mappedConditions.push('heartDisease');
    }

    const userProfile = {
      primaryGoal,
      conditions: mappedConditions,
      dailyTargets: {
        calories: targetCalories,
        protein: Math.round(targetCalories * 0.2 / 4),
        carbs: Math.round(targetCalories * 0.5 / 4),
        fat: Math.round(targetCalories * 0.3 / 9)
      },
      currentIntake: {
        calories: currentCalories,
        protein: currentProtein,
        carbs: currentCarbs,
        fat: currentFat
      }
    };

    return VisionMealIntegrationPipeline.analyzeMeal(validItems, userProfile);
  }, [confirmedItems, settings, selectedDateConsumptions]);

  if (!analysis) {
    return (
      <div className="absolute inset-0 bg-gray-50 z-50 flex flex-col h-full overflow-hidden">
        <div className="pt-14 pb-4 px-4 bg-white flex items-center shrink-0 border-b border-gray-100 z-10">
          <button type="button" onClick={onBack} className="p-2 text-gray-800" aria-label={t('summary_go_back')}>
            <ChevronLeft size={28} />
          </button>
          <h1 className="text-xl font-bold flex-1 text-center pr-10">{t('summary_meal_summary')}</h1>
        </div>
        <div className="flex-1 flex flex-col items-center justify-center p-6 text-center">
          <AlertTriangle size={48} className="text-amber-500 mb-4" />
          <h2 className="text-xl font-bold text-gray-900 mb-2">{t('summary_no_confirmed_title')}</h2>
          <p className="text-gray-600 mb-8">{t('summary_no_confirmed_desc')}</p>
          <button
            type="button"
            onClick={onBack}
            className="w-full py-4 rounded-full bg-gray-900 text-white font-bold flex justify-center items-center shadow-xl shadow-gray-900/20"
          >
            {t('summary_go_back')}
          </button>
        </div>
      </div>
    );
  }

  const { totals, healthScore, warnings } = analysis;

  return (
    <div className="absolute inset-0 bg-gray-50 z-50 flex flex-col h-full overflow-hidden">
      {/* Header */}
      <div className="pt-14 pb-4 px-4 bg-white flex items-center shrink-0 border-b border-gray-100 z-10">
        <button type="button" onClick={onBack} className="p-2 text-gray-800" aria-label={t('summary_go_back')}>
          <ChevronLeft size={28} />
        </button>
        <h1 className="text-xl font-bold flex-1 text-center pr-10">{t('summary_meal_summary')}</h1>
      </div>

      <div className="flex-1 overflow-y-auto pb-24">
        {/* Top Stats */}
        <div className="bg-white p-6 pt-8 rounded-b-3xl shadow-sm">
          <div className="flex justify-between items-end mb-4">
            <div>
              <p className="text-sm text-gray-500 font-medium uppercase tracking-wider mb-1">{t('summary_total_calories')}</p>
              <div className="flex items-baseline">
                <span className="text-5xl font-black text-gray-900">~{totals.calories}</span>
                <span className="text-lg text-gray-500 ml-1 font-medium">kcal</span>
              </div>
            </div>

            <div className="text-right">
              <div className={`inline-flex items-center space-x-1 px-3 py-1 rounded-full ${healthScore >= 7 ? 'bg-emerald-100 text-emerald-700' : healthScore >= 4 ? 'bg-amber-100 text-amber-700' : 'bg-red-100 text-red-700'}`}>
                <Activity size={16} />
                <span className="font-bold text-sm">Score {healthScore}/10</span>
              </div>
            </div>
          </div>

          <p data-testid="summary-variability-note" className="text-xs text-gray-600 mb-2 leading-relaxed">
            {t('nutrition_variability_note')}
          </p>
          <p data-testid="medical-disclaimer" className="text-[11px] text-gray-600 mb-5 leading-relaxed">
            {lang === 'fr' ? COACHING_DISCLAIMER_FR : COACHING_DISCLAIMER}
          </p>

          {/* Macros Grid */}
          <div className="grid grid-cols-3 gap-3">
            <div className="bg-blue-50 p-4 rounded-2xl border border-blue-100/50">
              <div className="flex items-center space-x-1 text-blue-700 mb-2">
                <Flame size={16} />
                <span className="text-xs font-bold uppercase">{t('protein')}</span>
              </div>
              <p className="text-xl font-bold text-gray-900">~{totals.protein}g</p>
            </div>
            <div className="bg-orange-50 p-4 rounded-2xl border border-orange-100/50">
              <div className="flex items-center space-x-1 text-orange-700 mb-2">
                <Wheat size={16} />
                <span className="text-xs font-bold uppercase">{t('carbs')}</span>
              </div>
              <p className="text-xl font-bold text-gray-900">~{totals.carbs}g</p>
            </div>
            <div className="bg-rose-50 p-4 rounded-2xl border border-rose-100/50">
              <div className="flex items-center space-x-1 text-rose-700 mb-2">
                <Droplet size={16} />
                <span className="text-xs font-bold uppercase">{t('fat')}</span>
              </div>
              <p className="text-xl font-bold text-gray-900">~{totals.fat}g</p>
            </div>
          </div>
        </div>

        <div className="p-6 space-y-6">
          {/* Confirmed Items Breakdown */}
          <div>
            <h2 className="text-sm font-bold text-gray-700 uppercase tracking-wider mb-2.5">
              {t('summary_confirmed_items')}
            </h2>
            <div className="space-y-2">
              {confirmedItems.map((item, idx) => {
                const scaled = getScanItemNutrition(item);
                if (!scaled.valid) return null;
                const unitLabel = item.estimatedPortion.confirmedUnitLabel;
                return (
                  <div
                    key={item.detectionId || idx}
                    className="bg-white p-3.5 rounded-2xl border border-gray-100 shadow-xs flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <p className="font-semibold text-gray-900 text-sm truncate">
                          {item.foodKnowledge?.name}
                        </p>
                        {item.isUncataloguedEstimate && (
                          <span className="text-[10px] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 shrink-0">
                            {t('scan_estimated_badge')}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-gray-500">
                        {unitLabel
                          ? unitLabel
                          : `${scaled.confirmedGrams}g (${scaled.basisGrams}g = 1×)`}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="font-bold text-gray-900 text-sm">~{scaled.calories} kcal</p>
                      <p className="text-[11px] text-gray-500">
                        P ~{scaled.protein}g · C ~{scaled.carbs}g · F ~{scaled.fat}g
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Warnings */}
          {warnings.length > 0 && (
            <div>
              <h2 className="text-lg font-bold text-gray-900 mb-3 flex items-center">
                <AlertTriangle size={20} className="text-red-500 mr-2" />
                {t('summary_health_warnings')}
              </h2>
              <div className="bg-red-50 rounded-2xl p-4 border border-red-100">
                <ul className="space-y-2">
                  {warnings.map((w, idx) => (
                    <li key={idx} className="flex items-start text-sm text-red-800">
                      <span className="mr-2 mt-0.5">•</span>
                      <span>{w}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Floating Save Button */}
      <div className="absolute bottom-6 left-6 right-6 z-20">
        <motion.button
          type="button"
          whileTap={{ scale: 0.98 }}
          disabled={saving}
          onClick={async () => {
            if (saving) return;
            setSaving(true);
            try {
              await onSave();
            } finally {
              setSaving(false);
            }
          }}
          className="w-full py-4 rounded-2xl bg-gray-900 hover:bg-gray-800 disabled:opacity-60 text-white font-bold text-lg flex justify-center items-center shadow-xl shadow-gray-900/20"
        >
          {saving ? (
            <Loader2 size={22} className="mr-2 animate-spin text-emerald-400" />
          ) : (
            <CheckCircle2 size={24} className="mr-2 text-emerald-400" />
          )}
          {saving ? (lang === 'fr' ? 'Enregistrement...' : 'Saving...') : t('log_meal')}
        </motion.button>
      </div>
    </div>
  );
}
