(function () {
  'use strict';

  const Topics = globalThis.DevFocusTopics;
  const Storage = globalThis.DevFocusStorage;

  const SUGGESTED_CHANNELS = [
    'ByteByteGo',
    'NeetCode',
    'take U forward',
    'Telusko',
    'Hussein Nasser',
    'Fireship',
    'Amigoscode',
    'Concept && Coding'
  ];

  let state = Storage.normalizeSettings(null);
  let feedbackTimer = null;

  const els = {
    masterToggle: document.getElementById('master-toggle'),
    statHidden: document.getElementById('stat-hidden'),
    statShown: document.getElementById('stat-shown'),
    statAds: document.getElementById('stat-ads'),
    statAdsWrap: document.getElementById('stat-ads-wrap'),
    statAdsDivider: document.getElementById('stat-ads-divider'),
    statTopics: document.getElementById('stat-topics'),
    customCount: document.getElementById('custom-count'),
    customForm: document.getElementById('custom-topic-form'),
    customInput: document.getElementById('custom-topic-input'),
    customFeedback: document.getElementById('custom-topic-feedback'),
    customList: document.getElementById('custom-topics-list'),
    suggestedTopics: document.getElementById('suggested-topics'),
    builtinGrid: document.getElementById('builtin-topics-grid'),
    btnEnableAll: document.getElementById('btn-enable-all'),
    btnDisableAll: document.getElementById('btn-disable-all'),
    channelsCount: document.getElementById('channels-count'),
    channelForm: document.getElementById('channel-form'),
    channelInput: document.getElementById('channel-input'),
    channelFeedback: document.getElementById('channel-feedback'),
    channelsList: document.getElementById('trusted-channels-list'),
    suggestedChannels: document.getElementById('suggested-channels'),
    optBlockAds: document.getElementById('opt-block-ads'),
    optHideShorts: document.getElementById('opt-hide-shorts'),
    optHideEndscreen: document.getElementById('opt-hide-endscreen'),
    optHideComments: document.getElementById('opt-hide-comments'),
    optShowPill: document.getElementById('opt-show-pill'),
    optExcludeNoise: document.getElementById('opt-exclude-noise'),
    btnReset: document.getElementById('btn-reset'),
    footerStatus: document.getElementById('footer-status')
  };

  function showFeedback(el, message, isError) {
    el.textContent = message;
    el.classList.toggle('error', Boolean(isError));
    clearTimeout(feedbackTimer);
    feedbackTimer = setTimeout(() => {
      el.textContent = '';
      el.classList.remove('error');
    }, 3000);
  }

  function countActiveTopics(settings) {
    const disabledCount = settings.disabledBuiltinTopics.length;
    const activeBuiltin = Topics.BUILTIN_TOPICS.length - disabledCount;
    const activeCustom = settings.customTopics.filter((t) => t.enabled !== false).length;
    return activeBuiltin + activeCustom;
  }

  function persistAndRender(nextState) {
    state = Storage.normalizeSettings(nextState);
    render();
    Storage.saveSettings(state)
      .then(() => refreshActiveTabStats())
      .catch(() => {});
  }

  function renderCustomTopics() {
    els.customCount.textContent = String(state.customTopics.length);
    els.customList.innerHTML = '';

    if (state.customTopics.length === 0) {
      const note = document.createElement('span');
      note.className = 'empty-note';
      note.textContent = 'No custom topics yet. Add any topic above or pick from quick add.';
      els.customList.appendChild(note);
    } else {
      for (const topic of state.customTopics) {
        const chip = document.createElement('div');
        chip.className = 'chip' + (topic.enabled === false ? ' disabled' : '');

        const toggleBtn = document.createElement('button');
        toggleBtn.type = 'button';
        toggleBtn.className = 'chip-toggle';
        toggleBtn.textContent = topic.label;
        toggleBtn.title = topic.enabled === false ? 'Click to enable' : 'Click to temporarily disable';
        toggleBtn.addEventListener('click', () => {
          persistAndRender(Storage.toggleCustomTopicInSettings(state, topic.id));
        });

        const removeBtn = document.createElement('button');
        removeBtn.type = 'button';
        removeBtn.className = 'chip-remove';
        removeBtn.textContent = '×';
        removeBtn.setAttribute('aria-label', 'Remove ' + topic.label);
        removeBtn.addEventListener('click', () => {
          persistAndRender(Storage.removeCustomTopicFromSettings(state, topic.id));
        });

        chip.appendChild(toggleBtn);
        chip.appendChild(removeBtn);
        els.customList.appendChild(chip);
      }
    }

    // Render quick-add suggestions (only those not already added)
    const existingKeys = new Set(state.customTopics.map((t) => t.label.toLowerCase()));
    els.suggestedTopics.innerHTML = '';
    for (const label of Topics.SUGGESTED_CUSTOM_TOPICS) {
      if (existingKeys.has(label.toLowerCase())) continue;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'suggest-btn';
      btn.textContent = '+ ' + label;
      btn.addEventListener('click', () => {
        const res = Storage.addCustomTopicsToSettings(state, label);
        if (res.added.length > 0) {
          persistAndRender(res.settings);
          showFeedback(els.customFeedback, 'Added "' + label + '"', false);
        }
      });
      els.suggestedTopics.appendChild(btn);
    }
  }

  function renderBuiltinTopics() {
    const disabledSet = new Set(state.disabledBuiltinTopics);
    els.builtinGrid.innerHTML = '';

    for (const topic of Topics.BUILTIN_TOPICS) {
      const isActive = !disabledSet.has(topic.id);
      const tile = document.createElement('button');
      tile.type = 'button';
      tile.className = 'topic-tile' + (isActive ? ' active' : '');
      tile.title = topic.description;
      tile.setAttribute('aria-pressed', String(isActive));

      const label = document.createElement('span');
      label.textContent = topic.shortName || topic.name;

      const dot = document.createElement('span');
      dot.className = 'topic-dot';

      tile.appendChild(label);
      tile.appendChild(dot);

      tile.addEventListener('click', () => {
        persistAndRender(Storage.toggleBuiltinTopicInSettings(state, topic.id));
      });

      els.builtinGrid.appendChild(tile);
    }
  }

  function renderChannels() {
    els.channelsCount.textContent = String(state.trustedChannels.length);
    els.channelsList.innerHTML = '';

    if (state.trustedChannels.length === 0) {
      const note = document.createElement('span');
      note.className = 'empty-note';
      note.textContent = 'No trusted channels added yet.';
      els.channelsList.appendChild(note);
    } else {
      for (const ch of state.trustedChannels) {
        const chip = document.createElement('div');
        chip.className = 'chip';

        const nameSpan = document.createElement('span');
        nameSpan.textContent = ch.name;

        const removeBtn = document.createElement('button');
        removeBtn.type = 'button';
        removeBtn.className = 'chip-remove';
        removeBtn.textContent = '×';
        removeBtn.setAttribute('aria-label', 'Remove ' + ch.name);
        removeBtn.addEventListener('click', () => {
          persistAndRender(Storage.removeTrustedChannelFromSettings(state, ch.id));
        });

        chip.appendChild(nameSpan);
        chip.appendChild(removeBtn);
        els.channelsList.appendChild(chip);
      }
    }

    const existingKeys = new Set(
      state.trustedChannels.map((c) => c.name.replace(/^@/, '').toLowerCase())
    );
    els.suggestedChannels.innerHTML = '';
    for (const name of SUGGESTED_CHANNELS) {
      if (existingKeys.has(name.toLowerCase())) continue;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'suggest-btn';
      btn.textContent = '+ ' + name;
      btn.addEventListener('click', () => {
        const res = Storage.addTrustedChannelToSettings(state, name);
        if (res.added) {
          persistAndRender(res.settings);
          showFeedback(els.channelFeedback, 'Whitelisted "' + name + '"', false);
        }
      });
      els.suggestedChannels.appendChild(btn);
    }
  }

  function renderSettingsControls() {
    els.masterToggle.checked = Boolean(state.enabled);
    els.optBlockAds.checked = Boolean(state.blockAds);
    els.optHideShorts.checked = Boolean(state.hideShorts);
    els.optHideEndscreen.checked = Boolean(state.hideEndscreen);
    els.optHideComments.checked = Boolean(state.hideComments);
    els.optShowPill.checked = Boolean(state.showStatusPill);
    els.optExcludeNoise.checked = Boolean(state.excludeGamingNoise);
  }

  function render() {
    els.statTopics.textContent = String(countActiveTopics(state));
    const showAdsStat = Boolean(state.blockAds);
    els.statAdsWrap.classList.toggle('stat-hidden', !showAdsStat);
    els.statAdsDivider.classList.toggle('stat-hidden', !showAdsStat);
    renderSettingsControls();
    renderCustomTopics();
    renderBuiltinTopics();
    renderChannels();
  }

  function refreshActiveTabStats() {
    if (typeof chrome === 'undefined' || !chrome.tabs || !chrome.tabs.query) return;
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      const tab = tabs && tabs[0];
      if (!tab || !tab.id) return;

      const isYouTube = typeof tab.url === 'string' && /:\/\/([^/]*\.)?youtube\.com(\/|$)/i.test(tab.url);
      if (tab.url && !isYouTube) {
        els.statHidden.textContent = '--';
        els.statShown.textContent = '--';
        els.statAds.textContent = '--';
        els.footerStatus.innerHTML = 'Open <strong>youtube.com</strong> to filter videos';
        return;
      }

      chrome.tabs.sendMessage(tab.id, { type: 'DEVFOCUS_GET_STATS' }, (response) => {
        if (chrome.runtime && chrome.runtime.lastError) {
          els.statHidden.textContent = '--';
          els.statShown.textContent = '--';
          els.statAds.textContent = '--';
          els.footerStatus.innerHTML = 'Reload <strong>youtube.com</strong> tab to attach filter';
          return;
        }
        if (response && response.stats) {
          els.statHidden.textContent = String(response.stats.hidden || 0);
          els.statShown.textContent = String(response.stats.shown || 0);
          els.statAds.textContent = String(response.stats.adsBlocked || 0);
          els.footerStatus.innerHTML = state.enabled
            ? 'Active on <strong>youtube.com</strong> · Live filtering'
            : 'Paused on <strong>youtube.com</strong>';
        }
      });
    });
  }

  function bindEvents() {
    // Tabs
    const tabBtns = document.querySelectorAll('.tab-btn');
    tabBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = btn.getAttribute('data-tab');
        tabBtns.forEach((b) => {
          const isSelected = b === btn;
          b.classList.toggle('active', isSelected);
          b.setAttribute('aria-selected', String(isSelected));
        });
        document.querySelectorAll('.tab-panel').forEach((panel) => {
          panel.classList.toggle('active', panel.id === 'panel-' + target);
        });
      });
    });

    // Master toggle
    els.masterToggle.addEventListener('change', () => {
      persistAndRender(Object.assign({}, state, { enabled: els.masterToggle.checked }));
    });

    // Custom topics form
    els.customForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const raw = els.customInput.value.trim();
      if (!raw) {
        showFeedback(els.customFeedback, 'Type a topic name first.', true);
        return;
      }
      const res = Storage.addCustomTopicsToSettings(state, raw);
      if (res.added.length === 0) {
        showFeedback(els.customFeedback, 'Already exists or invalid topic.', true);
        return;
      }
      els.customInput.value = '';
      persistAndRender(res.settings);
      const addedNames = res.added.map((t) => t.label).join(', ');
      showFeedback(els.customFeedback, 'Added: ' + addedNames, false);
    });

    // Built-in bulk actions
    els.btnEnableAll.addEventListener('click', () => {
      persistAndRender(Storage.setAllBuiltinTopics(state, true));
    });
    els.btnDisableAll.addEventListener('click', () => {
      persistAndRender(Storage.setAllBuiltinTopics(state, false));
    });

    // Channels form
    els.channelForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const raw = els.channelInput.value.trim();
      const res = Storage.addTrustedChannelToSettings(state, raw);
      if (!res.added) {
        const msg =
          res.reason === 'duplicate' ? 'Channel is already in your list.' : 'Enter a valid channel name.';
        showFeedback(els.channelFeedback, msg, true);
        return;
      }
      els.channelInput.value = '';
      persistAndRender(res.settings);
      showFeedback(els.channelFeedback, 'Whitelisted "' + res.added.name + '"', false);
    });

    // Focus settings switches
    els.optBlockAds.addEventListener('change', () => {
      persistAndRender(Object.assign({}, state, { blockAds: els.optBlockAds.checked }));
    });
    els.optHideShorts.addEventListener('change', () => {
      persistAndRender(Object.assign({}, state, { hideShorts: els.optHideShorts.checked }));
    });
    els.optHideEndscreen.addEventListener('change', () => {
      persistAndRender(Object.assign({}, state, { hideEndscreen: els.optHideEndscreen.checked }));
    });
    els.optHideComments.addEventListener('change', () => {
      persistAndRender(Object.assign({}, state, { hideComments: els.optHideComments.checked }));
    });
    els.optShowPill.addEventListener('change', () => {
      persistAndRender(Object.assign({}, state, { showStatusPill: els.optShowPill.checked }));
    });
    els.optExcludeNoise.addEventListener('change', () => {
      persistAndRender(Object.assign({}, state, { excludeGamingNoise: els.optExcludeNoise.checked }));
    });

    // Reset
    els.btnReset.addEventListener('click', () => {
      persistAndRender(Topics.DEFAULT_SETTINGS);
      showFeedback(els.customFeedback, 'Reset to default programming topics.', false);
    });
  }

  function init() {
    bindEvents();
    Storage.loadSettings().then((loaded) => {
      state = loaded;
      render();
      refreshActiveTabStats();
    });

    Storage.onSettingsChanged((updated) => {
      state = updated;
      render();
    });
  }

  init();
})();
