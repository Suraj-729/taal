package app.taal.widget

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.util.Log
import android.util.SizeF
import android.widget.RemoteViews
import app.taal.steps.R
import java.time.LocalDate
import kotlin.math.min
import kotlin.math.sqrt
import org.json.JSONObject

/**
 * The home screen widget. The app hands it finished numbers whenever they change. Android also
 * wakes it every half hour, so it moves on to a new day, and picks up new steps, by itself.
 */
class TaalWidget : AppWidgetProvider() {
  override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
    draw(context, manager, ids)
    if (!readsSteps(context)) return

    val pending = goAsync()
    val main = Handler(Looper.getMainLooper())
    var finished = false
    // Always runs on the main thread, and only the first call counts.
    fun finish(steps: LiveSteps?) {
      if (finished) return
      finished = true
      main.removeCallbacksAndMessages(null)
      if (steps != null) {
        saveSteps(context, steps)
        draw(context, manager, ids)
      }
      pending.finish()
    }
    main.postDelayed({ finish(null) }, STEPS_TIMEOUT_MS)
    TodaySteps.read(context, ::finish)
  }

  override fun onAppWidgetOptionsChanged(
    context: Context,
    manager: AppWidgetManager,
    id: Int,
    options: Bundle,
  ) = draw(context, manager, intArrayOf(id))

  companion object {
    private const val STEPS_TIMEOUT_MS = 8000L
    private const val FALLBACK_WIDTH = 340f
    private const val FALLBACK_HEIGHT = 280f
    /** Android refuses widgets whose pictures hold more pixels than 1.5 screens. Stay well under. */
    private const val MAX_PIXELS = 1_600_000f

    private const val STORE = "taal_widget"
    private const val DAY = "day"
    private const val STEPS = "steps"

    private fun store(context: Context) = context.getSharedPreferences(STORE, Context.MODE_PRIVATE)

    /** Keeps the app's latest numbers and shows them on every Taal widget. */
    fun save(context: Context, day: String) {
      store(context).edit().putString(DAY, day).apply()
      drawAll(context)
    }

    /** Forgets everything, for when all data is deleted. */
    fun clear(context: Context) {
      store(context).edit().clear().commit()
      drawAll(context)
    }

    fun ids(context: Context): IntArray =
      AppWidgetManager.getInstance(context).getAppWidgetIds(ComponentName(context, TaalWidget::class.java))

    private fun drawAll(context: Context) {
      val ids = ids(context)
      if (ids.isNotEmpty()) draw(context, AppWidgetManager.getInstance(context), ids)
    }

    /** The app says whether this phone's steps come from Health Connect. */
    private fun readsSteps(context: Context): Boolean {
      val day = store(context).getString(DAY, null) ?: return false
      return TodaySteps.isAllowed(context) && JSONObject(day).optBoolean("healthConnect")
    }

    private fun saveSteps(context: Context, live: LiveSteps) {
      val json = JSONObject().put("day", live.day).put("steps", live.steps).put("at", live.at)
      store(context).edit().putString(STEPS, json.toString()).apply()
    }

    private fun load(context: Context): WidgetDay? {
      val saved = store(context).getString(DAY, null) ?: return null
      return try {
        val live = store(context).getString(STEPS, null)?.let(::JSONObject)?.let {
          LiveSteps(it.getString("day"), it.getInt("steps"), it.getLong("at"))
        }
        WidgetDay.from(saved, live, LocalDate.now(), System.currentTimeMillis())
      } catch (error: Exception) {
        // Saved by a different version of the app. Opening Taal writes it again.
        Log.w("TaalWidget", "Could not read the saved day", error)
        null
      }
    }

    /** One at a time: the app and Android can both ask, and the latest numbers have to win. */
    @Synchronized
    private fun draw(context: Context, manager: AppWidgetManager, ids: IntArray) {
      val day = load(context)
      val painter = WidgetPainter(
        context.resources.getFont(R.font.taal_heavy),
        context.resources.getFont(R.font.taal_strong),
      )
      for (id in ids) {
        val sizes = sizesOf(manager.getAppWidgetOptions(id))
        val views = sizes.associateWith { viewsFor(context, painter, day, it, sizes.size) }
        manager.updateAppWidget(
          id,
          if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) RemoteViews(views) else views.values.first(),
        )
      }
    }

    /** The sizes this widget can have right now, usually one upright and one sideways. */
    private fun sizesOf(options: Bundle): List<SizeF> {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
        @Suppress("DEPRECATION")
        val sizes = options.getParcelableArrayList<SizeF>(AppWidgetManager.OPTION_APPWIDGET_SIZES)
        val usable = sizes.orEmpty().filter { it.width > 0 && it.height > 0 }.distinct().take(4)
        if (usable.isNotEmpty()) return usable
      }
      // Upright, a widget is as narrow and as tall as it gets.
      val width = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH).toFloat()
      val height = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT).toFloat()
      return listOf(
        if (width > 0 && height > 0) SizeF(width, height) else SizeF(FALLBACK_WIDTH, FALLBACK_HEIGHT),
      )
    }

    private fun viewsFor(
      context: Context,
      painter: WidgetPainter,
      day: WidgetDay?,
      size: SizeF,
      pictures: Int,
    ): RemoteViews {
      val screen = context.resources.displayMetrics.density
      val sharpest = sqrt(MAX_PIXELS / pictures / (size.width * size.height))
      val density = min(screen, sharpest)
      val painted = painter.paint(day, size.width, size.height, density)

      return RemoteViews(context.packageName, R.layout.taal_widget).apply {
        setImageViewBitmap(R.id.taal_widget_art, painted.bitmap)
        setContentDescription(R.id.taal_widget_art, describe(day))
        open(context)?.let { setOnClickPendingIntent(R.id.taal_widget_art, it) }

        // The Food button is an empty view, padded until it covers the calories in the picture.
        val food = painted.food
        setViewVisibility(
          R.id.taal_widget_food,
          if (food == null) android.view.View.GONE else android.view.View.VISIBLE,
        )
        if (food != null) {
          val scale = screen / density
          setViewPadding(
            R.id.taal_widget_food_area,
            (food.left * scale).toInt(),
            (food.top * scale).toInt(),
            ((painted.bitmap.width - food.right) * scale).toInt().coerceAtLeast(0),
            ((painted.bitmap.height - food.bottom) * scale).toInt().coerceAtLeast(0),
          )
          setOnClickPendingIntent(R.id.taal_widget_food, openFood(context))
        }
      }
    }

    private const val FLAGS = PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT

    private fun open(context: Context): PendingIntent? =
      context.packageManager.getLaunchIntentForPackage(context.packageName)?.let {
        PendingIntent.getActivity(context, 0, it, FLAGS)
      }

    private fun openFood(context: Context): PendingIntent {
      val intent = Intent(Intent.ACTION_VIEW, Uri.parse("taal:///food"))
        .setPackage(context.packageName)
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      return PendingIntent.getActivity(context, 1, intent, FLAGS)
    }

    /** Everything in the picture, for people who listen to their screen. */
    private fun describe(day: WidgetDay?): String {
      if (day == null) return "Taal. Open the app to begin."
      val steps = if (day.steps == null) {
        "Steps not counted yet"
      } else {
        "${day.steps} of ${day.stepGoal} steps" +
          (day.stepsFrom?.let { ", as of ${WidgetPainter.clock(it)}" } ?: "")
      }
      return listOfNotNull(
        "Taal today",
        steps,
        "About ${day.eaten} of ${day.kcalTarget} calories eaten",
        "About ${day.burned} burned",
        "${day.glasses} of ${day.glassGoal} glasses of water",
        "${day.protein} of ${day.proteinGoal} grams of protein",
        "${day.fibre} of ${day.fibreGoal} grams of fibre",
        day.streak?.takeIf { it > 0 }?.let { "Streak: $it" },
      ).joinToString(". ")
    }
  }
}
