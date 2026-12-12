'use strict';

const STANDARD_KEYS = [
  'fullName',
  'firstName',
  'lastName',
  'email',
  'officialEmail',
  'phone',
  'company',
  'jobTitle',
  'website',
  'linkedin',
  'github',
  'address',
  'city',
  'state',
  'zip',
  'country'
];

let profiles = [];
let activeProfileId = null;
let currentResume = null;

const isTabMode = new URLSearchParams(window.location.search).get('tab') === '1';

const profileSelect = document.getElementById('profileSelect');
const addProfileBtn = document.getElementById('addProfileBtn');
const deleteProfileBtn = document.getElementById('deleteProfileBtn');
const profileForm = document.getElementById('profileForm');
const profileNameInput = document.getElementById('profileName');
const customFieldsList = document.getElementById('customFieldsList');
const customFieldsSection = document.getElementById('customFieldsSection');
const addCustomFieldBtn = document.getElementById('addCustomFieldBtn');
const topAddCustomFieldBtn = document.getElementById('topAddCustomFieldBtn');
const fillBtn = document.getElementById('fillBtn');
const captureBtn = document.getElementById('captureBtn');
const openTabBtn = document.getElementById('openTabBtn');
const openSidePanelBtn = document.getElementById('openSidePanelBtn');
const headerSub = document.getElementById('headerSub');
const fieldSearch = document.getElementById('fieldSearch');
const themeToggleBtn = document.getElementById('themeToggleBtn');
const moonIcon = document.getElementById('moonIcon');
const sunIcon = document.getElementById('sunIcon');
const customCountBadge = document.getElementById('customCountBadge');
const clearEmptyBtn = document.getElementById('clearEmptyBtn');
const tabButtons = Array.from(document.querySelectorAll('.tab-btn'));
const tabPanels = Array.from(document.querySelectorAll('.tab-panel'));

let currentTab = 'profile';
const statusBar = document.getElementById('statusBar');
const resumeBox = document.getElementById('resumeBox');
const resumeInput = document.getElementById('resumeInput');
const chooseResumeBtn = document.getElementById('chooseResumeBtn');
const resumeStatus = document.getElementById('resumeStatus');
const removeResumeBtn = document.getElementById('removeResumeBtn');
const resumeHint = document.getElementById('resumeHint');

let statusTimer = null;

function showStatus(message, type = 'info') {
  statusBar.textContent = message;
  statusBar.className = `status-bar ${type}`;
  clearTimeout(statusTimer);
  statusTimer = setTimeout(() => {
    statusBar.className = 'status-bar hidden';
  }, 3500);
}

function createEmptyProfile(name = 'Default') {
  return {
    id: `prof_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    name,
    fullName: '',
    firstName: '',
    lastName: '',
    email: '',
    officialEmail: '',
    emailPreference: 'personal',
    phone: '',
    company: '',
    jobTitle: '',
    website: '',
    linkedin: '',
    github: '',
    address: '',
    city: '',
    state: '',
    zip: '',
    country: '',
    resume: null,
    customFields: []
  };
}

function formatBytes(bytes) {
  if (!bytes || bytes < 1024) return `${bytes || 0} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function renderResumeStatus(resume) {
  currentResume = resume || null;
  if (currentResume && currentResume.name) {
    resumeStatus.textContent = `${currentResume.name} (${formatBytes(currentResume.size)})`;
    removeResumeBtn.classList.remove('hidden');
  } else {
    resumeStatus.textContent = 'No PDF selected';
    removeResumeBtn.classList.add('hidden');
  }
}

function arrayBufferToBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function renderProfileOptions() {
  profileSelect.innerHTML = '';
  for (const prof of profiles) {
    const opt = document.createElement('option');
    opt.value = prof.id;
    opt.textContent = prof.name || 'Unnamed Profile';
    if (prof.id === activeProfileId) opt.selected = true;
    profileSelect.appendChild(opt);
  }
  deleteProfileBtn.disabled = profiles.length <= 1;
}

async function readFileAsPayload(file) {
  const buffer = await file.arrayBuffer();
  return {
    name: file.name,
    size: file.size,
    type: file.type || 'application/octet-stream',
    dataBase64: arrayBufferToBase64(buffer)
  };
}

function updateCustomCount() {
  if (!customCountBadge) return;
  customCountBadge.textContent = String(customFieldsList.querySelectorAll('.custom-row').length);
}

function setActiveTab(tabName) {
  currentTab = tabName;
  for (const btn of tabButtons) {
    btn.classList.toggle('active', btn.dataset.tab === tabName);
  }
  if (!fieldSearch || !fieldSearch.value.trim()) {
    for (const panel of tabPanels) {
      panel.classList.toggle('hidden', panel.dataset.panel !== tabName);
    }
  }
}

for (const btn of tabButtons) {
  btn.addEventListener('click', () => {
    if (fieldSearch && fieldSearch.value.trim()) {
      fieldSearch.value = '';
      applyFieldFilter();
    }
    setActiveTab(btn.dataset.tab);
  });
}

function addCustomFieldRow(item = {}, prepend = false) {
  const pattern = typeof item === 'string' ? item : (item.pattern || '');
  const kind = item.kind === 'file' ? 'file' : 'text';
  const value = item.value || '';

  const row = document.createElement('div');
  row.className = 'custom-row';
  row._customFile = item.file || null;

  const patternInput = document.createElement('input');
  patternInput.type = 'text';
  patternInput.className = 'custom-pattern';
  patternInput.placeholder = 'Field label/name';
  patternInput.value = pattern;

  const typeSelect = document.createElement('select');
  typeSelect.className = 'custom-type';
  typeSelect.innerHTML = '<option value="text">Text</option><option value="file">File</option>';
  typeSelect.value = kind;

  const valueInput = document.createElement('input');
  valueInput.type = 'text';
  valueInput.className = 'custom-value';
  valueInput.placeholder = 'Value to fill';
  valueInput.value = value;

  const fileWrap = document.createElement('div');
  fileWrap.className = 'custom-file-wrap';

  const hiddenFile = document.createElement('input');
  hiddenFile.type = 'file';
  hiddenFile.className = 'hidden-file';

  const chooseBtn = document.createElement('button');
  chooseBtn.type = 'button';
  chooseBtn.className = 'btn btn-secondary btn-xs';
  chooseBtn.textContent = 'Choose';

  const fileNameSpan = document.createElement('span');
  fileNameSpan.className = 'custom-file-name';
  fileNameSpan.textContent = row._customFile ? row._customFile.name : 'No file';

  chooseBtn.addEventListener('click', async () => {
    if (!isTabMode) {
      await openInTab();
      return;
    }
    hiddenFile.click();
  });

  hiddenFile.addEventListener('change', async () => {
    const file = hiddenFile.files && hiddenFile.files[0];
    if (!file) return;
    try {
      row._customFile = await readFileAsPayload(file);
      fileNameSpan.textContent = file.name;
      saveCurrentForm();
      await persistState();
      showStatus(`Attached ${file.name} to custom field.`, 'success');
    } catch (err) {
      showStatus('Failed to read file.', 'error');
    } finally {
      hiddenFile.value = '';
    }
  });

  fileWrap.appendChild(hiddenFile);
  fileWrap.appendChild(chooseBtn);
  fileWrap.appendChild(fileNameSpan);

  function syncMode() {
    const isFile = typeSelect.value === 'file';
    valueInput.classList.toggle('hidden', isFile);
    fileWrap.classList.toggle('hidden', !isFile);
  }
  typeSelect.addEventListener('change', syncMode);
  syncMode();

  const removeBtn = document.createElement('button');
  removeBtn.type = 'button';
  removeBtn.className = 'btn btn-danger btn-xs';
  removeBtn.textContent = '×';
  removeBtn.title = 'Remove field';
  removeBtn.addEventListener('click', () => {
    row.remove();
    updateCustomCount();
  });

  const topRow = document.createElement('div');
  topRow.className = 'custom-row-top';
  topRow.appendChild(patternInput);
  topRow.appendChild(typeSelect);
  topRow.appendChild(removeBtn);

  row.appendChild(topRow);
  row.appendChild(valueInput);
  row.appendChild(fileWrap);
  if (prepend) {
    customFieldsList.prepend(row);
    patternInput.focus();
  } else {
    customFieldsList.appendChild(row);
  }
  updateCustomCount();
}

function populateForm(profile) {
  profileNameInput.value = profile.name || '';
  for (const key of STANDARD_KEYS) {
    const el = document.getElementById(key);
    if (el) el.value = profile[key] || '';
  }
  const pref = profile.emailPreference === 'official' ? 'official' : 'personal';
  const prefRadio = document.querySelector(`input[name="emailPreference"][value="${pref}"]`);
  if (prefRadio) prefRadio.checked = true;
  renderResumeStatus(profile.resume || null);
  customFieldsList.innerHTML = '';
  const custom = Array.isArray(profile.customFields) ? profile.customFields : [];
  for (const item of custom) {
    addCustomFieldRow(item);
  }
  updateCustomCount();
}

function readFormIntoProfile(existingId) {
  const profile = createEmptyProfile(profileNameInput.value.trim() || 'Default');
  profile.id = existingId;
  for (const key of STANDARD_KEYS) {
    const el = document.getElementById(key);
    if (el) profile[key] = el.value.trim();
  }
  const checkedPref = document.querySelector('input[name="emailPreference"]:checked');
  profile.emailPreference = checkedPref ? checkedPref.value : 'personal';
  profile.resume = currentResume;
  const rows = customFieldsList.querySelectorAll('.custom-row');
  profile.customFields = Array.from(rows)
    .map((row) => {
      const pattern = row.querySelector('.custom-pattern').value.trim();
      const kind = row.querySelector('.custom-type').value;
      if (kind === 'file') {
        return { pattern, kind: 'file', file: row._customFile || null };
      }
      return {
        pattern,
        kind: 'text',
        value: row.querySelector('.custom-value').value
      };
    })
    .filter((item) => item.pattern && (item.kind !== 'file' || item.file));
  return profile;
}

async function persistState() {
  await chrome.storage.local.set({ profiles, activeProfileId });
  if (window.NirappuDB && typeof indexedDB !== 'undefined') {
    window.NirappuDB.syncProfilesFromChromeStorage().catch(() => {});
  }
}

function saveCurrentForm() {
  const idx = profiles.findIndex((p) => p.id === activeProfileId);
  if (idx === -1) return null;
  const updated = readFormIntoProfile(activeProfileId);
  profiles[idx] = updated;
  renderProfileOptions();
  return updated;
}

function applyTheme(theme) {
  const isDark = theme === 'dark';
  document.body.classList.toggle('dark-theme', isDark);
  if (moonIcon) moonIcon.classList.toggle('hidden', isDark);
  if (sunIcon) sunIcon.classList.toggle('hidden', !isDark);
}

async function init() {
  if (isTabMode) {
    document.body.classList.add('tab-mode');
    if (headerSub) headerSub.classList.add('hidden');
    fillBtn.classList.add('hidden');
    resumeHint.textContent = 'You can also drag & drop a PDF here, then click Save Profile.';
  }

  const data = await chrome.storage.local.get(['profiles', 'activeProfileId', 'theme']);
  applyTheme(data.theme || 'light');
  profiles = Array.isArray(data.profiles) && data.profiles.length > 0
    ? data.profiles
    : [createEmptyProfile('Default')];

  activeProfileId =
    profiles.some((p) => p.id === data.activeProfileId)
      ? data.activeProfileId
      : profiles[0].id;

  await persistState();
  renderProfileOptions();
  const active = profiles.find((p) => p.id === activeProfileId);
  populateForm(active);
}

profileSelect.addEventListener('change', async () => {
  activeProfileId = profileSelect.value;
  await persistState();
  const active = profiles.find((p) => p.id === activeProfileId);
  if (active) populateForm(active);
});

addProfileBtn.addEventListener('click', async () => {
  const next = createEmptyProfile(`Profile ${profiles.length + 1}`);
  profiles.push(next);
  activeProfileId = next.id;
  await persistState();
  renderProfileOptions();
  populateForm(next);
  profileNameInput.focus();
  showStatus('New profile created.', 'info');
});

deleteProfileBtn.addEventListener('click', async () => {
  if (profiles.length <= 1) return;
  profiles = profiles.filter((p) => p.id !== activeProfileId);
  activeProfileId = profiles[0].id;
  await persistState();
  renderProfileOptions();
  populateForm(profiles[0]);
  showStatus('Profile deleted.', 'info');
});

async function openInTab() {
  saveCurrentForm();
  await persistState();
  await chrome.tabs.create({ url: chrome.runtime.getURL('popup.html?tab=1') });
}

async function handlePdfFile(file) {
  if (!file) return;
  if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
    showStatus('Please choose a PDF file.', 'error');
    return;
  }
  try {
    const payload = await readFileAsPayload(file);
    payload.type = file.type || 'application/pdf';
    renderResumeStatus(payload);
    saveCurrentForm();
    await persistState();
    showStatus(`Attached ${file.name} — click Save Profile or Fill Form anytime.`, 'success');
  } catch (err) {
    showStatus('Failed to read PDF file.', 'error');
  }
}

function handleAddCustomField(switchTab = false) {
  if (switchTab) setActiveTab('custom');
  addCustomFieldRow({ pattern: '', kind: 'text', value: '' }, true);
}

addCustomFieldBtn.addEventListener('click', () => handleAddCustomField(false));
topAddCustomFieldBtn.addEventListener('click', () => handleAddCustomField(true));

if (clearEmptyBtn) {
  clearEmptyBtn.addEventListener('click', async () => {
    let removed = 0;
    for (const row of Array.from(customFieldsList.querySelectorAll('.custom-row'))) {
      const kind = row.querySelector('.custom-type').value;
      const val = row.querySelector('.custom-value').value.trim();
      const hasFile = Boolean(row._customFile);
      if ((kind === 'text' && !val) || (kind === 'file' && !hasFile)) {
        row.remove();
        removed += 1;
      }
    }
    updateCustomCount();
    saveCurrentForm();
    await persistState();
    showStatus(
      removed > 0 ? `Cleared ${removed} empty custom field${removed === 1 ? '' : 's'}.` : 'No empty custom fields to clear.',
      'info'
    );
  });
}

document.querySelectorAll('input[name="emailPreference"]').forEach((radio) => {
  radio.addEventListener('change', async () => {
    saveCurrentForm();
    await persistState();
    const label = radio.value === 'official' ? 'Official Mail ID' : 'Personal Mail ID';
    showStatus(`Generic "Mail ID" fields will use ${label}.`, 'info');
  });
});

openTabBtn.addEventListener('click', openInTab);

chooseResumeBtn.addEventListener('click', async () => {
  if (!isTabMode) {
    await openInTab();
    return;
  }
  resumeInput.click();
});

resumeInput.addEventListener('change', async () => {
  const file = resumeInput.files && resumeInput.files[0];
  await handlePdfFile(file);
  resumeInput.value = '';
});

resumeBox.addEventListener('dragover', (e) => {
  e.preventDefault();
  resumeBox.classList.add('dragover');
});

resumeBox.addEventListener('dragleave', () => {
  resumeBox.classList.remove('dragover');
});

resumeBox.addEventListener('drop', async (e) => {
  e.preventDefault();
  resumeBox.classList.remove('dragover');
  const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
  await handlePdfFile(file);
});

removeResumeBtn.addEventListener('click', async () => {
  renderResumeStatus(null);
  saveCurrentForm();
  await persistState();
  showStatus('Resume PDF removed.', 'info');
});

profileForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  saveCurrentForm();
  await persistState();
  showStatus('Profile saved!', 'success');
});

fillBtn.addEventListener('click', async () => {
  const active = saveCurrentForm();
  await persistState();
  if (!active) return;

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab || !tab.id) {
    showStatus('No active tab found.', 'error');
    return;
  }

  try {
    await chrome.scripting.executeScript({
      target: { tabId: tab.id, allFrames: true },
      files: ['autofill.js']
    });

    const results = await chrome.scripting.executeScript({
      target: { tabId: tab.id, allFrames: true },
      func: (profile) => {
        if (typeof window.__quickFillRun === 'function') {
          return window.__quickFillRun(profile);
        }
        return { filledCount: 0, filledKeys: [] };
      },
      args: [active]
    });

    let totalFilled = (results || []).reduce(
      (sum, frame) => sum + ((frame.result && frame.result.filledCount) || 0),
      0
    );
    const totalManualFiles = (results || []).reduce(
      (sum, frame) => sum + ((frame.result && frame.result.manualFileCount) || 0),
      0
    );
    const pickerTriggered = (results || []).some(
      (frame) => frame.result && frame.result.pickerTriggered
    );

    let pickerAttached = false;
    if (pickerTriggered) {
      showStatus('Opening Google Drive Picker & uploading resume...', 'info');
      const pickerReply = await new Promise((resolve) => {
        chrome.runtime.sendMessage(
          { type: 'HANDLE_PICKER_UPLOAD', tabId: tab.id, profile: active },
          (resp) => resolve(resp || { attached: false })
        );
      });
      pickerAttached = Boolean(pickerReply && pickerReply.attached);
      if (pickerAttached) totalFilled += 1;
    }

    if (totalFilled > 0 && totalManualFiles > 0 && !pickerAttached) {
      showStatus(`Filled ${totalFilled} field${totalFilled === 1 ? '' : 's'}! Finish upload in the Drive Picker if needed.`, 'success');
    } else if (totalFilled > 0) {
      showStatus(`Filled ${totalFilled} field${totalFilled === 1 ? '' : 's'}!`, 'success');
    } else if (totalManualFiles > 0) {
      showStatus('Opened Google Drive Picker — drop or select your resume.', 'info');
    } else {
      showStatus('No matching form fields found on this page.', 'info');
    }
  } catch (err) {
    showStatus('Cannot run on this page (restricted browser page).', 'error');
  }
});

captureBtn.addEventListener('click', async () => {
  const active = saveCurrentForm();
  await persistState();
  if (!active) return;

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab || !tab.id) {
    showStatus('No active tab found.', 'error');
    return;
  }

  try {
    await chrome.scripting.executeScript({
      target: { tabId: tab.id, allFrames: true },
      files: ['autofill.js']
    });

    const results = await chrome.scripting.executeScript({
      target: { tabId: tab.id, allFrames: true },
      func: (profile) => {
        if (typeof window.__quickFillScan === 'function') {
          return window.__quickFillScan(profile);
        }
        return [];
      },
      args: [active]
    });

    const captured = (results || []).flatMap((frame) =>
      Array.isArray(frame.result) ? frame.result : []
    );

    if (captured.length === 0) {
      showStatus('No new fields found on this page.', 'info');
      return;
    }

    let learnedCount = 0;
    let discoveredCount = 0;

    for (const item of captured) {
      if (item.target === 'standard' && item.key && !active[item.key]) {
        active[item.key] = item.value;
        learnedCount += 1;
      } else if (item.target === 'custom' && item.pattern) {
        const lower = item.pattern.toLowerCase();
        const existingIdx = active.customFields.findIndex(
          (f) => f.kind !== 'file' && (f.pattern || '').trim().toLowerCase() === lower
        );
        if (existingIdx >= 0) {
          if (item.value && active.customFields[existingIdx].value !== item.value) {
            active.customFields[existingIdx].value = item.value;
            learnedCount += 1;
          }
        } else {
          active.customFields.unshift({
            pattern: item.pattern,
            kind: item.kind || 'text',
            value: item.value || ''
          });
          if (item.value) learnedCount += 1;
          else discoveredCount += 1;
        }
      }
    }

    await persistState();
    populateForm(active);

    if (learnedCount > 0 || discoveredCount > 0) {
      setActiveTab('custom');
      const parts = [];
      if (learnedCount > 0) parts.push(`learned ${learnedCount} filled`);
      if (discoveredCount > 0) parts.push(`added ${discoveredCount} new field${discoveredCount === 1 ? '' : 's'} (enter values & Save)`);
      showStatus(`Success: ${parts.join(' and ')}!`, 'success');
    } else {
      showStatus('All fields on this page are already in your profile.', 'info');
    }
  } catch (err) {
    showStatus('Cannot scan this page (restricted browser page).', 'error');
  }
});

function applyFieldFilter() {
  if (!fieldSearch) return;
  const query = fieldSearch.value.trim().toLowerCase();

  // Filter standard fields inside .grid-2 sections
  const grids = profileForm.querySelectorAll('.grid-2');
  for (const grid of grids) {
    let anyVisible = false;
    const groups = grid.querySelectorAll('.field-group');
    for (const grp of groups) {
      const label = grp.querySelector('label, .mail-toggle-label');
      const input = grp.querySelector('input');
      const text = [
        label ? label.textContent : '',
        input ? input.value : '',
        input ? input.placeholder : ''
      ]
        .join(' ')
        .toLowerCase();
      const match = !query || text.includes(query);
      grp.classList.toggle('hidden', !match);
      if (match) anyVisible = true;
    }
    grid.classList.toggle('hidden', !anyVisible);
    const prev = grid.previousElementSibling;
    if (prev && prev.classList.contains('section-title')) {
      prev.classList.toggle('hidden', !anyVisible);
    }
  }

  // Filter Resume (PDF) box
  if (resumeBox) {
    const resumeText = `resume pdf ${resumeStatus ? resumeStatus.textContent : ''}`.toLowerCase();
    const resumeMatch = !query || resumeText.includes(query);
    resumeBox.classList.toggle('hidden', !resumeMatch);
    const prev = resumeBox.previousElementSibling;
    if (prev && prev.classList.contains('section-title')) {
      prev.classList.toggle('hidden', !resumeMatch);
    }
  }

  // Filter Custom Fields rows
  const customRows = customFieldsList.querySelectorAll('.custom-row');
  let anyCustomVisible = false;
  for (const row of customRows) {
    const pat = row.querySelector('.custom-pattern');
    const val = row.querySelector('.custom-value');
    const fileSpan = row.querySelector('.custom-file-name');
    const text = [
      pat ? pat.value : '',
      val ? val.value : '',
      fileSpan ? fileSpan.textContent : ''
    ]
      .join(' ')
      .toLowerCase();
    const match = !query || text.includes(query);
    row.classList.toggle('hidden', !match);
    if (match) anyCustomVisible = true;
  }

  // Show panels with matches during search; restore active tab when cleared
  if (!query) {
    setActiveTab(currentTab);
    return;
  }
  for (const panel of tabPanels) {
    if (panel.dataset.panel === 'custom') {
      panel.classList.toggle('hidden', !anyCustomVisible);
    } else {
      const hasVisible = Boolean(panel.querySelector('.field-group:not(.hidden), .resume-box:not(.hidden)'));
      panel.classList.toggle('hidden', !hasVisible);
    }
  }
}

if (fieldSearch) {
  fieldSearch.addEventListener('input', applyFieldFilter);
}

if (themeToggleBtn) {
  themeToggleBtn.addEventListener('click', async () => {
    const nextTheme = document.body.classList.contains('dark-theme') ? 'light' : 'dark';
    applyTheme(nextTheme);
    await chrome.storage.local.set({ theme: nextTheme });
  });
}

if (openSidePanelBtn) {
  openSidePanelBtn.addEventListener('click', () => {
    chrome.runtime.sendMessage({ type: 'OPEN_SIDE_PANEL' }, (res) => {
      if (res && res.ok) {
        window.close();
      } else {
        chrome.tabs.create({ url: chrome.runtime.getURL('sidepanel.html') });
      }
    });
  });
}

init();

