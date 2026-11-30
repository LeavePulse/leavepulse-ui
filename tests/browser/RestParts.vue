<script setup lang="ts">
import { ref } from "vue"
import { LpBottomNav, LpNotificationFeed, LpPagination, LpWindow, LpWorkspaceSwitcher, useWorkspaces } from "../../src"

const page = ref(3)
const items = [{ id: "home", label: "Home", icon: "lucide:house" }, { id: "alerts", label: "Alerts", icon: "lucide:bell" }]
const notifications = [{ id: "n1", title: "Deploy finished", body: "web · eu", createdAt: new Date().toISOString(), read: false }]
const open = ref(true)
const spaces = useWorkspaces({ initial: ["logs"] })
</script>

<template>
  <div class="flex flex-col items-start gap-6 p-6">
    <LpPagination v-model:page="page" :total="200" :page-size="10" :ui="{ pill: 'bg-action' }">
      <template #page="{ page: p, current }"><span data-testid="own-page">{{ current ? `[${p}]` : p }}</span></template>
    </LpPagination>
    <LpBottomNav :items="items" :is-active="(i) => i.id === 'home'" class="w-80" :ui="{ marker: 'bg-action' }">
      <template #item="{ item }"><span data-testid="own-bottom">{{ item.label }}!</span></template>
    </LpBottomNav>
    <div class="w-96 rounded-card border border-line">
      <LpNotificationFeed :items="notifications" :max-height="false" :ui="{ item: 'border-l-2 border-brand' }">
        <template #item="{ item, markRead }"><button type="button" data-testid="own-notif" @click="markRead">{{ item.title }} ✉</button></template>
      </LpNotificationFeed>
    </div>
    <LpWorkspaceSwitcher :workspaces="spaces">
      <template #trigger="{ workspace }"><button type="button" data-testid="own-ws">⧉ {{ workspace }}</button></template>
    </LpWorkspaceSwitcher>
    <LpWindow v-model:open="open" title="Logs" :ui="{ body: 'p-4' }">
      <template #titlebar><span data-testid="own-titlebar">📜 Logs</span></template>
      Tail
    </LpWindow>
  </div>
</template>
