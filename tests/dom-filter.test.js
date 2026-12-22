'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const Topics = require('../src/shared/topics.js');
const Matcher = require('../src/shared/matcher.js');
const Storage = require('../src/shared/storage.js');
const DomFilter = require('../src/content/dom-filter.js');

/**
 * Lightweight DOM mock supporting selectors used by dom-filter.js:
 * tag names, #id, .class, [attr], [attr*="val"], descendant chains, and comma groups.
 */
class MockClassList {
  constructor(el) {
    this.el = el;
    this.set = new Set();
  }
  add(...names) {
    names.forEach((n) => this.set.add(n));
    this.sync();
  }
  remove(...names) {
    names.forEach((n) => this.set.delete(n));
    this.sync();
  }
  toggle(name, force) {
    const next = typeof force === 'boolean' ? force : !this.set.has(name);
    if (next) this.set.add(name);
    else this.set.delete(name);
    this.sync();
    return next;
  }
  contains(name) {
    return this.set.has(name);
  }
  sync() {
    this.el.attributes.class = Array.from(this.set).join(' ');
  }
}

class MockElement {
  constructor(tagName, attrs = {}, text = '') {
    this.tagName = tagName.toUpperCase();
    this.attributes = {};
    this.children = [];
    this.parentElement = null;
    this._text = text;
    this.classList = new MockClassList(this);

    for (const [k, v] of Object.entries(attrs)) {
      this.setAttribute(k, v);
    }
  }

  get id() {
    return this.attributes.id || '';
  }

  get textContent() {
    if (this.children.length === 0) return this._text;
    return [this._text, ...this.children.map((c) => c.textContent)].filter(Boolean).join(' ');
  }

  setAttribute(name, value) {
    const str = String(value);
    this.attributes[name] = str;
    if (name === 'class') {
      this.classList.set = new Set(str.split(/\s+/).filter(Boolean));
    }
  }

  getAttribute(name) {
    return Object.prototype.hasOwnProperty.call(this.attributes, name)
      ? this.attributes[name]
      : null;
  }

  removeAttribute(name) {
    delete this.attributes[name];
    if (name === 'class') {
      this.classList.set.clear();
    }
  }

  appendChild(child) {
    child.parentElement = this;
    this.children.push(child);
    return child;
  }

  matchesSimple(part) {
    // Parse tag, #id, .class, [attr], [attr*="val"]
    let rest = part.trim();
    if (!rest) return false;

    const attrMatches = [];
    rest = rest.replace(/\[([^\]=*]+)(?:(\*?=)"([^"]*)")?\]/g, (_m, name, op, val) => {
      attrMatches.push({ name: name.trim(), op: op || null, val: val || '' });
      return '';
    });

    const idMatch = rest.match(/#([a-zA-Z0-9_\-]+)/);
    if (idMatch) rest = rest.replace(idMatch[0], '');

    const classes = [];
    rest = rest.replace(/\.([a-zA-Z0-9_\-]+)/g, (_m, cls) => {
      classes.push(cls);
      return '';
    });

    const tag = rest.trim().toLowerCase();
    if (tag && this.tagName.toLowerCase() !== tag) return false;
    if (idMatch && this.id !== idMatch[1]) return false;
    for (const cls of classes) {
      if (!this.classList.contains(cls)) return false;
    }
    for (const a of attrMatches) {
      const actual = this.getAttribute(a.name);
      if (actual === null) return false;
      if (a.op === '=' && actual !== a.val) return false;
      if (a.op === '*=' && !actual.includes(a.val)) return false;
    }
    return true;
  }

  matches(selector) {
    const groups = selector.split(',');
    for (const group of groups) {
      const tokens = group.trim().split(/\s+/);
      if (tokens.length === 0) continue;
      if (!this.matchesSimple(tokens[tokens.length - 1])) continue;
      if (tokens.length === 1) return true;

      // Walk ancestors for remaining descendant tokens
      let idx = tokens.length - 2;
      let cur = this.parentElement;
      while (cur && idx >= 0) {
        if (cur.matchesSimple(tokens[idx])) idx -= 1;
        cur = cur.parentElement;
      }
      if (idx < 0) return true;
    }
    return false;
  }

  closest(selector) {
    let cur = this;
    while (cur) {
      if (cur.matches(selector)) return cur;
      cur = cur.parentElement;
    }
    return null;
  }

  querySelectorAll(selector) {
    const out = [];
    const walk = (node) => {
      for (const child of node.children) {
        if (child.matches(selector)) out.push(child);
        walk(child);
      }
    };
    walk(this);
    return out;
  }

  querySelector(selector) {
    return this.querySelectorAll(selector)[0] || null;
  }
}

function buildMockYouTubeDocument() {
  const html = new MockElement('html');
  const body = new MockElement('body');
  html.appendChild(body);

  // 1. Modern Home Grid: ytd-rich-item-renderer wrapping yt-lockup-view-model
  const homeGrid = new MockElement('ytd-rich-grid-renderer');
  body.appendChild(homeGrid);

  function addHomeLockupCard(title, channel) {
    const item = new MockElement('ytd-rich-item-renderer');
    const lockup = new MockElement('yt-lockup-view-model');
    const titleLink = new MockElement('a', { class: 'yt-lockup-metadata-view-model-wiz__title' }, title);
    const channelRow = new MockElement('div', { class: 'yt-content-metadata-view-model-wiz__metadata-row' });
    channelRow.appendChild(new MockElement('a', {}, channel));
    lockup.appendChild(titleLink);
    lockup.appendChild(channelRow);
    item.appendChild(lockup);
    homeGrid.appendChild(item);
    return item;
  }

  const cardSpring = addHomeLockupCard('Spring Boot 3 + Kafka Microservices Tutorial', 'Amigoscode');
  const cardVlog = addHomeLockupCard('24 Hours Eating Only Street Food Vlog!', 'Foodie Life');

  // 2. Legacy grid row containing only distracting videos (should collapse row!)
  const distractingRow = new MockElement('ytd-rich-grid-row');
  const rowCard1 = new MockElement('ytd-rich-item-renderer');
  rowCard1.appendChild(new MockElement('a', { id: 'video-title' }, 'Cricket Match Highlights 2026'));
  const rowCard2 = new MockElement('ytd-rich-item-renderer');
  rowCard2.appendChild(new MockElement('a', { id: 'video-title' }, 'Razorpay Founder Story Interview'));
  distractingRow.appendChild(rowCard1);
  distractingRow.appendChild(rowCard2);
  homeGrid.appendChild(distractingRow);

  // 3. Shorts shelf section
  const shortsSection = new MockElement('ytd-rich-section-renderer');
  const shortsShelf = new MockElement('ytd-rich-shelf-renderer', { 'is-shorts': '' });
  const shortCard = new MockElement('ytm-shorts-lockup-view-model');
  shortCard.appendChild(new MockElement('a', { href: '/shorts/abc123' }, 'Java Trick in 20 Seconds'));
  shortsShelf.appendChild(shortCard);
  shortsSection.appendChild(shortsShelf);
  homeGrid.appendChild(shortsSection);

  // 4. Watch page sidebar recommendations
  const sidebar = new MockElement('div', { id: 'related' });
  const sidebarDsa = new MockElement('ytd-compact-video-renderer');
  sidebarDsa.appendChild(new MockElement('span', { id: 'video-title' }, 'DSA Graph Algorithms: Dijkstra Explained'));
  const sidebarMusic = new MockElement('ytd-compact-video-renderer');
  sidebarMusic.appendChild(new MockElement('span', { id: 'video-title' }, 'Lo-Fi Chill Music Mix for Studying'));
  sidebar.appendChild(sidebarDsa);
  sidebar.appendChild(sidebarMusic);
  body.appendChild(sidebar);

  // 5. Video player endscreen tiles
  const endscreenJava = new MockElement('a', { class: 'ytp-videowall-still' });
  endscreenJava.appendChild(new MockElement('span', { class: 'ytp-videowall-still-info-title' }, 'LLD Design Patterns in Java'));
  const endscreenComedy = new MockElement('a', { class: 'ytp-videowall-still' });
  endscreenComedy.appendChild(new MockElement('span', { class: 'ytp-videowall-still-info-title' }, 'Standup Comedy Special 2026'));
  body.appendChild(endscreenJava);
  body.appendChild(endscreenComedy);

  const doc = {
    documentElement: html,
    body,
    querySelectorAll: (sel) => html.querySelectorAll(sel),
    querySelector: (sel) => html.querySelector(sel)
  };

  return {
    doc,
    nodes: {
      cardSpring,
      cardVlog,
      distractingRow,
      rowCard1,
      rowCard2,
      shortsSection,
      shortCard,
      sidebarDsa,
      sidebarMusic,
      endscreenJava,
      endscreenComedy
    }
  };
}

test('filters Home, Sidebar, Shorts, and Endscreen without double-counting nested lockups', () => {
  const { doc, nodes } = buildMockYouTubeDocument();
  const compiled = Matcher.compileMatcher(Topics.DEFAULT_SETTINGS);

  const stats = DomFilter.filterDocument(doc, compiled);

  // 9 outer video items total (nested yt-lockup-view-model inside ytd-rich-item-renderer is NOT double-counted)
  assert.equal(stats.total, 9);
  assert.equal(stats.shown, 3); // cardSpring, sidebarDsa, endscreenJava
  assert.equal(stats.hidden, 6); // cardVlog, rowCard1, rowCard2, shortCard, sidebarMusic, endscreenComedy

  assert.equal(nodes.cardSpring.getAttribute('data-devfocus-hidden'), null);
  assert.equal(nodes.cardVlog.getAttribute('data-devfocus-hidden'), 'true');
  assert.equal(nodes.sidebarDsa.getAttribute('data-devfocus-hidden'), null);
  assert.equal(nodes.sidebarMusic.getAttribute('data-devfocus-hidden'), 'true');
  assert.equal(nodes.endscreenJava.getAttribute('data-devfocus-hidden'), null);
  assert.equal(nodes.endscreenComedy.getAttribute('data-devfocus-hidden'), 'true');

  // Empty row and Shorts shelf both collapse cleanly
  assert.equal(nodes.distractingRow.getAttribute('data-devfocus-empty-row'), 'true');
  assert.equal(nodes.shortsSection.getAttribute('data-devfocus-hidden'), 'true');

  // Document classes applied
  assert.equal(doc.documentElement.classList.contains('devfocus-active'), true);
  assert.equal(doc.documentElement.classList.contains('devfocus-hide-shorts'), true);
  assert.equal(doc.documentElement.classList.contains('devfocus-hide-comments'), false);
});

test('live re-filtering reveals newly matched custom topic card and un-collapses its row', () => {
  const { doc, nodes } = buildMockYouTubeDocument();

  // First pass: default settings hide rowCard2 ("Razorpay Founder Story Interview")
  DomFilter.filterDocument(doc, Matcher.compileMatcher(Topics.DEFAULT_SETTINGS));
  assert.equal(nodes.rowCard2.getAttribute('data-devfocus-hidden'), 'true');
  assert.equal(nodes.distractingRow.getAttribute('data-devfocus-empty-row'), 'true');

  // User adds custom topic "Razorpay"
  const updatedSettings = Storage.addCustomTopicsToSettings(Topics.DEFAULT_SETTINGS, 'Razorpay').settings;
  const stats = DomFilter.filterDocument(doc, Matcher.compileMatcher(updatedSettings));

  assert.equal(nodes.rowCard2.getAttribute('data-devfocus-hidden'), null);
  assert.equal(nodes.rowCard2.getAttribute('data-devfocus-match'), 'Razorpay');
  assert.equal(nodes.distractingRow.getAttribute('data-devfocus-empty-row'), null);
  assert.equal(stats.shown, 4);
  assert.equal(stats.hidden, 5);
});

test('pausing extension restores every hidden video, row, shelf, and endscreen tile', () => {
  const { doc, nodes } = buildMockYouTubeDocument();

  DomFilter.filterDocument(doc, Matcher.compileMatcher(Topics.DEFAULT_SETTINGS));
  assert.equal(nodes.cardVlog.getAttribute('data-devfocus-hidden'), 'true');

  const pausedSettings = Object.assign({}, Topics.DEFAULT_SETTINGS, { enabled: false });
  const stats = DomFilter.filterDocument(doc, Matcher.compileMatcher(pausedSettings));

  assert.equal(stats.enabled, false);
  assert.equal(stats.hidden, 0);
  assert.equal(nodes.cardVlog.getAttribute('data-devfocus-hidden'), null);
  assert.equal(nodes.sidebarMusic.getAttribute('data-devfocus-hidden'), null);
  assert.equal(nodes.endscreenComedy.getAttribute('data-devfocus-hidden'), null);
  assert.equal(nodes.distractingRow.getAttribute('data-devfocus-empty-row'), null);
  assert.equal(nodes.shortsSection.getAttribute('data-devfocus-hidden'), null);
  assert.equal(doc.documentElement.classList.contains('devfocus-active'), false);
});
