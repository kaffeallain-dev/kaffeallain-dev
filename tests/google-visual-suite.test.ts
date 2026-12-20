import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { commonFoods } from '../src/data/foodDatabase';
import {
  sanitizeBox2d,
  sanitizeUserHint,
  sanitizeVisibleIngredients,
  sanitizeCookingStyle,
  parseJsonObjectFromText,
  sanitizeNutritionLabelPayload,
  sanitizeMenuScanPayload,
  extractGroundingSources,
  sanitizeGroundedFoodLookup,
  sanitizeVisualQaAnswer,
  sanitizeParsedMealText
} from '../src/server/googleVisualHelpers';
import { matchDetectedFoodsToCatalog } from '../src/server/detectFoodCatalogMatcher';
import { FoodDetectionEngine } from '../src/features/vision/domain/detection/FoodDetectionEngine';
import { ResultsScreen } from '../src/components/ResultsScreen';
import { CameraScreen } from '../src/components/CameraScreen';
import { searchCatalogueFoods } from '../src/lib/manualFood';
import { isAlcoholicDrink, isSweetenedDrink, isFoodBlockedByDietaryPreference } from '../src/features/nutrition/foodClassifiers';
import type { FoodRecognitionResult } from '../src/features/vision/domain/pipeline/FoodRecognitionPipelineTypes';
import express from 'express';

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

function withDom(fn: (dom: JSDOM) => Promise<void>) {
  return async () => {
    const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', {
      url: 'http://localhost:3000'
    });
    const prevWindow = (globalThis as any).window;
    const prevDocument = (globalThis as any).document;
    const prevLocalStorage = (globalThis as any).localStorage;
    const prevHTMLElement = (globalThis as any).HTMLElement;
    const prevMatchMedia = (dom.window as any).matchMedia;

    (globalThis as any).window = dom.window;
    (globalThis as any).document = dom.window.document;
    (globalThis as any).localStorage = dom.window.localStorage;
    (globalThis as any).HTMLElement = dom.window.HTMLElement;
    (dom.window as any).matchMedia = () => ({
      matches: true,
      addEventListener: () => {},
      removeEventListener: () => {}
    });
    dom.window.localStorage.setItem('mboafit_lang', 'en');

    try {
      await fn(dom);
    } finally {
      (dom.window as any).matchMedia = prevMatchMedia;
      if (prevWindow === undefined) delete (globalThis as any).window;
      else (globalThis as any).window = prevWindow;
      if (prevDocument === undefined) delete (globalThis as any).document;
      else (globalThis as any).document = prevDocument;
      if (prevLocalStorage === undefined) delete (globalThis as any).localStorage;
      else (globalThis as any).localStorage = prevLocalStorage;
      if (prevHTMLElement === undefined) delete (globalThis as any).HTMLElement;
      else (globalThis as any).HTMLElement = prevHTMLElement;
      dom.window.close();
    }
  };
}

test('sanitizeBox2d validates, clamps, and rejects inverted or degenerate boxes', () => {
  assert.deepEqual(sanitizeBox2d([100, 200, 600, 800]), [100, 200, 600, 800]);
  assert.deepEqual(sanitizeBox2d([-20, 50, 1200, 999.6]), [0, 50, 1000, 1000]);
  assert.equal(sanitizeBox2d([600, 200, 100, 800]), undefined); // inverted y
  assert.equal(sanitizeBox2d([100, 800, 600, 200]), undefined); // inverted x
  assert.equal(sanitizeBox2d([100, 200, 105, 800]), undefined); // too thin
  assert.equal(sanitizeBox2d([100, 200, 300]), undefined); // wrong length
  assert.equal(sanitizeBox2d([NaN, 0, 500, 500]), undefined);
});

test('visual metadata sanitizers clean user hints, cooking styles, and ingredient chips', () => {
  assert.equal(sanitizeUserHint('  extra   fish\nwith palm oil  '), 'extra fish with palm oil');
  assert.equal(sanitizeCookingStyle('  grilled  '), 'grilled');
  assert.deepEqual(
    sanitizeVisibleIngredients(['Palm oil', 'palm oil', 'Groundnuts', 'Leafy greens', 'Fish', 'Plantain', 'Extra']),
    ['Palm oil', 'Groundnuts', 'Leafy greens', 'Fish', 'Plantain']
  );
  assert.equal(sanitizeVisibleIngredients([]), undefined);
});

test('parseJsonObjectFromText parses raw, fenced, and prose-wrapped JSON objects', () => {
  assert.deepEqual(parseJsonObjectFromText('{"name":"Ndole","calories":420}'), { name: 'Ndole', calories: 420 });
  assert.deepEqual(parseJsonObjectFromText('Here you go:\n```json\n{"found":true}\n```'), { found: true });
  assert.deepEqual(parseJsonObjectFromText('Result: {"found":false,"items":[]} end.'), { found: false, items: [] });
  assert.equal(parseJsonObjectFromText('not json'), null);
});

test('matchDetectedFoodsToCatalog preserves box2d, cookingStyle, and visibleIngredients', () => {
  const results = matchDetectedFoodsToCatalog(
    [
      {
        detectedName: 'Ndole',
        confidence: 0.92,
        category: 'Traditional Dishes',
        suggestedPortionLabel: '1 bowl',
        box_2d: [120, 80, 640, 520],
        cookingStyle: 'stewed',
        visibleIngredients: ['bitterleaf', 'peanuts', 'beef']
      },
      {
        detectedName: 'Mystery Galactic Dish Zzz',
        confidence: 0.41,
        box_2d: [50, 550, 300, 900],
        cookingStyle: 'baked',
        visibleIngredients: ['sauce']
      }
    ],
    commonFoods
  );

  assert.equal(results.length, 2);
  assert.equal(results[0].matched, true);
  assert.deepEqual(results[0].box2d, [120, 80, 640, 520]);
  assert.equal(results[0].cookingStyle, 'stewed');
  assert.deepEqual(results[0].visibleIngredients, ['bitterleaf', 'peanuts', 'beef']);
  assert.equal(results[1].matched, false);
  assert.deepEqual(results[1].box2d, [50, 550, 300, 900]);
  assert.equal(results[1].cookingStyle, 'baked');
});

test('FoodDetectionEngine converts box2d to pixel boundingBox, forwards userHint, and never invents portions/grams', async () => {
  const origFetch = globalThis.fetch;
  let capturedBody: any = null;
  globalThis.fetch = (async (_url: string, init?: RequestInit) => {
    capturedBody = init?.body ? JSON.parse(String(init.body)) : null;
    return {
      ok: true,
      status: 200,
      json: async () => ({
        foods: [
          {
            detectedName: 'Ndole',
            confidence: 0.91,
            matched: true,
            matchedFoodId: 'tr1',
            box2d: [100, 200, 600, 800],
            cookingStyle: 'simmered',
            visibleIngredients: ['bitterleaf', 'groundnuts']
          }
        ],
        modelUsed: 'gemini-4-hydrogen'
      })
    } as Response;
  }) as typeof fetch;

  try {
    const res = await FoodDetectionEngine.detect({
      imageUri: 'data:image/jpeg;base64,/9j/4AAQ',
      base64Data: '/9j/4AAQ',
      imageWidth: 1000,
      imageHeight: 500,
      userHint: 'extra groundnut sauce'
    });

    assert.equal(capturedBody.userHint, 'extra groundnut sauce');
    assert.equal(res.modelUsed, 'gemini-4-hydrogen');
    assert.equal(res.detections.length, 1);
    const f = res.detections[0];
    assert.deepEqual(f.box2d, [100, 200, 600, 800]);
    assert.deepEqual(f.boundingBox, { xMin: 200, yMin: 50, xMax: 800, yMax: 300 });
    assert.equal(f.cookingStyle, 'simmered');
    assert.deepEqual(f.visibleIngredients, ['bitterleaf', 'groundnuts']);
    assert.equal(f.portion, null);
    assert.equal(f.estimatedWeight, null);
  } finally {
    globalThis.fetch = origFetch;
  }
});

test('sanitizeNutritionLabelPayload clamps valid labels and marks missing calories as not found', () => {
  const valid = sanitizeNutritionLabelPayload({
    found: true,
    productName: 'Sardines in Oil',
    brand: 'Titus',
    servingSizeText: '1 can (125g)',
    calories: 240,
    protein: 22.5,
    carbs: 0,
    fat: 16.2,
    sodiumMg: 450,
    confidence: 0.94
  });
  assert.equal(valid.found, true);
  assert.equal(valid.calories, 240);
  assert.equal(valid.sodiumMg, 450);

  const missing = sanitizeNutritionLabelPayload({ found: false, productName: '', calories: NaN });
  assert.equal(missing.found, false);
  assert.equal(missing.calories, 0);
});

test('sanitizeMenuScanPayload matches catalogue dishes and keeps unmatched items as estimates', () => {
  const res = sanitizeMenuScanPayload(
    {
      sourceType: 'menu',
      summary: 'Local grill board',
      items: [
        { name: 'Ndole', category: 'Traditional Dishes', servingSizeText: '1 bowl', estimatedCalories: 480, estimatedProtein: 22, estimatedCarbs: 15, estimatedFat: 34 },
        { name: 'Grilled Mystery Wrap', category: 'Street Foods', servingSizeText: '1 wrap', estimatedCalories: 390, estimatedProtein: 18, estimatedCarbs: 42, estimatedFat: 16 }
      ]
    },
    commonFoods
  );
  assert.equal(res.sourceType, 'menu');
  assert.equal(res.items.length, 2);
  assert.equal(res.items[0].matched, true);
  assert.ok(res.items[0].matchedFoodId);
  assert.equal(res.items[1].matched, false);
  assert.equal(res.items[1].isEstimate, true);
});

test('extractGroundingSources keeps only unique https URLs and blocks http/javascript', () => {
  const sources = extractGroundingSources({
    candidates: [
      {
        groundingMetadata: {
          groundingChunks: [
            { web: { title: 'USDA', uri: 'https://fdc.nal.usda.gov/food-details' } },
            { web: { title: 'Duplicate', uri: 'https://fdc.nal.usda.gov/food-details' } },
            { web: { title: 'Insecure', uri: 'http://example.com/food' } },
            { web: { title: 'XSS', uri: 'javascript:alert(1)' } },
            { web: { title: 'Open Food Facts', uri: 'https://world.openfoodfacts.org/product/123' } }
          ]
        }
      }
    ]
  });
  assert.equal(sources.length, 2);
  assert.equal(sources[0].uri, 'https://fdc.nal.usda.gov/food-details');
  assert.equal(sources[1].uri, 'https://world.openfoodfacts.org/product/123');
});

test('sanitizeGroundedFoodLookup and sanitizeVisualQaAnswer enforce safe bounds and non-medical guidance', () => {
  const grounded = sanitizeGroundedFoodLookup(
    {
      found: true,
      name: 'Fufu Corn',
      servingSizeText: '200g',
      calories: 210,
      protein: 4,
      carbs: 46,
      fat: 1
    },
    [{ title: 'USDA', uri: 'https://fdc.nal.usda.gov' }],
    ['fufu corn nutrition']
  );
  assert.equal(grounded.found, true);
  assert.equal(grounded.isEstimate, true);
  assert.equal(grounded.sources.length, 1);

  const safeAnswer = sanitizeVisualQaAnswer('This plate looks rich in leafy greens and peanuts.', 'en');
  assert.match(safeAnswer, /leafy greens/);

  const blocked = sanitizeVisualQaAnswer('This meal can cure diabetes and you should stop taking your medication.', 'en');
  assert.match(blocked, /not medical advice/i);
});

test('sanitizeParsedMealText multiplies matched catalogue items and keeps unmatched items as estimates', () => {
  const parsed = sanitizeParsedMealText(
    {
      items: [
        { name: 'Puff-Puff', quantityMultiplier: 2, servingLabel: '2 balls', estimatedCalories: 150, estimatedProtein: 3, estimatedCarbs: 22, estimatedFat: 5 },
        { name: 'Rare Artisan Berry Tea', quantityMultiplier: 1, servingLabel: '1 mug', estimatedCalories: 40, estimatedProtein: 0, estimatedCarbs: 9, estimatedFat: 0 }
      ]
    },
    commonFoods
  );
  assert.equal(parsed.found, true);
  assert.equal(parsed.items.length, 2);
  assert.equal(parsed.items[0].quantityMultiplier, 2);
  assert.equal(parsed.items[1].matched, false);
  assert.equal(parsed.items[1].calories, 40);
});

test(
  'ResultsScreen renders spatial box overlay, visual cues, Google Search grounding button on uncatalogued items, and visual Q&A',
  withDom(async (dom) => {
    const container = dom.window.document.getElementById('root')!;
    const root = createRoot(container);
    const mockResult: FoodRecognitionResult = {
      image: {
        image: 'data:image/jpeg;base64,AAA',
        width: 800,
        height: 600,
        mimeType: 'image/jpeg',
        quality: { score: 0.9, warnings: [], isAcceptable: true }
      } as any,
      analysis: null,
      processingTimeMs: 420,
      modelUsed: 'gemini-4-hydrogen',
      items: [
        {
          detectionId: 'item-1',
          detectedLabel: 'Ndole',
          detectionConfidence: 0.93,
          intelligence: {} as any,
          match: { status: 'MATCHED', matches: [] } as any,
          nutritionStatus: 'matched',
          box2d: [100, 100, 650, 620],
          cookingStyle: 'stewed',
          visibleIngredients: ['bitterleaf', 'groundnuts'],
          estimatedPortion: {
            estimatedWeight: null,
            confidence: 0,
            portionConfidenceLevel: 'unmeasured',
            baseServingGrams: 350,
            isConfirmed: false,
            selectedPreset: 'regular',
            portionDescription: 'Confirm portion',
            errorMargin: null
          }
        },
        {
          detectionId: 'item-2',
          detectedLabel: 'Unlisted Street Wrap',
          detectionConfidence: 0.72,
          intelligence: {} as any,
          match: { status: 'NO_MATCH', matches: [] } as any,
          nutritionStatus: 'needs_confirmation',
          isUncataloguedEstimate: true,
          uncataloguedEstimate: {
            portionLabel: '1 wrap',
            calories: 380,
            protein: 14,
            carbs: 42,
            fat: 16,
            isEstimate: true
          },
          box2d: [200, 640, 750, 940],
          estimatedPortion: {
            estimatedWeight: null,
            confidence: 0,
            portionConfidenceLevel: 'unmeasured',
            baseServingGrams: null,
            isConfirmed: false,
            selectedPreset: 'regular',
            portionDescription: 'Confirm portion',
            errorMargin: null
          }
        }
      ]
    };

    await act(async () => {
      root.render(
        React.createElement(ResultsScreen, {
          result: mockResult,
          onConfirm: () => {},
          onRetake: () => {}
        })
      );
    });

    // Spatial boxes default off for a clean photo; toggling Boxes reveals them
    assert.equal(container.querySelector('[data-testid="results-spatial-overlay"]'), null, 'spatial overlay should start hidden');
    const toggleBoxesBtn = container.querySelector('[data-testid="results-toggle-boxes-btn"]') as HTMLButtonElement | null;
    assert.ok(toggleBoxesBtn, 'box toggle button should render');
    await act(async () => {
      toggleBoxesBtn?.click();
    });
    assert.ok(container.querySelector('[data-testid="results-spatial-overlay"]'), 'spatial overlay should appear after toggling Boxes');
    assert.ok(container.querySelector('[data-testid="results-visual-cues"]'), 'visual cues should render inside Scan details');
    assert.ok(container.querySelector('[data-testid="results-google-ground-btn"]'), 'AI nutrition lookup button should render on uncatalogued item');
    assert.ok(container.querySelector('[data-testid="results-visual-qa"]'), 'Visual Q&A panel should render');

    await act(async () => {
      root.unmount();
    });
  })
);

test(
  'CameraScreen renders Plate, Label, Menu, and Code capture modes plus optional plate note toggle',
  withDom(async (dom) => {
    const container = dom.window.document.getElementById('root')!;
    const root = createRoot(container);

    await act(async () => {
      root.render(
        React.createElement(CameraScreen, {
          onCapture: () => {},
          onClose: () => {},
          isPro: true
        })
      );
    });

    const text = container.textContent || '';
    assert.match(text, /Plate/);
    assert.match(text, /Label/);
    assert.match(text, /Menu/);
    assert.match(text, /Code/);
    assert.equal(container.querySelector('[data-testid="camera-tools-panel"]'), null, 'pro tools panel should start collapsed');
    const toolsToggle = container.querySelector('[data-testid="camera-tools-toggle"]') as HTMLButtonElement | null;
    assert.ok(toolsToggle, 'camera-tools-toggle should render in plate mode');
    await act(async () => {
      toolsToggle?.click();
    });
    const hintToggle = container.querySelector('[data-testid="camera-hint-toggle"]') as HTMLButtonElement | null;
    assert.ok(hintToggle, 'camera-hint-toggle should render inside expanded pro tools panel');

    await act(async () => {
      hintToggle?.click();
    });
    assert.ok(container.querySelector('[data-testid="camera-hint-input"]'), 'camera-hint-input should expand on click');

    await act(async () => {
      root.unmount();
    });
  })
);

test('Express 4 POST handler with express.json() does not prematurely abort when listening on res.on("close")', async () => {
  const app = express();
  app.post('/probe', express.json(), async (_req, res) => {
    const controller = new AbortController();
    const onClose = () => {
      if (!res.writableEnded) controller.abort();
    };
    res.on('close', onClose);
    try {
      await new Promise(resolve => setTimeout(resolve, 60));
      res.json({ abortedDuringHandler: controller.signal.aborted });
    } finally {
      res.off('close', onClose);
    }
  });

  const server = app.listen(0);
  try {
    const addr = server.address() as { port: number };
    const resp = await fetch(`http://127.0.0.1:${addr.port}/probe`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sample: 'fanta' })
    });
    assert.equal(resp.status, 200);
    const body = await resp.json();
    assert.equal(body.abortedDuringHandler, false);
  } finally {
    server.close();
  }
});

test('Expanded 620+ catalogue matches Fanta and Cameroon beers cleanly with accurate dietary/alcohol classifiers', () => {
  assert.ok(commonFoods.length >= 620, `Expected >= 620 unique items, got ${commonFoods.length}`);

  const fantaMatches = searchCatalogueFoods('fanta', commonFoods, 20);
  assert.ok(fantaMatches.length >= 6, `Expected multiple Fanta formats/flavors, got ${fantaMatches.length}`);

  const detectedDrinks = matchDetectedFoodsToCatalog(
    [
      { detectedName: 'Fanta Orange 330ml can', confidence: 0.96, category: 'Drinks' },
      { detectedName: 'Manyan beer 650ml bottle', confidence: 0.92, category: 'Drinks' },
      { detectedName: 'Doppel Munich 330ml', confidence: 0.91, category: 'Drinks' },
      { detectedName: 'Guinness Smooth 650ml', confidence: 0.93, category: 'Drinks' },
      { detectedName: '33 Export 500ml can', confidence: 0.9, category: 'Drinks' },
      { detectedName: 'Castel Beer 650ml', confidence: 0.9, category: 'Drinks' },
      { detectedName: 'Mutzig Lager 650ml', confidence: 0.9, category: 'Drinks' },
      { detectedName: 'Kadji Beer 330ml', confidence: 0.9, category: 'Drinks' }
    ],
    commonFoods
  );
  for (const d of detectedDrinks) {
    assert.equal(d.matched, true, `Expected catalogue match for ${d.detectedName}`);
  }

  // Non-alcoholic fruit cocktails must NOT be falsely classified as alcohol
  assert.equal(isAlcoholicDrink('Djino Cocktail (500ml Bottle)', 'Drinks'), false);
  assert.equal(isAlcoholicDrink('Planet Cocktail (650ml Glass Bottle)', 'Drinks'), false);
  assert.equal(isSweetenedDrink('Djino Cocktail (500ml Bottle)', 55, 225, 'Drinks'), true);
  assert.equal(isAlcoholicDrink('Manyan Beer (650ml Bottle)', 'Drinks'), true);
  assert.equal(isAlcoholicDrink('Doppel Munich Lager (330ml Bottle)', 'Drinks'), true);
  assert.equal(isAlcoholicDrink('Guinness Smooth (650ml Bottle)', 'Drinks'), true);
  assert.equal(isFoodBlockedByDietaryPreference('Manyan Beer (650ml Bottle)', 'Drinks', ['Halal'], []), true);
  assert.equal(isFoodBlockedByDietaryPreference('Ndomba de Poisson (Catfish Parcel)', 'Traditional Dishes', ['Vegetarian'], []), true);
  assert.equal(isFoodBlockedByDietaryPreference('CamLait / Dolait Drinking Yogurt (250ml)', 'Drinks', ['Dairy-Free'], []), true);
});

test('Black beans and common bean dishes match directly in catalogue', () => {
  const matches = matchDetectedFoodsToCatalog(
    [
      { detectedName: 'Black beans', confidence: 0.92, category: 'Protein Sources' },
      { detectedName: 'Cooked black beans', confidence: 0.89, category: 'Protein Sources' },
      { detectedName: 'Black bean stew', confidence: 0.88, category: 'Traditional Dishes' }
    ],
    commonFoods
  );
  for (const m of matches) {
    assert.equal(m.matched, true, `Expected catalogue match for ${m.detectedName}`);
    assert.ok(m.matchedFoodId, `Expected matchedFoodId for ${m.detectedName}`);
  }
});
