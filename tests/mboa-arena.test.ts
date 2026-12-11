import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { ConsumptionRecord } from '../src/types';
import { commonFoods } from '../src/data/foodDatabase';
import {
  CARDS_PER_SESSION,
  MAX_DAILY_SESSIONS,
  evaluateChopLabAnswer,
  generateChopLabSession,
  getChopLabStorageKey,
  getGoalDisplayLabel,
  loadChopLabProgress,
  recordCompletedChopLabSession,
  saveChopLabProgress,
  togglePlaybookTip
} from '../src/features/arena/chopLabEngine';

function setupDOM(lang: 'en' | 'fr' = 'en') {
  const dom = new JSDOM('<!DOCTYPE html><html><body><div id="root"></div></body></html>', {
    url: 'http://localhost:3000/'
  });
  dom.window.localStorage.setItem('mboafit_lang', lang);

  const origWindow = globalThis.window;
  const origDocument = globalThis.document;
  const origLocalStorage = globalThis.localStorage;
  const origHTMLElement = globalThis.HTMLElement;
  const origHTMLButtonElement = globalThis.HTMLButtonElement;
  const origCustomEvent = globalThis.CustomEvent;
  const origNavigatorDesc = Object.getOwnPropertyDescriptor(globalThis, 'navigator');

  globalThis.window = dom.window as any;
  globalThis.document = dom.window.document as any;
  globalThis.localStorage = dom.window.localStorage as any;
  globalThis.HTMLElement = dom.window.HTMLElement as any;
  globalThis.HTMLButtonElement = dom.window.HTMLButtonElement as any;
  globalThis.CustomEvent = dom.window.CustomEvent as any;
  Object.defineProperty(globalThis, 'navigator', {
    value: dom.window.navigator,
    configurable: true,
    writable: true
  });
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

  return {
    dom,
    cleanup: () => {
      globalThis.window = origWindow;
      globalThis.document = origDocument;
      globalThis.localStorage = origLocalStorage;
      globalThis.HTMLElement = origHTMLElement;
      globalThis.HTMLButtonElement = origHTMLButtonElement;
      globalThis.CustomEvent = origCustomEvent;
      if (origNavigatorDesc) {
        Object.defineProperty(globalThis, 'navigator', origNavigatorDesc);
      } else {
        delete (globalThis as any).navigator;
      }
      delete (globalThis as any).IS_REACT_ACT_ENVIRONMENT;
    }
  };
}

test('1. generateChopLabSession returns 3 varied formats, prioritizes recently logged dishes, and prevents repetition across sessions', () => {
  const recentMeals: ConsumptionRecord[] = [
    {
      id: 'm-1',
      name: 'Eru and Water Fufu',
      calories: 740,
      protein: 28,
      carbs: 62,
      fat: 36,
      servings: 1,
      mealCategory: 'Lunch',
      timestamp: Date.now()
    },
    {
      id: 'm-2',
      name: 'Rice and Stew',
      calories: 560,
      protein: 18,
      carbs: 82,
      fat: 16,
      servings: 1,
      mealCategory: 'Dinner',
      timestamp: Date.now() - 1000 * 60 * 60
    }
  ];

  const session1 = generateChopLabSession({
    goal: 'Lose Weight',
    recentMeals,
    recentCardIds: [],
    recentDishKeys: [],
    sessionSeed: 0,
    catalogue: commonFoods
  });

  assert.equal(session1.length, CARDS_PER_SESSION);
  assert.deepEqual(
    session1.map(c => c.format),
    ['smart_plate_swap', 'two_plate_showdown', 'after_meal_digestion']
  );

  // Recently logged dish (Eru) should be prioritized on the Smart Plate Swap card
  assert.equal(session1[0].dishKey, 'eru');
  assert.equal(session1[0].matchesRecentMeal, true);

  // Every card must have a unique dishKey within the session
  const uniqueDishKeys1 = new Set(session1.map(c => c.dishKey));
  assert.equal(uniqueDishKeys1.size, CARDS_PER_SESSION);

  // Session 2 must avoid repeating cards seen in Session 1
  const session2 = generateChopLabSession({
    goal: 'Lose Weight',
    recentMeals,
    recentCardIds: session1.map(c => c.id),
    recentDishKeys: session1.map(c => c.dishKey),
    sessionSeed: 1,
    catalogue: commonFoods
  });

  assert.equal(session2.length, CARDS_PER_SESSION);
  const session1Ids = new Set(session1.map(c => c.id));
  for (const card of session2) {
    assert.ok(!session1Ids.has(card.id), `Card ${card.id} should not repeat from session 1`);
  }

  // Digestion cards must NEVER claim drinks "burn fat"
  for (const card of [...session1, ...session2]) {
    const combinedCopy = [
      card.prompt.en,
      card.prompt.fr,
      card.tip.takeaway.en,
      card.tip.whyItWorks.en,
      ...card.options.flatMap(o => [o.label.en, o.feedback.en])
    ]
      .join(' ')
      .toLowerCase();
    assert.ok(!combinedCopy.includes('burn fat'), 'Copy must never claim drinks burn fat');
    assert.ok(!combinedCopy.includes('burns fat'), 'Copy must never claim drinks burn fat');
  }
});

test('2. Chop Lab adapts prompts and best choices to the user goal (Lose Weight vs Build Muscle)', () => {
  const eruMeal: ConsumptionRecord[] = [
    {
      id: 'm-eru',
      name: 'Eru and Water Fufu',
      calories: 740,
      protein: 28,
      carbs: 62,
      fat: 36,
      servings: 1,
      mealCategory: 'Lunch',
      timestamp: Date.now()
    }
  ];

  const loseCards = generateChopLabSession({ goal: 'Lose Weight', recentMeals: eruMeal });
  const muscleCards = generateChopLabSession({ goal: 'Build Muscle', recentMeals: eruMeal });

  assert.equal(getGoalDisplayLabel('Lose Weight', 'en'), 'Lose Weight');
  assert.equal(getGoalDisplayLabel('Build Muscle', 'fr'), 'Prendre du muscle');

  assert.notEqual(
    loseCards[0].prompt.en,
    muscleCards[0].prompt.en,
    'Goal-oriented prompt should adapt between Lose Weight and Build Muscle'
  );

  const loseBest = loseCards[0].options.find(o => o.isBest)!;
  const evalBest = evaluateChopLabAnswer(loseCards[0], loseBest.id);
  assert.equal(evalBest.isBest, true);
  assert.ok(evalBest.whyItWorks.en.length > 20);
  assert.ok(evalBest.whyItWorks.fr.length > 20);
});

test('3. Daily 2-session cap, date rollover, Playbook toggle, and Guest vs Firebase UID isolation', () => {
  const env = setupDOM('en');
  try {
    const day1 = new Date(2026, 11, 11, 10, 0, 0);
    const day2 = new Date(2026, 11, 12, 10, 0, 0);

    assert.equal(getChopLabStorageKey(null), 'mboafit_choplab_v1_guest');
    assert.equal(getChopLabStorageKey('uid-douala-99'), 'mboafit_choplab_v1_uid-douala-99');

    const session1 = generateChopLabSession({ goal: 'Lose Weight' });
    let guestProgress = loadChopLabProgress(null, day1);
    assert.equal(guestProgress.sessionsCompletedToday, 0);

    // Save a tip to Guest's Playbook and complete 2 sessions on day1
    const toggled = togglePlaybookTip(guestProgress, session1[0].tip, day1.getTime());
    assert.equal(toggled.saved, true);
    guestProgress = recordCompletedChopLabSession(toggled.next, session1, day1);
    guestProgress = recordCompletedChopLabSession(guestProgress, session1, day1);
    assert.equal(guestProgress.sessionsCompletedToday, MAX_DAILY_SESSIONS);
    saveChopLabProgress(null, guestProgress);

    // Reloading Guest on same day retains 2/2 cap and 1 saved tip
    const reloadedGuestSameDay = loadChopLabProgress(null, day1);
    assert.equal(reloadedGuestSameDay.sessionsCompletedToday, MAX_DAILY_SESSIONS);
    assert.equal(reloadedGuestSameDay.savedTips.length, 1);

    // Reloading Guest on next calendar day resets daily session count to 0 while keeping Playbook tips
    const reloadedGuestNextDay = loadChopLabProgress(null, day2);
    assert.equal(reloadedGuestNextDay.sessionsCompletedToday, 0);
    assert.equal(reloadedGuestNextDay.savedTips.length, 1);

    // Signed-in Firebase UID must remain 100% isolated from Guest progress & Playbook
    const signedInProgress = loadChopLabProgress('uid-douala-99', day1);
    assert.equal(signedInProgress.sessionsCompletedToday, 0);
    assert.equal(signedInProgress.savedTips.length, 0);
    assert.equal(signedInProgress.recentCardIds.length, 0);
  } finally {
    env.cleanup();
  }
});

test('4. MboaArenaView renders Chop Lab: Daily Mastery in EN & FR, completes a 3-card session, saves to Playbook, and contains zero Boss Rush / Estimate Sniper remnants', async () => {
  const env = setupDOM('en');
  try {
    const React = await import('react');
    const ReactDOMClient = await import('react-dom/client');
    const { act } = React;
    const { default: MboaArenaView } = await import('../src/components/MboaArenaView');

    const now = new Date(2026, 11, 11, 12, 0, 0);
    const todayMeals: ConsumptionRecord[] = [
      {
        id: 't1',
        name: 'Rice and Stew',
        calories: 560,
        protein: 18,
        carbs: 82,
        fat: 16,
        servings: 1,
        mealCategory: 'Lunch',
        timestamp: now.getTime()
      }
    ];

    const container = env.dom.window.document.getElementById('root')!;
    const root = ReactDOMClient.createRoot(container);

    await act(async () => {
      root.render(
        React.createElement(MboaArenaView, {
          ownerId: 'uid-yaounde-1',
          todayMeals,
          allMeals: todayMeals,
          activeGoal: 'Lose Weight',
          now,
          onClose: () => {}
        })
      );
    });

    const initialText = container.textContent || '';
    assert.ok(initialText.includes('Chop Lab: Daily Mastery'));
    assert.ok(initialText.includes('Lose Weight'));
    assert.ok(initialText.includes('Session 1 of 2 today'));
    assert.ok(initialText.includes('Card 1 of 3'));
    assert.ok(!initialText.includes('Boss Rush'), 'Boss Rush must be completely removed');
    assert.ok(!initialText.includes('Estimate Sniper'), 'Estimate Sniper must be completely removed');
    assert.ok(!initialText.includes('Crit Relic'), 'RPG relic jargon must be removed');

    // Answer all 3 cards in Session 1 and save the first tip to My Playbook
    for (let i = 0; i < 3; i++) {
      const bestOption = container.querySelector('[data-is-best="true"]') as HTMLButtonElement;
      assert.ok(bestOption, `Card ${i + 1} must render selectable options`);
      await act(async () => {
        bestOption.click();
      });

      const feedbackCard = container.querySelector('[data-testid="choplab-feedback-card"]');
      assert.ok(feedbackCard, `Card ${i + 1} must display calm Why this works feedback`);
      assert.ok(feedbackCard.textContent?.includes('Why this works'));

      if (i === 0) {
        const saveBtn = container.querySelector('[data-testid="choplab-save-tip-btn"]') as HTMLButtonElement;
        await act(async () => {
          saveBtn.click();
        });
        assert.ok(saveBtn.textContent?.includes('Saved in My Playbook'));
      }

      const nextBtn = container.querySelector('[data-testid="choplab-next-card-btn"]') as HTMLButtonElement;
      await act(async () => {
        nextBtn.click();
      });
    }

    // Verify Session Complete state with 1/2 sessions done and option to start Session 2 of 2
    const completeCard = container.querySelector('[data-testid="choplab-session-complete"]');
    assert.ok(completeCard, 'Session Complete view must appear after 3rd card');
    assert.ok(completeCard.textContent?.includes('1/2 sessions completed today'));
    assert.ok(container.querySelector('[data-testid="choplab-start-next-session-btn"]'));

    // Open Playbook tab and verify saved tip appears
    const playbookTab = container.querySelector('[data-testid="choplab-tab-playbook"]') as HTMLButtonElement;
    await act(async () => {
      playbookTab.click();
    });
    const playbookView = container.querySelector('[data-testid="choplab-playbook-view"]');
    assert.ok(playbookView, 'Playbook tab must render saved tips');
    assert.ok(playbookView.querySelectorAll('li').length === 1);

    // Switch language to French and verify localized copy
    await act(async () => {
      env.dom.window.localStorage.setItem('mboafit_lang', 'fr');
      env.dom.window.dispatchEvent(new env.dom.window.CustomEvent('languagechange', { detail: 'fr' }));
    });
    assert.ok((container.textContent || '').includes('Chop Lab : Maîtrise Quotidienne'));
    assert.ok((container.textContent || '').includes('Mon Carnet'));

    await act(async () => {
      root.unmount();
    });
  } finally {
    env.cleanup();
  }
});
