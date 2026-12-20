/* Aggiornamenti automatici (Impostazioni → App).
   Nell'app Android parla con il plugin locale AppUpdater
   (plugins/app-updater): controllo GitHub Releases ogni 12 ore,
   notifica, download e installazione guidata.
   Nel browser il plugin non esiste: si mostra solo la versione. */
(function () {
  'use strict';

  function nativeUpdater() {
    var C = window.Capacitor;
    if (C && C.isNativePlatform && C.isNativePlatform()) {
      return (C.Plugins && C.Plugins.AppUpdater) || null;
    }
    return null;
  }

  function initUpdater() {
    var versionEl = document.getElementById('appVersion');
    var checkBtn = document.getElementById('checkUpdates');
    var autoToggle = document.getElementById('autoUpdateCheck');
    var statusEl = document.getElementById('updateStatus');
    if (!checkBtn || !autoToggle) return;

    var plugin = nativeUpdater();
    if (!plugin) {
      autoToggle.disabled = true;
      if (statusEl) {
        statusEl.textContent =
          'Gli aggiornamenti automatici funzionano nell\u2019app Android installata.';
      }
      checkBtn.addEventListener('click', function () {
        alert('Il controllo aggiornamenti \u00e8 disponibile nell\u2019app Android installata.');
      });
      return;
    }

    plugin
      .getState()
      .then(function (state) {
        if (versionEl && state) {
          versionEl.textContent =
            'Versione ' + state.versionName + ' (build ' + state.versionCode + ')';
        }
        if (state) autoToggle.checked = !!state.autoCheck;
        if (statusEl) {
          statusEl.textContent =
            'Ogni 12 ore l\u2019app controlla se c\u2019\u00e8 una nuova versione e ti avvisa con una notifica.';
        }
      })
      .catch(function () {
        if (statusEl) statusEl.textContent = 'Stato aggiornamenti non disponibile.';
      });

    checkBtn.addEventListener('click', function () {
      plugin.checkNow().catch(function () {
        alert('Controllo aggiornamenti non riuscito. Riprova.');
      });
    });

    autoToggle.addEventListener('change', function () {
      var enabled = autoToggle.checked;
      plugin
        .setAutoCheck({ enabled: enabled })
        .then(function (result) {
          if (result) autoToggle.checked = !!result.autoCheck;
        })
        .catch(function () {
          autoToggle.checked = !enabled;
          alert('Impossibile salvare l\u2019impostazione. Riprova.');
        });
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initUpdater);
  } else {
    initUpdater();
  }
})();
