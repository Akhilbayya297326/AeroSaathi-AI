# AeroSaathi AI

**PromptWars Challenge 6 · Urban Air Quality Assistant**

A household in New Delhi has a fixed school drop-off, an office commute and a flexible evening walk. When the noon forecast worsens, which activities should change? AeroSaathi models the commitments, ranks feasible alternatives and records the evidence behind each accepted decision.

[Open AeroSaathi AI](https://aerosaathi-ai.onrender.com) · [Watch the captioned walkthrough on Drive](https://drive.google.com/file/d/1Jee41yQkB0swhutBWnBRiBrsWROCpSiG/view) · [Download the video](demo/aerosaathi-walkthrough.webm) · [Submission copy](SUBMISSION.md)

## Try the household scenario

1. Open **Overview**. The initial 9 AM reading belongs to an illustrative day in the selected city. Select the source label for live Open-Meteo data, or use the sample for a reproducible demo.
2. Open **Review my plan**, then **Simulate smog**. The noon-to-5 PM change affects the grocery run and evening walk. School and office commitments keep their scheduled times.
3. Switch between **Balanced**, **Protection first** and **Lowest cost**. Review the original and proposed activities, model assumptions and constraint checks. Accept the plan, edit an activity or keep the original.
4. Open the receipt, export the JSON evidence or print it. **Mark complete** includes that plan in the estimated household totals.
5. In **What-If Studio**, change travel mode, distance, start or outdoor minutes. Compare both whole-day estimates and apply a feasible alternative.
6. Assess indoor sources in **Home Air Detective**, complete an optional city mission, or ask **Air Copilot** about the day's lower-pollution window.

## What is implemented

| Capability | Behavior |
| --- | --- |
| Clean Air Decision Twin | Editable household profiles, daily travel budget, modes, time windows and prerequisites. Graph edges are shown alongside their commitments. |
| Dynamic Smog Response | Compares the old and new hourly PM2.5 series, identifies directly affected outdoor intervals and follows dependent commitments. A proposal requires household approval. |
| Multi-objective decisions | Checks scheduling constraints first. Ranks keep, shift, shorten, combine, change-mode, move-indoors and defer candidates using exposure, emissions, cost, effort and member preferences. |
| Home Air Detective | A fuel, exhaust, smoke, incense, dust, ventilation and budget questionnaire produces prioritized, source-linked interventions. |
| What-If Studio | Two editable alternatives with whole-household estimates. Applying B generates a receipt comparing it with the saved routine. |
| Environmental impact receipts | Records approval time, forecast reference, source, per-activity changes and before/after estimates. JSON export preserves all 24 hours for reproducibility. Ledger totals include self-reported completions. |
| Community Clean Air Missions | Server-backed, city-level daily totals. An atomic unique key deduplicates retries for an anonymous browser, city, mission and IST day. |
| Responsible GenAI | Optional server-side Gemini structured extraction and explanation-topic selection. Drafts require review. Local rules and reviewed English, Hindi and Telugu text keep the flow usable without credentials. |

## Run locally

Use Node.js **24 LTS** and npm. From a clean checkout, run the following commands in the repository root.

~~~sh
npm ci
npm test
npm run typecheck
npm run build
npm run lint
npm start -- --port 4173
~~~

Open [the local app](http://127.0.0.1:4173). The mission store initializes its schema on first use. Without a database URL, SQLite persists in the ignored `.data/` directory. For hot reload, use `npm run dev`. The built preview is the reference for integration checks.

## Verification

| Command | What it checks |
| --- | --- |
| `npm run test:coverage` | Runs the Node tests with a 90% line and 80% branch coverage threshold across the library modules exercised. Forecast fixtures and simulated Gemini responses keep the tests reproducible without external credentials. |
| `npm run test:api` | Checks the running production server on port 4173. Includes input validation, browser headers and concurrent mission retries. The tests that submit contributions run only on loopback. |
| `npm run test:e2e` | Starts a separate production server on port 4174 with an isolated SQLite database. Chromium exercises keyboard navigation, plan approval, receipt export, reload persistence and forecast failure. |

Before the first browser run, use `npx playwright install chromium` and `npm run build`. On each push, GitHub Actions installs from the lockfile, lints, type-checks, runs unit coverage, builds the app and exercises both PostgreSQL (HTTP tests) and SQLite (browser tests). [View verification runs](https://github.com/Akhilbayya297326/AeroSaathi-AI/actions/workflows/verify.yml)

## Architecture

The app uses React, TypeScript and Next.js App Router on Node 24. The mission store supports managed PostgreSQL and a built-in SQLite fallback. No browser account or precise location is required. City choice, profiles, schedules and receipts stay on the device. The server caches live forecasts for 30 minutes, coalesces concurrent requests and enforces bounded JSON input, same-origin browser writes, provider timeouts and per-instance rate limits.

- `lib/model.ts` defines the household, forecast, activities and receipt types and the labeled demo fixture.
- `lib/engine.ts` validates the graph, integrates exposure across hourly boundaries, generates options and ranks changes in chronological order. The search is a bounded household heuristic. A global optimum is not guaranteed.
- `lib/forecast.ts`, `lib/indoor.ts` and `lib/copilot.ts` keep provider decoding, indoor guidance and localized explanations independently testable.
- `app/api/` owns provider calls and mission aggregation. `lib/mission-store.ts` owns database initialization, parameterized statements and duplicate protection. The Render Blueprint wires its service to managed PostgreSQL. A direct deployment without `DATABASE_URL` uses instance-local SQLite. A free host can clear that disk on restart or redeploy.
- `lib/household-state.ts` restores saved household data, preserves usable receipts and checks dependencies before reactivating a deferred commitment on a new IST day.
- `app/twin.tsx` presents the planner. `app/activity-editor.tsx` owns draft review and editing. The simulator, indoor assessment, ledger, community missions and copilot have their own components under `app/features/`.

### Data and assumptions

**Forecast.** Open-Meteo's CAMS global forecast supplies hourly PM2.5, PM10 and **US AQI** values for five Indian cities in Asia/Kolkata. India uses the global model at approximately 45 km resolution. Hourly output can include interpolation. The displayed live timestamp is retrieval time. A failed refresh shows a same-day cached series if available, otherwise a labeled sample. The simulation adds 80 µg/m³ PM2.5, 118 µg/m³ PM10 and 62 illustrative index points during the six selected hours. Sample and scenario AQI values are illustrative. [Open-Meteo / Copernicus CAMS](https://open-meteo.com/en/docs/air-quality-api) · [US AQI categories](https://www.airnow.gov/aqi/aqi-basics/)

**Outdoor exposure proxy.** Sum hourly PM2.5 × minutes spent outdoors, in µg/m³·min. Outdoor minutes are spread uniformly over an activity. Indoor exposure, breathing rate and personal dose are unknown. For example, 10 outdoor minutes at 40 µg/m³ and 10 at 60 µg/m³ yield 1,000 µg/m³·min.

**Travel.** Multiply distance by illustrative India passenger-km lifecycle factors. Petrol car 0.162, petrol motorcycle 0.065, diesel city bus 0.046 and electric metro 0.024 kg CO₂e per passenger-km. A 10 km car-to-metro change yields 1.38 kg CO₂e estimated avoided. The scenario uses ₹10, ₹4, ₹2 and ₹3 per km respectively. Fares, occupancy, local timetables, indoor sources and weather vary. There is no modeled translation from CO₂e savings to city AQI. [ITF/OECD India transport study, p. 34](https://www.oecd.org/content/dam/oecd/en/publications/reports/2023/08/life-cycle-assessment-of-passenger-transport_9e2ebe5e/2d11e416-en.pdf)

**Indoor and community.** The questionnaire identifies likely sources. It cannot measure indoor pollution. Community totals count self-reported actions, deduplicated per browser. They do not identify unique people or verify changes in emissions. A receipt is an estimate of one accepted change set. Overlapping successive decisions and activities deferred to another day require interpretation. [EPA indoor particle sources](https://www.epa.gov/indoor-air-quality-iaq/sources-indoor-particulate-matter-pm) · [EPA indoor air guidance](https://www.epa.gov/indoor-air-quality-iaq/improving-indoor-air-quality) · [WHO cleaner cooking](https://www.who.int/publications/i/item/9789240070202)

### Optional Gemini configuration

Set `GEMINI_API_KEY` as a **server environment variable** for provider-assisted routine extraction and explanation selection. The default model is `gemini-3.5-flash-lite`, with an optional `GEMINI_MODEL` override. For local development, use an ignored `.env.local` file. No keys are bundled into the browser.

The submitted configuration uses the explicitly labeled **Local rules** fallback. The code validates structured output, rejects incomplete provider responses and asks for clarification when routine details are missing. The app controls the numeric calculations, source-linked guidance and translations. A sample query or routine can contain personal information, so the interface explains when entered text may be sent to the configured service. [Gemini structured output API](https://ai.google.dev/api/generate-content)

### Artwork

The Delhi cityscape is a project-specific illustration generated with built-in ImageGen. The brief called for a lavender block-printed Delhi dawn with India Gate, an elevated blue Metro train, a peach sun and open space at the left. The optimized [WebP asset](public/assets/delhi.webp) is included in the repository.
