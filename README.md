# Quaderno d'Inglese — build PERSONALE con Gemini

**Non pubblicare su Play Store / App Store.**

Questa cartella è una copia privata basata su v16.32 offline, con:

- API **Gemini** (chiave tua in Impostazioni)
- Correzione **Scrivi** con AI (oltre al feedback offline)
- **Chat libera** in Dialoghi (senza script 🎬) se c’è la chiave
- Valutazione extra su **Ripeti** con AI
- Fallback offline se manca chiave o rete

## Setup

1. Apri [Google AI Studio](https://aistudio.google.com/apikey) e crea una API key
2. Apri l’app → **Impostazioni** → incolla chiave → **Salva chiave**
3. Lascia attivo «Usa AI quando la chiave è presente»

La chiave resta solo in `localStorage` del browser/dispositivo.

## Differenza vs build store

| | Offline (store) | Questa (Gemini) |
|--|-----------------|-----------------|
| Rete | Non serve | Serve per AI |
| API key | No | Sì (tua) |
| Play Store | Sì | **No** |
