<script lang="ts">
// The root class is merged with the consumer's (useMergedAttrs).
export default { inheritAttrs: false }
</script>

<script setup lang="ts">
/*
 * How strong the password being typed reads: four segments filling and
 * changing colour, the level's word, and optionally the checklist of rules
 * ticking off as they are met. Sits under any password field.
 *
 *   <LpPasswordInput v-model="password" label="Password" />
 *   <LpPasswordStrength :value="password" checklist />
 *
 * Rules are a table (see passwordStrength.ts): the defaults ask for a length,
 * mixed case, a number and a symbol; `rules` replaces them with the app's own,
 * and everything (score, word, checklist) follows from those rows.
 *
 * A screen reader hears the level when it changes, not every keystroke.
 */
import LpLiveRegion from "./LpLiveRegion.vue"
import { computed } from "vue"
import { useLabels } from "../composables/useLpConfig"
import { useMergedAttrs } from "../composables/useMergedClass"
import LpIcon from "./LpIcon.vue"
import { TONE_COLOR } from "./meter"
import {
  defaultPasswordRules,
  PASSWORD_LEVELS,
  PASSWORD_STRENGTH_LABELS,
  passwordStrength,
  type PasswordRule,
  type PasswordStrengthLabels,
} from "./passwordStrength"

const props = withDefaults(
  defineProps<{
    value?: string
    /** The app's own rules, in place of the defaults. */
    rules?: PasswordRule[]
    /** The length the default rules ask for, and the floor below which a password is weak. */
    minLength?: number
    /** List the rules with a tick for each one met. */
    checklist?: boolean
    labels?: Partial<PasswordStrengthLabels>
  }>(),
  { value: "", minLength: 8 },
)

const labels = useLabels<PasswordStrengthLabels>("passwordStrength", PASSWORD_STRENGTH_LABELS, () => props.labels)
const rules = computed(() => props.rules ?? defaultPasswordRules(labels.value, props.minLength))
const strength = computed(() => passwordStrength(props.value, rules.value, props.minLength))
const color = computed(() => (strength.value.level ? TONE_COLOR[strength.value.level.tone] : undefined))
const word = computed(() => (strength.value.level ? labels.value[strength.value.level.id] : ""))

const { class: rootClass, attrs: rest } = useMergedAttrs(() => "flex flex-col gap-1.5 text-xs")
</script>

<template>
  <div v-bind="rest" :class="rootClass" data-lp-password-strength :data-score="strength.score">
    <div class="flex items-center gap-2">
      <div class="flex flex-1 gap-1" aria-hidden="true">
        <span v-for="(_, i) in PASSWORD_LEVELS" :key="i" class="relative h-1 flex-1 overflow-hidden rounded-full bg-line">
          <span
            class="absolute inset-0 origin-left rounded-full transition-[scale,background-color] duration-[var(--duration-medium)] ease-[var(--ease-emphasized)] motion-reduce:transition-none rtl:origin-right"
            :style="{ scale: i < strength.score ? '1 1' : '0 1', backgroundColor: color, transitionDelay: `${i * 40}ms` }"
          />
        </span>
      </div>
      <span class="min-w-12 text-end font-medium transition-colors duration-[var(--duration-fast)]" :style="{ color }" aria-hidden="true">{{ word }}</span>
    </div>
    <LpLiveRegion :text="word ? labels.summary.replace('{level}', word) : ''" />
    <ul v-if="checklist" class="flex flex-col gap-1">
      <li
        v-for="check in strength.checks"
        :key="check.rule.id"
        class="flex items-center gap-1.5 transition-colors duration-[var(--duration-fast)]"
        :class="check.met ? 'text-ink' : 'text-muted'"
      >
        <span
          class="grid size-3.5 shrink-0 place-items-center rounded-full transition-[background-color,scale] duration-[var(--duration-medium)] ease-[var(--ease-settle)] motion-reduce:transition-none"
          :class="check.met ? 'scale-100 bg-action text-ink-inverse' : 'scale-90 bg-line'"
          aria-hidden="true"
        >
          <LpIcon v-if="check.met" name="lucide:check" :size="10" class="animate-[fade-in_var(--duration-fast)]" />
        </span>
        <span>{{ check.rule.label }}</span>
        <span v-if="check.met" class="sr-only">({{ labels.met }})</span>
      </li>
    </ul>
  </div>
</template>
