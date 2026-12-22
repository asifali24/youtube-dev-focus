(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./topics.js'));
  } else {
    root.DevFocusMatcher = factory(root.DevFocusTopics);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Topics) {
  'use strict';

  function escapeRegExp(str) {
    return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  /**
   * Builds a boundary-aware case-insensitive RegExp for a keyword.
   * Handles special programming symbols like C++, C#, .NET, HTTP/2, TCP/IP, CI/CD
   * where JS's built-in \b fails because symbols are non-word characters.
   */
  function buildKeywordRegex(rawKeyword) {
    const cleaned = String(rawKeyword || '').trim().toLowerCase();
    if (!cleaned) return null;

    // Allow flexible whitespace / hyphens / underscores between multi-word phrases
    const parts = cleaned.split(/\s+/).map(escapeRegExp);
    const body = parts.join('[\\s\\-_]+');

    const startsAlphaNum = /^[a-z0-9]/.test(cleaned);
    const endsAlphaNum = /[a-z0-9]$/.test(cleaned);

    const leftBoundary = startsAlphaNum ? '(?:^|[^a-z0-9_])' : '(?:^|[^a-z0-9_])';
    // If a keyword ends with a symbol like '+' or '#' (e.g. C++, C#), allow digits after it (C++20, C#12)
    const rightBoundary = endsAlphaNum ? '(?=$|[^a-z0-9_])' : '(?=$|[^a-z_])';

    return new RegExp(leftBoundary + body + rightBoundary, 'i');
  }

  function normalizeText(value) {
    return String(value || '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function normalizeChannelName(name) {
    return normalizeText(name)
      .replace(/^@/, '')
      .toLowerCase();
  }

  /**
   * Pre-compiles settings into fast regex matchers so filtering hundreds of DOM nodes is instant.
   */
  function compileMatcher(settings) {
    const safeSettings = Object.assign({}, Topics.DEFAULT_SETTINGS, settings || {});
    const disabledSet = new Set(
      Array.isArray(safeSettings.disabledBuiltinTopics) ? safeSettings.disabledBuiltinTopics : []
    );

    const customMatchers = [];
    if (Array.isArray(safeSettings.customTopics)) {
      for (const topic of safeSettings.customTopics) {
        if (!topic || topic.enabled === false) continue;
        const label = normalizeText(topic.label);
        const regex = buildKeywordRegex(label);
        if (regex) {
          customMatchers.push({
            id: topic.id || label.toLowerCase(),
            label,
            regex
          });
        }
      }
    }

    const builtinMatchers = [];
    for (const topic of Topics.BUILTIN_TOPICS) {
      if (disabledSet.has(topic.id)) continue;
      const compiledKeywords = [];
      for (const kw of topic.keywords) {
        const regex = buildKeywordRegex(kw);
        if (regex) {
          compiledKeywords.push({ keyword: kw, regex });
        }
      }
      if (compiledKeywords.length > 0) {
        builtinMatchers.push({
          id: topic.id,
          name: topic.name,
          keywords: compiledKeywords
        });
      }
    }

    const trustedChannels = [];
    if (Array.isArray(safeSettings.trustedChannels)) {
      for (const ch of safeSettings.trustedChannels) {
        if (!ch || ch.enabled === false) continue;
        const normalized = normalizeChannelName(ch.name);
        if (normalized) {
          trustedChannels.push({
            id: ch.id || normalized,
            name: ch.name,
            normalized
          });
        }
      }
    }

    const noiseMatchers = [];
    if (safeSettings.excludeGamingNoise !== false) {
      for (const kw of Topics.NOISE_EXCLUSION_KEYWORDS) {
        const regex = buildKeywordRegex(kw);
        if (regex) {
          noiseMatchers.push({ keyword: kw, regex });
        }
      }
    }

    return {
      settings: safeSettings,
      customMatchers,
      builtinMatchers,
      trustedChannels,
      noiseMatchers
    };
  }

  /**
   * Evaluates whether a YouTube video item should be shown or hidden.
   * @param {{ title?: string, channel?: string, description?: string, isShort?: boolean }} video
   * @param {ReturnType<typeof compileMatcher>} compiled
   */
  function evaluateVideo(video, compiled) {
    const settings = compiled.settings;

    if (!settings.enabled) {
      return { allow: true, reason: 'extension_disabled' };
    }

    if (video && video.isShort && settings.hideShorts) {
      return { allow: false, reason: 'shorts_hidden' };
    }

    const title = normalizeText(video && video.title);
    const channel = normalizeText(video && video.channel);
    const description = normalizeText(video && video.description);

    // If YouTube hasn't hydrated text yet (skeleton placeholder), don't prematurely hide.
    if (!title && !channel && !description) {
      return { allow: true, reason: 'pending_metadata' };
    }

    const combinedText = [title, channel, description].filter(Boolean).join(' | ');
    const normalizedChannel = normalizeChannelName(channel);

    // 1. Trusted channels whitelist (exact match on channel name)
    if (normalizedChannel && compiled.trustedChannels.length > 0) {
      for (const ch of compiled.trustedChannels) {
        if (normalizedChannel === ch.normalized) {
          return {
            allow: true,
            reason: 'trusted_channel',
            matchedBy: ch.name
          };
        }
      }
    }

    // 2. User custom topics (highest priority; overrides noise exclusions)
    for (const custom of compiled.customMatchers) {
      if (custom.regex.test(combinedText)) {
        return {
          allow: true,
          reason: 'custom_topic',
          matchedBy: custom.label,
          matchedKeyword: custom.label
        };
      }
    }

    // 3. Gaming / non-dev false-positive exclusion (e.g. "Minecraft Java Edition", "Taylor Swift")
    for (const noise of compiled.noiseMatchers) {
      if (noise.regex.test(combinedText)) {
        return {
          allow: false,
          reason: 'noise_excluded',
          matchedKeyword: noise.keyword
        };
      }
    }

    // 4. Built-in programming & CS topics
    for (const topic of compiled.builtinMatchers) {
      for (const entry of topic.keywords) {
        if (entry.regex.test(combinedText)) {
          return {
            allow: true,
            reason: 'builtin_topic',
            matchedBy: topic.name,
            matchedKeyword: entry.keyword
          };
        }
      }
    }

    // 5. Default: hide distracting / non-programming video
    return { allow: false, reason: 'not_programming' };
  }

  return {
    escapeRegExp,
    buildKeywordRegex,
    normalizeText,
    normalizeChannelName,
    compileMatcher,
    evaluateVideo
  };
});
