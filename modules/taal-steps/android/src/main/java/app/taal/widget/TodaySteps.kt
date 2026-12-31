package app.taal.widget

import android.annotation.TargetApi
import android.content.Context
import android.content.pm.PackageManager
import android.health.connect.AggregateRecordsRequest
import android.health.connect.AggregateRecordsResponse
import android.health.connect.HealthConnectException
import android.health.connect.HealthConnectManager
import android.health.connect.TimeInstantRangeFilter
import android.health.connect.datatypes.StepsRecord
import android.os.Build
import android.os.OutcomeReceiver
import android.util.Log
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId

/**
 * Today's steps from Health Connect while the app is closed. That needs Android 14 or newer and
 * its own permission, on top of the one for reading steps.
 */
internal object TodaySteps {
  const val IN_BACKGROUND = "android.permission.health.READ_HEALTH_DATA_IN_BACKGROUND"
  private const val READ = "android.permission.health.READ_STEPS"

  /** Whether this phone knows the permission at all. Older Health Connect versions don't. */
  fun isSupported(context: Context): Boolean =
    Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE &&
      try {
        context.packageManager.getPermissionInfo(IN_BACKGROUND, 0)
        true
      } catch (_: PackageManager.NameNotFoundException) {
        false
      }

  fun isAllowed(context: Context): Boolean =
    Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE &&
      listOf(READ, IN_BACKGROUND).all {
        context.checkSelfPermission(it) == PackageManager.PERMISSION_GRANTED
      }

  /** Calls back once, on the main thread, with null if the steps couldn't be read. */
  @TargetApi(Build.VERSION_CODES.UPSIDE_DOWN_CAKE)
  fun read(context: Context, done: (LiveSteps?) -> Unit) {
    val today = LocalDate.now()
    val now = Instant.now()
    val receiver = object : OutcomeReceiver<AggregateRecordsResponse<Long>, HealthConnectException> {
      override fun onResult(result: AggregateRecordsResponse<Long>) {
        val steps = result.get(StepsRecord.STEPS_COUNT_TOTAL) ?: 0L
        done(LiveSteps(today.toString(), steps.toInt(), now.toEpochMilli()))
      }

      override fun onError(error: HealthConnectException) {
        Log.w("TaalWidget", "Could not read steps", error)
        done(null)
      }
    }
    try {
      val manager = context.getSystemService(HealthConnectManager::class.java) ?: return done(null)
      val range = TimeInstantRangeFilter.Builder()
        .setStartTime(today.atStartOfDay(ZoneId.systemDefault()).toInstant())
        .setEndTime(now)
        .build()
      val request = AggregateRecordsRequest.Builder<Long>(range)
        .addAggregationType(StepsRecord.STEPS_COUNT_TOTAL)
        .build()
      manager.aggregate(request, context.mainExecutor, receiver)
    } catch (error: RuntimeException) {
      Log.w("TaalWidget", "Could not ask for steps", error)
      done(null)
    }
  }
}
