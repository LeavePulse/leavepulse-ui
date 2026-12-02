<script setup lang="ts">
import { ref } from "vue"
import { LpAvatar, LpAvatarGroup, LpBarList, LpButton, LpCard, LpContextMeter, LpDiff, LpTerminal, vHint } from "../../src"

/* Menus that live on things with nothing to focus: each must become a Tab stop of its own. */
const picked = ref("")
const pick = (what: string) => () => (picked.value = what)
const faces = [
  { name: "Ada Lovelace", menu: [{ label: "Message Ada", onSelect: pick("message ada") }] },
  { name: "Alan Turing" },
]
const bars = [
  { name: "alpha", value: 30 },
  { name: "beta", value: 20 },
]
</script>

<template>
  <div class="flex flex-col items-start gap-4 p-6">
    <LpButton data-testid="before-avatar">Before avatar</LpButton>
    <LpAvatar v-hint="'people.ada'" alt="Grace Hopper" data-testid="avatar" :menu-items="[{ label: 'View profile', onSelect: pick('profile') }]" />
    <LpAvatar alt="No menu" data-testid="avatar-plain" />

    <LpButton data-testid="before-group">Before group</LpButton>
    <LpAvatarGroup :items="faces" data-testid="group" />

    <LpButton data-testid="before-card">Before card</LpButton>
    <LpCard v-hint="'cards.server'" data-testid="card" menu-title="Server one" :menu-items="[{ label: 'Restart server', onSelect: pick('restart') }]">
      Plain text, nothing to focus.
    </LpCard>
    <LpCard data-testid="card-plain">No menu here.</LpCard>

    <LpButton data-testid="before-meter">Before meter</LpButton>
    <LpContextMeter data-testid="meter" hide-legend :parts="[{ label: 'System', value: 4000 }]" :limit="20000" class="w-80" />

    <LpButton data-testid="before-bars">Before bars</LpButton>
    <LpBarList data-testid="bars" :items="bars" class="w-80" :item-menu="(it) => [{ label: `Inspect ${it.name}`, onSelect: pick(`inspect ${it.name}`) }]" />

    <LpButton data-testid="before-diff">Before diff</LpButton>
    <LpDiff data-testid="diff" :before="'a\nb'" :after="'a\nc'" title="cfg" class="w-96" />

    <LpButton data-testid="before-terminal">Before terminal</LpButton>
    <LpTerminal data-testid="terminal" :lines="[{ type: 'output', text: 'ready' }]" class="w-96" />

    <LpButton data-testid="after">After</LpButton>
    <output data-testid="picked">{{ picked }}</output>
  </div>
</template>
