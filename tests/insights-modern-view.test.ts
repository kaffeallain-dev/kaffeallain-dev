import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { ConsumptionRecord } from '../src/types';
import { commonFoods } from '../src/data/foodDatabase';
import {
  toLocalDateKey,
  computeMacroEnergyBreakdown
} from '../src/features/insights/presentation/InsightsView';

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

test('1. Empty InsightsView (EN & FR, 360px phone) shows short empty state with single working Log Food CTA, no 2000 kcal budget, no empty chart, and no fake figures', async () => {
  const now = new Date(2026, 11, 11, 13, 0, 0).getTime();

  for (const lang of ['en', 'fr'] as const) {
    const env = setupDOM({ lang, reducedMotion: true, width: 360 });
    try {
      const React = await import('react');
      const ReactDOMClient = await import('react-dom/client');
      const { act } = React;
      const { InsightsView } = await import('../src/features/insights/presentation/InsightsView');
      const { DataContext } = await import('../src/context/DataContext');

      const container = env.dom.window.document.getElementById('root')!;
      const root = ReactDOMClient.createRoot(container);
      let logFoodClicks = 0;

      try {
        await act(async () => {
          root.render(
            React.createElement(
              DataContext.Provider,
              {
                value: {
                  settings: {
                    id: `guest-${lang}`,
                    dailyGoal: 2000,
                    onboardingCompleted: true,
                    profile: { primaryGoal: 'Lose Weight' }
                  },
                  allConsumptions: [],
                  selectedDateConsumptions: [],
                  customFoods: [],
                  isLoading: false
                } as any
              },
              React.createElement(InsightsView, {
                onLogFood: () => {
                  logFoodClicks += 1;
                },
                now
              })
            )
          );
        });

        const viewEl = container.querySelector('[data-testid="insights-view"]')!;
        assert.ok(viewEl.className.includes('bg-[#071610]'), 'Must preserve deep forest #071610 canvas');
        assert.ok(viewEl.className.includes('pb-44'), 'Must preserve mobile bottom nav clearance');

        assert.ok(container.querySelector('[data-testid="insights-empty-today"]'));
        const ctaBtn = container.querySelector('[data-testid="insights-empty-log-cta"]') as HTMLButtonElement;
        assert.ok(ctaBtn, `[${lang}] Empty state must provide a working Log Food CTA`);
        await act(async () => {
          ctaBtn.click();
        });
        assert.equal(logFoodClicks, 1, `[${lang}] Empty state Log Food CTA must trigger onLogFood`);

        // Zero empty chart, zero KPI strip with fake 0 kcal, zero nutrient card, zero local idea card
        assert.equal(container.querySelector('[data-testid="insights-7day-timeline"]'), null);
        assert.equal(container.querySelector('[data-testid="insights-today-meals-list"]'), null);
        assert.equal(container.querySelector('[data-testid="insights-activity-chart"]'), null);
        assert.equal(container.querySelector('[data-testid="insights-kpi-strip"]'), null);
        assert.equal(container.querySelector('[data-testid="insights-nutrient-balance-card"]'), null);
        assert.equal(container.querySelector('[data-testid="insights-local-idea-card"]'), null);
        assert.equal(container.querySelector('[data-testid="insights-details-panel"]'), null, 'Details must stay collapsed by default');

        for (const tabId of ['7d', 'today', '14d'] as const) {
          const tabBtn = container.querySelector(`[data-testid="window-btn-${tabId}"]`) as HTMLButtonElement;
          await act(async () => {
            tabBtn.click();
          });
          const text = (container.textContent || '').toLowerCase();
          assert.ok(!text.includes('2000') && !text.includes('2,000'), `[${lang}/${tabId}] Must never show 2000 kcal budget`);
          assert.ok(!text.includes('budget'), `[${lang}/${tabId}] Must never show budget copy`);
          assert.ok(!text.includes('deficit') && !text.includes('déficit'), `[${lang}/${tabId}] Must never show deficit alerts`);
          assert.equal(container.querySelector('[data-testid="insights-activity-chart"]'), null);
        }
      } finally {
        await act(async () => {
          root.unmount();
        });
      }
    } finally {
      env.cleanup();
    }
  }
});

test('2. Unified local calendar window (midnight boundary, 1/7/14 tappable day bars, day detail), accurate 4/4/9 macro energy share excluding missing nutrients, zero budgets/low-intake diagnosis, and at most one local meal idea (EN & FR, 375px)', async () => {
  const now = new Date(2026, 11, 11, 13, 0, 0).getTime();
  const todayMidnightAfter = new Date(2026, 11, 11, 0, 1, 0).getTime();
  const yesterdayMidnightBefore = new Date(2026, 11, 10, 23, 59, 0).getTime();
  const tenDaysAgo = new Date(2026, 11, 1, 12, 30, 0).getTime();

  assert.equal(toLocalDateKey(todayMidnightAfter), '2026-12-11');
  assert.equal(toLocalDateKey(yesterdayMidnightBefore), '2026-12-10');
  assert.notEqual(toLocalDateKey(todayMidnightAfter), toLocalDateKey(yesterdayMidnightBefore));

  const riceStew = commonFoods.find(f => f.name === 'Rice and Stew')!;

  const logs: ConsumptionRecord[] = [
    {
      id: 'today-0001',
      name: 'Rice and Stew',
      calories: 460,
      protein: 20,
      carbs: 50,
      fat: 20,
      servings: 1,
      mealCategory: 'Breakfast',
      timestamp: todayMidnightAfter,
      foodId: riceStew.id
    },
    {
      id: 'today-missing-macros',
      name: 'Mystery Street Fritter',
      calories: 240,
      protein: 0,
      carbs: 0,
      fat: 0,
      servings: 1,
      mealCategory: 'Snacks',
      timestamp: now - 1000 * 60 * 60
    },
    {
      id: 'yesterday-2359',
      name: 'Spaghetti and Stew',
      calories: 330,
      protein: 10,
      carbs: 50,
      fat: 10,
      servings: 1,
      mealCategory: 'Dinner',
      timestamp: yesterdayMidnightBefore,
      foodId: riceStew.id
    },
    {
      id: 'older-10d',
      name: 'Eru and Water Fufu',
      calories: 780,
      protein: 28,
      carbs: 65,
      fat: 36,
      servings: 1,
      mealCategory: 'Lunch',
      timestamp: tenDaysAgo
    }
  ];

  // Verify 4/4/9 energy share helper directly on 7d subset (excludes today-missing-macros!)
  const breakdown7d = computeMacroEnergyBreakdown(logs.slice(0, 3));
  assert.equal(breakdown7d.mealsWithMacrosCount, 2);
  assert.equal(breakdown7d.missingMacroMealsCount, 1);
  assert.equal(breakdown7d.carbsPct, 51);
  assert.equal(breakdown7d.proteinPct, 15);
  assert.equal(breakdown7d.fatPct, 34);
  assert.equal(breakdown7d.carbsPct + breakdown7d.proteinPct + breakdown7d.fatPct, 100);

  for (const lang of ['en', 'fr'] as const) {
    const env = setupDOM({ lang, reducedMotion: true, width: 375 });
    try {
      const React = await import('react');
      const ReactDOMClient = await import('react-dom/client');
      const { act } = React;
      const { InsightsView } = await import('../src/features/insights/presentation/InsightsView');
      const { DataContext } = await import('../src/context/DataContext');

      const container = env.dom.window.document.getElementById('root')!;
      const root = ReactDOMClient.createRoot(container);

      try {
        await act(async () => {
          root.render(
            React.createElement(
              DataContext.Provider,
              {
                value: {
                  settings: {
                    id: `uid-cameroon-${lang}`,
                    dailyGoal: 1850,
                    onboardingCompleted: true,
                    profile: { primaryGoal: 'Lose Weight' }
                  },
                  allConsumptions: logs,
                  selectedDateConsumptions: [logs[0], logs[1]],
                  customFoods: [],
                  isLoading: false
                } as any
              },
              React.createElement(InsightsView, { onLogFood: () => {}, now })
            )
          );
        });

        const bars7d = container.querySelectorAll('[data-testid="chart-bar-logged"], [data-testid="chart-bar-unlogged"]');
        assert.equal(bars7d.length, 7, `[${lang}] 7 Days tab must draw exact 7 day bar slots`);
        assert.equal(container.querySelectorAll('[data-testid="chart-bar-logged"]').length, 2);
        assert.equal(container.querySelectorAll('[data-testid="chart-bar-unlogged"]').length, 5);

        const text7d = (container.textContent || '').toLowerCase();
        assert.ok(!text7d.includes('1850') && !text7d.includes('1,850'));
        assert.ok(!text7d.includes('budget'));
        assert.ok(!text7d.includes('deficit') && !text7d.includes('déficit'));
        assert.equal(container.querySelector('[data-testid="insights-target-budget-line"]'), null);
        assert.equal(container.querySelector('[data-testid="insights-low-protein-warning"]'), null);

        assert.ok(container.querySelector('[data-testid="insights-macro-carbs"]')?.textContent?.includes('51%'));
        assert.ok(container.querySelector('[data-testid="insights-macro-protein"]')?.textContent?.includes('15%'));
        assert.ok(container.querySelector('[data-testid="insights-macro-fat"]')?.textContent?.includes('34%'));
        assert.ok(container.querySelector('[data-testid="insights-missing-macros-note"]'));

        assert.equal(container.querySelectorAll('[data-testid="insights-local-idea-card"]').length, 1);

        // Tap yesterday's logged bar (2026-12-10, 23:59 local)
        const yesterdayBar = container.querySelector('[data-date-key="2026-12-10"]') as HTMLButtonElement;
        assert.ok(yesterdayBar);
        await act(async () => {
          yesterdayBar.click();
        });
        const detailYesterday = container.querySelector('[data-testid="insights-selected-day-detail"]')?.textContent || '';
        assert.ok(detailYesterday.includes('330 kcal') && detailYesterday.includes('Spaghetti and Stew'));

        // Tap an unlogged bar (2026-12-09) -> no entries / unknown, never 0 kcal
        const unloggedBar = container.querySelector('[data-date-key="2026-12-09"]') as HTMLButtonElement;
        assert.ok(unloggedBar);
        await act(async () => {
          unloggedBar.click();
        });
        const detailUnlogged = (container.querySelector('[data-testid="insights-selected-day-detail"]')?.textContent || '').toLowerCase();
        assert.ok(detailUnlogged.includes(lang === 'fr' ? 'aucune entrée' : 'no entries'));
        assert.ok(detailUnlogged.includes(lang === 'fr' ? 'inconnus' : 'unknown'));

        // Switch to 14 Days -> exact 14 day bar slots (3 logged, 11 unlogged)
        const btn14d = container.querySelector('[data-testid="window-btn-14d"]') as HTMLButtonElement;
        await act(async () => {
          btn14d.click();
        });
        const bars14d = container.querySelectorAll('[data-testid="chart-bar-logged"], [data-testid="chart-bar-unlogged"]');
        assert.equal(bars14d.length, 14, `[${lang}] 14 Days tab must draw exact 14 day bar slots`);
        assert.equal(container.querySelectorAll('[data-testid="chart-bar-logged"]').length, 3);
        assert.equal(container.querySelectorAll('[data-testid="chart-bar-unlogged"]').length, 11);
        assert.ok(container.querySelector('[data-testid="insights-14d-trend-card"]'));

        const olderBar = container.querySelector('[data-date-key="2026-12-01"]') as HTMLButtonElement;
        assert.ok(olderBar);
        await act(async () => {
          olderBar.click();
        });
        const detailOlder = container.querySelector('[data-testid="insights-selected-day-detail"]')?.textContent || '';
        assert.ok(detailOlder.includes('780 kcal') && detailOlder.includes('Eru and Water Fufu'));

        // Switch to Today -> strictly today's meals (00:01 + 12:00 = 700 kcal), excludes 23:59 yesterday
        const btnToday = container.querySelector('[data-testid="window-btn-today"]') as HTMLButtonElement;
        await act(async () => {
          btnToday.click();
        });
        const textToday = container.textContent || '';
        assert.ok(textToday.includes('700 kcal'));
        assert.ok(textToday.includes('Rice and Stew'));
        assert.ok(!textToday.includes('Spaghetti and Stew'));
        assert.ok(!textToday.toLowerCase().includes('budget'));
      } finally {
        await act(async () => {
          root.unmount();
        });
      }
    } finally {
      env.cleanup();
    }
  }
});

test('3. Unmatched rich/sweet logs render at most one Gentle Balance & Digestion Tip with strict goal non-leakage and no shaming/burn-fat claims', async () => {
  const now = new Date(2026, 11, 11, 18, 0, 0).getTime();
  const logs: ConsumptionRecord[] = [
    {
      id: 'heavy-1',
      name: 'Homemade Special Fried Dough Combo',
      calories: 760,
      protein: 10,
      carbs: 98,
      fat: 34,
      servings: 1,
      mealCategory: 'Lunch',
      timestamp: now - 1000 * 60 * 90
    },
    {
      id: 'sweet-1',
      name: 'Homemade Sweet Syrup Drink',
      calories: 180,
      protein: 0,
      carbs: 46,
      fat: 0,
      servings: 1,
      mealCategory: 'Snacks',
      timestamp: now - 1000 * 60 * 30
    }
  ];

  const env = setupDOM({ lang: 'en', reducedMotion: true, width: 375 });
  try {
    const React = await import('react');
    const ReactDOMClient = await import('react-dom/client');
    const { act } = React;
    const { InsightsView } = await import('../src/features/insights/presentation/InsightsView');
    const { DataContext } = await import('../src/context/DataContext');

    const container = env.dom.window.document.getElementById('root')!;
    const root = ReactDOMClient.createRoot(container);

    try {
      await act(async () => {
        root.render(
          React.createElement(
            DataContext.Provider,
            {
              value: {
                settings: { id: 'guest', dailyGoal: 2000, profile: {} },
                allConsumptions: logs,
                selectedDateConsumptions: logs,
                customFoods: [],
                isLoading: false
              } as any
            },
            React.createElement(InsightsView, { onLogFood: () => {}, now })
          )
        );
      });

      assert.equal(container.querySelectorAll('[data-testid="insights-local-idea-card"]').length, 1);
      const recoveryCard = container.querySelector('[data-testid="insights-digestion-recovery-card"]');
      assert.ok(recoveryCard);
      const cardText = (recoveryCard.textContent || '').toLowerCase();

      assert.ok(cardText.includes('ginger-lemon'));
      assert.ok(cardText.includes('pawpaw') || cardText.includes('waterleaf'));
      assert.ok(cardText.includes('15-minute walk'));

      assert.ok(!cardText.includes('burn fat'));
      assert.ok(!cardText.includes('failed'));
      assert.ok(!cardText.includes('overate'));
      assert.ok(!(container.textContent || '').toLowerCase().includes('weight loss'));
      assert.ok(!(container.textContent || '').includes('2000') && !(container.textContent || '').includes('2,000'));
      assert.equal(container.querySelector('[data-testid="weekly-insight-goal-badge"]'), null);
    } finally {
      await act(async () => {
        root.unmount();
      });
    }
  } finally {
    env.cleanup();
  }
});

test('4. DashboardView preserves personalized daily target, Gentle Recovery Note, and Chop Lab launcher', async () => {
  const env = setupDOM({ lang: 'en', reducedMotion: true, width: 375 });
  try {
    const React = await import('react');
    const ReactDOMClient = await import('react-dom/client');
    const { act } = React;
    const { default: DashboardView } = await import('../src/views/DashboardView');
    const { DataContext } = await import('../src/context/DataContext');
    const { AuthContext } = await import('../src/context/AuthContext');

    const now = new Date();
    const mealsAboveTarget: ConsumptionRecord[] = [
      {
        id: 'd1',
        name: 'Eru and Water Fufu',
        calories: 980,
        protein: 32,
        carbs: 80,
        fat: 48,
        servings: 1,
        mealCategory: 'Lunch',
        timestamp: now.getTime()
      },
      {
        id: 'd2',
        name: 'Poulet DG and Plantain',
        calories: 940,
        protein: 42,
        carbs: 78,
        fat: 42,
        servings: 1,
        mealCategory: 'Dinner',
        timestamp: now.getTime()
      }
    ];

    const container = env.dom.window.document.getElementById('root')!;
    const root = ReactDOMClient.createRoot(container);

    try {
      await act(async () => {
        root.render(
          React.createElement(
            AuthContext.Provider,
            {
              value: {
                user: null,
                loading: false,
                signInWithGoogle: async () => {},
                signOut: async () => {}
              } as any
            },
            React.createElement(
              DataContext.Provider,
              {
                value: {
                  settings: {
                    id: 'guest',
                    dailyGoal: 1700,
                    onboardingCompleted: true,
                    profile: {
                      primaryGoal: 'Lose Weight',
                      age: 29,
                      sex: 'Female',
                      heightCm: 165,
                      weightKg: 74,
                      activityLevel: 'Moderately Active'
                    }
                  },
                  selectedDate: now,
                  setSelectedDate: () => {},
                  selectedDateConsumptions: mealsAboveTarget,
                  allConsumptions: mealsAboveTarget,
                  customFoods: [],
                  isLoading: false
                } as any
              },
              React.createElement(DashboardView, {
                onLogFood: () => {},
                onOpenSettings: () => {},
                onOpenArena: () => {}
              })
            )
          )
        );
      });

      const recoveryBanner = container.querySelector('[data-testid="dashboard-gentle-recovery-note"]');
      assert.ok(recoveryBanner);

      const noticeText = (container.querySelector('[data-testid="dashboard-above-target-notice"]')?.textContent || '').toLowerCase();
      assert.ok(noticeText.includes('totally normal'));
      assert.ok(noticeText.includes('ginger-lemon'));
      assert.ok(!noticeText.includes('burn fat'));
      assert.ok(!noticeText.includes('failed'));

      const arenaCard = container.querySelector('[data-testid="dashboard-arena-card"]');
      assert.ok(arenaCard?.textContent?.includes('Chop Lab: Daily Mastery'));
      assert.ok(!arenaCard?.textContent?.includes('Boss Rush'));
      assert.ok(!arenaCard?.textContent?.includes('Estimate Sniper'));
    } finally {
      await act(async () => {
        root.unmount();
      });
    }
  } finally {
    env.cleanup();
  }
});
