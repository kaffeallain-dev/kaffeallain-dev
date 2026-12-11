import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import React from 'react';
import { createRoot } from 'react-dom/client';
import { act } from 'react';
import {
  parseCustomFoodDraft,
  hasCatalogueGuidance,
  normalizeFoodSearchText,
  getDocumentedAliasesForFood,
  searchCatalogueFoods,
  getRecentFoodsFromHistory,
  describeFoodServingBasis
} from '../src/lib/manualFood.ts';
import { commonFoods } from '../src/data/foodDatabase.ts';
import { getCompositeMeals } from '../src/data/compositeMeals.ts';
import { DataContext } from '../src/context/DataContext.tsx';
import LogFoodView from '../src/views/LogFoodView.tsx';
import { setStoredLanguage, translations } from '../src/lib/i18n.ts';

const allCatalogueFoods = [...commonFoods, ...getCompositeMeals()];

function setupDOM() {
  const dom = new JSDOM('<!DOCTYPE html><html><body><div id="root"></div></body></html>', {
    url: 'http://localhost:3000/'
  });

  dom.window.matchMedia = (query) => ({
    matches: query.includes('prefers-reduced-motion'),
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false
  });

  const origWindow = globalThis.window;
  const origDocument = globalThis.document;
  const origNavigatorDesc = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  const origLocalStorage = globalThis.localStorage;
  const origHTMLElement = globalThis.HTMLElement;
  const origHTMLInputElement = globalThis.HTMLInputElement;
  const origHTMLButtonElement = globalThis.HTMLButtonElement;
  const origSVGElement = globalThis.SVGElement;
  const origCustomEvent = globalThis.CustomEvent;
  const origEvent = globalThis.Event;

  globalThis.window = dom.window;
  globalThis.document = dom.window.document;
  Object.defineProperty(globalThis, 'navigator', {
    value: dom.window.navigator,
    configurable: true,
    writable: true
  });
  globalThis.localStorage = dom.window.localStorage;
  globalThis.HTMLElement = dom.window.HTMLElement;
  globalThis.HTMLInputElement = dom.window.HTMLInputElement;
  globalThis.HTMLButtonElement = dom.window.HTMLButtonElement;
  globalThis.SVGElement = dom.window.SVGElement;
  globalThis.CustomEvent = dom.window.CustomEvent;
  globalThis.Event = dom.window.Event;
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;

  return {
    dom,
    cleanup: () => {
      globalThis.window = origWindow;
      globalThis.document = origDocument;
      if (origNavigatorDesc) {
        Object.defineProperty(globalThis, 'navigator', origNavigatorDesc);
      } else {
        delete globalThis.navigator;
      }
      globalThis.localStorage = origLocalStorage;
      globalThis.HTMLElement = origHTMLElement;
      globalThis.HTMLInputElement = origHTMLInputElement;
      globalThis.HTMLButtonElement = origHTMLButtonElement;
      globalThis.SVGElement = origSVGElement;
      globalThis.CustomEvent = origCustomEvent;
      globalThis.Event = origEvent;
      delete globalThis.IS_REACT_ACT_ENVIRONMENT;
    }
  };
}

function makeMockDataContext(overrides = {}) {
  const baseSettings = {
    id: 'user:alice',
    dailyCalorieGoal: 2000,
    goalAutoCalculated: true,
    onboardingComplete: true
  };
  return {
    settings: overrides.settings || baseSettings,
    updateSettings: async () => {},
    selectedDate: new Date(),
    setSelectedDate: () => {},
    selectedDateConsumptions: overrides.allConsumptions || [],
    allConsumptions: overrides.allConsumptions || [],
    addConsumption: overrides.addConsumption || (async () => {}),
    updateConsumption: overrides.updateConsumption || (async () => {}),
    deleteConsumption: async () => {},
    customFoods: overrides.customFoods || [],
    addCustomFood: overrides.addCustomFood || (async () => {}),
    deleteCustomFood: async () => {},
    refreshData: async () => {},
    clearAllData: async () => {},
    isCloudSynced: false,
    syncStatus: 'local-only',
    syncError: null,
    retrySync: async () => {},
    showImportPrompt: false,
    importLocalData: async () => ({ importedMeals: 0, importedCustomFoods: 0 }),
    dismissImportPrompt: () => {},
    isLoading: false
  };
}

const draft = { name: '  QA stew  ', calories: '100.5', protein: '2.5', carbs: '15', fat: '1', servingSizeText: '  1 bowl (100g)  ' };
test('custom draft preserves decimal nutrition and trims text', () => {
  assert.deepEqual(parseCustomFoodDraft(draft), { name: 'QA stew', calories: 100.5, protein: 2.5, carbs: 15, fat: 1, servingSizeText: '1 bowl (100g)' });
});
test('optional blank macros become zero', () => {
  const parsed = parseCustomFoodDraft({ ...draft, protein: '', carbs: ' ', fat: '0' });
  assert.equal(parsed.protein, 0);
  assert.equal(parsed.carbs, 0);
  assert.equal(parsed.fat, 0);
});
for (const calories of ['', ' ', '0', '-1', 'NaN', 'Infinity', '1e309', '100kcal']) {
  test(`reject invalid calories ${JSON.stringify(calories)}`, () => {
    assert.equal(parseCustomFoodDraft({ ...draft, calories }), null);
  });
}
for (const field of ['protein', 'carbs', 'fat']) {
  test(`reject negative and non-finite ${field}`, () => {
    for (const value of ['-0.1', 'Infinity', 'NaN', '5g']) {
      assert.equal(parseCustomFoodDraft({ ...draft, [field]: value }), null);
    }
  });
}
test('reject empty or overlong names and serving descriptions', () => {
  for (const patch of [{ name: ' ' }, { name: 'a'.repeat(201) }, { servingSizeText: '' }, { servingSizeText: 'a'.repeat(101) }]) {
    assert.equal(parseCustomFoodDraft({ ...draft, ...patch }), null);
  }
});
const known = { id: 'catalogue-meal', name: 'Eru', calories: 450, protein: 20, carbs: 15, fat: 35, servingSizeText: '1 bowl (300g)' };
test('retain guidance for unchanged catalogue foods', () => {
  assert.equal(hasCatalogueGuidance({ ...known }, [known]), true);
});
test('custom name or even a copied catalogue identity is not evidence', () => {
  assert.equal(hasCatalogueGuidance({ ...known, id: 'custom-id', isCustom: true }, [known]), false);
  assert.equal(hasCatalogueGuidance({ ...known, isCustom: true }, [known]), false);
  assert.equal(hasCatalogueGuidance({ ...known, id: 'unknown-id' }, [known]), false);
});
test('altered nutrition or portion cannot inherit an existing food verdict', () => {
  for (const patch of [{ calories: 99 }, { protein: 0 }, { carbs: 0 }, { fat: 0 }, { servingSizeText: '1 piece' }, { name: 'Other food' }]) {
    assert.equal(hasCatalogueGuidance({ ...known, ...patch }, [known]), false);
  }
});

test('search normalization handles case, accents/diacritics, spacing and punctuation', () => {
  assert.equal(normalizeFoodSearchText('  Ndolé  &   Plantains!! '), 'ndole plantains');
  assert.equal(normalizeFoodSearchText('BÂTON-de_Manioc'), 'baton de manioc');
  assert.equal(normalizeFoodSearchText('Ndolè'), 'ndole');

  // Searching Ndolé with uppercase, unaccented, grave accent, extra spaces, or documented alias all find Ndolé
  for (const q of ['ndole', 'NDOLE', 'ndolè', '  ndolé  ', 'ndole with meat']) {
    const results = searchCatalogueFoods(q, allCatalogueFoods);
    assert.ok(results.length > 0, `Expected search results for query "${q}"`);
    assert.ok(
      results.some(f => f.id === 'sp1' || normalizeFoodSearchText(f.name).includes('ndole')),
      `Expected Ndolé match for query "${q}"`
    );
  }
});

test('catalogue search resolves already-documented English, French and local aliases without inventing data', () => {
  // 1. Documented in FoodAliasRegistry & commonFoods: 'sauce jaune' / 'yellow soup' -> Achu Soup (Yellow Soup) (td6)
  const yellowSoupResults = searchCatalogueFoods('  Sauce   Jaune ', allCatalogueFoods);
  assert.ok(yellowSoupResults.some(f => f.id === 'td6'), 'Expected "Sauce Jaune" to find Achu Soup (td6)');

  // 2. Documented in FoodAliasRegistry: 'riz et haricots', 'riz haricot', 'waakye' -> Rice and Beans (cp9)
  for (const alias of ['riz et haricots', 'RIZ HARICOT', 'waakye', 'beans & rice']) {
    const rbResults = searchCatalogueFoods(alias, allCatalogueFoods);
    assert.ok(rbResults.some(f => f.id === 'cp9'), `Expected "${alias}" to find Rice and Beans (cp9)`);
  }

  // 3. Documented in commonFoods & FoodAliasRegistry: 'baton de manioc' / 'bâton de manioc' / 'bobolo' / 'miondo'
  const batonResults = searchCatalogueFoods('baton de manioc', allCatalogueFoods);
  assert.ok(
    batonResults.some(f => f.id === 'sn14' || f.id === 'st8' || f.id === 'st9'),
    'Expected unaccented "baton de manioc" to match Cassava Stick / Bobolo / Miondo'
  );

  // 4. Documented in NutritionKnowledgeRepository & commonFoods: 'beignets' / 'makate' -> Puff Puff
  for (const puffAlias of ['beignets', 'MAKATE']) {
    const puffResults = searchCatalogueFoods(puffAlias, allCatalogueFoods);
    assert.ok(
      puffResults.some(f => normalizeFoodSearchText(f.name).includes('puff puff')),
      `Expected "${puffAlias}" to find Puff Puff`
    );
  }

  // 5. Documented in NutritionKnowledgeRepository & commonFoods: 'okazi' / 'waterleaf and okok' -> Eru (sp2)
  for (const eruAlias of ['okazi', 'waterleaf and okok']) {
    const eruResults = searchCatalogueFoods(eruAlias, allCatalogueFoods);
    assert.ok(eruResults.some(f => f.id === 'sp2'), `Expected "${eruAlias}" to find Eru (sp2)`);
  }

  // 6. Documented in compositeMeals: 'garri   eru' -> Gari & Eru (comp-gari-eru)
  const gariEruResults = searchCatalogueFoods('garri   eru', allCatalogueFoods);
  assert.ok(gariEruResults.some(f => f.id === 'comp-gari-eru'), 'Expected "garri   eru" to find Gari & Eru');
});

test('getRecentFoodsFromHistory deduplicates and orders strictly by latest timestamp descending (not frequency)', () => {
  // Rice and Beans logged 3 times earlier (t = 1000, 2000, 3000)
  // Ndolé logged once later (t = 4000)
  // Poulet DG logged once most recently (t = 5000)
  // Ndolé also logged once very early (t = 500) with unaccented name
  const history = [
    { id: 'c1', foodId: 'cp9', name: 'Rice and Beans', calories: 380, protein: 12, carbs: 65, fat: 8, servings: 1, mealCategory: 'Lunch', timestamp: 1000 },
    { id: 'c2', foodId: 'cp9', name: 'Rice and Beans', calories: 380, protein: 12, carbs: 65, fat: 8, servings: 1, mealCategory: 'Dinner', timestamp: 2000 },
    { id: 'c3', foodId: 'cp9', name: 'Rice and Beans', calories: 380, protein: 12, carbs: 65, fat: 8, servings: 1, mealCategory: 'Lunch', timestamp: 3000 },
    { id: 'c0', name: 'ndole', calories: 480, protein: 24, carbs: 18, fat: 35, servings: 1, mealCategory: 'Dinner', timestamp: 500 },
    { id: 'c4', foodId: 'sp1', name: 'Ndolé', calories: 480, protein: 24, carbs: 18, fat: 35, servings: 1, mealCategory: 'Dinner', timestamp: 4000 },
    { id: 'c5', foodId: 'td5', name: 'Poulet DG', calories: 580, protein: 35, carbs: 45, fat: 28, servings: 1, mealCategory: 'Dinner', timestamp: 5000 }
  ];

  const recent = getRecentFoodsFromHistory(history, allCatalogueFoods, 6);
  assert.equal(recent.length, 3, 'Should deduplicate repeated foods into 3 unique items');
  assert.deepEqual(
    recent.map(f => f.id),
    ['td5', 'sp1', 'cp9'],
    'Should order strictly by latest timestamp descending (Poulet DG @ 5000, Ndolé @ 4000, Rice and Beans @ 3000), not by frequency count'
  );
});

test('empty history returns empty recent foods and renders bilingual empty states', async () => {
  assert.deepEqual(getRecentFoodsFromHistory([], allCatalogueFoods, 6), []);

  const { dom, cleanup } = setupDOM();
  try {
    const container = dom.window.document.getElementById('root');
    const root = createRoot(container);
    const ctx = makeMockDataContext({ allConsumptions: [] });

    await act(async () => {
      setStoredLanguage('en');
      root.render(
        React.createElement(
          DataContext.Provider,
          { value: ctx },
          React.createElement(LogFoodView, { initialMeal: 'Lunch', onBack: () => {} })
        )
      );
    });

    const emptyEl = container.querySelector('[data-testid="recent-foods-empty"]');
    assert.ok(emptyEl, 'Expected empty recent history notice to be rendered');
    assert.match(emptyEl.textContent, /No recent foods in your history yet/i);
    assert.equal(container.querySelectorAll('[data-testid="recent-food-item"]').length, 0);

    // Switch to French and verify bilingual recent section and no-results state
    await act(async () => {
      setStoredLanguage('fr');
    });
    assert.match(container.textContent, /Aliments récents/);
    assert.match(container.querySelector('[data-testid="recent-foods-empty"]').textContent, /Aucun aliment récent dans votre historique/);

    // Verify custom food button is always visible
    const customBtn = container.querySelector('[data-testid="open-custom-food-btn"]');
    assert.ok(customBtn, 'Expected visible manual/custom food option');
    assert.match(customBtn.textContent, /Créer un aliment personnalisé/);

    await act(async () => {
      root.unmount();
    });
  } finally {
    cleanup();
  }
});

test('selecting a recent item opens the portion and confirmation flow and NEVER logs automatically', async () => {
  const { dom, cleanup } = setupDOM();
  try {
    const container = dom.window.document.getElementById('root');
    const root = createRoot(container);
    const loggedCalls = [];

    const history = [
      { id: 'h1', foodId: 'sp1', name: 'Ndolé', calories: 480, protein: 24, carbs: 18, fat: 35, servings: 1, mealCategory: 'Lunch', timestamp: 9000 },
      { id: 'h2', foodId: 'cp9', name: 'Rice and Beans', calories: 380, protein: 12, carbs: 65, fat: 8, servings: 1, mealCategory: 'Breakfast', timestamp: 8000 }
    ];

    const ctx = makeMockDataContext({
      allConsumptions: history,
      addConsumption: async (record) => {
        loggedCalls.push(record);
      }
    });

    await act(async () => {
      setStoredLanguage('en');
      root.render(
        React.createElement(
          DataContext.Provider,
          { value: ctx },
          React.createElement(LogFoodView, { initialMeal: 'Lunch', onBack: () => {} })
        )
      );
    });

    const recentButtons = Array.from(container.querySelectorAll('[data-testid="recent-food-item"]'));
    assert.equal(recentButtons.length, 2);
    assert.match(recentButtons[0].textContent, /Ndolé/);
    assert.match(recentButtons[1].textContent, /Rice and Beans/);

    // Tap the first recent item (Ndolé)
    await act(async () => {
      recentButtons[0].click();
    });

    // CRITICAL: Must NEVER log automatically on tap
    assert.equal(loggedCalls.length, 0, 'Tapping a recent food must NOT call addConsumption automatically');

    // Instead, the portion & confirmation view for Ndolé must be open
    assert.match(container.textContent, /Portion Size/i);
    assert.match(container.textContent, /Save Meal/i);

    // Choose Large portion (1.5x) and explicitly confirm by clicking Save Meal
    const buttons = Array.from(container.querySelectorAll('button'));
    const largeBtn = buttons.find(b => /Large/i.test(b.textContent || ''));
    assert.ok(largeBtn, 'Expected Large portion preset button in portion flow');

    await act(async () => {
      largeBtn.click();
    });

    assert.equal(loggedCalls.length, 0, 'Selecting a portion preset must still wait for explicit Save Meal confirmation');

    const saveBtn = Array.from(container.querySelectorAll('button')).find(b => /Save Meal/i.test(b.textContent || ''));
    assert.ok(saveBtn, 'Expected Save Meal confirmation button');

    await act(async () => {
      saveBtn.click();
    });

    assert.equal(loggedCalls.length, 1, 'addConsumption should be called once after explicit Save Meal click');
    assert.equal(loggedCalls[0].foodId, 'sp1');
    assert.equal(loggedCalls[0].name, 'Ndolé');
    assert.equal(loggedCalls[0].servings, 1.5);

    await act(async () => {
      root.unmount();
    });
  } finally {
    cleanup();
  }
});

test('active-user isolation on account switch prevents private history, custom food, or selected food leakage', async () => {
  const { dom, cleanup } = setupDOM();
  try {
    const container = dom.window.document.getElementById('root');
    const root = createRoot(container);

    const aliceHistory = [
      { id: 'a1', foodId: 'custom-alice-1', name: 'Alice Secret Stew', calories: 410, protein: 28, carbs: 30, fat: 16, servings: 1, mealCategory: 'Dinner', timestamp: 12000 },
      { id: 'a2', foodId: 'td5', name: 'Poulet DG', calories: 580, protein: 35, carbs: 45, fat: 28, servings: 1, mealCategory: 'Lunch', timestamp: 11000 }
    ];
    const aliceCustomFoods = [
      { id: 'custom-alice-1', name: 'Alice Secret Stew', calories: 410, protein: 28, carbs: 30, fat: 16, servingSizeText: '1 bowl (320g)', category: 'Custom', isCustom: true, createdAt: 10000 }
    ];

    const aliceCtx = makeMockDataContext({
      settings: { id: 'user:alice', dailyCalorieGoal: 2000, goalAutoCalculated: true, onboardingComplete: true },
      allConsumptions: aliceHistory,
      customFoods: aliceCustomFoods
    });

    await act(async () => {
      setStoredLanguage('en');
      root.render(
        React.createElement(
          DataContext.Provider,
          { value: aliceCtx },
          React.createElement(LogFoodView, { initialMeal: 'Dinner', onBack: () => {} })
        )
      );
    });

    // Verify Alice sees her private recent foods
    const aliceRecents = Array.from(container.querySelectorAll('[data-testid="recent-food-item"]'));
    assert.equal(aliceRecents.length, 2);
    assert.match(aliceRecents[0].textContent, /Alice Secret Stew/);

    // Alice opens her private food into the portion confirmation screen
    await act(async () => {
      aliceRecents[0].click();
    });
    assert.match(container.textContent, /Alice Secret Stew/);
    assert.match(container.textContent, /Save Meal/);

    // Now switch active account to Guest (or another user Bob) with isolated empty history
    const guestCtx = makeMockDataContext({
      settings: { id: 'guest', dailyCalorieGoal: 2000, goalAutoCalculated: true, onboardingComplete: true },
      allConsumptions: [],
      customFoods: []
    });

    await act(async () => {
      root.render(
        React.createElement(
          DataContext.Provider,
          { value: guestCtx },
          React.createElement(LogFoodView, { initialMeal: 'Dinner', onBack: () => {} })
        )
      );
    });

    // Alice's open selectedFood and recent history must be completely cleared
    assert.doesNotMatch(container.textContent, /Alice Secret Stew/, 'Private history or open selectedFood must never leak after account switch');
    assert.equal(container.querySelectorAll('[data-testid="recent-food-item"]').length, 0);
    assert.ok(container.querySelector('[data-testid="recent-foods-empty"]'));

    await act(async () => {
      root.unmount();
    });
  } finally {
    cleanup();
  }
});

test('offline usability: catalogue search and local recent history work without network', async () => {
  const { dom, cleanup } = setupDOM();
  const origFetch = globalThis.fetch;
  globalThis.fetch = async () => {
    throw new Error('Network offline');
  };

  try {
    const container = dom.window.document.getElementById('root');
    const root = createRoot(container);

    const localHistory = [
      { id: 'off-1', foodId: 'sp2', name: 'Eru', calories: 450, protein: 20, carbs: 15, fat: 35, servings: 1, mealCategory: 'Lunch', timestamp: 15000 }
    ];

    const ctx = makeMockDataContext({ allConsumptions: localHistory });

    await act(async () => {
      setStoredLanguage('fr');
      root.render(
        React.createElement(
          DataContext.Provider,
          { value: ctx },
          React.createElement(LogFoodView, { initialMeal: 'Lunch', onBack: () => {} })
        )
      );
    });

    // Recent foods render offline from local data
    const recentItems = container.querySelectorAll('[data-testid="recent-food-item"]');
    assert.equal(recentItems.length, 1);
    assert.match(recentItems[0].textContent, /Eru/);

    // Catalogue search with French alias works offline without network calls
    const offlineResults = searchCatalogueFoods('riz et haricots', allCatalogueFoods);
    assert.ok(offlineResults.some(f => f.id === 'cp9'));

    await act(async () => {
      root.unmount();
    });
  } finally {
    globalThis.fetch = origFetch;
    cleanup();
  }
});

test('EN/FR user-facing copy across home, onboarding, welcome, and scan/summary avoids misleading portion-measurement or medical claims', () => {
  // 1. Home empty-state must NOT claim photo estimates or measures portions automatically
  assert.doesNotMatch(translations.en.snap_first_meal_desc, /estimate portions|measure portions/i);
  assert.doesNotMatch(translations.fr.snap_first_meal_desc, /estimera les portions|mesurera les portions/i);
  assert.match(translations.en.snap_first_meal_desc, /suggest dishes|choose or enter your portion|estimated nutrition/i);
  assert.match(translations.fr.snap_first_meal_desc, /suggérer un plat|choisissez ou saisissez votre portion|estimations nutritionnelles/i);

  // 2. Onboarding copy must describe dish suggestions, portion confirmation, and general (non-medical) estimates
  assert.match(translations.en.subtagline, /suggest dishes|confirm your portion|estimated nutrition/i);
  assert.match(translations.fr.subtagline, /suggérer un plat|confirmez votre portion|estimations nutritionnelles/i);
  assert.doesNotMatch(translations.fr.onboarding_body_desc, /précisément/i);
  assert.match(translations.en.onboarding_body_desc, /general estimates/i);
  assert.match(translations.fr.onboarding_body_desc, /estimations générales/i);

  // 3. Welcome copy must not claim precision measurement or complete coverage of all Cameroonian foods
  assert.doesNotMatch(translations.fr.welcome_subtitle, /avec précision/i);
  assert.match(translations.en.welcome_feature_2, /Common local dishes.*estimates/i);
  assert.match(translations.fr.welcome_feature_2, /Plats locaux courants.*estimations/i);

  // 4. Scan and summary copy must clearly state dish suggestions, portion confirmation, and ingredient/preparation variability
  assert.match(translations.en.scan_analyzing_photo, /suggestions/i);
  assert.match(translations.fr.scan_analyzing_photo, /suggestions/i);
  assert.match(translations.en.scan_analyzing_photo_sub, /confirm your portion/i);
  assert.match(translations.fr.scan_analyzing_photo_sub, /confirmerez votre portion/i);
  assert.match(translations.en.summary_total_calories, /Estimated/i);
  assert.match(translations.fr.summary_total_calories, /estimées/i);
  assert.match(translations.en.nutrition_variability_note, /varies by ingredients, oil, and preparation/i);
  assert.match(translations.fr.nutrition_variability_note, /varie selon les ingrédients, l’huile et la préparation/i);
});

test('describeFoodServingBasis and LogFoodView display actual serving basis (with and without grams), estimate labels, and honest source disclosure in EN/FR', async () => {
  // Case A: Food with documented gram serving (Ndolé: 1 bowl (300g), 420 kcal)
  const ndole = allCatalogueFoods.find(f => f.id === 'sp1');
  assert.ok(ndole, 'Expected Ndolé (sp1) in catalogue');

  const ndoleBasisEn = describeFoodServingBasis(ndole, 'en');
  assert.equal(ndoleBasisEn.hasGramBasis, true);
  assert.equal(ndoleBasisEn.baseGrams, 300);
  assert.match(ndoleBasisEn.basisLine, /1 bowl \(300g\).*~420 kcal per 300g/i);
  assert.match(ndoleBasisEn.sourceNote, /General catalogue estimate.*no external source documented/i);

  const ndoleBasisFr = describeFoodServingBasis(ndole, 'fr');
  assert.match(ndoleBasisFr.basisLine, /1 bowl \(300g\).*~420 kcal pour 300g/i);
  assert.match(ndoleBasisFr.sourceNote, /Estimation générale du catalogue.*aucune source externe documentée/i);

  // Case B: Food WITHOUT documented gram serving (e.g. "2 eggs" or "1 sandwich (1/2 baguette + 2 eggs)")
  const nonGramFood =
    allCatalogueFoods.find(f => f.servingSizeText && !/\d+\s*g\b/i.test(f.servingSizeText)) || {
      id: 'bf-eggs',
      name: 'Boiled Eggs',
      calories: 140,
      protein: 12,
      carbs: 1,
      fat: 10,
      servingSizeText: '2 eggs',
      category: 'Breakfast Foods'
    };

  const nonGramBasisEn = describeFoodServingBasis(nonGramFood, 'en');
  assert.equal(nonGramBasisEn.hasGramBasis, false);
  assert.equal(nonGramBasisEn.baseGrams, null);
  assert.match(nonGramBasisEn.basisLine, /per serving · gram weight not documented/i);
  assert.doesNotMatch(nonGramBasisEn.basisLine, /\d+g\)/, 'Must never fabricate gram weight when servingSizeText has no grams');

  const nonGramBasisFr = describeFoodServingBasis(nonGramFood, 'fr');
  assert.match(nonGramBasisFr.basisLine, /par portion · poids en grammes non documenté/i);

  // Case C: Custom food source disclosure
  const customFood = {
    id: 'custom-test-1',
    name: 'Homemade Sauce',
    calories: 250,
    protein: 10,
    carbs: 20,
    fat: 12,
    servingSizeText: '1 ladle',
    category: 'Custom',
    isCustom: true
  };
  const customBasisEn = describeFoodServingBasis(customFood, 'en');
  assert.equal(customBasisEn.isCustom, true);
  assert.match(customBasisEn.sourceNote, /User-entered values · source not independently verified/i);

  // Render LogFoodView with gram-based food and non-gram food to verify DOM display
  const { dom, cleanup } = setupDOM();
  try {
    const container = dom.window.document.getElementById('root');
    const root = createRoot(container);
    const ctx = makeMockDataContext();

    // 1. Render with Ndolé (has 300g basis) in English
    await act(async () => {
      setStoredLanguage('en');
      root.render(
        React.createElement(
          DataContext.Provider,
          { value: ctx },
          React.createElement(LogFoodView, { initialMeal: 'Lunch', initialFood: ndole, onBack: () => {} })
        )
      );
    });

    const basisTextEl = container.querySelector('[data-testid="food-serving-basis-text"]');
    const sourceNoteEl = container.querySelector('[data-testid="food-source-transparency-note"]');
    const macrosBoxEl = container.querySelector('[data-testid="food-macros-estimates"]');
    assert.ok(basisTextEl, 'Expected serving basis text element');
    assert.ok(sourceNoteEl, 'Expected source transparency note element');
    assert.ok(macrosBoxEl, 'Expected macros estimates box');

    assert.match(basisTextEl.textContent, /1 bowl \(300g\) \(~420 kcal per 300g\)/);
    assert.match(sourceNoteEl.textContent, /no external source documented; varies by ingredients, oil, and preparation/i);
    assert.match(macrosBoxEl.textContent, /Estimated macros for 1 bowl \(300g\)/i);
    assert.match(macrosBoxEl.textContent, /~28g/);
    assert.match(macrosBoxEl.textContent, /~15g/);
    assert.match(macrosBoxEl.textContent, /~30g/);
    assert.match(container.textContent, /Estimated calories/i);

    // 2. Render with non-gram food in French
    await act(async () => {
      setStoredLanguage('fr');
      root.render(
        React.createElement(
          DataContext.Provider,
          { value: ctx },
          React.createElement(LogFoodView, { initialMeal: 'Breakfast', initialFood: nonGramFood, onBack: () => {} })
        )
      );
    });

    const frBasisText = container.querySelector('[data-testid="food-serving-basis-text"]').textContent;
    const frSourceText = container.querySelector('[data-testid="food-source-transparency-note"]').textContent;
    assert.match(frBasisText, /par portion · poids en grammes non documenté/);
    assert.match(frSourceText, /aucune source externe documentée/);
    assert.match(container.textContent, /Calories estimées/);

    await act(async () => {
      root.unmount();
    });
  } finally {
    cleanup();
  }
});


