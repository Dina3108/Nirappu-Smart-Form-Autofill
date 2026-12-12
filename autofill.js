(function (root) {
  'use strict';

  const SKIP_TYPES = new Set([
    'hidden',
    'submit',
    'button',
    'reset',
    'image',
    'password',
    'checkbox',
    'radio'
  ]);

  const AUTOCOMPLETE_MAP = {
    'name': 'fullName',
    'given-name': 'firstName',
    'additional-name': 'middleName',
    'family-name': 'lastName',
    'email': 'defaultEmail',
    'tel': 'phone',
    'tel-national': 'phone',
    'organization': 'company',
    'organization-title': 'jobTitle',
    'street-address': 'address',
    'address-line1': 'address',
    'address-level2': 'city',
    'address-level1': 'state',
    'postal-code': 'zip',
    'country': 'country',
    'country-name': 'country',
    'url': 'website'
  };

  // Ordered from most specific to least specific
  const FIELD_RULES = [
    {
      key: 'officialEmail',
      patterns: [
        /^(?=.*\b(e-?mail|mail)\b)(?=.*\b(official|work|company|office|corporate|college|university|institution|institutional|business)\b)/i
      ]
    },
    {
      key: 'email',
      patterns: [
        /^(?=.*\b(e-?mail|mail)\b)(?=.*\b(personal|private|home)\b)/i
      ]
    },
    {
      key: 'defaultEmail',
      patterns: [/\be-?mail\b/i, /\bemail\s*address\b/i, /\bmail[\s_-]*id\b/i, /\bemail[\s_-]*id\b/i]
    },
    {
      key: 'phone',
      patterns: [/\bphone\b/i, /\bmobile\b/i, /\btelephone\b/i, /\bcell\b/i, /\btel\b/i, /\bcontact\s*(no|number)\b/i]
    },
    {
      key: 'firstName',
      patterns: [/\bfirst[\s_-]*name\b/i, /\bfname\b/i, /\bgiven[\s_-]*name\b/i, /\bforename\b/i]
    },
    {
      key: 'lastName',
      patterns: [/\blast[\s_-]*name\b/i, /\blname\b/i, /\bsurname\b/i, /\bfamily[\s_-]*name\b/i]
    },
    {
      key: 'linkedin',
      patterns: [/\blinkedin\b/i]
    },
    {
      key: 'github',
      patterns: [/\bgithub\b/i]
    },
    {
      key: 'website',
      patterns: [/\bwebsite\b/i, /\bportfolio\b/i, /\bhomepage\b/i, /\bweb[\s_-]*url\b/i, /\bsite[\s_-]*url\b/i]
    },
    {
      key: 'company',
      patterns: [/\bcompany\b/i, /\borganization\b/i, /\borg[\s_-]*name\b/i, /\bemployer\b/i, /\bbusiness[\s_-]*name\b/i]
    },
    {
      key: 'jobTitle',
      patterns: [/\bjob[\s_-]*title\b/i, /\bposition\b/i, /\bdesignation\b/i, /\boccupation\b/i, /\brole\b/i]
    },
    {
      key: 'zip',
      patterns: [/\bzip\b/i, /\bpostal[\s_-]*code\b/i, /\bpostcode\b/i, /\bpin[\s_-]*code\b/i, /\bpincode\b/i]
    },
    {
      key: 'city',
      patterns: [/\bcity\b/i, /\btown\b/i, /\blocality\b/i]
    },
    {
      key: 'state',
      patterns: [/\bstate\b/i, /\bprovince\b/i, /\bregion\b/i]
    },
    {
      key: 'country',
      patterns: [/\bcountry\b/i, /\bnation\b/i]
    },
    {
      key: 'address',
      patterns: [/\bstreet\b/i, /\baddress\b/i, /\baddr\b/i]
    },
    {
      key: 'fullName',
      patterns: [/\bfull[\s_-]*name\b/i, /\byour[\s_-]*name\b/i, /\bapplicant[\s_-]*name\b/i, /\bcontact[\s_-]*name\b/i, /^name$/i, /\bname\b/i],
      exclude: [
        /\buser[\s_-]*name\b/i,
        /\busername\b/i,
        /\blogin\b/i,
        /\bcompany\b/i,
        /\bcollege\b/i,
        /\buniversity\b/i,
        /\bschool\b/i,
        /\binstitution\b/i,
        /\bproject\b/i,
        /\bteam\b/i,
        /\bfather\b/i,
        /\bmother\b/i,
        /\bguardian\b/i,
        /\bspouse\b/i,
        /\bemergency\b/i,
        /\bfile\b/i,
        /\bcard\b/i,
        /\bdomain\b/i,
        /\bhost\b/i
      ]
    }
  ];

  function normalizeProfile(rawProfile) {
    const p = Object.assign({}, rawProfile || {});
    const full = (p.fullName || '').trim();
    const first = (p.firstName || '').trim();
    const last = (p.lastName || '').trim();

    if (!first && full) {
      const parts = full.split(/\s+/);
      p.firstName = parts[0] || '';
      if (!last && parts.length > 1) {
        p.lastName = parts.slice(1).join(' ');
      }
    }
    if (!full && (first || last)) {
      p.fullName = [first, last].filter(Boolean).join(' ');
    }
    const personal = (p.email || '').trim();
    const official = (p.officialEmail || '').trim();
    p.defaultEmail =
      p.emailPreference === 'official' && official
        ? official
        : personal || official;
    return p;
  }

  function isElementVisible(el) {
    if (!el || el.disabled || el.readOnly) return false;
    const doc = el.ownerDocument;
    const win = doc && doc.defaultView;
    if (win && win.getComputedStyle) {
      const style = win.getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') {
        return false;
      }
    }
    if (typeof el.getClientRects === 'function' && el.getClientRects().length === 0) {
      return false;
    }
    return true;
  }

  function getLabelText(el) {
    const doc = el.ownerDocument;
    const parts = [];

    if (el.id && doc) {
      try {
        const explicitLabel = doc.querySelector(`label[for="${CSS.escape(el.id)}"]`);
        if (explicitLabel) parts.push(explicitLabel.textContent);
      } catch (_) {
        // Ignore invalid selector edge cases
      }
    }

    const parentLabel = el.closest && el.closest('label');
    if (parentLabel) parts.push(parentLabel.textContent);

    const ariaLabel = el.getAttribute('aria-label');
    if (ariaLabel) parts.push(ariaLabel);

    const labelledBy = el.getAttribute('aria-labelledby');
    if (labelledBy && doc) {
      for (const id of labelledBy.split(/\s+/)) {
        const ref = doc.getElementById(id);
        if (ref) parts.push(ref.textContent);
      }
    }

    // Google Forms & common form-group wrappers
    if (el.closest) {
      const listItem = el.closest('[role="listitem"]');
      if (listItem) {
        const heading = listItem.querySelector('[role="heading"], .M7eMe, .HoXoMd');
        if (heading) parts.push(heading.textContent);
      }

      const group = el.closest('.form-group, .field, .input-group, .form-field');
      if (group) {
        const grpLabel = group.querySelector('label, .label, .field-label');
        if (grpLabel) parts.push(grpLabel.textContent);
      }

      const cell = el.closest('td');
      if (cell && cell.previousElementSibling) {
        parts.push(cell.previousElementSibling.textContent);
      }
    }

    if (parts.length === 0 && el.parentElement) {
      const siblingLabel = el.parentElement.querySelector && el.parentElement.querySelector('label');
      if (siblingLabel && siblingLabel !== el) {
        parts.push(siblingLabel.textContent);
      } else if (el.previousElementSibling) {
        const prevText = (el.previousElementSibling.textContent || '').replace(/\s+/g, ' ').trim();
        if (prevText && prevText.length <= 100) {
          parts.push(prevText);
        }
      }
    }

    return parts
      .map((s) => (s || '').replace(/\s+/g, ' ').trim())
      .filter(Boolean)
      .join(' ');
  }

  function getFieldSignals(el) {
    const labelText = getLabelText(el);
    const placeholder = el.getAttribute('placeholder') || '';
    const name = el.getAttribute('name') || '';
    const id = el.getAttribute('id') || '';
    const autocomplete = (el.getAttribute('autocomplete') || '').trim().toLowerCase();
    const type = (el.getAttribute('type') || el.tagName || '').toLowerCase();

    return {
      labelText,
      placeholder,
      name,
      id,
      autocomplete,
      type,
      combined: [labelText, placeholder, name, id].filter(Boolean).join(' ')
    };
  }

  function matchFieldValue(signals, profile) {
    // 1. User-defined custom text fields take highest priority
    if (Array.isArray(profile.customFields)) {
      const haystack = signals.combined.toLowerCase();
      for (const item of profile.customFields) {
        if (item && item.kind === 'file') continue;
        const pattern = ((item && item.pattern) || '').trim().toLowerCase();
        const value = item && item.value;
        if (pattern && value !== undefined && value !== '' && haystack.includes(pattern)) {
          return { key: `custom:${pattern}`, value: String(value) };
        }
      }
    }

    // 2. HTML autocomplete attribute
    if (signals.autocomplete) {
      const tokens = signals.autocomplete.split(/\s+/);
      for (const token of tokens) {
        const mappedKey = AUTOCOMPLETE_MAP[token];
        if (mappedKey && profile[mappedKey]) {
          return { key: mappedKey, value: String(profile[mappedKey]) };
        }
      }
    }

    // 3. Explicit Official / Personal email labels take priority over generic type="email"
    const text = signals.combined;
    if (text) {
      for (const rule of FIELD_RULES.slice(0, 2)) {
        const val = profile[rule.key];
        if (val && rule.patterns.some((re) => re.test(text))) {
          return { key: rule.key, value: String(val) };
        }
      }
    }

    // 4. Explicit HTML input type
    if (signals.type === 'email' && profile.defaultEmail) {
      return { key: 'defaultEmail', value: String(profile.defaultEmail) };
    }
    if (signals.type === 'tel' && profile.phone) {
      return { key: 'phone', value: String(profile.phone) };
    }

    // 5. Pattern matching against label, placeholder, name, id
    if (!text) return null;

    for (const rule of FIELD_RULES) {
      const val = profile[rule.key];
      if (!val) continue;
      if (rule.exclude && rule.exclude.some((re) => re.test(text))) {
        continue;
      }
      if (rule.patterns.some((re) => re.test(text))) {
        return { key: rule.key, value: String(val) };
      }
    }

    if (signals.type === 'url' && profile.website) {
      return { key: 'website', value: String(profile.website) };
    }

    return null;
  }

  function setNativeValue(el, value) {
    const win = el.ownerDocument && el.ownerDocument.defaultView;
    if (!win) {
      el.value = value;
      return;
    }

    const tag = el.tagName;
    let proto = null;
    if (tag === 'INPUT') proto = win.HTMLInputElement && win.HTMLInputElement.prototype;
    else if (tag === 'TEXTAREA') proto = win.HTMLTextAreaElement && win.HTMLTextAreaElement.prototype;
    else if (tag === 'SELECT') proto = win.HTMLSelectElement && win.HTMLSelectElement.prototype;

    const descriptor = proto ? Object.getOwnPropertyDescriptor(proto, 'value') : null;
    if (descriptor && typeof descriptor.set === 'function') {
      descriptor.set.call(el, value);
    } else {
      el.value = value;
    }
  }

  function setSelectValue(selectEl, targetValue) {
    const target = targetValue.trim().toLowerCase();
    const options = Array.from(selectEl.options || []);
    let match = options.find(
      (opt) =>
        opt.value.trim().toLowerCase() === target ||
        opt.textContent.trim().toLowerCase() === target
    );
    if (!match) {
      match = options.find(
        (opt) =>
          opt.textContent.trim().toLowerCase().includes(target) ||
          opt.value.trim().toLowerCase().includes(target)
      );
    }
    if (!match) return false;
    setNativeValue(selectEl, match.value);
    return true;
  }

  function dispatchEvents(el) {
    const win = el.ownerDocument && el.ownerDocument.defaultView;
    const EventCtor = (win && win.Event) || Event;
    el.dispatchEvent(new EventCtor('input', { bubbles: true }));
    el.dispatchEvent(new EventCtor('change', { bubbles: true }));
    el.dispatchEvent(new EventCtor('blur', { bubbles: true }));
  }

  function highlightField(el) {
    if (!el.style) return;
    const prevOutline = el.style.outline;
    const prevTransition = el.style.transition;
    el.style.transition = 'outline 0.2s ease';
    el.style.outline = '2px solid #22c55e';
    setTimeout(() => {
      el.style.outline = prevOutline;
      el.style.transition = prevTransition;
    }, 1200);
  }

  function base64ToUint8Array(base64) {
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  }

  function isResumeFileInput(el, signals) {
    if (el.disabled) return false;
    const accept = (el.getAttribute('accept') || '').toLowerCase();
    if (accept && !accept.includes('pdf') && !accept.includes('*/*') && /\b(image|video|audio)\b/.test(accept)) {
      return false;
    }

    let contextText = signals.combined || '';
    if (!contextText && el.parentElement) {
      contextText = (el.parentElement.textContent || '').replace(/\s+/g, ' ').trim();
    }

    const isResumeExplicit = /\b(resume|cv|curriculum)\b/i.test(contextText);
    const isOtherUpload = /\b(cover[\s_-]*letter|avatar|headshot|profile[\s_-]*pic|photo|signature)\b/i.test(contextText);
    if (isOtherUpload && !isResumeExplicit) {
      return false;
    }

    if (accept.includes('pdf')) return true;
    if (!contextText) return true;
    return /\b(resume|cv|curriculum|bio|document|pdf|upload|attach|file)\b/i.test(contextText);
  }

  function attachFileToInput(el, fileObj) {
    if (!fileObj || !fileObj.dataBase64) return false;
    const win = el.ownerDocument && el.ownerDocument.defaultView;
    const DataTransferCtor = (win && win.DataTransfer) || (typeof DataTransfer !== 'undefined' ? DataTransfer : null);
    const FileCtor = (win && win.File) || (typeof File !== 'undefined' ? File : null);
    if (!DataTransferCtor || !FileCtor) return false;

    const bytes = base64ToUint8Array(fileObj.dataBase64);
    const file = new FileCtor([bytes], fileObj.name || 'file', {
      type: fileObj.type || 'application/octet-stream'
    });
    const dt = new DataTransferCtor();
    dt.items.add(file);
    el.files = dt.files;
    return true;
  }

  function matchCustomFileField(el, profile, signals) {
    if (el.disabled || !Array.isArray(profile.customFields)) return null;
    const parentText = el.parentElement
      ? (el.parentElement.textContent || '').replace(/\s+/g, ' ').trim()
      : '';
    const haystack = [signals.combined, parentText].filter(Boolean).join(' ').toLowerCase();
    for (const item of profile.customFields) {
      if (!item || item.kind !== 'file' || !item.file || !item.file.dataBase64) continue;
      const pattern = (item.pattern || '').trim().toLowerCase();
      if (pattern && haystack.includes(pattern)) {
        return item;
      }
    }
    return null;
  }

  function fillFileInput(el, profile, signals) {
    const customFile = matchCustomFileField(el, profile, signals);
    if (customFile) {
      return attachFileToInput(el, customFile.file) ? `custom:${customFile.pattern}` : null;
    }

    const resume = profile.resume;
    if (!resume || !resume.dataBase64) return null;
    if (!isResumeFileInput(el, signals)) return null;

    return attachFileToInput(el, resume) ? 'resume' : null;
  }

  function cleanText(str) {
    return (str || '').replace(/\s+/g, ' ').trim();
  }

  function getGroupQuestionText(el, doc) {
    const parts = [];
    if (!el) return '';

    const ariaLabel = el.getAttribute && el.getAttribute('aria-label');
    if (ariaLabel) parts.push(ariaLabel);

    const labelledBy = el.getAttribute && el.getAttribute('aria-labelledby');
    if (labelledBy && doc) {
      for (const id of labelledBy.split(/\s+/)) {
        const ref = doc.getElementById(id);
        if (ref) parts.push(ref.textContent);
      }
    }

    if (el.closest) {
      const listItem = el.closest('[role="listitem"]');
      if (listItem) {
        const heading = listItem.querySelector('[role="heading"], .M7eMe, .HoXoMd');
        if (heading) parts.push(heading.textContent);
      }

      const fieldset = el.closest('fieldset');
      if (fieldset) {
        const legend = fieldset.querySelector('legend');
        if (legend) parts.push(legend.textContent);
      }

      const group = el.closest('.form-group, .field, .input-group, .form-field');
      if (group) {
        const grpLabel = group.querySelector('label, .label, .field-label, p, h3, h4');
        if (grpLabel) parts.push(grpLabel.textContent);
      }
    }

    return parts.map(cleanText).filter(Boolean).join(' ');
  }

  function findBestOptionMatch(options, getCandidateTexts, targetValue) {
    const target = cleanText(targetValue).toLowerCase();
    if (!target) return null;

    // 1. Exact match
    for (const opt of options) {
      const candidates = getCandidateTexts(opt).map((t) => cleanText(t).toLowerCase()).filter(Boolean);
      if (candidates.some((c) => c === target)) return opt;
    }

    // 2. Partial match
    for (const opt of options) {
      const candidates = getCandidateTexts(opt).map((t) => cleanText(t).toLowerCase()).filter(Boolean);
      if (candidates.some((c) => c.includes(target) || (c.length >= 2 && target.includes(c)))) return opt;
    }

    return null;
  }

  function getNativeOptionTexts(el) {
    const texts = [getLabelText(el), el.value || ''];
    if (el.parentElement && el.parentElement.tagName !== 'FORM') {
      texts.push(el.parentElement.textContent || '');
    }
    return texts;
  }

  function fillNativeRadioGroups(doc, profile) {
    const radios = Array.from(doc.querySelectorAll('input[type="radio"]')).filter((r) => !r.disabled);
    const groups = new Map();

    for (const r of radios) {
      const key = r.name || `__anon_${groups.size}`;
      const groupKey = r.name ? `name:${r.name}` : r.closest && r.closest('fieldset, .form-group, .field') ? r.closest('fieldset, .form-group, .field') : key;
      if (!groups.has(groupKey)) groups.set(groupKey, []);
      groups.get(groupKey).push(r);
    }

    let count = 0;
    const keys = [];

    for (const group of groups.values()) {
      const sample = group[0];
      const question = getGroupQuestionText(sample, doc);
      const name = sample.name || '';
      const matched = matchFieldValue(
        { labelText: question, placeholder: '', name, id: '', autocomplete: '', type: 'radio', combined: `${question} ${name}`.trim() },
        profile
      );
      if (!matched) continue;

      const best = findBestOptionMatch(group, getNativeOptionTexts, matched.value);
      if (!best) continue;

      if (!best.checked) {
        best.checked = true;
        if (typeof best.click === 'function') best.click();
        dispatchEvents(best);
      }
      highlightField(best.closest && best.closest('label') ? best.closest('label') : (best.parentElement || best));
      count += 1;
      keys.push(matched.key);
    }

    return { count, keys };
  }

  function fillNativeCheckboxGroups(doc, profile) {
    const checkboxes = Array.from(doc.querySelectorAll('input[type="checkbox"]')).filter((c) => !c.disabled);
    const groups = new Map();

    for (const cb of checkboxes) {
      const container = (cb.closest && cb.closest('fieldset, .form-group, .field, [role="group"]')) || cb.name || cb;
      if (!groups.has(container)) groups.set(container, []);
      groups.get(container).push(cb);
    }

    let count = 0;
    const keys = [];

    for (const group of groups.values()) {
      const sample = group[0];
      const question = getGroupQuestionText(sample, doc) || getLabelText(sample);
      const name = sample.name || '';
      const matched = matchFieldValue(
        { labelText: question, placeholder: '', name, id: '', autocomplete: '', type: 'checkbox', combined: `${question} ${name}`.trim() },
        profile
      );
      if (!matched) continue;

      const targets = String(matched.value)
        .split(',')
        .map((v) => cleanText(v))
        .filter(Boolean);

      if (group.length === 1 && /^(yes|true|1|checked|agree)$/i.test(cleanText(matched.value))) {
        const cb = group[0];
        if (!cb.checked) {
          cb.checked = true;
          if (typeof cb.click === 'function') cb.click();
          dispatchEvents(cb);
        }
        highlightField(cb.closest && cb.closest('label') ? cb.closest('label') : (cb.parentElement || cb));
        count += 1;
        keys.push(matched.key);
        continue;
      }

      let groupMatched = false;
      for (const target of targets) {
        const best = findBestOptionMatch(group, getNativeOptionTexts, target);
        if (best && !best.checked) {
          best.checked = true;
          if (typeof best.click === 'function') best.click();
          dispatchEvents(best);
          highlightField(best.closest && best.closest('label') ? best.closest('label') : (best.parentElement || best));
          groupMatched = true;
        }
      }
      if (groupMatched) {
        count += 1;
        keys.push(matched.key);
      }
    }

    return { count, keys };
  }

  function getAriaOptionTexts(el) {
    return [
      el.getAttribute('aria-label') || '',
      el.getAttribute('data-value') || '',
      el.textContent || ''
    ];
  }

  function fillAriaOptionGroups(doc, profile) {
    let count = 0;
    const keys = [];

    // ARIA radio groups (e.g. Google Forms multiple choice)
    const radioGroups = Array.from(doc.querySelectorAll('[role="radiogroup"]'));
    for (const group of radioGroups) {
      const question = getGroupQuestionText(group, doc);
      if (!question) continue;

      const matched = matchFieldValue(
        { labelText: question, placeholder: '', name: '', id: '', autocomplete: '', type: 'radio', combined: question },
        profile
      );
      if (!matched) continue;

      const radios = Array.from(group.querySelectorAll('[role="radio"]'));
      const best = findBestOptionMatch(radios, getAriaOptionTexts, matched.value);
      if (!best) continue;

      if (best.getAttribute('aria-checked') !== 'true' && typeof best.click === 'function') {
        best.click();
      }
      highlightField(best);
      count += 1;
      keys.push(matched.key);
    }

    // ARIA checkbox groups (e.g. Google Forms checkboxes)
    const listItems = Array.from(doc.querySelectorAll('[role="listitem"], [role="group"]'));
    for (const container of listItems) {
      const checkboxes = Array.from(container.querySelectorAll('[role="checkbox"]'));
      if (checkboxes.length === 0) continue;

      const question = getGroupQuestionText(container, doc);
      if (!question) continue;

      const matched = matchFieldValue(
        { labelText: question, placeholder: '', name: '', id: '', autocomplete: '', type: 'checkbox', combined: question },
        profile
      );
      if (!matched) continue;

      const targets = String(matched.value).split(',').map(cleanText).filter(Boolean);
      let anyClicked = false;
      for (const target of targets) {
        const best = findBestOptionMatch(checkboxes, getAriaOptionTexts, target);
        if (best) {
          if (best.getAttribute('aria-checked') !== 'true' && typeof best.click === 'function') {
            best.click();
          }
          highlightField(best);
          anyClicked = true;
        }
      }
      if (anyClicked) {
        count += 1;
        keys.push(matched.key);
      }
    }

    return { count, keys };
  }

  function fillDocument(doc, rawProfile) {
    const profile = normalizeProfile(rawProfile);
    const elements = Array.from(doc.querySelectorAll('input, textarea, select'));
    let filledCount = 0;
    const filledKeys = [];

    for (const el of elements) {
      const type = (el.getAttribute('type') || '').toLowerCase();
      if (el.tagName === 'INPUT' && SKIP_TYPES.has(type)) continue;

      const signals = getFieldSignals(el);

      // File inputs on modern sites are commonly visually hidden behind a styled button/dropzone
      if (el.tagName === 'INPUT' && type === 'file') {
        const fileKey = fillFileInput(el, profile, signals);
        if (fileKey) {
          dispatchEvents(el);
          highlightField(el.parentElement || el);
          filledCount += 1;
          filledKeys.push(fileKey);
        }
        continue;
      }

      if (!isElementVisible(el)) continue;

      const matched = matchFieldValue(signals, profile);
      if (!matched) continue;

      if (el.tagName === 'SELECT') {
        const ok = setSelectValue(el, matched.value);
        if (!ok) continue;
      } else {
        setNativeValue(el, matched.value);
      }

      dispatchEvents(el);
      highlightField(el);
      filledCount += 1;
      filledKeys.push(matched.key);
    }

    const radioRes = fillNativeRadioGroups(doc, profile);
    const checkboxRes = fillNativeCheckboxGroups(doc, profile);
    const ariaRes = fillAriaOptionGroups(doc, profile);

    filledCount += radioRes.count + checkboxRes.count + ariaRes.count;
    filledKeys.push(...radioRes.keys, ...checkboxRes.keys, ...ariaRes.keys);

    return { filledCount, filledKeys };
  }

  function cleanFieldPattern(raw) {
    let text = cleanText(raw)
      .replace(/\s+\*\s+/g, ' ')
      .replace(/\s*[*:]+\s*$/, '')
      .replace(/\s*\(required\)\s*$/i, '')
      .trim();

    // Collapse duplicated label text (e.g. Google Forms "Section * Section" -> "Section")
    const words = text.split(/\s+/);
    if (words.length >= 2 && words.length % 2 === 0) {
      const half = words.length / 2;
      const firstHalf = words.slice(0, half).join(' ');
      const secondHalf = words.slice(half).join(' ');
      if (firstHalf.toLowerCase() === secondHalf.toLowerCase()) {
        text = firstHalf;
      }
    }
    return text;
  }

  function matchStandardRuleKey(signals) {
    if (signals.autocomplete) {
      for (const token of signals.autocomplete.split(/\s+/)) {
        const key = AUTOCOMPLETE_MAP[token];
        if (key) return key === 'defaultEmail' ? 'email' : key;
      }
    }
    const text = signals.combined;
    if (text) {
      for (const rule of FIELD_RULES) {
        if (rule.exclude && rule.exclude.some((re) => re.test(text))) continue;
        if (rule.patterns.some((re) => re.test(text))) {
          return rule.key === 'defaultEmail' ? 'email' : rule.key;
        }
      }
    }
    if (signals.type === 'email') return 'email';
    if (signals.type === 'tel') return 'phone';
    if (signals.type === 'url') return 'website';
    return null;
  }

  function scanDocument(doc, rawProfile) {
    const profile = normalizeProfile(rawProfile);
    const captured = [];
    const seenPatterns = new Set();

    function recordField(rawLabel, signals, value, kind = 'text') {
      const val = cleanText(value);
      const pattern = cleanFieldPattern(rawLabel);
      if (!pattern) return;

      const existing = matchFieldValue(signals, profile);

      if (!val) {
        // Discover unfilled new fields that aren't already handled by QuickFill
        if (existing) return;
        const stdKey = matchStandardRuleKey(signals);
        if (stdKey && profile[stdKey]) return;

        const lowerPat = pattern.toLowerCase();
        if (seenPatterns.has(lowerPat)) return;
        seenPatterns.add(lowerPat);
        captured.push({ target: 'custom', kind, pattern, value: '', discovered: true });
        return;
      }

      const stdKey = matchStandardRuleKey(signals);
      if (stdKey && !profile[stdKey]) {
        captured.push({ target: 'standard', key: stdKey, value: val });
        return;
      }

      // If it already matches the exact value of an existing standard/custom field, skip duplicate
      if (existing && cleanText(existing.value).toLowerCase() === val.toLowerCase()) {
        return;
      }

      const lowerPat = pattern.toLowerCase();
      if (seenPatterns.has(lowerPat)) return;
      seenPatterns.add(lowerPat);
      captured.push({ target: 'custom', kind, pattern, value: val });
    }

    // 1. Standard inputs, textareas, selects
    const elements = Array.from(doc.querySelectorAll('input, textarea, select'));
    for (const el of elements) {
      const type = (el.getAttribute('type') || '').toLowerCase();
      if (el.tagName === 'INPUT' && (SKIP_TYPES.has(type) || type === 'file' || type === 'radio' || type === 'checkbox')) {
        continue;
      }
      if (!isElementVisible(el)) continue;

      let value = '';
      if (el.tagName === 'SELECT') {
        const selected = el.options && el.selectedIndex >= 0 ? el.options[el.selectedIndex] : null;
        value = selected ? (selected.textContent || selected.value || '') : '';
      } else {
        value = el.value || '';
      }

      const signals = getFieldSignals(el);
      const rawLabel = signals.labelText || signals.placeholder || signals.name || signals.id;
      recordField(rawLabel, signals, value);
    }

    // 2. Checked native radio groups
    const checkedRadios = Array.from(doc.querySelectorAll('input[type="radio"]:checked'));
    for (const r of checkedRadios) {
      const question = getGroupQuestionText(r, doc) || r.name;
      const val = getLabelText(r) || r.value;
      if (question && val) {
        recordField(question, { labelText: question, placeholder: '', name: r.name || '', id: '', autocomplete: '', type: 'radio', combined: `${question} ${r.name || ''}`.trim() }, val);
      }
    }

    // 3. Checked native checkbox groups
    const checkedBoxes = Array.from(doc.querySelectorAll('input[type="checkbox"]:checked'));
    const cbGroups = new Map();
    for (const cb of checkedBoxes) {
      const container = (cb.closest && cb.closest('fieldset, .form-group, .field, [role="group"]')) || cb.name || cb;
      if (!cbGroups.has(container)) cbGroups.set(container, []);
      cbGroups.get(container).push(cb);
    }
    for (const group of cbGroups.values()) {
      const sample = group[0];
      const question = getGroupQuestionText(sample, doc) || getLabelText(sample);
      const vals = group.map((cb) => cleanText(getLabelText(cb) || cb.value)).filter(Boolean);
      if (question && vals.length > 0) {
        recordField(question, { labelText: question, placeholder: '', name: sample.name || '', id: '', autocomplete: '', type: 'checkbox', combined: `${question} ${sample.name || ''}`.trim() }, vals.join(', '));
      }
    }

    // 4. ARIA / Google Forms radio & checkbox groups
    for (const rg of Array.from(doc.querySelectorAll('[role="radiogroup"]'))) {
      const question = getGroupQuestionText(rg, doc);
      const selected = rg.querySelector('[role="radio"][aria-checked="true"]');
      if (question && selected) {
        const val = selected.getAttribute('aria-label') || selected.getAttribute('data-value') || selected.textContent;
        recordField(question, { labelText: question, placeholder: '', name: '', id: '', autocomplete: '', type: 'radio', combined: question }, val);
      }
    }

    for (const container of Array.from(doc.querySelectorAll('[role="listitem"], [role="group"]'))) {
      const selectedBoxes = Array.from(container.querySelectorAll('[role="checkbox"][aria-checked="true"]'));
      if (selectedBoxes.length === 0) continue;
      const question = getGroupQuestionText(container, doc);
      const vals = selectedBoxes.map((b) => cleanText(b.getAttribute('aria-label') || b.getAttribute('data-value') || b.textContent)).filter(Boolean);
      if (question && vals.length > 0) {
        recordField(question, { labelText: question, placeholder: '', name: '', id: '', autocomplete: '', type: 'checkbox', combined: question }, vals.join(', '));
      }
    }

    return captured;
  }

  root.__quickFillRun = function (profile) {
    return fillDocument(document, profile);
  };

  root.__quickFillScan = function (profile) {
    return scanDocument(document, profile);
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
      normalizeProfile,
      getFieldSignals,
      matchFieldValue,
      fillDocument,
      scanDocument
    };
  }
})(typeof window !== 'undefined' ? window : globalThis);

