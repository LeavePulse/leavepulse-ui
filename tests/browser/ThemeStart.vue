<script setup lang="ts">
import { LpThemeSwitcher, defineTheme, graphite, graphiteLight } from "../../src/index"

// First visits that start by following the OS, plain and with the studio.
const studio = new URLSearchParams(location.search).get("studio") === "1"
const day = defineTheme(graphiteLight, { name: "Day" })
const night = defineTheme(graphite, { name: "Night" })
</script>

<template>
  <LpThemeSwitcher variant="icon" default="system" :studio="studio" studio-key="start-studio" :themes="[night, day]" :system="{ light: 'Day', dark: 'Night' }" />
</template>
