import { ref } from "vue"
import { useActionFailure } from "./actionFailure"
import { useSound } from "../sound/useSound"

type ToggleEmit = {
  (e: "update:modelValue", value: boolean): void
  (e: "done", value: boolean): void
  (e: "error", error: unknown): void
}

/**
 * A boolean control that saves itself: `action(value)` from the component's
 * props. The control shows the new value at once and `pending` while the work
 * runs; a failure puts the old value back and becomes an error toast, unless
 * the app listens to `error`. An action that returns `false` (a confirm the
 * person declined) puts the old value back quietly: no error, no toast.
 * A second flip while saving is ignored: the
 * control is controlled, so it keeps showing what `modelValue` says.
 *
 * Shared by LpSwitch and LpCheckbox so a setting saved from either behaves
 * the same.
 */
export function useOptimisticToggle(
  action: () => ((value: boolean) => unknown) | undefined,
  emit: ToggleEmit,
  /** Puts back what a boolean cannot say: a checkbox's mixed state. */
  rolledBack?: () => void,
) {
  const fail = useActionFailure(emit)
  const pending = ref(false)
  const sound = useSound()

  // Played after the new value is out, so the switch that turns sound on is heard.
  const click = (value: boolean) => sound.play(value ? "toggle-on" : "toggle-off")

  async function set(value: boolean) {
    const work = action()
    if (!work) {
      emit("update:modelValue", value)
      return click(value)
    }
    if (pending.value) return
    emit("update:modelValue", value)
    click(value)
    pending.value = true
    try {
      if ((await work(value)) === false) {
        emit("update:modelValue", !value)
        rolledBack?.()
        click(!value)
        return
      }
      emit("done", value)
    } catch (error) {
      emit("update:modelValue", !value)
      rolledBack?.()
      fail(error)
    } finally {
      pending.value = false
    }
  }

  return { pending, set }
}
