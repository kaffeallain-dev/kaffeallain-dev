import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { JSDOM } from 'jsdom';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { commonFoods } from '../src/data/foodDatabase';
import { getProEntitlement, hasProEarlyAccessInterest } from '../src/features/entitlements/proEntitlement';
import { detectEatingPatterns } from '../src/features/nutrition/patternDetectionEngine';
import { evaluatePersonalNutritionProfile } from '../src/features/nutrition/nutritionIntelligenceEngine';
import { computeProInsights } from '../src/features/insights/proInsightsEngine';
import { isFoodBlockedByDietaryPreference, isWaterOrUnsweetenedDrink } from '../src/features/nutrition/foodClassifiers';
import { toLocalDateKey, shiftLocalDateKey } from '../src/lib/dateUtils';
import type { ConsumptionRecord, UserProfile } from '../src/types';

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
    }
  };
}

test('1. getProEntitlement respects expired subscription even when legacy firestoreIsPro is true', () => {
  const now = 1_750_000_000_000;
  const expired = getProEntitlement('uid-expired', {
    firestoreIsPro: true,
    firestoreSubscription: { tier: 'pro', status: 'active', expiresAt: now - 5_000 },
    now
  });
  assert.equal(expired.isPro, false);

  const active = getProEntitlement('uid-active', {
    firestoreIsPro: true,
    firestoreSubscription: { tier: 'pro', status: 'active', expiresAt: now + 60_000 },
    now
  });
  assert.equal(active.isPro, true);
  assert.equal(active.source, 'firestore');

  const legacyBoolOnly = getProEntitlement('uid-legacy', {
    firestoreIsPro: true,
    now
  });
  assert.equal(legacyBoolOnly.isPro, true);
  assert.equal(legacyBoolOnly.source, 'firestore');
});

test('2. computeProInsights covers all 7 grounded insights, ethanol gap, dietary-safe swaps, weights & streak', () => {
  const anchor = new Date(2026, 11, 14, 15, 0, 0); // Monday
  const todayKey = toLocalDateKey(anchor);
  const yesterdayKey = shiftLocalDateKey(todayKey, -1);
  const twoDaysAgoKey = shiftLocalDateKey(todayKey, -2); // Saturday
  const dayBeforeKey = shiftLocalDateKey(todayKey, -3); // Friday

  const tsAt = (dateKey: string, hour: number, minute = 0) => {
    const [y, m, d] = dateKey.split('-').map(Number);
    return new Date(y, m - 1, d, hour, minute, 0).getTime();
  };

  const logs: ConsumptionRecord[] = [
    // Today (Monday) — logged
    {
      id: 'm1',
      name: 'Ndolé',
      foodId: 'sp1',
      category: 'Soups',
      calories: 420,
      protein: 28,
      carbs: 15,
      fat: 30,
      fiber: 4,
      servings: 1,
      mealCategory: 'Lunch',
      timestamp: tsAt(todayKey, 12, 30)
    },
    {
      id: 'm2',
      name: 'Water',
      foodId: 'dr12',
      category: 'Drinks',
      calories: 0,
      protein: 0,
      carbs: 0,
      fat: 0,
      sugar: 0,
      servings: 1,
      mealCategory: 'Lunch',
      timestamp: tsAt(todayKey, 12, 35)
    },
    {
      id: 'm3',
      name: 'Puff Puff',
      foodId: 'sf1',
      category: 'Street Foods',
      calories: 380,
      protein: 6,
      carbs: 55,
      fat: 15,
      servings: 1,
      mealCategory: 'Dinner',
      timestamp: tsAt(todayKey, 21, 30)
    },
    // Yesterday (Sunday) — weekend
    {
      id: 'm4',
      name: 'Guinness Foreign Extra Stout',
      category: 'Drinks',
      calories: 210,
      protein: 1,
      carbs: 18,
      fat: 0,
      servings: 1,
      mealCategory: 'Dinner',
      timestamp: tsAt(yesterdayKey, 20, 0)
    },
    {
      id: 'm5',
      name: 'Coca-Cola',
      category: 'Drinks',
      calories: 140,
      protein: 0,
      carbs: 35,
      fat: 0,
      sugar: 35,
      servings: 1,
      mealCategory: 'Snacks',
      timestamp: tsAt(yesterdayKey, 15, 0)
    },
    // Saturday — weekend
    {
      id: 'm6',
      name: 'Grilled Fish',
      calories: 320,
      protein: 34,
      carbs: 0,
      fat: 15,
      servings: 1,
      mealCategory: 'Lunch',
      timestamp: tsAt(twoDaysAgoKey, 13, 0)
    },
    // Friday — weekday
    {
      id: 'm7',
      name: 'Puff Puff',
      foodId: 'sf1',
      category: 'Street Foods',
      calories: 380,
      protein: 6,
      carbs: 55,
      fat: 15,
      servings: 1,
      mealCategory: 'Breakfast',
      timestamp: tsAt(dayBeforeKey, 8, 15)
    }
  ];

  const profile: UserProfile = {
    age: 26,
    sex: 'Male',
    heightCm: 176,
    weightKg: 74,
    activityLevel: 'Moderately Active',
    primaryGoal: 'Lose Weight',
    preferences: ['No Pork', 'Vegetarian'],
    weightHistory: [
      { id: 'w1', timestamp: anchor.getTime() - 14 * 86_400_000, weightKg: 76.0 },
      { id: 'w2', timestamp: anchor.getTime() - 7 * 86_400_000, weightKg: 75.0 },
      { id: 'w3', timestamp: anchor.getTime() - 3 * 86_400_000, weightKg: 74.4 },
      { id: 'w4', timestamp: anchor.getTime(), weightKg: 74.0 }
    ]
  };
  const profileEvaluation = evaluatePersonalNutritionProfile(profile, 'en');

  const pro = computeProInsights({
    windowLogs: logs,
    allLogs: logs,
    todayKey,
    completedLogDates: { [yesterdayKey]: true, [twoDaysAgoKey]: true },
    profile,
    profileEvaluation,
    longestWindowRun: 4
  });

  // 1. Drinks 4-way + ethanol gap (Guinness: 210 - (1*4 + 18*4 + 0) = 134 kcal)
  assert.equal(pro.drinks.totalLogs, 3);
  assert.equal(pro.drinks.waterOrLightCount, 1);
  assert.equal(pro.drinks.sweetenedCount, 1);
  assert.equal(pro.drinks.alcoholicCount, 1);
  assert.equal(pro.drinks.estimatedAlcoholNonMacroKcal, 134);

  // 2. Timing + distinct day counts + late evening (>=21:00)
  assert.equal(pro.timing.earliestClock, '08:15');
  assert.equal(pro.timing.latestClock, '21:30');
  assert.equal(pro.timing.lateEveningCount, 1);
  const lunchStat = pro.timing.categoryDayCounts.find(c => c.category === 'Lunch');
  assert.equal(lunchStat?.daysCount, 2);

  // 3. Weekday vs weekend (2 weekdays, 2 weekends -> reliable)
  assert.equal(pro.weekdayVsWeekend.weekdayDays, 2);
  assert.equal(pro.weekdayVsWeekend.weekendDays, 2);
  assert.equal(pro.weekdayVsWeekend.isReliableComparison, true);
  assert.equal(pro.weekdayVsWeekend.weekdayFriedRate, 1);
  assert.equal(pro.weekdayVsWeekend.weekendDrinkRate, 1);

  // 4. Top contributors
  assert.equal(pro.topContributors.protein[0].name, 'Grilled Fish');
  assert.ok(pro.topContributors.fiberOrGreens.some(f => f.name === 'Ndolé'));
  assert.equal(pro.topContributors.liquidCalories[0].name, 'Guinness Foreign Extra Stout');

  // 5. Swaps (drink swap stays water/unsweetened; vegetarian solid swaps exclude meat/fish)
  const drinkSwap = pro.localSwaps.find(s => s.isDrinkSwap);
  assert.ok(drinkSwap, 'Expected a drink-to-drink swap');
  assert.ok(
    isWaterOrUnsweetenedDrink(drinkSwap.toName, undefined, drinkSwap.toCalories, 'Drinks'),
    `Expected water/light swap target, got ${drinkSwap.toName}`
  );
  for (const s of pro.localSwaps.filter(x => !x.isDrinkSwap)) {
    assert.equal(
      /beef|pork|chicken|fish|goat|sardine|stockfish|kilishi|shawarma|burger|tuna|tilapia|mackerel|salmon|shrimp|crayfish|kanda/i.test(
        s.toName
      ),
      false,
      `Swap violated vegetarian pref: ${s.toName}`
    );
  }
  assert.equal(isFoodBlockedByDietaryPreference('Stockfish', 'Protein Sources', ['Vegetarian']), true);
  assert.equal(
    isFoodBlockedByDietaryPreference('Canned Sardines (in Oil)', 'Protein Sources', ['Vegetarian']),
    true
  );
  assert.equal(
    isFoodBlockedByDietaryPreference('Sardine and Bread', 'Breakfast Foods', ['Vegetarian']),
    true
  );
  assert.equal(isFoodBlockedByDietaryPreference('Boiled Eggs', 'Breakfast Foods', ['Vegetarian']), false);
  assert.equal(isFoodBlockedByDietaryPreference('Boiled Eggs', 'Breakfast Foods', ['Vegan']), true);

  // 6. Pace + rolling weight trend
  assert.equal(pro.paceAndWeight.isPersonalized, true);
  assert.equal(pro.paceAndWeight.completedLoggedDays, 2);
  assert.equal(pro.paceAndWeight.weight.hasRollingTrend, true);
  assert.equal(pro.paceAndWeight.weight.rollingDeltaKg, -1.3);

  // 7. Streak & 30d heatmap
  assert.equal(pro.streakAndHeatmap.last30Days.length, 30);
  assert.equal(pro.streakAndHeatmap.currentStreakDays, 4);
  assert.equal(pro.streakAndHeatmap.logged30dCount, 4);
  assert.equal(pro.streakAndHeatmap.completed30dCount, 2);
});

test('3. detectEatingPatterns sugary_drinks dailyCoach selects a Drink swap ID (not solid food)', () => {
  const now = new Date(2026, 11, 14, 15, 0, 0).getTime();
  const profile: UserProfile = { primaryGoal: 'Eat Healthier' };
  const evalRes = evaluatePersonalNutritionProfile(profile, 'en');
  const logs: ConsumptionRecord[] = [
    {
      id: 'd1',
      name: 'Coca-Cola',
      category: 'Drinks',
      calories: 140,
      protein: 0,
      carbs: 35,
      fat: 0,
      sugar: 35,
      servings: 1,
      mealCategory: 'Lunch',
      timestamp: now - 3600_000
    },
    {
      id: 'd2',
      name: 'Top Grenadine',
      category: 'Drinks',
      calories: 150,
      protein: 0,
      carbs: 37,
      fat: 0,
      sugar: 36,
      servings: 1,
      mealCategory: 'Dinner',
      timestamp: now - 7200_000
    }
  ];

  const patterns = detectEatingPatterns({
    consumptions: logs,
    profile,
    profileEvaluation: evalRes,
    timeWindow: '7d',
    lang: 'en',
    now
  });
  assert.equal(patterns.dailyCoach.signalType, 'sugary_drinks');
  assert.ok(patterns.dailyCoach.recommendedFoodId, 'Expected recommendedFoodId for sugary_drinks');
  const recommended = commonFoods.find(f => f.id === patterns.dailyCoach.recommendedFoodId);
  assert.ok(recommended);
  assert.equal(recommended.category, 'Drinks');
  assert.equal(
    isWaterOrUnsweetenedDrink(recommended.name, recommended.sugar, recommended.calories, recommended.category),
    true
  );
});

test('4. commonFoods keeps 620+ unique items with 100% preparationMethod backfill, pr11 fixed, and compact valid favicon.ico', () => {
  assert.ok(commonFoods.length >= 620, `Expected >= 620 items, got ${commonFoods.length}`);
  const ids = new Set<string>();
  const names = new Set<string>();
  for (const f of commonFoods) {
    assert.equal(ids.has(f.id), false, `Duplicate id: ${f.id}`);
    ids.add(f.id);
    const nk = f.name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    assert.equal(names.has(nk), false, `Duplicate normalized name: ${f.name}`);
    names.add(nk);
  }
  const missingPrep = commonFoods.filter(f => !f.preparationMethod || !f.preparationMethod.trim());
  assert.equal(missingPrep.length, 0);

  const pr11 = commonFoods.find(f => f.id === 'pr11');
  assert.ok(pr11);
  assert.equal(
    JSON.stringify(pr11).includes('Low in calorie density'),
    false,
    'pr11 (200kcal/11g fat sardines in oil) should not claim Low in calorie density'
  );

  for (const rel of ['favicon.ico', 'public/favicon.ico']) {
    const abs = path.resolve(process.cwd(), rel);
    assert.ok(fs.existsSync(abs), `${rel} must exist`);
    const buf = fs.readFileSync(abs);
    assert.equal(buf.slice(0, 4).toString('hex'), '00000100', `${rel} must have valid ICO header`);
    assert.ok(buf.length < 16_384, `${rel} must be lightweight (<16 KB), got ${buf.length}`);
  }
});

test(
  '5. Rendered InsightsView shows all 7 PRO cards without leaking target/forbidden words when profile is empty',
  withDom(async dom => {
    const { default: AnalyticsView } = await import('../src/views/AnalyticsView');
    const { DataContext } = await import('../src/context/DataContext');
    const now = new Date(2026, 11, 14, 15, 0, 0);
    const logs: ConsumptionRecord[] = [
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
        mealCategory: 'Lunch',
        timestamp: now.getTime() - 2 * 3600 * 1000
      },
      {
        id: 'p2',
        name: 'Ndolé',
        foodId: 'sp1',
        category: 'Soups',
        calories: 420,
        protein: 28,
        carbs: 15,
        fat: 30,
        fiber: 4,
        servings: 1,
        mealCategory: 'Dinner',
        timestamp: new Date(2026, 11, 12, 19, 30, 0).getTime()
      }
    ];

    const container = dom.window.document.getElementById('root')!;
    const root = createRoot(container);

    await act(async () => {
      root.render(
        React.createElement(
          DataContext.Provider,
          {
            value: {
              settings: { id: 'pro-7', dailyGoal: 2000, onboardingCompleted: true, profile: {} },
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

    for (const id of [
      'pro-insight-drinks',
      'pro-insight-timing',
      'pro-insight-weekday',
      'pro-insight-macros',
      'pro-insight-swaps',
      'pro-insight-pace',
      'pro-insight-heatmap'
    ]) {
      assert.ok(container.querySelector(`[data-testid="${id}"]`), `Missing PRO card ${id}`);
    }

    const txt = (container.textContent || '').toLowerCase();
    assert.equal(txt.includes('2000') || txt.includes('2,000'), false);
    assert.equal(txt.includes('budget') || txt.includes('deficit') || txt.includes('skipped'), false);

    await act(async () => {
      root.unmount();
    });
  })
);

test(
  '6. UpgradeModal defaults to Monthly plan, renders 11-row table, and saves zero-network Early Access interest',
  withDom(async dom => {
    const prevFetch = globalThis.fetch;
    globalThis.fetch = (async () => ({
      ok: true,
      json: async () => ({
        livePaymentsConfigured: false,
        slotsTotal: 10,
        slotsUsed: 0,
        slotsRemaining: 10,
        inviteOnly: true
      })
    })) as any;

    try {
      const { UpgradeModal } = await import('../src/components/UpgradeModal');
      const container = dom.window.document.getElementById('root')!;
      const root = createRoot(container);

      await act(async () => {
        root.render(
          React.createElement(UpgradeModal, {
            isOpen: true,
            onClose: () => {},
            ownerId: 'guest',
            isSignedIn: false,
            getIdToken: async () => null,
            entitlement: { ownerId: 'guest', isPro: false, source: 'default_free' },
            billingStatus: null,
            onBetaSlotClaimed: () => {}
          })
        );
        await new Promise(r => setTimeout(r, 20));
      });

      const monthlyBtn = container.querySelector('[data-testid="plan-option-monthly"]') as HTMLButtonElement;
      assert.ok(monthlyBtn);
      assert.equal(monthlyBtn.getAttribute('aria-pressed'), 'true');

      const mediumCard = container.querySelector('[data-testid="tier-card-medium"]') as HTMLButtonElement;
      const proCard = container.querySelector('[data-testid="tier-card-pro"]') as HTMLButtonElement;
      assert.ok(mediumCard, 'Medium (1,500 XAF/mo) tier card must render');
      assert.ok(proCard, 'PRO (2,500 XAF/mo) tier card must render');
      assert.match(mediumCard.textContent || '', /1,500|1 500/);
      assert.match(proCard.textContent || '', /2,500|2 500/);
      assert.equal(proCard.getAttribute('aria-pressed'), 'true');

      await act(async () => {
        mediumCard.click();
      });
      assert.equal(mediumCard.getAttribute('aria-pressed'), 'true');
      assert.ok(container.querySelector('[data-testid="medium-tier-planned-note"]'));

      const tableRows = container.querySelectorAll('[data-testid="freemium-comparison-list"] tbody tr');
      assert.equal(tableRows.length, 11);

      const earlyBtn = container.querySelector('[data-testid="upgrade-early-access-btn"]') as HTMLButtonElement;
      assert.ok(earlyBtn, 'Early access button must render when live payments are disabled');
      assert.equal(hasProEarlyAccessInterest('guest'), false);

      await act(async () => {
        earlyBtn.click();
      });

      assert.equal(hasProEarlyAccessInterest('guest'), true);
      assert.equal(earlyBtn.disabled, true);

      await act(async () => {
        root.unmount();
      });
    } finally {
      globalThis.fetch = prevFetch;
    }
  })
);
