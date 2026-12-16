<script lang="ts">
// Attributes go to the select inside, not to the wrapper that carries the menu.
export default { inheritAttrs: false }
</script>

<script setup lang="ts">
/* lp-ui: none — a wrapper over LpSelect; its attributes, `ui` included, go to the select */
/*
 * The language picker: each language named in itself ("Deutsch", "Русский"),
 * the kit's packs by default. The app applies the choice (its own i18n and the
 * kit's labels through lpConfig or LpApp's config).
 *
 *   <LpLocaleSelect v-model="lang" />
 *   <LpApp :config="{ labels: KIT_LOCALES[lang].labels }">
 *
 * `locales` replaces the list ({ value, label } pairs) for an app with its own set.
 * A right-click is the quick way, as on the theme switcher: the languages as a
 * menu, the current one ticked, one pick switching at once.
 */
import { computed } from "vue"
import { KIT_LOCALES } from "../locales"
import LpContextMenu, { type ContextMenuItemDef } from "./LpContextMenu.vue"
import LpSelect, { type SelectOption } from "./LpSelect.vue"

const props = defineProps<{ locales?: SelectOption[] }>()
const model = defineModel<string>({ default: "en" })
const options = computed<SelectOption[]>(
  () => props.locales ?? Object.entries(KIT_LOCALES).map(([value, l]) => ({ value, label: l.name, icon: "lucide:languages", keywords: [value] })),
)
const menu = computed<ContextMenuItemDef[]>(() =>
  options.value.map((o) => ({ label: o.label, selected: model.value === o.value, disabled: o.disabled, onSelect: () => (model.value = String(o.value)) })),
)
// Template notes (here, not as HTML comments at the template's root: in dev
// those make the root a fragment, so a parent's ref $el is a text node):
// One element at the root (a Transition and v-show work on it); the menu is inside.
</script>

<template>
  <div class="contents" data-lp-locale-select>
    <LpContextMenu :items="menu">
      <!-- The language list is this menu; the select's own (copy, reset) would cover it. -->
      <LpSelect v-bind="$attrs" v-model="model" :options="options" :menu="false" />
    </LpContextMenu>
  </div>
</template>
