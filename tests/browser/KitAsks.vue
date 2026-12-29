<script setup lang="ts">
import { ref } from "vue"
import { LpBarList, LpButton, LpCodeDisplay, LpDrawer, LpSegmented, LpSelect, LpSplitButton, LpSwitch, LpModal, LpQuota, LpShareBar, LpTooltip, usePolling } from "../../src"

const on = ref(false)
const errors = ref(0)
const allow = ref(false)
const bought = ref(0)
const fail = ref(true)
const poll = usePolling(async () => {
  if (fail.value) throw new Error("down")
  return "ok"
}, { interval: 60_000 })
const retried = ref("")
const picked = ref("")
const fullOpen = ref(false)
const sheetOpen = ref(false)
const sheetSaid = ref<boolean[]>([])
const state = ref("online")
const role = ref("admin")
const bars = [
  { id: "a", name: "Alpha", value: 60, data: { slug: "alpha" } },
  { id: "b", name: "Beta", value: 30, data: { slug: "beta" } },
  { id: "c", name: "Gamma", value: 6, data: { slug: "gamma" } },
  { id: "d", name: "Delta", value: 4, data: { slug: "delta" } },
]
async function retry() {
  try {
    await poll.refresh({ throw: true })
    retried.value = "ok"
  } catch (e) {
    retried.value = `threw ${(e as Error).message}`
  }
}
</script>

<template>
  <div class="flex flex-col items-start gap-4 p-6">
    <label><input v-model="allow" type="checkbox" data-testid="allow" /> allow</label>
    <LpSwitch v-model="on" label="Beta" :action="() => (allow ? undefined : false)" @error="errors++" />
    <p data-testid="switch">{{ on }} {{ errors }}</p>
    <LpCodeDisplay code="482913" label="Pairing code" hint="Type it on the device" />
    <button type="button" data-testid="retry" @click="retry">retry</button>
    <button type="button" data-testid="heal" @click="fail = false">heal</button>
    <p data-testid="retried">{{ retried }}</p>
    <LpButton confirm="again" confirm-label="Buy for 350?" @click="bought++">Buy</LpButton>
    <p data-testid="bought">{{ bought }}</p>
    <LpBarList class="w-80" :items="bars" :limit="2" share :on-select="(item) => (picked = (item.data as { slug: string }).slug)" />
    <p data-testid="picked">{{ picked }}</p>
    <LpButton icon="lucide:trash-2" aria-label="Delete key" variant="ghost" data-testid="icon-only" />
    <LpButton icon="lucide:plus" data-testid="icon-text">Add</LpButton>
    <LpTooltip content="Wipe the world"><LpButton confirm="hold" data-testid="hold-in-tip">Wipe</LpButton></LpTooltip>
    <LpButton confirm="hold" data-testid="hold-bare">Wipe bare</LpButton>
    <LpQuota data-testid="goal-under" goal label="Quests" :used="6" :limit="10" />
    <LpQuota data-testid="goal-over" goal label="Daily" :used="12" :limit="10" />
    <LpShareBar class="w-80" label="Time" :parts="[{ label: 'Building', value: 60, tone: 'brand' }, { label: 'Mining', value: 30 }, { label: 'AFK', value: 10, tone: 'neutral' }]" :format="(m) => `${m} min`" />
    <LpButton data-testid="open-sheet" :data-said="sheetSaid.join()" @click="sheetOpen = true">Sheet</LpButton>
    <LpModal v-model:open="sheetOpen" title="Rename" drawer-below="sm" @update:open="(v: boolean) => sheetSaid.push(v)"><p>Sheet body</p><template #footer="{ close }"><LpButton @click="close">Done</LpButton></template></LpModal>
    <LpButton data-testid="open-full" @click="fullOpen = true">Full</LpButton>
    <LpSegmented v-model="state" :options="[{ value: 'online', label: 'Online', tone: 'success' }, { value: 'banned', label: 'Banned', tone: 'danger' }]" :ui="{ root: 'p-0.5' }" />
    <LpSelect v-model="role" aria-label="Role" :options="[{ value: 'admin', label: 'Admin', color: 'danger' }, { value: 'mod', label: 'Moderator', color: '#3b82f6' }]" />
    <LpSplitButton label="Deploy" :items="[{ label: 'Deploy to staging' }]" loading type="submit" />
    <LpDrawer v-model:open="fullOpen" size="full" title="Editor"><p>Body</p></LpDrawer>
  </div>
</template>
