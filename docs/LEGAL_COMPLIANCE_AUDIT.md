# MboaFit Legal, Privacy, Claims & Accessibility Compliance Audit

> **IMPORTANT DISCLAIMER — NOT LEGAL ADVICE:** This document is an engineering compliance audit and summary of technical controls implemented in the MboaFit codebase. It is **not legal advice** and does not create an attorney-client relationship. Before public or commercial launch (especially paid subscriptions, health-adjacent coaching, or app store distribution), have a qualified attorney licensed in the Republic of Cameroon (and, if targeting EU/international diaspora users, an EU/UK privacy practitioner) review your final policies, corporate registrations, and contracts.

---

## 1. 20-Item Compliance Checklist Summary

| # | Requested Item | Status | Implementation / Evidence |
|---|---|---|---|
| 1 | Privacy Policy page | Implemented | Standalone `/privacy` route (`LegalPagesView.tsx`, `legalContent.ts`) accessible logged-out without guest network calls. |
| 2 | Terms & Conditions page | Implemented | Standalone `/terms` route with wellness/non-medical disclaimer, account rules, PRO terms, and Cameroon governing law reference. |
| 3 | Cookie & Local Storage Policy page | Implemented | Standalone `/cookies` route with transparent storage inventory table (IndexedDB, `localStorage`, Service Worker cache, Firebase Auth). |
| 4 | Do I need cookie consent? | Ruled: **No banner needed today** | Zero third-party analytics, zero ad/tracking cookies, Google Fonts removed from `index.html`, and browser-direct Open Food Facts calls blocked in `barcodeLookup.ts`. Only strictly necessary local persistence and Firebase Auth (only on explicit Google sign-in) remain. |
| 5 | Refund Policy page | Implemented | Standalone `/refund` route; live checkout UI is disabled (`checkout-disabled-banner`) until a payment provider is configured, preventing unfulfillable checkout attempts. |
| 6 | Form consent | Implemented | Unchecked opt-in checkboxes on `WelcomeScreen` (Google sign-in), `OnboardingView` (biometric health inputs), `SettingsView` (Google sync & biometric profile save), `UpgradeModal` (beta invite claim & future live checkout). Guest local usage remains unblocked without Google sign-in. |
| 7 | Only collect necessary data | Implemented | Ephemeral HMAC-SHA256 IP hashing in `detectFoodGuards.ts`; removed `claimedByName` storage and added slot unlink/revocation cleanup in `billingStore.ts`; removed `?ownerId=` query param from `fetchBillingStatus`; client `testConnection()` removed from auth mount; error logs redact UIDs/emails/paths and Gemini HTTP payloads. |
| 8 | Check analytics tracking | Verified: **None** | Confirmed zero Google Analytics, Firebase Analytics (`firebase/analytics`), Meta Pixel, Mixpanel, PostHog, or telemetry SDKs in `package.json`, `index.html`, and `src/`. |
| 9 | Check third-party embeds | Hardened | Removed 3 remote `fonts.googleapis.com` / `fonts.gstatic.com` `<link>` tags in `index.html`; restricted `world.openfoodfacts.org` barcode lookup in `barcodeLookup.ts` so browser runtime does not leak user IPs directly to external origins; added strict `Content-Security-Policy` and `Permissions-Policy` (`camera=(self), microphone=(self), geolocation=()`) in `firebase.json` and `server.ts`. |
| 10 | Make site accessible | Implemented | Added skip link, semantic `<main>`, `<nav aria-label>` with `aria-current="page"`, heading hierarchy (`h1 -> h2`), `useDialogFocusTrap` (Tab trap, Escape close, focus restore), `role="alert"` / `role="status"` live regions, `:focus-visible` outlines, and un-nested `MonthlyRecapView` Save Focus `<button>` out of the flip card button. |
| 11 | Add alt text | Implemented | Added localized EN/FR `alt` attributes (`pending_scan_photo_alt`, `results_captured_meal_alt`, `scanning_meal_photo_alt`), and marked decorative backdrop image in `ScanningScreen.tsx` with `alt="" aria-hidden="true"`. |
| 12 | Check color contrasts | Hardened | Darkened primary emerald buttons/links from `emerald-500`/`emerald-600` to `emerald-700`/`#047857`, darkened muted gray helper text (`text-gray-400` -> `text-gray-500`/`600`), fixed dark-mode `WelcomeScreen` button contrast via `[data-testid="welcome-auth-choice-panel"]`, fixed toggle knob & shutter contrast (`html.dark` overrides in `src/index.css`), and brightened dark-surface borders (`#4A7C66`). |
| 13 | Make forms keyboard-friendly | Implemented | Wired explicit `htmlFor`/`id` labels across `OnboardingView`, `SettingsView`, `LogFoodView`, `UpgradeModal`, added `aria-invalid` + `aria-describedby` error links, focus traps on modals, and keyboard activation/focus rings. |
| 14 | Use clear button labels | Implemented | Added disambiguating `aria-label` attributes on icon buttons, steppers (`-`/`+`, `-25g`/`+25g`), recap tabs/dots, Owner Invite copy/regenerate/revoke slot buttons, Open Weekly Review, and each PRO Unlock button. |
| 15 | Remove fake reviews | Verified: **None present** | Inspected components and copy: zero fabricated testimonials, fake star ratings, or invented user reviews exist in the codebase. |
| 16 | Remove unsupported claims | Hardened | Normalized exaggerated/unverified `foodDatabase.ts` entries (`208 -> 207` items, removed `sf8`, tempered `dr6`/`dr12`), softened glycemic/medical claims in `ndole.ts`, `eru.ts`, `puffPuff.ts`, removed generic `'Indomie'` copy in `chopLabEngine.ts` (renamed `'Instant Noodles'` / `'Nouilles instantanées'`), replaced promotional wording in `monthlyRecapEngine.ts`, added visible `COACHING_DISCLAIMER` across `SummaryScreen`, `LogFoodView`, `SettingsView`, and `InsightsView`, and added Open Food Facts ODbL 1.0 attribution. |
| 17 | Add business details | Implemented (with placeholders) | Added `LEGAL_BUSINESS_DETAILS` in `src/data/legalConfig.ts` and displayed it in `LegalPagesView.tsx` using repo email `kaffeallain@gmail.com` and explicitly bracketed placeholders for unregistered fields. |
| 18 | Check copyrighted images | Audited | Retained custom AI-generated illustration `public/assets/aistudio/exec-bb4b4ff8-9c32-4684-80ac-8911e9a65a97_ee5d9895.png` (no longer loaded automatically on `<img>` error); replaced both `favicon.ico` and `public/favicon.ico` with a compact (< 4 KB) valid 32×32 PNG-in-ICO MboaFit badge. Zero scraped third-party food stock photos found in `public/` or `src/`. |
| 19 | Check applicable local laws | Documented | Added Cameroon Law No. 2024/017 (Personal Data Protection), Law No. 2010/021 (Electronic Commerce), Law No. 2011/012 (Consumer Protection), OHADA/CEMAC considerations, EU GDPR/ePrivacy (where applicable to diaspora users), and Google Play Data Safety / Account Deletion requirements. |
| 20 | Flag any other legal risks | Documented | See Section 7 below (`firestore.rules` hardening via subagent, `RecommendationEngine` score fallback, persistent billing storage, OAuth consent links, age/minors, payment gateway DPAs/webhooks). |

---

## 2. Cookie Consent Ruling

- **Third-party cookies / tracking SDKs:** None. No Google Analytics, Firebase Analytics, Pixel, crash telemetry, or ad network scripts exist.
- **External passive leaks mitigated:** Removed remote Google Fonts CSS/font requests from `index.html` (CSP `font-src` now `'self' data:`) and restricted browser runtime in `barcodeLookup.ts` so Open Food Facts is not fetched directly from a user's browser IP.
- **Cookies / client storage actually used:**
  - `localStorage` & IndexedDB: Strictly necessary for offline-first meal logs, nutrition profile preferences, dark/light theme, language (`en`/`fr`), and beta entitlement cache.
  - Service Worker (`public/sw.js` `mboafit-static-v2`): Caches first-party static assets and offline SPA shell (`/`, `/theme-init.js`, manifest, SVG icon).
  - Firebase Authentication session storage (IndexedDB): Created **only** if a user explicitly chooses Google Sign-In + Cloud Sync (strictly necessary to maintain their authenticated session).
- **Conclusion:** Because MboaFit sets zero non-essential analytics, advertising, or cross-site tracking cookies, **a tracking-cookie consent banner is not legally required at this stage**. Revisit immediately if analytics, A/B testing, crash reporting with device identifiers, error trackers, or embedded third-party widgets/videos are added later.

---

## 3. Data Inventory, Third-Party Processors & Deletion Scope

| Data Category | Storage / Processor | Purpose | Retention / Deletion Mechanism |
|---|---|---|---|
| Meal logs, custom foods, weight history (`slice(-60)`), nutrition preferences, theme & language | Device (`localStorage` + IndexedDB via `db.ts`) | Core offline calorie/macro tracking | Settings -> **Clear All Data** (`clearAllLocalStorageForOwner`, `clearAllSettings`, IndexedDB stores) |
| Cloud synced user profile, meals, custom foods | Google Cloud Firestore (`europe-west1`) — signed-in users only | Multi-device sync | Settings -> **Delete Account & Cloud Data** (`deleteAllUserData` + `deleteAccount`) and `/delete-account` |
| Google UID & verified email | Firebase Authentication (`europe-west1`/Google Identity) | Authentication & invite verification | Settings -> **Delete Account & Cloud Data** (note Firebase `auth/requires-recent-login` re-auth rule) |
| Meal photo scans, label OCR, menu scan & visual Q&A (online) | Express `/api/detect-food`, `/api/scan-label`, `/api/scan-menu`, `/api/visual-qa`, `/api/parse-meal-text` -> Google Gemini AI (`EXIF` stripped in `CameraEngine`) | Dish identification, spatial bounding boxes (`box_2d`), nutrition label OCR, menu/ingredient reading, meal text parsing | Transmitted on explicit capture/submit; not saved to server disk; `server.ts` logs status/code only. Browser voice dictation (optional) uses Web Speech API; MboaFit stores zero audio. |
| Grounded uncatalogued food lookup (optional) | Express `/api/lookup-food-grounded` -> Google Gemini AI with Google Search grounding | Estimate nutrition for foods outside the 207-item local catalogue with verified `https://` citations | Query text only; ephemeral 10-minute TTL cache in server memory; zero personal identifiers sent |
| AI Coach rephrasing (optional PRO) | Express `/api/nutrition-coach` -> Google Gemini AI | Rephrase coaching card | Sends only period summary counts and dish names (no name, email, or UID) |
| Private Beta invite slots (up to 10 seats) & signed-in free scan count | Server JSON file (`BILLING_STORAGE_PATH` or `MBOAFIT_BETA_SLOTS_FILE`) | Invite redemption (`claimedByOwnerId`, verified email, optional owner label), free scan policy (`limit`, `window`), & signed-in `freeScanUsage` (`periodKey`, `used`) | `DELETE /api/billing/my-data` -> `purgeUserData` unlinks/clears user slot claims and deletes `freeScanUsage` |
| Rate-limiting IP counter | Server memory (`detectFoodGuards.ts`) | Abuse protection (15 req/10 min `detect-food`, 20/10 min `nutrition-coach`, 40/10 min `barcode`, 40/15 min `billing`, 15/15 min invite claim) | Ephemeral per-process HMAC-SHA256 hash; never persisted to disk |

---

## 4. Applicable Laws Checklist

1. **Republic of Cameroon — Law No. 2024/017 (Personal Data Protection):** Governs lawful basis, explicit consent, purpose limitation, data minimization, cross-border transfers (Firebase/Gemini outside Cameroon), data subject rights (access, rectification, erasure), security safeguards, and potential registration/authorization with Cameroon's data protection authority when operational.
2. **Republic of Cameroon — Law No. 2010/021 (Electronic Commerce):** Requires transparent identification of the service operator (`LEGAL_BUSINESS_DETAILS`), clear pricing/currency (`XAF`/`USD`), pre-contractual terms, and electronic contract confirmation before payment.
3. **Republic of Cameroon — Law No. 2011/012 (Consumer Protection):** Prohibits misleading nutrition/health claims, deceptive reviews, or hidden recurring charges; supports our USSD/PIN renewal disclosure and disabled-until-live checkout guard.
4. **OHADA & CEMAC Framework:** Relevant for commercial registration (`RCCM`, `NIU`), Mobile Money / payment aggregator compliance when `CAMPAY_TOKEN` / `CINETPAY_API_KEY` / `FLUTTERWAVE_SECRET_KEY` / `STRIPE_SECRET_KEY` are activated.
5. **EU GDPR / ePrivacy (to the extent diaspora or EU/EEA residents use the service, and noting Firestore `europe-west1` EU hosting):** Demands clear lawful basis/consent for wellness/biometric profile data, international transfer safeguards (DPAs/SCCs with Google & payment processors), and working self-service deletion (`/delete-account`).
6. **Google Play Store & Google OAuth Policies:** Requires publicly reachable `/privacy`, `/terms`, `/delete-account` URLs without requiring sign-in, accurate Data Safety form declarations matching actual processors, and no misleading health claims.

---

## 5. Action Required Before Launch: Bracketed Placeholders to Replace

Edit `LEGAL_BUSINESS_DETAILS` in `src/data/legalConfig.ts` (email `kaffeallain@gmail.com` is already set; `hostingRegion` is set to `europe-west1 (Belgium, EU)`):

- `operatorName`: `[Legal Operator / Business Name — e.g., Full Name or SARL]`
- `legalForm`: `[Legal Form — e.g., Sole Proprietor / ETS / SARL]`
- `registeredAddress`: `[Registered Street Address / B.P., City, Republic of Cameroon]`
- `rccmNumber`: `[RCCM Registration Number, if applicable]`
- `taxNiu`: `[Taxpayer ID (NIU), if applicable]`
- `supportPhone`: `[Support Phone Number, e.g., +237 6XX XXX XXX]`
- `websiteUrl`: `[Official Production URL, e.g., https://lyrical-crossing-h7854.web.app]`
- `effectiveDate`: `[Effective Date — e.g., 2026-12-17]`

---

## 6. Media, Copyright & Attribution Audit

- **Hero Illustration (`public/assets/aistudio/exec-bb4b4ff8-9c32-4684-80ac-8911e9a65a97_ee5d9895.png`):** Kept intact; documented in `LEGAL_CONTENT` and `WelcomeScreen.tsx` comment as an AI-generated illustration. Have counsel verify commercial usage rights under the generating AI Studio/Gemini terms if distributed commercially.
- **Open Food Facts (`barcodeLookup.ts`, `CameraScreen.tsx`, `LEGAL_CONTENT`):** Barcode lookups are licensed under **ODbL 1.0**; attribution added to `LEGAL_CONTENT` and the Camera barcode badge (`ODbL 1.0`). Browser runtime no longer hits `world.openfoodfacts.org` directly.
- **`favicon.ico` Resolved:** Replaced both root `favicon.ico` and `public/favicon.ico` (previously a 387 KB JPEG with an `.ico` extension) with a compact valid 32×32 PNG-in-ICO botanical MboaFit badge (`< 4 KB`).
- **Trademarks:** Replaced user-facing `'Indomie'` references in `src/features/arena/chopLabEngine.ts` with `'Instant Noodles'` / `'Nouilles instantanées'` and included a brand/trademark notice in `/terms`.

---

## 7. Remaining Flagged Legal & Technical Risks

1. **Cloud Firestore Security Rules (`firestore.rules`) — Hardened Locally (Needs Live Deploy & Emulator Check):** Updated via `firestore-rules-author` to enforce default-deny, strict ownership, `.keys().hasOnly(...)` on create and `diff(resource.data).affectedKeys().hasOnly(...)` on update across `users`, `meals` (16 keys), and `customFoods` (10 keys), immutable server-only `isPro`/`subscription`, and numeric/size caps matching `firestoreService.ts`. Still requires `firebase deploy --only firestore:rules` and Firebase Emulator/staging verification before public traffic.
2. **Legacy `RecommendationEngine.ts` Fallback Score (`RecommendationEngine.ts:188`):** Preserved fallback `healthScore: 80` for uncatalogued score calculations to maintain backward compatibility with existing regression tests (`test_regression.ts`). Ensure new food entries always include verified `healthScore` values.
3. **Cloud Run Ephemeral Filesystem (`BILLING_STORAGE_PATH`):** File-backed beta slot storage resets if Cloud Run restarts without a mounted persistent volume (`Filestore`/`GCS Fuse`) or Firestore migration. Keep `--max-instances=1` + persistent mount (or migrate to Firestore) before inviting external testers.
4. **Live Payment Activation Prerequisites:** Checkout UI is safely disabled until `STRIPE_SECRET_KEY`, `CAMPAY_TOKEN`, `CINETPAY_API_KEY`, or `FLUTTERWAVE_SECRET_KEY` is configured. Before flipping payments live, implement signed webhook verification, server-side transaction reconciliation, VAT/tax invoicing compliance, and processor DPAs, and verify USSD/Mobile Money cancellation flows.
5. **Account Re-Authentication on Deletion (`auth/requires-recent-login`):** Firebase Auth requires a recent sign-in token before deleting the auth record; `SettingsView` and `/delete-account` warn users, and live end-to-end Firebase deletion should be tested manually against your Firebase project (emulator/staging).
6. **Age Restriction / Minors:** `/terms` states MboaFit is intended for adults (`18+`, or parental consent under Cameroon law `21+` civil majority / applicable age of digital consent), as no active age-verification gate is implemented. Confirm desired minimum age clause with counsel and add an age check during onboarding if targeting younger users.
7. **Google OAuth & Play Console Configuration:** Add live `https://<domain>/privacy`, `/terms`, and `/delete-account` links inside Google Cloud Console (OAuth consent screen) and Google Play Console before publishing.
8. **AI Third-Party Terms & Food Database Accuracy:** Nutrition calculations (BMR, TDEE, calorie targets, macro/portion estimates, Gemini detections) remain approximations for informational wellness coaching only; preserve all disclaimers (`COACHING_DISCLAIMER`) and avoid clinical or disease-treatment copy.
9. **Client-Side Free Scan Quota Enforcement:** While signed-in free scan counts persist server-side via `POST /api/billing/record-scan`, hard `403` blocking on `POST /api/detect-food` is deferred until Firebase Admin SDK is integrated so Firestore-`isPro` users are never falsely locked out. Guest counts rely on device storage plus `15 req / 10 min` IP rate limiting.
