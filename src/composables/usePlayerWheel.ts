import { onMounted } from "vue"
import { useWheelValue } from "./useWheelValue"
import { useNearest, usePlace, type PlayerScope, type PlayerWheel, type PlayerWheelAct } from "../components/playerParts"

/*
 * The wheel over a player's part, by the kit's rules (useWheelValue), with up
 * for more, as a volume knob turns. A notch is five fine steps; a touchpad's
 * small moves and a notch with Shift count one fine step each time they add
 * up to one. A roll that began on the page goes on scrolling it when the
 * player slides under the pointer.
 */
export const FINE = 0.01
export const COARSE = 0.05
const PIXELS_A_STEP = 14

/** Wheel events closer than this are one roll. */
const ROLL_GAP = 180
interface Roll {
  at: number
  from: EventTarget | null
}
const rolls = new WeakMap<Window, Roll>()
/** Where the roll this event belongs to began. The first control that asks starts the watch of its window. */
function watchRolls(win: Window): Roll {
  let roll = rolls.get(win)
  if (!roll) {
    const made: Roll = (roll = { at: -Infinity, from: null })
    rolls.set(win, made)
    const note = (event: WheelEvent) => {
      if (event.timeStamp - made.at > ROLL_GAP) made.from = event.target
      made.at = event.timeStamp
    }
    win.addEventListener("wheel", note, { capture: true, passive: true })
  }
  return roll
}

type Volume = Parameters<typeof turnVolume>[0]

/** Turns the volume by `by`; false when it is at its end. */
export function turnVolume(media: { volume: { readonly value: number }; muted: { readonly value: boolean }; setVolume: (volume: number) => void }, by: number): boolean {
  const from = media.muted.value ? 0 : media.volume.value
  const to = Math.round(Math.min(1, Math.max(0, (media.muted.value && by > 0 ? media.volume.value : from) + by)) * 100) / 100
  if (to === from) return false
  media.setVolume(to)
  return true
}

/** `act` gets signed steps (1 is a notch up, a fine step is a fifth) and answers whether it could move. */
export function useTurn(act: (steps: number) => boolean, enabled: () => boolean): (event: WheelEvent) => void {
  let sum = 0
  onMounted(() => watchRolls(window))
  const turn = useWheelValue({
    enabled,
    vertical: true,
    notch: (direction) => act(-direction),
    pixels(delta, axis) {
      // A mouse notch with Shift comes as one long sideways move: one fine step.
      if (axis === "x" && Math.abs(delta) >= 40) return act(-Math.sign(delta) * 0.2)
      sum += axis === "x" ? delta : -delta
      const steps = Math.trunc(sum / PIXELS_A_STEP)
      if (!steps) return true
      sum -= steps * PIXELS_A_STEP
      return act(steps * 0.2)
    },
    rest: () => (sum = 0),
  })
  return (event) => {
    const { from } = watchRolls((event.view as Window | null) ?? window)
    if (!from || (event.currentTarget as Element).contains(from as Node)) turn(event)
  }
}

export const volumeSteps = (media: Volume) => (steps: number) => turnVolume(media, steps * COARSE)

/** The wheel for a named part, minding what the app said about it. */
export function usePlayerWheel(name: keyof PlayerWheel, scope: PlayerScope, kit: (steps: number) => boolean, own: () => PlayerWheelAct | undefined = () => undefined, fallback = true): (event: WheelEvent) => void {
  const place = usePlace()
  const said = useNearest("wheel", own, () => place?.wheel.value[name])
  const act = () => said() ?? fallback
  return useTurn((steps) => {
    const what = act()
    if (typeof what !== "function") return kit(steps)
    what(steps, scope)
    return true
  }, () => act() !== false)
}
