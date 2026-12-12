'use strict';

async function runAutofillOnTab(tabId) {
  const data = await chrome.storage.local.get(['profiles', 'activeProfileId']);
  const profiles = Array.isArray(data.profiles) ? data.profiles : [];
  const activeProfile =
    profiles.find((p) => p.id === data.activeProfileId) || profiles[0];

  if (!activeProfile) return;

  await chrome.scripting.executeScript({
    target: { tabId, allFrames: true },
    files: ['autofill.js']
  });

  await chrome.scripting.executeScript({
    target: { tabId, allFrames: true },
    func: (profile) => {
      if (typeof window.__quickFillRun === 'function') {
        return window.__quickFillRun(profile);
      }
      return { filledCount: 0, filledKeys: [] };
    },
    args: [activeProfile]
  });
}

chrome.commands.onCommand.addListener(async (command) => {
  if (command !== 'fill-form') return;
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab || !tab.id) return;
  try {
    await runAutofillOnTab(tab.id);
  } catch (err) {
    console.error('QuickFill shortcut failed:', err);
  }
});

