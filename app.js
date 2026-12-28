'use strict';

(() => {
  const SCHEMA_VERSION = 1;
  const KEY_DATA = 'cycle-private:data';
  const KEY_LANG = 'cycle-private:lang';
  const KEY_PIN = 'cycle-private:pin';
  const KEY_META = 'cycle-private:meta';
  const PUBLIC_URL = 'https://peterkuo.github.io/cycle-private/';
  const FLOW_ORDER = ['spotting', 'light', 'medium', 'heavy'];
  const SYMPTOMS = [
    ['cramps', 'symCramps'],
    ['headache', 'symHeadache'],
    ['bloating', 'symBloating'],
    ['fatigue', 'symFatigue'],
    ['tender', 'symTender'],
    ['mood', 'symMood'],
    ['acne', 'symAcne'],
    ['backache', 'symBackache']
  ];
  const MOODS = [
    ['calm', 'moodCalm'],
    ['happy', 'moodHappy'],
    ['low', 'moodLow'],
    ['irritable', 'moodIrritable']
  ];
  const DAY_MS = 86400000;

  let currentLang = 'en';
  let state = null;
  let pinMeta = null;
  let meta = { lastBackupAt: null, iosTipDismissed: false };
  let viewYear = 2026;
  let viewMonth = 0; // 0-indexed
  let selectedDate = '';
  let undoPayload = null;
  let toastTimer = null;
  let pinBuffer = '';
  let hiddenAt = null;
  let pendingEncryptedBackup = null;
  let pendingRestoreData = null;

  const $ = id => document.getElementById(id);

  // Storage helpers (strictly getItem/setItem/removeItem wrapped in try/catch)
  function safeGet(key) {
    try { return localStorage.getItem(key); } catch { return null; }
  }
  function safeSet(key, val) {
    try { localStorage.setItem(key, val); return true; } catch { return false; }
  }
  function safeRemove(key) {
    try { localStorage.removeItem(key); } catch { /* ignore */ }
  }

  // Date helpers using local calendar date YYYY-MM-DD (no timezone drift)
  function toDateKey(d) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return y + '-' + m + '-' + day;
  }
  function todayKey() {
    return toDateKey(new Date());
  }
  function parseKey(key) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(key || ''));
    if (!m) return null;
    const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12, 0, 0, 0);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  function addDays(key, delta) {
    const d = parseKey(key);
    if (!d) return key;
    d.setDate(d.getDate() + delta);
    return toDateKey(d);
  }
  function diffDays(aKey, bKey) {
    const a = parseKey(aKey), b = parseKey(bKey);
    if (!a || !b) return 0;
    return Math.round((a.getTime() - b.getTime()) / DAY_MS);
  }
  function isValidDateKey(key) {
    const d = parseKey(key);
    return !!d && toDateKey(d) === key;
  }

  function t(key, vars) {
    const dict = messages[currentLang] || messages.en;
    let str = dict[key] ?? messages.en[key] ?? key;
    if (vars) {
      for (const [k, v] of Object.entries(vars)) {
        str = str.replaceAll('{' + k + '}', String(v));
      }
    }
    return str;
  }

  function formatShortDate(key) {
    const d = parseKey(key);
    if (!d) return key;
    try {
      return new Intl.DateTimeFormat(currentLang, { month: 'short', day: 'numeric' }).format(d);
    } catch {
      return key.slice(5);
    }
  }

  function formatFullDate(key) {
    const d = parseKey(key);
    if (!d) return key;
    try {
      return new Intl.DateTimeFormat(currentLang, { year: 'numeric', month: 'long', day: 'numeric', weekday: 'short' }).format(d);
    } catch {
      return key;
    }
  }

  function formatMonthTitle(y, m) {
    const d = new Date(y, m, 15);
    try {
      return new Intl.DateTimeFormat(currentLang, { year: 'numeric', month: 'long' }).format(d);
    } catch {
      return y + '-' + String(m + 1).padStart(2, '0');
    }
  }

  function buildSampleState() {
    const today = todayKey();
    const entries = {};
    const c1 = addDays(today, -64);
    const c2 = addDays(today, -36);
    const c3 = addDays(today, -8);

    const applyCycle = (start, flows, extras) => {
      flows.forEach((flow, idx) => {
        const k = addDays(start, idx);
        entries[k] = { period: true, flow, symptoms: [], mood: '', note: '' };
      });
      if (extras) {
        for (const [offset, patch] of Object.entries(extras)) {
          const k = addDays(start, Number(offset));
          entries[k] = Object.assign(
            { period: false, flow: 'medium', symptoms: [], mood: '', note: '' },
            entries[k],
            patch
          );
        }
      }
    };

    applyCycle(c1, ['light', 'heavy', 'medium', 'medium', 'light'], {
      0: { symptoms: ['cramps', 'fatigue'], mood: 'low' },
      1: { symptoms: ['cramps', 'backache'], mood: 'irritable' },
      13: { symptoms: ['bloating'], mood: 'happy' }
    });
    applyCycle(c2, ['light', 'heavy', 'heavy', 'medium', 'light'], {
      0: { symptoms: ['bloating', 'tender'], mood: 'low' },
      2: { symptoms: ['fatigue'], mood: 'calm' },
      14: { mood: 'happy' }
    });
    applyCycle(c3, ['spotting', 'medium', 'heavy', 'medium', 'light'], {
      1: { symptoms: ['cramps', 'headache'], mood: 'low' },
      3: { symptoms: ['fatigue'], mood: 'calm' }
    });

    return {
      schemaVersion: SCHEMA_VERSION,
      isSample: true,
      settings: {
        weekStart: 0,
        cycleOverride: null,
        periodOverride: null,
        icsDiscreet: true,
        icsLeadDays: 2
      },
      entries
    };
  }

  function defaultBlankState() {
    return {
      schemaVersion: SCHEMA_VERSION,
      isSample: false,
      settings: {
        weekStart: 0,
        cycleOverride: null,
        periodOverride: null,
        icsDiscreet: true,
        icsLeadDays: 2
      },
      entries: {}
    };
  }

  function sanitizeEntry(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const period = Boolean(raw.period);
    const flow = FLOW_ORDER.includes(raw.flow) ? raw.flow : 'medium';
    const allowedSym = new Set(SYMPTOMS.map(s => s[0]));
    const symptoms = Array.isArray(raw.symptoms)
      ? [...new Set(raw.symptoms.filter(s => allowedSym.has(s)))]
      : [];
    const allowedMood = new Set(MOODS.map(m => m[0]));
    const mood = allowedMood.has(raw.mood) ? raw.mood : '';
    const note = typeof raw.note === 'string' ? raw.note.slice(0, 500) : '';
    if (!period && symptoms.length === 0 && !mood && !note.trim()) return null;
    return { period, flow, symptoms, mood, note };
  }

  function sanitizeState(raw) {
    if (!raw || typeof raw !== 'object' || typeof raw.entries !== 'object' || !raw.entries) return null;
    const s = raw.settings && typeof raw.settings === 'object' ? raw.settings : {};
    const weekStart = Number(s.weekStart) === 1 ? 1 : 0;
    const co = Number(s.cycleOverride);
    const po = Number(s.periodOverride);
    const entries = {};
    for (const [k, v] of Object.entries(raw.entries)) {
      if (!isValidDateKey(k)) continue;
      const clean = sanitizeEntry(v);
      if (clean) entries[k] = clean;
    }
    return {
      schemaVersion: SCHEMA_VERSION,
      isSample: Boolean(raw.isSample),
      settings: {
        weekStart,
        cycleOverride: Number.isInteger(co) && co >= 21 && co <= 45 ? co : null,
        periodOverride: Number.isInteger(po) && po >= 2 && po <= 10 ? po : null,
        icsDiscreet: s.icsDiscreet !== false,
        icsLeadDays: [0, 1, 2, 3].includes(Number(s.icsLeadDays)) ? Number(s.icsLeadDays) : 2
      },
      entries
    };
  }

  function loadAll() {
    const rawData = safeGet(KEY_DATA);
    baseline = rawData;
    generation = safeGet(resetKey);
    if (rawData) {
      try {
        const parsed = JSON.parse(rawData);
        state = sanitizeState(parsed) || buildSampleState();
      } catch {
        state = buildSampleState();
      }
    } else {
      state = buildSampleState();
    }

    initialEntries = {...state.entries};
    const rawMeta = safeGet(KEY_META);
    if (rawMeta) {
      try {
        const m = JSON.parse(rawMeta);
        if (m && typeof m === 'object') {
          meta.lastBackupAt = typeof m.lastBackupAt === 'string' ? m.lastBackupAt : null;
          meta.iosTipDismissed = Boolean(m.iosTipDismissed);
        }
      } catch { /* ignore */ }
    }

    const rawPin = safeGet(KEY_PIN);
    if (rawPin) {
      try {
        const p = JSON.parse(rawPin);
        if (p && typeof p.salt === 'string' && typeof p.hash === 'string') pinMeta = p;
      } catch { pinMeta = null; }
    }
  }

  let baseline = null;
  let initialEntries;
  let rebased = false;
  let generation = null;
  let writes = 0;
  let lastChange = 0;
  let unsaved = false;
  const resetKey = KEY_DATA + ':reset';

  // Keep a short-lived revision marker while other tabs receive the storage
  // event. An out-of-date tab must never overwrite a more recent revision.
  function serialized(key, action) {
    if (!navigator.locks?.request) return Promise.resolve().then(action);
    const marker = key + ':saved:' + (generation || 'initial') + ':';
    const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
    return navigator.locks.request(key, async () => {
      const { held } = await navigator.locks.query();
      const latest = Math.max(0, ...held.filter(l => l.name.startsWith(marker))
        .map(l => Number(l.name.slice(marker.length))));
      if (latest) {
        for (let i = 0; i < 10; i++) {
          let current;
          try { current = JSON.parse(safeGet(key)); }
          catch { return null; }
          if (current?.revision >= latest) break;
          if (i === 9) return null;
          await delay(10);
        }
      }
      const result = action();
      if (result && result.revision) {
        await new Promise(resolve => {
          navigator.locks.request(marker + result.revision, {mode:'shared'}, () => {
            resolve();
            return delay(1000);
          }).catch(resolve);
        });
      }
      return result;
    });
  }



  // Date edits may rebase only on a different day. A whole-log replacement
  // or undo always requires the snapshot the user actually saw.
  function saveState(day = null) {
    const draft = { ...state, settings:{...state.settings}, entries:{...state.entries} };
    const original = baseline;
    const epoch = generation;
    const sequence = ++lastChange;
    writes++;
    return serialized(KEY_DATA, () => {
      if (unsaved || epoch !== safeGet(resetKey)) return null;
      const raw = safeGet(KEY_DATA);
      let stored;
      try { stored = JSON.parse(raw); } catch { return null; }
      let data = draft;
      if (raw !== baseline || (day && raw)) {
        if (!raw || !day) return null;
        const latest = sanitizeState(stored);
        if (!latest || Object.keys(latest.entries).length !== Object.keys(stored.entries).length) return null;
        let prior;
        try { prior = baseline ? sanitizeState(JSON.parse(baseline)) : null; }
        catch { return null; }
        if (raw !== baseline && (JSON.stringify(latest.entries[day]) !== JSON.stringify((prior?.entries || initialEntries)[day]) ||
            (prior && JSON.stringify(latest.settings) !== JSON.stringify(prior.settings)))) return null;
        if (draft.entries[day]) latest.entries[day] = draft.entries[day];
        else delete latest.entries[day];
        latest.isSample = false;
        data = latest;
      } else if (original !== raw && !day) return null;
      const revision = (Number.isSafeInteger(stored?.revision) ? stored.revision : 0) + 1;
      const text = JSON.stringify({...data, revision});
      if (!safeSet(KEY_DATA, text)) return null;
      const merged = raw !== baseline;
      rebased ||= merged;
      baseline = text;
      return {data, revision, merged};
    }).catch(() => null).then(result => {
      writes--;
      if (!result) {
        unsaved = true;
        $('errorBannerText').textContent = t('writeConflict');
        $('errorBanner').hidden = false;
        const dialog = document.querySelector('dialog[open]');
        if (dialog) {
          let alert = dialog.querySelector('.save-conflict');
          if (!alert) {
            alert = document.createElement('p');
            alert.className = 'save-conflict';
            alert.setAttribute('role', 'alert');
            dialog.prepend(alert);
          }
          alert.textContent = t('writeConflict');
        }
        showToast(t('writeConflict'));
        return false;
      }
      if (sequence === lastChange && rebased) {
        rebased = false;
        state = result.data;
        undoPayload = null;
        $('toastUndoBtn').hidden = true;
        renderAll();
      }
      return true;
    });
  }


  function saveMeta() {
    safeSet(KEY_META, JSON.stringify(meta));
  }

  // Group period days into contiguous episodes (allowing 1-day gap)
  function extractCycles(entries) {
    const periodDays = Object.keys(entries)
      .filter(k => entries[k]?.period)
      .sort();
    const episodes = [];
    for (const day of periodDays) {
      const prev = episodes[episodes.length - 1];
      if (!prev || diffDays(day, prev.end) > 2) {
        episodes.push({ start: day, end: day, days: [day] });
      } else {
        prev.end = day;
        prev.days.push(day);
      }
    }
    return episodes.map((ep, idx) => {
      const next = episodes[idx + 1];
      return {
        start: ep.start,
        end: ep.end,
        periodLen: Math.max(1, diffDays(ep.end, ep.start) + 1),
        cycleLen: next ? diffDays(next.start, ep.start) : null
      };
    });
  }

  function median(nums) {
    if (!nums.length) return null;
    const sorted = [...nums].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 ? sorted[mid] : Math.round((sorted[mid - 1] + sorted[mid]) / 2);
  }

  function calcPredictions() {
    const cycles = extractCycles(state.entries);
    const recentGaps = cycles
      .map(c => c.cycleLen)
      .filter(g => g !== null && g >= 15 && g <= 60)
      .slice(-6);
    const recentLens = cycles
      .map(c => c.periodLen)
      .filter(l => l >= 1 && l <= 14)
      .slice(-6);

    const computedCycle = median(recentGaps) || 28;
    const computedPeriod = Math.min(10, Math.max(2, median(recentLens) || 5));

    const avgCycle = state.settings.cycleOverride || Math.min(45, Math.max(21, computedCycle));
    const avgPeriod = state.settings.periodOverride || computedPeriod;

    const predictedSet = new Set();
    const fertileSet = new Set();
    const ovulationSet = new Set();
    const nextStarts = [];

    if (cycles.length > 0) {
      const lastStart = cycles[cycles.length - 1].start;
      for (let i = 1; i <= 4; i++) {
        const start = addDays(lastStart, avgCycle * i);
        nextStarts.push(start);
        for (let p = 0; p < avgPeriod; p++) {
          const pk = addDays(start, p);
          if (!state.entries[pk]?.period) predictedSet.add(pk);
        }
        const ovu = addDays(start, -14);
        ovulationSet.add(ovu);
        for (let f = -5; f <= 1; f++) {
          const fk = addDays(ovu, f);
          if (!state.entries[fk]?.period) fertileSet.add(fk);
        }
      }
    }

    return {
      cycles,
      avgCycle,
      avgPeriod,
      predictedSet,
      fertileSet,
      ovulationSet,
      nextStarts,
      lastStart: cycles.length ? cycles[cycles.length - 1].start : null
    };
  }

  // Expose unsaved work guard for site.js update checker
  window.hasUnsavedWork = () => {
    return document.querySelector('dialog[open]') !== null;
  };

  function showToast(msg, onUndo) {
    const toast = $('toast');
    const txt = $('toastText');
    const undoBtn = $('toastUndoBtn');
    if (toastTimer) clearTimeout(toastTimer);
    txt.textContent = msg;
    const issued = lastChange;
    undoPayload = typeof onUndo === 'function' ? () => {
      if (issued !== lastChange || writes || unsaved) return showToast(t('writeConflict'));
      onUndo();
    } : null;
    undoBtn.hidden = !undoPayload;
    toast.hidden = false;
    toastTimer = setTimeout(() => {
      toast.hidden = true;
      undoPayload = null;
    }, msg === t('writeConflict') ? 6500 : undoPayload ? 4200 : 2000);
  }

  function renderVersionTag() {
    const el = $('version');
    if (!el) return;
    el.replaceChildren();
    el.append(document.createTextNode(RELEASE + ' '));
    const credit = document.createElement('span');
    credit.className = 'credit-text';
    credit.textContent = 'by TaiOne';
    el.append(credit);
  }

  function applyLanguage(lang) {
    currentLang = messages[lang] ? lang : 'en';
    document.documentElement.lang = currentLang;
    document.documentElement.dir = currentLang === 'ar' ? 'rtl' : 'ltr';
    const appName = t('appName');
    document.title = appName;
    const titleEl = $('appTitle');
    if (titleEl) titleEl.textContent = appName;
    const appleMeta = document.querySelector('meta[name="apple-mobile-web-app-title"]');
    if (appleMeta) appleMeta.setAttribute('content', appName);

    for (const el of document.querySelectorAll('[data-text]')) {
      const k = el.dataset.text;
      if (k === 'updates' || k === 'browserUpdates') {
        const installed = typeof installedMode !== 'undefined' && installedMode;
        el.textContent = t(installed ? 'updates' : 'browserUpdates');
      } else {
        el.textContent = t(k);
      }
    }
    for (const el of document.querySelectorAll('[data-placeholder]')) {
      el.setAttribute('placeholder', t(el.dataset.placeholder));
    }
    const autoOption = $('language')?.querySelector('option[value="auto"]');
    if (autoOption) autoOption.textContent = t('auto');
    $('language').setAttribute('aria-label', t('language'));
    $('helpBtn').setAttribute('aria-label', t('help'));
    $('prevMonthBtn').setAttribute('aria-label', t('prevMonth'));
    $('nextMonthBtn').setAttribute('aria-label', t('nextMonth'));
    $('lockNowBtn').setAttribute('aria-label', t('lockNowBtn'));
    for (const btn of document.querySelectorAll('[data-close-dialog]')) {
      btn.setAttribute('aria-label', t('close'));
    }

    renderAll();
  }

  function initLanguageSelect() {
    const sel = $('language');
    sel.replaceChildren();
    const autoOpt = document.createElement('option');
    autoOpt.value = 'auto';
    autoOpt.textContent = t('auto');
    sel.append(autoOpt);
    for (const [code, dict] of Object.entries(messages)) {
      const opt = document.createElement('option');
      opt.value = code;
      opt.textContent = dict.name;
      sel.append(opt);
    }

    let urlLang = null;
    try {
      const p = new URLSearchParams(location.search).get('lang');
      if (p) urlLang = matchLanguage(p);
    } catch { /* ignore */ }

    const saved = safeGet(KEY_LANG);
    const savedValid = saved && Object.hasOwn(messages, saved) ? saved : null;
    const detected = detectLanguage(navigator.languages, navigator.language);

    if (urlLang) {
      sel.value = savedValid || 'auto';
      applyLanguage(urlLang);
    } else if (savedValid) {
      sel.value = savedValid;
      applyLanguage(savedValid);
    } else {
      sel.value = 'auto';
      applyLanguage(detected);
    }

    sel.addEventListener('change', () => {
      if (sel.value === 'auto') {
        safeRemove(KEY_LANG);
        applyLanguage(detectLanguage(navigator.languages, navigator.language));
      } else {
        safeSet(KEY_LANG, sel.value);
        applyLanguage(sel.value);
      }
      // Update auto option text to match current language
      autoOpt.textContent = t('auto');
    });
  }

  function renderBanners() {
    const isIos = /iPhone|iPad|iPod/i.test(navigator.userAgent || '');
    const isStandalone = navigator.standalone === true ||
      (typeof matchMedia === 'function' && matchMedia('(display-mode: standalone)').matches);
    const isFile = location.protocol === 'file:';
    const showSample = Boolean(state.isSample);
    $('sampleBanner').hidden = !showSample;
    $('iosBanner').hidden = showSample || !(isIos && !isStandalone && !isFile && !meta.iosTipDismissed);
    $('lockNowBtn').hidden = !pinMeta;
  }

  function renderSummary(pred) {
    const today = todayKey();
    const todayEntry = state.entries[today];
    const logBtn = $('logTodayBtn');
    logBtn.textContent = todayEntry?.period ? t('unlogToday') : t('logToday');
    logBtn.classList.toggle('is-active', Boolean(todayEntry?.period));

    const heroFlowRow = $('heroFlowRow');
    if (heroFlowRow) {
      heroFlowRow.hidden = !todayEntry?.period;
      const activeFlow = todayEntry?.flow || 'medium';
      for (const btn of heroFlowRow.querySelectorAll('.hero-flow-chip')) {
        btn.classList.toggle('is-active', btn.dataset.flow === activeFlow);
      }
    }

    $('avgCycleVal').textContent = t('daysShort', { n: pred.avgCycle });
    $('avgPeriodVal').textContent = t('daysShort', { n: pred.avgPeriod });
    const upcoming = pred.nextStarts.find(d => diffDays(d, today) >= 0) || pred.nextStarts[0];
    $('nextPeriodVal').textContent = upcoming ? formatShortDate(upcoming) : '—';

    const pill = $('phasePill');
    const num = $('heroNumber');
    const label = $('heroLabel');
    const sub = $('heroSub');
    pill.className = 'phase-pill';
    num.className = 'hero-number';

    if (!pred.lastStart) {
      pill.classList.add('is-neutral');
      pill.textContent = t('phaseNone');
      num.textContent = '—';
      label.textContent = t('heroNoData');
      sub.textContent = t('heroNoDataSub');
    } else {
      const cycleDay = diffDays(today, pred.lastStart) + 1;
      const nextDate = pred.nextStarts[0];
      const delta = diffDays(nextDate, today);
      const nextOvu = addDays(nextDate, -14);

      if (todayEntry?.period) {
        pill.textContent = t('phasePeriod', { d: Math.max(1, cycleDay) });
        num.textContent = 'D' + Math.max(1, cycleDay);
        label.textContent = t('heroPeriodNow');
        sub.textContent = t('heroPeriodSub');
      } else if (pred.ovulationSet.has(today)) {
        pill.classList.add('is-ovulation');
        num.classList.add('is-ovulation');
        pill.textContent = t('phaseOvulation');
        num.textContent = delta > 0 ? String(delta) : '0';
        label.textContent = delta === 1 ? t('heroDayUntil') : t('heroDaysUntil', { n: Math.max(0, delta) });
        sub.textContent = t('heroNextSub', { date: formatShortDate(nextDate), ovu: formatShortDate(today) });
      } else if (pred.fertileSet.has(today)) {
        pill.classList.add('is-fertile');
        num.classList.add('is-fertile');
        pill.textContent = t('phaseFertile');
        num.textContent = delta > 0 ? String(delta) : '0';
        label.textContent = delta === 1 ? t('heroDayUntil') : t('heroDaysUntil', { n: Math.max(0, delta) });
        sub.textContent = t('heroNextSub', { date: formatShortDate(nextDate), ovu: formatShortDate(nextOvu) });
      } else if (delta > 0) {
        pill.textContent = cycleDay > 0 ? t('phaseFollicular', { d: cycleDay }) : t('phaseLuteal');
        num.textContent = String(delta);
        label.textContent = delta === 1 ? t('heroDayUntil') : t('heroDaysUntil', { n: delta });
        sub.textContent = t('heroNextSub', { date: formatShortDate(nextDate), ovu: formatShortDate(nextOvu) });
      } else if (delta === 0) {
        pill.textContent = t('phasePredictedPeriod', { d: 1 });
        num.textContent = '0';
        label.textContent = t('heroDueToday');
        sub.textContent = t('heroNextSub', { date: formatShortDate(nextDate), ovu: formatShortDate(nextOvu) });
      } else {
        pill.textContent = t('phasePredictedPeriod', { d: Math.abs(delta) + 1 });
        num.textContent = '+' + Math.abs(delta);
        label.textContent = t('heroLate', { n: Math.abs(delta) });
        sub.textContent = t('heroPeriodSub');
      }
    }

    // Backup status pill
    const bPill = $('backupStatusPill');
    if (meta.lastBackupAt) {
      const daysSince = Math.floor((Date.now() - new Date(meta.lastBackupAt).getTime()) / DAY_MS);
      const shortDate = meta.lastBackupAt.slice(0, 10);
      bPill.hidden = false;
      bPill.textContent = daysSince > 30
        ? t('lastBackupOld', { date: shortDate })
        : t('lastBackupAt', { date: shortDate });
    } else {
      bPill.hidden = true;
    }
  }

  function renderCalendar(pred) {
    $('monthTitle').textContent = formatMonthTitle(viewYear, viewMonth);

    // Weekday headers
    const weekStart = state.settings.weekStart;
    const wkRow = $('weekdaysRow');
    wkRow.replaceChildren();
    // 2026-01-04 is Sunday
    for (let i = 0; i < 7; i++) {
      const dayIdx = (weekStart + i) % 7;
      const d = new Date(2026, 0, 4 + dayIdx, 12, 0, 0);
      const cell = document.createElement('div');
      cell.className = 'weekday-cell';
      try {
        cell.textContent = new Intl.DateTimeFormat(currentLang, { weekday: 'narrow' }).format(d);
      } catch {
        cell.textContent = ['S', 'M', 'T', 'W', 'T', 'F', 'S'][dayIdx];
      }
      wkRow.append(cell);
    }

    const grid = $('calendarGrid');
    grid.replaceChildren();
    const firstOfMonth = new Date(viewYear, viewMonth, 1, 12, 0, 0);
    const offset = (firstOfMonth.getDay() - weekStart + 7) % 7;
    const startDate = new Date(viewYear, viewMonth, 1 - offset, 12, 0, 0);
    const today = todayKey();

    for (let i = 0; i < 42; i++) {
      const d = new Date(startDate);
      d.setDate(startDate.getDate() + i);
      const key = toDateKey(d);
      const entry = state.entries[key];
      const inMonth = d.getMonth() === viewMonth;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'day-cell';
      btn.dataset.date = key;
      btn.setAttribute('aria-label', formatFullDate(key));
      btn.setAttribute('aria-pressed', key === selectedDate ? 'true' : 'false');

      if (!inMonth) btn.classList.add('is-outside');
      if (key === today) btn.classList.add('is-today');
      if (key === selectedDate) btn.classList.add('is-selected');

      if (entry?.period) {
        btn.classList.add('is-period', 'flow-' + (entry.flow || 'medium'));
      } else if (pred.predictedSet.has(key)) {
        btn.classList.add('is-predicted');
      } else if (pred.ovulationSet.has(key)) {
        btn.classList.add('is-ovulation');
      } else if (pred.fertileSet.has(key)) {
        btn.classList.add('is-fertile');
      }

      const numEl = document.createElement('span');
      numEl.className = 'day-num';
      numEl.textContent = String(d.getDate());
      btn.append(numEl);

      const inds = document.createElement('span');
      inds.className = 'day-indicators';
      inds.setAttribute('aria-hidden', 'true');
      if (entry?.period) {
        const dot = document.createElement('i');
        dot.className = 'ind-dot ind-period';
        inds.append(dot);
      } else if (pred.ovulationSet.has(key)) {
        const dot = document.createElement('i');
        dot.className = 'ind-dot ind-ovulation';
        inds.append(dot);
      }
      if (entry && ((entry.symptoms?.length > 0) || entry.mood || (entry.note && entry.note.trim()))) {
        const dot = document.createElement('i');
        dot.className = 'ind-dot ind-symptom';
        inds.append(dot);
      }
      btn.append(inds);
      grid.append(btn);
    }
  }

  function renderEditor(pred) {
    if (!selectedDate) selectedDate = todayKey();
    $('selectedDateLabel').textContent = formatFullDate(selectedDate);
    const entry = state.entries[selectedDate] || { period: false, flow: 'medium', symptoms: [], mood: '', note: '' };

    let metaText = t('metaRegular');
    if (entry.period) metaText = t('metaPeriod');
    else if (pred.predictedSet.has(selectedDate)) metaText = t('metaPredicted');
    else if (pred.ovulationSet.has(selectedDate)) metaText = t('metaOvulation');
    else if (pred.fertileSet.has(selectedDate)) metaText = t('metaFertile');
    else if (pred.lastStart) {
      const cd = diffDays(selectedDate, pred.lastStart) + 1;
      if (cd >= 1 && cd <= 60) metaText = t('metaCycleDay', { d: cd });
    }
    $('selectedMeta').textContent = metaText;

    $('periodToggle').checked = Boolean(entry.period);
    $('flowGroup').hidden = !entry.period;
    $('clearDayBtn').hidden = !state.entries[selectedDate];

    for (const btn of document.querySelectorAll('.flow-chip')) {
      btn.classList.toggle('is-active', btn.dataset.flow === (entry.flow || 'medium'));
    }

    const symWrap = $('symptomChips');
    symWrap.replaceChildren();
    for (const [id, labelKey] of SYMPTOMS) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'chip-btn' + (entry.symptoms?.includes(id) ? ' is-active' : '');
      b.dataset.symptom = id;
      b.textContent = t(labelKey);
      symWrap.append(b);
    }

    const moodWrap = $('moodChips');
    moodWrap.replaceChildren();
    for (const [id, labelKey] of MOODS) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'chip-btn' + (entry.mood === id ? ' is-active' : '');
      b.dataset.mood = id;
      b.textContent = t(labelKey);
      moodWrap.append(b);
    }

    const noteInput = $('dayNoteInput');
    if (document.activeElement !== noteInput) {
      noteInput.value = entry.note || '';
    }
  }

  function renderRecentCycles(pred) {
    const list = $('cycleList');
    const empty = $('cycleEmptyMsg');
    list.replaceChildren();
    $('cycleCountBadge').textContent = String(pred.cycles.length);
    if (!pred.cycles.length) {
      empty.hidden = false;
      return;
    }
    empty.hidden = true;
    const recent = [...pred.cycles].reverse().slice(0, 5);
    for (const c of recent) {
      const li = document.createElement('li');
      li.className = 'cycle-item';
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'cycle-item-btn';
      btn.dataset.start = c.start;
      const range = document.createElement('span');
      range.className = 'cycle-range';
      range.textContent = formatShortDate(c.start) + ' – ' + formatShortDate(c.end);
      const m = document.createElement('span');
      m.className = 'cycle-meta';
      const parts = [t('cycleSpanLabel', { len: c.periodLen })];
      parts.push(c.cycleLen ? t('cycleGapLabel', { gap: c.cycleLen }) : t('cycleOngoing'));
      m.textContent = parts.join(' · ');
      btn.append(range, m);
      li.append(btn);
      list.append(li);
    }
  }

  function renderPrefs() {
    $('weekStartSelect').value = String(state.settings.weekStart);
    $('cycleOverrideInput').value = state.settings.cycleOverride ?? '';
    $('periodOverrideInput').value = state.settings.periodOverride ?? '';
    $('icsDiscreetToggle').checked = state.settings.icsDiscreet !== false;
    $('icsDiscreetHelpToggle').checked = state.settings.icsDiscreet !== false;
    $('icsLeadDays').value = String(state.settings.icsLeadDays ?? 2);
  }

  function renderAll() {
    const pred = calcPredictions();
    renderVersionTag();
    renderBanners();
    renderSummary(pred);
    renderCalendar(pred);
    renderEditor(pred);
    renderRecentCycles(pred);
    renderPrefs();
  }

  function touchRealData() {
    if (state.isSample) state.isSample = false;
  }

  function upsertEntry(key, mutator) {
    touchRealData();
    const cur = state.entries[key]
      ? { ...state.entries[key], symptoms: [...(state.entries[key].symptoms || [])] }
      : { period: false, flow: 'medium', symptoms: [], mood: '', note: '' };
    mutator(cur);
    const clean = sanitizeEntry(cur);
    if (clean) state.entries[key] = clean;
    else delete state.entries[key];
    saveState(key);
    renderAll();
  }

  function downloadFile(filename, content, mime) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.setAttribute('href', url);
    a.download = filename;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  // Crypto helpers (Web Crypto AES-256-GCM + PBKDF2 SHA-256)
  function bytesToB64(bytes) {
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin);
  }
  function b64ToBytes(b64) {
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  function hasWebCrypto() {
    return typeof crypto !== 'undefined' && Boolean(crypto.subtle);
  }

  async function deriveAesKey(passphrase, salt, iterations = 150000) {
    const enc = new TextEncoder();
    const baseKey = await crypto.subtle.importKey('raw', enc.encode(passphrase), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey(
      { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
      baseKey,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt']
    );
  }

  async function encryptPayload(obj, passphrase) {
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const key = await deriveAesKey(passphrase, salt, 150000);
    const plain = new TextEncoder().encode(JSON.stringify(obj));
    const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, plain));
    return {
      format: 'cycle-private-encrypted-v1',
      app: 'cycle-private',
      kdf: 'PBKDF2-SHA256',
      iterations: 150000,
      salt: bytesToB64(salt),
      iv: bytesToB64(iv),
      ciphertext: bytesToB64(cipher),
      exportedAt: new Date().toISOString()
    };
  }

  async function decryptPayload(env, passphrase) {
    const salt = b64ToBytes(env.salt);
    const iv = b64ToBytes(env.iv);
    const cipher = b64ToBytes(env.ciphertext);
    const iterations = Number(env.iterations) || 150000;
    const key = await deriveAesKey(passphrase, salt, iterations);
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, cipher);
    return JSON.parse(new TextDecoder().decode(plain));
  }

  async function hashPin(pin, saltB64) {
    const salt = saltB64 ? b64ToBytes(saltB64) : crypto.getRandomValues(new Uint8Array(16));
    const data = new TextEncoder().encode(bytesToB64(salt) + ':' + pin);
    let digestB64;
    if (hasWebCrypto()) {
      const buf = new Uint8Array(await crypto.subtle.digest('SHA-256', data));
      digestB64 = bytesToB64(buf);
    } else {
      // Deterministic non-crypto fallback only when Web Crypto is unavailable (file:// in old browser)
      let h1 = 0x811c9dc5, h2 = 0x9e3779b9;
      for (let i = 0; i < data.length; i++) {
        h1 = Math.imul(h1 ^ data[i], 0x01000193);
        h2 = Math.imul(h2 ^ (data[i] + i), 0x85ebca6b);
      }
      digestB64 = 'f:' + (h1 >>> 0).toString(16) + ':' + (h2 >>> 0).toString(16);
    }
    return { salt: bytesToB64(salt), hash: digestB64 };
  }

  function buildBackupObject() {
    return {
      app: 'cycle-private',
      schemaVersion: SCHEMA_VERSION,
      exportedAt: new Date().toISOString(),
      settings: state.settings,
      entries: state.entries
    };
  }

  function updateBackupDialogMeta() {
    const el = $('lastBackupText');
    if (meta.lastBackupAt) {
      el.textContent = t('lastBackupAt', { date: meta.lastBackupAt.slice(0, 10) });
    } else {
      el.textContent = t('lastBackupNone');
    }
    $('encError').hidden = true;
    $('restoreError').hidden = true;
    $('restorePassBox').hidden = true;
    $('restorePreviewBox').hidden = true;
    $('restoreFileInput').value = '';
    pendingEncryptedBackup = null;
    pendingRestoreData = null;
  }

  function previewRestorePayload(parsed) {
    if (!parsed || typeof parsed !== 'object' || parsed.app !== 'cycle-private') {
      $('restoreError').textContent = t('invalidBackup');
      $('restoreError').hidden = false;
      return;
    }
    const clean = sanitizeState(parsed);
    if (!clean) {
      $('restoreError').textContent = t('invalidBackup');
      $('restoreError').hidden = false;
      return;
    }
    pendingRestoreData = clean;
    const keys = Object.keys(clean.entries).sort();
    const box = $('restorePreviewBox');
    const txt = $('restorePreviewText');
    if (!keys.length) {
      txt.textContent = t('previewEmpty');
    } else {
      txt.textContent = t('previewSummary', {
        count: keys.length,
        range: keys[0] + ' → ' + keys[keys.length - 1]
      });
    }
    box.hidden = false;
  }

  // .ics RFC 5545 generator
  function icsDate(key) {
    return key.replaceAll('-', '');
  }
  function icsStamp() {
    return new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
  }
  function escapeIcsText(s) {
    return String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
  }
  function buildIcsContent(pred) {
    const discreet = $('icsDiscreetToggle').checked;
    const lead = Number($('icsLeadDays').value) || 0;
    const title = discreet ? t('icsEventDiscreet') : t('icsEventExplicit');
    const stamp = icsStamp();
    const lines = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Cycle Private//EN',
      'CALSCALE:GREGORIAN',
      'METHOD:PUBLISH'
    ];
    const dates = pred.nextStarts.slice(0, 3);
    for (let i = 0; i < dates.length; i++) {
      const startKey = dates[i];
      const endKey = addDays(startKey, 1);
      lines.push(
        'BEGIN:VEVENT',
        'UID:cycle-private-' + icsDate(startKey) + '-' + i + '@local',
        'DTSTAMP:' + stamp,
        'DTSTART;VALUE=DATE:' + icsDate(startKey),
        'DTEND;VALUE=DATE:' + icsDate(endKey),
        'SUMMARY:' + escapeIcsText(title),
        'DESCRIPTION:' + escapeIcsText(t('medicalNote'))
      );
      if (lead > 0) {
        const triggerDays = lead - 1;
        const trigger = triggerDays > 0 ? '-P' + triggerDays + 'DT15H' : '-PT15H';
        lines.push(
          'BEGIN:VALARM',
          'TRIGGER:' + trigger,
          'ACTION:DISPLAY',
          'DESCRIPTION:' + escapeIcsText(title),
          'END:VALARM'
        );
      }
      lines.push('END:VEVENT');
    }
    lines.push('END:VCALENDAR');
    return lines.join('\r\n') + '\r\n';
  }

  function renderIcsPreview() {
    const pred = calcPredictions();
    const box = $('icsPreviewList');
    box.replaceChildren();
    if (!pred.nextStarts.length) {
      box.textContent = t('icsNeedData');
      $('downloadIcsBtn').disabled = true;
      return;
    }
    $('downloadIcsBtn').disabled = false;
    const discreet = $('icsDiscreetToggle').checked;
    const title = discreet ? t('icsEventDiscreet') : t('icsEventExplicit');
    for (const d of pred.nextStarts.slice(0, 3)) {
      const line = document.createElement('div');
      line.textContent = formatFullDate(d) + ' · ' + title;
      box.append(line);
    }
  }

  // PIN lock screen
  function getExpectedPinLen() {
    return (pinMeta && pinMeta.len >= 4 && pinMeta.len <= 6) ? pinMeta.len : 6;
  }

  function renderPinDots() {
    const wrap = $('pinDots');
    wrap.replaceChildren();
    const expected = getExpectedPinLen();
    for (let i = 0; i < expected; i++) {
      const d = document.createElement('span');
      d.className = 'pin-dot' + (i < pinBuffer.length ? ' is-filled' : '');
      wrap.append(d);
    }
  }

  function showLockScreen() {
    if (!pinMeta) return;
    pinBuffer = '';
    $('lockError').hidden = true;
    renderPinDots();
    $('lockScreen').hidden = false;
  }

  function initPinKeypad() {
    const pad = $('pinKeypad');
    pad.replaceChildren();
    const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '⌫', '0', '✓'];
    for (const k of keys) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'key-btn';
      b.textContent = k;
      b.setAttribute('aria-label', k === '⌫' ? 'Backspace' : k === '✓' ? 'Unlock' : k);
      b.addEventListener('click', () => handlePinKey(k));
      pad.append(b);
    }
  }

  async function verifyPinAttempt() {
    if (!pinMeta || pinBuffer.length < 4) return;
    const check = await hashPin(pinBuffer, pinMeta.salt);
    if (check.hash === pinMeta.hash) {
      $('lockScreen').hidden = true;
      pinBuffer = '';
      $('lockError').hidden = true;
    } else {
      $('lockError').textContent = t('pinWrong');
      $('lockError').hidden = false;
      pinBuffer = '';
      renderPinDots();
    }
  }

  function handlePinKey(k) {
    const maxLen = getExpectedPinLen();
    if (k === '⌫') {
      pinBuffer = pinBuffer.slice(0, -1);
      $('lockError').hidden = true;
      renderPinDots();
    } else if (k === '✓') {
      verifyPinAttempt();
    } else if (pinBuffer.length < maxLen) {
      $('lockError').hidden = true;
      pinBuffer += k;
      renderPinDots();
      if (pinMeta?.len && pinBuffer.length === maxLen) {
        verifyPinAttempt();
      } else if (!pinMeta?.len && pinBuffer.length === 6) {
        verifyPinAttempt();
      } else if (!pinMeta?.len && (pinBuffer.length === 4 || pinBuffer.length === 5)) {
        hashPin(pinBuffer, pinMeta.salt).then(res => {
          if (res.hash === pinMeta.hash) {
            $('lockScreen').hidden = true;
            pinBuffer = '';
            $('lockError').hidden = true;
          }
        });
      }
    }
  }

  function openPinDialog() {
    $('pinSetupError').hidden = true;
    $('newPin1').value = '';
    $('newPin2').value = '';
    $('pinUnsetView').hidden = Boolean(pinMeta);
    $('pinSetView').hidden = !pinMeta;
    $('pinDialog').showModal();
  }

  function openWipeDialog() {
    $('wipeAckCheckbox').checked = false;
    $('confirmWipeBtn').disabled = true;
    $('wipeDialog').showModal();
  }

  async function performFullWipe() {
    const cleared = await serialized(KEY_DATA, () => {
      const epoch = String(Date.now()) + '-' + Math.random();
      safeRemove(KEY_DATA);
      if (safeGet(KEY_DATA) !== null) return false;
      safeSet(resetKey, epoch);
      generation = safeGet(resetKey);
      baseline = null;
      initialEntries = {};
      lastChange++;
      unsaved = false;
      rebased = false;
      return 'cleared';
    }).catch(() => null);
    if (!cleared) return showToast(t('writeConflict'));
    $('errorBanner').hidden = true;
    document.querySelectorAll('.save-conflict').forEach(node => node.remove());
    safeRemove(KEY_PIN);
    safeRemove(KEY_META);
    state = defaultBlankState();
    pinMeta = null;
    meta = { lastBackupAt: null, iosTipDismissed: false };
    $('lockScreen').hidden = true;
    for (const dlg of document.querySelectorAll('dialog[open]')) dlg.close();
    renderAll();
    showToast(t('wipeDone'));
  }

  function bindEvents() {
    // Top bar
    $('helpBtn').addEventListener('click', () => $('helpDialog').showModal());
    $('lockNowBtn').addEventListener('click', showLockScreen);
    $('errorReloadBtn').addEventListener('click', () => { history.go(0); });

    // Close dialog buttons
    for (const btn of document.querySelectorAll('[data-close-dialog]')) {
      btn.addEventListener('click', () => $(btn.dataset.closeDialog).close());
    }
    for (const dlg of document.querySelectorAll('dialog')) {
      dlg.addEventListener('click', e => {
        if (e.target === dlg) dlg.close();
      });
    }

    // Banners
    $('iosGuideBtn').addEventListener('click', () => $('helpDialog').showModal());
    $('iosDismissBtn').addEventListener('click', () => {
      meta.iosTipDismissed = true;
      saveMeta();
      renderBanners();
    });
    $('clearSampleBtn').addEventListener('click', () => {
      const backup = JSON.stringify(state);
      state = defaultBlankState();
      saveState();
      renderAll();
      showToast(t('sampleCleared'), () => {
        state = JSON.parse(backup);
        saveState();
        renderAll();
      });
    });

    // Calendar navigation
    $('prevMonthBtn').addEventListener('click', () => {
      viewMonth--;
      if (viewMonth < 0) { viewMonth = 11; viewYear--; }
      renderCalendar(calcPredictions());
    });
    $('nextMonthBtn').addEventListener('click', () => {
      viewMonth++;
      if (viewMonth > 11) { viewMonth = 0; viewYear++; }
      renderCalendar(calcPredictions());
    });
    $('todayBtn').addEventListener('click', () => {
      const now = new Date();
      viewYear = now.getFullYear();
      viewMonth = now.getMonth();
      selectedDate = todayKey();
      renderAll();
    });

    // Calendar day selection
    const highlightEditorOnMobile = () => {
      if (window.innerWidth > 860) return;
      const editor = $('dayEditor');
      if (!editor) return;
      editor.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      editor.classList.remove('is-highlighted');
      void editor.offsetWidth;
      editor.classList.add('is-highlighted');
      setTimeout(() => editor.classList.remove('is-highlighted'), 500);
    };

    $('calendarGrid').addEventListener('click', e => {
      const cell = e.target.closest('.day-cell');
      if (!cell || !cell.dataset.date) return;
      selectedDate = cell.dataset.date;
      const d = parseKey(selectedDate);
      if (d && (d.getFullYear() !== viewYear || d.getMonth() !== viewMonth)) {
        viewYear = d.getFullYear();
        viewMonth = d.getMonth();
      }
      renderAll();
      highlightEditorOnMobile();
    });

    $('calendarGrid').addEventListener('keydown', e => {
      const deltaMap = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
      const delta = deltaMap[e.key];
      if (!delta) return;
      e.preventDefault();
      const base = selectedDate || todayKey();
      const next = addDays(base, delta);
      selectedDate = next;
      const d = parseKey(next);
      if (d) {
        viewYear = d.getFullYear();
        viewMonth = d.getMonth();
      }
      renderAll();
      const target = $('calendarGrid').querySelector('.day-cell[data-date="' + next + '"]');
      if (target) target.focus();
    });

    $('cycleList').addEventListener('click', e => {
      const btn = e.target.closest('.cycle-item-btn');
      if (!btn || !btn.dataset.start) return;
      selectedDate = btn.dataset.start;
      const d = parseKey(selectedDate);
      if (d) {
        viewYear = d.getFullYear();
        viewMonth = d.getMonth();
      }
      renderAll();
      if (window.innerWidth <= 860) {
        const cal = document.querySelector('.calendar-card');
        if (cal) cal.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    });

    // Hero CTA & Quick Flow & Calendar Reminder Link
    $('logTodayBtn').addEventListener('click', () => {
      const today = todayKey();
      const prevSnapshot = JSON.stringify(state.entries);
      const wasSample = state.isSample;
      selectedDate = today;
      const now = new Date();
      viewYear = now.getFullYear();
      viewMonth = now.getMonth();
      let isNowPeriod = false;
      upsertEntry(today, entry => {
        entry.period = !entry.period;
        isNowPeriod = entry.period;
      });
      showToast(isNowPeriod ? t('todayPeriodLogged') : t('todayPeriodRemoved'), () => {
        state.entries = JSON.parse(prevSnapshot);
        state.isSample = wasSample;
        saveState();
        renderAll();
      });
    });

    $('heroFlowRow').addEventListener('click', e => {
      const btn = e.target.closest('.hero-flow-chip');
      if (!btn) return;
      const today = todayKey();
      selectedDate = today;
      upsertEntry(today, entry => {
        entry.period = true;
        entry.flow = btn.dataset.flow;
      });
    });

    $('openIcsBtn').addEventListener('click', () => {
      renderIcsPreview();
      $('icsDialog').showModal();
    });

    // Day editor
    $('periodToggle').addEventListener('change', e => {
      upsertEntry(selectedDate, entry => { entry.period = e.target.checked; });
    });
    $('markStartBtn').addEventListener('click', () => {
      touchRealData();
      const pred = calcPredictions();
      const today = todayKey();
      const n = pred.avgPeriod;
      const prevSnapshot = JSON.stringify(state.entries);
      let marked = 0;
      for (let i = 0; i < n; i++) {
        const k = addDays(selectedDate, i);
        if (i > 0 && k > today) break;
        const existed = Boolean(state.entries[k]);
        const cur = state.entries[k]
          ? { ...state.entries[k], symptoms: [...(state.entries[k].symptoms || [])] }
          : { period: false, flow: 'medium', symptoms: [], mood: '', note: '' };
        cur.period = true;
        if (!existed && (i === 0 || i === n - 1)) cur.flow = 'light';
        state.entries[k] = cur;
        marked++;
      }
      saveState();
      renderAll();
      showToast(t('cycleStartMarked', { n: marked }), () => {
        state.entries = JSON.parse(prevSnapshot);
        saveState();
        renderAll();
      });
    });

    $('clearDayBtn').addEventListener('click', () => {
      const prev = state.entries[selectedDate] ? { ...state.entries[selectedDate] } : null;
      if (!prev) return;
      const key = selectedDate;
      touchRealData();
      delete state.entries[key];
      saveState(key);
      renderAll();
      showToast(t('dayCleared'), () => {
        state.entries[key] = prev;
        saveState();
        renderAll();
      });
    });

    document.querySelector('#flowGroup').addEventListener('click', e => {
      const btn = e.target.closest('.flow-chip');
      if (!btn) return;
      upsertEntry(selectedDate, entry => {
        entry.period = true;
        entry.flow = btn.dataset.flow;
      });
    });

    $('symptomChips').addEventListener('click', e => {
      const btn = e.target.closest('.chip-btn');
      if (!btn) return;
      const sym = btn.dataset.symptom;
      upsertEntry(selectedDate, entry => {
        const idx = entry.symptoms.indexOf(sym);
        if (idx >= 0) entry.symptoms.splice(idx, 1);
        else entry.symptoms.push(sym);
      });
    });

    $('moodChips').addEventListener('click', e => {
      const btn = e.target.closest('.chip-btn');
      if (!btn) return;
      const mood = btn.dataset.mood;
      upsertEntry(selectedDate, entry => {
        entry.mood = entry.mood === mood ? '' : mood;
      });
    });

    $('dayNoteInput').addEventListener('input', e => {
      upsertEntry(selectedDate, entry => {
        entry.note = e.target.value;
      });
    });

    // Toast Undo
    $('toastUndoBtn').addEventListener('click', () => {
      if (undoPayload) {
        const fn = undoPayload;
        undoPayload = null;
        $('toast').hidden = true;
        fn();
      }
    });

    // Help & Prefs
    $('shareAppBtn').addEventListener('click', async () => {
      const shareData = { title: t('appName'), url: PUBLIC_URL };
      try {
        if (navigator.share) {
          await navigator.share(shareData);
          return;
        }
      } catch (err) {
        if (err?.name === 'AbortError') return;
      }
      try {
        await navigator.clipboard.writeText(PUBLIC_URL);
        showToast(t('shareCopied'));
      } catch {
        const dlg = $('copyDialog');
        const input = $('copyDialogInput');
        if (dlg && input) {
          input.value = PUBLIC_URL;
          if (typeof dlg.showModal === 'function' && !dlg.open) dlg.showModal();
          else dlg.setAttribute('open', '');
          input.focus({ preventScroll: true });
          input.select();
        }
      }
    });

    $('weekStartSelect').addEventListener('change', e => {
      state.settings.weekStart = Number(e.target.value) === 1 ? 1 : 0;
      saveState();
      renderAll();
    });
    $('cycleOverrideInput').addEventListener('change', e => {
      const v = Number(e.target.value);
      state.settings.cycleOverride = Number.isInteger(v) && v >= 21 && v <= 45 ? v : null;
      e.target.value = state.settings.cycleOverride ?? '';
      saveState();
      renderAll();
    });
    $('periodOverrideInput').addEventListener('change', e => {
      const v = Number(e.target.value);
      state.settings.periodOverride = Number.isInteger(v) && v >= 2 && v <= 10 ? v : null;
      e.target.value = state.settings.periodOverride ?? '';
      saveState();
      renderAll();
    });
    const syncDiscreet = val => {
      state.settings.icsDiscreet = Boolean(val);
      $('icsDiscreetToggle').checked = state.settings.icsDiscreet;
      $('icsDiscreetHelpToggle').checked = state.settings.icsDiscreet;
      saveState();
      renderIcsPreview();
    };
    $('icsDiscreetHelpToggle').addEventListener('change', e => syncDiscreet(e.target.checked));
    $('icsDiscreetToggle').addEventListener('change', e => syncDiscreet(e.target.checked));
    $('icsLeadDays').addEventListener('change', e => {
      state.settings.icsLeadDays = Number(e.target.value) || 0;
      saveState();
    });

    $('helpBackupBtn').addEventListener('click', () => {
      $('helpDialog').close();
      updateBackupDialogMeta();
      $('backupDialog').showModal();
    });
    $('helpPinBtn').addEventListener('click', () => {
      $('helpDialog').close();
      openPinDialog();
    });
    $('helpLoadSampleBtn').addEventListener('click', () => {
      state = buildSampleState();
      saveState();
      $('helpDialog').close();
      renderAll();
      showToast(t('sampleLoaded'));
    });
    $('helpWipeBtn').addEventListener('click', () => {
      $('helpDialog').close();
      openWipeDialog();
    });
    $('backupWipeBtn').addEventListener('click', () => {
      $('backupDialog').close();
      openWipeDialog();
    });

    // Backup & Restore
    $('exportPlainBtn').addEventListener('click', () => {
      const date = todayKey();
      downloadFile('cycle-private-backup-' + date + '.json', JSON.stringify(buildBackupObject(), null, 2), 'application/json');
      meta.lastBackupAt = new Date().toISOString();
      saveMeta();
      updateBackupDialogMeta();
      renderSummary(calcPredictions());
      showToast(t('backupDone'));
    });

    $('exportEncryptedBtn').addEventListener('click', async () => {
      const err = $('encError');
      err.hidden = true;
      if (!hasWebCrypto()) {
        err.textContent = t('cryptoUnavailable');
        err.hidden = false;
        return;
      }
      const p1 = $('encPass1').value;
      const p2 = $('encPass2').value;
      if (p1.length < 6) {
        err.textContent = t('passTooShort');
        err.hidden = false;
        return;
      }
      if (p1 !== p2) {
        err.textContent = t('passMismatch');
        err.hidden = false;
        return;
      }
      const env = await encryptPayload(buildBackupObject(), p1);
      const date = todayKey();
      downloadFile('cycle-private-encrypted-' + date + '.json', JSON.stringify(env, null, 2), 'application/json');
      $('encPass1').value = '';
      $('encPass2').value = '';
      meta.lastBackupAt = new Date().toISOString();
      saveMeta();
      updateBackupDialogMeta();
      renderSummary(calcPredictions());
      showToast(t('backupDone'));
    });

    $('restoreFileInput').addEventListener('change', async e => {
      const file = e.target.files?.[0];
      $('restoreError').hidden = true;
      $('restorePassBox').hidden = true;
      $('restorePreviewBox').hidden = true;
      pendingEncryptedBackup = null;
      pendingRestoreData = null;
      if (!file) return;
      try {
        const text = await file.text();
        const parsed = JSON.parse(text);
        if (parsed?.format === 'cycle-private-encrypted-v1') {
          pendingEncryptedBackup = parsed;
          $('restorePassInput').value = '';
          $('restorePassBox').hidden = false;
        } else {
          previewRestorePayload(parsed);
        }
      } catch {
        $('restoreError').textContent = t('invalidBackup');
        $('restoreError').hidden = false;
      }
    });

    $('decryptBackupBtn').addEventListener('click', async () => {
      if (!pendingEncryptedBackup) return;
      $('restoreError').hidden = true;
      try {
        const plain = await decryptPayload(pendingEncryptedBackup, $('restorePassInput').value);
        previewRestorePayload(plain);
      } catch {
        $('restoreError').textContent = t('decryptFailed');
        $('restoreError').hidden = false;
      }
    });

    const applyRestore = async replace => {
      if (!pendingRestoreData) return;
      if (replace) {
        state = { ...pendingRestoreData, isSample: false };
      } else {
        touchRealData();
        state.entries = Object.assign({}, state.entries, pendingRestoreData.entries);
      }
      if (!await saveState()) return;
      const count = Object.keys(pendingRestoreData.entries).length;
      pendingRestoreData = null;
      $('backupDialog').close();
      renderAll();
      showToast(t('restoreDone', { count }));
    };
    $('restoreMergeBtn').addEventListener('click', () => applyRestore(false));
    $('restoreReplaceBtn').addEventListener('click', () => applyRestore(true));

    // .ics Download
    $('downloadIcsBtn').addEventListener('click', () => {
      const pred = calcPredictions();
      if (!pred.nextStarts.length) return;
      const content = buildIcsContent(pred);
      downloadFile('cycle-private-reminders.ics', content, 'text/calendar;charset=utf-8');
      showToast(t('icsDone'));
    });

    // PIN Setup
    $('savePinBtn').addEventListener('click', async () => {
      const err = $('pinSetupError');
      err.hidden = true;
      const p1 = $('newPin1').value.trim();
      const p2 = $('newPin2').value.trim();
      if (!/^\d{4,6}$/.test(p1)) {
        err.textContent = t('pinInvalid');
        err.hidden = false;
        return;
      }
      if (p1 !== p2) {
        err.textContent = t('pinMismatch');
        err.hidden = false;
        return;
      }
      pinMeta = await hashPin(p1);
      pinMeta.len = p1.length;
      safeSet(KEY_PIN, JSON.stringify(pinMeta));
      $('newPin1').value = '';
      $('newPin2').value = '';
      $('pinDialog').close();
      renderBanners();
      showToast(t('pinSaved'));
    });
    $('pinLockNowBtn').addEventListener('click', () => {
      $('pinDialog').close();
      showLockScreen();
    });
    $('removePinBtn').addEventListener('click', () => {
      pinMeta = null;
      safeRemove(KEY_PIN);
      $('pinDialog').close();
      renderBanners();
      showToast(t('pinRemoved'));
    });
    $('forgotPinBtn').addEventListener('click', () => {
      openWipeDialog();
    });

    // Wipe confirmation
    $('wipeAckCheckbox').addEventListener('change', e => {
      $('confirmWipeBtn').disabled = !e.target.checked;
    });
    $('confirmWipeBtn').addEventListener('click', performFullWipe);

    // Keyboard shortcuts (? to open Help, Esc closes dialogs, digits on lock screen)
    document.addEventListener('keydown', e => {
      if (!$('lockScreen').hidden) {
        if (/^\d$/.test(e.key)) handlePinKey(e.key);
        else if (e.key === 'Backspace') handlePinKey('⌫');
        else if (e.key === 'Enter') handlePinKey('✓');
        return;
      }
      const tag = document.activeElement?.tagName;
      if (e.key === '?' && !e.ctrlKey && !e.metaKey && !e.altKey &&
          tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT') {
        e.preventDefault();
        $('helpDialog').showModal();
      }
    });

    // Auto-lock when returning after > 2 minutes in background
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') {
        hiddenAt = Date.now();
      } else if (pinMeta && hiddenAt && Date.now() - hiddenAt > 120000) {
        showLockScreen();
      }
    });

    // Global safety net
    window.addEventListener('error', () => {
      const b = $('errorBanner');
      if (b) b.hidden = false;
    });
    window.addEventListener('unhandledrejection', () => {
      const b = $('errorBanner');
      if (b) b.hidden = false;
    });
  }

  function boot() {
    const now = new Date();
    viewYear = now.getFullYear();
    viewMonth = now.getMonth();
    selectedDate = todayKey();
    loadAll();
    initPinKeypad();
    initLanguageSelect();
    bindEvents();
    if (pinMeta) showLockScreen();
  }

  boot();
})();
