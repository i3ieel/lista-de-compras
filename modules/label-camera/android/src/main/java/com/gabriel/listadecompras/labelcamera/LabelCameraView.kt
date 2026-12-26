package com.gabriel.listadecompras.labelcamera

import android.annotation.SuppressLint
import android.content.Context
import android.util.Size
import androidx.camera.core.Camera
import androidx.camera.core.CameraSelector
import androidx.camera.core.ImageAnalysis
import androidx.camera.core.Preview
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.camera.view.PreviewView
import androidx.core.content.ContextCompat
import androidx.lifecycle.LifecycleOwner
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.records.Field
import expo.modules.kotlin.records.Record
import expo.modules.kotlin.viewevent.EventDispatcher
import expo.modules.kotlin.views.ExpoView
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean

class LabelTextEvent(@Field val text: String) : Record
class LabelErrorEvent(@Field val message: String) : Record

/**
 * Câmera da etiqueta SEM fotografar para analisar.
 *
 * Só existem dois usos da câmera aqui: a prévia (Preview) e a análise
 * dos quadros dessa prévia (ImageAnalysis, STRATEGY_KEEP_ONLY_LATEST).
 * Não há ImageCapture neste módulo: nenhum obturador é disparado para
 * procurar a etiqueta, então não há clarão nem piscada branca. Cada
 * quadro analisado é descartado em seguida (close), nada é salvo em
 * arquivo nem vai para a galeria, e o OCR (ML Kit) roda no aparelho.
 */
class LabelCameraView(context: Context, appContext: AppContext) : ExpoView(context, appContext) {
  private val onText by EventDispatcher<LabelTextEvent>()
  private val onError by EventDispatcher<LabelErrorEvent>()
  private val onReady by EventDispatcher<Unit>()

  private val previewView = PreviewView(context).apply {
    layoutParams = LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT)
    scaleType = PreviewView.ScaleType.FILL_CENTER
    implementationMode = PreviewView.ImplementationMode.COMPATIBLE
  }

  private val recognizer = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS)
  private val analysisExecutor = Executors.newSingleThreadExecutor()
  private val analyzing = AtomicBoolean(false)

  @Volatile var active: Boolean = true
    set(value) {
      if (field != value) {
        field = value
        if (value) startCamera() else stopCamera()
      }
    }

  @Volatile var torch: Boolean = false
    set(value) {
      field = value
      camera?.cameraControl?.enableTorch(value)
    }

  /** Intervalo mínimo entre análises de quadro (ms). */
  @Volatile var intervalMs: Int = 700

  private var camera: Camera? = null
  private var provider: ProcessCameraProvider? = null
  private var bound = false
  private var lastAnalysisAt = 0L

  init {
    addView(previewView)
  }

  override fun onAttachedToWindow() {
    super.onAttachedToWindow()
    if (active) startCamera()
  }

  override fun onDetachedFromWindow() {
    stopCamera()
    super.onDetachedFromWindow()
  }

  private fun lifecycleOwner(): LifecycleOwner? {
    val activity = appContext.currentActivity
    if (activity is LifecycleOwner) return activity
    var ctx: Context? = context
    while (ctx is android.content.ContextWrapper) {
      if (ctx is LifecycleOwner) return ctx
      ctx = ctx.baseContext
    }
    return null
  }

  private fun startCamera() {
    if (bound || !isAttachedToWindow) return
    val owner = lifecycleOwner() ?: run {
      onError(LabelErrorEvent("Não consegui abrir a câmera agora."))
      return
    }
    val future = ProcessCameraProvider.getInstance(context)
    future.addListener({
      try {
        if (!active || !isAttachedToWindow) return@addListener
        val cameraProvider = future.get()
        provider = cameraProvider

        val preview = Preview.Builder().build().also {
          it.surfaceProvider = previewView.surfaceProvider
        }

        // Análise dos quadros da prévia, sem foto: o CameraX entrega
        // só o quadro mais recente e descarta os demais.
        @SuppressLint("UnsafeOptInUsageError")
        val analysis = ImageAnalysis.Builder()
          .setTargetResolution(Size(1280, 720))
          .setBackpressureStrategy(ImageAnalysis.STRATEGY_KEEP_ONLY_LATEST)
          .build()
          .also { useCase ->
            useCase.setAnalyzer(analysisExecutor) { imageProxy ->
              val now = System.currentTimeMillis()
              val mediaImage = imageProxy.image
              if (!active || mediaImage == null ||
                now - lastAnalysisAt < intervalMs.coerceIn(250, 3000) ||
                !analyzing.compareAndSet(false, true)
              ) {
                imageProxy.close()
                return@setAnalyzer
              }
              lastAnalysisAt = now
              val image = InputImage.fromMediaImage(
                mediaImage, imageProxy.imageInfo.rotationDegrees
              )
              recognizer.process(image)
                .addOnSuccessListener { result ->
                  if (active) onText(LabelTextEvent(result.text ?: ""))
                }
                .addOnFailureListener {
                  // Quadro ilegível não é erro para a pessoa: o próximo
                  // quadro tenta de novo, em silêncio.
                }
                .addOnCompleteListener {
                  analyzing.set(false)
                  imageProxy.close()
                }
            }
          }

        cameraProvider.unbindAll()
        camera = cameraProvider.bindToLifecycle(
          owner,
          CameraSelector.DEFAULT_BACK_CAMERA,
          preview,
          analysis
        )
        bound = true
        if (torch) camera?.cameraControl?.enableTorch(true)
        onReady(Unit)
      } catch (e: Exception) {
        bound = false
        onError(LabelErrorEvent(
          "Não consegui abrir a câmera. Ela pode estar em uso por outro aplicativo."
        ))
      }
    }, ContextCompat.getMainExecutor(context))
  }

  private fun stopCamera() {
    try {
      provider?.unbindAll()
    } catch (_: Exception) {
    }
    camera = null
    bound = false
  }
}
