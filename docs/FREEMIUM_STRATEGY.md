# MboaFit Freemium Packaging & AI Photo Scan Allowance Research

## 1. Competitor Benchmark: AI Meal Photo Scanning

Cloud vision / LLM food scanning has a real per-request inference cost, so calorie apps separate free diary utilities from recurring AI photo scanning:

| App | Free Tier Status | AI Photo Scan Limit (Free) | Free Barcode / Manual Search | Upgrade Strategy |
|---|---|---|---|---|
| **MyFitnessPal** | Free diary tier | **0** (Meal Scan is Premium-only) | Manual search free; barcode varies by region | Paywalls meal photo scanning behind ~$80/yr Premium |
| **Lose It!** | Free diary tier | **0** ("Snap It" is paid / trial-only) | Varies by market | Uses camera convenience & macro plans to convert to ~$40–$80/yr |
| **Yazio** | Free diary tier | **0** (AI photo tracking is Yazio Pro) | Barcode free | Soft-gates AI photo logging & ad removal behind ~$48/yr Pro |
| **Foodvisor** | Free diary tier | **0** (Photo logging paywalled) | Search free | Paywalls AI photo & structured plans at ~$84/yr |
| **Cal AI** | Trial / Metered | **3–5 starter photo scans** or 3-day trial | Limited without subscription | Lets new users experience instant photo "magic moment" once before paywalling |
| **SnapCalorie** | Permanent Free tier | **3 AI photo scans/day** | Barcode free | Generous daily limit paired with higher ~$149/yr price point |

---

## 2. Conversion & Unit-Economics Rationale for MboaFit

1. **First-14-Day Activation Window (RevenueCat Health & Fitness Benchmark):** Health & fitness apps generate most conversions inside the first 14 days, driven by users experiencing the core AI workflow before seeing an upgrade wall. Putting `0` scans behind a hard lock hides MboaFit's strongest differentiator (Cameroonian plate detection for Ndolé, Eru, Koki, Poulet DG).
2. **Sustainable Variable Cost at Cameroon Pricing:** MboaFit's planned PRO pricing is localized for Cameroon Mobile Money (`750 XAF/week`, `2,500 XAF/month`, `20,000 XAF/year`). A permanent `3 scans/day` (~90 Gemini Vision calls/month) free allowance would erode weekly/monthly unit economics, whereas **`5` free lifetime starter scans** gives every new user ~2 days of real plate scans to verify accuracy before asking them to upgrade or fall back to MboaFit's free manual catalog & barcode scanner.
3. **Never Paywall Core Food Survival Features:** Manual search across all **207 Cameroonian dishes**, packaged barcode scanning (`/api/barcode/:code`), custom foods, offline photo queuing, daily target math, and CSV/JSON data export remain **100% free forever**.

---

## 3. Chosen Default & Owner Presets

- **Default shipped policy:** **`5` Free AI Photo Scans (`lifetime` starter pack)** (`MBOAFIT_FREE_SCAN_LIMIT=5`, `MBOAFIT_FREE_SCAN_WINDOW=lifetime`).
- **Owner runtime controls:** Signed-in owner accounts can adjust both the integer limit (`0–50`), pick one-tap presets (`Starter 5 total`, `PRO-only 0`, `3/week`, `1/day`), and choose the reset window (`lifetime`, `daily`, `weekly`, `monthly`) live under **Profile → Owner Studio Controls → Free AI Photo Scan Limit** (`POST /api/billing/admin/config`). Optional server-side PRO gate on `POST /api/nutrition-coach` is controlled via `MBOAFIT_ENFORCE_PRO_COACH`.

| Preset | Limit | Window | Best Use Case |
|---|---:|---|---|
| **Starter Pack (Default)** | `5` | `lifetime` | Best balance of "magic moment" activation and Gemini API margin protection |
| **Strict PRO-Only** | `0` | `lifetime` | Zero free AI inference exposure; camera opens with PRO upgrade + free barcode/manual |
| **Retention-Balanced** | `3` | `weekly` | Lets casual free users snap 3 complex weekend/restaurant plates per week |
| **High-Generosity Beta** | `1` | `daily` | Daily single-snap taste while still encouraging PRO for full-day photo logging |

---

## 4. Truthful Free vs. PRO Comparison Matrix (`UpgradeModal` — 11 Rows)

| Feature | Free | MboaFit PRO |
|---|---|---|
| **AI Meal Photo Scans** | Dynamic (default `5 free`; or `PRO only` if set to `0`) | **Unlimited** |
| **207 Cameroonian Dishes & Search** | Included | Included |
| **Barcode Scanner & Custom Foods** | Included | Included |
| **Daily Target, Macros & 7-Day Rhythm** | Included | Included |
| **Offline Queue, CSV & JSON Export** | Included | Included |
| **Pro Camera (Burst, Tap-Focus, EV)** | PRO | **Included** |
| **Weekly (5 Slides) & 3D Monthly Recap** | Card 1 preview | **Full + Archive** |
| **AI Nutrition Coach (Fresh Phrasing)** | PRO | **Included** |
| **30-Day Heatmap, Streak & Trends** | 7–14 days | **30d + Split** |
| **Drinks, Timing, Top Macros & Swaps** | PRO | **Included** |
| **Finished-Day Pace & Weight Trend** | PRO | **Included** |

---

## 5. Architecture & Enforcement Notes

- **Quota consumption rule:** Free scan credits are decremented **only after** `FoodRecognitionPipeline` resolves successfully for the active owner. Failed, timed-out, aborted, duplicate, or offline-queued captures never deduct a credit.
- **Persistence & deletion:** Guest allowances are stored on-device (`mboafit_free_scans_guest`); signed-in non-PRO counts are also persisted server-side in `BetaTesterSlotStore` (`POST /api/billing/record-scan`) so clearing browser storage does not silently reset a signed-in account's quota, and are wiped on `DELETE /api/billing/my-data`.
- **Intentional non-blocking on `/api/detect-food` today:** The Express server (`server.ts`) currently verifies Firebase Auth JWTs and private beta slots (`BetaTesterSlotStore`), not Firestore-only `users/{uid}.isPro` documents (no Firebase Admin SDK is bundled). To ensure database-granted `isPro` accounts are never falsely blocked, enforcement happens on the client via unified `getProEntitlement`, while `POST /api/detect-food` protects server cost via per-IP rate limiting (`15 req / 10 min`). Add Firebase Admin SDK / Firestore lookup before enforcing hard server `403` scan blocks at large scale.
