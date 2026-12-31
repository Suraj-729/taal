package app.taal.steps

import android.content.Context
import android.content.Intent
import androidx.health.connect.client.PermissionController
import androidx.health.connect.client.permission.HealthPermission
import androidx.health.connect.client.records.StepsRecord
import expo.modules.kotlin.activityresult.AppContextActivityResultContract

internal val READ_STEPS = HealthPermission.getReadPermission(StepsRecord::class)

/** Health Connect's own permission screen. The input is not used, but Expo needs one. */
internal class ReadStepsContract : AppContextActivityResultContract<String, Boolean> {
  private val contract = PermissionController.createRequestPermissionResultContract()

  override fun createIntent(context: Context, input: String): Intent =
    contract.createIntent(context, setOf(input))

  override fun parseResult(input: String, resultCode: Int, intent: Intent?): Boolean =
    contract.parseResult(resultCode, intent).contains(input)
}
