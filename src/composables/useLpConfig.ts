import type { MediaInput } from "./mediaInput"
import type { VideoTranscoder } from "./videoTranscode"
import {
  computed,
  inject,
  onScopeDispose,
  provide,
  shallowRef,
  toValue,
  type App,
  type Component,
  type ComputedRef,
  type InjectionKey,
  type MaybeRefOrGetter,
  watchEffect,
} from "vue"
import type { Look } from "../looks/look"
import type { SoundConfig } from "../sound/useSound"
import { mergeUiConfig, type UiParts } from "./useUi"
import type { PseudoOptions } from "./pseudoLocale"
import type { DraftsConfig } from "./draftStorage"
import type { NativeMenuPolicy } from "./menuRoot"
import type { TimeConfig } from "./useTimeConfig"
import type { ComponentDefaults } from "../component-defaults"
import { useMotionSetting, type MotionSetting } from "./motionLevel"

/*
 * App-wide kit configuration, said once at the root instead of on every call
 * site: the router link component that navigation pieces render, and the text
 * the kit would otherwise hard-code in English.
 *
 * Labels are grouped by scope (one scope per component, e.g. "lightbox",
 * "toast") so each component owns its own keys and defaults. The precedence is
 * always: the component's own `labels` prop, then the nearest config, then the
 * component's English defaults.
 */
export type LabelScope = Record<string, string>

export interface LpConfig {
  /** Component rendered for internal links (RouterLink, NuxtLink). Plain `<a>` when unset. */
  linkComponent?: Component | string
  /** Text overrides by scope: `{ lightbox: { previous: "Back" } }`. */
  labels?: Partial<Record<string, Partial<LabelScope>>>
  /**
   * Where components remember things between visits (a table's sort, a
   * sidebar folded away, a drawer's width). Browser storage when unset; a
   * desktop shell can hand in its own store. See `usePersisted`.
   */
  storage?: KitStorage
  /**
   * Where unfinished forms are kept (`useFormDraft`, LpInput's `draftKey`).
   * Unset, drafts stay in `storage` on this device. A `storage` here (an
   * app's API) keeps them across devices too: every change still lands
   * locally at once, and goes to it a moment later. See `DraftStorage`.
   */
  drafts?: DraftsConfig
  /**
   * Show every kit label pseudo-localised ("Next" → "[Ñééẋţ]"): accented,
   * about a third longer, and bracketed. A development switch for checking a
   * screen before any translation exists: plain English left on it is text
   * that never went through the labels, and anything clipped or overflowing
   * will be in a real language too. `true` uses the defaults; an object tunes
   * them (see `pseudoLocalize`). Its code loads when it is first switched on,
   * so the labels turn a moment after the page appears.
   */
  pseudoLocale?: boolean | PseudoOptions
  /** How things are drawn: icon set, motion, default variants. See `Look` (looks/look.ts). */
  look?: Look
  /**
   * How the kit's players open, encode and picture media, for the whole app:
   * an address the browser cannot play by itself (`open`), another encoder for
   * LpVideoCompress (`transcoder`). See `MediaConfig`.
   */
  media?: MediaConfig
  /** Interface sounds: off unless turned on, by the person or here. See `useSound`. */
  sound?: SoundConfig
  /**
   * Classes for components' parts, app-wide: `{ modal: { header: "border-b" } }`.
   * They go over the kit's and the look's and under an instance's own `ui`
   * prop. See `useUi`.
   */
  ui?: UiParts
  /**
   * How far the browser's own right-click menu gets through, for LpAppShell
   * (and an LpPageMenu without a `policy`): "allow" (default), "fallback" or
   * "off". "off" is the one for an app embedded in another, a Discord
   * activity or a desktop shell: every right-click gets a kit menu and the
   * browser's never shows. See `NativeMenuPolicy` and `isEmbedded`.
   */
  nativeMenu?: NativeMenuPolicy
  /**
   * How time is written across the kit: `{ locale, timeZone, hourCycle,
   * weekStart }`. Read by the calendars and date pickers (today, first day of
   * the week), LpRelativeTime's absolute time and the time fields' hour cycle.
   * See `TimeConfig`.
   */
  time?: TimeConfig
  /**
   * The app itself: its `name`, and an `icon` (any LpIcon name) beside it.
   * LpSidebar shows them in its header when the app gives no logo, so a small
   * app's rail is not headed by an empty band.
   */
  app?: AppIdentity
  /**
   * Props a component takes when they are not written on it: `{ button: {
   * size: "sm" }, badge: { menu: false } }`. Keys as in `ui`. A prop on the
   * component wins, then the nearest LpConfigProvider, then the app. The
   * buttons and fields the kit draws inside its own components keep theirs.
   */
  defaults?: ComponentDefaults
  /**
   * How much moves, for the whole document: "system" (default), "full",
   * "calm", "off", or `{ level, speed }`, where `speed: 2` is twice as fast.
   * "full" plays motion on a device that asks for less: only for an app that
   * asked the person, or whose shell is known to report wrongly.
   */
  motion?: MotionSetting
  /**
   * What long text does where the kit cuts it with an ellipsis: "cut"
   * (default), "wrap", or "wrap-narrow" under 40rem. For the whole document; a
   * `data-lp-text` attribute ("cut" or "wrap") answers for what is inside it.
   */
  text?: "cut" | "wrap" | "wrap-narrow"
}

/** What an app changes about media everywhere at once. */
export interface MediaConfig {
  /**
   * Looks at every address the video components are given and answers another
   * way to open it, or nothing for the browser's own: HLS by its extension, a
   * signed link. Runs on the server too, so it only answers; the work belongs
   * in the function it answers with. An audio player has `resolve` for this.
   */
  open?: (src: string) => MediaInput | undefined
  /** What LpVideoCompress reads and encodes with, whole or in part. */
  transcoder?: Partial<VideoTranscoder>
}

/** The app's name and icon, as `lpConfig({ app })` gives them. */
export interface AppIdentity {
  name?: string
  icon?: string
}

/**
 * Synchronous key/value store, the shape of `localStorage`. Synchronous on
 * purpose: a remembered width has to be there on the first frame, or the
 * panel opens at its default and jumps. An app with an async store keeps a
 * copy in memory and writes it through in the background.
 */
export interface KitStorage {
  get(key: string): string | null
  set(key: string, value: string): void
  remove(key: string): void
}

export const LP_CONFIG: InjectionKey<MaybeRefOrGetter<LpConfig>> = Symbol.for("lp-config")

/** Provide kit configuration to every component below the caller. */
export function provideLpConfig(config: MaybeRefOrGetter<LpConfig>): void {
  provide(LP_CONFIG, layered(inject(LP_CONFIG, {}), config))
}

/** Install the configuration app-wide: `app.use(lpConfig({ ... }))`. */
export function lpConfig(config: MaybeRefOrGetter<LpConfig>) {
  return {
    install: (app: App) => {
      const outer = app.runWithContext(() => inject(LP_CONFIG, {}))
      const merged = layered(outer, config)
      app.provide(LP_CONFIG, merged)
      if (typeof document !== "undefined") {
        useMotionSetting(() => merged().motion)
        watchEffect(() => {
          setText(merged().text)
          const motion = merged().look?.motion
          if (motion && motion !== "smooth") document.documentElement.dataset.lpMotion = motion
          else delete document.documentElement.dataset.lpMotion
          const shape = merged().look?.shape
          if (shape && shape !== "control") document.documentElement.dataset.lpShape = shape
          else delete document.documentElement.dataset.lpShape
        })
      }
    },
  }
}

function setText(text: LpConfig["text"]) {
  if (text) document.documentElement.dataset.lpText = text
  else delete document.documentElement.dataset.lpText
}

/** What a config given in a template (LpApp) says about the whole document, as `lpConfig` does at install. */
export function useDocumentConfig(config: () => LpConfig | undefined): void {
  if (typeof document === "undefined") return
  useMotionSetting(() => config()?.motion)
  const outer = document.documentElement.dataset.lpText as LpConfig["text"]
  watchEffect(() => setText(config()?.text ?? outer))
  onScopeDispose(() => setText(outer))
}

/** Prop defaults, the inner winning per prop. */
function mergeDefaults(outer: ComponentDefaults | undefined, inner: ComponentDefaults | undefined): ComponentDefaults | undefined {
  if (!outer || !inner) return inner ?? outer
  const out: Record<string, object | undefined> = { ...outer }
  for (const [name, props] of Object.entries(inner)) out[name] = { ...out[name], ...props }
  return out as ComponentDefaults
}

/*
 * A nested config refines the one above it rather than replacing it: an app's
 * own labels must not drop the link component a framework plugin provided.
 */
function layered(outer: MaybeRefOrGetter<LpConfig>, inner: MaybeRefOrGetter<LpConfig>): () => LpConfig {
  return () => mergeConfig(toValue(outer), toValue(inner))
}

export function mergeConfig(outer: LpConfig, inner: LpConfig): LpConfig {
  const labels: Partial<Record<string, Partial<LabelScope>>> = { ...outer.labels }
  for (const [scope, values] of Object.entries(inner.labels ?? {})) {
    labels[scope] = { ...labels[scope], ...values }
  }
  return {
    ...outer,
    ...inner,
    linkComponent: inner.linkComponent ?? outer.linkComponent,
    storage: inner.storage ?? outer.storage,
    drafts: outer.drafts || inner.drafts ? { ...outer.drafts, ...inner.drafts } : undefined,
    pseudoLocale: inner.pseudoLocale ?? outer.pseudoLocale,
    look: inner.look ?? outer.look,
    sound: outer.sound || inner.sound ? { ...outer.sound, ...inner.sound } : undefined,
    media: outer.media || inner.media ? { ...outer.media, ...inner.media } : undefined,
    time: outer.time || inner.time ? { ...outer.time, ...inner.time } : undefined,
    app: outer.app || inner.app ? { ...outer.app, ...inner.app } : undefined,
    ui: mergeUiConfig(outer.ui, inner.ui),
    defaults: mergeDefaults(outer.defaults, inner.defaults),
    motion: inner.motion ?? outer.motion,
    text: inner.text ?? outer.text,
    labels,
  }
}

export function useLpConfig(): ComputedRef<LpConfig> {
  const config = inject(LP_CONFIG, {})
  return computed(() => toValue(config))
}

/*
 * Every component reads its labels here, and almost no app ever turns the
 * pseudo-locale on: its code loads on the first use instead of with each of them.
 */
const pseudoLocalize = shallowRef<typeof import("./pseudoLocale").pseudoLocalize>()
let pseudoAsked = false
function askPseudo() {
  if (pseudoAsked) return
  pseudoAsked = true
  import("./pseudoLocale").then(
    (module) => (pseudoLocalize.value = module.pseudoLocalize),
    () => (pseudoAsked = false),
  )
}

/**
 * The labels a component renders: its own `labels` prop over the configured
 * scope over its defaults.
 */
export function useLabels<T extends LabelScope>(
  scope: string,
  defaults: T,
  own?: () => Partial<T> | undefined,
): ComputedRef<T> {
  const config = useLpConfig()
  return computed(() => {
    const labels = { ...defaults, ...config.value.labels?.[scope], ...own?.() } as T
    const pseudo = config.value.pseudoLocale
    if (!pseudo) return labels
    const localize = pseudoLocalize.value
    if (!localize) {
      askPseudo()
      return labels
    }
    const options = pseudo === true ? undefined : pseudo
    return Object.fromEntries(
      Object.entries(labels).map(([key, text]) => [key, typeof text === "string" ? localize(text, options) : text]),
    ) as T
  })
}

/** The link component to render for an internal destination. */
export function useLinkComponent(): ComputedRef<Component | string> {
  const config = useLpConfig()
  return computed(() => config.value.linkComponent ?? "a")
}
