package expo.modules.farrachclock

import android.os.SystemClock
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/** Milisegundos desde el arranque, incluido el tiempo dormido. No cambia si se ajusta la hora del teléfono. */
class FarrachClockModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("FarrachClock")
    Function("now") { SystemClock.elapsedRealtime().toDouble() }
  }
}
