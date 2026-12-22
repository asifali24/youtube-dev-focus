/* global importScripts, DevFocusStorage */
importScripts('../shared/topics.js', '../shared/storage.js');

chrome.runtime.onInstalled.addListener(() => {
  DevFocusStorage.loadSettings().then((settings) => {
    return DevFocusStorage.saveSettings(settings);
  });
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
