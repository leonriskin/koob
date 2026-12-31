// Pluggable interstitial ads. Frequency rules live here; providers only show an ad.
// Interstitial only between runs, after a loss, and only when the session caps allow it.

import { CONFIG } from './config.js';

export function interstitialDue({ lostPrevious, sessionMs, runsSinceAd }) {
  if (!lostPrevious) return false;
  if (sessionMs < CONFIG.adMinSessionSeconds * 1000) return false;
  if (runsSinceAd < CONFIG.adEveryRuns) return false;
  return true;
}

function nativeBridge() {
  try {
    if (typeof window.KoobNative?.showInterstitial === 'function') return 'method';
    if (typeof window.ReactNativeWebView?.postMessage === 'function') return 'react-native';
    if (typeof window.webkit?.messageHandlers?.koob?.postMessage === 'function') return 'webkit';
    return null;
  } catch {
    return null;
  }
}

function crazySdk() {
  try {
    return window.CrazyGames?.SDK || null;
  } catch {
    return null;
  }
}

export function detectAdProvider() {
  if (nativeBridge()) return 'native';
  if (crazySdk()) return 'crazygames';
  return 'noop';
}

function noopProvider() {
  return {
    name: 'noop',
    async init() { return true; },
    gameplayStart() {},
    gameplayStop() {},
    happyTime() {},
    async showInterstitial() { return false; }
  };
}

function nativeProvider(hooks) {
  let settle = null;

  function finish(shown) {
    if (!settle) return;
    const done = settle;
    settle = null;
    done(shown);
  }

  function onHostMessage(data) {
    const payload = typeof data === 'string' ? safeParse(data) : data;
    if (!payload || payload.source !== 'koob-native') return;
    if (payload.type === 'interstitialStarted') hooks.onAdStart?.();
    if (payload.type === 'interstitialFinished') finish(true);
    if (payload.type === 'interstitialError') finish(false);
  }

  function safeParse(text) {
    try { return JSON.parse(text); } catch { return null; }
  }

  return {
    name: 'native',
    async init() {
      window.koobOnNativeAd = onHostMessage;
      window.addEventListener('message', event => onHostMessage(event.data));
      return true;
    },
    gameplayStart() {},
    gameplayStop() {},
    happyTime() {},
    showInterstitial() {
      const bridge = nativeBridge();
      if (!bridge) return Promise.resolve(false);
      hooks.onAdStart?.();
      const request = {
        source: 'koob',
        type: 'showInterstitial',
        childDirected: true,
        underAgeOfConsent: true,
        nonPersonalized: true,
        maxAdContentRating: 'G'
      };
      return new Promise(resolve => {
        const timer = setTimeout(() => finish(false), CONFIG.adNativeTimeoutMs);
        settle = shown => {
          clearTimeout(timer);
          hooks.onAdEnd?.();
          resolve(shown);
        };
        try {
          if (bridge === 'method') {
            Promise.resolve(window.KoobNative.showInterstitial(request)).then(
              () => finish(true),
              () => finish(false)
            );
            return;
          }
          const message = JSON.stringify(request);
          if (bridge === 'react-native') window.ReactNativeWebView.postMessage(message);
          else window.webkit.messageHandlers.koob.postMessage(message);
        } catch {
          finish(false);
        }
      });
    }
  };
}

function crazyGamesProvider(hooks) {
  let active = false;
  let playing = false;
  let adOpen = false;

  return {
    name: 'crazygames',
    async init() {
      const sdk = crazySdk();
      if (!sdk || typeof sdk.init !== 'function') return false;
      try {
        await sdk.init();
        active = sdk.environment === 'local' || sdk.environment === 'crazygames';
        return active;
      } catch {
        active = false;
        return false;
      }
    },
    gameplayStart() {
      if (!active || playing) return;
      playing = true;
      try { crazySdk()?.game?.gameplayStart(); } catch {}
    },
    gameplayStop() {
      if (!active || !playing) return;
      playing = false;
      try { crazySdk()?.game?.gameplayStop(); } catch {}
    },
    happyTime() {
      if (!active) return;
      try { crazySdk()?.game?.happytime(); } catch {}
    },
    showInterstitial() {
      const sdk = active ? crazySdk() : null;
      if (!sdk?.ad?.requestAd) return Promise.resolve(false);
      return new Promise(resolve => {
        let settled = false;
        const finish = shown => {
          if (settled) return;
          settled = true;
          if (adOpen) {
            adOpen = false;
            hooks.onAdEnd?.();
          }
          resolve(shown);
        };
        try {
          sdk.ad.requestAd('midgame', {
            adStarted: () => {
              adOpen = true;
              hooks.onAdStart?.();
            },
            adFinished: () => finish(true),
            adError: () => finish(false)
          });
        } catch {
          finish(false);
        }
      });
    }
  };
}

export function createAds(hooks = {}) {
  const sessionStartedAt = hooks.now ? hooks.now() : Date.now();
  const now = () => (hooks.now ? hooks.now() : Date.now());
  let provider = noopProvider();
  let runsSinceAd = 0;
  let lostPrevious = false;
  let adOpen = false;

  const wrapped = {
    onAdStart() {
      adOpen = true;
      hooks.onAdStart?.();
    },
    onAdEnd() {
      adOpen = false;
      hooks.onAdEnd?.();
    }
  };

  async function init() {
    const kind = detectAdProvider();
    if (kind === 'native') provider = nativeProvider(wrapped);
    else if (kind === 'crazygames') provider = crazyGamesProvider(wrapped);
    else provider = noopProvider();
    await provider.init();
    return provider.name;
  }

  function noteLoss() {
    lostPrevious = true;
    runsSinceAd += 1;
  }

  async function maybeShowAfterLoss() {
    const due = interstitialDue({
      lostPrevious,
      sessionMs: now() - sessionStartedAt,
      runsSinceAd
    });
    lostPrevious = false;
    if (!due) return false;
    runsSinceAd = 0;
    return provider.showInterstitial();
  }

  return {
    init,
    noteLoss,
    maybeShowAfterLoss,
    gameplayStart: () => provider.gameplayStart(),
    gameplayStop: () => provider.gameplayStop(),
    happyTime: () => provider.happyTime(),
    get providerName() { return provider.name; },
    get adOpen() { return adOpen; },
    get runsSinceAd() { return runsSinceAd; }
  };
}
