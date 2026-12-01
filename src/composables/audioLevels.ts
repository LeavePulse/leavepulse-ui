/*
 * Loudness levels for LpWaveform: one byte (0–255) per step of the audio,
 * the loudest moment of that step on a -60…0 dB scale (0 is silence). The
 * same shape a server can send, so a waveform drawn from either looks alike.
 */

/** Levels sent as base64 of a byte string (one byte per step). */
export function decodeLevels(base64: string): Uint8Array {
  if (!base64) return new Uint8Array()
  const bin = atob(base64)
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out
}

const FLOOR_DB = -60

/** A peak amplitude (0–1) as a level byte: -60 dB and below is 0, full scale is 255. */
export function levelOf(peak: number): number {
  if (peak <= 0) return 0
  const db = 20 * Math.log10(peak)
  if (db <= FLOOR_DB) return 0
  return Math.min(255, Math.round(((db - FLOOR_DB) / -FLOOR_DB) * 255))
}

export interface AudioLevelsOptions {
  /** One level per this many ms (100 = ten a second). */
  stepMs?: number
}

/**
 * Levels from an audio file in the browser, for an app without levels from
 * its server. It decodes the whole file in memory: for short clips (a voice
 * message, a recording of minutes), not hours.
 */
export async function audioLevels(
  source: Blob | ArrayBuffer | string,
  options: AudioLevelsOptions = {},
): Promise<{ levels: Uint8Array; stepMs: number; durationMs: number }> {
  const stepMs = options.stepMs ?? 100
  const bytes =
    typeof source === "string" ? await (await fetch(source)).arrayBuffer() : source instanceof ArrayBuffer ? source : await source.arrayBuffer()
  const Ctx =
    globalThis.OfflineAudioContext ??
    (globalThis as unknown as { webkitOfflineAudioContext?: typeof OfflineAudioContext }).webkitOfflineAudioContext
  if (!Ctx) throw new Error("audioLevels: this browser cannot decode audio")
  // A context only to decode: one channel, any length, the common rate.
  const ctx = new Ctx(1, 1, 44100)
  const audio = await ctx.decodeAudioData(bytes.slice(0))
  const per = Math.max(1, Math.round((audio.sampleRate * stepMs) / 1000))
  const steps = Math.ceil(audio.length / per)
  const levels = new Uint8Array(steps)
  const channels = Array.from({ length: audio.numberOfChannels }, (_, c) => audio.getChannelData(c))
  for (let s = 0; s < steps; s++) {
    let peak = 0
    const end = Math.min(audio.length, (s + 1) * per)
    for (const data of channels)
      for (let i = s * per; i < end; i++) {
        const v = Math.abs(data[i]!)
        if (v > peak) peak = v
      }
    levels[s] = levelOf(peak)
  }
  return { levels, stepMs, durationMs: Math.round(audio.duration * 1000) }
}
