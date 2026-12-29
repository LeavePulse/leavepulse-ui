import { watch } from "vue"
import { lpIdle } from "../composables/idle"
import type { PackSound, Voice } from "./patches"

/*
 * Plays a patch through Web Audio. One AudioContext for the page, made on the
 * first sound: browsers only let it start inside a user gesture, so a sound a
 * click causes plays, and one with no gesture behind it yet (a toast on page
 * load) is quietly skipped rather than queued to blurt out later.
 *
 * Every voice goes through the pack's bus: a little of a short room (a sound
 * with no space around it reads as a click in the ear, not as an object), a
 * gentle lowpass that takes the edge off, and a compressor that keeps sounds
 * landing on top of each other from clipping.
 *
 * A running context keeps an audio thread awake (about 20 wakeups a second
 * in WebKitGTK) even in silence, so it is suspended a few seconds after the
 * last sound ends, and at once when the window goes idle; the next sound
 * resumes it.
 *
 * An app with a Web Audio graph of its own gives a node of it as the output:
 * the sounds then go there, in that node's context, which is the app's to
 * wake and to suspend.
 */
let ctx: AudioContext | null = null
let noise: AudioBuffer | null = null
let room: AudioBuffer | null = null
const buses = new WeakMap<AudioNode, Map<string, AudioNode>>()

/** Silence after the last sound before the context is suspended. */
export const SOUND_SLEEP_MS = 3000
let sleepTimer: ReturnType<typeof setTimeout> | undefined
let quietAt = 0
/* Suspended by us rather than waiting for a gesture: resuming is quick, so a sound asked for meanwhile still plays. */
let asleep = false

function sleep() {
  clearTimeout(sleepTimer)
  if (ctx?.state !== "running") return
  asleep = true
  void ctx.suspend().catch(() => {})
}

function sleepAfter(c: AudioContext, endsAt: number) {
  quietAt = Math.max(quietAt, endsAt)
  clearTimeout(sleepTimer)
  sleepTimer = setTimeout(sleep, Math.max(0, quietAt - c.currentTime) * 1000 + SOUND_SLEEP_MS)
}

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
  // A context made before any gesture starts suspended: the first press or key wakes it, so the sound that press makes is heard.
  const wake = () => {
    const c = ctx
    if (c?.state === "suspended") void c.resume().then(() => sleepAfter(c, c.currentTime), () => {})
  }
  for (const type of ["pointerdown", "keydown"]) window.addEventListener(type, wake, { capture: true, once: true, passive: true })
  watch(lpIdle, (idle) => idle && sleep())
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

/* A small, bright room: 0.7s of noise falling away fast, a little different in each ear. */
function roomBuffer(c: AudioContext): AudioBuffer {
  if (room && room.sampleRate === c.sampleRate) return room
  const length = Math.floor(c.sampleRate * 0.7)
  const buffer = c.createBuffer(2, length, c.sampleRate)
  for (let ch = 0; ch < 2; ch++) {
    const data = buffer.getChannelData(ch)
    for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, 4)
  }
  room = buffer
  return buffer
}

/* The pack's bus, built once per pack: dry + room → lowpass → compressor → speakers. */
function bus(c: AudioContext, pack: PackSound, output: AudioNode): AudioNode {
  const key = `${pack.room}:${pack.brightness}`
  let mine = buses.get(output)
  if (!mine) buses.set(output, (mine = new Map()))
  const existing = mine.get(key)
  if (existing) return existing
  const input = c.createGain()
  const tone = c.createBiquadFilter()
  tone.type = "lowpass"
  tone.frequency.value = pack.brightness
  tone.Q.value = 0.5
  const limiter = c.createDynamicsCompressor()
  limiter.threshold.value = -18
  limiter.knee.value = 12
  limiter.ratio.value = 4
  limiter.attack.value = 0.003
  limiter.release.value = 0.12
  input.connect(tone)
  if (pack.room > 0) {
    const verb = c.createConvolver()
    verb.buffer = roomBuffer(c)
    const wet = c.createGain()
    wet.gain.value = pack.room
    input.connect(verb)
    verb.connect(wet)
    wet.connect(tone)
  }
  tone.connect(limiter)
  limiter.connect(output)
  mine.set(key, input)
  return input
}

const allWaves = new WeakMap<BaseAudioContext, Map<string, PeriodicWave>>()
/* A sine with a few quiet overtones: the body that a bare sine lacks. */
function periodic(c: AudioContext, harmonics: readonly number[]): PeriodicWave {
  const key = harmonics.join(",")
  let waves = allWaves.get(c)
  if (!waves) allWaves.set(c, (waves = new Map()))
  let wave = waves.get(key)
  if (!wave) {
    const real = new Float32Array(harmonics.length + 2)
    const imag = new Float32Array(harmonics.length + 2)
    imag[1] = 1
    harmonics.forEach((amp, i) => (imag[i + 2] = amp))
    wave = c.createPeriodicWave(real, imag)
    waves.set(key, wave)
  }
  return wave
}

function voiceAt(c: AudioContext, out: AudioNode, voice: Voice, start: number, level: number): number {
  const at = start + (voice.at ?? 0) / 1000
  const end = at + voice.dur / 1000
  const attack = Math.min((voice.attack ?? 8) / 1000, voice.dur / 2000)

  let source: AudioScheduledSourceNode
  const extra: AudioScheduledSourceNode[] = []
  if (voice.wave === "noise") {
    const buffer = c.createBufferSource()
    buffer.buffer = noiseBuffer(c)
    source = buffer
  } else {
    const osc = c.createOscillator()
    if (voice.harmonics?.length) osc.setPeriodicWave(periodic(c, voice.harmonics))
    else osc.type = voice.wave
    const [from, to] = Array.isArray(voice.freq) ? voice.freq : [voice.freq ?? 440, voice.freq ?? 440]
    osc.frequency.setValueAtTime(from, at)
    if (to !== from) osc.frequency.exponentialRampToValueAtTime(to, at + (voice.glide ?? voice.dur) / 1000)
    // FM: a modulator whose depth dies away, the shimmer at the start of a bell.
    if (voice.fm) {
      const mod = c.createOscillator()
      mod.frequency.setValueAtTime(from * voice.fm.ratio, at)
      const depth = c.createGain()
      depth.gain.setValueAtTime(from * voice.fm.index, at)
      depth.gain.exponentialRampToValueAtTime(0.01, at + (voice.fm.decay ?? voice.dur * 0.5) / 1000)
      mod.connect(depth)
      depth.connect(osc.frequency)
      mod.start(at)
      mod.stop(end + 0.02)
      extra.push(mod)
    }
    source = osc
  }

  // Starts and ends at silence, so no voice clicks; the fall is exponential, the way a struck thing fades.
  const amp = c.createGain()
  amp.gain.setValueAtTime(0.0001, at)
  amp.gain.exponentialRampToValueAtTime(Math.max(0.0002, voice.gain * level), at + Math.max(attack, 0.002))
  amp.gain.exponentialRampToValueAtTime(0.0001, end)

  let tail: AudioNode = source
  if (voice.filter) {
    const filter = c.createBiquadFilter()
    filter.type = voice.filter.type
    const [f0, f1] = Array.isArray(voice.filter.freq) ? voice.filter.freq : [voice.filter.freq, voice.filter.freq]
    filter.frequency.setValueAtTime(f0, at)
    if (f1 !== f0) filter.frequency.exponentialRampToValueAtTime(f1, end)
    if (voice.filter.q !== undefined) filter.Q.value = voice.filter.q
    tail.connect(filter)
    tail = filter
  }
  tail.connect(amp)
  if (voice.pan) {
    const pan = c.createStereoPanner()
    pan.pan.value = voice.pan
    amp.connect(pan)
    pan.connect(out)
  } else amp.connect(out)
  source.start(at)
  source.stop(end + 0.02)
  return end + 0.02
}

/**
 * Synthesise a pack's sound at `volume` (0–1, heard as loudness: it is squared
 * on the way, so half the slider sounds like half as loud). Returns whether it
 * was sent to the speakers.
 */
export function playPatch(sound: PackSound, volume: number, output?: AudioNode): boolean {
  const c = output ? (output.context as AudioContext) : context()
  if (!c || volume <= 0) return false
  const schedule = () => {
    const out = bus(c, sound, output ?? c.destination)
    const level = volume * volume * sound.level
    const start = c.currentTime + 0.005
    let ends = start
    for (const voice of sound.patch) ends = Math.max(ends, voiceAt(c, out, voice, start, level))
    if (!output) sleepAfter(c, ends)
  }
  // Not running yet: wake it and play once it is, if that is soon. Scheduling
  // on the stopped clock made voices go off together on the first click; and
  // a context made inside a gesture can still report suspended for a moment
  // (Firefox), which lost the very sound that turned sound on.
  if (c.state !== "running") {
    if (c.state !== "suspended") return false
    const asked = performance.now()
    const late = !output && asleep ? 500 : 150
    void c
      .resume()
      .then(() => {
        if (!output) asleep = false
        if (performance.now() - asked < late) schedule()
      })
      .catch(() => {})
    return false
  }
  schedule()
  return true
}
