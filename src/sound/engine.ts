import type { Patch } from "./patches"

/*
 * Plays a patch through Web Audio. One AudioContext for the page, made on the
 * first sound: browsers only let it start inside a user gesture, so a sound a
 * click causes plays, and one with no gesture behind it yet (a toast on page
 * load) is quietly skipped rather than queued to blurt out later.
 */
let ctx: AudioContext | null = null
let noise: AudioBuffer | null = null

function context(): AudioContext | null {
  if (ctx) return ctx
  const Ctor =
    typeof window === "undefined"
      ? undefined
      : (window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext)
  if (!Ctor) return null
  try {
    ctx = new Ctor()
  } catch {
    return null
  }
  return ctx
}

/* Half a second of white noise, reused by every noise voice. */
function noiseBuffer(c: AudioContext): AudioBuffer {
  if (noise && noise.sampleRate === c.sampleRate) return noise
  const buffer = c.createBuffer(1, Math.floor(c.sampleRate * 0.5), c.sampleRate)
  const data = buffer.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  noise = buffer
  return buffer
}

/** Synthesise `patch` at `volume` (0–1). Returns whether it was sent to the speakers. */
export function playPatch(patch: Patch, volume: number): boolean {
  const c = context()
  if (!c || volume <= 0) return false
  if (c.state === "suspended") void c.resume().catch(() => {})
  if (c.state !== "running" && c.state !== "suspended") return false
  const start = c.currentTime + 0.005
  for (const voice of patch) {
    const at = start + (voice.at ?? 0) / 1000
    const end = at + voice.dur / 1000
    const attack = Math.min((voice.attack ?? 4) / 1000, voice.dur / 2000)

    let source: AudioScheduledSourceNode
    if (voice.wave === "noise") {
      const buffer = c.createBufferSource()
      buffer.buffer = noiseBuffer(c)
      source = buffer
    } else {
      const osc = c.createOscillator()
      osc.type = voice.wave
      const [from, to] = Array.isArray(voice.freq) ? voice.freq : [voice.freq ?? 440, voice.freq ?? 440]
      osc.frequency.setValueAtTime(from, at)
      if (to !== from) osc.frequency.exponentialRampToValueAtTime(to, end)
      source = osc
    }

    // An envelope that starts and ends at silence, so no voice clicks.
    const amp = c.createGain()
    amp.gain.setValueAtTime(0, at)
    amp.gain.linearRampToValueAtTime(voice.gain * volume, at + Math.max(attack, 0.001))
    amp.gain.exponentialRampToValueAtTime(0.0001, end)

    let tail: AudioNode = source
    if (voice.filter) {
      const filter = c.createBiquadFilter()
      filter.type = voice.filter.type
      filter.frequency.value = voice.filter.freq
      if (voice.filter.q !== undefined) filter.Q.value = voice.filter.q
      tail.connect(filter)
      tail = filter
    }
    tail.connect(amp)
    amp.connect(c.destination)
    source.start(at)
    source.stop(end + 0.02)
  }
  return true
}
