package com.gabriel.listadecompras.labelcamera

import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class LabelCameraModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("LabelCamera")

    View(LabelCameraView::class) {
      Events("onText", "onError", "onReady")

      Prop("active") { view: LabelCameraView, value: Boolean? ->
        view.active = value ?: true
      }
      Prop("torch") { view: LabelCameraView, value: Boolean? ->
        view.torch = value ?: false
      }
      Prop("intervalMs") { view: LabelCameraView, value: Int? ->
        view.intervalMs = value ?: 700
      }
    }
  }
}
