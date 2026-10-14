/* Quaderno d'Inglese V16.32-G — build PERSONALE con AI Groq/DeepSeek (non store) */
(function () {
  'use strict';

  const STORAGE = {
    settings: 'quaderno_v16_settings',
    vocab: 'quaderno_v16_vocab',
    theme: 'quaderno_v16_theme',
    oxfordCache: 'quaderno_v16_oxford_cache',
    stats: 'quaderno_v16_stats',
    dlgProgress: 'quaderno_v16_dlg_progress'
  };

  // ─── State ───────────────────────────────────────────────
  let talkHistory = [];
  let correctStreak = 0;
  let vocab = loadVocab();
  let oxfordIdx = 0;
  let oxfordFiltered = [];
  let currentRtSentence = '';
  let rtUsed = [];
  let dialogueState = null; // { pack, lineIndex }
  let listenPackId = null; // null = frasi del livello; id pack = tema
  let listenIndex = 0;
  let listenLevelFilter = 'A1';
  let currentListenItem = null; // {en, it}
  let writePromptIndex = 0;
  let writeLevelFilter = 'A1';

  // ─── Utils ───────────────────────────────────────────────
  const $ = (sel, el = document) => el.querySelector(sel);
  const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const escapeHtml = (s) => {
    const d = document.createElement('div');
    d.textContent = s == null ? '' : String(s);
    return d.innerHTML;
  };

  function loadJSON(k, fallback) {
    try {
      const v = localStorage.getItem(k);
      return v ? JSON.parse(v) : fallback;
    } catch {
      return fallback;
    }
  }
  function saveJSON(k, v) {
    try {
      localStorage.setItem(k, JSON.stringify(v));
    } catch (_) {}
  }

  function loadStats() {
    return loadJSON(STORAGE.stats, {
      minutes: 0,
      sessions: 0,
      talkTurns: 0,
      rtDone: 0,
      lastDay: '',
      streak: 0,
      days: {}
    });
  }

  /** Minuti interi da aggiungere; aggiorna streak e giorni. */
  function touchStudy(minutes, kind) {
    const add = Math.max(0, Number(minutes) || 0);
    const s = loadStats();
    const day = new Date().toISOString().slice(0, 10);
    if (s.lastDay && s.lastDay !== day) {
      const prev = new Date(s.lastDay + 'T12:00:00');
      const cur = new Date(day + 'T12:00:00');
      const diff = Math.round((cur - prev) / 86400000);
      s.streak = diff === 1 ? (s.streak || 0) + 1 : 1;
    } else if (!s.lastDay) {
      s.streak = 1;
    }
    s.lastDay = day;
    if (add > 0) {
      s.minutes = (s.minutes || 0) + add;
      s.days = s.days || {};
      s.days[day] = (s.days[day] || 0) + add;
    } else if (kind) {
      // solo contatori attività, senza gonfiare i minuti
      s.days = s.days || {};
      if (s.days[day] == null) s.days[day] = 0;
    }
    if (kind === 'session') s.sessions = (s.sessions || 0) + 1;
    if (kind === 'talk') s.talkTurns = (s.talkTurns || 0) + 1;
    if (kind === 'rt') s.rtDone = (s.rtDone || 0) + 1;
    if (kind === 'write') s.writeDone = (s.writeDone || 0) + 1;
    if (kind === 'course') s.courseDone = (s.courseDone || 0) + 1;
    saveJSON(STORAGE.stats, s);
    return s;
  }

  // ─── Tempo di studio reale (sessione in primo piano) ─────
  let studyTickTimer = null;
  let studySegmentStart = 0; // performance.now() when segment started
  let studyPendingMs = 0; // accumulated ms not yet flushed as full minutes
  let studyScreenActive = false;

  function isStudyScreen(name) {
    return name === 'talk' || name === 'repeat' || name === 'learn' || name === 'course' || name === 'tutor' || name === 'words';
  }

  function flushStudyTime(forceHomeUpdate) {
    if (studySegmentStart) {
      studyPendingMs += Math.max(0, performance.now() - studySegmentStart);
      studySegmentStart = studyScreenActive && !document.hidden ? performance.now() : 0;
    }
    const wholeMin = Math.floor(studyPendingMs / 60000);
    if (wholeMin > 0) {
      studyPendingMs -= wholeMin * 60000;
      touchStudy(wholeMin, 'session');
      if (forceHomeUpdate !== false) {
        try {
          if ($('.screen.active')?.dataset?.screen === 'home') updateHome();
        } catch (_) {}
      }
    }
  }

  function startStudyClock() {
    studyScreenActive = true;
    if (!studySegmentStart && !document.hidden) {
      studySegmentStart = performance.now();
    }
    if (!studyTickTimer) {
      studyTickTimer = setInterval(() => flushStudyTime(true), 15000);
    }
  }

  function stopStudyClock() {
    flushStudyTime(true);
    studyScreenActive = false;
    studySegmentStart = 0;
  }

  function onStudyVisibility() {
    if (document.hidden) {
      flushStudyTime(false);
      studySegmentStart = 0;
    } else if (studyScreenActive) {
      studySegmentStart = performance.now();
    }
  }

  function useGeminiAi() {
    const g = window.QuadernoGemini;
    // Build privata: se c'è la key, usa sempre Gemini
    return !!(g && g.hasKey());
  }

  function getLevel() {
    return $('#level')?.value || 'A1';
  }
  function getTopic() {
    return ($('#topic')?.value || '').trim();
  }
  function autoSpeak() {
    return $('#autoSpeak')?.checked !== false;
  }
  function speechRate() {
    return parseFloat($('#speechRate')?.value) || 0.95;
  }

  // ─── Theme ───────────────────────────────────────────────
  function applyTheme(t) {
    document.documentElement.setAttribute('data-theme', t);
    const meta = $('#themeColorMeta');
    if (meta) meta.content = t === 'light' ? '#f0f4f8' : '#0b1220';
    localStorage.setItem(STORAGE.theme, t);
  }
  function initTheme() {
    const saved = localStorage.getItem(STORAGE.theme) || 'dark';
    applyTheme(saved);
  }

  // ─── Navigation ──────────────────────────────────────────

  function writePromptsForLevel(level) {
    const lv = level || writeLevelFilter || 'A1';
    return (window.WRITE_PROMPTS || []).filter(
      (p) => String(p.level || 'A1').toUpperCase() === String(lv).toUpperCase()
    );
  }

  function initWriteLevelChips() {
    const row = $('#writeLevelChips');
    if (!row || row.dataset.ready) return;
    row.querySelectorAll('[data-wlevel]').forEach((b) => {
      b.addEventListener('click', () => {
        writeLevelFilter = b.dataset.wlevel || 'A1';
        row.querySelectorAll('.chip').forEach((c) => c.classList.remove('active'));
        b.classList.add('active');
        writePromptIndex = 0;
        const chips = $('#writeChips');
        if (chips) delete chips.dataset.ready;
        initWritePanel();
      });
    });
    row.dataset.ready = '1';
  }

  function initWritePanel() {
    initWriteLevelChips();
    const chips = $('#writeChips');
    if (!chips) return;
    const prompts = writePromptsForLevel(writeLevelFilter);
    chips.innerHTML = '';
    if (!prompts.length) {
      chips.innerHTML = '<span class="hint">Nessun tema per questo livello.</span>';
      if ($('#writeTitle')) $('#writeTitle').textContent = '—';
      if ($('#writePrompt')) $('#writePrompt').textContent = 'Scegli un altro livello.';
      return;
    }
    prompts.forEach((p, idx) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'chip' + (idx === writePromptIndex ? ' active' : '');
      b.textContent = p.title;
      b.addEventListener('click', () => {
        writePromptIndex = idx;
        chips.querySelectorAll('.chip').forEach((c) => c.classList.remove('active'));
        b.classList.add('active');
        loadWritePrompt();
      });
      chips.appendChild(b);
    });
    chips.dataset.ready = '1';
    if (writePromptIndex >= prompts.length) writePromptIndex = 0;
    loadWritePrompt();
  }

  function loadWritePrompt() {
    const prompts = writePromptsForLevel(writeLevelFilter);
    if (!prompts.length) return;
    writePromptIndex = writePromptIndex % prompts.length;
    const p = prompts[writePromptIndex];
    if ($('#writeLevel')) $('#writeLevel').textContent = p.level || writeLevelFilter;
    if ($('#writeTitle')) $('#writeTitle').textContent = p.title || '';
    if ($('#writePrompt')) $('#writePrompt').textContent = p.prompt_it || '';
    const tips = $('#writeTips');
    if (tips) {
      tips.innerHTML = '<p class="label">Consigli</p><ul>' +
        (p.tips || []).map((t) => '<li>' + t + '</li>').join('') + '</ul>';
    }
    if ($('#writeInput')) $('#writeInput').value = '';
    const fb = $('#writeFeedback');
    if (fb) { fb.hidden = true; fb.innerHTML = ''; }
    const chips = $('#writeChips');
    if (chips) {
      chips.querySelectorAll('.chip').forEach((c, i) => {
        c.classList.toggle('active', i === writePromptIndex);
      });
    }
  }

  function offlineWriteFeedback(p, text) {
    const raw = String(text || '').trim();
    const lower = raw.toLowerCase();
    const words = lower
      .replace(/[^\w\s']/g, ' ')
      .split(/\s+/)
      .filter(Boolean);
    const keys = (p.keywords || []).map((k) => String(k).toLowerCase());
    const exampleWords = String(p.example || '')
      .toLowerCase()
      .replace(/[^\w\s']/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length > 2);

    // Keyword hits (phrase keywords too, e.g. "would like")
    const hit = [];
    const miss = [];
    keys.forEach((k) => {
      if (!k) return;
      if (lower.includes(k) || words.some((w) => softMatch(w, k) || (k.includes(' ') && lower.includes(k)))) {
        hit.push(k);
      } else {
        // soft: any keyword token present
        const parts = k.split(/\s+/);
        if (parts.length > 1 && parts.every((pt) => words.some((w) => softMatch(w, pt) || w.includes(pt)))) {
          hit.push(k);
        } else {
          miss.push(k);
        }
      }
    });

    // Overlap with example (content words)
    const stop = new Set([
      'the', 'a', 'an', 'to', 'of', 'and', 'or', 'in', 'on', 'at', 'is', 'are', 'am',
      'i', 'you', 'he', 'she', 'it', 'we', 'they', 'my', 'your', 'for', 'with', 'from'
    ]);
    const exContent = exampleWords.filter((w) => !stop.has(w));
    let overlap = 0;
    exContent.forEach((w) => {
      if (words.some((x) => softMatch(x, w) || x.includes(w) || w.includes(x))) overlap++;
    });
    const overlapRatio = exContent.length ? overlap / exContent.length : 0;

    // Structure signals
    const sentences = raw.split(/[.!?]+/).filter((s) => s.trim().length > 2);
    const hasCapital = /[A-Z]/.test(raw);
    const hasEndPunct = /[.!?]\s*$/.test(raw);
    const wordCount = words.length;
    let structPts = 0;
    if (wordCount >= 4) structPts += 10;
    if (wordCount >= 10) structPts += 10;
    if (wordCount >= 20) structPts += 5;
    if (sentences.length >= 2) structPts += 10;
    if (hasCapital) structPts += 5;
    if (hasEndPunct) structPts += 5;

    const keyRatio = keys.length ? hit.length / keys.length : 0.5;
    // Weighted score: keywords 55%, example overlap 25%, structure 20%
    let score = Math.round(keyRatio * 55 + overlapRatio * 25 + Math.min(structPts, 20));
    score = Math.max(5, Math.min(100, score));

    // Very short answers cap
    if (wordCount < 3) score = Math.min(score, 25);
    if (wordCount < 6 && keys.length >= 4) score = Math.min(score, 45);

    let msg = '';
    if (score >= 75) msg = 'Ottimo: hai coperto bene il tema. Confronta comunque l’esempio per arricchire il lessico.';
    else if (score >= 50) msg = 'Buon inizio. Aggiungi qualche struttura dai consigli e allunga un po’ il testo.';
    else if (score >= 30) msg = 'Parziale: rileggi i consigli, usa più parole chiave e guarda l’esempio modello.';
    else msg = 'Troppo breve o fuori tema. Usa i consigli sotto e prova a scrivere 3–5 frasi.';

    const badge = score >= 75 ? 'ok' : score >= 50 ? 'mid' : 'low';

    let tipsHtml = '';
    if (miss.length) {
      tipsHtml +=
        '<div class="wf-section"><span class="wf-label">Da provare</span><ul class="wf-tips">' +
        miss
          .slice(0, 4)
          .map((k) => '<li>Inserisci qualcosa con <strong>' + escapeHtml(k) + '</strong></li>')
          .join('') +
        '</ul></div>';
    }
    if (wordCount < 8) {
      tipsHtml +=
        '<div class="wf-section"><span class="wf-label">Lunghezza</span><p class="wf-msg">Scrivi almeno 2–3 frasi complete (soggetto + verbo).</p></div>';
    }

    return (
      '<div class="wf-card">' +
      '<div class="wf-badge ' + badge + '">Offline · ' + score + '%</div>' +
      '<p class="wf-msg">' + msg + '</p>' +
      (hit.length
        ? '<p class="wf-keys">Hai usato: <strong>' + hit.map(escapeHtml).join(', ') + '</strong></p>'
        : '') +
      tipsHtml +
      '<div class="wf-section"><span class="wf-label">Esempio modello</span>' +
      '<div class="wf-example">' +
      escapeHtml(p.example || '') +
      '</div></div>' +
      '<p class="wf-hint">Non deve essere identico: confronta idee e strutture.</p>' +
      '</div>'
    );
  }

  async function checkWriting() {
    const prompts = writePromptsForLevel(writeLevelFilter);
    const p = prompts[writePromptIndex];
    if (!p) return;
    const text = ($('#writeInput')?.value || '').trim();
    const fb = $('#writeFeedback');
    if (!fb) return;
    if (!text) {
      fb.hidden = false;
      fb.innerHTML = '<p class="warn">Scrivi almeno una frase in inglese.</p>';
      return;
    }
    fb.hidden = false;
    fb.innerHTML = offlineWriteFeedback(p, text);
    touchStudy(0, 'write');

    if (!useGeminiAi()) return;
    const g = window.QuadernoGemini;
    fb.innerHTML =
      offlineWriteFeedback(p, text) +
      '<p class="hint">🤖 Correzione AI in corso…</p>';
    try {
      const system =
        'Sei un insegnante di inglese per studenti italiani. ' +
        'Correggi il testo in modo chiaro e gentile. ' +
        'Rispondi SOLO JSON valido: ' +
        '{"score":0-100,"corrected":"versione corretta EN","translation":"traduzione IT",' +
        '"tips":["..."],"praise":"frase breve in italiano"}. Niente markdown.';
      const userMsg =
        'Tema: ' + (p.title || '') + '\n' +
        'Consegna (IT): ' + (p.prompt_it || '') + '\n' +
        'Testo studente (EN):\n' + text + '\n' +
        'Esempio:\n' + (p.example || '');
      const data = await g.callGemini(system, userMsg, []);
      const score = data.score != null ? data.score : '';
      const corrected = data.corrected || data.sentence || '';
      const translation = data.translation || data.italian || '';
      const tips = Array.isArray(data.tips) ? data.tips : [];
      const praise = data.praise || '';
      fb.innerHTML =
        offlineWriteFeedback(p, text) +
        '<div class="wf-card" style="margin-top:12px">' +
        '<div class="wf-badge ok">Correzione AI' +
        (score !== '' ? ' · ' + score + '/100' : '') +
        '</div>' +
        (praise ? '<p class="wf-msg">' + escapeHtml(String(praise)) + '</p>' : '') +
        (corrected
          ? '<div class="wf-section"><span class="wf-label">Versione corretta (EN)</span>' +
            '<div class="wf-example">' + escapeHtml(String(corrected)) + '</div></div>'
          : '') +
        (translation
          ? '<div class="wf-section"><span class="wf-label">IT</span>' +
            '<div class="wf-example">' + escapeHtml(String(translation)) + '</div></div>'
          : '') +
        (tips.length
          ? '<div class="wf-section"><span class="wf-label">Consigli AI</span><ul>' +
            tips.map((x) => '<li>' + escapeHtml(String(x)) + '</li>').join('') +
            '</ul></div>'
          : '') +
        '</div>';
    } catch (e) {
      fb.innerHTML =
        offlineWriteFeedback(p, text) +
        '<p class="warn">🤖 ' + escapeHtml(g.friendlyError(e.message)) + '</p>';
    }
  }



  function showScreen(name) {
    // write is a learn tab, not a screen
    if (name === 'write') {
      name = 'learn';
      setTimeout(() => {
        const wb = Array.from(document.querySelectorAll('#learnTabs .seg')).find((x) => x.dataset.mode === 'write');
        if (wb) wb.click();
      }, 30);
    }
    $$('.screen').forEach((s) => s.classList.toggle('active', s.dataset.screen === name));
    $$('#bottomNav button').forEach((b) =>
      b.classList.toggle('active', b.dataset.screen === name)
    );
    if (name !== 'learn') clearOxfordAuto();
    if (name === 'learn') renderVocabList();
    if (name === 'home') {
      flushStudyTime(false);
      updateHome();
    }
    if (name === 'course') renderCourseList();
    if (name === 'words') {
      try { window.QuadernoWords && window.QuadernoWords.render(); } catch (e) { console.warn(e); }
    }
    if (name === 'repeat') {
      try { initListenChips(); } catch (_) {}
    }
    if (name === 'tutor') {
      try { initTutorPanel(); } catch (e) { console.warn(e); }
    }
    // conteggio minuti: tempo reale sulle schermate di studio
    if (isStudyScreen(name)) startStudyClock();
    else stopStudyClock();
  }

  // ─── Speech (TTS nativo Android + fallback Web Speech) ───
  function nativeTTS() {
    const C = window.Capacitor;
    if (C && C.isNativePlatform && C.isNativePlatform()) {
      return (C.Plugins && C.Plugins.TextToSpeech) || null;
    }
    return null;
  }
  let ttsToken = 0;
  function ttsStop() {
    ttsToken++;
    const P = nativeTTS();
    if (P) {
      try { P.stop(); } catch (_) {}
    }
    if ('speechSynthesis' in window) {
      try { speechSynthesis.cancel(); } catch (_) {}
    }
  }
  function ttsAvailable() {
    return !!nativeTTS() || 'speechSynthesis' in window;
  }

  let voiceEn = null;
  let voicePref = ''; // voce inglese scelta dall'utente ('' = automatica)
  let nativeVoices = []; // elenco voci del motore nativo Android
  function refreshVoices() {
    if (!('speechSynthesis' in window)) return;
    const voices = speechSynthesis.getVoices();
    voiceEn =
      (voicePref && voices.find((v) => (v.voiceURI || v.name) === voicePref)) ||
      voices.find((v) => /^en/i.test(v.lang) && /google|natural|neural|microsoft/i.test(v.name)) ||
      voices.find((v) => /^en/i.test(v.lang)) ||
      null;
  }
  if ('speechSynthesis' in window) {
    refreshVoices();
    speechSynthesis.onvoiceschanged = refreshVoices;
  }

  /** Pronuncia un testo; ritorna una Promise che si risolve a fine lettura. */
  function utter(text, lang, rate) {
    const P = nativeTTS();
    if (P) {
      const opts = {
        text: String(text),
        lang: lang || 'en-US',
        rate: rate || 1,
        pitch: 1,
        volume: 1,
        category: 'ambient',
        queueStrategy: 0
      };
      if (voicePref && /^en/i.test(opts.lang)) {
        const idx = nativeVoices.findIndex((v) => (v.voiceURI || v.name) === voicePref);
        if (idx >= 0) opts.voice = idx;
      }
      return P.speak(opts).catch((e) => {
        console.warn('TTS nativo:', e);
      });
    }
    return new Promise((resolve) => {
      if (!('speechSynthesis' in window)) return resolve();
      const u = new SpeechSynthesisUtterance(String(text));
      u.lang = lang || 'en-US';
      u.rate = rate || 1;
      if (voiceEn && /^en/i.test(u.lang)) u.voice = voiceEn;
      u.onend = () => resolve();
      u.onerror = () => resolve();
      speechSynthesis.speak(u);
    });
  }

  function speak(text, lang = 'en-US', rateMul = 1) {
    if (!text || !ttsAvailable()) return;
    ttsStop();
    utter(text, lang, speechRate() * rateMul);
  }

  /** Pronuncia in sequenza senza cancellare le successive. items: [{text, lang}] */
  function speakSequence(items, onDone) {
    if (!ttsAvailable()) {
      if (onDone) setTimeout(onDone, 400);
      return;
    }
    ttsStop();
    const list = (items || []).filter((x) => x && x.text && String(x.text).trim());
    if (!list.length) {
      if (onDone) onDone();
      return;
    }
    const token = ttsToken;
    (async () => {
      for (const item of list) {
        if (token !== ttsToken) return;
        const lang = item.lang || 'en-US';
        const rate = speechRate() * (/^it/i.test(lang) ? 0.95 : 1);
        await utter(String(item.text).trim(), lang, rate);
        if (token !== ttsToken) return;
        await sleep(item.pauseAfter || 350);
      }
      if (token === ttsToken && onDone) onDone();
    })();
  }

  async function loadVoiceList() {
    const sel = $('#voiceSelect');
    if (!sel) return;
    let list = [];
    try {
      const P = nativeTTS();
      if (P) {
        const r = await P.getSupportedVoices();
        nativeVoices = (r && r.voices) || [];
        list = nativeVoices.filter((v) => /^en/i.test(v.lang));
      } else if ('speechSynthesis' in window) {
        list = speechSynthesis.getVoices().filter((v) => /^en/i.test(v.lang));
      }
    } catch (e) {
      console.warn('Elenco voci:', e);
    }
    sel.innerHTML = '';
    const auto = document.createElement('option');
    auto.value = '';
    auto.textContent = 'Automatica';
    sel.appendChild(auto);
    list.forEach((v) => {
      const o = document.createElement('option');
      o.value = v.voiceURI || v.name;
      o.textContent = v.name + ' (' + v.lang + ')';
      sel.appendChild(o);
    });
    sel.value = voicePref;
    if (sel.value !== voicePref) sel.value = '';
  }

  async function testVoice() {
    const st = $('#voiceStatus');
    const say = (t, err) => {
      if (!st) return;
      st.textContent = t;
      st.style.color = err ? 'var(--danger)' : '';
    };
    if (!ttsAvailable()) {
      say('Questo dispositivo non ha la sintesi vocale.', true);
      return;
    }
    const P = nativeTTS();
    if (P) {
      try {
        const l = await P.getSupportedLanguages();
        const langs = (l && l.languages) || [];
        if (!langs.length) {
          say('Nessun motore vocale attivo. Su Android: Impostazioni \u2192 Sintesi vocale, e scegli \u00abServizi vocali di Google\u00bb.', true);
          return;
        }
        const missing = [];
        if (!langs.some((x) => /^en/i.test(x))) missing.push('inglese');
        if (!langs.some((x) => /^it/i.test(x))) missing.push('italiano');
        if (missing.length) {
          say('Manca la lingua: ' + missing.join(' e ') + '. Scaricala dalle impostazioni di Sintesi vocale.', true);
        } else {
          say('Motore vocale ok. Ascolta\u2026');
        }
      } catch (e) {
        say('Non riesco a interrogare il motore vocale.', true);
      }
      loadVoiceList();
    } else {
      say('Ascolta\u2026');
    }
    speakSequence([
      { text: 'Hello! This is your English voice.', lang: 'en-US', pauseAfter: 400 },
      { text: 'Ciao! Questa \u00e8 la voce italiana.', lang: 'it-IT' }
    ]);
  }

  function speakOxfordPair(enWord, itText, onDone) {
    const it = String(itText || '')
      .replace(/^\(+|\)+$/g, '')
      .replace(/^(nessuna|traduzione).*/i, '')
      .trim();
    const items = [{ text: enWord, lang: 'en-US', pauseAfter: 450 }];
    if (it && it !== '…' && it !== '—' && !it.startsWith('(')) {
      // prendi solo la prima traduzione se multiple (slash)
      const firstIt = it.split('/')[0].split('·')[0].trim();
      if (firstIt) items.push({ text: firstIt, lang: 'it-IT', pauseAfter: 200 });
    }
    speakSequence(items, onDone);
  }

  function friendlyError(msg) {
    const m = String(msg || '');
    if (m.length > 160) return 'Si è verificato un errore. Riprova.';
    return m || 'Operazione non riuscita.';
  }

  // ─── Vocab / SRS ─────────────────────────────────────────
  function loadVocab() {
    return loadJSON(STORAGE.vocab, []);
  }
  function saveVocab() {
    saveJSON(STORAGE.vocab, vocab);
    updateHome();
  }

  function addVocab(word, translation, note, source) {
    word = String(word || '').trim();
    if (!word) return;
    const existing = vocab.find((v) => v.word.toLowerCase() === word.toLowerCase());
    if (existing) {
      if (translation) existing.translation = translation;
      if (note) existing.note = note;
      saveVocab();
      return;
    }
    vocab.unshift({
      id: 'v' + Date.now(),
      word,
      translation: translation || '',
      note: note || '',
      source: source || '',
      interval: 0,
      repetitions: 0,
      easiness: 2.5,
      due: Date.now()
    });
    saveVocab();
  }

  function dueCards() {
    const now = Date.now();
    return vocab
      .filter((v) => !v.due || v.due <= now)
      .sort((a, b) => {
        // prima le più in ritardo, poi meno ripetizioni, poi ordine alfabetico
        const da = a.due || 0;
        const db = b.due || 0;
        if (da !== db) return da - db;
        const ra = a.repetitions || 0;
        const rb = b.repetitions || 0;
        if (ra !== rb) return ra - rb;
        return String(a.word || '').localeCompare(String(b.word || ''), 'en');
      });
  }

  function rateCard(card, quality) {
    // SM-2 simplified
    let { easiness, interval, repetitions } = card;
    if (quality < 3) {
      repetitions = 0;
      interval = 0;
    } else {
      if (repetitions === 0) interval = 1;
      else if (repetitions === 1) interval = 3;
      else interval = Math.round(interval * easiness);
      repetitions += 1;
    }
    easiness = Math.max(1.3, easiness + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02)));
    card.easiness = easiness;
    card.interval = interval;
    card.repetitions = repetitions;
    card.due = Date.now() + interval * 24 * 60 * 60 * 1000;
    saveVocab();
  }

  // ─── Home ────────────────────────────────────────────────
  function updateHome() {
    try { updateReviewUI(); } catch (_) {}
    flushStudyTime(false);
    const st = loadStats();
    $('#statWords').textContent = vocab.length;
    $('#statDue').textContent = dueCards().length;
    const streakEl = $('#statStreak');
    if (streakEl) streakEl.textContent = st.streak || 0;
    const m = $('#statMinutes');
    if (m) m.textContent = Math.round(st.minutes || 0);
    const cbadge = $('#courseProgressBadge');
    if (cbadge && window.COURSE_A1) {
      const prog = loadCourseProgress();
      const total = window.COURSE_A1.lessons.length;
      const done = Object.keys(prog.done || {}).length;
      cbadge.textContent = done + '/' + total;
    }
    const tip = $('#homeTipText');
    const courseProg = loadCourseProgress();
    const courseTotal = (window.COURSE_A1 && window.COURSE_A1.lessons) ? window.COURSE_A1.lessons.length : 0;
    const courseDone = courseTotal ? Object.keys(courseProg.done || {}).length : 0;
    const homeCourseSub = $('#homeCourseSub');
    if (homeCourseSub && courseTotal) {
      homeCourseSub.textContent =
        courseDone >= courseTotal
          ? 'Completato · puoi ripetere'
          : courseDone + '/' + courseTotal + ' lezioni · continua';
    }
    try { updateKeyStatus(); } catch (_) {}
    const wsub = $('#homeWordsSub');
    if (wsub && window.QuadernoWords) {
      try {
        const ws = window.QuadernoWords.stats();
        wsub.textContent = ws.learned + ' imparate' + (ws.due ? ' · ' + ws.due + ' da ripassare' : ' · lezioni a esercizi');
      } catch (_) {}
    }
    if (courseDone < courseTotal) {
      tip.textContent = `Corso: ${courseDone}/${courseTotal} lezioni. Tocca la card in alto per continuare.`;
    } else if (dueCards().length > 0) {
      tip.textContent = `Hai ${dueCards().length} parole da ripassare oggi.`;
    } else {
      tip.textContent = 'Corso completato. Prova Oxford, Ripeti o i dialoghi.';
    }
  }

  // ─── Talk (Conversazione) ────────────────────────────────

  function addTalkBubble(role, text, streaming, translation) {
    const empty = $('#talkEmpty');
    if (empty) empty.remove();
    const thread = $('#talkThread');
    const div = document.createElement('div');
    div.className = 'msg ' + (role === 'user' ? 'user' : 'ai') + (streaming ? ' streaming' : '');
    const body = document.createElement('div');
    body.className = 'msg-body';
    body.textContent = text || '';
    div.appendChild(body);
    if (role === 'ai' && translation) {
      const tr = document.createElement('div');
      tr.className = 'msg-it';
      tr.textContent = translation;
      div.appendChild(tr);
    }
    if (role === 'ai' && !streaming) {
      const btn = document.createElement('button');
      btn.className = 'speak';
      btn.type = 'button';
      btn.textContent = '🔊';
      btn.onclick = () => speak(text);
      div.appendChild(btn);
    }
    thread.appendChild(div);
    thread.scrollTop = thread.scrollHeight;
    return div;
  }

  function setTalkBubbleContent(bubble, text, translation) {
    if (!bubble) return;
    let body = bubble.querySelector('.msg-body');
    if (!body) {
      // legacy bubble with only textContent
      body = document.createElement('div');
      body.className = 'msg-body';
      const speakBtn = bubble.querySelector('.speak');
      bubble.textContent = '';
      bubble.appendChild(body);
      if (speakBtn) bubble.appendChild(speakBtn);
    }
    body.textContent = text || '';
    let tr = bubble.querySelector('.msg-it');
    if (translation) {
      if (!tr) {
        tr = document.createElement('div');
        tr.className = 'msg-it';
        const speakBtn = bubble.querySelector('.speak');
        if (speakBtn) bubble.insertBefore(tr, speakBtn);
        else body.after(tr);
      }
      tr.textContent = translation;
      tr.hidden = false;
    } else if (tr) {
      tr.remove();
    }
  }

  function addCorrections(corrections) {
    const thread = $('#talkThread');
    if (!corrections || !corrections.length) {
      const ok = document.createElement('div');
      ok.className = 'all-ok';
      ok.textContent = '✓ Tutto corretto — bravo!';
      thread.appendChild(ok);
      correctStreak++;
    } else {
      correctStreak = 0;
      corrections.forEach((c) => {
        const block = document.createElement('div');
        block.className = 'correction';
        block.innerHTML =
          '<span class="wrong">' +
          escapeHtml(c.wrong) +
          '</span><span class="right">' +
          escapeHtml(c.right) +
          '</span><div class="why">' +
          escapeHtml(c.why || '') +
          '</div>';
        thread.appendChild(block);
        if (c.right) addVocab(c.right, '', c.why || '', 'conversazione');
      });
    }
    updateHome();
  }

  function setTalkStatus(msg, isError, loading) {
    const el = $('#talkStatus');
    el.classList.toggle('error', !!isError);
    el.innerHTML = '';
    if (loading) {
      const sp = document.createElement('span');
      sp.className = 'spinner';
      el.appendChild(sp);
    }
    if (msg) {
      const t = document.createElement('span');
      t.textContent = msg;
      el.appendChild(t);
    }
  }



  function loadDlgProgress() {
    return loadJSON(STORAGE.dlgProgress, {});
  }
  function saveDlgProgress(p) {
    saveJSON(STORAGE.dlgProgress, p);
  }
  function dlgKey(pack) {
    return String((pack && pack.title) || '').trim().toLowerCase();
  }
  function markDialogueDone(pack) {
    if (!pack) return;
    const p = loadDlgProgress();
    p[dlgKey(pack)] = { done: true, at: Date.now() };
    saveDlgProgress(p);
  }
  function isDialogueDone(pack) {
    return !!(loadDlgProgress()[dlgKey(pack)] || {}).done;
  }

  /** Valutazione offline leggera (locale): confronto con lo hint */
  function offlineScoreUtterance(spoken, expected) {
    const a = normalizeSpeech(spoken);
    const b = normalizeSpeech(expected);
    if (!a || !b) return { pct: 0, ok: false };
    if (a === b) return { pct: 100, ok: true };
    const wa = a.split(' ').filter(Boolean);
    const wb = b.split(' ').filter(Boolean);
    if (!wb.length) return { pct: 0, ok: false };
    let hit = 0;
    wb.forEach((w) => {
      if (wa.includes(w) || wa.some((x) => softMatch(x, w))) hit++;
    });
    const pct = Math.round((hit / wb.length) * 100);
    return { pct, ok: pct >= 55 };
  }

  function showDialogueFeedback(spoken, expected) {
    const thread = $('#talkThread');
    if (!thread) return;
    const { pct, ok } = offlineScoreUtterance(spoken, expected);
    const box = document.createElement('div');
    box.className = 'dlg-feedback ' + (ok ? 'ok' : 'mid');
    const it = (window.DIALOGUE_IT || {})[expected] || '';
    box.innerHTML =
      '<div class="dlg-fb-score">' +
      (ok ? '✓' : '·') +
      ' Somiglianza ~' +
      pct +
      '%</div>' +
      '<div class="dlg-fb-exp"><span class="k">Modello</span> ' +
      escapeHtml(expected) +
      '</div>' +
      (it ? '<div class="dlg-fb-it">' + escapeHtml(it) + '</div>' : '') +
      '<div class="dlg-fb-hint">Non deve essere identico: l\'importante è farsi capire.</div>';
    thread.appendChild(box);
    thread.scrollTop = thread.scrollHeight;
    // Gemini: spiega differenza se key presente
    if (useGeminiAi() && spoken && expected) {
      geminiDialogueDiff(spoken, expected, thread).catch(() => {});
    }
  }

  async function geminiDialogueDiff(spoken, expected, thread) {
    const g = window.QuadernoGemini;
    if (!g) return;
    const pending = document.createElement('div');
    pending.className = 'dlg-feedback ai-extra';
    pending.textContent = '🤖 Analisi AI…';
    thread.appendChild(pending);
    thread.scrollTop = thread.scrollHeight;
    try {
      const system =
        'Sei un tutor di inglese per italiani. Confronti la risposta dello studente con la frase modello dello script. ' +
        'Rispondi in italiano, max 80 parole. Se è accettabile (anche se diversa) dillo. ' +
        'Struttura: 1) Verdetto breve 2) Differenza principale 3) Una forma migliore in inglese.';
      const userMsg =
        'Frase modello (EN): ' +
        expected +
        '\nStudente ha detto/scritto: ' +
        spoken;
      const data = await g.callGemini(system, userMsg, []);
      let text = '';
      if (typeof data === 'string') text = data;
      else if (data && data.text) text = data.text;
      else if (data && data.raw) text = data.raw;
      else if (data && data.reply) text = data.reply;
      else text = JSON.stringify(data);
      pending.textContent = '🤖 ' + text;
    } catch (e) {
      pending.textContent = '🤖 ' + (g.friendlyError ? g.friendlyError(e.message) : e.message);
    }
  }

  function allDialoguePacks() {
    const packs = window.DIALOGUE_PACKS || {};
    const out = [];
    for (const level of Object.keys(packs)) {
      (packs[level] || []).forEach((p, i) => {
        out.push({ level, index: i, title: p.title, pack: p });
      });
    }
    return out;
  }

  function pickDialoguePack() {
    const packs = window.DIALOGUE_PACKS || {};
    const level = getLevel();
    let list = packs[level] || packs.A1 || [];
    if (!list.length) list = Object.values(packs).flat();
    if (!list.length) return null;
    return list[Math.floor(Math.random() * list.length)];
  }

  function toggleDialoguePicker() {
    const box = $('#dlgPicker');
    if (!box) return;
    if (!box.hidden) {
      box.hidden = true;
      return;
    }
    renderDialoguePicker();
    box.hidden = false;
  }

  function renderDialoguePicker() {
    const list = $('#dlgPickerList');
    if (!list) return;
    const items = allDialoguePacks();
    if (!items.length) {
      list.innerHTML = '<p class="hint">Nessun dialogo disponibile.</p>';
      return;
    }
    const byLevel = {};
    items.forEach((it) => {
      if (!byLevel[it.level]) byLevel[it.level] = [];
      byLevel[it.level].push(it);
    });
    list.innerHTML = Object.keys(byLevel)
      .sort()
      .map((lv) => {
        const rows = byLevel[lv]
          .map(
            (it) =>
              '<button type="button" class="dlg-pick-btn' +
              (isDialogueDone(it.pack) ? ' done' : '') +
              '" data-level="' +
              escapeHtml(it.level) +
              '" data-index="' +
              it.index +
              '"><span class="dlg-lv">' +
              escapeHtml(lv) +
              '</span><span class="dlg-title">' +
              escapeHtml(it.title) +
              '</span>' +
              (isDialogueDone(it.pack) ? '<span class="dlg-done">✓</span>' : '') +
              '</button>'
          )
          .join('');
        return '<div class="dlg-group"><div class="dlg-group-label">' + escapeHtml(lv) + '</div>' + rows + '</div>';
      })
      .join('');
    list.querySelectorAll('.dlg-pick-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const level = btn.dataset.level;
        const index = parseInt(btn.dataset.index, 10);
        const pack = (window.DIALOGUE_PACKS[level] || [])[index];
        if (pack) startOfflineDialogue(pack);
        const box = $('#dlgPicker');
        if (box) box.hidden = true;
      });
    });
  }

  function startOfflineDialogue(pack) {
    if (!pack) pack = pickDialoguePack();
    if (!pack) {
      setTalkStatus('Nessun dialogo offline disponibile.', true);
      return;
    }
    dialogueState = { pack, lineIndex: 0 };
    const empty = $('#talkEmpty');
    if (empty) empty.remove();
    const thread = $('#talkThread');
    const title = document.createElement('div');
    title.className = 'dlg-hint';
    title.innerHTML =
      '<b>Dialogo offline:</b> ' +
      escapeHtml(pack.title) +
      ' — usa 💡 Risposta per la frase dello script, poi Invia';
    thread.appendChild(title);
    advanceDialogue();
  }


  function dialogueIt(line) {
    if (!line) return '';
    if (line.it || line.translation) return line.it || line.translation;
    const map = window.DIALOGUE_IT || {};
    const t = String(line.text || '').trim();
    return map[t] || map[t.toLowerCase()] || '';
  }

  function advanceDialogue() {
    if (!dialogueState) return;
    const { pack } = dialogueState;
    const thread = $('#talkThread');
    while (dialogueState.lineIndex < pack.lines.length) {
      const line = pack.lines[dialogueState.lineIndex];
      dialogueState.lineIndex++;
      if (line.role === 'ai') {
        addTalkBubble('ai', line.text, false, dialogueIt(line));
        talkHistory.push({ role: 'model', text: line.text });
        if (autoSpeak()) {
          // Voce dialogo: inglese chiaro, un filo più lento
          speak(line.text, 'en-GB');
        }
      } else if (line.role === 'user_hint') {
        // stop and wait for user; store current hint
        dialogueState.currentHint = line.text;
        setTalkStatus('💡 Tocca «Risposta» o Suggerimento per la frase predefinita, poi Invia.');
        return;
      }
    }
    // finished
    const done = document.createElement('div');
    done.className = 'all-ok';
    done.textContent = '✓ Dialogo completato — bravo!';
    thread.appendChild(done);
    try { markDialogueDone(pack); } catch (_) {}
    dialogueState = null;
    setTalkStatus('');
    touchStudy(1, 'talk');
  }

  function showDialogueHint() {
    if (!dialogueState || !dialogueState.currentHint) {
      setTalkStatus('Avvia prima un dialogo (🎬 o 🎲), poi usa 💡 Risposta.', true);
      return;
    }
    $('#talkInput').value = dialogueState.currentHint;
    $('#talkSend').disabled = false;
    autoResize($('#talkInput'));
    setTalkStatus('💡 Risposta predefinita inserita — Invia per continuare.');
  }

  async function sendTalk() {
    const input = $('#talkInput');
    const text = input.value.trim();
    if (!text) return;
    const sendBtn = $('#talkSend');
    sendBtn.disabled = true;
    input.disabled = true;
    addTalkBubble('user', text);
    input.value = '';
    autoResize(input);

    if (dialogueState) {
      talkHistory.push({ role: 'user', text });
      const expected = dialogueState.currentHint || '';
      dialogueState.currentHint = null;
      if (expected) {
        try { showDialogueFeedback(text, expected); } catch (_) {}
      }
      setTalkStatus('⚡ Dialogo guidato');
      sendBtn.disabled = false;
      input.disabled = false;
      input.focus();
      advanceDialogue();
      return;
    }

    // Chat libera con Gemini
    if (!useGeminiAi()) {
      setTalkStatus('Scegli un dialogo (🎬) oppure inserisci la API Key in Impostazioni per la chat libera.', true);
      sendBtn.disabled = false;
      input.disabled = false;
      return;
    }

    const g = window.QuadernoGemini;
    setTalkStatus('🤖 AI…', false);
    const empty = $('#talkEmpty');
    if (empty) empty.remove();
    const bubble = addTalkBubble('ai', '…', true);
    try {
      const level = getLevel();
      const topic = getTopic();
      const system =
        'Sei un tutor di inglese gentile per uno studente italiano di livello ' + level + '. ' +
        (topic ? 'Tema preferito: ' + topic + '. ' : '') +
        'Rispondi in inglese semplice adatto al livello, poi aggiungi una riga "IT:" con traduzione breve. ' +
        'Correggi errori dello studente in modo breve. Max 4 frasi in inglese.';
      talkHistory.push({ role: 'user', text });
      const hist = talkHistory.slice(-12).map((h) => ({
        role: h.role === 'user' ? 'user' : 'model',
        text: h.text
      }));
      const result = await g.callGeminiStream(system, text, hist.slice(0, -1), (acc) => {
        const body = bubble.querySelector('.msg-body');
        if (body) body.textContent = acc;
      });
      let reply = '';
      if (result && result.text) reply = result.text;
      else if (result && result.raw) reply = result.raw;
      else if (typeof result === 'string') reply = result;
      else reply = JSON.stringify(result);
      // se JSON accidentale, usa text field
      if (result && result.reply) reply = result.reply;
      const body = bubble.querySelector('.msg-body');
      if (body) body.textContent = reply;
      bubble.classList.remove('streaming');
      talkHistory.push({ role: 'model', text: reply });
      setTalkStatus('🤖 AI');
      if (autoSpeak()) {
        const enOnly = reply.split(/\nIT:/i)[0].trim();
        speak(enOnly || reply, 'en-GB');
      }
      touchStudy(0, 'talk');
    } catch (e) {
      bubble.classList.remove('streaming');
      const body = bubble.querySelector('.msg-body');
      if (body) body.textContent = '⚠️ ' + g.friendlyError(e.message);
      setTalkStatus(g.friendlyError(e.message), true);
    }
    sendBtn.disabled = false;
    input.disabled = false;
    input.focus();
  }


  // ─── Repeat & Translate ──────────────────────────────────

  function setRtStatus(msg, isError, loading) {
    const el = $('#rtStatus');
    el.classList.toggle('error', !!isError);
    el.innerHTML = '';
    if (loading) {
      const sp = document.createElement('span');
      sp.className = 'spinner';
      el.appendChild(sp);
    }
    if (msg) {
      const t = document.createElement('span');
      t.textContent = msg;
      el.appendChild(t);
    }
  }

  function pickOfflineSentence() {
    const level = listenLevelFilter || getLevel() || 'A1';
    // 1) Preferisci frasi dei temi (LISTEN_PACKS) del livello — hanno IT
    const packs = (window.LISTEN_PACKS || []).filter((p) => packLevelOf(p) === level);
    const packItems = [];
    packs.forEach((p) => {
      (p.items || []).forEach((it) => {
        if (it && it.en) packItems.push({ en: it.en, it: it.it || '', _title: p.title });
      });
    });
    const packAvail = packItems.filter((x) => !rtUsed.includes(x.en));
    const packPool = packAvail.length ? packAvail : packItems;
    if (packPool.length && Math.random() < 0.75) {
      const chosen = packPool[Math.floor(Math.random() * packPool.length)];
      return chosen; // object with en/it
    }

    // 2) SENTENCE_BANK (stringhe EN) — IT via cache/lookup/Gemini
    const bank = window.SENTENCE_BANK || {};
    const diff = parseInt($('#rtDiff')?.value || '3', 10);
    const byLevel = bank[level] || bank.A1 || {};
    const keys = Object.keys(byLevel).map(Number).sort((a, b) => a - b);
    let pool = [];
    if (keys.length) {
      let best = keys[0];
      for (const k of keys) {
        if (Math.abs(k - diff) < Math.abs(best - diff)) best = k;
      }
      pool = byLevel[best] || [];
      if (!pool.length) pool = Object.values(byLevel).flat();
    }
    if (!pool.length) {
      const a1 = bank.A1 || {};
      pool = Object.values(a1).flat();
    }
    const available = pool.filter((s) => !rtUsed.includes(s));
    const list = available.length ? available : pool;
    if (!list.length) {
      if (packPool.length) return packPool[Math.floor(Math.random() * packPool.length)];
      return null;
    }
    return list[Math.floor(Math.random() * list.length)];
  }


  function sentenceItCache() {
    try {
      return JSON.parse(localStorage.getItem('quaderno_sentence_it') || '{}') || {};
    } catch (_) {
      return {};
    }
  }
  function saveSentenceItCache(map) {
    try {
      localStorage.setItem('quaderno_sentence_it', JSON.stringify(map));
    } catch (_) {}
  }

  function lookupSentenceIt(en) {
    const text = String(en || '').trim();
    if (!text) return '';
    if (currentListenItem && currentListenItem.en === text && currentListenItem.it) {
      return currentListenItem.it;
    }
    const cache = sentenceItCache();
    if (cache[text]) return cache[text];
    const norm = text.replace(/[.?!]+$/, '').trim().toLowerCase();
    for (const [k, v] of Object.entries(cache)) {
      if (String(k).replace(/[.?!]+$/, '').trim().toLowerCase() === norm) return v;
    }
    const bankIt = window.SENTENCE_IT || {};
    if (bankIt[text]) return bankIt[text];
    if (!bankIt.__norm) {
      const m = {};
      Object.keys(bankIt).forEach((k) => {
        m[String(k).replace(/[.?!]+$/, '').trim().toLowerCase()] = bankIt[k];
      });
      Object.defineProperty(bankIt, '__norm', { value: m, enumerable: false });
    }
    if (bankIt.__norm[norm]) return bankIt.__norm[norm];
    const dlg = window.DIALOGUE_IT || {};
    if (dlg[text]) return dlg[text];
    for (const [k, v] of Object.entries(dlg)) {
      if (String(k).replace(/[.?!]+$/, '').trim().toLowerCase() === norm) return v;
    }
    const packs = window.LISTEN_PACKS || [];
    for (const pack of packs) {
      for (const it of pack.items || []) {
        if (!it || !it.en) continue;
        if (it.en === text || String(it.en).replace(/[.?!]+$/, '').trim().toLowerCase() === norm) {
          return it.it || '';
        }
      }
    }
    return '';
  }

  async function ensureItalianTranslation(en) {
    const existing = lookupSentenceIt(en);
    if (existing) return existing;
    if (!useGeminiAi()) return '';
    const g = window.QuadernoGemini;
    try {
      const data = await g.callGemini(
        'Traduci in italiano naturale. Rispondi SOLO con la traduzione, senza virgolette né spiegazioni.',
        String(en || '').trim(),
        []
      );
      let it = '';
      if (typeof data === 'string') it = data;
      else if (data && data.text) it = data.text;
      else if (data && data.raw) it = data.raw;
      else if (data && data.translation) it = data.translation;
      else it = '';
      it = String(it || '').trim().split('\n')[0].replace(/^["']|["']$/g, '');
      if (it && en) {
        const cache = sentenceItCache();
        cache[en] = it;
        saveSentenceItCache(cache);
      }
      return it;
    } catch (_) {
      return '';
    }
  }

  function showRtItalian(en, explicitIt) {
    const itEl = $('#rtItTrans');
    if (!itEl) return;
    const it = (explicitIt && String(explicitIt).trim()) || lookupSentenceIt(en);
    if (it) {
      itEl.textContent = it;
      itEl.hidden = false;
      return;
    }
    itEl.textContent = '';
    itEl.hidden = true;
    // Gemini: traduci e mostra
    if (en && useGeminiAi()) {
      itEl.hidden = false;
      itEl.textContent = '…';
      ensureItalianTranslation(en).then((tr) => {
        if (!tr) {
          itEl.textContent = '';
          itEl.hidden = true;
          return;
        }
        // solo se ancora sulla stessa frase
        if (currentRtSentence === en) {
          itEl.textContent = tr;
          itEl.hidden = false;
        }
      });
    }
  }

  function showListenItem(item, packTitle) {
    currentListenItem = item;
    currentRtSentence = item.en;
    if ($('#rtGemOut')) $('#rtGemOut').innerHTML = '';
    $('#rtSentence').textContent = item.en;
    showRtItalian(item.en, item.it);
    if ($('#rtPackLabel')) $('#rtPackLabel').textContent = packTitle || 'Frase';
    $('#rtResult').hidden = true;
    setRtStatus('⚡ Ascolto offline');
    speak(item.en);
  }

  const LISTEN_PACK_LEVEL = {
    cafe: 'A1', shopping: 'A1', weather: 'A1', restaurant: 'A1', home: 'A1',
    supermarket: 'A1', phone: 'A1', sports: 'A1', cinema: 'A1',
    hotel: 'A2', directions: 'A2', train: 'A2', taxi: 'A2', pharmacy: 'A2',
    bank: 'A2', car: 'A2', post: 'A2', library: 'A2', gym: 'A2',
    airport: 'B1', work: 'B1', job: 'B1', social: 'B1', doctor: 'B1',
    emergency: 'B1', travel: 'B1'
  };

  function packLevelOf(pack) {
    if (!pack) return 'A2';
    if (pack.level) return String(pack.level).toUpperCase();
    return LISTEN_PACK_LEVEL[pack.id] || 'A2';
  }

  function packsForListenLevel() {
    const lv = (listenLevelFilter || 'A1').toUpperCase();
    return (window.LISTEN_PACKS || []).filter((p) => packLevelOf(p) === lv);
  }

  function nextListenFromPack() {
    const packs = packsForListenLevel();
    let pack = packs.find((p) => p.id === listenPackId);
    if (!pack && listenPackId) {
      // pack di un altro livello o id sconosciuto
      pack = (window.LISTEN_PACKS || []).find((p) => p.id === listenPackId);
    }
    if (!pack && packs.length && listenPackId === '__themes__') {
      const all = packs.flatMap((p) =>
        (p.items || []).map((it) => ({ ...it, _title: p.title }))
      );
      if (!all.length) return false;
      listenIndex = listenIndex % all.length;
      const item = all[listenIndex++];
      showListenItem(item, (item._title || 'Tema') + ' · ' + listenLevelFilter);
      return true;
    }
    if (!pack || !pack.items?.length) return false;
    listenIndex = listenIndex % pack.items.length;
    showListenItem(pack.items[listenIndex++], pack.title + ' · ' + packLevelOf(pack));
    return true;
  }

  function initListenLevelChips() {
    const row = $('#listenLevelChips');
    if (!row || row.dataset.ready) return;
    row.querySelectorAll('[data-rtlevel]').forEach((b) => {
      b.addEventListener('click', () => {
        listenLevelFilter = b.dataset.rtlevel || 'A1';
        row.querySelectorAll('.chip').forEach((c) => c.classList.remove('active'));
        b.classList.add('active');
        listenPackId = null;
        listenIndex = 0;
        const chips = $('#listenChips');
        if (chips) delete chips.dataset.ready;
        initListenChips();
        generateRtSentence();
      });
    });
    row.dataset.ready = '1';
  }

  function initListenChips() {
    initListenLevelChips();
    const row = $('#listenChips');
    if (!row) return;
    const packs = packsForListenLevel();
    row.innerHTML = '';
    const make = (label, id, active) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'chip' + (active ? ' active' : '');
      b.textContent = label;
      b.addEventListener('click', () => {
        listenPackId = id;
        listenIndex = 0;
        row.querySelectorAll('.chip').forEach((c) => c.classList.remove('active'));
        b.classList.add('active');
        generateRtSentence();
      });
      row.appendChild(b);
    };
    // Frasi del livello (SENTENCE_BANK)
    make('Frasi ' + listenLevelFilter, null, listenPackId == null);
    // Tutti i temi del livello
    if (packs.length) {
      make('Temi ' + listenLevelFilter, '__themes__', listenPackId === '__themes__');
    }
    packs.forEach((p) => {
      make(p.title, p.id, listenPackId === p.id);
    });
    row.dataset.ready = '1';
  }

  async function generateRtSentence() {
    setRtStatus('Carico frase…', false, true);
    $('#rtResult').hidden = true;
    $('#rtSentence').textContent = '…';

    // Tema / pack ascolto (con IT)
    if (listenPackId && listenPackId !== null) {
      if (nextListenFromPack()) return;
    }

    // Frasi del livello da SENTENCE_BANK
    const offline = pickOfflineSentence();
    if (offline) {
      const isObj = offline && typeof offline === 'object';
      const en = isObj ? offline.en : offline;
      const it = isObj ? offline.it : '';
      currentRtSentence = en;
      currentListenItem = isObj && it ? { en, it } : null;
      rtUsed.push(en);
      if (rtUsed.length > 40) rtUsed = rtUsed.slice(-40);
      $('#rtSentence').textContent = en;
      showRtItalian(en, it);
      if ($('#rtPackLabel')) {
        $('#rtPackLabel').textContent = isObj && offline._title
          ? offline._title + ' · ' + (listenLevelFilter || 'A1')
          : 'Frasi ' + (listenLevelFilter || 'A1');
      }
      setRtStatus('⚡ ' + (listenLevelFilter || 'A1'));
      speak(en);
      return;
    }

    // fallback temi del livello
    listenPackId = '__themes__';
    if (nextListenFromPack()) return;

    setRtStatus('Nessuna frase per questo livello.', true);
    $('#rtSentence').textContent = '—';
  }

  function normalizeSpeech(s) {
    return String(s || '')
      .toLowerCase()
      .replace(/[.,!?;:'"¿¡]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  // Piccole correzioni tipiche STT
  function softMatch(a, b) {
    if (a === b) return true;
    const pairs = [
      ['a', 'the'], ['the', 'a'],
      ['its', "it's"], ["it's", 'its'],
      ['there', 'their'], ['their', 'there'],
      ['to', 'two'], ['two', 'to'],
      ['for', 'four'], ['four', 'for']
    ];
    for (const [x, y] of pairs) {
      if ((a === x && b === y) || (a === y && b === x)) return true;
    }
    // prefisso comune (es. lunch/lounge confusione parziale)
    if (a.length >= 4 && b.length >= 4 && (a.startsWith(b.slice(0, 3)) || b.startsWith(a.slice(0, 3))))
      return a.length - b.length <= 2 && b.length - a.length <= 2;
    return false;
  }

  function offlineEvaluate(target, spoken) {
    const a = normalizeSpeech(target).split(' ').filter(Boolean);
    const b = normalizeSpeech(spoken).split(' ').filter(Boolean);
    if (!a.length) return { ok: false, score: 0, feedback: 'Nessuna frase target.' };
    if (normalizeSpeech(target) === normalizeSpeech(spoken)) {
      return { ok: true, score: 1, translation: '(offline)', feedback: 'Perfetto — corrispondenza esatta.' };
    }
    let hits = 0;
    const used = new Set();
    for (const w of b) {
      let found = -1;
      for (let i = 0; i < a.length; i++) {
        if (used.has(i)) continue;
        if (a[i] === w || softMatch(a[i], w)) {
          found = i;
          break;
        }
      }
      if (found >= 0) {
        hits++;
        used.add(found);
      }
    }
    const ratio = hits / a.length;
    // penalità leggera se ordine molto diverso
    let orderBonus = 0;
    let last = -1;
    let ordered = 0;
    for (const w of b) {
      const i = a.findIndex((x, idx) => (x === w || softMatch(x, w)) && idx >= last);
      if (i >= 0) {
        ordered++;
        last = i;
      }
    }
    const orderRatio = b.length ? ordered / Math.max(a.length, b.length) : 0;
    const score = ratio * 0.75 + orderRatio * 0.25;
    const ok = score >= 0.65;
    const pct = Math.round(score * 100);
    return {
      ok,
      score,
      translation: '(valutazione offline ~' + pct + '%)',
      feedback: ok
        ? 'Buona ripetizione offline (' + pct + '%).'
        : 'Riprova offline (' + pct + '%). Controlla le parole mancanti.'
    };
  }

  /** Confronto parola per parola: quali parole del target sono state dette/scritte. */
  function wordFeedback(target, spoken) {
    const tw = String(target || '').trim().split(/\s+/).filter(Boolean);
    const tn = tw.map((w) => normalizeSpeech(w));
    const sn = normalizeSpeech(spoken).split(' ').filter(Boolean);
    const eq = (x, y) => x === y || softMatch(x, y);
    const n = tn.length;
    const m = sn.length;
    const dp = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
    for (let i = n - 1; i >= 0; i--) {
      for (let j = m - 1; j >= 0; j--) {
        dp[i][j] = tn[i] && eq(tn[i], sn[j]) ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
    const ok = new Array(n).fill(false);
    const usedS = new Array(m).fill(false);
    let i = 0;
    let j = 0;
    while (i < n && j < m) {
      if (!tn[i]) { ok[i] = true; i++; continue; }
      if (eq(tn[i], sn[j])) { ok[i] = true; usedS[j] = true; i++; j++; }
      else if (dp[i + 1][j] >= dp[i][j + 1]) i++;
      else j++;
    }
    for (let k = i; k < n; k++) if (!tn[k]) ok[k] = true;
    const extras = sn.filter((_, k) => !usedS[k]);
    const html =
      tw.map((w, k) => '<span class="' + (ok[k] ? 'w-ok' : 'w-miss') + '">' + escapeHtml(w) + '</span>').join(' ') +
      (extras.length ? '<div class="w-extra">In più: ' + escapeHtml(extras.join(' ')) + '</div>' : '');
    return {
      html,
      allOk: ok.every(Boolean) && !extras.length,
      score: n ? ok.filter(Boolean).length / n : 0,
      missing: tw.filter((_, k) => !ok[k])
    };
  }

  // ─── Pronuncia con l'AI (solo su richiesta) ───
  function gemPronPrompt() {
    return (
      'Sei un insegnante di pronuncia inglese per studenti italiani adulti. ' +
      'Lo studente ha letto ad alta voce la frase target; il riconoscimento vocale del telefono ha trascritto ciò che ha capito. ' +
      'Dalle differenze tra target e trascrizione deduci le parole pronunciate male o poco chiare ' +
      '(es. "ship"→"sheep", "think"→"sink", parole mancanti) e spiega come correggerle. ' +
      'Sii onesto e incoraggiante. ' +
      'Rispondi SOLO con JSON valido: {"heard":"la trascrizione",' +
      '"score":numero da 0 a 100,' +
      '"words":[{"w":"parola del target, nello stesso ordine","ok":true o false,"note":"se ok è false: cosa cambiare, in italiano, max 12 parole"}],' +
      '"tip":"un consiglio pratico in italiano, max 2 frasi"}. ' +
      'Se la trascrizione è vuota o non c\u2019entra nulla: score 0 e spiegalo nel tip.'
    );
  }

  function renderGemPron(out, target, data) {
    const score = Math.max(0, Math.min(100, parseInt(data && data.score, 10) || 0));
    const tw = String(target).trim().split(/\s+/);
    const ws = Array.isArray(data && data.words) ? data.words : [];
    let html = '<div class="gem-score' + (score >= 75 ? ' good' : score >= 50 ? ' mid' : ' low') + '">🤖 Pronuncia: ' + score + '/100</div>';
    if (ws.length && ws.length === tw.length) {
      html += '<div class="wordfb">' +
        ws.map((w, i) => '<span class="' + (w && w.ok !== false ? 'w-ok' : 'w-miss') + '">' + escapeHtml(tw[i]) + '</span>').join(' ') + '</div>';
      const notes = ws.map((w, i) => (w && w.ok === false && w.note ? '<li><b>' + escapeHtml(tw[i]) + '</b> — ' + escapeHtml(w.note) + '</li>' : '')).join('');
      if (notes) html += '<ul class="gem-notes">' + notes + '</ul>';
    } else if (data && data.heard) {
      html += '<div class="wordfb">' + wordFeedback(target, data.heard).html + '</div>';
    }
    if (data && data.heard) html += '<div class="gem-heard">Ho sentito: «' + escapeHtml(data.heard) + '»</div>';
    if (data && data.tip) html += '<div class="gem-tip">💡 ' + escapeHtml(data.tip) + '</div>';
    out.innerHTML = html;
  }

  function encodeWav16k(chunks, srcRate) {
    let len = 0;
    chunks.forEach((c) => (len += c.length));
    const all = new Float32Array(len);
    let o = 0;
    chunks.forEach((c) => { all.set(c, o); o += c.length; });
    const target = 16000;
    const ratio = srcRate / target;
    const outLen = Math.max(1, Math.floor(all.length / ratio));
    const pcm = new Int16Array(outLen);
    let sumSq = 0;
    for (let i = 0; i < outLen; i++) {
      const a = Math.floor(i * ratio);
      const b = Math.min(all.length, Math.floor((i + 1) * ratio));
      let acc = 0;
      for (let j = a; j < b; j++) acc += all[j];
      const v = Math.max(-1, Math.min(1, b > a ? acc / (b - a) : 0));
      sumSq += v * v;
      pcm[i] = v < 0 ? v * 0x8000 : v * 0x7fff;
    }
    const buf = new ArrayBuffer(44 + pcm.length * 2);
    const dv = new DataView(buf);
    const wr = (off, str) => { for (let i = 0; i < str.length; i++) dv.setUint8(off + i, str.charCodeAt(i)); };
    wr(0, 'RIFF'); dv.setUint32(4, 36 + pcm.length * 2, true); wr(8, 'WAVE'); wr(12, 'fmt ');
    dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true);
    dv.setUint32(24, target, true); dv.setUint32(28, target * 2, true); dv.setUint16(32, 2, true); dv.setUint16(34, 16, true);
    wr(36, 'data'); dv.setUint32(40, pcm.length * 2, true);
    new Int16Array(buf, 44).set(pcm);
    const bytes = new Uint8Array(buf);
    let bin = '';
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return { mime: 'audio/wav', data: btoa(bin), seconds: pcm.length / target, rms: Math.sqrt(sumSq / outLen) };
  }

  async function startWavRecorder(maxMs, onAutoStop) {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      throw new Error('Registrazione audio non disponibile su questo dispositivo.');
    }
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true }
    });
    const AC = window.AudioContext || window.webkitAudioContext;
    const ctx = new AC();
    try { if (ctx.state === 'suspended') await ctx.resume(); } catch (_) {}
    const srcNode = ctx.createMediaStreamSource(stream);
    const proc = ctx.createScriptProcessor(4096, 1, 1);
    const chunks = [];
    proc.onaudioprocess = (e) => chunks.push(new Float32Array(e.inputBuffer.getChannelData(0)));
    srcNode.connect(proc);
    proc.connect(ctx.destination);
    let stopped = false;
    const timer = setTimeout(() => { if (!stopped && onAutoStop) onAutoStop(); }, maxMs);
    return {
      stop: async () => {
        if (stopped) return null;
        stopped = true;
        clearTimeout(timer);
        try { proc.disconnect(); srcNode.disconnect(); } catch (_) {}
        stream.getTracks().forEach((t) => t.stop());
        const rate = ctx.sampleRate;
        try { await ctx.close(); } catch (_) {}
        return encodeWav16k(chunks, rate);
      }
    };
  }

  async function gemPronEvaluate(btn, out, target, heard) {
    const g = window.QuadernoGemini;
    heard = String(heard || '').trim();
    if (!heard) {
      out.innerHTML = '<div class="hint">Non ho sentito nulla: avvicinati al microfono e riprova.</div>';
      return;
    }
    btn.disabled = true;
    out.innerHTML = '<div class="hint">🤖 L\u2019AI valuta…</div>';
    try {
      const data = await g.callJson(gemPronPrompt(), 'Frase target: "' + target + '"\nTrascrizione: "' + heard + '"');
      if (data && !data.heard) data.heard = heard;
      renderGemPron(out, target, data);
      touchStudy(0, 'rt');
    } catch (e) {
      out.innerHTML = '<div class="hint">⚠️ ' + escapeHtml(g.friendlyError(e.message)) + '</div>';
    }
    btn.disabled = false;
  }

  // Con Groq: registrazione + Whisper (trascrizione letterale). Altrimenti: riconoscimento vocale del telefono.
  let gemRec = null; // { rec, btn, label, whisper }
  async function gemPronounce(btn, out, target) {
    const g = window.QuadernoGemini;
    if (!target || target === '—' || /^Scegli un tema/.test(target)) {
      out.innerHTML = '<div class="hint">Scegli prima una frase.</div>';
      return;
    }
    if (!g || !g.hasKey()) {
      out.innerHTML = '<div class="hint">Serve la API Key in Impostazioni.</div>';
      return;
    }
    if (gemRec && gemRec.btn === btn) {
      // secondo tocco: ferma
      const cur = gemRec;
      if (!cur.whisper) {
        try { cur.rec && cur.rec.stop && cur.rec.stop(); } catch (_) {}
        return;
      }
      gemRec = null;
      btn.classList.remove('recording');
      btn.textContent = cur.label;
      btn.disabled = true;
      let audio = null;
      try { audio = await cur.rec.stop(); } catch (_) {}
      btn.disabled = false;
      if (!audio || audio.seconds < 0.4 || audio.rms < 0.004) {
        out.innerHTML = '<div class="hint">Non ho sentito nulla: avvicinati al microfono e riprova. (Nessuna chiamata all\u2019AI.)</div>';
        return;
      }
      out.innerHTML = '<div class="hint">🤖 Trascrivo…</div>';
      let heard = '';
      try {
        heard = await g.transcribe(audio);
      } catch (e) {
        out.innerHTML = '<div class="hint">⚠️ ' + escapeHtml(g.friendlyError(e.message)) + '</div>';
        return;
      }
      await gemPronEvaluate(btn, out, target, heard);
      return;
    }
    if (gemRec) return; // un'altra registrazione è in corso
    ttsStop();
    const label = btn.textContent;

    if (g.canTranscribe() && navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
      try {
        const rec = await startWavRecorder(12000, () => btn.click());
        gemRec = { rec, btn, label, whisper: true };
        btn.textContent = '⏹ Stop e valuta';
        btn.classList.add('recording');
        out.innerHTML = '<div class="hint">Sto registrando… leggi la frase e tocca Stop (massimo 12 secondi).</div>';
      } catch (e) {
        const denied = e && /denied|NotAllowed|Permission/i.test(String(e.name || '') + String(e.message || ''));
        out.innerHTML =
          '<div class="hint">' +
          escapeHtml(denied ? 'Permesso microfono negato: consentilo dalle impostazioni del telefono.' : (e && e.message) || 'Registrazione non riuscita.') +
          '</div>';
      }
      return;
    }

    if (!speechAvailable()) {
      out.innerHTML = '<div class="hint">Riconoscimento vocale non disponibile su questo dispositivo.</div>';
      return;
    }
    const cur = { rec: null, btn, label, whisper: false };
    const reset = () => {
      if (gemRec === cur) gemRec = null;
      btn.classList.remove('recording');
      btn.textContent = label;
    };
    gemRec = cur;
    btn.textContent = '⏹ Stop';
    btn.classList.add('recording');
    out.innerHTML = '<div class="hint">Ti ascolto… leggi la frase ad alta voce.</div>';
    recTarget = target;
    cur.rec = startRecognition(
      'en-US',
      (heard) => {
        reset();
        gemPronEvaluate(btn, out, target, heard);
      },
      (err) => {
        reset();
        out.innerHTML = '<div class="hint">' + escapeHtml(err || 'Non ho sentito bene: riprova.') + '</div>';
      }
    );
  }

  async function evaluateRt(spoken) {
    setRtStatus('Valuto…', false, true);
    const r = offlineEvaluate(currentRtSentence, spoken);
    $('#rtSaid').textContent = spoken;
    $('#rtTrans').textContent = lookupSentenceIt(currentRtSentence) || '—';
    $('#rtVerdict').textContent = r.ok
      ? '✓ ' + r.feedback
      : '△ ' + r.feedback;
    $('#rtVerdict').style.color = r.ok ? 'var(--ok)' : 'var(--warn)';
    if ($('#rtWordFb')) $('#rtWordFb').innerHTML = wordFeedback(currentRtSentence, spoken).html;
    $('#rtResult').hidden = false;
    setRtStatus('⚡ Valutazione offline');
    if (r.ok) correctStreak++;
    touchStudy(0, 'rt');
    updateHome();
  }

  // ─── Review ──────────────────────────────────────────────
  let currentReview = null;

  function nextReview() {
    const due = dueCards();
    const card = $('#reviewCard');
    const empty = $('#reviewEmpty');
    if (!due.length) {
      currentReview = null;
      $('#reviewWord').textContent = '—';
      $('#reviewMeta').textContent = 'Nessuna parola';
      $('#reviewTrans').hidden = true;
      $('#reviewRevealRow').hidden = false;
      $('#reviewRates').hidden = true;
      empty.style.display = 'block';
      return;
    }
    empty.style.display = 'none';
    currentReview = due[0];
    $('#reviewMeta').textContent =
      (currentReview.source || 'vocab') + ' · 1/' + due.length + ' in coda';
    $('#reviewWord').textContent = currentReview.word;
    $('#reviewTrans').textContent =
      currentReview.translation || currentReview.note || '(nessuna traduzione)';
    $('#reviewTrans').hidden = true;
    $('#reviewRevealRow').hidden = false;
    $('#reviewRates').hidden = true;
  }

  // ─── Oxford ──────────────────────────────────────────────
  function oxfordCards() {
    const data = window.OXFORD_3000;
    if (!data || !Array.isArray(data.cards)) return [];
    return data.cards;
  }

  function filterOxford() {
    const level = $('#oxfordLevel')?.value || 'A1';
    const all = oxfordCards();
    oxfordFiltered =
      level === 'all'
        ? all
        : all.filter((c) => {
            const lv = c.cefr || c.cefrLevels || c.level;
            if (Array.isArray(lv)) return lv.includes(level);
            return String(lv || '').includes(level);
          });
    if (!oxfordFiltered.length) oxfordFiltered = all;
    oxfordIdx = Math.floor(Math.random() * oxfordFiltered.length);
  }

  function oxfordCache() {
    return loadJSON(STORAGE.oxfordCache, {});
  }
  function saveOxfordCache(cache) {
    saveJSON(STORAGE.oxfordCache, cache);
  }

  function lookupOfflineOxford(word) {
    const dict = window.OXFORD_IT || {};
    const k = String(word || '').toLowerCase().trim();
    if (dict[k]) return dict[k];
    // try without articles / first token
    const first = k.split(',')[0].trim();
    if (dict[first]) return dict[first];
    return null;
  }

  let oxfordAutoTimer = null;
  let oxfordAutoToken = 0;

  function clearOxfordAuto() {
    if (oxfordAutoTimer) {
      clearTimeout(oxfordAutoTimer);
      oxfordAutoTimer = null;
    }
    oxfordAutoToken++;
  }

  /** Dopo EN+IT: se auto ON aspetta a lungo e passa avanti; se OFF lascia decidere all'utente */
  function afterOxfordSpoken(token) {
    const hint = $('#oxfordAutoHint');
    const auto = $('#oxfordAuto')?.checked === true;
    if (!auto) {
      if (hint) {
        hint.textContent =
          (oxfordIdx + 1) +
          '/' +
          Math.max(1, oxfordFiltered.length) +
          ' · Ascolta, poi + Vocabolario oppure Prossima';
      }
      return;
    }
    if (hint) hint.textContent = 'Auto: prossima tra pochi secondi… (tocca per annullare)';
    // Tempo lungo per decidere / ascoltare
    oxfordAutoTimer = setTimeout(() => {
      if (token !== oxfordAutoToken) return;
      if ($('#oxfordAuto')?.checked !== true) return;
      oxfordIdx = (oxfordIdx + 1) % Math.max(1, oxfordFiltered.length);
      showOxfordCard();
    }, 6500);
  }

  function playOxfordAudio(enWord, itText) {
    const token = ++oxfordAutoToken;
    const hint = $('#oxfordAutoHint');
    if (hint) {
      hint.textContent =
        (oxfordIdx + 1) +
        '/' +
        Math.max(1, oxfordFiltered.length) +
        ' · Pronuncio inglese e italiano…';
    }
    speakOxfordPair(enWord, itText, () => afterOxfordSpoken(token));
  }

  async function showOxfordCard() {
    const addBtn0 = $('#oxfordAdd');
    if (addBtn0) {
      addBtn0.disabled = false;
      addBtn0.textContent = '+ Vocabolario';
    }
    clearOxfordAuto();
    if (!oxfordFiltered.length) filterOxford();
    if (!oxfordFiltered.length) return;
    // clamp index
    oxfordIdx = ((oxfordIdx % oxfordFiltered.length) + oxfordFiltered.length) % oxfordFiltered.length;
    const c = oxfordFiltered[oxfordIdx];
    if (!c) return;
    $('#oxfordWord').textContent = c.word || '—';
    const posBits = [c.pos || '', c.cefr || (Array.isArray(c.cefrLevels) ? c.cefrLevels.join(',') : '')]
      .filter(Boolean)
      .join(' · ');
    $('#oxfordPos').textContent = posBits || '—';
    // progress within filtered set
    const hint = $('#oxfordAutoHint');
    if (hint) {
      hint.textContent = oxfordIdx + 1 + '/' + oxfordFiltered.length + ' · carico…';
    }
    $('#oxfordTrans').textContent = '…';
    $('#oxfordEx').textContent = '';

    const cache = oxfordCache();
    const key = (c.word || '').toLowerCase();
    const preferOffline = $('#offlineOxford')?.checked !== false;

    const finish = (translation, example) => {
      $('#oxfordTrans').textContent = translation || '—';
      $('#oxfordEx').textContent = example || '';
      try {
        const tr = String(translation || '').trim();
        const clean =
          !tr || tr === '—' || tr.startsWith('(traduzione') ? '' : tr.replace(/^\(+|\)+$/g, '').trim();
        addVocab(c.word, clean, example || '', 'oxford');
        const addBtn = $('#oxfordAdd');
        if (addBtn) {
          addBtn.textContent = '✓ In ripasso';
          addBtn.disabled = true;
        }
      } catch (_) {}
      // Pronuncia solo se il pannello Oxford è attivo e l'utente ha chiesto una carta
      const oxPanel = document.querySelector('.learn-panel[data-mode="oxford"]');
      const oxActive = oxPanel && oxPanel.classList.contains('active');
      const learnActive = document.querySelector('.screen[data-screen="learn"]')?.classList.contains('active');
      if (oxActive && learnActive) {
        playOxfordAudio(c.word, translation || '');
      } else if ($('#oxfordAutoHint')) {
        $('#oxfordAutoHint').textContent =
          (oxfordIdx + 1) + '/' + Math.max(1, oxfordFiltered.length) +
          ' · Tocca 🔊 EN+IT per ascoltare';
      }
    };

    // 1) localStorage cache
    if (cache[key]) {
      finish(cache[key].translation, cache[key].example);
      return;
    }

    // 2) Offline dictionary (instant)
    if (preferOffline) {
      const off = lookupOfflineOxford(c.word);
      if (off) {
        cache[key] = {
          translation: off.translation || '',
          example: off.example || '',
          source: 'offline'
        };
        saveOxfordCache(cache);
        finish(off.translation, off.example);
        return;
      }
    }

    // Solo offline (niente AI)
    $('#oxfordTrans').textContent = '(traduzione offline non disponibile per questa parola)';
    const oxPanel = document.querySelector('.learn-panel[data-mode="oxford"]');
    const oxActive = oxPanel && oxPanel.classList.contains('active');
    const learnActive = document.querySelector('.screen[data-screen="learn"]')?.classList.contains('active');
    if (oxActive && learnActive) playOxfordAudio(c.word, '');
  }

  // ─── Vocab list UI ───────────────────────────────────────
  function renderVocabList() {
    const list = $('#vocabList');
    if (!vocab.length) {
      list.innerHTML = '<p class="hint center">Nessuna parola salvata.</p>';
      return;
    }
    list.innerHTML = vocab
      .map(
        (v) =>
          `<div class="vocab-item" data-id="${escapeHtml(v.id)}">
            <div><strong>${escapeHtml(v.word)}</strong>
            <div class="meta">${escapeHtml(v.translation || v.note || '')}</div></div>
            <button type="button" data-del="${escapeHtml(v.id)}" title="Elimina">✕</button>
          </div>`
      )
      .join('');
  }

  // ─── Settings helpers ────────────────────────────────────

  // ─── Tutor AI (spiega lezioni A1–B2) ─────────────────────
  let tutorLevel = 'A1';
  let tutorHistory = [];

  function getCourseLessonsByLevel(level) {
    const data = window.COURSE_A1 || window.COURSE || null;
    if (!data) return [];
    const lessons = data.lessons || (Array.isArray(data) ? data : []);
    if (!lessons.length) return [];
    const lv = String(level || 'A1').toUpperCase();
    const filtered = lessons.filter((l) => String(l.level || '').toUpperCase() === lv);
    return filtered.length ? filtered : lessons;
  }

  function getSelectedTutorLesson() {
    const id =
      $('#tutorLesson')?.value ||
      $('#tutorLessonList')?.dataset?.selected ||
      '';
    const data = window.COURSE_A1;
    if (!data || !data.lessons || !id) return null;
    return data.lessons.find((l) => l.id === id) || null;
  }

  function fillTutorLessons() {
    const data = window.COURSE_A1;
    const lessons = getCourseLessonsByLevel(tutorLevel);
    const sel = $('#tutorLesson');
    const list = $('#tutorLessonList');
    const prev = (sel && sel.value) || (list && list.dataset.selected) || '';

    if (sel) {
      sel.innerHTML = '';
      if (!lessons.length) {
        const o = document.createElement('option');
        o.value = '';
        o.textContent = data && data.lessons ? 'Nessuna lezione per ' + tutorLevel : 'Corso non caricato';
        sel.appendChild(o);
      } else {
        lessons.forEach((l, i) => {
          const o = document.createElement('option');
          o.value = l.id;
          o.textContent = (i + 1) + '. ' + (l.title || l.id);
          sel.appendChild(o);
        });
        if (prev && lessons.some((l) => l.id === prev)) sel.value = prev;
        else sel.selectedIndex = 0;
      }
    }

    if (list) {
      list.innerHTML = '';
      list.dataset.selected = '';
      if (!lessons.length) {
        list.innerHTML = '<p class="hint" style="padding:8px">Nessuna lezione. Verifica che course-a1.js sia caricato.</p>';
      } else {
        lessons.forEach((l, i) => {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'tutor-lesson-btn';
          b.dataset.id = l.id;
          b.innerHTML =
            escapeHtml((i + 1) + '. ' + (l.title || l.id)) +
            '<small>' +
            escapeHtml(l.level || tutorLevel) +
            ' · ' +
            ((l.words && l.words.length) || 0) +
            ' parole</small>';
          b.addEventListener('click', () => {
            selectTutorLesson(l.id);
          });
          list.appendChild(b);
        });
        const pick =
          prev && lessons.some((x) => x.id === prev) ? prev : lessons[0].id;
        selectTutorLesson(pick);
      }
    } else if (sel && sel.value) {
      /* ok */
    }
  }

  function selectTutorLesson(id) {
    if (!id) return;
    const sel = $('#tutorLesson');
    if (sel) sel.value = id;
    const list = $('#tutorLessonList');
    if (list) {
      list.dataset.selected = id;
      list.querySelectorAll('.tutor-lesson-btn').forEach((b) => {
        b.classList.toggle('active', b.dataset.id === id);
      });
      const active = list.querySelector('.tutor-lesson-btn.active');
      if (active && active.scrollIntoView) {
        try {
          active.scrollIntoView({ block: 'nearest' });
        } catch (_) {}
      }
    }
    updateTutorBar();
    closeTutorPicker();
    setTutorStatus('');
  }

  function lessonErrorsFor(lessonId) {
    if (!lessonId) return [];
    const db = errLoad();
    return Object.values(db).filter((e) => e.lid === lessonId);
  }
  function describeError(e) {
    if (e.k === 'w') return '«' + e.en + '» (' + e.it + ')';
    if (e.k === 'p') return 'la frase «' + e.text + '»';
    if (e.k === 'q' && e.q) return 'la domanda «' + e.q.q + '»';
    return '';
  }

  function lessonContextBlock(lesson) {
    if (!lesson) return 'Nessuna lezione selezionata.';
    const words = (lesson.words || [])
      .map((w) => (w.en || '') + (w.it ? ' = ' + w.it : ''))
      .filter(Boolean)
      .join('; ');
    const phrases = (lesson.phrases || []).join(' | ');
    const quiz = (lesson.quiz || [])
      .slice(0, 3)
      .map((q) => q.q || '')
      .filter(Boolean)
      .join(' / ');
    const g = lesson.grammar;
    const grammarLine = g ? 'Regola: ' + g.r + (g.e ? ' Errore tipico: ' + g.e : '') : '';
    const errs = lessonErrorsFor(lesson.id).map(describeError).filter(Boolean);
    const errLine = errs.length ? 'Errori che lo studente ha già sbagliato in questa lezione: ' + errs.join('; ') + '.' : '';
    return (
      'Livello: ' + (lesson.level || '') + '\n' +
      'Titolo: ' + (lesson.title || '') + '\n' +
      (grammarLine ? grammarLine + '\n' : '') +
      'Parole: ' + words + '\n' +
      'Frasi: ' + phrases + '\n' +
      'Esempi quiz: ' + quiz +
      (errLine ? '\n' + errLine : '')
    );
  }

  function tutorSystemPrompt(lesson) {
    return (
      'Sei un tutor di inglese per studenti italiani adulti. ' +
      'Spieghi in italiano chiaro, con esempi in inglese e traduzione IT quando serve. ' +
      'Livello della lezione: ' + (lesson?.level || tutorLevel) + '. ' +
      'Non inventare regole sbagliate. Sii pratico, breve ma completo (max ~250 parole se non chiedono di più). ' +
      "Se lo studente ha errori registrati su questa lezione, tienine conto quando spieghi o fai esercizi, senza bisogno di ripeterli tutti a ogni messaggio. " +
      'Contesto lezione corso:\n' + lessonContextBlock(lesson)
    );
  }

  function addTutorBubble(role, text, streaming) {
    const empty = $('#tutorEmpty');
    if (empty) empty.remove();
    const thread = $('#tutorThread');
    const div = document.createElement('div');
    div.className = 'msg ' + (role === 'user' ? 'user' : 'ai') + (streaming ? ' streaming' : '');
    const body = document.createElement('div');
    body.className = 'msg-body';
    body.textContent = text || '';
    div.appendChild(body);
    thread.appendChild(div);
    thread.scrollTop = thread.scrollHeight;
    return div;
  }

  function clearTutorChat() {
    tutorHistory = [];
    const thread = $('#tutorThread');
    if (thread) {
      thread.innerHTML =
        '<div class="empty-chat" id="tutorEmpty">Seleziona una lezione e tocca «Spiega», oppure scrivi una domanda.</div>';
    }
    setTutorStatus('');
  }

  function updateTutorBar() {
    const lesson = getSelectedTutorLesson();
    const lv = $('#tutorLessonLevel');
    const nm = $('#tutorLessonName');
    if (lv) lv.textContent = tutorLevel;
    if (nm) nm.textContent = lesson ? lesson.title || lesson.id : 'Scegli una lezione';
  }
  function openTutorPicker() {
    const p = $('#tutorLessonPicker');
    if (p) p.hidden = false;
    $('#tutorLessonBar')?.classList.add('open');
  }
  function closeTutorPicker() {
    const p = $('#tutorLessonPicker');
    if (p) p.hidden = true;
    $('#tutorLessonBar')?.classList.remove('open');
  }
  function toggleTutorPicker() {
    const p = $('#tutorLessonPicker');
    if (!p) return;
    if (p.hidden) openTutorPicker();
    else closeTutorPicker();
  }

  function setTutorStatus(msg, isError) {
    const el = $('#tutorStatus');
    if (!el) return;
    el.textContent = msg || '';
    el.classList.toggle('error', !!isError);
  }

  function initTutorPanel() {
    updateKeyStatus();
    const row = $('#tutorLevelChips');
    if (row && !row.dataset.ready) {
      row.querySelectorAll('[data-tlevel]').forEach((b) => {
        b.addEventListener('click', () => {
          tutorLevel = b.dataset.tlevel || 'A1';
          row.querySelectorAll('.chip').forEach((c) => c.classList.remove('active'));
          b.classList.add('active');
          fillTutorLessons();
          updateTutorBar();
        });
      });
      row.dataset.ready = '1';
    }
    const bar = $('#tutorLessonBar');
    if (bar && !bar.dataset.ready) {
      bar.addEventListener('click', toggleTutorPicker);
      bar.dataset.ready = '1';
    }
    const quick = $('#tutorQuick');
    if (quick && !quick.dataset.ready) {
      quick.querySelectorAll('[data-tq]').forEach((b) => {
        b.addEventListener('click', () => runTutorQuick(b.dataset.tq));
      });
      quick.dataset.ready = '1';
    }
    // sempre ripopola (COURSE può essere pronto solo dopo)
    fillTutorLessons();
    updateTutorBar();
    if (!window.COURSE_A1 || !window.COURSE_A1.lessons) {
      setTutorStatus('Attendi caricamento corso…', true);
      setTimeout(() => {
        fillTutorLessons();
        updateTutorBar();
        if (window.COURSE_A1 && window.COURSE_A1.lessons) {
          setTutorStatus(window.COURSE_A1.lessons.length + ' lezioni pronte');
        }
      }, 400);
    }
  }

  function quickPromptFor(kind, lesson) {
    const title = lesson?.title || 'questa lezione';
    if (kind === 'explain') {
      return (
        'Spiega la lezione «' + title + '» come a uno studente italiano. ' +
        'Struttura: 1) idea centrale 2) regole essenziali 3) 3 esempi EN + IT 4) un tip per non sbagliare.'
      );
    }
    if (kind === 'examples') {
      return (
        'Dammi 6 esempi pratici in inglese (con traduzione italiana) sul tema «' +
        title +
        '», dal più semplice al più utile in situazioni reali.'
      );
    }
    if (kind === 'mistakes') {
      return (
        'Quali errori tipici fanno gli italiani su «' +
        title +
        '»? Elenca 5 errori con forma sbagliata → corretta e una riga di perché.'
      );
    }
    if (kind === 'practice') {
      return (
        'Crea un mini-esercizio su «' +
        title +
        '»: 4 frasi da completare o correggere. Poi scrivi le soluzioni separate sotto «SOLUZIONI».'
      );
    }
    if (kind === 'phrases') {
      return (
        'Genera esattamente 5 frasi in inglese (livello ' +
        (lesson?.level || tutorLevel) +
        ') sul tema «' +
        title +
        '». Numerale 1-5. Sotto ogni frase metti la traduzione italiana su una riga "IT: …". Frasi utili nella vita reale, non troppo lunghe.'
      );
    }
    if (kind === 'conversation') {
      return (
        'Facciamo una breve conversazione in inglese sul tema «' +
        title +
        '», livello ' +
        (lesson?.level || tutorLevel) +
        '. Fammi UNA domanda semplice per iniziare, in inglese, con la traduzione italiana sotto su una riga "IT: …". ' +
        'Aspetta la mia risposta: quando rispondo, correggimi con gentilezza se serve (frase corretta + il motivo in una riga), poi fai la domanda successiva. Una domanda alla volta.'
      );
    }
    if (kind === 'myerrors') {
      const errs = lessonErrorsFor(lesson?.id).map(describeError).filter(Boolean);
      if (!errs.length) return null;
      return (
        'Lo studente ha sbagliato questi elementi della lezione «' +
        title +
        '»: ' +
        errs.join('; ') +
        '. Per ciascuno spiega in una riga breve perché si sbaglia e dai un trucco pratico per ricordarlo. Elenco puntato, niente introduzione lunga.'
      );
    }
    if (kind === 'oral') {
      return (
        'Sei un esaminatore orale gentile. Tema: «' +
        title +
        '», livello ' +
        (lesson?.level || tutorLevel) +
        '. Fai SOLO la prima di 3 domande in inglese semplici. ' +
        'Formato: "DOMANDA 1/3: …" e sotto "IT: …". Non dare ancora le altre domande.'
      );
    }
    if (kind === 'paraphrase') {
      return (
        'L\'utente vuole esercitarsi a parafrasare sul tema «' +
        title +
        '». Proponi 1 frase in italiano da trasformare in inglese naturale (livello ' +
        (lesson?.level || tutorLevel) +
        '), poi attendi la risposta. Formato: "Parafrasa in inglese: …"'
      );
    }
    return 'Spiega «' + title + '».';
  }

  async function runTutorQuick(kind) {
    const lesson = getSelectedTutorLesson();
    if (!lesson) {
      setTutorStatus('Seleziona una lezione.', true);
      return;
    }
    const prompt = quickPromptFor(kind, lesson);
    if (kind === 'myerrors' && !prompt) {
      const empty = $('#tutorEmpty');
      if (empty) empty.remove();
      addTutorBubble('ai', 'Non hai ancora errori registrati su questa lezione: fai qualche quiz, poi torna qui.');
      setTutorStatus('');
      return;
    }
    await sendTutorMessage(prompt, true);
  }

  async function sendTutorMessage(text, fromQuick) {
    const raw = String(text || '').trim();
    if (!raw) return;
    if (!useGeminiAi()) {
      setTutorStatus('Serve la API Key in Impostazioni (e «Usa AI» attivo).', true);
      return;
    }
    const g = window.QuadernoGemini;
    const lesson = getSelectedTutorLesson();
    const input = $('#tutorInput');
    const sendBtn = $('#tutorSend');
    if (sendBtn) sendBtn.disabled = true;
    if (input && !fromQuick) {
      input.value = '';
      autoResize(input);
    }
    addTutorBubble('user', raw);
    tutorHistory.push({ role: 'user', text: raw });
    const bubble = addTutorBubble('ai', '…', true);
    setTutorStatus('🤖 L’AI spiega…');
    try {
      const system = tutorSystemPrompt(lesson);
      const hist = tutorHistory.slice(-10).map((h) => ({
        role: h.role === 'user' ? 'user' : 'model',
        text: h.text
      }));
      const result = await g.callGeminiStream(system, raw, hist.slice(0, -1), (acc) => {
        const body = bubble.querySelector('.msg-body');
        if (body) body.textContent = acc;
      });
      let reply = '';
      if (result && result.text) reply = result.text;
      else if (result && result.raw) reply = result.raw;
      else if (typeof result === 'string') reply = result;
      else if (result && result.reply) reply = result.reply;
      else reply = JSON.stringify(result);
      const body = bubble.querySelector('.msg-body');
      if (body) body.textContent = reply;
      bubble.classList.remove('streaming');
      tutorHistory.push({ role: 'model', text: reply });
      setTutorStatus('🤖 ' + (window.__lastGeminiModel || 'AI'));
      touchStudy(0, 'talk');
    } catch (e) {
      bubble.classList.remove('streaming');
      const body = bubble.querySelector('.msg-body');
      if (body) body.textContent = '⚠️ ' + g.friendlyError(e.message);
      setTutorStatus(g.friendlyError(e.message), true);
    }
    if (sendBtn) sendBtn.disabled = false;
    if (input) input.focus();
  }



  // ─── Gemini extra tools (1–6) ─────────────────────────────
  function openTutorForLesson(lessonId, autoKind) {
    if (!lessonId) return;
    const data = window.COURSE_A1;
    const lesson = data && data.lessons && data.lessons.find((l) => l.id === lessonId);
    if (lesson && lesson.level) {
      tutorLevel = String(lesson.level).toUpperCase();
    }
    showScreen('tutor');
    // chips active
    const row = $('#tutorLevelChips');
    if (row) {
      row.querySelectorAll('[data-tlevel]').forEach((b) => {
        b.classList.toggle('active', b.dataset.tlevel === tutorLevel);
      });
    }
    setTimeout(() => {
      try {
        initTutorPanel();
        selectTutorLesson(lessonId);
        if (autoKind) runTutorQuick(autoKind);
      } catch (e) {
        console.warn(e);
      }
    }, 80);
  }

  async function courseGenFivePhrases() {
    if (!currentLesson) {
      alert('Apri prima una lezione.');
      return;
    }
    if (!useGeminiAi()) {
      alert('Inserisci la API Key in Impostazioni.');
      return;
    }
    openTutorForLesson(currentLesson.id, 'phrases');
  }


  function updateKeyStatus() {
    const g = window.QuadernoGemini;
    const has = g && g.hasKey();
    const hint = $('#topModelHint');
    if (hint) {
      hint.textContent = has
        ? g.modelLabel(g.getModel())
        : 'Offline / no key';
    }
    const st = $('#keyStatus');
    if (st) {
      st.textContent = has
        ? 'Chiave salvata su questo dispositivo · modello ' + (g.getModel() || '')
        : 'Nessuna chiave salvata';
    }
    const tb = $('#tutorKeyBadge');
    if (tb) {
      tb.textContent = has ? 'AI ok' : 'Serve key';
      tb.style.opacity = has ? '1' : '0.7';
    }
    const inp = $('#apiKey');
    if (inp && has && !inp.value) {
      // non rimettere la key in chiaro; placeholder
      inp.placeholder = '•••• salvata';
    }
  }

  function loadSettings() {
    const s = loadJSON(STORAGE.settings, {});
    if (s.level) $('#level').value = s.level;
    if (s.topic) $('#topic').value = s.topic;
    if (s.provider && $('#provider')) $('#provider').value = s.provider;
    if (window.QuadernoGemini) window.QuadernoGemini.fillModelSelect(s.model);
    if (typeof s.useGemini === 'boolean' && $('#useGemini'))
      $('#useGemini').checked = s.useGemini;
    if (typeof s.autoSpeak === 'boolean') $('#autoSpeak').checked = s.autoSpeak;
    if (typeof s.offlineSentences === 'boolean' && $('#offlineSentences'))
      $('#offlineSentences').checked = s.offlineSentences;
    if (typeof s.offlineOxford === 'boolean' && $('#offlineOxford'))
      $('#offlineOxford').checked = s.offlineOxford;
    voicePref = typeof s.voicePref === 'string' ? s.voicePref : '';
    if (s.speechRate) {
      $('#speechRate').value = s.speechRate;
      $('#rateVal').textContent = s.speechRate;
    }
    updateKeyStatus();
  }

  function saveSettings() {
    saveJSON(STORAGE.settings, {
      level: getLevel(),
      topic: getTopic(),
      provider: $('#provider')?.value || 'groq',
      model: $('#model')?.value || '',
      useGemini: $('#useGemini')?.checked !== false,
      autoSpeak: autoSpeak(),
      speechRate: speechRate(),
      voicePref: voicePref,
      offlineSentences: $('#offlineSentences')?.checked !== false,
      offlineOxford: $('#offlineOxford')?.checked !== false
    });
  }


  function autoResize(ta) {
    ta.style.height = 'auto';
    ta.style.height = Math.min(120, ta.scrollHeight) + 'px';
  }

  // ─── Speech recognition helper (nativo su Android, Web Speech nel browser) ──
  function nativeSR() {
    const C = window.Capacitor;
    if (C && C.isNativePlatform && C.isNativePlatform()) {
      return (C.Plugins && C.Plugins.SpeechRecognition) || null;
    }
    return null;
  }
  function speechAvailable() {
    return !!nativeSR() || !!(window.SpeechRecognition || window.webkitSpeechRecognition);
  }
  let recTarget = ''; // frase attesa: serve a scegliere la migliore tra le alternative
  function bestAlternative(target, list) {
    if (!target || !list || list.length < 2) return list && list[0];
    let best = list[0];
    let bestScore = -1;
    list.forEach((cand) => {
      const sc = offlineEvaluate(target, cand).score || 0;
      if (sc > bestScore) { bestScore = sc; best = cand; }
    });
    return best;
  }
  function startRecognition(lang, onResult, onError) {
    const target = recTarget;
    recTarget = '';
    const P = nativeSR();
    if (P) {
      let stopped = false;
      (async () => {
        try {
          const av = await P.available();
          if (!av.available) {
            onError && onError('Riconoscimento vocale non disponibile: abilita l\u2019app Google sul telefono');
            return;
          }
          let perm = await P.checkPermissions();
          if (perm.speechRecognition !== 'granted') perm = await P.requestPermissions();
          if (perm.speechRecognition !== 'granted') {
            onError && onError('Permesso microfono negato: abilitalo nelle impostazioni dell\u2019app');
            return;
          }
          const res = await P.start({
            language: lang || 'en-US',
            maxResults: target ? 5 : 1,
            popup: false,
            partialResults: false
          });
          const t = bestAlternative(target, (res && res.matches) || []);
          if (t) onResult(t);
          else if (!stopped) onError && onError('Non ho sentito bene');
        } catch (e) {
          if (!stopped) onError && onError('Non ho sentito bene');
        }
      })();
      return {
        stop() {
          stopped = true;
          try { P.stop(); } catch (_) {}
        }
      };
    }
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) {
      onError && onError('Riconoscimento vocale non disponibile');
      return null;
    }
    const r = new SR();
    r.lang = lang || 'en-US';
    r.interimResults = false;
    r.maxAlternatives = target ? 5 : 1;
    r.onresult = (e) => {
      const alts = [];
      for (let k = 0; k < e.results[0].length; k++) alts.push(e.results[0][k].transcript);
      onResult(bestAlternative(target, alts));
    };
    r.onerror = () => onError && onError('Non ho sentito bene');
    try {
      r.start();
    } catch (e) {
      onError && onError(e.message);
    }
    return r;
  }


  // ─── Backup / ripristino ─────────────────────────────────
  const BACKUP_SKIP = ['quaderno_v16_groq_key', 'quaderno_v16_deepseek_key', 'quaderno_v16_gemini_key', 'quaderno_v16_oxford_cache'];

  function buildBackup() {
    const data = {};
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.startsWith('quaderno_') && !BACKUP_SKIP.includes(k)) {
          data[k] = localStorage.getItem(k);
        }
      }
    } catch (_) {}
    return { app: 'quaderno-inglese', format: 2, exportedAt: new Date().toISOString(), data };
  }

  async function exportBackup() {
    const json = JSON.stringify(buildBackup(), null, 2);
    const name = 'quaderno-backup-' + new Date().toISOString().slice(0, 10) + '.json';
    const C = window.Capacitor;
    const FS = C && C.Plugins && C.Plugins.Filesystem;
    const SH = C && C.Plugins && C.Plugins.Share;
    if (C && C.isNativePlatform && C.isNativePlatform() && FS && SH) {
      try {
        const r = await FS.writeFile({ path: name, data: json, directory: 'CACHE', encoding: 'utf8' });
        await SH.share({
          title: 'Backup Quaderno',
          dialogTitle: 'Salva o invia il backup',
          files: [r.uri]
        });
      } catch (e) {
        const m = String((e && e.message) || e || '');
        if (!/cancel/i.test(m)) alert('Non sono riuscito a creare il backup: ' + m);
      }
      return;
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
    a.download = name;
    a.click();
  }

  async function importBackupFile(file) {
    let data;
    try {
      data = JSON.parse(await file.text());
    } catch (_) {
      alert('File non valido.');
      return;
    }
    let n = 0;
    if (data && data.data && typeof data.data === 'object') {
      if (!confirm('Il ripristino sostituisce i dati attuali con quelli del backup. Continuare?')) return;
      for (const [k, v] of Object.entries(data.data)) {
        if (!k.startsWith('quaderno_') || BACKUP_SKIP.includes(k) || typeof v !== 'string') continue;
        try { localStorage.setItem(k, v); n++; } catch (_) {}
      }
    } else if (data && (data.vocab || data.settings || data.course)) {
      // formato dei backup vecchi
      if (Array.isArray(data.vocab)) { saveJSON(STORAGE.vocab, data.vocab); n++; }
      if (data.settings) { saveJSON(STORAGE.settings, data.settings); n++; }
      if (data.course) { saveJSON('quaderno_v16_course', data.course); n++; }
    }
    if (!n) {
      alert('Il file non contiene dati dell\u2019app.');
      return;
    }
    alert('Ripristino completato. L\u2019app si riavvia per caricare i dati.');
    location.reload();
  }


  // ─── Contenuti extra del corso (regole, parole e frasi aggiuntive) ───
  function applyCoursePlus() {
    const data = window.COURSE_A1;
    const plus = window.COURSE_PLUS;
    if (!data || !plus || data._plusApplied) return;
    data._plusApplied = true;
    data.lessons.forEach((l) => {
      const x = plus[l.id];
      if (!x) return;
      if (x.replace) {
        const r = x.replace;
        if (r.title) l.title = r.title;
        if (r.words) l.words = r.words.map((w) => ({ en: w.en, it: w.it }));
        if (r.phrases) l.phrases = r.phrases.slice();
        if (r.quiz) l.quiz = r.quiz.map((q) => Object.assign({}, q));
      }
      const seenW = new Set(l.words.map((w) => w.en.toLowerCase()));
      (x.w || []).forEach((pair) => {
        const en = pair[0];
        if (!seenW.has(en.toLowerCase())) {
          l.words.push({ en, it: pair[1] });
          seenW.add(en.toLowerCase());
        }
      });
      const seenP = new Set(l.phrases.map((p) => p.toLowerCase()));
      (x.p || []).forEach((p) => {
        if (!seenP.has(p.toLowerCase())) {
          l.phrases.push(p);
          seenP.add(p.toLowerCase());
        }
      });
      if (x.q) l.quiz = x.q.map((q) => Object.assign({}, q));
      if (x.g) l.grammar = x.g;
    });
  }

  // ─── Quiz esteso: domande originali + generate dal contenuto della lezione ───
  function shuffleArr(a) {
    const r = a.slice();
    for (let i = r.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [r[i], r[j]] = [r[j], r[i]];
    }
    return r;
  }
  function itParts(s) {
    return String(s || '').toLowerCase().split(/[\/,;()]/).map((x) => x.trim()).filter(Boolean);
  }
  function itOverlap(a, b) {
    const pb = itParts(b);
    return itParts(a).some((x) => pb.includes(x));
  }
  let glossMap = null;
  function glossOf(en) {
    if (!glossMap) {
      glossMap = {};
      window.COURSE_A1.lessons.forEach((l) =>
        (l.words || []).forEach((w) => {
          const k = String(w.en).toLowerCase();
          glossMap[k] = (glossMap[k] || '') + ' / ' + w.it;
        })
      );
    }
    return glossMap[String(en).toLowerCase()] || '';
  }
  function levelPools(lesson) {
    const data = window.COURSE_A1;
    const words = [];
    const phrases = [];
    data.lessons.forEach((l) => {
      if (l.id === lesson.id || l.level !== lesson.level) return;
      (l.words || []).forEach((w) => words.push(w));
      (l.phrases || []).forEach((p) => phrases.push(p));
    });
    return { words, phrases };
  }
  function wordDistractors(target, lesson, get) {
    const pool = levelPools(lesson);
    const others = (lesson.words || []).concat(pool.words).filter((w) => w && w.en && w.it);
    const seen = new Set([String(get(target)).toLowerCase()]);
    const res = [];
    for (const w of shuffleArr(others)) {
      if (w === target) continue;
      const v = String(get(w));
      if (
        seen.has(v.toLowerCase()) ||
        itOverlap(target.it, w.it) ||
        itOverlap(glossOf(target.en), w.it) ||
        itOverlap(target.it, glossOf(w.en)) ||
        w.en.toLowerCase() === target.en.toLowerCase()
      ) continue;
      seen.add(v.toLowerCase());
      res.push(v);
      if (res.length === 3) return res;
    }
    return null;
  }
  function makeWordQ(w, lesson, dir) {
    const en2it = dir === 'en2it';
    const d = wordDistractors(w, lesson, en2it ? (x) => x.it : (x) => x.en);
    if (!d) return null;
    const correct = en2it ? w.it : w.en;
    const options = shuffleArr([correct].concat(d));
    return {
      type: 'choice',
      q: en2it ? '«' + w.en + '» =' : 'Come si dice «' + w.it + '» in inglese?',
      options,
      a: options.indexOf(correct),
      ref: { k: 'w', en: w.en, it: w.it, lid: lesson.id }
    };
  }
  function makeListenQ(p, lesson) {
    const phr = (lesson.phrases || []).filter(Boolean);
    let alt = shuffleArr(phr.filter((x) => x !== p));
    if (alt.length < 3) {
      const pool = levelPools(lesson);
      alt = alt.concat(shuffleArr(pool.phrases.filter((x) => x !== p && !alt.includes(x))));
    }
    alt = alt.slice(0, 3);
    if (alt.length < 3) return null;
    const options = shuffleArr([p].concat(alt));
    return { type: 'listen', text: p, q: 'Ascolta e scegli la frase giusta', options, a: options.indexOf(p), ref: { k: 'p', text: p, lid: lesson.id } };
  }
  function orderable(p) {
    const n = String(p).split(/\s+/).length;
    return n >= 4 && n <= 9;
  }
  function makeOrderQ(p, lesson) {
    const toks = p.split(/\s+/);
    let sh = shuffleArr(toks);
    for (let t = 0; t < 6 && sh.join(' ') === p; t++) sh = shuffleArr(toks);
    return { type: 'order', text: p, q: 'Rimetti in ordine le parole', tokens: sh, ref: { k: 'p', text: p, lid: lesson.id } };
  }
  function buildLessonQuiz(lesson) {
    const out = (lesson.quiz || []).map((q) =>
      Object.assign({ type: 'choice' }, q, { ref: { k: 'q', lid: lesson.id } })
    );
    const known = new Set(out.map((q) => q.q));
    const gen = [];
    const own = shuffleArr((lesson.words || []).filter((w) => w && w.en && w.it));
    own.slice(0, 3).forEach((w) => {
      const it = makeWordQ(w, lesson, 'en2it');
      if (it && !known.has(it.q)) gen.push(it);
    });
    own.slice(3, 5).forEach((w) => {
      const it = makeWordQ(w, lesson, 'it2en');
      if (it) gen.push(it);
    });
    const phr = (lesson.phrases || []).filter(Boolean);
    shuffleArr(phr).slice(0, 2).forEach((p) => {
      const it = makeListenQ(p, lesson);
      if (it) gen.push(it);
    });
    shuffleArr(phr.filter(orderable)).slice(0, 2).forEach((p) => gen.push(makeOrderQ(p, lesson)));
    return out.concat(shuffleArr(gen)).slice(0, 12);
  }

  // ─── Ripasso errori: archivio + ripetizione a intervalli ───
  const ERR_KEY = 'quaderno_errors_v1';
  const ERR_INTERVALS = [0, 1, 3, 7, 14, 30]; // giorni tra un ripasso e il successivo
  function errLoad() {
    try {
      return JSON.parse(localStorage.getItem(ERR_KEY) || '{}') || {};
    } catch (_) {
      return {};
    }
  }
  function errSave(db) {
    try {
      localStorage.setItem(ERR_KEY, JSON.stringify(db));
    } catch (_) {}
  }
  function dayNum() {
    const d = new Date();
    return Math.floor((d.getTime() - d.getTimezoneOffset() * 60000) / 86400000);
  }
  function errKey(item) {
    const r = item && item.ref;
    if (!r) return '';
    if (r.k === 'w') return 'w:' + String(r.en).toLowerCase();
    if (r.k === 'p') return 'p:' + String(r.text).toLowerCase();
    return 'q:' + r.lid + ':' + item.q;
  }
  function recordQuizResult(item, correct) {
    const key = errKey(item);
    if (!key) return;
    const db = errLoad();
    const e = db[key];
    const today = dayNum();
    if (!correct) {
      const r = item.ref;
      db[key] = {
        k: r.k,
        lid: r.lid,
        en: r.en,
        it: r.it,
        text: r.text,
        q: r.k === 'q' ? { q: item.q, options: item.options.slice(), a: item.a } : undefined,
        box: 0,
        due: today,
        n: ((e && e.n) || 0) + 1
      };
    } else if (e && e.due <= today) {
      e.box++;
      if (e.box >= ERR_INTERVALS.length) delete db[key];
      else e.due = today + ERR_INTERVALS[e.box];
    }
    errSave(db);
  }
  function errCounts() {
    const db = errLoad();
    const today = dayNum();
    const all = Object.values(db);
    return { total: all.length, due: all.filter((e) => e.due <= today).length };
  }
  function buildReviewItems(limit) {
    const db = errLoad();
    const today = dayNum();
    const data = window.COURSE_A1;
    const due = Object.values(db)
      .filter((e) => e.due <= today)
      .sort((x, y) => x.due - y.due || x.box - y.box)
      .slice(0, limit || 10);
    const items = [];
    due.forEach((e) => {
      const lesson = data.lessons.find((l) => l.id === e.lid) || data.lessons[0];
      let it = null;
      if (e.k === 'w') {
        const first = Math.random() < 0.5 ? 'en2it' : 'it2en';
        it = makeWordQ({ en: e.en, it: e.it }, lesson, first) ||
          makeWordQ({ en: e.en, it: e.it }, lesson, first === 'en2it' ? 'it2en' : 'en2it');
      } else if (e.k === 'p') {
        it = orderable(e.text) && Math.random() < 0.5 ? makeOrderQ(e.text, lesson) : makeListenQ(e.text, lesson);
        if (!it && orderable(e.text)) it = makeOrderQ(e.text, lesson);
      } else if (e.k === 'q' && e.q) {
        const mixed = shuffleArr(e.q.options.map((o, i) => ({ o, i })));
        it = {
          type: 'choice',
          q: e.q.q,
          options: mixed.map((x) => x.o),
          a: mixed.findIndex((x) => x.i === e.q.a),
          ref: { k: 'q', lid: e.lid }
        };
      }
      if (it) items.push(it);
    });
    return shuffleArr(items);
  }
  let reviewMode = false;
  let reviewItems = [];
  function quizBox() {
    return reviewMode ? $('#reviewQuiz') : $('#courseQuiz');
  }
  function quizItems() {
    if (reviewMode) return reviewItems;
    return (currentLesson && (currentLesson._quiz || currentLesson.quiz)) || [];
  }

  // ─── Dettato ───
  let dictTarget = '';
  function nextDictation() {
    if (!currentLesson || !currentLesson.phrases.length) return;
    const list = currentLesson.phrases;
    let p = dictTarget;
    for (let t = 0; t < 12 && (p === dictTarget || !p) ; t++) p = list[Math.floor(Math.random() * list.length)];
    dictTarget = p;
    if ($('#dictInput')) $('#dictInput').value = '';
    if ($('#dictResult')) $('#dictResult').innerHTML = '';
  }

  // ─── Course A1 ───────────────────────────────────────────
  const COURSE_KEY = 'quaderno_v16_course';
  function loadCourseProgress() {
    return loadJSON(COURSE_KEY, { done: {}, quiz: {} });
  }
  function saveCourseProgress(p) {
    saveJSON(COURSE_KEY, p);
  }

  let currentLesson = null;
  let quizIndex = 0;
  let quizScore = 0;

  let courseUnitFilter = 'all';

  function courseUnitsMeta() {
    return [
      { id: 'all', label: 'Tutte' },
      { id: 'a1a', label: 'A1 · basi', range: [0, 7] },
      { id: 'a1b', label: 'A1 · vita', range: [8, 15] },
      { id: 'a2a', label: 'A2 · grammatica', range: [16, 23] },
      { id: 'a2b', label: 'A2 · situazioni', range: [24, 31] },
      { id: 'b1', label: 'B1', range: [32, 36] },
      { id: 'b2', label: 'B2', range: [37, 41] }
    ];
  }

  function renderCourseList() {
    const data = window.COURSE_A1;
    const list = $('#courseList');
    const lessonView = $('#courseLesson');
    const overview = $('#courseOverview');
    if (!data || !list) return;
    if (overview) overview.hidden = false;
    if (lessonView) lessonView.hidden = true;
    list.hidden = false;
    const unitsEl = $('#courseUnits');
    if (unitsEl) {
      unitsEl.innerHTML = courseUnitsMeta()
        .map(
          (u) =>
            '<button type="button" class="course-unit' +
            (courseUnitFilter === u.id ? ' active' : '') +
            '" data-unit="' +
            u.id +
            '">' +
            escapeHtml(u.label) +
            '</button>'
        )
        .join('');
    }
    const prog = loadCourseProgress();
    const total = data.lessons.length;
    const doneCount = data.lessons.filter((l) => prog.done[l.id]).length;
    const pct = total ? Math.round((doneCount / total) * 100) : 0;
    const badge = $('#courseProgressBadge');
    if (badge) badge.textContent = doneCount + '/' + total;
    const ring = $('#courseRingPct');
    if (ring) ring.textContent = pct + '%';
    const bar = $('#courseProgressBar');
    if (bar) bar.style.width = pct + '%';
    const heroTitle = $('#courseHeroTitle');
    if (heroTitle) heroTitle.textContent = doneCount + ' di ' + total + ' lezioni completate';
    const hint = $('#courseHeroHint');
    if (hint) {
      hint.textContent =
        doneCount >= total
          ? 'Percorso completato. Puoi ripetere le lezioni quando vuoi.'
          : 'Struttura: 1) Parole  2) Frasi  3) Quiz. Tutto offline.';
    }
    const cont = $('#courseContinue');
    if (cont) {
      const next = data.lessons.find((l) => !prog.done[l.id]) || data.lessons[0];
      cont.textContent = doneCount ? 'Continua: ' + next.title : 'Inizia: ' + next.title;
      cont.onclick = () => openLesson(next.id);
    }

    let lessons = data.lessons.map((l, i) => ({ l, i }));
    const unit = courseUnitsMeta().find((u) => u.id === courseUnitFilter);
    if (unit && unit.range) {
      lessons = lessons.filter(({ i }) => i >= unit.range[0] && i <= unit.range[1]);
    }

    list.innerHTML = lessons
      .map(({ l, i }) => {
        const done = !!prog.done[l.id];
        const qs = prog.quiz[l.id];
        const sub = done
          ? qs
            ? 'Completata · quiz ' + qs.score + '/' + qs.total
            : 'Completata'
          : l.words.length + ' parole · ' + l.phrases.length + ' frasi · quiz';
        return (
          '<button type="button" class="course-item' +
          (done ? ' done' : '') +
          '" data-lesson="' +
          l.id +
          '"><span class="ci-num">' +
          (done ? '✓' : i + 1) +
          '</span><span style="flex:1"><strong>' +
          escapeHtml(l.title) +
          '</strong><small>' +
          escapeHtml(sub) +
          '</small></span></button>'
        );
      })
      .join('');
  }


  function updateReviewUI() {
    const c = errCounts();
    const info = $('#reviewInfo');
    const btn = $('#reviewStart');
    if (info) {
      info.textContent = c.total
        ? c.due + ' da ripassare oggi · ' + c.total + ' in archivio'
        : 'Qui finiscono le domande sbagliate nei quiz: le rivedrai a intervalli finché non le ricordi.';
    }
    if (btn) {
      btn.disabled = !c.due;
      btn.textContent = c.due ? 'Inizia ripasso (' + Math.min(c.due, 10) + ')' : 'Niente da ripassare oggi';
    }
    const home = $('#homeReviewSub');
    if (home) home.textContent = c.due ? c.due + ' da ripassare' : c.total ? 'Tutto in pari' : 'Dai quiz sbagliati';
  }
  function startReview() {
    const items = buildReviewItems(10);
    if (!items.length) {
      updateReviewUI();
      return;
    }
    reviewMode = true;
    reviewItems = items;
    quizIndex = 0;
    quizScore = 0;
    if ($('#courseOverview')) $('#courseOverview').hidden = true;
    if ($('#courseLesson')) $('#courseLesson').hidden = true;
    if ($('#courseReview')) $('#courseReview').hidden = false;
    if ($('#reviewDesc')) $('#reviewDesc').textContent = items.length + ' domande dai tuoi errori';
    renderQuizQ();
  }
  function closeReview() {
    reviewMode = false;
    reviewItems = [];
    if ($('#courseReview')) $('#courseReview').hidden = true;
    showCourseOverview();
    updateHome();
  }

  function showCourseOverview() {
    reviewMode = false;
    if ($('#courseReview')) $('#courseReview').hidden = true;
    const ov = $('#courseOverview');
    const les = $('#courseLesson');
    if (ov) ov.hidden = false;
    if (les) les.hidden = true;
    renderCourseList();
    updateReviewUI();
  }

  function setCourseStep(n) {
    n = String(n);
    $$('#courseSteps .lstep').forEach((b) => {
      const s = b.dataset.cstep;
      b.classList.toggle('active', s === n);
      if (parseInt(s, 10) < parseInt(n, 10)) b.classList.add('done');
      else if (s !== n) b.classList.remove('done');
    });
    const s1 = $('#courseStep1');
    const s2 = $('#courseStep2');
    const s3 = $('#courseStep3');
    const s4 = $('#courseStep4');
    if (s1) s1.hidden = n !== '1';
    if (s2) s2.hidden = n !== '2';
    if (s3) s3.hidden = n !== '3';
    if (s4) s4.hidden = n !== '4';
    if (n === '2') setupPractice();
    if (n === '3') {
      quizIndex = 0;
      quizScore = 0;
      if (currentLesson) currentLesson._quiz = buildLessonQuiz(currentLesson);
      renderQuizQ();
    }
    if (n === '4') {
      const total = quizItems().length;
      if ($('#courseCompleteTitle'))
        $('#courseCompleteTitle').textContent = currentLesson ? currentLesson.title : 'Lezione';
      if ($('#courseCompleteScore'))
        $('#courseCompleteScore').textContent = total
          ? 'Quiz: ' + quizScore + '/' + total + ' — tocca Completa per salvare.'
          : 'Tocca Completa per salvare il progresso.';
    }
  }

  let practiceIdx = 0;

  function setupPractice() {
    if (!currentLesson || !currentLesson.phrases.length) return;
    practiceIdx = practiceIdx % currentLesson.phrases.length;
    const p = currentLesson.phrases[practiceIdx];
    if ($('#coursePracticeEn')) $('#coursePracticeEn').textContent = p;
    if ($('#coursePracticePrompt'))
      $('#coursePracticePrompt').textContent = 'Ripeti: “' + p + '”';
    if ($('#coursePracticeIt')) $('#coursePracticeIt').textContent = lookupSentenceIt(p);
    if ($('#coursePracticeResult')) $('#coursePracticeResult').innerHTML = '';
    if ($('#coursePracticeGemOut')) $('#coursePracticeGemOut').innerHTML = '';
    if (!dictTarget) nextDictation();
  }

  function openLesson(id) {
    const data = window.COURSE_A1;
    if (!data) return;
    const lesson = data.lessons.find((l) => l.id === id);
    if (!lesson) return;
    currentLesson = lesson;
    quizIndex = 0;
    quizScore = 0;
    practiceIdx = 0;
    dictTarget = '';
    reviewMode = false;
    if ($('#courseReview')) $('#courseReview').hidden = true;

    const ov = $('#courseOverview');
    const view = $('#courseLesson');
    if (ov) ov.hidden = true;
    if (view) {
      view.hidden = false;
      try {
        view.scrollIntoView({ behavior: 'smooth', block: 'start' });
      } catch (_) {}
    }

    const idx = data.lessons.findIndex((l) => l.id === id);
    if ($('#courseDayLabel')) $('#courseDayLabel').textContent = 'LEZIONE ' + (idx + 1);
    if ($('#courseLessonTitle')) $('#courseLessonTitle').textContent = lesson.title;
    if ($('#courseLessonDesc'))
      $('#courseLessonDesc').textContent =
        lesson.words.length +
        ' parole · ' +
        lesson.phrases.length +
        ' frasi' + (lesson.grammar ? ' · regola' : '') + ' · quiz. Tocca per ascoltare.';

    const gBox = $('#courseGrammar');
    if (gBox) {
      const g = lesson.grammar;
      if (g && g.r) {
        const attr = (t) => escapeHtml(t).replace(/"/g, '&quot;');
        gBox.hidden = false;
        $('#courseGrammarRule').textContent = g.r;
        $('#courseGrammarEx').innerHTML = (g.ex || [])
          .map(
            (p) =>
              '<div class="phrase-card"><div><div class="en">' + escapeHtml(p[0]) +
              '</div><div class="it">' + escapeHtml(p[1]) +
              '</div></div><button type="button" data-speak-en="' + attr(p[0]) +
              '" aria-label="Ascolta">🔊</button></div>'
          )
          .join('');
        const eb = $('#courseGrammarErr');
        eb.textContent = g.e || '';
        eb.hidden = !g.e;
      } else {
        gBox.hidden = true;
      }
    }

    if ($('#courseWordChips')) {
      $('#courseWordChips').innerHTML = lesson.words
        .map(
          (w) =>
            '<button type="button" class="word-chip" data-en="' +
            escapeHtml(w.en) +
            '" data-it="' +
            escapeHtml(w.it) +
            '"><strong>' +
            escapeHtml(w.en) +
            '</strong><small>' +
            escapeHtml(w.it) +
            '</small></button>'
        )
        .join('');
    }

    if ($('#coursePhraseList')) {
      $('#coursePhraseList').innerHTML = lesson.phrases
        .map(
          (p) =>
            '<div class="phrase-card"><div><div class="en">' +
            escapeHtml(p) +
            '</div>' +
            (lookupSentenceIt(p) ? '<div class="it">' + escapeHtml(lookupSentenceIt(p)) + '</div>' : '') +
            '</div><button type="button" data-speak-en="' +
            escapeHtml(p) +
            '" aria-label="Ascolta">🔊</button></div>'
        )
        .join('');
    }

    setCourseStep('1');
  }

  function renderQuizQ() {
    const box = quizBox();
    if (!box || (!currentLesson && !reviewMode)) return;
    const items = quizItems();
    if (quizIndex >= items.length && reviewMode) {
      const left = errCounts();
      box.innerHTML =
        '<div class="quiz-score">Ripasso finito: ' + quizScore + '/' + items.length + '</div>' +
        '<p class="hint center">' +
        (left.due ? left.due + ' errori ancora da ripassare: rifai il ripasso quando vuoi.' : 'Niente altro da ripassare oggi. Ottimo lavoro!') +
        '</p><button type="button" class="primary-btn" id="reviewDone" style="width:100%">Chiudi</button>';
      $('#reviewDone')?.addEventListener('click', closeReview);
      return;
    }
    if (quizIndex >= items.length) {
      const total = items.length;
      box.innerHTML =
        '<div class="quiz-score">Punteggio: ' +
        quizScore +
        '/' +
        total +
        '</div><p class="hint center">Ottimo. Passa a Completa per salvare.</p><button type="button" class="primary-btn" id="quizToComplete" style="width:100%">Vai a Completa →</button>';
      $('#quizToComplete')?.addEventListener('click', () => setCourseStep('4'));
      setTimeout(() => setCourseStep('4'), 600);
      return;
    }
    const item = items[quizIndex];
    const head =
      '<div class="quiz-q">' + (quizIndex + 1) + '/' + items.length + ' · ' + escapeHtml(item.q) + '</div>';
    if (item.type === 'order') {
      renderOrderQ(box, item, head);
      return;
    }
    const tools =
      item.type === 'listen'
        ? '<div class="quiz-tools"><button type="button" class="ghost-btn" id="quizPlay">🔊 Ascolta</button><button type="button" class="ghost-btn" id="quizPlaySlow">🐢 Lenta</button></div>'
        : '';
    box.innerHTML =
      head +
      tools +
      item.options
        .map(
          (o, i) =>
            '<button type="button" class="quiz-opt" data-qi="' +
            i +
            '">' +
            escapeHtml(o) +
            '</button>'
        )
        .join('');
    if (item.type === 'listen') {
      $('#quizPlay')?.addEventListener('click', () => speak(item.text));
      $('#quizPlaySlow')?.addEventListener('click', () => speak(item.text, 'en-US', 0.65));
      setTimeout(() => speak(item.text), 250);
    }
    $$('.quiz-opt', box).forEach((btn) => {
      btn.addEventListener('click', () => {
        const i = parseInt(btn.dataset.qi, 10);
        const correct = i === item.a;
        if (correct) quizScore++;
        recordQuizResult(item, correct);
        btn.classList.add(correct ? 'correct' : 'wrong');
        $$('.quiz-opt', box).forEach((b) => {
          b.disabled = true;
          if (parseInt(b.dataset.qi, 10) === item.a) b.classList.add('correct');
        });
        setTimeout(() => {
          quizIndex++;
          renderQuizQ();
        }, 650);
      });
    });
  }

  function renderOrderQ(box, item, head) {
    const chosen = [];
    let done = false;
    box.innerHTML =
      head +
      '<div class="quiz-tools"><button type="button" class="ghost-btn" id="quizPlay">🔊 Ascolta</button><button type="button" class="ghost-btn" id="orderReset">Ricomincia</button></div>' +
      '<div class="order-answer" id="orderAns"></div><div class="order-bank" id="orderBank"></div><p class="quiz-fix" id="orderFix"></p>';
    const ans = $('#orderAns', box);
    const bank = $('#orderBank', box);
    const draw = () => {
      ans.innerHTML = chosen
        .map((ti, k) => '<button type="button" class="order-token" data-k="' + k + '">' + escapeHtml(item.tokens[ti]) + '</button>')
        .join('');
      bank.innerHTML = item.tokens
        .map(
          (t, ti) =>
            '<button type="button" class="order-token" data-ti="' + ti + '"' + (chosen.includes(ti) ? ' disabled' : '') + '>' + escapeHtml(t) + '</button>'
        )
        .join('');
    };
    const check = () => {
      done = true;
      const built = chosen.map((ti) => item.tokens[ti]).join(' ');
      const ok = built === item.text;
      if (ok) quizScore++;
      recordQuizResult(item, ok);
      ans.classList.add(ok ? 'correct' : 'wrong');
      if (!ok) $('#orderFix', box).textContent = 'Corretto: ' + item.text;
      $$('.order-token', box).forEach((b) => (b.disabled = true));
      setTimeout(() => {
        quizIndex++;
        renderQuizQ();
      }, ok ? 800 : 1800);
    };
    bank.addEventListener('click', (e) => {
      const b = e.target.closest('[data-ti]');
      if (done || !b || b.disabled) return;
      chosen.push(parseInt(b.dataset.ti, 10));
      draw();
      if (chosen.length === item.tokens.length) check();
    });
    ans.addEventListener('click', (e) => {
      const b = e.target.closest('[data-k]');
      if (done || !b) return;
      chosen.splice(parseInt(b.dataset.k, 10), 1);
      draw();
    });
    $('#orderReset', box).addEventListener('click', () => {
      if (done) return;
      chosen.length = 0;
      draw();
    });
    $('#quizPlay', box).addEventListener('click', () => speak(item.text));
    draw();
  }

  // ─── Wire events ─────────────────────────────────────────
  function init() {
    try { applyCoursePlus(); } catch (e) { console.warn('course plus', e); }
    try { initTheme(); } catch (e) { console.warn(e); }
    try { loadSettings(); } catch (e) { console.warn(e); }
    try { filterOxford(); } catch (e) { console.warn(e); }

    // Nav FIRST so UI always works even if other init fails
    $$('#bottomNav button').forEach((b) =>
      b.addEventListener('click', () => showScreen(b.dataset.screen))
    );
    $$('[data-go]').forEach((b) =>
      b.addEventListener('click', () => showScreen(b.dataset.go))
    );

    try { updateHome(); } catch (e) { console.warn(e); }
    // Tutor: precarica lezioni corso (evita select vuoto)
    setTimeout(() => {
      try {
        if (window.COURSE_A1 && window.COURSE_A1.lessons) {
          fillTutorLessons();
        }
      } catch (e) { console.warn('tutor boot', e); }
    }, 100);
    setTimeout(() => {
      try { fillTutorLessons(); } catch (_) {}
    }, 600);

    try { /* tutor ready when opened */ } catch (e) {}
    try { nextReview(); } catch (e) { console.warn(e); }
    // Oxford: NON avviare audio/carta all'apertura app — solo quando l'utente apre Oxford
    try { filterOxford(); } catch (e) { console.warn(e); }
    try {
      if ($('#oxfordAuto')) $('#oxfordAuto').checked = false;
      const ow = $('#oxfordWord');
      if (ow && (ow.textContent === '—' || !ow.textContent.trim())) {
        $('#oxfordWord').textContent = 'Tocca «Prossima» per iniziare';
        if ($('#oxfordTrans')) $('#oxfordTrans').textContent = '';
        if ($('#oxfordPos')) $('#oxfordPos').textContent = 'Oxford pronto';
        if ($('#oxfordAutoHint')) {
          const n = (oxfordFiltered || []).length || (oxfordCards() || []).length;
          $('#oxfordAutoHint').textContent =
            n + ' parole nel filtro · auto disattivato · scegli il livello e Prossima';
        }
      }
    } catch (e) { console.warn(e); }

    // Theme
    $('#themeToggle').addEventListener('click', () => {
      const cur = document.documentElement.getAttribute('data-theme') || 'dark';
      applyTheme(cur === 'dark' ? 'light' : 'dark');
    });

    // Talk
    const talkInput = $('#talkInput');
    talkInput.addEventListener('input', () => {
      autoResize(talkInput);
      $('#talkSend').disabled = !talkInput.value.trim();
    });
    talkInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        sendTalk();
      }
    });
    $('#talkSend').addEventListener('click', sendTalk);
    let talkRec = null;
    $('#talkMic')?.addEventListener('click', () => {
      const btn = $('#talkMic');
      if (!btn) return;
      if (btn.classList.contains('recording') && talkRec) {
        try { talkRec.stop(); } catch (_) {}
        btn.classList.remove('recording');
        setTalkStatus('');
        return;
      }
      if (!speechAvailable()) {
        setTalkStatus('Microfono non supportato in questo browser.', true);
        return;
      }
      btn.classList.add('recording');
      setTalkStatus('🎙️ Parla in inglese…');
      talkRec = startRecognition(
        'en-US',
        (transcript) => {
          btn.classList.remove('recording');
          const input = $('#talkInput');
          if (input) {
            input.value = transcript;
            autoResize(input);
            const sendBtn = $('#talkSend');
            if (sendBtn) sendBtn.disabled = !transcript.trim();
          }
          setTalkStatus('Hai detto: “' + transcript + '” — invio…');
          // auto-invia → feedback offline + Gemini (se dialogo o chat)
          setTimeout(() => {
            try { sendTalk(); } catch (e) { console.warn(e); }
          }, 200);
        },
        (err) => {
          btn.classList.remove('recording');
          setTalkStatus(err || 'Non ho sentito bene. Riprova.', true);
        }
      );
    });

    $('#clearTalk').addEventListener('click', () => {
      talkHistory = [];
      dialogueState = null;
      $('#talkThread').innerHTML =
        '<div class="empty-chat" id="talkEmpty">Tocca 🎬 o 🎲, poi 💡 Risposta per la frase dello script.</div>';
      setTalkStatus('');
    });
    $('#dlgStart')?.addEventListener('click', () => toggleDialoguePicker());
    $('#dlgRandom')?.addEventListener('click', () => startOfflineDialogue());
    $('#dlgNextHint')?.addEventListener('click', showDialogueHint);
    $('#dlgUseReply')?.addEventListener('click', showDialogueHint);

    // Repeat
    $('#rtDiff').addEventListener('input', () => {
      const v = $('#rtDiff').value;
      $('#rtDiffVal').textContent = v;
      $('#rtDiffBadge').textContent = 'Diff. ' + v + '/10';
    });
    $('#rtNew').addEventListener('click', generateRtSentence);
    $('#rtListen').addEventListener('click', () => {
      if (currentRtSentence) speak(currentRtSentence);
    });
    $('#rtListenBoth')?.addEventListener('click', () => {
      if (!currentRtSentence) return;
      const it =
        currentListenItem?.it ||
        $('#rtItTrans')?.textContent ||
        lookupSentenceIt(currentRtSentence) ||
        '';
      if (it) {
        speakSequence([
          { text: currentRtSentence, lang: 'en-GB', pauseAfter: 400 },
          { text: it, lang: 'it-IT', pauseAfter: 200 }
        ]);
      } else speak(currentRtSentence);
    });
    $('#rtShowIt')?.addEventListener('click', () => {
      const itEl = $('#rtItTrans');
      if (!itEl) return;
      showRtItalian(currentRtSentence, currentListenItem?.it);
      if (itEl.hidden || !itEl.textContent) {
        setRtStatus('Traduzione non disponibile per questa frase.', true);
      }
    });
    let rtRec = null;
    $('#rtMic').addEventListener('click', () => {
      if (!currentRtSentence) {
        setRtStatus('Genera prima una frase.', true);
        return;
      }
      const btn = $('#rtMic');
      if (btn.classList.contains('recording') && rtRec) {
        rtRec.stop();
        btn.classList.remove('recording');
        return;
      }
      btn.classList.add('recording');
      $('#rtHint').textContent = 'Ascolto…';
      recTarget = currentRtSentence;
      rtRec = startRecognition(
        'en-US',
        (t) => {
          btn.classList.remove('recording');
          $('#rtHint').textContent = 'Hai detto: “' + t + '”';
          evaluateRt(t);
        },
        (err) => {
          btn.classList.remove('recording');
          $('#rtHint').textContent = err || 'Riprova';
        }
      );
    });

    // Learn tabs
    $$('#learnTabs .seg').forEach((b) =>
      b.addEventListener('click', () => {
        $$('#learnTabs .seg').forEach((x) => x.classList.remove('active'));
        b.classList.add('active');
        $$('.learn-panel').forEach((p) =>
          p.classList.toggle('active', p.dataset.mode === b.dataset.mode)
        );
        if (b.dataset.mode === 'review') nextReview();
        if (b.dataset.mode === 'list') renderVocabList();
        if (b.dataset.mode === 'write') initWritePanel();
        if (b.dataset.mode === 'oxford') {
          if ($('#oxfordAuto')) $('#oxfordAuto').checked = false;
          clearOxfordAuto();
          // carica carta senza forzare auto-avanzo; audio solo se già su Oxford
          showOxfordCard();
        }
      })
    );

    $('#writeCheck')?.addEventListener('click', checkWriting);
    $('#writeExample')?.addEventListener('click', () => {
      const p = writePromptsForLevel(writeLevelFilter)[writePromptIndex];
      if (!p) return;
      if ($('#writeInput')) $('#writeInput').value = p.example || '';
      const fb = $('#writeFeedback');
      if (fb) {
        fb.hidden = false;
        fb.innerHTML = '<p class="hint">Esempio caricato. Puoi modificarlo e premere Controlla.</p>';
      }
    });
    $('#writeNext')?.addEventListener('click', () => {
      const prompts = writePromptsForLevel(writeLevelFilter);
      if (!prompts.length) return;
      writePromptIndex = (writePromptIndex + 1) % prompts.length;
      loadWritePrompt();
    });

    $('#reviewReveal').addEventListener('click', () => {
      if (!currentReview) return;
      $('#reviewTrans').hidden = false;
      $('#reviewRevealRow').hidden = true;
      $('#reviewRates').hidden = false;
      speak(currentReview.word);
    });
    $$('#reviewRates .rate-btn').forEach((b) =>
      b.addEventListener('click', () => {
        if (!currentReview) return;
        rateCard(currentReview, parseInt(b.dataset.q, 10));
        nextReview();
      })
    );

    $('#oxfordLevel').addEventListener('change', () => {
      filterOxford();
      showOxfordCard();
    });
    const goNextOxford = () => {
      clearOxfordAuto();
      try {
        ttsStop();
      } catch (_) {}
      oxfordIdx = (oxfordIdx + 1) % Math.max(1, oxfordFiltered.length);
      showOxfordCard();
    };
    $('#oxfordNext').addEventListener('click', goNextOxford);
    $('#oxfordNext2')?.addEventListener('click', goNextOxford);
    $('#oxfordAuto')?.addEventListener('change', () => {
      const hint = $('#oxfordAutoHint');
      if ($('#oxfordAuto').checked) {
        if (hint) hint.textContent = 'Auto lento attivo: dopo EN+IT aspetta ~6s e passa avanti';
      } else {
        clearOxfordAuto();
        if (hint) hint.textContent = 'Auto spento — scegli tu: + Vocabolario o Prossima';
      }
    });
    $('#oxfordLevel')?.addEventListener('change', () => clearOxfordAuto());
    $('#oxfordSpeak').addEventListener('click', () => {
      clearOxfordAuto();
      const w = $('#oxfordWord').textContent;
      const t = $('#oxfordTrans').textContent;
      if (w && w !== '—') playOxfordAudio(w, t || '');
    });
    // Tocco sulla card annulla auto-avanza
    $('#oxfordCard')?.addEventListener('click', () => {
      if ($('#oxfordAuto')?.checked) {
        /* non cancellare al primo tocco sui bottoni: gestito dai bottoni */
      }
    });
    $('#oxfordAdd').addEventListener('click', () => {
      const w = $('#oxfordWord').textContent;
      const t = $('#oxfordTrans').textContent;
      if (w && w !== '—') {
        addVocab(w, t.startsWith('(') ? '' : t, $('#oxfordEx').textContent, 'oxford');
        $('#oxfordAdd').textContent = '✓ Aggiunta';
        setTimeout(() => {
          $('#oxfordAdd').textContent = '+ Vocabolario';
        }, 1200);
      }
    });

    $('#manualAdd').addEventListener('click', () => {
      const w = $('#manualWord').value.trim();
      const t = $('#manualTrans').value.trim();
      if (!w) return;
      addVocab(w, t, '', 'manuale');
      $('#manualWord').value = '';
      $('#manualTrans').value = '';
      renderVocabList();
    });
    $('#vocabList').addEventListener('click', (e) => {
      const id = e.target.dataset.del;
      if (!id) return;
      vocab = vocab.filter((v) => v.id !== id);
      saveVocab();
      renderVocabList();
    });

    // Tutor input
    const tutorInput = $('#tutorInput');
    if (tutorInput && !tutorInput.dataset.ready) {
      tutorInput.addEventListener('input', () => {
        autoResize(tutorInput);
        const btn = $('#tutorSend');
        if (btn) btn.disabled = !tutorInput.value.trim();
      });
      tutorInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
          e.preventDefault();
          sendTutorMessage(tutorInput.value);
        }
      });
      tutorInput.dataset.ready = '1';
    }
    $('#tutorSend')?.addEventListener('click', () => {
      sendTutorMessage($('#tutorInput')?.value);
    });
    $('#clearTutor')?.addEventListener('click', () => clearTutorChat());



    // Gemini key
    $('#saveKey')?.addEventListener('click', () => {
      const v = ($('#apiKey')?.value || '').trim();
      if (!v) {
        alert('Incolla la API Key del provider scelto.');
        return;
      }
      try {
        localStorage.setItem(window.QuadernoGemini.keyStorage(), v);
      } catch (e) {
        alert('Impossibile salvare la chiave.');
        return;
      }
      saveSettings();
      updateKeyStatus();
      alert('Chiave salvata su questo dispositivo.');
    });
    $('#clearKey')?.addEventListener('click', () => {
      try {
        localStorage.removeItem(window.QuadernoGemini.keyStorage());
      } catch (_) {}
      if ($('#apiKey')) {
        $('#apiKey').value = '';
        window.QuadernoGemini.fillModelSelect($('#model')?.value);
      }
      updateKeyStatus();
    });
    $('#provider')?.addEventListener('change', () => {
      if ($('#apiKey')) $('#apiKey').value = '';
      window.QuadernoGemini.fillModelSelect('');
      saveSettings();
      updateKeyStatus();
    });
    $('#model')?.addEventListener('change', () => {
      saveSettings();
      updateKeyStatus();
    });
    $('#useGemini')?.addEventListener('change', saveSettings);

    // Settings
    ['level', 'topic', 'autoSpeak', 'speechRate', 'offlineSentences', 'offlineOxford'].forEach((id) => {
      const el = $('#' + id);
      if (!el) return;
      el.addEventListener('change', saveSettings);
      el.addEventListener('input', () => {
        if (id === 'speechRate') $('#rateVal').textContent = el.value;
        saveSettings();
      });
    });

    $('#voiceSelect')?.addEventListener('change', (e) => {
      voicePref = e.target.value || '';
      refreshVoices();
      saveSettings();
    });
    $('#voiceTest')?.addEventListener('click', testVoice);
    loadVoiceList();
    if ('speechSynthesis' in window) {
      const prev = speechSynthesis.onvoiceschanged;
      speechSynthesis.onvoiceschanged = () => {
        if (prev) prev();
        loadVoiceList();
      };
    }

    $('#exportData').addEventListener('click', exportBackup);
    $('#importData').addEventListener('click', () => $('#importFile').click());
    $('#importFile').addEventListener('change', async (e) => {
      const f = e.target.files && e.target.files[0];
      e.target.value = '';
      if (f) await importBackupFile(f);
    });
    $('#wipeData').addEventListener('click', () => {
      if (!confirm('Cancellare vocabolario e impostazioni?')) return;
      vocab = [];
      saveVocab();
      localStorage.removeItem(STORAGE.settings);
      localStorage.removeItem(STORAGE.oxfordCache);
      renderVocabList();
      nextReview();
      alert('Dati azzerati.');
    });

    // Course
    $('#courseList')?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-lesson]');
      if (btn) openLesson(btn.dataset.lesson);
    });
    $('#courseTutorExplain')?.addEventListener('click', () => {
      if (!currentLesson) {
        alert('Apri una lezione del corso.');
        return;
      }
      if (!useGeminiAi()) {
        alert('Inserisci la API Key in Impostazioni.');
        return;
      }
      openTutorForLesson(currentLesson.id, 'explain');
    });
    $('#courseGenPhrases')?.addEventListener('click', () => courseGenFivePhrases());
    $('#courseBack')?.addEventListener('click', showCourseOverview);
    $('#courseUnits')?.addEventListener('click', (e) => {
      const b = e.target.closest('[data-unit]');
      if (!b) return;
      courseUnitFilter = b.dataset.unit;
      renderCourseList();
    });
    $$('#courseSteps .lstep').forEach((b) =>
      b.addEventListener('click', () => setCourseStep(b.dataset.cstep))
    );
    $('#reviewStart')?.addEventListener('click', startReview);
    $('#reviewClose')?.addEventListener('click', closeReview);
    $('#homeReviewCard')?.addEventListener('click', () => {
      showScreen('course');
      showCourseOverview();
      if (errCounts().due) startReview();
    });
    $('#courseToStep2')?.addEventListener('click', () => setCourseStep('2'));
    $('#courseToStep3')?.addEventListener('click', () => setCourseStep('3'));
    $('#courseWordChips')?.addEventListener('click', (e) => {
      const chip = e.target.closest('.word-chip');
      if (!chip) return;
      playOxfordAudio(chip.dataset.en, chip.dataset.it || '');
    });
    $('#coursePhraseList')?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-speak-en]');
      if (btn) speak(btn.dataset.speakEn);
    });
    $('#coursePracticeListen')?.addEventListener('click', () => {
      const t = $('#coursePracticeEn')?.textContent;
      if (t && t !== '—') speak(t);
    });
    $('#rtGemBtn')?.addEventListener('click', () =>
      gemPronounce($('#rtGemBtn'), $('#rtGemOut'), currentRtSentence)
    );
    $('#coursePracticeGem')?.addEventListener('click', () =>
      gemPronounce($('#coursePracticeGem'), $('#coursePracticeGemOut'), $('#coursePracticeEn')?.textContent || '')
    );
    $('#coursePracticeSlow')?.addEventListener('click', () => {
      const t = $('#coursePracticeEn')?.textContent;
      if (t && t !== '—') speak(t, 'en-US', 0.65);
    });
    $('#courseGrammarEx')?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-speak-en]');
      if (btn) speak(btn.dataset.speakEn);
    });
    $('#dictListen')?.addEventListener('click', () => {
      if (!dictTarget) nextDictation();
      speak(dictTarget);
    });
    $('#dictSlow')?.addEventListener('click', () => {
      if (!dictTarget) nextDictation();
      speak(dictTarget, 'en-US', 0.65);
    });
    $('#dictNext')?.addEventListener('click', () => {
      nextDictation();
      speak(dictTarget);
    });
    $('#dictCheck')?.addEventListener('click', () => {
      if (!dictTarget) {
        nextDictation();
        speak(dictTarget);
        return;
      }
      const typed = ($('#dictInput')?.value || '').trim();
      if (!typed) return;
      const fb = wordFeedback(dictTarget, typed);
      $('#dictResult').innerHTML =
        escapeHtml(fb.allOk ? '✓ Perfetto!' : '△ Controlla le parole in rosso') + '<div>' + fb.html + '</div>';
      if (fb.allOk) touchStudy(0, 'course');
    });
    $('#coursePracticeNext')?.addEventListener('click', () => {
      if (!currentLesson) return;
      practiceIdx = (practiceIdx + 1) % currentLesson.phrases.length;
      setupPractice();
    });
    let courseRec = null;
    $('#coursePracticeSpeak')?.addEventListener('click', () => {
      const target = $('#coursePracticeEn')?.textContent || '';
      const btn = $('#coursePracticeSpeak');
      if (!target || target === '—') return;
      if (btn.classList.contains('recording') && courseRec) {
        courseRec.stop();
        btn.classList.remove('recording');
        return;
      }
      btn.classList.add('recording');
      $('#coursePracticeResult').textContent = 'Ascolto…';
      recTarget = target;
      courseRec = startRecognition(
        'en-US',
        (t) => {
          btn.classList.remove('recording');
          const r = offlineEvaluate(target, t);
          $('#coursePracticeResult').innerHTML =
            escapeHtml((r.ok ? '✓ ' : '✗ ') + r.feedback + ' — Hai detto: “' + t + '”') +
            '<div class="wordfb">' + wordFeedback(target, t).html + '</div>';
        },
        (err) => {
          btn.classList.remove('recording');
          $('#coursePracticeResult').textContent = err || 'Riprova';
        }
      );
    });
    function completeCurrentLesson() {
      if (!currentLesson) return;
      const prog = loadCourseProgress();
      prog.done[currentLesson.id] = true;
      touchStudy(0, 'course');
      prog.quiz[currentLesson.id] = {
        score: quizScore,
        total: quizItems().length
      };
      saveCourseProgress(prog);
      updateHome();
      showCourseOverview();
    }
    $('#courseCompleteBtn')?.addEventListener('click', completeCurrentLesson);
    $('#courseJumpComplete')?.addEventListener('click', () => setCourseStep('4'));
    const listenAll = () => {
      if (!currentLesson) return;
      const items = [];
      currentLesson.words.forEach((w) => {
        items.push({ text: w.en, lang: 'en-US', pauseAfter: 300 });
        items.push({ text: (w.it || '').split('/')[0].trim(), lang: 'it-IT', pauseAfter: 250 });
      });
      currentLesson.phrases.forEach((p) => {
        items.push({ text: p, lang: 'en-US', pauseAfter: 500 });
      });
      speakSequence(items.filter((x) => x.text));
    };
    $('#courseListenAll')?.addEventListener('click', listenAll);
    $('#courseListenAll2')?.addEventListener('click', listenAll);

    // Install PWA
    let deferredPrompt = null;
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      deferredPrompt = e;
      const btn = $('#installBtn');
      if (btn) btn.style.display = 'block';
      const hint = $('#installHint');
      if (hint) hint.textContent = 'Puoi installare Quaderno come app.';
    });
    $('#installBtn')?.addEventListener('click', async () => {
      if (!deferredPrompt) {
        alert('Usa il menu del browser → Aggiungi a schermata Home.');
        return;
      }
      deferredPrompt.prompt();
      await deferredPrompt.userChoice;
      deferredPrompt = null;
      const btn = $('#installBtn');
      if (btn) btn.style.display = 'none';
    });

    // Backup rapido
    $('#backupNow')?.addEventListener('click', exportBackup);

    // SW
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }
  }

  // build AI: la chiave resta in localStorage

  // Helper per i moduli esterni (js/words.js)
  window.QuadernoApp = {
    speak,
    ttsStop,
    speechAvailable,
    startRecognition: (lang, onResult, onError, target) => {
      recTarget = target || '';
      return startRecognition(lang, onResult, onError);
    },
    offlineEvaluate,
    lookupSentenceIt,
    touchStudy,
    showScreen,
    courseDone: (id) => !!(loadCourseProgress().done || {})[id],
    openCourseLesson: (id) => {
      showScreen('course');
      setTimeout(() => openLesson(id), 30);
    }
  };

  document.addEventListener('visibilitychange', onStudyVisibility);
  window.addEventListener('pagehide', () => flushStudyTime(false));

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
