import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { subDays } from 'date-fns';
import {
  validateGoalProfile,
  calculateDailyTarget,
  calculateDailyTargetDetailed,
  evaluateDailyTargetNotice,
  isProfileSufficientForTarget
} from '../src/lib/personalization';
import { FoodRecognitionPipeline } from '../src/features/vision/domain/pipeline/FoodRecognitionPipeline';
import {
  findCompositeComponentConflict,
  isStrongUnambiguousCanonicalMatch,
  mapCatalogFoodToKnowledge
} from '../src/features/vision/domain/pipeline/scanPortionHelpers';
import { commonFoods } from '../src/data/foodDatabase';
import { ConsumptionRecord } from '../src/types';
import type { ProcessedImageResult } from '../src/features/vision/presentation/acquisition/CameraEngine';
import type { FoodRecognitionConfig } from '../src/features/vision/domain/pipeline/FoodRecognitionPipelineTypes';

const originalFetch = globalThis.fetch;

function setupDOM(options?: { lang?: 'en' | 'fr'; reducedMotion?: boolean; width?: number }) {
  const dom = new JSDOM('<!DOCTYPE html><html><body><div id="root"></div></body></html>', {
    url: 'http://localhost:3000/'
  });

  if (options?.lang) {
    dom.window.localStorage.setItem('mboafit_lang', options.lang);
  }
  if (options?.width) {
    Object.defineProperty(dom.window, 'innerWidth', { value: options.width, configurable: true });
  }

  const reducedMotion = Boolean(options?.reducedMotion);
  (dom.window as any).matchMedia = (query: string) => ({
    matches: query.includes('prefers-reduced-motion') ? reducedMotion : false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false
  });

  (dom.window as any).ResizeObserver = class ResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  };

  const origWindow = globalThis.window;
  const origDocument = globalThis.document;
  const origNavigatorDesc = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  const origLocalStorage = globalThis.localStorage;
  const origHTMLElement = globalThis.HTMLElement;
  const origHTMLButtonElement = globalThis.HTMLButtonElement;
  const origHTMLInputElement = globalThis.HTMLInputElement;
  const origSVGElement = (globalThis as any).SVGElement;
  const origEvent = globalThis.Event;
  const origCustomEvent = globalThis.CustomEvent;
  const origResizeObserver = (globalThis as any).ResizeObserver;

  globalThis.window = dom.window as any;
  globalThis.document = dom.window.document as any;
  Object.defineProperty(globalThis, 'navigator', {
    value: dom.window.navigator,
    configurable: true,
    writable: true
  });
  globalThis.localStorage = dom.window.localStorage as any;
  globalThis.HTMLElement = dom.window.HTMLElement as any;
  globalThis.HTMLButtonElement = dom.window.HTMLButtonElement as any;
  globalThis.HTMLInputElement = dom.window.HTMLInputElement as any;
  (globalThis as any).SVGElement = (dom.window as any).SVGElement;
  globalThis.Event = dom.window.Event as any;
  globalThis.CustomEvent = dom.window.CustomEvent as any;
  (globalThis as any).ResizeObserver = (dom.window as any).ResizeObserver;
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

  return {
    dom,
    cleanup: () => {
      globalThis.window = origWindow;
      globalThis.document = origDocument;
      if (origNavigatorDesc) {
        Object.defineProperty(globalThis, 'navigator', origNavigatorDesc);
      } else {
        delete (globalThis as any).navigator;
      }
      globalThis.localStorage = origLocalStorage;
      globalThis.HTMLElement = origHTMLElement;
      globalThis.HTMLButtonElement = origHTMLButtonElement;
      globalThis.HTMLInputElement = origHTMLInputElement;
      (globalThis as any).SVGElement = origSVGElement;
      globalThis.Event = origEvent;
      globalThis.CustomEvent = origCustomEvent;
      (globalThis as any).ResizeObserver = origResizeObserver;
      delete (globalThis as any).IS_REACT_ACT_ENVIRONMENT;
    }
  };
}

function buildScanConfig(): FoodRecognitionConfig {
  return {
    userProfile: {
      primaryGoal: 'healthyEating',
      conditions: [],
      dailyTargets: { calories: 2000, protein: 100, carbs: 250, fat: 67 },
      currentIntake: { calories: 0, protein: 0, carbs: 0, fat: 0 }
    },
    foodIndex: commonFoods.map(f => ({
      id: f.id,
      name: f.name,
      aliases: f.aliases || [],
      searchKeywords: [...(f.aliases || []), f.name.toLowerCase()],
      category: f.category
    })),
    fetchFoodKnowledgeById: async (id: string) => {
      const item = commonFoods.find(f => f.id === id);
      return item ? mapCatalogFoodToKnowledge(item) : null;
    }
  };
}

const sampleImage: ProcessedImageResult = {
  image: 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAA==',
  width: 1200,
  height: 900,
  orientation: 0,
  quality: 1.0,
  blurScore: 500,
  brightnessScore: 120
};

test('1. Simplified Mobile Insights (EN & FR, small screen): plain headline, collapsed-by-default details/macros, logged estimates, and omitted target comparisons on partial days or general reference', async () => {
  const now = new Date(2026, 10, 25, 14, 0, 0).getTime(); // Wed Nov 25, 2026
  const riceStew = commonFoods.find(f => f.name === 'Rice and Stew')!;
  const ndole = commonFoods.find(f => f.name.toLowerCase().includes('ndole'))!;
  const pouletDg = commonFoods.find(f => f.name.includes('Poulet DG'))!;

  // 4 meals over 3 days
  const logs4Meals3Days: ConsumptionRecord[] = [
    {
      id: 'm1',
      name: riceStew.name,
      calories: 550,
      protein: 14,
      carbs: 85,
      fat: 14,
      servings: 1,
      mealCategory: 'Lunch',
      timestamp: now - 1000 * 60 * 60,
      foodId: riceStew.id
    },
    {
      id: 'm2',
      name: ndole.name,
      calories: 650,
      protein: 32,
      carbs: 45,
      fat: 34,
      servings: 1,
      mealCategory: 'Dinner',
      timestamp: now - 1000 * 60 * 30,
      foodId: ndole.id
    },
    {
      id: 'm3',
      name: pouletDg.name,
      calories: 640,
      protein: 34,
      carbs: 55,
      fat: 28,
      servings: 1,
      mealCategory: 'Dinner',
      timestamp: subDays(new Date(now), 1).getTime(),
      foodId: pouletDg.id
    },
    {
      id: 'm4',
      name: riceStew.name,
      calories: 560,
      protein: 14,
      carbs: 85,
      fat: 14,
      servings: 1,
      mealCategory: 'Lunch',
      timestamp: subDays(new Date(now), 2).getTime(),
      foodId: riceStew.id
    }
  ];

  // English + small screen (375px) + general reference (no complete profile)
  const { dom, cleanup } = setupDOM({ lang: 'en', reducedMotion: true, width: 375 });
  try {
    const React = await import('react');
    const ReactDOMClient = await import('react-dom/client');
    const { act } = React;
    const { default: AnalyticsView } = await import('../src/views/AnalyticsView');
    const { DataContext } = await import('../src/context/DataContext');

    const container = dom.window.document.getElementById('root')!;
    const root = ReactDOMClient.createRoot(container);

    const refContext: any = {
      settings: {
        id: 'guest',
        dailyGoal: 2000,
        onboardingCompleted: true,
        profile: {} // General reference — not personalized
      },
      allConsumptions: logs4Meals3Days,
      selectedDateConsumptions: logs4Meals3Days.slice(0, 2),
      customFoods: [],
      isLoading: false
    };

    await act(async () => {
      root.render(
        React.createElement(
          DataContext.Provider,
          { value: refContext },
          React.createElement(AnalyticsView, { onLogFood: () => {}, now })
        )
      );
    });

    // 1. Plain headline: "You logged 4 meals over 3 days"
    const headline = container.querySelector('[data-testid="weekly-insight-headline"]')?.textContent || '';
    assert.equal(headline.trim(), 'You logged 4 meals over 3 days');

    // 2. Details & macros collapsed by default
    assert.equal(
      container.querySelector('[data-testid="insights-details-panel"]'),
      null,
      'Details and macros must be collapsed by default'
    );

    // 3. Calories labeled as logged estimate; target comparison omitted for general reference
    const estLine = container.querySelector('[data-testid="insights-logged-estimate-line"]')?.textContent || '';
    assert.ok(estLine.includes('Logged estimate'), 'Calories must be labeled as logged estimate');
    assert.equal(
      container.querySelector('[data-testid="insights-target-comparison-inline"]'),
      null,
      'Target comparison must be omitted for general reference values'
    );
    assert.equal(
      container.querySelector('[data-testid="above-target-notice"]'),
      null,
      'Above-target notice must NOT appear for general reference profile'
    );

    // 4. Bottom nav clearance present for small screen
    const viewEl = container.querySelector('[data-testid="insights-view"]')!;
    assert.ok(viewEl.className.includes('pb-44'), 'Must reserve bottom clearance for nav/camera button');
    assert.ok(container.querySelector('[data-testid="insights-bottom-clearance"]'), 'Bottom clearance spacer must exist');

    // 5. Expand details & macros toggle
    const toggleBtn = container.querySelector('[data-testid="insights-details-toggle"]') as HTMLButtonElement;
    assert.equal(toggleBtn.getAttribute('aria-expanded'), 'false');
    await act(async () => {
      toggleBtn.click();
    });
    assert.equal(toggleBtn.getAttribute('aria-expanded'), 'true');
    assert.ok(container.querySelector('[data-testid="insights-details-panel"]'), 'Details panel must open on tap');
    assert.equal(
      container.querySelector('[data-testid="insights-target-progress"]'),
      null,
      'Target progress bar must remain omitted for general reference'
    );

    // 6. Sparse log (partial day: 1 meal today) with a VALID personalized profile -> target comparison omitted on partial day
    const personalizedProfile = {
      age: 29,
      sex: 'Female' as const,
      heightCm: 165,
      weightKg: 64,
      activityLevel: 'Moderately Active' as const,
      primaryGoal: 'Maintain Weight' as const
    };
    const personalizedTarget = calculateDailyTarget(personalizedProfile);

    await act(async () => {
      root.render(
        React.createElement(
          DataContext.Provider,
          {
            value: {
              ...refContext,
              settings: {
                id: 'user-p',
                dailyGoal: personalizedTarget,
                onboardingCompleted: true,
                profile: personalizedProfile
              },
              allConsumptions: [logs4Meals3Days[0]], // 1 sparse meal today
              selectedDateConsumptions: [logs4Meals3Days[0]]
            }
          },
          React.createElement(AnalyticsView, { onLogFood: () => {}, now })
        )
      );
    });

    assert.equal(
      container.querySelector('[data-testid="insights-target-comparison-inline"]'),
      null,
      'Target comparison must be omitted for sparse/partial logs'
    );
    assert.equal(
      container.querySelector('[data-testid="above-target-notice"]'),
      null,
      'Partial day below target must never emit any lower-intake alert'
    );

    // 7. Valid personalized target exceeded on Today -> Insights must NOT render any daily calorie target comparisons or over/under notices
    const highIntakeToday: ConsumptionRecord[] = [
      { ...logs4Meals3Days[0], id: 'hi-1', calories: 1300 },
      { ...logs4Meals3Days[1], id: 'hi-2', calories: 1300 }
    ];
    await act(async () => {
      root.render(
        React.createElement(
          DataContext.Provider,
          {
            value: {
              ...refContext,
              settings: {
                id: 'user-p',
                dailyGoal: personalizedTarget,
                onboardingCompleted: true,
                profile: personalizedProfile
              },
              allConsumptions: highIntakeToday,
              selectedDateConsumptions: highIntakeToday
            }
          },
          React.createElement(AnalyticsView, { onLogFood: () => {}, now })
        )
      );
    });
    const todayBtn = container.querySelector('[data-testid="window-btn-today"]') as HTMLButtonElement;
    await act(async () => {
      todayBtn.click();
    });
    assert.equal(
      container.querySelector('[data-testid="above-target-notice"]'),
      null,
      'Insights must not show above-target notices'
    );
    assert.equal(
      container.querySelector('[data-testid="insights-target-comparison-inline"]'),
      null,
      'Insights must not show inline daily calorie target comparisons'
    );
    assert.equal(
      container.querySelector('[data-testid="insights-target-progress"]'),
      null,
      'Insights must not show target progress bars'
    );
    assert.ok(
      !(container.textContent || '').includes(String(personalizedTarget)),
      'Insights must not display numeric daily calorie targets'
    );

    await act(async () => {
      root.unmount();
    });
  } finally {
    cleanup();
  }

  // French localization check for simplified mobile Insights
  const frEnv = setupDOM({ lang: 'fr', reducedMotion: true, width: 375 });
  try {
    const React = await import('react');
    const ReactDOMClient = await import('react-dom/client');
    const { act } = React;
    const { default: AnalyticsView } = await import('../src/views/AnalyticsView');
    const { DataContext } = await import('../src/context/DataContext');

    const container = frEnv.dom.window.document.getElementById('root')!;
    const root = ReactDOMClient.createRoot(container);

    await act(async () => {
      root.render(
        React.createElement(
          DataContext.Provider,
          {
            value: {
              settings: { id: 'fr-user', dailyGoal: 2000, onboardingCompleted: true, profile: {} },
              allConsumptions: logs4Meals3Days,
              selectedDateConsumptions: logs4Meals3Days.slice(0, 2),
              customFoods: [],
              isLoading: false
            } as any
          },
          React.createElement(AnalyticsView, { onLogFood: () => {}, now })
        )
      );
    });

    const frHeadline = container.querySelector('[data-testid="weekly-insight-headline"]')?.textContent || '';
    assert.equal(frHeadline.trim(), 'Vous avez enregistré 4 repas sur 3 jours');
    const frEst = container.querySelector('[data-testid="insights-logged-estimate-line"]')?.textContent || '';
    assert.ok(frEst.includes('Estimation enregistrée'));
    const frToggle = container.querySelector('[data-testid="insights-details-toggle"]')?.textContent || '';
    assert.ok(frToggle.includes('Afficher les détails et macros'));

    await act(async () => {
      root.unmount();
    });
  } finally {
    frEnv.cleanup();
  }
});

test('2. Premium features and AI insights/coaching are removed from AnalyticsView and VisionMealIntegrationPipeline', async () => {
  const now = new Date(2026, 10, 25, 12, 0, 0);
  const ndole = commonFoods.find(f => f.name.toLowerCase().includes('ndole'))!;

  const sampleLogs: ConsumptionRecord[] = [
    {
      id: 'l-1',
      name: ndole.name,
      calories: 650,
      protein: 32,
      carbs: 48,
      fat: 34,
      servings: 1,
      mealCategory: 'Lunch',
      timestamp: now.getTime() - 1000 * 60 * 30,
      foodId: ndole.id
    },
    {
      id: 'l-2',
      name: ndole.name,
      calories: 650,
      protein: 32,
      carbs: 48,
      fat: 34,
      servings: 1,
      mealCategory: 'Dinner',
      timestamp: subDays(now, 1).getTime(),
      foodId: ndole.id
    },
    {
      id: 'l-3',
      name: ndole.name,
      calories: 650,
      protein: 32,
      carbs: 48,
      fat: 34,
      servings: 1,
      mealCategory: 'Lunch',
      timestamp: subDays(now, 2).getTime(),
      foodId: ndole.id
    }
  ];

  // Verify VisionMealIntegrationPipeline no longer produces AI coaching tips
  const { VisionMealIntegrationPipeline } = await import(
    '../src/features/recommendation/domain/integration/VisionMealIntegrationPipeline'
  );
  const mealAnalysis = VisionMealIntegrationPipeline.analyzeMeal(
    [
      {
        foodKnowledge: mapCatalogFoodToKnowledge(ndole),
        estimatedWeightGrams: 300,
        referenceServingGrams: 300
      }
    ],
    {
      primaryGoal: 'healthyEating',
      conditions: [],
      dailyTargets: { calories: 2000, protein: 100, carbs: 250, fat: 67 },
      currentIntake: { calories: 0, protein: 0, carbs: 0, fat: 0 }
    }
  );
  assert.deepEqual(mealAnalysis.coachingTips, [], 'AI coaching tips must be empty');

  // Verify AnalyticsView renders factual tracking summary without premium Weekly Recap or AI suggestion cards
  const { dom, cleanup } = setupDOM({ lang: 'en', reducedMotion: true });
  try {
    const React = await import('react');
    const ReactDOMClient = await import('react-dom/client');
    const { act } = React;
    const { default: AnalyticsView } = await import('../src/views/AnalyticsView');
    const { DataContext } = await import('../src/context/DataContext');

    const container = dom.window.document.getElementById('root')!;
    const root = ReactDOMClient.createRoot(container);

    await act(async () => {
      root.render(
        React.createElement(
          DataContext.Provider,
          {
            value: {
              settings: { id: 'user-no-premium', dailyGoal: 2000, onboardingCompleted: true, profile: {} },
              allConsumptions: sampleLogs,
              selectedDateConsumptions: [sampleLogs[0]],
              customFoods: [],
              isLoading: false
            } as any
          },
          React.createElement(AnalyticsView, { onLogFood: () => {}, now })
        )
      );
    });

    assert.equal(
      container.querySelector('[data-testid="weekly-recap-card"]'),
      null,
      'Premium Weekly Recap card must be removed'
    );
    assert.equal(
      container.querySelector('[data-testid="insights-suggestion-card"]'),
      null,
      'AI suggestion card must be removed'
    );
    assert.ok(
      container.querySelector('[data-testid="weekly-insight-headline"]')?.textContent?.includes('You logged 3 meals over 3 days'),
      'Factual logged meals summary must remain visible'
    );

    await act(async () => {
      root.unmount();
    });
  } finally {
    cleanup();
  }
});

test('3. Scan review: strong clear "Rice and Stew" preselected with immediate editable serving selector (never photo-inferred grams), ambiguous mixed dish gets compact chooser, and composite + component cannot be counted together', async () => {
  // Part A: Clear unambiguous "rice and stew"
  globalThis.fetch = (async () =>
    new Response(
      JSON.stringify({
        foods: [
          {
            detectedName: 'rice and stew',
            confidence: 0.94,
            estimatedAreaPercentage: 0.62,
            category: 'mixed_meal'
          }
        ]
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    )) as any;

  const clearResult = await FoodRecognitionPipeline.process(sampleImage, buildScanConfig());
  globalThis.fetch = originalFetch;

  assert.equal(clearResult.items.length, 1);
  assert.equal(clearResult.items[0].estimatedPortion.estimatedWeight, null, 'Pipeline must never infer grams from a clear photo');
  const strongCheck = isStrongUnambiguousCanonicalMatch(clearResult.items[0], clearResult.items, commonFoods);
  assert.equal(strongCheck.isStrong, true);
  assert.equal(strongCheck.catalogFood?.name, 'Rice and Stew');

  // Verify composite-component conflict helper directly
  const conflictDirect = findCompositeComponentConflict('cp2', ['st15'], commonFoods); // Rice and Stew vs Rice (White, Boiled)
  assert.ok(conflictDirect, 'Rice and Stew + Rice (White, Boiled) must be detected as a composite/component conflict');
  assert.equal(conflictDirect.compositeId, 'cp2');
  assert.equal(conflictDirect.componentId, 'st15');

  const { dom, cleanup } = setupDOM({ lang: 'en' });
  try {
    const React = await import('react');
    const ReactDOMClient = await import('react-dom/client');
    const { act } = React;
    const { ResultsScreen } = await import('../src/components/ResultsScreen');

    const container = dom.window.document.getElementById('root')!;
    const root = ReactDOMClient.createRoot(container);
    let confirmedRes: any = null;

    await act(async () => {
      root.render(
        React.createElement(ResultsScreen, {
          result: clearResult,
          onConfirm: res => {
            confirmedRes = res;
          },
          onRetake: () => {},
          onManualAdd: () => {}
        })
      );
    });

    // Clear "Rice and Stew" is preselected immediately AND portion selector is visible immediately
    assert.ok(
      container.querySelector('[data-testid="scan-matched-label-0"]')?.textContent?.includes('Preselected match: Rice and Stew'),
      'Clear canonical Rice and Stew must be preselected immediately'
    );
    const gramsInput = container.querySelector('input[id="scan-grams-0"]') as HTMLInputElement;
    assert.ok(gramsInput, 'Portion selector with editable grams input must appear immediately');
    assert.ok(Number(gramsInput.value) > 0, 'Editable catalogue serving estimate must be prefilled where documented');
    assert.ok(container.textContent?.includes('Not measured from photo'), 'Must never claim grams were inferred from the photo');

    // Explicit review & save still required before View Analysis is enabled
    const getButtons = () => Array.from(container.querySelectorAll('button')) as HTMLButtonElement[];
    const viewBtnBefore = getButtons().find(b => b.textContent?.includes('View Analysis'))!;
    assert.equal(viewBtnBefore.disabled, true, 'View Analysis must remain disabled until user explicitly confirms portion');

    const confirmPortionBtn = getButtons().find(b => b.textContent?.includes('Confirm portion'))!;
    await act(async () => {
      confirmPortionBtn.click();
    });
    const viewBtnAfter = getButtons().find(b => b.textContent?.includes('View Analysis'))!;
    assert.equal(viewBtnAfter.disabled, false);
    await act(async () => {
      viewBtnAfter.click();
    });
    assert.ok(confirmedRes, 'Explicit review & save must invoke onConfirm');

    // Part B: Ambiguous mixed dish gets compact chooser (not preselected) + composite & component blocked in split picker
    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({
          foods: [
            {
              detectedName: 'Rice And Beans With Sausage',
              confidence: 0.92,
              estimatedAreaPercentage: 0.7,
              category: 'mixed_meal'
            }
          ]
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )) as any;

    const ambiguousResult = await FoodRecognitionPipeline.process(sampleImage, buildScanConfig());
    globalThis.fetch = originalFetch;

    await act(async () => {
      root.render(
        React.createElement(ResultsScreen, {
          key: 'ambiguous',
          result: ambiguousResult,
          onConfirm: () => {},
          onRetake: () => {},
          onManualAdd: () => {}
        })
      );
    });

    assert.ok(
      container.querySelector('[data-testid="scan-compact-chooser-0"]'),
      'Ambiguous mixed dish must show compact chooser instead of preselecting'
    );
    assert.equal(container.querySelector('input[id="scan-grams-0"]'), null, 'Portion selector must not open before user chooses match');

    // Open Split components and try to select BOTH "Rice and Beans" (composite) AND "Rice (White, Boiled)" (component)
    const splitBtn = getButtons().find(b => b.textContent?.includes('Add separate components'))!;
    await act(async () => {
      splitBtn.click();
    });
    const riceAndBeansBtn = getButtons().find(b => b.textContent?.includes('Rice and Beans'))!;
    const whiteRiceBtn = getButtons().find(b => b.textContent?.includes('Rice (White, Boiled)'))!;
    assert.ok(riceAndBeansBtn && whiteRiceBtn);

    await act(async () => {
      riceAndBeansBtn.click();
    });
    await act(async () => {
      whiteRiceBtn.click();
    });

    const conflictAlert = container.querySelector('[data-testid="scan-composite-conflict-0"]');
    assert.ok(conflictAlert, 'Selecting both Rice and Beans and Rice (White, Boiled) must show a conflict error');
    assert.ok(conflictAlert.textContent?.includes('Cannot count'));
    const replaceBtn = getButtons().find(b => b.textContent?.includes('Replace with'))!;
    assert.ok(replaceBtn.textContent?.includes('Replace with 1 component'), 'Conflicting component must not be added to split selection');

    // Part C: Two separate items on the same plate ("white rice" + "stewed beans") -> composite & component cannot be counted together
    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({
          foods: [
            { detectedName: 'white rice', confidence: 0.91, estimatedAreaPercentage: 0.35, category: 'starch' },
            { detectedName: 'stewed beans', confidence: 0.88, estimatedAreaPercentage: 0.25, category: 'legume' }
          ]
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )) as any;

    const multiResult = await FoodRecognitionPipeline.process(sampleImage, buildScanConfig());
    globalThis.fetch = originalFetch;

    await act(async () => {
      root.render(
        React.createElement(ResultsScreen, {
          key: 'multi-plate',
          result: multiResult,
          onConfirm: () => {},
          onRetake: () => {},
          onManualAdd: () => {}
        })
      );
    });

    // Neither overlapping item should auto-preselect silently
    assert.ok(container.querySelector('[data-testid="scan-compact-chooser-0"]'));
    assert.ok(container.querySelector('[data-testid="scan-compact-chooser-1"]'));

    // Confirm item 0 as Rice (White, Boiled), then try to confirm item 1 as Rice and Beans -> blocked + offers "Use Rice and Beans only"
    const confirmRiceBtn = getButtons().find(b => b.textContent?.includes('Confirm Rice (White, Boiled)'))!;
    await act(async () => {
      confirmRiceBtn.click();
    });
    const riceAndBeansOnItem1 = getButtons().find(b => b.textContent?.trim() === 'Rice and Beans')!;
    await act(async () => {
      riceAndBeansOnItem1.click();
    });
    assert.ok(
      container.querySelector('[data-testid="scan-composite-conflict-1"]'),
      'Cannot count Rice (White, Boiled) and Rice and Beans together across items'
    );
    const useCompositeOnlyBtn = container.querySelector('[data-testid="scan-use-composite-only-1"]') as HTMLButtonElement;
    assert.ok(useCompositeOnlyBtn, 'Must offer 1-tap switch to composite dish only');
    await act(async () => {
      useCompositeOnlyBtn.click();
    });
    assert.equal(container.querySelector('[data-testid="scan-composite-conflict-1"]'), null);
    assert.ok(container.textContent?.includes('Confirmed: Rice and Beans'));
    assert.ok(!container.textContent?.includes('Confirmed: Rice (White, Boiled)'));

    await act(async () => {
      root.unmount();
    });
  } finally {
    globalThis.fetch = originalFetch;
    cleanup();
  }
});

test('4. Adult calorie goal calculator audit: direction, personalized vs default reference, no silent defaults, minor & pregnancy/breastfeeding exclusions, goal consistency, and neutral above-target notice', () => {
  const baseAdult = {
    age: 30,
    sex: 'Male' as const,
    heightCm: 178,
    weightKg: 80,
    activityLevel: 'Moderately Active' as const
  };

  // 1. Direction check: Lose Weight < Maintain Weight < Build Muscle <= Gain Weight
  const lose = calculateDailyTargetDetailed({ ...baseAdult, primaryGoal: 'Lose Weight', targetWeightKg: 74 });
  const maintain = calculateDailyTargetDetailed({ ...baseAdult, primaryGoal: 'Maintain Weight' });
  const muscle = calculateDailyTargetDetailed({ ...baseAdult, primaryGoal: 'Build Muscle' });
  const gain = calculateDailyTargetDetailed({ ...baseAdult, primaryGoal: 'Gain Weight', targetWeightKg: 85 });

  assert.equal(lose.valid, true);
  assert.equal(lose.targetSource, 'personalized');
  assert.equal(maintain.valid, true);
  assert.equal(muscle.valid, true);
  assert.equal(gain.valid, true);
  assert.ok(lose.targetCalories < maintain.targetCalories, 'Lose Weight must be a deficit below maintenance TDEE');
  assert.ok(maintain.targetCalories < muscle.targetCalories, 'Build Muscle must be above maintenance');
  assert.ok(muscle.targetCalories <= gain.targetCalories, 'Gain Weight must be >= Build Muscle surplus');

  // 2. Missing inputs never silently default (missing sex, missing activity, 'Other' sex)
  assert.equal(isProfileSufficientForTarget({ age: 30, heightCm: 170, weightKg: 70, activityLevel: 'Sedentary' }), false);
  assert.equal(isProfileSufficientForTarget({ age: 30, sex: 'Female', heightCm: 170, weightKg: 70 }), false);
  const otherSex = calculateDailyTargetDetailed({ ...baseAdult, sex: 'Other' });
  assert.equal(otherSex.valid, false, 'Sex="Other" must NOT silently run the Female Mifflin-St Jeor equation');
  assert.equal(otherSex.targetSource, 'general_reference');
  assert.equal(otherSex.targetCalories, 2000);
  assert.ok(otherSex.issues.some(i => i.code === 'UNSUPPORTED_SEX_FOR_EQUATION'));

  const unknownAct = validateGoalProfile({ ...baseAdult, activityLevel: 'UnknownLevel' });
  assert.equal(unknownAct.valid, false, 'Unknown activity level must NOT silently default to 1.2');
  assert.ok(unknownAct.issues.some(i => i.code === 'INVALID_ACTIVITY'));

  // 3. Exclude minors (< 18) and pregnancy/breastfeeding
  const minor = calculateDailyTargetDetailed({ ...baseAdult, age: 16, primaryGoal: 'Lose Weight' });
  assert.equal(minor.valid, false);
  assert.equal(minor.isExcluded, true);
  assert.equal(minor.excludedReason, 'minor');
  assert.equal(minor.targetSource, 'general_reference');

  const pregnant = calculateDailyTargetDetailed({
    ...baseAdult,
    sex: 'Female',
    healthConditions: ['Pregnancy / Breastfeeding'],
    primaryGoal: 'Lose Weight'
  });
  assert.equal(pregnant.valid, false);
  assert.equal(pregnant.isExcluded, true);
  assert.equal(pregnant.excludedReason, 'pregnancy_or_breastfeeding');

  const breastfeedingFr = validateGoalProfile({
    ...baseAdult,
    sex: 'Female',
    healthConditions: ['Allaitement']
  });
  assert.equal(breastfeedingFr.valid, false);
  assert.equal(breastfeedingFr.excludedReason, 'pregnancy_or_breastfeeding');

  // 4. Goal consistency & extreme targets/deadlines
  const loseConflict = validateGoalProfile({ ...baseAdult, primaryGoal: 'Lose Weight', targetWeightKg: 85 });
  assert.equal(loseConflict.valid, false);
  assert.ok(loseConflict.issues.some(i => i.code === 'GOAL_TARGET_WEIGHT_CONFLICT'));

  const gainConflict = validateGoalProfile({ ...baseAdult, primaryGoal: 'Gain Weight', targetWeightKg: 70 });
  assert.equal(gainConflict.valid, false);
  assert.ok(gainConflict.issues.some(i => i.code === 'GOAL_TARGET_WEIGHT_CONFLICT'));

  const extremeBmi = validateGoalProfile({ ...baseAdult, primaryGoal: 'Lose Weight', targetWeightKg: 45 });
  assert.equal(extremeBmi.valid, false);
  assert.ok(extremeBmi.issues.some(i => i.code === 'EXTREME_TARGET_WEIGHT'));

  const extremeDeadline = validateGoalProfile({
    ...baseAdult,
    primaryGoal: 'Lose Weight',
    targetWeightKg: 70,
    targetWeeks: 2 // 5 kg/week -> extreme
  });
  assert.equal(extremeDeadline.valid, false);
  assert.ok(extremeDeadline.issues.some(i => i.code === 'EXTREME_DEADLINE'));

  // 5. Neutral above-target notice ONLY for valid personalized target; no partial-log lower alerts; no auto target changes
  const aboveValidEn = evaluateDailyTargetNotice({
    loggedCalories: maintain.targetCalories + 150,
    loggedMealsCount: 3,
    profile: { ...baseAdult, primaryGoal: 'Maintain Weight' },
    dailyGoal: maintain.targetCalories,
    lang: 'en'
  });
  assert.equal(aboveValidEn.showNotice, true);
  assert.equal(aboveValidEn.message, 'Your logged estimate is above your daily target');

  const aboveValidFr = evaluateDailyTargetNotice({
    loggedCalories: maintain.targetCalories + 150,
    loggedMealsCount: 3,
    profile: { ...baseAdult, primaryGoal: 'Maintain Weight' },
    dailyGoal: maintain.targetCalories,
    lang: 'fr'
  });
  assert.equal(aboveValidFr.showNotice, true);
  assert.equal(aboveValidFr.message, 'Votre estimation enregistrée dépasse votre cible quotidienne');

  // Below target / partial log -> NO alert
  const belowPartial = evaluateDailyTargetNotice({
    loggedCalories: 450,
    loggedMealsCount: 1,
    profile: { ...baseAdult, primaryGoal: 'Maintain Weight' },
    dailyGoal: maintain.targetCalories,
    lang: 'en'
  });
  assert.equal(belowPartial.showNotice, false);

  // General reference (incomplete profile) or excluded minor -> NO above-target notice
  const aboveGeneralRef = evaluateDailyTargetNotice({
    loggedCalories: 2600,
    loggedMealsCount: 3,
    profile: {},
    dailyGoal: 2000,
    lang: 'en'
  });
  assert.equal(aboveGeneralRef.showNotice, false);

  const aboveMinor = evaluateDailyTargetNotice({
    loggedCalories: 2600,
    loggedMealsCount: 3,
    profile: { ...baseAdult, age: 16 },
    dailyGoal: 2000,
    lang: 'en'
  });
  assert.equal(aboveMinor.showNotice, false);
});

test('5. Dark mode theme toggle in SettingsView updates global app theme and preserves MboaFit branding in EN and FR', async () => {
  const { dom, cleanup } = setupDOM({ lang: 'en', reducedMotion: true, width: 360 });
  try {
    const React = await import('react');
    const ReactDOMClient = await import('react-dom/client');
    const { act } = React;
    const { default: SettingsView } = await import('../src/views/SettingsView');
    const { DataContext } = await import('../src/context/DataContext');
    const { AuthContext } = await import('../src/context/AuthContext');
    const { setStoredLanguage } = await import('../src/lib/i18n');

    const container = dom.window.document.getElementById('root')!;
    const root = ReactDOMClient.createRoot(container);

    const mockDataContext: any = {
      settings: {
        id: 'user-theme-test',
        dailyGoal: 2000,
        onboardingCompleted: true,
        profile: {}
      },
      updateSettings: async () => {},
      allConsumptions: [],
      customFoods: [],
      addConsumption: async () => {},
      addCustomFood: async () => {},
      clearAllData: async () => {},
      refreshData: async () => {},
      isCloudSynced: false,
      syncStatus: 'idle',
      syncError: null,
      retrySync: async () => {}
    };

    const mockAuthContext: any = {
      user: null,
      loading: false,
      error: null,
      isOnline: true,
      signInWithGoogle: async () => {},
      signOutUser: async () => {},
      clearError: () => {}
    };

    await act(async () => {
      root.render(
        React.createElement(
          AuthContext.Provider,
          { value: mockAuthContext },
          React.createElement(
            DataContext.Provider,
            { value: mockDataContext },
            React.createElement(SettingsView, {})
          )
        )
      );
    });

    const themeSection = container.querySelector('[data-testid="theme-settings-section"]');
    assert.ok(themeSection, 'SettingsView must render Appearance & Theme section');
    assert.ok(themeSection.textContent?.includes('Appearance & Theme'));

    const toggleSwitch = container.querySelector('[data-testid="dark-mode-toggle"]') as HTMLButtonElement;
    const darkBtn = container.querySelector('[data-testid="theme-dark-btn"]') as HTMLButtonElement;
    const lightBtn = container.querySelector('[data-testid="theme-light-btn"]') as HTMLButtonElement;
    assert.ok(toggleSwitch && darkBtn && lightBtn, 'Dark mode toggle switch and mode buttons must render');

    // Initial state is light mode
    assert.equal(toggleSwitch.getAttribute('aria-checked'), 'false');
    assert.equal(dom.window.document.documentElement.classList.contains('dark'), false);
    assert.equal(dom.window.document.documentElement.getAttribute('data-theme'), 'light');

    // Toggle dark mode ON via switch
    await act(async () => {
      toggleSwitch.click();
    });

    assert.equal(toggleSwitch.getAttribute('aria-checked'), 'true');
    assert.equal(darkBtn.getAttribute('aria-pressed'), 'true');
    assert.equal(dom.window.document.documentElement.classList.contains('dark'), true, 'Global root html must receive .dark class');
    assert.equal(dom.window.document.documentElement.getAttribute('data-theme'), 'dark');
    assert.equal(dom.window.localStorage.getItem('mboafit_theme'), 'dark');

    // Switch to French and verify French theme labels
    await act(async () => {
      setStoredLanguage('fr');
    });
    assert.ok(themeSection.textContent?.includes('Apparence et thème'));
    assert.ok(themeSection.textContent?.includes('Mode sombre'));

    // Switch back to light mode via Light Mode button
    await act(async () => {
      lightBtn.click();
    });
    assert.equal(toggleSwitch.getAttribute('aria-checked'), 'false');
    assert.equal(dom.window.document.documentElement.classList.contains('dark'), false);
    assert.equal(dom.window.document.documentElement.getAttribute('data-theme'), 'light');
    assert.equal(dom.window.localStorage.getItem('mboafit_theme'), 'light');

    await act(async () => {
      root.unmount();
    });
  } finally {
    cleanup();
  }
});

