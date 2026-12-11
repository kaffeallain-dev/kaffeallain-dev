import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import {
  ARENA_BOSSES,
  classifyMealSuit,
  createBattleState,
  createSniperRound,
  evaluateSniperShot,
  executeBossTurn,
  forgeDeckFromMeals,
  loadArenaProgress,
  resolveCardPlay,
  saveArenaProgress
} from '../src/features/arena/chopDeckEngine';
import { ConsumptionRecord } from '../src/types';
import { commonFoods } from '../src/data/foodDatabase';

function setupDOM(options?: { lang?: 'en' | 'fr'; reducedMotion?: boolean }) {
  const dom = new JSDOM('<!DOCTYPE html><html><body><div id="root"></div></body></html>', {
    url: 'http://localhost:3000/'
  });

  if (options?.lang) {
    dom.window.localStorage.setItem('mboafit_lang', options.lang);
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
    }
  };
}

test('1. Meal-to-card forging classifies Cameroonian dishes into suits, applies +25% logged-meal bonus, and tops up to 8 cards', () => {
  assert.equal(classifyMealSuit('Ndole with Plantain', 28, 45, 25), 'restore');
  assert.equal(classifyMealSuit('Grilled Soya Beef', 38, 4, 12), 'strike');
  assert.equal(classifyMealSuit('Roasted Plantain', 4, 72, 2), 'surge');
  assert.equal(classifyMealSuit('Egusi Soup', 14, 10, 34), 'armor');

  const todayMeals: ConsumptionRecord[] = [
    {
      id: 'm1',
      name: 'Grilled Soya',
      calories: 420,
      protein: 40,
      carbs: 6,
      fat: 18,
      servings: 1,
      mealCategory: 'Dinner',
      timestamp: Date.now()
    },
    {
      id: 'm2',
      name: 'Ndole',
      calories: 650,
      protein: 30,
      carbs: 48,
      fat: 32,
      servings: 1,
      mealCategory: 'Lunch',
      timestamp: Date.now() - 1000
    }
  ];

  const { deck, userForgedCount } = forgeDeckFromMeals(todayMeals, todayMeals, commonFoods);
  assert.equal(deck.length, 8, 'Deck must always contain 8 playable cards');
  assert.equal(userForgedCount, 2, 'Two cards must be marked as forged from user logs');
  assert.equal(deck[0].fromUserLog, true);
  assert.equal(deck[0].suit, 'strike');
  assert.equal(deck[1].suit, 'restore');
  assert.equal(deck[2].fromUserLog, false);
});

test('2. Chop-Deck combat combos: Spice Chain, Crit Relic, Mboa Overdrive, Boss Turn, and Victory', () => {
  const customDeck = [
    {
      uid: 'c-surge',
      dishId: 'plantain',
      dishName: 'Plantain',
      suit: 'surge' as const,
      cost: 1,
      damage: 8,
      shield: 0,
      heal: 0,
      energyGain: 1,
      drawCount: 1,
      spiceBoost: false,
      fromUserLog: true,
      calories: 320,
      servingBasis: '1 serving'
    },
    {
      uid: 'c-strike',
      dishId: 'soya',
      dishName: 'Soya',
      suit: 'strike' as const,
      cost: 1,
      damage: 15,
      shield: 0,
      heal: 0,
      energyGain: 0,
      drawCount: 0,
      spiceBoost: false,
      fromUserLog: true,
      calories: 420,
      servingBasis: '1 serving'
    },
    {
      uid: 'c-restore',
      dishId: 'ndole',
      dishName: 'Ndole',
      suit: 'restore' as const,
      cost: 1,
      damage: 0,
      shield: 5,
      heal: 10,
      energyGain: 0,
      drawCount: 0,
      spiceBoost: true,
      fromUserLog: true,
      calories: 650,
      servingBasis: '1 serving'
    },
    {
      uid: 'c-armor',
      dishId: 'egusi',
      dishName: 'Egusi',
      suit: 'armor' as const,
      cost: 1,
      damage: 4,
      shield: 10,
      heal: 0,
      energyGain: 0,
      drawCount: 0,
      spiceBoost: false,
      fromUserLog: true,
      calories: 540,
      servingBasis: '1 serving'
    }
  ];

  // Deterministic non-shuffling rng (always 0.99 keeps array order)
  const deterministicRng = () => 0.99;
  let state = createBattleState({
    floor: 1,
    deck: customDeck,
    useCritRelic: true,
    rng: deterministicRng
  });

  assert.equal(state.status, 'PLAYING');
  assert.equal(state.boss.maxHp, ARENA_BOSSES[0].maxHp);
  assert.equal(state.hand.length, 4);

  // 1) Play Surge -> deals 8 DMG and refunds +1 Energy
  state = resolveCardPlay(state, 'c-surge', deterministicRng);
  assert.equal(state.energy, 3, 'Surge costs 1 and grants +1 Energy');
  assert.equal(state.bossHp, ARENA_BOSSES[0].maxHp - 8);

  // 2) Play Strike right after Surge with Crit Relic -> 15 * 1.4 (21) * 2 = 42 DMG -> instant Boss KO (46 - 8 - 42 = 0)
  state = resolveCardPlay(state, 'c-strike', deterministicRng);
  assert.equal(state.status, 'VICTORY');
  assert.equal(state.bossHp, 0);
  assert.ok(state.combosTriggered >= 1, 'Spice Chain combo must increment counter');

  // Test Boss turn + Heritage Guard + Overdrive on Floor 2 (higher HP)
  let state2 = createBattleState({
    floor: 2,
    deck: customDeck,
    useCritRelic: false,
    rng: deterministicRng
  });
  state2 = resolveCardPlay(state2, 'c-restore', deterministicRng);
  assert.equal(state2.spiceChargeActive, true);
  state2 = resolveCardPlay(state2, 'c-armor', deterministicRng);
  assert.equal(state2.playerShield, 5 + 10 + 6, 'Heritage Guard adds +6 bonus shield after Restore');
  state2 = resolveCardPlay(state2, 'c-surge', deterministicRng);
  assert.equal(state2.cardsPlayedThisTurn, 3);
  assert.ok(
    state2.events.some(e => e.text.includes('MBOA OVERDRIVE')),
    '3rd card played in a turn must trigger Mboa Overdrive'
  );

  // Execute boss turn -> incoming attack blocked by shield, turn increments
  const hpBeforeBoss = state2.playerHp;
  state2 = executeBossTurn(state2, deterministicRng);
  assert.equal(state2.turn, 2);
  assert.equal(state2.playerHp, hpBeforeBoss, 'High player shield must block Floor 2 initial 10 DMG attack');
  assert.equal(state2.energy, 3);
});

test('3. Estimate Sniper evaluates bullseye, clean hit, and miss tiers accurately and awards Crit Relics on bullseye', () => {
  const round = createSniperRound(commonFoods, undefined, () => 0.25);
  assert.ok(round.dish.name.length > 0);
  assert.ok(round.actualCalories >= 60);

  const bullseye = evaluateSniperShot(515, 500);
  assert.equal(bullseye.tier, 'bullseye');
  assert.equal(bullseye.points, 100);
  assert.equal(bullseye.earnedCritRelic, true);

  const hit = evaluateSniperShot(560, 500);
  assert.equal(hit.tier, 'hit');
  assert.equal(hit.points, 50);
  assert.equal(hit.earnedCritRelic, false);

  const miss = evaluateSniperShot(850, 500);
  assert.equal(miss.tier, 'miss');
  assert.equal(miss.points, 10);
  assert.equal(miss.earnedCritRelic, false);
});

test('4. Arena progress persistence is strictly owner-scoped (Guest vs User A vs User B)', () => {
  const { cleanup } = setupDOM({ lang: 'en', reducedMotion: true });
  try {
    saveArenaProgress('user-a', {
      highestFloor: 4,
      bossesDefeated: 3,
      totalBattlesWon: 5,
      bestSniperStreak: 6,
      sniperHighScore: 550,
      critRelics: 2,
      soundEnabled: false
    });

    const userA = loadArenaProgress('user-a');
    const userB = loadArenaProgress('user-b');
    const guest = loadArenaProgress('guest');

    assert.equal(userA.highestFloor, 4);
    assert.equal(userA.critRelics, 2);
    assert.equal(userB.highestFloor, 1, 'User B must not inherit User A floor progress');
    assert.equal(userB.critRelics, 0, 'User B must not inherit User A Crit Relics');
    assert.equal(guest.highestFloor, 1, 'Guest must remain isolated');
  } finally {
    cleanup();
  }
});

test('5. MboaArenaView UI renders in EN & FR, runs a battle turn, and runs an Estimate Sniper round', async () => {
  const { dom, cleanup } = setupDOM({ lang: 'fr', reducedMotion: true });
  try {
    const React = await import('react');
    const ReactDOMClient = await import('react-dom/client');
    const { act } = React;
    const { MboaArenaView } = await import('../src/components/MboaArenaView');

    const container = dom.window.document.getElementById('root')!;
    const root = ReactDOMClient.createRoot(container);

    const sampleMeals: ConsumptionRecord[] = [
      {
        id: 'fr-1',
        name: 'Ndole',
        calories: 650,
        protein: 32,
        carbs: 48,
        fat: 34,
        servings: 1,
        mealCategory: 'Lunch',
        timestamp: Date.now()
      }
    ];

    await act(async () => {
      root.render(
        React.createElement(MboaArenaView, {
          ownerId: 'fr-player',
          todayMeals: sampleMeals,
          allMeals: sampleMeals,
          onClose: () => {}
        })
      );
    });

    assert.ok(container.querySelector('[data-testid="mboa-arena-view"]'));
    assert.ok(container.textContent?.includes('Arène Mboa'), 'French header title must render');

    // Start Battle
    const startBtn = container.querySelector('[data-testid="arena-start-battle-btn"]') as HTMLButtonElement;
    assert.ok(startBtn);
    await act(async () => {
      startBtn.click();
    });

    assert.ok(container.querySelector('[data-testid="arena-battle-active"]'));
    assert.ok(container.querySelector('[data-testid="arena-boss-intent"]'));

    // Play first available card in hand
    const firstCard = container.querySelector('[data-testid^="arena-card-"]') as HTMLButtonElement;
    assert.ok(firstCard);
    await act(async () => {
      firstCard.click();
    });

    // End Turn -> wait for reduced-motion boss turn (40ms)
    const endTurnBtn = container.querySelector('[data-testid="arena-end-turn-btn"]') as HTMLButtonElement;
    if (endTurnBtn) {
      await act(async () => {
        endTurnBtn.click();
        await new Promise(r => setTimeout(r, 80));
      });
    }

    // Return to Lobby via Salon button, then switch to Estimate Sniper tab
    const lobbyBtn = Array.from(container.querySelectorAll('button')).find(
      b => b.textContent?.trim() === 'Salon'
    ) as HTMLButtonElement | undefined;
    if (lobbyBtn) {
      await act(async () => {
        lobbyBtn.click();
      });
    }

    const sniperTab = container.querySelector('[data-testid="arena-mode-sniper"]') as HTMLButtonElement;
    assert.ok(sniperTab, 'Estimate Sniper tab must be visible in Lobby');
    await act(async () => {
      sniperTab.click();
    });

    const startSniperBtn = container.querySelector('[data-testid="sniper-start-btn"]') as HTMLButtonElement;
    assert.ok(startSniperBtn, 'Start Sniper button must render');
    await act(async () => {
      startSniperBtn.click();
    });

    assert.ok(container.querySelector('[data-testid="sniper-dish-name"]')?.textContent);
    const lockBtn = container.querySelector('[data-testid="sniper-lock-btn"]') as HTMLButtonElement;
    assert.ok(lockBtn);
    await act(async () => {
      lockBtn.click();
    });

    const resultCard = container.querySelector('[data-testid="sniper-result-card"]');
    assert.ok(resultCard, 'Sniper result reveal must appear after locking estimate');
    assert.ok(resultCard.textContent?.includes('Estimation catalogue'), 'French catalogue estimate label must display');

    await act(async () => {
      root.unmount();
    });
  } finally {
    cleanup();
  }
});
