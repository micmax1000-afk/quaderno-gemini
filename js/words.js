/* Parole — lezioni di vocabolario a esercizi (stile flashcard + quiz), dizionario, preferiti.
   Dati: Oxford 3000 + traduzioni offline + lezioni tematiche (data/word-themes.js).
   Usa window.QuadernoApp (voce, riconoscimento vocale) e, se c'è la chiave, l'AI per IPA ed esempi. */
(function (global) {
  'use strict';

  const KEY_PROG = 'quaderno_v16_words';
  const KEY_LESSONS = 'quaderno_v16_word_lessons';
  const KEY_EXTRA = 'quaderno_v16_word_extra';
  const KEY_CUSTOM = 'quaderno_v16_word_custom';
  const KEY_UI = 'quaderno_v16_word_ui';
  const DAY = 86400000;
  const INTERVALS = [0, 1, 3, 7, 14, 30, 60]; // giorni per livello di memoria 0–6
  const NEW_PER_SESSION = 5;
  const REVIEW_PER_SESSION = 8;
  const DICT_PAGE = 60;

  const $ = (sel, el = document) => el.querySelector(sel);
  const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];
  const app = () => global.QuadernoApp || {};
  const ai = () => global.QuadernoGemini;
  const esc = (s) =>
    String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function load(k, fb) {
    try {
      const v = localStorage.getItem(k);
      return v ? JSON.parse(v) : fb;
    } catch (_) {
      return fb;
    }
  }
  function save(k, v) {
    try {
      localStorage.setItem(k, JSON.stringify(v));
    } catch (_) {}
  }
  function shuffle(a) {
    const r = a.slice();
    for (let i = r.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [r[i], r[j]] = [r[j], r[i]];
    }
    return r;
  }
  function speak(text, lang, rate) {
    try {
      app().speak && app().speak(text, lang || 'en-US', rate || 1);
    } catch (_) {}
  }

  // ─── Banca parole ────────────────────────────────────────
  /** "close1" → "close", "bank (money)" → "bank", "a, an" → "a" */
  function cleanEn(w) {
    return String(w || '')
      .replace(/\s*\(.*?\)\s*/g, ' ')
      .replace(/(\D)\d+\b/g, '$1')
      .split(',')[0]
      .replace(/’/g, "'")
      .trim();
  }
  function senseOf(w) {
    const m = String(w || '').match(/\((.*?)\)/);
    return m ? m[1] : '';
  }
  const keyOf = (w) => String(w || '').toLowerCase().trim();

  let DB = null; // Map key → word
  let CLEAN = null; // Map parola pulita → key (prima occorrenza)
  let THEMES = null;

  function buildDb() {
    if (DB) return;
    DB = new Map();
    CLEAN = new Map();
    const it = global.OXFORD_IT || {};
    const cards = (global.OXFORD_3000 && global.OXFORD_3000.cards) || [];
    cards.forEach((c, i) => {
      const t = it[c.word] || it[keyOf(c.word)];
      if (!t || !t.translation) return;
      const k = keyOf(c.word);
      const ex = t.example && !/^example\s*:/i.test(t.example) && t.example.split(' ').length >= 3 ? t.example : '';
      const w = {
        key: k,
        en: cleanEn(c.word),
        sense: senseOf(c.word),
        it: t.translation,
        emoji: '',
        ex,
        level: c.cefr || '',
        pos: c.pos || '',
        order: i
      };
      DB.set(k, w);
      const ck = keyOf(w.en);
      if (!CLEAN.has(ck)) CLEAN.set(ck, k);
    });
    // Lezioni tematiche: emoji + traduzione nel contesto del tema
    THEMES = (global.WORD_THEMES || []).map((t) => ({
      id: 'theme:' + t.id,
      title: t.title,
      icon: t.icon,
      kind: 'theme',
      items: t.words.map((s) => {
        const [en, itx, em] = s.split('|');
        const ck = keyOf(en);
        let k = CLEAN.get(ck);
        if (!k) {
          k = ck;
          DB.set(k, { key: k, en, sense: '', it: itx, emoji: em, ex: '', level: '', pos: '', order: 99999 });
          CLEAN.set(ck, k);
        } else if (!DB.get(k).emoji) {
          DB.get(k).emoji = em;
        }
        return { key: k, it: itx, emoji: em };
      })
    }));
    // Parole aggiunte a mano
    load(KEY_CUSTOM, []).forEach((c) => addToDb(c));
  }

  function addToDb(c) {
    const k = keyOf(c.en);
    if (!k) return null;
    if (!DB.has(k)) {
      DB.set(k, { key: k, en: c.en.trim(), sense: '', it: c.it || '', emoji: c.emoji || '', ex: '', level: '', pos: '', order: 100000, custom: true });
      if (!CLEAN.has(k)) CLEAN.set(k, k);
    }
    return DB.get(k);
  }

  /** Parola completa (dati + extra AI); `over` = traduzione/emoji della lezione. */
  function word(k, over) {
    buildDb();
    const base = DB.get(k);
    if (!base) return null;
    const x = extra()[k] || {};
    const w = Object.assign({}, base, over || {});
    w.ipa = x.ipa || '';
    w.ex = x.ex || base.ex || '';
    w.exIt = x.exIt || (w.ex ? sentenceIt(w.ex) : '');
    return w;
  }

  function sentenceIt(en) {
    const map = global.SENTENCE_IT || {};
    if (map[en]) return map[en];
    try {
      return (app().lookupSentenceIt && app().lookupSentenceIt(en)) || '';
    } catch (_) {
      return '';
    }
  }

  let extraCache = null;
  function extra() {
    if (!extraCache) extraCache = load(KEY_EXTRA, {});
    return extraCache;
  }

  // ─── Progresso (ripetizione dilazionata) ────────────────
  let progCache = null;
  function prog() {
    if (!progCache) progCache = load(KEY_PROG, {});
    return progCache;
  }
  function saveProg() {
    save(KEY_PROG, prog());
  }
  function pOf(k) {
    return prog()[k] || null;
  }
  const isLearned = (k) => ((pOf(k) || {}).l || 0) >= 2;
  const isFav = (k) => !!(pOf(k) || {}).fav;
  function isDue(k, now) {
    const p = pOf(k);
    return !!(p && p.l > 0 && (p.d || 0) <= (now || Date.now()));
  }
  function toggleFav(k) {
    const P = prog();
    P[k] = P[k] || { l: 0, d: 0 };
    P[k].fav = !P[k].fav;
    saveProg();
    return P[k].fav;
  }
  function grade(k, errors, wasNew) {
    const P = prog();
    const p = (P[k] = P[k] || { l: 0, d: 0 });
    p.seen = (p.seen || 0) + 1;
    if (errors) p.ko = (p.ko || 0) + 1;
    else p.ok = (p.ok || 0) + 1;
    if (wasNew || !p.l) p.l = errors ? 1 : 2;
    else p.l = errors ? Math.max(1, p.l - 1) : Math.min(6, p.l + 1);
    p.d = Date.now() + INTERVALS[p.l] * DAY - 3600000; // un'ora di margine
  }
  function dueKeys() {
    const now = Date.now();
    return Object.keys(prog())
      .filter((k) => isDue(k, now) && DB.has(k))
      .sort((a, b) => (prog()[a].d || 0) - (prog()[b].d || 0));
  }

  // ─── Lezioni ─────────────────────────────────────────────
  function customLessons() {
    return load(KEY_LESSONS, []);
  }
  function saveCustomLessons(l) {
    save(KEY_LESSONS, l);
  }
  function oxfordLessons(level) {
    buildDb();
    const list = [...DB.values()].filter((w) => w.level === level).sort((a, b) => a.order - b.order);
    const out = [];
    for (let i = 0; i < list.length; i += 20) {
      const part = list.slice(i, i + 20);
      out.push({
        id: 'ox:' + level + ':' + i,
        title: level + ' · ' + part[0].en + ' – ' + part[part.length - 1].en,
        icon: level,
        kind: 'oxford',
        items: part.map((w) => ({ key: w.key }))
      });
    }
    return out;
  }
  function favLesson() {
    buildDb();
    return {
      id: 'fav',
      title: 'Le mie parole',
      icon: '⭐',
      kind: 'fav',
      items: Object.keys(prog())
        .filter((k) => isFav(k) && DB.has(k))
        .map((k) => ({ key: k }))
    };
  }
  function lessonById(id) {
    buildDb();
    if (id === 'fav') return favLesson();
    if (id === 'review') return { id, title: 'Ripasso', icon: '🔁', kind: 'review', items: dueKeys().map((k) => ({ key: k })) };
    if (id.startsWith('theme:')) return THEMES.find((t) => t.id === id);
    if (id.startsWith('ox:')) return oxfordLessons(id.split(':')[1]).find((l) => l.id === id);
    if (id.startsWith('my:')) {
      const c = customLessons().find((l) => l.id === id);
      return c && { id: c.id, title: c.title, icon: '📝', kind: 'custom', items: c.words.filter((k) => DB.has(k)).map((k) => ({ key: k })) };
    }
    return null;
  }
  function lessonStats(lesson) {
    const total = lesson.items.length;
    const learned = lesson.items.filter((i) => isLearned(i.key)).length;
    return { total, learned, done: total > 0 && learned === total };
  }

  // ─── UI principale ───────────────────────────────────────
  let ui = Object.assign({ tab: 'lessons', oxLevel: 'A1', filter: 'all', dLevel: 'all' }, load(KEY_UI, {}));
  let dictShown = DICT_PAGE;
  let rendered = false;

  function saveUi() {
    save(KEY_UI, { tab: ui.tab, oxLevel: ui.oxLevel, filter: ui.filter, dLevel: ui.dLevel });
  }

  function render() {
    buildDb();
    if (!rendered) bindScreen();
    rendered = true;
    $$('#wdTabs button').forEach((b) => b.classList.toggle('active', b.dataset.wt === ui.tab));
    $$('.wd-panel').forEach((p) => p.classList.toggle('active', p.dataset.wt === ui.tab));
    const s = $('#wdSearch');
    if (s) s.placeholder = ui.tab === 'dict' ? 'Cerca parole (inglese o italiano)' : ui.tab === 'grammar' ? 'Cerca la grammatica' : 'Cerca una lezione';
    $('#wdAddWord') && ($('#wdAddWord').hidden = ui.tab !== 'dict');
    if (ui.tab === 'lessons') renderLessons();
    else if (ui.tab === 'dict') renderDict();
    else renderGrammar();
  }

  function bindScreen() {
    $$('#wdTabs button').forEach((b) =>
      b.addEventListener('click', () => {
        ui.tab = b.dataset.wt;
        dictShown = DICT_PAGE;
        saveUi();
        render();
      })
    );
    let t = null;
    $('#wdSearch')?.addEventListener('input', () => {
      clearTimeout(t);
      t = setTimeout(() => {
        dictShown = DICT_PAGE;
        render();
      }, 180);
    });
    $('#wdAddWord')?.addEventListener('click', addCustomWord);
  }

  function query() {
    return keyOf($('#wdSearch')?.value || '');
  }

  function ring(learned, total) {
    const pct = total ? learned / total : 0;
    const deg = Math.round(pct * 360);
    return '<span class="wd-ring" style="--deg:' + deg + 'deg"></span>';
  }

  function lessonRow(l, sub) {
    const st = lessonStats(l);
    const right = st.done ? '<span class="wd-check">✓</span>' : '<span class="wd-chev">›</span>';
    return (
      '<button type="button" class="wd-row" data-lesson="' + esc(l.id) + '">' +
      '<span class="wd-ico">' + (st.learned && !st.done ? ring(st.learned, st.total) : '') + '<b>' + esc(l.icon) + '</b></span>' +
      '<span class="wd-row-txt"><strong>' + esc(l.title) + '</strong><small>' +
      esc(sub != null ? sub : st.learned + '/' + st.total + ' parole imparate') +
      '</small></span>' + right + '</button>'
    );
  }

  function renderLessons() {
    const box = $('#wdLessons');
    if (!box) return;
    const q = query();
    const match = (l) => !q || keyOf(l.title).includes(q);
    const due = dueKeys();
    const fav = favLesson();
    const next = THEMES.find((t) => !lessonStats(t).done) || THEMES[0];
    let h = '';
    if (!q) {
      h +=
        '<div class="wd-today">' +
        '<div><strong>Oggi</strong><small>' +
        (due.length ? due.length + ' parole da ripassare' : 'Nessun ripasso in attesa') +
        '</small></div>' +
        '<div class="wd-today-btns">' +
        (due.length ? '<button type="button" class="primary-btn" data-lesson="review">🔁 Ripassa</button>' : '') +
        '<button type="button" class="' + (due.length ? 'ghost-btn' : 'primary-btn') + '" data-lesson="' + esc(next.id) + '">▶ ' + esc(next.title) + '</button>' +
        '</div></div>';
    }
    h += '<h3 class="wd-h">Le mie lezioni</h3>';
    if (!q) {
      h +=
        '<button type="button" class="wd-row wd-add" id="wdNewLesson"><span class="wd-ico"><b>＋</b></span>' +
        '<span class="wd-row-txt"><strong>Aggiungi lezione</strong><small>Scegli le parole e crea la tua lezione</small></span><span class="wd-chev">›</span></button>';
    }
    if (match(fav)) h += lessonRow(fav, fav.items.length ? fav.items.length + ' parole salvate · ' + lessonStats(fav).learned + ' imparate' : 'Tocca ☆ nel Dizionario per salvarle');
    customLessons().forEach((c) => {
      const l = lessonById(c.id);
      if (l && match(l)) h += lessonRow(l);
    });
    const themes = THEMES.filter(match);
    if (themes.length) {
      h += '<h3 class="wd-h">Lezioni tematiche</h3>';
      themes.forEach((t) => (h += lessonRow(t)));
    }
    h += '<h3 class="wd-h">Oxford 3000 per livello</h3><div class="chip-row wd-chips">';
    ['A1', 'A2', 'B1', 'B2'].forEach((lv) => {
      h += '<button type="button" class="chip' + (ui.oxLevel === lv ? ' active' : '') + '" data-oxlevel="' + lv + '">' + lv + '</button>';
    });
    h += '</div>';
    oxfordLessons(ui.oxLevel)
      .filter(match)
      .forEach((l) => (h += lessonRow(l)));
    box.innerHTML = h;

    $$('[data-lesson]', box).forEach((b) => b.addEventListener('click', () => openLesson(b.dataset.lesson)));
    $$('[data-oxlevel]', box).forEach((b) =>
      b.addEventListener('click', () => {
        ui.oxLevel = b.dataset.oxlevel;
        saveUi();
        renderLessons();
      })
    );
    $('#wdNewLesson', box)?.addEventListener('click', () => openLessonEditor());
  }

  function openLesson(id) {
    const l = lessonById(id);
    if (!l) return;
    if (!l.items.length) {
      alert(id === 'fav' ? 'Non hai ancora parole salvate: nel Dizionario tocca ☆ accanto a una parola.' : 'Questa lezione non ha parole.');
      return;
    }
    if (l.kind === 'custom') {
      openLessonSheet(l);
      return;
    }
    startSession(l);
  }

  /** Lezione personale: avvia, modifica o elimina. */
  function openLessonSheet(l) {
    const st = lessonStats(l);
    sheet(
      '<h3>' + esc(l.title) + '</h3><p class="hint">' + st.learned + '/' + st.total + ' parole imparate</p>' +
        '<div class="wd-sheet-words">' + l.items.map((i) => '<span class="wd-pill">' + esc(word(i.key).en) + '</span>').join('') + '</div>' +
        '<div class="btn-row"><button type="button" class="primary-btn" data-act="start">▶ Studia</button>' +
        '<button type="button" class="ghost-btn" data-act="edit">✏️ Modifica</button>' +
        '<button type="button" class="ghost-btn" data-act="del">🗑 Elimina</button></div>',
      (act, close) => {
        if (act === 'start') {
          close();
          startSession(l);
        } else if (act === 'edit') {
          close();
          openLessonEditor(l.id);
        } else if (act === 'del') {
          if (!confirm('Eliminare la lezione «' + l.title + '»? Il progresso delle parole resta.')) return;
          saveCustomLessons(customLessons().filter((c) => c.id !== l.id));
          close();
          renderLessons();
        }
      }
    );
  }

  // ─── Foglio modale generico ──────────────────────────────
  function sheet(html, onAct) {
    const ov = document.createElement('div');
    ov.className = 'wd-sheet-ov';
    ov.innerHTML = '<div class="wd-sheet" role="dialog">' + html + '</div>';
    const close = () => ov.remove();
    ov.addEventListener('click', (e) => {
      if (e.target === ov) return close();
      const b = e.target.closest('[data-act]');
      if (b && onAct) onAct(b.dataset.act, close, b, ov);
    });
    (document.getElementById('app') || document.body).appendChild(ov);
    return { ov, close };
  }

  function openLessonEditor(editId) {
    const existing = editId ? customLessons().find((c) => c.id === editId) : null;
    let sel = existing ? existing.words.slice() : [];
    const s = sheet(
      '<h3>' + (existing ? 'Modifica lezione' : 'Nuova lezione') + '</h3>' +
        '<label class="field"><span>Nome</span><input type="text" id="wdLName" maxlength="40" placeholder="Es. Parole del lavoro" value="' + esc(existing ? existing.title : '') + '"></label>' +
        '<div class="wd-sel" id="wdLSel"></div>' +
        '<label class="field"><span>Aggiungi parole</span><input type="search" id="wdLSearch" placeholder="Cerca in inglese o italiano"></label>' +
        '<div class="wd-pick" id="wdLPick"></div>' +
        '<div class="btn-row"><button type="button" class="primary-btn" data-act="save">Salva lezione</button><button type="button" class="ghost-btn" data-act="cancel">Annulla</button></div>',
      (act, close) => {
        if (act === 'cancel') return close();
        if (act === 'save') {
          const title = ($('#wdLName', s.ov).value || '').trim() || 'La mia lezione';
          if (!sel.length) return alert('Aggiungi almeno una parola.');
          const all = customLessons();
          if (existing) {
            const c = all.find((x) => x.id === existing.id);
            c.title = title;
            c.words = sel;
          } else {
            all.push({ id: 'my:' + Date.now().toString(36), title, words: sel });
          }
          saveCustomLessons(all);
          close();
          renderLessons();
        }
      }
    );
    const drawSel = () => {
      $('#wdLSel', s.ov).innerHTML = sel.length
        ? sel.map((k) => '<button type="button" class="wd-pill on" data-rm="' + esc(k) + '">' + esc(word(k).en) + ' ✕</button>').join('')
        : '<p class="hint">Nessuna parola scelta.</p>';
      $$('[data-rm]', s.ov).forEach((b) =>
        b.addEventListener('click', () => {
          sel = sel.filter((k) => k !== b.dataset.rm);
          drawSel();
          drawPick();
        })
      );
    };
    const drawPick = () => {
      const q = keyOf($('#wdLSearch', s.ov).value);
      const box = $('#wdLPick', s.ov);
      if (!q) {
        box.innerHTML = '';
        return;
      }
      const res = searchWords(q).slice(0, 30);
      box.innerHTML = res.length
        ? res
            .map(
              (w) =>
                '<button type="button" class="wd-pick-row" data-add="' + esc(w.key) + '"><span>' + (w.emoji || '') + ' <b>' + esc(w.en) + '</b> · ' + esc(w.it) + '</span><span>' + (sel.includes(w.key) ? '✓' : '＋') + '</span></button>'
            )
            .join('')
        : '<p class="hint">Nessun risultato.</p>';
      $$('[data-add]', box).forEach((b) =>
        b.addEventListener('click', () => {
          const k = b.dataset.add;
          sel = sel.includes(k) ? sel.filter((x) => x !== k) : sel.concat(k);
          drawSel();
          drawPick();
        })
      );
    };
    $('#wdLSearch', s.ov).addEventListener('input', drawPick);
    drawSel();
  }

  // ─── Dizionario ──────────────────────────────────────────
  function searchWords(q) {
    buildDb();
    const all = [...DB.values()];
    if (!q) return all.sort((a, b) => a.order - b.order);
    const starts = [];
    const contains = [];
    all.forEach((w) => {
      const en = keyOf(w.en);
      const it = keyOf(w.it);
      if (en.startsWith(q) || it.startsWith(q) || it.split(/[\s,/]+/).some((p) => p.startsWith(q))) starts.push(w);
      else if (en.includes(q) || it.includes(q)) contains.push(w);
    });
    const byLen = (a, b) => a.en.length - b.en.length || a.order - b.order;
    return starts.sort(byLen).concat(contains.sort(byLen));
  }

  function highlight(sentence, en) {
    const s = esc(sentence);
    const w = String(en || '').trim();
    if (!w) return s;
    const re = new RegExp('\\b(' + w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\w*)', 'i');
    return s.replace(re, '<mark>$1</mark>');
  }

  function avatar(w) {
    if (w.emoji) return '<span class="wd-av">' + w.emoji + '</span>';
    const hue = [...w.en].reduce((a, c) => a + c.charCodeAt(0), 0) % 360;
    return '<span class="wd-av letter" style="--h:' + hue + '">' + esc(w.en.charAt(0).toUpperCase()) + '</span>';
  }

  function renderDict() {
    const box = $('#wdDict');
    if (!box) return;
    const q = query();
    const now = Date.now();
    let list = searchWords(q);
    if (ui.filter === 'fav') list = list.filter((w) => isFav(w.key));
    else if (ui.filter === 'learned') list = list.filter((w) => isLearned(w.key));
    else if (ui.filter === 'due') list = list.filter((w) => isDue(w.key, now));
    else if (ui.filter === 'new') list = list.filter((w) => !pOf(w.key) || !pOf(w.key).l);
    if (ui.dLevel !== 'all') list = list.filter((w) => w.level === ui.dLevel);

    const filters = [
      ['all', 'Tutte'],
      ['fav', '⭐ Salvate'],
      ['learned', '✓ Imparate'],
      ['due', '🔁 Da ripassare'],
      ['new', 'Nuove']
    ];
    let h = '<div class="chip-row wd-chips">';
    filters.forEach(([id, label]) => (h += '<button type="button" class="chip' + (ui.filter === id ? ' active' : '') + '" data-filter="' + id + '">' + label + '</button>'));
    h += '</div><div class="chip-row wd-chips">';
    ['all', 'A1', 'A2', 'B1', 'B2'].forEach((lv) => (h += '<button type="button" class="chip' + (ui.dLevel === lv ? ' active' : '') + '" data-dlevel="' + lv + '">' + (lv === 'all' ? 'Tutti i livelli' : lv) + '</button>'));
    h += '</div><p class="hint wd-count">' + list.length + ' parole</p><div class="wd-list">';
    list.slice(0, dictShown).forEach((w0) => {
      const w = word(w0.key);
      h +=
        '<div class="wd-item" data-k="' + esc(w.key) + '">' +
        '<div class="wd-item-l">' + avatar(w) + (isLearned(w.key) ? '<span class="wd-check sm">✓</span>' : '') + '</div>' +
        '<div class="wd-item-m"><div class="wd-item-t"><strong>' + esc(w.en) + '</strong>' + (w.ipa ? ' <span class="wd-ipa">/' + esc(w.ipa) + '/</span>' : '') +
        (w.level ? ' <span class="wd-lv">' + esc(w.level) + '</span>' : '') + '</div>' +
        '<span class="wd-it">' + esc(w.it) + '</span>' +
        (w.ex ? '<span class="wd-ex">' + highlight(w.ex, w.en) + '</span>' : '') +
        (w.exIt ? '<span class="wd-ex-it">' + esc(w.exIt) + '</span>' : '') +
        '</div>' +
        '<div class="wd-item-r"><button type="button" class="wd-ibtn" data-say="1" aria-label="Ascolta">🔊</button>' +
        '<button type="button" class="wd-ibtn" data-fav="1" aria-label="Salva">' + (isFav(w.key) ? '⭐' : '☆') + '</button></div>' +
        '</div>';
    });
    h += '</div>';
    if (list.length > dictShown) h += '<button type="button" class="ghost-btn wd-more" id="wdMore">Mostra altre (' + (list.length - dictShown) + ')</button>';
    if (!list.length) h += '<p class="hint center">Nessuna parola. ' + (q ? 'Puoi aggiungerla con ＋ in alto.' : '') + '</p>';
    box.innerHTML = h;

    $$('[data-filter]', box).forEach((b) =>
      b.addEventListener('click', () => {
        ui.filter = b.dataset.filter;
        dictShown = DICT_PAGE;
        saveUi();
        renderDict();
      })
    );
    $$('[data-dlevel]', box).forEach((b) =>
      b.addEventListener('click', () => {
        ui.dLevel = b.dataset.dlevel;
        dictShown = DICT_PAGE;
        saveUi();
        renderDict();
      })
    );
    $('#wdMore', box)?.addEventListener('click', () => {
      dictShown += DICT_PAGE * 2;
      renderDict();
    });
    $$('.wd-item', box).forEach((row) => {
      const k = row.dataset.k;
      $('[data-say]', row).addEventListener('click', (e) => {
        e.stopPropagation();
        speak(word(k).en);
      });
      $('[data-fav]', row).addEventListener('click', (e) => {
        e.stopPropagation();
        e.currentTarget.textContent = toggleFav(k) ? '⭐' : '☆';
      });
      row.addEventListener('click', () => openWordSheet(k));
    });
  }

  function openWordSheet(k) {
    const w = word(k);
    const p = pOf(k) || {};
    const status = !p.l ? 'Nuova' : p.l >= 5 ? 'Memorizzata' : p.l >= 2 ? 'Imparata' : 'In studio';
    const next = p.l ? new Date(p.d || Date.now()).toLocaleDateString('it-IT', { day: 'numeric', month: 'short' }) : '';
    const s = sheet(
      '<div class="wd-word-head">' + avatar(w) + '<div><h3>' + esc(w.en) + ' <button type="button" class="wd-ibtn" data-act="say">🔊</button></h3>' +
        (w.ipa ? '<span class="wd-ipa">/' + esc(w.ipa) + '/</span>' : '') +
        '<p class="wd-it big">' + esc(w.it) + '</p>' + (w.sense ? '<p class="hint">(' + esc(w.sense) + ')</p>' : '') + '</div></div>' +
        (w.ex ? '<p class="wd-ex">' + highlight(w.ex, w.en) + ' <button type="button" class="wd-ibtn" data-act="sayex">🔊</button></p>' : '') +
        (w.exIt ? '<p class="wd-ex-it">' + esc(w.exIt) + '</p>' : '') +
        '<p class="hint">Stato: <b>' + status + '</b>' + (next ? ' · prossimo ripasso ' + next : '') + (w.level ? ' · livello ' + esc(w.level) : '') + '</p>' +
        '<div class="btn-row"><button type="button" class="primary-btn" data-act="study">▶ Esercitati</button>' +
        '<button type="button" class="ghost-btn" data-act="fav">' + (isFav(k) ? '⭐ Salvata' : '☆ Salva') + '</button>' +
        (ai() && ai().hasKey() && !w.ipa ? '<button type="button" class="ghost-btn" data-act="ai">🤖 IPA + esempio</button>' : '') +
        '</div>',
      async (act, close, btn) => {
        if (act === 'say') speak(w.en);
        else if (act === 'sayex') speak(w.ex);
        else if (act === 'fav') {
          btn.textContent = toggleFav(k) ? '⭐ Salvata' : '☆ Salva';
          renderDict();
        } else if (act === 'study') {
          close();
          startSession({ id: 'word:' + k, title: w.en, icon: '🔤', kind: 'single', items: [{ key: k }] }, { forceNew: true });
        } else if (act === 'ai') {
          btn.disabled = true;
          btn.textContent = '🤖 …';
          await enrich([w], true);
          close();
          renderDict();
          openWordSheet(k);
        }
      }
    );
    speak(w.en);
    return s;
  }

  function addCustomWord() {
    const q = ($('#wdSearch')?.value || '').trim();
    const s = sheet(
      '<h3>Aggiungi una parola</h3>' +
        '<label class="field"><span>Inglese</span><input type="text" id="wdCEn" value="' + esc(/^[a-z' -]+$/i.test(q) ? q : '') + '" autocapitalize="off"></label>' +
        '<label class="field"><span>Italiano</span><input type="text" id="wdCIt"></label>' +
        '<p class="hint">La parola viene salvata tra «Le mie parole».</p>' +
        '<div class="btn-row"><button type="button" class="primary-btn" data-act="save">Aggiungi</button><button type="button" class="ghost-btn" data-act="cancel">Annulla</button></div>',
      (act, close) => {
        if (act === 'cancel') return close();
        const en = ($('#wdCEn', s.ov).value || '').trim();
        const it = ($('#wdCIt', s.ov).value || '').trim();
        if (!en || !it) return alert('Scrivi la parola in inglese e la traduzione.');
        const list = load(KEY_CUSTOM, []);
        if (!list.some((c) => keyOf(c.en) === keyOf(en))) {
          list.push({ en, it });
          save(KEY_CUSTOM, list);
        }
        const w = addToDb({ en, it });
        if (!isFav(w.key)) toggleFav(w.key);
        close();
        renderDict();
      }
    );
  }

  // ─── Grammatica (dal Corso) ──────────────────────────────
  function renderGrammar() {
    const box = $('#wdGrammar');
    if (!box) return;
    const lessons = (global.COURSE_A1 && global.COURSE_A1.lessons) || [];
    const plus = global.COURSE_PLUS || {};
    const q = query();
    const list = lessons.filter((l) => !q || keyOf(l.title + ' ' + l.level).includes(q));
    box.innerHTML = list.length
      ? list
          .map((l) => {
            const done = app().courseDone && app().courseDone(l.id);
            const rule = plus[l.id] && plus[l.id].g && plus[l.id].g.r;
            return (
              '<button type="button" class="wd-row" data-course="' + esc(l.id) + '"><span class="wd-ico"><b>' + esc(l.level || '') + '</b></span>' +
              '<span class="wd-row-txt"><strong>' + esc(l.title) + '</strong>' + (rule ? '<small>' + esc(rule.slice(0, 70)) + '…</small>' : '') + '</span>' +
              (done ? '<span class="wd-check">✓</span>' : '<span class="wd-chev">›</span>') + '</button>'
            );
          })
          .join('')
      : '<p class="hint center">Nessuna lezione trovata.</p>';
    $$('[data-course]', box).forEach((b) =>
      b.addEventListener('click', () => {
        if (app().openCourseLesson) app().openCourseLesson(b.dataset.course);
      })
    );
  }

  // ─── AI: IPA + esempi (facoltativo, con cache) ──────────
  async function enrich(words, force) {
    const g = ai();
    if (!g || !g.hasKey() || !g.callJson) return;
    const X = extra();
    const todo = words.filter((w) => force || !X[w.key]).slice(0, 12);
    if (!todo.length) return;
    const system =
      "Sei un insegnante d'inglese per italiani. Per ogni parola inglese fornisci: la trascrizione IPA (inglese britannico, senza barre), " +
      'una frase di esempio semplice (livello A2, massimo 10 parole) che contiene la parola ESATTAMENTE come è scritta, ' +
      'con il significato indicato dalla traduzione italiana, e la traduzione italiana naturale della frase. ' +
      'Rispondi SOLO con JSON: {"words":[{"en":"...","ipa":"...","ex":"...","exIt":"..."}]}';
    const user = todo.map((w) => w.en + ' — ' + w.it).join('\n');
    try {
      const data = await g.callJson(system, user, { maxTokens: 1500 });
      const arr = (data && data.words) || [];
      arr.forEach((r) => {
        if (!r || !r.en) return;
        const w = todo.find((t) => keyOf(t.en) === keyOf(r.en));
        if (!w) return;
        X[w.key] = {
          ipa: String(r.ipa || '').replace(/^\/|\/$/g, '').trim(),
          ex: String(r.ex || '').trim(),
          exIt: String(r.exIt || '').trim()
        };
      });
      save(KEY_EXTRA, X);
    } catch (e) {
      console.warn('enrich', e);
    }
  }

  // ─── Sessione di esercizi ────────────────────────────────
  let S = null; // stato sessione

  function containsWord(sentence, en) {
    if (!sentence || !en) return false;
    const re = new RegExp('\\b' + en.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'i');
    return re.test(sentence);
  }
  const spellable = (en) => /^[a-z]{2,12}$/i.test(en);

  async function startSession(lesson, opts) {
    opts = opts || {};
    buildDb();
    const all = lesson.items.map((i) => word(i.key, i.it ? { it: i.it, emoji: i.emoji || DB.get(i.key).emoji } : null)).filter(Boolean);
    let fresh = [];
    let review = [];
    if (lesson.kind === 'review') {
      review = all.slice(0, REVIEW_PER_SESSION);
    } else if (opts.forceNew) {
      fresh = all;
    } else {
      const notLearned = all.filter((w) => !isLearned(w.key));
      const unseen = notLearned.filter((w) => !pOf(w.key) || !pOf(w.key).seen);
      fresh = unseen.concat(notLearned.filter((w) => !unseen.includes(w))).slice(0, NEW_PER_SESSION);
      const now = Date.now();
      review = all.filter((w) => isLearned(w.key) && isDue(w.key, now)).slice(0, 3);
      if (!fresh.length && !review.length) {
        // tutto imparato: ripasso delle parole meno solide
        review = shuffle(all)
          .sort((a, b) => ((pOf(a.key) || {}).l || 0) - ((pOf(b.key) || {}).l || 0))
          .slice(0, NEW_PER_SESSION);
      }
    }
    const words = fresh.concat(review);
    if (!words.length) return;

    openOverlay();
    const body = $('#wsBody');
    body.innerHTML = '<div class="ws-loading"><div class="ws-spin"></div><p>Preparo la lezione…</p></div>';
    $('#wsFoot').hidden = true;

    // IPA ed esempi dall'AI (se c'è la chiave), con limite di tempo
    if (ai() && ai().hasKey() && words.some((w) => !extra()[w.key])) {
      await Promise.race([enrich(words), new Promise((r) => setTimeout(r, 9000))]);
    }
    const ready = (w) => word(w.key, { it: w.it, emoji: w.emoji });
    fresh = fresh.map(ready);
    review = review.map(ready);

    const pool = all.length >= 4 ? all : all.concat([...DB.values()].filter((w) => w.level === 'A1').slice(0, 40));
    const canSpeak = !!(app().speechAvailable && app().speechAvailable());
    const steps = [];
    fresh.forEach((w) => {
      steps.push({ type: 'intro', w });
      steps.push({ type: 'listen', w });
    });
    const practice = [];
    fresh.forEach((w) => {
      practice.push({ type: spellable(w.en) ? 'spell' : 'choose', w });
      if (containsWord(w.ex, w.en)) practice.push({ type: 'blank', w });
      else practice.push({ type: 'choose', w });
      if (canSpeak) practice.push({ type: 'speak', w });
    });
    review.forEach((w) => {
      practice.push({ type: Math.random() < 0.5 ? 'listen' : 'choose', w });
      if (containsWord(w.ex, w.en) && Math.random() < 0.6) practice.push({ type: 'blank', w });
      else if (spellable(w.en)) practice.push({ type: 'spell', w });
      else if (canSpeak) practice.push({ type: 'speak', w });
    });
    // evita due esercizi di fila sulla stessa parola, se possibile
    let pr = shuffle(practice);
    for (let i = 1; i < pr.length; i++) {
      if (pr[i].w.key === pr[i - 1].w.key) {
        const j = pr.findIndex((s, idx) => idx > i && s.w.key !== pr[i - 1].w.key);
        if (j > 0) [pr[i], pr[j]] = [pr[j], pr[i]];
      }
    }
    S = {
      lesson,
      steps: steps.concat(pr),
      i: 0,
      pool,
      fresh: new Set(fresh.map((w) => w.key)),
      words: fresh.concat(review),
      errors: {},
      correct: 0,
      answered: 0,
      noSpeak: false,
      current: null
    };
    showStep();
  }

  function openOverlay() {
    let ov = $('#wsOverlay');
    if (!ov) {
      ov = document.createElement('div');
      ov.id = 'wsOverlay';
      ov.className = 'ws-overlay';
      ov.innerHTML =
        '<div class="ws-top"><button type="button" class="ws-x" id="wsClose" aria-label="Chiudi">✕</button><div class="ws-bar"><i id="wsBar"></i></div></div>' +
        '<div class="ws-body" id="wsBody"></div>' +
        '<div class="ws-fb" id="wsFb" hidden></div>' +
        '<div class="ws-foot" id="wsFoot"><button type="button" class="ws-main" id="wsMain">Verifica</button></div>';
      (document.getElementById('app') || document.body).appendChild(ov);
      $('#wsClose').addEventListener('click', () => {
        if (S && S.i > 0 && S.i < S.steps.length && !confirm('Uscire dalla lezione? Il progresso di questa sessione andrà perso.')) return;
        closeOverlay();
      });
      $('#wsMain').addEventListener('click', onMain);
    }
    ov.hidden = false;
    document.body.classList.add('ws-open');
  }

  function closeOverlay() {
    try {
      app().ttsStop && app().ttsStop();
    } catch (_) {}
    stopRec();
    const ov = $('#wsOverlay');
    if (ov) ov.hidden = true;
    document.body.classList.remove('ws-open');
    S = null;
    render();
  }

  function setBar() {
    const pct = S ? Math.round((S.i / Math.max(1, S.steps.length)) * 100) : 0;
    $('#wsBar').style.width = pct + '%';
  }

  function setMain(label, enabled, cls) {
    const b = $('#wsMain');
    $('#wsFoot').hidden = false;
    b.textContent = label;
    b.disabled = !enabled;
    b.className = 'ws-main' + (cls ? ' ' + cls : '');
  }

  function showStep() {
    stopRec();
    $('#wsFb').hidden = true;
    setBar();
    if (S.i >= S.steps.length) return finish();
    const st = S.steps[S.i];
    if (st.type === 'speak' && S.noSpeak) {
      S.i++;
      return showStep();
    }
    S.current = { st, answered: false, value: null };
    const body = $('#wsBody');
    body.scrollTop = 0;
    ({ intro: rIntro, listen: rListen, choose: rChoose, spell: rSpell, blank: rBlank, speak: rSpeak })[st.type](body, st.w);
  }

  function onMain() {
    if (S && S.finished) return closeOverlay();
    if (!S || !S.current) return;
    const c = S.current;
    if (c.st.type === 'intro' || c.answered) {
      S.i++;
      return showStep();
    }
    if (c.check) c.check();
  }

  /** Registra la risposta e mostra il riquadro di esito. */
  function answer(ok, correctText, extraHtml) {
    const c = S.current;
    if (!c || c.answered) return;
    c.answered = true;
    const w = c.st.w;
    S.answered++;
    if (ok) S.correct++;
    else {
      S.errors[w.key] = (S.errors[w.key] || 0) + 1;
      // riprova più avanti (una sola volta per esercizio)
      if (!c.st.retry) S.steps.push({ type: c.st.type === 'speak' ? 'listen' : c.st.type, w, retry: true });
    }
    const fb = $('#wsFb');
    fb.className = 'ws-fb ' + (ok ? 'ok' : 'ko');
    fb.innerHTML =
      '<strong>' + (ok ? pick(['Esatto!', 'Bravo!', 'Perfetto!', 'Ottimo!']) : 'Non proprio…') + '</strong>' +
      (!ok && correctText ? '<span>Risposta giusta: <b>' + esc(correctText) + '</b></span>' : '') +
      (extraHtml || '');
    fb.hidden = false;
    setMain('Continua', true, ok ? 'ok' : 'ko');
    if (ok) speak(w.en);
  }
  const pick = (a) => a[Math.floor(Math.random() * a.length)];

  function wordHead(w, opts) {
    opts = opts || {};
    return (
      '<div class="ws-head">' +
      (w.emoji ? '<div class="ws-emoji">' + w.emoji + '</div>' : '<div class="ws-emoji letter">' + esc(w.en.charAt(0).toUpperCase()) + '</div>') +
      (opts.en !== false
        ? '<button type="button" class="ws-word" data-say="1"><span class="ws-spk">🔊</span>' + esc(w.en.toUpperCase()) + '</button>' + (w.ipa ? '<div class="ws-ipa">' + esc(w.ipa) + '</div>' : '')
        : '') +
      (opts.it ? '<div class="ws-it-big">' + esc(w.it.toUpperCase()) + '</div>' : '') +
      '</div>'
    );
  }
  function bindSay(body, w) {
    $$('[data-say]', body).forEach((b) => b.addEventListener('click', () => speak(w.en)));
  }

  function distractors(w, n, field) {
    const seen = new Set([keyOf(w[field])]);
    const out = [];
    const cand = shuffle(S.pool.concat(S.words)).filter((x) => x.key !== w.key);
    for (const x of cand) {
      const v = keyOf(x[field]);
      if (!v || seen.has(v)) continue;
      seen.add(v);
      out.push(x);
      if (out.length >= n) break;
    }
    return out;
  }

  // 1) Presentazione
  function rIntro(body, w) {
    body.innerHTML =
      '<p class="ws-label">Parola nuova</p>' +
      wordHead(w) +
      '<div class="ws-it">' + esc(w.it) + '</div>' +
      (w.ex ? '<div class="ws-ex"><button type="button" class="wd-ibtn" data-sayex="1">🔊</button><div class="ws-ex-txt"><span>' + highlight(w.ex, w.en) + '</span>' + (w.exIt ? '<small>' + esc(w.exIt) + '</small>' : '') + '</div></div>' : '') +
      '<button type="button" class="ws-fav" id="wsFav">' + (isFav(w.key) ? '⭐ Salvata' : '☆ Salva tra le mie parole') + '</button>';
    bindSay(body, w);
    $('[data-sayex]', body)?.addEventListener('click', () => speak(w.ex));
    $('#wsFav', body).addEventListener('click', (e) => (e.currentTarget.textContent = toggleFav(w.key) ? '⭐ Salvata' : '☆ Salva tra le mie parole'));
    setMain('Continua', true);
    speak(w.en);
  }

  // 2) Ascolta e scegli la traduzione (schede con immagine)
  function rListen(body, w) {
    const opts = shuffle([w].concat(distractors(w, 3, 'it')));
    body.innerHTML =
      '<p class="ws-label">Ascolta e scegli la traduzione</p>' +
      '<button type="button" class="ws-word" data-say="1"><span class="ws-spk">🔊</span>' + esc(w.en.toUpperCase()) + '</button>' +
      '<div class="ws-cards">' +
      opts.map((o) => '<button type="button" class="ws-card" data-k="' + esc(o.key) + '">' + (o.emoji ? '<span class="ws-card-em">' + o.emoji + '</span>' : '') + '<span>' + esc(o.it) + '</span></button>').join('') +
      '</div>';
    bindSay(body, w);
    choiceLogic(body, '.ws-card', (k) => k === w.key, w.it);
    speak(w.en);
  }

  // 3) Dall'italiano scegli la parola inglese
  function rChoose(body, w) {
    const opts = shuffle([w].concat(distractors(w, 3, 'en')));
    body.innerHTML =
      '<p class="ws-label">Come si dice in inglese?</p>' +
      wordHead(w, { en: false, it: true }) +
      '<div class="ws-opts">' + opts.map((o) => '<button type="button" class="ws-opt" data-k="' + esc(o.key) + '">' + esc(o.en) + '</button>').join('') + '</div>';
    choiceLogic(body, '.ws-opt', (k) => k === w.key, w.en);
  }

  function choiceLogic(body, sel, isRight, correctText) {
    setMain('Verifica', false);
    $$(sel, body).forEach((b) =>
      b.addEventListener('click', () => {
        if (S.current.answered) return;
        $$(sel, body).forEach((x) => x.classList.remove('sel'));
        b.classList.add('sel');
        S.current.value = b.dataset.k;
        setMain('Verifica', true);
      })
    );
    S.current.check = () => {
      const v = S.current.value;
      if (!v) return;
      const ok = isRight(v);
      $$(sel, body).forEach((x) => {
        x.disabled = true;
        if (isRight(x.dataset.k)) x.classList.add('right');
        else if (x.dataset.k === v) x.classList.add('wrong');
      });
      answer(ok, correctText);
    };
  }

  // 4) Componi la parola con le lettere (o con la tastiera)
  function rSpell(body, w) {
    const target = w.en.toLowerCase();
    let letters = shuffle(target.split(''));
    for (let t = 0; t < 5 && letters.join('') === target && target.length > 1; t++) letters = shuffle(letters);
    let placed = []; // indici delle tessere
    let typing = false;
    let hinted = false;
    body.innerHTML =
      '<div class="ws-spell-top"><button type="button" class="ws-tool" id="wsKbd" aria-label="Tastiera">⌨️</button>' +
      '<button type="button" class="ws-tool hint" id="wsHint">💡 lettera</button></div>' +
      '<p class="ws-label">Scrivi in inglese</p>' +
      wordHead(w, { en: false, it: true }) +
      '<div class="ws-slots" id="wsSlots"></div>' +
      '<input type="text" class="ws-type" id="wsType" autocomplete="off" autocapitalize="off" spellcheck="false" hidden placeholder="Scrivi la parola…">' +
      '<div class="ws-tiles" id="wsTiles">' + letters.map((l, i) => '<button type="button" class="ws-tile" data-i="' + i + '">' + esc(l.toUpperCase()) + '</button>').join('') + '</div>';
    const slots = $('#wsSlots', body);
    const tiles = $$('.ws-tile', body);
    const input = $('#wsType', body);
    const draw = () => {
      let h = '';
      for (let j = 0; j < target.length; j++) {
        const ch = placed[j] != null ? letters[placed[j]] : '';
        h += '<button type="button" class="ws-slot' + (ch ? ' full' : '') + '" data-j="' + j + '">' + esc(ch.toUpperCase()) + '</button>';
      }
      slots.innerHTML = h;
      tiles.forEach((t) => (t.disabled = placed.includes(+t.dataset.i)));
      $$('.ws-slot', slots).forEach((s) =>
        s.addEventListener('click', () => {
          if (S.current.answered) return;
          const j = +s.dataset.j;
          if (placed[j] == null) return;
          placed = placed.slice(0, j).concat(placed.slice(j + 1));
          draw();
        })
      );
      setMain('Verifica', placed.length === target.length);
    };
    tiles.forEach((t) =>
      t.addEventListener('click', () => {
        if (S.current.answered || placed.length >= target.length) return;
        placed.push(+t.dataset.i);
        draw();
      })
    );
    $('#wsHint', body).addEventListener('click', () => {
      if (S.current.answered) return;
      hinted = true;
      if (typing) {
        const v = input.value.toLowerCase();
        let n = 0;
        while (n < v.length && v[n] === target[n]) n++;
        input.value = target.slice(0, n + 1);
        input.dispatchEvent(new Event('input'));
        return;
      }
      // tieni il prefisso giusto, poi aggiungi la lettera successiva corretta
      let n = 0;
      while (n < placed.length && letters[placed[n]] === target[n]) n++;
      placed = placed.slice(0, n);
      const idx = letters.findIndex((l, i) => l === target[n] && !placed.includes(i));
      if (idx >= 0) placed.push(idx);
      draw();
    });
    $('#wsKbd', body).addEventListener('click', () => {
      typing = !typing;
      input.hidden = !typing;
      $('#wsTiles', body).hidden = typing;
      slots.hidden = typing;
      if (typing) {
        input.focus();
        setMain('Verifica', !!input.value.trim());
      } else draw();
    });
    input.addEventListener('input', () => setMain('Verifica', !!input.value.trim()));
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && input.value.trim()) S.current.check();
    });
    S.current.check = () => {
      const v = typing ? input.value.trim().toLowerCase() : placed.map((i) => letters[i]).join('');
      if (!v) return;
      const ok = v === target;
      if (!typing)
        $$('.ws-slot', slots).forEach((s, j) => s.classList.add(letters[placed[j]] === target[j] ? 'right' : 'wrong'));
      else input.classList.add(ok ? 'right' : 'wrong');
      tiles.forEach((t) => (t.disabled = true));
      answer(ok && !hinted, w.en, ok && hinted ? '<span>Giusta, ma con un aiuto: la ripeterai più avanti.</span>' : '');
      if (ok && hinted) {
        const fb = $('#wsFb');
        fb.className = 'ws-fb ok';
        $('strong', fb).textContent = 'Quasi!';
      }
    };
    draw();
  }

  // 5) Completa la frase
  function rBlank(body, w) {
    const re = new RegExp('\\b' + w.en.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'i');
    const m = w.ex.match(re);
    const shown = m ? m[0] : w.en;
    const parts = w.ex.split(re);
    const others = distractors(w, 2, 'en').map((o) => o.en);
    const opts = shuffle([shown].concat(others.slice(0, w.ex.length > 40 ? 2 : 1)));
    body.innerHTML =
      '<p class="ws-label">Completa la frase</p>' +
      '<div class="ws-sentence"><span>' + esc(parts[0]) + '<b class="ws-gap" id="wsGap">&nbsp;</b>' + esc(parts.slice(1).join(shown)) + '</span>' +
      (w.exIt ? '<button type="button" class="ws-tool" id="wsTr" aria-label="Traduzione">🌐</button>' : '') + '</div>' +
      '<p class="ws-tr" id="wsTrTxt" hidden>' + esc(w.exIt || '') + '</p>' +
      '<div class="ws-opts two">' + opts.map((o) => '<button type="button" class="ws-opt" data-v="' + esc(o) + '">' + esc(o) + '</button>').join('') + '</div>';
    $('#wsTr', body)?.addEventListener('click', () => ($('#wsTrTxt', body).hidden = !$('#wsTrTxt', body).hidden));
    setMain('Verifica', false);
    $('#wsFoot').hidden = true; // si risponde toccando
    $$('.ws-opt', body).forEach((b) =>
      b.addEventListener('click', () => {
        if (S.current.answered) return;
        const ok = b.dataset.v === shown;
        $('#wsGap', body).textContent = b.dataset.v;
        $('#wsGap', body).classList.add(ok ? 'right' : 'wrong');
        $$('.ws-opt', body).forEach((x) => {
          x.disabled = true;
          if (x.dataset.v === shown) x.classList.add('right');
          else if (x === b) x.classList.add('wrong');
        });
        $('#wsTrTxt', body).hidden = false;
        answer(ok, shown);
        if (ok) setTimeout(() => speak(w.ex), 700);
      })
    );
  }

  // 6) Pronuncia
  let rec = null;
  function stopRec() {
    if (rec) {
      try {
        rec.stop && rec.stop();
      } catch (_) {}
      rec = null;
    }
  }
  function rSpeak(body, w) {
    body.innerHTML =
      '<p class="ws-label">Pronuncia la parola</p>' +
      wordHead(w) +
      '<button type="button" class="ws-mic" id="wsMic" aria-label="Parla">🎙️</button>' +
      '<p class="ws-mic-hint" id="wsMicHint">Tocca il microfono e di’ la parola.</p>' +
      '<button type="button" class="ws-skip" id="wsSkip">Non posso parlare</button>';
    bindSay(body, w);
    $('#wsFoot').hidden = true;
    let tries = 0;
    const mic = $('#wsMic', body);
    const hint = $('#wsMicHint', body);
    mic.addEventListener('click', () => {
      if (S.current.answered) return;
      if (rec) {
        stopRec();
        mic.classList.remove('on');
        return;
      }
      try {
        app().ttsStop && app().ttsStop();
      } catch (_) {}
      mic.classList.add('on');
      hint.textContent = 'Ti ascolto…';
      rec = app().startRecognition(
        'en-US',
        (heard) => {
          rec = null;
          mic.classList.remove('on');
          if (!S || !S.current || S.current.answered) return;
          const ev = app().offlineEvaluate ? app().offlineEvaluate(w.en, heard) : { score: 0 };
          const ok = ev.score >= 0.99 || (w.en.split(' ').length > 1 && ev.ok);
          tries++;
          if (ok) answer(true, '', '<span>Ho sentito: «' + esc(heard) + '»</span>');
          else if (tries < 3) hint.innerHTML = 'Ho sentito «' + esc(heard) + '». Ascolta 🔊 e riprova (' + tries + '/3).';
          else answer(false, w.en, '<span>Ho sentito: «' + esc(heard) + '». Ascolta e ripeti più volte.</span>');
        },
        (err) => {
          rec = null;
          mic.classList.remove('on');
          hint.textContent = (err || 'Non ho sentito bene') + '. Riprova.';
        },
        w.en
      );
      if (!rec) mic.classList.remove('on');
    });
    $('#wsSkip', body).addEventListener('click', () => {
      S.noSpeak = true; // niente più esercizi di pronuncia in questa sessione
      stopRec();
      S.i++;
      showStep();
    });
  }

  function finish() {
    const graded = [];
    S.words.forEach((w) => {
      const errs = S.errors[w.key] || 0;
      grade(w.key, errs, S.fresh.has(w.key));
      graded.push({ w, errs });
    });
    saveProg();
    try {
      app().touchStudy && app().touchStudy(0, 'words');
    } catch (_) {}
    const pct = S.answered ? Math.round((S.correct / S.answered) * 100) : 100;
    const lesson = S.lesson;
    const st = lesson.kind === 'single' || lesson.kind === 'review' ? null : lessonStats(lessonById(lesson.id) || lesson);
    $('#wsBar').style.width = '100%';
    $('#wsFb').hidden = true;
    $('#wsBody').innerHTML =
      '<div class="ws-end"><div class="ws-end-em">' + (pct >= 80 ? '🎉' : pct >= 50 ? '👍' : '💪') + '</div>' +
      '<h2>Lezione completata!</h2>' +
      '<p class="ws-end-score">' + S.correct + '/' + S.answered + ' risposte giuste · ' + pct + '%</p>' +
      (st ? '<p class="hint">' + esc(lesson.title) + ': ' + st.learned + '/' + st.total + ' parole imparate</p>' : '') +
      '<div class="ws-end-list">' +
      graded
        .map(
          (g) =>
            '<div class="ws-end-row">' + (g.w.emoji || '🔤') + ' <b>' + esc(g.w.en) + '</b> <span>' + esc(g.w.it) + '</span>' +
            (g.errs ? '<em class="ko">da ripassare domani</em>' : '<em class="ok">✓ imparata</em>') + '</div>'
        )
        .join('') +
      '</div>' +
      (st && !st.done ? '<button type="button" class="primary-btn ws-end-btn" id="wsAgain">▶ Altre parole di questa lezione</button>' : '') +
      '</div>';
    $('#wsAgain')?.addEventListener('click', () => {
      const l = lessonById(lesson.id);
      if (l) startSession(l);
    });
    setMain('Chiudi', true);
    S.current = null;
    S.finished = true;
  }

  function stats() {
    buildDb();
    const P = prog();
    const keys = Object.keys(P).filter((k) => DB.has(k));
    return {
      learned: keys.filter((k) => P[k].l >= 2).length,
      due: dueKeys().length,
      fav: keys.filter((k) => P[k].fav).length
    };
  }

  global.QuadernoWords = { render, stats, startReview: () => openLesson('review'), openLesson };
})(window);
