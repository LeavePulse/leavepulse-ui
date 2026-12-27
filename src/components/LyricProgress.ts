import { defineComponent, onBeforeUnmount, shallowRef, watch, type PropType, type SlotsType } from "vue"
import type { UseLyrics } from "../composables/useLyrics"

/** How far a stretch of a song has been sung, for a slot: only what is inside is drawn again (inside LpLyrics). */
export default defineComponent({
  name: "LyricProgress",
  props: {
    start: { type: Number, default: undefined },
    end: { type: Number, default: undefined },
    lit: { type: Boolean, required: true },
    onFrame: { type: Function as PropType<UseLyrics["onFrame"]>, required: true },
  },
  slots: Object as SlotsType<{ default: { progress: number } }>,
  setup(props, { slots }) {
    const progress = shallowRef(0)
    let stop: (() => void) | undefined
    const paint = (time: number) => {
      const { start, end } = props
      if (start === undefined) return
      const length = Math.max(0.001, (end ?? start) - start)
      progress.value = Math.round(Math.min(1, Math.max(0, (time - start) / length)) * 200) / 200
    }
    watch(
      () => [props.lit, props.start, props.end, props.onFrame] as const,
      ([lit]) => {
        stop?.()
        stop = lit ? props.onFrame(paint) : undefined
        if (!lit) progress.value = 0
      },
      { immediate: true },
    )
    onBeforeUnmount(() => stop?.())
    return () => slots.default?.({ progress: progress.value })
  },
})
