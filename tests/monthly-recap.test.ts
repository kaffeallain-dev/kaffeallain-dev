/**
 * End-of-Month Interactive 3D Flip-Card Recap (PRO) Test Suite
 *
 * Verifies:
 * 1. Exact last-day-of-month calendar logic across 28-day Feb, 29-day leap Feb, 30-day Apr, 31-day Mar
 * 2. 5-day grace window (days 1..5 of new month pointing to previous completed month, including Jan -> Dec year rollover)
 * 3. Mid-month locked behavior + dev-only forcePreview bypass
 * 4. Deterministic 4-card computation with product safety invariants (never treating unlogged days as 0 kcal, zero calorie target comparisons)
 * 5. Strict Guest vs signed-in Firebase UID storage isolation (banner dismissal, viewed state, next-month focus, archive, PRO entitlement)
 * 6. Rendered MonthlyRecapView Free vs PRO gating (Card 1 flips freely; Cards 2–4 frosted PRO lock + iframe-safe Early Access modal; PRO flips all 4, saves focus, opens Archive)
 * 7. WeeklyRecapDemoView remains untouched & strictly dev-only
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { JSDOM } from 'jsdom';
import { createRoot } from 'react-dom/client';
import { act } from 'react';

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

import {
  getLastDayOfMonth,
  getActiveMonthlyRecapWindow,
  buildMonthlyRecapData,
  dismissMonthlyRecapBanner,
  isMonthlyRecapBannerDismissed,
  saveNextMonthFocus,
  getSavedNextMonthFocus,
  saveMonthlyRecapSnapshot,
  loadMonthlyRecapArchive
} from '../src/features/recap/monthlyRecapEngine';
import {
  getProEntitlement,
  saveProEarlyAccessInterest,
  hasProEarlyAccessInterest
} from '../src/features/entitlements/proEntitlement';
import type { ConsumptionRecord } from '../src/types';

function makeMeal(
  id: string,
  name: string,
  year: number,
  monthIndex: number,
  day: number,
  hour = 13,
  calories = 520
): ConsumptionRecord {
  return {
    id,
    foodId: id,
    name,
    calories,
    protein: 22,
    carbs: 48,
    fat: 18,
    servings: 1,
    mealCategory: hour < 11 ? 'Breakfast' : hour < 16 ? 'Lunch' : 'Dinner',
    timestamp: new Date(year, monthIndex, day, hour, 15, 0, 0).getTime()
  };
}

test('1. Calendar trigger handles 28, 29 (leap year), 30, 31-day months, 5-day grace window, and year rollover', () => {
  assert.equal(getLastDayOfMonth(2025, 1), 28);
  assert.equal(getLastDayOfMonth(2024, 1), 29);
  assert.equal(getLastDayOfMonth(2026, 3), 30);
  assert.equal(getLastDayOfMonth(2026, 2), 31);

  // Feb 28 (non-leap year) -> unlocks February 2025
  const feb28 = getActiveMonthlyRecapWindow(new Date(2025, 1, 28, 10, 0));
  assert.equal(feb28.isUnlocked, true);
  assert.equal(feb28.isLastDayOfMonth, true);
  assert.equal(feb28.monthKey, '2025-02');
  assert.equal(feb28.daysInTargetMonth, 28);

  // Feb 28 (leap year 2024) -> NOT last day yet, locked
  const feb28Leap = getActiveMonthlyRecapWindow(new Date(2024, 1, 28, 10, 0));
  assert.equal(feb28Leap.isUnlocked, false);

  // Feb 29 (leap year 2024) -> unlocks February 2024
  const feb29Leap = getActiveMonthlyRecapWindow(new Date(2024, 1, 29, 10, 0));
  assert.equal(feb29Leap.isUnlocked, true);
  assert.equal(feb29Leap.isLastDayOfMonth, true);
  assert.equal(feb29Leap.monthKey, '2024-02');
  assert.equal(feb29Leap.daysInTargetMonth, 29);

  // Apr 30 (30-day month) -> unlocks April 2026
  const apr30 = getActiveMonthlyRecapWindow(new Date(2026, 3, 30, 18, 0));
  assert.equal(apr30.isUnlocked, true);
  assert.equal(apr30.monthKey, '2026-04');
  assert.equal(apr30.daysInTargetMonth, 30);

  // Mar 31 (31-day month) -> unlocks March 2026
  const mar31 = getActiveMonthlyRecapWindow(new Date(2026, 2, 31, 9, 0));
  assert.equal(mar31.isUnlocked, true);
  assert.equal(mar31.monthKey, '2026-03');
  assert.equal(mar31.daysInTargetMonth, 31);

  // Mid-month (Mar 15) -> locked unless forcePreview is true
  const midMonth = getActiveMonthlyRecapWindow(new Date(2026, 2, 15, 12, 0));
  assert.equal(midMonth.isUnlocked, false);

  const forcedMidMonth = getActiveMonthlyRecapWindow(new Date(2026, 2, 15, 12, 0), {
    forcePreview: true
  });
  assert.equal(forcedMidMonth.isUnlocked, true);
  assert.equal(forcedMidMonth.monthKey, '2026-03');

  // 5-day grace window: Apr 1 and Apr 5 point to March 2026; Apr 6 locks
  const apr1 = getActiveMonthlyRecapWindow(new Date(2026, 3, 1, 8, 0));
  assert.equal(apr1.isUnlocked, true);
  assert.equal(apr1.isGraceWindow, true);
  assert.equal(apr1.monthKey, '2026-03');

  const apr5 = getActiveMonthlyRecapWindow(new Date(2026, 3, 5, 22, 0));
  assert.equal(apr5.isUnlocked, true);
  assert.equal(apr5.isGraceWindow, true);
  assert.equal(apr5.monthKey, '2026-03');

  const apr6 = getActiveMonthlyRecapWindow(new Date(2026, 3, 6, 8, 0));
  assert.equal(apr6.isUnlocked, false);

  // Year rollover grace window: Jan 3, 2026 points to December 2025
  const jan3 = getActiveMonthlyRecapWindow(new Date(2026, 0, 3, 12, 0));
  assert.equal(jan3.isUnlocked, true);
  assert.equal(jan3.isGraceWindow, true);
  assert.equal(jan3.targetYear, 2025);
  assert.equal(jan3.targetMonthIndex, 11);
  assert.equal(jan3.monthKey, '2025-12');
});

test('2. Deterministic recap engine preserves product safety invariants and handles empty months', () => {
  const emptyRecap = buildMonthlyRecapData([], {
    year: 2026,
    monthIndex: 2,
    ownerId: 'guest'
  });
  assert.equal(emptyRecap.hasEnoughData, false);
  assert.equal(emptyRecap.activeDays, 0);
  assert.equal(emptyRecap.totalMeals, 0);

  const logs: ConsumptionRecord[] = [
    makeMeal('1', 'Ndole & Plantains', 2026, 2, 2, 13, 610),
    makeMeal('2', 'Ndole & Plantains', 2026, 2, 10, 14, 610),
    makeMeal('2b', 'Ndole & Plantains', 2026, 2, 14, 13, 610),
    makeMeal('3', 'Eru & Water Fufu', 2026, 2, 18, 19, 690),
    makeMeal('4', 'Coca-Cola (Can)', 2026, 2, 18, 19, 140),
    makeMeal('5', 'Coca-Cola (Can)', 2026, 2, 22, 13, 140),
    makeMeal('6', 'Grilled Mackerel & Plantain', 2026, 2, 25, 20, 540),
    // Log from a different month must be strictly excluded
    makeMeal('other', 'Achu Soup', 2026, 1, 20, 13, 720)
  ];

  const recap = buildMonthlyRecapData(logs, {
    year: 2026,
    monthIndex: 2,
    ownerId: 'guest'
  });

  assert.equal(recap.hasEnoughData, true);
  assert.equal(recap.activeDays, 6, 'Should count only distinct logged days in March');
  assert.equal(recap.totalMeals, 7, 'Should exclude February log');
  assert.equal(recap.topDishes[0].name, 'Ndole & Plantains');
  assert.equal(recap.topDishes[0].count, 3);
  assert.equal(recap.drinkLogsCount, 2);
  assert.equal(recap.sugaryOrAlcoholCount, 2);
  assert.equal(recap.earlyActiveDays, 3);
  assert.equal(recap.lateActiveDays, 3);
  assert.ok(recap.progressSignals.length >= 1);
  assert.ok(recap.focusHabit.titleEn.length > 0 && recap.focusHabit.titleFr.length > 0);

  // Safety invariant: never mention daily calorie limits, deficit percentages, or 0 kcal unlogged days
  const allCopy = JSON.stringify(recap);
  assert.doesNotMatch(allCopy, /0\s*kcal|daily calorie target|deficit/i);
});

test('3. Strict Guest vs Firebase UID storage isolation for recap state & PRO entitlement', () => {
  const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'http://localhost:3000' });
  const prevWindow = (globalThis as any).window;
  const prevStorage = (globalThis as any).localStorage;
  (globalThis as any).window = dom.window;
  (globalThis as any).localStorage = dom.window.localStorage;

  try {
    // Production default is strictly false
    assert.equal(getProEntitlement('guest').isPro, false);
    assert.equal(getProEntitlement('uid_alice').isPro, false);
    assert.equal(getProEntitlement('uid_alice', { firestoreIsPro: true }).isPro, true);
    assert.equal(getProEntitlement('uid_bob').isPro, false);

    // Banner dismissal isolation
    dismissMonthlyRecapBanner('uid_alice', '2026-03');
    assert.equal(isMonthlyRecapBannerDismissed('uid_alice', '2026-03'), true);
    assert.equal(isMonthlyRecapBannerDismissed('guest', '2026-03'), false);
    assert.equal(isMonthlyRecapBannerDismissed('uid_bob', '2026-03'), false);

    // Next-month focus isolation
    saveNextMonthFocus('uid_alice', '2026-03', 'Swap one sweet drink for water');
    assert.equal(getSavedNextMonthFocus('uid_alice', '2026-03'), 'Swap one sweet drink for water');
    assert.equal(getSavedNextMonthFocus('guest', '2026-03'), null);
    assert.equal(getSavedNextMonthFocus('uid_bob', '2026-03'), null);

    // Archive isolation
    saveMonthlyRecapSnapshot('uid_alice', {
      monthKey: '2026-03',
      year: 2026,
      monthIndex: 2,
      monthLabelEn: 'March 2026',
      monthLabelFr: 'Mars 2026',
      activeDays: 12,
      totalMeals: 24,
      topDishName: 'Ndole & Plantains',
      updatedAt: Date.now()
    });
    assert.equal(loadMonthlyRecapArchive('uid_alice').length, 1);
    assert.equal(loadMonthlyRecapArchive('uid_bob').length, 0);

    // Early access interest isolation
    saveProEarlyAccessInterest('guest');
    assert.equal(hasProEarlyAccessInterest('guest'), true);
    assert.equal(hasProEarlyAccessInterest('uid_alice'), false);
  } finally {
    (globalThis as any).window = prevWindow;
    (globalThis as any).localStorage = prevStorage;
  }
});

test('4. Rendered MonthlyRecapView enforces Free vs PRO card flipping, iframe-safe Early Access modal, focus saving, and Archive', async () => {
  const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', {
    url: 'http://localhost:3000'
  });
  const prevWindow = (globalThis as any).window;
  const prevDocument = (globalThis as any).document;
  const prevLocalStorage = (globalThis as any).localStorage;
  const prevHTMLElement = (globalThis as any).HTMLElement;

  (globalThis as any).window = dom.window;
  (globalThis as any).document = dom.window.document;
  (globalThis as any).localStorage = dom.window.localStorage;
  (globalThis as any).HTMLElement = dom.window.HTMLElement;
  dom.window.localStorage.setItem('mboafit_lang', 'en');

  const { default: MonthlyRecapView } = await import('../src/features/recap/MonthlyRecapView');
  const container = dom.window.document.getElementById('root')!;
  const root = createRoot(container);

  const sampleLogs: ConsumptionRecord[] = [
    makeMeal('m1', 'Ndole & Plantains', 2026, 2, 4, 13, 610),
    makeMeal('m2', 'Grilled Mackerel & Plantain', 2026, 2, 12, 19, 540),
    makeMeal('m3', 'Coca-Cola (Can)', 2026, 2, 19, 13, 140),
    makeMeal('m4', 'Eru & Water Fufu', 2026, 2, 26, 20, 680)
  ];

  try {
    // --- FREE USER ---
    await act(async () => {
      root.render(
        React.createElement(MonthlyRecapView, {
          ownerId: 'guest',
          allConsumptions: sampleLogs,
          targetYear: 2026,
          targetMonthIndex: 2,
          isPro: false,
          onClose: () => {}
        })
      );
    });

    // Archive tab hidden for Free users
    assert.equal(container.querySelector('[data-testid="monthly-recap-tab-archive"]'), null);

    // Card 1 is FREE and flips smoothly on tap
    const card0 = container.querySelector('[data-testid="monthly-recap-card-0"]') as HTMLElement;
    assert.ok(card0, 'Card 1 must be unlocked for Free users');
    assert.equal(card0.getAttribute('data-flipped'), 'false');
    await act(async () => {
      card0.click();
    });
    assert.equal(card0.getAttribute('data-flipped'), 'true');
    assert.ok(container.querySelector('[data-testid="monthly-recap-card1-back"]'));

    // Navigate to Card 2 -> frosted PRO lock overlay appears
    const nextBtn = container.querySelector('[data-testid="monthly-recap-next-btn"]') as HTMLButtonElement;
    await act(async () => {
      nextBtn.click();
    });
    assert.ok(
      container.querySelector('[data-testid="monthly-recap-pro-lock-1"]'),
      'Card 2 must be PRO-locked for Free users'
    );

    // Clicking Unlock opens iframe-safe inline Early Access modal (never window.open)
    const unlockBtn = container.querySelector('[data-testid="monthly-recap-pro-unlock-btn"]') as HTMLButtonElement;
    await act(async () => {
      unlockBtn.click();
    });
    assert.ok(container.querySelector('[data-testid="monthly-recap-early-access-modal"]'));
    const confirmEarlyBtn = container.querySelector(
      '[data-testid="monthly-recap-early-access-confirm-btn"]'
    ) as HTMLButtonElement;
    await act(async () => {
      confirmEarlyBtn.click();
    });
    assert.ok(container.querySelector('[data-testid="monthly-recap-early-access-confirmed"]'));

    // --- PRO USER ---
    await act(async () => {
      root.render(
        React.createElement(MonthlyRecapView, {
          ownerId: 'uid_pro_user',
          allConsumptions: sampleLogs,
          targetYear: 2026,
          targetMonthIndex: 2,
          isPro: true,
          onClose: () => {}
        })
      );
    });

    // Jump straight to Card 4 via dot, flip it, and save next month's focus
    const dot3 = container.querySelector('[data-testid="monthly-recap-dot-3"]') as HTMLButtonElement;
    await act(async () => {
      dot3.click();
    });
    const card3 = container.querySelector('[data-testid="monthly-recap-card-3"]') as HTMLElement;
    assert.ok(card3, 'Card 4 must be unlocked for PRO users');
    await act(async () => {
      card3.click();
    });
    assert.equal(card3.getAttribute('data-flipped'), 'true');

    const saveFocusBtn = container.querySelector('[data-testid="monthly-recap-save-focus-btn"]') as HTMLButtonElement;
    assert.ok(saveFocusBtn);
    await act(async () => {
      saveFocusBtn.click();
    });
    assert.ok(getSavedNextMonthFocus('uid_pro_user', '2026-03'), 'Focus must persist for PRO owner');

    // Open Monthly Archive tab
    const archiveTab = container.querySelector('[data-testid="monthly-recap-tab-archive"]') as HTMLButtonElement;
    assert.ok(archiveTab);
    await act(async () => {
      archiveTab.click();
    });
    assert.ok(container.querySelector('[data-testid="monthly-recap-archive-list"]'));
    assert.ok(container.querySelector('[data-testid="monthly-archive-item-2026-03"]'));

    await act(async () => {
      root.unmount();
    });
  } finally {
    (globalThis as any).window = prevWindow;
    (globalThis as any).document = prevDocument;
    (globalThis as any).localStorage = prevLocalStorage;
    (globalThis as any).HTMLElement = prevHTMLElement;
  }
});

test('5. WeeklyRecapDemoView stays strictly dev-only & SettingsView preview controls stay import.meta.env.DEV-guarded', () => {
  const appSrc = fs.readFileSync(path.resolve('src/App.tsx'), 'utf8');
  const settingsSrc = fs.readFileSync(path.resolve('src/views/SettingsView.tsx'), 'utf8');
  const recapViewSrc = fs.readFileSync(path.resolve('src/features/recap/MonthlyRecapView.tsx'), 'utf8');

  assert.match(appSrc, /isRecapDemoEnabled/, 'WeeklyRecapDemoView dev-only gate must remain intact');
  assert.match(settingsSrc, /import\.meta.*env.*DEV/, 'SettingsView preview controls must stay strictly DEV-guarded');
  assert.doesNotMatch(recapViewSrc, /\bwindow\.(alert|confirm|prompt|open)\s*\(/, 'MonthlyRecapView must be 100% iframe-safe');
});
