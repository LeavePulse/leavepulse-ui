<script setup lang="ts">
/*
 * The language picker: each language named in itself ("Deutsch", "Русский"),
 * the kit's packs by default. The app applies the choice (its own i18n and the
 * kit's labels through lpConfig or LpApp's config).
 *
 *   <LpLocaleSelect v-model="lang" />
 *   <LpApp :config="{ labels: KIT_LOCALES[lang].labels }">
 *
 * `locales` replaces the list ({ value, label } pairs) for an app with its own set.
 */
import { computed } from "vue"
import { KIT_LOCALES } from "../locales"
import LpSelect, { type SelectOption } from "./LpSelect.vue"

const props = defineProps<{ locales?: SelectOption[] }>()
const model = defineModel<string>({ default: "en" })
const options = computed<SelectOption[]>(
  () => props.locales ?? Object.entries(KIT_LOCALES).map(([value, l]) => ({ value, label: l.name, icon: "lucide:languages" })),
)
</script>

<template>
  <LpSelect v-model="model" :options="options" data-lp-locale-select />
</template>
