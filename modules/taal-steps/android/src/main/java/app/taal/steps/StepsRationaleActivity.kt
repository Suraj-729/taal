package app.taal.steps

import android.app.Activity
import android.app.AlertDialog
import android.os.Bundle

/** Opened by Health Connect when someone asks why Taal reads their steps. */
class StepsRationaleActivity : Activity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    AlertDialog.Builder(this, android.R.style.Theme_DeviceDefault_Dialog_Alert)
      .setTitle("Why Taal reads your steps")
      .setMessage(
        "Taal shows how much you walked today and estimates the calories you burned. " +
          "It only reads steps, never changes them, and your steps stay on this phone."
      )
      .setPositiveButton(android.R.string.ok, null)
      .setOnDismissListener { finish() }
      .show()
  }
}
