import "dotenv/config";
import crypto from "node:crypto";
import express from "express";
import path from "path";
import { GoogleGenAI, MediaResolution, ThinkingLevel, Type } from "@google/genai";
import {
  extractGroundingSources,
  parseJsonObjectFromText,
  sanitizeGroundedFoodLookup,
  sanitizeMenuScanPayload,
  sanitizeNutritionLabelPayload,
  sanitizeParsedMealText,
  sanitizeUserHint,
  sanitizeVisualQaAnswer
} from "./src/server/googleVisualHelpers";
import {
  MAX_DETECT_FOOD_JSON_LIMIT,
  createDetectFoodGuardMiddleware,
  createIpRateLimiter,
  createRequestAbortContext,
  payloadTooLargeErrorHandler,
  resolveClientIp,
  verifyInternalApiSecret
} from "./src/server/detectFoodGuards";
import { commonFoods } from "./src/data/foodDatabase";
import { buildDetectFoodPayload } from "./src/server/detectFoodCatalogMatcher";
import {
  BoundedTtlCache,
  sanitizeCoachRequestPayload,
  validateAiCoachOutput,
  type ValidatedAiCoachResponse
} from "./src/server/nutritionCoachGuards";
import {
  BetaTesterSlotStore,
  DEFAULT_BETA_SLOT_LIMIT,
  MBOAFIT_PRO_PLANS,
  isLivePaymentGatewayConfigured,
  validateCheckoutRequest
} from "./src/server/billingStore";
import {
  createFirebaseTokenVerifier,
  extractBearerTokenFromRequest,
  isOwnerAccount,
  parseOwnerConfig
} from "./src/server/firebaseAuthVerifier";

function shouldFallbackModel(err: any): boolean {
  const msg = String(err?.message || "");
  const status = err?.status ?? err?.statusCode;
  return (
    status === 429 ||
    status === 500 ||
    status === 503 ||
    status === 504 ||
    status === 404 ||
    msg.includes("429") ||
    msg.includes("500") ||
    msg.includes("503") ||
    msg.includes("504") ||
    msg.includes("404") ||
    msg.includes("UNAVAILABLE") ||
    msg.includes("overloaded") ||
    msg.includes("DEADLINE_EXCEEDED") ||
    msg.includes("NOT_FOUND")
  );
}

function isAbortError(err: any): boolean {
  return Boolean(
    err &&
      (err.name === "AbortError" ||
        String(err.message || "").toLowerCase().includes("aborted"))
  );
}

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.disable("x-powered-by");
  app.set("trust proxy", 1);

  // Baseline security headers
  app.use((req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    res.setHeader("X-Frame-Options", "SAMEORIGIN");
    res.setHeader("Permissions-Policy", "camera=(self), microphone=(self), geolocation=()");
    res.setHeader("Cross-Origin-Opener-Policy", "same-origin-allow-popups");
    if (req.secure || req.headers["x-forwarded-proto"] === "https") {
      res.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
    }
    if (process.env.NODE_ENV === "production") {
      res.setHeader(
        "Content-Security-Policy",
        "default-src 'self'; base-uri 'self'; object-src 'none'; frame-ancestors 'self'; script-src 'self' https://apis.google.com https://www.gstatic.com; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https://lh3.googleusercontent.com; font-src 'self' data:; connect-src 'self' https://*.googleapis.com https://*.firebaseio.com https://*.firebaseapp.com wss://*.firebaseio.com https://identitytoolkit.googleapis.com https://securetoken.googleapis.com; frame-src 'self' https://lyrical-crossing-h7854.firebaseapp.com https://accounts.google.com; manifest-src 'self'; worker-src 'self'"
      );
    }
    next();
  });

  // Cloud Run / load balancer healthcheck
  app.get("/healthz", (_req, res) => {
    res.json({ ok: true, status: "healthy" });
  });

  const detectFoodJson = express.json({ limit: MAX_DETECT_FOOD_JSON_LIMIT });
  const smallJson = express.json({ limit: "64kb" });

  let cachedAiClient: { key: string; client: GoogleGenAI } | null = null;
  const getAiClient = (apiKey: string): GoogleGenAI => {
    if (cachedAiClient && cachedAiClient.key === apiKey) {
      return cachedAiClient.client;
    }
    const client = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build"
        }
      }
    });
    cachedAiClient = { key: apiKey, client };
    return client;
  };

  const primaryModel = (process.env.GEMINI_PRIMARY_MODEL || "gemini-4-hydrogen").trim() || "gemini-4-hydrogen";
  const fallbackModel = (process.env.GEMINI_FALLBACK_MODEL || "gemini-3.5-flash-lite").trim() || "gemini-3.5-flash-lite";
  let primaryCooldownUntil = 0;
  let googleSearchCooldownUntil = 0;
  const PRIMARY_COOLDOWN_MS = 180_000;
  const GOOGLE_SEARCH_COOLDOWN_MS = 300_000;

  const generateWithModelFallback = async (
    ai: GoogleGenAI,
    contents: any,
    primaryConfig: Record<string, any>,
    fallbackConfig?: Record<string, any>,
    abortSignal?: AbortSignal,
    primaryTimeoutMs: number = 6_500
  ): Promise<{ response: any; modelUsed: string }> => {
    const canFallback = fallbackModel !== primaryModel;
    if (canFallback && Date.now() < primaryCooldownUntil) {
      const response = await ai.models.generateContent({
        model: fallbackModel,
        contents,
        config: {
          ...(fallbackConfig || primaryConfig),
          ...(abortSignal ? { abortSignal } : {})
        }
      });
      return { response, modelUsed: fallbackModel };
    }
    let primaryController: AbortController | null = null;
    let primaryTimer: ReturnType<typeof setTimeout> | null = null;
    let primaryTimedOut = false;
    const onParentAbort = () => primaryController?.abort(abortSignal?.reason);

    if (canFallback && primaryTimeoutMs && primaryTimeoutMs > 0) {
      primaryController = new AbortController();
      if (abortSignal?.aborted) {
        primaryController.abort(abortSignal.reason);
      } else {
        abortSignal?.addEventListener("abort", onParentAbort, { once: true });
        primaryTimer = setTimeout(() => {
          primaryTimedOut = true;
          primaryController?.abort(new Error("Primary model attempt timed out"));
        }, primaryTimeoutMs);
      }
    }

    const activePrimarySignal = primaryController?.signal ?? abortSignal;

    try {
      const response = await ai.models.generateContent({
        model: primaryModel,
        contents,
        config: {
          ...primaryConfig,
          ...(activePrimarySignal ? { abortSignal: activePrimarySignal } : {})
        }
      });
      return { response, modelUsed: primaryModel };
    } catch (err: any) {
      if (
        !abortSignal?.aborted &&
        canFallback &&
        (primaryTimedOut || shouldFallbackModel(err))
      ) {
        primaryCooldownUntil = Date.now() + PRIMARY_COOLDOWN_MS;
        const response = await ai.models.generateContent({
          model: fallbackModel,
          contents,
          config: {
            ...(fallbackConfig || primaryConfig),
            ...(abortSignal ? { abortSignal } : {})
          }
        });
        return { response, modelUsed: fallbackModel };
      }
      throw err;
    } finally {
      if (primaryTimer) clearTimeout(primaryTimer);
      if (primaryController) {
        abortSignal?.removeEventListener("abort", onParentAbort);
      }
    }
  };

  const validateBase64ImageInput = (
    rawBase64: unknown,
    mimeType: unknown
  ): { ok: true; data: string; mimeType: string } | { ok: false; status: number; code: string; error: string } => {
    if (!rawBase64 || typeof rawBase64 !== "string") {
      return {
        ok: false,
        status: 400,
        code: "MISSING_IMAGE",
        error: "Missing image data for visual analysis."
      };
    }
    const stripped = rawBase64.replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/, "").trim();
    if (!stripped || !/^[A-Za-z0-9+/=]+$/.test(stripped)) {
      return {
        ok: false,
        status: 400,
        code: "INVALID_IMAGE",
        error: "Invalid image data format for visual analysis."
      };
    }
    const allowedMimeTypes = new Set(["image/jpeg", "image/png", "image/webp"]);
    const safeMimeType =
      typeof mimeType === "string" && allowedMimeTypes.has(mimeType)
        ? mimeType
        : "image/jpeg";
    return { ok: true, data: stripped, mimeType: safeMimeType };
  };

  // Dedicated rate limiters per endpoint family
  const { middleware: detectFoodGuard } = createDetectFoodGuardMiddleware({
    getExpectedSecret: () => process.env.INTERNAL_API_SECRET,
    windowMs: 10 * 60 * 1000,
    maxRequests: 15
  });
  const { middleware: visualToolsGuard } = createDetectFoodGuardMiddleware({
    getExpectedSecret: () => process.env.INTERNAL_API_SECRET,
    windowMs: 10 * 60 * 1000,
    maxRequests: 20
  });
  const { middleware: groundedSearchGuard } = createDetectFoodGuardMiddleware({
    getExpectedSecret: () => process.env.INTERNAL_API_SECRET,
    windowMs: 10 * 60 * 1000,
    maxRequests: 20,
    maxImageBase64Chars: 64 * 1024
  });
  const { middleware: nutritionCoachGuard } = createDetectFoodGuardMiddleware({
    getExpectedSecret: () => process.env.INTERNAL_API_SECRET,
    windowMs: 10 * 60 * 1000,
    maxRequests: 20,
    maxImageBase64Chars: 64 * 1024
  });
  const billingRateLimiter = createIpRateLimiter({
    windowMs: 15 * 60 * 1000,
    maxRequests: 40
  });
  const claimRateLimiter = createIpRateLimiter({
    windowMs: 15 * 60 * 1000,
    maxRequests: 15
  });
  const barcodeRateLimiter = createIpRateLimiter({
    windowMs: 10 * 60 * 1000,
    maxRequests: 40
  });

  const firebaseVerifier = createFirebaseTokenVerifier({
    projectId: process.env.FIREBASE_PROJECT_ID || "lyrical-crossing-h7854"
  });
  const ownerConfig = parseOwnerConfig(process.env);

  const configuredSlotLimit = Number(process.env.MBOAFIT_BETA_SLOTS);
  const betaSlotStore = new BetaTesterSlotStore({
    maxSlots:
      Number.isFinite(configuredSlotLimit) && configuredSlotLimit > 0
        ? configuredSlotLimit
        : DEFAULT_BETA_SLOT_LIMIT
  });

  const detectFoodCache = new BoundedTtlCache<any>(3 * 60 * 1000, 100);
  const detectFoodInFlight = new Map<string, Promise<any>>();

  // --- Food Vision Detection Endpoint ---
  app.post(
    "/api/detect-food",
    detectFoodJson,
    payloadTooLargeErrorHandler,
    detectFoodGuard,
    async (req, res) => {
      const abortCtx = createRequestAbortContext(res, 35_000);
      const requestController = abortCtx.controller;

      try {
        const { imageBase64: rawBase64, mimeType, userHint: rawUserHint } = req.body || {};
        const userHint = sanitizeUserHint(rawUserHint);

        if (!rawBase64 || typeof rawBase64 !== "string") {
          return res.status(400).json({
            error: "Missing image data for food analysis.",
            code: "MISSING_IMAGE",
            retryable: false
          });
        }

        const stripped = rawBase64.replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/, "").trim();
        if (!stripped || !/^[A-Za-z0-9+/=]+$/.test(stripped)) {
          return res.status(400).json({
            error: "Invalid image data format for food analysis.",
            code: "INVALID_IMAGE",
            retryable: false
          });
        }

        const allowedMimeTypes = new Set(["image/jpeg", "image/png", "image/webp"]);
        const safeMimeType =
          typeof mimeType === "string" && allowedMimeTypes.has(mimeType)
            ? mimeType
            : "image/jpeg";

        const apiKey = process.env.GEMINI_API_KEY;
        if (!apiKey) {
          return res.status(503).json({
            error: "Food recognition service is not configured on the server. Please log your meal manually.",
            code: "SERVICE_UNCONFIGURED",
            retryable: false
          });
        }

        const cacheKey = crypto
          .createHash("sha256")
          .update(`${safeMimeType}:${userHint}:${stripped}`)
          .digest("hex");

        const cachedPayload = detectFoodCache.get(cacheKey);
        if (cachedPayload) {
          return res.json(cachedPayload);
        }

        const existingTask = detectFoodInFlight.get(cacheKey);
        if (existingTask) {
          const dedupedPayload = await existingTask;
          return res.json(dedupedPayload);
        }

        const ai = getAiClient(apiKey);
        const promptText = `Analyze this image carefully to identify ALL clearly visible foods, packaged beverages, beers, snacks, and cooking ingredients/add-ons.
Rules:
- Recognize ALL edible and drinkable categories:
  1) Everyday & Cameroonian / West & Central African dishes (e.g., "ndolé", "eru", "water fufu", "koki beans", "rice and beans", "rice and stew", "jollof rice", "plantain", "puff puff", "grilled fish", "soya", "indomie and egg", "achu").
  2) Packaged beverages, soft drinks, beers, juices, hot drinks & water (e.g., "Coca-Cola", "Coca-Cola Zero", "Top Grenadine", "Top Ananas", "Fanta", "Sprite", "Planet", "Djino", "Vimto", "Malta Guinness", "Guinness Foreign Extra Stout", "33 Export", "Castel Beer", "Mutzig", "Beaufort Lager", "Kadji Beer", "Isenbeck", "Foléré", "Ginger Juice", "Palm Wine", "Bottled Water", "Milo"). Include container format when visible (e.g. "330ml can", "500ml bottle", "650ml bottle", "1 glass").
  3) Snacks & single cooking ingredients/add-ons (e.g., "palm oil", "vegetable oil", "mayonnaise", "ketchup", "pepper sauce", "boiled egg", "fried egg", "avocado", "roasted peanuts", "baguette bread", "butter", "sardines in oil", "chin-chin", "biscuits", "yogurt").
- Multi-item detection: if a photo shows a plate of food AND a bottle/can of drink (or an add-on like egg/avocado), list EACH visible item separately in the foods array.
- NEVER fabricate exact gram weights from pixels. Use standard container or local portion labels only (e.g., "330ml can", "500ml bottle", "650ml bottle", "1 glass (250ml)", "1 tbsp", "1 egg", "1 serving").
- Provide reasonable standard catalogue-range nutrition estimates (estimatedCalories, estimatedProtein, estimatedCarbs, estimatedFat) for one standard serving in case an item is not yet in the local catalogue.
- Spatial understanding: for each clearly visible item, include box_2d as [y_min, x_min, y_max, x_max] normalized to 0..1000 (origin top-left).
- Also include cookingStyle (short phrase like "Stewed", "Fried", "Grilled", "Boiled", "Steamed", "Beverage") and visibleIngredients (up to 4 short clearly visible components).
- Do NOT guess items that are not clearly visible.
- If the image contains NO food, drink, or edible ingredient at all (e.g., empty surface, person, non-food object, or unusable blur), return an empty array: { "foods": [] }.${userHint ? `\n- User context hint: "${userHint}" — use this only to disambiguate visible items/preparation; never invent items not visible.` : ""}

Return JSON matching the schema.`;

        const requestContents = {
          parts: [
            {
              inlineData: {
                data: stripped,
                mimeType: safeMimeType
              }
            },
            {
              text: promptText
            }
          ]
        };

        const responseSchema = {
          type: Type.OBJECT,
          properties: {
            foods: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  detectedName: { type: Type.STRING },
                  confidence: { type: Type.NUMBER },
                  estimatedAreaPercentage: { type: Type.NUMBER },
                  category: { type: Type.STRING },
                  suggestedPortionLabel: { type: Type.STRING },
                  estimatedCalories: { type: Type.NUMBER },
                  estimatedProtein: { type: Type.NUMBER },
                  estimatedCarbs: { type: Type.NUMBER },
                  estimatedFat: { type: Type.NUMBER },
                  box_2d: {
                    type: Type.ARRAY,
                    items: { type: Type.NUMBER }
                  },
                  cookingStyle: { type: Type.STRING },
                  visibleIngredients: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING }
                  }
                },
                required: ["detectedName", "confidence", "estimatedAreaPercentage", "category"]
              }
            }
          },
          required: ["foods"]
        };

        const runInference = async () => {
          const { response, modelUsed } = await generateWithModelFallback(
            ai,
            requestContents,
            {
              thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
              mediaResolution: MediaResolution.MEDIA_RESOLUTION_MEDIUM,
              maxOutputTokens: 1280,
              responseMimeType: "application/json",
              responseSchema
            },
            {
              maxOutputTokens: 1280,
              responseMimeType: "application/json",
              responseSchema
            },
            requestController.signal,
            22_000
          );

          let json: any;
          try {
            json = JSON.parse(response.text || "");
          } catch {
            const parseErr: any = new Error("INVALID_AI_RESPONSE");
            parseErr.code = "INVALID_AI_RESPONSE";
            throw parseErr;
          }

          if (!json || !Array.isArray(json.foods)) {
            const shapeErr: any = new Error("INVALID_AI_FORMAT");
            shapeErr.code = "INVALID_AI_FORMAT";
            throw shapeErr;
          }

          const payload = {
            ...buildDetectFoodPayload(json.foods, commonFoods),
            modelUsed
          };
          detectFoodCache.set(cacheKey, payload);
          return payload;
        };

        const task = runInference();
        detectFoodInFlight.set(cacheKey, task);
        try {
          const payload = await task;
          if (res.writableEnded) return;
          return res.json(payload);
        } finally {
          detectFoodInFlight.delete(cacheKey);
        }
      } catch (error: any) {
        if (res.writableEnded) return;
        if (error?.code === "INVALID_AI_RESPONSE") {
          return res.status(502).json({
            error: "Food recognition returned an unreadable response. Please retry or log your meal manually.",
            code: "INVALID_AI_RESPONSE",
            retryable: true
          });
        }
        if (error?.code === "INVALID_AI_FORMAT") {
          return res.status(502).json({
            error: "Food recognition returned an unexpected format. Please retry or log your meal manually.",
            code: "INVALID_AI_RESPONSE",
            retryable: true
          });
        }
        if (isAbortError(error) || requestController.signal.aborted) {
          return res.status(504).json({
            error: "Food recognition timed out. Please retry or log your meal manually.",
            code: "TIMEOUT",
            retryable: true
          });
        }
        console.error("Food detection error:", {
          status: error?.status ?? error?.statusCode ?? null,
          code: error?.code ?? error?.name ?? "UNKNOWN"
        });
        const status = error?.status ?? error?.statusCode;
        const msg = String(error?.message || "Food recognition service error.");
        if (status === 429 || msg.includes("429") || msg.includes("RESOURCE_EXHAUSTED")) {
          return res.status(429).json({
            error: "Food recognition is temporarily busy. Please try again shortly or log your meal manually.",
            code: "QUOTA_EXCEEDED",
            retryable: true
          });
        }
        if (status === 503 || msg.includes("503") || msg.includes("UNAVAILABLE")) {
          return res.status(503).json({
            error: "Food recognition service is temporarily unavailable. Please retry or log your meal manually.",
            code: "SERVICE_UNAVAILABLE",
            retryable: true
          });
        }
        return res.status(500).json({
          error: "Unable to analyze this photo right now. Please retry or log your meal manually.",
          code: "DETECTION_FAILED",
          retryable: true
        });
      } finally {
        abortCtx.cleanup();
      }
    }
  );

  // --- AI Nutrition Coach Endpoint ---
  const nutritionCoachCache = new BoundedTtlCache<ValidatedAiCoachResponse>(5 * 60 * 1000, 200);
  const nutritionCoachInFlight = new Map<string, Promise<ValidatedAiCoachResponse | null>>();

  app.post(
    "/api/nutrition-coach",
    smallJson,
    payloadTooLargeErrorHandler,
    nutritionCoachGuard,
    async (req, res) => {
      const abortCtx = createRequestAbortContext(res, 24_000);
      const requestController = abortCtx.controller;

      try {
        if (process.env.MBOAFIT_ENFORCE_PRO_COACH === "true") {
          const bearer = extractBearerTokenFromRequest(req);
          const verified = bearer ? await firebaseVerifier.verifyIdToken(bearer) : null;
          if (!verified || verified.isAnonymous) {
            return res.status(401).json({ error: "Sign in with PRO access required.", code: "UNAUTHORIZED" });
          }
          const isOwner = isOwnerAccount(verified, ownerConfig);
          const status = betaSlotStore.getStatus(verified.uid, process.env, {
            verifiedEmail: verified.email,
            emailVerified: verified.emailVerified,
            isOwner
          });
          if (!status.isPro) {
            return res.status(403).json({ error: "MboaFit PRO is required for AI coaching.", code: "PRO_REQUIRED" });
          }
        }

        const sanitized = sanitizeCoachRequestPayload(req.body, commonFoods);
        if (!("payload" in sanitized)) {
          return res.status(400).json({ error: sanitized.error, code: "INVALID_REQUEST" });
        }
        const { payload } = sanitized;

        const cacheKey = JSON.stringify(payload);
        const cached = nutritionCoachCache.get(cacheKey);
        if (cached) {
          return res.json(cached);
        }

        const apiKey = process.env.GEMINI_API_KEY;
        if (!apiKey) {
          return res.status(503).json({
            error: "AI coaching narration is not configured on this server.",
            code: "SERVICE_UNCONFIGURED"
          });
        }

        const existingPromise = nutritionCoachInFlight.get(cacheKey);
        if (existingPromise) {
          const deduped = await existingPromise;
          if (deduped) return res.json(deduped);
          return res.status(502).json({ error: "Coaching narration unavailable.", code: "INVALID_AI_RESPONSE" });
        }

        const allowedIds = new Set(payload.allowedFoods.map(f => f.id));

        const task = (async (): Promise<ValidatedAiCoachResponse | null> => {
          const ai = getAiClient(apiKey);
          const langName = payload.lang === "fr" ? "French (Cameroonian everyday tone)" : "English (Cameroonian everyday tone)";
          const prompt = `You are MboaFit's friendly Cameroonian nutrition companion.
Rewrite the deterministic observation below into warm, concise, practical everyday coaching in ${langName}.
STRICT RULES:
- Never invent numbers, calories, or unlogged meals.
- Never claim unlogged days are 0 kcal or assume meals were skipped.
- Never make medical diagnoses or suggest extreme restriction.
- If you suggest a dish, ONLY pick an ID from allowedFoods (or omit recommendedFoodId).
- Keep each field to 1 short, clear sentence (max 190 chars).

Context JSON:
${JSON.stringify(payload)}`;

          const responseSchema = {
            type: Type.OBJECT,
            properties: {
              whatINoticed: { type: Type.STRING },
              whyItMatters: { type: Type.STRING },
              oneThingToTry: { type: Type.STRING },
              recommendedFoodId: { type: Type.STRING }
            },
            required: ["whatINoticed", "whyItMatters", "oneThingToTry"]
          };

          const { response } = await generateWithModelFallback(
            ai,
            prompt,
            {
              thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
              maxOutputTokens: 512,
              responseMimeType: "application/json",
              responseSchema
            },
            {
              maxOutputTokens: 512,
              responseMimeType: "application/json",
              responseSchema
            },
            requestController.signal,
            15_000
          );

          const parsed = JSON.parse(response.text || "");
          const validated = validateAiCoachOutput(parsed, allowedIds);
          if (!("value" in validated)) {
            return null;
          }
          nutritionCoachCache.set(cacheKey, validated.value);
          return validated.value;
        })();

        nutritionCoachInFlight.set(cacheKey, task);
        try {
          const validated = await task;
          if (res.writableEnded) return;
          if (!validated) {
            return res.status(502).json({
              error: "AI coaching output did not pass safety validation.",
              code: "INVALID_AI_RESPONSE"
            });
          }
          return res.json(validated);
        } finally {
          nutritionCoachInFlight.delete(cacheKey);
        }
      } catch (error: any) {
        if (res.writableEnded) return;
        const status = error?.status ?? error?.statusCode;
        if (status === 429) {
          return res.status(429).json({ error: "Coaching service is temporarily busy.", code: "QUOTA_EXCEEDED" });
        }
        return res.status(503).json({
          error: "AI coaching narration is temporarily unavailable.",
          code: "COACH_UNAVAILABLE"
        });
      } finally {
        abortCtx.cleanup();
      }
    }
  );

  // --- Google Visual Capabilities Endpoint (zero secrets exposed) ---
  app.get("/api/visual/capabilities", (req, res) => {
    if (!billingRateLimiter.check(resolveClientIp(req)).allowed) {
      return res.status(429).json({ ok: false, code: "RATE_LIMITED" });
    }
    return res.json({
      ok: true,
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
      primaryModel,
      fallbackModel,
      features: {
        spatialBoxes: true,
        labelOcr: true,
        menuScan: true,
        googleSearchGrounding: true,
        visualQa: true,
        mealTextParser: true
      }
    });
  });

  // --- Nutrition Facts Label OCR (English & French, High-Resolution Gemini Vision) ---
  app.post(
    "/api/scan-label",
    detectFoodJson,
    payloadTooLargeErrorHandler,
    detectFoodGuard,
    async (req, res) => {
      const abortCtx = createRequestAbortContext(res, 28_000);
      const requestController = abortCtx.controller;

      try {
        const img = validateBase64ImageInput(req.body?.imageBase64, req.body?.mimeType);
        if (img.ok === false) {
          return res.status(img.status).json({ error: img.error, code: img.code });
        }
        const apiKey = process.env.GEMINI_API_KEY;
        if (!apiKey) {
          return res.status(503).json({
            error: "Nutrition label scanner is not configured on the server.",
            code: "SERVICE_UNCONFIGURED"
          });
        }
        const lang = req.body?.lang === "fr" ? "fr" : "en";
        const ai = getAiClient(apiKey);
        const schema = {
          type: Type.OBJECT,
          properties: {
            found: { type: Type.BOOLEAN },
            productName: { type: Type.STRING },
            brand: { type: Type.STRING },
            servingSizeText: { type: Type.STRING },
            servingsPerContainer: { type: Type.NUMBER },
            calories: { type: Type.NUMBER },
            protein: { type: Type.NUMBER },
            carbs: { type: Type.NUMBER },
            fat: { type: Type.NUMBER },
            sugar: { type: Type.NUMBER },
            fiber: { type: Type.NUMBER },
            sodiumMg: { type: Type.NUMBER },
            confidence: { type: Type.NUMBER },
            notes: { type: Type.STRING }
          },
          required: ["found", "productName", "servingSizeText", "calories", "protein", "carbs", "fat"]
        };
        const prompt = `Read the printed Nutrition Facts / Valeurs nutritionnelles label in this image accurately.
Rules:
- If values are given per 100g or 100ml AND per serving, prefer per-serving values and state the exact serving size (e.g. "1 cup (240ml)", "1 bar (40g)", or "100g" if only per-100g exists).
- If energy is only printed in kJ, divide by 4.184 to get kcal.
- If salt (sel) is printed instead of sodium, convert sodiumMg ≈ saltGrams * 400.
- If no readable nutrition label exists, set found=false and calories=0.
- Never invent unreadable numbers. Keep notes concise in ${lang === "fr" ? "French" : "English"}.`;

        const { response, modelUsed } = await generateWithModelFallback(
          ai,
          {
            parts: [
              { inlineData: { data: img.data, mimeType: img.mimeType } },
              { text: prompt }
            ]
          },
          {
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            mediaResolution: MediaResolution.MEDIA_RESOLUTION_HIGH,
            maxOutputTokens: 768,
            responseMimeType: "application/json",
            responseSchema: schema
          },
          {
            maxOutputTokens: 768,
            responseMimeType: "application/json",
            responseSchema: schema
          },
          requestController.signal,
          18_000
        );

        const parsed = parseJsonObjectFromText(response.text || "");
        if (!parsed) {
          return res.status(502).json({
            error: "Could not read structured nutrition facts from this photo.",
            code: "INVALID_AI_RESPONSE"
          });
        }
        return res.json({ ...sanitizeNutritionLabelPayload(parsed), modelUsed });
      } catch (error: any) {
        if (res.writableEnded) return;
        const status = error?.status ?? error?.statusCode;
        if (isAbortError(error) || requestController.signal.aborted) {
          return res.status(504).json({ error: "Label scan timed out.", code: "TIMEOUT" });
        }
        if (status === 429) {
          return res.status(429).json({ error: "Label scanner is busy. Please retry shortly.", code: "QUOTA_EXCEEDED" });
        }
        console.error("Label scan error:", { status: status ?? null, code: error?.code ?? error?.name ?? "UNKNOWN" });
        return res.status(503).json({ error: "Unable to read nutrition label right now.", code: "LABEL_SCAN_FAILED" });
      } finally {
        abortCtx.cleanup();
      }
    }
  );

  // --- Visual Menu / Food-Stand / Counter Ingredients Scanner ---
  app.post(
    "/api/scan-menu",
    detectFoodJson,
    payloadTooLargeErrorHandler,
    detectFoodGuard,
    async (req, res) => {
      const abortCtx = createRequestAbortContext(res, 30_000);
      const requestController = abortCtx.controller;

      try {
        const img = validateBase64ImageInput(req.body?.imageBase64, req.body?.mimeType);
        if (img.ok === false) {
          return res.status(img.status).json({ error: img.error, code: img.code });
        }
        const apiKey = process.env.GEMINI_API_KEY;
        if (!apiKey) {
          return res.status(503).json({
            error: "Menu scanner is not configured on the server.",
            code: "SERVICE_UNCONFIGURED"
          });
        }
        const lang = req.body?.lang === "fr" ? "fr" : "en";
        const allowedGoals = new Set([
          "Lose Weight",
          "Maintain Weight",
          "Gain Weight",
          "Build Muscle",
          "Eat Healthier",
          "Explore"
        ]);
        const goal = typeof req.body?.goal === "string" && allowedGoals.has(req.body.goal) ? req.body.goal : "";
        const ai = getAiClient(apiKey);
        const schema = {
          type: Type.OBJECT,
          properties: {
            sourceType: { type: Type.STRING },
            summary: { type: Type.STRING },
            items: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  name: { type: Type.STRING },
                  category: { type: Type.STRING },
                  servingSizeText: { type: Type.STRING },
                  estimatedCalories: { type: Type.NUMBER },
                  estimatedProtein: { type: Type.NUMBER },
                  estimatedCarbs: { type: Type.NUMBER },
                  estimatedFat: { type: Type.NUMBER },
                  prepHint: { type: Type.STRING }
                },
                required: ["name", "category", "servingSizeText", "estimatedCalories"]
              }
            }
          },
          required: ["sourceType", "items"]
        };
        const prompt = `Read this photo of a restaurant/campus menu, food-stand board, or visible kitchen ingredients.
Extract up to 8 distinct edible dishes, drinks, or ingredients clearly shown (Cameroonian, African, or international).
Rules:
- Set sourceType to "menu", "board", "ingredients", or "unknown".
- Provide standard single-serving nutrition estimates (kcal, protein, carbs, fat) and short prepHint (e.g., "Grilled", "Stewed", "Fried", "Boiled", "Beverage").
- Do NOT make medical claims or fabricate unreadable items. Write summary (1 short calm sentence) in ${lang === "fr" ? "French" : "English"}.${goal ? ` Keep summary mindful of the user's goal: ${goal}.` : ""}`;

        const { response, modelUsed } = await generateWithModelFallback(
          ai,
          {
            parts: [
              { inlineData: { data: img.data, mimeType: img.mimeType } },
              { text: prompt }
            ]
          },
          {
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            mediaResolution: MediaResolution.MEDIA_RESOLUTION_HIGH,
            maxOutputTokens: 1200,
            responseMimeType: "application/json",
            responseSchema: schema
          },
          {
            maxOutputTokens: 1200,
            responseMimeType: "application/json",
            responseSchema: schema
          },
          requestController.signal,
          19_000
        );

        const parsed = parseJsonObjectFromText(response.text || "");
        if (!parsed) {
          return res.status(502).json({
            error: "Could not read menu items from this photo.",
            code: "INVALID_AI_RESPONSE"
          });
        }
        return res.json({ ...sanitizeMenuScanPayload(parsed, commonFoods), modelUsed });
      } catch (error: any) {
        if (res.writableEnded) return;
        const status = error?.status ?? error?.statusCode;
        if (isAbortError(error) || requestController.signal.aborted) {
          return res.status(504).json({ error: "Menu scan timed out.", code: "TIMEOUT" });
        }
        if (status === 429) {
          return res.status(429).json({ error: "Menu scanner is busy. Please retry shortly.", code: "QUOTA_EXCEEDED" });
        }
        console.error("Menu scan error:", { status: status ?? null, code: error?.code ?? error?.name ?? "UNKNOWN" });
        return res.status(503).json({ error: "Unable to scan menu right now.", code: "MENU_SCAN_FAILED" });
      } finally {
        abortCtx.cleanup();
      }
    }
  );

  // --- Ask MboaFit Visual Photo Q&A ---
  app.post(
    "/api/visual-qa",
    detectFoodJson,
    payloadTooLargeErrorHandler,
    visualToolsGuard,
    async (req, res) => {
      const abortCtx = createRequestAbortContext(res, 24_000);
      const requestController = abortCtx.controller;

      try {
        const img = validateBase64ImageInput(req.body?.imageBase64, req.body?.mimeType);
        if (img.ok === false) {
          return res.status(img.status).json({ error: img.error, code: img.code });
        }
        const question = sanitizeUserHint(req.body?.question);
        if (question.length < 2) {
          return res.status(400).json({ error: "Please enter a short question about this meal.", code: "INVALID_QUESTION" });
        }
        const apiKey = process.env.GEMINI_API_KEY;
        if (!apiKey) {
          return res.status(503).json({ error: "Visual Q&A is not configured on the server.", code: "SERVICE_UNCONFIGURED" });
        }
        const lang = req.body?.lang === "fr" ? "fr" : "en";
        const detectedItems = Array.isArray(req.body?.detectedItems)
          ? req.body.detectedItems
              .map((v: unknown) => sanitizeUserHint(v).slice(0, 60))
              .filter(Boolean)
              .slice(0, 6)
          : [];
        const ai = getAiClient(apiKey);
        const prompt = `You are MboaFit's calm Cameroonian nutrition visual assistant.
Answer the user's question strictly about what is visibly on this meal photo in 2-3 clear, friendly sentences in ${lang === "fr" ? "French" : "English"}.
Rules:
- Never diagnose diseases, prescribe medication, or give medical advice.
- Never shame food choices or fabricate exact gram weights from pixels.
- Be honest about what cannot be seen (e.g., hidden oil or exact salt).
${detectedItems.length > 0 ? `Detected items: ${detectedItems.join(", ")}.` : ""}
User question: "${question}"`;

        const { response, modelUsed } = await generateWithModelFallback(
          ai,
          {
            parts: [
              { inlineData: { data: img.data, mimeType: img.mimeType } },
              { text: prompt }
            ]
          },
          {
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            maxOutputTokens: 320
          },
          {
            maxOutputTokens: 320
          },
          requestController.signal,
          15_000
        );

        const answer = sanitizeVisualQaAnswer(response.text || "", lang);
        if (!answer) {
          return res.status(502).json({ error: "No visual answer returned.", code: "INVALID_AI_RESPONSE" });
        }
        return res.json({ answer, modelUsed });
      } catch (error: any) {
        if (res.writableEnded) return;
        const status = error?.status ?? error?.statusCode;
        if (isAbortError(error) || requestController.signal.aborted) {
          return res.status(504).json({ error: "Visual Q&A timed out.", code: "TIMEOUT" });
        }
        if (status === 429) {
          return res.status(429).json({ error: "Visual Q&A is busy. Please retry shortly.", code: "QUOTA_EXCEEDED" });
        }
        console.error("Visual Q&A error:", { status: status ?? null, code: error?.code ?? error?.name ?? "UNKNOWN" });
        return res.status(503).json({ error: "Visual Q&A is temporarily unavailable.", code: "VISUAL_QA_FAILED" });
      } finally {
        abortCtx.cleanup();
      }
    }
  );

  // --- Google Search Grounded Nutrition Lookup (for uncatalogued/packaged foods) ---
  const groundedFoodCache = new BoundedTtlCache<any>(10 * 60 * 1000, 100);
  app.post(
    "/api/lookup-food-grounded",
    smallJson,
    payloadTooLargeErrorHandler,
    groundedSearchGuard,
    async (req, res) => {
      const abortCtx = createRequestAbortContext(res, 26_000);
      const requestController = abortCtx.controller;

      try {
        const query = sanitizeUserHint(req.body?.query).slice(0, 120);
        if (query.length < 2) {
          return res.status(400).json({ error: "Enter at least 2 characters to search.", code: "INVALID_QUERY" });
        }
        const lang = req.body?.lang === "fr" ? "fr" : "en";
        const cacheKey = `${lang}:${query.toLowerCase()}`;
        const cached = groundedFoodCache.get(cacheKey);
        if (cached) {
          return res.json(cached);
        }
        const apiKey = process.env.GEMINI_API_KEY;
        if (!apiKey) {
          return res.status(503).json({ error: "Nutrition lookup is not configured.", code: "SERVICE_UNCONFIGURED" });
        }

        // Step A: Instant local catalogue match (zero API calls, works offline-fast)
        const localMatchPayload = buildDetectFoodPayload(
          [{ detectedName: query, confidence: 0.95 }],
          commonFoods
        );
        const firstLocal = localMatchPayload.foods?.[0];
        if (firstLocal?.matched && firstLocal.matchedFoodId) {
          const catalogItem = commonFoods.find(f => f.id === firstLocal.matchedFoodId);
          if (catalogItem) {
            const localResponse = {
              found: true,
              name: catalogItem.name,
              servingSizeText: catalogItem.servingSizeText || "1 standard serving",
              calories: Math.round(catalogItem.calories),
              protein: Math.round(catalogItem.protein * 10) / 10,
              carbs: Math.round(catalogItem.carbs * 10) / 10,
              fat: Math.round(catalogItem.fat * 10) / 10,
              ...(typeof catalogItem.sugar === "number" ? { sugar: catalogItem.sugar } : {}),
              ...(typeof catalogItem.fiber === "number" ? { fiber: catalogItem.fiber } : {}),
              summary:
                lang === "fr"
                  ? "Correspondance trouvée dans le catalogue local MboaFit."
                  : "Matched from MboaFit local catalogue.",
              sources: [],
              searchQueries: [],
              grounded: false,
              isEstimate: true as const,
              modelUsed: "local-catalogue"
            };
            groundedFoodCache.set(cacheKey, localResponse);
            return res.json(localResponse);
          }
        }

        const ai = getAiClient(apiKey);
        const lookupPrompt = (withSearch: boolean) => `${withSearch ? "Use Google Search to look up" : "Estimate"} realistic standard nutrition facts for: "${query}".
Return ONLY a JSON object (no markdown commentary) with these keys:
{"found":boolean,"name":string,"servingSizeText":string,"calories":number,"protein":number,"carbs":number,"fat":number,"sugar":number,"fiber":number,"summary":string}
Rules:
- Use standard single-serving nutrition values (or 100g/100ml if no standard pack/serving exists).
- If unreliable or not a food/drink, set found=false and calories=0.
- Keep summary (1 short honest estimate note) in ${lang === "fr" ? "French" : "English"}.`;

        let response: any = null;
        let modelUsed = fallbackModel;

        // Step B: Try Google Search grounding when not in cooldown; on 429/quota/tool errors, fall back silently to plain Gemini JSON
        if (Date.now() >= googleSearchCooldownUntil) {
          try {
            const groundedRes = await generateWithModelFallback(
              ai,
              lookupPrompt(true),
              {
                tools: [{ googleSearch: {} }],
                maxOutputTokens: 700
              },
              {
                tools: [{ googleSearch: {} }],
                maxOutputTokens: 700
              },
              requestController.signal,
              5_000
            );
            response = groundedRes.response;
            modelUsed = groundedRes.modelUsed;
          } catch (groundErr: any) {
            const gStatus = groundErr?.status ?? groundErr?.statusCode;
            const gMsg = String(groundErr?.message || "");
            const isQuotaOrToolError =
              gStatus === 429 ||
              gStatus === 400 ||
              gStatus === 403 ||
              gStatus === 503 ||
              gMsg.includes("429") ||
              gMsg.includes("RESOURCE_EXHAUSTED") ||
              gMsg.includes("quota") ||
              gMsg.includes("google_search") ||
              isAbortError(groundErr);
            if (requestController.signal.aborted || !isQuotaOrToolError) {
              throw groundErr;
            }
            googleSearchCooldownUntil = Date.now() + GOOGLE_SEARCH_COOLDOWN_MS;
          }
        }

        // Step C: Reliable plain Gemini JSON lookup fallback (works on free-tier keys in <1s)
        if (!response) {
          const plainRes = await generateWithModelFallback(
            ai,
            lookupPrompt(false),
            {
              thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
              temperature: 0.1,
              maxOutputTokens: 500,
              responseMimeType: "application/json"
            },
            {
              temperature: 0.1,
              maxOutputTokens: 500,
              responseMimeType: "application/json"
            },
            requestController.signal,
            6_500
          );
          response = plainRes.response;
          modelUsed = plainRes.modelUsed;
        }

        const parsed = parseJsonObjectFromText(response.text || "");
        const sources = extractGroundingSources(response);
        const queries = response?.candidates?.[0]?.groundingMetadata?.webSearchQueries;
        if (!parsed) {
          return res.status(502).json({
            error: "Could not parse nutrition estimate.",
            code: "INVALID_AI_RESPONSE"
          });
        }
        const payload = {
          ...sanitizeGroundedFoodLookup(parsed, sources, queries),
          grounded: sources.length > 0,
          modelUsed
        };
        groundedFoodCache.set(cacheKey, payload);
        return res.json(payload);
      } catch (error: any) {
        if (res.writableEnded) return;
        const status = error?.status ?? error?.statusCode;
        if (isAbortError(error) || requestController.signal.aborted) {
          return res.status(504).json({ error: "Grounded lookup timed out.", code: "TIMEOUT" });
        }
        if (status === 429) {
          return res.status(429).json({ error: "Search service is busy. Please retry shortly.", code: "QUOTA_EXCEEDED" });
        }
        console.error("Grounded lookup error:", { status: status ?? null, code: error?.code ?? error?.name ?? "UNKNOWN" });
        return res.status(503).json({ error: "Google Search nutrition lookup is temporarily unavailable.", code: "GROUNDED_LOOKUP_FAILED" });
      } finally {
        abortCtx.cleanup();
      }
    }
  );

  // --- Natural-Language / Voice Meal Description Parser ---
  app.post(
    "/api/parse-meal-text",
    smallJson,
    payloadTooLargeErrorHandler,
    groundedSearchGuard,
    async (req, res) => {
      const abortCtx = createRequestAbortContext(res, 20_000);
      const requestController = abortCtx.controller;

      try {
        const text = typeof req.body?.text === "string"
          ? req.body.text.replace(/[\u0000-\u001F\u007F]/g, " ").replace(/\s+/g, " ").trim().slice(0, 300)
          : "";
        if (text.length < 2) {
          return res.status(400).json({ error: "Describe what you ate first.", code: "INVALID_TEXT" });
        }
        const lang = req.body?.lang === "fr" ? "fr" : "en";
        const apiKey = process.env.GEMINI_API_KEY;
        if (!apiKey) {
          return res.status(503).json({ error: "Meal parser is not configured.", code: "SERVICE_UNCONFIGURED" });
        }
        const ai = getAiClient(apiKey);
        const schema = {
          type: Type.OBJECT,
          properties: {
            items: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  name: { type: Type.STRING },
                  quantityMultiplier: { type: Type.NUMBER },
                  servingLabel: { type: Type.STRING },
                  estimatedCalories: { type: Type.NUMBER },
                  estimatedProtein: { type: Type.NUMBER },
                  estimatedCarbs: { type: Type.NUMBER },
                  estimatedFat: { type: Type.NUMBER }
                },
                required: ["name", "quantityMultiplier", "servingLabel"]
              }
            }
          },
          required: ["items"]
        };
        const prompt = `Parse this meal description (${lang === "fr" ? "French/English" : "English/French"}) into separate edible/drinkable items (up to 6):
"${text}"
Rules:
- Recognize Cameroonian dishes (e.g. Ndolé, Eru, Koki, Puff Puff, Plantain, Rice and Beans, Malta Guinness, Top, Soya).
- quantityMultiplier is the count/portion factor (e.g. "half bowl" = 0.5, "2 boiled eggs" = 2, default = 1).
- Provide reasonable single-serving estimatedCalories/protein/carbs/fat as fallback.
- Return empty items array if no food or drink is mentioned.`;

        const { response, modelUsed } = await generateWithModelFallback(
          ai,
          prompt,
          {
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            maxOutputTokens: 700,
            responseMimeType: "application/json",
            responseSchema: schema
          },
          {
            maxOutputTokens: 700,
            responseMimeType: "application/json",
            responseSchema: schema
          },
          requestController.signal,
          13_000
        );

        const parsed = parseJsonObjectFromText(response.text || "");
        if (!parsed) {
          return res.status(502).json({ error: "Could not parse meal description.", code: "INVALID_AI_RESPONSE" });
        }
        return res.json({ ...sanitizeParsedMealText(parsed, commonFoods), modelUsed });
      } catch (error: any) {
        if (res.writableEnded) return;
        const status = error?.status ?? error?.statusCode;
        if (isAbortError(error) || requestController.signal.aborted) {
          return res.status(504).json({ error: "Meal parsing timed out.", code: "TIMEOUT" });
        }
        if (status === 429) {
          return res.status(429).json({ error: "Meal parser is busy. Please retry shortly.", code: "QUOTA_EXCEEDED" });
        }
        console.error("Meal text parse error:", { status: status ?? null, code: error?.code ?? error?.name ?? "UNKNOWN" });
        return res.status(503).json({ error: "Meal parsing is temporarily unavailable.", code: "PARSE_MEAL_FAILED" });
      } finally {
        abortCtx.cleanup();
      }
    }
  );

  // --- Server-Side Barcode Lookup Proxy (identifying User-Agent + TTL Cache) ---
  const barcodeCache = new BoundedTtlCache<any>(30 * 60 * 1000, 250);
  app.get("/api/barcode/:code", async (req, res) => {
    const ip = resolveClientIp(req);
    const limit = barcodeRateLimiter.check(ip);
    if (!limit.allowed) {
      res.setHeader("Retry-After", String(limit.retryAfterSeconds ?? 60));
      return res.status(429).json({ error: "Too many barcode lookups.", code: "RATE_LIMITED" });
    }

    const digits = String(req.params.code || "").replace(/\D/g, "");
    if (digits.length < 8 || digits.length > 14) {
      return res.status(400).json({ error: "Invalid barcode.", code: "INVALID_BARCODE" });
    }

    const cached = barcodeCache.get(digits);
    if (cached) {
      return res.json(cached);
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);
    try {
      const offUrl = `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(
        digits
      )}.json?fields=product_name,product_name_fr,product_name_en,generic_name,brands,nutriments,serving_size,serving_quantity,quantity`;
      const upstream = await fetch(offUrl, {
        method: "GET",
        headers: {
          Accept: "application/json",
          "User-Agent": "MboaFit/1.0 (+https://mboafit.web.app)"
        },
        signal: controller.signal
      });
      if (!upstream.ok) {
        return res.status(upstream.status === 404 ? 404 : 502).json({
          status: 0,
          error: upstream.status === 404 ? "Not found" : "Upstream lookup failed"
        });
      }
      const data = await upstream.json();
      barcodeCache.set(digits, data);
      return res.json(data);
    } catch {
      return res.status(504).json({ status: 0, error: "Barcode lookup timed out" });
    } finally {
      clearTimeout(timer);
    }
  });

  // --- Invite-Only Billing, Owner Privileges & Payment Foundation ---
  const applyBillingRateLimit = (
    req: express.Request,
    res: express.Response,
    limiter = billingRateLimiter
  ): boolean => {
    const check = limiter.check(resolveClientIp(req));
    if (!check.allowed) {
      const retry = check.retryAfterSeconds ?? 60;
      res.setHeader("Retry-After", String(retry));
      res.status(429).json({
        ok: false,
        code: "RATE_LIMITED",
        error: "Too many billing requests. Please wait a moment and try again.",
        retryAfterSeconds: retry
      });
      return false;
    }
    return true;
  };

  const requireOwnerAccess = async (
    req: express.Request,
    res: express.Response
  ): Promise<boolean> => {
    const adminSecret = process.env.MBOAFIT_ADMIN_SECRET;
    if (adminSecret && adminSecret.trim()) {
      const provided = req.headers["x-mboafit-admin-secret"];
      if (verifyInternalApiSecret(provided, adminSecret)) {
        return true;
      }
    }
    const bearer = extractBearerTokenFromRequest(req);
    if (!bearer) {
      res.status(401).json({ ok: false, code: "UNAUTHORIZED", error: "Owner authentication required." });
      return false;
    }
    const verified = await firebaseVerifier.verifyIdToken(bearer);
    if (!verified) {
      res.status(401).json({ ok: false, code: "UNAUTHORIZED", error: "Invalid or expired session token." });
      return false;
    }
    if (!isOwnerAccount(verified, ownerConfig)) {
      res.status(403).json({ ok: false, code: "FORBIDDEN", error: "Only the MboaFit owner can manage guest invites." });
      return false;
    }
    return true;
  };

  app.get("/api/billing/plans", (req, res) => {
    if (!applyBillingRateLimit(req, res)) return;
    const status = betaSlotStore.getStatus("guest", process.env);
    return res.json({
      plans: MBOAFIT_PRO_PLANS,
      livePaymentsConfigured: status.livePaymentsConfigured,
      supportedPaymentMethods: status.supportedPaymentMethods,
      betaSlotLimit: status.slotsTotal,
      slotsRemaining: status.slotsRemaining,
      inviteOnly: true,
      freeScanPolicy: betaSlotStore.getFreeScanPolicy()
    });
  });

  app.get("/api/billing/status", async (req, res) => {
    if (!applyBillingRateLimit(req, res)) return;
    const bearer = extractBearerTokenFromRequest(req);
    const verified = bearer ? await firebaseVerifier.verifyIdToken(bearer) : null;

    if (verified && !verified.isAnonymous) {
      const isOwner = isOwnerAccount(verified, ownerConfig);
      return res.json(
        betaSlotStore.getStatus(verified.uid, process.env, {
          verifiedEmail: verified.email,
          emailVerified: verified.emailVerified,
          isOwner
        })
      );
    }

    return res.json(betaSlotStore.getStatus("guest", process.env, { isOwner: false }));
  });

  app.post("/api/billing/claim-beta-slot", smallJson, payloadTooLargeErrorHandler, async (req, res) => {
    if (!applyBillingRateLimit(req, res, claimRateLimiter)) return;

    const bearer = extractBearerTokenFromRequest(req);
    if (!bearer) {
      return res.status(401).json({
        ok: false,
        code: "SIGN_IN_REQUIRED",
        error: "Please sign in with Google before redeeming an invite code."
      });
    }

    const verified = await firebaseVerifier.verifyIdToken(bearer);
    if (!verified || verified.isAnonymous) {
      return res.status(401).json({
        ok: false,
        code: "SIGN_IN_REQUIRED",
        error: "Please sign in with a verified Google account to redeem your invite."
      });
    }

    const { inviteCode } = req.body || {};
    const result = betaSlotStore.claimInviteSlot({
      ownerId: verified.uid,
      email: verified.email,
      emailVerified: verified.emailVerified,
      inviteCode
    });

    if (!("slotNumber" in result)) {
      const statusMap: Record<string, number> = {
        SIGN_IN_REQUIRED: 401,
        INVITE_REQUIRED: 400,
        INVALID_INVITE_CODE: 403,
        INVITE_REVOKED: 403,
        EMAIL_MISMATCH: 403,
        INVITE_ALREADY_USED: 409,
        SLOTS_EXHAUSTED: 409
      };
      return res.status(statusMap[result.code] ?? 403).json(result);
    }

    return res.json({
      ok: true,
      alreadyClaimed: result.alreadyClaimed,
      slotNumber: result.slotNumber,
      claimedAt: result.claimedAt,
      isPro: true,
      source: "beta_slot",
      slotsTotal: result.slotsTotal,
      slotsUsed: result.slotsUsed,
      slotsRemaining: result.slotsRemaining
    });
  });

  app.post("/api/billing/checkout", smallJson, payloadTooLargeErrorHandler, async (req, res) => {
    if (!applyBillingRateLimit(req, res)) return;

    const bearer = extractBearerTokenFromRequest(req);
    const verified = bearer ? await firebaseVerifier.verifyIdToken(bearer) : null;
    if (!verified || verified.isAnonymous) {
      return res.status(401).json({
        ok: false,
        code: "SIGN_IN_REQUIRED",
        error: "Please sign in with a verified Google account to start PRO checkout."
      });
    }

    if (!isLivePaymentGatewayConfigured()) {
      const status = betaSlotStore.getStatus("guest", process.env);
      return res.status(503).json({
        ok: false,
        code: "PAYMENT_PROVIDER_NOT_CONFIGURED",
        error: `Live payment checkout is not activated yet. Free PRO access is currently invite-only for ${status.slotsTotal} selected guests.`,
        slotsRemaining: status.slotsRemaining
      });
    }

    const validation = validateCheckoutRequest({
      ...(req.body && typeof req.body === "object" ? req.body : {}),
      ownerId: verified.uid
    });
    if (!("plan" in validation)) {
      return res.status(validation.status).json({
        ok: false,
        code: validation.code,
        error: validation.error
      });
    }

    // Provider gateway hook point (Stripe / Campay / CinetPay / Flutterwave)
    return res.status(501).json({
      ok: false,
      code: "GATEWAY_ADAPTER_PENDING",
      error: "Payment provider credentials detected, awaiting webhook & session adapter activation."
    });
  });

  // --- Self-Service Account Billing & Invite Slot Erasure ---
  app.delete("/api/billing/my-data", async (req, res) => {
    if (!applyBillingRateLimit(req, res)) return;
    const bearer = extractBearerTokenFromRequest(req);
    const verified = bearer ? await firebaseVerifier.verifyIdToken(bearer) : null;
    if (!verified || verified.isAnonymous) {
      return res.status(401).json({
        ok: false,
        code: "UNAUTHORIZED",
        error: "Signed-in account authentication required."
      });
    }
    const { removedSlots } = betaSlotStore.purgeUserData(
      verified.uid,
      verified.email,
      verified.emailVerified
    );
    return res.json({ ok: true, removedSlots });
  });

  // --- Record Verified Signed-In AI Food Scan Against Free Allowance ---
  app.post("/api/billing/record-scan", smallJson, payloadTooLargeErrorHandler, async (req, res) => {
    if (!applyBillingRateLimit(req, res)) return;
    const bearer = extractBearerTokenFromRequest(req);
    const verified = bearer ? await firebaseVerifier.verifyIdToken(bearer) : null;
    if (!verified || verified.isAnonymous) {
      return res.status(401).json({
        ok: false,
        code: "UNAUTHORIZED",
        error: "Signed-in account authentication required."
      });
    }
    const isOwner = isOwnerAccount(verified, ownerConfig);
    const status = betaSlotStore.getStatus(verified.uid, process.env, {
      verifiedEmail: verified.email,
      emailVerified: verified.emailVerified,
      isOwner
    });
    if (isOwner || status.hasBetaSlot) {
      return res.json({ ok: true, unlimited: true });
    }
    const quota = betaSlotStore.recordFreeScanUsage(verified.uid);
    return res.json({
      ok: true,
      used: quota.used,
      periodKey: quota.periodKey,
      remaining: quota.remaining
    });
  });

  // --- Owner-Only 10-Guest Invite Admin Routes ---
  app.get("/api/billing/admin/slots", async (req, res) => {
    if (!applyBillingRateLimit(req, res)) return;
    if (!(await requireOwnerAccess(req, res))) return;
    const summary = betaSlotStore.getStatus("owner", process.env, { isOwner: true });
    return res.json({
      ok: true,
      slots: betaSlotStore.listSlotsForAdmin(),
      slotsTotal: summary.slotsTotal,
      slotsUsed: summary.slotsUsed,
      slotsRemaining: summary.slotsRemaining
    });
  });

  app.post("/api/billing/admin/slots/:slotNumber/assign", smallJson, payloadTooLargeErrorHandler, async (req, res) => {
    if (!applyBillingRateLimit(req, res)) return;
    if (!(await requireOwnerAccess(req, res))) return;
    const slotNumber = Number(req.params.slotNumber);
    const { email, label } = req.body || {};
    const result = betaSlotStore.assignSlot(slotNumber, { email, label });
    if (!("slot" in result)) {
      return res.status(result.code === "SLOT_ALREADY_CLAIMED" ? 409 : 400).json(result);
    }
    return res.json(result);
  });

  app.post("/api/billing/admin/slots/:slotNumber/revoke", smallJson, payloadTooLargeErrorHandler, async (req, res) => {
    if (!applyBillingRateLimit(req, res)) return;
    if (!(await requireOwnerAccess(req, res))) return;
    const slotNumber = Number(req.params.slotNumber);
    const result = betaSlotStore.revokeSlot(slotNumber);
    if (!("slot" in result)) {
      return res.status(400).json(result);
    }
    return res.json(result);
  });

  app.post("/api/billing/admin/slots/:slotNumber/regenerate", smallJson, payloadTooLargeErrorHandler, async (req, res) => {
    if (!applyBillingRateLimit(req, res)) return;
    if (!(await requireOwnerAccess(req, res))) return;
    const slotNumber = Number(req.params.slotNumber);
    const result = betaSlotStore.regenerateSlotCode(slotNumber);
    if (!("slot" in result)) {
      return res.status(400).json(result);
    }
    return res.json(result);
  });

  app.post("/api/billing/admin/config", smallJson, payloadTooLargeErrorHandler, async (req, res) => {
    if (!applyBillingRateLimit(req, res)) return;
    if (!(await requireOwnerAccess(req, res))) return;
    const { limit, window: scanWindow } = req.body || {};
    const result = betaSlotStore.setFreeScanPolicy({ limit, window: scanWindow });
    if (result.ok === false) {
      return res.status(400).json({ ok: false, error: result.error });
    }
    return res.json({ ok: true, freeScanPolicy: result.policy });
  });

  // Vite middleware for development (dynamically imported so production container does not need vite)
  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa"
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
