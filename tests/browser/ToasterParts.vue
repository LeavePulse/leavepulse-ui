<script setup lang="ts">
import { LpButton, LpToaster, useToast } from "../../src"

const toast = useToast()
</script>

<template>
  <div class="p-6">
    <LpButton @click="toast.success('Saved', { title: 'Done', actions: [{ label: 'Undo', onClick: () => {} }] })">Toast</LpButton>
    <LpToaster position="top-center" :icons="{ success: 'lucide:party-popper' }" :ui="{ toast: 'rounded-none', title: 'uppercase' }">
      <template v-if="false" #toast />
    </LpToaster>
  </div>
</template>
