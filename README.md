# MboaFit — Cameroonian Nutrition & Calorie Tracker

Offline-first, bilingual (**English / Français**) nutrition companion designed for Cameroonian meals, students, and young adults.

## Core Capabilities

- **Instant Meal & Barcode Logging:** Cameroonian food catalogue with NFD accent-insensitive search, portion presets (`Small`, `Medium`, `Large`, `Double`) + `By Grams` mode, and server-proxied Open Food Facts barcode lookup (`/api/barcode/:code`).
- **Camera Plate Recognition:** Server-proxied Gemini food detection (`POST /api/detect-food`), adaptive compression for 2G/3G/4G networks, tap-to-focus, exposure compensation, burst sharpness selection, and offline photo queue recovery.
- **Calm Grounded Insights & Recaps:** Local-calendar windows (`Today`, `7 Days`, `14 Days`, PRO `30 Days`), Atwater macro split excluding missing entries, Weekly Review 5-slide recap, and End-of-Month 3D Rewind.
- **Owner & Invite-Only 10-Guest PRO Model:**
  - Owner account(s) (`MBOAFIT_OWNER_EMAILS` / `MBOAFIT_ADMIN_UIDS`) receive automatic PRO access without consuming guest seats plus an in-app **Invite Manager** (`OwnerInviteManagerModal`) and **Preview as Free** toggle.
  - Up to **10 free beta seats** are strictly invite-only (`MBOA-XXXX-XXXX` codes + Firebase ID token verification).
  - Weekly (`750 XAF` / `$1.49`), Monthly (`2,500 XAF` / `$4.99`), and Annual (`20,000 XAF` / `$39.99`) billing plans with Mobile Money (`MTN MoMo`, `Orange Money`) and Card checkout foundation.
  - Free-tier AI food photo scanning defaults to **5 lifetime starter scans** (owner-configurable `0-50` across `lifetime | daily | weekly | monthly` via `MBOAFIT_FREE_SCAN_LIMIT` / `MBOAFIT_FREE_SCAN_WINDOW` or Settings).
- **Standalone Legal & Data-Deletion Routes:** `/privacy`, `/terms`, `/cookies`, `/refund`, and `/delete-account`.

## Local Development & Verification

**Prerequisites:** Node.js `22+` (Docker image uses `node:22-alpine`).

### Windows Quick Setup

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/setup-dev.ps1
# Optional: also install Google Cloud CLI (gcloud) and firebase-tools for deployment
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/setup-dev.ps1 -IncludeCloudTools
```

The script checks Node `22+`, installs missing `Git` and GitHub CLI (`gh`) via `winget`, creates `.env` from `.env.example` without overwriting an existing file, verifies `node_modules` and `package-lock.json` sync (preserving `@rollup/wasm-node` if already installed for Windows Application Control compatibility), and runs `lint` and `build`.

### Standard Commands

```bash
npm ci            # Linux/macOS/CI reproducible install (populate .env from .env.example)
npm run dev       # Express + Vite dev server on http://localhost:3000
npm run lint      # TypeScript type-check (tsc --noEmit)
npm test          # Core automated regression suites (12 suites)
npm run test:all  # All 21 automated test suites
npm run build     # Vite client build + esbuild Node server bundle (dist/server.cjs)
npm run clean     # Remove dist/ and legacy server.js (cross-platform)
npm start         # Run production server locally
```

> **Windows Application Control note:** If your Windows policy blocks Rollup's native binary (`@rollup/rollup-win32-x64-msvc`), keep `@rollup/wasm-node` in `node_modules/rollup` and run `npm install --package-lock-only --ignore-scripts` when syncing `package-lock.json`.

## Documentation

- [Google Launch Guide (Cloud Run + Firebase Hosting)](docs/GOOGLE_LAUNCH_GUIDE.md)
- [Design Direction (Minimalistic vs Maximalistic Audience Research)](docs/DESIGN_DIRECTION.md)
- [Freemium Strategy & Free Scan Quota](docs/FREEMIUM_STRATEGY.md)
- [Legal, Privacy & Accessibility Audit](docs/LEGAL_COMPLIANCE_AUDIT.md)
- [Food Recognition Architecture](docs/FOOD_RECOGNITION_ARCHITECTURE.md)
