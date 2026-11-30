<script setup lang="ts">
import { LpAlert, LpButton, LpEmptyState, LpFormField, LpInput, LpSection } from "../../src"
</script>

<template>
  <div class="flex w-[40rem] flex-col gap-6 p-6">
    <LpEmptyState title="No servers" as="h3" align="start" :ui="{ title: 'text-2xl' }" data-testid="empty">
      <template #media><span data-testid="own-media">🖥</span></template>
    </LpEmptyState>
    <LpFormField label="Email" layout="horizontal" error="Taken" data-testid="field">
      <template #label-end><a href="#" data-testid="label-end">Why?</a></template>
      <template #error="{ error }"><b data-testid="own-error">{{ error }}!</b></template>
      <LpInput />
    </LpFormField>
    <LpSection title="Invoices" class="gap-x-10" :ui="{ title: 'uppercase' }" data-testid="section" />
    <LpAlert variant="warning" title="Disk almost full" :ui="{ body: 'italic' }" data-testid="alert">
      <template #icon><span data-testid="own-icon">!</span></template>
      Free some space.
      <template #actions><LpButton size="sm">Clean up</LpButton></template>
    </LpAlert>
  </div>
</template>
