<script setup lang="ts">
import { LpShell, LpShellAside, LpShellBottom, LpShellHeader, LpShellMain, LpShellSidebar } from "../../src"

const side = (new URLSearchParams(location.search).get("side") ?? "left") as "left" | "right"
</script>

<template>
  <LpShell layout="header-first" :side="side" class="bg-surface-soft" data-testid="frame">
    <!-- Out of order on purpose: the areas place them. -->
    <LpShellMain data-testid="main"><div class="h-[3000px] p-6">Page</div></LpShellMain>
    <LpShellAside data-testid="aside">Details</LpShellAside>
    <LpShellHeader data-testid="header">Brand</LpShellHeader>
    <LpShellSidebar data-testid="sidebar"><nav class="w-52 border-r border-line p-3">Nav</nav></LpShellSidebar>
    <LpShellBottom data-testid="bottom">Status</LpShellBottom>
  </LpShell>
</template>
