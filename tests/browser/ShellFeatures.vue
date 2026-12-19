<script setup lang="ts">
import { ref } from "vue"
import { LpAppShell, LpButton, LpModal, LpNotificationBell, type NavMode, type SidebarItem } from "../../src"

const params = new URLSearchParams(location.search)
const path = ref("/a")
const modes = ref<NavMode[]>([])
const dialog = ref(false)
const bare = ref(params.has("bare"))
const items: SidebarItem[] = params.has("flat")
  ? [{ id: "/a", label: "Alpha" }, { id: "/b", label: "Beta" }]
  : [
      { id: "/a", label: "Alpha", children: [{ id: "/a/one", label: "One" }, { id: "/a/two", label: "Two" }] },
      { id: "/b", label: "Beta" },
    ]
Object.assign(window, { shellFeatures: { path, bare } })
</script>

<template>
  <LpAppShell
    :items="items"
    :path="path"
    :header-collapse="params.has('collapse')"
    :back-to-top="params.has('top') ? 200 : false"
    :density="params.has('density') ? 'compact' : undefined"
    :page-transition="params.has('fade')"
    :safe-area="params.has('safe')"
    :bare="bare"
    :pull-from="params.has('pull') ? (params.get('pull') === 'off' ? 'off' : 'anywhere') : undefined"
    :header="params.get('header') === 'desktop' ? 'desktop' : params.get('header') === 'off' ? false : undefined"
    :bottom-nav="params.has('bottom')"
    :bottom-nav-landscape="params.get('landscape') === 'bar' ? 'bar' : undefined"
    :adaptive-nav="params.has('adaptive') ? { compactBelow: 'xl', contextNav: true } : undefined"
    :scroll="params.has('region') ? 'region' : undefined"
    @nav-mode="(mode) => modes.push(mode)"
    @select="(item) => (path = item.id)"
  >
    <template #header-actions>
      <!-- ?bell: a phone header: two icon buttons and a bell whose count badge overhangs its corner. -->
      <template v-if="params.has('bell')">
        <LpButton size="sm" variant="ghost" icon="lucide:search" aria-label="Search" />
        <LpButton size="sm" variant="ghost" icon="lucide:sun" aria-label="Theme" />
        <LpNotificationBell :unread-count="3" />
      </template>
      <template v-else-if="params.has('many')"><LpButton v-for="n in 8" :key="n" size="sm" variant="outline">Action {{ n }}</LpButton></template>
      <template v-else><button>Save</button><button @click="dialog = true">Open dialog</button></template>
    </template>
    <div data-test-page style="height: 3000px">
      <!-- What a page's own sticky parts do with the shell's variables. -->
      <div data-test-sticky class="sticky h-6" style="top: var(--lp-shell-top)">Sticky</div>
      <div data-test-foot class="fixed left-0 h-0 w-0" style="bottom: var(--lp-shell-bottom)" />
      Page {{ path }}
      <output aria-label="Modes">{{ modes.join(",") }}</output>
    </div>
    <LpModal v-model:open="dialog" title="Dialog"><p>Dialog body</p></LpModal>
    <template v-if="params.has('footer')" #sidebar-footer>
      <p>Account</p>
    </template>
    <template v-if="params.has('aside')" #aside>
      <div data-test-aside style="height: 2000px">Side panel</div>
    </template>
  </LpAppShell>
</template>
