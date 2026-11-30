import { getCurrentInstance } from "vue"
import { useToast } from "./useToast"
import { useSound } from "../sound/useSound"

/**
 * How a control that runs its own `action` reports a failure: as the
 * component's `error` event when the app listens to it (and so reports it its
 * own way), else as the kit's error toast with the error's details. Shared by
 * LpButton, LpSwitch/LpCheckbox and LpSlideConfirm so a failed save reads the
 * same from any of them. Call it in setup.
 */
export function useActionFailure(emit: (e: "error", error: unknown) => void): (error: unknown) => void {
  const toast = useToast()
  const instance = getCurrentInstance()
  const sound = useSound()
  return (error) => {
    // Reported the app's way, it is still heard: the toast's own sound is the error otherwise.
    if (instance?.vnode.props?.onError) {
      sound.play("error")
      emit("error", error)
    } else toast.error(error instanceof Error ? error : String(error))
  }
}
