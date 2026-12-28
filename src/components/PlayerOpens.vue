<script setup lang="ts">
/* A queue, lyrics or chapters button that opens over itself or at the side of the window; loaded only where a player shows it. */
import { ref } from "vue"
import { mergeClass } from "../composables/useMergedClass"
import LpButton from "./LpButton.vue"
import LpDrawer from "./LpDrawer.vue"
import LpPopover from "./LpPopover.vue"
import { playerScope, type PlayerScope, type PlayerSlot } from "./playerParts"
import PlayerPane from "./PlayerPane.vue"
import type { PlayerLabels } from "./playerProp"

defineOptions({ inheritAttrs: false })
const props = defineProps<{ view: "queue" | "lyrics" | "chapters"; side?: boolean; scope: PlayerScope; text: PlayerLabels; labels?: Partial<PlayerLabels>; button: Record<string, unknown>; panelClass?: string; headingClass?: string; bodyClass?: string }>()
const slots = defineSlots<{ default?(): unknown; panel?: PlayerSlot }>()
const open = ref(false)
const inside = playerScope(props.scope.player, { show: props.scope.show, close: () => void (open.value = false) })
</script>

<template>
  <template v-if="side">
    <LpButton v-bind="{ ...button, ...$attrs }" :aria-expanded="open" aria-haspopup="dialog" @click="open = !open"><slot /></LpButton>
    <LpDrawer v-model:open="open" direction="right" size="sm" :title="text[view]" :ui="{ panel: panelClass, title: headingClass }">
      <PlayerPane :view="view" :scope="inside" :text="text" :labels="labels"><template v-if="slots.panel" #panel><slot name="panel" v-bind="inside" /></template></PlayerPane>
    </LpDrawer>
  </template>
  <LpPopover v-else v-model:open="open" side="top" align="end" :side-offset="16" :aria-label="text[view]" :panel-class="mergeClass('flex w-[26rem] max-h-[60vh] flex-col p-0', panelClass)">
    <template #trigger>
      <LpButton v-bind="{ ...button, ...$attrs }"><slot /></LpButton>
    </template>
    <div :class="mergeClass('flex min-h-0 flex-col p-2', view === 'lyrics' && !slots.panel && 'h-[50vh]', bodyClass)" data-part="body">
      <PlayerPane :view="view" :scope="inside" :text="text" :labels="labels" heading :heading-class="headingClass"><template v-if="slots.panel" #panel><slot name="panel" v-bind="inside" /></template></PlayerPane>
    </div>
  </LpPopover>
</template>
