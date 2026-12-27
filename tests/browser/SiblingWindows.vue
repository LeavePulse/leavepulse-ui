<script setup lang="ts">
import { computed, ref } from "vue"
import LpButton from "../../src/components/LpButton.vue"
import LpDrawer from "../../src/components/LpDrawer.vue"
import LpInput from "../../src/components/LpInput.vue"
import LpModal from "../../src/components/LpModal.vue"

const params = new URLSearchParams(location.search)
const kind = (name: string) => (params.get(name) === "drawer" ? LpDrawer : LpModal)
const extra = (name: string) => (params.get(name) === "drawer" ? { direction: "right" as const } : { drawerBelow: params.has("plain") ? undefined : ("sm" as const) })
const under = ref(false)
const over = ref(false)
const presses = ref({ under: 0, over: 0 })
const text = ref("")
const name = ref("")
// Not in the press itself: what an answer from the server does.
const later = () => setTimeout(() => (over.value = true), Number(params.get("wait") ?? 50))
const windows = computed(() => (params.has("inside") ? ["under"] : params.has("before") ? ["over", "under"] : ["under", "over"]))
</script>

<template>
  <div class="p-6">
    <LpButton data-test="open" @click="under = true">Open</LpButton>
    <template v-for="which in windows" :key="which">
      <component :is="kind('under')" v-if="which === 'under'" v-model:open="under" title="Under" v-bind="extra('under')">
        <LpInput v-model="text" label="Reason" />
        <LpModal v-if="params.has('inside')" v-model:open="over" title="Over" v-bind="extra('over')">
          <LpInput v-model="name" label="Password" />
          <template #footer><LpButton data-test="over-press" @click="presses.over++">Press {{ presses.over }}</LpButton></template>
        </LpModal>
        <template #footer>
          <LpButton data-test="under-press" @click="presses.under++">Count {{ presses.under }}</LpButton>
          <LpButton data-test="ask" @click="later">Ask</LpButton>
        </template>
      </component>
      <component :is="kind('over')" v-else v-model:open="over" title="Over" v-bind="extra('over')">
        <LpInput v-model="name" label="Password" />
        <template #footer><LpButton data-test="over-press" @click="presses.over++">Press {{ presses.over }}</LpButton></template>
      </component>
    </template>
  </div>
</template>
