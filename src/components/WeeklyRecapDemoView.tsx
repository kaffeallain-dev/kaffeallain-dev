import React, { useState } from 'react';
import { Calendar, Utensils, ArrowLeft, Info } from 'lucide-react';
import { useI18n } from '../lib/i18n';
import { usePrefersReducedMotion } from '../lib/usePrefersReducedMotion';
import {
  FICTIONAL_RECAP_SCENARIOS,
  FictionalRecapScenarioId
} from '../features/recapDemo/fictionalRecapDemoFixtures';

export interface WeeklyRecapDemoViewProps {
  onExit?: () => void;
  initialScenario?: FictionalRecapScenarioId;
}

export function WeeklyRecapDemoView({
  onExit,
  initialScenario = 'comparable'
}: WeeklyRecapDemoViewProps) {
  const { t, lang, setLanguage } = useI18n();
  const prefersReducedMotion = usePrefersReducedMotion();
  const [scenarioId, setScenarioId] = useState<FictionalRecapScenarioId>(initialScenario);

  const scenario = FICTIONAL_RECAP_SCENARIOS[scenarioId];
  const isFr = lang === 'fr';

  return (
    <div
      data-testid="weekly-recap-demo-view"
      data-fictional-demo="true"
      data-reduced-motion={prefersReducedMotion ? 'true' : 'false'}
      className="min-h-screen w-full bg-[#F7F9F5] text-slate-900 flex justify-center sm:py-6 sm:px-4"
    >
      <div className="w-full max-w-md bg-[#F7F9F5] sm:bg-white sm:rounded-[2rem] sm:border sm:border-slate-200 sm:shadow-sm flex flex-col min-h-screen sm:min-h-0">
        {/* Top Bar: Exit + Title + EN/FR Switch */}
        <header className="px-4 py-3 bg-white border-b border-slate-200/80 flex items-center justify-between gap-2 shrink-0">
          {onExit ? (
            <button
              type="button"
              data-testid="recap-demo-exit-btn"
              onClick={onExit}
              className="min-h-[44px] px-2.5 -ml-1 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-100 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
            >
              <ArrowLeft className="w-4 h-4 shrink-0" />
              <span>{t('recap_demo_exit')}</span>
            </button>
          ) : (
            <span className="text-xs font-semibold text-slate-500 whitespace-nowrap shrink-0">
              MboaFit
            </span>
          )}

          <h1 className="text-sm font-bold text-[#064E3B] truncate">
            {t('recap_demo_title')}
          </h1>

          <div
            role="group"
            aria-label={t('recap_demo_lang_switch')}
            className="inline-flex items-center p-0.5 bg-slate-100 rounded-lg shrink-0"
          >
            <button
              type="button"
              data-testid="recap-demo-lang-en"
              aria-pressed={lang === 'en'}
              onClick={() => setLanguage('en')}
              className={`min-h-[36px] px-2.5 rounded-md text-xs font-bold transition-colors ${
                lang === 'en' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600'
              }`}
            >
              EN
            </button>
            <button
              type="button"
              data-testid="recap-demo-lang-fr"
              aria-pressed={lang === 'fr'}
              onClick={() => setLanguage('fr')}
              className={`min-h-[36px] px-2.5 rounded-md text-xs font-bold transition-colors ${
                lang === 'fr' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600'
              }`}
            >
              FR
            </button>
          </div>
        </header>

        <main className="flex-1 px-4 py-5 space-y-4 pb-12">
          {/* Explicit Fictional Data Notice */}
          <section
            data-testid="recap-demo-fictional-banner"
            role="note"
            className="bg-amber-50 border border-amber-200 rounded-2xl p-3.5 flex items-start gap-2.5"
          >
            <Info className="w-4 h-4 text-amber-800 shrink-0 mt-0.5" />
            <div className="space-y-0.5 text-xs">
              <p className="font-bold text-amber-950">{t('recap_demo_fictional_title')}</p>
              <p className="text-amber-900/90 leading-snug">{t('recap_demo_fictional_desc')}</p>
            </div>
          </section>

          {/* Fixture Scenario Switcher: Comparable vs Sparse */}
          <div
            role="tablist"
            aria-label={t('recap_demo_scenario_label')}
            className="grid grid-cols-2 gap-1 p-1 bg-white border border-slate-200 rounded-xl"
          >
            {(['comparable', 'sparse'] as const).map(id => {
              const item = FICTIONAL_RECAP_SCENARIOS[id];
              const active = scenarioId === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  data-testid={`recap-demo-scenario-${id}`}
                  onClick={() => setScenarioId(id)}
                  className={`min-h-[44px] px-3 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[#064E3B] text-white'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                  }`}
                >
                  {isFr ? item.tabLabelFr : item.tabLabelEn}
                </button>
              );
            })}
          </div>

          {/* 1. Plain Activity Summary */}
          <section
            data-testid="recap-demo-activity"
            className="bg-[#064E3B] text-white rounded-2xl p-5 space-y-2.5"
          >
            <div className="flex items-center justify-between gap-2 text-xs text-emerald-200 font-medium tabular-nums">
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 shrink-0" />
                <span>{isFr ? scenario.periodLabelFr : scenario.periodLabelEn}</span>
              </span>
              <span>
                {scenario.loggedDaysCount}/7 {isFr ? 'j' : 'd'}
              </span>
            </div>

            <h2
              data-testid="recap-demo-activity-headline"
              className="text-xl font-bold tracking-tight text-white leading-snug"
            >
              {isFr ? scenario.activityHeadlineFr : scenario.activityHeadlineEn}
            </h2>

            <p className="text-xs text-emerald-100/90 leading-relaxed tabular-nums">
              {isFr ? scenario.activityDetailFr : scenario.activityDetailEn}
            </p>
          </section>

          {/* 2. Historical Comparison (STRICTLY ONE in comparable example; omitted in sparse example) */}
          {scenario.isComparable && scenario.historicalComparison ? (
            <section
              data-testid="recap-demo-comparison"
              className="bg-white border border-slate-200/90 rounded-2xl p-4 space-y-1.5"
            >
              <h3 className="text-xs font-bold text-slate-900">
                {isFr
                  ? scenario.historicalComparison.labelFr
                  : scenario.historicalComparison.labelEn}
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed tabular-nums">
                {isFr
                  ? scenario.historicalComparison.detailFr
                  : scenario.historicalComparison.detailEn}
              </p>
            </section>
          ) : (
            <section
              data-testid="recap-demo-comparison-omitted"
              className="bg-white border border-slate-200/90 rounded-2xl p-4 space-y-1.5"
            >
              <h3 className="text-xs font-bold text-slate-900">
                {t('recap_demo_comparison_title')}
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                {isFr ? scenario.comparisonOmittedReasonFr : scenario.comparisonOmittedReasonEn}
              </p>
            </section>
          )}

          {/* 3. One Cameroonian Meal Idea */}
          <section
            data-testid="recap-demo-meal-idea"
            className="bg-white border border-slate-200/90 rounded-2xl p-4 space-y-2"
          >
            <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-900">
              <Utensils className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
              <span>{t('recap_demo_meal_idea_title')}</span>
            </div>

            <div className="space-y-0.5">
              <p
                data-testid="recap-demo-meal-name"
                className="text-sm font-bold text-slate-900"
              >
                {isFr ? scenario.mealIdea.nameFr : scenario.mealIdea.nameEn}
              </p>
              <p className="text-xs text-slate-500 tabular-nums">
                {isFr ? scenario.mealIdea.servingBasisFr : scenario.mealIdea.servingBasisEn} · ~
                {scenario.mealIdea.estimatedCalories} kcal ({t('recap_demo_estimate_word')})
              </p>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed">
              {isFr ? scenario.mealIdea.noteFr : scenario.mealIdea.noteEn}
            </p>
          </section>
        </main>
      </div>
    </div>
  );
}

export default WeeklyRecapDemoView;
