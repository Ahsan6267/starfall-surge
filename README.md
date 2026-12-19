# Starfall Surge

**Play Live (Cloudflare Workers + Global KV Leaderboard):** https://starfall-surge.ahsan-arcade.workers.dev

An original HTML5 cosmic arena roguelite shooter featuring desktop + mobile controls, weapon evolutions, orbital supply beacons, telegraphed wave bosses, procedural Web Audio SFX, a global Cloudflare KV Top-10 leaderboard, and CrazyGames HTML5 SDK v3 integration.

---

## Features

- **3 Starfighters:** *Vanguard MK-I*, *Nova Striker*, and *Phantom Lance* with permanent Orbital Hangar upgrades (`Star Shards` progression)
- **3 Game Modes:** *Arcade Survival*, *Blitz Rush* (`1.65×` XP & faster waves), and *Void Overdrive* (`1.5×` Shards & Score)
- **In-Run Builds & Evolutions:** 16 draftable upgrades plus 3 Weapon Evolutions (*Vortex Buzzsaw*, *Storm Singularity*, and *Meteor Barrage*)
- **Starfall Surge Overdrive (`[E]`):** Charge Surge from combat to unleash orbital meteor strikes
- **Orbital Supply Beacons & Wave Bosses:** Capture beacons mid-combat and survive multi-phase boss laser sweeps
- **Global Top 10 Leaderboard:** Public web build includes `/api/leaderboard` backed by Cloudflare Workers KV (`cloudflare/worker.mjs` + `cloudflare/leaderboard.js`)
- **CrazyGames SDK v3 Ready:** Pure standalone build (`game/` & `submission/starfall-surge-crazygames-build.zip`) implementing `loadingStart`/`loadingStop`, `gameplayStart`/`gameplayStop`, `muteAudio` sync, Midgame & Rewarded ads, responsive banners, cloud/local save fallback, and adblock resilience

---

## Controls

- **Move:** `WASD` / `Arrow Keys` (Desktop) or virtual touch thumbstick (Mobile)
- **Aim:** Auto-Aim nearest threat (toggle `Q` or HUD button for Manual Mouse Aim)
- **Hyper-Dash:** `Space`, `Shift`, or Right-Click · `DASH` touch button
- **Starfall Surge Overdrive:** `E` / `F` or `SURGE` HUD button when charged
- **Draft Upgrades:** `1` / `2` / `3` keys or Click/Tap
- **Pause / Mute:** `P` / `Esc` to Pause · `M` to Mute

---

## Repository Structure

```text
starfall-surge/
├── game/                        # Standalone HTML5 build (CrazyGames-ready, no external backend)
│   ├── index.html
│   ├── styles.css
│   └── src/ (audio.js, data.js, game.js, sdk.js)
├── cloudflare/                  # Cloudflare Workers deployment + KV Global Leaderboard
│   ├── worker.mjs
│   ├── leaderboard.js
│   ├── upload_bundle.json
│   └── dist/
├── marketing/                   # CrazyGames covers (1920x1080, 800x1200, 800x800), muted 1080p MP4s & promo copy
├── submission/                  # starfall-surge-crazygames-build.zip & SUBMISSION_GUIDE.md
└── tools/                       # Media generation, packaging, logic tests & asset verification
```

---

## Running & Verifying Locally

```bash
# Run asset & submission bundle checks
python tools/verify_assets.py

# Run game data, modes, achievements & evolutions tests
node tools/test_game_logic.mjs

# Serve standalone game locally
python -m http.server 8787 -d game
```

See [submission/SUBMISSION_GUIDE.md](./submission/SUBMISSION_GUIDE.md) for CrazyGames portal submission & monetization details and [marketing/LAUNCH_POSTS.md](./marketing/LAUNCH_POSTS.md) for ready-to-share launch posts.
