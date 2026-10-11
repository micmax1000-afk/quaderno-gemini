/* AI helper multi-provider (Groq gratis, DeepSeek) — solo build personale, non per store.
   Tutti i provider usano l'API compatibile OpenAI (/chat/completions).
   Espone window.QuadernoAI e, per compatibilità con app.js, window.QuadernoGemini. */
(function (global) {
  'use strict';

  const PROVIDERS = {
    groq: {
      name: 'Groq',
      url: 'https://api.groq.com/openai/v1/chat/completions',
      sttUrl: 'https://api.groq.com/openai/v1/audio/transcriptions',
      sttModel: 'whisper-large-v3-turbo',
      keyStorage: 'quaderno_v16_groq_key',
      keyPlaceholder: 'gsk_…',
      keyHelp: 'Gratis: console.groq.com → API Keys → Create API Key (nessuna carta).',
      models: [
        { id: 'openai/gpt-oss-120b', label: 'GPT OSS 120B (consigliato)' },
        { id: 'openai/gpt-oss-20b', label: 'GPT OSS 20B (più veloce)' },
        { id: 'qwen/qwen3.8-27b', label: 'Qwen 3.8 27B' }
      ]
    },
    deepseek: {
      name: 'DeepSeek',
      url: 'https://api.deepseek.com/chat/completions',
      keyStorage: 'quaderno_v16_deepseek_key',
      keyPlaceholder: 'sk-…',
      keyHelp: 'A pagamento (economico): platform.deepseek.com → API keys.',
      models: [
        { id: 'deepseek-chat', label: 'deepseek-chat (veloce)' },
        { id: 'deepseek-reasoner', label: 'deepseek-reasoner (ragiona, più lento)' }
      ]
    }
  };
  const DEFAULT_PROVIDER = 'groq';

  let abortController = null;

  function getProviderId() {
    const sel = document.querySelector('#provider');
    const v = sel && sel.value;
    return PROVIDERS[v] ? v : DEFAULT_PROVIDER;
  }

  function provider() {
    return PROVIDERS[getProviderId()];
  }

  function keyStorage() {
    return provider().keyStorage;
  }

  function getKey() {
    try {
      return (
        (localStorage.getItem(keyStorage()) || '').trim() ||
        (document.querySelector('#apiKey') && document.querySelector('#apiKey').value.trim()) ||
        ''
      );
    } catch (_) {
      return '';
    }
  }

  function hasKey() {
    return !!getKey();
  }

  function getModel() {
    const p = provider();
    const sel = document.querySelector('#model');
    let m = sel && sel.value.trim();
    if (!p.models.some((x) => x.id === m)) {
      m = p.models[0].id;
      if (sel) sel.value = m;
    }
    return m;
  }

  /** Riempie il menu modelli per il provider scelto. */
  function fillModelSelect(selected) {
    const p = provider();
    const sel = document.querySelector('#model');
    if (sel) {
      sel.innerHTML = '';
      p.models.forEach((x) => {
        const o = document.createElement('option');
        o.value = x.id;
        o.textContent = x.label;
        sel.appendChild(o);
      });
      sel.value = p.models.some((x) => x.id === selected) ? selected : p.models[0].id;
    }
    const inp = document.querySelector('#apiKey');
    if (inp) inp.placeholder = hasKeyStored() ? '•••• salvata' : p.keyPlaceholder;
    const help = document.querySelector('#providerHelp');
    if (help) help.textContent = p.keyHelp;
  }

  function hasKeyStored() {
    try {
      return !!(localStorage.getItem(keyStorage()) || '').trim();
    } catch (_) {
      return false;
    }
  }

  function modelLabel(m) {
    const id = String(m || getModel());
    return provider().name + ' · ' + id.replace(/^[^/]+\//, '').replace(/^deepseek-/, '');
  }

  function extractJson(raw) {
    let text = String(raw || '').trim();
    if (!text) throw new Error('Risposta vuota dall’AI.');
    const fence = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fence) text = fence[1].trim();
    try {
      return JSON.parse(text);
    } catch (_) {}
    const start = text.indexOf('{');
    const end = text.lastIndexOf('}');
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(text.slice(start, end + 1));
      } catch (_) {}
    }
    throw new Error('L’AI non ha restituito JSON valido.');
  }

  function friendlyError(msg) {
    const n = provider().name;
    const m = String(msg || '');
    if (/402|insufficient balance|balance/i.test(m)) return 'Credito ' + n + ' esaurito.';
    if (/api key|authentication|invalid_api_key|401|403/i.test(m)) return 'API Key ' + n + ' non valida o non autorizzata.';
    if (/429|quota|rate/i.test(m)) return 'Limite gratuito ' + n + ' raggiunto: riprova tra poco.';
    if (/503|overload|busy|capacity/i.test(m)) return 'Server ' + n + ' occupato: riprova tra poco.';
    if (/Failed to fetch|NetworkError|network/i.test(m)) return 'Rete non disponibile per ' + n + '.';
    if (m.length > 180) return 'Errore ' + n + '. Controlla chiave e modello.';
    return m || 'Errore ' + n + '.';
  }

  function buildMessages(systemPrompt, userText, history) {
    const messages = [];
    if (systemPrompt) messages.push({ role: 'system', content: systemPrompt });
    (history || []).forEach((h) => {
      const content = h.text || h.content || '';
      if (!content) return;
      messages.push({ role: h.role === 'user' ? 'user' : 'assistant', content });
    });
    messages.push({ role: 'user', content: userText });
    return messages;
  }

  async function readError(res) {
    let errMsg = provider().name + ' (' + res.status + ')';
    try {
      const d = await res.json();
      if (d && d.error && d.error.message) errMsg += ': ' + d.error.message;
    } catch (_) {}
    return errMsg;
  }

  /** Toglie un eventuale blocco <think>…</think> (modelli che ragionano "ad alta voce"). */
  function stripThink(text) {
    const t = String(text || '');
    if (!/^\s*<think>/i.test(t)) return t;
    const end = t.search(/<\/think>/i);
    return end < 0 ? '' : t.slice(end + 8).replace(/^\s+/, '');
  }

  function finish(model, fullText) {
    fullText = stripThink(fullText);
    if (!fullText.trim()) throw new Error('Risposta vuota dall’AI.');
    try {
      global.__lastGeminiModel = modelLabel(model);
    } catch (_) {}
    const hint = document.querySelector('#topModelHint');
    if (hint) hint.textContent = modelLabel(model);
    try {
      return extractJson(fullText);
    } catch (_) {
      return { text: fullText, raw: fullText };
    }
  }

  function buildBody(pid, model, messages, stream, opts) {
    const body = { model, messages, stream };
    const maxTokens = opts.maxTokens || 2048;
    const temperature = opts.temperature != null ? opts.temperature : 0.7;
    if (pid === 'deepseek' && /reasoner/i.test(model)) {
      body.max_tokens = 8192; // conta anche il ragionamento
      return body;
    }
    if (pid === 'groq' && /gpt-oss/i.test(model)) {
      // modelli "reasoning": poco ragionamento = più veloci; il ragionamento non finisce nel testo
      body.reasoning_effort = 'low';
      body.include_reasoning = false;
      body.max_completion_tokens = maxTokens + 2048;
    } else if (pid === 'groq' && /qwen/i.test(model)) {
      body.max_completion_tokens = maxTokens + 2048; // eventuale <think> viene tolto da stripThink
    } else {
      body.max_tokens = maxTokens;
    }
    body.temperature = temperature;
    if (opts.json) body.response_format = { type: 'json_object' };
    return body;
  }

  /** opts: { temperature, maxTokens, json } */
  async function request(systemPrompt, userText, history, onChunk, opts) {
    const pid = getProviderId();
    const p = PROVIDERS[pid];
    const key = getKey();
    if (!key) throw new Error('Inserisci la API Key ' + p.name + ' in Impostazioni.');
    opts = opts || {};

    const preferred = getModel();
    const models = [preferred, ...p.models.map((x) => x.id).filter((m) => m !== preferred)];
    const messages = buildMessages(systemPrompt, userText, history || []);
    let lastError = null;

    abortController = new AbortController();

    for (const model of models) {
      try {
        const res = await fetch(p.url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: 'Bearer ' + key
          },
          signal: abortController.signal,
          body: JSON.stringify(buildBody(pid, model, messages, !!onChunk, opts))
        });

        if (!res.ok) {
          const errMsg = await readError(res);
          if (res.status === 404 || /model not exist|model_not_found|does not exist|decommissioned|not found|not supported/i.test(errMsg)) {
            lastError = new Error(errMsg);
            continue;
          }
          throw new Error(errMsg);
        }

        if (!onChunk) {
          const json = await res.json();
          const text = (json.choices && json.choices[0] && json.choices[0].message && json.choices[0].message.content) || '';
          return finish(model, text);
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let fullText = '';
        let buffer = '';

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split('\n');
          buffer = lines.pop() || '';
          for (const line of lines) {
            const trimmed = line.trim();
            if (!trimmed.startsWith('data:')) continue;
            const payload = trimmed.slice(5).trim();
            if (!payload || payload === '[DONE]') continue;
            try {
              const json = JSON.parse(payload);
              const delta = json.choices && json.choices[0] && json.choices[0].delta;
              // eventuale ragionamento (reasoning / reasoning_content) viene ignorato
              if (delta && delta.content) {
                fullText += delta.content;
                const visible = stripThink(fullText);
                if (visible) onChunk(visible);
              }
            } catch (_) {}
          }
        }

        return finish(model, fullText);
      } catch (e) {
        if (e.name === 'AbortError') throw e;
        lastError = e;
        if (/model not exist|model_not_found|does not exist|decommissioned|not found|not supported|404/i.test(String(e.message || ''))) continue;
        throw e;
      }
    }
    throw lastError || new Error(p.name + ' non disponibile.');
  }

  async function callGeminiStream(systemPrompt, userText, history, onChunk) {
    return request(systemPrompt, userText, history, onChunk || (() => {}), null);
  }

  async function callGemini(systemPrompt, userText, history) {
    return request(systemPrompt, userText, history, null, null);
  }

  /** Richiesta che deve restituire JSON (modalità json_object). */
  async function callJson(systemPrompt, userText, opts) {
    return request(systemPrompt, userText, [], null, Object.assign({ json: true, temperature: 0.2, maxTokens: 1024 }, opts || {}));
  }

  /** Il provider attuale sa trascrivere audio (Whisper)? */
  function canTranscribe() {
    return !!provider().sttUrl && hasKey();
  }

  /** audio: { mime, data (base64) } → testo trascritto (inglese, letterale). */
  async function transcribe(audio) {
    const p = provider();
    if (!p.sttUrl) throw new Error(p.name + ' non supporta la trascrizione audio.');
    const key = getKey();
    if (!key) throw new Error('Inserisci la API Key ' + p.name + ' in Impostazioni.');
    const bin = atob(audio.data);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const fd = new FormData();
    fd.append('file', new Blob([bytes], { type: audio.mime || 'audio/wav' }), 'speech.wav');
    fd.append('model', p.sttModel);
    fd.append('language', 'en');
    fd.append('temperature', '0');
    fd.append('response_format', 'json');
    abortController = new AbortController();
    const res = await fetch(p.sttUrl, {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + key },
      signal: abortController.signal,
      body: fd
    });
    if (!res.ok) throw new Error(await readError(res));
    const json = await res.json();
    return String((json && json.text) || '').trim();
  }

  function abort() {
    try {
      if (abortController) abortController.abort();
    } catch (_) {}
    abortController = null;
  }

  const api = {
    PROVIDERS,
    DEFAULT_PROVIDER,
    getProviderId,
    keyStorage,
    fillModelSelect,
    getKey,
    getModel,
    modelLabel,
    hasKey,
    callGemini,
    callGeminiStream,
    callJson,
    canTranscribe,
    transcribe,
    extractJson,
    friendlyError,
    abort
  };
  global.QuadernoAI = api;
  global.QuadernoGemini = api;
})(window);
