/**
 * CrazyGames HTML5 SDK v3 Bridge
 * Safely handles init, gameplayStart/Stop, audio settings, user/data persistence,
 * midgame/rewarded video ads, banners, and graceful offline/adblock fallback.
 */
const STORAGE_PREFIX = 'starfall_surge_v1_';

class CrazyGamesBridge {
  constructor() {
    this.sdk = null;
    this.initialized = false;
    this.environment = 'disabled';
    this.hasAdblock = false;
    this.gameplayActive = false;
    this.platformMuted = false;
    this.user = null;
    this.systemInfo = null;
    this.qaSimMode = new URLSearchParams(window.location.search).get('qa') === '1';
    this.activeBanners = new Set();
    this._onMuteCallbacks = [];
    this._onPauseForAd = null;
    this._onResumeAfterAd = null;
  }

  _swallowPromise(val) {
    if (val && typeof val.then === 'function') {
      val.catch(() => {});
    }
  }

  onPlatformMuteChange(cb) {
    this._onMuteCallbacks.push(cb);
  }

  setAdLifecycleHandlers({ onPause, onResume }) {
    this._onPauseForAd = onPause;
    this._onResumeAfterAd = onResume;
  }

  async init() {
    const cg = window.CrazyGames && window.CrazyGames.SDK;
    if (!cg) {
      this.environment = 'disabled';
      this.initialized = true;
      return;
    }

    this.sdk = cg;
    try {
      await cg.init();
      this.environment = cg.environment || 'disabled';
      this.initialized = true;

      if (cg.game && this.environment !== 'disabled' && typeof cg.game.loadingStart === 'function') {
        this._swallowPromise(cg.game.loadingStart());
      }

      if (cg.game && cg.game.settings) {
        this.platformMuted = Boolean(cg.game.settings.muteAudio);
        if (typeof cg.game.addSettingsChangeListener === 'function') {
          cg.game.addSettingsChangeListener((newSettings) => {
            const nextMute = Boolean(newSettings && newSettings.muteAudio);
            if (nextMute !== this.platformMuted) {
              this.platformMuted = nextMute;
              this._onMuteCallbacks.forEach((cb) => cb(this.platformMuted));
            }
          });
        }
      }

      if (cg.user) {
        this.systemInfo = cg.user.systemInfo || null;
        if (this.environment !== 'disabled' && typeof cg.user.getUser === 'function') {
          try {
            this.user = await cg.user.getUser();
          } catch (_) {
            this.user = null;
          }
        }
      }

      if (cg.ad && this.environment !== 'disabled' && typeof cg.ad.hasAdblock === 'function') {
        try {
          this.hasAdblock = Boolean(await cg.ad.hasAdblock());
        } catch (_) {
          this.hasAdblock = false;
        }
      }
    } catch (err) {
      console.warn('[CGBridge] SDK init fallback:', err);
      this.environment = 'disabled';
      this.initialized = true;
    } finally {
      try {
        if (this.initialized && this.environment !== 'disabled' && this.sdk && this.sdk.game && typeof this.sdk.game.loadingStop === 'function') {
          this._swallowPromise(this.sdk.game.loadingStop());
        }
      } catch (_) {
        // Ignore loadingStop failures in disabled environment
      }
    }
  }

  isMobileDevice() {
    if (this.systemInfo && this.systemInfo.device && this.systemInfo.device.type) {
      return this.systemInfo.device.type === 'mobile' || this.systemInfo.device.type === 'tablet';
    }
    const coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
    return coarse && window.innerWidth <= 1024;
  }

  canServeVideoAds() {
    if (this.qaSimMode) return true;
    return Boolean(this.sdk && this.sdk.ad && this.environment !== 'disabled' && !this.hasAdblock);
  }

  setGameplayActive(active) {
    const next = Boolean(active);
    if (next === this.gameplayActive) return;
    this.gameplayActive = next;
    try {
      if (this.sdk && this.sdk.game && this.environment !== 'disabled') {
        if (next && typeof this.sdk.game.gameplayStart === 'function') {
          this._swallowPromise(this.sdk.game.gameplayStart());
        } else if (!next && typeof this.sdk.game.gameplayStop === 'function') {
          this._swallowPromise(this.sdk.game.gameplayStop());
        }
      }
    } catch (_) {
      // Non-fatal in local preview
    }
  }

  triggerHappytime() {
    try {
      if (this.sdk && this.sdk.game && this.environment !== 'disabled' && typeof this.sdk.game.happytime === 'function') {
        this._swallowPromise(this.sdk.game.happytime());
      }
    } catch (_) {
      // Ignore outside CrazyGames
    }
  }

  requestMidgameAd() {
    return new Promise((resolve) => {
      if (!this.sdk || !this.sdk.ad || this.environment === 'disabled') {
        resolve({ played: false, reason: 'disabled' });
        return;
      }

      let finished = false;
      let startTimeout = null;

      const done = (result) => {
        if (finished) return;
        finished = true;
        clearTimeout(startTimeout);
        if (this._onResumeAfterAd) this._onResumeAfterAd();
        resolve(result);
      };

      // Guard against stalled local/webview ad requests that never emit callbacks
      startTimeout = setTimeout(() => {
        done({ played: false, reason: 'timeout' });
      }, 3500);

      try {
        const ret = this.sdk.ad.requestAd('midgame', {
          adStarted: () => {
            clearTimeout(startTimeout);
            if (this._onPauseForAd) this._onPauseForAd();
          },
          adFinished: () => done({ played: true }),
          adError: (error) => done({ played: false, reason: error || 'error' })
        });
        if (ret && typeof ret.then === 'function') {
          ret.catch((err) => done({ played: false, reason: err || 'rejected' }));
        }
      } catch (err) {
        done({ played: false, reason: 'exception' });
      }
    });
  }

  requestRewardedAd() {
    return new Promise((resolve) => {
      if (this.qaSimMode && this.environment === 'disabled') {
        if (this._onPauseForAd) this._onPauseForAd();
        setTimeout(() => {
          if (this._onResumeAfterAd) this._onResumeAfterAd();
          resolve({ rewarded: true, simulated: true });
        }, 700);
        return;
      }

      if (!this.canServeVideoAds()) {
        resolve({ rewarded: false, reason: this.hasAdblock ? 'adblock' : 'unavailable' });
        return;
      }

      let finished = false;
      let startTimeout = null;

      const done = (result) => {
        if (finished) return;
        finished = true;
        clearTimeout(startTimeout);
        if (this._onResumeAfterAd) this._onResumeAfterAd();
        resolve(result);
      };

      startTimeout = setTimeout(() => {
        done({ rewarded: false, reason: 'timeout' });
      }, 3500);

      try {
        const ret = this.sdk.ad.requestAd('rewarded', {
          adStarted: () => {
            clearTimeout(startTimeout);
            if (this._onPauseForAd) this._onPauseForAd();
          },
          adFinished: () => done({ rewarded: true }),
          adError: (error) => done({ rewarded: false, reason: error || 'error' })
        });
        if (ret && typeof ret.then === 'function') {
          ret.catch((err) => done({ rewarded: false, reason: err || 'rejected' }));
        }
      } catch (err) {
        done({ rewarded: false, reason: 'exception' });
      }
    });
  }

  async showResponsiveBanner(containerId) {
    const el = document.getElementById(containerId);
    if (!el) return;
    if (!this.sdk || !this.sdk.banner || this.environment !== 'crazygames' || this.hasAdblock) {
      el.classList.add('hidden');
      return;
    }

    el.classList.remove('hidden');
    const rect = el.getBoundingClientRect();
    const visibleInViewport =
      rect.width >= 250 &&
      rect.height >= 50 &&
      rect.top >= 0 &&
      rect.bottom <= window.innerHeight &&
      rect.left >= 0 &&
      rect.right <= window.innerWidth;

    if (!visibleInViewport) {
      el.classList.add('hidden');
      return;
    }

    try {
      await Promise.resolve(this.sdk.banner.requestResponsiveBanner(containerId));
      this.activeBanners.add(containerId);
    } catch (_) {
      el.classList.add('hidden');
    }
  }

  clearBanner(containerId) {
    const el = document.getElementById(containerId);
    if (el) el.classList.add('hidden');
    try {
      if (this.sdk && this.sdk.banner && this.activeBanners.has(containerId)) {
        this._swallowPromise(this.sdk.banner.clearBanner(containerId));
      }
    } catch (_) {
      // Ignore
    }
    this.activeBanners.delete(containerId);
  }

  clearAllBanners() {
    this.activeBanners.forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.classList.add('hidden');
    });
    this.activeBanners.clear();
    try {
      if (this.sdk && this.sdk.banner && typeof this.sdk.banner.clearAllBanners === 'function') {
        this._swallowPromise(this.sdk.banner.clearAllBanners());
      }
    } catch (_) {
      // Ignore
    }
  }

  loadSave(key, fallback) {
    let raw = null;
    try {
      if (this.sdk && this.sdk.data && this.environment !== 'disabled') {
        const res = this.sdk.data.getItem(STORAGE_PREFIX + key);
        if (typeof res === 'string') {
          raw = res;
        } else {
          this._swallowPromise(res);
        }
      }
    } catch (_) {
      raw = null;
    }
    if (!raw) {
      try {
        raw = window.localStorage.getItem(STORAGE_PREFIX + key);
      } catch (_) {
        raw = null;
      }
    }
    if (!raw) return fallback;
    try {
      return { ...fallback, ...JSON.parse(raw) };
    } catch (_) {
      return fallback;
    }
  }

  saveData(key, value) {
    const serialized = JSON.stringify(value);
    try {
      window.localStorage.setItem(STORAGE_PREFIX + key, serialized);
    } catch (_) {
      // Ignore restricted storage
    }
    try {
      if (this.sdk && this.sdk.data && this.environment !== 'disabled') {
        this._swallowPromise(this.sdk.data.setItem(STORAGE_PREFIX + key, serialized));
      }
    } catch (_) {
      // Ignore if data module is disabled in portal
    }
  }
}

export const cgBridge = new CrazyGamesBridge();
