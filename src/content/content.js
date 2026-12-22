(function () {
  'use strict';

  const Matcher = globalThis.DevFocusMatcher;
  const Storage = globalThis.DevFocusStorage;
  const DomFilter = globalThis.DevFocusDomFilter;
  const AdBlockerMod = globalThis.DevFocusAdBlocker;

  if (!Matcher || !Storage || !DomFilter) {
    return;
  }

  const adBlocker = AdBlockerMod ? AdBlockerMod.createAdBlocker() : null;
  let currentSettings = Storage.normalizeSettings(null);
  let compiledMatcher = Matcher.compileMatcher(currentSettings);
  let lastStats = {
    total: 0,
    shown: 0,
    hidden: 0,
    pending: 0,
    adsHidden: 0,
    adsSkipped: 0,
    adsBlocked: 0,
    enabled: true
  };
  let scanTimer = null;
  let adPollTimer = null;
  let observer = null;

  function renderStatusPill(stats, settings) {
    if (!document.body) return;
    let pill = document.getElementById('devfocus-status-pill');

    if (!settings.showStatusPill) {
      if (pill) pill.remove();
      return;
    }

    if (!pill) {
      pill = document.createElement('div');
      pill.id = 'devfocus-status-pill';
      pill.setAttribute('role', 'status');
      pill.setAttribute('aria-live', 'polite');

      const dot = document.createElement('span');
      dot.className = 'devfocus-dot';

      const text = document.createElement('span');
      text.className = 'devfocus-text';

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'devfocus-btn';
      btn.addEventListener('click', () => {
        const next = Object.assign({}, currentSettings, {
          enabled: !currentSettings.enabled
        });
        Storage.saveSettings(next).catch(() => {});
      });

      pill.appendChild(dot);
      pill.appendChild(text);
      pill.appendChild(btn);
      document.body.appendChild(pill);
    }

    pill.classList.toggle('devfocus-paused', !settings.enabled);
    const textEl = pill.querySelector('.devfocus-text');
    const btnEl = pill.querySelector('.devfocus-btn');

    if (!settings.enabled) {
      textEl.textContent = 'DevFocus · Paused';
      btnEl.textContent = 'Resume';
    } else {
      const adsPart = settings.blockAds
        ? ' · <strong>' + (stats.adsBlocked || 0) + '</strong> ads'
        : '';
      textEl.innerHTML =
        'DevFocus · <strong>' +
        stats.hidden +
        '</strong> hidden · ' +
        stats.shown +
        ' dev' +
        adsPart;
      btnEl.textContent = 'Pause';
    }
  }

  function notifyBackgroundStats(stats) {
    if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.sendMessage) {
      try {
        chrome.runtime.sendMessage({ type: 'DEVFOCUS_STATS_UPDATE', stats }, () => {
          // Ignore harmless disconnects when service worker is asleep
          void chrome.runtime.lastError;
        });
      } catch (_err) {
        // Ignore
      }
    }
  }

  function runAdCheck() {
    if (!adBlocker || !document.documentElement) {
      return { adsHidden: 0, adsSkipped: 0, adsBlocked: 0, adPlaying: false };
    }
    return adBlocker.run(document, Boolean(currentSettings.enabled && currentSettings.blockAds));
  }

  function syncAdWatcher() {
    const shouldPoll = Boolean(adBlocker && currentSettings.enabled && currentSettings.blockAds);
    if (shouldPoll && adPollTimer === null) {
      adPollTimer = setInterval(() => {
        if (document.hidden) return;
        const prevSkipped = lastStats.adsSkipped || 0;
        const res = adBlocker.handlePlayerAd(document, true);
        if (res.adsSkipped !== prevSkipped) {
          const adTotals = adBlocker.getStats();
          lastStats = Object.assign({}, lastStats, {
            adsSkipped: adTotals.adsSkipped,
            adsBlocked: adTotals.adsBlocked
          });
          renderStatusPill(lastStats, currentSettings);
        }
      }, 400);
    } else if (!shouldPoll && adPollTimer !== null) {
      clearInterval(adPollTimer);
      adPollTimer = null;
      if (adBlocker) {
        adBlocker.handlePlayerAd(document, false);
      }
    }
  }

  function runScan() {
    scanTimer = null;
    if (!document.documentElement) return;
    const filterStats = DomFilter.filterDocument(document, compiledMatcher);
    const adStats = runAdCheck();
    lastStats = Object.assign({}, filterStats, {
      adsHidden: adStats.adsHidden,
      adsSkipped: adStats.adsSkipped,
      adsBlocked: adStats.adsBlocked
    });
    renderStatusPill(lastStats, currentSettings);
    notifyBackgroundStats(lastStats);
  }

  function scheduleScan(delayMs) {
    if (scanTimer !== null) return;
    scanTimer = setTimeout(runScan, typeof delayMs === 'number' ? delayMs : 120);
  }

  function applySettings(nextSettings) {
    currentSettings = Storage.normalizeSettings(nextSettings);
    compiledMatcher = Matcher.compileMatcher(currentSettings);
    DomFilter.applyDocumentClasses(document, currentSettings);
    syncAdWatcher();
    runScan();
  }

  function startObserver() {
    if (observer || !document.body) return;
    observer = new MutationObserver((mutations) => {
      for (const m of mutations) {
        // Ignore our own status pill updates
        if (m.target && m.target.id === 'devfocus-status-pill') continue;
        if (
          m.target &&
          typeof m.target.closest === 'function' &&
          m.target.closest('#devfocus-status-pill')
        ) {
          continue;
        }
        if (m.type === 'childList' && m.addedNodes.length > 0) {
          scheduleScan(120);
          return;
        }
        if (m.type === 'characterData') {
          scheduleScan(180);
          return;
        }
      }
    });

    observer.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true
    });
  }

  function setupNavigationListeners() {
    // YouTube SPA navigation lifecycle events
    window.addEventListener('yt-navigate-finish', () => scheduleScan(80));
    window.addEventListener('yt-page-data-updated', () => scheduleScan(100));
    window.addEventListener('popstate', () => scheduleScan(120));

    // Listen to messages from popup
    if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onMessage) {
      chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
        if (!message || typeof message !== 'object') return;
        if (message.type === 'DEVFOCUS_GET_STATS') {
          runScan();
          sendResponse({ stats: lastStats });
          return true;
        }
        if (message.type === 'DEVFOCUS_RESCAN') {
          runScan();
          sendResponse({ stats: lastStats });
          return true;
        }
      });
    }
  }

  function init() {
    // Apply default classes immediately at document_start to minimize Shorts flicker
    DomFilter.applyDocumentClasses(document, currentSettings);

    Storage.loadSettings().then((loaded) => {
      applySettings(loaded);
    });

    Storage.onSettingsChanged((updated) => {
      applySettings(updated);
    });

    setupNavigationListeners();

    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => {
        startObserver();
        runScan();
      });
    } else {
      startObserver();
      runScan();
    }
  }

  init();
})();
