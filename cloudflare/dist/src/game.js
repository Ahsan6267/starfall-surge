import { cgBridge } from './sdk.js';
import { soundEngine } from './audio.js';
import {
  SHIPS,
  META_UPGRADES,
  IN_RUN_UPGRADES,
  EVOLUTION_UPGRADES,
  GAME_MODES,
  ACHIEVEMENTS,
  BOSS_NAMES,
  DEFAULT_SAVE
} from './data.js';

const SAVE_KEY = 'profile_save';

const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
const dist2 = (ax, ay, bx, by) => {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy;
};
const randRange = (min, max) => min + Math.random() * (max - min);

function formatTime(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

class StarfallGame {
  constructor() {
    this.canvas = document.getElementById('game-canvas');
    this.ctx = this.canvas.getContext('2d', { alpha: false });
    this.dpr = 1;
    this.width = 1280;
    this.height = 720;

    this.save = { ...DEFAULT_SAVE };
    this.state = 'title'; // title | hangar | playing | upgrade | paused | revive | summary | ad_blocking
    this.stateBeforeAd = null;

    // Input state
    this.keys = new Set();
    this.mouse = { x: 0, y: 0, active: false, down: false };
    this.touchStick = { active: false, id: null, startX: 0, startY: 0, dx: 0, dy: 0 };
    this.touchUiVisible = false;

    // Starfield layers
    this.stars = [];
    this.nebulas = [];

    // Run state
    this.run = null;
    this.lastFrame = performance.now();
    this._toastTimer = null;
    this._newBestCelebrated = false;
    this._adBusy = false;

    this._cacheElements();
    this._bindEvents();
  }

  _cacheElements() {
    this.el = {
      hud: document.getElementById('hud'),
      footer: document.getElementById('gameplay-footer'),
      hpText: document.getElementById('hud-hp-text'),
      hpFill: document.getElementById('hud-hp-fill'),
      level: document.getElementById('hud-level'),
      wave: document.getElementById('hud-wave'),
      xpFill: document.getElementById('hud-xp-fill'),
      timer: document.getElementById('hud-timer'),
      bossBar: document.getElementById('hud-boss-bar'),
      bossName: document.getElementById('hud-boss-name'),
      bossPct: document.getElementById('hud-boss-pct'),
      bossFill: document.getElementById('hud-boss-fill'),
      score: document.getElementById('hud-score'),
      combo: document.getElementById('hud-combo'),
      shards: document.getElementById('hud-shards'),
      surgePill: document.getElementById('hud-surge-pill'),
      surgeFill: document.getElementById('hud-surge-fill'),
      surgeText: document.getElementById('hud-surge-text'),
      weapons: document.getElementById('hud-weapons'),
      dashFill: document.getElementById('dash-fill'),
      dashLabel: document.getElementById('dash-label'),
      aimIcon: document.getElementById('aim-icon'),
      muteIcon: document.getElementById('mute-icon'),

      touchControls: document.getElementById('touch-controls'),
      joystickZone: document.getElementById('touch-joystick-zone'),
      joystickBase: document.getElementById('joystick-base'),
      joystickKnob: document.getElementById('joystick-knob'),
      touchDashBtn: document.getElementById('btn-touch-dash'),
      touchSurgeBtn: document.getElementById('btn-touch-surge'),
      onboardingHint: document.getElementById('onboarding-hint'),

      screenTitle: document.getElementById('screen-title'),
      screenHangar: document.getElementById('screen-hangar'),
      screenUpgrade: document.getElementById('screen-upgrade'),
      screenPause: document.getElementById('screen-pause'),
      screenRevive: document.getElementById('screen-revive'),
      screenSummary: document.getElementById('screen-summary'),
      adBlocking: document.getElementById('ad-blocking-overlay'),
      achBanner: document.getElementById('achievement-banner'),
      achTitle: document.getElementById('ach-title'),
      toast: document.getElementById('toast'),

      playerBadge: document.getElementById('player-badge'),
      playerName: document.getElementById('player-name'),
      titleShards: document.getElementById('title-shards'),
      titleBestScore: document.getElementById('title-best-score'),
      titleMedals: document.getElementById('title-medals'),
      titleShipName: document.getElementById('title-ship-name'),
      modeSelector: document.getElementById('mode-selector'),
      titleMuteLabel: document.getElementById('title-mute-label'),

      hangarShards: document.getElementById('hangar-shards'),
      tabWorkshop: document.getElementById('tab-workshop'),
      tabMedals: document.getElementById('tab-medals'),
      hangarMedalCount: document.getElementById('hangar-medal-count'),
      hangarWorkshopPane: document.getElementById('hangar-workshop-pane'),
      hangarMedalsPane: document.getElementById('hangar-medals-pane'),
      shipList: document.getElementById('ship-list'),
      metaList: document.getElementById('meta-upgrade-list'),

      upgradeChoices: document.getElementById('upgrade-choices'),
      btnRerollFree: document.getElementById('btn-reroll-free'),
      freeRerollsLeft: document.getElementById('free-rerolls-left'),
      btnRerollAd: document.getElementById('btn-reroll-ad'),

      pauseSoundState: document.getElementById('pause-sound-state'),
      pauseAimState: document.getElementById('pause-aim-state'),
      pauseShakeState: document.getElementById('pause-shake-state'),

      sumScore: document.getElementById('sum-score'),
      sumTime: document.getElementById('sum-time'),
      sumWave: document.getElementById('sum-wave'),
      sumKills: document.getElementById('sum-kills'),
      sumShards: document.getElementById('sum-shards'),
      sumNewBest: document.getElementById('summary-new-best'),
      btnDoubleShards: document.getElementById('btn-double-shards')
    };
  }

  async boot() {
    this._resizeCanvas();
    this._initBackdrop();

    await cgBridge.init();
    this.save = cgBridge.loadSave(SAVE_KEY, DEFAULT_SAVE);

    soundEngine.setPlatformMuted(cgBridge.platformMuted);
    soundEngine.setUserMuted(this.save.muted);

    cgBridge.onPlatformMuteChange((muted) => {
      soundEngine.setPlatformMuted(muted);
      this._refreshAudioUI();
    });

    cgBridge.setAdLifecycleHandlers({
      onPause: () => {
        soundEngine.setAdMuted(true);
        this.stateBeforeAd = this.state;
        this.state = 'ad_blocking';
        cgBridge.setGameplayActive(false);
        this.el.adBlocking.classList.remove('hidden');
      },
      onResume: () => {
        soundEngine.setAdMuted(false);
        this.el.adBlocking.classList.add('hidden');
        if (this.state === 'ad_blocking' && this.stateBeforeAd) {
          this.state = this.stateBeforeAd;
        }
        this.stateBeforeAd = null;
        this.lastFrame = performance.now();
      }
    });

    if (cgBridge.user && cgBridge.user.username) {
      this.el.playerBadge.classList.remove('hidden');
      this.el.playerName.textContent = cgBridge.user.username;
    }

    if (cgBridge.isMobileDevice()) {
      this.touchUiVisible = true;
    }

    this._refreshTitleUI();
    this._refreshAudioUI();
    this._createRun(true); // Start live attract-mode background

    soundEngine.startMusicLoop(
      () => this.state === 'playing',
      () => Boolean(this.run && this.run.surgeActiveTimer > 0)
    );

    this.lastFrame = performance.now();
    requestAnimationFrame((t) => this._loop(t));
  }

  _bindEvents() {
    window.addEventListener('resize', () => this._resizeCanvas());

    document.addEventListener('visibilitychange', () => {
      soundEngine.handleVisibility(document.hidden);
      if (document.hidden && this.state === 'playing') {
        this.pauseGame();
      }
    });

    window.addEventListener('keydown', (e) => {
      const code = e.code;
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
        e.preventDefault();
      }
      this.keys.add(code);
      soundEngine.unlockFromUserGesture();

      if (code === 'Space' || code === 'ShiftLeft' || code === 'ShiftRight') {
        if (this.state === 'playing') this._triggerDash();
      } else if (code === 'KeyE' || code === 'KeyF') {
        if (this.state === 'playing') this._triggerSurge();
      } else if (code === 'KeyP' || code === 'Escape') {
        if (this.state === 'playing') this.pauseGame();
        else if (this.state === 'paused') this.resumeGame();
      } else if (code === 'KeyM') {
        this.toggleMute();
      } else if (code === 'KeyQ') {
        this.toggleAutoAim();
      } else if (this.state === 'upgrade') {
        if (code === 'Digit1') this._pickUpgradeByIndex(0);
        if (code === 'Digit2') this._pickUpgradeByIndex(1);
        if (code === 'Digit3') this._pickUpgradeByIndex(2);
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });

    window.addEventListener('pointerdown', (e) => {
      soundEngine.unlockFromUserGesture();
      if (e.pointerType === 'touch') {
        this.touchUiVisible = true;
        if (this.state === 'playing') {
          this.el.touchControls.classList.remove('hidden');
        }
      }
    });

    this.canvas.addEventListener('pointerdown', (e) => {
      soundEngine.unlockFromUserGesture();
      if (e.pointerType === 'touch') {
        this.touchUiVisible = true;
      } else {
        this.mouse.down = true;
        this.mouse.x = e.clientX;
        this.mouse.y = e.clientY;
        this.mouse.active = true;
        if (e.button === 2 && this.state === 'playing') {
          this._triggerDash();
        }
      }
    });

    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    window.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'touch') {
        this.mouse.x = e.clientX;
        this.mouse.y = e.clientY;
        this.mouse.active = true;
      }
    });

    window.addEventListener('pointerup', () => {
      this.mouse.down = false;
    });

    // Virtual Joystick Touch Controls
    this.el.joystickZone.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      soundEngine.unlockFromUserGesture();
      this.touchUiVisible = true;
      this.touchStick.active = true;
      this.touchStick.id = e.pointerId;
      this.touchStick.startX = e.clientX;
      this.touchStick.startY = e.clientY;
      this.touchStick.dx = 0;
      this.touchStick.dy = 0;
      this.el.joystickBase.style.left = `${e.clientX}px`;
      this.el.joystickBase.style.top = `${e.clientY}px`;
      this.el.joystickKnob.style.transform = 'translate(0px, 0px)';
      this.el.joystickBase.classList.remove('hidden');
      this.el.joystickZone.setPointerCapture(e.pointerId);
    });

    this.el.joystickZone.addEventListener('pointermove', (e) => {
      if (!this.touchStick.active || e.pointerId !== this.touchStick.id) return;
      const maxDist = 42;
      let dx = e.clientX - this.touchStick.startX;
      let dy = e.clientY - this.touchStick.startY;
      const len = Math.hypot(dx, dy);
      if (len > maxDist) {
        dx = (dx / len) * maxDist;
        dy = (dy / len) * maxDist;
      }
      this.touchStick.dx = dx / maxDist;
      this.touchStick.dy = dy / maxDist;
      this.el.joystickKnob.style.transform = `translate(${dx}px, ${dy}px)`;
    });

    const releaseStick = (e) => {
      if (!this.touchStick.active || e.pointerId !== this.touchStick.id) return;
      this.touchStick.active = false;
      this.touchStick.dx = 0;
      this.touchStick.dy = 0;
      this.el.joystickBase.classList.add('hidden');
    };
    this.el.joystickZone.addEventListener('pointerup', releaseStick);
    this.el.joystickZone.addEventListener('pointercancel', releaseStick);

    this.el.touchDashBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      soundEngine.unlockFromUserGesture();
      if (this.state === 'playing') this._triggerDash();
    });

    this.el.touchSurgeBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      soundEngine.unlockFromUserGesture();
      if (this.state === 'playing') this._triggerSurge();
    });

    this.el.surgePill.addEventListener('click', () => {
      soundEngine.unlockFromUserGesture();
      if (this.state === 'playing') this._triggerSurge();
    });

    // UI Buttons
    document.getElementById('btn-play').addEventListener('click', () => {
      soundEngine.unlockFromUserGesture();
      soundEngine.playButton();
      this.startRun();
    });

    document.getElementById('btn-open-hangar').addEventListener('click', () => {
      soundEngine.unlockFromUserGesture();
      soundEngine.playButton();
      this.openHangar();
    });

    document.getElementById('btn-title-mute').addEventListener('click', () => {
      soundEngine.unlockFromUserGesture();
      this.toggleMute();
      soundEngine.playButton();
    });

    document.getElementById('btn-hangar-back').addEventListener('click', () => {
      soundEngine.playButton();
      this.closeHangar();
    });

    document.getElementById('btn-hangar-play').addEventListener('click', () => {
      soundEngine.playButton();
      this.startRun();
    });

    this.el.tabWorkshop.addEventListener('click', () => {
      soundEngine.playButton();
      this.el.tabWorkshop.classList.add('active');
      this.el.tabMedals.classList.remove('active');
      this.el.hangarWorkshopPane.classList.remove('hidden');
      this.el.hangarMedalsPane.classList.add('hidden');
    });

    this.el.tabMedals.addEventListener('click', () => {
      soundEngine.playButton();
      this.el.tabMedals.classList.add('active');
      this.el.tabWorkshop.classList.remove('active');
      this.el.hangarMedalsPane.classList.remove('hidden');
      this.el.hangarWorkshopPane.classList.add('hidden');
      this._renderMedals();
    });

    document.getElementById('btn-hud-aim').addEventListener('click', () => {
      soundEngine.playButton();
      this.toggleAutoAim();
    });

    document.getElementById('btn-hud-mute').addEventListener('click', () => {
      this.toggleMute();
      soundEngine.playButton();
    });

    document.getElementById('btn-hud-pause').addEventListener('click', () => {
      soundEngine.playButton();
      this.pauseGame();
    });

    document.getElementById('btn-resume').addEventListener('click', () => {
      soundEngine.playButton();
      this.resumeGame();
    });

    document.getElementById('btn-restart').addEventListener('click', async () => {
      if (this._adBusy) return;
      this._adBusy = true;
      try {
        soundEngine.playButton();
        await this._maybeShowMidgameAd();
        this.startRun();
      } catch (err) {
        console.warn('[Starfall] Restart fallback:', err);
        this.startRun();
      } finally {
        this._adBusy = false;
      }
    });

    document.getElementById('btn-quit-hangar').addEventListener('click', async () => {
      if (this._adBusy) return;
      this._adBusy = true;
      try {
        soundEngine.playButton();
        await this._maybeShowMidgameAd();
        this.openHangar();
      } catch (err) {
        console.warn('[Starfall] Hangar fallback:', err);
        this.openHangar();
      } finally {
        this._adBusy = false;
      }
    });

    document.getElementById('btn-pause-sound').addEventListener('click', () => {
      this.toggleMute();
      soundEngine.playButton();
    });

    document.getElementById('btn-pause-aim').addEventListener('click', () => {
      soundEngine.playButton();
      this.toggleAutoAim();
    });

    document.getElementById('btn-pause-shake').addEventListener('click', () => {
      soundEngine.playButton();
      this.save.screenShake = !this.save.screenShake;
      this._persist();
      this._refreshPauseUI();
    });

    this.el.btnRerollFree.addEventListener('click', () => {
      if (!this.run || this.run.freeRerolls <= 0) return;
      soundEngine.playButton();
      this.run.freeRerolls -= 1;
      this._populateUpgradeChoices();
    });

    this.el.btnRerollAd.addEventListener('click', async () => {
      if (this._adBusy) return;
      this._adBusy = true;
      try {
        soundEngine.playButton();
        const res = await cgBridge.requestRewardedAd();
        if (res.rewarded) {
          this._populateUpgradeChoices();
          this.showToast('Modules rerolled!');
        } else {
          this.showToast('Ad unavailable right now.');
        }
      } catch (err) {
        console.warn('[Starfall] Reroll ad fallback:', err);
        this.showToast('Ad unavailable right now.');
      } finally {
        this._adBusy = false;
      }
    });

    document.getElementById('btn-revive-ad').addEventListener('click', async () => {
      if (this._adBusy) return;
      this._adBusy = true;
      try {
        soundEngine.playButton();
        const res = await cgBridge.requestRewardedAd();
        if (res.rewarded) {
          this._revivePlayer();
        } else {
          this.showToast('Ad unavailable — ending run.');
          this._finishToSummary();
        }
      } catch (err) {
        console.warn('[Starfall] Revive ad fallback:', err);
        this._finishToSummary();
      } finally {
        this._adBusy = false;
      }
    });

    document.getElementById('btn-revive-skip').addEventListener('click', () => {
      if (this._adBusy) return;
      soundEngine.playButton();
      this._finishToSummary();
    });

    this.el.btnDoubleShards.addEventListener('click', async () => {
      if (this._adBusy || !this.run || this.run.shardsDoubled) return;
      this._adBusy = true;
      try {
        soundEngine.playButton();
        const res = await cgBridge.requestRewardedAd();
        if (res.rewarded) {
          const bonus = this.run.shardsEarned;
          this.run.shardsEarned *= 2;
          this.run.shardsDoubled = true;
          this.save.shards += bonus;
          this._persist();
          this.el.sumShards.textContent = `+${this.run.shardsEarned}`;
          this.el.btnDoubleShards.classList.add('hidden');
          this.showToast(`+${bonus} Bonus Star Shards claimed!`);
        } else {
          this.showToast('Ad unavailable right now.');
        }
      } catch (err) {
        console.warn('[Starfall] Double shards fallback:', err);
        this.showToast('Ad unavailable right now.');
      } finally {
        this._adBusy = false;
      }
    });

    document.getElementById('btn-play-again').addEventListener('click', async () => {
      if (this._adBusy) return;
      this._adBusy = true;
      try {
        soundEngine.playButton();
        cgBridge.clearAllBanners();
        await this._maybeShowMidgameAd();
        this.startRun();
      } catch (err) {
        console.warn('[Starfall] Play again fallback:', err);
        this.startRun();
      } finally {
        this._adBusy = false;
      }
    });

    document.getElementById('btn-summary-hangar').addEventListener('click', async () => {
      if (this._adBusy) return;
      this._adBusy = true;
      try {
        soundEngine.playButton();
        cgBridge.clearAllBanners();
        await this._maybeShowMidgameAd();
        this.openHangar();
      } catch (err) {
        console.warn('[Starfall] Summary hangar fallback:', err);
        this.openHangar();
      } finally {
        this._adBusy = false;
      }
    });
  }

  _resizeCanvas() {
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.canvas.width = Math.floor(this.width * this.dpr);
    this.canvas.height = Math.floor(this.height * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }

  _initBackdrop() {
    this.stars = [];
    for (let i = 0; i < 180; i++) {
      const layer = (i % 3) + 1;
      this.stars.push({
        x: Math.random() * 2400 - 1200,
        y: Math.random() * 2400 - 1200,
        size: layer * 0.75 + Math.random() * 0.7,
        parallax: layer * 0.22,
        alpha: 0.25 + layer * 0.22,
        tint: i % 9 === 0 ? '#00f0ff' : i % 13 === 0 ? '#ffb800' : '#dce8ff'
      });
    }
    this.nebulas = [
      { x: -320, y: -220, r: 460, color: 'rgba(123, 44, 191, 0.14)' },
      { x: 420, y: 260, r: 520, color: 'rgba(0, 180, 216, 0.11)' },
      { x: -160, y: 420, r: 380, color: 'rgba(255, 46, 136, 0.08)' }
    ];
  }

  _persist() {
    cgBridge.saveData(SAVE_KEY, this.save);
  }

  showToast(message) {
    this.el.toast.textContent = message;
    this.el.toast.classList.remove('hidden');
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => {
      this.el.toast.classList.add('hidden');
    }, 2600);
  }

  toggleMute() {
    if (cgBridge.platformMuted) {
      this.showToast('Audio muted by CrazyGames platform settings');
      return;
    }
    this.save.muted = !this.save.muted;
    soundEngine.setUserMuted(this.save.muted);
    this._persist();
    this._refreshAudioUI();
  }

  toggleAutoAim() {
    this.save.autoAim = !this.save.autoAim;
    this._persist();
    this._refreshPauseUI();
    this.el.aimIcon.textContent = this.save.autoAim ? 'AUTO' : 'MOUSE';
    this.showToast(this.save.autoAim ? 'Auto-Aim enabled' : 'Manual Mouse Aim enabled');
  }

  _refreshAudioUI() {
    const muted = soundEngine.isEffectivelyMuted();
    this.el.muteIcon.textContent = muted ? '🔇' : '🔊';
    this.el.titleMuteLabel.textContent = muted ? '🔇 SOUND OFF' : '🔊 SOUND ON';
    this._refreshPauseUI();
  }

  _refreshPauseUI() {
    const muted = soundEngine.isEffectivelyMuted();
    this.el.pauseSoundState.textContent = cgBridge.platformMuted ? 'PLATFORM MUTED' : muted ? 'OFF' : 'ON';
    this.el.pauseAimState.textContent = this.save.autoAim ? 'AUTO-AIM' : 'MANUAL';
    this.el.pauseShakeState.textContent = this.save.screenShake ? 'ON' : 'OFF';
    this.el.aimIcon.textContent = this.save.autoAim ? 'AUTO' : 'MOUSE';
  }

  _hideAllOverlays() {
    this.el.screenTitle.classList.add('hidden');
    this.el.screenHangar.classList.add('hidden');
    this.el.screenUpgrade.classList.add('hidden');
    this.el.screenPause.classList.add('hidden');
    this.el.screenRevive.classList.add('hidden');
    this.el.screenSummary.classList.add('hidden');
  }

  _refreshTitleUI() {
    const ship = SHIPS.find((s) => s.id === this.save.selectedShip) || SHIPS[0];
    const unlockedCount = (this.save.achievements || []).length;
    this.el.titleShards.textContent = this.save.shards.toLocaleString();
    this.el.titleBestScore.textContent = this.save.bestScore.toLocaleString();
    this.el.titleMedals.textContent = `${unlockedCount} / ${ACHIEVEMENTS.length}`;
    this.el.titleShipName.textContent = ship.name;

    this.el.modeSelector.innerHTML = '';
    GAME_MODES.forEach((mode) => {
      const selected = (this.save.selectedMode || 'arcade') === mode.id;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `mode-btn ${selected ? 'selected' : ''}`;
      btn.innerHTML = `<div class="mode-tag">${mode.tag}</div><div class="mode-name">${mode.name}</div><div class="mode-desc">${mode.desc}</div>`;
      btn.onclick = () => {
        soundEngine.playButton();
        this.save.selectedMode = mode.id;
        this._persist();
        this._refreshTitleUI();
      };
      this.el.modeSelector.appendChild(btn);
    });
  }

  _unlockAchievement(id) {
    if (!this.save.achievements) this.save.achievements = [];
    if (this.save.achievements.includes(id)) return;
    const ach = ACHIEVEMENTS.find((a) => a.id === id);
    if (!ach) return;

    this.save.achievements.push(id);
    this.save.shards += ach.reward;
    this._persist();
    soundEngine.playAchievement();

    this.el.achTitle.textContent = `${ach.title} (+${ach.reward} ◆)`;
    this.el.achBanner.classList.remove('hidden');
    clearTimeout(this._achTimer);
    this._achTimer = setTimeout(() => {
      this.el.achBanner.classList.add('hidden');
    }, 3400);

    if (this.state === 'title') this._refreshTitleUI();
  }

  _renderMedals() {
    const unlocked = this.save.achievements || [];
    this.el.hangarMedalCount.textContent = `${unlocked.length}/${ACHIEVEMENTS.length}`;
    this.el.hangarMedalsPane.innerHTML = '';
    ACHIEVEMENTS.forEach((ach) => {
      const has = unlocked.includes(ach.id);
      const card = document.createElement('div');
      card.className = `medal-card ${has ? 'unlocked' : ''}`;
      card.innerHTML = `
        <div>
          <h4>${has ? '🏆 ' : '🔒 '}${ach.title}</h4>
          <p>${ach.desc}</p>
        </div>
        <span class="medal-reward">${has ? 'CLAIMED' : `+${ach.reward} ◆`}</span>
      `;
      this.el.hangarMedalsPane.appendChild(card);
    });
  }

  openHangar() {
    cgBridge.setGameplayActive(false);
    cgBridge.clearAllBanners();
    this._hideAllOverlays();
    this.el.hud.classList.add('hidden');
    this.el.footer.classList.add('hidden');
    this.el.touchControls.classList.add('hidden');
    this.el.touchSurgeBtn.classList.add('hidden');
    this.el.onboardingHint.classList.add('hidden');
    this.state = 'hangar';
    this._renderHangar();
    this.el.screenHangar.classList.remove('hidden');
    cgBridge.showResponsiveBanner('cg-banner-hangar');
  }

  closeHangar() {
    cgBridge.clearBanner('cg-banner-hangar');
    this._hideAllOverlays();
    this.state = 'title';
    this._refreshTitleUI();
    this.el.screenTitle.classList.remove('hidden');
  }

  _renderHangar() {
    this.el.hangarShards.textContent = this.save.shards.toLocaleString();
    const unlockedCount = (this.save.achievements || []).length;
    this.el.hangarMedalCount.textContent = `${unlockedCount}/${ACHIEVEMENTS.length}`;
    this._renderMedals();

    this.el.shipList.innerHTML = '';
    SHIPS.forEach((ship) => {
      const unlocked = this.save.unlockedShips.includes(ship.id);
      const selected = this.save.selectedShip === ship.id;
      const item = document.createElement('div');
      item.className = `ship-item ${selected ? 'selected' : ''}`;

      const previewWrap = document.createElement('div');
      previewWrap.className = 'ship-preview-wrap';

      const thumb = document.createElement('canvas');
      thumb.className = 'ship-thumb';
      thumb.width = 56;
      thumb.height = 56;
      const tctx = thumb.getContext('2d');
      tctx.save();
      tctx.translate(28, 28);
      tctx.rotate(-Math.PI / 4);
      this._drawShipGeometry(tctx, ship, 1.0, false, 0, 1.0);
      tctx.restore();

      const info = document.createElement('div');
      info.className = 'ship-info';
      const hullPct = Math.round((ship.stats.maxHp / 130) * 100);
      const spdPct = Math.round((ship.stats.speed / 320) * 100);
      const firePct = Math.round(((ship.stats.damage * ship.stats.projectiles) / ship.stats.fireInterval / 210) * 100);
      info.innerHTML = `
        <h4 style="color:${ship.colorPrimary}">${ship.name}</h4>
        <p>${ship.role}</p>
        <div class="ship-stat-bars">
          <div class="ship-mini-stat">HULL<div class="ship-mini-track"><div class="ship-mini-fill" style="width:${clamp(hullPct, 25, 100)}%;background:#2ee59d"></div></div></div>
          <div class="ship-mini-stat">SPEED<div class="ship-mini-track"><div class="ship-mini-fill" style="width:${clamp(spdPct, 25, 100)}%;background:#00f0ff"></div></div></div>
          <div class="ship-mini-stat">POWER<div class="ship-mini-track"><div class="ship-mini-fill" style="width:${clamp(firePct, 25, 100)}%;background:#ffb800"></div></div></div>
        </div>
      `;

      previewWrap.appendChild(thumb);
      previewWrap.appendChild(info);

      const btn = document.createElement('button');
      btn.className = `btn btn-sm ${selected ? 'btn-primary' : unlocked ? 'btn-secondary' : 'btn-ad'}`;
      if (selected) {
        btn.textContent = 'SELECTED';
        btn.disabled = true;
      } else if (unlocked) {
        btn.textContent = 'EQUIP';
        btn.onclick = () => {
          soundEngine.playButton();
          this.save.selectedShip = ship.id;
          this._persist();
          this._renderHangar();
          this._refreshTitleUI();
        };
      } else {
        btn.textContent = `UNLOCK ◆ ${ship.cost}`;
        btn.disabled = this.save.shards < ship.cost;
        btn.onclick = () => {
          if (this.save.shards < ship.cost) return;
          soundEngine.playLevelUp();
          this.save.shards -= ship.cost;
          this.save.unlockedShips.push(ship.id);
          this.save.selectedShip = ship.id;
          this._persist();
          if (this.save.unlockedShips.length >= 2) this._unlockAchievement('fleet_2');
          this._renderHangar();
          this._refreshTitleUI();
          this.showToast(`${ship.name} unlocked!`);
        };
      }
      item.appendChild(previewWrap);
      item.appendChild(btn);
      this.el.shipList.appendChild(item);
    });

    this.el.metaList.innerHTML = '';
    META_UPGRADES.forEach((up) => {
      const lvl = this.save.metaLevels[up.id] || 0;
      const maxed = lvl >= up.maxLevel;
      const cost = up.baseCost + lvl * up.stepCost;

      const item = document.createElement('div');
      item.className = 'meta-item';

      const info = document.createElement('div');
      info.className = 'meta-info';
      let dots = '';
      for (let i = 0; i < up.maxLevel; i++) {
        dots += `<span class="meta-dot ${i < lvl ? 'filled' : ''}"></span>`;
      }
      info.innerHTML = `<h4>${up.name} <span class="accent-cyan">Lv.${lvl}/${up.maxLevel}</span></h4><p>${up.desc}</p><div class="meta-level-dots">${dots}</div>`;

      const btn = document.createElement('button');
      btn.className = `btn btn-sm ${maxed ? 'btn-ghost' : 'btn-secondary'}`;
      if (maxed) {
        btn.textContent = 'MAXED';
        btn.disabled = true;
      } else {
        btn.textContent = `◆ ${cost}`;
        btn.disabled = this.save.shards < cost;
        btn.onclick = () => {
          if (this.save.shards < cost) return;
          soundEngine.playLevelUp();
          this.save.shards -= cost;
          this.save.metaLevels[up.id] = lvl + 1;
          this._persist();
          this._renderHangar();
        };
      }
      item.appendChild(info);
      item.appendChild(btn);
      this.el.metaList.appendChild(item);
    });
  }

  _createRun(attractMode = false) {
    const ship = SHIPS.find((s) => s.id === this.save.selectedShip) || SHIPS[0];
    const mode = GAME_MODES.find((gm) => gm.id === (this.save.selectedMode || 'arcade')) || GAME_MODES[0];
    const m = this.save.metaLevels;

    const maxHp = Math.round(ship.stats.maxHp + (m.hull || 0) * 15);
    const p = {
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      angle: -Math.PI / 2,
      radius: 17,
      ship,
      hp: maxHp,
      maxHp,
      speed: ship.stats.speed * (1 + (m.speed || 0) * 0.06),
      damage: ship.stats.damage * (1 + (m.damage || 0) * 0.1),
      fireInterval: ship.stats.fireInterval,
      bulletSpeed: ship.stats.bulletSpeed,
      bulletScale: 1,
      projectiles: ship.stats.projectiles,
      spread: ship.stats.spread,
      pierce: ship.stats.pierce,
      critChance: ship.stats.critChance + (m.crit || 0) * 0.04,
      critMult: 1.75,
      dashCooldown: ship.stats.dashCooldown,
      dashTimer: 0,
      dashActiveTimer: 0,
      dashVx: 0,
      dashVy: 0,
      invulnTimer: 0,
      magnetRadius: ship.stats.magnetRadius + (m.magnet || 0) * 24,
      xpMult: (1 + (m.greed || 0) * 0.15) * mode.xpMult,
      shardMult: (1 + (m.greed || 0) * 0.15) * mode.shardMult,
      orbitBlades: 0,
      orbitDamage: 16,
      orbitRadius: 74,
      orbitAngle: 0,
      vortexEvolution: false,
      chainLevel: 0,
      chainTimer: 0,
      stormEvolution: false,
      seekerCount: 0,
      seekerTimer: 0,
      meteorEvolution: false,
      novaLevel: 0,
      novaTimer: 0,
      cryoLevel: 0,
      dashBombLevel: 0,
      siphonChance: 0,
      fireTimer: 0,
      hitFlash: 0
    };

    this.run = {
      attractMode,
      mode,
      player: p,
      camX: 0,
      camY: 0,
      elapsed: 0,
      wave: 1,
      level: 1,
      xp: 0,
      nextXp: 60,
      score: 0,
      kills: 0,
      shardsEarned: 0,
      combo: 1,
      comboTimer: 0,
      reviveUsed: false,
      shardsDoubled: false,
      freeRerolls: 1,
      upgradeStacks: {},
      currentChoices: [],
      nextBossAt: mode.bossInterval,
      bossIndex: 0,
      spawnTimer: 0.4,
      beaconSpawnTimer: 18,
      surge: 0,
      surgeReadyNotified: false,
      surgeActiveTimer: 0,
      starfallStrikeTimer: 0,
      hitStopTimer: 0,
      milestonesHit: new Set(),
      shakeTime: 0,
      shakeMag: 0,
      bullets: [],
      enemyBullets: [],
      enemies: [],
      beacons: [],
      gems: [],
      particles: [],
      rings: [],
      arcs: [],
      starfalls: [],
      trail: [],
      texts: [],
      afterimages: []
    };

    this._newBestCelebrated = false;

    if (attractMode) {
      // Seed a lively cosmic skirmish immediately on load
      for (let i = 0; i < 10; i++) {
        this._spawnEnemy('swarmer');
      }
      p.orbitBlades = 2;
    }
  }

  startRun() {
    cgBridge.clearAllBanners();
    this._hideAllOverlays();
    this._createRun(false);
    this.state = 'playing';
    this.el.hud.classList.remove('hidden');
    this.el.footer.classList.remove('hidden');
    this.el.onboardingHint.classList.remove('hidden');
    this.el.onboardingHint.style.opacity = '1';
    if (this.touchUiVisible) {
      this.el.touchControls.classList.remove('hidden');
    } else {
      this.el.touchControls.classList.add('hidden');
    }
    this._refreshHUD();
    cgBridge.setGameplayActive(true);
    this.lastFrame = performance.now();
  }

  _triggerSurge() {
    const r = this.run;
    const p = r && r.player;
    if (!r || !p || r.surge < 100 || r.surgeActiveTimer > 0) return;

    r.surge = 0;
    r.surgeReadyNotified = false;
    r.surgeActiveTimer = 7.5;
    r.starfallStrikeTimer = 0.12;
    p.invulnTimer = Math.max(p.invulnTimer, 0.9);

    soundEngine.playSurgeStart();
    this._triggerShake(0.32, 8);
    this._addRing(p.x, p.y, 16, 260, '#ffb800', 0.45);
    this._spawnParticles(p.x, p.y, '#ffb800', 26, 280);

    if (!this.save.careerStats) this.save.careerStats = { totalSurges: 0, totalBeacons: 0, totalKills: 0 };
    this.save.careerStats.totalSurges += 1;
    this._persist();
    if (this.save.careerStats.totalSurges >= 3) this._unlockAchievement('surge_3');

    if (!r.milestonesHit.has('first_surge')) {
      r.milestonesHit.add('first_surge');
      r.shardsEarned += 5;
      this.showToast('STARFALL SURGE OVERDRIVE! (+5 ◆ Milestone)');
    } else {
      this.showToast('STARFALL SURGE OVERDRIVE!');
    }
  }

  pauseGame() {
    if (this.state !== 'playing') return;
    this.state = 'paused';
    cgBridge.setGameplayActive(false);
    this._refreshPauseUI();
    this.el.screenPause.classList.remove('hidden');
  }

  resumeGame() {
    if (this.state !== 'paused') return;
    this.el.screenPause.classList.add('hidden');
    this.state = 'playing';
    cgBridge.setGameplayActive(true);
    this.lastFrame = performance.now();
  }

  async _maybeShowMidgameAd() {
    if (!this.run || this.run.attractMode) return;
    // Respect player onboarding: avoid midgame ads on very short < 35s runs
    if (this.run.elapsed < 35) return;
    await cgBridge.requestMidgameAd();
  }

  _triggerDash() {
    const p = this.run && this.run.player;
    if (!p || p.dashTimer > 0 || p.dashActiveTimer > 0) return;

    let dx = 0;
    let dy = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) dy -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) dy += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) dx -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) dx += 1;
    if (this.touchStick.active) {
      dx += this.touchStick.dx;
      dy += this.touchStick.dy;
    }

    const len = Math.hypot(dx, dy);
    if (len > 0.05) {
      dx /= len;
      dy /= len;
    } else {
      dx = Math.cos(p.angle);
      dy = Math.sin(p.angle);
    }

    p.dashVx = dx * 860;
    p.dashVy = dy * 860;
    p.dashActiveTimer = 0.2;
    p.invulnTimer = Math.max(p.invulnTimer, 0.3);
    p.dashTimer = p.dashCooldown;

    soundEngine.playDash();
    this._addRing(p.x, p.y, 12, 75, p.ship.colorPrimary, 0.28);

    if (p.dashBombLevel > 0) {
      this._spawnDashExplosion(p.x, p.y, 95 + p.dashBombLevel * 20, p.damage * (1.2 + p.dashBombLevel * 0.6));
    }
  }

  _spawnDashExplosion(x, y, radius, damage) {
    this._addRing(x, y, 10, radius, '#ffb800', 0.32);
    this._spawnParticles(x, y, '#ffb800', 14, 220);
    for (let i = this.run.enemies.length - 1; i >= 0; i--) {
      const e = this.run.enemies[i];
      if (dist2(x, y, e.x, e.y) <= (radius + e.radius) ** 2) {
        this._damageEnemy(e, damage, true);
      }
    }
  }

  _loop(now) {
    const rawDt = (now - this.lastFrame) / 1000;
    this.lastFrame = now;
    const dt = Math.min(rawDt, 0.05);

    if (this.state === 'playing') {
      if (this.run && this.run.hitStopTimer > 0) {
        this.run.hitStopTimer = Math.max(0, this.run.hitStopTimer - dt);
        this._updateFX(dt * 0.25);
      } else {
        this._update(dt);
      }
    } else if (this.state === 'title' || this.state === 'hangar') {
      this._updateAttract(dt);
    }

    this._render();
    requestAnimationFrame((t) => this._loop(t));
  }

  _updateAttract(dt) {
    const r = this.run;
    if (!r) return;
    r.elapsed += dt;
    const p = r.player;

    // Gentle orbital autopilot for vibrant title screen backdrop
    p.angle = r.elapsed * 0.48;
    p.x = Math.cos(p.angle) * 150;
    p.y = Math.sin(p.angle * 1.4) * 90;
    p.orbitAngle += dt * 3.1;
    r.camX += (p.x - r.camX) * 0.06;
    r.camY += (p.y - r.camY) * 0.06;

    p.fireTimer -= dt;
    if (p.fireTimer <= 0 && r.enemies.length > 0) {
      p.fireTimer = 0.28;
      this._firePrimary(p);
    }

    if (r.enemies.length < 10) {
      this._spawnEnemy('swarmer');
    }

    this._updateBullets(dt);
    this._updateEnemies(dt, true);
    this._updateFX(dt);
  }

  _update(dt) {
    const r = this.run;
    const p = r.player;
    r.elapsed += dt;
    r.wave = Math.floor(r.elapsed / 28) + 1;

    // Fade onboarding hint after 6.5s
    if (r.elapsed > 6.5 && !this.el.onboardingHint.classList.contains('hidden')) {
      this.el.onboardingHint.classList.add('hidden');
    } else if (r.elapsed > 5.5) {
      this.el.onboardingHint.style.opacity = String(clamp(1 - (r.elapsed - 5.5), 0, 1));
    }

    if (r.wave >= 3 && !r.milestonesHit.has('wave_3')) {
      r.milestonesHit.add('wave_3');
      r.shardsEarned += 8;
      this.showToast('WAVE 3 REACHED! (+8 ◆ Milestone)');
    }
    if (r.wave >= 4) {
      this._unlockAchievement('wave_4');
    }

    // Active Starfall Surge Overdrive
    const surging = r.surgeActiveTimer > 0;
    if (surging) {
      r.surgeActiveTimer = Math.max(0, r.surgeActiveTimer - dt);
      r.starfallStrikeTimer -= dt;
      if (r.starfallStrikeTimer <= 0) {
        r.starfallStrikeTimer = 0.4;
        this._spawnStarfallStrike();
      }
    }

    if (r.comboTimer > 0) {
      r.comboTimer -= dt;
      if (r.comboTimer <= 0) r.combo = 1;
    }

    // Player movement
    if (p.dashTimer > 0) p.dashTimer = Math.max(0, p.dashTimer - dt);
    if (p.invulnTimer > 0) p.invulnTimer = Math.max(0, p.invulnTimer - dt);
    if (p.hitFlash > 0) p.hitFlash = Math.max(0, p.hitFlash - dt);

    const speedMult = surging ? 1.22 : 1.0;
    if (p.dashActiveTimer > 0) {
      p.dashActiveTimer -= dt;
      p.x += p.dashVx * dt;
      p.y += p.dashVy * dt;
      r.afterimages.push({ x: p.x, y: p.y, angle: p.angle, life: 0.22, color: surging ? '#ffb800' : p.ship.colorPrimary });
    } else {
      let mx = 0;
      let my = 0;
      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) my -= 1;
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) my += 1;
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) mx -= 1;
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) mx += 1;
      if (this.touchStick.active) {
        mx += this.touchStick.dx;
        my += this.touchStick.dy;
      }

      const mLen = Math.hypot(mx, my);
      if (mLen > 0.05) {
        mx /= Math.max(1, mLen);
        my /= Math.max(1, mLen);
        p.vx = mx * p.speed * speedMult;
        p.vy = my * p.speed * speedMult;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
      } else {
        p.vx *= 0.8;
        p.vy *= 0.8;
      }
    }

    // Ribbon engine contrail
    r.trail.push({
      x: p.x - Math.cos(p.angle) * 14,
      y: p.y - Math.sin(p.angle) * 14,
      life: 0.28,
      color: surging ? '#ffb800' : p.ship.colorPrimary
    });
    if (r.trail.length > 26) r.trail.shift();

    // Camera follow
    r.camX += (p.x - r.camX) * Math.min(1, dt * 10);
    r.camY += (p.y - r.camY) * Math.min(1, dt * 10);

    // Aiming (Auto-Aim nearest threat or Manual Mouse)
    let targetEnemy = null;
    if (this.save.autoAim || this.touchStick.active || !this.mouse.active) {
      let bestD2 = Infinity;
      for (const e of r.enemies) {
        const d = dist2(p.x, p.y, e.x, e.y);
        if (d < bestD2) {
          bestD2 = d;
          targetEnemy = e;
        }
      }
      if (targetEnemy) {
        p.angle = Math.atan2(targetEnemy.y - p.y, targetEnemy.x - p.x);
      } else if (Math.hypot(p.vx, p.vy) > 10) {
        p.angle = Math.atan2(p.vy, p.vx);
      }
    } else {
      const worldMouseX = r.camX - this.width / 2 + this.mouse.x;
      const worldMouseY = r.camY - this.height / 2 + this.mouse.y;
      p.angle = Math.atan2(worldMouseY - p.y, worldMouseX - p.x);
    }

    // Primary weapon auto-fire (boosted during Surge!)
    p.fireTimer -= dt;
    if (p.fireTimer <= 0 && (r.enemies.length > 0 || this.mouse.down || !this.save.autoAim)) {
      p.fireTimer = surging ? p.fireInterval * 0.6 : p.fireInterval;
      this._firePrimary(p);
      soundEngine.playShoot(p.ship.id);
    }

    // Secondary auto-weapons & Beacons
    this._updateSecondaryWeapons(dt);
    this._updateBeacons(dt);

    // Wave / Boss Spawning
    this._updateDirector(dt);

    // Entities
    this._updateBullets(dt);
    this._updateEnemyBullets(dt);
    this._updateEnemies(dt, false);
    this._updateGems(dt);
    this._updateFX(dt);

    if (r.shakeTime > 0) r.shakeTime = Math.max(0, r.shakeTime - dt);

    // Live high score celebration once per run
    if (!this._newBestCelebrated && this.save.bestScore > 0 && r.score > this.save.bestScore) {
      this._newBestCelebrated = true;
      cgBridge.triggerHappytime();
      this.showToast('NEW HIGH SCORE!');
    }

    this._refreshHUD();
  }

  _firePrimary(p) {
    const count = p.projectiles;
    const totalSpread = count > 1 ? p.spread : 0;
    for (let i = 0; i < count; i++) {
      const offset = count === 1 ? 0 : -totalSpread / 2 + (totalSpread * i) / (count - 1);
      const a = p.angle + offset;
      const isCrit = Math.random() < p.critChance;
      this.run.bullets.push({
        x: p.x + Math.cos(a) * 18,
        y: p.y + Math.sin(a) * 18,
        vx: Math.cos(a) * p.bulletSpeed,
        vy: Math.sin(a) * p.bulletSpeed,
        angle: a,
        damage: p.damage * (isCrit ? p.critMult : 1),
        crit: isCrit,
        pierce: p.pierce,
        hitIds: new Set(),
        life: 1.45,
        radius: 5.5 * p.bulletScale,
        color: isCrit ? '#ffb800' : p.ship.colorPrimary,
        homing: false
      });
    }
  }

  _updateSecondaryWeapons(dt) {
    const r = this.run;
    const p = r.player;

    // 1. Orbital Sawblades (or Vortex Buzzsaw Evolution)
    if (p.orbitBlades > 0) {
      p.orbitAngle += dt * (p.vortexEvolution ? 5.2 : 3.8);
      const orbitR = p.orbitRadius || 74;
      const bladeHitR = p.vortexEvolution ? 25 : 18;
      for (let b = 0; b < p.orbitBlades; b++) {
        const a = p.orbitAngle + (b * Math.PI * 2) / p.orbitBlades;
        const bx = p.x + Math.cos(a) * orbitR;
        const by = p.y + Math.sin(a) * orbitR;
        for (let i = r.enemies.length - 1; i >= 0; i--) {
          const e = r.enemies[i];
          if (e.orbitCd > 0) continue;
          if (dist2(bx, by, e.x, e.y) <= (bladeHitR + e.radius) ** 2) {
            e.orbitCd = p.vortexEvolution ? 0.16 : 0.25;
            this._damageEnemy(e, p.orbitDamage, p.vortexEvolution);
          }
        }
      }
    }

    // 2. Tesla Chain Arc (or Storm Singularity Evolution)
    if (p.chainLevel > 0) {
      p.chainTimer -= dt;
      if (p.chainTimer <= 0 && r.enemies.length > 0) {
        const baseCd = Math.max(0.85, 2.0 - p.chainLevel * 0.24);
        p.chainTimer = p.stormEvolution ? baseCd * 0.55 : baseCd;
        const hits = p.stormEvolution ? 8 : 2 + p.chainLevel;
        const arcDmg = p.damage * (0.9 + p.chainLevel * 0.35);
        let prevX = p.x;
        let prevY = p.y;
        const visited = new Set();
        for (let h = 0; h < hits; h++) {
          let best = null;
          let bestD2 = (p.stormEvolution ? 460 : 360) ** 2;
          for (const e of r.enemies) {
            if (visited.has(e.id)) continue;
            const d = dist2(prevX, prevY, e.x, e.y);
            if (d < bestD2) {
              bestD2 = d;
              best = e;
            }
          }
          if (!best) break;
          visited.add(best.id);
          r.arcs.push({ x1: prevX, y1: prevY, x2: best.x, y2: best.y, life: 0.18 });
          if (p.stormEvolution) {
            this._addRing(best.x, best.y, 8, 52, '#00f0ff', 0.22);
          }
          prevX = best.x;
          prevY = best.y;
          this._damageEnemy(best, arcDmg, p.stormEvolution);
        }
        if (visited.size > 0) soundEngine.playHit(true);
      }
    }

    // 3. Homing Micro-Missiles (or Meteor Barrage Evolution)
    if (p.seekerCount > 0) {
      p.seekerTimer -= dt;
      if (p.seekerTimer <= 0 && r.enemies.length > 0) {
        p.seekerTimer = p.meteorEvolution ? 1.25 : 1.65;
        for (let k = 0; k < p.seekerCount; k++) {
          const a = p.angle + (k - (p.seekerCount - 1) / 2) * 0.45;
          r.bullets.push({
            x: p.x,
            y: p.y,
            vx: Math.cos(a) * 440,
            vy: Math.sin(a) * 440,
            angle: a,
            damage: p.damage * (p.meteorEvolution ? 1.55 : 1.15),
            crit: p.meteorEvolution,
            pierce: 1,
            hitIds: new Set(),
            life: 2.5,
            radius: p.meteorEvolution ? 8 : 6,
            color: p.meteorEvolution ? '#ff52a8' : '#ffb800',
            homing: true,
            explosive: p.meteorEvolution
          });
        }
      }
    }

    // 4. Nova Shockwave
    if (p.novaLevel > 0) {
      p.novaTimer -= dt;
      if (p.novaTimer <= 0) {
        p.novaTimer = Math.max(2.0, 4.4 - p.novaLevel * 0.45);
        const radius = 140 + p.novaLevel * 32;
        const dmg = p.damage * (1.1 + p.novaLevel * 0.45);
        this._addRing(p.x, p.y, 18, radius, '#00f0ff', 0.35);
        for (let i = r.enemies.length - 1; i >= 0; i--) {
          const e = r.enemies[i];
          if (dist2(p.x, p.y, e.x, e.y) <= (radius + e.radius) ** 2) {
            this._damageEnemy(e, dmg, false);
          }
        }
      }
    }
  }

  _updateDirector(dt) {
    const r = this.run;
    const mode = r.mode || GAME_MODES[0];
    const activeBoss = r.enemies.some((e) => e.isBoss);

    // Boss wave check
    if (r.elapsed >= r.nextBossAt && !activeBoss) {
      r.nextBossAt += mode.bossInterval;
      this._spawnBoss();
    }

    // Regular wave spawns
    r.spawnTimer -= dt;
    const cap = Math.min(80, Math.round((16 + Math.floor(r.elapsed * 0.45)) * mode.spawnMult));
    if (r.spawnTimer <= 0 && r.enemies.length < cap) {
      const interval = Math.max(0.2, (1.05 - r.elapsed * 0.0045) / mode.spawnMult);
      r.spawnTimer = interval;

      const batch = r.elapsed > 40 ? 2 : 1;
      for (let i = 0; i < batch; i++) {
        const roll = Math.random();
        let kind = 'swarmer';
        if (r.elapsed > 15 && roll > 0.72) kind = 'splitter';
        if (r.elapsed > 26 && roll > 0.84) kind = 'charger';
        if (r.elapsed > 42 && roll > 0.91) kind = 'sniper';
        this._spawnEnemy(kind);
      }
    }
  }

  _spawnEnemy(kind, customPos = null) {
    const r = this.run;
    const mode = r.mode || GAME_MODES[0];
    const scale = 1 + r.elapsed * 0.018;
    const angle = Math.random() * Math.PI * 2;
    const spawnDist = Math.hypot(this.width, this.height) * 0.56 + 60;
    const x = customPos ? customPos.x : r.player.x + Math.cos(angle) * spawnDist;
    const y = customPos ? customPos.y : r.player.y + Math.sin(angle) * spawnDist;

    const defs = {
      swarmer: { hp: 24, speed: 138, radius: 13, color: '#ff2e88', xp: 12, score: 25, dmg: 12 },
      mini: { hp: 14, speed: 172, radius: 9, color: '#c77dff', xp: 8, score: 18, dmg: 8 },
      splitter: { hp: 56, speed: 102, radius: 18, color: '#9d4edd', xp: 24, score: 55, dmg: 16 },
      charger: { hp: 62, speed: 118, radius: 16, color: '#ffb800', xp: 28, score: 70, dmg: 20 },
      sniper: { hp: 48, speed: 88, radius: 15, color: '#ff4d6d', xp: 30, score: 80, dmg: 14 }
    };
    const d = defs[kind] || defs.swarmer;
    const eliteChance = mode.id === 'overdrive' ? 0.2 : 0.12;
    const isElite = !customPos && r.elapsed > 18 && kind !== 'mini' && Math.random() < eliteChance;
    const hpVal = Math.round(d.hp * scale * (isElite ? 2.5 : 1));
    if (isElite) this._addRing(x, y, 6, 36, '#ffb800', 0.4);

    r.enemies.push({
      id: Math.random().toString(36).slice(2),
      kind,
      isBoss: false,
      isElite,
      x,
      y,
      vx: 0,
      vy: 0,
      hp: hpVal,
      maxHp: hpVal,
      speed: (d.speed + Math.min(55, r.elapsed * 0.25)) * mode.enemySpeedMult,
      radius: isElite ? Math.round(d.radius * 1.42) : d.radius,
      color: isElite ? '#ffb800' : d.color,
      xp: d.xp * (isElite ? 3 : 1),
      score: d.score * (isElite ? 3 : 1),
      dmg: d.dmg + (isElite ? 6 : 0),
      angle: 0,
      hitFlash: 0,
      orbitCd: 0,
      stateTimer: randRange(1.2, 2.4),
      charging: false,
      chargeWait: 0,
      chargeDirX: 0,
      chargeDirY: 0
    });
  }

  _spawnStarfallStrike() {
    const r = this.run;
    const p = r.player;
    let tx = p.x + randRange(-260, 260);
    let ty = p.y + randRange(-180, 180);
    if (r.enemies.length > 0) {
      const target = r.enemies[Math.floor(Math.random() * r.enemies.length)];
      tx = target.x;
      ty = target.y;
    }
    r.starfalls.push({ x: tx, y: ty, life: 0.38, duration: 0.38 });
    this._addRing(tx, ty, 10, 92, '#ffb800', 0.32);
    this._spawnParticles(tx, ty, '#00f0ff', 14, 240);
    soundEngine.playStarfallStrike();

    const strikeDmg = p.damage * 2.4;
    for (let i = r.enemies.length - 1; i >= 0; i--) {
      const e = r.enemies[i];
      if (dist2(tx, ty, e.x, e.y) <= (92 + e.radius) ** 2) {
        this._damageEnemy(e, strikeDmg, true);
      }
    }
  }

  _updateBeacons(dt) {
    const r = this.run;
    const p = r.player;

    r.beaconSpawnTimer -= dt;
    if (r.beaconSpawnTimer <= 0 && r.beacons.length === 0) {
      r.beaconSpawnTimer = 30;
      const a = Math.random() * Math.PI * 2;
      const dist = randRange(440, 620);
      r.beacons.push({
        x: p.x + Math.cos(a) * dist,
        y: p.y + Math.sin(a) * dist,
        radius: 74,
        progress: 0,
        life: 32
      });
      this.showToast('ORBITAL SUPPLY BEACON DETECTED!');
    }

    for (let i = r.beacons.length - 1; i >= 0; i--) {
      const bc = r.beacons[i];
      bc.life -= dt;
      if (bc.life <= 0) {
        r.beacons.splice(i, 1);
        continue;
      }

      if (dist2(p.x, p.y, bc.x, bc.y) <= (bc.radius + p.radius) ** 2) {
        bc.progress += dt / 2.2;
        if (bc.progress >= 1) {
          r.beacons.splice(i, 1);
          soundEngine.playBeaconCaptured();
          this._addRing(bc.x, bc.y, 18, 220, '#2ee59d', 0.45);
          this._spawnParticles(bc.x, bc.y, '#2ee59d', 24, 260);
          r.score += 300;
          this._addSurge(35);

          for (let s = 0; s < 4; s++) {
            r.gems.push({
              type: 'shard',
              x: bc.x + randRange(-28, 28),
              y: bc.y + randRange(-28, 28),
              value: 2,
              color: '#ffb800',
              radius: 8,
              magnetized: true
            });
          }
          for (let x = 0; x < 5; x++) {
            r.gems.push({
              type: 'xp',
              x: bc.x + randRange(-36, 36),
              y: bc.y + randRange(-36, 36),
              value: 28,
              color: '#c77dff',
              radius: 7,
              magnetized: true
            });
          }
          r.gems.push({ type: 'heal', x: bc.x, y: bc.y, value: 25, color: '#2ee59d', radius: 9, magnetized: true });
          if (!this.save.careerStats) this.save.careerStats = { totalSurges: 0, totalBeacons: 0, totalKills: 0 };
          this.save.careerStats.totalBeacons += 1;
          this._persist();
          if (this.save.careerStats.totalBeacons >= 2) this._unlockAchievement('beacon_2');
          this.showToast('SUPPLY BEACON SECURED! +SHARDS & SURGE!');
        }
      } else {
        bc.progress = Math.max(0, bc.progress - dt * 0.2);
      }
    }
  }

  _addSurge(amount) {
    const r = this.run;
    if (!r || r.attractMode || r.surgeActiveTimer > 0) return;
    r.surge = Math.min(100, r.surge + amount);
    if (r.surge >= 100 && !r.surgeReadyNotified) {
      r.surgeReadyNotified = true;
      this.showToast('STARFALL SURGE READY! Press [E]');
    }
  }

  _spawnBoss() {
    const r = this.run;
    const idx = r.bossIndex;
    const name = BOSS_NAMES[idx % BOSS_NAMES.length];
    r.bossIndex += 1;

    const angle = Math.random() * Math.PI * 2;
    const dist = Math.min(this.width, this.height) * 0.52 + 80;
    const hp = Math.round(950 * (1 + idx * 0.85) * (1 + r.elapsed * 0.01));

    r.enemies.push({
      id: 'boss_' + idx,
      kind: 'boss',
      bossName: name,
      isBoss: true,
      x: r.player.x + Math.cos(angle) * dist,
      y: r.player.y + Math.sin(angle) * dist,
      vx: 0,
      vy: 0,
      hp,
      maxHp: hp,
      speed: 78,
      radius: 42,
      color: '#ff2e88',
      xp: 220,
      score: 1200 + idx * 500,
      dmg: 28,
      angle: 0,
      hitFlash: 0,
      orbitCd: 0,
      stateTimer: 2.0,
      patternStep: 0,
      beamWarmup: 0,
      beamActive: 0,
      beamAngle: 0,
      beamDir: 1
    });

    soundEngine.playBossWarn();
    this.showToast(`⚠ BOSS APPROACHING: ${name}`);
    this._triggerShake(0.35, 8);
  }

  _updateBullets(dt) {
    const r = this.run;
    for (let i = r.bullets.length - 1; i >= 0; i--) {
      const b = r.bullets[i];
      b.life -= dt;
      if (b.life <= 0) {
        r.bullets.splice(i, 1);
        continue;
      }

      if (b.homing && r.enemies.length > 0) {
        let best = null;
        let bestD = Infinity;
        for (const e of r.enemies) {
          const d = dist2(b.x, b.y, e.x, e.y);
          if (d < bestD) {
            bestD = d;
            best = e;
          }
        }
        if (best) {
          const targetA = Math.atan2(best.y - b.y, best.x - b.x);
          const curA = Math.atan2(b.vy, b.vx);
          let diff = targetA - curA;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          const speed = Math.hypot(b.vx, b.vy);
          const nextA = curA + clamp(diff, -5.5 * dt, 5.5 * dt);
          b.vx = Math.cos(nextA) * speed;
          b.vy = Math.sin(nextA) * speed;
          b.angle = nextA;
        }
      }

      b.x += b.vx * dt;
      b.y += b.vy * dt;

      for (let j = r.enemies.length - 1; j >= 0; j--) {
        const e = r.enemies[j];
        if (b.hitIds.has(e.id)) continue;
        if (dist2(b.x, b.y, e.x, e.y) <= (b.radius + e.radius) ** 2) {
          b.hitIds.add(e.id);
          this._damageEnemy(e, b.damage, b.crit);
          if (!r.attractMode && r.particles.length < 240) {
            this._spawnParticles(b.x, b.y, b.color, 3, 120);
          }
          if (b.explosive) {
            this._addRing(b.x, b.y, 12, 85, '#ff52a8', 0.28);
            this._spawnParticles(b.x, b.y, '#ffb800', 10, 210);
            for (let k = r.enemies.length - 1; k >= 0; k--) {
              const other = r.enemies[k];
              if (other !== e && dist2(b.x, b.y, other.x, other.y) <= (85 + other.radius) ** 2) {
                this._damageEnemy(other, b.damage * 0.75, false);
              }
            }
          }
          b.pierce -= 1;
          if (b.pierce <= 0) {
            r.bullets.splice(i, 1);
            break;
          }
        }
      }
    }
  }

  _updateEnemyBullets(dt) {
    const r = this.run;
    const p = r.player;
    for (let i = r.enemyBullets.length - 1; i >= 0; i--) {
      const eb = r.enemyBullets[i];
      eb.life -= dt;
      eb.x += eb.vx * dt;
      eb.y += eb.vy * dt;
      if (eb.life <= 0) {
        r.enemyBullets.splice(i, 1);
        continue;
      }
      if (p.invulnTimer <= 0 && dist2(eb.x, eb.y, p.x, p.y) <= (eb.radius + p.radius - 3) ** 2) {
        r.enemyBullets.splice(i, 1);
        this._hurtPlayer(eb.dmg);
      }
    }
  }

  _updateEnemies(dt, attractMode) {
    const r = this.run;
    const p = r.player;
    const cryoRadius2 = p.cryoLevel > 0 ? (135 + p.cryoLevel * 28) ** 2 : 0;

    for (let i = r.enemies.length - 1; i >= 0; i--) {
      const e = r.enemies[i];
      if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt);
      if (e.orbitCd > 0) e.orbitCd = Math.max(0, e.orbitCd - dt);

      const dx = p.x - e.x;
      const dy = p.y - e.y;
      const d = Math.hypot(dx, dy) || 1;

      // Keep action dense: wrap far offscreen enemies ahead of player
      const maxRange = Math.hypot(this.width, this.height) * 0.72 + 220;
      if (!e.isBoss && d > maxRange) {
        const warpA = Math.random() * Math.PI * 2;
        const warpD = Math.hypot(this.width, this.height) * 0.54 + 50;
        e.x = p.x + Math.cos(warpA) * warpD;
        e.y = p.y + Math.sin(warpA) * warpD;
        continue;
      }

      const cryoSlow = cryoRadius2 > 0 && d * d <= cryoRadius2 ? 0.72 : 1;

      if (e.kind === 'charger') {
        if (e.charging) {
          e.x += e.chargeDirX * 430 * dt;
          e.y += e.chargeDirY * 430 * dt;
          e.stateTimer -= dt;
          if (e.stateTimer <= 0) {
            e.charging = false;
            e.stateTimer = 2.1;
          }
        } else if (e.chargeWait > 0) {
          e.chargeWait -= dt;
          e.angle = Math.atan2(dy, dx);
          if (e.chargeWait <= 0) {
            e.charging = true;
            e.chargeDirX = Math.cos(e.angle);
            e.chargeDirY = Math.sin(e.angle);
            e.stateTimer = 0.55;
          }
        } else {
          e.angle = Math.atan2(dy, dx);
          e.x += (dx / d) * e.speed * cryoSlow * dt;
          e.y += (dy / d) * e.speed * cryoSlow * dt;
          if (d < 290) {
            e.chargeWait = 0.58;
          }
        }
      } else if (e.kind === 'sniper') {
        e.angle = Math.atan2(dy, dx);
        const moveFactor = d > 270 ? 1 : d < 180 ? -0.6 : 0;
        e.x += (dx / d) * e.speed * moveFactor * cryoSlow * dt;
        e.y += (dy / d) * e.speed * moveFactor * cryoSlow * dt;
        e.stateTimer -= dt;
        if (!attractMode && e.stateTimer <= 0 && d < 540) {
          e.stateTimer = 2.35;
          r.enemyBullets.push({
            x: e.x,
            y: e.y,
            vx: (dx / d) * 265,
            vy: (dy / d) * 265,
            radius: 6,
            dmg: e.dmg,
            life: 2.8,
            color: '#ff4d6d'
          });
        }
      } else if (e.isBoss) {
        e.angle += dt * 0.9;
        const bossSlow = e.beamWarmup > 0 || e.beamActive > 0 ? 0.25 : 1;
        e.x += (dx / d) * e.speed * cryoSlow * bossSlow * dt;
        e.y += (dy / d) * e.speed * cryoSlow * bossSlow * dt;

        if (!attractMode && e.beamWarmup > 0) {
          e.beamWarmup -= dt;
          if (e.beamWarmup <= 0) {
            e.beamActive = 1.15;
          }
        } else if (!attractMode && e.beamActive > 0) {
          e.beamActive -= dt;
          e.beamAngle += e.beamDir * 1.05 * dt;

          // Segment distance check for Sweeping Void Beam
          const beamLen = 780;
          const bx2 = e.x + Math.cos(e.beamAngle) * beamLen;
          const by2 = e.y + Math.sin(e.beamAngle) * beamLen;
          const ldx = bx2 - e.x;
          const ldy = by2 - e.y;
          const len2 = ldx * ldx + ldy * ldy;
          const tSeg = clamp(((p.x - e.x) * ldx + (p.y - e.y) * ldy) / len2, 0, 1);
          const cx = e.x + ldx * tSeg;
          const cy = e.y + ldy * tSeg;
          if (p.invulnTimer <= 0 && dist2(p.x, p.y, cx, cy) <= (p.radius + 11) ** 2) {
            this._hurtPlayer(22);
          }
        } else {
          e.stateTimer -= dt;
          if (!attractMode && e.stateTimer <= 0) {
            e.patternStep += 1;
            const mode = e.patternStep % 3;
            if (mode === 0) {
              e.stateTimer = 2.5;
              e.beamAngle = Math.atan2(dy, dx) - 0.52;
              e.beamDir = Math.random() < 0.5 ? 1 : -1;
              if (e.beamDir < 0) e.beamAngle += 1.04;
              e.beamWarmup = 1.05;
              soundEngine.playLaserCharge();
            } else {
              e.stateTimer = 1.6;
              const count = mode === 1 ? 10 : 6;
              const baseA = Math.atan2(dy, dx);
              for (let k = 0; k < count; k++) {
                const a = mode === 1
                  ? (k * Math.PI * 2) / count + e.angle
                  : baseA + (k - (count - 1) / 2) * 0.16;
                r.enemyBullets.push({
                  x: e.x,
                  y: e.y,
                  vx: Math.cos(a) * 245,
                  vy: Math.sin(a) * 245,
                  radius: 7,
                  dmg: 18,
                  life: 3.4,
                  color: '#ffb800'
                });
              }
            }
          }
        }
      } else {
        e.angle = Math.atan2(dy, dx);
        e.x += (dx / d) * e.speed * cryoSlow * dt;
        e.y += (dy / d) * e.speed * cryoSlow * dt;
      }

      // Soft separation between enemies
      if (i > 0) {
        const other = r.enemies[i - 1];
        const sdx = e.x - other.x;
        const sdy = e.y - other.y;
        const sd = Math.hypot(sdx, sdy) || 1;
        const minSep = e.radius + other.radius;
        if (sd < minSep) {
          const push = (minSep - sd) * 0.35;
          e.x += (sdx / sd) * push;
          e.y += (sdy / sd) * push;
        }
      }

      if (!attractMode && p.invulnTimer <= 0 && d < e.radius + p.radius - 3) {
        this._hurtPlayer(e.dmg);
      }
    }
  }

  _damageEnemy(enemy, amount, isCrit) {
    const r = this.run;
    const dmg = Math.max(1, Math.round(amount));
    enemy.hp -= dmg;
    enemy.hitFlash = 0.08;

    if (!r.attractMode) {
      soundEngine.playHit(isCrit);
      if (r.texts.length < 48) {
        r.texts.push({
          x: enemy.x + randRange(-8, 8),
          y: enemy.y - enemy.radius,
          vy: -42,
          text: isCrit ? `${dmg}!` : `${dmg}`,
          color: isCrit ? '#ffb800' : '#ffffff',
          life: 0.55,
          scale: isCrit ? 1.25 : 1
        });
      }
    }

    if (enemy.hp <= 0) {
      const idx = r.enemies.indexOf(enemy);
      if (idx !== -1) r.enemies.splice(idx, 1);
      this._onEnemyKilled(enemy);
    }
  }

  _onEnemyKilled(enemy) {
    const r = this.run;
    const p = r.player;

    this._spawnParticles(enemy.x, enemy.y, enemy.color, enemy.isBoss ? 38 : 11, enemy.isBoss ? 340 : 180);

    if (r.attractMode) return;

    soundEngine.playExplode(enemy.isBoss);
    r.kills += 1;
    r.combo = Math.min(5, +(r.combo + 0.1).toFixed(1));
    r.comboTimer = 2.6;
    const mode = r.mode || GAME_MODES[0];
    const surgeScoreMult = r.surgeActiveTimer > 0 ? 1.5 : 1.0;
    r.score += Math.round(enemy.score * r.combo * surgeScoreMult * mode.scoreMult);
    this._addSurge(enemy.isBoss ? 35 : enemy.isElite ? 10 : 2.8);

    if (r.kills >= 50) this._unlockAchievement('slayer_50');
    if (r.score >= 25000) this._unlockAchievement('score_25k');

    if (p.siphonChance > 0 && Math.random() < p.siphonChance) {
      p.hp = Math.min(p.maxHp, p.hp + 2);
    }

    // Splitter spawns 2 mini drones
    if (enemy.kind === 'splitter') {
      this._spawnEnemy('mini', { x: enemy.x + 12, y: enemy.y - 8 });
      this._spawnEnemy('mini', { x: enemy.x - 12, y: enemy.y + 8 });
    }

    // XP gem drop
    r.gems.push({
      type: 'xp',
      x: enemy.x,
      y: enemy.y,
      value: enemy.xp,
      color: enemy.xp >= 100 ? '#ffb800' : enemy.xp >= 24 ? '#c77dff' : '#00f0ff',
      radius: enemy.xp >= 100 ? 9 : 6,
      magnetized: false
    });

    // Star Shards & Special Drops
    if (enemy.isBoss) {
      r.hitStopTimer = 0.045;
      cgBridge.triggerHappytime();
      this._triggerShake(0.45, 11);
      this._addRing(enemy.x, enemy.y, 18, 260, '#ffb800', 0.45);
      for (let s = 0; s < 6; s++) {
        r.gems.push({
          type: 'shard',
          x: enemy.x + randRange(-36, 36),
          y: enemy.y + randRange(-36, 36),
          value: 4,
          color: '#ffb800',
          radius: 8,
          magnetized: true
        });
      }
      r.gems.push({ type: 'magnet_all', x: enemy.x, y: enemy.y, value: 1, color: '#2ee59d', radius: 10, magnetized: false });
      if (!r.milestonesHit.has('first_boss')) {
        r.milestonesHit.add('first_boss');
        r.shardsEarned += 15;
        this.showToast(`${enemy.bossName} DEFEATED! (+15 ◆ First Boss!)`);
      } else {
        this.showToast(`${enemy.bossName} DEFEATED!`);
      }
      this._unlockAchievement('boss_1');
    } else if (enemy.isElite) {
      for (let s = 0; s < 2; s++) {
        r.gems.push({
          type: 'shard',
          x: enemy.x + randRange(-14, 14),
          y: enemy.y + randRange(-14, 14),
          value: 2,
          color: '#ffb800',
          radius: 8,
          magnetized: false
        });
      }
    } else if (enemy.kind === 'splitter' || enemy.kind === 'charger' || Math.random() < 0.14) {
      r.gems.push({
        type: 'shard',
        x: enemy.x + randRange(-10, 10),
        y: enemy.y + randRange(-10, 10),
        value: 1,
        color: '#ffb800',
        radius: 7,
        magnetized: false
      });
    } else if (Math.random() < 0.025) {
      r.gems.push({ type: 'heal', x: enemy.x, y: enemy.y, value: 25, color: '#2ee59d', radius: 9, magnetized: false });
    } else if (Math.random() < 0.012) {
      r.gems.push({ type: 'magnet_all', x: enemy.x, y: enemy.y, value: 1, color: '#00f0ff', radius: 10, magnetized: false });
    }
  }

  _updateGems(dt) {
    const r = this.run;
    const p = r.player;
    const magR2 = p.magnetRadius ** 2;

    for (let i = r.gems.length - 1; i >= 0; i--) {
      const g = r.gems[i];
      const dx = p.x - g.x;
      const dy = p.y - g.y;
      const d2 = dx * dx + dy * dy;

      if (d2 <= magR2) g.magnetized = true;

      if (g.magnetized) {
        const d = Math.sqrt(d2) || 1;
        const speed = 560;
        g.x += (dx / d) * speed * dt;
        g.y += (dy / d) * speed * dt;
      }

      if (d2 <= (p.radius + g.radius + 6) ** 2) {
        r.gems.splice(i, 1);
        if (g.type === 'xp') {
          r.xp += Math.round(g.value * p.xpMult);
          this._addSurge(3.2);
          soundEngine.playGem(r.combo);
          if (r.xp >= r.nextXp) {
            this._triggerLevelUp();
            return;
          }
        } else if (g.type === 'shard') {
          const surgeMult = r.surgeActiveTimer > 0 ? 1.5 : 1.0;
          const gained = Math.max(1, Math.round(g.value * p.shardMult * surgeMult));
          r.shardsEarned += gained;
          this._addSurge(5);
          soundEngine.playGem(12);
          if (r.texts.length < 48) {
            r.texts.push({ x: p.x, y: p.y - 26, vy: -36, text: `+${gained} ◆`, color: '#ffb800', life: 0.7, scale: 1.15 });
          }
        } else if (g.type === 'heal') {
          p.hp = Math.min(p.maxHp, p.hp + g.value);
          soundEngine.playLevelUp();
          this.showToast(`+${g.value} Hull Repaired`);
        } else if (g.type === 'magnet_all') {
          r.gems.forEach((other) => {
            if (other.type === 'xp' || other.type === 'shard') other.magnetized = true;
          });
          this._addRing(p.x, p.y, 15, 220, '#00f0ff', 0.35);
          soundEngine.playLevelUp();
          this.showToast('SINGULARITY VACUUM!');
        }
      }
    }
  }

  _triggerLevelUp() {
    const r = this.run;
    r.xp -= r.nextXp;
    r.level += 1;
    r.nextXp = Math.round(r.nextXp * 1.28 + 30);

    soundEngine.playLevelUp();
    if (!r.milestonesHit.has('first_lvl')) {
      r.milestonesHit.add('first_lvl');
      r.shardsEarned += 3;
      this.showToast('FIRST LEVEL UP! (+3 ◆ Milestone)');
    }
    this.state = 'upgrade';
    cgBridge.setGameplayActive(false);
    this._populateUpgradeChoices();
    this.el.screenUpgrade.classList.remove('hidden');
  }

  _populateUpgradeChoices() {
    const r = this.run;
    const unlockedEvos = EVOLUTION_UPGRADES.filter((ev) => {
      if ((r.upgradeStacks[ev.id] || 0) >= ev.maxStack) return false;
      return Object.entries(ev.requires).every(([reqId, minLvl]) => (r.upgradeStacks[reqId] || 0) >= minLvl);
    });

    const eligible = IN_RUN_UPGRADES.filter((u) => (r.upgradeStacks[u.id] || 0) < u.maxStack);
    const pool = eligible.length >= 3 ? [...eligible] : [...IN_RUN_UPGRADES];

    // Fisher-Yates shuffle
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }

    if (unlockedEvos.length > 0) {
      r.currentChoices = [unlockedEvos[0], ...pool.slice(0, 2)];
    } else {
      r.currentChoices = pool.slice(0, 3);
    }

    this.el.upgradeChoices.innerHTML = '';
    r.currentChoices.forEach((up, idx) => {
      const stack = r.upgradeStacks[up.id] || 0;
      const btn = document.createElement('button');
      btn.className = `choice-card rarity-${up.rarity}`;
      btn.innerHTML = `
        <div class="choice-top">
          <span class="choice-icon">${up.icon}</span>
          <span>${up.tag} · ${up.rarity === 'evolution' ? 'APEX' : 'LV ' + (stack + 1)}</span>
        </div>
        <div class="choice-title">${up.title}</div>
        <div class="choice-desc">${up.desc}</div>
        <div style="margin-top:auto;font-size:11px;color:var(--text-muted)">Press [${idx + 1}]</div>
      `;
      btn.onclick = () => this._pickUpgradeByIndex(idx);
      this.el.upgradeChoices.appendChild(btn);
    });

    if (r.freeRerolls > 0) {
      this.el.btnRerollFree.classList.remove('hidden');
      this.el.freeRerollsLeft.textContent = r.freeRerolls;
    } else {
      this.el.btnRerollFree.classList.add('hidden');
    }

    if (cgBridge.canServeVideoAds()) {
      this.el.btnRerollAd.classList.remove('hidden');
    } else {
      this.el.btnRerollAd.classList.add('hidden');
    }
  }

  _pickUpgradeByIndex(index) {
    if (this.state !== 'upgrade' || !this.run) return;
    const choice = this.run.currentChoices[index];
    if (!choice) return;

    this.run.upgradeStacks[choice.id] = (this.run.upgradeStacks[choice.id] || 0) + 1;
    choice.apply(this.run.player);

    if (choice.rarity === 'evolution') {
      soundEngine.playEvolution();
      this._addRing(this.run.player.x, this.run.player.y, 16, 220, '#ffb800', 0.45);
      this._unlockAchievement('evolve_1');
      this.showToast(`WEAPON EVOLVED: ${choice.title}!`);
    } else {
      soundEngine.playButton();
    }

    this.el.screenUpgrade.classList.add('hidden');
    this.state = 'playing';
    cgBridge.setGameplayActive(true);
    this.lastFrame = performance.now();
    this._refreshHUD();
  }

  _hurtPlayer(amount) {
    const p = this.run.player;
    if (p.invulnTimer > 0) return;

    p.hp = Math.max(0, p.hp - amount);
    p.invulnTimer = 0.55;
    p.hitFlash = 0.16;
    this.run.combo = 1;
    this._triggerShake(0.24, 9);
    soundEngine.playHurt();

    if (p.hp <= 0) {
      this._handleDefeat();
    }
  }

  _handleDefeat() {
    cgBridge.setGameplayActive(false);
    const r = this.run;

    // Offer Second Wind Revive once per run if ads are available and player lasted >= 20s
    if (!r.reviveUsed && r.elapsed >= 20 && cgBridge.canServeVideoAds()) {
      this.state = 'revive';
      this.el.screenRevive.classList.remove('hidden');
      return;
    }

    this._finishToSummary();
  }

  _revivePlayer() {
    const r = this.run;
    const p = r.player;
    r.reviveUsed = true;
    p.hp = p.maxHp;
    p.invulnTimer = 2.2;
    this.el.screenRevive.classList.add('hidden');
    this.state = 'playing';

    // Clear nearby threats with golden shockwave
    this._addRing(p.x, p.y, 20, 320, '#ffb800', 0.5);
    this._spawnParticles(p.x, p.y, '#ffb800', 28, 300);
    r.enemyBullets = [];
    for (let i = r.enemies.length - 1; i >= 0; i--) {
      const e = r.enemies[i];
      if (!e.isBoss && dist2(p.x, p.y, e.x, e.y) < 320 * 320) {
        this._damageEnemy(e, e.maxHp + 10, true);
      }
    }

    soundEngine.playLevelUp();
    cgBridge.setGameplayActive(true);
    this.lastFrame = performance.now();
    this.showToast('SECOND WIND ACTIVATED!');
  }

  _finishToSummary() {
    this._hideAllOverlays();
    this.el.hud.classList.add('hidden');
    this.el.footer.classList.add('hidden');
    this.el.touchControls.classList.add('hidden');
    this.el.touchSurgeBtn.classList.add('hidden');
    this.el.onboardingHint.classList.add('hidden');
    this.state = 'summary';
    cgBridge.setGameplayActive(false);

    const r = this.run;
    const isNewBest = r.score > this.save.bestScore;
    if (isNewBest) {
      this.save.bestScore = r.score;
      cgBridge.triggerHappytime();
    }
    if (r.elapsed > this.save.bestTime) {
      this.save.bestTime = Math.floor(r.elapsed);
    }

    this.save.shards += r.shardsEarned;
    this._persist();
    this._refreshTitleUI();

    this.el.sumScore.textContent = r.score.toLocaleString();
    this.el.sumTime.textContent = formatTime(r.elapsed);
    this.el.sumWave.textContent = `W${r.wave} · L${r.level}`;
    this.el.sumKills.textContent = r.kills.toLocaleString();
    this.el.sumShards.textContent = `+${r.shardsEarned}`;

    if (isNewBest && r.score > 0) {
      this.el.sumNewBest.classList.remove('hidden');
    } else {
      this.el.sumNewBest.classList.add('hidden');
    }

    if (r.shardsEarned > 0 && cgBridge.canServeVideoAds()) {
      this.el.btnDoubleShards.classList.remove('hidden');
    } else {
      this.el.btnDoubleShards.classList.add('hidden');
    }

    this.el.screenSummary.classList.remove('hidden');
    cgBridge.showResponsiveBanner('cg-banner-summary');
  }

  _spawnParticles(x, y, color, count, speed) {
    const r = this.run;
    if (r.particles.length > 260) return;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = speed * randRange(0.35, 1);
      r.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        life: randRange(0.22, 0.52),
        maxLife: 0.52,
        size: randRange(2, 4.5),
        color
      });
    }
  }

  _addRing(x, y, r0, r1, color, duration) {
    this.run.rings.push({ x, y, r0, r1, color, life: duration, duration });
  }

  _triggerShake(duration, mag) {
    if (!this.save.screenShake) return;
    this.run.shakeTime = Math.max(this.run.shakeTime, duration);
    this.run.shakeMag = Math.max(this.run.shakeMag, mag);
  }

  _updateFX(dt) {
    const r = this.run;
    for (let i = r.particles.length - 1; i >= 0; i--) {
      const pt = r.particles[i];
      pt.life -= dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vx *= 0.94;
      pt.vy *= 0.94;
      if (pt.life <= 0) r.particles.splice(i, 1);
    }
    for (let i = r.rings.length - 1; i >= 0; i--) {
      const rg = r.rings[i];
      rg.life -= dt;
      if (rg.life <= 0) r.rings.splice(i, 1);
    }
    for (let i = r.arcs.length - 1; i >= 0; i--) {
      r.arcs[i].life -= dt;
      if (r.arcs[i].life <= 0) r.arcs.splice(i, 1);
    }
    for (let i = r.afterimages.length - 1; i >= 0; i--) {
      r.afterimages[i].life -= dt;
      if (r.afterimages[i].life <= 0) r.afterimages.splice(i, 1);
    }
    for (let i = r.starfalls.length - 1; i >= 0; i--) {
      r.starfalls[i].life -= dt;
      if (r.starfalls[i].life <= 0) r.starfalls.splice(i, 1);
    }
    for (let i = r.trail.length - 1; i >= 0; i--) {
      r.trail[i].life -= dt;
      if (r.trail[i].life <= 0) r.trail.splice(i, 1);
    }
    for (let i = r.texts.length - 1; i >= 0; i--) {
      const tx = r.texts[i];
      tx.life -= dt;
      tx.y += tx.vy * dt;
      if (tx.life <= 0) r.texts.splice(i, 1);
    }
  }

  _refreshHUD() {
    const r = this.run;
    const p = r.player;

    this.el.hpText.textContent = `${Math.ceil(p.hp)} / ${p.maxHp}`;
    this.el.hpFill.style.width = `${clamp((p.hp / p.maxHp) * 100, 0, 100)}%`;
    this.el.level.textContent = `LVL ${r.level}`;
    this.el.wave.textContent = `WAVE ${r.wave}`;
    this.el.xpFill.style.width = `${clamp((r.xp / r.nextXp) * 100, 0, 100)}%`;
    this.el.timer.textContent = formatTime(r.elapsed);
    this.el.score.textContent = r.score.toLocaleString();
    this.el.shards.textContent = r.shardsEarned.toLocaleString();

    if (r.combo > 1.05) {
      this.el.combo.classList.remove('hidden');
      this.el.combo.textContent = `x${r.combo.toFixed(1)}`;
    } else {
      this.el.combo.classList.add('hidden');
    }

    // Surge HUD meter
    if (r.surgeActiveTimer > 0) {
      const sp = clamp((r.surgeActiveTimer / 7.5) * 100, 0, 100);
      this.el.surgeFill.style.width = `${sp}%`;
      this.el.surgeText.textContent = `ACTIVE ${r.surgeActiveTimer.toFixed(1)}s`;
      this.el.surgePill.classList.remove('ready');
      this.el.surgePill.classList.add('active');
      this.el.touchSurgeBtn.classList.add('hidden');
    } else {
      const sp = clamp(r.surge, 0, 100);
      this.el.surgeFill.style.width = `${sp}%`;
      const ready = sp >= 100;
      this.el.surgeText.textContent = ready ? 'READY!' : `${Math.floor(sp)}%`;
      this.el.surgePill.classList.remove('active');
      this.el.surgePill.classList.toggle('ready', ready);
      if (this.touchUiVisible && ready) {
        this.el.touchSurgeBtn.classList.remove('hidden');
      } else {
        this.el.touchSurgeBtn.classList.add('hidden');
      }
    }

    const dashReady = p.dashTimer <= 0;
    const dashPct = dashReady ? 100 : clamp((1 - p.dashTimer / p.dashCooldown) * 100, 0, 100);
    this.el.dashFill.style.width = `${dashPct}%`;
    this.el.dashLabel.textContent = dashReady ? 'DASH READY' : `${p.dashTimer.toFixed(1)}s`;

    const boss = r.enemies.find((e) => e.isBoss);
    if (boss) {
      this.el.bossBar.classList.remove('hidden');
      this.el.bossName.textContent = boss.bossName;
      const pct = Math.max(0, Math.round((boss.hp / boss.maxHp) * 100));
      this.el.bossPct.textContent = `${pct}%`;
      this.el.bossFill.style.width = `${pct}%`;
    } else {
      this.el.bossBar.classList.add('hidden');
    }

    // Weapon chips summary
    const chips = [];
    if (p.projectiles > 1) chips.push(`Bolts ×${p.projectiles}`);
    if (p.orbitBlades > 0) chips.push(`Blades ×${p.orbitBlades}`);
    if (p.chainLevel > 0) chips.push(`Arc Lv.${p.chainLevel}`);
    if (p.seekerCount > 0) chips.push(`Missiles ×${p.seekerCount}`);
    if (p.novaLevel > 0) chips.push(`Nova Lv.${p.novaLevel}`);
    if (p.cryoLevel > 0) chips.push(`Cryo Lv.${p.cryoLevel}`);
    this.el.weapons.innerHTML = chips.map((c) => `<span class="weapon-chip">${c}</span>`).join('');
  }

  _render() {
    const ctx = this.ctx;
    const w = this.width;
    const h = this.height;
    const r = this.run;

    // Deep cosmic background
    const bgGrad = ctx.createRadialGradient(w * 0.5, h * 0.4, 40, w * 0.5, h * 0.5, Math.max(w, h) * 0.85);
    bgGrad.addColorStop(0, '#0f1333');
    bgGrad.addColorStop(0.55, '#070a1c');
    bgGrad.addColorStop(1, '#04050f');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    if (!r) return;

    let shakeX = 0;
    let shakeY = 0;
    if (r.shakeTime > 0) {
      shakeX = randRange(-r.shakeMag, r.shakeMag);
      shakeY = randRange(-r.shakeMag, r.shakeMag);
    }

    // Parallax nebula & stars
    for (const neb of this.nebulas) {
      const nx = w / 2 + ((neb.x - r.camX * 0.14) % 1600);
      const ny = h / 2 + ((neb.y - r.camY * 0.14) % 1200);
      const ng = ctx.createRadialGradient(nx, ny, 10, nx, ny, neb.r);
      ng.addColorStop(0, neb.color);
      ng.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = ng;
      ctx.beginPath();
      ctx.arc(nx, ny, neb.r, 0, Math.PI * 2);
      ctx.fill();
    }

    const wrapW = w + 120;
    const wrapH = h + 120;
    for (const st of this.stars) {
      const sx = (((st.x - r.camX * st.parallax) % wrapW) + wrapW) % wrapW - 60;
      const sy = (((st.y - r.camY * st.parallax) % wrapH) + wrapH) % wrapH - 60;
      ctx.globalAlpha = st.alpha;
      ctx.fillStyle = st.tint;
      ctx.fillRect(sx, sy, st.size, st.size);
    }
    ctx.globalAlpha = 1;

    // World space transform
    ctx.save();
    ctx.translate(w / 2 - r.camX + shakeX, h / 2 - r.camY + shakeY);

    // Subtle spatial sector grid
    const gridStep = 140;
    const startX = Math.floor((r.camX - w / 2) / gridStep) * gridStep;
    const endX = r.camX + w / 2 + gridStep;
    const startY = Math.floor((r.camY - h / 2) / gridStep) * gridStep;
    const endY = r.camY + h / 2 + gridStep;
    ctx.strokeStyle = 'rgba(0, 240, 255, 0.045)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let gx = startX; gx <= endX; gx += gridStep) {
      ctx.moveTo(gx, startY);
      ctx.lineTo(gx, endY);
    }
    for (let gy = startY; gy <= endY; gy += gridStep) {
      ctx.moveTo(startX, gy);
      ctx.lineTo(endX, gy);
    }
    ctx.stroke();

    const p = r.player;

    // Cryo field aura
    if (p.cryoLevel > 0) {
      const cryoR = 135 + p.cryoLevel * 28;
      ctx.beginPath();
      ctx.arc(p.x, p.y, cryoR, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(0, 240, 255, 0.22)';
      ctx.fillStyle = 'rgba(0, 240, 255, 0.045)';
      ctx.lineWidth = 2;
      ctx.fill();
      ctx.stroke();
    }

    // Orbital Supply Beacons
    for (const bc of r.beacons) {
      ctx.save();
      ctx.translate(bc.x, bc.y);
      const pulse = 1 + Math.sin(r.elapsed * 5) * 0.05;
      ctx.beginPath();
      ctx.arc(0, 0, bc.radius * pulse, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(46, 229, 157, 0.65)';
      ctx.fillStyle = 'rgba(46, 229, 157, 0.08)';
      ctx.lineWidth = 2.5;
      ctx.fill();
      ctx.stroke();

      if (bc.progress > 0) {
        ctx.beginPath();
        ctx.arc(0, 0, bc.radius * 0.85, -Math.PI / 2, -Math.PI / 2 + bc.progress * Math.PI * 2);
        ctx.strokeStyle = '#ffb800';
        ctx.lineWidth = 5;
        ctx.stroke();
      }

      ctx.rotate(r.elapsed * 1.4);
      ctx.fillStyle = '#2ee59d';
      ctx.shadowColor = '#2ee59d';
      ctx.shadowBlur = 14;
      this._drawStar(ctx, 4, 15, 7);
      ctx.restore();
    }

    // Ribbon engine contrail
    if (r.trail.length > 1) {
      for (let i = 1; i < r.trail.length; i++) {
        const prev = r.trail[i - 1];
        const curr = r.trail[i];
        ctx.beginPath();
        ctx.moveTo(prev.x, prev.y);
        ctx.lineTo(curr.x, curr.y);
        ctx.strokeStyle = curr.color;
        ctx.globalAlpha = clamp(curr.life * 2.1, 0, 0.55);
        ctx.lineWidth = (i / r.trail.length) * 6;
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }

    // Gems & Pickups
    for (const g of r.gems) {
      ctx.save();
      ctx.translate(g.x, g.y);
      ctx.fillStyle = g.color;
      ctx.shadowColor = g.color;
      ctx.shadowBlur = 10;
      if (g.type === 'heal') {
        ctx.fillRect(-3, -8, 6, 16);
        ctx.fillRect(-8, -3, 16, 6);
      } else if (g.type === 'magnet_all') {
        ctx.beginPath();
        ctx.arc(0, 0, g.radius, 0, Math.PI * 2);
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.5;
        ctx.stroke();
      } else {
        ctx.rotate(Math.PI / 4);
        ctx.fillRect(-g.radius * 0.72, -g.radius * 0.72, g.radius * 1.44, g.radius * 1.44);
      }
      ctx.restore();
    }

    // Expanding rings
    for (const rg of r.rings) {
      const t = 1 - rg.life / rg.duration;
      const rad = rg.r0 + (rg.r1 - rg.r0) * t;
      ctx.beginPath();
      ctx.arc(rg.x, rg.y, rad, 0, Math.PI * 2);
      ctx.strokeStyle = rg.color;
      ctx.globalAlpha = 1 - t;
      ctx.lineWidth = 3.5;
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    // Dash afterimages
    for (const ai of r.afterimages) {
      ctx.save();
      ctx.translate(ai.x, ai.y);
      ctx.rotate(ai.angle);
      ctx.globalAlpha = ai.life * 2.2;
      ctx.fillStyle = ai.color;
      ctx.beginPath();
      ctx.moveTo(18, 0);
      ctx.lineTo(-14, 11);
      ctx.lineTo(-9, 0);
      ctx.lineTo(-14, -11);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // Enemies
    for (const e of r.enemies) {
      // Charger laser telegraph
      if (e.kind === 'charger' && e.chargeWait > 0) {
        ctx.save();
        ctx.strokeStyle = 'rgba(255, 184, 0, 0.55)';
        ctx.setLineDash([8, 6]);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(e.x, e.y);
        ctx.lineTo(e.x + Math.cos(e.angle) * 280, e.y + Math.sin(e.angle) * 280);
        ctx.stroke();
        ctx.restore();
      }

      // Boss Sweeping Void Beam (Telegraph + Active Laser)
      if (e.isBoss && (e.beamWarmup > 0 || e.beamActive > 0)) {
        const bx2 = e.x + Math.cos(e.beamAngle) * 780;
        const by2 = e.y + Math.sin(e.beamAngle) * 780;
        ctx.save();
        if (e.beamWarmup > 0) {
          ctx.strokeStyle = 'rgba(255, 46, 136, 0.75)';
          ctx.setLineDash([12, 8]);
          ctx.lineWidth = 3;
        } else {
          ctx.strokeStyle = '#ff2e88';
          ctx.shadowColor = '#ffb800';
          ctx.shadowBlur = 22;
          ctx.lineWidth = 18;
          ctx.beginPath();
          ctx.moveTo(e.x, e.y);
          ctx.lineTo(bx2, by2);
          ctx.stroke();
          ctx.strokeStyle = '#fff5cc';
          ctx.lineWidth = 6;
        }
        ctx.beginPath();
        ctx.moveTo(e.x, e.y);
        ctx.lineTo(bx2, by2);
        ctx.stroke();
        ctx.restore();
      }

      ctx.save();
      ctx.translate(e.x, e.y);
      ctx.rotate(e.angle);
      ctx.fillStyle = e.hitFlash > 0 ? '#ffffff' : e.color;
      ctx.shadowColor = e.color;
      ctx.shadowBlur = e.isBoss ? 22 : e.isElite ? 16 : 10;

      if (e.isElite) {
        ctx.beginPath();
        ctx.arc(0, 0, e.radius + 5, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(255, 184, 0, 0.75)';
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      if (e.kind === 'splitter') {
        this._drawPoly(ctx, 6, e.radius);
        ctx.fillStyle = '#e0aaff';
        this._drawPoly(ctx, 6, e.radius * 0.48);
      } else if (e.kind === 'sniper') {
        this._drawPoly(ctx, 4, e.radius);
        ctx.fillStyle = '#ffd166';
        ctx.beginPath();
        ctx.arc(0, 0, e.radius * 0.34, 0, Math.PI * 2);
        ctx.fill();
      } else if (e.isBoss) {
        this._drawPoly(ctx, 8, e.radius);
        ctx.strokeStyle = '#ffb800';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, e.radius * 0.76, 0, Math.PI * 1.4);
        ctx.stroke();
        ctx.fillStyle = '#ffb800';
        ctx.beginPath();
        ctx.arc(0, 0, e.radius * 0.38, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Swarmer / Charger sharp layered wedge
        ctx.beginPath();
        ctx.moveTo(e.radius * 1.25, 0);
        ctx.lineTo(-e.radius * 0.9, e.radius * 0.85);
        ctx.lineTo(-e.radius * 0.45, 0);
        ctx.lineTo(-e.radius * 0.9, -e.radius * 0.85);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#ffe6f2';
        ctx.beginPath();
        ctx.moveTo(e.radius * 0.55, 0);
        ctx.lineTo(-e.radius * 0.25, e.radius * 0.3);
        ctx.lineTo(-e.radius * 0.25, -e.radius * 0.3);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();

      // Tiny HP bar for damaged larger non-boss foes
      if (!e.isBoss && e.hp < e.maxHp && e.maxHp >= 45) {
        const bw = e.radius * 2;
        ctx.fillStyle = 'rgba(0,0,0,0.6)';
        ctx.fillRect(e.x - bw / 2, e.y - e.radius - 10, bw, 4);
        ctx.fillStyle = '#ff2e88';
        ctx.fillRect(e.x - bw / 2, e.y - e.radius - 10, bw * (e.hp / e.maxHp), 4);
      }
    }

    // Player Starfighter (multi-part hull + surge overdrive halo)
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.angle);

    if (r.surgeActiveTimer > 0) {
      ctx.beginPath();
      ctx.arc(0, 0, p.radius + 14 + Math.sin(r.elapsed * 24) * 3, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255, 184, 0, 0.85)';
      ctx.fillStyle = 'rgba(255, 184, 0, 0.12)';
      ctx.lineWidth = 3;
      ctx.fill();
      ctx.stroke();
    }

    this._drawShipGeometry(ctx, p.ship, 1.0, p.hitFlash > 0, r.elapsed, r.surgeActiveTimer > 0 ? 1.5 : 1.0);

    if (p.invulnTimer > 0) {
      ctx.beginPath();
      ctx.arc(0, 0, p.radius + 7, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255, 184, 0, 0.75)';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    ctx.restore();

    // Orbital Sawblades (or Vortex Buzzsaw Evolution)
    if (p.orbitBlades > 0) {
      const orbitR = p.orbitRadius || 74;
      const bladeOuter = p.vortexEvolution ? 20 : 14;
      const bladeInner = p.vortexEvolution ? 8 : 5;
      for (let b = 0; b < p.orbitBlades; b++) {
        const a = p.orbitAngle + (b * Math.PI * 2) / p.orbitBlades;
        const bx = p.x + Math.cos(a) * orbitR;
        const by = p.y + Math.sin(a) * orbitR;
        ctx.save();
        ctx.translate(bx, by);
        ctx.rotate(r.elapsed * (p.vortexEvolution ? 16 : 12));
        ctx.fillStyle = p.vortexEvolution ? '#ffb800' : '#00f0ff';
        ctx.shadowColor = p.vortexEvolution ? '#ffb800' : '#00f0ff';
        ctx.shadowBlur = p.vortexEvolution ? 18 : 12;
        this._drawStar(ctx, p.vortexEvolution ? 6 : 4, bladeOuter, bladeInner);
        ctx.restore();
      }
    }

    // Player Bullets (tapered glowing bolts with hot white core)
    for (const b of r.bullets) {
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.rotate(b.angle);
      ctx.fillStyle = b.color;
      ctx.shadowColor = b.color;
      ctx.shadowBlur = 12;
      ctx.fillRect(-b.radius * 1.55, -b.radius * 0.5, b.radius * 3.1, b.radius);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-b.radius * 0.9, -b.radius * 0.22, b.radius * 2.0, b.radius * 0.44);
      ctx.restore();
    }

    // Starfall Meteor Strikes (orbital beams during Surge!)
    for (const sf of r.starfalls) {
      const a = clamp(sf.life / sf.duration, 0, 1);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.strokeStyle = '#ffb800';
      ctx.shadowColor = '#00f0ff';
      ctx.shadowBlur = 18;
      ctx.lineWidth = 10 * a;
      ctx.beginPath();
      ctx.moveTo(sf.x + 28, sf.y - 420);
      ctx.lineTo(sf.x, sf.y);
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 4 * a;
      ctx.stroke();
      ctx.restore();
    }

    // Enemy Bullets
    for (const eb of r.enemyBullets) {
      ctx.beginPath();
      ctx.arc(eb.x, eb.y, eb.radius, 0, Math.PI * 2);
      ctx.fillStyle = eb.color;
      ctx.shadowColor = eb.color;
      ctx.shadowBlur = 10;
      ctx.fill();
      ctx.shadowBlur = 0;
    }

    // Tesla Lightning Arcs
    for (const arc of r.arcs) {
      ctx.save();
      ctx.strokeStyle = '#72efdd';
      ctx.shadowColor = '#00f0ff';
      ctx.shadowBlur = 12;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(arc.x1, arc.y1);
      const midX = (arc.x1 + arc.x2) / 2 + randRange(-14, 14);
      const midY = (arc.y1 + arc.y2) / 2 + randRange(-14, 14);
      ctx.lineTo(midX, midY);
      ctx.lineTo(arc.x2, arc.y2);
      ctx.stroke();
      ctx.restore();
    }

    // Particles
    for (const pt of r.particles) {
      ctx.globalAlpha = clamp(pt.life / pt.maxLife, 0, 1);
      ctx.fillStyle = pt.color;
      ctx.fillRect(pt.x - pt.size / 2, pt.y - pt.size / 2, pt.size, pt.size);
    }
    ctx.globalAlpha = 1;

    // Floating Damage Numbers
    ctx.textAlign = 'center';
    for (const tx of r.texts) {
      ctx.globalAlpha = clamp(tx.life * 1.8, 0, 1);
      ctx.fillStyle = tx.color;
      ctx.font = `800 ${Math.round(13 * tx.scale)}px Bahnschrift, Segoe UI, sans-serif`;
      ctx.fillText(tx.text, tx.x, tx.y);
    }
    ctx.globalAlpha = 1;

    ctx.restore();

    // Surge Overdrive gold-cyan edge glow & Low-Hull warning vignette
    if (this.state === 'playing') {
      if (r.surgeActiveTimer > 0) {
        const g = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.36, w / 2, h / 2, Math.max(w, h) * 0.68);
        g.addColorStop(0, 'rgba(0,0,0,0)');
        g.addColorStop(1, 'rgba(255, 184, 0, 0.22)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
      } else if (p.hp / p.maxHp < 0.32) {
        const pulse = 0.16 + Math.sin(r.elapsed * 8) * 0.08;
        const g = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.36, w / 2, h / 2, Math.max(w, h) * 0.68);
        g.addColorStop(0, 'rgba(0,0,0,0)');
        g.addColorStop(1, `rgba(255, 46, 136, ${pulse.toFixed(2)})`);
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
      }
      this._renderEdgeIndicators(ctx, w, h, r);
    }
  }

  _renderEdgeIndicators(ctx, w, h, r) {
    const pad = 34;
    const targets = [];
    for (const e of r.enemies) {
      if (e.isBoss) targets.push({ x: e.x, y: e.y, color: '#ff2e88', label: 'BOSS' });
    }
    for (const bc of r.beacons) {
      targets.push({ x: bc.x, y: bc.y, color: '#2ee59d', label: 'BEACON' });
    }

    for (const tgt of targets) {
      const sx = tgt.x - r.camX + w / 2;
      const sy = tgt.y - r.camY + h / 2;
      if (sx >= 16 && sx <= w - 16 && sy >= 16 && sy <= h - 16) continue;

      const ang = Math.atan2(sy - h / 2, sx - w / 2);
      const ix = clamp(sx, pad, w - pad);
      const iy = clamp(sy, pad + 36, h - pad);

      ctx.save();
      ctx.translate(ix, iy);
      ctx.rotate(ang);
      ctx.fillStyle = tgt.color;
      ctx.shadowColor = tgt.color;
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.moveTo(12, 0);
      ctx.lineTo(-8, 7);
      ctx.lineTo(-5, 0);
      ctx.lineTo(-8, -7);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  _drawShipGeometry(ctx, ship, scale, hitFlash, elapsed, flameMult) {
    ctx.save();
    ctx.scale(scale, scale);
    const flameLen = (13 + Math.sin(elapsed * 42) * 4) * flameMult;

    if (ship.id === 'nova') {
      // Twin outer thruster flames
      ctx.fillStyle = ship.colorAccent;
      for (const fy of [-9, 9]) {
        ctx.beginPath();
        ctx.moveTo(-12, fy - 3.2);
        ctx.lineTo(-12 - flameLen, fy);
        ctx.lineTo(-12, fy + 3.2);
        ctx.closePath();
        ctx.fill();
      }
      // Broad scatter frigate wings
      ctx.shadowColor = ship.colorPrimary;
      ctx.shadowBlur = 16;
      ctx.fillStyle = hitFlash ? '#ff4d6d' : ship.colorPrimary;
      ctx.beginPath();
      ctx.moveTo(20, 0);
      ctx.lineTo(2, 11);
      ctx.lineTo(-12, 18);
      ctx.lineTo(-16, 10);
      ctx.lineTo(-10, 4);
      ctx.lineTo(-15, 0);
      ctx.lineTo(-10, -4);
      ctx.lineTo(-16, -10);
      ctx.lineTo(-12, -18);
      ctx.lineTo(2, -11);
      ctx.closePath();
      ctx.fill();
      // Gold core canopy
      ctx.fillStyle = ship.colorAccent;
      ctx.beginPath();
      ctx.moveTo(9, 0);
      ctx.lineTo(-3, 5.5);
      ctx.lineTo(-6, 0);
      ctx.lineTo(-3, -5.5);
      ctx.closePath();
      ctx.fill();
    } else if (ship.id === 'phantom') {
      // Needle-nose stealth rail-dart
      ctx.fillStyle = ship.colorAccent;
      ctx.beginPath();
      ctx.moveTo(-14, -4);
      ctx.lineTo(-14 - flameLen * 1.15, 0);
      ctx.lineTo(-14, 4);
      ctx.closePath();
      ctx.fill();

      ctx.shadowColor = ship.colorPrimary;
      ctx.shadowBlur = 16;
      ctx.fillStyle = hitFlash ? '#ff4d6d' : ship.colorPrimary;
      ctx.beginPath();
      ctx.moveTo(25, 0);
      ctx.lineTo(4, 5);
      ctx.lineTo(10, 14);
      ctx.lineTo(-14, 12);
      ctx.lineTo(-10, 4);
      ctx.lineTo(-17, 0);
      ctx.lineTo(-10, -4);
      ctx.lineTo(-14, -12);
      ctx.lineTo(10, -14);
      ctx.lineTo(4, -5);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = ship.colorAccent;
      ctx.fillRect(-5, -1.6, 20, 3.2);
    } else {
      // Vanguard MK-I swept interceptor
      ctx.fillStyle = ship.colorAccent;
      for (const fy of [-6, 6]) {
        ctx.beginPath();
        ctx.moveTo(-11, fy - 3);
        ctx.lineTo(-11 - flameLen, fy);
        ctx.lineTo(-11, fy + 3);
        ctx.closePath();
        ctx.fill();
      }

      ctx.shadowColor = ship.colorPrimary;
      ctx.shadowBlur = 16;
      ctx.fillStyle = hitFlash ? '#ff4d6d' : ship.colorPrimary;
      ctx.beginPath();
      ctx.moveTo(23, 0);
      ctx.lineTo(2, 7);
      ctx.lineTo(-13, 16);
      ctx.lineTo(-8, 6);
      ctx.lineTo(-15, 0);
      ctx.lineTo(-8, -6);
      ctx.lineTo(-13, -16);
      ctx.lineTo(2, -7);
      ctx.closePath();
      ctx.fill();

      // Accent wing stripes & gold cockpit visor
      ctx.fillStyle = '#e0fbff';
      ctx.beginPath();
      ctx.moveTo(15, 0);
      ctx.lineTo(1, 3.5);
      ctx.lineTo(1, -3.5);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = ship.colorAccent;
      ctx.beginPath();
      ctx.moveTo(10, 0);
      ctx.lineTo(-2, 4.5);
      ctx.lineTo(-2, -4.5);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  _drawPoly(ctx, sides, radius) {
    ctx.beginPath();
    for (let i = 0; i < sides; i++) {
      const a = (i * Math.PI * 2) / sides;
      const px = Math.cos(a) * radius;
      const py = Math.sin(a) * radius;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
  }

  _drawStar(ctx, points, outerR, innerR) {
    ctx.beginPath();
    for (let i = 0; i < points * 2; i++) {
      const rad = i % 2 === 0 ? outerR : innerR;
      const a = (i * Math.PI) / points;
      const px = Math.cos(a) * rad;
      const py = Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
  }
}

const game = new StarfallGame();
game.boot();
