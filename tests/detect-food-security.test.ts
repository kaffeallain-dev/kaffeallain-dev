import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import type { AddressInfo } from 'node:net';
import { JSDOM } from 'jsdom';
import {
  createDetectFoodGuardMiddleware,
  createRequestAbortContext,
  payloadTooLargeErrorHandler,
  verifyInternalApiSecret
} from '../src/server/detectFoodGuards';
import { FoodDetectionEngine } from '../src/features/vision/domain/detection/FoodDetectionEngine';

test('1. verifyInternalApiSecret enforces timing-safe matching when configured and allows dev mode when unset', () => {
  assert.equal(verifyInternalApiSecret(undefined, undefined), true);
  assert.equal(verifyInternalApiSecret(undefined, ''), true);
  assert.equal(verifyInternalApiSecret(undefined, 'super-secret-token'), false);
  assert.equal(verifyInternalApiSecret('', 'super-secret-token'), false);
  assert.equal(verifyInternalApiSecret('wrong-secret', 'super-secret-token'), false);
  assert.equal(verifyInternalApiSecret('super-secret-token', 'super-secret-token'), true);
});

test('2. /api/detect-food Express guards return 401 on missing/invalid secret, 200 on valid secret, 413 on oversized payload, and 429 with Retry-After on rate limit', async () => {
  const SECRET = 'mboafit-test-internal-secret-99';
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '100kb' }));
  app.use(payloadTooLargeErrorHandler);

  const { middleware } = createDetectFoodGuardMiddleware({
    getExpectedSecret: () => SECRET,
    windowMs: 60_000,
    maxRequests: 2,
    maxImageBase64Chars: 500
  });

  app.post('/api/detect-food', middleware, (req, res) => {
    res.json({ ok: true, ip: req.ip, foods: [] });
  });

  const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });

  try {
    const { port } = server.address() as AddressInfo;
    const baseUrl = `http://127.0.0.1:${port}/api/detect-food`;

    // 1) Missing secret -> 401
    const resMissing = await fetch(baseUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ imageBase64: 'abc', mimeType: 'image/jpeg' })
    });
    assert.equal(resMissing.status, 401);
    const bodyMissing = await resMissing.json();
    assert.equal(bodyMissing.code, 'UNAUTHORIZED');

    // 2) Invalid secret -> 401
    const resInvalid = await fetch(baseUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-internal-api-secret': 'bad-secret'
      },
      body: JSON.stringify({ imageBase64: 'abc', mimeType: 'image/jpeg' })
    });
    assert.equal(resInvalid.status, 401);

    // 3) Valid secret (req 1 of 2 from IP A) -> 200
    const resOk1 = await fetch(baseUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-internal-api-secret': SECRET,
        'x-forwarded-for': '203.0.113.10'
      },
      body: JSON.stringify({ imageBase64: 'abc', mimeType: 'image/jpeg' })
    });
    assert.equal(resOk1.status, 200);

    // 4) Valid secret + oversized imageBase64 (req 2 of 2 from IP A) -> 413
    const resTooLarge = await fetch(baseUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-internal-api-secret': SECRET,
        'x-forwarded-for': '203.0.113.10'
      },
      body: JSON.stringify({ imageBase64: 'a'.repeat(600), mimeType: 'image/jpeg' })
    });
    assert.equal(resTooLarge.status, 413);
    const bodyTooLarge = await resTooLarge.json();
    assert.equal(bodyTooLarge.code, 'PAYLOAD_TOO_LARGE');

    // 5) 3rd request from IP A within window -> 429 with Retry-After header & JSON retryAfterSeconds
    const resRateLimited = await fetch(baseUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-internal-api-secret': SECRET,
        'x-forwarded-for': '203.0.113.10'
      },
      body: JSON.stringify({ imageBase64: 'abc', mimeType: 'image/jpeg' })
    });
    assert.equal(resRateLimited.status, 429);
    assert.ok(Number(resRateLimited.headers.get('retry-after')) >= 1);
    const bodyLimited = await resRateLimited.json();
    assert.equal(bodyLimited.code, 'RATE_LIMITED');
    assert.ok(bodyLimited.retryAfterSeconds >= 1);

    // 6) Different client IP (via X-Forwarded-For behind trust proxy) still succeeds -> 200
    const resOtherIp = await fetch(baseUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-internal-api-secret': SECRET,
        'x-forwarded-for': '198.51.100.25'
      },
      body: JSON.stringify({ imageBase64: 'abc', mimeType: 'image/jpeg' })
    });
    assert.equal(resOtherIp.status, 200);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test('3. FoodDetectionEngine returns calm inline errors for 429, 401, and offline states without retry-hanging', async () => {
  const origFetch = globalThis.fetch;
  const origNavDesc = Object.getOwnPropertyDescriptor(globalThis, 'navigator');

  try {
    // A. Offline short-circuit
    Object.defineProperty(globalThis, 'navigator', {
      value: { onLine: false },
      configurable: true,
      writable: true
    });
    let fetchCalls = 0;
    globalThis.fetch = (async () => {
      fetchCalls += 1;
      return new Response('{}', { status: 200 });
    }) as any;

    await assert.rejects(
      () =>
        FoodDetectionEngine.detect({
          imageUri: 'data:image/jpeg;base64,abc',
          base64Data: 'abc',
          imageWidth: 640,
          imageHeight: 480,
          maxRetries: 2
        }),
      (err: any) => {
        assert.ok(err.message.includes("You're offline"));
        assert.ok(err.message.includes('Quick Log'));
        return true;
      }
    );
    assert.equal(fetchCalls, 0, 'Offline scan must not invoke fetch or stall');

    // B. HTTP 429 rate-limit -> calm message immediately (1 attempt, no spin loop)
    Object.defineProperty(globalThis, 'navigator', {
      value: { onLine: true },
      configurable: true,
      writable: true
    });
    fetchCalls = 0;
    globalThis.fetch = (async () => {
      fetchCalls += 1;
      return new Response(JSON.stringify({ error: 'Rate limited', code: 'RATE_LIMITED' }), {
        status: 429,
        headers: { 'Content-Type': 'application/json' }
      });
    }) as any;

    await assert.rejects(
      () =>
        FoodDetectionEngine.detect({
          imageUri: 'data:image/jpeg;base64,abc',
          base64Data: 'abc',
          imageWidth: 640,
          imageHeight: 480,
          maxRetries: 2
        }),
      (err: any) => {
        assert.equal(err.statusCode, 429);
        assert.ok(err.message.includes('Too many scans right now'));
        assert.ok(err.message.includes('Quick Log'));
        return true;
      }
    );
    assert.equal(fetchCalls, 1, 'HTTP 429 should surface calm message immediately');

    // C. HTTP 401 unauthorized -> calm message immediately
    fetchCalls = 0;
    globalThis.fetch = (async () => {
      fetchCalls += 1;
      return new Response(JSON.stringify({ error: 'Unauthorized', code: 'UNAUTHORIZED' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' }
      });
    }) as any;

    await assert.rejects(
      () =>
        FoodDetectionEngine.detect({
          imageUri: 'data:image/jpeg;base64,abc',
          base64Data: 'abc',
          imageWidth: 640,
          imageHeight: 480,
          maxRetries: 2
        }),
      (err: any) => {
        assert.equal(err.statusCode, 401);
        assert.ok(err.message.includes('Quick Log'));
        return true;
      }
    );
    assert.equal(fetchCalls, 1, 'HTTP 401 must not retry');
  } finally {
    globalThis.fetch = origFetch;
    if (origNavDesc) {
      Object.defineProperty(globalThis, 'navigator', origNavDesc);
    } else {
      delete (globalThis as any).navigator;
    }
  }
});

test('4. DashboardView offline banner renders calm message with direct Quick Log button and isolates profile prompt dismissal by owner', async () => {
  const dom = new JSDOM('<!DOCTYPE html><html><body><div id="root"></div></body></html>', {
    url: 'http://localhost:3000/'
  });
  dom.window.localStorage.setItem('mboafit_lang', 'en');
  // Dismiss prompt ONLY for guest
  dom.window.localStorage.setItem('mboafit_profile_prompt_dismissed_g_guest', 'true');

  (dom.window as any).matchMedia = () => ({
    matches: true,
    media: '',
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false
  });

  const origWindow = globalThis.window;
  const origDocument = globalThis.document;
  const origLocalStorage = globalThis.localStorage;
  const origHTMLElement = globalThis.HTMLElement;
  const origHTMLButtonElement = globalThis.HTMLButtonElement;
  const origCustomEvent = globalThis.CustomEvent;
  const origNavDesc = Object.getOwnPropertyDescriptor(globalThis, 'navigator');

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

  try {
    const React = await import('react');
    const ReactDOMClient = await import('react-dom/client');
    const { act } = React;
    const { default: DashboardView } = await import('../src/views/DashboardView');
    const { DataContext } = await import('../src/context/DataContext');
    const { AuthContext } = await import('../src/context/AuthContext');

    let quickLogClicked = false;
    const container = dom.window.document.getElementById('root')!;
    const root = ReactDOMClient.createRoot(container);

    // Signed-in UID should NOT inherit guest's dismissed prompt flag
    await act(async () => {
      root.render(
        React.createElement(
          AuthContext.Provider,
          {
            value: {
              user: { uid: 'uid-alice' },
              loading: false,
              signInWithGoogle: async () => {},
              signOut: async () => {}
            } as any
          },
          React.createElement(
            DataContext.Provider,
            {
              value: {
                settings: { id: 'u_alice', dailyGoal: 2000, profile: {} },
                selectedDate: new Date(),
                setSelectedDate: () => {},
                selectedDateConsumptions: [],
                allConsumptions: [],
                customFoods: [],
                isLoading: false
              } as any
            },
            React.createElement(DashboardView, {
              isOnline: false,
              onLogFood: () => {
                quickLogClicked = true;
              },
              onOpenSettings: () => {},
              onOpenOnboarding: () => {}
            })
          )
        )
      );
    });

    const offlineBanner = container.querySelector('[data-testid="dashboard-offline-status"]');
    assert.ok(offlineBanner, 'Offline banner must render when isOnline=false');
    assert.ok(
      offlineBanner.textContent?.includes("You're offline — meals are saved on this device and Quick Log still works")
    );

    const quickLogBtn = container.querySelector('[data-testid="offline-quick-log-btn"]') as HTMLButtonElement;
    assert.ok(quickLogBtn, 'Offline banner must include direct Quick Log button');
    await act(async () => {
      quickLogBtn.click();
    });
    assert.equal(quickLogClicked, true, 'Clicking Quick Log button in offline banner must open Quick Log');

    // Profile prompt must still be visible for signed-in uid-alice even though guest dismissed it
    assert.ok(
      container.textContent?.includes('Complete your profile'),
      'Signed-in user must not inherit Guest prompt dismissal state'
    );

    await act(async () => {
      root.unmount();
    });
  } finally {
    globalThis.window = origWindow;
    globalThis.document = origDocument;
    globalThis.localStorage = origLocalStorage;
    globalThis.HTMLElement = origHTMLElement;
    globalThis.HTMLButtonElement = origHTMLButtonElement;
    globalThis.CustomEvent = origCustomEvent;
    if (origNavDesc) {
      Object.defineProperty(globalThis, 'navigator', origNavDesc);
    } else {
      delete (globalThis as any).navigator;
    }
    delete (globalThis as any).IS_REACT_ACT_ENVIRONMENT;
  }
});

test('5. createRequestAbortContext never prematurely aborts Express JSON POST handlers in Node 22, while still aborting on timeout and true client disconnect', async () => {
  const app = express();
  app.use(express.json({ limit: '64kb' }));

  let disconnectSignalAborted = false;

  app.post('/api/test-ok', async (_req, res) => {
    const abortCtx = createRequestAbortContext(res, 2_000);
    try {
      await new Promise((resolve) => setTimeout(resolve, 60));
      res.json({ aborted: abortCtx.signal.aborted, didTimeout: abortCtx.didTimeout() });
    } finally {
      abortCtx.cleanup();
    }
  });

  app.post('/api/test-timeout', async (_req, res) => {
    const abortCtx = createRequestAbortContext(res, 40);
    try {
      await new Promise((resolve) => setTimeout(resolve, 120));
      if (abortCtx.signal.aborted) {
        res.status(504).json({ code: 'TIMEOUT', didTimeout: abortCtx.didTimeout() });
        return;
      }
      res.json({ ok: true });
    } finally {
      abortCtx.cleanup();
    }
  });

  app.post('/api/test-disconnect', async (_req, res) => {
    const abortCtx = createRequestAbortContext(res, 5_000);
    abortCtx.signal.addEventListener('abort', () => {
      disconnectSignalAborted = true;
    });
    try {
      await new Promise((resolve) => setTimeout(resolve, 250));
      if (!res.writableEnded) {
        res.json({ ok: true });
      }
    } finally {
      abortCtx.cleanup();
    }
  });

  const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });

  try {
    const { port } = server.address() as AddressInfo;

    // 1) Normal POST JSON request completes cleanly without spurious abort
    const okRes = await fetch(`http://127.0.0.1:${port}/api/test-ok`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ imageBase64: 'abc123' })
    });
    assert.equal(okRes.status, 200);
    assert.deepEqual(await okRes.json(), { aborted: false, didTimeout: false });

    // 2) Real timeout still triggers abort and 504
    const timeoutRes = await fetch(`http://127.0.0.1:${port}/api/test-timeout`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ imageBase64: 'abc123' })
    });
    assert.equal(timeoutRes.status, 504);
    assert.deepEqual(await timeoutRes.json(), { code: 'TIMEOUT', didTimeout: true });

    // 3) True client disconnect mid-flight still triggers abort on res close
    const clientAbort = new AbortController();
    setTimeout(() => clientAbort.abort(), 40);
    await assert.rejects(
      fetch(`http://127.0.0.1:${port}/api/test-disconnect`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ imageBase64: 'abc123' }),
        signal: clientAbort.signal
      })
    );
    await new Promise((resolve) => setTimeout(resolve, 60));
    assert.equal(disconnectSignalAborted, true, 'Mid-flight client disconnect should abort server signal');
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

