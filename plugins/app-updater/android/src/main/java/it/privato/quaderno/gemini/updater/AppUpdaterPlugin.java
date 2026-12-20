package it.privato.quaderno.gemini.updater;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;

import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Ponte tra la UI web (Impostazioni → App) e l'aggiornamento nativo:
 * versione installata, controllo manuale e interruttore degli avvisi.
 * Vive in un plugin locale perché android/ è generato in CI e non è nel
 * repo: all'avvio programma il controllo ogni 12 ore, chiede una volta il
 * permesso notifiche, mostra le «Novità» dopo un aggiornamento e apre il
 * controllo quando l'app parte dal tocco sulla notifica.
 */
@CapacitorPlugin(name = "AppUpdater")
public class AppUpdaterPlugin extends Plugin {

    @Override
    public void load() {
        super.load();
        Activity activity = getActivity();
        if (activity == null) return;
        // Controllo aggiornamenti ogni 12 ore (se l'avviso è acceso).
        Updater.schedule(activity);
        if (!Updater.notificationAsked(activity)) {
            Updater.markNotificationAsked(activity);
            requestNotificationPermission(activity);
        }
        // Dialoghi solo a finestra pronta, per non sovrapporsi all'avvio.
        activity.getWindow().getDecorView().postDelayed(() -> {
            if (activity.isFinishing() || activity.isDestroyed()) return;
            if (!handleUpdateIntent(activity, activity.getIntent())) {
                // «Novità» una volta sola dopo un aggiornamento.
                UpdateDialogs.showNewsAfterUpdate(activity);
            }
        }, 600);
    }

    @Override
    public void handleOnNewIntent(Intent intent) {
        super.handleOnNewIntent(intent);
        Activity activity = getActivity();
        if (activity != null) {
            activity.setIntent(intent);
            handleUpdateIntent(activity, intent);
        }
    }

    /** Tocco sulla notifica di nuova versione: apre subito il controllo. */
    private boolean handleUpdateIntent(Activity activity, Intent intent) {
        if (intent != null && intent.getBooleanExtra(Updater.EXTRA_UPDATE, false)) {
            intent.removeExtra(Updater.EXTRA_UPDATE);
            UpdateDialogs.checkForUpdate(activity, true);
            return true;
        }
        return false;
    }

    private void requestNotificationPermission(Activity activity) {
        if (Build.VERSION.SDK_INT >= 33
                && ContextCompat.checkSelfPermission(activity, Manifest.permission.POST_NOTIFICATIONS)
                        != PackageManager.PERMISSION_GRANTED) {
            ActivityCompat.requestPermissions(
                    activity, new String[]{Manifest.permission.POST_NOTIFICATIONS}, 4402);
        }
    }

    @PluginMethod
    public void getState(PluginCall call) {
        JSObject result = new JSObject();
        result.put("versionName", Updater.installedName(getContext()));
        result.put("versionCode", Updater.installedCode(getContext()));
        result.put("autoCheck", Updater.autoCheck(getContext()));
        call.resolve(result);
    }

    @PluginMethod
    public void checkNow(PluginCall call) {
        Activity activity = getActivity();
        if (activity != null) {
            activity.runOnUiThread(() -> UpdateDialogs.checkForUpdate(activity, true));
        }
        call.resolve();
    }

    @PluginMethod
    public void setAutoCheck(PluginCall call) {
        Boolean enabled = call.getBoolean("enabled", true);
        boolean on = enabled != null && enabled;
        Updater.setAutoCheck(getContext(), on);
        // Riaccendendo gli avvisi è il momento giusto per chiedere il permesso.
        Activity activity = getActivity();
        if (on && activity != null) {
            activity.runOnUiThread(() -> requestNotificationPermission(activity));
        }
        JSObject result = new JSObject();
        result.put("autoCheck", Updater.autoCheck(getContext()));
        call.resolve(result);
    }
}
