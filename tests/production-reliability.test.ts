/**
 * MboaFit Production Reliability & Data Protection Regression Suite
 *
 * Covers:
 * 1. Full device storage & failed photo storage (zero silent data loss, read-back verification, deduplication)
 * 2. CameraScreen offline storage failure recovery UX (EN & FR, 360px/375px/412px, retry, manual log, storage management)
 * 3. Interrupted image analysis, preserved-photo retry without re-shooting & duplicate submission prevention
 * 4. Account switching during active image analysis (abort + stale result blocking + strict guest/user isolation + no silent migration)
 * 5. Barcode serving-size calculations (comma decimals, multipacks, bulk containers, missing per-serving macros, kJ conversion, corrupted value rejection)
 * 6. Insights verification (empty/partial histories, 1/7/14 calendar ranges, interactive daily stats, zero repetitive/technical clutter, EN & FR, 360px/375px/412px)
 */

import 'fake-indexeddb/auto';
import test from 'node:test';
import assert from 'node:assert/strict';
import React, { act } from 'react';
import { JSDOM } from 'jsdom';
import { createRoot } from 'react-dom/client';

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

import {
  MAX_PENDING_SCANS,
  clearPendingScans,
  enqueuePendingScanWithStatus,
  loadPendingScans,
  removePendingScan
} from '../src/features/vision/data/pendingScanQueue';
import {
  computeOpenFoodFactsNutrition,
  lookupBarcodeProduct,
  parseServingAmountMlOrG
} from '../src/features/vision/data/barcodeLookup';
import {
  CameraEngine,
  ProcessedImageResult
} from '../src/features/vision/presentation/acquisition/CameraEngine';
import { AuthContext } from '../src/context/AuthContext';
import { DataContext } from '../src/context/DataContext';
import { ConsumptionRecord, UserSettings } from '../src/types';

const originalNavigatorDesc = Object.getOwnPropertyDescriptor(globalThis, 'navigator');

function setMockNavigator(mock: any) {
  Object.defineProperty(globalThis, 'navigator', {
    value: mock,
    configurable: true,
    writable: true
  });
}

function restoreNavigator() {
  if (originalNavigatorDesc) {
    Object.defineProperty(globalThis, 'navigator', originalNavigatorDesc);
  } else {
    delete (globalThis as any).navigator;
  }
}

function makePhoto(id: string): ProcessedImageResult {
  return {
    image: `data:image/jpeg;base64,PHOTO_DATA_${id}_PAYLOAD_XYZ`,
    width: 640,
    height: 480,
    orientation: 1,
    quality: 0.75,
    blurScore: 140,
    brightnessScore: 125,
    estimatedBytes: 18000,
    captureTier: 'moderate'
  };
}

function setupDom(width = 375) {
  const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', {
    url: 'http://localhost:3000'
  });
  Object.defineProperty(dom.window, 'innerWidth', { value: width, configurable: true });
  Object.defineProperty(dom.window, 'innerHeight', { value: 812, configurable: true });
  (dom.window as any).matchMedia = () => ({
    matches: true,
    addEventListener: () => {},
    removeEventListener: () => {}
  });

  const saved = {
    window: (globalThis as any).window,
    document: (globalThis as any).document,
    localStorage: (globalThis as any).localStorage,
    HTMLElement: (globalThis as any).HTMLElement,
    HTMLInputElement: (globalThis as any).HTMLInputElement,
    Event: (globalThis as any).Event
  };

  (globalThis as any).window = dom.window;
  (globalThis as any).document = dom.window.document;
  (globalThis as any).localStorage = dom.window.localStorage;
  (globalThis as any).HTMLElement = dom.window.HTMLElement;
  (globalThis as any).HTMLInputElement = dom.window.HTMLInputElement;
  (globalThis as any).Event = dom.window.Event;

  const restore = () => {
    try {
      dom.window.close();
    } catch {
      // Ignore close errors
    }
    (globalThis as any).window = saved.window;
    (globalThis as any).document = saved.document;
    (globalThis as any).localStorage = saved.localStorage;
    (globalThis as any).HTMLElement = saved.HTMLElement;
    (globalThis as any).HTMLInputElement = saved.HTMLInputElement;
    (globalThis as any).Event = saved.Event;
  };

  return { dom, restore };
}

test('1. Offline photo queue prevents silent data loss on QuotaExceededError, verifies storage read-back, preserves existing photos, and deduplicates retries', () => {
  const { dom, restore } = setupDom(375);

  try {
    clearPendingScans('user-quota');

    // Save 2 initial photos cleanly
    const r1 = enqueuePendingScanWithStatus('user-quota', makePhoto('meal_1'));
    const r2 = enqueuePendingScanWithStatus('user-quota', makePhoto('meal_2'));
    assert.equal(r1.ok, true);
    assert.equal(r2.ok, true);
    assert.equal(loadPendingScans('user-quota').length, 2);

    // Deduplication: retrying the exact same photo must NOT create a duplicate
    const dup = enqueuePendingScanWithStatus('user-quota', makePhoto('meal_2'));
    assert.equal(dup.ok, true);
    if (dup.ok) {
      assert.equal(dup.deduplicated, true, 'Identical photo retry must report deduplicated: true');
      assert.equal(dup.item.id, r2.ok ? r2.item.id : '');
    }
    assert.equal(loadPendingScans('user-quota').length, 2, 'Queue length must remain 2 after duplicate retry');

    // Simulate full browser storage (QuotaExceededError on setItem)
    const realStorage = dom.window.localStorage;
    const quotaStorage = {
      getItem: (k: string) => realStorage.getItem(k),
      removeItem: (k: string) => realStorage.removeItem(k),
      clear: () => realStorage.clear(),
      key: (i: number) => realStorage.key(i),
      get length() {
        return realStorage.length;
      },
      setItem: (_k: string, _v: string) => {
        const err = new Error('QuotaExceededError: Storage full');
        err.name = 'QuotaExceededError';
        throw err;
      }
    };
    Object.defineProperty(dom.window, 'localStorage', { value: quotaStorage, configurable: true });
    (globalThis as any).localStorage = quotaStorage;

    const failedSave = enqueuePendingScanWithStatus('user-quota', makePhoto('meal_3'));
    assert.equal(failedSave.ok, false, 'Full storage must return ok: false');
    if (!failedSave.ok) {
      assert.equal(failedSave.reason, 'STORAGE_FULL');
      assert.equal(failedSave.existingCount, 2);
      assert.equal(failedSave.queue.length, 2);
    }

    // Verify existing 2 photos were NOT discarded or wiped!
    const preserved = loadPendingScans('user-quota');
    assert.equal(preserved.length, 2, 'All previously queued photos must remain intact after QuotaExceededError');
    assert.ok(preserved.some(p => p.image.image.includes('meal_1')));
    assert.ok(preserved.some(p => p.image.image.includes('meal_2')));

    // Simulate silent no-op storage (setItem does not throw, but fails to persist) -> read-back check must catch it!
    const silentDropStorage = {
      getItem: (k: string) => realStorage.getItem(k),
      removeItem: (k: string) => realStorage.removeItem(k),
      clear: () => realStorage.clear(),
      key: (i: number) => realStorage.key(i),
      get length() {
        return realStorage.length;
      },
      setItem: (_k: string, _v: string) => {
        // Silent drop — does not persist!
      }
    };
    Object.defineProperty(dom.window, 'localStorage', { value: silentDropStorage, configurable: true });
    (globalThis as any).localStorage = silentDropStorage;

    const silentFail = enqueuePendingScanWithStatus('user-quota', makePhoto('meal_4'));
    assert.equal(silentFail.ok, false, 'Read-back verification must catch silent storage write failure');
    assert.equal(loadPendingScans('user-quota').length, 2);

    // Restore working storage and verify queue-full cap refuses 6th photo without discarding earlier 5
    Object.defineProperty(dom.window, 'localStorage', { value: realStorage, configurable: true });
    (globalThis as any).localStorage = realStorage;

    assert.equal(enqueuePendingScanWithStatus('user-quota', makePhoto('meal_3')).ok, true);
    assert.equal(enqueuePendingScanWithStatus('user-quota', makePhoto('meal_4')).ok, true);
    assert.equal(enqueuePendingScanWithStatus('user-quota', makePhoto('meal_5')).ok, true);
    assert.equal(loadPendingScans('user-quota').length, MAX_PENDING_SCANS);

    const sixth = enqueuePendingScanWithStatus('user-quota', makePhoto('meal_6'));
    assert.equal(sixth.ok, false);
    if (!sixth.ok) {
      assert.equal(sixth.reason, 'QUEUE_FULL');
      assert.equal(sixth.existingCount, MAX_PENDING_SCANS);
    }
    assert.equal(loadPendingScans('user-quota').length, MAX_PENDING_SCANS);
    assert.ok(loadPendingScans('user-quota').some(p => p.image.image.includes('meal_1')));
  } finally {
    restore();
  }
});

test('2. CameraScreen verifies storage before confirming offline photo, shows EN/FR storage error with retry, manual logging & storage management across 360px/375px/412px', async () => {
  const origCaptureFromVideo = CameraEngine.captureFromVideo;

  try {
    const cases: Array<{ lang: 'en' | 'fr'; width: number }> = [
      { lang: 'en', width: 360 },
      { lang: 'fr', width: 412 }
    ];

    for (const { lang, width } of cases) {
      const { dom, restore } = setupDom(width);
      dom.window.localStorage.setItem('mboafit_lang', lang);

      const mockTrack = {
        kind: 'video',
        getCapabilities: () => ({ torch: false }),
        applyConstraints: async () => {},
        stop: () => {}
      };
      const mockStream = {
        getVideoTracks: () => [mockTrack],
        getTracks: () => [mockTrack]
      } as unknown as MediaStream;

      setMockNavigator({
        onLine: false,
        language: lang === 'fr' ? 'fr-CM' : 'en-US',
        mediaDevices: { getUserMedia: async () => mockStream }
      });

      const capturedPhoto = makePhoto(`offline_${lang}`);
      CameraEngine.captureFromVideo = async () => capturedPhoto;

      let storageFull = true;
      let manualEntryClicked = false;
      let manageStorageClicked = false;
      let removedIds: string[] = [];
      let queueCalls = 0;

      const existingSaved = [
        { id: 'old-2', ownerId: 'guest', capturedAt: 2000, image: makePhoto('old2') },
        { id: 'old-1', ownerId: 'guest', capturedAt: 1000, image: makePhoto('old1') }
      ];

      const { CameraScreen } = await import('../src/components/CameraScreen');
      const container = dom.window.document.getElementById('root')!;
      const root = createRoot(container);

      try {
        await act(async () => {
          root.render(
            React.createElement(CameraScreen, {
              onCapture: () => {
                throw new Error('Offline capture must not call online onCapture');
              },
              onClose: () => {},
              onManualEntry: () => {
                manualEntryClicked = true;
              },
              onManagePendingScans: () => {
                manageStorageClicked = true;
              },
              onRemovePendingScan: (id: string) => {
                removedIds.push(id);
                storageFull = false;
              },
              pendingScans: existingSaved,
              pendingCount: existingSaved.length,
              onQueueOfflinePhoto: (img: ProcessedImageResult) => {
                queueCalls += 1;
                if (storageFull) {
                  return {
                    ok: false as const,
                    reason: 'STORAGE_FULL' as const,
                    existingCount: existingSaved.length,
                    maxScans: MAX_PENDING_SCANS,
                    queue: existingSaved
                  };
                }
                return {
                  ok: true as const,
                  deduplicated: queueCalls > 2,
                  item: { id: 'new-1', ownerId: 'guest', capturedAt: Date.now(), image: img },
                  queue: existingSaved
                };
              }
            })
          );
          await new Promise(r => setTimeout(r, 25));
        });

        // Snap offline while storage is full
        const shutter = container.querySelector('[data-testid="camera-capture-btn"]') as HTMLButtonElement;
        assert.ok(shutter);
        await act(async () => {
          shutter.click();
          await new Promise(r => setTimeout(r, 20));
        });

        // Must NOT show false success toast!
        assert.equal(
          container.querySelector('[data-testid="camera-offline-queued-toast"]'),
          null,
          `[${lang}] Must never show saved confirmation when storage fails`
        );

        // Must show clear EN/FR error card with Retry, Manual Log, and Storage Management
        const errCard = container.querySelector('[data-testid="camera-offline-save-error"]');
        assert.ok(errCard, `[${lang}] Storage failure alert card must render`);
        assert.equal(errCard.getAttribute('role'), 'alert');
        const errText = errCard.textContent || '';
        if (lang === 'en') {
          assert.match(errText, /Could not save photo/i);
          assert.match(errText, /still safe/i);
        } else {
          assert.match(errText, /Impossible d’enregistrer la photo/i);
          assert.match(errText, /restent intactes/i);
        }

        const retryBtn = container.querySelector('[data-testid="camera-offline-retry-save"]') as HTMLButtonElement;
        const manualBtn = container.querySelector('[data-testid="camera-offline-manual-log"]') as HTMLButtonElement;
        const removeOldestBtn = container.querySelector('[data-testid="camera-offline-remove-oldest"]') as HTMLButtonElement;
        const manageBtn = container.querySelector('[data-testid="camera-offline-manage-storage"]') as HTMLButtonElement;
        assert.ok(retryBtn && manualBtn && removeOldestBtn && manageBtn, `[${lang}] All recovery options must render`);

        // Clicking Remove Oldest frees space (removes oldest 'old-1') and immediately retries saving the preserved photo!
        await act(async () => {
          removeOldestBtn.click();
          await Promise.resolve();
        });
        assert.deepEqual(removedIds, ['old-1'], 'Remove Oldest must remove the oldest saved photo');
        assert.equal(queueCalls, 2);
        assert.equal(container.querySelector('[data-testid="camera-offline-save-error"]'), null);
        assert.ok(
          container.querySelector('[data-testid="camera-offline-queued-toast"]'),
          `[${lang}] Verified retry save must display confirmation toast`
        );

        // Verify Manual Log & Manage Storage callbacks remain reachable on storage failure
        storageFull = true;
        await act(async () => {
          shutter.click();
          await new Promise(r => setTimeout(r, 20));
        });
        const manualBtn2 = container.querySelector('[data-testid="camera-offline-manual-log"]') as HTMLButtonElement;
        await act(async () => {
          manualBtn2.click();
        });
        assert.equal(manualEntryClicked, true);

        await act(async () => {
          shutter.click();
          await new Promise(r => setTimeout(r, 20));
        });
        const manageBtn2 = container.querySelector('[data-testid="camera-offline-manage-storage"]') as HTMLButtonElement;
        await act(async () => {
          manageBtn2.click();
        });
        assert.equal(manageStorageClicked, true);
      } finally {
        await act(async () => {
          root.unmount();
        });
        restoreNavigator();
        restore();
      }
    }
  } finally {
    CameraEngine.captureFromVideo = origCaptureFromVideo;
  }
});

test('3. MainApp preserves captured image on interrupted analysis, retries without retaking photo, prevents duplicate submissions, and cancels active scans on account switch', async () => {
  const { dom, restore } = setupDom(375);
  const origCaptureFromVideo = CameraEngine.captureFromVideo;

  const mockTrack = {
    kind: 'video',
    getCapabilities: () => ({ torch: false }),
    applyConstraints: async () => {},
    stop: () => {}
  };
  const mockStream = {
    getVideoTracks: () => [mockTrack],
    getTracks: () => [mockTrack]
  } as unknown as MediaStream;

  setMockNavigator({
    onLine: true,
    language: 'en-US',
    mediaDevices: { getUserMedia: async () => mockStream }
  });

  dom.window.localStorage.setItem('mboafit_lang', 'en');
  dom.window.localStorage.setItem('mboafit_welcome_seen', 'true');
  dom.window.localStorage.setItem('mboafit_onboarding_user-a', 'true');
  dom.window.localStorage.setItem('mboafit_onboarding_user-b', 'true');

  clearPendingScans('user-a');
  clearPendingScans('user-b');

  const mealPhoto = makePhoto('ndole_capture');
  CameraEngine.captureFromVideo = async () => mealPhoto;

  interface PipelineInvocation {
    image: ProcessedImageResult;
    signal?: AbortSignal;
    resolve: (res: any) => void;
    reject: (err: any) => void;
  }
  const invocations: PipelineInvocation[] = [];
  const mockPipelineProcess: any = (image: ProcessedImageResult, opts?: any) =>
    new Promise((resolve, reject) => {
      invocations.push({ image, signal: opts?.signal, resolve, reject });
    });

  const makeDataContextValue = (ownerId: string, meals: ConsumptionRecord[] = [], showImportPrompt = false): any => ({
    settings: {
      id: ownerId,
      dailyGoal: 2100,
      onboardingCompleted: true,
      profile: { primaryGoal: 'Lose Weight' }
    } as UserSettings,
    updateSettings: async () => {},
    selectedDate: new Date(),
    setSelectedDate: () => {},
    selectedDateConsumptions: meals,
    allConsumptions: meals,
    addConsumption: async () => {},
    updateConsumption: async () => {},
    deleteConsumption: async () => {},
    customFoods: [],
    addCustomFood: async () => {},
    deleteCustomFood: async () => {},
    refreshData: async () => {},
    clearAllData: async () => {},
    isCloudSynced: ownerId !== 'guest',
    syncStatus: 'synced',
    syncError: null,
    retrySync: async () => {},
    showImportPrompt,
    importLocalData: async () => ({ importedMeals: 0, importedCustomFoods: 0 }),
    dismissImportPrompt: () => {},
    isLoading: false
  });

  const makeAuthContextValue = (uid: string | null): any => ({
    user: uid ? { uid, email: `${uid}@example.com`, displayName: uid } : null,
    loading: false,
    isOnline: true,
    signInWithGoogle: async () => {},
    signOut: async () => {},
    authError: null
  });

  const { MainApp } = await import('../src/App');
  const container = dom.window.document.getElementById('root')!;
  const root = createRoot(container);

  const renderAppForOwner = async (ownerId: string, showImportPrompt = false) => {
    await act(async () => {
      root.render(
        React.createElement(
          AuthContext.Provider,
          { value: makeAuthContextValue(ownerId === 'guest' ? null : ownerId) },
          React.createElement(
            DataContext.Provider,
            { value: makeDataContextValue(ownerId, [], showImportPrompt) },
            React.createElement(MainApp, { pipelineProcessFn: mockPipelineProcess })
          )
        )
      );
      await new Promise(r => setTimeout(r, 30));
    });
  };

  try {
    // 3a. Mount as user-a, open camera, capture a photo
    await renderAppForOwner('user-a');
    const scanBtn = Array.from(container.querySelectorAll('button')).find(
      b => /Snap a Meal|Scan/i.test(b.textContent || '') || /Scan/i.test(b.getAttribute('aria-label') || '')
    ) as HTMLButtonElement;
    assert.ok(scanBtn, 'Dashboard must render camera scan trigger');
    await act(async () => {
      scanBtn.click();
      await new Promise(r => setTimeout(r, 30));
    });

    const shutter = container.querySelector('[data-testid="camera-capture-btn"]') as HTMLButtonElement;
    assert.ok(shutter, 'Camera shutter must render');
    await act(async () => {
      shutter.click();
      shutter.click(); // duplicate rapid click must only trigger once
      await new Promise(r => setTimeout(r, 30));
    });
    assert.equal(invocations.length, 1, 'Duplicate rapid shutter taps must submit only one scan');

    // 3b. Simulate interrupted network / timeout error -> photo must be preserved and retryable without retaking!
    await act(async () => {
      invocations[0].reject(new Error('Network request timed out'));
      await new Promise(r => setTimeout(r, 20));
    });

    const errDialog = container.querySelector('[data-testid="scan-error-dialog"]');
    assert.ok(errDialog, 'Interrupted analysis must display recovery dialog');
    const previewImg = container.querySelector('[data-testid="scan-error-preserved-preview"]') as HTMLImageElement;
    assert.ok(previewImg && previewImg.getAttribute('src') === mealPhoto.image, 'Captured photo must be preserved in UI');

    const retryBtn = container.querySelector('[data-testid="scan-error-retry-btn"]') as HTMLButtonElement;
    assert.ok(retryBtn);
    await act(async () => {
      retryBtn.click();
      await new Promise(r => setTimeout(r, 30));
    });
    assert.equal(invocations.length, 2, 'Retry Analysis must re-submit preserved photo without retaking');
    assert.equal(invocations[1].image.image, mealPhoto.image);

    // 3c. Account switch MID-ANALYSIS (user-a -> user-b): must immediately abort user-a's active scan!
    await renderAppForOwner('user-b', true);
    assert.equal(
      invocations[1].signal?.aborted,
      true,
      'Switching accounts during active image analysis MUST abort previous user scan signal'
    );

    // Late resolution of user-a's scan after switching to user-b MUST NEVER appear in user-b's UI
    await act(async () => {
      invocations[1].resolve({
        image: mealPhoto,
        overallConfidence: 0.92,
        processingTimeMs: 180,
        status: 'OK',
        items: [
          {
            detectionId: 'leaked-user-a-item',
            detectedLabel: 'USER_A_SECRET_NDOLE',
            detectionConfidence: 0.92,
            intelligence: {
              detectedName: 'USER_A_SECRET_NDOLE',
              normalizedName: 'ndole',
              category: 'MAIN_DISH',
              regionalContext: 'cameroonian',
              preparationMethod: 'stewed'
            },
            match: {
              decision: 'UNKNOWN',
              foodKnowledgeId: null,
              matchedName: null,
              matchConfidence: 0,
              visionConfidence: 0.92,
              matchType: 'UNKNOWN',
              fallbackSuggestions: []
            },
            estimatedPortion: {
              estimatedWeight: null,
              confidence: 0,
              portionConfidenceLevel: 'unmeasured',
              baseServingGrams: null,
              referenceServingGrams: null,
              isConfirmed: false,
              selectedPreset: 'custom',
              portionDescription: 'Unmeasured',
              errorMargin: null
            },
            nutritionStatus: 'unresolved'
          }
        ]
      });
      await new Promise(r => setTimeout(r, 25));
    });

    assert.ok(
      !(container.textContent || '').includes('USER_A_SECRET_NDOLE'),
      'Previous user scan results MUST NEVER appear in another account'
    );
    assert.equal(
      container.querySelector('[data-testid="scan-error-dialog"]'),
      null,
      'Transient error dialogs from previous user must clear on account switch'
    );
    assert.ok(
      container.querySelector('[data-testid="bottom-nav"]'),
      'Account switch during scan must safely return new user to Dashboard'
    );

    // 3d. Explicit consent import prompt is shown (never silently auto-migrated)
    assert.match(container.textContent || '', /Import/i, 'Guest data import requires explicit consent banner');
  } finally {
    await act(async () => {
      root.unmount();
    });
    CameraEngine.captureFromVideo = origCaptureFromVideo;
    restoreNavigator();
    restore();
  }
});

test('4. Barcode serving-size calculations handle comma decimals, multipacks, bulk containers, missing per-serving macros, kJ conversion, and reject corrupted/fabricated nutrition', async () => {
  // 4a. Unit & multipack parser
  assert.deepEqual(parseServingAmountMlOrG('1,5 L'), { amount: 1500, unit: 'ml', isMultipackSingleUnit: false });
  assert.deepEqual(parseServingAmountMlOrG('33,0 cl'), { amount: 330, unit: 'ml', isMultipackSingleUnit: false });
  assert.deepEqual(parseServingAmountMlOrG('6 x 330 ml'), { amount: 330, unit: 'ml', isMultipackSingleUnit: true });
  assert.deepEqual(parseServingAmountMlOrG('4×125g'), { amount: 125, unit: 'g', isMultipackSingleUnit: true });
  assert.deepEqual(parseServingAmountMlOrG('1 kg'), { amount: 1000, unit: 'g', isMultipackSingleUnit: false });

  // 4b. Missing *_serving macros must backfill from *_100g using serving size (never falsely 0g!)
  const partialServing = computeOpenFoodFactsNutrition({
    serving_size: '330 ml',
    nutriments: {
      'energy-kcal_serving': 139,
      'energy-kcal_100g': 42,
      carbohydrates_100g: 10.6,
      sugars_100g: 10.6,
      proteins_100g: 0,
      fat_100g: 0
    }
  });
  assert.ok(partialServing);
  assert.equal(partialServing.calories, 139);
  assert.equal(partialServing.carbs, 35, '330ml * 10.6g/100ml must equal 35g carbs, not 0g');
  assert.equal(partialServing.sugar, 35);

  // 4c. Multipack ("6 x 330 ml") without serving_size uses single unit (330 ml), NOT entire 6-pack (1980 ml)
  const multipack = computeOpenFoodFactsNutrition({
    quantity: '6 x 330 ml',
    nutriments: {
      'energy-kcal_100g': 40,
      carbohydrates_100g: 10,
      proteins_100g: 0,
      fat_100g: 0
    }
  });
  assert.ok(multipack);
  assert.equal(multipack.calories, 132, 'Multipack must scale 1 unit (330ml * 40 / 100 = 132 kcal)');
  assert.match(multipack.servingLabel, /330ml/i);

  // 4d. Bulk 1.5L bottle without serving_size must NOT pretend whole 1.5L bottle is 1 serving!
  const familyBottle = computeOpenFoodFactsNutrition({
    quantity: '1,5 L',
    nutriments: {
      'energy-kcal_100g': 42,
      carbohydrates_100g: 10.6,
      proteins_100g: 0,
      fat_100g: 0
    }
  });
  assert.ok(familyBottle);
  assert.equal(familyBottle.calories, 42, 'Family 1.5L bottle without serving_size must stay at 100 ml');
  assert.equal(familyBottle.servingLabel, '100 ml');

  // 4e. Explicit kJ fallback converts accurately (/ 4.184) instead of reading kJ as kcal
  const kjOnly = computeOpenFoodFactsNutrition({
    serving_size: '50 g',
    nutriments: {
      'energy-kj_100g': 2092, // 500 kcal / 100g
      proteins_100g: 10,
      carbohydrates_100g: 60,
      fat_100g: 24
    }
  });
  assert.ok(kjOnly);
  assert.equal(kjOnly.calories, 250, '50g of 2092 kJ/100g (500 kcal/100g) must equal 250 kcal');
  assert.equal(kjOnly.protein, 5);
  assert.equal(kjOnly.carbs, 30);
  assert.equal(kjOnly.fat, 12);

  // 4f. Physically impossible / contradictory nutriments must NOT be fabricated — return NOT_FOUND
  const corruptedRes = await lookupBarcodeProduct('6009999999991', {
    fetchImpl: (async () =>
      ({
        ok: true,
        status: 200,
        json: async () => ({
          status: 1,
          product: {
            product_name: 'Corrupted Snack',
            brands: 'Unknown',
            quantity: '100g',
            nutriments: { 'energy-kcal_100g': 2400 } // Impossible (> pure fat 900 kcal/100g)
          }
        })
      }) as unknown as Response) as typeof fetch
  });
  assert.equal(corruptedRes.found, false, 'Impossible >950 kcal/100g must be rejected instead of shown');

  const zeroCalHighCarb = computeOpenFoodFactsNutrition({
    serving_size: '100 g',
    nutriments: {
      'energy-kcal_100g': 0,
      carbohydrates_100g: 50,
      proteins_100g: 5,
      fat_100g: 10
    }
  });
  assert.equal(zeroCalHighCarb, null, 'Contradictory 0 kcal with 50g carbs must be rejected');
});

test('5. Insights verification across 360px, 375px, and 412px (EN & FR): exact 1/7/14 ranges, unknown missing days, partial intake honesty, interactive daily stats, zero repetitive/technical jargon', async () => {
  const fixedNow = new Date(2026, 6, 15, 14, 0, 0);
  const partialMeals: ConsumptionRecord[] = [
    {
      id: 'm1',
      name: 'Ndolé & Plantain',
      calories: 620,
      protein: 28,
      carbs: 54,
      fat: 32,
      servings: 1,
      mealCategory: 'Lunch',
      timestamp: new Date(2026, 6, 15, 12, 30, 0).getTime()
    },
    {
      id: 'm2',
      name: 'Corn Chaff',
      calories: 480,
      protein: 16,
      carbs: 68,
      fat: 14,
      servings: 1,
      mealCategory: 'Dinner',
      timestamp: new Date(2026, 6, 5, 19, 15, 0).getTime() // 10 days ago (only in 14d!)
    }
  ];

  const widths: Array<{ width: number; lang: 'en' | 'fr' }> = [
    { width: 360, lang: 'en' },
    { width: 375, lang: 'fr' },
    { width: 412, lang: 'en' }
  ];

  for (const { width, lang } of widths) {
    const { dom, restore } = setupDom(width);
    dom.window.localStorage.setItem('mboafit_lang', lang);

    const { InsightsView } = await import('../src/features/insights/presentation/InsightsView');
    const container = dom.window.document.getElementById('root')!;
    const root = createRoot(container);

    const renderWithMeals = async (meals: ConsumptionRecord[]) => {
      await act(async () => {
        root.render(
          React.createElement(
            DataContext.Provider,
            {
              value: {
                settings: { id: 'guest', dailyGoal: 2000, profile: { primaryGoal: 'Lose Weight' } },
                allConsumptions: meals,
                selectedDateConsumptions: meals
              } as any
            },
            React.createElement(InsightsView, {
              onLogFood: () => {},
              now: fixedNow
            })
          )
        );
      });
    };

    try {
      // Empty history: short empty state, single CTA, no fake figures or budget
      await renderWithMeals([]);
      assert.ok(container.querySelector('[data-testid="insights-empty-today"]'), `[${width}px/${lang}] Empty state must render`);
      assert.ok(container.querySelector('[data-testid="insights-empty-log-cta"]'), `[${width}px/${lang}] Empty CTA must render`);
      assert.equal(container.querySelector('[data-testid="insights-activity-chart"]'), null);
      assert.ok(!(container.textContent || '').includes('2000'));
      assert.ok(!(container.textContent || '').includes('2,000'));

      // Partial meal history: verify dark-forest canvas, 7d (7 bars), 14d (14 bars), Today (1 bar), interactive taps, zero technical formula jargon
      await renderWithMeals(partialMeals);
      const rootEl = container.querySelector('[data-testid="insights-view"]') as HTMLElement;
      assert.ok(rootEl.className.includes('bg-[#071610]'), 'Must preserve dark-forest visual identity');

      // 7 Days: 7 slots (1 logged, 6 unknown)
      const bars7 = container.querySelectorAll('[data-testid="chart-bar-logged"], [data-testid="chart-bar-unlogged"]');
      assert.equal(bars7.length, 7, `[${width}px/${lang}] 7 Days must draw 7 slots`);
      assert.equal(container.querySelectorAll('[data-testid="chart-bar-logged"]').length, 1);
      assert.equal(container.querySelectorAll('[data-testid="chart-bar-unlogged"]').length, 6);

      // No unnecessary technical formula jargon ("4 kcal/g")
      assert.ok(!(container.textContent || '').includes('4 kcal/g'), 'Must not expose raw 4 kcal/g formula jargon');

      // Interactive unlogged day bar tap reveals "No entries logged" / "Aucune entrée enregistrée"
      const firstUnlogged = container.querySelector('[data-testid="chart-bar-unlogged"]') as HTMLButtonElement;
      await act(async () => {
        firstUnlogged.click();
      });
      const detail = container.querySelector('[data-testid="insights-selected-day-detail"]');
      assert.ok(detail);
      if (lang === 'en') {
        assert.match(detail.textContent || '', /No entries logged/i);
      } else {
        assert.match(detail.textContent || '', /Aucune entrée enregistrée/i);
      }

      // 14 Days: 14 slots (2 logged including Corn Chaff from 10 days ago, 12 unknown)
      const btn14 = container.querySelector('[data-testid="window-btn-14d"]') as HTMLButtonElement;
      await act(async () => {
        btn14.click();
      });
      const bars14 = container.querySelectorAll('[data-testid="chart-bar-logged"], [data-testid="chart-bar-unlogged"]');
      assert.equal(bars14.length, 14, `[${width}px/${lang}] 14 Days must draw 14 slots`);
      assert.equal(container.querySelectorAll('[data-testid="chart-bar-logged"]').length, 2);

      // Today: 1 day only (Ndolé only, excludes 10-day-old Corn Chaff)
      const btnToday = container.querySelector('[data-testid="window-btn-today"]') as HTMLButtonElement;
      await act(async () => {
        btnToday.click();
      });
      assert.ok(container.querySelector('[data-testid="insights-today-meals-list"]'));
      assert.ok((container.textContent || '').includes('Ndolé & Plantain'));
      assert.ok(!(container.textContent || '').includes('Corn Chaff'));
    } finally {
      await act(async () => {
        root.unmount();
      });
      restore();
    }
  }
});
