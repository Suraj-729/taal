package app.taal.files

import android.content.ContentValues
import android.content.Context
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import java.io.File
import java.io.IOException

/** Puts a copy of one of the app's files where the person can find it: the gallery or Downloads. */
object SharedFiles {
  /** Android 10 and newer let an app add its own files there without any permission. */
  val canSave: Boolean
    get() = Build.VERSION.SDK_INT >= 29

  /** Returns the folder it went to. */
  fun save(context: Context, file: File, name: String, mimeType: String): String {
    if (Build.VERSION.SDK_INT < 29) throw IOException("This Android version needs a storage permission")
    val isPicture = mimeType.startsWith("image/")
    val folder = (if (isPicture) Environment.DIRECTORY_PICTURES else Environment.DIRECTORY_DOWNLOADS) + "/Taal"
    val shelf =
      if (isPicture) MediaStore.Images.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY)
      else MediaStore.Downloads.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY)

    val resolver = context.contentResolver
    val about = ContentValues().apply {
      put(MediaStore.MediaColumns.DISPLAY_NAME, name)
      put(MediaStore.MediaColumns.MIME_TYPE, mimeType)
      put(MediaStore.MediaColumns.RELATIVE_PATH, folder)
      put(MediaStore.MediaColumns.IS_PENDING, 1) // hidden from other apps until it is whole
    }
    val place = resolver.insert(shelf, about) ?: throw IOException("There was no room for $name")
    try {
      val out = resolver.openOutputStream(place) ?: throw IOException("$name could not be opened")
      out.use { to -> file.inputStream().use { from -> from.copyTo(to) } }
      resolver.update(place, ContentValues().apply { put(MediaStore.MediaColumns.IS_PENDING, 0) }, null, null)
    } catch (error: Exception) {
      resolver.delete(place, null, null)
      throw error
    }
    return folder
  }
}
