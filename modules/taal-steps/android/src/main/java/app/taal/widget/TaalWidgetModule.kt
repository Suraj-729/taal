package app.taal.widget

import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Context
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class TaalWidgetModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("TaalWidget")

    AsyncFunction("save") { day: String ->
      TaalWidget.save(context, day)
    }

    AsyncFunction("clear") {
      TaalWidget.clear(context)
    }

    // How many are on the home screen now.
    Function("count") {
      TaalWidget.ids(context).size
    }

    // Asks the home screen to place one. False when this home screen can't do that.
    Function("place") {
      val manager = AppWidgetManager.getInstance(context)
      manager.isRequestPinAppWidgetSupported &&
        manager.requestPinAppWidget(ComponentName(context, TaalWidget::class.java), null, null)
    }

    // Whether this phone can let the widget read steps while the app is closed.
    Function("canReadStepsClosed") {
      TodaySteps.isSupported(context)
    }
  }
}
