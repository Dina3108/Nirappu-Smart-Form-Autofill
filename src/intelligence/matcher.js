(function (root) {
  'use strict';

  const SYNONYM_GROUPS = {
    fullName: ['full name', 'your name', 'applicant name', 'candidate name', 'legal name'],
    firstName: ['first name', 'given name', 'forename', 'fname'],
    lastName: ['last name', 'family name', 'surname', 'lname'],
    email: ['personal email', 'personal mail', 'email address', 'mail id', 'e-mail'],
    officialEmail: ['official email', 'work email', 'company email', 'college email', 'university email', 'office mail'],
    phone: ['phone', 'mobile', 'whatsapp', 'telephone', 'contact number', 'cell'],
    company: ['company', 'organization', 'employer', 'current company', 'org name'],
    jobTitle: ['job title', 'role', 'position', 'designation', 'occupation'],
    website: ['website', 'portfolio', 'personal site', 'homepage', 'blog'],
    linkedin: ['linkedin', 'linkedin profile', 'linkedin url'],
    github: ['github', 'github profile', 'github url'],
    address: ['street address', 'address', 'residential address', 'home address'],
    city: ['city', 'town', 'current location', 'location'],
    state: ['state', 'province', 'region'],
    zip: ['zip', 'postal code', 'postcode', 'pin code', 'pincode'],
    country: ['country', 'nation', 'nationality']
  };

  function normalizeText(str) {
    return (str || '')
      .toLowerCase()
      .replace(/[*_:()[\]]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function levenshtein(a, b) {
    if (a === b) return 0;
    if (!a.length) return b.length;
    if (!b.length) return a.length;
    const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i += 1) {
      let curr = [i];
      for (let j = 1; j <= b.length; j += 1) {
        const cost = a[i - 1] === b[j - 1] ? 0 : 1;
        curr.push(Math.min(curr[j - 1] + 1, prev[j] + 1, prev[j - 1] + cost));
      }
      for (let k = 0; k < curr.length; k += 1) prev[k] = curr[k];
    }
    return prev[b.length];
  }

  function similarityScore(a, b) {
    const na = normalizeText(a);
    const nb = normalizeText(b);
    if (!na || !nb) return 0;
    if (na === nb) return 100;
    if (na.includes(nb) || nb.includes(na)) return 90;

    const maxLen = Math.max(na.length, nb.length);
    const dist = levenshtein(na, nb);
    const charSim = Math.max(0, Math.round((1 - dist / maxLen) * 100));

    const tokA = new Set(na.split(' ').filter((w) => w.length > 2));
    const tokB = new Set(nb.split(' ').filter((w) => w.length > 2));
    if (tokA.size && tokB.size) {
      let overlap = 0;
      for (const t of tokA) {
        if (tokB.has(t)) overlap += 1;
      }
      const jaccard = Math.round((overlap / Math.max(tokA.size, tokB.size)) * 100);
      return Math.max(charSim, jaccard);
    }
    return charSim;
  }

  function fuzzyMatchCustomFields(labelText, customFields) {
    if (!Array.isArray(customFields) || !labelText) return null;
    let best = null;
    let bestScore = 0;
    for (const item of customFields) {
      if (!item || item.kind === 'file' || !item.pattern || !item.value) continue;
      const score = similarityScore(labelText, item.pattern);
      if (score >= 70 && score > bestScore) {
        bestScore = score;
        best = {
          key: `custom:${item.pattern}`,
          value: String(item.value),
          confidence: Math.min(94, score),
          source: 'fuzzy'
        };
      }
    }
    return best;
  }

  function classifyForm(fieldLabels) {
    const text = normalizeText((fieldLabels || []).join(' '));
    if (/\b(resume|cv|ctc|salary|experience|internship|linkedin|github|portfolio|expected|notice)\b/.test(text)) {
      return 'Job / Internship';
    }
    if (/\b(college|university|roll|cgpa|gpa|semester|department|branch|graduation|student)\b/.test(text)) {
      return 'Education / University';
    }
    if (/\b(event|ticket|rsvp|t-shirt|dietary|workshop|attend|session)\b/.test(text)) {
      return 'Event / Registration';
    }
    return 'General';
  }

  function isLegalOrConsentField(text) {
    const t = normalizeText(text);
    return /\b(terms|conditions|privacy\s*policy|consent|declare|declaration|certify|acknowledge|i\s*agree|accept\s*all|gdpr|legal)\b/.test(t);
  }

  root.NirappuIntelligence = {
    SYNONYM_GROUPS,
    normalizeText,
    similarityScore,
    fuzzyMatchCustomFields,
    classifyForm,
    isLegalOrConsentField
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = root.NirappuIntelligence;
  }
})(typeof window !== 'undefined' ? window : globalThis);
