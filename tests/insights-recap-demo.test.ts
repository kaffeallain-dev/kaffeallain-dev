import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { subDays } from 'date-fns';
import { commonFoods } from '../src/data/foodDatabase';
import { ConsumptionRecord } from '../src/types';
import { RecommendationEngine } from '../src/lib/RecommendationEngine';
import { calculateDailyTarget, evaluateDailyTargetNotice } from '../src/lib/personalization';
import {
  FICTIONAL_RECAP_SCENARIOS,
  isRecapDemoEnabled
} from '../src/features/recapDemo/fictionalRecapDemoFixtures';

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
    }
  };
}

test('1. Insights removes all daily calorie target comparisons, bars/lines, over/under wording, and target-dependent shared-engine copy across empty, partial, and multi-day states (EN & FR, 375px mobile)', async () => {
  const now = new Date(2026, 10, 20, 14, 0, 0).getTime();
  const ndole = commonFoods.find(f => f.name.toLowerCase().includes('ndole'))!;
  const riceStew = commonFoods.find(f => f.name === 'Rice and Stew')!;
  const pouletDg = commonFoods.find(f => f.name.includes('Poulet DG'))!;

  const personalizedProfile = {
    age: 30,
    sex: 'Male' as const,
    heightCm: 178,
    weightKg: 76,
    activityLevel: 'Moderately Active' as const,
    primaryGoal: 'Lose Weight' as const
  };
  const personalizedTarget = calculateDailyTarget(personalizedProfile);

  // Shared engine target behavior for OTHER screens remains intact
  const otherScreenNotice = evaluateDailyTargetNotice({
    loggedCalories: personalizedTarget + 300,
    loggedMealsCount: 3,
    profile: personalizedProfile,
    dailyGoal: personalizedTarget,
    lang: 'en'
  });
  assert.equal(otherScreenNotice.showNotice, true, 'Target evaluation helper for other screens must remain intact');

  // Shared engine buildWeeklyInsight must emit NO daily calorie target comparisons or numeric references in EN or FR
  const multiDayLogs: ConsumptionRecord[] = [
    {
      id: 'd0-1',
      name: ndole.name,
      calories: 1350,
      protein: 40,
      carbs: 60,
      fat: 40,
      servings: 2,
      mealCategory: 'Lunch',
      timestamp: now - 1000 * 60 * 30,
      foodId: ndole.id
    },
    {
      id: 'd0-2',
      name: pouletDg.name,
      calories: 1400,
      protein: 50,
      carbs: 70,
      fat: 45,
      servings: 2,
      mealCategory: 'Dinner',
      timestamp: now - 1000 * 60 * 10,
      foodId: pouletDg.id
    },
    {
      id: 'd1-1',
      name: riceStew.name,
      calories: 650,
      protein: 18,
      carbs: 90,
      fat: 16,
      servings: 1,
      mealCategory: 'Lunch',
      timestamp: subDays(new Date(now), 1).getTime(),
      foodId: riceStew.id
    },
    {
      id: 'd2-1',
      name: ndole.name,
      calories: 700,
      protein: 32,
      carbs: 48,
      fat: 34,
      servings: 1,
      mealCategory: 'Dinner',
      timestamp: subDays(new Date(now), 2).getTime(),
      foodId: ndole.id
    }
  ];

  for (const lang of ['en', 'fr'] as const) {
    for (const logs of [[], [multiDayLogs[0]], multiDayLogs]) {
      const res = RecommendationEngine.buildWeeklyInsight(
        logs,
        personalizedProfile,
        personalizedTarget,
        commonFoods,
        { timeWindow: '7d', lang, now }
      );
      const allCopy = [res.headline, res.summary, res.missingInfoText || '', ...res.whyAmISeeingThis].join(' ');
      assert.ok(
        !allCopy.includes(String(personalizedTarget)),
        `[${lang}] buildWeeklyInsight must not include daily target number ${personalizedTarget}`
      );
      assert.ok(
        !allCopy.toLowerCase().includes('kcal/day reference') && !allCopy.toLowerCase().includes('repère ~'),
        `[${lang}] buildWeeklyInsight must not include calorie reference comparisons`
      );
    }
  }

  // Render AnalyticsView on 375px mobile in EN and FR across empty, partial, and multi-day states
  for (const lang of ['en', 'fr'] as const) {
    const env = setupDOM({ lang, reducedMotion: true, width: 375 });
    try {
      const React = await import('react');
      const ReactDOMClient = await import('react-dom/client');
      const { act } = React;
      const { default: AnalyticsView } = await import('../src/views/AnalyticsView');
      const { DataContext } = await import('../src/context/DataContext');

      const container = env.dom.window.document.getElementById('root')!;
      const root = ReactDOMClient.createRoot(container);

      const renderWithLogs = async (logs: ConsumptionRecord[]) => {
        await act(async () => {
          root.render(
            React.createElement(
              DataContext.Provider,
              {
                value: {
                  settings: {
                    id: `user-${lang}`,
                    dailyGoal: personalizedTarget,
                    onboardingCompleted: true,
                    profile: personalizedProfile
                  },
                  allConsumptions: logs,
                  selectedDateConsumptions: logs.filter(l => l.id.startsWith('d0')),
                  customFoods: [],
                  isLoading: false
                } as any
              },
              React.createElement(AnalyticsView, { onLogFood: () => {}, now })
            )
          );
        });
      };

      // A) Empty state (simplified: hides 0/7 technical details and empty macro toggle)
      await renderWithLogs([]);
      assert.ok(container.querySelector('[data-testid="insights-empty-today"]'));
      assert.ok(container.querySelector('[data-testid="insights-empty-log-cta"]'));
      assert.equal(container.querySelector('[data-testid="insights-details-toggle"]'), null);
      assert.ok(!(container.textContent || '').includes('0/7'), 'Simplified empty state must hide 0/7 technical details');

      // B) Partial state (1 meal)
      await renderWithLogs([multiDayLogs[0]]);
      assert.equal(container.querySelector('[data-testid="above-target-notice"]'), null);
      assert.equal(container.querySelector('[data-testid="insights-target-comparison-inline"]'), null);

      // C) Multi-day high-intake state + expand details + switch time windows
      await renderWithLogs(multiDayLogs);
      const toggleBtn = container.querySelector('[data-testid="insights-details-toggle"]') as HTMLButtonElement;
      await act(async () => {
        toggleBtn.click();
      });

      const fullText = (container.textContent || '').toLowerCase();
      assert.equal(container.querySelector('[data-testid="insights-target-comparison-inline"]'), null);
      assert.equal(container.querySelector('[data-testid="insights-details-target-comparison"]'), null);
      assert.equal(container.querySelector('[data-testid="insights-target-progress"]'), null);
      assert.equal(container.querySelector('[data-testid="above-target-notice"]'), null);
      assert.ok(!fullText.includes(String(personalizedTarget)), 'Personalized target kcal must not appear in Insights');
      assert.ok(!fullText.includes('above your daily target'), 'Over-target wording must not appear');
      assert.ok(!fullText.includes('dépasse votre objectif'), 'French over-target wording must not appear');
      assert.ok(
        container.querySelector('[data-testid="insights-logged-only-note"]'),
        'Logged-entries-only & non-completeness note must render'
      );
      assert.ok(
        fullText.includes(lang === 'fr' ? 'inconnus' : 'unknown'),
        'Unlogged days must explicitly be marked as unknown'
      );
      assert.ok(
        container.querySelector('[data-testid="insights-view"]')?.className.includes('pb-44') &&
          container.querySelector('[data-testid="insights-bottom-clearance"]'),
        'Mobile navigation bottom clearance must be preserved'
      );

      // Switch to Today window and confirm still zero target comparisons
      const todayBtn = container.querySelector('[data-testid="window-btn-today"]') as HTMLButtonElement;
      await act(async () => {
        todayBtn.click();
      });
      assert.equal(container.querySelector('[data-testid="above-target-notice"]'), null);
      assert.ok(!(container.textContent || '').includes(String(personalizedTarget)));

      await act(async () => {
        root.unmount();
      });
    } finally {
      env.cleanup();
    }
  }
});

test('2. Weekly Recap Demo guard is off by default, strictly production-disabled, and enabled only in dev with ?recapDemo=1', () => {
  assert.equal(isRecapDemoEnabled({ isDevBuild: false, search: '?recapDemo=1' }), false);
  assert.equal(isRecapDemoEnabled({ isDevBuild: false, search: '' }), false);
  assert.equal(isRecapDemoEnabled({ isDevBuild: true, search: '' }), false);
  assert.equal(isRecapDemoEnabled({ isDevBuild: true, search: '?recapDemo=0' }), false);
  assert.equal(isRecapDemoEnabled({ isDevBuild: true, search: '?other=1' }), false);
  assert.equal(isRecapDemoEnabled({ isDevBuild: true, search: '?recapDemo=1' }), true);
  assert.equal(isRecapDemoEnabled({ isDevBuild: true, search: '?foo=bar&recapDemo=1' }), true);
  // Outside Vite (plain Node/tsx), import.meta.env is undefined so default call must fail closed (false)
  assert.equal(isRecapDemoEnabled({ search: '?recapDemo=1' }), false);

  // Hardcoded fictional fixtures invariants
  assert.equal(FICTIONAL_RECAP_SCENARIOS.comparable.isFictional, true);
  assert.equal(FICTIONAL_RECAP_SCENARIOS.comparable.isComparable, true);
  assert.ok(FICTIONAL_RECAP_SCENARIOS.comparable.historicalComparison !== null);

  assert.equal(FICTIONAL_RECAP_SCENARIOS.sparse.isFictional, true);
  assert.equal(FICTIONAL_RECAP_SCENARIOS.sparse.isComparable, false);
  assert.equal(FICTIONAL_RECAP_SCENARIOS.sparse.historicalComparison, null);
});

test('3. Isolated WeeklyRecapDemoView renders EN & FR on 375px mobile with no DataContext/AuthContext, fictional labels, comparable (1 comparison) and sparse (no comparison) examples, and no payments/AI', async () => {
  const env = setupDOM({ lang: 'en', reducedMotion: true, width: 375 });
  try {
    const React = await import('react');
    const ReactDOMClient = await import('react-dom/client');
    const { act } = React;
    const { WeeklyRecapDemoView } = await import('../src/components/WeeklyRecapDemoView');

    const container = env.dom.window.document.getElementById('root')!;
    const root = ReactDOMClient.createRoot(container);
    let exited = false;

    // Mounted completely standalone — NO DataProvider, NO AuthProvider (proves zero real user data access)
    await act(async () => {
      root.render(
        React.createElement(WeeklyRecapDemoView, {
          onExit: () => {
            exited = true;
          }
        })
      );
    });

    const demoEl = container.querySelector('[data-testid="weekly-recap-demo-view"]');
    assert.ok(demoEl, 'Demo view must mount standalone');
    assert.equal(demoEl.getAttribute('data-fictional-demo'), 'true');
    assert.equal(demoEl.getAttribute('data-reduced-motion'), 'true');

    // Fictional banner present
    const banner = container.querySelector('[data-testid="recap-demo-fictional-banner"]')?.textContent || '';
    assert.ok(banner.toLowerCase().includes('fictional'), 'Demo must clearly label data as fictional');

    // Comparable example: plain activity summary, exactly 1 historical comparison, 1 Cameroonian meal idea
    assert.ok(
      container.querySelector('[data-testid="recap-demo-activity-headline"]')?.textContent?.includes('11 logged entries across 5 of 7 days')
    );
    assert.equal(container.querySelectorAll('[data-testid="recap-demo-comparison"]').length, 1);
    assert.equal(container.querySelector('[data-testid="recap-demo-comparison-omitted"]'), null);
    assert.ok(
      container.querySelector('[data-testid="recap-demo-meal-name"]')?.textContent?.includes('Ndolé')
    );

    // No payments, premium gate, or AI wording
    const enText = (container.textContent || '').toLowerCase();
    for (const forbidden of ['subscribe', 'upgrade', 'premium', 'payment', 'checkout', 'ai coach', 'target']) {
      assert.ok(!enText.includes(forbidden), `Demo must not include "${forbidden}"`);
    }

    // Switch to Sparse example -> comparison omitted, sparse activity + Cameroonian meal idea shown
    const sparseTab = container.querySelector('[data-testid="recap-demo-scenario-sparse"]') as HTMLButtonElement;
    await act(async () => {
      sparseTab.click();
    });
    assert.ok(
      container.querySelector('[data-testid="recap-demo-activity-headline"]')?.textContent?.includes('2 logged entries across 2 of 7 days')
    );
    assert.equal(
      container.querySelector('[data-testid="recap-demo-comparison"]'),
      null,
      'Sparse example must NOT show a historical comparison'
    );
    assert.ok(
      container.querySelector('[data-testid="recap-demo-comparison-omitted"]')?.textContent?.toLowerCase().includes('omitted')
    );
    assert.ok(
      container.querySelector('[data-testid="recap-demo-meal-name"]')?.textContent?.includes('Poisson Braisé')
    );

    // Switch to French inside the demo
    const frBtn = container.querySelector('[data-testid="recap-demo-lang-fr"]') as HTMLButtonElement;
    await act(async () => {
      frBtn.click();
    });
    assert.ok(
      container.querySelector('[data-testid="recap-demo-fictional-banner"]')?.textContent?.includes('fictives'),
      'French fictional banner must render'
    );
    assert.ok(
      container.querySelector('[data-testid="recap-demo-activity-headline"]')?.textContent?.includes('2 entrées enregistrées sur 2 jours sur 7')
    );
    assert.ok(
      container.querySelector('[data-testid="recap-demo-comparison-omitted"]')?.textContent?.includes('Comparaison historique omise')
    );

    // Switch back to Comparable in French
    const compTab = container.querySelector('[data-testid="recap-demo-scenario-comparable"]') as HTMLButtonElement;
    await act(async () => {
      compTab.click();
    });
    assert.equal(container.querySelectorAll('[data-testid="recap-demo-comparison"]').length, 1);
    assert.ok(
      container.querySelector('[data-testid="recap-demo-comparison"]')?.textContent?.includes('semaine fictive précédente')
    );

    // Exit button handler works
    const exitBtn = container.querySelector('[data-testid="recap-demo-exit-btn"]') as HTMLButtonElement;
    await act(async () => {
      exitBtn.click();
    });
    assert.equal(exited, true, 'Exit button must invoke onExit callback');

    await act(async () => {
      root.unmount();
    });
  } finally {
    env.cleanup();
  }
});
