<script setup lang="ts">
import { computed, ref, useAttrs } from "vue"
import type { FieldNoticeOptions } from "../composables/useFieldNotice"
import LpFormField from "./LpFormField.vue"

defineOptions({ inheritAttrs: false })
const props = defineProps<{
  wrapped: boolean
  /** The field is there from the start, unseen while not `wrapped` (see useWrapped). */
  kept?: boolean
  id?: string
  label?: string
  hint?: string
  error?: string
  required?: boolean
  /**
   * Classes that move the message line in from the left: a control that
   * prints its own label after a box (a checkbox) lines its error up with
   * those words rather than with the box.
   */
  messageInset?: string
}>()

/*
 * Unseen, the field gives its boxes up, so the control lies as if it stood
 * alone. With nothing but an error it takes no gap of its own: the space over
 * the message comes and goes inside the box that eases. That box waits out of
 * the flow rather than hidden: one not laid out has no height to ease from.
 */
const ui = computed(() => {
  if (!props.wrapped) return { root: "contents", control: "contents", message: "absolute" }
  const inset = props.messageInset ?? ""
  if (props.label || props.hint) return inset ? { hint: inset, error: inset } : undefined
  // A control that lies in a line (a checkbox) would stand on its baseline, a few pixels lower than alone.
  return { root: "gap-0", control: inset ? "flex" : "*:align-top", error: `pt-3 ${inset}` }
})
const attrs = useAttrs()
const field = ref<InstanceType<typeof LpFormField> | null>(null)
defineExpose({
  notify: (text: string, options?: FieldNoticeOptions) => field.value?.notify?.(text, options),
  clearNotice: () => field.value?.clearNotice?.(),
})
</script>

<template>
  <component
    :is="wrapped || kept ? LpFormField : 'div'"
    ref="field"
    :id="wrapped ? id : undefined"
    :label="wrapped ? label : undefined"
    :hint="wrapped ? hint : undefined"
    :error="wrapped ? error : undefined"
    :required="wrapped ? required : undefined"
    :ui="wrapped || kept ? ui : undefined"
    :class="wrapped ? attrs.class : kept ? undefined : 'contents'"
    :style="wrapped ? attrs.style : undefined"
    :data-lp-field-contents="wrapped ? undefined : ''"
  >
    <slot />
  </component>
</template>
