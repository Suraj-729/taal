package app.taal.privacy

import android.view.WindowManager
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/** Keeps the cycle diary out of screenshots and out of the list of recent apps while it is open. */
class TaalPrivacyModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("TaalPrivacy")

    AsyncFunction<Unit>("hide") {
      appContext.throwingActivity.window.addFlags(WindowManager.LayoutParams.FLAG_SECURE)
    }.runOnQueue(Queues.MAIN)

    AsyncFunction<Unit>("show") {
      appContext.throwingActivity.window.clearFlags(WindowManager.LayoutParams.FLAG_SECURE)
    }.runOnQueue(Queues.MAIN)
  }
}
