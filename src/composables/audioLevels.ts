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
  /** The app's own decoder, for a format the browser does not know or a worker of its own. */
  decode?: (bytes: ArrayBuffer) => DecodedAudio | Promise<DecodedAudio>
  /** How an address is fetched: headers, credentials, a signal to stop. Or the app's own fetch. */
  request?: RequestInit | ((url: string) => Promise<Response | ArrayBuffer>)
}

/** Sound already decoded: one array of samples (-1…1) per channel. An `AudioBuffer` has this too. */
export interface DecodedAudio {
  channels: readonly Float32Array[]
  sampleRate: number
}

/** Levels of sound already decoded, in the shape `audioLevels` answers. */
export function levelsOf(audio: DecodedAudio | AudioBuffer, stepMs = 100): { levels: Uint8Array; stepMs: number; durationMs: number } {
  const channels = "channels" in audio ? audio.channels : Array.from({ length: audio.numberOfChannels }, (_, c) => audio.getChannelData(c))
  const length = Math.max(0, ...channels.map((data) => data.length))
  const per = Math.max(1, Math.round((audio.sampleRate * stepMs) / 1000))
  const levels = new Uint8Array(Math.ceil(length / per))
  for (let s = 0; s < levels.length; s++) {
    let peak = 0
    for (const data of channels) {
      const end = Math.min(data.length, (s + 1) * per)
      for (let i = s * per; i < end; i++) {
        const v = Math.abs(data[i]!)
        if (v > peak) peak = v
      }
    }
    levels[s] = levelOf(peak)
  }
  return { levels, stepMs, durationMs: Math.round((length / audio.sampleRate) * 1000) }
}

async function bytesAt(url: string, request: AudioLevelsOptions["request"]): Promise<ArrayBuffer> {
  const answer = typeof request === "function" ? await request(url) : await fetch(url, request)
  if (!("arrayBuffer" in answer)) return answer
  if (!answer.ok) throw new Error(`audioLevels: ${answer.status}`)
  return answer.arrayBuffer()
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
    typeof source === "string" ? await bytesAt(source, options.request) : source instanceof ArrayBuffer ? source : await source.arrayBuffer()
  if (options.decode) return levelsOf(await options.decode(bytes), stepMs)
  const Ctx =
    globalThis.OfflineAudioContext ??
    (globalThis as unknown as { webkitOfflineAudioContext?: typeof OfflineAudioContext }).webkitOfflineAudioContext
  if (!Ctx) throw new Error("audioLevels: this browser cannot decode audio")
  // A context only to decode: one channel, any length, the common rate.
  const ctx = new Ctx(1, 1, 44100)
  return levelsOf(await ctx.decodeAudioData(bytes.slice(0)), stepMs)
}
