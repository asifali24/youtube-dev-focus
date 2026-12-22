/* global importScripts, DevFocusStorage */
importScripts('../shared/topics.js', '../shared/storage.js');

const AD_RULESET_ID = 'youtube_ad_rules';

function syncAdRuleset(settings) {
  if (!chrome.declarativeNetRequest || !chrome.declarativeNetRequest.updateEnabledRulesets) {
    return;
  }
  const shouldBlockAds = Boolean(settings && settings.enabled && settings.blockAds);
  const update = shouldBlockAds
    ? { enableRulesetIds: [AD_RULESET_ID], disableRulesetIds: [] }
    : { enableRulesetIds: [], disableRulesetIds: [AD_RULESET_ID] };

  chrome.declarativeNetRequest.updateEnabledRulesets(update, () => {
    void chrome.runtime.lastError;
  });
}

chrome.runtime.onInstalled.addListener(() => {
  DevFocusStorage.loadSettings().then((settings) => {
    syncAdRuleset(settings);
    return DevFocusStorage.saveSettings(settings);
  });
});

if (chrome.runtime.onStartup && chrome.runtime.onStartup.addListener) {
  chrome.runtime.onStartup.addListener(() => {
    DevFocusStorage.loadSettings().then(syncAdRuleset);
  });
}

DevFocusStorage.onSettingsChanged((updatedSettings) => {
  syncAdRuleset(updatedSettings);
});

chrome.runtime.onMessage.addListener((message, sender) => {
  if (!message || message.type !== 'DEVFOCUS_STATS_UPDATE') return;
  const tabId = sender && sender.tab ? sender.tab.id : null;
  if (tabId === null || tabId === undefined) return;

  const stats = message.stats || {};
  if (!stats.enabled) {
    chrome.action.setBadgeText({ tabId, text: 'OFF' });
    chrome.action.setBadgeBackgroundColor({ tabId, color: '#64748b' });
    return;
  }

  const hiddenCount = Number(stats.hidden) || 0;
  const badgeText = hiddenCount > 99 ? '99+' : hiddenCount > 0 ? String(hiddenCount) : '';
  chrome.action.setBadgeText({ tabId, text: badgeText });
  chrome.action.setBadgeBackgroundColor({ tabId, color: '#0ea5e9' });
});
