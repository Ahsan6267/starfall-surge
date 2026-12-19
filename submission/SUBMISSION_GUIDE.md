# Starfall Surge — CrazyGames Submission & Monetization Guide

This folder contains the complete, CrazyGames-ready HTML5 build, required promotional cover artwork, muted 1080p preview videos, and submission metadata for **Starfall Surge**.

---

## 1. Folder & Deliverable Map

- `game/` — Uncompressed web build (`index.html` at root, zero external CDN dependencies other than `https://sdk.crazygames.com/crazygames-sdk-v3.js`).
- `submission/starfall-surge-crazygames-build.zip` — Ready-to-upload `.zip` package built directly from `game/` with `index.html` at the zip root.
- `marketing/` — All 5 mandatory CrazyGames promotional assets:
  - `cover-landscape-1920x1080.png` (`1920 × 1080`, 16:9)
  - `cover-portrait-800x1200.png` (`800 × 1200`, 2:3)
  - `cover-square-800x800.png` (`800 × 800`, 1:1)
  - `preview-landscape-1080p.mp4` (`1920 × 1080`, 16:9, muted, < 20s, < 50 MB)
  - `preview-portrait-1080p.mp4` (`1080 × 1620`, 2:3, muted, < 20s, < 50 MB)

---

## 2. Suggested CrazyGames Portal Metadata

- **Game Title:** `Starfall Surge`
- **Primary Category:** Action / Arcade
- **Tags:** `Space`, `Shooter`, `Survival`, `Roguelike`, `Bullet Hell`, `Upgrade`, `2D`, `HTML5`, `Mobile`
- **Supported Orientation:** Both Landscape (Desktop) & Portrait (Mobile/Tablet) — responsive canvas + dynamic safe-area HUD + adaptive touch joystick.
- **Progress Save Toggle:** **Enabled** (uses `window.CrazyGames.SDK.data.getItem` / `setItem` with automatic `localStorage` fallback).
- **Controls Description (for game page):**
  - **Move:** `WASD` or `Arrow Keys` (Desktop) · Virtual Thumbstick (Touch)
  - **Aim:** Auto-Aim nearest threat (toggle `Q` or HUD button for Manual Mouse Aim)
  - **Hyper-Dash:** `Space`, `Shift`, or `Right-Click` (Desktop) · `DASH` Button (Touch)
  - **Starfall Surge Overdrive:** `E` / `F` or click `SURGE` HUD Bar when 100% charged · `SURGE` Button (Touch)
  - **Upgrade Draft:** `1`, `2`, `3` keys or Click/Tap
  - **Pause / Mute:** `P` or `Esc` to Pause · `M` to Mute

- **Short Description:**
  > Pilot an agile starfighter through relentless cosmic swarms in **Starfall Surge**! Collect glowing energy shards, draft powerful weapon upgrades mid-battle, survive deadly Wave Bosses, and unlock permanent ship upgrades in the Orbital Hangar.

---

## 3. CrazyGames HTML5 SDK v3 Integration Summary

Implemented in `game/src/sdk.js` and `game/src/game.js`:

1. **Initialization & Loading Telemetry:**
   - Loads `<script src="https://sdk.crazygames.com/crazygames-sdk-v3.js"></script>` in `game/index.html`.
   - Invokes `SDK.game.loadingStart()`, awaits `SDK.init()`, and invokes `SDK.game.loadingStop()`.
2. **Gameplay Lifecycle Events:**
   - Calls `SDK.game.gameplayStart()` when starting a run, picking an upgrade module, reviving, or resuming from pause.
   - Calls `SDK.game.gameplayStop()` on pause, upgrade selection, revive prompt, game over summary, and ad playback.
3. **Audio Compliance (`muteAudio` + `visibilitychange`):**
   - Reads `SDK.game.settings.muteAudio` on startup and registers `SDK.game.addSettingsChangeListener`.
   - Platform mute overrides the local audio toggle so the player cannot override CrazyGames' mute state.
   - Web Audio API context suspends automatically during ads and hidden browser tabs (`visibilitychange`).
4. **Monetization Placements:**
   - **Midgame Ads (`requestAd("midgame")`):** Triggered at natural breaks (*Play Again*, *Restart Run*, *Return to Hangar*) after runs lasting at least 35 seconds (never interrupts active gameplay or triggers prematurely). CrazyGames SDK enforces the platform 3-minute cooldown (`adCooldown` handled gracefully).
   - **Rewarded Ads (`requestAd("rewarded")`):**
     1. **Emergency Second Wind Revive:** Offered once per run upon defeat (after surviving at least 20 seconds). Restores 100% hull HP and triggers a clearing shockwave.
     2. **2× Star Shards Multiplier:** Offered on the Mission Report summary screen to double earned Star Shards.
     3. **Upgrade Draft Reroll:** Offered alongside 1 free reroll per run when picking Level-Up modules.
   - **Responsive Banners (`requestResponsiveBanner` / `clearBanner`):** Shown cleanly in the Hangar (`#cg-banner-hangar`) and Mission Report (`#cg-banner-summary`) and cleared immediately before combat begins.
   - **Adblock Resilience (`hasAdblock()`):** Game remains 100% playable if an adblocker is detected; optional ad reward buttons hide cleanly when ads cannot be served.
5. **Cloud Save & Celebrations:**
   - Uses `SDK.data.getItem/setItem` (with `localStorage` fallback) for Star Shards, unlocked Starfighters, permanent Hangar upgrades, best score, and settings.
   - Calls `SDK.user.getUser()` to display the logged-in CrazyGames username pill on the title card.
   - Calls `SDK.game.happytime()` sparingly on defeating Wave Bosses or beating a personal High Score.

---

## 4. CrazyGames Review & Monetization Path

CrazyGames controls review approval, launch stage transitions, and monetization eligibility:

1. **Pre-Submission QA Testing:**
   - Test `game/` locally with `?qa=1` (e.g., `http://localhost:8080/index.html?qa=1`) to simulate rewarded ad flows, or load the `.zip` into CrazyGames' official **QA Tool** in the Developer Portal (`qa.crazygames.com` / Developer Portal preview) to verify `gameplayStart`, `gameplayStop`, `loadingStart/Stop`, `muteAudio`, and `requestAd` events.
2. **Stage 1 — Basic Launch (Test Phase):**
   - After passing CrazyGames Basic QA & PEGI 12 checks, the game enters **Basic Launch** (7–21 days, reaching at least ~500 plays).
   - Ads and monetization are turned off during Basic Launch while CrazyGames measures **Click-Through Rate (CTR)**, **Conversion to Gameplay**, **Average Playtime**, and **Day-1 Retention**.
3. **Stage 2 — Full Launch (Monetized Global Release):**
   - If engagement KPIs meet CrazyGames' thresholds and Full SDK QA passes, CrazyGames promotes the game to **Full Launch**, activating Midgame, Rewarded, and Banner ad revenue sharing through your CrazyGames Developer account.
4. **In-Game Purchases (IAP):**
   - Available by CrazyGames invite-only for top-performing titles using CrazyGames Xsolla integration.

---

## 5. Pre-Upload Verification Checklist

- [x] `index.html` is at the root of `submission/starfall-surge-crazygames-build.zip`.
- [x] Relative asset paths only (`styles.css`, `src/*.js`).
- [x] Total bundle size well below 20 MB mobile-homepage threshold and 1,500 file count limit.
- [x] All 3 cover images match exact dimensions (`1920x1080`, `800x1200`, `800x800`) and contain **only** the game title (`STARFALL SURGE`).
- [x] Both preview videos (`16:9` and `2:3` 1080p) are under 20 seconds, under 50 MB, and contain zero audio track.
