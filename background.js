'use strict';

importScripts('src/storage/db.js');

async function getProfileForTab(tabUrl) {
  const data = await chrome.storage.local.get(['profiles', 'activeProfileId']);
  const profiles = Array.isArray(data.profiles) ? data.profiles : [];
  let chosen = profiles.find((p) => p.id === data.activeProfileId) || profiles[0];

  if (!chosen) return null;

  const domain = self.NirappuDB ? self.NirappuDB.normalizeDomain(tabUrl) : '';
  if (domain && self.NirappuDB) {
    try {
      const rules = await self.NirappuDB.getAll('websiteRules');
      const rule = rules.find((r) => r.domain === domain);
      if (rule && rule.profileId) {
        const ruleProfile = profiles.find((p) => p.id === rule.profileId);
        if (ruleProfile) chosen = ruleProfile;
      }

      const mappings = await self.NirappuDB.getAll('formMappings');
      const learned = {};
      for (const m of mappings) {
        if (m.domain === domain && m.fieldLabel && m.value) {
          learned[m.fieldLabel.toLowerCase()] = m.value;
        }
      }
      chosen = Object.assign({}, chosen, { _learnedMappings: learned });
    } catch (_) {
      // Fallback to activeProfile if IndexedDB is not initialized yet
    }
  }

  return chosen;
}

async function executeInAllFrames(tabId, profile) {
  await chrome.scripting.executeScript({
    target: { tabId, allFrames: true },
    files: ['autofill.js']
  });
  return chrome.scripting.executeScript({
    target: { tabId, allFrames: true },
    func: (prof) => {
      if (typeof window.__quickFillRun === 'function') {
        return window.__quickFillRun(prof);
      }
      return { filledCount: 0, filledKeys: [] };
    },
    args: [profile]
  });
}

async function pollAndAttachPicker(tabId, profile) {
  for (let attempt = 0; attempt < 20; attempt += 1) {
    await new Promise((r) => setTimeout(r, 600));
    try {
      const pickerRes = await executeInAllFrames(tabId, profile);
      if ((pickerRes || []).some((f) => f.result && f.result.pickerAttached)) {
        return true;
      }
    } catch (_) {
      return false;
    }
  }
  return false;
}

async function runAutofillOnTab(tab) {
  const profile = await getProfileForTab(tab.url || '');
  if (!profile) return;

  const results = await executeInAllFrames(tab.id, profile);
  let totalFilled = (results || []).reduce(
    (sum, f) => sum + ((f.result && f.result.filledCount) || 0),
    0
  );

  const triggered = (results || []).some((f) => f.result && f.result.pickerTriggered);
  if (triggered) {
    const attached = await pollAndAttachPicker(tab.id, profile);
    if (attached) totalFilled += 1;
  }

  if (self.NirappuDB && totalFilled > 0) {
    const domain = self.NirappuDB.normalizeDomain(tab.url || '');
    await self.NirappuDB.logActivity('AUTOFILL_EXECUTED', `Filled ${totalFilled} fields on ${domain || 'page'}`, {
      domain,
      filledCount: totalFilled
    });
  }
}

chrome.commands.onCommand.addListener(async (command) => {
  if (command !== 'fill-form') return;
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab || !tab.id) return;
  try {
    await runAutofillOnTab(tab);
  } catch (err) {
    console.error('Nirappu shortcut failed:', err);
  }
});

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg && msg.type === 'HANDLE_PICKER_UPLOAD' && msg.tabId && msg.profile) {
    pollAndAttachPicker(msg.tabId, msg.profile)
      .then((attached) => sendResponse({ attached }))
      .catch(() => sendResponse({ attached: false }));
    return true;
  }
  if (msg && msg.type === 'OPEN_SIDE_PANEL') {
    chrome.tabs.query({ active: true, currentWindow: true }).then(([tab]) => {
      if (tab && chrome.sidePanel && chrome.sidePanel.open) {
        chrome.sidePanel.open({ windowId: tab.windowId }).then(() => sendResponse({ ok: true })).catch((e) => sendResponse({ ok: false, error: String(e) }));
      } else {
        sendResponse({ ok: false });
      }
    });
    return true;
  }
  return false;
});
