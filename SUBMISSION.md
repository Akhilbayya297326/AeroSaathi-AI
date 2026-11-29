# PromptWars Challenge 6 submission materials

**Chosen vertical** — Urban Air Quality Assistant for city households and communities.

**Public repository** — [AeroSaathi AI on GitHub](https://github.com/Akhilbayya297326/AeroSaathi-AI)

**Deployed application** — [AeroSaathi AI on Render](https://aerosaathi-ai.onrender.com)

**Demo file** — [Captioned walkthrough](demo/aerosaathi-walkthrough.webm). [Google Drive video](https://drive.google.com/file/d/1Jee41yQkB0swhutBWnBRiBrsWROCpSiG/view). Verify that judges can view the video before submitting.

## Changes and updates for the platform

AeroSaathi turns a city air forecast into a household plan. Its Decision Twin models commitments and dependencies, traces the activities affected by a smog spike, and ranks feasible alternatives against exposure, emissions, cost and personal constraints. Users can approve changes, compare two routines, assess indoor pollution sources, and record anonymous city mission completions. Each accepted plan has a printable receipt with its forecast, assumptions and estimated impact. Completed actions feed the household ledger. The app labels modeled, simulated, cached and sample data. This release validates saved routines and Gemini drafts, prevents duplicate mission counts on concurrent retries, and restores feasible commitments after midnight. Automated tests cover planner decisions, provider failures, PostgreSQL and SQLite persistence, keyboard navigation and receipt export.

## GenAI services and where they are used

Built-in ImageGen created the original Delhi cityscape. The code integrates Google Gemini for structured natural-language routine extraction and selection of grounded explanation topics. The submitted runtime uses the clearly labeled local fallback because a Gemini key is not configured. English, Hindi and Telugu explanations use reviewed text. Deterministic TypeScript calculates exposure, transport estimates and plan feasibility. The model cannot alter calculations, approve a routine, or record a mission.

## LinkedIn post draft

I built AeroSaathi AI for PromptWars Challenge 6 around a household question. When the air worsens at noon, what can a family realistically change if school pickup and work are fixed?

The Decision Twin traces the affected commitments, compares feasible alternatives, and leaves the final choice with the household. Every accepted change gets a receipt showing the forecast, assumptions and estimated difference. The project also includes an indoor air assessment and anonymous community missions.

Explore the app and source code through the links above. #PromptWars #AirQuality #ResponsibleAI

Publish the post from the intended LinkedIn account and use the resulting post permalink in the submission form.
