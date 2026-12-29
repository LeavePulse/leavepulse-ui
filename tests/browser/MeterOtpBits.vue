<script setup lang="ts">
import { ref } from "vue"
import { LpContextMeter, LpNumberFlow, LpOtpInput } from "../../src"

const parts = ref([
  { label: "System", value: 4000, tone: "neutral" },
  { label: "Tools", value: 12000, tone: "brand" },
  { label: "Messages", value: 30000, tone: "success" },
  { label: "Files", value: 8000, tone: "warning" },
])
const compact = () => (parts.value = parts.value.map((p) => (p.label === "Messages" ? { ...p, value: 9000 } : p)))
const n = ref(1234)
const rolled = ref(4213)
const share = ref(0.9048)
const percent = (v: number) => `${Number((v * 100).toFixed(1))}%`

const code = ref("")
const status = ref<"idle" | "success" | "error">("idle")
const done = ref("")
const second = ref(false)
function onComplete(value: string) {
  done.value = value
  status.value = value === "123456" ? "success" : "error"
}
</script>

<template>
  <div class="flex flex-col gap-6 p-6">
    <button type="button" data-testid="before">before</button>
    <LpContextMeter :parts="parts" label="Context" class="w-[320px]" />
    <LpContextMeter :parts="parts" variant="bar" label="Context bar" class="w-[320px]" data-testid="bar" />
    <button type="button" data-testid="compact" @click="compact">compact</button>
    <LpNumberFlow :value="n" motion="pop" :animate-on-mount="false" data-testid="pop" />
    <button type="button" data-testid="bump" @click="n = 1284">bump</button>
    <LpNumberFlow :value="rolled" grouped data-testid="roll" />
    <button type="button" data-testid="roll-bump" @click="rolled = 98765">roll bump</button>

    <LpNumberFlow :value="99.72" :decimals="2" suffix="%" :animate-on-mount="false" data-testid="still" />
    <LpNumberFlow :value="share" :format="percent" :animate-on-mount="false" data-testid="share" />
    <LpNumberFlow :value="share" :format="percent" motion="pop" :animate-on-mount="false" data-testid="share-pop" />
    <LpNumberFlow :value="99.72" :decimals="2" suffix="%" data-testid="arrives" />
    <button type="button" data-testid="share-bump" @click="share = 0.0714">share bump</button>

    <LpOtpInput v-model="code" v-model:status="status" aria-label="Code" @complete="onComplete" />
    <p data-testid="code">{{ code }}</p>
    <p data-testid="status">{{ status }}</p>
    <button type="button" data-testid="reset" @click="status = 'idle'">reset</button>
    <button type="button" data-testid="second" @click="second = true">second step</button>
    <LpOtpInput v-if="second" model-value="12" autofocus aria-label="Second code" data-testid="second-code" />
  </div>
</template>
