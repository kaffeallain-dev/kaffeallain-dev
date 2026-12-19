# Launching MboaFit on Google (Firebase Hosting + Cloud Run)

> **Environment Note:** On the local Windows development host where this release was prepared, `git` and `gh` (GitHub CLI) are installed, while `firebase`, `gcloud`, and `docker` CLIs are not yet installed, so these cloud deployment steps have been configured in code (`Dockerfile`, `firebase.json`, `server.ts`, `public/sw.js`) for you to execute after installing/authenticating the Google Cloud & Firebase CLIs (`scripts/setup-dev.ps1 -IncludeCloudTools`).

---

## Architecture Summary

- **Frontend / PWA Static Hosting:** Firebase Hosting serves the built `dist/` SPA, PWA manifest (`/manifest.webmanifest`), icon (`/icon.svg`), and service worker (`/sw.js`).
- **Backend API & Gemini Proxy:** Google Cloud Run (`serviceId: "mboafit-api"`, region `europe-west1`) runs `node dist/server.cjs` inside the container built by `Dockerfile` (`PORT=8080`), keeping `GEMINI_API_KEY`, invite codes, and billing storage strictly server-side.
- **Rewrites (`firebase.json`):** `/api/**` and `/healthz` route directly to Cloud Run `mboafit-api`; all other routes serve `/index.html`.
- **Auth & Database:** Firebase Authentication (Google Sign-In) + Cloud Firestore (`firestore.rules` already enforces server/admin-only `isPro`/`subscription` fields).

---

## Step 1 — Prerequisites

Install and authenticate:
- Node.js 22+
- Google Cloud CLI (`gcloud`) + `gcloud auth login`
- Firebase CLI (`npm install -g firebase-tools`) + `firebase login`

Set your active GCP/Firebase project ID (matching `.env.example` / `firebase-applet-config.json`):

```bash
export PROJECT_ID="lyrical-crossing-h7854"
gcloud config set project "$PROJECT_ID"
```

---

## Step 2 — Store Server Secrets Safely

Store `GEMINI_API_KEY` and (optionally) `INTERNAL_API_SECRET` in Google Cloud Secret Manager instead of plain env files:

```bash
printf '%s' 'YOUR_GEMINI_API_KEY' | gcloud secrets create GEMINI_API_KEY --data-file=-
printf '%s' 'YOUR_RANDOM_32_BYTE_HEX' | gcloud secrets create INTERNAL_API_SECRET --data-file=-
```

> Never put `GEMINI_API_KEY` or `MBOAFIT_ADMIN_SECRET` into any `VITE_*` variable.

---

## Step 3 — Deploy Backend to Cloud Run (`europe-west1`)

Note on billing persistence: for production single/small-instance beta use, mount Cloud Storage / Filestore for `BILLING_STORAGE_PATH` or back `BetaTesterSlotStore` with Firestore if scaling above `--max-instances=1`. Using `--max-instances=1` keeps file-backed beta slot state consistent out of the box during the 10-guest private beta.

```bash
gcloud run deploy mboafit-api \
  --source . \
  --region europe-west1 \
  --allow-unauthenticated \
  --port 8080 \
  --max-instances 1 \
  --set-env-vars "NODE_ENV=production,FIREBASE_PROJECT_ID=${PROJECT_ID},MBOAFIT_OWNER_EMAILS=kaffeallain@gmail.com,BILLING_STORAGE_PATH=/app/data/beta-tester-slots.json" \
  --set-secrets "GEMINI_API_KEY=GEMINI_API_KEY:latest,INTERNAL_API_SECRET=INTERNAL_API_SECRET:latest"
```

Verify the Cloud Run health check responds `200 OK`:

```bash
curl -sS https://<CLOUD_RUN_URL>/healthz
```

> **Free AI Photo Scan Policy (Optional):** MboaFit defaults to `5` free lifetime AI photo scans (`MBOAFIT_FREE_SCAN_LIMIT=5`, `MBOAFIT_FREE_SCAN_WINDOW=lifetime`). You can adjust this anytime via optional env vars or live in **Profile → Owner Studio Controls → Free AI Photo Scan Limit** (`0–50`, `lifetime | daily | weekly | monthly`).

> **Payment Gateway Activation (Future):** Live checkout in `UpgradeModal` stays safely disabled (`Payments coming soon`) unless one of `STRIPE_SECRET_KEY`, `CAMPAY_TOKEN`, `CINETPAY_API_KEY`, or `FLUTTERWAVE_SECRET_KEY` is configured on the server (alongside `BILLING_STORAGE_PATH` persistence and signed webhook handling).

---

## Step 4 — Deploy Firestore Rules & Firebase Hosting

```bash
npm run build
firebase deploy --only firestore:rules,hosting --project "$PROJECT_ID"
```

---

## Step 5 — Authorize Production Domain & Manage the 10 Invited Guests

1. In **Firebase Console → Authentication → Settings → Authorized domains**, add your custom domain plus `<PROJECT_ID>.web.app` and `<PROJECT_ID>.firebaseapp.com`.
2. Open MboaFit in your browser, sign in with your owner Google account (`kaffeallain@gmail.com`), and open **Profile → Owner PRO Controls → Manage 10 Guest Invites** (`OwnerInviteManagerModal`) to copy share links (`https://<your-domain>/?invite=MBOA-XXXX-XXXX`), lock slots to specific guest Google emails, or revoke/regenerate codes anytime.
3. Uninvited visitors cannot self-claim any of the 10 free seats; your owner account retains full PRO access across every feature (with an in-app **Preview as Free** switch for QA).

---

## Step 5b — Legal, Privacy & Account Deletion URLs (Google OAuth & Play Console)

MboaFit exposes standalone, logged-out legal routes rendered without Firebase initialization or network tracking:

- **Privacy Policy:** `https://<your-domain>/privacy`
- **Terms & Conditions:** `https://<your-domain>/terms`
- **Cookie & Local Storage Policy:** `https://<your-domain>/cookies`
- **Refund Policy:** `https://<your-domain>/refund`
- **Account & Data Deletion:** `https://<your-domain>/delete-account`

Before submitting to Google Play or publishing your Google OAuth consent screen:
1. Replace all bracketed placeholders in `LEGAL_BUSINESS_DETAILS` (`src/data/legalConfig.ts`) with your registered operator details and review `docs/LEGAL_COMPLIANCE_AUDIT.md` with qualified legal counsel.
2. Enter `/privacy` and `/terms` in **Google Cloud Console → APIs & Services → OAuth consent screen**, and `/privacy` + `/delete-account` in **Google Play Console → App content → Data safety / Delete account**.

---

## Step 6 — Optional Google Play Android Release (TWA / PWA)

MboaFit includes `/manifest.webmanifest`, `/icon.svg`, and `/sw.js`, so it is installable directly via Android Chrome (**Add to Home screen**) and ready to wrap with [Bubblewrap](https://github.com/GoogleChromeLabs/bubblewrap) (`bubblewrap init --manifest https://<your-domain>/manifest.webmanifest`) for Play Store distribution.
