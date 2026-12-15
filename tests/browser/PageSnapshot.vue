<script setup lang="ts">
import { ref } from "vue"
import { LpButton, LpCheckbox, LpDrawer, LpContextMenu, LpDropdownMenu, LpInput, LpSelect, actOn, pageSnapshot, pickElement, renderSnapshot, type UiAction } from "../../src"

const name = ref("")
const secret = ref("hunter2")
const lang = ref<string>()
const agree = ref(false)
const clicks = ref(0)
const menuPicked = ref("")
const langs = [
  { value: "uk", label: "Українська" },
  { value: "de", label: "Deutsch" },
  { value: "pl", label: "Polski" },
]
const items = [
  { label: "Rename", onSelect: () => (menuPicked.value = "rename") },
  { label: "Archive", onSelect: () => (menuPicked.value = "archive") },
]
const ctx = [{ label: "Copy link", onSelect: () => (menuPicked.value = "copy") }]

const out = ref("")
const drawer = ref(false)
const behind = ref("")
function snapBehind() {
  behind.value = renderSnapshot(pageSnapshot(document.body, { exclude: "[data-assistant]", bounds: false }))
}
const error = ref("")
function snap() {
  out.value = renderSnapshot(pageSnapshot(document.querySelector("[data-testid=app]"), { exclude: "[data-stream-guard]", bounds: false }))
}
async function act(role: string, label: string, action: UiAction, value?: string) {
  error.value = ""
  try {
    const tree = pageSnapshot(document.querySelector("[data-testid=app]"))
    await actOn(pickElement(tree, { role, name: label }), action, value)
  } catch (e) {
    error.value = (e as Error).message
  }
}
defineExpose({})
;(window as unknown as Record<string, unknown>).lpAct = act
</script>

<template>
  <div class="flex gap-6 p-6">
    <main data-testid="app" class="flex w-96 flex-col gap-3">
      <h2>Account</h2>
      <div><div><LpInput v-model="name" label="Display name" /></div></div>
      <LpInput v-model="secret" type="password" label="Password" />
      <LpSelect v-model="lang" :options="langs" placeholder="Pick one" aria-label="Language" />
      <LpCheckbox v-model="agree" label="I agree" />
      <LpButton @click="clicks++">Save</LpButton>
      <LpButton disabled>Delete</LpButton>
      <LpDropdownMenu :items="items">
        <template #trigger><LpButton aria-label="More actions">…</LpButton></template>
      </LpDropdownMenu>
      <LpContextMenu :items="ctx"><p>Right-click this line</p></LpContextMenu>
      <p>Plain words <strong>bold</strong> here.</p>
      <div data-lp-private><p>Private note</p><button type="button">Hidden button</button></div>
      <div data-stream-guard><p>Stream secret</p></div>
      <div hidden><button type="button">Not rendered</button></div>
    </main>
    <aside class="flex w-96 flex-col gap-2">
      <button type="button" data-testid="snap" @click="snap">snap</button>
      <button type="button" data-testid="open-drawer" @click="drawer = true">drawer</button>
      <LpDrawer v-model:open="drawer" title="Assistant" data-assistant>
        <button type="button" data-testid="snap-behind" @click="snapBehind">read the page</button>
      </LpDrawer>
      <pre data-testid="behind" class="whitespace-pre-wrap text-xs">{{ behind }}</pre>
      <pre data-testid="out" class="whitespace-pre-wrap text-xs">{{ out }}</pre>
      <p data-testid="state">{{ name }}|{{ lang ?? "" }}|{{ agree }}|{{ clicks }}|{{ menuPicked }}</p>
      <p data-testid="error">{{ error }}</p>
    </aside>
  </div>
</template>
