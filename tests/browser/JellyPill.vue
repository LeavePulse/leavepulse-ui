<script setup lang="ts">
import { defineComponent, h, ref } from "vue"
import { LpBottomNav, LpSegmented, LpTabs, provideLpConfig, softLook, type Look } from "../../src"
import { pixelLook } from "../../src/look-pixel"

/* A look for what is inside: soft (spring motion, the wobble), pixel (stepped), or the default. */
const LookScope = defineComponent({
  props: { look: { type: Object as () => Look | undefined, default: undefined } },
  setup(props, { slots }) {
    provideLpConfig(() => ({ look: props.look }))
    return () => h("div", { class: "flex flex-col gap-6" }, slots.default?.())
  },
})

const options = [
  { value: "a", label: "Alpha" },
  { value: "b", label: "Bravo" },
  { value: "c", label: "Charlie" },
  { value: "d", label: "Delta" },
]
const tabs = options.map((o) => ({ value: o.value, label: o.label }))
const pages = [
  { id: "home", label: "Home", icon: "lucide:house" },
  { id: "alerts", label: "Alerts", icon: "lucide:bell" },
  { id: "logs", label: "Logs", icon: "lucide:scroll-text" },
  { id: "me", label: "Profile", icon: "lucide:user" },
]
const seg = ref("a")
const softSeg = ref("a")
const tab = ref("a")
const page = ref("home")
const plain = ref("a")
const calm = ref("a")
const stepped = ref("a")
const steppedSlide = ref("a")
</script>

<template>
  <div class="flex flex-col gap-6 bg-surface p-6 text-ink">
    <LookScope :look="softLook">
      <LpSegmented v-model="seg" data-test="seg" pill="jelly" :hover-follow="false" :options="options" />
      <LpSegmented v-model="softSeg" data-test="soft-seg" :hover-follow="false" :options="options" />
      <div data-test="tabs"><LpTabs v-model="tab" pill="jelly" :hover-follow="false" :items="tabs" label="Sections" /></div>
      <div class="w-96">
        <LpBottomNav :model-value="page" data-test="nav" pill="jelly" :items="pages" @select="(item) => (page = item.id)" />
      </div>
    </LookScope>
    <LpSegmented v-model="plain" data-test="plain-seg" :options="options" />
    <LpSegmented v-model="calm" data-test="calm-seg" pill="jelly" :hover-follow="false" :options="options" />
    <LookScope :look="pixelLook">
      <LpSegmented v-model="stepped" data-test="step-seg" pill="jelly" :hover-follow="false" :options="options" />
      <LpSegmented v-model="steppedSlide" data-test="step-slide" :hover-follow="false" :options="options" />
    </LookScope>
  </div>
</template>
