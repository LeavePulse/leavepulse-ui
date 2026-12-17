import { computed, toValue, watch, type MaybeRefOrGetter, type Ref } from "vue"
import { useInView } from "./useInView"

/*
 * Attributes for an element whose own endless animation is decoration: it
 * pauses while the window is idle (`data-lp-ambient`) and while the element is
 * off screen (`data-lp-paused`). `self` keeps both to the element and its
 * pseudo-elements, for a wrapper whose content is not its to pause. `el`
 * watches an element the component already holds a ref to.
 */
export function useAmbientLoop(options: { self?: boolean; active?: MaybeRefOrGetter<boolean>; el?: Readonly<Ref<Element | null | undefined>> } = {}): {
  el: Ref<Element | null>
  attrs: Readonly<Ref<Record<string, string | undefined>>>
} {
  const { el, inView } = useInView()
  const given = options.el
  if (given) watch(() => (toValue(options.active ?? true) ? given.value ?? null : null), (node) => (el.value = node), { immediate: true })
  const scope = options.self ? "self" : ""
  const attrs = computed(() =>
    toValue(options.active ?? true)
      ? { "data-lp-ambient": scope, "data-lp-paused": inView.value ? undefined : scope }
      : { "data-lp-ambient": undefined, "data-lp-paused": undefined },
  )
  return { el, attrs }
}
