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

## Aggiornamenti automatici (dalla 1.1.0)

L'app Android controlla ogni 12 ore le GitHub Releases di questo repo: se
c'è una build più nuova arriva una notifica; toccandola (o da
**Impostazioni → App → «Controlla aggiornamenti»**) vedi le note, scarichi
l'APK e lo installi sopra l'app attuale, senza disinstallare e senza
perdere dati e chiave Gemini. L'interruttore «Avvisi automatici nuove
versioni» spegne solo le notifiche; il controllo manuale resta.

### Passo manuale unico (workflow)

Il connettore GitHub non può scrivere in `.github/workflows`, quindi una
volta sola, **prima di unire la PR degli aggiornamenti**:

1. Apri `docs/workflow-build-apk.yml` in questo repo e copia tutto il
   contenuto.
2. Su GitHub apri `.github/workflows/build-apk.yml` → matita (modifica) →
   sostituisci tutto con il contenuto copiato → commit su `main`.

Il nuovo workflow mantiene tutti gli step attuali e in più: gira sulle
pull request (compilazione e test, nessuna release), imposta
`versionName` da `package.json` e `versionCode = 1000+run_number`, e a
ogni push su `main` pubblica la release `v<versione>-b<build>` con
`quaderno-gemini.apk` (note = messaggio del commit).

### Prima installazione della 1.1.0

Dopo il passo manuale e l'unione della PR, la build su `main` pubblica la
release `v1.1.0-b<build>`: scarica `quaderno-gemini.apk` da lì e installalo
**sopra la 1.0.0 attuale, senza disinstallare** (stessa chiave di firma
fissa di sempre: dati e chiave Gemini restano). Android chiederà una volta
il permesso di installare app sconosciute e quello per le notifiche. Da
lì in poi gli aggiornamenti arrivano da soli con la notifica.

## Differenza vs build store

| | Offline (store) | Questa (Gemini) |
|--|-----------------|-----------------|
| Rete | Non serve | Serve per AI |
| API key | No | Sì (tua) |
| Play Store | Sì | **No** |
