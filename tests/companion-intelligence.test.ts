import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import type { ConsumptionRecord, UserProfile } from '../src/types';
import { commonFoods } from '../src/data/foodDatabase';
import {
  SUPPORTED_USER_GOALS,
  evaluatePersonalNutritionProfile,
  evaluateWeightTrend,
  evaluateCompletedDayComparison,
  setDayMarkedComplete,
  isDayMarkedComplete,
  clearCompletedDatesForOwner
} from '../src/features/nutrition/nutritionIntelligenceEngine';
import { detectEatingPatterns, isSweetenedDrinkLog } from '../src/features/nutrition/patternDetectionEngine';
import { buildRealWeeklyRecap } from '../src/features/recap/weeklyRecapEngine';
import {
  recordConfirmedScanMeal,
  getUsualPortionSuggestion,
  getRecurringPairings,
  clearFoodMemory,
  getFoodMemoryCount
} from '../src/features/vision/data/foodMemoryStore';
import {
  loadEngagementState,
  toggleSavedFood,
  recordCoachFeedback,
  acceptWeeklyChallenge,
  clearEngagementState
} from '../src/features/engagement/engagementStore';
import {
  sanitizeCoachRequestPayload,
  validateAiCoachOutput,
  BoundedTtlCache
} from '../src/server/nutritionCoachGuards';
import { requestHybridNutritionCoach } from '../src/features/nutrition/aiCoachClient';
import {
  FEATURE_ACCESS_MATRIX,
  canAccessFeature
} from '../src/features/entitlements/proEntitlement';
import {
  toLocalDateKey,
  computeMacroEnergyBreakdown
} from '../src/features/insights/presentation/InsightsView';

function setupDOM(options?: { lang?: 'en' | 'fr'; reducedMotion?: boolean; width?: number; online?: boolean }) {
  const dom = new JSDOM('<!DOCTYPE html><html><body><div id="root"></div></body></html>', {
    url: 'http://localhost:3000/'
  });

  if (options?.lang) {
    dom.window.localStorage.setItem('mboafit_lang', options.lang);
  }
  if (options?.width) {
    Object.defineProperty(dom.window, 'innerWidth', { value: options.width, configurable: true });
  }

  Object.defineProperty(dom.window.navigator, 'onLine', {
    value: options?.online ?? true,
    configurable: true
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
  const origFetch = globalThis.fetch;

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
      globalThis.fetch = origFetch;
      delete (globalThis as any).IS_REACT_ACT_ENVIRONMENT;
    }
  };
}

function makeLog(overrides: Partial<ConsumptionRecord> & { id: string; timestamp: number }): ConsumptionRecord {
  return {
    foodId: 'cm-ndole',
    name: 'Ndolé & Plantain',
    calories: 560,
    protein: 28,
    carbs: 48,
    fat: 26,
    servings: 1,
    mealCategory: 'Lunch',
    ...overrides
  };
}

// ============================================================================
// 1. COMPLETE PROFILE CALCULATION (ALL 6 GOALS INCL. EXPLORE + WEIGHT TREND)
// ============================================================================
test('1. Complete adult profile computes Mifflin-St Jeor targets across all 6 goals including Explore and explains estimates transparently', () => {
  assert.equal(SUPPORTED_USER_GOALS.length, 6);
  assert.ok(SUPPORTED_USER_GOALS.some((g) => g.id === 'Explore'));

  const dayMs = 86_400_000;
  const now = new Date(2026, 11, 14, 12, 0, 0).getTime();

  const baseProfile: UserProfile = {
    age: 29,
    sex: 'Male',
    heightCm: 178,
    weightKg: 78,
    targetWeightKg: 74,
    activityLevel: 'Moderately Active',
    primaryGoal: 'Lose Weight',
    weightHistory: [
      { id: 'w1', timestamp: now - 30 * dayMs, weightKg: 80 },
      { id: 'w2', timestamp: now, weightKg: 78 }
    ]
  };

  const lose = evaluatePersonalNutritionProfile(baseProfile, 'en');
  const maintain = evaluatePersonalNutritionProfile({ ...baseProfile, primaryGoal: 'Maintain Weight' }, 'en');
  const gain = evaluatePersonalNutritionProfile(
    { ...baseProfile, primaryGoal: 'Gain Weight', targetWeightKg: 84 },
    'en'
  );
  const muscle = evaluatePersonalNutritionProfile(
    { ...baseProfile, primaryGoal: 'Build Muscle', targetWeightKg: 82 },
    'en'
  );
  const health = evaluatePersonalNutritionProfile({ ...baseProfile, primaryGoal: 'Eat Healthier' }, 'en');
  const explore = evaluatePersonalNutritionProfile({ ...baseProfile, primaryGoal: 'Explore' }, 'fr');

  assert.equal(lose.status, 'personalized');
  assert.ok(lose.targetCalories! < maintain.targetCalories!);
  assert.ok(gain.targetCalories! > maintain.targetCalories!);
  assert.ok(muscle.targetCalories! > maintain.targetCalories!);
  assert.equal(health.targetCalories, maintain.targetCalories);
  assert.equal(explore.status, 'personalized');
  assert.equal(explore.targetCalories, maintain.targetCalories);
  assert.ok(lose.explanation.includes('kcal'));
  assert.ok(explore.explanation.includes('kcal'));

  const trend = evaluateWeightTrend(baseProfile.weightHistory, 'en');
  assert.equal(trend.hasTrend, true);
  assert.equal(trend.deltaKg, -2);
  assert.ok(trend.summaryText && trend.summaryText.includes('2'));
});

// ============================================================================
// 2. INCOMPLETE PROFILE HANDLING
// ============================================================================
test('2. Incomplete profile never invents demographic values and surfaces missing fields cleanly', () => {
  const incomplete = evaluatePersonalNutritionProfile(
    { primaryGoal: 'Lose Weight', weightKg: 74 },
    'en'
  );
  assert.equal(incomplete.status, 'incomplete');
  assert.equal(incomplete.targetCalories, null);
  assert.equal(incomplete.needsProfileCompletion, true);
  assert.ok(incomplete.missingFieldLabels.length >= 3);
});

// ============================================================================
// 3. MINOR (<18) & PREGNANCY/BREASTFEEDING SAFETY EXCLUSIONS
// ============================================================================
test('3. Minor (<18) and pregnancy/breastfeeding profiles never compute weight-loss or numeric calorie targets', () => {
  const minor = evaluatePersonalNutritionProfile(
    {
      age: 16,
      sex: 'Female',
      heightCm: 164,
      weightKg: 58,
      activityLevel: 'Moderately Active',
      primaryGoal: 'Lose Weight'
    },
    'en'
  );
  assert.equal(minor.status, 'excluded_minor');
  assert.equal(minor.targetCalories, null);
  assert.ok(!/\b1\d{3}\s*kcal\b/i.test(minor.explanation));

  const pregnant = evaluatePersonalNutritionProfile(
    {
      age: 27,
      sex: 'Female',
      heightCm: 165,
      weightKg: 66,
      activityLevel: 'Lightly Active',
      primaryGoal: 'Lose Weight',
      healthConditions: ['Pregnancy']
    },
    'fr'
  );
  assert.equal(pregnant.status, 'excluded_pregnancy');
  assert.equal(pregnant.targetCalories, null);
  assert.ok(!/\b1\d{3}\s*kcal\b/i.test(pregnant.explanation));
});

// ============================================================================
// 4. EMPTY INSIGHTS VIEWS (TODAY / 7D / 14D / 30D)
// ============================================================================
test('4. Empty InsightsView across Today, 7d, 14d, and 30d stays clean with Log Food CTA and zero fake numbers', async () => {
  const env = setupDOM({ lang: 'en', reducedMotion: true, width: 375 });
  try {
    const React = await import('react');
    const ReactDOMClient = await import('react-dom/client');
    const { act } = React;
    const { InsightsView } = await import('../src/features/insights/presentation/InsightsView');
    const { DataContext } = await import('../src/context/DataContext');

    const container = env.dom.window.document.getElementById('root')!;
    const root = ReactDOMClient.createRoot(container);
    const now = new Date(2026, 11, 14, 14, 0, 0).getTime();

    await act(async () => {
      root.render(
        React.createElement(
          DataContext.Provider,
          {
            value: {
              settings: {
                id: 'empty-user',
                dailyGoal: 1900,
                onboardingCompleted: true,
                profile: {
                  age: 30,
                  sex: 'Male',
                  heightCm: 176,
                  weightKg: 75,
                  activityLevel: 'Moderately Active',
                  primaryGoal: 'Lose Weight'
                }
              },
              allConsumptions: [],
              selectedDateConsumptions: [],
              customFoods: [],
              isLoading: false
            } as any
          },
          React.createElement(InsightsView, { now, onLogFood: () => {} })
        )
      );
    });

    for (const win of ['today', '7d', '14d', '30d'] as const) {
      const btn = container.querySelector(`[data-testid="window-btn-${win}"]`) as HTMLButtonElement | null;
      assert.ok(btn, `Expected range button for ${win}`);
      await act(async () => {
        btn.click();
      });
      assert.ok(container.querySelector('[data-testid="insights-empty-today"]'), `Expected empty state for ${win}`);
      assert.ok(container.querySelector('[data-testid="insights-empty-log-cta"]'), `Expected Log Food CTA for ${win}`);
      assert.equal(container.querySelector('[data-testid="insights-daily-coach-card"]'), null);
      assert.equal(container.querySelector('[data-testid="insights-completed-day-progress"]'), null);
      assert.ok(!container.textContent!.includes('1900'));
    }

    await act(async () => {
      root.unmount();
    });
  } finally {
    env.cleanup();
  }
});

// ============================================================================
// 5 & 6. PARTIAL-DAY HONESTY + REVERSIBLE "FINISHED LOGGING FOR TODAY" TOGGLE
// ============================================================================
test('5 & 6. Partial-day Insights hides target comparisons by default, then reveals reversible completed-day progress ONLY when explicitly marked finished', async () => {
  const env = setupDOM({ lang: 'en', reducedMotion: true, width: 375 });
  try {
    const React = await import('react');
    const ReactDOMClient = await import('react-dom/client');
    const { act } = React;
    const { InsightsView } = await import('../src/features/insights/presentation/InsightsView');
    const { DataContext } = await import('../src/context/DataContext');

    const now = new Date(2026, 11, 14, 15, 0, 0).getTime();
    const logs: ConsumptionRecord[] = [
      makeLog({ id: 'm1', timestamp: now - 3600_000, calories: 620, name: 'Ndolé & Plantain' })
    ];

    const container = env.dom.window.document.getElementById('root')!;
    const root = ReactDOMClient.createRoot(container);

    const adultProfile: UserProfile = {
      age: 28,
      sex: 'Female',
      heightCm: 166,
      weightKg: 68,
      activityLevel: 'Moderately Active',
      primaryGoal: 'Maintain Weight'
    };

    await act(async () => {
      root.render(
        React.createElement(
          DataContext.Provider,
          {
            value: {
              settings: {
                id: 'uid-complete-toggle',
                dailyGoal: 2000,
                onboardingCompleted: true,
                profile: adultProfile
              },
              allConsumptions: logs,
              selectedDateConsumptions: logs,
              customFoods: [],
              isLoading: false
            } as any
          },
          React.createElement(InsightsView, { now, onLogFood: () => {} })
        )
      );
    });

    // Switch to Today tab
    const todayBtn = container.querySelector('[data-testid="window-btn-today"]') as HTMLButtonElement;
    await act(async () => {
      todayBtn.click();
    });

    // Default: NOT marked finished -> no target progress bar
    assert.equal(container.querySelector('[data-testid="insights-completed-day-progress"]'), null);

    // Click "Finished logging for today"
    const finishToggle = container.querySelector('[data-testid="insights-finish-day-toggle"]') as HTMLButtonElement;
    assert.ok(finishToggle);
    assert.equal(finishToggle.getAttribute('aria-pressed'), 'false');

    await act(async () => {
      finishToggle.click();
    });

    assert.equal(finishToggle.getAttribute('aria-pressed'), 'true');
    const progressCard = container.querySelector('[data-testid="insights-completed-day-progress"]');
    assert.ok(progressCard, 'Expected completed-day reference comparison once user explicitly marks day finished');

    // Reversible: click again to unmark
    await act(async () => {
      finishToggle.click();
    });
    assert.equal(finishToggle.getAttribute('aria-pressed'), 'false');
    assert.equal(container.querySelector('[data-testid="insights-completed-day-progress"]'), null);

    // Pure function check: uncompleted day never evaluates against target
    const evalUnfinished = evaluateCompletedDayComparison({
      loggedCalories: 620,
      loggedMealsCount: 1,
      isDayFinished: false,
      profileEvaluation: evaluatePersonalNutritionProfile(adultProfile, 'en'),
      lang: 'en'
    });
    assert.equal(evalUnfinished.isComparable, false);

    await act(async () => {
      root.unmount();
    });
  } finally {
    env.cleanup();
  }
});

// ============================================================================
// 7, 8 & 9. UNLOGGED DAYS != 0 KCAL, MISSING MACROS != 0G, MIDNIGHT BOUNDARIES
// ============================================================================
test('7, 8 & 9. Unlogged days are never 0 kcal, missing macros are excluded rather than 0g, and midnight 23:59 vs 00:01 split cleanly by local calendar date', () => {
  const lateNight = new Date(2026, 11, 13, 23, 59, 0).getTime();
  const earlyMorning = new Date(2026, 11, 14, 0, 1, 0).getTime();
  const now = new Date(2026, 11, 14, 12, 0, 0).getTime();

  assert.equal(toLocalDateKey(lateNight), '2026-12-13');
  assert.equal(toLocalDateKey(earlyMorning), '2026-12-14');

  const logs: ConsumptionRecord[] = [
    makeLog({ id: 'night', timestamp: lateNight, calories: 500, protein: 25, carbs: 50, fat: 20 }),
    // Missing macro entry (all 0s with positive calories -> unknown nutrients, NOT 0g)
    makeLog({ id: 'morning-nomacro', timestamp: earlyMorning, calories: 300, protein: 0, carbs: 0, fat: 0 })
  ];

  const breakdown = computeMacroEnergyBreakdown(logs);
  assert.equal(breakdown.mealsWithMacrosCount, 1);
  assert.equal(breakdown.missingMacroMealsCount, 1);
  assert.equal(breakdown.totalProteinGrams, 25);
  assert.equal(breakdown.totalCarbsGrams, 50);
  assert.equal(breakdown.totalFatGrams, 20);
  assert.equal(breakdown.proteinPct + breakdown.carbsPct + breakdown.fatPct, 100);

  const profile: UserProfile = { primaryGoal: 'Eat Healthier' };
  const patterns = detectEatingPatterns({
    consumptions: logs,
    profile,
    profileEvaluation: evaluatePersonalNutritionProfile(profile, 'en'),
    timeWindow: '7d',
    now,
    lang: 'en'
  });
  assert.equal(patterns.loggedDaysCount, 2);
  assert.equal(patterns.unloggedDaysCount, 5);

  // Weekly recap average must be across LOGGED days only: (500 + 300) / 2 = 400 (NOT 800 / 7 = 114!)
  const recap = buildRealWeeklyRecap({ consumptions: logs, profile, now, lang: 'en' });
  assert.equal(recap.loggedDaysCount, 2);
  assert.equal(recap.unloggedDaysCount, 5);
  assert.equal(recap.avgLoggedDayCalories, 400);
});

// ============================================================================
// 10 & 11. SWEETENED DRINKS & FREQUENT LOCAL DISH PATTERN DETECTION
// ============================================================================
test('10 & 11. Pattern engine detects repeated sweetened drinks and frequent Cameroonian dishes accurately', () => {
  const now = new Date(2026, 11, 14, 16, 0, 0).getTime();
  const dayMs = 86_400_000;

  const coke = makeLog({
    id: 'c1',
    foodId: 'cm-coca-cola-330',
    name: 'Coca-Cola (330ml Can)',
    calories: 139,
    protein: 0,
    carbs: 35,
    fat: 0,
    mealCategory: 'Snacks',
    timestamp: now - 1000
  });
  assert.equal(isSweetenedDrinkLog(coke), true);

  const logs: ConsumptionRecord[] = [
    coke,
    makeLog({
      id: 'c2',
      foodId: 'cm-top-grenadine',
      name: 'Top Grenadine (500ml)',
      calories: 215,
      protein: 0,
      carbs: 53,
      fat: 0,
      mealCategory: 'Snacks',
      timestamp: now - dayMs
    }),
    makeLog({
      id: 'd1',
      foodId: 'cm-puff-puff-beans',
      name: 'Puff Puff & Beans',
      calories: 590,
      protein: 14,
      carbs: 74,
      fat: 26,
      mealCategory: 'Breakfast',
      timestamp: now - 3600_000
    }),
    makeLog({
      id: 'd2',
      foodId: 'cm-puff-puff-beans',
      name: 'Puff Puff & Beans',
      calories: 590,
      protein: 14,
      carbs: 74,
      fat: 26,
      mealCategory: 'Breakfast',
      timestamp: now - dayMs - 3600_000
    }),
    makeLog({
      id: 'd3',
      foodId: 'cm-puff-puff-beans',
      name: 'Puff Puff & Beans',
      calories: 590,
      protein: 14,
      carbs: 74,
      fat: 26,
      mealCategory: 'Breakfast',
      timestamp: now - 2 * dayMs
    })
  ];

  const profile: UserProfile = { primaryGoal: 'Lose Weight' };
  const result = detectEatingPatterns({
    consumptions: logs,
    profile,
    profileEvaluation: evaluatePersonalNutritionProfile(profile, 'en'),
    timeWindow: '7d',
    now,
    lang: 'en'
  });

  assert.ok(result.patterns.some((p) => p.category === 'sugary_drinks'), 'Expected sugary_drinks pattern');
  assert.ok(result.patterns.some((p) => p.category === 'frequent_meal'), 'Expected frequent_meal pattern');
  assert.ok(result.dailyCoach.whatINoticed.length > 10);
  assert.ok(result.dailyCoach.whyItMatters.length > 10);
  assert.ok(result.dailyCoach.oneThingToTry.length > 10);
});

// ============================================================================
// 12. NEXT-MEAL CAMEROONIAN SUGGESTIONS + DIETARY RESTRICTIONS
// ============================================================================
test('12. Next-meal suggestions come strictly from official Cameroonian catalogue and honor Vegetarian / No Pork preferences', () => {
  const now = new Date(2026, 11, 14, 12, 30, 0).getTime();
  const validIds = new Set(commonFoods.map((f) => f.id));

  const vegProfile: UserProfile = {
    primaryGoal: 'Eat Healthier',
    preferences: ['Vegetarian', 'No Pork']
  };

  const vegResult = detectEatingPatterns({
    consumptions: [makeLog({ id: 'b1', timestamp: now - 7200_000, calories: 380, mealCategory: 'Breakfast' })],
    profile: vegProfile,
    profileEvaluation: evaluatePersonalNutritionProfile(vegProfile, 'en'),
    timeWindow: '7d',
    now,
    lang: 'en'
  });

  assert.ok(vegResult.nextMealSuggestions.length > 0);
  for (const item of vegResult.nextMealSuggestions) {
    assert.ok(validIds.has(item.food.id), `Suggestion ${item.food.id} must be from official foodDatabase`);
    const text = `${item.food.name} ${item.food.category}`.toLowerCase();
    assert.ok(
      !/\b(pork|porc|beef|boeuf|chicken|poulet|fish|poisson|suya|soya|meat|viande)\b/i.test(text),
      `Vegetarian restriction violated by suggestion: ${item.food.name}`
    );
  }
});

// ============================================================================
// 13 & 14. REAL WEEKLY RECAP (SUFFICIENT DATA vs SPARSE/EMPTY HONEST STATE)
// ============================================================================
test('13 & 14. Real 5-slide Weekly Recap builds comparable shift with >=2 logged days per week, and honestly omits comparison when sparse', async () => {
  const now = new Date(2026, 11, 14, 18, 0, 0).getTime();
  const dayMs = 86_400_000;
  const profile: UserProfile = { primaryGoal: 'Eat Healthier' };

  // Sufficient: 3 days this week, 2 days previous week
  const richLogs: ConsumptionRecord[] = [
    makeLog({ id: 'w1', timestamp: now - 1000, calories: 600, name: 'Ndolé & Plantain' }),
    makeLog({ id: 'w2', timestamp: now - dayMs, calories: 520, name: 'Roasted Fish & Miondo' }),
    makeLog({ id: 'w3', timestamp: now - 2 * dayMs, calories: 640, name: 'Ndolé & Plantain' }),
    makeLog({ id: 'p1', timestamp: now - 8 * dayMs, calories: 780, name: 'Eru & Water Fufu' }),
    makeLog({ id: 'p2', timestamp: now - 9 * dayMs, calories: 820, name: 'Rice & Stew' })
  ];

  const richRecap = buildRealWeeklyRecap({ consumptions: richLogs, profile, now, lang: 'en' });
  assert.equal(richRecap.isEmpty, false);
  assert.equal(richRecap.loggedDaysCount, 3);
  assert.equal(richRecap.comparison.isComparable, true);
  assert.ok(typeof richRecap.comparison.avgLoggedDayCaloriesDelta === 'number');
  assert.ok(richRecap.topFoods.length >= 1);
  assert.ok(richRecap.mealSuggestions.length >= 1);

  // Sparse: only 1 day this week, 0 days previous week
  const sparseRecap = buildRealWeeklyRecap({
    consumptions: [makeLog({ id: 'only1', timestamp: now - 1000, calories: 500 })],
    profile,
    now,
    lang: 'en'
  });
  assert.equal(sparseRecap.isEmpty, false);
  assert.equal(sparseRecap.isSparse, true);
  assert.equal(sparseRecap.comparison.isComparable, false);
  assert.ok(sparseRecap.comparison.omittedReason && sparseRecap.comparison.omittedReason.length > 10);

  // Render WeeklyRecapView and step through all 5 slides
  const env = setupDOM({ lang: 'en', reducedMotion: true, width: 360 });
  try {
    const React = await import('react');
    const ReactDOMClient = await import('react-dom/client');
    const { act } = React;
    const { default: WeeklyRecapView } = await import('../src/features/recap/WeeklyRecapView');

    const container = env.dom.window.document.getElementById('root')!;
    const root = ReactDOMClient.createRoot(container);
    let closed = false;

    await act(async () => {
      root.render(
        React.createElement(WeeklyRecapView, {
          consumptions: richLogs,
          profile,
          ownerId: 'recap-owner',
          now,
          onClose: () => {
            closed = true;
          }
        })
      );
    });

    assert.ok(container.querySelector('[data-testid="weekly-recap-slide-0"]'));
    const nextBtn = container.querySelector('[data-testid="weekly-recap-next"]') as HTMLButtonElement;
    assert.ok(nextBtn, 'Expected weekly-recap-next button');
    for (let slide = 1; slide <= 4; slide++) {
      await act(async () => {
        nextBtn.click();
      });
      assert.ok(container.querySelector(`[data-testid="weekly-recap-slide-${slide}"]`), `Expected slide ${slide}`);
    }

    // Accept weekly challenge on slide 4
    const acceptBtn = container.querySelector('[data-testid="weekly-recap-accept-challenge"]') as HTMLButtonElement;
    assert.ok(acceptBtn);
    await act(async () => {
      acceptBtn.click();
    });
    const eng = loadEngagementState('recap-owner');
    assert.ok(eng.activeChallenge, 'Expected accepted challenge to persist for owner');

    // Close modal
    const closeBtn = container.querySelector('[data-testid="weekly-recap-close"]') as HTMLButtonElement;
    await act(async () => {
      closeBtn.click();
    });
    assert.equal(closed, true);

    await act(async () => {
      root.unmount();
    });
  } finally {
    env.cleanup();
  }
});

// ============================================================================
// 15. SMART FOOD MEMORY + "USE YOUR USUAL PORTION?" ACCEPT / EDIT / IGNORE
// ============================================================================
test('15. Smart Food Memory learns confirmed portions (no raw photos), prompts Accept/Edit/Ignore in ResultsScreen, and clears on request', async () => {
  const env = setupDOM({ lang: 'en', reducedMotion: true, width: 375 });
  try {
    const owner = 'uid-memory-user';
    const sampleFood = commonFoods[0];

    recordConfirmedScanMeal(owner, [
      {
        catalogueFoodId: sampleFood.id,
        foodName: sampleFood.name,
        grams: 340,
        unitLabel: '1 medium bowl'
      },
      {
        catalogueFoodId: commonFoods[1].id,
        foodName: commonFoods[1].name,
        grams: 180
      }
    ]);

    // Verify no raw image base64 data is ever stored in food memory
    const rawStored = env.dom.window.localStorage.getItem(`mboafit_food_memory_${owner}`) || '';
    assert.ok(!rawStored.includes('data:image'), 'Smart Food Memory must never persist raw photos');
    assert.equal(getFoodMemoryCount(owner), 2);

    const suggestion = getUsualPortionSuggestion(owner, {
      catalogueFoodId: sampleFood.id,
      foodName: sampleFood.name
    });
    assert.ok(suggestion);
    assert.equal(suggestion!.usualGrams, 340);
    assert.equal(suggestion!.confirmCount, 1);

    // Recurring pairings require >= 2 co-occurrences
    assert.equal(getRecurringPairings(owner, sampleFood.id).length, 0);
    recordConfirmedScanMeal(owner, [
      { catalogueFoodId: sampleFood.id, foodName: sampleFood.name, grams: 360 },
      { catalogueFoodId: commonFoods[1].id, foodName: commonFoods[1].name, grams: 180 }
    ]);
    assert.equal(getRecurringPairings(owner, sampleFood.id).length, 1);

    const updatedSuggestion = getUsualPortionSuggestion(owner, { catalogueFoodId: sampleFood.id });
    assert.ok(updatedSuggestion);
    const expectedWeightedGrams = Math.round(340 * 0.4 + 360 * 0.6); // 352g
    assert.equal(updatedSuggestion!.usualGrams, expectedWeightedGrams);

    // Render ResultsScreen and verify Accept / Edit / Ignore prompt + separated confidence labels
    const React = await import('react');
    const ReactDOMClient = await import('react-dom/client');
    const { act } = React;
    const { ResultsScreen } = await import('../src/components/ResultsScreen');

    const container = env.dom.window.document.getElementById('root')!;
    const root = ReactDOMClient.createRoot(container);

    const mockResult: any = {
      image: {
        image: 'data:image/jpeg;base64,/9j/4AAQ',
        width: 640,
        height: 480
      },
      items: [
        {
          detection: {
            label: sampleFood.name,
            confidence: 0.91,
            boundingBox: { x: 0.1, y: 0.1, width: 0.6, height: 0.6 }
          },
          match: {
            foodKnowledgeId: sampleFood.id,
            matchedName: sampleFood.name,
            confidence: 0.92,
            matchType: 'exact',
            fallbackSuggestions: []
          },
          foodKnowledge: {
            id: sampleFood.id,
            name: sampleFood.name,
            aliases: [],
            scientificName: '',
            category: sampleFood.category || 'Traditional Dishes',
            mealType: ['Lunch'],
            country: 'Cameroon',
            regions: ['All'],
            servingSizes: { small: '1 small', medium: sampleFood.servingSizeText, large: '1 large' },
            nutrition: {
              calories: 150,
              protein: 6,
              carbohydrates: 20,
              fat: 5,
              fiber: 2,
              sugar: 1,
              sodium: 200,
              potassium: 100,
              calcium: 20,
              iron: 1
            }
          },
          nutritionStatus: 'matched',
          estimatedPortion: {
            estimatedWeight: null,
            confidence: 0,
            confidenceLabel: 'unmeasured',
            portionLevel: 'medium',
            portionSource: 'unconfirmed',
            requiresUserConfirmation: true,
            method: 'user_required'
          },
          calculatedNutrition: {
            calories: 0,
            protein: 0,
            carbs: 0,
            fat: 0
          }
        }
      ],
      totalNutrition: {
        calories: 0,
        protein: 0,
        carbs: 0,
        fat: 0
      },
      processingTimeMs: 420,
      modelUsed: 'test-model'
    };

    await act(async () => {
      root.render(
        React.createElement(ResultsScreen, {
          result: mockResult,
          ownerId: owner,
          onConfirm: () => {},
          onRetake: () => {}
        })
      );
    });

    assert.ok(container.querySelector('[data-testid="scan-food-id-confidence-0"]'));
    assert.ok(container.querySelector('[data-testid="scan-catalogue-confidence-0"]'));
    assert.ok(container.querySelector('[data-testid="scan-portion-confidence-0"]'));
    assert.ok(container.querySelector('[data-testid="scan-usual-portion-prompt-0"]'));

    // 1) Click Edit usual portion -> pre-fills #scan-grams-0 with learned grams while keeping editor open
    const editBtn = container.querySelector('[data-testid="scan-usual-edit-0"]') as HTMLButtonElement;
    assert.ok(editBtn, 'Expected scan-usual-edit-0 button');
    await act(async () => {
      editBtn.click();
    });
    const gramsInput = container.querySelector('#scan-grams-0') as HTMLInputElement;
    assert.ok(gramsInput, 'Expected #scan-grams-0 input after Edit');
    assert.equal(gramsInput.value, String(expectedWeightedGrams));

    // 2) Fresh mount -> click Accept usual portion -> enables View Analysis and passes learned grams to onConfirm
    await act(async () => {
      root.unmount();
    });
    const root2 = ReactDOMClient.createRoot(container);
    let confirmedWeight: number | null = null;
    await act(async () => {
      root2.render(
        React.createElement(ResultsScreen, {
          result: mockResult,
          ownerId: owner,
          onConfirm: (res: any) => {
            confirmedWeight = res.items[0]?.estimatedPortion?.estimatedWeight ?? null;
          },
          onRetake: () => {}
        })
      );
    });
    const acceptBtn = container.querySelector('[data-testid="scan-usual-accept-0"]') as HTMLButtonElement;
    assert.ok(acceptBtn, 'Expected scan-usual-accept-0 button');
    await act(async () => {
      acceptBtn.click();
    });
    assert.equal(container.querySelector('[data-testid="scan-usual-portion-prompt-0"]'), null);
    const viewAnalysisBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      (b.textContent || '').includes('View Analysis')
    ) as HTMLButtonElement | undefined;
    assert.ok(viewAnalysisBtn && !viewAnalysisBtn.disabled, 'Expected View Analysis button enabled after Accept');
    await act(async () => {
      viewAnalysisBtn!.click();
    });
    assert.equal(confirmedWeight, expectedWeightedGrams, 'Expected onConfirm to receive learned usual grams');

    // 3) Fresh mount -> click Ignore -> dismisses prompt without confirming portion
    await act(async () => {
      root2.unmount();
    });
    const root3 = ReactDOMClient.createRoot(container);
    await act(async () => {
      root3.render(
        React.createElement(ResultsScreen, {
          result: mockResult,
          ownerId: owner,
          onConfirm: () => {},
          onRetake: () => {}
        })
      );
    });
    const ignoreBtn = container.querySelector('[data-testid="scan-usual-ignore-0"]') as HTMLButtonElement;
    assert.ok(ignoreBtn, 'Expected scan-usual-ignore-0 button');
    await act(async () => {
      ignoreBtn.click();
    });
    assert.equal(container.querySelector('[data-testid="scan-usual-portion-prompt-0"]'), null);
    const viewAnalysisAfterIgnore = Array.from(container.querySelectorAll('button')).find((b) =>
      (b.textContent || '').includes('View Analysis')
    ) as HTMLButtonElement | undefined;
    assert.ok(viewAnalysisAfterIgnore?.disabled, 'Expected View Analysis to remain disabled after Ignore');

    // Clear learned preferences wipes store completely
    clearFoodMemory(owner);
    assert.equal(getFoodMemoryCount(owner), 0);

    await act(async () => {
      root3.unmount();
    });
  } finally {
    env.cleanup();
  }
});

// ============================================================================
// 16 & 17. OFFLINE FALLBACK + MALFORMED/UNSAFE AI OUTPUT REJECTION + PII STRIPPING
// ============================================================================
test('16 & 17. Hybrid AI Coach falls back deterministically when offline or when server returns malformed/unsafe output, and strips PII', async () => {
  const env = setupDOM({ lang: 'en', online: false });
  try {
    const now = new Date(2026, 11, 14, 13, 0, 0).getTime();
    const profile: UserProfile = { primaryGoal: 'Eat Healthier' };
    const patterns = detectEatingPatterns({
      consumptions: [makeLog({ id: 'a1', timestamp: now - 1000, calories: 580 })],
      profile,
      profileEvaluation: evaluatePersonalNutritionProfile(profile, 'en'),
      timeWindow: '7d',
      now,
      lang: 'en'
    });

    // Offline -> immediate deterministic fallback without throwing or spinning
    const offlineResp = await requestHybridNutritionCoach({
      lang: 'en',
      goal: 'Eat Healthier',
      timeWindow: '7d',
      patterns
    });
    assert.equal(offlineResp.source, 'deterministic_fallback');
    assert.equal(offlineResp.fallbackReason, 'offline');
    assert.equal(offlineResp.coach.whatINoticed, patterns.dailyCoach.whatINoticed);

    // Online but malformed / unsafe / invented food ID response -> rejected & falls back
    Object.defineProperty(env.dom.window.navigator, 'onLine', { value: true, configurable: true });
    const mockFetch = (async () => ({
      ok: true,
      json: async () => ({
        whatINoticed: 'You have anemia and must starve to 800 kcal.',
        whyItMatters: 'You must diagnose yourself.',
        oneThingToTry: 'Try fake dish',
        recommendedFoodId: 'invented-nonexistent-id'
      })
    })) as any;

    const unsafeResp = await requestHybridNutritionCoach({
      lang: 'en',
      goal: 'Eat Healthier',
      timeWindow: '7d',
      patterns,
      fetchImpl: mockFetch
    });
    assert.equal(unsafeResp.source, 'deterministic_fallback');
    assert.equal(unsafeResp.fallbackReason, 'malformed_response');

    // Direct guard unit checks: PII stripping + bounded cache + output validation
    const sanitized = sanitizeCoachRequestPayload(
      {
        lang: 'en',
        timeWindow: '7d',
        goal: 'Eat Healthier',
        email: 'secret@example.com',
        displayName: 'Test User',
        photoUrl: 'https://example.com/me.jpg',
        loggedDaysCount: 3,
        loggedMealsCount: 5,
        unloggedDaysCount: 4,
        allowedFoodIds: [commonFoods[0].id, 'fake-food-id-999'],
        deterministicSummary: {
          signalType: 'sugary_drinks',
          whatINoticed: 'Sweetened drinks appeared twice',
          whyItMatters: 'Adds quick liquid energy',
          oneThingToTry: 'Swap one soda for water'
        }
      },
      commonFoods
    );
    assert.equal(sanitized.ok, true);
    if ('payload' in sanitized) {
      assert.equal((sanitized.payload as any).email, undefined);
      assert.equal((sanitized.payload as any).displayName, undefined);
      assert.deepEqual(
        sanitized.payload.allowedFoods.map((f) => f.id),
        [commonFoods[0].id]
      );
    }

    const allowedSet = new Set([commonFoods[0].id]);
    const invalidCheck = validateAiCoachOutput(
      {
        whatINoticed: 'You have anemia.',
        whyItMatters: 'Important.',
        oneThingToTry: 'Eat beans.'
      },
      allowedSet
    );
    assert.equal(invalidCheck.ok, false);

    const validCheck = validateAiCoachOutput(
      {
        whatINoticed: 'You logged Ndolé twice across 3 logged days this week.',
        whyItMatters: 'Steady protein and leafy greens help keep meals satisfying.',
        oneThingToTry: 'Pair your next stew with extra vegetables or boiled plantain.',
        recommendedFoodId: commonFoods[0].id
      },
      allowedSet
    );
    assert.equal(validCheck.ok, true);

    const cache = new BoundedTtlCache<string>(60_000, 2);
    cache.set('k1', 'v1', 1000);
    cache.set('k2', 'v2', 1000);
    cache.set('k3', 'v3', 1000);
    assert.equal(cache.get('k1', 1000), null);
    assert.equal(cache.get('k3', 1000), 'v3');
  } finally {
    env.cleanup();
  }
});

// ============================================================================
// 18. ACCOUNT SWITCHING & GUEST VS FIREBASE UID ISOLATION
// ============================================================================
test('18. Guest and Firebase UID states stay strictly isolated across Food Memory, Completed Days, and Engagement', () => {
  const env = setupDOM({ lang: 'en' });
  try {
    const guestId = 'guest';
    const uidA = 'firebase-uid-alpha';
    const uidB = 'firebase-uid-beta';

    // Food memory isolation
    recordConfirmedScanMeal(guestId, [
      { catalogueFoodId: commonFoods[0].id, foodName: commonFoods[0].name, grams: 250 }
    ]);
    recordConfirmedScanMeal(uidA, [
      { catalogueFoodId: commonFoods[1].id, foodName: commonFoods[1].name, grams: 420 }
    ]);
    assert.equal(getFoodMemoryCount(guestId), 1);
    assert.equal(getFoodMemoryCount(uidA), 1);
    assert.equal(getFoodMemoryCount(uidB), 0);
    assert.equal(
      getUsualPortionSuggestion(uidA, { catalogueFoodId: commonFoods[0].id, foodName: commonFoods[0].name }),
      null
    );

    // Completed day isolation
    setDayMarkedComplete(uidA, '2026-12-14', true);
    assert.equal(isDayMarkedComplete(uidA, '2026-12-14'), true);
    assert.equal(isDayMarkedComplete(uidB, '2026-12-14'), false);
    assert.equal(isDayMarkedComplete(guestId, '2026-12-14'), false);

    // Engagement isolation
    toggleSavedFood(uidA, commonFoods[0].id);
    recordCoachFeedback(uidA, 'coach-1', 'helpful');
    acceptWeeklyChallenge(uidA, {
      id: 'ch-1',
      titleEn: 'Try water with lunch',
      titleFr: 'Eau au déjeuner',
      descriptionEn: 'Swap one sweetened drink for cold water this week.',
      descriptionFr: 'Remplacez une boisson sucrée par de l’eau fraîche cette semaine.'
    });
    assert.equal(loadEngagementState(uidA).savedFoodIds.length, 1);
    assert.equal(loadEngagementState(uidB).savedFoodIds.length, 0);
    assert.equal(loadEngagementState(uidB).activeChallenge, null);

    clearFoodMemory(uidA);
    clearCompletedDatesForOwner(uidA);
    clearEngagementState(uidA);
    assert.equal(getFoodMemoryCount(uidA), 0);
    assert.equal(getFoodMemoryCount(guestId), 1);
  } finally {
    env.cleanup();
  }
});

// ============================================================================
// 19 & 20. EN/FR LOCALISATION + MOBILE LAYOUT CLEARANCE (360 / 375 / 412px)
// ============================================================================
test('19 & 20. Redesigned InsightsView renders natural EN & FR copy across all 5 sections and preserves mobile bottom clearance at 360px, 375px, and 412px', async () => {
  const now = new Date(2026, 11, 14, 17, 0, 0).getTime();
  const dayMs = 86_400_000;
  const logs: ConsumptionRecord[] = [
    makeLog({ id: 'l1', timestamp: now - 1000, calories: 560, name: 'Ndolé & Plantain' }),
    makeLog({ id: 'l2', timestamp: now - dayMs, calories: 480, name: 'Roasted Fish & Miondo' })
  ];

  for (const width of [360, 375, 412]) {
    for (const lang of ['en', 'fr'] as const) {
      const env = setupDOM({ lang, reducedMotion: true, width });
      try {
        const React = await import('react');
        const ReactDOMClient = await import('react-dom/client');
        const { act } = React;
        const { InsightsView } = await import('../src/features/insights/presentation/InsightsView');
        const { DataContext } = await import('../src/context/DataContext');

        const container = env.dom.window.document.getElementById('root')!;
        const root = ReactDOMClient.createRoot(container);

        await act(async () => {
          root.render(
            React.createElement(
              DataContext.Provider,
              {
                value: {
                  settings: {
                    id: `uid-layout-${width}-${lang}`,
                    dailyGoal: 2000,
                    onboardingCompleted: true,
                    profile: { primaryGoal: 'Eat Healthier' }
                  },
                  allConsumptions: logs,
                  selectedDateConsumptions: [logs[0]],
                  customFoods: [],
                  isLoading: false
                } as any
              },
              React.createElement(InsightsView, {
                now,
                onLogFood: () => {},
                onOpenWeeklyRecap: () => {}
              })
            )
          );
        });

        assert.ok(container.querySelector('[data-testid="insights-hero-takeaway"]'));
        assert.ok(container.querySelector('[data-testid="insights-daily-coach-card"]'));
        const nextMealCard = container.querySelector('[data-testid="insights-next-meal-card"]');
        assert.ok(nextMealCard);
        assert.ok(
          nextMealCard.className.includes('insights-next-meal-spotlight'),
          'Next Meal card must render with distinct spotlight styling'
        );
        const nextMealInsight = nextMealCard.querySelector('[data-testid="next-meal-insight-callout"]');
        assert.ok(nextMealInsight && (nextMealInsight.textContent || '').trim().length > 10, 'Next Meal card must include its own insight callout');
        assert.ok(nextMealCard.querySelector('[data-testid="next-meal-log-btn"]'));
        assert.ok(container.querySelector('[data-testid="insights-weekly-review-card"]'));
        assert.ok(container.querySelector('[data-testid="insights-bottom-clearance"]'));

        // Legacy test-contract guard: never resurrect deprecated legacy testids
        assert.equal(container.querySelector('[data-testid="weekly-recap-card"]'), null);
        assert.equal(container.querySelector('[data-testid="insights-suggestion-card"]'), null);

        if (lang === 'fr') {
          assert.ok(container.textContent!.includes('Votre Coach du Jour'));
          assert.ok(container.textContent!.includes('Votre Prochain Repas'));
          assert.ok(container.textContent!.includes('Pourquoi ce plat'));
          assert.ok(container.textContent!.includes('Votre Bilan Hebdomadaire'));
        } else {
          assert.ok(container.textContent!.includes('Your Daily Coach'));
          assert.ok(container.textContent!.includes('Your Next Meal'));
          assert.ok(container.textContent!.includes('Why this fits you'));
          assert.ok(container.textContent!.includes('Your Weekly Review'));
        }

        await act(async () => {
          root.unmount();
        });
      } finally {
        env.cleanup();
      }
    }
  }
});

// ============================================================================
// 21. ENTITLEMENTS MATRIX & DEV-ONLY GUARD (NO LOCALSTORAGE PAYMENT PROOF)
// ============================================================================
test('21. Entitlements keep core logging & basic patterns permanently free, gate future premium keys, and never trust localStorage as payment proof', () => {
  const env = setupDOM({ lang: 'en' });
  try {
    // All core features remain free
    assert.equal(FEATURE_ACCESS_MATRIX.core_logging, 'free');
    assert.equal(FEATURE_ACCESS_MATRIX.camera_scan, 'free');
    assert.equal(FEATURE_ACCESS_MATRIX.daily_overview, 'free');
    assert.equal(FEATURE_ACCESS_MATRIX.basic_patterns, 'free');
    assert.equal(FEATURE_ACCESS_MATRIX.smart_food_memory, 'free');

    const freeCheck = canAccessFeature('guest', 'core_logging');
    assert.equal(freeCheck.allowed, true);
    assert.equal(freeCheck.reason, 'free_tier');

    // Attempt to spoof localStorage directly without verified Firestore entitlement (in Node/prod isDevPreviewAllowed is false)
    env.dom.window.localStorage.setItem('mboafit_dev_pro_preview_guest', 'true');
    const spoofedPremium = canAccessFeature('guest', 'monthly_recap_archive');
    assert.equal(spoofedPremium.allowed, false);
    assert.equal(spoofedPremium.reason, 'requires_premium');

    // Verified Firestore entitlement unlocks premium key cleanly
    const verifiedPro = canAccessFeature('uid-pro-1', 'monthly_recap_archive', { firestoreIsPro: true });
    assert.equal(verifiedPro.allowed, true);
    assert.equal(verifiedPro.reason, 'firestore_entitlement');
  } finally {
    env.cleanup();
  }
});
