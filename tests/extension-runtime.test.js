'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');

test('every getElementById call in popup.js matches an existing id in popup.html', () => {
  const html = fs.readFileSync(path.join(ROOT, 'src/popup/popup.html'), 'utf8');
  const js = fs.readFileSync(path.join(ROOT, 'src/popup/popup.js'), 'utf8');

  const htmlIds = new Set();
  for (const match of html.matchAll(/\bid="([^"]+)"/g)) {
    htmlIds.add(match[1]);
  }

  const queriedIds = [];
  for (const match of js.matchAll(/getElementById\(['"]([^'"]+)['"]\)/g)) {
    queriedIds.push(match[1]);
  }

  assert.ok(queriedIds.length > 10, 'Expected popup.js to query multiple DOM element IDs');
  for (const id of queriedIds) {
    assert.ok(htmlIds.has(id), `popup.js references #${id}, which is missing from popup.html`);
  }

  // Also verify every tab button data-tab matches an existing #panel-<tab>
  for (const match of html.matchAll(/data-tab="([^"]+)"/g)) {
    const tabName = match[1];
    assert.ok(
      htmlIds.has('panel-' + tabName),
      `Tab data-tab="${tabName}" is missing panel #panel-${tabName}`
    );
  }
});

test('service-worker.js initializes storage on install and updates badge on stats message', async () => {
  const storageData = {};
  const badgeCalls = [];
  const dnrCalls = [];
  let installedListener = null;
  let messageListener = null;
  let storageChangedListener = null;

  const sandbox = {
    globalThis: null,
    console,
    importScripts: (...scripts) => {
      for (const rel of scripts) {
        const resolved = path.resolve(ROOT, 'src/background', rel);
        const code = fs.readFileSync(resolved, 'utf8');
        vm.runInContext(code, ctx, { filename: rel });
      }
    },
    chrome: {
      storage: {
        sync: {
          get: (keys, cb) => cb(Object.assign({}, storageData)),
          set: (obj, cb) => {
            Object.assign(storageData, obj);
            if (cb) cb();
          }
        },
        onChanged: {
          addListener: (fn) => {
            storageChangedListener = fn;
          },
          removeListener: () => {}
        }
      },
      declarativeNetRequest: {
        updateEnabledRulesets: (update, cb) => {
          dnrCalls.push({
            enableRulesetIds: Array.from(update.enableRulesetIds || []),
            disableRulesetIds: Array.from(update.disableRulesetIds || [])
          });
          if (cb) cb();
        }
      },
      runtime: {
        lastError: null,
        onInstalled: {
          addListener: (fn) => {
            installedListener = fn;
          }
        },
        onMessage: {
          addListener: (fn) => {
            messageListener = fn;
          }
        }
      },
      action: {
        setBadgeText: (args) => badgeCalls.push({ method: 'setBadgeText', args: Object.assign({}, args) }),
        setBadgeBackgroundColor: (args) =>
          badgeCalls.push({ method: 'setBadgeBackgroundColor', args: Object.assign({}, args) })
      }
    }
  };
  sandbox.globalThis = sandbox;

  const ctx = vm.createContext(sandbox);
  const swCode = fs.readFileSync(path.join(ROOT, 'src/background/service-worker.js'), 'utf8');
  vm.runInContext(swCode, ctx, { filename: 'service-worker.js' });

  assert.equal(typeof installedListener, 'function');
  assert.equal(typeof messageListener, 'function');

  // Trigger onInstalled and wait for async storage promise
  installedListener();
  await new Promise((r) => setTimeout(r, 20));
  assert.ok(storageData.devfocus_settings_v1, 'Expected default settings saved on install');
  assert.equal(storageData.devfocus_settings_v1.enabled, true);
  assert.equal(storageData.devfocus_settings_v1.blockAds, true);
  assert.deepEqual(dnrCalls[0], {
    enableRulesetIds: ['youtube_ad_rules'],
    disableRulesetIds: []
  });

  // Disabling blockAds disables the DNR ruleset
  storageChangedListener(
    { devfocus_settings_v1: { newValue: { enabled: true, blockAds: false } } },
    'sync'
  );
  assert.deepEqual(dnrCalls[1], {
    enableRulesetIds: [],
    disableRulesetIds: ['youtube_ad_rules']
  });

  // Trigger stats update with 14 hidden videos
  messageListener(
    { type: 'DEVFOCUS_STATS_UPDATE', stats: { enabled: true, hidden: 14, shown: 5 } },
    { tab: { id: 42 } }
  );
  assert.deepEqual(badgeCalls[0], { method: 'setBadgeText', args: { tabId: 42, text: '14' } });

  // Trigger stats update with 120 hidden videos -> capped to 99+
  messageListener(
    { type: 'DEVFOCUS_STATS_UPDATE', stats: { enabled: true, hidden: 120, shown: 3 } },
    { tab: { id: 42 } }
  );
  assert.deepEqual(badgeCalls[2], { method: 'setBadgeText', args: { tabId: 42, text: '99+' } });

  // Trigger paused state -> OFF
  messageListener(
    { type: 'DEVFOCUS_STATS_UPDATE', stats: { enabled: false, hidden: 0, shown: 20 } },
    { tab: { id: 42 } }
  );
  assert.deepEqual(badgeCalls[4], { method: 'setBadgeText', args: { tabId: 42, text: 'OFF' } });
});

test('content.js loads cleanly in browser-like global context and responds to DEVFOCUS_GET_STATS', async () => {
  let messageListener = null;
  const storageData = {};
  const addedClasses = new Set();

  const mockDocument = {
    readyState: 'complete',
    documentElement: {
      classList: {
        toggle: (cls, force) => {
          if (force) addedClasses.add(cls);
          else addedClasses.delete(cls);
        }
      }
    },
    body: {
      appendChild: () => {}
    },
    getElementById: () => null,
    createElement: (tag) => {
      const node = {
        tagName: tag.toUpperCase(),
        id: '',
        className: '',
        type: '',
        textContent: '',
        innerHTML: '',
        children: [],
        classList: { toggle: () => {} },
        setAttribute: () => {},
        addEventListener: () => {},
        appendChild: (c) => node.children.push(c),
        querySelector: (sel) => {
          if (sel === '.devfocus-text') return node.children[1];
          if (sel === '.devfocus-btn') return node.children[2];
          return null;
        },
        remove: () => {}
      };
      return node;
    },
    querySelectorAll: () => [],
    addEventListener: () => {}
  };

  class MockMutationObserver {
    observe() {}
    disconnect() {}
  }

  const sandbox = {
    globalThis: null,
    window: { addEventListener: () => {} },
    document: mockDocument,
    MutationObserver: MockMutationObserver,
    setTimeout,
    clearTimeout,
    setInterval: () => 1,
    clearInterval: () => {},
    console,
    chrome: {
      storage: {
        sync: {
          get: (_keys, cb) => cb(storageData),
          set: (obj, cb) => {
            Object.assign(storageData, obj);
            if (cb) cb();
          }
        },
        onChanged: {
          addListener: () => {},
          removeListener: () => {}
        }
      },
      runtime: {
        lastError: null,
        sendMessage: (_msg, cb) => {
          if (cb) cb();
        },
        onMessage: {
          addListener: (fn) => {
            messageListener = fn;
          }
        }
      }
    }
  };
  sandbox.globalThis = sandbox;

  const ctx = vm.createContext(sandbox);
  const scripts = [
    'src/shared/topics.js',
    'src/shared/matcher.js',
    'src/shared/storage.js',
    'src/content/dom-filter.js',
    'src/content/ad-blocker.js',
    'src/content/content.js'
  ];
  for (const rel of scripts) {
    vm.runInContext(fs.readFileSync(path.join(ROOT, rel), 'utf8'), ctx, { filename: rel });
  }

  await new Promise((r) => setTimeout(r, 20));
  assert.equal(addedClasses.has('devfocus-active'), true);
  assert.equal(addedClasses.has('devfocus-hide-shorts'), true);
  assert.equal(addedClasses.has('devfocus-block-ads'), true);
  assert.equal(typeof messageListener, 'function');

  let statsResponse = null;
  messageListener({ type: 'DEVFOCUS_GET_STATS' }, {}, (res) => {
    statsResponse = res;
  });
  assert.ok(statsResponse && statsResponse.stats);
  assert.equal(statsResponse.stats.enabled, true);
});
