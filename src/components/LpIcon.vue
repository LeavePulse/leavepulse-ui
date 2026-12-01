<script setup lang="ts">
/* lp-ui: none — a bare svg with no classes of its own, sized by props and coloured by currentColor; the parent's `class` and `data-part` land on it */
/*
 * Icon — wrapper over @iconify/vue. Names follow iconify convention
 * (e.g. "lucide:check"), matching the frontend's icon usage. lucide is bundled
 * offline (see icons.ts) so it works without network — important for Tauri.
 *
 * SSR-safe: when the icon is already registered (it is, offline), we render the
 * inline <svg> synchronously from getIcon() so the server and client produce
 * identical markup. The <Icon> component only resolves icons after mount, which
 * left empty SSR placeholders and caused hydration mismatches. We fall back to
 * <Icon> only for non-lucide icons that aren't registered (fetched on demand).
 * A lucide icon outside the kit's own set loads from the bundled collection
 * (see icons.ts); until then an empty box of the same size holds its place.
 */
import { computed, watchEffect } from "vue"
import { Icon, getIcon } from "@iconify/vue"
import { ensureLookIcons, failedIcons, iconsVersion, requestIcon } from "../icons"
import { useLook } from "../looks/look"

const props = defineProps<{
  /** iconify name, e.g. "lucide:check". Bare names assume the lucide set. */
  name: string
  size?: number | string
  /** An icon to show if `name` is unknown or its chunk fails to load; it must already be registered. */
  fallback?: string
}>()

function resolve(name: string): string {
  return name.includes(":") ? name : `lucide:${name}`
}

const look = useLook()
/*
 * A look with its own icon set draws a lucide name with its pair from that set
 * (the pixel look's pixelarticons). A name without a pair, or any other
 * prefix, renders as written.
 */
const fullName = computed(() => {
  const name = resolve(props.name)
  const icons = look.value.icons
  if (!icons || !name.startsWith("lucide:")) return name
  const pair = icons.map[name.slice("lucide:".length)]
  if (!pair) return name
  ensureLookIcons(icons.prefix, icons.collection)
  return `${icons.prefix}:${pair}`
})
const data = computed(() => {
  void iconsVersion.value
  const icon = getIcon(fullName.value)
  if (icon || !props.fallback || !failedIcons.has(fullName.value)) return icon
  return getIcon(resolve(props.fallback))
})
const lucide = computed(() => fullName.value.startsWith("lucide:"))

watchEffect(() => {
  if (!data.value && lucide.value) requestIcon(fullName.value)
})
const dim = computed(() => props.size ?? "1em")
</script>

<template>
  <svg
    v-if="data"
    xmlns="http://www.w3.org/2000/svg"
    :width="dim"
    :height="dim"
    :viewBox="`0 0 ${data.width} ${data.height}`"
    aria-hidden="true"
    v-html="data.body"
  />
  <svg
    v-else-if="lucide"
    xmlns="http://www.w3.org/2000/svg"
    :width="dim"
    :height="dim"
    viewBox="0 0 24 24"
    aria-hidden="true"
  />
  <Icon
    v-else
    :icon="fullName"
    :width="dim"
    :height="dim"
    aria-hidden="true"
  />
</template>
