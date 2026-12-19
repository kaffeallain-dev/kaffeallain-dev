/**
 * Network Resilience, Pending Scan Queue, Hardware Camera & Phone Sensor Test Suite
 *
 * Verifies:
 * 1. Adaptive network profiles across offline, slow-2g, 2g, 3g, 4g, and Data Saver modes
 * 2. FoodDetectionEngine automatic retry recovery on transient network/503 failures & timeout abort
 * 3. Owner-scoped offline pending scan queue (enqueue, cap at 5, remove, strict guest/user isolation)
 * 4. Hardware CameraEngine track capabilities (torch, zoom) and constraints application
 * 5. Phone sensor tilt classification and motion-assisted Auto-Capture readiness logic
 * 6. Rendered CameraScreen (torch toggle, zoom controls, motion auto-capture toggle, offline status + queuing, BarcodeDetector mode, EN/FR copy)
 * 7. Rendered DashboardView pending-scans recovery card (online vs offline states, analyze & remove actions)
 */

import 'fake-indexeddb/auto';
import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { JSDOM } from 'jsdom';
import { createRoot } from 'react-dom/client';
import { act } from 'react';

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

import {
  getAdaptiveCaptureProfile,
  getCurrentNetworkProfile
} from '../src/lib/networkProfile';
import {
  loadPendingScans,
  enqueuePendingScan,
  removePendingScan,
  clearPendingScans,
  MAX_PENDING_SCANS
} from '../src/features/vision/data/pendingScanQueue';
import { FoodDetectionEngine } from '../src/features/vision/domain/detection/FoodDetectionEngine';
import { FoodDetectionServiceError } from '../src/features/vision/domain/detection/DetectedFood';
import {
  CameraEngine,
  ProcessedImageResult
} from '../src/features/vision/presentation/acquisition/CameraEngine';
import {
  classifyMealTilt,
  isMotionAutoCaptureReady
} from '../src/features/vision/presentation/acquisition/usePhoneSensors';

const originalNavigatorDesc = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
const originalFetch = globalThis.fetch;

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

function createSampleImage(id = '1'): ProcessedImageResult {
  return {
    image: `data:image/jpeg;base64,SAMPLE_${id}`,
    width: 640,
    height: 480,
    orientation: 1,
    quality: 0.64,
    blurScore: 120,
    brightnessScore: 130,
    estimatedBytes: 12000,
    captureTier: 'moderate'
  };
}

test('1. Adaptive network profiles map offline, slow-2g/2g, saveData, 3g, and 4g accurately', () => {
  try {
    setMockNavigator({ onLine: false });
    const offline = getCurrentNetworkProfile();
    const offlineCap = getAdaptiveCaptureProfile(offline);
    assert.equal(offline.isOnline, false);
    assert.equal(offline.tier, 'offline');
    assert.equal(offlineCap.targetWidth, 512);
    assert.equal(offlineCap.isCompactMode, true);

    setMockNavigator({
      onLine: true,
      connection: { effectiveType: '2g', downlink: 0.35, rtt: 950, saveData: false }
    });
    const weak2g = getCurrentNetworkProfile();
    const weak2gCap = getAdaptiveCaptureProfile(weak2g);
    assert.equal(weak2g.tier, 'weak');
    assert.equal(weak2gCap.targetWidth, 512);
    assert.equal(weak2gCap.maxRetries, 2);
    assert.equal(weak2gCap.isCompactMode, true);

    setMockNavigator({
      onLine: true,
      connection: { effectiveType: '4g', downlink: 12, rtt: 50, saveData: true }
    });
    const saveData = getCurrentNetworkProfile();
    const saveDataCap = getAdaptiveCaptureProfile(saveData);
    assert.equal(saveData.tier, 'weak', 'Data Saver should force compact weak profile');
    assert.equal(saveDataCap.targetWidth, 512);

    setMockNavigator({
      onLine: true,
      connection: { effectiveType: '3g', downlink: 1.5, rtt: 300, saveData: false }
    });
    const mod3g = getCurrentNetworkProfile();
    const mod3gCap = getAdaptiveCaptureProfile(mod3g);
    assert.equal(mod3g.tier, 'moderate');
    assert.equal(mod3gCap.targetWidth, 640);
    assert.equal(mod3gCap.isCompactMode, true);

    setMockNavigator({
      onLine: true,
      connection: { effectiveType: '4g', downlink: 10, rtt: 60, saveData: false }
    });
    const good4g = getCurrentNetworkProfile();
    const good4gCap = getAdaptiveCaptureProfile(good4g);
    assert.equal(good4g.tier, 'good');
    assert.equal(good4gCap.targetWidth, 800);
    assert.equal(good4gCap.isCompactMode, false);

    assert.equal(weak2gCap.compressQuality < good4gCap.compressQuality, true);
  } finally {
    restoreNavigator();
  }
});

test('2. FoodDetectionEngine recovers automatically on transient 503/network failures and honors timeoutMs', async () => {
  try {
    let attempts = 0;
    const retryCallbacks: Array<[number, number]> = [];

    globalThis.fetch = (async () => {
      attempts += 1;
      if (attempts === 1) {
        return {
          ok: false,
          status: 503,
          text: async () => JSON.stringify({ error: 'Service transiently unavailable' })
        } as unknown as Response;
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({
          foods: [{ detectedName: 'Ndole', confidence: 0.91 }]
        })
      } as unknown as Response;
    }) as typeof fetch;

    const result = await FoodDetectionEngine.detect({
      imageUri: 'data:image/jpeg;base64,ABC',
      imageWidth: 640,
      imageHeight: 480,
      base64Data: 'data:image/jpeg;base64,ABC',
      maxRetries: 2,
      retryDelayMs: 5,
      onRetry: (attempt, maxAttempts) => retryCallbacks.push([attempt, maxAttempts])
    });

    assert.equal(attempts, 2, 'Should retry once after HTTP 503 and succeed');
    assert.equal(result.detections.length, 1);
    assert.equal(result.detections[0].foodName, 'Ndole');
    assert.equal(result.detections[0].estimatedWeight, null, 'Never fabricate portion weight from photo');
    assert.deepEqual(retryCallbacks, [[2, 3]]);

    // Now test timeout abort when network hangs indefinitely
    globalThis.fetch = ((_url: any, init?: RequestInit) => {
      return new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          const err = new Error('The operation was aborted.');
          err.name = 'AbortError';
          reject(err);
        });
      });
    }) as typeof fetch;

    await assert.rejects(
      async () =>
        FoodDetectionEngine.detect({
          imageUri: 'data:image/jpeg;base64,ABC',
          imageWidth: 640,
          imageHeight: 480,
          base64Data: 'data:image/jpeg;base64,ABC',
          timeoutMs: 20,
          maxRetries: 0,
          retryDelayMs: 5
        }),
      (err: unknown) => {
        assert.ok(err instanceof FoodDetectionServiceError);
        assert.equal(err.code, 'NETWORK_ERROR');
        return true;
      }
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('3. Pending scan queue is strictly owner-scoped and caps at MAX_PENDING_SCANS', () => {
  const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'http://localhost:3000' });
  const prevWindow = (globalThis as any).window;
  const prevStorage = (globalThis as any).localStorage;
  (globalThis as any).window = dom.window;
  (globalThis as any).localStorage = dom.window.localStorage;

  try {
    clearPendingScans('guest');
    clearPendingScans('user-a');
    clearPendingScans('user-b');

    enqueuePendingScan('guest', createSampleImage('g1'));
    enqueuePendingScan('user-a', createSampleImage('a1'));
    enqueuePendingScan('user-a', createSampleImage('a2'));

    assert.equal(loadPendingScans('guest').length, 1);
    assert.equal(loadPendingScans('user-a').length, 2);
    assert.equal(loadPendingScans('user-b').length, 0, 'User B must never see Guest or User A photos');

    // Enforce cap at MAX_PENDING_SCANS (5) WITHOUT silently discarding previously queued photos
    for (let i = 3; i <= 5; i++) {
      assert.ok(enqueuePendingScan('user-a', createSampleImage(`a${i}`)), `Slot ${i} should save cleanly`);
    }
    assert.equal(
      enqueuePendingScan('user-a', createSampleImage('a6')),
      null,
      '6th photo must not silently discard previously queued photos'
    );
    assert.equal(
      enqueuePendingScan('user-a', createSampleImage('a7')),
      null,
      '7th photo must not silently discard previously queued photos'
    );
    const capped = loadPendingScans('user-a');
    assert.equal(capped.length, MAX_PENDING_SCANS);
    assert.ok(capped.some(item => item.image.image.includes('SAMPLE_a1')), 'Oldest photo a1 must remain preserved');
    assert.ok(capped.some(item => item.image.image.includes('SAMPLE_a5')), '5th photo a5 must be present');

    const removed = removePendingScan('user-a', capped[0].id);
    assert.equal(removed.length, MAX_PENDING_SCANS - 1);
    assert.ok(
      enqueuePendingScan('user-a', createSampleImage('a6')),
      'After freeing 1 slot, new photo a6 must save cleanly'
    );
    assert.equal(loadPendingScans('user-a').length, MAX_PENDING_SCANS);
  } finally {
    (globalThis as any).window = prevWindow;
    (globalThis as any).localStorage = prevStorage;
  }
});

test('4. Hardware CameraEngine track capabilities, torch/zoom constraints, and sensor tilt/auto-capture helpers', async () => {
  const appliedConstraints: any[] = [];
  const mockTrack = {
    kind: 'video',
    getCapabilities: () => ({
      torch: true,
      zoom: { min: 1, max: 3, step: 0.1 },
      focusMode: ['continuous', 'manual']
    }),
    applyConstraints: async (constraints: any) => {
      appliedConstraints.push(constraints);
    },
    stop: () => {}
  };
  const mockStream = {
    getVideoTracks: () => [mockTrack],
    getTracks: () => [mockTrack]
  } as unknown as MediaStream;

  const caps = CameraEngine.getTrackCapabilities(mockStream);
  assert.equal(caps.torch, true);
  assert.deepEqual(caps.zoom, { min: 1, max: 3, step: 0.1 });
  assert.equal(caps.focusMode, true);

  const torchOk = await CameraEngine.setTorch(mockStream, true);
  assert.equal(torchOk, true);
  assert.deepEqual(appliedConstraints[0], { advanced: [{ torch: true }] });

  const zoomOk = await CameraEngine.setZoom(mockStream, 5); // clamps to max 3
  assert.equal(zoomOk, true);
  assert.deepEqual(appliedConstraints[1], { advanced: [{ zoom: 3 }] });

  // Tilt classification
  assert.equal(classifyMealTilt(15, 5), 'overhead_good');
  assert.equal(classifyMealTilt(50, 10), 'angled_good');
  assert.equal(classifyMealTilt(82, 5), 'too_steep');
  assert.equal(classifyMealTilt(null, null), 'unknown');

  // Motion Auto-Capture readiness
  assert.equal(
    isMotionAutoCaptureReady({
      sensorsActive: true,
      isSteady: true,
      tiltGuidance: 'overhead_good',
      liveMetricsReady: true
    }),
    true
  );
  assert.equal(
    isMotionAutoCaptureReady({
      sensorsActive: true,
      isSteady: false,
      tiltGuidance: 'overhead_good',
      liveMetricsReady: true
    }),
    false,
    'Auto-capture must block when phone is shaking'
  );
  assert.equal(
    isMotionAutoCaptureReady({
      sensorsActive: true,
      isSteady: true,
      tiltGuidance: 'too_steep',
      liveMetricsReady: true
    }),
    false,
    'Auto-capture must block when tilt angle is too steep'
  );
  assert.equal(
    isMotionAutoCaptureReady({
      sensorsActive: false,
      isSteady: true,
      tiltGuidance: 'unknown',
      liveMetricsReady: false
    }),
    false,
    'Auto-capture must block when live lighting/sharpness is not ready'
  );
});

test('5. Rendered CameraScreen wires hardware torch, zoom, motion Auto-snap toggle, offline banner, and BarcodeDetector mode (EN & FR)', async () => {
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
  (dom.window as any).matchMedia = () => ({
    matches: true,
    addEventListener: () => {},
    removeEventListener: () => {}
  });
  (dom.window as any).BarcodeDetector = class MockBarcodeDetector {
    async detect() {
      return [];
    }
  };

  const appliedConstraints: any[] = [];
  const mockTrack = {
    kind: 'video',
    getCapabilities: () => ({
      torch: true,
      zoom: { min: 1, max: 3, step: 0.5 },
      focusMode: ['continuous']
    }),
    applyConstraints: async (c: any) => {
      appliedConstraints.push(c);
    },
    stop: () => {}
  };
  const mockStream = {
    getVideoTracks: () => [mockTrack],
    getTracks: () => [mockTrack]
  } as unknown as MediaStream;

  setMockNavigator({
    onLine: false,
    language: 'en-US',
    vibrate: () => true,
    mediaDevices: {
      getUserMedia: async () => mockStream
    }
  });

  dom.window.localStorage.setItem('mboafit_lang', 'en');

  const { CameraScreen } = await import('../src/components/CameraScreen');
  const container = dom.window.document.getElementById('root')!;
  const root = createRoot(container);

  try {
    await act(async () => {
      root.render(
        React.createElement(CameraScreen, {
          onCapture: () => {},
          onClose: () => {},
          onQueueOfflinePhoto: () => {},
          pendingCount: 2
        })
      );
      await new Promise(r => setTimeout(r, 30));
    });

    // Offline indicator visible
    const netStatus = container.querySelector('[data-testid="camera-network-status"]');
    assert.ok(netStatus, 'Offline status indicator must render');
    assert.match(netStatus.textContent || '', /Offline/i);

    // Hardware torch button enabled & toggles torch constraint
    const torchBtn = container.querySelector('[data-testid="camera-torch-btn"]') as HTMLButtonElement;
    assert.ok(torchBtn && !torchBtn.disabled, 'Torch button must be enabled when hardware supports torch');
    await act(async () => {
      torchBtn.click();
      await new Promise(r => setTimeout(r, 15));
    });
    assert.equal(torchBtn.getAttribute('aria-pressed'), 'true');
    assert.ok(
      appliedConstraints.some(c => c?.advanced?.[0]?.torch === true),
      'Clicking torch button must apply real hardware torch constraint'
    );

    // Zoom controls rendered & clickable
    const zoom2Btn = container.querySelector('[data-testid="camera-zoom-2"]') as HTMLButtonElement;
    assert.ok(zoom2Btn, '2x hardware zoom preset must render');
    await act(async () => {
      zoom2Btn.click();
      await new Promise(r => setTimeout(r, 15));
    });
    assert.ok(
      appliedConstraints.some(c => c?.advanced?.[0]?.zoom === 2),
      'Clicking 2x zoom must apply real hardware zoom constraint'
    );

    // Open collapsed Pro Tools drawer, then verify Motion Auto-snap toggle
    const toolsToggle = container.querySelector('[data-testid="camera-tools-toggle"]') as HTMLButtonElement;
    assert.ok(toolsToggle, 'Pro tools toggle button must render');
    assert.equal(container.querySelector('[data-testid="camera-tools-panel"]'), null, 'Pro tools panel must be collapsed by default');
    await act(async () => {
      toolsToggle.click();
    });
    const autoBtn = container.querySelector('[data-testid="camera-auto-capture-btn"]') as HTMLButtonElement;
    assert.ok(autoBtn, 'Motion Auto-snap toggle button must render');
    assert.equal(autoBtn.getAttribute('aria-pressed'), 'false');
    await act(async () => {
      autoBtn.click();
    });
    assert.equal(autoBtn.getAttribute('aria-pressed'), 'true');

    // Barcode mode switcher rendered when window.BarcodeDetector exists
    const barcodeModeBtn = container.querySelector('[data-testid="camera-mode-barcode"]') as HTMLButtonElement;
    assert.ok(barcodeModeBtn, 'Barcode mode switcher must appear when native BarcodeDetector is supported');
    await act(async () => {
      barcodeModeBtn.click();
    });
    assert.equal(barcodeModeBtn.getAttribute('aria-pressed'), 'true');
    const guidance = container.querySelector('[data-testid="camera-guidance-text"]');
    assert.match(guidance?.textContent || '', /barcode/i);

    // Switch to French and verify bilingual copy updates
    await act(async () => {
      dom.window.localStorage.setItem('mboafit_lang', 'fr');
      dom.window.dispatchEvent(new dom.window.CustomEvent('languagechange', { detail: 'fr' }));
    });
    assert.match(container.textContent || '', /Hors ligne/i);
    assert.match(container.textContent || '', /Code-barres/i);

    await act(async () => {
      root.unmount();
    });
  } finally {
    restoreNavigator();
    (globalThis as any).window = prevWindow;
    (globalThis as any).document = prevDocument;
    (globalThis as any).localStorage = prevLocalStorage;
    (globalThis as any).HTMLElement = prevHTMLElement;
  }
});

test('6. Rendered DashboardView shows Saved Meal Photos recovery card with online/offline states', async () => {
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
  (dom.window as any).matchMedia = () => ({
    matches: true,
    addEventListener: () => {},
    removeEventListener: () => {}
  });
  dom.window.localStorage.setItem('mboafit_lang', 'en');

  const { default: DashboardView } = await import('../src/views/DashboardView');
  const { AuthContext } = await import('../src/context/AuthContext');
  const { DataContext } = await import('../src/context/DataContext');

  const container = dom.window.document.getElementById('root')!;
  const root = createRoot(container);

  const mockAuthValue: any = {
    user: null,
    loading: false,
    error: null,
    isOnline: true,
    signInWithGoogle: async () => {},
    signOutUser: async () => {},
    clearError: () => {}
  };

  const mockDataValue: any = {
    settings: {
      id: 'guest',
      dailyGoal: 2000,
      onboardingCompleted: true,
      profile: {}
    },
    selectedDate: new Date(),
    setSelectedDate: () => {},
    selectedDateConsumptions: [],
    allConsumptions: [],
    customFoods: [],
    updateSettings: async () => {},
    addConsumption: async () => {},
    addCustomFood: async () => {},
    clearAllData: async () => {},
    refreshData: async () => {},
    isCloudSynced: false,
    syncStatus: 'idle',
    syncError: null,
    retrySync: async () => {}
  };

  const pendingItem = {
    id: 'p1',
    ownerId: 'guest',
    capturedAt: Date.now() - 60_000,
    image: createSampleImage('pending')
  };

  let analyzedId: string | null = null;
  let removedId: string | null = null;

  try {
    // Render offline first
    await act(async () => {
      root.render(
        React.createElement(
          AuthContext.Provider,
          { value: mockAuthValue },
          React.createElement(
            DataContext.Provider,
            { value: mockDataValue },
            React.createElement(DashboardView, {
              onLogFood: () => {},
              onOpenSettings: () => {},
              pendingScans: [pendingItem],
              isOnline: false,
              onAnalyzePendingScan: (item: any) => {
                analyzedId = item.id;
              },
              onRemovePendingScan: (id: string) => {
                removedId = id;
              }
            })
          )
        )
      );
      await new Promise(r => setTimeout(r, 30));
    });

    const section = container.querySelector('[data-testid="pending-scans-section"]');
    assert.ok(section, 'Pending scans recovery card must render when items are queued');
    const analyzeBtnOffline = container.querySelector('[data-testid="pending-scan-analyze-p1"]') as HTMLButtonElement;
    assert.equal(analyzeBtnOffline.disabled, true, 'Analyze button must be disabled while offline');
    assert.match(analyzeBtnOffline.textContent || '', /Waiting for signal/i);

    // Re-render online and click Analyze + Remove
    await act(async () => {
      root.render(
        React.createElement(
          AuthContext.Provider,
          { value: mockAuthValue },
          React.createElement(
            DataContext.Provider,
            { value: mockDataValue },
            React.createElement(DashboardView, {
              onLogFood: () => {},
              onOpenSettings: () => {},
              pendingScans: [pendingItem],
              isOnline: true,
              onAnalyzePendingScan: (item: any) => {
                analyzedId = item.id;
              },
              onRemovePendingScan: (id: string) => {
                removedId = id;
              }
            })
          )
        )
      );
      await new Promise(r => setTimeout(r, 20));
    });

    const analyzeBtnOnline = container.querySelector('[data-testid="pending-scan-analyze-p1"]') as HTMLButtonElement;
    assert.equal(analyzeBtnOnline.disabled, false, 'Analyze button must be enabled when online');
    await act(async () => {
      analyzeBtnOnline.click();
    });
    assert.equal(analyzedId, 'p1');

    const removeBtn = container.querySelector('[data-testid="pending-scan-remove-p1"]') as HTMLButtonElement;
    await act(async () => {
      removeBtn.click();
    });
    assert.equal(removedId, 'p1');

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

test('7. Phase 1 catalog integrity & brand/container matcher handle Coca-Cola, Guinness, Top, uncatalogued items, and non-food snaps', async () => {
  const { commonFoods } = await import('../src/data/foodDatabase');
  const {
    matchDetectedFoodsToCatalog,
    buildDetectFoodPayload
  } = await import('../src/server/detectFoodCatalogMatcher');

  // Zero duplicate IDs & new drink/beer/add-on entries present
  const seenIds = new Set<string>();
  for (const item of commonFoods) {
    assert.ok(item.id && !seenIds.has(item.id), `Duplicate or missing food id: ${item.id}`);
    seenIds.add(item.id);
    assert.equal(Number.isFinite(item.calories), true, `Invalid calories on ${item.id}`);
    assert.equal(item.calories >= 0, true, `Negative calories on ${item.id}`);
  }
  assert.ok(seenIds.has('dr16'), 'Coca-Cola 330ml can must exist');
  assert.ok(seenIds.has('dr21'), 'Top Grenadine/Ananas/Orange 500ml must exist');
  assert.ok(seenIds.has('alc1'), 'Small Guinness 330ml must exist');
  assert.ok(seenIds.has('alc2'), 'Big Guinness 650ml must exist');
  assert.ok(seenIds.has('add1'), 'Palm Oil tablespoon add-on must exist');

  // Packaged drinks map cleanly to catalog IDs with top-3 alternatives
  const matched = matchDetectedFoodsToCatalog(
    [
      { detectedName: 'Coke', confidence: 0.94, suggestedPortionLabel: '330ml can' },
      { detectedName: 'Big Guinness', confidence: 0.91, suggestedPortionLabel: '650ml bottle' },
      { detectedName: 'Top Grenadine', confidence: 0.89, suggestedPortionLabel: '500ml bottle' },
      {
        detectedName: 'Exotic Dragonfruit Tart',
        confidence: 0.72,
        suggestedPortionLabel: '1 slice',
        estimatedCalories: 260,
        estimatedProtein: 4,
        estimatedCarbs: 38,
        estimatedFat: 10
      }
    ],
    commonFoods
  );

  assert.equal(matched[0].matched, true);
  assert.equal(matched[0].matchedFoodId, 'dr16');
  assert.ok(Array.isArray(matched[0].alternatives));

  assert.equal(matched[1].matched, true);
  assert.equal(matched[1].matchedFoodId, 'alc2');

  assert.equal(matched[2].matched, true);
  assert.equal(matched[2].matchedFoodId, 'dr21');

  // Uncatalogued item does not crash and exposes a confirmable estimate
  assert.equal(matched[3].matched, false);
  assert.ok(matched[3].uncataloguedEstimate);
  assert.equal(matched[3].uncataloguedEstimate?.calories, 260);
  assert.equal(matched[3].uncataloguedEstimate?.isEstimate, true);

  // Non-food / unrecognized payload returns graceful UNRECOGNIZED status
  const emptyPayload = buildDetectFoodPayload([], commonFoods);
  assert.equal(emptyPayload.status, 'UNRECOGNIZED');
  assert.equal(emptyPayload.foods.length, 0);
  assert.ok(emptyPayload.message && emptyPayload.message.length > 0);
});

test('8. Phase 2 client-side compression bounds (<= 1024px, JPEG 0.75) & Open Food Facts barcode lookup', async () => {
  const {
    MAX_UPLOAD_EDGE,
    DEFAULT_UPLOAD_JPEG_QUALITY,
    computeCompressedDimensions
  } = await import('../src/features/vision/presentation/acquisition/CameraEngine');
  const {
    sanitizeBarcode,
    lookupBarcodeProduct
  } = await import('../src/features/vision/data/barcodeLookup');

  assert.equal(MAX_UPLOAD_EDGE, 1024);
  assert.equal(DEFAULT_UPLOAD_JPEG_QUALITY, 0.75);

  const landscape = computeCompressedDimensions(4032, 3024);
  assert.equal(landscape.width, 1024);
  assert.equal(landscape.height, 768);

  const portrait = computeCompressedDimensions(1500, 3000);
  assert.equal(portrait.height, 1024);
  assert.equal(portrait.width, 512);

  const small = computeCompressedDimensions(640, 480);
  assert.equal(small.width, 640);
  assert.equal(small.height, 480);

  // Barcode sanitization
  assert.equal(sanitizeBarcode(' 5449-0000-00996 '), '5449000000996');
  assert.equal(sanitizeBarcode('12345'), null);

  // Known local brand (Coca-Cola) maps directly to local foodDatabase.ts
  const cokeRes = await lookupBarcodeProduct('5449000000996', {
    fetchImpl: (async () =>
      ({
        ok: true,
        status: 200,
        json: async () => ({
          status: 1,
          product: {
            product_name: 'Coca-Cola Original Taste',
            brands: 'Coca-Cola',
            quantity: '330 ml',
            nutriments: { 'energy-kcal_100g': 42, carbohydrates_100g: 10.6, sugars_100g: 10.6 }
          }
        })
      }) as unknown as Response) as typeof fetch
  });
  assert.equal(cokeRes.found, true);
  if (cokeRes.found) {
    assert.equal(cokeRes.source, 'CATALOG_MATCH');
    assert.equal(cokeRes.catalogFood?.id, 'dr16');
  }

  // Unknown packaged snack falls back to Open Food Facts nutriments
  const offRes = await lookupBarcodeProduct('3017620422003', {
    fetchImpl: (async () =>
      ({
        ok: true,
        status: 200,
        json: async () => ({
          status: 1,
          product: {
            product_name: 'Roasted Cashew Bar',
            brands: 'Tropical Snack Co',
            serving_size: '40g',
            nutriments: {
              'energy-kcal_serving': 195,
              proteins_serving: 5.2,
              carbohydrates_serving: 18.4,
              fat_serving: 11.1
            }
          }
        })
      }) as unknown as Response) as typeof fetch
  });
  assert.equal(offRes.found, true);
  if (offRes.found) {
    assert.equal(offRes.source, 'OPEN_FOOD_FACTS');
    assert.equal(offRes.calories, 195);
    assert.equal(offRes.isEstimate, true);
  }

  // Not found barcode returns clean NOT_FOUND reason
  const missRes = await lookupBarcodeProduct('9999999999999', {
    fetchImpl: (async () =>
      ({
        ok: true,
        status: 200,
        json: async () => ({ status: 0 })
      }) as unknown as Response) as typeof fetch
  });
  assert.equal(missRes.found, false);
  if (!missRes.found) {
    assert.equal(missRes.reason, 'NOT_FOUND');
  }

  const invalidRes = await lookupBarcodeProduct('abc');
  assert.equal(invalidRes.found, false);
  if (!invalidRes.found) {
    assert.equal(invalidRes.reason, 'INVALID_BARCODE');
  }
});

test('9. Phase 2 CameraScreen hides torch when unsupported and falls back from missing barcode to Plate Snap', async () => {
  const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', {
    url: 'http://localhost:3000'
  });
  const prevWindow = (globalThis as any).window;
  const prevDocument = (globalThis as any).document;
  const prevLocalStorage = (globalThis as any).localStorage;
  const prevHTMLElement = (globalThis as any).HTMLElement;
  const prevHTMLInputElement = (globalThis as any).HTMLInputElement;
  const prevEvent = (globalThis as any).Event;

  (globalThis as any).window = dom.window;
  (globalThis as any).document = dom.window.document;
  (globalThis as any).localStorage = dom.window.localStorage;
  (globalThis as any).HTMLElement = dom.window.HTMLElement;
  (globalThis as any).HTMLInputElement = dom.window.HTMLInputElement;
  (globalThis as any).Event = dom.window.Event;
  (dom.window as any).matchMedia = () => ({
    matches: true,
    addEventListener: () => {},
    removeEventListener: () => {}
  });
  // Intentionally omit BarcodeDetector to test universal Barcode tab + manual lookup fallback
  delete (dom.window as any).BarcodeDetector;

  const mockTrackNoTorch = {
    kind: 'video',
    getCapabilities: () => ({ torch: false }),
    applyConstraints: async () => {},
    stop: () => {}
  };
  const mockStream = {
    getVideoTracks: () => [mockTrackNoTorch],
    getTracks: () => [mockTrackNoTorch]
  } as unknown as MediaStream;

  setMockNavigator({
    onLine: true,
    language: 'en-US',
    mediaDevices: { getUserMedia: async () => mockStream }
  });
  dom.window.localStorage.setItem('mboafit_lang', 'en');

  globalThis.fetch = (async () =>
    ({
      ok: true,
      status: 200,
      json: async () => ({ status: 0 })
    }) as unknown as Response) as typeof fetch;

  const { CameraScreen } = await import('../src/components/CameraScreen');
  const container = dom.window.document.getElementById('root')!;
  const root = createRoot(container);

  try {
    await act(async () => {
      root.render(
        React.createElement(CameraScreen, {
          onCapture: () => {},
          onClose: () => {}
        })
      );
      await new Promise(r => setTimeout(r, 30));
    });

    // Conditional flash button must NOT be rendered when hardware torch is false
    assert.equal(
      container.querySelector('[data-testid="camera-torch-btn"]'),
      null,
      'Torch button must only render when active video track supports torch'
    );

    // Barcode tab is always accessible even when native BarcodeDetector is absent
    const barcodeTab = container.querySelector('[data-testid="camera-mode-barcode"]') as HTMLButtonElement;
    assert.ok(barcodeTab, 'Barcode tab must always be rendered in dual-mode top pill');
    await act(async () => {
      barcodeTab.click();
    });
    assert.equal(barcodeTab.getAttribute('aria-pressed'), 'true');

    // Submit a barcode that is not found -> verify "Snap Label Instead" switches back to Plate Snap
    const input = container.querySelector('[data-testid="camera-barcode-manual-input"]') as HTMLInputElement;
    assert.ok(input, 'Manual barcode input fallback must render in Barcode mode');

    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype, 'value')?.set;
      setter?.call(input, '8888888888888');
      const propsKey = Object.keys(input).find(k => k.startsWith('__reactProps$'));
      if (propsKey && typeof (input as any)[propsKey]?.onChange === 'function') {
        (input as any)[propsKey].onChange({ target: input, currentTarget: input });
      } else {
        input.dispatchEvent(new dom.window.Event('input', { bubbles: true }));
      }
    });

    const lookupBtn = container.querySelector('[data-testid="camera-barcode-lookup-submit"]') as HTMLButtonElement;
    assert.ok(lookupBtn && !lookupBtn.disabled, 'Manual barcode lookup button must enable after 8+ digits');
    await act(async () => {
      lookupBtn.click();
      await new Promise(r => setTimeout(r, 40));
    });

    const snapInsteadBtn = container.querySelector('[data-testid="camera-barcode-snap-instead"]') as HTMLButtonElement;
    assert.ok(snapInsteadBtn, 'Not-found barcode card must offer 1-tap Snap Label Instead');

    await act(async () => {
      snapInsteadBtn.click();
    });

    const plateTab = container.querySelector('[data-testid="camera-mode-photo"]') as HTMLButtonElement;
    assert.equal(plateTab.getAttribute('aria-pressed'), 'true', 'Snap Label Instead must switch back to Plate Snap mode');
  } finally {
    await act(async () => {
      root.unmount();
    });
    globalThis.fetch = originalFetch;
    restoreNavigator();
    (globalThis as any).window = prevWindow;
    (globalThis as any).document = prevDocument;
    (globalThis as any).localStorage = prevLocalStorage;
    (globalThis as any).HTMLElement = prevHTMLElement;
    (globalThis as any).HTMLInputElement = prevHTMLInputElement;
    (globalThis as any).Event = prevEvent;
  }
});

test('10. Phase 2 ResultsScreen supports multi-item checkboxes, Top-3 swap chips, 1-tap drink container pills, uncatalogued estimate confirmation, and empty recovery card', async () => {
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

  const { ResultsScreen } = await import('../src/components/ResultsScreen');
  const { commonFoods } = await import('../src/data/foodDatabase');
  const { mapCatalogFoodToKnowledge } = await import('../src/features/vision/domain/pipeline/scanPortionHelpers');

  const cokeFood = commonFoods.find(f => f.id === 'dr16')!;
  const container = dom.window.document.getElementById('root')!;
  const root = createRoot(container);

  let confirmedItems: any[] = [];
  let quickLogOpened = false;

  try {
    // 10a. Empty non-food scan shows calm inline recovery card with 1-tap Quick Log
    await act(async () => {
      root.render(
        React.createElement(ResultsScreen, {
          key: 'empty',
          result: {
            image: createSampleImage('empty'),
            items: [],
            overallConfidence: 0,
            processingTimeMs: 120,
            status: 'UNRECOGNIZED'
          } as any,
          onConfirm: () => {},
          onRetake: () => {},
          onManualAdd: () => {
            quickLogOpened = true;
          }
        })
      );
    });

    const emptyRecovery = container.querySelector('[data-testid="scan-empty-recovery"]');
    assert.ok(emptyRecovery, 'Empty non-food scan must show calm inline recovery card');
    const quickLogBtn = container.querySelector('[data-testid="scan-empty-quick-log-btn"]') as HTMLButtonElement;
    assert.ok(quickLogBtn, 'Recovery card must offer 1-tap Search / Quick Log');
    await act(async () => {
      quickLogBtn.click();
    });
    assert.equal(quickLogOpened, true);

    // 10b. Multi-item plate: Coca-Cola (with container pills & Top-3 swap chips) + uncatalogued dessert estimate
    const multiResult: any = {
      image: createSampleImage('multi'),
      overallConfidence: 0.88,
      processingTimeMs: 210,
      status: 'OK',
      items: [
        {
          detectionId: 'd1',
          detectedLabel: 'Coca-Cola',
          detectionConfidence: 0.93,
          intelligence: { detectedName: 'Coca-Cola', normalizedName: 'coca-cola', category: 'BEVERAGE', regionalContext: 'cameroonian', preparationMethod: 'packaged' },
          match: {
            decision: 'HIGH_CONFIDENCE',
            foodKnowledgeId: cokeFood.id,
            matchedName: cokeFood.name,
            matchConfidence: 0.95,
            visionConfidence: 0.93,
            matchType: 'EXACT_NAME',
            fallbackSuggestions: [
              { foodKnowledgeId: 'dr19', name: 'Coca-Cola Zero / Diet Soda (Can)', score: 0.85 },
              { foodKnowledgeId: 'dr24', name: 'Fanta (Can)', score: 0.72 }
            ]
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
          foodKnowledge: mapCatalogFoodToKnowledge(cokeFood),
          nutritionStatus: 'matched',
          serverAlternatives: [
            { foodId: 'dr19', name: 'Coca-Cola Zero / Diet Soda (Can)' },
            { foodId: 'dr24', name: 'Fanta (Can)' }
          ]
        },
        {
          detectionId: 'd2',
          detectedLabel: 'Exotic Mango Tart',
          detectionConfidence: 0.76,
          intelligence: { detectedName: 'Exotic Mango Tart', normalizedName: 'exotic mango tart', category: 'SNACK', regionalContext: 'global', preparationMethod: 'baked' },
          match: {
            decision: 'UNKNOWN',
            foodKnowledgeId: null,
            matchedName: null,
            matchConfidence: 0,
            visionConfidence: 0.76,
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
          nutritionStatus: 'unresolved',
          uncataloguedEstimate: {
            portionLabel: '1 slice',
            calories: 240,
            protein: 3,
            carbs: 34,
            fat: 10,
            isEstimate: true
          }
        }
      ]
    };

    await act(async () => {
      root.render(
        React.createElement(ResultsScreen, {
          key: 'multi',
          result: multiResult,
          onConfirm: (confirmedResult: any) => {
            confirmedItems = confirmedResult?.items || [];
          },
          onRetake: () => {}
        })
      );
    });

    // Multi-item checkboxes exist (accessible button role="checkbox")
    const cb0 = container.querySelector('[data-testid="scan-item-checkbox-0"]') as HTMLButtonElement;
    const cb1 = container.querySelector('[data-testid="scan-item-checkbox-1"]') as HTMLButtonElement;
    assert.ok(cb0 && cb0.getAttribute('aria-checked') === 'true');
    assert.ok(cb1 && cb1.getAttribute('aria-checked') === 'true');

    // Top-3 swap chip swaps Coca-Cola -> Coca-Cola Zero in 1 tap
    const altChip = container.querySelector('[data-testid="scan-alt-chip-0-dr19"]') as HTMLButtonElement;
    assert.ok(altChip, 'Top-3 alternative swap chip must render');
    await act(async () => {
      altChip.click();
    });
    const matchedLabel0 = container.querySelector('[data-testid="scan-matched-label-0"]');
    assert.match(matchedLabel0?.textContent || '', /Coca-Cola Zero/i);

    // 1-tap drink container pill (330ml Can) confirms without fabricating gram weights
    const canPill = container.querySelector('[data-testid="container-unit-btn-0-can_330"]') as HTMLButtonElement;
    assert.ok(canPill, 'Drink container pill (330ml Can) must render');
    await act(async () => {
      canPill.click();
    });
    assert.match(container.textContent || '', /330ml Can/i);

    // Confirm uncatalogued estimate on item 1 with 1 tap
    const useEstBtn = container.querySelector('[data-testid="scan-use-estimate-1"]') as HTMLButtonElement;
    assert.ok(useEstBtn, 'Uncatalogued estimate confirmation button must render');
    await act(async () => {
      useEstBtn.click();
    });

    // Uncheck item 1 and confirm -> only item 0 is passed to onConfirm
    await act(async () => {
      cb1.click();
    });
    const confirmBtn = Array.from(container.querySelectorAll('button')).find(b =>
      /View Analysis/i.test(b.textContent || '')
    ) as HTMLButtonElement;
    assert.ok(confirmBtn && !confirmBtn.disabled, 'View Analysis button must be enabled after confirming item 0');
    await act(async () => {
      confirmBtn.click();
    });
    assert.equal(confirmedItems.length, 1);
    assert.equal(confirmedItems[0].foodKnowledge.id, 'dr19');

  } finally {
    await act(async () => {
      root.unmount();
    });
    (globalThis as any).window = prevWindow;
    (globalThis as any).document = prevDocument;
    (globalThis as any).localStorage = prevLocalStorage;
    (globalThis as any).HTMLElement = prevHTMLElement;
  }
});

test('11. CameraScreen runBarcodeLookup races: latest request wins, stale finally never clears newer loading, cancel/mode-switch/unmount abort & block ghost results, thrown errors recover, retry same barcode works, never auto-logs (EN & FR)', async () => {
  for (const lang of ['en', 'fr'] as const) {
    const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', {
      url: 'http://localhost:3000'
    });
    const prevWindow = (globalThis as any).window;
    const prevDocument = (globalThis as any).document;
    const prevLocalStorage = (globalThis as any).localStorage;
    const prevHTMLElement = (globalThis as any).HTMLElement;
    const prevHTMLInputElement = (globalThis as any).HTMLInputElement;
    const prevEvent = (globalThis as any).Event;

    (globalThis as any).window = dom.window;
    (globalThis as any).document = dom.window.document;
    (globalThis as any).localStorage = dom.window.localStorage;
    (globalThis as any).HTMLElement = dom.window.HTMLElement;
    (globalThis as any).HTMLInputElement = dom.window.HTMLInputElement;
    (globalThis as any).Event = dom.window.Event;
    (dom.window as any).matchMedia = () => ({
      matches: true,
      addEventListener: () => {},
      removeEventListener: () => {}
    });
    delete (dom.window as any).BarcodeDetector;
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
      onLine: true,
      language: lang === 'fr' ? 'fr-CM' : 'en-US',
      mediaDevices: { getUserMedia: async () => mockStream }
    });

    interface PendingCall {
      code: string;
      signal?: AbortSignal;
      resolve: (value: any) => void;
      reject: (err: any) => void;
    }
    const calls: PendingCall[] = [];
    const lookupBarcodeFn: any = (code: string, opts?: { signal?: AbortSignal }) =>
      new Promise((resolve, reject) => {
        calls.push({ code, signal: opts?.signal, resolve, reject });
      });

    let confirmedProducts: any[] = [];
    const { CameraScreen } = await import('../src/components/CameraScreen');
    const container = dom.window.document.getElementById('root')!;
    const root = createRoot(container);
    let unmounted = false;

    const setManualInputAndSubmit = async (barcode: string) => {
      const input = container.querySelector('[data-testid="camera-barcode-manual-input"]') as HTMLInputElement;
      assert.ok(input, `[${lang}] Manual barcode input must be visible`);
      await act(async () => {
        const setter = Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype, 'value')?.set;
        setter?.call(input, barcode);
        const propsKey = Object.keys(input).find(k => k.startsWith('__reactProps$'));
        if (propsKey && typeof (input as any)[propsKey]?.onChange === 'function') {
          (input as any)[propsKey].onChange({ target: input, currentTarget: input });
        } else {
          input.dispatchEvent(new dom.window.Event('input', { bubbles: true }));
        }
      });
      const submitBtn = container.querySelector('[data-testid="camera-barcode-lookup-submit"]') as HTMLButtonElement;
      assert.ok(submitBtn && !submitBtn.disabled);
      await act(async () => {
        submitBtn.click();
      });
    };

    try {
      await act(async () => {
        root.render(
          React.createElement(CameraScreen, {
            onCapture: () => {},
            onClose: () => {},
            onBarcodeProductConfirm: (p: any) => confirmedProducts.push(p),
            lookupBarcodeFn
          })
        );
        await new Promise(r => setTimeout(r, 20));
      });

      const barcodeTab = container.querySelector('[data-testid="camera-mode-barcode"]') as HTMLButtonElement;
      await act(async () => {
        barcodeTab.click();
      });

      // 11a. Race: Scan 1 starts, Cancel resets & aborts Scan 1; Scan 2 starts; Scan 1 resolves late -> must NEVER overwrite or clear Scan 2's loading!
      await setManualInputAndSubmit('5449000000996');
      assert.equal(calls.length, 1);
      const cancelBtn = container.querySelector('[data-testid="camera-barcode-cancel-btn"]') as HTMLButtonElement;
      assert.ok(cancelBtn, `[${lang}] Cancel button must render during barcode lookup`);
      await act(async () => {
        cancelBtn.click();
      });
      assert.equal(calls[0].signal?.aborted, true, 'Cancel must abort in-flight barcode signal');

      await setManualInputAndSubmit('6001234567890');
      assert.equal(calls.length, 2);
      await act(async () => {
        calls[0].resolve({
          found: true,
          barcode: '5449000000996',
          source: 'CATALOG_MATCH',
          productName: 'STALE_PRODUCT_A',
          servingLabel: '330ml Can',
          calories: 139,
          protein: 0,
          carbs: 35,
          fat: 0,
          isEstimate: false
        });
        await Promise.resolve();
      });
      assert.ok(
        container.querySelector('[data-testid="camera-barcode-cancel-btn"]'),
        'Stale Scan 1 finally must NOT clear Scan 2 loading spinner'
      );
      assert.ok(!(container.textContent || '').includes('STALE_PRODUCT_A'));

      await act(async () => {
        calls[1].resolve({
          found: true,
          barcode: '6001234567890',
          source: 'OPEN_FOOD_FACTS',
          productName: 'FRESH_PRODUCT_B',
          servingLabel: '500ml Bottle',
          calories: 210,
          protein: 0,
          carbs: 52,
          fat: 0,
          isEstimate: true
        });
        await Promise.resolve();
      });
      assert.ok((container.textContent || '').includes('FRESH_PRODUCT_B'));
      assert.equal(confirmedProducts.length, 0, 'Barcode lookup must never auto-log without explicit user confirmation');

      // 11b. Retry the EXACT SAME barcode after clicking Scan Again
      const scanAgainBtn = container.querySelector('[data-testid="camera-barcode-scan-again"]') as HTMLButtonElement;
      assert.ok(scanAgainBtn);
      await act(async () => {
        scanAgainBtn.click();
      });
      await setManualInputAndSubmit('6001234567890');
      assert.equal(calls.length, 3, 'Must allow retrying the exact same barcode');

      // 11c. Thrown error recovers cleanly to calm fallback card
      await act(async () => {
        calls[2].reject(new Error('Simulated network throw'));
        await Promise.resolve();
      });
      assert.ok(container.querySelector('[data-testid="camera-barcode-snap-instead"]'));
      const retryAgain = container.querySelector('[data-testid="camera-barcode-scan-again"]') as HTMLButtonElement;
      await act(async () => {
        retryAgain.click();
      });

      // 11d. Switching mode to Plate Snap mid-flight aborts signal & prevents ghost card
      await setManualInputAndSubmit('7777888899991');
      assert.equal(calls.length, 4);
      const plateTab = container.querySelector('[data-testid="camera-mode-photo"]') as HTMLButtonElement;
      await act(async () => {
        plateTab.click();
      });
      assert.equal(calls[3].signal?.aborted, true, 'Switching to Plate Snap must abort in-flight barcode lookup');
      await act(async () => {
        calls[3].resolve({
          found: true,
          barcode: '7777888899991',
          source: 'OPEN_FOOD_FACTS',
          productName: 'GHOST_AFTER_SWITCH',
          servingLabel: '100g',
          calories: 100,
          protein: 2,
          carbs: 20,
          fat: 1,
          isEstimate: true
        });
        await Promise.resolve();
      });
      assert.equal(container.querySelector('[data-testid="camera-barcode-result"]'), null);
      assert.ok(!(container.textContent || '').includes('GHOST_AFTER_SWITCH'));

      // 11e. Unmount mid-flight aborts in-flight lookup without throwing
      await act(async () => {
        barcodeTab.click();
      });
      await setManualInputAndSubmit('1111222233334');
      assert.equal(calls.length, 5);
      await act(async () => {
        root.unmount();
        unmounted = true;
      });
      assert.equal(calls[4].signal?.aborted, true, 'Unmount must abort in-flight barcode lookup');
      calls[4].resolve({
        found: true,
        barcode: '1111222233334',
        source: 'OPEN_FOOD_FACTS',
        productName: 'GHOST_AFTER_UNMOUNT',
        servingLabel: '100g',
        calories: 99,
        protein: 1,
        carbs: 10,
        fat: 1,
        isEstimate: true
      });
      await Promise.resolve();
    } finally {
      if (!unmounted) {
        await act(async () => {
          root.unmount();
        });
      }
      restoreNavigator();
      (globalThis as any).window = prevWindow;
      (globalThis as any).document = prevDocument;
      (globalThis as any).localStorage = prevLocalStorage;
      (globalThis as any).HTMLElement = prevHTMLElement;
      (globalThis as any).HTMLInputElement = prevHTMLInputElement;
      (globalThis as any).Event = prevEvent;
    }
  }
});

test('12. Camera lifecycle hardening (aborted fallback skip, late grant cleanup, gallery picker cancel, duplicate shutter guard) & ResultsScreen custom gram scaling', async () => {
  const { CameraEngine } = await import('../src/features/vision/presentation/acquisition/CameraEngine');

  // 12a. Aborted request during first getUserMedia must NOT invoke fallback getUserMedia
  let gumCallCount = 0;
  let rejectPrimary: ((err: Error) => void) | null = null;
  setMockNavigator({
    onLine: true,
    mediaDevices: {
      getUserMedia: () => {
        gumCallCount += 1;
        return new Promise((_res, rej) => {
          rejectPrimary = rej;
        });
      }
    }
  });
  const ac = new AbortController();
  const reqPromise = CameraEngine.requestStream('environment', { signal: ac.signal });
  ac.abort();
  rejectPrimary?.(new Error('OverconstrainedError'));
  await assert.rejects(reqPromise, (err: any) => err?.name === 'AbortError');
  assert.equal(gumCallCount, 1, 'Aborted request must skip fallback getUserMedia');

  // 12b. Abort occurring while enableOptimalFocus is pending stops tracks immediately
  let focusStopped = false;
  let resolveFocus: (() => void) | null = null;
  const focusTrack = {
    kind: 'video',
    getCapabilities: () => ({ focusMode: ['continuous'] }),
    applyConstraints: () =>
      new Promise<void>(res => {
        resolveFocus = res;
      }),
    stop: () => {
      focusStopped = true;
    }
  };
  const focusStream = {
    getVideoTracks: () => [focusTrack],
    getTracks: () => [focusTrack]
  } as unknown as MediaStream;
  setMockNavigator({
    onLine: true,
    mediaDevices: { getUserMedia: async () => focusStream }
  });
  const acFocus = new AbortController();
  const focusReq = CameraEngine.requestStream('environment', { signal: acFocus.signal });
  await new Promise(r => setTimeout(r, 10));
  acFocus.abort();
  resolveFocus?.();
  await assert.rejects(focusReq, (err: any) => err?.name === 'AbortError');
  assert.equal(focusStopped, true, 'Tracks must stop immediately when aborted during enableOptimalFocus');
  restoreNavigator();

  // 12c. Gallery picker cancellation (native cancel event AND window focus fallback) settles to null without hanging
  const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', {
    url: 'http://localhost:3000'
  });
  const prevWindow = (globalThis as any).window;
  const prevDocument = (globalThis as any).document;
  const prevLocalStorage = (globalThis as any).localStorage;
  const prevHTMLElement = (globalThis as any).HTMLElement;
  const prevHTMLInputElement = (globalThis as any).HTMLInputElement;
  const prevEvent = (globalThis as any).Event;

  (globalThis as any).window = dom.window;
  (globalThis as any).document = dom.window.document;
  (globalThis as any).localStorage = dom.window.localStorage;
  (globalThis as any).HTMLElement = dom.window.HTMLElement;
  (globalThis as any).HTMLInputElement = dom.window.HTMLInputElement;
  (globalThis as any).Event = dom.window.Event;
  (dom.window as any).matchMedia = () => ({
    matches: true,
    addEventListener: () => {},
    removeEventListener: () => {}
  });
  dom.window.localStorage.setItem('mboafit_lang', 'en');

  const origCreateElement = dom.window.document.createElement.bind(dom.window.document);
  let lastFileInput: HTMLInputElement | null = null;
  (dom.window.document as any).createElement = (tag: string, options?: any) => {
    const el = origCreateElement(tag, options);
    if (tag.toLowerCase() === 'input') {
      lastFileInput = el as HTMLInputElement;
    }
    return el;
  };

  try {
    const pick1 = CameraEngine.pickFromGallery();
    assert.ok(lastFileInput);
    (lastFileInput as HTMLInputElement).dispatchEvent(new dom.window.Event('cancel'));
    assert.equal(await pick1, null, 'Gallery cancel event must resolve null');

    const pick2 = CameraEngine.pickFromGallery();
    dom.window.dispatchEvent(new dom.window.Event('focus'));
    assert.equal(await pick2, null, 'Window focus fallback must resolve null on picker cancel');
  } finally {
    (dom.window.document as any).createElement = origCreateElement;
  }

  // 12d. Late camera grant after CameraScreen unmount stops tracks + rapid duplicate shutter clicks fire once
  let lateStopCount = 0;
  let resolveLateGum: ((s: MediaStream) => void) | null = null;
  const lateTrack = {
    kind: 'video',
    getCapabilities: () => ({ torch: false }),
    applyConstraints: async () => {},
    stop: () => {
      lateStopCount += 1;
    }
  };
  const lateStream = {
    getVideoTracks: () => [lateTrack],
    getTracks: () => [lateTrack]
  } as unknown as MediaStream;

  setMockNavigator({
    onLine: true,
    mediaDevices: {
      getUserMedia: () =>
        new Promise<MediaStream>(res => {
          resolveLateGum = res;
        })
    }
  });

  const { CameraScreen } = await import('../src/components/CameraScreen');
  const container = dom.window.document.getElementById('root')!;
  let activeRoot: ReturnType<typeof createRoot> | null = null;
  const origCaptureFromVideo = CameraEngine.captureFromVideo;

  try {
    activeRoot = createRoot(container);
    await act(async () => {
      activeRoot!.render(React.createElement(CameraScreen, { onCapture: () => {}, onClose: () => {} }));
      await new Promise(r => setTimeout(r, 10));
    });
    await act(async () => {
      activeRoot!.unmount();
      activeRoot = null;
    });
    resolveLateGum?.(lateStream);
    await new Promise(r => setTimeout(r, 20));
    assert.ok(lateStopCount >= 1, 'Late camera grant after unmount must immediately stop all tracks');

    // Rapid duplicate shutter taps -> captureFromVideo & onCapture must each fire ONCE
    let activeTrackStops = 0;
    const activeTrack = {
      kind: 'video',
      getCapabilities: () => ({ torch: false }),
      applyConstraints: async () => {},
      stop: () => {
        activeTrackStops += 1;
      }
    };
    const activeStream = {
      getVideoTracks: () => [activeTrack],
      getTracks: () => [activeTrack]
    } as unknown as MediaStream;
    setMockNavigator({
      onLine: true,
      mediaDevices: { getUserMedia: async () => activeStream }
    });

    let captureCallCount = 0;
    let onCaptureCount = 0;
    let resolveCapture: ((res: any) => void) | null = null;
    CameraEngine.captureFromVideo = () => {
      captureCallCount += 1;
      return new Promise(res => {
        resolveCapture = res;
      });
    };

    activeRoot = createRoot(container);
    await act(async () => {
      activeRoot!.render(
        React.createElement(CameraScreen, {
          onCapture: () => {
            onCaptureCount += 1;
          },
          onClose: () => {}
        })
      );
      await new Promise(r => setTimeout(r, 25));
    });

    const shutterBtn = container.querySelector('[data-testid="camera-capture-btn"]') as HTMLButtonElement;
    assert.ok(shutterBtn && !shutterBtn.disabled);

    await act(async () => {
      shutterBtn.click();
      shutterBtn.click();
      shutterBtn.click();
    });
    assert.equal(captureCallCount, 1, 'Rapid duplicate shutter clicks must trigger captureFromVideo only once');

    await act(async () => {
      resolveCapture?.(createSampleImage('single-shot'));
      await Promise.resolve();
    });
    assert.equal(onCaptureCount, 1, 'Rapid duplicate shutter clicks must invoke onCapture exactly once');

    await act(async () => {
      activeRoot!.unmount();
      activeRoot = null;
    });
    assert.ok(activeTrackStops >= 1, 'Unmounting active CameraScreen must stop media tracks');

    // 12e. ResultsScreen custom gram input scales calories/macros accurately & requires explicit confirmation
    const { ResultsScreen } = await import('../src/components/ResultsScreen');
    const { commonFoods } = await import('../src/data/foodDatabase');
    const { mapCatalogFoodToKnowledge, getScanItemNutrition } = await import('../src/features/vision/domain/pipeline/scanPortionHelpers');
    const riceStew = commonFoods.find(f => f.name === 'Rice and Stew')!;
    const riceKnowledge = mapCatalogFoodToKnowledge(riceStew);

    let confirmedScaled: any[] = [];
    activeRoot = createRoot(container);
    await act(async () => {
      activeRoot!.render(
        React.createElement(ResultsScreen, {
          result: {
            image: createSampleImage('gram-scale'),
            overallConfidence: 0.9,
            processingTimeMs: 150,
            status: 'OK',
            items: [
              {
                detectionId: 'g1',
                detectedLabel: riceStew.name,
                detectionConfidence: 0.9,
                intelligence: {
                  detectedName: riceStew.name,
                  normalizedName: riceStew.name.toLowerCase(),
                  category: 'MAIN_DISH',
                  regionalContext: 'cameroonian',
                  preparationMethod: 'stewed'
                },
                match: {
                  decision: 'HIGH_CONFIDENCE',
                  foodKnowledgeId: riceStew.id,
                  matchedName: riceStew.name,
                  matchConfidence: 0.94,
                  visionConfidence: 0.9,
                  matchType: 'EXACT_NAME',
                  fallbackSuggestions: []
                },
                estimatedPortion: {
                  estimatedWeight: null,
                  confidence: 0,
                  portionConfidenceLevel: 'unmeasured',
                  baseServingGrams: 400,
                  referenceServingGrams: null,
                  isConfirmed: false,
                  selectedPreset: 'custom',
                  portionDescription: 'Unmeasured',
                  errorMargin: null
                },
                foodKnowledge: riceKnowledge,
                nutritionStatus: 'matched'
              }
            ]
          } as any,
          onConfirm: (res: any) => {
            confirmedScaled = res?.items || [];
          },
          onRetake: () => {}
        })
      );
    });

    const getViewAnalysisBtn = () =>
      Array.from(container.querySelectorAll('button')).find(b =>
        /View Analysis/i.test(b.textContent || '')
      ) as HTMLButtonElement;
    assert.equal(getViewAnalysisBtn().disabled, true, 'Must block confirmation while portion is unmeasured');
    assert.equal(confirmedScaled.length, 0);

    const gramInput = container.querySelector('#scan-grams-0') as HTMLInputElement;
    assert.ok(gramInput, 'Custom gram input (#scan-grams-0) must render');
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype, 'value')?.set;
      setter?.call(gramInput, '250');
      const propsKey = Object.keys(gramInput).find(k => k.startsWith('__reactProps$'));
      if (propsKey && typeof (gramInput as any)[propsKey]?.onChange === 'function') {
        (gramInput as any)[propsKey].onChange({ target: gramInput, currentTarget: gramInput });
      }
    });

    // Must STILL require explicit per-item portion confirmation before View Analysis unlocks
    assert.equal(getViewAnalysisBtn().disabled, true, 'Typing grams alone must not bypass explicit portion confirmation');
    const confirmPortionBtn = Array.from(container.querySelectorAll('button')).find(b =>
      /250\s*g/i.test(b.textContent || '') && !/Small|Regular|Large/i.test(b.textContent || '')
    ) as HTMLButtonElement;
    assert.ok(confirmPortionBtn && !confirmPortionBtn.disabled, 'Explicit Confirm 250g portion button must enable');
    await act(async () => {
      confirmPortionBtn.click();
    });

    assert.equal(getViewAnalysisBtn().disabled, false, 'Confirmed custom gram portion must enable View Analysis');
    await act(async () => {
      getViewAnalysisBtn().click();
    });

    assert.equal(confirmedScaled.length, 1);
    assert.equal(confirmedScaled[0].estimatedPortion.estimatedWeight, 250);
    assert.equal(confirmedScaled[0].estimatedPortion.isConfirmed, true);
    const scaled = getScanItemNutrition(confirmedScaled[0]);
    assert.equal(scaled.valid, true, 'Confirmed 250g item must compute valid scaled nutrition');
    const expectedCals = Math.round((riceStew.calories * 250) / 400);
    assert.equal(
      Math.round(scaled.calories),
      expectedCals,
      'Custom gram portion must scale calories accurately from catalog serving weight'
    );

    await act(async () => {
      activeRoot!.unmount();
      activeRoot = null;
    });
  } finally {
    if (activeRoot) {
      await act(async () => {
        activeRoot!.unmount();
      });
    }
    CameraEngine.captureFromVideo = origCaptureFromVideo;
    restoreNavigator();
    (globalThis as any).window = prevWindow;
    (globalThis as any).document = prevDocument;
    (globalThis as any).localStorage = prevLocalStorage;
    (globalThis as any).HTMLElement = prevHTMLElement;
    (globalThis as any).HTMLInputElement = prevHTMLInputElement;
    (globalThis as any).Event = prevEvent;
  }
});


