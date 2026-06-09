(function () {
  'use strict';

  const TAG = '[YT Helper]';
  const log = (msg) => console.log(TAG, msg);

  const isVisible = (el) => {
    if (!el) return false;
    const style = window.getComputedStyle(el);
    const rect = el.getBoundingClientRect();
    return (
      style.display !== 'none' &&
      style.visibility !== 'hidden' &&
      style.opacity !== '0' &&
      rect.width > 0 &&
      rect.height > 0
    );
  };

  const normalizeText = (text) => (text || '').replace(/\s+/g, ' ').trim().toLowerCase();

  const clickLikeUser = (el) => {
    if (!el) return false;

    const target =
      el.matches('button, a, [role="button"]') ? el : el.querySelector('button, a, [role="button"]') || el;

    try {
      target.scrollIntoView({ block: 'center', inline: 'center' });
    } catch (e) {}

    ['pointerdown', 'mousedown', 'pointerup', 'mouseup'].forEach((type) => {
      try {
        target.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, view: window }));
      } catch (e) {}
    });

    try {
      target.click();
      return true;
    } catch (e) {
      return false;
    }
  };

  const forceEndAd = (player, video) => {
    let forced = false;

    try {
      if (player && typeof player.getDuration === 'function' && typeof player.seekTo === 'function') {
        const duration = player.getDuration();
        if (duration && isFinite(duration) && duration > 0) {
          player.seekTo(Math.max(duration - 0.05, 0), true);
          forced = true;
        }
      }
    } catch (e) {}

    try {
      if (player && typeof player.setPlaybackRate === 'function') {
        player.setPlaybackRate(16);
      }
    } catch (e) {}

    if (video && video.duration && isFinite(video.duration) && video.duration > 0) {
      try {
        video.muted = true;
        video.playbackRate = 16;
        video.currentTime = Math.max(video.duration - 0.05, 0);
        forced = true;
      } catch (e) {}
    }

    return forced;
  };

  /* ===========================================================
     0) ฉีด CSS จาก Adblock Filter Binder (ถ้ามี)
     =========================================================== */
  const injectFilterCss = async () => {
    try {
      const { filterCss } = await chrome.storage.local.get('filterCss');
      if (!filterCss) return;
      let style = document.getElementById('yt-helper-filter-css');
      if (!style) {
        style = document.createElement('style');
        style.id = 'yt-helper-filter-css';
        document.head.appendChild(style);
      }
      if (style.textContent !== filterCss) {
        style.textContent = filterCss;
        log('ฉีด cosmetic filter CSS แล้ว');
      }
    } catch (e) {}
  };
  injectFilterCss();
  // อัปเดต CSS เป็นระยะเผื่อ filter เปลี่ยน
  setInterval(injectFilterCss, 30000);

  /* ===========================================================
     1) ข้ามโฆษณาวิดีโอ (fallback กรณีรอดผ่าน response hack)
     =========================================================== */
  const trySkipAd = () => {
    const adContainer = document.querySelector('.ad-showing');
    const player = document.querySelector('#movie_player') || document.querySelector('.html5-video-player');
    const adUi = Array.from(
      document.querySelectorAll(
        [
          '.ytp-ad-player-overlay',
          '.ytp-ad-player-overlay-instream-info',
          '.ytp-ad-text',
          '.ytp-ad-preview-container',
          '.ytp-ad-duration-remaining',
          '.ytp-ad-simple-ad-badge',
          '.ytp-ad-module',
          '.ytp-ad-overlay-container',
          '.ytp-ad-clickable-overlay',
        ].join(',')
      )
    ).find(isVisible);
    const playerAdState = player && typeof player.getAdState === 'function' && player.getAdState();
    const playerText = normalizeText(player && player.textContent);
    const hasAdText =
      /\bad\b|\bads\b|sponsored/.test(playerText) ||
      playerText.includes('โฆษณา') ||
      playerText.includes('ข้ามโฆษณา') ||
      playerText.includes('สนับสนุน');
    const isAdShowing = !!(
      adContainer ||
      adUi ||
      playerAdState ||
      hasAdText ||
      (player && player.classList.contains('ad-showing'))
    );

    const skipSelectors = [
      '.ytp-ad-skip-button',
      '.ytp-ad-skip-button-modern',
      '.ytp-ad-skip-button-modern button',
      '.ytp-ad-skip-button-modern [role="button"]',
      '.ytp-skip-ad-button',
      'button.ytp-skip-ad-button',
      'button[class*="skip"]',
      '[class*="ad-skip"][role="button"]',
      '.ytp-ad-skip-button-slot',
      '.ytp-ad-skip-button-container button',
    ];

    let skipped = false;
    for (const selector of skipSelectors) {
      const btn = Array.from(document.querySelectorAll(selector)).find(isVisible);
      if (btn) {
        clickLikeUser(btn);
        skipped = true;
        log('กดปุ่มข้ามโฆษณาแล้ว');
        break;
      }
    }
    if (skipped) return;

    const textSkipBtn = Array.from(document.querySelectorAll('button, [role="button"], .ytp-button')).find((el) => {
      if (!isVisible(el)) return false;
      const text = normalizeText(el.textContent || el.getAttribute('aria-label') || el.getAttribute('title'));
      return text.includes('skip') || text.includes('ข้าม') || text.includes('เธเนเธฒเธก');
    });
    if (textSkipBtn && clickLikeUser(textSkipBtn)) {
      log('เธเธ”เธเธธเนเธกเธเนเธฒเธกเนเธเธฉเธ“เธฒเธเธฒเธเธเนเธญเธเธงเธฒเธก');
      return;
    }

    if (!isAdShowing) return;

    const video = document.querySelector('video');
    if (forceEndAd(player, video)) {
      log('Force-ended ad without skip button');
      return;
    }

    if (video && video.duration && isFinite(video.duration) && video.duration > 0) {
      try {
        const target = Math.max(video.duration - 0.1, 0);
        if (Math.abs(video.currentTime - target) > 0.5) {
          video.currentTime = target;
          log('Fast-forward โฆษณาไปจนจบ');
        }
      } catch (e) {}
    }
  };

  /* ===========================================================
     2) กด “Video paused. Continue watching?” อัตโนมัติ
     =========================================================== */
  const tryConfirmContinueWatching = () => {
    const dialog =
      document.querySelector('yt-confirm-dialog-renderer') ||
      document.querySelector('ytd-confirm-dialog-renderer') ||
      document.querySelector('ytmusic-confirm-dialog-renderer');

    if (!dialog) return;

    const popupContainer = dialog.closest('ytd-popup-container') || dialog.closest('ytmusic-popup-container');
    const containerVisible = !popupContainer || isVisible(popupContainer);

    if (!containerVisible && !document.hidden) return;

    const confirmBtn =
      dialog.querySelector('#confirm-button button') ||
      dialog.querySelector('#confirm-button [role="button"]') ||
      dialog.querySelector('#confirm-button') ||
      dialog.querySelector('yt-button-renderer[dialog-confirm] button') ||
      dialog.querySelector('yt-button-renderer[dialog-confirm] [role="button"]') ||
      dialog.querySelector('yt-button-renderer[dialog-confirm]') ||
      dialog.querySelector('button.ytp-confirm-dialog-confirm-button') ||
      Array.from(dialog.querySelectorAll('button, [role="button"], yt-button-renderer, ytd-button-renderer')).find((el) => {
        const text = normalizeText(el.textContent);
        return (
          text.includes('yes') ||
          text.includes('continue') ||
          text.includes('ok') ||
          text.includes('ใช่') ||
          text.includes('ตกลง') ||
          text.includes('ต่อ') ||
          text.includes('เล่นต่อ') ||
          text.includes('ดูต่อ')
        );
      });

    if (confirmBtn && clickLikeUser(confirmBtn)) {
      log('กดปุ่ม Continue Watching ให้แล้ว');
    }

    const video = document.querySelector('video');
    if (video && video.paused) {
      video.play().catch(() => {});
    }
  };

  /* ===========================================================
     3) ปิด overlay โฆษณาด้านล่าง
     =========================================================== */
  const closeOverlayAds = () => {
    const closeBtns = document.querySelectorAll('.ytp-ad-overlay-close-button');
    closeBtns.forEach((btn) => {
      if (isVisible(btn)) {
        btn.click();
        log('ปิด overlay โฆษณา');
      }
    });
  };

  /* ===========================================================
     4) ซ่อนข้อความ Adblock detection ฉุกเฉิน
     =========================================================== */
  const hideAdblockNags = () => {
    const nags = document.querySelectorAll(
      'ytd-enforcement-message-view-model, .ytp-suggested-action, ytd-mealbar-promo-renderer'
    );
    nags.forEach((el) => {
      el.style.display = 'none';
      el.style.visibility = 'hidden';
    });
  };

  /* ===========================================================
     5) เรียกใช้งาน
     =========================================================== */
  const tick = () => {
    try {
      trySkipAd();
      closeOverlayAds();
      tryConfirmContinueWatching();
      hideAdblockNags();
    } catch (e) {}
  };

  setInterval(tick, 250);

  const startObserver = () => {
    if (!document.body) return;
    const obs = new MutationObserver(tick);
    obs.observe(document.body, { childList: true, subtree: true });
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', startObserver);
  } else {
    startObserver();
  }

  document.addEventListener('yt-popup-opened', (e) => {
    const nodeName = e?.detail?.nodeName || '';
    if (
      nodeName === 'YT-CONFIRM-DIALOG-RENDERER' ||
      nodeName === 'YTMUSIC-CONFIRM-DIALOG-RENDERER'
    ) {
      tryConfirmContinueWatching();
    }
  });

  log('YT Helper เริ่มทำงานแล้ว — ข้ามโฆษณา + Bind Filter + กด Continue Watching อัตโนมัติ');
})();
