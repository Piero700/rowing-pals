package com.rowingpals.monitorreader

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Matrix
import android.net.Uri
import androidx.exifinterface.media.ExifInterface
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.records.Field
import expo.modules.kotlin.records.Record
import kotlin.math.roundToInt

/** Part of a photo as shares of its width and height, measured from the bottom left like the iPhone's reader. */
class Region : Record {
  @Field val x: Double = 0.0
  @Field val y: Double = 0.0
  @Field val width: Double = 1.0
  @Field val height: Double = 1.0
}

private class UnreadablePhotoException : CodedException("Couldn't open that photo.")

/** Reads the words in a photo on the phone itself. What they mean is worked out in `src/monitor`. */
class MonitorReaderModule : Module() {
  private val recognizer by lazy { TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS) }
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("MonitorReader")

    AsyncFunction("readText") { uri: String, region: Region?, scale: Double, promise: Promise ->
      val photo = openUpright(Uri.parse(uri))
      val area = region ?: Region()
      val left = (area.x * photo.width).roundToInt().coerceIn(0, photo.width - 1)
      val top = ((1 - area.y - area.height) * photo.height).roundToInt().coerceIn(0, photo.height - 1)
      val width = (area.width * photo.width).roundToInt().coerceIn(1, photo.width - left)
      val height = (area.height * photo.height).roundToInt().coerceIn(1, photo.height - top)
      val zoom = Matrix().apply { postScale(scale.toFloat(), scale.toFloat()) }
      val look = Bitmap.createBitmap(photo, left, top, width, height, zoom, true)

      recognizer.process(InputImage.fromBitmap(look, 0))
        .addOnSuccessListener { found ->
          val words = found.textBlocks.flatMap { it.lines }.flatMap { it.elements }.mapNotNull { word ->
            val box = word.boundingBox ?: return@mapNotNull null
            mapOf(
              "text" to word.text,
              "confidence" to word.confidence.toDouble(),
              "x" to (left + box.left / scale) / photo.width,
              "y" to 1 - (top + box.bottom / scale) / photo.height,
              "width" to box.width() / scale / photo.width,
              "height" to box.height() / scale / photo.height
            )
          }
          promise.resolve(mapOf("photoHeight" to photo.height, "words" to words))
        }
        .addOnFailureListener { error -> promise.reject(CodedException("The photo couldn't be read.", error)) }
    }

    OnDestroy { recognizer.close() }
  }

  /** The photo the way up it was taken: cameras often store it sideways with a note to turn it. */
  private fun openUpright(uri: Uri): Bitmap {
    val files = context.contentResolver
    val photo = files.openInputStream(uri)?.use { BitmapFactory.decodeStream(it) } ?: throw UnreadablePhotoException()
    val turn = files.openInputStream(uri)?.use { ExifInterface(it).rotationDegrees } ?: 0
    if (turn == 0) return photo
    return Bitmap.createBitmap(photo, 0, 0, photo.width, photo.height, Matrix().apply { postRotate(turn.toFloat()) }, true)
  }
}
