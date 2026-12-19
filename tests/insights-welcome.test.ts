import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { subDays, startOfDay } from 'date-fns';

function todayAtOffset(nowMs: number, offsetMs: number): number {
  return Math.max(startOfDay(new Date(nowMs)).getTime(), nowMs - offsetMs);
}
import { RecommendationEngine } from '../src/lib/RecommendationEngine';
import { commonFoods } from '../src/data/foodDatabase';
import { translations } from '../src/lib/i18n';
import { ConsumptionRecord, UserSettings } from '../src/types';

function setupDOM(options?: { reducedMotion?: boolean; url?: string }) {
  const dom = new JSDOM('<!DOCTYPE html><html><body><div id="root"></div></body></html>', {
    url: options?.url || 'http://localhost:3000/'
  });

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
  const origSVGElement = (globalThis as any).SVGElement;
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
  (globalThis as any).SVGElement = (dom.window as any).SVGElement;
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
      (globalThis as any).SVGElement = origSVGElement;
      globalThis.CustomEvent = origCustomEvent;
      (globalThis as any).ResizeObserver = origResizeObserver;
      delete (globalThis as any).IS_REACT_ACT_ENVIRONMENT;
    }
  };
}

test('1. Incomplete vs. known ingredient classification & prevention of fabricated qualitative judgments on unknown foods', () => {
  const customMeal: ConsumptionRecord = {
    id: 'custom-1',
    name: 'Homemade Family Stew',
    calories: 520,
    protein: 24,
    carbs: 55,
    fat: 18,
    servings: 1,
    mealCategory: 'Lunch',
    timestamp: Date.now(),
    foodId: 'custom-stew-1'
  };

  const customClass = RecommendationEngine.classifyLoggedMeals([customMeal], commonFoods);
  assert.equal(customClass.totalCount, 1);
  assert.equal(customClass.matchedCount, 0);
  assert.equal(customClass.unclassifiedCount, 1);
  assert.equal(customClass.hasIncompleteIngredientData, true);
  assert.equal(
    customClass.vegetablePresenceState,
    'INCOMPLETE_DATA',
    'Custom/unmatched logs must be marked INCOMPLETE_DATA rather than claiming vegetables are absent'
  );

  // Unknown or custom foods must NEVER receive fabricated qualitative judgments, health scores, or daily frequency
  const unknownFoodAnalysis = RecommendationEngine.analyzeFood(customMeal);
  assert.equal(unknownFoodAnalysis.healthScore, 0, 'Unknown food must not receive a fabricated 80 health score');
  assert.equal(unknownFoodAnalysis.recommendedFrequency, '', 'Unknown food must not receive a fabricated Daily frequency');
  assert.deepEqual(unknownFoodAnalysis.bestFor, []);

  const unknownGoalCompat = RecommendationEngine.evaluateGoalCompatibility(customMeal, 'Lose Weight');
  assert.equal(
    unknownGoalCompat.level,
    'Unknown',
    'Unknown food must not receive a fabricated Excellent/Moderate/Poor qualitative goal rating'
  );
  assert.ok(
    unknownGoalCompat.reason.includes('not documented in the MboaFit catalogue'),
    'Unknown food reason must honestly state that ingredients and preparation are not documented'
  );

  // Known catalogue vegetable dish (e.g., Ndole)
  const ndoleTemplate = commonFoods.find(f => f.name.toLowerCase().includes('ndole'))!;
  const ndoleLog: ConsumptionRecord = {
    id: 'cat-ndole',
    name: ndoleTemplate.name,
    calories: ndoleTemplate.calories,
    protein: ndoleTemplate.protein,
    carbs: ndoleTemplate.carbs,
    fat: ndoleTemplate.fat,
    servings: 1,
    mealCategory: 'Lunch',
    timestamp: Date.now(),
    foodId: ndoleTemplate.id
  };

  const knownVegClass = RecommendationEngine.classifyLoggedMeals([ndoleLog], commonFoods);
  assert.equal(knownVegClass.matchedCount, 1);
  assert.equal(knownVegClass.unclassifiedCount, 0);
  assert.equal(knownVegClass.knownVegetableMealsCount, 1);
  assert.equal(knownVegClass.vegetablePresenceState, 'PRESENT');
});

test('2. Changing logged meals updates contextual suggestions & avoids fixed Eru and Water Fufu 780 kcal lock', () => {
  const emptyRec = RecommendationEngine.getContextualRecommendation(
    { primaryGoal: 'Eat Healthier' },
    [],
    [],
    commonFoods,
    { dailyGoal: 2000 }
  );
  assert.ok(emptyRec.food, 'Must return a valid catalogue food');
  assert.equal(emptyRec.isCatalogueBacked, true);
  assert.ok(emptyRec.servingBasis && emptyRec.servingBasis.length > 0, 'Must include documented serving basis');
  assert.notEqual(
    emptyRec.food.name,
    'Eru and Water Fufu',
    'Must not hard-lock onto Eru and Water Fufu (780 kcal) as a fixed recommendation'
  );

  const firstSuggested = emptyRec.food;
  const loggedFirst: ConsumptionRecord = {
    id: 'log-1',
    name: firstSuggested.name,
    calories: firstSuggested.calories,
    protein: firstSuggested.protein,
    carbs: firstSuggested.carbs,
    fat: firstSuggested.fat,
    servings: 1,
    mealCategory: 'Lunch',
    timestamp: Date.now(),
    foodId: firstSuggested.id
  };

  const afterLogRec = RecommendationEngine.getContextualRecommendation(
    { primaryGoal: 'Eat Healthier' },
    [loggedFirst],
    [loggedFirst],
    commonFoods,
    { dailyGoal: 2000, optionOffset: 0 }
  );
  assert.notEqual(
    afterLogRec.food.id,
    firstSuggested.id,
    'Suggestion must adapt when the user logs a meal and not repeat the just-logged dish'
  );

  const cycledRec = RecommendationEngine.getContextualRecommendation(
    { primaryGoal: 'Eat Healthier' },
    [loggedFirst],
    [loggedFirst],
    commonFoods,
    { dailyGoal: 2000, optionOffset: 1 }
  );
  assert.notEqual(
    cycledRec.food.id,
    afterLogRec.food.id,
    'Cycling suggestion offset must offer a different catalogue-backed option'
  );
});

test('3. Empty history & incomplete/unknown ingredients: treats unlogged days and unknown ingredients as unknown, explains what is missing, and withholds confident recommendations', async () => {
  // Part A: Underlying calculation for empty history
  const emptyInsight = RecommendationEngine.buildWeeklyInsight([], undefined, 2000, commonFoods, {
    timeWindow: '7d',
    lang: 'en'
  });
  assert.equal(emptyInsight.informationStatus, 'empty');
  assert.equal(emptyInsight.loggedMealsCount, 0);
  assert.equal(emptyInsight.loggedDaysCount, 0);
  assert.equal(emptyInsight.unloggedDaysCount, 7);
  assert.equal(
    emptyInsight.avgLoggedDayCalories,
    null,
    'Unlogged days must be treated as unknown (null), never 0 kcal'
  );
  assert.equal(emptyInsight.isSufficientForRecommendation, false);
  assert.equal(emptyInsight.optionalNextStep, null, 'No recommendation may be generated for empty history');
  assert.ok(emptyInsight.denominatorText.includes('0 logged meals across 0/7 days'));
  assert.ok(emptyInsight.denominatorText.includes('7 unlogged days unknown'));
  assert.ok(emptyInsight.missingInfoText?.includes('Missing information:'));

  // Part B: Underlying calculation for incomplete/unknown ingredients on 1 logged day
  const customMeal: ConsumptionRecord = {
    id: 'custom-today-1',
    name: 'Custom Office Lunch',
    calories: 610,
    protein: 22,
    carbs: 70,
    fat: 20,
    servings: 1,
    mealCategory: 'Lunch',
    timestamp: Date.now(),
    foodId: 'custom-99'
  };

  const unknownInsight = RecommendationEngine.buildWeeklyInsight([customMeal], undefined, 2000, commonFoods, {
    timeWindow: '7d',
    lang: 'en'
  });
  assert.equal(unknownInsight.informationStatus, 'unknown_ingredients');
  assert.equal(unknownInsight.loggedMealsCount, 1);
  assert.equal(unknownInsight.loggedDaysCount, 1);
  assert.equal(unknownInsight.unloggedDaysCount, 6);
  assert.equal(unknownInsight.matchedMealsCount, 0);
  assert.equal(unknownInsight.unknownIngredientMealsCount, 1);
  assert.equal(
    unknownInsight.avgLoggedDayCalories,
    610,
    'Average must divide strictly by the 1 logged day (610), never by 7 (which would treat 6 unlogged days as 0 kcal)'
  );
  assert.equal(unknownInsight.isSufficientForRecommendation, false);
  assert.equal(
    unknownInsight.optionalNextStep,
    null,
    'Must not generate a confident recommendation when all logged meals have unknown ingredients'
  );

  // Part C: Rendered AnalyticsView verification for empty history and unknown ingredients
  const { dom, cleanup } = setupDOM({ reducedMotion: true });
  try {
    const React = await import('react');
    const ReactDOMClient = await import('react-dom/client');
    const { act } = React;
    const { default: AnalyticsView } = await import('../src/views/AnalyticsView');
    const { DataContext } = await import('../src/context/DataContext');

    const container = dom.window.document.getElementById('root')!;
    const root = ReactDOMClient.createRoot(container);

    // 1. Render Empty History
    const emptyContext: any = {
      settings: {
        id: 'user-empty-test',
        dailyGoal: 2000,
        onboardingCompleted: true,
        profile: {}
      },
      allConsumptions: [],
      selectedDateConsumptions: [],
      customFoods: [],
      isLoading: false
    };

    await act(async () => {
      root.render(
        React.createElement(
          DataContext.Provider,
          { value: emptyContext },
          React.createElement(AnalyticsView, { onLogFood: () => {} })
        )
      );
    });

    const viewEl = container.querySelector('[data-testid="insights-view"]')!;
    assert.ok(viewEl, 'AnalyticsView must render');
    assert.equal(viewEl.getAttribute('data-reduced-motion'), 'true');
    assert.ok(viewEl.className.includes('pb-44'));
    assert.ok(container.querySelector('[data-testid="insights-bottom-clearance"]'));

    assert.equal(
      container.querySelector('[data-testid="weekly-insight-denominator"]'),
      null,
      'Simplified empty state must hide 0/7 technical denominator details'
    );
    assert.ok(
      container.querySelector('[data-testid="weekly-insight-headline"]')?.textContent?.includes('No meals logged'),
      'Empty state must show short localized heading'
    );
    assert.ok(
      container.querySelector('[data-testid="insights-missing-info"]')?.textContent?.includes('Log a meal'),
      'Empty state must show short localized explanation'
    );
    assert.ok(
      container.querySelector('[data-testid="insights-empty-log-cta"]'),
      'Empty state must show Log Food CTA'
    );
    assert.equal(
      container.querySelector('[data-testid="insights-details-toggle"]'),
      null,
      'Empty state must hide empty macro/details toggle'
    );
    assert.equal(
      container.querySelector('[data-testid="weekly-insight-why"]'),
      null,
      'Empty state must not show details panel'
    );
    assert.equal(
      container.querySelector('[data-testid="insights-suggestion-card"]'),
      null,
      'Empty state must NOT render a confident recommendation card'
    );

    // 2. Render Unknown Ingredients (customMeal)
    const unknownContext: any = {
      ...emptyContext,
      allConsumptions: [customMeal],
      selectedDateConsumptions: [customMeal]
    };

    await act(async () => {
      root.render(
        React.createElement(
          DataContext.Provider,
          { value: unknownContext },
          React.createElement(AnalyticsView, { onLogFood: () => {} })
        )
      );
    });

    // Details & macros are collapsed by default on populated views; expand to verify incomplete banner & Why explanation
    const toggleBtn = container.querySelector('[data-testid="insights-details-toggle"]') as HTMLButtonElement;
    assert.ok(toggleBtn, 'Populated view must keep details & macros toggle');
    await act(async () => {
      toggleBtn.click();
    });
    assert.ok(
      container.querySelector('[data-testid="weekly-insight-why"]')?.textContent?.includes('treated as unknown, not 0 kcal'),
      'Why am I seeing this? must explain that unlogged days are treated as unknown, not 0 kcal'
    );
    const incompleteBanner = container.querySelector('[data-testid="incomplete-data-banner"]');
    assert.ok(incompleteBanner, 'Must display incomplete ingredient data banner when details are expanded');
    assert.ok(
      incompleteBanner.textContent?.includes('does not infer missing vegetables'),
      'Banner must clarify that missing vegetables are not inferred from unknown ingredients'
    );
    assert.ok(
      container.querySelector('[data-testid="insights-no-recommendation-card"]'),
      'When ingredients are unknown, must show what is needed instead of a confident meal suggestion'
    );
    assert.equal(
      container.querySelector('[data-testid="insights-suggestion-card"]'),
      null,
      'Must NOT show a confident meal suggestion card when all logged meals have unknown ingredients'
    );

    await act(async () => {
      root.unmount();
    });
  } finally {
    cleanup();
  }
});

test('4. Sufficient logged days, changing logs changes the insight, and time window switching', async () => {
  const now = Date.now();
  const riceStew = commonFoods.find(f => f.name === 'Rice and Stew')!;
  const beansPlantain = commonFoods.find(f => f.name.includes('Beans and Plantain')) || commonFoods.find(f => f.name.includes('Beans'))!;
  const pouletDg = commonFoods.find(f => f.name.includes('Poulet DG'))!;
  const ndole = commonFoods.find(f => f.name.toLowerCase().includes('ndole'))!;

  const logs3Days: ConsumptionRecord[] = [
    {
      id: 'd0-1',
      name: riceStew.name,
      calories: 550,
      protein: 14,
      carbs: 88,
      fat: 14,
      servings: 1,
      mealCategory: 'Lunch',
      timestamp: todayAtOffset(now, 1000 * 60 * 30),
      foodId: riceStew.id
    },
    {
      id: 'd1-1',
      name: beansPlantain.name,
      calories: 520,
      protein: 16,
      carbs: 82,
      fat: 12,
      servings: 1,
      mealCategory: 'Dinner',
      timestamp: subDays(new Date(now), 1).getTime(),
      foodId: beansPlantain.id
    },
    {
      id: 'd2-1',
      name: pouletDg.name,
      calories: 640,
      protein: 34,
      carbs: 55,
      fat: 28,
      servings: 1,
      mealCategory: 'Dinner',
      timestamp: subDays(new Date(now), 2).getTime(),
      foodId: pouletDg.id
    }
  ];

  const insight3d = RecommendationEngine.buildWeeklyInsight(
    logs3Days,
    { primaryGoal: 'Eat Healthier' },
    2000,
    commonFoods,
    { timeWindow: '7d', lang: 'en', now }
  );

  assert.equal(insight3d.informationStatus, 'sufficient');
  assert.equal(insight3d.isSufficientForRecommendation, true);
  assert.equal(insight3d.loggedMealsCount, 3);
  assert.equal(insight3d.loggedDaysCount, 3);
  assert.equal(insight3d.unloggedDaysCount, 4);
  assert.equal(insight3d.matchedMealsCount, 3);
  assert.equal(
    insight3d.avgLoggedDayCalories,
    Math.round((550 + 520 + 640) / 3),
    'Average daily calories must be computed across the 3 logged days (570 kcal), treating the 4 unlogged days as unknown'
  );
  assert.ok(insight3d.optionalNextStep?.food, 'Sufficient known data must offer one optional catalogue-backed next step');

  const { dom, cleanup } = setupDOM({ reducedMotion: true });
  try {
    const React = await import('react');
    const ReactDOMClient = await import('react-dom/client');
    const { act } = React;
    const { default: AnalyticsView } = await import('../src/views/AnalyticsView');
    const { DataContext } = await import('../src/context/DataContext');

    const container = dom.window.document.getElementById('root')!;
    const root = ReactDOMClient.createRoot(container);

    const context3Days: any = {
      settings: {
        id: 'user-sufficient-test',
        dailyGoal: 2000,
        onboardingCompleted: true,
        profile: { primaryGoal: 'Eat Healthier' }
      },
      allConsumptions: logs3Days,
      selectedDateConsumptions: [logs3Days[0]],
      customFoods: [],
      isLoading: false
    };

    await act(async () => {
      root.render(
        React.createElement(
          DataContext.Provider,
          { value: context3Days },
          React.createElement(AnalyticsView, { onLogFood: () => {} })
        )
      );
    });

    // Expand details & macros to verify full breakdown + Why explanation
    const detailsToggle = container.querySelector('[data-testid="insights-details-toggle"]') as HTMLButtonElement;
    await act(async () => {
      detailsToggle.click();
    });

    const headlineBefore = container.querySelector('[data-testid="weekly-insight-headline"]')?.textContent || '';
    const estimateBefore = container.querySelector('[data-testid="insights-logged-estimate-line"]')?.textContent || '';
    const summaryBefore = container.querySelector('[data-testid="weekly-insight-summary"]')?.textContent || '';
    const denominatorBefore = container.querySelector('[data-testid="weekly-insight-denominator"]')?.textContent || '';
    const whyBefore = container.querySelector('[data-testid="weekly-insight-why"]')?.textContent || '';

    assert.equal(headlineBefore, 'You logged 3 meals over 3 days', 'Plain headline must state logged meals over days');
    assert.ok(estimateBefore.includes('~570 kcal'), 'Logged estimate line must show ~570 kcal/logged day for 3 logged days');
    assert.ok(denominatorBefore.includes('3 logged meals across 3/7 days'), 'Denominator must show 3 logged meals across 3/7 days');
    assert.ok(denominatorBefore.includes('4 unlogged days unknown'), 'Denominator must state 4 unlogged days unknown');
    assert.ok(whyBefore.includes('3 of 3'), 'Why explanation must cite 3 of 3 catalogue evidence');

    // AI meal suggestion card has been removed; factual summary and direct log CTA remain
    assert.equal(
      container.querySelector('[data-testid="insights-suggestion-card"]'),
      null,
      'AI suggestion card must not render'
    );
    assert.ok(summaryBefore.length > 0, 'Factual logged summary must render');

    // Now ADD a 4th day of logs and verify the displayed insight changes
    const logs4Days: ConsumptionRecord[] = [
      ...logs3Days,
      {
        id: 'd3-1',
        name: ndole.name,
        calories: 850,
        protein: 46,
        carbs: 62,
        fat: 42,
        servings: 1,
        mealCategory: 'Lunch',
        timestamp: subDays(new Date(now), 3).getTime(),
        foodId: ndole.id
      }
    ];

    const context4Days: any = {
      ...context3Days,
      allConsumptions: logs4Days
    };

    await act(async () => {
      root.render(
        React.createElement(
          DataContext.Provider,
          { value: context4Days },
          React.createElement(AnalyticsView, { onLogFood: () => {} })
        )
      );
    });

    const headlineAfter = container.querySelector('[data-testid="weekly-insight-headline"]')?.textContent || '';
    const estimateAfter = container.querySelector('[data-testid="insights-logged-estimate-line"]')?.textContent || '';
    const summaryAfter = container.querySelector('[data-testid="weekly-insight-summary"]')?.textContent || '';
    const denominatorAfter = container.querySelector('[data-testid="weekly-insight-denominator"]')?.textContent || '';

    assert.notEqual(headlineAfter, headlineBefore, 'Changing logged meals must update the rendered insight headline');
    assert.notEqual(summaryAfter, summaryBefore, 'Changing logged meals must update the rendered insight summary');
    assert.equal(headlineAfter, 'You logged 4 meals over 4 days');
    assert.ok(estimateAfter.includes('~640 kcal'), 'Updated 4-day average must be (550+520+640+850)/4 = ~640 kcal');
    assert.ok(denominatorAfter.includes('4 logged meals across 4/7 days'), 'Updated denominator must show 4/7 days');
    assert.ok(denominatorAfter.includes('3 unlogged days unknown'), 'Updated denominator must show 3 unlogged days unknown');

    // Switch time window to "Today" and verify insight recalculates for the 1-day window
    const todayBtn = container.querySelector('[data-testid="window-btn-today"]') as HTMLButtonElement;
    await act(async () => {
      todayBtn.click();
    });

    const todayDenominator = container.querySelector('[data-testid="weekly-insight-denominator"]')?.textContent || '';
    const todayHeadline = container.querySelector('[data-testid="weekly-insight-headline"]')?.textContent || '';
    const todayEstimate = container.querySelector('[data-testid="insights-logged-estimate-line"]')?.textContent || '';
    assert.ok(todayDenominator.includes('Today · 1 logged meal across 1/1 day'), 'Today window must show 1/1 day denominator');
    assert.equal(todayHeadline, 'You logged 1 meal today');
    assert.ok(todayEstimate.includes('~550 kcal'), 'Today window logged estimate must reflect today’s 550 kcal meal');

    await act(async () => {
      root.unmount();
    });
  } finally {
    cleanup();
  }
});

test('5. Goal personalization & strict non-leakage: goal-specific text never appears when unset, and changing goal updates the insight', async () => {
  const now = Date.now();
  const riceStew = commonFoods.find(f => f.name === 'Rice and Stew')!;
  const beansPlantain = commonFoods.find(f => f.name.includes('Beans and Plantain')) || commonFoods.find(f => f.name.includes('Beans'))!;
  const pouletDg = commonFoods.find(f => f.name.includes('Poulet DG'))!;

  const logs: ConsumptionRecord[] = [
    {
      id: 'g-1',
      name: riceStew.name,
      calories: 550,
      protein: 14,
      carbs: 88,
      fat: 14,
      servings: 1,
      mealCategory: 'Lunch',
      timestamp: todayAtOffset(now, 1000 * 60 * 20),
      foodId: riceStew.id
    },
    {
      id: 'g-2',
      name: beansPlantain.name,
      calories: 520,
      protein: 16,
      carbs: 82,
      fat: 12,
      servings: 1,
      mealCategory: 'Dinner',
      timestamp: subDays(new Date(now), 1).getTime(),
      foodId: beansPlantain.id
    },
    {
      id: 'g-3',
      name: pouletDg.name,
      calories: 640,
      protein: 28,
      carbs: 55,
      fat: 28,
      servings: 1,
      mealCategory: 'Dinner',
      timestamp: subDays(new Date(now), 2).getTime(),
      foodId: pouletDg.id
    }
  ];

  const { dom, cleanup } = setupDOM({ reducedMotion: true });
  try {
    const React = await import('react');
    const ReactDOMClient = await import('react-dom/client');
    const { act } = React;
    const { default: AnalyticsView } = await import('../src/views/AnalyticsView');
    const { DataContext } = await import('../src/context/DataContext');

    const container = dom.window.document.getElementById('root')!;
    const root = ReactDOMClient.createRoot(container);

    // Case A: User has NOT chosen a goal (primaryGoal is undefined)
    const noGoalContext: any = {
      settings: {
        id: 'user-goal-test',
        dailyGoal: 2000,
        onboardingCompleted: true,
        profile: { primaryGoal: undefined }
      },
      allConsumptions: logs,
      selectedDateConsumptions: [logs[0]],
      customFoods: [],
      isLoading: false
    };

    await act(async () => {
      root.render(
        React.createElement(
          DataContext.Provider,
          { value: noGoalContext },
          React.createElement(AnalyticsView, { onLogFood: () => {} })
        )
      );
    });

    // Expand details & macros so we also verify no goal text leaks in the expanded details
    const toggleBtn = container.querySelector('[data-testid="insights-details-toggle"]') as HTMLButtonElement;
    await act(async () => {
      toggleBtn.click();
    });

    assert.equal(
      container.querySelector('[data-testid="weekly-insight-goal-badge"]'),
      null,
      'Goal badge must NOT render when the user has not chosen a goal'
    );

    const fullRenderedTextNoGoal = (container.textContent || '').toLowerCase();
    const forbiddenGoalPhrases = [
      'lose weight',
      'weight loss',
      'build muscle',
      'muscle building',
      'gain weight',
      'weight gain',
      'maintain weight',
      'eat healthier',
      'selected goal',
      'toward your'
    ];
    for (const phrase of forbiddenGoalPhrases) {
      assert.ok(
        !fullRenderedTextNoGoal.includes(phrase),
        `Goal-specific phrase "${phrase}" must NOT appear when the user has not chosen a goal`
      );
    }

    // Case B: User explicitly chooses "Lose Weight"
    const loseWeightContext: any = {
      ...noGoalContext,
      settings: {
        ...noGoalContext.settings,
        dailyGoal: 1700,
        profile: { primaryGoal: 'Lose Weight' }
      }
    };

    await act(async () => {
      root.render(
        React.createElement(
          DataContext.Provider,
          { value: loseWeightContext },
          React.createElement(AnalyticsView, { onLogFood: () => {} })
        )
      );
    });

    const goalBadgeLoseWeight = container.querySelector('[data-testid="weekly-insight-goal-badge"]')?.textContent || '';
    const whyLoseWeight = container.querySelector('[data-testid="weekly-insight-why"]')?.textContent || '';

    assert.ok(goalBadgeLoseWeight.includes('Lose Weight'), 'Goal badge must include explicit Lose Weight goal');
    assert.ok(whyLoseWeight.includes('Lose Weight'), 'Why explanation must reference explicit Lose Weight goal');
    assert.equal(container.querySelector('[data-testid="suggested-meal-reason"]'), null, 'AI suggestion reason must be removed');

    // Case C: User changes goal to "Build Muscle"
    const buildMuscleContext: any = {
      ...noGoalContext,
      settings: {
        ...noGoalContext.settings,
        dailyGoal: 2350,
        profile: { primaryGoal: 'Build Muscle' }
      }
    };

    await act(async () => {
      root.render(
        React.createElement(
          DataContext.Provider,
          { value: buildMuscleContext },
          React.createElement(AnalyticsView, { onLogFood: () => {} })
        )
      );
    });

    const goalBadgeBuildMuscle = container.querySelector('[data-testid="weekly-insight-goal-badge"]')?.textContent || '';
    const whyBuildMuscle = container.querySelector('[data-testid="weekly-insight-why"]')?.textContent || '';

    assert.ok(goalBadgeBuildMuscle.includes('Build Muscle'), 'Goal badge must update to Build Muscle');
    assert.ok(!goalBadgeBuildMuscle.includes('Lose Weight'), 'Previous Lose Weight goal must not remain');
    assert.ok(whyBuildMuscle.includes('Build Muscle'), 'Why explanation must update to Build Muscle');
    assert.equal(container.querySelector('[data-testid="suggested-meal-reason"]'), null, 'AI suggestion reason must be removed');

    await act(async () => {
      root.unmount();
    });
  } finally {
    cleanup();
  }
});

test('6. Active-user isolation across two different users: displayed insight derives strictly from the active user', async () => {
  const now = Date.now();
  const ndole = commonFoods.find(f => f.name.toLowerCase().includes('ndole'))!;
  const koki = commonFoods.find(f => f.name.toLowerCase().includes('koki'))!;
  const grilledFish =
    commonFoods.find(f => f.name.toLowerCase().includes('fish') || f.name.toLowerCase().includes('poulet')) ||
    commonFoods[2];

  const userALogs: ConsumptionRecord[] = [
    {
      id: 'ua-1',
      name: ndole.name,
      calories: 680,
      protein: 36,
      carbs: 48,
      fat: 34,
      servings: 1,
      mealCategory: 'Lunch',
      timestamp: todayAtOffset(now, 1000 * 60 * 15),
      foodId: ndole.id
    },
    {
      id: 'ua-2',
      name: koki.name,
      calories: 620,
      protein: 28,
      carbs: 64,
      fat: 26,
      servings: 1,
      mealCategory: 'Dinner',
      timestamp: subDays(new Date(now), 1).getTime(),
      foodId: koki.id
    },
    {
      id: 'ua-3',
      name: grilledFish.name,
      calories: 500,
      protein: 44,
      carbs: 20,
      fat: 22,
      servings: 1,
      mealCategory: 'Dinner',
      timestamp: subDays(new Date(now), 2).getTime(),
      foodId: grilledFish.id
    }
  ];

  const userBLogs: ConsumptionRecord[] = [
    {
      id: 'ub-1',
      name: 'UserB Private Custom Porridge',
      calories: 390,
      protein: 9,
      carbs: 72,
      fat: 6,
      servings: 1,
      mealCategory: 'Breakfast',
      timestamp: todayAtOffset(now, 1000 * 60 * 40),
      foodId: 'custom-userb-1'
    }
  ];

  const { dom, cleanup } = setupDOM({ reducedMotion: true });
  try {
    const React = await import('react');
    const ReactDOMClient = await import('react-dom/client');
    const { act } = React;
    const { default: AnalyticsView } = await import('../src/views/AnalyticsView');
    const { DataContext } = await import('../src/context/DataContext');

    const container = dom.window.document.getElementById('root')!;
    const root = ReactDOMClient.createRoot(container);

    // Render User A (3 logged days, Build Muscle goal, ~600 kcal/logged day)
    const userAContext: any = {
      settings: {
        id: 'uid-user-a',
        dailyGoal: 2400,
        onboardingCompleted: true,
        profile: { primaryGoal: 'Build Muscle' }
      },
      allConsumptions: userALogs,
      selectedDateConsumptions: [userALogs[0]],
      customFoods: [],
      isLoading: false
    };

    await act(async () => {
      root.render(
        React.createElement(
          DataContext.Provider,
          { value: userAContext },
          React.createElement(AnalyticsView, { onLogFood: () => {} })
        )
      );
    });

    // Expand details & macros so we also verify full meal references across users
    const toggleBtn = container.querySelector('[data-testid="insights-details-toggle"]') as HTMLButtonElement;
    await act(async () => {
      toggleBtn.click();
    });

    const userAText = container.textContent || '';
    assert.ok(userAText.includes('~600 kcal'), 'User A view must show User A’s ~600 kcal/logged day average');
    assert.ok(userAText.includes('Build Muscle'), 'User A view must show User A’s Build Muscle goal');
    assert.ok(userAText.includes(ndole.name), 'User A view must reference User A’s logged Ndole dish');
    assert.ok(!userAText.includes('UserB Private Custom Porridge'), 'User A view must not contain User B’s meal');

    // Switch active account to User B (1 custom meal, 390 kcal, no goal selected)
    const userBContext: any = {
      settings: {
        id: 'uid-user-b',
        dailyGoal: 2000,
        onboardingCompleted: true,
        profile: { primaryGoal: undefined }
      },
      allConsumptions: userBLogs,
      selectedDateConsumptions: userBLogs,
      customFoods: [],
      isLoading: false
    };

    await act(async () => {
      root.render(
        React.createElement(
          DataContext.Provider,
          { value: userBContext },
          React.createElement(AnalyticsView, { onLogFood: () => {} })
        )
      );
    });

    const userBText = container.textContent || '';
    assert.ok(userBText.includes('~390 kcal'), 'User B view must show User B’s ~390 kcal logged day average');
    assert.ok(userBText.includes('1 logged meal across 1/7 days'), 'User B view must show User B’s 1/7 days denominator');
    assert.ok(!userBText.includes('~600 kcal'), 'User A’s ~600 kcal average must not leak to User B');
    assert.ok(!userBText.includes('Build Muscle'), 'User A’s Build Muscle goal must not leak to User B');
    assert.ok(!userBText.includes(ndole.name), 'User A’s logged Ndole dish must not leak to User B');
    assert.equal(
      container.querySelector('[data-testid="insights-suggestion-card"]'),
      null,
      'User B with only 1 unknown-ingredient custom meal must not see a recommendation card'
    );

    await act(async () => {
      root.unmount();
    });
  } finally {
    cleanup();
  }
});

test('7. WelcomeScreen editorial hero asset, layered motion/reduced-motion, keyboard/language controls, Start flow, and SettingsView "View welcome" replay', async () => {
  const fs = await import('node:fs');
  const path = await import('node:path');

  const webpPath = path.resolve(process.cwd(), 'public/assets/welcome-hero-ndole.webp');
  const jpgPath = path.resolve(process.cwd(), 'public/assets/welcome-hero-ndole.jpg');
  const origPngPath = path.resolve(
    process.cwd(),
    'public/assets/aistudio/exec-bb4b4ff8-9c32-4684-80ac-8911e9a65a97_ee5d9895.png'
  );
  assert.ok(fs.existsSync(webpPath) && fs.statSync(webpPath).size > 1000, 'Optimized WebP hero asset must exist');
  assert.ok(fs.existsSync(jpgPath) && fs.statSync(jpgPath).size > 1000, 'Optimized JPG hero asset must exist');
  assert.ok(fs.existsSync(origPngPath) && fs.statSync(origPngPath).size > 1000, 'Original attached PNG hero asset must exist');
  assert.ok(
    fs.statSync(webpPath).size < fs.statSync(origPngPath).size * 0.25,
    'Optimized WebP asset must be significantly smaller than raw 2.4MB PNG for mobile performance'
  );

  const { dom, cleanup } = setupDOM({ reducedMotion: false });
  try {
    const React = await import('react');
    const ReactDOMClient = await import('react-dom/client');
    const { act } = React;
    const {
      default: WelcomeScreen,
      WELCOME_HERO_JPG,
      WELCOME_HERO_ORIGINAL_PNG
    } = await import('../src/components/WelcomeScreen');
    const { default: SettingsView } = await import('../src/views/SettingsView');
    const { DataContext } = await import('../src/context/DataContext');
    const { AuthContext } = await import('../src/context/AuthContext');

    const existingSettings: UserSettings = {
      id: 'existing-owner',
      dailyGoal: 2150,
      onboardingCompleted: true,
      profile: {
        primaryGoal: 'Maintain Weight',
        weightKg: 74,
        age: 30
      }
    };

    const existingMeal: ConsumptionRecord = {
      id: 'saved-meal-1',
      name: 'Rice and Beans',
      calories: 500,
      protein: 18,
      carbs: 85,
      fat: 9,
      servings: 1,
      mealCategory: 'Dinner',
      timestamp: Date.now()
    };

    let settingsMutated = false;
    let mealsCleared = false;
    let welcomeOpenedFromSettings = false;

    const mockDataContext: any = {
      settings: existingSettings,
      updateSettings: async () => {
        settingsMutated = true;
      },
      clearAllData: async () => {
        mealsCleared = true;
      },
      allConsumptions: [existingMeal],
      selectedDateConsumptions: [existingMeal],
      customFoods: [],
      isLoading: false,
      isCloudSynced: false,
      syncStatus: 'idle',
      syncError: null,
      retrySync: async () => {}
    };

    const mockAuthContext: any = {
      user: null,
      loading: false,
      signInWithGoogle: async () => {},
      logout: async () => {}
    };

    const container = dom.window.document.getElementById('root')!;
    const root = ReactDOMClient.createRoot(container);

    await act(async () => {
      root.render(
        React.createElement(
          AuthContext.Provider,
          { value: mockAuthContext },
          React.createElement(
            DataContext.Provider,
            { value: mockDataContext },
            React.createElement(SettingsView, {
              onOpenOnboarding: () => {},
              onOpenWelcome: () => {
                welcomeOpenedFromSettings = true;
              }
            })
          )
        )
      );
    });

    const viewWelcomeBtn = container.querySelector('[data-testid="view-welcome-btn"]') as HTMLButtonElement;
    assert.ok(viewWelcomeBtn, 'SettingsView must include the "View welcome" button in Profile/Settings');

    await act(async () => {
      viewWelcomeBtn.click();
    });

    assert.equal(welcomeOpenedFromSettings, true, 'Clicking "View welcome" must invoke onOpenWelcome');
    assert.equal(settingsMutated, false, 'Clicking "View welcome" must NOT mutate or reset profile settings');
    assert.equal(mealsCleared, false, 'Clicking "View welcome" must NOT clear or alter saved meals');

    let proceededToOnboarding = false;
    let dismissedToDashboard = false;

    await act(async () => {
      root.render(
        React.createElement(
          AuthContext.Provider,
          { value: mockAuthContext },
          React.createElement(WelcomeScreen, {
            isReplay: true,
            onProceedToOnboarding: () => {
              proceededToOnboarding = true;
            },
            onDismissToDashboard: () => {
              dismissedToDashboard = true;
            }
          })
        )
      );
    });

    const welcomeEl = container.querySelector('[data-testid="welcome-screen"]');
    assert.ok(welcomeEl, 'WelcomeScreen must render');
    assert.equal(
      container.querySelector('[data-testid="welcome-moving-plate"]'),
      null,
      'Old cartoon bowl illustration must be completely removed'
    );

    const heroImg = container.querySelector('[data-testid="welcome-hero-image"]') as HTMLImageElement;
    assert.ok(heroImg, 'WelcomeScreen must render the real Cameroonian meal hero image');
    assert.equal(heroImg.getAttribute('src'), WELCOME_HERO_JPG);
    assert.equal(heroImg.getAttribute('data-original-asset'), WELCOME_HERO_ORIGINAL_PNG);

    const startBtn = container.querySelector('[data-testid="welcome-start-btn"]') as HTMLButtonElement;
    assert.ok(startBtn, 'WelcomeScreen must have a clear Start button');

    await act(async () => {
      startBtn.click();
    });

    const googleBtn = container.querySelector('[data-testid="welcome-google-signin-btn"]');
    const guestBtn = container.querySelector('[data-testid="welcome-continue-guest-btn"]') as HTMLButtonElement;
    assert.ok(googleBtn, 'After clicking Start, Google sign-in option must be visible');
    assert.ok(guestBtn, 'After clicking Start, Continue as Guest option must be visible');

    // Verify EN explanatory copy on Start -> choose sign-in/guest screen
    const explainBox = container.querySelector('[data-testid="welcome-auth-choice-explanation"]');
    assert.ok(explainBox, 'Explanatory copy block must be rendered on the sign-in/guest choice screen');
    const explainTextEn = explainBox.textContent || '';
    assert.ok(
      explainTextEn.includes('enables account-based saving and sync for your account when connected'),
      'Must explain that signing in enables account-based saving/sync when connected'
    );
    assert.ok(
      explainTextEn.includes('stores data in this browser only and can be lost if browser data is cleared'),
      'Must explain that guest mode stores data in this browser and can be lost if browser data is cleared'
    );
    assert.ok(
      explainTextEn.includes('add a goal or profile for more tailored estimates, or skip anytime'),
      'Must explain that users can add an optional goal/profile for more tailored estimates and can skip'
    );
    assert.ok(
      !explainTextEn.toLowerCase().includes('owner access') &&
        !explainTextEn.toLowerCase().includes('already verified') &&
        !explainTextEn.toLowerCase().includes('server-confirmed'),
      'Must not imply owner access to private meals or that sync is already verified'
    );

    // Toggle language to French and verify FR explanatory copy
    const langToggleBtn = container.querySelector('[data-testid="welcome-lang-toggle"]') as HTMLButtonElement;
    assert.ok(langToggleBtn, 'Language toggle button must be present');
    await act(async () => {
      langToggleBtn.click();
    });

    const explainTextFr = container.querySelector('[data-testid="welcome-auth-choice-explanation"]')?.textContent || '';
    assert.ok(
      explainTextFr.includes('active la sauvegarde liée à votre compte et la synchronisation lorsque vous êtes connecté'),
      'French copy must explain account-based saving/sync when connected'
    );
    assert.ok(
      explainTextFr.includes('enregistre les données uniquement dans ce navigateur') &&
        explainTextFr.includes('effacées'),
      'French copy must explain guest browser storage and data loss if browser data is cleared'
    );
    assert.ok(
      explainTextFr.includes('ajoutez un objectif ou un profil pour des estimations plus adaptées, ou passez'),
      'French copy must explain optional goal/profile setup and skipping'
    );

    // Toggle back to English
    await act(async () => {
      langToggleBtn.click();
    });

    await act(async () => {
      dom.window.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'Escape' }));
    });
    assert.ok(
      container.querySelector('[data-testid="welcome-start-btn"]'),
      'Pressing Escape in AUTH_CHOICE step returns cleanly to INTRO step'
    );

    await act(async () => {
      (container.querySelector('[data-testid="welcome-start-btn"]') as HTMLButtonElement).click();
    });
    await act(async () => {
      (container.querySelector('[data-testid="welcome-continue-guest-btn"]') as HTMLButtonElement).click();
    });
    assert.equal(proceededToOnboarding, true, 'Choosing Continue as Guest must proceed to optional profile onboarding');

    const skipToAppBtn = container.querySelector('[data-testid="welcome-skip-to-app-btn"]') as HTMLButtonElement;
    await act(async () => {
      skipToAppBtn.click();
    });
    assert.equal(dismissedToDashboard, true, 'Dismissing welcome replay returns directly to Dashboard');
    assert.equal(settingsMutated, false, 'Replaying welcome screen must not mutate user settings');

    await act(async () => {
      root.unmount();
    });
  } finally {
    cleanup();
  }
});

test('8. Bilingual EN/FR parity for all Insights and Welcome translation keys', () => {
  const requiredNewKeys: Array<keyof typeof translations.en> = [
    'insights_time_window_today',
    'insights_time_window_week',
    'insights_catalogue_coverage',
    'insights_incomplete_data_title',
    'insights_incomplete_data_desc',
    'insights_partial_day_desc',
    'insights_catalogue_estimate_badge',
    'insights_optional_badge',
    'insights_window_7d',
    'insights_window_today',
    'insights_window_14d',
    'insights_why_seeing_this',
    'insights_avg_per_logged_day',
    'insights_logged_total_today',
    'insights_unlogged_unknown_note',
    'insights_no_rec_title',
    'insights_next_step_title',
    'welcome_badge',
    'welcome_title',
    'welcome_subtitle',
    'welcome_start_btn',
    'welcome_choose_how_to_begin',
    'welcome_continue_guest',
    'welcome_auth_explain_signin',
    'welcome_auth_explain_guest',
    'welcome_auth_explain_profile',
    'welcome_back_to_app',
    'view_welcome_btn',
    'view_welcome_desc'
  ];

  for (const key of requiredNewKeys) {
    assert.ok(
      typeof translations.en[key] === 'string' && translations.en[key].trim().length > 0,
      `English translation missing for ${key}`
    );
    assert.ok(
      typeof translations.fr[key] === 'string' && translations.fr[key].trim().length > 0,
      `French translation missing for ${key}`
    );
  }
});
