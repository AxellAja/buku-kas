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
    private static final int[] ROWS = { R.id.w_row1, R.id.w_row2, R.id.w_row3 };
    private static final int[] NAMES = { R.id.w_name1, R.id.w_name2, R.id.w_name3 };
    private static final int[] AMOUNTS = { R.id.w_amt1, R.id.w_amt2, R.id.w_amt3 };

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
        String total = "—";
        String month = context.getString(R.string.bukukas_widget_empty);
        JSONArray lines = null;
        try {
            String saved = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(KEY, "{}");
            JSONObject data = new JSONObject(saved);
            total = data.optString("total", total);
            month = data.optString("month", month);
            lines = data.optJSONArray("lines");
        } catch (Exception e) {
            // Data rusak: tampilkan keadaan kosong.
        }
        views.setTextViewText(R.id.w_total, total);
        views.setTextViewText(R.id.w_month, month);
        for (int i = 0; i < ROWS.length; i++) {
            JSONObject row = lines == null ? null : lines.optJSONObject(i);
            views.setViewVisibility(ROWS[i], row == null ? View.GONE : View.VISIBLE);
            if (row == null) continue;
            views.setTextViewText(NAMES[i], row.optString("label"));
            views.setTextViewText(AMOUNTS[i], row.optString("amount"));
        }
        Intent open = context.getPackageManager().getLaunchIntentForPackage(context.getPackageName());
        if (open != null) {
            views.setOnClickPendingIntent(R.id.w_root,
                PendingIntent.getActivity(context, 0, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
        }
        return views;
    }
}
