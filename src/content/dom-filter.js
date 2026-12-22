(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('../shared/matcher.js'));
  } else {
    root.DevFocusDomFilter = factory(root.DevFocusMatcher);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Matcher) {
  'use strict';

  const VIDEO_CARD_SELECTORS = [
    'ytd-rich-item-renderer',
    'ytd-video-renderer',
    'ytd-compact-video-renderer',
    'ytd-grid-video-renderer',
    'ytd-playlist-renderer',
    'ytd-compact-playlist-renderer',
    'ytd-radio-renderer',
    'ytd-compact-radio-renderer',
    'yt-lockup-view-model',
    'ytm-shorts-lockup-view-model',
    'ytm-shorts-lockup-view-model-v2',
    'ytd-reel-item-renderer'
  ];

  const ENDSCREEN_SELECTOR = '.ytp-videowall-still';

  const OUTER_CARD_SELECTOR = VIDEO_CARD_SELECTORS.join(', ');

  const TITLE_SELECTORS = [
    '#video-title',
    '#video-title-link',
    'a.yt-lockup-metadata-view-model-wiz__title',
    'a.yt-lockup-metadata-view-model__title',
    '.yt-lockup-metadata-view-model-wiz__title span',
    '.yt-lockup-metadata-view-model__title span',
    '.shortsLockupViewModelHostMetadataTitle span',
    '.shortsLockupViewModelHostMetadataTitle',
    '.ytp-videowall-still-info-title',
    'h3 a',
    'h3 span',
    'h3'
  ];

  const CHANNEL_SELECTORS = [
    'ytd-channel-name #text',
    'ytd-channel-name a',
    '#channel-name #text',
    '#channel-name a',
    '.yt-content-metadata-view-model-wiz__metadata-row a',
    '.yt-content-metadata-view-model__metadata-row a',
    '.yt-content-metadata-view-model-wiz__metadata-row',
    '.yt-content-metadata-view-model__metadata-row',
    '.ytp-videowall-still-info-author'
  ];

  const DESCRIPTION_SELECTORS = [
    '.metadata-snippet-text',
    '#description-text',
    'yt-formatted-string.metadata-snippet-text'
  ];

  function readElementText(el) {
    if (!el) return '';
    const text = (el.textContent || '').replace(/\s+/g, ' ').trim();
    if (text) return text;
    if (typeof el.getAttribute === 'function') {
      const titleAttr = (el.getAttribute('title') || '').replace(/\s+/g, ' ').trim();
      if (titleAttr) return titleAttr;
      const aria = (el.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim();
      if (aria) return aria;
    }
    return '';
  }

  function queryFirstText(rootEl, selectors) {
    if (!rootEl || typeof rootEl.querySelector !== 'function') return '';
    for (const sel of selectors) {
      const node = rootEl.querySelector(sel);
      if (node) {
        const text = readElementText(node);
        if (text) return text;
      }
    }
    return '';
  }

  function isShortElement(cardEl) {
    if (!cardEl) return false;
    const tag = String(cardEl.tagName || '').toLowerCase();
    if (
      tag === 'ytm-shorts-lockup-view-model' ||
      tag === 'ytm-shorts-lockup-view-model-v2' ||
      tag === 'ytd-reel-item-renderer'
    ) {
      return true;
    }
    if (typeof cardEl.querySelector === 'function') {
      if (
        cardEl.querySelector('ytm-shorts-lockup-view-model, ytm-shorts-lockup-view-model-v2') ||
        cardEl.querySelector('a[href*="/shorts/"]')
      ) {
        return true;
      }
    }
    return false;
  }

  function extractVideoInfo(cardEl) {
    const isShort = isShortElement(cardEl);
    let title = queryFirstText(cardEl, TITLE_SELECTORS);

    // Fallback: some lockup thumbnails or endscreen links carry aria-label/title
    if (!title && typeof cardEl.querySelector === 'function') {
      const link = cardEl.querySelector('a[title], a[aria-label]');
      if (link) {
        title = readElementText(link);
      }
    }

    const channel = queryFirstText(cardEl, CHANNEL_SELECTORS);
    const description = queryFirstText(cardEl, DESCRIPTION_SELECTORS);

    return {
      title,
      channel,
      description,
      isShort
    };
  }

  function isNestedInsideOuterCard(el) {
    if (!el || !el.parentElement || typeof el.parentElement.closest !== 'function') {
      return false;
    }
    return Boolean(el.parentElement.closest(OUTER_CARD_SELECTOR));
  }

  function isAdCard(cardEl) {
    if (!cardEl || typeof cardEl.querySelector !== 'function') return false;
    return Boolean(cardEl.querySelector('ytd-ad-slot-renderer, ytd-in-feed-ad-layout-renderer'));
  }

  function collectVideoCards(rootNode, includeEndscreen) {
    if (!rootNode || typeof rootNode.querySelectorAll !== 'function') return [];
    const selector = includeEndscreen
      ? OUTER_CARD_SELECTOR + ', ' + ENDSCREEN_SELECTOR
      : OUTER_CARD_SELECTOR;
    const rawList = Array.from(rootNode.querySelectorAll(selector));
    return rawList.filter((el) => !isNestedInsideOuterCard(el) && !isAdCard(el));
  }

  function applyDocumentClasses(doc, settings) {
    if (!doc || !doc.documentElement || !doc.documentElement.classList) return;
    const cl = doc.documentElement.classList;
    cl.toggle('devfocus-active', Boolean(settings.enabled));
    cl.toggle('devfocus-hide-shorts', Boolean(settings.enabled && settings.hideShorts));
    cl.toggle('devfocus-hide-comments', Boolean(settings.enabled && settings.hideComments));
    cl.toggle('devfocus-block-ads', Boolean(settings.enabled && settings.blockAds));
  }

  function updateShortsShelves(doc, settings) {
    if (!doc || typeof doc.querySelectorAll !== 'function') return;
    const shouldHideShorts = Boolean(settings.enabled && settings.hideShorts);

    // Handle rich sections & modern grid-shelf-view-model that wrap Shorts
    const sections = doc.querySelectorAll(
      'ytd-rich-section-renderer, grid-shelf-view-model, ytd-reel-shelf-renderer'
    );
    for (const section of sections) {
      const tag = String(section.tagName || '').toLowerCase();
      let containsShorts = tag === 'ytd-reel-shelf-renderer';

      if (!containsShorts && typeof section.querySelector === 'function') {
        if (
          section.querySelector(
            'ytd-rich-shelf-renderer[is-shorts], ytm-shorts-lockup-view-model, ytm-shorts-lockup-view-model-v2, a[href*="/shorts/"]'
          )
        ) {
          containsShorts = true;
        }
      }

      if (containsShorts && shouldHideShorts) {
        section.setAttribute('data-devfocus-hidden', 'true');
        section.setAttribute('data-devfocus-reason', 'shorts_shelf');
      } else if (section.getAttribute('data-devfocus-reason') === 'shorts_shelf') {
        section.removeAttribute('data-devfocus-hidden');
        section.removeAttribute('data-devfocus-reason');
      }
    }
  }

  function cleanupEmptyContainers(doc, enabled) {
    if (!doc || typeof doc.querySelectorAll !== 'function') return;

    // Legacy grid rows: hide row if every child card inside is hidden
    const rows = doc.querySelectorAll('ytd-rich-grid-row');
    for (const row of rows) {
      if (!enabled) {
        row.removeAttribute('data-devfocus-empty-row');
        continue;
      }
      const items = Array.from(row.querySelectorAll('ytd-rich-item-renderer'));
      if (items.length > 0 && items.every((el) => el.getAttribute('data-devfocus-hidden') === 'true')) {
        row.setAttribute('data-devfocus-empty-row', 'true');
      } else {
        row.removeAttribute('data-devfocus-empty-row');
      }
    }

    // Search/Home shelves: hide shelf if all video cards in it are hidden
    const shelves = doc.querySelectorAll('ytd-shelf-renderer');
    for (const shelf of shelves) {
      if (!enabled) {
        shelf.removeAttribute('data-devfocus-empty-shelf');
        continue;
      }
      const items = collectVideoCards(shelf, false);
      if (items.length > 0 && items.every((el) => el.getAttribute('data-devfocus-hidden') === 'true')) {
        shelf.setAttribute('data-devfocus-empty-shelf', 'true');
      } else {
        shelf.removeAttribute('data-devfocus-empty-shelf');
      }
    }
  }

  /**
   * Scans the YouTube DOM and hides/shows video cards according to compiled matcher.
   * Returns live stats: { total, shown, hidden, pending, enabled }.
   */
  function filterDocument(doc, compiledMatcher) {
    const settings = compiledMatcher.settings;
    applyDocumentClasses(doc, settings);
    updateShortsShelves(doc, settings);

    const cards = collectVideoCards(doc, Boolean(settings.hideEndscreen));
    let shown = 0;
    let hidden = 0;
    let pending = 0;

    for (const card of cards) {
      if (!settings.enabled) {
        card.removeAttribute('data-devfocus-hidden');
        card.removeAttribute('data-devfocus-reason');
        card.removeAttribute('data-devfocus-match');
        shown += 1;
        continue;
      }

      const info = extractVideoInfo(card);
      const decision = Matcher.evaluateVideo(info, compiledMatcher);

      if (decision.reason === 'pending_metadata') {
        card.removeAttribute('data-devfocus-hidden');
        card.setAttribute('data-devfocus-reason', 'pending_metadata');
        pending += 1;
      } else if (decision.allow) {
        card.removeAttribute('data-devfocus-hidden');
        card.setAttribute('data-devfocus-reason', decision.reason);
        if (decision.matchedBy) {
          card.setAttribute('data-devfocus-match', decision.matchedBy);
        } else {
          card.removeAttribute('data-devfocus-match');
        }
        shown += 1;
      } else {
        card.setAttribute('data-devfocus-hidden', 'true');
        card.setAttribute('data-devfocus-reason', decision.reason);
        card.removeAttribute('data-devfocus-match');
        hidden += 1;
      }
    }

    // Also unhide endscreen tiles if hideEndscreen was toggled OFF
    if (!settings.enabled || !settings.hideEndscreen) {
      if (doc && typeof doc.querySelectorAll === 'function') {
        const endscreenTiles = doc.querySelectorAll(ENDSCREEN_SELECTOR);
        for (const tile of endscreenTiles) {
          tile.removeAttribute('data-devfocus-hidden');
          tile.removeAttribute('data-devfocus-reason');
        }
      }
    }

    cleanupEmptyContainers(doc, settings.enabled);

    return {
      total: shown + hidden,
      shown,
      hidden,
      pending,
      enabled: Boolean(settings.enabled)
    };
  }

  return {
    VIDEO_CARD_SELECTORS,
    ENDSCREEN_SELECTOR,
    extractVideoInfo,
    collectVideoCards,
    applyDocumentClasses,
    filterDocument
  };
});
