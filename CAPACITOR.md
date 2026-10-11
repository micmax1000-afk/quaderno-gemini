# Quaderno Gemini — Capacitor + APK (uso privato)

App **personale**, non per Play Store. La API key (Groq o DeepSeek) resta sul dispositivo (Impostazioni).

## ID app
- `appId`: `it.privato.quaderno.gemini`
- Nome: **Quaderno Gemini**

## Build APK con GitHub Actions (consigliato)

1. Crea un repo GitHub (privato) e carica **tutto** il contenuto di questa cartella  
   (incluso `.github/workflows/build-apk.yml`, `package.json`, `capacitor.config.json`).

2. **Actions** → workflow **Build APK** → *Run workflow*  
   (parte anche a ogni push su `main`/`master`).

3. A fine job scarica l’artifact:
   - **`quaderno-gemini-debug-apk`** → installabile sul telefono (sideload)

4. Sul telefono Android: abilita *Installa app sconosciute* per il browser/file manager, apri l’APK.

> L’APK **debug** non serve firmato per uso personale.  
> L’APK **release** del workflow è **unsigned** (non installabile finché non lo firmi in locale).

## Build in locale (Ubuntu)

```bash
# Prerequisiti: Node 20, JDK 17+, Android SDK
cd questa-cartella
npm install
npx cap add android
npx cap sync android
cd android && ./gradlew assembleDebug
# APK: android/app/build/outputs/apk/debug/app-debug.apk
```

Apri in Android Studio:
```bash
npx cap open android
```

## Microfono e rete
- `INTERNET` → chiamate AI (Groq / DeepSeek)  
- `RECORD_AUDIO` → Ripeti / speech (se il browser WebView lo espone)

## Dopo ogni modifica alla PWA
```bash
npx cap sync android
# poi rebuild APK (locale o Actions)
```

## Non pubblicare
Non caricare questa build sul Play Store con la tua chiave o senza policy adeguate.

## Firma fissa (aggiornare senza disinstallare)
La Action usa `resources/signing/quaderno-debug.keystore` (chiave debug fissa, password `android`,
alias `androiddebugkey`). Così ogni APK nuovo si installa sopra il precedente e i dati restano.
Tieni il repo **privato**. Se cambi la chiave, dovrai disinstallare l'app una volta.

## Icone e splash
Sorgenti in `resources/icon-background.svg` e `resources/icon-foreground.svg`.
Le risorse Android già generate sono in `resources/android-res/` e la Action le copia
nel progetto dopo `cap add android`.

## Backup
Impostazioni → Dati → «Esporta backup» apre la condivisione di Android (Drive, WhatsApp, file).
«Ripristina» rilegge il file. La API key non è inclusa nel backup.
