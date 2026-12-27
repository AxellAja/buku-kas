package com.axellaja.bukukas;

import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

// Fitur Android milik Buku Kas yang tidak disediakan plugin resmi Capacitor.
@CapacitorPlugin(name = "BukuKas")
public class BukuKasPlugin extends Plugin {

    // Membuka aplikasi lain (e-wallet atau bank) seperti mengetuk ikonnya. Tidak membaca apa pun darinya.
    // Aplikasinya harus terdaftar di <queries> pada AndroidManifest supaya terlihat di Android 11 ke atas.
    @PluginMethod
    public void openApp(PluginCall call) {
        String pkg = call.getString("packageName");
        if (pkg == null || pkg.isEmpty()) {
            call.reject("packageName kosong");
            return;
        }
        boolean opened = false;
        Intent intent = getContext().getPackageManager().getLaunchIntentForPackage(pkg);
        if (intent != null) {
            try {
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                getContext().startActivity(intent);
                opened = true;
            } catch (ActivityNotFoundException e) {
                opened = false;
            } catch (RuntimeException e) {
                call.reject("Aplikasi belum bisa dibuka", e);
                return;
            }
        }
        JSObject result = new JSObject();
        result.put("opened", opened);
        call.resolve(result);
    }

    // Menyimpan potret untuk widget layar utama lalu menggambar ulang widgetnya.
    @PluginMethod
    public void setWidgetData(PluginCall call) {
        String json = call.getString("json");
        if (json == null) {
            call.reject("json kosong");
            return;
        }
        getContext().getSharedPreferences(BukuKasWidget.PREFS, Context.MODE_PRIVATE).edit().putString(BukuKasWidget.KEY, json).apply();
        BukuKasWidget.refresh(getContext());
        call.resolve();
    }
}
