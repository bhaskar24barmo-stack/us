package com.onlyus.app.widget

import android.app.AlarmManager
import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.widget.RemoteViews
import com.onlyus.app.MainActivity
import com.onlyus.app.R
import java.util.Calendar
import java.util.concurrent.TimeUnit

class DaysTogetherWidget : AppWidgetProvider() {

    override fun onUpdate(context: Context, appWidgetManager: AppWidgetManager, appWidgetIds: IntArray) {
        for (appWidgetId in appWidgetIds) {
            updateAppWidget(context, appWidgetManager, appWidgetId)
        }
        scheduleMidnightRefresh(context)
    }

    override fun onReceive(context: Context, intent: Intent) {
        super.onReceive(context, intent)
        if (intent.action == ACTION_MIDNIGHT_REFRESH) {
            val mgr = AppWidgetManager.getInstance(context)
            val ids = mgr.getAppWidgetIds(ComponentName(context, DaysTogetherWidget::class.java))
            onUpdate(context, mgr, ids)
        }
    }

    companion object {
        private const val ACTION_MIDNIGHT_REFRESH = "com.onlyus.app.widget.MIDNIGHT_REFRESH"

        private fun parseLocalDateDays(dateStr: String): Long {
            val clean = dateStr.trim().take(10)
            val parts = clean.split("-")
            if (parts.size != 3) return 1L
            val y = parts[0].toIntOrNull() ?: return 1L
            val m = (parts[1].toIntOrNull() ?: return 1L) - 1
            val d = parts[2].toIntOrNull() ?: return 1L

            val start = Calendar.getInstance().apply {
                set(y, m, d, 0, 0, 0)
                set(Calendar.MILLISECOND, 0)
            }
            val now = Calendar.getInstance()
            val today = Calendar.getInstance().apply {
                set(now.get(Calendar.YEAR), now.get(Calendar.MONTH), now.get(Calendar.DAY_OF_MONTH), 0, 0, 0)
                set(Calendar.MILLISECOND, 0)
            }
            val diffDays = TimeUnit.MILLISECONDS.toDays(today.timeInMillis - start.timeInMillis)
            return (diffDays + 1L).coerceAtLeast(1L)
        }

        private fun scheduleMidnightRefresh(context: Context) {
            try {
                val alarm = context.getSystemService(Context.ALARM_SERVICE) as? AlarmManager ?: return
                val intent = Intent(context, DaysTogetherWidget::class.java).apply {
                    action = ACTION_MIDNIGHT_REFRESH
                }
                val pi = PendingIntent.getBroadcast(
                    context,
                    1024,
                    intent,
                    PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
                )
                val nextMidnight = Calendar.getInstance().apply {
                    add(Calendar.DAY_OF_MONTH, 1)
                    set(Calendar.HOUR_OF_DAY, 0)
                    set(Calendar.MINUTE, 1)
                    set(Calendar.SECOND, 0)
                    set(Calendar.MILLISECOND, 0)
                }
                alarm.setInexactRepeating(
                    AlarmManager.RTC,
                    nextMidnight.timeInMillis,
                    AlarmManager.INTERVAL_DAY,
                    pi
                )
            } catch (_: Exception) {}
        }

        fun updateAppWidget(context: Context, appWidgetManager: AppWidgetManager, appWidgetId: Int) {
            val intent = Intent(context, MainActivity::class.java).apply {
                flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
            }

            val pendingIntent = PendingIntent.getActivity(
                context,
                0,
                intent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )

            val views = RemoteViews(context.packageName, R.layout.widget_days_together)
            views.setOnClickPendingIntent(R.id.widget_root, pendingIntent)

            val capPrefs = context.getSharedPreferences("CapacitorStorage", Context.MODE_PRIVATE)
            val legacyPrefs = context.getSharedPreferences("onlyus_widget_prefs", Context.MODE_PRIVATE)

            val startedOn = capPrefs.getString("onlyus_started_on", null)?.takeIf { it.isNotBlank() }
                ?: legacyPrefs.getString("anniversary_date", null)?.takeIf { it.isNotBlank() }
                ?: "2024-01-14"
            val partnerName = capPrefs.getString("onlyus_partner_name", null)?.takeIf { it.isNotBlank() }
                ?: legacyPrefs.getString("partner_name", null)?.takeIf { it.isNotBlank() }
                ?: "Partner"
            val partnerMood = capPrefs.getString("onlyus_partner_mood", null)?.takeIf { it.isNotBlank() }
                ?: legacyPrefs.getString("partner_mood", null)?.takeIf { it.isNotBlank() }
                ?: "Connected"

            val daysTogether = parseLocalDateDays(startedOn)
            views.setTextViewText(R.id.widget_days_count, daysTogether.toString())
            views.setTextViewText(R.id.widget_partner_status, "$partnerName • $partnerMood")

            appWidgetManager.updateAppWidget(appWidgetId, views)
        }
    }
}
