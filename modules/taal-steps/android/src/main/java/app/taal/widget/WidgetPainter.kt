package app.taal.widget

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RectF
import android.graphics.Typeface
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import kotlin.math.min

/** Copied from src/theme/index.ts. One colour per metric, used for nothing else. */
internal object Palette {
  val BASE = 0xFF0E0F12.toInt()
  val INK = 0xFF0E0F12.toInt()
  val TEXT = 0xFFF4F1EA.toInt()
  val MUTED = 0xFFA9A79F.toInt()
  val STONE = 0xFFC8C5BC.toInt()
  val MOVE = 0xFFC8FF2E.toInt()
  val FOOD = 0xFFFF5C4D.toInt()
  val PROTEIN = 0xFF5B8CFF.toInt()
  val FIBRE = 0xFF4FE0B0.toInt()
  val WATER = 0xFFA8E4FF.toInt()
  /** The blob's goals, from the ground up. */
  val LAYERS = intArrayOf(MOVE, WATER, PROTEIN, FIBRE)
}

/** The finished picture, and the part of it that opens Food, in pixels. */
internal class Painted(val bitmap: Bitmap, val food: RectF?)

/**
 * Draws the whole widget as one picture, because Android's widget views can't use the app's fonts
 * or draw the blob. All sizes here are in dp.
 */
internal class WidgetPainter(private val heavy: Typeface, private val strong: Typeface) {
  /** [short] is for when there is no room for [rest]. */
  private class Row(val color: Int, val value: String, val rest: String, val short: String)

  private val text = Paint(Paint.ANTI_ALIAS_FLAG or Paint.SUBPIXEL_TEXT_FLAG)
  private val fill = Paint(Paint.ANTI_ALIAS_FLAG)

  fun paint(day: WidgetDay?, width: Float, height: Float, density: Float): Painted {
    val bitmap = Bitmap.createBitmap(
      (width * density).toInt().coerceAtLeast(1),
      (height * density).toInt().coerceAtLeast(1),
      Bitmap.Config.ARGB_8888,
    )
    val canvas = Canvas(bitmap)
    canvas.scale(density, density)
    val frame = Path().apply { addRoundRect(RectF(0f, 0f, width, height), CORNER, CORNER, Path.Direction.CW) }
    fill.color = Palette.BASE
    canvas.drawPath(frame, fill)
    canvas.clipPath(frame)

    val food = when {
      day == null -> welcome(canvas, width, height)
      width < NARROW -> narrow(canvas, day, width, height)
      height < LOW -> low(canvas, day, width, height)
      else -> full(canvas, day, width, height)
    }
    return Painted(
      bitmap,
      food?.let { RectF(it.left * density, it.top * density, it.right * density, it.bottom * density) },
    )
  }

  /** The blob sits on the calories, with everything else beside it. */
  private fun full(canvas: Canvas, day: WidgetDay, width: Float, height: Float): RectF {
    val slab = (height * 0.36f).coerceIn(92f, 128f)
    val top = height - slab
    val split = width * 0.45f
    blob(canvas, day, 0f, split, PAD * 0.6f, top)
    rows(canvas, listOf(steps(day), water(day), protein(day), fibre(day)), split, width - PAD, PAD * 0.7f, top - PAD * 0.4f)
    calories(canvas, day, top, width, height)
    return RectF(0f, top, width, height)
  }

  /** Too short for the calorie block, so calories become the first line. */
  private fun low(canvas: Canvas, day: WidgetDay, width: Float, height: Float): RectF {
    val split = width * 0.42f
    blob(canvas, day, 0f, split, PAD * 0.6f, height - PAD * 0.7f)
    val rows = listOf(eaten(day), steps(day), water(day), protein(day), fibre(day))
    val shown = rows.take(((height - PAD) / MIN_ROW).toInt().coerceIn(2, rows.size))
    rows(canvas, shown, split, width - PAD, PAD * 0.5f, height - PAD * 0.5f)
    return RectF(split, 0f, width, PAD * 0.5f + (height - PAD) / shown.size)
  }

  /** One narrow column: the blob, then as many lines as fit. */
  private fun narrow(canvas: Canvas, day: WidgetDay, width: Float, height: Float): RectF {
    val rows = listOf(eaten(day), steps(day), water(day), protein(day), fibre(day))
    val room = height * 0.56f
    val shown = rows.take((room / MIN_ROW).toInt().coerceIn(2, rows.size))
    val top = height - PAD * 0.5f - shown.size * min(34f, room / shown.size)
    blob(canvas, day, PAD * 0.5f, width - PAD * 0.5f, PAD * 0.5f, top - 4f)
    rows(canvas, shown, PAD, width - PAD, top, height - PAD * 0.5f)
    return RectF(0f, top, width, top + (height - PAD * 0.5f - top) / shown.size)
  }

  /** Before setup, or after deleting all data. */
  private fun welcome(canvas: Canvas, width: Float, height: Float): RectF? {
    val asleep = FloatArray(Palette.LAYERS.size)
    val line = height * 0.68f
    BlobArt.draw(canvas, width / 2, line, min((width - 2 * PAD) / BlobArt.WIDE, line / BlobArt.TALL), asleep)
    val label = "Open Taal to begin"
    val size = fit(label, strong, 16f, width - 2 * PAD)
    style(strong, size, Palette.TEXT)
    canvas.drawText(label, (width - text.measureText(label)) / 2, line + (height - line) / 2 + size * 0.35f, text)
    return null
  }

  private fun blob(canvas: Canvas, day: WidgetDay, left: Float, right: Float, top: Float, ground: Float) {
    val streak = day.streak?.takeIf { it > 0 }?.let { if (it == 1) "1 day in a row" else "$it days in a row" }
    val roomForStreak = streak != null && ground - top > 104f
    val head = if (roomForStreak) 20f else 0f
    if (streak != null && roomForStreak) {
      val size = fit(streak, strong, 13f, right - left - PAD)
      style(strong, size, Palette.TEXT)
      canvas.drawText(streak, left + PAD, top + 14f, text)
    }
    val unit = min((right - left - PAD * 0.8f) / BlobArt.WIDE, (ground - top - head) / BlobArt.TALL)
    BlobArt.draw(canvas, (left + right) / 2 + PAD * 0.1f, ground, unit, day.shares)
  }

  private fun rows(canvas: Canvas, rows: List<Row>, left: Float, right: Float, top: Float, bottom: Float) {
    val tall = (bottom - top) / rows.size
    val gap = 6f
    val most = min(30f, tall * 0.72f)
    // One size for every line, small enough for the longest of them.
    fun sizeFor(words: (Row) -> String) = rows.minOf { row ->
      var size = most
      while (size > SMALLEST && lineWidth(row, words(row), size, gap) > right - left) size -= 0.5f
      size
    }
    val whole = sizeFor(Row::rest)
    val crowded = whole <= SMALLEST && most > SMALLEST
    val big = if (crowded) sizeFor(Row::short) else whole
    rows.forEachIndexed { index, row ->
      val rest = if (crowded) row.short else row.rest
      val baseline = top + tall * index + tall / 2 + big * 0.35f
      style(heavy, big, row.color)
      canvas.drawText(row.value, left, baseline, text)
      val after = left + text.measureText(row.value) + gap
      val small = fit(rest, strong, restSize(big), right - after)
      style(strong, small, Palette.TEXT)
      canvas.drawText(rest, after, baseline, text)
    }
  }

  private fun restSize(big: Float) = (big * 0.5f).coerceIn(11f, 14f)

  private fun lineWidth(row: Row, words: String, size: Float, gap: Float): Float {
    style(heavy, size, row.color)
    val value = text.measureText(row.value)
    style(strong, restSize(size), row.color)
    return value + gap + text.measureText(words)
  }

  private fun calories(canvas: Canvas, day: WidgetDay, top: Float, width: Float, height: Float) {
    fill.color = Palette.FOOD
    canvas.drawPath(
      Path().apply { addRoundRect(RectF(0f, top, width, height + CORNER), CORNER, CORNER, Path.Direction.CW) },
      fill,
    )
    val slab = height - top
    val bar = 12f
    val barTop = height - PAD - bar + 2f
    val side = listOf("of ${whole(day.kcalTarget)} kcal eaten", "about ${whole(day.burned)} burned")
    style(strong, 14f, Palette.INK)
    val sideWidth = side.maxOf { text.measureText(it) }

    val value = whole(day.eaten)
    val size = fit(value, heavy, slab * 0.56f, width - 2 * PAD - sideWidth - 12f)
    val baseline = barTop - 10f
    style(heavy, size, Palette.INK)
    canvas.drawText(value, PAD, baseline, text)

    style(strong, 14f, Palette.INK)
    val sideLeft = width - PAD - sideWidth
    canvas.drawText(side[0], sideLeft, baseline - 19f, text)
    canvas.drawText(side[1], sideLeft, baseline, text)

    val track = RectF(PAD, barTop, width - PAD, barTop + bar)
    fill.color = Palette.INK
    fill.alpha = 41
    canvas.drawRoundRect(track, bar / 2, bar / 2, fill)
    fill.alpha = 255
    val share = if (day.kcalTarget > 0) (day.eaten.toFloat() / day.kcalTarget).coerceIn(0f, 1f) else 0f
    if (share > 0f) {
      val end = track.left + (track.right - track.left) * share
      canvas.drawRoundRect(RectF(track.left, barTop, maxOf(end, track.left + bar), barTop + bar), bar / 2, bar / 2, fill)
    }
  }

  private fun eaten(day: WidgetDay) = Row(Palette.FOOD, whole(day.eaten), "of ${whole(day.kcalTarget)} kcal", "kcal")

  private fun steps(day: WidgetDay): Row {
    val steps = day.steps ?: return Row(Palette.MOVE, "–", "steps, open to count", "steps")
    val rest = day.stepsFrom?.let { "steps at ${clock(it)}" } ?: "of ${whole(day.stepGoal)} steps"
    return Row(Palette.MOVE, whole(steps), rest, "steps")
  }

  private fun water(day: WidgetDay) = Row(Palette.WATER, "${day.glasses}", "of ${day.glassGoal} glasses", "glasses")
  private fun protein(day: WidgetDay) = Row(Palette.PROTEIN, "${day.protein}", "of ${day.proteinGoal} g protein", "g protein")
  private fun fibre(day: WidgetDay) = Row(Palette.FIBRE, "${day.fibre}", "of ${day.fibreGoal} g fibre", "g fibre")

  private fun style(face: Typeface, size: Float, ink: Int) {
    text.typeface = face
    text.textSize = size
    text.color = ink
    text.letterSpacing = if (face === heavy) -0.02f else 0f
  }

  /** The largest size up to [most] at which [words] fit. */
  private fun fit(words: String, face: Typeface, most: Float, room: Float): Float {
    style(face, most, Palette.TEXT)
    val wide = text.measureText(words)
    return if (wide <= room) most else most * room / wide
  }

  companion object {
    private const val CORNER = 28f
    private const val PAD = 18f
    private const val NARROW = 230f
    private const val LOW = 236f
    private const val MIN_ROW = 27f
    private const val SMALLEST = 15f

    fun whole(value: Int): String = String.format(Locale.US, "%,d", value)

    fun clock(at: Long): String =
      SimpleDateFormat("h:mm a", Locale.US).format(Date(at)).lowercase(Locale.US)
  }
}
