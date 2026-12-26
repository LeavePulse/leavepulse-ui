<script setup lang="ts">
import { ref } from "vue"
import { LpInput, LpQrScanner, encodeQr, type QrScanResult, type QrScannerState } from "../../src"

/*
 * The camera is a stand-in: a canvas painted with a code the kit encodes,
 * handed out as a MediaStream (captureStream), or one of the ways a real
 * camera refuses. ?camera= picks it; ?text= is the code's text.
 */
const params = new URLSearchParams(location.search)
const camera = params.get("camera") ?? "code"
const codeText = params.get("text") ?? "https://leavepulse.dev/join/qr-scan"
const ground = params.get("ground") ?? "#8a8f96"
const named = (name: string) => new DOMException(name, name)

const canvas = document.createElement("canvas")
canvas.width = 640
canvas.height = 480
let showing = camera === "code"
const stubbed = camera === "later" ? "code" : camera
function paint() {
  const ctx = canvas.getContext("2d")!
  ctx.fillStyle = ground
  ctx.fillRect(0, 0, 640, 480)
  if (!showing) return
  const qr = encodeQr(codeText, { ecc: "M" })
  const scale = 7
  const side = (qr.size + 8) * scale
  ctx.save()
  ctx.translate(320, 240)
  ctx.rotate(0.12)
  ctx.translate(-side / 2, -side / 2)
  ctx.fillStyle = "#f4f4f2"
  ctx.fillRect(0, 0, side, side)
  ctx.fillStyle = "#16181a"
  qr.modules.forEach((row, y) => row.forEach((dark, x) => dark && ctx.fillRect((x + 4) * scale, (y + 4) * scale, scale, scale)))
  ctx.restore()
}
paint()
setInterval(paint, 80)
Object.assign(window, { __showCode: () => ((showing = true), paint()), __hideCode: () => ((showing = false), paint()) })

const torchCalls = ref<boolean[]>([])
delete (window as unknown as { BarcodeDetector?: unknown }).BarcodeDetector
if (camera === "unsupported") Object.defineProperty(navigator, "mediaDevices", { value: undefined, configurable: true })
else {
  Object.defineProperty(navigator, "mediaDevices", {
    configurable: true,
    value: {
      enumerateDevices: async () => [
        { kind: "videoinput", deviceId: "rear", label: "Rear", groupId: "a" },
        { kind: "videoinput", deviceId: "front", label: "Front", groupId: "b" },
      ],
      getUserMedia: async (constraints: MediaStreamConstraints) => {
        ;(window as unknown as { __constraints: unknown }).__constraints = constraints
        if (stubbed === "denied") throw named("NotAllowedError")
        if (stubbed === "none") throw named("NotFoundError")
        if (stubbed === "busy") throw named("NotReadableError")
        if (stubbed === "slow") return new Promise<MediaStream>(() => {})
        const stream = canvas.captureStream(15)
        // On the prototype: WebKit may collect a track's wrapper and hand out a new one, without what was put on it.
        Object.assign(Object.getPrototypeOf(stream.getVideoTracks()[0]!), {
          getCapabilities: () => ({ torch: true }),
          applyConstraints: async (c: { advanced?: { torch?: boolean }[] }) => void torchCalls.value.push(!!c.advanced?.[0]?.torch),
        })
        return stream
      },
    },
  })
}

const scanner = ref<InstanceType<typeof LpQrScanner> | null>(null)
const found = ref<QrScanResult[]>([])
const states = ref<QrScannerState[]>([])
const manual = ref("")
</script>

<template>
  <div class="flex flex-col gap-3 bg-surface p-4 text-ink">
    <LpQrScanner ref="scanner" data-test="scanner" class="w-80" @detect="found.push($event)" @state="states.push($event)">
      <template #manual><div data-test="manual"><LpInput v-model="manual" placeholder="Or type the code" /></div></template>
    </LpQrScanner>
    <p data-test="found">{{ found.map((f) => f.text).join("|") }}</p>
    <p data-test="corners">{{ JSON.stringify(found[0]?.corners ?? []) }}</p>
    <p data-test="states">{{ states.join(",") }}</p>
    <p data-test="torch">{{ torchCalls.join(",") }}</p>
    <button data-test="resume" @click="scanner?.resume()">resume</button>
  </div>
</template>
