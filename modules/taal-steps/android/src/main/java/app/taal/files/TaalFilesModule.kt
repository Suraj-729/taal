package app.taal.files

import android.content.Context
import android.net.Uri
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File

class TaalFilesModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("TaalFiles")

    Function("canSave") {
      SharedFiles.canSave
    }

    AsyncFunction("save") { uri: String, name: String, mimeType: String ->
      val path = Uri.parse(uri).path ?: throw IllegalArgumentException("Not a file: $uri")
      SharedFiles.save(context, File(path), name, mimeType)
    }
  }
}
