(function () {
  'use strict';
  if (window.__ytHelperInjected) return;
  window.__ytHelperInjected = true;

  const TAG = '[YT Helper Inject]';
  const log = (msg) => console.log(TAG, msg);

  const AD_KEYS = ['adPlacements', 'playerAds', 'adSlots', 'adBreakHeartbeatParams'];

  const stripAds = (obj) => {
    if (obj === null || typeof obj !== 'object') return obj;
    if (Array.isArray(obj)) return obj.map(stripAds);

    const out = {};
    for (const key in obj) {
      if (!Object.prototype.hasOwnProperty.call(obj, key)) continue;
      if (AD_KEYS.includes(key)) {
        if (key === 'adBreakHeartbeatParams') out[key] = undefined;
        else out[key] = key === 'adSlots' ? undefined : [];
        continue;
      }
      out[key] = stripAds(obj[key]);
    }
    return out;
  };

  const trapYtInitial = (propName) => {
    let stored = undefined;
    Object.defineProperty(window, propName, {
      configurable: true,
      enumerable: true,
      get: () => stored,
      set: (value) => {
        if (value && typeof value === 'object') {
          AD_KEYS.forEach((key) => {
            if (key in value) {
              if (key === 'adBreakHeartbeatParams') value[key] = undefined;
              else value[key] = key === 'adSlots' ? undefined : [];
            }
          });
        }
        stored = value;
      },
    });
  };

  trapYtInitial('ytInitialPlayerResponse');
  trapYtInitial('ytInitialData');

  const origFetch = window.fetch;
  const isAdUrl = (url) =>
    /doubleclick|googlesyndication|googleadservices|googletagmanager|google-analytics|adservice\.google|pagead\/viewthroughconversion/i.test(
      url
    );

  window.fetch = async function (...args) {
    const req = args[0];
    const url = typeof req === 'string' ? req : req && req.url;
    if (typeof url !== 'string') return origFetch.apply(this, args);

    if (isAdUrl(url)) {
      log('บล็อก fetch ไปยังโฆษณา: ' + url);
      return new Response('', { status: 200, statusText: 'OK' });
    }

    const response = await origFetch.apply(this, args);

    if (typeof url === 'string' && (url.includes('/youtubei/v1/player') || url.includes('/youtubei/v1/next'))) {
      try {
        const text = await response.clone().text();
        if (text && (text.includes('adPlacements') || text.includes('playerAds') || text.includes('adSlots'))) {
          const data = stripAds(JSON.parse(text));
          const clean = JSON.stringify(data);
          return new Response(clean, {
            status: response.status,
            statusText: response.statusText,
            headers: response.headers,
          });
        }
      } catch (e) {}
    }
    return response;
  };

  const origOpen = XMLHttpRequest.prototype.open;
  const origSend = XMLHttpRequest.prototype.send;

  XMLHttpRequest.prototype.open = function (method, url, ...rest) {
    this._ytUrl = url;
    return origOpen.call(this, method, url, ...rest);
  };

  XMLHttpRequest.prototype.send = function (...args) {
    const xhr = this;
    const url = String(this._ytUrl || '');

    if (isAdUrl(url)) {
      try {
        xhr.abort();
      } catch (e) {}
      return;
    }

    if (url.includes('/youtubei/v1/player') || url.includes('/youtubei/v1/next')) {
      const handler = function () {
        if (xhr.readyState === 4) {
          try {
            const text = xhr.responseText;
            if (
              text &&
              (text.includes('adPlacements') || text.includes('playerAds') || text.includes('adSlots'))
            ) {
              const data = stripAds(JSON.parse(text));
              const clean = JSON.stringify(data);
              Object.defineProperty(xhr, 'responseText', {
                configurable: true,
                get: () => clean,
              });
              Object.defineProperty(xhr, 'response', {
                configurable: true,
                get: () => clean,
              });
            }
          } catch (e) {}
        }
      };
      xhr.addEventListener('readystatechange', handler);
      xhr.addEventListener('load', handler);
    }

    return origSend.apply(this, args);
  };

  /* ===========================================================
     ป้องกัน AdBlock detection ของ YouTube
     =========================================================== */
  const trapProto = (prop, value) => {
    try {
      Object.defineProperty(Object.prototype, prop, {
        configurable: true,
        get: () => value,
      });
    } catch (e) {}
  };
  trapProto('adBlocksFound', 0);
  trapProto('hasAllowedInstreamAd', true);
  trapProto('isAdBlockerEnabled', false);
  trapProto('isAdBlockingEnabled', false);

  const patchYtObjects = () => {
    try {
      if (window.ytplayer && window.ytplayer.config && window.ytplayer.config.args) {
        const resp = window.ytplayer.config.args.raw_player_response;
        if (resp && typeof resp === 'object') {
          AD_KEYS.forEach((key) => {
            if (key in resp) {
              resp[key] = key === 'adBreakHeartbeatParams' ? undefined : key === 'adSlots' ? undefined : [];
            }
          });
        }
      }
      const cfg = window.yt && window.yt.config_;
      if (cfg && cfg.openPopupConfig && cfg.openPopupConfig.supportedPopups) {
        cfg.openPopupConfig.supportedPopups.adBlockMessageViewModel = false;
      }
    } catch (e) {}
  };

  patchYtObjects();
  setInterval(patchYtObjects, 2000);

  // ซ่อน UI ข้อความตรวจจับ Adblock ผ่าน style ใน page context
  const hideStyle = document.createElement('style');
  hideStyle.textContent = `
    ytd-enforcement-message-view-model,
    .ytp-suggested-action,
    ytd-popup-container:has(ytd-enforcement-message-view-model),
    tp-yt-paper-dialog:has(ytd-enforcement-message-view-model) {
      display: none !important;
      visibility: hidden !important;
      opacity: 0 !important;
    }
  `;
  if (document.head) document.head.appendChild(hideStyle);
  else document.addEventListener('DOMContentLoaded', () => document.head.appendChild(hideStyle));

  log('Inject สำเร็จ — ดัก player response + fetch + XHR + ป้องกัน AdBlock detection');
})();
