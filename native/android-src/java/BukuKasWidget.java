package com.axellaja.bukukas;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.view.View;
import android.widget.RemoteViews;
import org.json.JSONArray;
import org.json.JSONObject;

// Widget layar utama. Hanya menampilkan potret yang dikirim aplikasi (js/widget.js); tidak membaca apa pun sendiri.
public class BukuKasWidget extends AppWidgetProvider {
    static final String PREFS = "bukukas";
    static final String KEY = "widget";
    private static final int[] LINES = { R.id.w_line1, R.id.w_line2, R.id.w_line3 };

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        for (int id : ids) manager.updateAppWidget(id, views(context));
    }

    static void refresh(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        int[] ids = manager.getAppWidgetIds(new ComponentName(context, BukuKasWidget.class));
        for (int id : ids) manager.updateAppWidget(id, views(context));
    }

    private static RemoteViews views(Context context) {
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.bukukas_widget);
        String total = context.getString(R.string.bukukas_widget_empty);
        String month = "";
        JSONArray lines = null;
        try {
            String saved = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(KEY, "{}");
            JSONObject data = new JSONObject(saved);
            total = data.optString("total", total);
            month = data.optString("month", "");
            lines = data.optJSONArray("lines");
        } catch (Exception e) {
            // Data rusak: tampilkan keadaan kosong.
        }
        views.setTextViewText(R.id.w_total, total);
        views.setTextViewText(R.id.w_month, month);
        for (int i = 0; i < LINES.length; i++) {
            String line = lines == null ? "" : lines.optString(i, "");
            views.setTextViewText(LINES[i], line);
            views.setViewVisibility(LINES[i], line.isEmpty() ? View.GONE : View.VISIBLE);
        }
        Intent open = context.getPackageManager().getLaunchIntentForPackage(context.getPackageName());
        if (open != null) {
            views.setOnClickPendingIntent(R.id.w_root,
                PendingIntent.getActivity(context, 0, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
        }
        return views;
    }
}
