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
    const isAdShowing = !!(adContainer || (player && player.classList.contains('ad-showing')));

    if (!isAdShowing) return;

    const skipSelectors = [
      '.ytp-ad-skip-button',
      '.ytp-ad-skip-button-modern',
      '.ytp-skip-ad-button',
      'button.ytp-skip-ad-button',
      '.ytp-ad-skip-button-slot',
      '.ytp-ad-skip-button-container button',
    ];

    let skipped = false;
    for (const selector of skipSelectors) {
      const btn = document.querySelector(selector);
      if (btn && isVisible(btn)) {
        btn.click();
        skipped = true;
        log('กดปุ่มข้ามโฆษณาแล้ว');
        break;
      }
    }
    if (skipped) return;

    const video = document.querySelector('video');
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
