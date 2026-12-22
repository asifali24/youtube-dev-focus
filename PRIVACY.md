# Privacy Policy — DevFocus for YouTube

**Effective Date:** December 22, 2026

DevFocus for YouTube is committed to protecting your privacy.

## Data Collection
- **We do not collect, store, transmit, or sell any personal data, browsing history, or YouTube activity.**
- No analytics, tracking scripts, telemetry, or third-party servers are used.

## Local & Synced Storage
- Your extension settings (enabled built-in topics, custom topics, trusted channels, and focus toggles) are stored exclusively via Chrome's built-in `chrome.storage.sync` (with fallback to `chrome.storage.local`).
- This data stays within your Chrome browser profile and Google account sync, and is never accessible to the developer.

## Permissions Used
- **`storage`**: Persists your topics, trusted channels, and focus preferences.
- **`activeTab`**: Checks the current tab when you open the popup to show live hidden/shown video counts for YouTube.
- **Host permission (`*://*.youtube.com/*`)**: Runs the content script exclusively on YouTube to filter distracting videos directly inside your browser.

## Contact
If you have questions about this privacy policy, please open an issue on this project's GitHub repository.
