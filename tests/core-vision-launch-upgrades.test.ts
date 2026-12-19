import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { JSDOM } from 'jsdom';
import {
  isAlcoholicDrink,
  isFoodBlockedByDietaryPreference,
  isProteinRichMeal,
  isSolidComboNotDrink,
  isSweetenedDrink,
  isWaterOrUnsweetenedDrink
} from '../src/features/nutrition/foodClassifiers';
import { commonFoods } from '../src/data/foodDatabase';
import { getCompositeMeals } from '../src/data/compositeMeals';
import {
  getCompletedDatesForOwner,
  setDayMarkedComplete
} from '../src/features/nutrition/nutritionIntelligenceEngine';
import { getProfileCompletion, validateGoalProfile } from '../src/lib/personalization';
import { mapCatalogFoodToKnowledge } from '../src/features/vision/domain/pipeline/scanPortionHelpers';
import { parseServingGrams } from '../src/lib/nutritionScaling';

function createLocalStorageMock() {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    }
  };
}

function setupDOM(lang: 'en' | 'fr' = 'en') {
  const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', {
    url: 'https://mboafit.local/'
  });
  const ls = createLocalStorageMock();
  ls.setItem('mboafit_lang', lang);

  const prev = {
    window: globalThis.window,
    document: globalThis.document,
    navigator: globalThis.navigator,
    localStorage: (globalThis as any).localStorage,
    HTMLElement: globalThis.HTMLElement
  };

  Object.defineProperty(globalThis, 'window', { value: dom.window, configurable: true });
  Object.defineProperty(globalThis, 'document', { value: dom.window.document, configurable: true });
  Object.defineProperty(globalThis, 'navigator', { value: dom.window.navigator, configurable: true });
  Object.defineProperty(globalThis, 'localStorage', { value: ls, configurable: true });
  Object.defineProperty(globalThis, 'HTMLElement', { value: dom.window.HTMLElement, configurable: true });
  Object.defineProperty(dom.window, 'localStorage', { value: ls, configurable: true });
  Object.defineProperty(dom.window, 'matchMedia', {
    value: () => ({
      matches: true,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {}
    }),
    configurable: true
  });

  const cleanup = () => {
    Object.defineProperty(globalThis, 'window', { value: prev.window, configurable: true });
    Object.defineProperty(globalThis, 'document', { value: prev.document, configurable: true });
    Object.defineProperty(globalThis, 'navigator', { value: prev.navigator, configurable: true });
    Object.defineProperty(globalThis, 'localStorage', { value: prev.localStorage, configurable: true });
    Object.defineProperty(globalThis, 'HTMLElement', { value: prev.HTMLElement, configurable: true });
    dom.window.close();
  };

  return { dom, ls, cleanup };
}

test('1. Shared foodClassifiers handle solid combos, Cameroon drinks, zero/alcohol distinctions, and allergies', () => {
  assert.equal(isWaterOrUnsweetenedDrink('Water Fufu'), false);
  assert.equal(isSolidComboNotDrink('Croissant and juice'), true);
  assert.equal(isSweetenedDrink('Croissant and juice'), false);

  assert.equal(isSweetenedDrink('Coca-Cola Zero', 0, 1, 'Drinks'), false);
  assert.equal(isWaterOrUnsweetenedDrink('Coca-Cola Zero', 0, 1, 'Drinks'), true);

  assert.equal(isSweetenedDrink('Top Grenadine', 32, 130, 'Drinks'), true);
  assert.equal(isSweetenedDrink('Folere', 26, 120, 'Drinks'), true);
  assert.equal(isSweetenedDrink('Ginger juice', 20, 90, 'Drinks'), true);
  assert.equal(isSweetenedDrink('Ginger beer'), true);
  assert.equal(isAlcoholicDrink('Ginger beer'), false);
  assert.equal(isSweetenedDrink('Malta Guinness'), true);
  assert.equal(isSweetenedDrink('Planet Ananas'), true);
  assert.equal(isSweetenedDrink('Steak top sirloin'), false);

  assert.equal(isAlcoholicDrink('Castel Beer'), true);
  assert.equal(isSweetenedDrink('Castel Beer'), false);
  assert.equal(isAlcoholicDrink('Guinness 0.0'), false);

  assert.equal(isFoodBlockedByDietaryPreference('Ndolé', 'Soups', [], ['Peanut']), true);
  assert.equal(isFoodBlockedByDietaryPreference('Ndolé', 'Soups', ['Vegetarian'], []), true);
  assert.equal(isFoodBlockedByDietaryPreference('Egusi Soup', 'Soups', [], ['Peanut']), false);

  assert.equal(isProteinRichMeal(18, 350, 'Grilled Tilapia'), true);
  assert.equal(isProteinRichMeal(12, 350, 'Plantain'), false);
});

test('2. foodDatabase macro sanity and compositeMeals reference integrity', () => {
  const water = commonFoods.find(f => f.id === 'dr12');
  assert.ok(water);
  assert.deepEqual(
    { cal: water!.calories, p: water!.protein, c: water!.carbs, fat: water!.fat, fib: water!.fiber, sug: water!.sugar, sod: water!.sodium },
    { cal: 0, p: 0, c: 0, fat: 0, fib: 0, sug: 0, sod: 0 }
  );

  const popcorn = commonFoods.find(f => f.id === 'sn8');
  assert.ok(popcorn);
  const popGrams = parseServingGrams(popcorn!.servingSizeText);
  assert.ok(popGrams !== null && popcorn!.protein + popcorn!.carbs + popcorn!.fat <= popGrams!);

  const invalidRows = commonFoods.filter(f => (f.sugar || 0) > f.carbs || (f.fiber || 0) > f.carbs);
  assert.equal(invalidRows.length, 0, `Expected 0 sugar/fiber > carbs rows, found ${invalidRows.map(r => r.id).join(', ')}`);

  const composites = getCompositeMeals();
  assert.ok(composites.length > 0);
  const spagEgg = composites.find(c => c.id === 'comp-spaghetti-egg');
  assert.ok(spagEgg);
  assert.equal(spagEgg!.components.includes('Spaghetti (Boiled)'), false);
  const catalogNames = new Set(commonFoods.map(f => f.name.toLowerCase()));
  for (const name of spagEgg!.components) {
    assert.ok(catalogNames.has(name.toLowerCase()), `Missing composite component ${name}`);
  }
});

test('3. completedLogDates tombstones, personalization validation, and scanPortionHelpers score normalization', () => {
  const ls = createLocalStorageMock();
  const prevLs = (globalThis as any).localStorage;
  Object.defineProperty(globalThis, 'localStorage', { value: ls, configurable: true });
  try {
    setDayMarkedComplete('user-tomb', '2026-12-10', true);
    assert.equal(getCompletedDatesForOwner('user-tomb', { '2026-12-10': false })['2026-12-10'], true);

    setDayMarkedComplete('user-tomb', '2026-12-10', false);
    assert.equal(getCompletedDatesForOwner('user-tomb', { '2026-12-10': true })['2026-12-10'], false);
  } finally {
    Object.defineProperty(globalThis, 'localStorage', { value: prevLs, configurable: true });
  }

  const blankRes = validateGoalProfile({ age: '   ', sex: 'Male', heightCm: '   ', weightKg: '   ', activityLevel: 'Moderately Active' });
  assert.ok(blankRes.issues.some(i => i.code === 'MISSING_AGE'));
  assert.ok(blankRes.issues.some(i => i.code === 'MISSING_HEIGHT'));
  assert.ok(blankRes.issues.some(i => i.code === 'MISSING_WEIGHT'));

  const badDateRes = validateGoalProfile({
    age: 25,
    sex: 'Male',
    heightCm: 175,
    weightKg: 75,
    activityLevel: 'Moderately Active',
    primaryGoal: 'Lose Weight',
    targetWeightKg: 70,
    targetDate: 'not-a-valid-date'
  });
  assert.ok(badDateRes.issues.some(i => i.code === 'EXTREME_DEADLINE'));

  const emptyArrCompletion = getProfileCompletion({
    primaryGoal: 'Maintain Weight',
    age: 24,
    sex: 'Male',
    heightCm: 176,
    weightKg: 70,
    activityLevel: 'Moderately Active',
    targetWeightKg: 70,
    healthConditions: [],
    preferences: []
  });
  assert.equal(emptyArrCompletion.percentage, 90);
  assert.deepEqual(emptyArrCompletion.missing, ['Health Conditions', 'Preferences']);

  const ndole = commonFoods.find(f => f.id === 'sp1')!;
  const mapped = mapCatalogFoodToKnowledge(ndole);
  assert.equal(mapped.scores.healthScore, 8);
  assert.equal(mapped.scores.satietyScore, 8);
  const highScoreMapped = mapCatalogFoodToKnowledge({ ...ndole, healthScore: 95 });
  assert.equal(highScoreMapped.scores.healthScore, 9.5);
});

test('4. computeMacroEnergyBreakdown excludes >=5 kcal empty macros but keeps 2 kcal drinks', async () => {
  const { computeMacroEnergyBreakdown } = await import('../src/features/insights/presentation/InsightsView');
  const res = computeMacroEnergyBreakdown([
    {
      id: 'd1',
      name: 'Coca-Cola Zero',
      calories: 2,
      protein: 0,
      carbs: 0,
      fat: 0,
      servings: 1,
      mealCategory: 'Snacks',
      timestamp: Date.now()
    },
    {
      id: 'm1',
      name: 'Mystery Stew',
      calories: 100,
      protein: 0,
      carbs: 0,
      fat: 0,
      servings: 1,
      mealCategory: 'Lunch',
      timestamp: Date.now()
    },
    {
      id: 'm2',
      name: 'Grilled Fish',
      calories: 250,
      protein: 30,
      carbs: 2,
      fat: 12,
      servings: 1,
      mealCategory: 'Dinner',
      timestamp: Date.now()
    }
  ]);

  assert.equal(res.mealsWithMacrosCount, 1);
  assert.equal(res.missingMacroMealsCount, 1);
});

test('5. InsightsView PRO cards render safely with isPro: true and omit when neither isPro nor onRequestUpgrade', async () => {
  const env = setupDOM('en');
  try {
    const React = await import('react');
    const ReactDOMClient = await import('react-dom/client');
    const { act } = React;
    const { default: AnalyticsView } = await import('../src/views/AnalyticsView');
    const { DataContext } = await import('../src/context/DataContext');

    const now = new Date(2026, 11, 14, 15, 0, 0);
    const logs = [
      {
        id: 'p1',
        name: 'Folere',
        calories: 120,
        protein: 0,
        carbs: 30,
        fat: 0,
        sugar: 26,
        category: 'Drinks',
        servings: 1,
        mealCategory: 'Lunch' as const,
        timestamp: now.getTime() - 2 * 3600 * 1000
      },
      {
        id: 'p2',
        name: 'Ndole & Plantain',
        calories: 560,
        protein: 28,
        carbs: 48,
        fat: 28,
        servings: 1,
        mealCategory: 'Dinner' as const,
        timestamp: new Date(2026, 11, 12, 19, 30, 0).getTime()
      }
    ];

    const container = env.dom.window.document.getElementById('root')!;
    const root = ReactDOMClient.createRoot(container);

    // Without isPro or onRequestUpgrade -> omitted for legacy compatibility
    await act(async () => {
      root.render(
        React.createElement(
          DataContext.Provider,
          {
            value: {
              settings: { id: 'pro-tester', dailyGoal: 2000, onboardingCompleted: true, profile: {} },
              allConsumptions: logs,
              selectedDateConsumptions: [logs[0]],
              customFoods: [],
              isLoading: false
            } as any
          },
          React.createElement(AnalyticsView, { onLogFood: () => {}, now })
        )
      );
    });
    assert.equal(container.querySelector('[data-testid="pro-insight-drinks"]'), null);

    // With isPro: true -> all 3 PRO insight cards appear with zero goal/budget/deficit/2000 leakage
    await act(async () => {
      root.render(
        React.createElement(
          DataContext.Provider,
          {
            value: {
              settings: { id: 'pro-tester', dailyGoal: 2000, onboardingCompleted: true, profile: {} },
              allConsumptions: logs,
              selectedDateConsumptions: [logs[0]],
              customFoods: [],
              isLoading: false
            } as any
          },
          React.createElement(AnalyticsView, {
            onLogFood: () => {},
            isPro: true,
            onRequestUpgrade: () => {},
            now
          })
        )
      );
    });

    assert.ok(container.querySelector('[data-testid="pro-insight-drinks"]'));
    assert.ok(container.querySelector('[data-testid="pro-insight-timing"]'));
    assert.ok(container.querySelector('[data-testid="pro-insight-weekday"]'));

    const text = (container.textContent || '').toLowerCase();
    assert.equal(text.includes('2000') || text.includes('2,000'), false);
    assert.equal(text.includes('budget') || text.includes('deficit') || text.includes('skipped'), false);

    await act(async () => {
      root.unmount();
    });
  } finally {
    env.cleanup();
  }
});

test('6. Launch artifacts exist on disk and only unreferenced screenshots were cleaned up', () => {
  const root = process.cwd();
  const mustExist = [
    'public/icon.svg',
    'public/manifest.webmanifest',
    'public/robots.txt',
    'public/sw.js',
    'Dockerfile',
    '.dockerignore',
    'docs/GOOGLE_LAUNCH_GUIDE.md',
    'docs/DESIGN_DIRECTION.md',
    'public/assets/aistudio/exec-bb4b4ff8-9c32-4684-80ac-8911e9a65a97_ee5d9895.png'
  ];
  for (const rel of mustExist) {
    assert.equal(fs.existsSync(path.join(root, rel)), true, `Missing required file: ${rel}`);
  }

  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'public/manifest.webmanifest'), 'utf8'));
  assert.equal(manifest.name, 'MboaFit');

  const firebaseJson = JSON.parse(fs.readFileSync(path.join(root, 'firebase.json'), 'utf8'));
  assert.ok(firebaseJson.firestore?.rules, 'firebase.json must preserve firestore block');
  assert.equal(firebaseJson.hosting?.public, 'dist');

  const deletedScreenshots = [
    'public/assets/aistudio/1796991148374_2b14c1c9.jpg',
    'public/assets/aistudio/Screenshot_20261205_082815_Chrome_9910d9e9.jpg',
    'public/assets/aistudio/Screenshot_20261211_111719_Chrome_38a51c51.jpg',
    'public/assets/aistudio/Screenshot_20261211_123053_Chrome_032f665b.jpg',
    'public/assets/aistudio/Screenshot_20261211_140054_Chrome_96df1ae5.jpg'
  ];
  for (const rel of deletedScreenshots) {
    assert.equal(fs.existsSync(path.join(root, rel)), false, `Expected unreferenced screenshot deleted: ${rel}`);
  }
});
