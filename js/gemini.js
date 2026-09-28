/* Gemini helper — solo build personale, non per store */
(function (global) {
  'use strict';

  const FALLBACK_MODELS = [
    'gemini-3.6-flash',
    'gemini-3.5-flash',
    'gemini-3.5-flash-lite',
    'gemini-3.1-flash-lite',
    'gemini-3.7-flash',
    'gemini-3.8-flash'
  ];

  let abortController = null;

  function getKey() {
    try {
      return (
        (localStorage.getItem('quaderno_v16_gemini_key') || '').trim() ||
        (document.querySelector('#apiKey') && document.querySelector('#apiKey').value.trim()) ||
        ''
      );
    } catch (_) {
      return '';
    }
  }

  function getModel() {
    const sel = document.querySelector('#model');
    let m = (sel && sel.value.trim()) || 'gemini-3.6-flash';
    // Solo modelli Gemini 3+
    if (/gemini-[12]\.|gemini-1\.5|gemini-2\./i.test(m)) {
      m = 'gemini-3.6-flash';
      if (sel) sel.value = m;
    }
    return m;
  }

  function hasKey() {
    return !!getKey();
  }

  function extractJson(raw) {
    let text = String(raw || '').trim();
    if (!text) throw new Error('Risposta vuota da Gemini.');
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
    throw new Error('Gemini non ha restituito JSON valido.');
  }

  function friendlyError(msg) {
    const m = String(msg || '');
    if (/api key|API_KEY|403|401/i.test(m)) return 'API Key Gemini non valida o non autorizzata.';
    if (/429|quota|rate/i.test(m)) return 'Limite richieste Gemini: riprova tra poco.';
    if (/Failed to fetch|NetworkError|network/i.test(m)) return 'Rete non disponibile per Gemini.';
    if (m.length > 180) return 'Errore Gemini. Controlla chiave e modello.';
    return m || 'Errore Gemini.';
  }

  function buildContents(userText, history) {
    const contents = [];
    (history || []).forEach((h) => {
      contents.push({
        role: h.role === 'user' ? 'user' : 'model',
        parts: [{ text: h.text || h.content || '' }]
      });
    });
    contents.push({ role: 'user', parts: [{ text: userText }] });
    return contents;
  }

  async function callGeminiStream(systemPrompt, userText, history, onChunk) {
    const key = getKey();
    if (!key) throw new Error('Inserisci la API Key Gemini in Impostazioni.');

    const preferred = getModel();
    const models = [preferred, ...FALLBACK_MODELS.filter((m) => m !== preferred)];
    const contents = buildContents(userText, history || []);
    let lastError = null;

    abortController = new AbortController();

    for (const model of models) {
      try {
        const url =
          'https://generativelanguage.googleapis.com/v1beta/models/' +
          encodeURIComponent(model) +
          ':streamGenerateContent?alt=sse&key=' +
          encodeURIComponent(key);

        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: abortController.signal,
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemPrompt }] },
            contents,
            generationConfig: {
              temperature: 0.7,
              maxOutputTokens: 2048
            }
          })
        });

        if (!res.ok) {
          let errMsg = 'Gemini (' + res.status + ')';
          try {
            const d = await res.json();
            errMsg = d.error?.message || errMsg;
          } catch (_) {}
          if (res.status === 404 || /not found|not supported/i.test(errMsg)) {
            lastError = new Error(errMsg);
            continue;
          }
          throw new Error(errMsg);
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
              const parts = json.candidates?.[0]?.content?.parts || [];
              for (const part of parts) {
                if (part.text) {
                  fullText += part.text;
                  if (onChunk) onChunk(fullText);
                }
              }
            } catch (_) {}
          }
        }

        if (!fullText.trim()) throw new Error('Risposta vuota da Gemini.');
        try {
          global.__lastGeminiModel = model;
        } catch (_) {}
        const hint = document.querySelector('#topModelHint');
        if (hint) hint.textContent = model.replace(/^gemini-/, 'AI · ');
        try {
          return extractJson(fullText);
        } catch (_) {
          return { text: fullText, raw: fullText };
        }
      } catch (e) {
        if (e.name === 'AbortError') throw e;
        lastError = e;
        if (/not found|not supported|404/i.test(String(e.message || ''))) continue;
        throw e;
      }
    }
    throw lastError || new Error('Gemini non disponibile.');
  }

  async function callGemini(systemPrompt, userText, history) {
    return callGeminiStream(systemPrompt, userText, history, null);
  }

  /** Una richiesta con audio (base64) + testo. Risposta JSON. Solo su azione esplicita dell'utente. */
  async function callGeminiAudio(systemPrompt, userText, audio) {
    const key = getKey();
    if (!key) throw new Error('Inserisci la API Key Gemini in Impostazioni.');
    const preferred = getModel();
    const models = [preferred, ...FALLBACK_MODELS.filter((m) => m !== preferred)];
    let lastError = null;
    abortController = new AbortController();
    for (const model of models) {
      try {
        const url =
          'https://generativelanguage.googleapis.com/v1beta/models/' +
          encodeURIComponent(model) +
          ':generateContent?key=' +
          encodeURIComponent(key);
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: abortController.signal,
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemPrompt }] },
            contents: [
              {
                role: 'user',
                parts: [{ text: userText }, { inlineData: { mimeType: audio.mime, data: audio.data } }]
              }
            ],
            generationConfig: {
              temperature: 0.2,
              maxOutputTokens: 1024,
              responseMimeType: 'application/json'
            }
          })
        });
        if (!res.ok) {
          let errMsg = 'Gemini (' + res.status + ')';
          try {
            const d = await res.json();
            errMsg = (d.error && d.error.message) || errMsg;
          } catch (_) {}
          if (res.status === 404 || /not found|not supported/i.test(errMsg)) {
            lastError = new Error(errMsg);
            continue;
          }
          throw new Error(errMsg);
        }
        const json = await res.json();
        const parts = (json.candidates && json.candidates[0] && json.candidates[0].content && json.candidates[0].content.parts) || [];
        const text = parts.map((p) => p.text || '').join('');
        if (!text.trim()) throw new Error('Risposta vuota da Gemini.');
        try {
          global.__lastGeminiModel = model;
        } catch (_) {}
        return extractJson(text);
      } catch (e) {
        if (e.name === 'AbortError') throw e;
        lastError = e;
        if (/not found|not supported|404/i.test(String(e.message || ''))) continue;
        throw e;
      }
    }
    throw lastError || new Error('Gemini non disponibile.');
  }

  function abort() {
    try {
      if (abortController) abortController.abort();
    } catch (_) {}
    abortController = null;
  }

  global.QuadernoGemini = {
    getKey,
    getModel,
    hasKey,
    callGemini,
    callGeminiStream,
    callGeminiAudio,
    extractJson,
    friendlyError,
    abort,
    FALLBACK_MODELS
  };
})(window);
