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

    // Enforce cap at MAX_PENDING_SCANS (5)
    for (let i = 3; i <= 7; i++) {
      enqueuePendingScan('user-a', createSampleImage(`a${i}`));
    }
    const capped = loadPendingScans('user-a');
    assert.equal(capped.length, MAX_PENDING_SCANS);
    assert.ok(capped[0].image.image.includes('SAMPLE_a7'), 'Newest photo should be first');

    const removed = removePendingScan('user-a', capped[0].id);
    assert.equal(removed.length, MAX_PENDING_SCANS - 1);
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

    // Motion Auto-snap toggle rendered & toggles aria-pressed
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
