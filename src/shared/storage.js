(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./topics.js'));
  } else {
    root.DevFocusStorage = factory(root.DevFocusTopics);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Topics) {
  'use strict';

  const STORAGE_KEY = 'devfocus_settings_v1';
  const MAX_TOPIC_LENGTH = 60;
  const MAX_CUSTOM_TOPICS = 200;
  const MAX_TRUSTED_CHANNELS = 100;

  function makeId(prefix, label) {
    const slug = String(label || '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 32);
    return prefix + '_' + (slug || 'item') + '_' + Math.random().toString(36).slice(2, 7);
  }

  function normalizeSettings(raw) {
    const defaults = Topics.DEFAULT_SETTINGS;
    const src = raw && typeof raw === 'object' ? raw : {};

    const validBuiltinIds = new Set(Topics.BUILTIN_TOPICS.map((t) => t.id));
    const disabledBuiltinTopics = Array.isArray(src.disabledBuiltinTopics)
      ? Array.from(new Set(src.disabledBuiltinTopics.filter((id) => validBuiltinIds.has(id))))
      : [];

    const customTopics = [];
    const seenCustom = new Set();
    if (Array.isArray(src.customTopics)) {
      for (const item of src.customTopics) {
        const label =
          typeof item === 'string'
            ? item.trim()
            : item && typeof item.label === 'string'
              ? item.label.trim()
              : '';
        if (!label || label.length > MAX_TOPIC_LENGTH) continue;
        const key = label.toLowerCase();
        if (seenCustom.has(key)) continue;
        seenCustom.add(key);
        customTopics.push({
          id: (item && item.id) || makeId('ct', label),
          label,
          enabled: item && typeof item.enabled === 'boolean' ? item.enabled : true
        });
        if (customTopics.length >= MAX_CUSTOM_TOPICS) break;
      }
    }

    const trustedChannels = [];
    const seenChannels = new Set();
    if (Array.isArray(src.trustedChannels)) {
      for (const item of src.trustedChannels) {
        const name =
          typeof item === 'string'
            ? item.trim()
            : item && typeof item.name === 'string'
              ? item.name.trim()
              : '';
        if (!name || name.length > 80) continue;
        const key = name.replace(/^@/, '').toLowerCase();
        if (seenChannels.has(key)) continue;
        seenChannels.add(key);
        trustedChannels.push({
          id: (item && item.id) || makeId('ch', name),
          name,
          enabled: item && typeof item.enabled === 'boolean' ? item.enabled : true
        });
        if (trustedChannels.length >= MAX_TRUSTED_CHANNELS) break;
      }
    }

    return {
      enabled: typeof src.enabled === 'boolean' ? src.enabled : defaults.enabled,
      disabledBuiltinTopics,
      customTopics,
      trustedChannels,
      hideShorts: typeof src.hideShorts === 'boolean' ? src.hideShorts : defaults.hideShorts,
      hideEndscreen:
        typeof src.hideEndscreen === 'boolean' ? src.hideEndscreen : defaults.hideEndscreen,
      hideComments: typeof src.hideComments === 'boolean' ? src.hideComments : defaults.hideComments,
      showStatusPill:
        typeof src.showStatusPill === 'boolean' ? src.showStatusPill : defaults.showStatusPill,
      excludeGamingNoise:
        typeof src.excludeGamingNoise === 'boolean'
          ? src.excludeGamingNoise
          : defaults.excludeGamingNoise,
      blockAds: typeof src.blockAds === 'boolean' ? src.blockAds : defaults.blockAds
    };
  }

  function parseCustomTopicInput(rawInput) {
    if (typeof rawInput !== 'string') return [];
    return rawInput
      .split(/[,\n]+/)
      .map((s) => s.replace(/\s+/g, ' ').trim())
      .filter((s) => s.length > 0 && s.length <= MAX_TOPIC_LENGTH);
  }

  function addCustomTopicsToSettings(settings, rawInput) {
    const normalized = normalizeSettings(settings);
    const candidates = parseCustomTopicInput(rawInput);
    const existingKeys = new Set(normalized.customTopics.map((t) => t.label.toLowerCase()));

    const added = [];
    const skipped = [];
    const nextTopics = normalized.customTopics.slice();

    for (const label of candidates) {
      const key = label.toLowerCase();
      if (existingKeys.has(key) || nextTopics.length >= MAX_CUSTOM_TOPICS) {
        skipped.push(label);
        continue;
      }
      existingKeys.add(key);
      const entry = { id: makeId('ct', label), label, enabled: true };
      nextTopics.push(entry);
      added.push(entry);
    }

    return {
      settings: Object.assign({}, normalized, { customTopics: nextTopics }),
      added,
      skipped
    };
  }

  function removeCustomTopicFromSettings(settings, topicId) {
    const normalized = normalizeSettings(settings);
    return Object.assign({}, normalized, {
      customTopics: normalized.customTopics.filter((t) => t.id !== topicId)
    });
  }

  function toggleCustomTopicInSettings(settings, topicId) {
    const normalized = normalizeSettings(settings);
    return Object.assign({}, normalized, {
      customTopics: normalized.customTopics.map((t) =>
        t.id === topicId ? Object.assign({}, t, { enabled: !t.enabled }) : t
      )
    });
  }

  function toggleBuiltinTopicInSettings(settings, topicId) {
    const normalized = normalizeSettings(settings);
    const disabled = new Set(normalized.disabledBuiltinTopics);
    if (disabled.has(topicId)) {
      disabled.delete(topicId);
    } else {
      disabled.add(topicId);
    }
    return Object.assign({}, normalized, {
      disabledBuiltinTopics: Array.from(disabled)
    });
  }

  function setAllBuiltinTopics(settings, enabled) {
    const normalized = normalizeSettings(settings);
    return Object.assign({}, normalized, {
      disabledBuiltinTopics: enabled ? [] : Topics.BUILTIN_TOPICS.map((t) => t.id)
    });
  }

  function addTrustedChannelToSettings(settings, rawName) {
    const normalized = normalizeSettings(settings);
    const name = String(rawName || '').replace(/\s+/g, ' ').trim();
    if (!name || name.length > 80) {
      return { settings: normalized, added: null, reason: 'invalid' };
    }
    const key = name.replace(/^@/, '').toLowerCase();
    const exists = normalized.trustedChannels.some(
      (c) => c.name.replace(/^@/, '').toLowerCase() === key
    );
    if (exists) {
      return { settings: normalized, added: null, reason: 'duplicate' };
    }
    if (normalized.trustedChannels.length >= MAX_TRUSTED_CHANNELS) {
      return { settings: normalized, added: null, reason: 'limit' };
    }
    const entry = { id: makeId('ch', name), name, enabled: true };
    return {
      settings: Object.assign({}, normalized, {
        trustedChannels: normalized.trustedChannels.concat([entry])
      }),
      added: entry,
      reason: 'ok'
    };
  }

  function removeTrustedChannelFromSettings(settings, channelId) {
    const normalized = normalizeSettings(settings);
    return Object.assign({}, normalized, {
      trustedChannels: normalized.trustedChannels.filter((c) => c.id !== channelId)
    });
  }

  function getChromeStorageArea() {
    if (typeof chrome !== 'undefined' && chrome.storage) {
      return chrome.storage.sync || chrome.storage.local;
    }
    return null;
  }

  function loadSettings() {
    const area = getChromeStorageArea();
    if (!area) {
      return Promise.resolve(normalizeSettings(null));
    }
    return new Promise((resolve) => {
      area.get([STORAGE_KEY], (result) => {
        if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.lastError) {
          resolve(normalizeSettings(null));
          return;
        }
        resolve(normalizeSettings(result ? result[STORAGE_KEY] : null));
      });
    });
  }

  function saveSettings(settings) {
    const normalized = normalizeSettings(settings);
    const area = getChromeStorageArea();
    if (!area) {
      return Promise.resolve(normalized);
    }
    return new Promise((resolve, reject) => {
      area.set({ [STORAGE_KEY]: normalized }, () => {
        if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.lastError) {
          // Fallback to local storage if sync quota is exceeded
          if (chrome.storage.local && area !== chrome.storage.local) {
            chrome.storage.local.set({ [STORAGE_KEY]: normalized }, () => resolve(normalized));
            return;
          }
          reject(new Error(chrome.runtime.lastError.message));
          return;
        }
        resolve(normalized);
      });
    });
  }

  function onSettingsChanged(callback) {
    if (typeof chrome === 'undefined' || !chrome.storage || !chrome.storage.onChanged) {
      return () => {};
    }
    const listener = (changes, areaName) => {
      if ((areaName === 'sync' || areaName === 'local') && changes[STORAGE_KEY]) {
        callback(normalizeSettings(changes[STORAGE_KEY].newValue));
      }
    };
    chrome.storage.onChanged.addListener(listener);
    return () => chrome.storage.onChanged.removeListener(listener);
  }

  return {
    STORAGE_KEY,
    MAX_TOPIC_LENGTH,
    MAX_CUSTOM_TOPICS,
    MAX_TRUSTED_CHANNELS,
    normalizeSettings,
    parseCustomTopicInput,
    addCustomTopicsToSettings,
    removeCustomTopicFromSettings,
    toggleCustomTopicInSettings,
    toggleBuiltinTopicInSettings,
    setAllBuiltinTopics,
    addTrustedChannelToSettings,
    removeTrustedChannelFromSettings,
    loadSettings,
    saveSettings,
    onSettingsChanged
  };
});
