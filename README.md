# Quaderno d'Inglese — build PERSONALE con AI (Groq gratis / DeepSeek)

**Non pubblicare su Play Store / App Store.**

Questa cartella è una copia privata basata su v16.32 offline, con:

- AI a scelta in Impostazioni: **Groq** (gratis, predefinito) o **DeepSeek** (a pagamento) — prima era Gemini
- Sezione **Parole** (barra in basso): lezioni a esercizi (presentazione, ascolta e scegli, componi la parola, completa la frase, pronuncia), ripasso dilazionato, dizionario con preferiti, lezioni personali, 27 lezioni tematiche + Oxford 3000 per livello
- Correzione **Scrivi** con AI (oltre al feedback offline)
- **Chat libera** in Dialoghi (senza script 🎬) se c’è la chiave
- Valutazione pronuncia su **Ripeti** con AI (con Groq: registrazione trascritta da Whisper; con DeepSeek: riconoscimento vocale del telefono)
- Fallback offline se manca chiave o rete

## Setup

1. Apri [Groq Console](https://console.groq.com/keys) → **Create API Key** (gratis, `gsk_…`).
   In alternativa [DeepSeek](https://platform.deepseek.com/api_keys) (a pagamento, `sk-…`)
2. Apri l’app → **Impostazioni** → scegli il **Provider** → incolla chiave → **Salva chiave**
3. Lascia attivo «Usa AI quando la chiave è presente»

La chiave resta solo in `localStorage` del browser/dispositivo.

## Differenza vs build store

| | Offline (store) | Questa (AI) |
|--|-----------------|-----------------|
| Rete | Non serve | Serve per AI |
| API key | No | Sì (tua) |
| Play Store | Sì | **No** |
