'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const AdBlocker = require('../src/content/ad-blocker.js');

function makeNode(tag, { classes = [], attrs = {}, parent = null } = {}) {
  const attrMap = Object.assign({}, attrs);
  const classSet = new Set(classes);
  const node = {
    tagName: tag.toUpperCase(),
    parentElement: parent,
    clicked: 0,
    click() {
      this.clicked += 1;
    },
    classList: {
      contains: (c) => classSet.has(c),
      add: (c) => classSet.add(c),
      remove: (c) => classSet.delete(c)
    },
    setAttribute: (k, v) => {
      attrMap[k] = String(v);
    },
    getAttribute: (k) => (Object.prototype.hasOwnProperty.call(attrMap, k) ? attrMap[k] : null),
    removeAttribute: (k) => {
      delete attrMap[k];
    },
    closest: (sel) => {
      let cur = node;
      while (cur) {
        if (cur.tagName.toLowerCase() === sel.toLowerCase()) return cur;
        cur = cur.parentElement;
      }
      return null;
    }
  };
  return node;
}

test('hides cosmetic ad containers and outer rich-item cards, then restores when disabled', () => {
  const blocker = AdBlocker.createAdBlocker();

  const outerCard = makeNode('ytd-rich-item-renderer');
  const adSlot = makeNode('ytd-ad-slot-renderer', { parent: outerCard });
  const mastheadAd = makeNode('div', { attrs: { id: 'masthead-ad' } });

  const allHiddenLookup = () => [outerCard, mastheadAd].filter((n) => n.getAttribute('data-devfocus-ad-hidden') === 'true');

  const doc = {
    querySelectorAll: (sel) => {
      if (sel === '[data-devfocus-ad-hidden="true"]') return allHiddenLookup();
      return [adSlot, mastheadAd];
    }
  };

  const count = blocker.hideCosmeticAds(doc, true);
  assert.equal(count, 2);
  assert.equal(outerCard.getAttribute('data-devfocus-ad-hidden'), 'true');
  assert.equal(mastheadAd.getAttribute('data-devfocus-ad-hidden'), 'true');

  // Disabling ad blocker cleanly restores all hidden containers
  const restored = blocker.hideCosmeticAds(doc, false);
  assert.equal(restored, 0);
  assert.equal(outerCard.getAttribute('data-devfocus-ad-hidden'), null);
  assert.equal(mastheadAd.getAttribute('data-devfocus-ad-hidden'), null);
});

test('auto-skips player ad, mutes & jumps to end, and restores original mute/speed afterwards', () => {
  const blocker = AdBlocker.createAdBlocker();

  const skipBtn = makeNode('button', { classes: ['ytp-ad-skip-button-modern'] });
  const overlayCloseBtn = makeNode('button', { classes: ['ytp-ad-overlay-close-button'] });
  const video = {
    muted: false,
    playbackRate: 1.25,
    duration: 30,
    currentTime: 1
  };
  const player = makeNode('div', { classes: ['html5-video-player', 'ad-showing'] });
  player.querySelector = (sel) => {
    if (sel === 'video') return video;
    if (sel === '.ytp-ad-skip-button-modern') return skipBtn;
    if (sel === '.ytp-ad-overlay-close-button') return overlayCloseBtn;
    return null;
  };

  const doc = {
    querySelector: (sel) => (sel === '#movie_player' ? player : null)
  };

  // First tick during ad
  const r1 = blocker.handlePlayerAd(doc, true);
  assert.equal(r1.adPlaying, true);
  assert.equal(r1.adsSkipped, 1);
  assert.equal(skipBtn.clicked, 1);
  assert.equal(overlayCloseBtn.clicked, 1);
  assert.equal(video.muted, true);
  assert.equal(video.currentTime, 30);

  // Second tick in same ad session should not double-increment adsSkipped
  const r2 = blocker.handlePlayerAd(doc, true);
  assert.equal(r2.adsSkipped, 1);

  // Ad finishes -> original user audio & playback speed restored
  player.classList.remove('ad-showing');
  const r3 = blocker.handlePlayerAd(doc, true);
  assert.equal(r3.adPlaying, false);
  assert.equal(video.muted, false);
  assert.equal(video.playbackRate, 1.25);
});

test('falls back to 16x speed when ad duration is NaN and restores cleanly if disabled mid-ad', () => {
  const blocker = AdBlocker.createAdBlocker();
  const video = {
    muted: false,
    playbackRate: 1,
    duration: Number.NaN,
    currentTime: 0
  };
  const player = makeNode('div', { classes: ['html5-video-player', 'ad-interrupting'] });
  player.querySelector = (sel) => (sel === 'video' ? video : null);
  const doc = { querySelector: (sel) => (sel === '#movie_player' ? player : null) };

  blocker.handlePlayerAd(doc, true);
  assert.equal(video.muted, true);
  assert.equal(video.playbackRate, 16);

  // User turns off ad blocker mid-ad -> restores audio and speed
  blocker.handlePlayerAd(doc, false);
  assert.equal(video.muted, false);
  assert.equal(video.playbackRate, 1);
});

test('run() tracks total adsBlocked across unique cosmetic ads and skipped video ads without double-counting', () => {
  const blocker = AdBlocker.createAdBlocker();

  const adSlot1 = makeNode('ytd-ad-slot-renderer');
  const adSlot2 = makeNode('ytd-display-ad-renderer');
  const video = { muted: false, playbackRate: 1, duration: 15, currentTime: 0 };
  const player = makeNode('div', { classes: ['html5-video-player', 'ad-showing'] });
  player.querySelector = (sel) => (sel === 'video' ? video : null);

  let currentAdNodes = [adSlot1, adSlot2];
  const doc = {
    querySelector: (sel) => (sel === '#movie_player' ? player : null),
    querySelectorAll: (sel) => {
      if (sel === '[data-devfocus-ad-hidden="true"]') {
        return currentAdNodes.filter((n) => n.getAttribute('data-devfocus-ad-hidden') === 'true');
      }
      return currentAdNodes;
    }
  };

  // First scan: 2 cosmetic ads + 1 skipped video ad = 3 total adsBlocked
  const r1 = blocker.run(doc, true);
  assert.equal(r1.adsHidden, 2);
  assert.equal(r1.adsSkipped, 1);
  assert.equal(r1.adsBlocked, 3);

  // Re-scan same nodes: must NOT double-count
  const r2 = blocker.run(doc, true);
  assert.equal(r2.adsBlocked, 3);

  // New ad card loads on scroll -> increments by 1
  const adSlot3 = makeNode('ytd-ad-slot-renderer');
  currentAdNodes = [adSlot1, adSlot2, adSlot3];
  const r3 = blocker.run(doc, true);
  assert.equal(r3.adsBlocked, 4);

  // When blocker is OFF -> reports 0 blocked
  const rOff = blocker.run(doc, false);
  assert.equal(rOff.adsBlocked, 0);
});

test('youtube-ad-rules.json contains valid YouTube-only declarativeNetRequest rules', () => {
  const rulesPath = path.resolve(__dirname, '../src/rules/youtube-ad-rules.json');
  const rules = JSON.parse(fs.readFileSync(rulesPath, 'utf8'));

  assert.ok(Array.isArray(rules) && rules.length >= 5);
  const seenIds = new Set();
  for (const rule of rules) {
    assert.equal(typeof rule.id, 'number');
    assert.ok(!seenIds.has(rule.id), `Duplicate rule id ${rule.id}`);
    seenIds.add(rule.id);
    assert.equal(rule.action.type, 'block');
    assert.deepEqual(rule.condition.initiatorDomains, ['youtube.com']);
    assert.ok(typeof rule.condition.urlFilter === 'string' && rule.condition.urlFilter.length > 0);
  }
});
