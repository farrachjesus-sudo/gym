package expo.modules.farrachvideo

import android.media.MediaMetadataRetriever
import android.net.Uri
import androidx.annotation.OptIn
import androidx.media3.common.MediaItem
import androidx.media3.common.MimeTypes
import androidx.media3.common.util.UnstableApi
import androidx.media3.effect.Presentation
import androidx.media3.transformer.Composition
import androidx.media3.transformer.DefaultEncoderFactory
import androidx.media3.transformer.EditedMediaItem
import androidx.media3.transformer.EditedMediaItemSequence
import androidx.media3.transformer.Effects
import androidx.media3.transformer.ExportException
import androidx.media3.transformer.ExportResult
import androidx.media3.transformer.Transformer
import androidx.media3.transformer.VideoEncoderSettings
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File

/**
 * Convierte el video del teléfono a MP4 H.264 + AAC, sin HDR y con menos peso, para que se vea en Android, iPhone y la web.
 * No recorta ni cambia el movimiento. Usa el conversor oficial de Android (Media3 Transformer).
 */
@OptIn(UnstableApi::class)
class FarrachVideoModule : Module() {
  private var running: Transformer? = null

  override fun definition() = ModuleDefinition {
    Name("FarrachVideo")

    AsyncFunction("convert") { uri: String, height: Int, bitrate: Int, promise: Promise ->
      val context = appContext.reactContext ?: throw Exceptions.ReactContextLost()
      if (running != null) throw CodedException("Ya se está preparando otro video.")
      val dir = File(context.cacheDir, "farrach-video").apply { deleteRecursively(); mkdirs() }
      val out = File(dir, "video-${System.currentTimeMillis()}.mp4")

      val item = EditedMediaItem.Builder(MediaItem.fromUri(Uri.parse(uri)))
        .setEffects(Effects(emptyList(), listOf(Presentation.createForHeight(height))))
        .build()
      val composition = Composition.Builder(EditedMediaItemSequence.Builder(item).build())
        .setHdrMode(Composition.HDR_MODE_TONE_MAP_HDR_TO_SDR_USING_OPEN_GL)
        .build()
      val transformer = Transformer.Builder(context)
        .setVideoMimeType(MimeTypes.VIDEO_H264)
        .setAudioMimeType(MimeTypes.AUDIO_AAC)
        .setEncoderFactory(
          DefaultEncoderFactory.Builder(context)
            .setRequestedVideoEncoderSettings(VideoEncoderSettings.Builder().setBitrate(bitrate).build())
            .build()
        )
        .addListener(object : Transformer.Listener {
          override fun onCompleted(composition: Composition, exportResult: ExportResult) {
            running = null
            try { promise.resolve(describe(out)) } catch (e: Exception) { promise.reject(CodedException("No se pudo leer el video convertido.", e)) }
          }

          override fun onError(composition: Composition, exportResult: ExportResult, exportException: ExportException) {
            running = null
            out.delete()
            promise.reject(CodedException("No se pudo convertir el video (${exportException.errorCodeName}).", exportException))
          }
        })
        .build()
      running = transformer
      try { transformer.start(composition, out.absolutePath) } catch (e: Exception) { running = null; throw e }
    }.runOnQueue(Queues.MAIN)

    OnDestroy {
      val t = running
      running = null
      if (t != null) android.os.Handler(android.os.Looper.getMainLooper()).post { t.cancel() }
    }
  }

  /** Medidas reales del archivo final, ya con la rotación aplicada. */
  private fun describe(file: File): Map<String, Any> {
    val r = MediaMetadataRetriever()
    try {
      r.setDataSource(file.absolutePath)
      fun read(key: Int) = r.extractMetadata(key)?.toIntOrNull() ?: 0
      val w = read(MediaMetadataRetriever.METADATA_KEY_VIDEO_WIDTH)
      val h = read(MediaMetadataRetriever.METADATA_KEY_VIDEO_HEIGHT)
      val turned = read(MediaMetadataRetriever.METADATA_KEY_VIDEO_ROTATION) % 180 != 0
      return mapOf(
        "uri" to Uri.fromFile(file).toString(),
        "width" to if (turned) h else w,
        "height" to if (turned) w else h,
        "durationMs" to read(MediaMetadataRetriever.METADATA_KEY_DURATION),
        "size" to file.length().toDouble()
      )
    } finally {
      r.release()
    }
  }
}
