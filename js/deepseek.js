/* DeepSeek helper — solo build personale, non per store.
   API compatibile OpenAI: https://api.deepseek.com/chat/completions
   Espone ancora window.QuadernoGemini per compatibilità con app.js. */
(function (global) {
  'use strict';

  const API_URL = 'https://api.deepseek.com/chat/completions';
  const KEY_STORAGE = 'quaderno_v16_deepseek_key';
  const DEFAULT_MODEL = 'deepseek-chat';
  const FALLBACK_MODELS = ['deepseek-chat', 'deepseek-reasoner'];

  let abortController = null;

  function getKey() {
    try {
      return (
        (localStorage.getItem(KEY_STORAGE) || '').trim() ||
        (document.querySelector('#apiKey') && document.querySelector('#apiKey').value.trim()) ||
        ''
      );
    } catch (_) {
      return '';
    }
  }

  function getModel() {
    const sel = document.querySelector('#model');
    let m = (sel && sel.value.trim()) || DEFAULT_MODEL;
    // Impostazioni vecchie (modelli Gemini) → DeepSeek
    if (!/^deepseek-/i.test(m)) {
      m = DEFAULT_MODEL;
      if (sel) sel.value = m;
    }
    return m;
  }

  function modelLabel(m) {
    return String(m || DEFAULT_MODEL).replace(/^deepseek-/, 'DeepSeek · ');
  }

  function hasKey() {
    return !!getKey();
  }

  function extractJson(raw) {
    let text = String(raw || '').trim();
    if (!text) throw new Error('Risposta vuota da DeepSeek.');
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
    throw new Error('DeepSeek non ha restituito JSON valido.');
  }

  function friendlyError(msg) {
    const m = String(msg || '');
    if (/402|insufficient balance|balance/i.test(m)) return 'Credito DeepSeek esaurito: ricarica su platform.deepseek.com.';
    if (/api key|authentication|401|403/i.test(m)) return 'API Key DeepSeek non valida o non autorizzata.';
    if (/429|quota|rate/i.test(m)) return 'Limite richieste DeepSeek: riprova tra poco.';
    if (/503|overload|busy/i.test(m)) return 'Server DeepSeek occupato: riprova tra poco.';
    if (/Failed to fetch|NetworkError|network/i.test(m)) return 'Rete non disponibile per DeepSeek.';
    if (m.length > 180) return 'Errore DeepSeek. Controlla chiave e modello.';
    return m || 'Errore DeepSeek.';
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
    let errMsg = 'DeepSeek (' + res.status + ')';
    try {
      const d = await res.json();
      if (d && d.error && d.error.message) errMsg += ': ' + d.error.message;
    } catch (_) {}
    return errMsg;
  }

  function finish(model, fullText) {
    if (!fullText.trim()) throw new Error('Risposta vuota da DeepSeek.');
    try {
      global.__lastGeminiModel = model;
    } catch (_) {}
    const hint = document.querySelector('#topModelHint');
    if (hint) hint.textContent = modelLabel(model);
    try {
      return extractJson(fullText);
    } catch (_) {
      return { text: fullText, raw: fullText };
    }
  }

  /** opts: { temperature, maxTokens, json } */
  async function request(systemPrompt, userText, history, onChunk, opts) {
    const key = getKey();
    if (!key) throw new Error('Inserisci la API Key DeepSeek in Impostazioni.');
    opts = opts || {};

    const preferred = getModel();
    const models = [preferred, ...FALLBACK_MODELS.filter((m) => m !== preferred)];
    const messages = buildMessages(systemPrompt, userText, history || []);
    let lastError = null;

    abortController = new AbortController();

    for (const model of models) {
      try {
        const reasoner = /reasoner/i.test(model);
        const body = {
          model,
          messages,
          stream: !!onChunk,
          // il reasoner conta anche il ragionamento nei token
          max_tokens: reasoner ? 8192 : opts.maxTokens || 2048
        };
        if (!reasoner) body.temperature = opts.temperature != null ? opts.temperature : 0.7;
        if (opts.json && !reasoner) body.response_format = { type: 'json_object' };

        const res = await fetch(API_URL, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: 'Bearer ' + key
          },
          signal: abortController.signal,
          body: JSON.stringify(body)
        });

        if (!res.ok) {
          const errMsg = await readError(res);
          if (res.status === 404 || /model not exist|not found|not supported/i.test(errMsg)) {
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
              // reasoning_content (solo reasoner) viene ignorato
              if (delta && delta.content) {
                fullText += delta.content;
                onChunk(fullText);
              }
            } catch (_) {}
          }
        }

        return finish(model, fullText);
      } catch (e) {
        if (e.name === 'AbortError') throw e;
        lastError = e;
        if (/model not exist|not found|not supported|404/i.test(String(e.message || ''))) continue;
        throw e;
      }
    }
    throw lastError || new Error('DeepSeek non disponibile.');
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

  function abort() {
    try {
      if (abortController) abortController.abort();
    } catch (_) {}
    abortController = null;
  }

  const api = {
    KEY_STORAGE,
    getKey,
    getModel,
    modelLabel,
    hasKey,
    callGemini,
    callGeminiStream,
    callJson,
    supportsAudio: false,
    extractJson,
    friendlyError,
    abort,
    FALLBACK_MODELS
  };
  global.QuadernoAI = api;
  global.QuadernoGemini = api;
})(window);
