(function (root) {
  'use strict';

  const DB_NAME = 'nirappu_db';
  const DB_VERSION = 1;

  const STORES = {
    profiles: { keyPath: 'profileId', indexes: ['updatedAt'] },
    documents: { keyPath: 'documentId', indexes: ['profileId', 'category', 'createdAt'] },
    documentBlobs: { keyPath: 'documentId', indexes: [] },
    applications: { keyPath: 'applicationId', indexes: ['status', 'createdAt', 'updatedAt'] },
    formMappings: { keyPath: 'mappingId', indexes: ['domain', 'updatedAt'] },
    websiteRules: { keyPath: 'ruleId', indexes: ['domain'] },
    formTemplates: { keyPath: 'templateId', indexes: ['domain', 'createdAt'] },
    activityLogs: { keyPath: 'eventId', indexes: ['createdAt'] },
    syncQueue: { keyPath: 'changeId', indexes: ['createdAt'] }
  };

  let dbPromise = null;

  function openDB() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = (event) => {
        const db = event.target.result;
        for (const [name, cfg] of Object.entries(STORES)) {
          let store;
          if (!db.objectStoreNames.contains(name)) {
            store = db.createObjectStore(name, { keyPath: cfg.keyPath });
          } else {
            store = event.target.transaction.objectStore(name);
          }
          for (const idx of cfg.indexes) {
            if (!store.indexNames.contains(idx)) {
              store.createIndex(idx, idx, { unique: false });
            }
          }
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    return dbPromise;
  }

  async function withStore(storeName, mode, fn) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, mode);
      const store = tx.objectStore(storeName);
      const result = fn(store);
      tx.oncomplete = () => resolve(result._value !== undefined ? result._value : result.result);
      tx.onerror = () => reject(tx.error || result.error);
    });
  }

  function wrapReq(req) {
    return new Promise((resolve, reject) => {
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function getAll(storeName) {
    const db = await openDB();
    const tx = db.transaction(storeName, 'readonly');
    return wrapReq(tx.objectStore(storeName).getAll());
  }

  async function getByKey(storeName, key) {
    const db = await openDB();
    const tx = db.transaction(storeName, 'readonly');
    return wrapReq(tx.objectStore(storeName).get(key));
  }

  async function putItem(storeName, item) {
    const db = await openDB();
    const tx = db.transaction(storeName, 'readwrite');
    return wrapReq(tx.objectStore(storeName).put(item));
  }

  async function deleteItem(storeName, key) {
    const db = await openDB();
    const tx = db.transaction(storeName, 'readwrite');
    return wrapReq(tx.objectStore(storeName).delete(key));
  }

  async function clearStore(storeName) {
    const db = await openDB();
    const tx = db.transaction(storeName, 'readwrite');
    return wrapReq(tx.objectStore(storeName).clear());
  }

  async function clearAllData() {
    for (const name of Object.keys(STORES)) {
      await clearStore(name);
    }
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
      await chrome.storage.local.clear();
    }
  }

  async function logActivity(type, summary, meta = {}) {
    try {
      await putItem('activityLogs', {
        eventId: `evt_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        type,
        summary,
        meta,
        createdAt: new Date().toISOString()
      });
    } catch (_) {
      // Non-blocking audit log
    }
  }

  function normalizeDomain(urlOrHost) {
    if (!urlOrHost) return '';
    try {
      const url = urlOrHost.includes('://') ? new URL(urlOrHost) : new URL(`https://${urlOrHost}`);
      return url.hostname.replace(/^www\./, '').toLowerCase();
    } catch (_) {
      return String(urlOrHost).replace(/^www\./, '').toLowerCase();
    }
  }

  function computeProfileCompleteness(p) {
    if (!p) return 0;
    const checks = [
      p.fullName,
      p.email || p.officialEmail,
      p.phone,
      p.company,
      p.jobTitle,
      p.city,
      p.country,
      p.linkedin || p.github || p.website,
      p.resume && p.resume.dataBase64,
      Array.isArray(p.customFields) && p.customFields.some((c) => c.value || c.file)
    ];
    const filled = checks.filter(Boolean).length;
    return Math.round((filled / checks.length) * 100);
  }

  async function syncProfilesFromChromeStorage() {
    if (typeof chrome === 'undefined' || !chrome.storage || !chrome.storage.local) return [];
    const data = await chrome.storage.local.get(['profiles']);
    const list = Array.isArray(data.profiles) ? data.profiles : [];
    const now = new Date().toISOString();
    for (const p of list) {
      const record = Object.assign({}, p, {
        profileId: p.id,
        schemaVersion: 2,
        updatedAt: p.updatedAt || now
      });
      await putItem('profiles', record);
    }
    return list;
  }

  root.NirappuDB = {
    STORES: Object.keys(STORES),
    openDB,
    getAll,
    getByKey,
    putItem,
    deleteItem,
    clearStore,
    clearAllData,
    logActivity,
    normalizeDomain,
    computeProfileCompleteness,
    syncProfilesFromChromeStorage
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = root.NirappuDB;
  }
})(typeof window !== 'undefined' ? window : globalThis);

