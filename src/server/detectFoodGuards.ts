import crypto from "crypto";
import type { Request, Response, NextFunction } from "express";

export const DEFAULT_RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000; // 10 minutes
export const DEFAULT_MAX_REQUESTS_PER_WINDOW = 15; // 15 scans per 10 min per IP
export const MAX_DETECT_FOOD_JSON_LIMIT = "8mb";
export const MAX_IMAGE_BASE64_CHARS = 7 * 1024 * 1024; // ~5.25 MB raw image

/**
 * Constant-time secret check for x-internal-api-secret.
 * Hashes both values with SHA-256 first so crypto.timingSafeEqual always compares
 * fixed 32-byte buffers without leaking secret length.
 */
export function verifyInternalApiSecret(
  providedHeader: string | string[] | undefined,
  expectedSecret: string | undefined
): boolean {
  const expected = typeof expectedSecret === "string" ? expectedSecret.trim() : "";
  if (!expected) {
    // Secret enforcement is active only when INTERNAL_API_SECRET is configured
    return true;
  }

  const providedRaw = Array.isArray(providedHeader) ? providedHeader[0] : providedHeader;
  const provided = typeof providedRaw === "string" ? providedRaw.trim() : "";
  if (!provided) {
    return false;
  }

  const expectedDigest = crypto.createHash("sha256").update(expected, "utf8").digest();
  const providedDigest = crypto.createHash("sha256").update(provided, "utf8").digest();
  return crypto.timingSafeEqual(expectedDigest, providedDigest);
}

export interface RateLimitCheckResult {
  allowed: boolean;
  retryAfterSeconds?: number;
  remaining: number;
}

export interface IpRateLimiter {
  check(clientKey: string, nowMs?: number): RateLimitCheckResult;
  reset(): void;
}

export function createIpRateLimiter(options?: {
  windowMs?: number;
  maxRequests?: number;
}): IpRateLimiter {
  const windowMs = options?.windowMs ?? DEFAULT_RATE_LIMIT_WINDOW_MS;
  const maxRequests = options?.maxRequests ?? DEFAULT_MAX_REQUESTS_PER_WINDOW;
  const buckets = new Map<string, number[]>();
  const bucketKeySalt = crypto.randomBytes(16);
  let lastSweepMs = 0;

  function hashClientKey(rawKey: string): string {
    return crypto.createHmac("sha256", bucketKeySalt).update(rawKey, "utf8").digest("hex");
  }

  function pruneExpired(now: number) {
    lastSweepMs = now;
    for (const [key, timestamps] of buckets.entries()) {
      const active = timestamps.filter((t) => now - t < windowMs);
      if (active.length === 0) {
        buckets.delete(key);
      } else {
        buckets.set(key, active);
      }
    }
  }

  function pruneIfNeeded(now: number) {
    if (buckets.size === 0) return;
    if (buckets.size > 5000 || now - lastSweepMs >= windowMs) {
      pruneExpired(now);
    }
    if (buckets.size > 5000) {
      for (const key of buckets.keys()) {
        if (buckets.size <= 5000) break;
        buckets.delete(key);
      }
    }
  }

  const sweepIntervalMs = Math.max(1000, Math.min(windowMs, 5 * 60 * 1000));
  const sweepTimer = setInterval(() => {
    if (buckets.size > 0) {
      pruneExpired(Date.now());
    }
  }, sweepIntervalMs);
  sweepTimer.unref?.();

  return {
    check(clientKey: string, nowMs: number = Date.now()): RateLimitCheckResult {
      pruneIfNeeded(nowMs);
      const rawKey = clientKey && clientKey.trim().length > 0 ? clientKey.trim() : "unknown";
      const safeKey = hashClientKey(rawKey);
      const existing = buckets.get(safeKey) || [];
      const valid = existing.filter((t) => nowMs - t < windowMs);

      if (valid.length >= maxRequests) {
        const oldest = valid[0];
        const retryAfterSeconds = Math.max(1, Math.ceil((oldest + windowMs - nowMs) / 1000));
        buckets.set(safeKey, valid);
        return { allowed: false, retryAfterSeconds, remaining: 0 };
      }

      valid.push(nowMs);
      buckets.set(safeKey, valid);
      return {
        allowed: true,
        remaining: Math.max(0, maxRequests - valid.length)
      };
    },
    reset() {
      buckets.clear();
    }
  };
}

export function resolveClientIp(req: Request): string {
  // With app.set('trust proxy', 1), Express populates req.ip safely from the proxy hop
  if (typeof req.ip === "string" && req.ip.trim().length > 0) {
    return req.ip.trim();
  }
  return req.socket?.remoteAddress || "unknown";
}

export function createDetectFoodGuardMiddleware(options?: {
  getExpectedSecret?: () => string | undefined;
  windowMs?: number;
  maxRequests?: number;
  maxImageBase64Chars?: number;
}) {
  const getExpectedSecret = options?.getExpectedSecret ?? (() => process.env.INTERNAL_API_SECRET);
  const limiter = createIpRateLimiter({
    windowMs: options?.windowMs,
    maxRequests: options?.maxRequests
  });
  const maxChars = options?.maxImageBase64Chars ?? MAX_IMAGE_BASE64_CHARS;

  const middleware = (req: Request, res: Response, next: NextFunction) => {
    const expectedSecret = getExpectedSecret();
    if (!verifyInternalApiSecret(req.headers["x-internal-api-secret"], expectedSecret)) {
      return res.status(401).json({
        error: "Unauthorized food scan request. Please use Quick Log.",
        code: "UNAUTHORIZED",
        retryable: false
      });
    }

    const clientIp = resolveClientIp(req);
    const limitCheck = limiter.check(clientIp);
    if (!limitCheck.allowed) {
      const retryAfterSeconds = limitCheck.retryAfterSeconds ?? 60;
      res.setHeader("Retry-After", String(retryAfterSeconds));
      return res.status(429).json({
        error: "Too many scans right now—please wait a moment or use Quick Log.",
        code: "RATE_LIMITED",
        retryAfterSeconds,
        retryable: true
      });
    }

    const imageBase64 = req.body?.imageBase64;
    if (typeof imageBase64 === "string" && imageBase64.length > maxChars) {
      return res.status(413).json({
        error: "Photo is too large to analyze. Please retake or use Quick Log.",
        code: "PAYLOAD_TOO_LARGE",
        retryable: false
      });
    }

    return next();
  };

  return { middleware, limiter };
}

export function payloadTooLargeErrorHandler(
  err: any,
  _req: Request,
  res: Response,
  next: NextFunction
) {
  if (err && (err.type === "entity.too.large" || err.status === 413 || err.statusCode === 413)) {
    return res.status(413).json({
      error: "Photo is too large to analyze. Please retake or use Quick Log.",
      code: "PAYLOAD_TOO_LARGE",
      retryable: false
    });
  }
  return next(err);
}

/**
 * Creates a request-scoped AbortController tied to a timeout and premature client
 * disconnect on `res` (NOT `req`, because in Node 18+/22+ `req` emits 'close' as soon
 * as `express.json()` finishes reading the POST body while the response is still pending).
 */
export function createRequestAbortContext(res: Response, timeoutMs: number) {
  const controller = new AbortController();
  let timedOut = false;

  const timeoutHandle = setTimeout(() => {
    timedOut = true;
    controller.abort(new Error("Request timed out"));
  }, timeoutMs);

  const onResponseClose = () => {
    if (!res.writableEnded) {
      controller.abort(new Error("Client disconnected"));
    }
  };
  res.on("close", onResponseClose);

  return {
    controller,
    signal: controller.signal,
    didTimeout: () => timedOut,
    cleanup: () => {
      clearTimeout(timeoutHandle);
      res.off("close", onResponseClose);
    }
  };
}

