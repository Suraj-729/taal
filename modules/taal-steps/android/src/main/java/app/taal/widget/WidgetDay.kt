package app.taal.widget

import java.time.LocalDate
import kotlin.math.max
import kotlin.math.roundToInt
import org.json.JSONObject

/** Steps the widget read for itself while the app was closed. */
internal data class LiveSteps(val day: String, val steps: Int, val at: Long)

/** Exactly what the widget shows. */
internal data class WidgetDay(
  /** Null when they aren't known: not allowed, or a new day nobody has counted yet. */
  val steps: Int?,
  /** Set when the step count is old enough that the widget should say from when. */
  val stepsFrom: Long?,
  val stepGoal: Int,
  val glasses: Int,
  val glassGoal: Int,
  val eaten: Int,
  val kcalTarget: Int,
  val burned: Int,
  val protein: Int,
  val proteinGoal: Int,
  val fibre: Int,
  val fibreGoal: Int,
  /** Null when only the app can tell. */
  val streak: Int?,
) {
  /** Same order as the blob's layers, from the ground up. Each from 0 to 1. */
  val shares: FloatArray
    get() = floatArrayOf(
      share(steps ?: 0, stepGoal),
      share(glasses, glassGoal),
      share(protein, proteinGoal),
      share(fibre, fibreGoal),
    )

  companion object {
    private const val OLD_AFTER_MS = 45 * 60_000L

    private fun share(value: Int, goal: Int) =
      if (goal > 0) (value.toFloat() / goal).coerceIn(0f, 1f) else 0f

    /**
     * The app does all the maths and saves the result (src/logic/widget.ts). The only things left
     * for here are what changes while the app is closed: midnight, and new steps.
     */
    fun from(saved: String, live: LiveSteps?, today: LocalDate, now: Long): WidgetDay {
      val app = JSONObject(saved)
      val day = LocalDate.parse(app.getString("day"))
      val sameDay = day == today
      // A new day starts at zero, with the targets of a day without any activity.
      val numbers = app.getJSONObject(if (sameDay) "today" else "newDay")
      val appSteps = if (numbers.isNull("steps")) null else numbers.getInt("steps")
      val liveSteps = live?.takeIf { it.day == today.toString() }

      val known = when {
        liveSteps != null -> max(liveSteps.steps, appSteps ?: 0)
        sameDay -> appSteps
        else -> null // counted from zero by nobody, so zero would be a guess
      }
      val extra = max(0, (known ?: 0) - (appSteps ?: 0))
      val countedAt = max(liveSteps?.at ?: 0L, if (sameDay) app.getLong("at") else 0L)

      return WidgetDay(
        steps = known,
        stepsFrom = countedAt.takeIf { known != null && now - it > OLD_AFTER_MS },
        stepGoal = app.getInt("stepGoal"),
        glasses = numbers.getInt("glasses"),
        glassGoal = app.getInt("glassGoal"),
        eaten = numbers.getInt("eaten"),
        kcalTarget = numbers.getInt("kcalTarget") + (extra * app.getDouble("targetPerStep")).roundToInt(),
        burned = numbers.getInt("burned") + (extra * app.getDouble("burnedPerStep")).roundToInt(),
        protein = numbers.getInt("protein"),
        proteinGoal = app.getInt("proteinGoal"),
        fibre = numbers.getInt("fibre"),
        fibreGoal = numbers.getInt("fibreGoal") + (extra * app.getDouble("fibreGoalPerStep")).roundToInt(),
        streak = when {
          sameDay -> app.getInt("streak")
          // Yesterday already counted, so the streak is safe until tonight.
          day.plusDays(1) == today && app.getBoolean("dayCounted") -> app.getInt("streak")
          else -> null
        },
      )
    }
  }
}
