'use strict';

const DB = window.NirappuDB;
const CryptoMod = window.NirappuCrypto;

let profiles = [];
let activeProfileId = null;
let lastPreviewData = null;
let lastActiveDomain = '';
let trackerView = 'list';
let statusTimer = null;

const spStatus = document.getElementById('spStatus');
const spThemeBtn = document.getElementById('spThemeBtn');
const spMoon = document.getElementById('spMoon');
const spSun = document.getElementById('spSun');
const spLockBtn = document.getElementById('spLockBtn');
const vaultOverlay = document.getElementById('vaultOverlay');
const unlockPasswordInput = document.getElementById('unlockPasswordInput');
const unlockBtn = document.getElementById('unlockBtn');
const unlockError = document.getElementById('unlockError');

function showStatus(msg, type = 'info') {
  spStatus.textContent = msg;
  spStatus.className = `status-bar ${type}`;
  clearTimeout(statusTimer);
  statusTimer = setTimeout(() => {
    spStatus.className = 'status-bar hidden';
  }, 3500);
}

function applyTheme(theme) {
  const dark = theme === 'dark';
  document.body.classList.toggle('dark-theme', dark);
  spMoon.classList.toggle('hidden', dark);
  spSun.classList.toggle('hidden', !dark);
}

async function getActiveTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab || null;
}

async function loadState() {
  const data = await chrome.storage.local.get(['profiles', 'activeProfileId', 'theme', 'vaultVerifier', 'syncConfig']);
  applyTheme(data.theme || 'light');
  profiles = Array.isArray(data.profiles) ? data.profiles : [];
  activeProfileId = profiles.some((p) => p.id === data.activeProfileId)
    ? data.activeProfileId
    : (profiles[0] && profiles[0].id) || null;

  if (data.vaultVerifier) {
    spLockBtn.classList.remove('hidden');
    const sessionUnlocked = sessionStorage.getItem('nirappu_unlocked') === '1';
    if (!sessionUnlocked) {
      vaultOverlay.classList.remove('hidden');
    }
  } else {
    spLockBtn.classList.add('hidden');
  }

  if (data.syncConfig) {
    document.getElementById('supaUrlInput').value = data.syncConfig.url || '';
    document.getElementById('supaKeyInput').value = data.syncConfig.key || '';
  }

  await DB.syncProfilesFromChromeStorage();
  renderCompletenessAndProfiles();
  await renderDocs();
  await renderTracker();
  await renderRules();
  await renderAnswers();
}

function getActiveProfile() {
  return profiles.find((p) => p.id === activeProfileId) || profiles[0] || null;
}

// Tabs
document.querySelectorAll('.sp-tab').forEach((btn) => {
  btn.addEventListener('click', () => {
    const target = btn.dataset.tab;
    document.querySelectorAll('.sp-tab').forEach((b) => b.classList.toggle('active', b === btn));
    document.querySelectorAll('.sp-panel').forEach((p) => p.classList.toggle('hidden', p.dataset.panel !== target));
  });
});

// Theme & Vault Lock
spThemeBtn.addEventListener('click', async () => {
  const next = document.body.classList.contains('dark-theme') ? 'light' : 'dark';
  applyTheme(next);
  await chrome.storage.local.set({ theme: next });
});

spLockBtn.addEventListener('click', () => {
  sessionStorage.removeItem('nirappu_unlocked');
  vaultOverlay.classList.remove('hidden');
  unlockPasswordInput.value = '';
});

unlockBtn.addEventListener('click', async () => {
  const { vaultVerifier } = await chrome.storage.local.get(['vaultVerifier']);
  const ok = await CryptoMod.verifyVaultPassword(vaultVerifier, unlockPasswordInput.value);
  if (ok) {
    sessionStorage.setItem('nirappu_unlocked', '1');
    vaultOverlay.classList.add('hidden');
    unlockError.classList.add('hidden');
  } else {
    unlockError.textContent = 'Incorrect master password.';
    unlockError.classList.remove('hidden');
  }
});

// 1. SMART FORM PREVIEW
document.getElementById('analyzeBtn').addEventListener('click', async () => {
  const tab = await getActiveTab();
  if (!tab || !tab.id) return showStatus('No active tab.', 'error');
  const active = getActiveProfile();
  if (!active) return showStatus('Create a profile first.', 'error');

  lastActiveDomain = DB.normalizeDomain(tab.url || '');
  document.getElementById('previewSiteLabel').textContent = lastActiveDomain || 'Current page';

  try {
    const mappings = await DB.getAll('formMappings');
    const learned = {};
    for (const m of mappings) {
      if (m.domain === lastActiveDomain && m.fieldLabel && m.value) {
        learned[m.fieldLabel.toLowerCase()] = m.value;
      }
    }
    const profWithLearned = Object.assign({}, active, { _learnedMappings: learned });

    await chrome.scripting.executeScript({ target: { tabId: tab.id, allFrames: true }, files: ['autofill.js'] });
    const results = await chrome.scripting.executeScript({
      target: { tabId: tab.id, allFrames: true },
      func: (prof) => (typeof window.__quickFillAnalyze === 'function' ? window.__quickFillAnalyze(prof) : null),
      args: [profWithLearned]
    });

    const frames = (results || []).map((r) => r.result).filter(Boolean);
    const mergedFields = frames.flatMap((f) => f.fields || []);
    const matched = mergedFields.filter((f) => f.status === 'matched').length;
    const review = mergedFields.filter((f) => f.status === 'review').length;
    const category = (frames[0] && frames[0].formCategory) || 'General';

    lastPreviewData = { fields: mergedFields, profile: profWithLearned };

    document.getElementById('statMatched').textContent = `${matched}/${mergedFields.length}`;
    document.getElementById('statReview').textContent = String(review);
    document.getElementById('statCategory').textContent = category;
    document.getElementById('previewSummary').classList.remove('hidden');

    const listEl = document.getElementById('previewFieldsList');
    listEl.innerHTML = '';
    for (const f of mergedFields) {
      const div = document.createElement('div');
      div.className = 'preview-item';
      div.innerHTML = `
        <div class="row-between">
          <strong>${escapeHtml(f.label)}</strong>
          <span class="badge badge-${f.status}">${f.status.toUpperCase()} (${f.confidence}%)</span>
        </div>
        <input type="text" class="preview-val-input" data-label="${escapeHtml(f.label)}" data-orig="${escapeHtml(f.value)}" value="${escapeHtml(f.value)}" placeholder="Enter value..." />
      `;
      listEl.appendChild(div);
    }

    document.getElementById('previewActions').classList.toggle('hidden', mergedFields.length === 0);
    if (mergedFields.length === 0) showStatus('No visible form fields detected.', 'info');
  } catch (err) {
    showStatus('Cannot analyze this page.', 'error');
  }
});

document.getElementById('fillApprovedBtn').addEventListener('click', async () => {
  const tab = await getActiveTab();
  if (!tab || !tab.id || !lastPreviewData) return;

  const overrides = {};
  const shouldLearn = document.getElementById('learnCorrectionsChk').checked;
  const inputs = document.querySelectorAll('.preview-val-input');

  for (const inp of inputs) {
    const lbl = (inp.dataset.label || '').trim().toLowerCase();
    const val = inp.value;
    if (lbl && val !== '') {
      overrides[lbl] = val;
      if (shouldLearn && val !== inp.dataset.orig && lastActiveDomain) {
        await DB.putItem('formMappings', {
          mappingId: `map_${lastActiveDomain}_${lbl}`,
          domain: lastActiveDomain,
          fieldLabel: lbl,
          value: val,
          updatedAt: new Date().toISOString()
        });
      }
    }
  }

  try {
    const res = await chrome.scripting.executeScript({
      target: { tabId: tab.id, allFrames: true },
      func: (prof, ov) => (typeof window.__quickFillRun === 'function' ? window.__quickFillRun(prof, ov) : { filledCount: 0 }),
      args: [lastPreviewData.profile, overrides]
    });
    const total = (res || []).reduce((s, f) => s + ((f.result && f.result.filledCount) || 0), 0);
    showStatus(`Filled ${total} field(s) on page!`, 'success');
    await DB.logActivity('PREVIEW_AUTOFILL', `Filled ${total} fields on ${lastActiveDomain}`, { domain: lastActiveDomain });
  } catch (_) {
    showStatus('Fill failed on this page.', 'error');
  }
});

// Log Application (Manual confirmation)
document.getElementById('logAppBtn').addEventListener('click', async () => {
  const org = document.getElementById('appOrgInput').value.trim();
  const role = document.getElementById('appRoleInput').value.trim();
  const status = document.getElementById('appStatusSelect').value;
  if (!org || !role) return showStatus('Enter organization and role.', 'error');

  const tab = await getActiveTab();
  const active = getActiveProfile();
  const now = new Date().toISOString();

  await DB.putItem('applications', {
    applicationId: `app_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    organization: org,
    position: role,
    url: (tab && tab.url) || '',
    appliedDate: now.slice(0, 10),
    resumeId: active && active.resume ? active.resume.name : '',
    status,
    notes: '',
    createdAt: now,
    updatedAt: now
  });

  document.getElementById('appOrgInput').value = '';
  document.getElementById('appRoleInput').value = '';
  await renderTracker();
  showStatus(`Logged ${org} (${status}) to Tracker!`, 'success');
});

// 2. DOCUMENTS MANAGER
function arrayBufferToBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

document.getElementById('uploadDocBtn').addEventListener('click', async () => {
  const fileEl = document.getElementById('docFileInput');
  const file = fileEl.files && fileEl.files[0];
  if (!file) return showStatus('Select a PDF or DOCX file first.', 'error');

  const category = document.getElementById('docCategorySelect').value;
  const buffer = await file.arrayBuffer();
  const dataBase64 = arrayBufferToBase64(buffer);
  const existing = await DB.getAll('documents');
  const sameName = existing.filter((d) => d.name === file.name).length;
  const docId = `doc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const now = new Date().toISOString();

  await DB.putItem('documents', {
    documentId: docId,
    name: file.name,
    category,
    profileId: activeProfileId || '',
    version: sameName + 1,
    mimeType: file.type || 'application/pdf',
    size: file.size,
    createdAt: now
  });
  await DB.putItem('documentBlobs', { documentId: docId, dataBase64 });

  fileEl.value = '';
  await renderDocs();
  showStatus(`Saved ${file.name} (v${sameName + 1})!`, 'success');
});

async function renderDocs() {
  const docs = await DB.getAll('documents');
  document.getElementById('docCountBadge').textContent = String(docs.length);
  const listEl = document.getElementById('docsList');
  listEl.innerHTML = '';
  if (docs.length === 0) {
    listEl.innerHTML = '<p class="hint">No documents stored yet.</p>';
    return;
  }
  for (const d of docs.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))) {
    const card = document.createElement('div');
    card.className = 'item-card';
    card.innerHTML = `
      <div class="row-between">
        <strong>${escapeHtml(d.name)}</strong>
        <span class="pill">v${d.version || 1}</span>
      </div>
      <div class="hint">${escapeHtml(d.category)} · ${Math.round((d.size || 0) / 1024)} KB</div>
      <div class="row-gap-h">
        <button type="button" class="btn btn-primary btn-xs use-doc-btn">Set Active Resume</button>
        <button type="button" class="btn btn-danger btn-xs del-doc-btn">Delete</button>
      </div>
    `;
    card.querySelector('.use-doc-btn').addEventListener('click', async () => {
      const blob = await DB.getByKey('documentBlobs', d.documentId);
      const active = getActiveProfile();
      if (!blob || !active) return;
      active.resume = { name: d.name, size: d.size, type: d.mimeType, dataBase64: blob.dataBase64 };
      await chrome.storage.local.set({ profiles });
      showStatus(`${d.name} set as active resume!`, 'success');
    });
    card.querySelector('.del-doc-btn').addEventListener('click', async () => {
      await DB.deleteItem('documents', d.documentId);
      await DB.deleteItem('documentBlobs', d.documentId);
      await renderDocs();
    });
    listEl.appendChild(card);
  }
}

// 3. TRACKER & ANALYTICS
document.getElementById('viewListBtn').addEventListener('click', () => {
  trackerView = 'list';
  document.getElementById('viewListBtn').classList.add('active');
  document.getElementById('viewKanbanBtn').classList.remove('active');
  renderTracker();
});

document.getElementById('viewKanbanBtn').addEventListener('click', () => {
  trackerView = 'kanban';
  document.getElementById('viewKanbanBtn').classList.add('active');
  document.getElementById('viewListBtn').classList.remove('active');
  renderTracker();
});

document.getElementById('appSearchInput').addEventListener('input', renderTracker);

async function renderTracker() {
  const all = await DB.getAll('applications');
  const total = all.length;
  const applied = all.filter((a) => a.status === 'Applied').length;
  const interviews = all.filter((a) => a.status === 'Interview' || a.status === 'Selected').length;
  const rate = total > 0 ? Math.round((interviews / total) * 100) : 0;

  document.getElementById('anTotal').textContent = String(total);
  document.getElementById('anApplied').textContent = String(applied);
  document.getElementById('anInterviews').textContent = String(interviews);
  document.getElementById('anRate').textContent = `${rate}%`;

  const q = (document.getElementById('appSearchInput').value || '').trim().toLowerCase();
  const filtered = all
    .filter((a) => !q || `${a.organization} ${a.position} ${a.status}`.toLowerCase().includes(q))
    .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));

  const container = document.getElementById('trackerContainer');
  container.innerHTML = '';

  if (trackerView === 'kanban') {
    const board = document.createElement('div');
    board.className = 'kanban-board';
    for (const status of ['Draft', 'Applied', 'Interview', 'Selected', 'Rejected']) {
      const col = document.createElement('div');
      col.className = 'kanban-col';
      const items = filtered.filter((a) => a.status === status);
      col.innerHTML = `<div class="kanban-col-title">${status} (${items.length})</div>`;
      for (const item of items) {
        const card = makeTrackerCard(item);
        col.appendChild(card);
      }
      board.appendChild(col);
    }
    container.appendChild(board);
    return;
  }

  if (filtered.length === 0) {
    container.innerHTML = '<p class="hint">No applications logged yet.</p>';
    return;
  }
  for (const item of filtered) {
    container.appendChild(makeTrackerCard(item));
  }
}

function makeTrackerCard(item) {
  const card = document.createElement('div');
  card.className = 'item-card';
  card.innerHTML = `
    <div class="row-between">
      <strong>${escapeHtml(item.organization)}</strong>
      <span class="hint">${escapeHtml(item.appliedDate || '')}</span>
    </div>
    <div class="hint">${escapeHtml(item.position)}</div>
    <div class="row-gap-h">
      <select class="app-status-sel flex-1">
        ${['Draft', 'Applied', 'Interview', 'Selected', 'Rejected'].map((s) => `<option value="${s}" ${item.status === s ? 'selected' : ''}>${s}</option>`).join('')}
      </select>
      <button type="button" class="btn btn-danger btn-xs del-app-btn">×</button>
    </div>
  `;
  card.querySelector('.app-status-sel').addEventListener('change', async (e) => {
    item.status = e.target.value;
    item.updatedAt = new Date().toISOString();
    await DB.putItem('applications', item);
    await renderTracker();
  });
  card.querySelector('.del-app-btn').addEventListener('click', async () => {
    await DB.deleteItem('applications', item.applicationId);
    await renderTracker();
  });
  return card;
}

// 4. RULES, COMPLETENESS & REUSABLE ANSWERS
function renderCompletenessAndProfiles() {
  const active = getActiveProfile();
  const pct = DB.computeProfileCompleteness(active);
  document.getElementById('completenessBadge').textContent = `${pct}%`;
  document.getElementById('completenessBar').style.width = `${pct}%`;

  const sel = document.getElementById('ruleProfileSelect');
  sel.innerHTML = '';
  for (const p of profiles) {
    const opt = document.createElement('option');
    opt.value = p.id;
    opt.textContent = p.name || 'Profile';
    sel.appendChild(opt);
  }
}

document.getElementById('duplicateProfileBtn').addEventListener('click', async () => {
  const active = getActiveProfile();
  if (!active) return;
  const copy = JSON.parse(JSON.stringify(active));
  copy.id = `prof_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  copy.name = `${active.name} (Copy)`;
  profiles.push(copy);
  activeProfileId = copy.id;
  await chrome.storage.local.set({ profiles, activeProfileId });
  renderCompletenessAndProfiles();
  showStatus(`Duplicated as "${copy.name}"!`, 'success');
});

document.getElementById('useCurrentDomainBtn').addEventListener('click', async () => {
  const tab = await getActiveTab();
  if (tab && tab.url) {
    document.getElementById('ruleDomainInput').value = DB.normalizeDomain(tab.url);
  }
});

document.getElementById('addRuleBtn').addEventListener('click', async () => {
  const domain = DB.normalizeDomain(document.getElementById('ruleDomainInput').value);
  const profileId = document.getElementById('ruleProfileSelect').value;
  if (!domain || !profileId) return showStatus('Enter a domain and select a profile.', 'error');
  await DB.putItem('websiteRules', { ruleId: `rule_${domain}`, domain, profileId, updatedAt: new Date().toISOString() });
  document.getElementById('ruleDomainInput').value = '';
  await renderRules();
  showStatus(`Rule saved for ${domain}`, 'success');
});

async function renderRules() {
  const rules = await DB.getAll('websiteRules');
  const list = document.getElementById('rulesList');
  list.innerHTML = '';
  for (const r of rules) {
    const prof = profiles.find((p) => p.id === r.profileId);
    const row = document.createElement('div');
    row.className = 'item-card';
    row.innerHTML = `
      <div class="row-between">
        <span><strong>${escapeHtml(r.domain)}</strong> → ${escapeHtml(prof ? prof.name : 'Default')}</span>
        <button type="button" class="btn btn-danger btn-xs">×</button>
      </div>
    `;
    row.querySelector('button').addEventListener('click', async () => {
      await DB.deleteItem('websiteRules', r.ruleId);
      await renderRules();
    });
    list.appendChild(row);
  }
}

document.getElementById('saveAnswerBtn').addEventListener('click', async () => {
  const title = document.getElementById('answerTitleInput').value.trim();
  const body = document.getElementById('answerBodyInput').value.trim();
  if (!title || !body) return showStatus('Enter title and answer text.', 'error');
  await DB.putItem('formTemplates', {
    templateId: `ans_${Date.now()}`,
    title,
    body,
    createdAt: new Date().toISOString()
  });
  document.getElementById('answerTitleInput').value = '';
  document.getElementById('answerBodyInput').value = '';
  await renderAnswers();
  showStatus('Reusable answer saved!', 'success');
});

async function renderAnswers() {
  const answers = await DB.getAll('formTemplates');
  const list = document.getElementById('answersList');
  list.innerHTML = '';
  for (const a of answers) {
    const card = document.createElement('div');
    card.className = 'item-card';
    card.innerHTML = `
      <div class="row-between">
        <strong>${escapeHtml(a.title)}</strong>
        <div class="row-gap-h">
          <button type="button" class="btn btn-secondary btn-xs copy-ans-btn">Copy</button>
          <button type="button" class="btn btn-danger btn-xs del-ans-btn">×</button>
        </div>
      </div>
      <div class="hint">${escapeHtml(a.body)}</div>
    `;
    card.querySelector('.copy-ans-btn').addEventListener('click', async () => {
      await navigator.clipboard.writeText(a.body);
      showStatus('Copied answer to clipboard!', 'success');
    });
    card.querySelector('.del-ans-btn').addEventListener('click', async () => {
      await DB.deleteItem('formTemplates', a.templateId);
      await renderAnswers();
    });
    list.appendChild(card);
  }
}

// 5. VAULT, BACKUP & SYNC
document.getElementById('enableVaultBtn').addEventListener('click', async () => {
  const pass = document.getElementById('vaultPassInput').value;
  if (!pass || pass.length < 6) return showStatus('Password must be at least 6 characters.', 'error');
  const verifier = await CryptoMod.createVaultVerifier(pass);
  await chrome.storage.local.set({ vaultVerifier: verifier });
  sessionStorage.setItem('nirappu_unlocked', '1');
  document.getElementById('vaultPassInput').value = '';
  spLockBtn.classList.remove('hidden');
  showStatus('Vault lock enabled (AES-GCM + PBKDF2)!', 'success');
});

document.getElementById('disableVaultBtn').addEventListener('click', async () => {
  await chrome.storage.local.remove(['vaultVerifier']);
  sessionStorage.removeItem('nirappu_unlocked');
  spLockBtn.classList.add('hidden');
  showStatus('Vault lock removed.', 'info');
});

document.getElementById('exportBackupBtn').addEventListener('click', async () => {
  const storageData = await chrome.storage.local.get(['profiles', 'activeProfileId']);
  const payload = {
    schemaVersion: 2,
    exportedAt: new Date().toISOString(),
    profiles: storageData.profiles || [],
    activeProfileId: storageData.activeProfileId || null,
    documents: await DB.getAll('documents'),
    applications: await DB.getAll('applications'),
    formMappings: await DB.getAll('formMappings'),
    websiteRules: await DB.getAll('websiteRules'),
    formTemplates: await DB.getAll('formTemplates')
  };

  const pass = document.getElementById('backupPassInput').value;
  const output = pass
    ? { encrypted: true, envelope: await CryptoMod.encryptJSON(payload, pass) }
    : { encrypted: false, data: payload };

  const blob = new Blob([JSON.stringify(output, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `nirappu-backup-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
  showStatus(pass ? 'Encrypted backup exported!' : 'Backup exported!', 'success');
});

document.getElementById('importBackupBtn').addEventListener('click', () => {
  document.getElementById('importFileInput').click();
});

document.getElementById('importFileInput').addEventListener('change', async (e) => {
  const file = e.target.files && e.target.files[0];
  if (!file) return;
  try {
    const parsed = JSON.parse(await file.text());
    let data = parsed.data;
    if (parsed.encrypted) {
      const pass = document.getElementById('backupPassInput').value;
      if (!pass) return showStatus('Enter backup password to decrypt.', 'error');
      data = await CryptoMod.decryptJSON(parsed.envelope, pass);
    }
    if (!data || !Array.isArray(data.profiles)) throw new Error('Invalid backup schema');
    await chrome.storage.local.set({ profiles: data.profiles, activeProfileId: data.activeProfileId || (data.profiles[0] && data.profiles[0].id) });
    for (const store of ['documents', 'applications', 'formMappings', 'websiteRules', 'formTemplates']) {
      if (Array.isArray(data[store])) {
        for (const item of data[store]) await DB.putItem(store, item);
      }
    }
    await loadState();
    showStatus('Backup restored successfully!', 'success');
  } catch (err) {
    showStatus(err.message || 'Restore failed.', 'error');
  } finally {
    e.target.value = '';
  }
});

document.getElementById('saveSyncCfgBtn').addEventListener('click', async () => {
  const url = document.getElementById('supaUrlInput').value.trim();
  const key = document.getElementById('supaKeyInput').value.trim();
  await chrome.storage.local.set({ syncConfig: { url, key } });
  showStatus('Cloud sync configuration saved (opt-in).', 'success');
});

document.getElementById('clearAllDataBtn').addEventListener('click', async () => {
  if (!confirm('Delete all Nirappu profiles, documents, rules, and application history?')) return;
  await DB.clearAllData();
  await loadState();
  showStatus('All stored data cleared.', 'info');
});

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

loadState();

