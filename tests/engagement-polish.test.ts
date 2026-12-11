import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { subDays } from 'date-fns';
import {
  getDayTimeWindow,
  getTimeAwareRepeatMeals,
  getLocalPortionPresets,
  buildRollingLoggedDaysRhythm,
  getDeterministicDishFact,
  getArenaConsistencySummary
} from '../src/lib/engagementHelpers';
import { translations } from '../src/lib/i18n';
import { ConsumptionRecord } from '../src/types';

function setupDOM(options: { lang?: 'en' | 'fr'; reducedMotion?: boolean; width?: number } = {}) {
  const { lang = 'en', reducedMotion = true, width = 375 } = options;
  const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', {
    url: 'http://localhost:3000/'
  });

  const prev = {
    window: (globalThis as any).window,
    document: (globalThis as any).document,
    navigator: (globalThis as any).navigator,
    localStorage: (globalThis as any).localStorage,
    HTMLElement: (globalThis as any).HTMLElement,
    SVGElement: (globalThis as any).SVGElement,
    Node: (globalThis as any).Node,
    Event: (globalThis as any).Event,
    CustomEvent: (globalThis as any).CustomEvent,
    ResizeObserver: (globalThis as any).ResizeObserver,
    matchMedia: (globalThis as any).matchMedia,
    IS_REACT_ACT_ENVIRONMENT: (globalThis as any).IS_REACT_ACT_ENVIRONMENT
  };

  dom.window.localStorage.setItem('mboafit_lang', lang);
  Object.defineProperty(dom.window, 'innerWidth', { value: width, configurable: true });
  Object.defineProperty(dom.window, 'innerHeight', { value: 812, configurable: true });

  const matchMediaMock = (query: string) => ({
    matches: query.includes('prefers-reduced-motion') ? reducedMotion : false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false
  });
  (dom.window as any).matchMedia = matchMediaMock;

  class ResizeObserverStub {
    observe() {}
    unobserve() {}
    disconnect() {}
  }

  (globalThis as any).window = dom.window;
  (globalThis as any).document = dom.window.document;
  Object.defineProperty(globalThis, 'navigator', { value: dom.window.navigator, configurable: true });
  (globalThis as any).localStorage = dom.window.localStorage;
  (globalThis as any).HTMLElement = dom.window.HTMLElement;
  (globalThis as any).SVGElement = dom.window.SVGElement;
  (globalThis as any).Node = dom.window.Node;
  (globalThis as any).Event = dom.window.Event;
  (globalThis as any).CustomEvent = dom.window.CustomEvent;
  (globalThis as any).ResizeObserver = ResizeObserverStub;
  (globalThis as any).matchMedia = matchMediaMock;
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

  return {
    dom,
    cleanup() {
      dom.window.close();
      (globalThis as any).window = prev.window;
      (globalThis as any).document = prev.document;
      Object.defineProperty(globalThis, 'navigator', { value: prev.navigator, configurable: true });
      (globalThis as any).localStorage = prev.localStorage;
      (globalThis as any).HTMLElement = prev.HTMLElement;
      (globalThis as any).SVGElement = prev.SVGElement;
      (globalThis as any).Node = prev.Node;
      (globalThis as any).Event = prev.Event;
      (globalThis as any).CustomEvent = prev.CustomEvent;
      (globalThis as any).ResizeObserver = prev.ResizeObserver;
      (globalThis as any).matchMedia = prev.matchMedia;
      (globalThis as any).IS_REACT_ACT_ENVIRONMENT = prev.IS_REACT_ACT_ENVIRONMENT;
    }
  };
}

test('1. Time-aware 1-Tap Repeat ranks current window staples first and enforces owner isolation', () => {
  assert.equal(getDayTimeWindow(7), 'morning');
  assert.equal(getDayTimeWindow(13), 'midday');
  assert.equal(getDayTimeWindow(19), 'evening');

  const morningTs = new Date(2026, 11, 10, 8, 15).getTime();
  const middayTs = new Date(2026, 11, 10, 13, 0).getTime();
  const eveningTs = new Date(2026, 11, 10, 19, 30).getTime();

  const mixedOwnerLogs: Array<ConsumptionRecord & { userId?: string }> = [
    { id: 'm1', userId: 'uid-A', name: 'Bread and Omelette', calories: 420, protein: 16, carbs: 45, fat: 18, servings: 1, mealCategory: 'Breakfast', timestamp: morningTs },
    { id: 'm2', userId: 'uid-A', name: 'Indomie and Egg', calories: 480, protein: 18, carbs: 58, fat: 19, servings: 1, mealCategory: 'Breakfast', timestamp: morningTs - 3600_000 },
    { id: 'l1', userId: 'uid-A', name: 'Rice and Stew', calories: 560, protein: 22, carbs: 74, fat: 18, servings: 1, mealCategory: 'Lunch', timestamp: middayTs },
    { id: 'e1', userId: 'uid-A', name: 'Eru and Water Fufu', calories: 690, protein: 26, carbs: 64, fat: 34, servings: 1, mealCategory: 'Dinner', timestamp: eveningTs },
    { id: 'other-user', userId: 'uid-B', name: 'Secret User B Meal', calories: 999, protein: 40, carbs: 90, fat: 30, servings: 1, mealCategory: 'Breakfast', timestamp: morningTs + 60_000 }
  ];

  // Morning check scoped to uid-A must NEVER include uid-B's meal and must rank Breakfast items first
  const morningRes = getTimeAwareRepeatMeals(mixedOwnerLogs, {
    ownerId: 'uid-A',
    now: new Date(2026, 11, 11, 8, 0),
    limit: 4
  });
  assert.equal(morningRes.window, 'morning');
  assert.ok(morningRes.items.every(i => i.name !== 'Secret User B Meal'), 'Must strictly isolate owners');
  assert.equal(morningRes.items[0].name, 'Bread and Omelette');
  assert.equal(morningRes.items[1].name, 'Indomie and Egg');

  // Empty user history must return 0 repeat items (never fabricate history)
  const emptyRes = getTimeAwareRepeatMeals([], { ownerId: 'guest', now: new Date(2026, 11, 11, 12, 30) });
  assert.equal(emptyRes.items.length, 0);
});

test('2. Local-Unit Portion Picker provides Cameroonian serving units and NEVER fabricates grams when unmeasured', () => {
  // Missing baseServingGrams -> must return empty array (strict photo safety invariant)
  assert.deepEqual(getLocalPortionPresets('Ndolé', '1 bowl', null, 'Soups'), []);

  // Soup/Stew dish -> includes 1 ladle, Half plate, 500 FCFA portion
  const ndoleUnits = getLocalPortionPresets('Ndolé', '1 plate (300g)', 300, 'Soups');
  assert.ok(ndoleUnits.some(u => u.labelEn === '1 ladle' && u.grams === 150));
  assert.ok(ndoleUnits.some(u => u.labelEn === '500 FCFA portion' && u.grams === 300));
  assert.ok(ndoleUnits.some(u => u.labelFr === '1 louche'));

  // Wrap / Fufu dish -> includes 1 wrap
  const fufuUnits = getLocalPortionPresets('Water Fufu', '1 wrap (250g)', 250, 'Starches');
  assert.ok(fufuUnits.some(u => u.labelEn === '1 wrap' && u.grams === 250));

  // Drink / Pap -> includes 1 cup
  const papUnits = getLocalPortionPresets('Pap (Akamu)', '1 cup (240g)', 240, 'Breakfast');
  assert.ok(papUnits.some(u => u.labelEn === '1 cup' && u.grams === 240));
});

test('3. Non-punitive 7-day rolling Logged Days rhythm and consistency-based Arena summary', () => {
  const ref = new Date(2026, 11, 11, 14, 0);
  const logs: ConsumptionRecord[] = [
    { id: '1', name: 'Ndolé', calories: 420, protein: 28, carbs: 15, fat: 30, servings: 1, mealCategory: 'Lunch', timestamp: ref.getTime() },
    { id: '2', name: 'Eru', calories: 450, protein: 25, carbs: 10, fat: 35, servings: 1, mealCategory: 'Dinner', timestamp: subDays(ref, 2).getTime() },
    { id: '3', name: 'Rice and Stew', calories: 560, protein: 20, carbs: 75, fat: 15, servings: 1, mealCategory: 'Lunch', timestamp: subDays(ref, 4).getTime() },
    { id: '4', name: 'Puff Puff', calories: 450, protein: 8, carbs: 65, fat: 18, servings: 1, mealCategory: 'Breakfast', timestamp: subDays(ref, 4).getTime() + 1000 }
  ];

  const rhythm = buildRollingLoggedDaysRhythm(logs, { referenceDate: ref, lang: 'en' });
  assert.equal(rhythm.totalDays, 7);
  assert.equal(rhythm.activeDaysCount, 3, 'Should count 3 distinct active logged days');
  assert.equal(rhythm.days.filter(d => !d.hasLoggedMeal).length, 4, 'Unlogged days remain neutral');

  const arenaConsistency = getArenaConsistencySummary(logs, ref);
  assert.equal(arenaConsistency.activeDaysLast7, 3);
  assert.equal(arenaConsistency.totalLoggedDays, 3);
  assert.equal(arenaConsistency.totalLoggedMeals, 4);
});

test('4. Deterministic 1-line Dish Facts pull strictly from local knowledge base (ndole, eru, puffPuff, aliases)', () => {
  const ndoleFact = getDeterministicDishFact('Ndolé & Boiled Plantain');
  assert.ok(ndoleFact && ndoleFact.dishId === 'ndole');
  assert.ok(ndoleFact.factEn.toLowerCase().includes('oil'));
  assert.ok(ndoleFact.factFr.toLowerCase().includes('huile'));

  const eruFact = getDeterministicDishFact('Eru and Water Fufu');
  assert.ok(eruFact && eruFact.dishId === 'eru');
  assert.ok(eruFact.factEn.toLowerCase().includes('palm oil'));

  const puffFact = getDeterministicDishFact('Beignets');
  assert.ok(puffFact && puffFact.dishId === 'puffPuff');
  assert.ok(puffFact.factFr.toLowerCase().includes('haricot'));

  assert.equal(getDeterministicDishFact('Completely Unknown Custom Dish'), null);
});

test('5. DashboardView renders actionable empty state, non-punitive rhythm bar, deterministic dish fact, and CSS ring/bar without target leaks', async () => {
  const env = setupDOM({ lang: 'en', reducedMotion: true, width: 375 });
  try {
    const React = await import('react');
    const ReactDOMClient = await import('react-dom/client');
    const { act } = React;
    const { default: DashboardView } = await import('../src/views/DashboardView');
    const { DataContext } = await import('../src/context/DataContext');
    const { AuthContext } = await import('../src/context/AuthContext');

    const container = env.dom.window.document.getElementById('root')!;
    const root = ReactDOMClient.createRoot(container);

    let scanClicked = false;
    let quickLogClicked = false;

    const renderDashboard = async (consumptions: ConsumptionRecord[], isOnline = true) => {
      await act(async () => {
        root.render(
          React.createElement(
            AuthContext.Provider,
            { value: { user: null, loading: false, isOnline, signInWithGoogle: async () => {}, signOut: async () => {} } as any },
            React.createElement(
              DataContext.Provider,
              {
                value: {
                  settings: {
                    id: 'guest',
                    dailyGoal: 2100,
                    onboardingCompleted: true,
                    profile: { age: 23, heightCm: 175, weightKg: 70, sex: 'Male', activityLevel: 'Moderately Active', primaryGoal: 'Maintain Weight' }
                  },
                  selectedDate: new Date(),
                  setSelectedDate: () => {},
                  selectedDateConsumptions: consumptions,
                  allConsumptions: consumptions,
                  customFoods: [],
                  isLoading: false
                } as any
              },
              React.createElement(DashboardView, {
                onLogFood: () => { quickLogClicked = true; },
                onOpenSettings: () => {},
                onStartScan: () => { scanClicked = true; },
                onOpenArena: () => {},
                isOnline
              })
            )
          )
        );
      });
    };

    // Empty state + Offline check
    await renderDashboard([], false);
    assert.ok(container.querySelector('[data-testid="dashboard-offline-status"]'), 'Quiet offline status pill must show offline');
    assert.ok(container.querySelector('[data-testid="logged-days-rhythm-bar"]'), 'Rhythm bar must render');
    assert.ok(container.querySelector('[data-testid="rhythm-active-count"]')?.textContent?.includes('0 active days'));
    assert.ok(container.querySelector('[data-testid="dashboard-empty-meals-card"]'), 'Actionable empty card must render');

    const scanBtn = container.querySelector('[data-testid="empty-scan-plate-btn"]') as HTMLButtonElement;
    const quickBtn = container.querySelector('[data-testid="empty-quick-log-btn"]') as HTMLButtonElement;
    assert.ok(scanBtn && quickBtn, 'Both Scan a Plate and Quick Log a Staple buttons must exist');
    await act(async () => {
      scanBtn.click();
      quickBtn.click();
    });
    assert.equal(scanClicked, true);
    assert.equal(quickLogClicked, true);

    // Populated state with 2 meals including Ndolé -> CSS calorie ring/bar + deterministic dish fact card
    const now = Date.now();
    await renderDashboard(
      [
        { id: 'c1', name: 'Ndolé & Boiled Plantain', foodId: 'cp12', calories: 620, protein: 28, carbs: 52, fat: 30, servings: 1, mealCategory: 'Lunch', timestamp: now },
        { id: 'c2', name: 'Rice and Stew', foodId: 'cp2', calories: 560, protein: 20, carbs: 74, fat: 18, servings: 1, mealCategory: 'Dinner', timestamp: now - 1000 }
      ],
      true
    );
    assert.ok(container.querySelector('[data-testid="dashboard-calorie-ring"]'), 'Smooth CSS SVG calorie ring must render');
    assert.ok(container.querySelector('[data-testid="dashboard-calorie-bar-fill"]'), 'Smooth CSS calorie bar must render');
    const factCard = container.querySelector('[data-testid="dish-fact-card"]');
    assert.ok(factCard, 'Deterministic Ndolé dish fact card must appear');
    assert.equal(factCard.getAttribute('data-dish-id'), 'ndole');

    // Dismissing dish fact hides it cleanly
    const dismissBtn = container.querySelector('[data-testid="dish-fact-dismiss-btn"]') as HTMLButtonElement;
    await act(async () => { dismissBtn.click(); });
    assert.equal(container.querySelector('[data-testid="dish-fact-card"]'), null);

    await act(async () => { root.unmount(); });
  } finally {
    env.cleanup();
  }
});

test('6. LogFoodView 1-Tap Repeat logs immediately, ScanningScreen shows calm CSS shimmer, and EN/FR keys match 100%', async () => {
  // 100% EN/FR key parity
  const enKeys = Object.keys(translations.en).sort();
  const frKeys = Object.keys(translations.fr).sort();
  assert.deepEqual(enKeys, frKeys, 'EN and FR i18n keys must remain 100% identical');

  const env = setupDOM({ lang: 'en', reducedMotion: false, width: 375 });
  try {
    const React = await import('react');
    const ReactDOMClient = await import('react-dom/client');
    const { act } = React;
    const { default: LogFoodView } = await import('../src/views/LogFoodView');
    const { ScanningScreen } = await import('../src/components/ScanningScreen');
    const { DataContext } = await import('../src/context/DataContext');

    const container = env.dom.window.document.getElementById('root')!;
    const root = ReactDOMClient.createRoot(container);

    const loggedRecords: ConsumptionRecord[] = [];
    let callbackRecord: ConsumptionRecord | null = null;
    let backed = false;

    const history: ConsumptionRecord[] = [
      { id: 'h1', name: 'Indomie and Egg', calories: 480, protein: 18, carbs: 58, fat: 19, servings: 1, mealCategory: 'Breakfast', timestamp: new Date(2026, 11, 10, 8, 30).getTime() },
      { id: 'h2', name: 'Beans and Bread (Haricot-Pain)', calories: 520, protein: 19, carbs: 78, fat: 12, servings: 1, mealCategory: 'Breakfast', timestamp: new Date(2026, 11, 9, 8, 0).getTime() }
    ];

    await act(async () => {
      root.render(
        React.createElement(
          DataContext.Provider,
          {
            value: {
              settings: { id: 'guest', dailyGoal: 2000 },
              allConsumptions: history,
              customFoods: [],
              addConsumption: async (r: ConsumptionRecord) => { loggedRecords.push(r); },
              updateConsumption: async () => {},
              addCustomFood: async () => {}
            } as any
          },
          React.createElement(LogFoodView, {
            initialMeal: 'Breakfast',
            now: new Date(2026, 11, 11, 8, 45),
            onBack: () => { backed = true; },
            onMealLogged: (rec: ConsumptionRecord) => { callbackRecord = rec; }
          })
        )
      );
    });

    const repeatStrip = container.querySelector('[data-testid="one-tap-repeat-strip"]');
    assert.ok(repeatStrip, '1-Tap Repeat strip must render inside LogFoodView');
    assert.equal(repeatStrip.getAttribute('data-time-window'), 'morning');

    const firstRepeatBtn = container.querySelector('[data-testid="one-tap-repeat-btn"]') as HTMLButtonElement;
    assert.ok(firstRepeatBtn && firstRepeatBtn.textContent?.includes('Indomie and Egg'));
    await act(async () => { firstRepeatBtn.click(); });

    assert.equal(loggedRecords.length, 1, '1 tap must log meal immediately');
    assert.equal(loggedRecords[0].name, 'Indomie and Egg');
    assert.ok(callbackRecord && (callbackRecord as ConsumptionRecord).name === 'Indomie and Egg');
    assert.equal(backed, true);

    // Calm ScanningScreen check
    await act(async () => {
      root.render(
        React.createElement(ScanningScreen, {
          image: { image: 'data:image/jpeg;base64,abc', base64Data: 'abc', mimeType: 'image/jpeg', width: 400, height: 400 },
          onCancelAndSaveForLater: () => {}
        })
      );
    });
    assert.ok(container.querySelector('[data-testid="scanning-shimmer-frame"]'));
    assert.ok(container.querySelector('[data-testid="scanning-skeleton-card"]'));
    assert.equal(
      container.querySelector('[data-testid="scanning-step-title"]')?.textContent?.trim(),
      'Identifying local dish...'
    );

    await act(async () => { root.unmount(); });
  } finally {
    env.cleanup();
  }
});
