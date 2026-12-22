(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.DevFocusAdBlocker = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const AD_CONTAINER_SELECTORS = [
    'ytd-ad-slot-renderer',
    'ytd-in-feed-ad-layout-renderer',
    'ytd-promoted-sparkles-web-renderer',
    'ytd-promoted-sparkles-text-search-renderer',
    'ytd-display-ad-renderer',
    'ytd-companion-slot-renderer',
    'ytd-action-companion-ad-renderer',
    'ytd-banner-promo-renderer',
    'ytd-statement-banner-renderer',
    'ytd-mealbar-promo-renderer',
    'ytd-brand-video-shelf-renderer',
    'ytd-primetime-promo-renderer',
    '#masthead-ad',
    '#player-ads',
    '.ytp-ad-overlay-container',
    '.ytp-ad-text-overlay',
    '.ytp-ad-image-overlay'
  ];

  const AD_CONTAINER_SELECTOR = AD_CONTAINER_SELECTORS.join(', ');

  const SKIP_BUTTON_SELECTORS = [
    '.ytp-skip-ad-button',
    '.ytp-ad-skip-button',
    '.ytp-ad-skip-button-modern',
    'button.ytp-ad-skip-button-modern',
    '.ytp-ad-skip-button-container button'
  ];

  const OVERLAY_CLOSE_SELECTORS = [
    '.ytp-ad-overlay-close-button',
    '.ytp-ad-overlay-close-container button'
  ];

  function createAdBlocker() {
    let inAdSession = false;
    let savedMuted = false;
    let savedPlaybackRate = 1;
    let adsSkipped = 0;
    let cosmeticAdsBlocked = 0;
    const seenAdElements = new WeakSet();

    function hideCosmeticAds(doc, enabled) {
      if (!doc || typeof doc.querySelectorAll !== 'function') return 0;

      if (!enabled) {
        const prevHidden = doc.querySelectorAll('[data-devfocus-ad-hidden="true"]');
        for (const el of prevHidden) {
          el.removeAttribute('data-devfocus-ad-hidden');
        }
        return 0;
      }

      const nodes = doc.querySelectorAll(AD_CONTAINER_SELECTOR);
      const hiddenTargets = new Set();

      for (const node of nodes) {
        // If an ad slot sits inside a rich-item card, hide the outer card so the grid collapses cleanly
        const outerCard =
          typeof node.closest === 'function' ? node.closest('ytd-rich-item-renderer') : null;
        const target = outerCard || node;
        target.setAttribute('data-devfocus-ad-hidden', 'true');
        hiddenTargets.add(target);
        if (!seenAdElements.has(target)) {
          seenAdElements.add(target);
          cosmeticAdsBlocked += 1;
        }
      }

      return hiddenTargets.size;
    }

    function restoreVideoIfNeeded(video) {
      if (!inAdSession) return;
      inAdSession = false;
      if (video) {
        try {
          video.muted = savedMuted;
          if (typeof savedPlaybackRate === 'number' && savedPlaybackRate > 0) {
            video.playbackRate = savedPlaybackRate;
          }
        } catch (_err) {
          // Ignore readonly video properties in non-standard environments
        }
      }
    }

    function clickFirstMatching(rootEl, selectors) {
      if (!rootEl || typeof rootEl.querySelector !== 'function') return false;
      for (const sel of selectors) {
        const btn = rootEl.querySelector(sel);
        if (btn && typeof btn.click === 'function') {
          btn.click();
          return true;
        }
      }
      return false;
    }

    function handlePlayerAd(doc, enabled) {
      if (!doc || typeof doc.querySelector !== 'function') {
        return { adPlaying: false, adsSkipped };
      }

      const player = doc.querySelector('#movie_player') || doc.querySelector('.html5-video-player');
      const video =
        (player && typeof player.querySelector === 'function' && player.querySelector('video')) ||
        doc.querySelector('video.html5-main-video');

      if (!enabled) {
        restoreVideoIfNeeded(video);
        return { adPlaying: false, adsSkipped };
      }

      if (!player || !player.classList) {
        restoreVideoIfNeeded(video);
        return { adPlaying: false, adsSkipped };
      }

      const isAdShowing =
        player.classList.contains('ad-showing') || player.classList.contains('ad-interrupting');

      if (!isAdShowing) {
        restoreVideoIfNeeded(video);
        // Close banner overlay ads if one appears during normal playback
        clickFirstMatching(player, OVERLAY_CLOSE_SELECTORS);
        return { adPlaying: false, adsSkipped };
      }

      // Entering a new video ad session — snapshot user's audio & playback speed first
      if (!inAdSession) {
        inAdSession = true;
        savedMuted = video ? Boolean(video.muted) : false;
        savedPlaybackRate =
          video && typeof video.playbackRate === 'number' && video.playbackRate > 0
            ? video.playbackRate
            : 1;
        adsSkipped += 1;
      }

      // 1. Click Skip Ad button immediately if available
      clickFirstMatching(player, SKIP_BUTTON_SELECTORS);

      // 2. Mute and fast-forward ad stream to end
      if (video) {
        try {
          video.muted = true;
          if (typeof video.duration === 'number' && Number.isFinite(video.duration) && video.duration > 0) {
            video.currentTime = video.duration;
          } else {
            video.playbackRate = 16;
          }
        } catch (_err) {
          // Ignore seek errors on unbuffered streams
        }
      }

      // 3. Dismiss any overlay ad close buttons
      clickFirstMatching(player, OVERLAY_CLOSE_SELECTORS);

      return { adPlaying: true, adsSkipped };
    }

    function run(doc, enabled) {
      const adsHidden = hideCosmeticAds(doc, enabled);
      const playerState = handlePlayerAd(doc, enabled);
      const adsBlocked = enabled ? cosmeticAdsBlocked + playerState.adsSkipped : 0;
      return {
        adsHidden,
        adsSkipped: playerState.adsSkipped,
        adsBlocked,
        adPlaying: playerState.adPlaying
      };
    }

    return {
      hideCosmeticAds,
      handlePlayerAd,
      run,
      getStats: () => ({
        adsSkipped,
        cosmeticAdsBlocked,
        adsBlocked: cosmeticAdsBlocked + adsSkipped,
        inAdSession
      })
    };
  }

  return {
    AD_CONTAINER_SELECTORS,
    SKIP_BUTTON_SELECTORS,
    OVERLAY_CLOSE_SELECTORS,
    createAdBlocker
  };
});
