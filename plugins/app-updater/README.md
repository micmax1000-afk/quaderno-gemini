# app-updater

Plugin locale Capacitor per l'aggiornamento automatico di Quaderno Gemini
da GitHub Releases (`micmax1000-afk/quaderno-gemini`).

Serve in forma di plugin perché `android/` viene generato in CI
(`cap add android`) e non è nel repo: permessi
(`REQUEST_INSTALL_PACKAGES`, `POST_NOTIFICATIONS`) e FileProvider per l'APK
scaricato nella cache (`update/`) stanno nel suo `AndroidManifest.xml` e il
manifest merger li unisce a quello dell'app.

## Come funziona

- A ogni push su `main` il workflow pubblica una release
  `v<versione>-b<1000+run_number>` con `quaderno-gemini.apk`; il numero di
  build è lo stesso `versionCode` impostato dal workflow nell'app.
- `UpdateWorker` controlla le release ogni 12 ore (WorkManager, solo con
  rete): bozze, prerelease e tag `-prova` sono esclusi; se la build è più
  nuova dell'installata arriva una notifica, una sola volta per build.
- Toccando la notifica (o «Controlla aggiornamenti» in Impostazioni → App)
  si apre il dialogo con le note: «Aggiorna» scarica l'APK con progresso,
  verifica che la firma sia la stessa dell'app installata e avvia
  l'installazione (con il permesso «installa app sconosciute» chiesto da
  Android la prima volta). Dopo l'aggiornamento compare una volta il
  dialogo «Novità» con le note della release.
- L'interruttore in Impostazioni → App accende/spegne gli avvisi automatici;
  il controllo manuale resta sempre disponibile.

La logica pura (`UpdateLogic`: lettura release, confronto build, esclusioni)
è provata dai test unitari in `android/src/test`, eseguiti dal workflow con
`./gradlew testDebugUnitTest`.
