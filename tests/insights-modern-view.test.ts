import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { subDays } from 'date-fns';
import { ConsumptionRecord } from '../src/types';
import { commonFoods } from '../src/data/foodDatabase';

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

test('1. Dark-emerald InsightsView renders stew-based Cameroonian insights, 7-day timeline, nutrient balance, top dishes, and timeframe tabs without daily calorie targets', async () => {
  const now = new Date(2026, 11, 11, 13, 0, 0).getTime();
  const riceStew = commonFoods.find(f => f.name === 'Rice and Stew')!;

  const stewLogs: ConsumptionRecord[] = [
    {
      id: 'stew-1',
      name: 'Rice and Stew',
      calories: 550,
      protein: 16,
      carbs: 85,
      fat: 15,
      servings: 1,
      mealCategory: 'Lunch',
      timestamp: now - 1000 * 60 * 30,
      foodId: riceStew.id
    },
    {
      id: 'stew-2',
      name: 'Spaghetti and Stew',
      calories: 520,
      protein: 16,
      carbs: 81,
      fat: 15,
      servings: 1,
      mealCategory: 'Dinner',
      timestamp: subDays(new Date(now), 1).getTime(),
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
      timestamp: subDays(new Date(now), 10).getTime()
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

    await act(async () => {
      root.render(
        React.createElement(
          DataContext.Provider,
          {
            value: {
              settings: {
                id: 'uid-cameroon',
                dailyGoal: 1750,
                onboardingCompleted: true,
                profile: { primaryGoal: 'Lose Weight' }
              },
              allConsumptions: stewLogs,
              selectedDateConsumptions: [stewLogs[0]],
              customFoods: [],
              isLoading: false
            } as any
          },
          React.createElement(InsightsView, { onLogFood: () => {}, now })
        )
      );
    });

    const viewEl = container.querySelector('[data-testid="insights-view"]')!;
    assert.ok(viewEl.className.includes('bg-[#08241A]'), 'Must use calm dark-emerald #08241A canvas');
    assert.ok(viewEl.className.includes('pb-44'), 'Must preserve bottom nav & camera button clearance');

    const text7d = container.textContent || '';
    // Goal: Lose Weight summary header card
    assert.ok(text7d.includes('Weight Loss Progress'));
    assert.ok(text7d.includes('2 Days Logged'));
    assert.ok(text7d.includes('Good start on your logging habit!'));
    assert.ok(text7d.includes('Rice and Stew') && text7d.includes('Spaghetti and Stew'));
    assert.ok(text7d.includes('~535 kcal'));
    assert.ok(text7d.includes('2 of 7 days logged'));
    assert.ok(container.querySelector('[data-testid="insights-7day-timeline"]'));

    // Local Food Pattern card for Stew-Based Meals
    const localCard = container.querySelector('[data-testid="insights-local-pattern-card"]');
    assert.ok(localCard, 'Local Food Pattern card must render for matched Cameroonian stews');
    assert.ok(localCard.textContent?.includes('Stew-Based Meals & Weight Loss'));
    assert.ok(localCard.textContent?.includes('Skim excess stew oil'));
    assert.ok(localCard.textContent?.includes('Add local greens'));

    // Nutrient Balance card (73% Carbs / 14% Protein / 13% Fat)
    const macroCard = container.querySelector('[data-testid="insights-nutrient-balance-card"]');
    assert.ok(macroCard);
    assert.ok(macroCard.textContent?.includes('73%') && macroCard.textContent?.includes('~83g'));
    assert.ok(macroCard.textContent?.includes('14%') && macroCard.textContent?.includes('~16g'));
    assert.ok(macroCard.textContent?.includes('13%') && macroCard.textContent?.includes('~15g'));
    assert.ok(macroCard.textContent?.includes('Energy Base (Rice & Pasta)'));

    // Top Logged Dishes + Mindful Tip
    const topCard = container.querySelector('[data-testid="insights-top-dishes-card"]');
    assert.ok(topCard);
    assert.ok(topCard.textContent?.includes('Rice and Stew'));
    assert.ok(topCard.textContent?.includes('~550 kcal'));
    assert.ok(topCard.textContent?.includes('Spaghetti and Stew'));
    assert.ok(topCard.textContent?.includes('~520 kcal'));
    assert.ok(
      container.querySelector('[data-testid="insights-mindful-tip"]')?.textContent?.includes('steamed greens')
    );

    // Zero daily calorie target comparisons anywhere in Insights
    assert.ok(!text7d.includes('1750'), 'Daily calorie target must never appear in Insights');

    // Switch to 'today' -> filters strictly to today's Rice and Stew only and shows Today's logged meals + cue
    const todayBtn = container.querySelector('[data-testid="window-btn-today"]') as HTMLButtonElement;
    await act(async () => {
      todayBtn.click();
    });
    const textToday = container.textContent || '';
    assert.ok(textToday.includes('You logged 1 meal today'));
    assert.ok(textToday.includes('Rice and Stew'));
    assert.ok(!textToday.includes('Spaghetti and Stew'), 'Yesterday meal must not appear in Today view');
    assert.ok(container.querySelector('[data-testid="insights-today-meals-list"]'));
    assert.ok(container.querySelector('[data-testid="insights-today-balance-tip"]'));

    // Switch to '14d' -> includes the 10-day-old Eru meal and renders two-week trend card
    const btn14d = container.querySelector('[data-testid="window-btn-14d"]') as HTMLButtonElement;
    await act(async () => {
      btn14d.click();
    });
    const text14d = container.textContent || '';
    assert.ok(text14d.includes('3 of 14 days logged'));
    assert.ok(text14d.includes('Eru and Water Fufu'), '14-day view must include meals logged 10 days ago');
    assert.ok(container.querySelector('[data-testid="insights-14d-trend-card"]'));
    assert.ok(text14d.includes('Two-week consistency trend'));

    await act(async () => {
      root.unmount();
    });
  } finally {
    env.cleanup();
  }
});

test('2. InsightsView renders Gentle Balance & Digestion Tip for heavy/oily meals & sugary drinks without shaming, burn-fat claims, or goal leakage', async () => {
  const now = new Date(2026, 11, 11, 18, 0, 0).getTime();
  const logs: ConsumptionRecord[] = [
    {
      id: 'heavy-1',
      name: 'Fried Plantain and Puff Puff',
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
      name: 'Fanta Soda',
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

    // Profile with NO primaryGoal set to verify strict goal non-leakage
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

    const recoveryCard = container.querySelector('[data-testid="insights-digestion-recovery-card"]');
    assert.ok(recoveryCard, 'Gentle Balance & Digestion Tip card must appear for fried/rich food & soda');
    const cardText = (recoveryCard.textContent || '').toLowerCase();

    assert.ok(cardText.includes('ginger-lemon'), 'Should suggest hydration / warm ginger-lemon water');
    assert.ok(cardText.includes('pawpaw') || cardText.includes('waterleaf'), 'Should suggest local fruit or steamed greens');
    assert.ok(cardText.includes('15-minute walk'), 'Should suggest relaxed 15-minute walk');

    // Strict safety & tone checks
    assert.ok(!cardText.includes('burn fat'), 'Must never claim drinks burn fat');
    assert.ok(!cardText.includes('failed'), 'Must never use shaming word failed');
    assert.ok(!cardText.includes('overate'), 'Must never use shaming word overate');
    assert.ok(!cardText.includes('weight loss'), 'Must never leak weight loss wording when no goal is set');
    assert.ok(!(container.textContent || '').includes('2000'), 'Must never show daily calorie target in Insights');

    await act(async () => {
      root.unmount();
    });
  } finally {
    env.cleanup();
  }
});

test('3. DashboardView renders calm Gentle Recovery Note when a Lose Weight user logs above personalized daily target, plus Chop Lab launcher', async () => {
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
    assert.ok(recoveryBanner, 'Lose Weight user above daily target must see Gentle Recovery Note on Dashboard');

    const noticeText = (container.querySelector('[data-testid="dashboard-above-target-notice"]')?.textContent || '').toLowerCase();
    assert.ok(noticeText.includes('totally normal'));
    assert.ok(noticeText.includes('ginger-lemon'));
    assert.ok(!noticeText.includes('burn fat'));
    assert.ok(!noticeText.includes('failed'));

    const arenaCard = container.querySelector('[data-testid="dashboard-arena-card"]');
    assert.ok(arenaCard?.textContent?.includes('Chop Lab: Daily Mastery'));
    assert.ok(!arenaCard?.textContent?.includes('Boss Rush'));
    assert.ok(!arenaCard?.textContent?.includes('Estimate Sniper'));

    await act(async () => {
      root.unmount();
    });
  } finally {
    env.cleanup();
  }
});

