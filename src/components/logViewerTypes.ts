/*
 * The public types of LpLogViewer, kept apart from the SFC so the viewer's
 * helpers can share them. LpLogViewer.vue re-exports every one.
 */

import type { LogColorRun } from "./ansi"

export interface LogViewerLabels {
  [key: string]: string
  empty: string
  frozen: string
  noMatch: string
  /** The way out of a level filter that hides every line. */
  showAllLevels: string
  loadingOlder: string
  copyMessage: string
  copyLine: string
  copyTimestamp: string
  copied: string
  /** `{source}` is replaced by the line's source. */
  filterSource: string
  /** `{level}` is replaced by the line's level. */
  filterLevel: string
  /** `{n}` is replaced by the count. */
  identical: string
  jump: string
  search: string
  clearSearch: string
  previousMatch: string
  nextMatch: string
  /** `{current}` and `{total}` are replaced. */
  matchCount: string
  noMatches: string
  levels: string
  /** Toggle for reading the search as a regular expression. */
  regex: string
  invalidPattern: string
  sources: string
  groupRepeats: string
  download: string
  copySelection: string
  /** The toggle on a folded stack trace; `{n}` is how many lines it holds. */
  traceLines: string
  /** The same toggle while the trace is open. */
  hideTrace: string
  /** A gap row; `{n}` is how many lines were skipped. */
  gapLines: string
  /** A gap row when only the size is known; `{size}` is it ("12 KB"). */
  gapBytes: string
  /** A gap row that knows neither. */
  gapUnknown: string
  /** The gap row's button. */
  gapLoad: string
  /** The toolbar toggle that hides the user's own commands. */
  hideInput: string
  /** The button with the tools the app keeps out of the bar. */
  moreTools: string
  /** The level column of a line the user typed. */
  inputMark: string
  /** The levels' names on the toolbar's chips. */
  trace: string
  debug: string
  info: string
  warn: string
  error: string
  fatal: string
  success: string
}

/** One of the toolbar's tools: `regex`, `group` (fold repeats), `input` (hide the user's commands), `copy`, `download`, `sources`. */
export type LogTool = "regex" | "group" | "input" | "copy" | "download" | "sources"

/** Where the tools stand: in the bar, or under one "More" button. What is in neither is not offered. */
export interface LogTools {
  bar?: readonly LogTool[]
  more?: readonly LogTool[]
}

export type LogLevel = "trace" | "debug" | "info" | "warn" | "error" | "fatal" | "success"

export interface LogLine {
  /** Body of the line. */
  message: string
  level?: LogLevel
  /** Epoch ms, ISO string, or pre-formatted label — shown in the time column. */
  time?: number | string
  /** Short origin tag (service / module), rendered as a dim chip. */
  source?: string
  /**
   * Colours over `message`, by offset: what `parseAnsi` takes out of a
   * console's ANSI-coloured line. Search hits and links still show over them.
   */
  runs?: LogColorRun[]
  /**
   * The line's place in the stream (a byte offset, a counter). A line whose
   * `seq` was already shown is dropped, so a range read again after a
   * reconnect can be handed over whole.
   */
  seq?: number
  /**
   * Who wrote it. `input`: a command the user typed, echoed back: drawn apart
   * from the output and hidden by `hideInput`.
   */
  origin?: "input" | "output"
  /**
   * Not text but a hole in the stream (a reader that fell behind a ring
   * buffer): a row says how much was skipped and offers to load it
   * (`gap-load`); the app reads the range and puts the lines in its place.
   * `loading` shows a spinner instead of the button. `unavailable` says why it
   * can no longer be read (gone from the ring, the server restarted): the row
   * shows that reason in place of the button and sends no `gap-load`.
   */
  gap?: { lines?: number; bytes?: number; loading?: boolean; unavailable?: string }
}
