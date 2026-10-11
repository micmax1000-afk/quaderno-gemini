# Quaderno d'Inglese — build PERSONALE con DeepSeek

**Non pubblicare su Play Store / App Store.**

Questa cartella è una copia privata basata su v16.32 offline, con:

- API **DeepSeek** (chiave tua in Impostazioni) — prima era Gemini
- Correzione **Scrivi** con AI (oltre al feedback offline)
- **Chat libera** in Dialoghi (senza script 🎬) se c’è la chiave
- Valutazione extra su **Ripeti** con AI (il riconoscimento vocale trascrive, DeepSeek valuta il testo: DeepSeek non accetta audio)
- Fallback offline se manca chiave o rete

## Setup

1. Apri [DeepSeek Platform](https://platform.deepseek.com/api_keys), ricarica un piccolo credito e crea una API key (`sk-…`)
2. Apri l’app → **Impostazioni** → incolla chiave → **Salva chiave**
3. Lascia attivo «Usa AI quando la chiave è presente»

La chiave resta solo in `localStorage` del browser/dispositivo.

## Differenza vs build store

| | Offline (store) | Questa (DeepSeek) |
|--|-----------------|-----------------|
| Rete | Non serve | Serve per AI |
| API key | No | Sì (tua) |
| Play Store | Sì | **No** |
