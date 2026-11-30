<script setup lang="ts">
import { computed } from "vue"
import { LpAppShell } from "../../src"

const params = new URLSearchParams(location.search)
const layout = (params.get("layout") ?? "sidebar") as "sidebar" | "header-first" | "topbar"
const side = (params.get("side") ?? "left") as "left" | "right"
const inset = params.has("inset")
const own = params.has("own")
const items = [
  { id: "/home", label: "Home", icon: "lucide:house" },
  { id: "/servers", label: "Servers", icon: "lucide:server" },
  { id: "/billing", label: "Billing", icon: "lucide:credit-card", disabled: true },
  { id: "/admin", label: "Admin", icon: "lucide:shield", children: [{ id: "/admin/users", label: "Users" }, { id: "/admin/logs", label: "Audit log" }] },
]
const path = computed(() => "/servers")
</script>

<template>
  <LpAppShell :items="items" :path="path" :layout="layout" :side="side" :inset="inset" scroll="region" :ui="{ page: 'max-w-none' }">
    <template #logo><span data-testid="logo">Brand</span></template>
    <template v-if="own" #sidebar><aside data-testid="own-rail" class="w-40 border-r border-line p-3">My rail</aside></template>
    <template #header-center><span data-testid="center">Centre</span></template>
    <p data-testid="page">Page</p>
  </LpAppShell>
</template>
