package app.taal.widget

import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RectF
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.min
import kotlin.math.pow
import kotlin.math.sin

/**
 * The blob from the Home screen, standing still. Same shape, layers and face as the shader in
 * src/features/blob/blobShader.ts, so change them together.
 */
internal object BlobArt {
  /** How tall a full blob is, and how wide a resting one, in blob units. */
  const val TALL = 1.62f
  const val WIDE = 2.04f
  /** The gap the shader leaves under the body. */
  private const val LIFT = 0.10f
  /** One moment of the shader's clock that gives a friendly outline. */
  private const val TIME = 1.0
  private const val OUTLINE_POINTS = 180

  private fun mix(from: Float, to: Float, by: Float) = from + (to - from) * by

  private fun wobble(angle: Double) =
    0.50 * sin(angle * 2.0 + TIME * 0.9) +
      0.32 * sin(angle * 3.0 - TIME * 1.3 + 1.7) +
      0.18 * sin(angle * 5.0 + TIME * 0.7 + 4.1)

  /** Draws it standing on [ground], centred on [x]. [unit] is the size of one blob unit. */
  fun draw(canvas: Canvas, x: Float, ground: Float, unit: Float, shares: FloatArray) {
    val energy = shares.average().toFloat()
    val joy = shares.all { it >= 1f }
    val rx = mix(0.98f, 0.76f, energy)
    val ry = mix(0.25f, 0.80f, energy)
    val middle = LIFT + ry * 0.84f

    canvas.save()
    canvas.translate(x, ground + LIFT * unit)
    canvas.scale(unit, unit) // y still points down, so heights are negative below

    val body = outline(rx, ry, middle, energy)
    val paint = Paint(Paint.ANTI_ALIAS_FLAG)
    canvas.save()
    canvas.clipPath(body)
    paint.color = Palette.STONE
    canvas.drawPath(body, paint)
    var top = shares.sum() / shares.size
    for (i in shares.indices.reversed()) {
      if (shares[i] > 0.001f) {
        paint.color = Palette.LAYERS[i]
        canvas.drawPath(layer(top, i, rx, ry), paint)
      }
      top -= shares[i] / shares.size
    }
    canvas.restore()

    face(canvas, middle + ry * mix(0.10f, 0.26f, energy), energy, joy)
    canvas.restore()
  }

  private fun outline(rx: Float, ry: Float, middle: Float, energy: Float) = Path().apply {
    for (i in 0 until OUTLINE_POINTS) {
      val angle = 2 * PI * i / OUTLINE_POINTS
      val across = cos(angle)
      val up = sin(angle)
      val round = (abs(across).pow(2.5) + abs(up).pow(2.5)).pow(0.4)
      val reach = (1.0 + mix(0.025f, 0.055f, energy) * wobble(angle)) / round
      val px = (across * reach * rx).toFloat()
      val flat = if (up < 0) 1.19 else 1.0 // flatter where it sits
      val py = middle + (up * reach / flat * ry).toFloat()
      if (i == 0) moveTo(px, -py) else lineTo(px, -py)
    }
    close()
  }

  /** Everything below one wavy surface. */
  private fun layer(top: Float, index: Int, rx: Float, ry: Float) = Path().apply {
    val calm = min(1f, max(0f, top / 0.03f))
    val edge = rx * 1.2f
    val steps = 48
    moveTo(-edge, 0f)
    for (i in 0..steps) {
      val px = -edge + 2 * edge * i / steps
      val wave = 0.016 * sin(px * 6.0 + TIME * 1.6 + index * 2.0) + 0.009 * sin(px * 11.0 - TIME * 2.1)
      val level = top * 1.04f + wave.toFloat() * calm
      lineTo(px, -(LIFT + level * ry * 2f))
    }
    lineTo(edge, 0f)
    close()
  }

  private fun face(canvas: Canvas, height: Float, energy: Float, joy: Boolean) {
    val ink = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Palette.INK }
    val line = Paint(Paint.ANTI_ALIAS_FLAG).apply {
      color = Palette.INK
      style = Paint.Style.STROKE
      strokeCap = Paint.Cap.ROUND
    }
    val open = min(1f, energy * 3f)
    val apart = mix(0.17f, 0.20f, energy)
    for (side in floatArrayOf(-1f, 1f)) {
      val eyeX = side * apart
      if (joy) {
        line.strokeWidth = 0.038f
        val r = 0.078f
        val base = -height + 0.045f
        val sweep = Math.toDegrees(1.15).toFloat()
        canvas.drawArc(RectF(eyeX - r, base - r, eyeX + r, base + r), 270f - sweep, 2 * sweep, false, line)
      } else {
        val w = mix(0.075f, 0.048f, open)
        val h = mix(0.014f, 0.098f, open)
        val r = min(w, h)
        canvas.drawRoundRect(RectF(eyeX - w, -height - h, eyeX + w, -height + h), r, r, ink)
        if (open > 0.3f) {
          val glint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Palette.TEXT }
          canvas.drawCircle(eyeX + 0.012f, -height - 0.042f, 0.017f * open, glint)
        }
      }
    }

    val mouth = -height + mix(0.075f, 0.155f, energy)
    if (joy) {
      val r = 0.095f
      canvas.drawArc(RectF(-r, mouth - 0.015f - r, r, mouth - 0.015f + r), 0f, 180f, true, ink)
    } else {
      line.strokeWidth = 0.030f
      val w = mix(0.030f, 0.085f, energy)
      val bend = mix(0f, 0.040f, energy)
      val smile = Path().apply {
        moveTo(-w, mouth - bend * 0.5f)
        quadTo(0f, mouth + bend * 1.5f, w, mouth - bend * 0.5f)
      }
      canvas.drawPath(smile, line)
    }
  }
}
