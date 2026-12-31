package app.taal.steps

import android.content.Context
import android.content.Intent
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.os.Build
import android.os.SystemClock
import android.os.ext.SdkExtensions
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.records.StepsRecord
import androidx.health.connect.client.request.AggregateGroupByPeriodRequest
import androidx.health.connect.client.time.TimeRangeFilter
import expo.modules.kotlin.activityresult.AppContextActivityResultLauncher
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.Period
import kotlin.coroutines.resume
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withTimeoutOrNull

/** First Android 14 extension where Health Connect counts the phone's own steps. */
private const val ON_DEVICE_STEPS_EXTENSION = 20
private const val SENSOR_TIMEOUT_MS = 3000L

class TaalStepsModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  private val client: HealthConnectClient
    get() = HealthConnectClient.getOrCreate(context)

  private val sensorManager: SensorManager
    get() = context.getSystemService(Context.SENSOR_SERVICE) as SensorManager

  override fun definition() = ModuleDefinition {
    Name("TaalSteps")

    lateinit var permissionLauncher: AppContextActivityResultLauncher<String, Boolean>

    RegisterActivityContracts {
      permissionLauncher = registerForActivityResult(ReadStepsContract())
    }

    // Where steps should come from on this phone: "healthConnect", "sensor" or "none".
    Function("getSource") {
      val hasHealthConnect =
        HealthConnectClient.getSdkStatus(context) == HealthConnectClient.SDK_AVAILABLE
      val hasSensor = sensorManager.getDefaultSensor(Sensor.TYPE_STEP_COUNTER) != null
      when {
        hasHealthConnect && healthConnectCountsPhoneSteps() -> "healthConnect"
        hasSensor -> "sensor"
        // No step sensor, but a watch or another app may still write steps.
        hasHealthConnect -> "healthConnect"
        else -> "none"
      }
    }

    AsyncFunction("hasHealthPermission") Coroutine { ->
      client.permissionController.getGrantedPermissions().contains(READ_STEPS)
    }

    AsyncFunction("requestHealthPermission") Coroutine { ->
      permissionLauncher.launch(READ_STEPS)
    }

    Function("openHealthConnect") {
      context.startActivity(
        Intent(HealthConnectClient.ACTION_HEALTH_CONNECT_SETTINGS)
          .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      )
    }

    // Totals per local calendar day, oldest first. Health Connect removes overlaps between apps.
    AsyncFunction("readDailySteps") Coroutine { days: Int ->
      val end = LocalDateTime.now()
      val start = LocalDate.now().minusDays((days - 1).toLong()).atStartOfDay()
      client
        .aggregateGroupByPeriod(
          AggregateGroupByPeriodRequest(
            metrics = setOf(StepsRecord.COUNT_TOTAL),
            timeRangeFilter = TimeRangeFilter.between(start, end),
            timeRangeSlicer = Period.ofDays(1)
          )
        )
        .map { bucket ->
          mapOf(
            "day" to bucket.startTime.toLocalDate().toString(),
            "steps" to (bucket.result[StepsRecord.COUNT_TOTAL] ?: 0L).toDouble()
          )
        }
    }

    // The phone's own counter: every step since the last restart. Null if it stays silent.
    AsyncFunction("readStepCounter") Coroutine { ->
      withTimeoutOrNull(SENSOR_TIMEOUT_MS) { readCounterOnce() }?.let { total ->
        mapOf(
          "total" to total.toDouble(),
          "bootedAt" to (System.currentTimeMillis() - SystemClock.elapsedRealtime()).toDouble()
        )
      }
    }
  }

  private fun healthConnectCountsPhoneSteps(): Boolean =
    Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE &&
      SdkExtensions.getExtensionVersion(Build.VERSION_CODES.UPSIDE_DOWN_CAKE) >=
        ON_DEVICE_STEPS_EXTENSION

  private suspend fun readCounterOnce(): Float? = suspendCancellableCoroutine { continuation ->
    val sensor = sensorManager.getDefaultSensor(Sensor.TYPE_STEP_COUNTER)
    val listener = object : SensorEventListener {
      override fun onSensorChanged(event: SensorEvent) {
        sensorManager.unregisterListener(this)
        if (continuation.isActive) continuation.resume(event.values[0])
      }

      override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) = Unit
    }
    val listening =
      sensor != null &&
        sensorManager.registerListener(listener, sensor, SensorManager.SENSOR_DELAY_FASTEST)
    if (!listening && continuation.isActive) continuation.resume(null)
    continuation.invokeOnCancellation { sensorManager.unregisterListener(listener) }
  }
}
