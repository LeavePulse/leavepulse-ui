<script setup lang="ts">
import { ref } from "vue"
import {
  DEFAULT_ADDON_FILTERS,
  LpAddonBrowser,
  LpAddonList,
  LpAddonPlan,
  LpAddonProfile,
  LpConfirmHost,
  addonKey,
  addonVersionKey,
  type AddonFilters,
  type AddonHit,
  type AddonPlan,
  type AddonRef,
  type AddonVersionRef,
  type InstalledAddon,
} from "../../src"
import { addonDependencies, addonHits, addonNames, addonPlan, addonProject, addonVersions, installedAddons, stagedAddons } from "../../preview/playground/support/addons"

const PAGE = 10
const query = ref("")
const filters = ref<AddonFilters>({ ...DEFAULT_ADDON_FILTERS })
const hits = ref<AddonHit[]>(addonHits.slice(0, PAGE))
const failing = ref(false)
const log = ref<string[]>([])
const say = (line: string) => (log.value = [...log.value, line])

function loadMore() {
  say("more")
  hits.value = addonHits.slice(0, hits.value.length + PAGE)
}

const planned = ref<AddonRef[]>([])
function toggle(r: AddonRef, next: boolean) {
  say(`toggle ${r.id} ${next}`)
  planned.value = next ? [...planned.value, r] : planned.value.filter((p) => addonKey(p) !== addonKey(r))
}

const plan = ref<AddonPlan>(structuredClone(addonPlan))
function removeFromPlan(r: AddonVersionRef) {
  say(`remove ${r.projectId}`)
  plan.value = { ...plan.value, items: plan.value.items.filter((i) => addonVersionKey(i.ref) !== addonVersionKey(r)) }
}

const version = ref<string | undefined>()
const installed = ref<InstalledAddon[]>(structuredClone(installedAddons))
const staged = ref<InstalledAddon[]>(structuredClone(stagedAddons))
</script>

<template>
  <div class="grid gap-8 p-6">
    <p data-testid="log">{{ log.join("|") }}</p>
    <p data-testid="query">{{ query }}</p>
    <label><input v-model="failing" type="checkbox" data-testid="fail" /> fail</label>

    <LpAddonBrowser
      v-model:query="query"
      v-model:filters="filters"
      data-testid="browser"
      :hits="failing ? [] : hits"
      :error="failing ? 'Catalogue down' : undefined"
      :has-more="hits.length < 30"
      :planned="planned"
      :debounce="50"
      @load-more="loadMore"
      @retry="say('retry')"
      @open="(r) => say(`open ${r.id}`)"
      @toggle="toggle"
    />

    <LpAddonPlan data-testid="plan" :plan="plan" :name-of="addonNames" @remove="removeFromPlan" />

    <LpAddonProfile
      v-model:version="version"
      data-testid="profile"
      :project="addonProject"
      :versions="addonVersions"
      :dependencies="addonDependencies"
      @add="(r) => say(`add ${r.versionId}`)"
    />

    <LpAddonList
      data-testid="list"
      :addons="installed"
      @remove="(r) => say(`uninstall ${r.id}`)"
      @update="(r) => say(`update ${r.id}`)"
      @toggle="(r, on) => say(`enable ${r.id} ${on}`)"
    />

    <LpAddonList
      data-testid="staged"
      :addons="staged"
      :toggleable="false"
      :confirm-remove="false"
      :source-label="(a) => (a.source === 'manual' ? '' : a.ref.provider.toUpperCase())"
      @remove="(r) => say(`stage-remove ${r.id}`)"
      @update="(r) => say(`stage-update ${r.id}`)"
    />
    <LpConfirmHost />
  </div>
</template>
