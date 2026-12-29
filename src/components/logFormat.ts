/*
 * How LpLogViewer reads and writes a line, free of the component: the level
 * colours, the opt-in recognition of common formats (`parse`), the time
 * column and the line as one copyable string.
 */
import type { LogLevel, LogLine } from "./logViewerTypes"
import { TONES, toneLook, type ToneName } from "./tone"

/** The order the toolbar's level chips appear in. */
export const LOG_LEVEL_ORDER: LogLevel[] = ["trace", "debug", "info", "success", "warn", "error", "fatal"]

export interface LogLevelLook {
  rail: string
  /** The dot on the level's chip: always painted, where a quiet level's rail is not. */
  dot: string
  text: string
  chip: string
  sel: string
}

// Level → gutter rail + text colour. Reads only semantic tokens so re-skinning
// just works. trace/debug stay muted; success is green; warn amber; error/fatal
// red (fatal gets a filled chip to stand apart from plain error).
// `sel` tints ::selection in the row's semantic colour (info→brand, warn→accent,
// error/fatal→danger) via Tailwind's `selection:` variant — the highlight then
// matches the level instead of the browser default. The toned levels read the
// kit's tones (tone.ts, where the classes are spelled out whole for Tailwind's
// scan); trace and debug are quieter than any tone, two steps of grey.
const toned = (tone: ToneName): LogLevelLook => {
  const look = toneLook(tone)
  return { rail: look.bg, dot: look.bg, text: "text-ink", chip: look.text, sel: look.selection }
}
const levelMeta: Record<LogLevel, LogLevelLook> = {
  trace: { rail: "bg-line-strong", dot: "bg-line-strong", text: "text-muted", chip: "text-muted", sel: TONES.neutral.selection },
  debug: { rail: "bg-line-strong", dot: "bg-line-strong", text: "text-muted-strong", chip: "text-muted-strong", sel: "selection:bg-muted-strong/40" },
  // Info is most of any log: a rail on it would be a solid bar down the
  // whole viewer (white where the brand is white), drowning the rails that
  // mean something. Its rail stays empty; warn, error and success keep theirs.
  info: { ...toned("info"), rail: "bg-transparent" },
  success: toned("success"),
  warn: toned("warning"),
  error: toned("error"),
  fatal: { ...toned("error"), chip: `rounded-xs px-1 text-ink-inverse ${TONES.danger.bg}` },
}

/** The classes a line of this level is drawn with; a line without one reads as info. */
export function logLevelLook(level?: LogLevel): LogLevelLook {
  return levelMeta[level ?? "info"]
}

// ── format recognition (opt-in via `parse`) ──────────────────────────────
// Map a recognised level word to a canonical LogLevel; unknown → undefined.
const LEVEL_WORDS: Record<string, LogLevel> = {
  trace: "trace",
  debug: "debug",
  info: "info",
  notice: "info",
  warn: "warn",
  warning: "warn",
  error: "error",
  err: "error",
  fatal: "fatal",
  crit: "fatal",
  critical: "fatal",
  panic: "fatal",
  success: "success",
  ok: "success",
}
// Leading ISO-8601 / "YYYY-MM-DD HH:MM:SS" timestamp, optionally bracketed.
const TS_RE =
  /^\[?(\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}(?:[.,]\d{1,9})?(?:Z|[+-]\d{2}:?\d{2})?)\]?\s+/
// A leading LEVEL token, optionally followed by ':' .
const LEVEL_RE = /^([A-Za-z]{2,8})\s*:?\s+/
// A leading "[source]" tag.
const SOURCE_RE = /^\[([^\]]{1,40})\]\s+/
// Log4j as Minecraft servers print it: "[12:34:56 WARN]: ", "[12:34:56] [Server thread/ERROR]: ",
// "[20:19:37] [bench/INFO]: ". The clock, then the level either beside it or after a thread.
// The separator after it must be there (": " or a space), so "[12:00:00]x" is left alone.
const LOG4J_RE =
  /^\[(\d{1,2}:\d{2}:\d{2}(?:[.,]\d{1,3})?)(?:\s+([A-Za-z]{2,8}))?\]\s*(?:\[([^\]\/]{1,60})\/([A-Za-z]{2,8})\])?(?::\s*|\s+)/

// A bare "[12:34:56] " is a clock too (no level then); an unknown level word is not this format.
function log4jPrefix(msg: string): { time: string; level?: LogLevel; source?: string; length: number } | undefined {
  const m = LOG4J_RE.exec(msg)
  if (!m || (m[2] && m[4])) return undefined
  const word = m[2] ?? m[4]
  const level = word ? LEVEL_WORDS[word.toLowerCase()] : undefined
  if (word && !level) return undefined
  return { time: m[1], level, source: m[3], length: m[0].length }
}

// Pull level/time/source out of a raw message; only fields not already set on
// the line are filled, and only the recognised prefixes are stripped from the
// body — so an unrecognised line is returned unchanged.
export function parseLogLine(line: LogLine): LogLine {
  let msg = line.message
  let time = line.time
  let level = line.level
  let source = line.source

  // A Log4j prefix carries the clock, the level and the thread at once; the
  // message after it is left alone ("Error loading..." is not a level word).
  const l4 = log4jPrefix(msg)
  if (l4) {
    time ??= l4.time
    level ??= l4.level
    source ??= l4.source
    msg = msg.slice(l4.length)
  } else {
    // 1) timestamp prefix, stripped even when time is already set (a duplicate)
    const m = TS_RE.exec(msg)
    if (m) {
      time ??= m[1]
      msg = msg.slice(m[0].length)
    }

    // 2) level word
    const lm = LEVEL_RE.exec(msg)
    if (lm) {
      const canon = LEVEL_WORDS[lm[1].toLowerCase()]
      if (canon) {
        level ??= canon
        msg = msg.slice(lm[0].length) // drop the duplicate word from the body
      }
    }

    // 3) [source] tag
    if (source == null) {
      const sm = SOURCE_RE.exec(msg)
      if (sm) {
        source = sm[1]
        msg = msg.slice(sm[0].length)
      }
    }
  }

  if (msg === line.message && time === line.time && level === line.level && source === line.source) return line
  // The prefixes came off the front: colour runs over the message move back by as much, and those over a prefix go.
  const cut = line.message.length - msg.length
  const runs = line.runs
    ?.filter((run) => run.end > cut)
    .map((run) => ({ ...run, start: Math.max(0, run.start - cut), end: run.end - cut }))
  return { ...line, message: msg, time, level, source, ...(runs ? { runs } : {}) }
}

/** The time column: epoch ms as a local time with milliseconds, anything else as given. */
export function formatLogTime(time?: number | string): string {
  if (time == null) return ""
  if (typeof time === "number" || /^\d+$/.test(time)) {
    const d = new Date(Number(time))
    if (Number.isNaN(d.getTime())) return String(time)
    return d.toLocaleTimeString(undefined, { hour12: false }) + "." +
      String(d.getMilliseconds()).padStart(3, "0")
  }
  return time
}

/** The whole line as one copyable string: "time LEVEL [source] message". */
export function logLineText(line: LogLine): string {
  return [formatLogTime(line.time), line.level?.toUpperCase(), line.source && `[${line.source}]`, line.message]
    .filter(Boolean)
    .join(" ")
}
