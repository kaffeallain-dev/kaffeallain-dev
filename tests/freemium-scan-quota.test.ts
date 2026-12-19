import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import React, { act } from 'react';
import { JSDOM } from 'jsdom';
import { createRoot } from 'react-dom/client';
import {
  DEFAULT_FREE_SCAN_LIMIT,
  DEFAULT_FREE_SCAN_WINDOW,
  MAX_FREE_SCAN_LIMIT,
  MIN_FREE_SCAN_LIMIT,
  computeFreeScanQuota,
  getFreeScanPeriodKey,
  getFreemiumComparisonRows,
  normalizeFreeScanPolicy
} from '../src/features/entitlements/scanQuota';
import { BetaTesterSlotStore } from '../src/server/billingStore';
import { clearAllLocalStorageForOwner } from '../src/lib/syncController';

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

test('1. normalizeFreeScanPolicy validates, clamps [0, 50], and falls back safely', () => {
  assert.deepEqual(normalizeFreeScanPolicy(undefined), {
    limit: DEFAULT_FREE_SCAN_LIMIT,
    window: DEFAULT_FREE_SCAN_WINDOW
  });
  assert.deepEqual(normalizeFreeScanPolicy({ limit: -5, window: 'daily' }), {
    limit: MIN_FREE_SCAN_LIMIT,
    window: 'daily'
  });
  assert.deepEqual(normalizeFreeScanPolicy({ limit: 999, window: 'weekly' }), {
    limit: MAX_FREE_SCAN_LIMIT,
    window: 'weekly'
  });
  assert.deepEqual(normalizeFreeScanPolicy({ limit: 4.9, window: 'bogus' }), {
    limit: 4,
    window: DEFAULT_FREE_SCAN_WINDOW
  });
  assert.deepEqual(normalizeFreeScanPolicy({ limit: 0, window: 'monthly' }), {
    limit: 0,
    window: 'monthly'
  });
});

test('2. getFreeScanPeriodKey produces stable UTC keys across lifetime, daily, weekly, monthly', () => {
  const jan15 = Date.UTC(2026, 0, 15, 14, 30, 0);
  assert.equal(getFreeScanPeriodKey('lifetime', jan15), 'lifetime');
  assert.equal(getFreeScanPeriodKey('daily', jan15), '2026-01-15');
  assert.equal(getFreeScanPeriodKey('monthly', jan15), '2026-01');
  assert.equal(getFreeScanPeriodKey('weekly', jan15), '2026-W03');

  // Day rollover changes daily key cleanly
  const jan16 = Date.UTC(2026, 0, 16, 0, 5, 0);
  assert.equal(getFreeScanPeriodKey('daily', jan16), '2026-01-16');
});

test('3. computeFreeScanQuota enforces free limits, handles period rollover, and leaves PRO unlimited', () => {
  const policy = { limit: 5, window: 'lifetime' as const };

  const initial = computeFreeScanQuota({ used: 0, periodKey: 'lifetime', policy, isPro: false });
  assert.equal(initial.remaining, 5);
  assert.equal(initial.allowed, true);
  assert.equal(initial.isUnlimited, false);

  const partial = computeFreeScanQuota({ used: 3, periodKey: 'lifetime', policy, isPro: false });
  assert.equal(partial.remaining, 2);
  assert.equal(partial.allowed, true);

  const exhausted = computeFreeScanQuota({ used: 5, periodKey: 'lifetime', policy, isPro: false });
  assert.equal(exhausted.remaining, 0);
  assert.equal(exhausted.allowed, false);

  const proOnly = computeFreeScanQuota({
    used: 0,
    periodKey: 'lifetime',
    policy: { limit: 0, window: 'lifetime' },
    isPro: false
  });
  assert.equal(proOnly.remaining, 0);
  assert.equal(proOnly.allowed, false);

  // Stale daily usage from previous day resets automatically
  const dayRollover = computeFreeScanQuota({
    used: 5,
    periodKey: '2026-01-15',
    policy: { limit: 3, window: 'daily' },
    isPro: false,
    nowMs: Date.UTC(2026, 0, 16, 10, 0, 0)
  });
  assert.equal(dayRollover.used, 0);
  assert.equal(dayRollover.remaining, 3);
  assert.equal(dayRollover.allowed, true);

  // PRO/Owner always unlimited even if used >= limit
  const proUser = computeFreeScanQuota({ used: 20, periodKey: 'lifetime', policy, isPro: true });
  assert.equal(proUser.isUnlimited, true);
  assert.equal(proUser.allowed, true);
});

test('4. getFreemiumComparisonRows returns 11 truthful EN/FR rows reacting dynamically to scan policy', () => {
  const starterRows = getFreemiumComparisonRows({ limit: 5, window: 'lifetime' });
  assert.equal(starterRows.length, 11);
  for (const row of starterRows) {
    assert.ok(row.labelEn && row.labelFr && row.freeEn && row.freeFr && row.proEn && row.proFr);
  }
  assert.equal(starterRows[0].freeEn, '5 free');
  assert.equal(starterRows[0].freeIncluded, 'limited');

  const dailyRows = getFreemiumComparisonRows({ limit: 3, window: 'daily' });
  assert.equal(dailyRows[0].freeEn, '3/day');
  assert.equal(dailyRows[0].freeFr, '3/jour');

  const strictRows = getFreemiumComparisonRows({ limit: 0, window: 'lifetime' });
  assert.equal(strictRows[0].freeEn, 'PRO only');
  assert.equal(strictRows[0].freeIncluded, 'no');
});

test('5. BetaTesterSlotStore persists freeScanPolicy & signed-in freeScanUsage and purges on delete', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mboafit-quota-store-'));
  const filePath = path.join(tmpDir, 'slots.json');
  const prevLimitEnv = process.env.MBOAFIT_FREE_SCAN_LIMIT;
  const prevWindowEnv = process.env.MBOAFIT_FREE_SCAN_WINDOW;

  try {
    process.env.MBOAFIT_FREE_SCAN_LIMIT = '3';
    process.env.MBOAFIT_FREE_SCAN_WINDOW = 'weekly';
    const store1 = new BetaTesterSlotStore({ storageFilePath: filePath });
    assert.deepEqual(store1.getFreeScanPolicy(), { limit: 3, window: 'weekly' });

    const badUpdate = store1.setFreeScanPolicy({ limit: 99, window: 'daily' });
    assert.equal(badUpdate.ok, false);

    const goodUpdate = store1.setFreeScanPolicy({ limit: 4, window: 'daily' });
    assert.equal(goodUpdate.ok, true);

    const r1 = store1.recordFreeScanUsage('uid_free_tester');
    assert.equal(r1.used, 1);
    assert.equal(r1.remaining, 3);

    // Reload from disk preserves policy and signed-in usage
    delete process.env.MBOAFIT_FREE_SCAN_LIMIT;
    delete process.env.MBOAFIT_FREE_SCAN_WINDOW;
    const store2 = new BetaTesterSlotStore({ storageFilePath: filePath });
    assert.deepEqual(store2.getFreeScanPolicy(), { limit: 4, window: 'daily' });
    const status = store2.getStatus('uid_free_tester', {});
    assert.deepEqual(status.freeScanPolicy, { limit: 4, window: 'daily' });
    assert.equal(status.freeScansUsed, 1);

    // Account deletion purges freeScanUsage
    store2.purgeUserData('uid_free_tester', 'free@example.com', true);
    const afterPurge = store2.getStatus('uid_free_tester', {});
    assert.equal(afterPurge.freeScansUsed, 0);
  } finally {
    if (prevLimitEnv === undefined) delete process.env.MBOAFIT_FREE_SCAN_LIMIT;
    else process.env.MBOAFIT_FREE_SCAN_LIMIT = prevLimitEnv;
    if (prevWindowEnv === undefined) delete process.env.MBOAFIT_FREE_SCAN_WINDOW;
    else process.env.MBOAFIT_FREE_SCAN_WINDOW = prevWindowEnv;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('6. clearAllLocalStorageForOwner clears mboafit_free_scans_* without touching other owners', () => {
  const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'http://localhost:3000' });
  const prevWindow = (globalThis as any).window;
  const prevStorage = (globalThis as any).localStorage;
  (globalThis as any).window = dom.window;
  (globalThis as any).localStorage = dom.window.localStorage;

  try {
    dom.window.localStorage.setItem('mboafit_free_scans_guest', JSON.stringify({ periodKey: 'lifetime', used: 5 }));
    dom.window.localStorage.setItem('mboafit_free_scans_uid_other', JSON.stringify({ periodKey: 'lifetime', used: 2 }));

    clearAllLocalStorageForOwner('guest');

    assert.equal(dom.window.localStorage.getItem('mboafit_free_scans_guest'), null);
    assert.ok(dom.window.localStorage.getItem('mboafit_free_scans_uid_other'));
  } finally {
    if (prevWindow === undefined) delete (globalThis as any).window;
    else (globalThis as any).window = prevWindow;
    if (prevStorage === undefined) delete (globalThis as any).localStorage;
    else (globalThis as any).localStorage = prevStorage;
  }
});

test('7. UpgradeModal renders Free vs PRO comparison table, scan usage bar, and disabled checkout guard', async () => {
  const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', {
    url: 'http://localhost:3000'
  });
  const prevWindow = (globalThis as any).window;
  const prevDocument = (globalThis as any).document;
  const prevLocalStorage = (globalThis as any).localStorage;
  const prevHTMLElement = (globalThis as any).HTMLElement;
  const prevFetch = globalThis.fetch;

  (globalThis as any).window = dom.window;
  (globalThis as any).document = dom.window.document;
  (globalThis as any).localStorage = dom.window.localStorage;
  (globalThis as any).HTMLElement = dom.window.HTMLElement;
  dom.window.localStorage.setItem('mboafit_lang', 'en');
  globalThis.fetch = (async () =>
    new Response(
      JSON.stringify({
        ownerId: 'guest',
        isOwner: false,
        isPro: false,
        source: 'none',
        inviteOnly: true,
        hasBetaSlot: false,
        slotNumber: null,
        claimedAt: null,
        slotsTotal: 10,
        slotsUsed: 0,
        slotsRemaining: 10,
        livePaymentsConfigured: false,
        supportedPaymentMethods: ['mtn_momo', 'orange_money', 'card'],
        freeScanPolicy: { limit: 5, window: 'lifetime' },
        freeScansUsed: 5,
        freeScansPeriodKey: 'lifetime'
      }),
      { status: 200 }
    )) as typeof fetch;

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
          freeScanQuota: {
            limit: 5,
            window: 'lifetime',
            used: 5,
            remaining: 0,
            allowed: false,
            periodKey: 'lifetime',
            isUnlimited: false
          },
          onBetaSlotClaimed: () => {}
        })
      );
      await new Promise(r => setTimeout(r, 20));
    });

    const tableWrap = container.querySelector('[data-testid="freemium-comparison-list"]');
    assert.ok(tableWrap, 'UpgradeModal must render Free vs PRO comparison table');
    assert.equal(tableWrap.querySelectorAll('tbody tr').length, 11, 'Comparison table must list all 11 features');
    assert.ok(container.querySelector('[data-testid="upgrade-scan-usage-summary"]'));
    assert.ok(container.querySelector('[data-testid="checkout-disabled-banner"]'));

    const startCheckoutBtn = container.querySelector('[data-testid="start-checkout-btn"]') as HTMLButtonElement;
    assert.ok(startCheckoutBtn);
    assert.equal(startCheckoutBtn.disabled, true);

    await act(async () => {
      root.unmount();
    });
  } finally {
    globalThis.fetch = prevFetch;
    if (prevWindow === undefined) delete (globalThis as any).window;
    else (globalThis as any).window = prevWindow;
    if (prevDocument === undefined) delete (globalThis as any).document;
    else (globalThis as any).document = prevDocument;
    if (prevLocalStorage === undefined) delete (globalThis as any).localStorage;
    else (globalThis as any).localStorage = prevLocalStorage;
    if (prevHTMLElement === undefined) delete (globalThis as any).HTMLElement;
    else (globalThis as any).HTMLElement = prevHTMLElement;
  }
});

test('8. CameraScreen displays free scan counter pill and blocks online photo capture when exhausted', async () => {
  const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', {
    url: 'http://localhost:3000'
  });
  const prevWindow = (globalThis as any).window;
  const prevDocument = (globalThis as any).document;
  const prevLocalStorage = (globalThis as any).localStorage;
  const prevHTMLElement = (globalThis as any).HTMLElement;
  const prevNavigator = (globalThis as any).navigator;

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
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: {
      onLine: true,
      mediaDevices: undefined
    }
  });

  try {
    const { CameraScreen } = await import('../src/components/CameraScreen');
    const container = dom.window.document.getElementById('root')!;
    const root = createRoot(container);

    // 8a. Free user with 2/5 remaining sees counter pill and no block overlay
    await act(async () => {
      root.render(
        React.createElement(CameraScreen, {
          onCapture: () => {},
          onClose: () => {},
          onManualEntry: () => {},
          isPro: false,
          freeScanQuota: {
            limit: 5,
            window: 'lifetime',
            used: 3,
            remaining: 2,
            allowed: true,
            periodKey: 'lifetime',
            isUnlimited: false
          }
        })
      );
      await new Promise(r => setTimeout(r, 20));
    });

    const pill = container.querySelector('[data-testid="camera-free-scans-pill"]');
    assert.ok(pill, 'Free user must see remaining AI scan count pill');
    assert.match(pill.textContent || '', /2\/5/);
    assert.equal(container.querySelector('[data-testid="camera-scan-limit-overlay"]'), null);

    // 8b. Free user with 0/5 remaining sees scan-limit overlay with Upgrade, Barcode, & Manual fallback
    let upgradeClicked = false;
    await act(async () => {
      root.render(
        React.createElement(CameraScreen, {
          onCapture: () => {},
          onClose: () => {},
          onManualEntry: () => {},
          onRequestUpgrade: () => {
            upgradeClicked = true;
          },
          isPro: false,
          freeScanQuota: {
            limit: 5,
            window: 'lifetime',
            used: 5,
            remaining: 0,
            allowed: false,
            periodKey: 'lifetime',
            isUnlimited: false
          }
        })
      );
      await new Promise(r => setTimeout(r, 20));
    });

    const limitOverlay = container.querySelector('[data-testid="camera-scan-limit-overlay"]');
    assert.ok(limitOverlay, 'Exhausted free user must see scan limit overlay');
    const upgradeBtn = container.querySelector('[data-testid="camera-limit-upgrade-btn"]') as HTMLButtonElement;
    assert.ok(upgradeBtn);
    assert.ok(container.querySelector('[data-testid="camera-limit-barcode-btn"]'));
    assert.ok(container.querySelector('[data-testid="camera-limit-manual-btn"]'));
    await act(async () => {
      upgradeBtn.click();
    });
    assert.equal(upgradeClicked, true);

    // 8c. PRO user never sees free counter pill or limit overlay
    await act(async () => {
      root.render(
        React.createElement(CameraScreen, {
          onCapture: () => {},
          onClose: () => {},
          onManualEntry: () => {},
          isPro: true,
          freeScanQuota: {
            limit: 5,
            window: 'lifetime',
            used: 5,
            remaining: 5,
            allowed: true,
            periodKey: 'lifetime',
            isUnlimited: true
          }
        })
      );
      await new Promise(r => setTimeout(r, 20));
    });
    assert.equal(container.querySelector('[data-testid="camera-free-scans-pill"]'), null);
    assert.equal(container.querySelector('[data-testid="camera-scan-limit-overlay"]'), null);

    await act(async () => {
      root.unmount();
    });
  } finally {
    if (prevNavigator === undefined) delete (globalThis as any).navigator;
    else Object.defineProperty(globalThis, 'navigator', { configurable: true, value: prevNavigator });
    if (prevWindow === undefined) delete (globalThis as any).window;
    else (globalThis as any).window = prevWindow;
    if (prevDocument === undefined) delete (globalThis as any).document;
    else (globalThis as any).document = prevDocument;
    if (prevLocalStorage === undefined) delete (globalThis as any).localStorage;
    else (globalThis as any).localStorage = prevLocalStorage;
    if (prevHTMLElement === undefined) delete (globalThis as any).HTMLElement;
    else (globalThis as any).HTMLElement = prevHTMLElement;
  }
});

test('9. Admin config route and SettingsView owner scan limit controls are mounted once without duplicates', () => {
  const serverSrc = fs.readFileSync(path.join(process.cwd(), 'server.ts'), 'utf8');
  const settingsSrc = fs.readFileSync(path.join(process.cwd(), 'src', 'views', 'SettingsView.tsx'), 'utf8');

  assert.equal(
    (serverSrc.match(/\/api\/billing\/admin\/config/g) || []).length,
    1,
    'POST /api/billing/admin/config must be registered once in server.ts'
  );
  assert.equal(
    (settingsSrc.match(/data-testid="owner-scan-limit-card"/g) || []).length,
    1,
    'owner-scan-limit-card must appear once (only inside owner-admin-card)'
  );
  assert.equal(
    (settingsSrc.match(/data-testid="owner-reset-preview-scans-btn"/g) || []).length,
    1,
    'owner-reset-preview-scans-btn must appear once (only inside owner-admin-card)'
  );
});
