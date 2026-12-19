# MboaFit Design Direction — Minimalistic vs. Maximalistic Research & Guidelines

## Executive Verdict: **Calm Utility + Warm Editorial Moments (Hybrid ~80% Minimal / ~20% Rich)**

Three specialist evaluations across our codebase, audience constraints, and leading nutrition apps converged on the same conclusion: **pure minimalism** feels clinical and culturally sterile for Cameroonian cuisine, while **maximalism** crashes budget Android devices, wastes prepaid mobile data, breaks bilingual English/French layouts, and undermines Mobile Money payment trust.

### Weighted Scorecard (out of 60)

| Evaluation Criterion | Pure Minimalism | Maximalism | Hybrid: Calm Utility + Editorial Moments |
|---|---:|---:|---:|
| **3-second daily logging friction** | 9 / 10 | 3 / 10 | **9 / 10** |
| **Low-end Android & 2G/3G performance** | 10 / 10 | 2 / 10 | **8 / 10** |
| **Perceived scientific & nutrition trust** | 8 / 10 | 3 / 10 | **9 / 10** |
| **Cameroonian cultural warmth & pride** | 4 / 10 | 8 / 10 | **9 / 10** |
| **PRO conversion & MoMo trust** | 5 / 10 | 4 / 10 | **9 / 10** |
| **EN / FR string expansion resilience** | 9 / 10 | 2 / 10 | **8 / 10** |
| **Total** | **45 / 60** | **22 / 60** | **52 / 60** |

---

## Why This Direction Fits MboaFit's Current Audience

1. **Daily Utility Speed (Habit Loop):** Busy Cameroonian university students and young adults log meals multiple times a day on campus or in transit. Removing visual clutter and upsell banners from Home, Meals, and Camera protects the 3-second logging loop.
2. **Low-End Android & Prepaid 2G/3G Constraints:** Devices like Tecno, Infinix, Itel, and Samsung A-series (320–412px wide, 2–4 GB RAM) struggle with stacked `backdrop-blur`, heavy box shadows, and continuous animations (`saveData` & 45–60s scan timeouts). Restraining motion to compositor-friendly transforms and keeping asset weight tiny preserves fluidity and data bundles.
3. **Bilingual French/English Text Expansion:** Across 753 matched translation keys in `src/lib/i18n.ts`, French text is **+19.0% longer** on average, and short 1–3 word CTAs expand **+62% to +180%** (e.g., `Retry Sync` +180%, `Log Meal` +150%, `Snap a meal` +127%, `Today` +120%). Single-column calm cards and flexible wrapping absorb French labels cleanly where tight maximalist bento tiles clip.
4. **Epistemic Nutrition Honesty & Non-Shaming Tone:** Cameroonian dishes (Ndolé, Eru, Koki, Poulet DG, Puff-Puff) are shared and oil-variable. Quiet cards with `tabular-nums`, honest `~kcal` estimates, and non-punitive amber over-target states build credibility without food-shaming.
5. **Mobile Money Payment Psychology (XAF):** Weekly (750 XAF), Monthly (2,500 XAF), and Annual (20,000 XAF) plans rely on `MTN MoMo` and `Orange Money`. Students fiercely guard small balances against surprise auto-debits, so the upgrade sheet stays **bank-grade calm** with explicit USSD PIN manual-renewal clarity rather than noisy promotional hype.
6. **Cultural Pride Where It Counts:** Instead of generic gray spreadsheets, emotional warmth lives in real Cameroonian dish photography (`WelcomeScreen`), deep botanical forest green (`#064E3B` / `#071610`), warm brass gold (`#D9A036` / `#D9C398`) exclusively for PRO/milestones, and expressive Weekly & Monthly Recaps.

---

## Palette & Screen-by-Screen Balance Rules

- **60–30–10 Ratio:** 60% calm neutral canvas (`#F7F9F5` light / `#071610` dark), 30% clean surface & ink cards, 10% purposeful accent.
- **Strict Accent Semantics:**
  - **Emerald** (`#059669` light / `#34D399` dark): Primary actions, active navigation, positive capture lock.
  - **Warm Brass Gold** (`#D9A036` / `#D9C398` / `#F5D076`): Reserved strictly for PRO craft & celebration milestones.
  - **Amber** (`#F59E0B`): Over-target gentle notices and camera lighting/tilt caution (never punitive red on food totals).

| Screen | Minimal / Expressive Ratio | Focus Rule |
|---|---|---|
| **Welcome (`WelcomeScreen`)** | 35% Minimal / 65% Expressive | Full-bleed local Ndolé hero, warm ivory ink, single CTA, crisp Google/Guest choice |
| **Onboarding** | 85% Minimal / 15% Expressive | One question per step, skippable, FR-safe full-width options |
| **Home (`DashboardView`)** | 85% Minimal / 15% Expressive | Unified `#064E3B` header, warm canvas, ring + P/C/F pills, 1 primary Snap CTA |
| **Meals (`LogFoodView`)** | 90% Minimal / 10% Expressive | Instant search & recent repeats first; dish context tucked below fold |
| **Camera / Results** | 80% Minimal / 20% Expressive | >=75% unobstructed plate viewfinder; offline save-for-later & clear errors |
| **Insights (`InsightsView`)** | 75% Minimal / 25% Expressive | Calm dark-forest canvas (`#071610`), 1 takeaway per chart, grounded PRO cards |
| **Weekly & Monthly Recap** | 20% Minimal / 80% Expressive | Story & 3D flip celebration cards with reduced-motion fallback |
| **Upgrade / MoMo Sheet** | 80% Minimal / 20% Expressive | Bank-grade clarity, explicit USSD PIN reassurance, private 10-guest invite fold |
| **Profile & Settings** | 90% Minimal / 10% Expressive | Grouped settings rows, owner controls isolated to owner accounts |
