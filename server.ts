import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, Type } from "@google/genai";
import {
  MAX_DETECT_FOOD_JSON_LIMIT,
  createDetectFoodGuardMiddleware,
  payloadTooLargeErrorHandler
} from "./src/server/detectFoodGuards";
import { commonFoods } from "./src/data/foodDatabase";
import { buildDetectFoodPayload } from "./src/server/detectFoodCatalogMatcher";

async function startServer() {
  const app = express();
  const PORT = 3000;

  // Resolve client IPs accurately behind Cloud Run / reverse proxies
  app.set("trust proxy", 1);

  app.use(express.json({ limit: MAX_DETECT_FOOD_JSON_LIMIT }));
  app.use(payloadTooLargeErrorHandler);

  const { middleware: detectFoodGuard } = createDetectFoodGuardMiddleware({
    getExpectedSecret: () => process.env.INTERNAL_API_SECRET
  });

  // API routes FIRST
  app.post("/api/detect-food", detectFoodGuard, async (req, res) => {
    try {
      const { imageBase64, mimeType } = req.body;

      if (!imageBase64 || typeof imageBase64 !== "string") {
        return res.status(400).json({
          error: "Missing image data for food analysis.",
          code: "MISSING_IMAGE",
          retryable: false
        });
      }

      const allowedMimeTypes = new Set(["image/jpeg", "image/png", "image/webp"]);
      const safeMimeType = typeof mimeType === "string" && allowedMimeTypes.has(mimeType)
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

      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          }
        }
      });

      const promptText = `Analyze this image carefully to identify ALL clearly visible foods, packaged beverages, beers, snacks, and cooking ingredients/add-ons.
Rules:
- Recognize ALL edible and drinkable categories:
  1) Everyday & Cameroonian / West & Central African dishes (e.g., "ndolé", "eru", "water fufu", "koki beans", "rice and beans", "rice and stew", "jollof rice", "plantain", "puff puff", "grilled fish", "soya", "indomie and egg", "achu").
  2) Packaged beverages, soft drinks, beers, juices, hot drinks & water (e.g., "Coca-Cola", "Coca-Cola Zero", "Top Grenadine", "Top Ananas", "Fanta", "Sprite", "Planet", "Djino", "Vimto", "Malta Guinness", "Guinness Foreign Extra Stout", "33 Export", "Castel Beer", "Mutzig", "Beaufort Lager", "Kadji Beer", "Isenbeck", "Foléré", "Ginger Juice", "Palm Wine", "Bottled Water", "Milo"). Include container format when visible (e.g. "330ml can", "500ml bottle", "650ml bottle", "1 glass").
  3) Snacks & single cooking ingredients/add-ons (e.g., "palm oil", "vegetable oil", "mayonnaise", "ketchup", "pepper sauce", "boiled egg", "fried egg", "avocado", "roasted peanuts", "baguette bread", "butter", "sardines in oil", "chin-chin", "biscuits", "yogurt").
- Multi-item detection: if a photo shows a plate of food AND a bottle/can of drink (or an add-on like egg/avocado), list EACH visible item separately in the foods array.
- NEVER fabricate exact gram weights from pixels. Use standard container or local portion labels only (e.g., "330ml can", "500ml bottle", "650ml bottle", "1 glass (250ml)", "1 tbsp", "1 egg", "1 serving").
- Provide reasonable standard catalogue-range nutrition estimates (estimatedCalories, estimatedProtein, estimatedCarbs, estimatedFat) for one standard serving in case an item is not yet in the local catalogue.
- Do NOT guess items that are not clearly visible.
- If the image contains NO food, drink, or edible ingredient at all (e.g., empty surface, person, non-food object, or unusable blur), return an empty array: { "foods": [] }.

Return JSON matching the schema.`;

      const requestContents = {
        parts: [
          {
            inlineData: {
              data: imageBase64,
              mimeType: safeMimeType
            }
          },
          {
            text: promptText
          }
        ]
      };

      const requestConfig = {
        responseMimeType: "application/json",
        responseSchema: {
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
                  estimatedFat: { type: Type.NUMBER }
                },
                required: ["detectedName", "confidence", "estimatedAreaPercentage", "category"]
              }
            }
          },
          required: ["foods"]
        }
      };

      const isTransientUnavailable = (err: any) => {
        const msg = String(err?.message || "");
        const status = err?.status ?? err?.statusCode;
        return status === 503 || msg.includes("503") || msg.includes("UNAVAILABLE") || msg.includes("overloaded");
      };

      const callModelWithRetry = async (model: string, maxAttempts: number) => {
        let lastErr: any;
        for (let attempt = 1; attempt <= maxAttempts; attempt++) {
          try {
            return await ai.models.generateContent({
              model,
              contents: requestContents,
              config: requestConfig
            });
          } catch (err: any) {
            lastErr = err;
            if (!isTransientUnavailable(err) || attempt === maxAttempts) {
              throw err;
            }
            await new Promise(resolve => setTimeout(resolve, 400 * attempt));
          }
        }
        throw lastErr;
      };

      let response;
      try {
        response = await callModelWithRetry("gemini-4-hydrogen", 2);
      } catch (err: any) {
        if (isTransientUnavailable(err)) {
          response = await callModelWithRetry("gemini-3.5-flash-lite", 1);
        } else {
          throw err;
        }
      }

      const text = response.text;
      let json: any;
      try {
        json = JSON.parse(text || "");
      } catch {
        return res.status(502).json({
          error: "Food recognition returned an unreadable response. Please retry or log your meal manually.",
          code: "INVALID_AI_RESPONSE",
          retryable: true
        });
      }

      if (!json || !Array.isArray(json.foods)) {
        return res.status(502).json({
          error: "Food recognition returned an unexpected format. Please retry or log your meal manually.",
          code: "INVALID_AI_RESPONSE",
          retryable: true
        });
      }

      const payload = buildDetectFoodPayload(json.foods, commonFoods);
      return res.json(payload);
    } catch (error: any) {
      console.error("Food detection error:", error);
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
    }
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
