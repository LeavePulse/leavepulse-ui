import { getCurrentInstance } from "vue"
import { useToast } from "./useToast"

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
  return (error) => {
    if (instance?.vnode.props?.onError) emit("error", error)
    else toast.error(error instanceof Error ? error : String(error))
  }
}
