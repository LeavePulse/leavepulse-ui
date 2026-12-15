import { ref, watch } from "vue"
import type { Look } from "../src"
import { pixelLook } from "../src/look-pixel"
import { softLook } from "../src/look-soft"
import { graphiteLook } from "../src/look-graphite"

/*
 * The look the whole preview is drawn in, picked from the header. It goes into
 * the app's lpConfig (main.ts), so every page and every demo frame takes it,
 * and with it the look's own sound pack (pixel plays retro) unless the
 * person picked a pack themselves. Remembered across reloads.
 */
export const LOOKS = [
  { id: "default", label: "Default", note: "Lucide icons, smooth motion, soft sounds", look: undefined as Look | undefined },
  { id: "soft", label: "Soft", note: "Pill shapes, Apple-like springs, glass sounds", look: softLook },
  { id: "graphite", label: "Graphite", note: "Calm graphite: depth by fill, one accent, large corners", look: graphiteLook },
  { id: "pixel", label: "Pixel", note: "Pixel icons, stepped motion, retro sounds", look: pixelLook },
] as const

export type PreviewLookId = (typeof LOOKS)[number]["id"]

const KEY = "lp-preview-look"
const read = (): PreviewLookId => {
  try {
    const raw = localStorage.getItem(KEY)
    return LOOKS.some((l) => l.id === raw) ? (raw as PreviewLookId) : "default"
  } catch {
    return "default"
  }
}

export const previewLook = ref<PreviewLookId>(read())
watch(previewLook, (id) => {
  try {
    localStorage.setItem(KEY, id)
  } catch {
    /* storage off: the pick lasts for this visit */
  }
})

export const currentLook = (): Look | undefined => LOOKS.find((l) => l.id === previewLook.value)?.look
