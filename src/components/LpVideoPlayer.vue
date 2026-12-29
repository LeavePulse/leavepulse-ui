<script lang="ts">
export default { inheritAttrs: false }

/** The video player's parts, for its `ui` prop, `lpConfig({ ui: { videoPlayer } })` and `[data-part]` CSS. */
export type VideoPlayerPart = "root" | "frame" | "stage" | "video" | "bigPlay" | "spinner" | "osd" | "failure" | "actions" | "controls" | "seek" | "rail" | "buffered" | "hover" | "progress" | "thumb" | "tooltip" | "preview" | "time" | "toolbar" | "clock" | "button"
</script>

<script setup lang="ts">
/*
 * A video with the kit's own controls instead of each browser's: the same
 * look in Chromium, Firefox and the launcher's WebKitGTK, in both themes.
 *
 *   <LpVideoPlayer :src="url" :poster="thumb" title="Report #42" />
 *
 * - A seek bar with what is buffered, and under the pointer the time and a
 *   still of that moment (taken from a second element only once someone
 *   hovers, so a video nobody scrubs costs nothing extra).
 * - Volume and speed, remembered between videos on this device and shared
 *   with LpVideoTrim (`remember`).
 * - Fullscreen of the whole player, so the controls come along; menus open
 *   inside it there, since a page-level popup would sit behind it. An iPhone,
 *   which fullscreens only a bare video, gets the system player.
 * - Picture in picture where the browser has it; captions from <track>
 *   children (the default slot goes inside the <video>).
 * - Controls step aside while it plays and come back on any movement, key or
 *   focus; they stay while paused, while a menu is open or a pointer is on them.
 * - Keys, with the player focused: Space or K play, J/L skip, ←/→ nudge, ↑/↓
 *   volume, M mute, F fullscreen, C captions, 0–9 a tenth of the way, < and >
 *   speed. A double tap at either side of a touch screen skips. A skip is ten
 *   seconds and a nudge five on a long video, less on a short one.
 * - The wheel on the seek bar: a sideways swipe or Shift + wheel scrubs it
 *   (its width is the whole video); with the bar focused a mouse notch nudges
 *   as ←/→ do, rolling down forward. A plain wheel over an unfocused bar, or
 *   one at either end, scrolls the page; the volume slider has its own.
 * - A narrow player keeps its bar on one line by dropping, in turn, the skip
 *   buttons, picture in picture and speed: all three stay in the right-click
 *   menu and on the keys.
 * - It plays by range requests from its address, so a long file costs what is
 *   watched, and a same-origin address keeps the session cookie.
 * - Nothing in it is tied to one way of playing. `src` is an address, a file, a
 *   live MediaStream or the app's own way to open one (HLS, DASH, a protected
 *   stream: `MediaOpener`); the `media` slot puts another element or decoder in
 *   the place of the <video>; `stills` gives the pictures of the seek bar.
 *   Something without an end is played live: a mark instead of the seek bar.
 * - `#actions` puts the app's buttons over the picture's top right corner,
 *   `#controls` into the bar before the speed; both get `buttonClass` so they
 *   look like the player's own:
 *
 *     <template #actions="{ buttonClass }">
 *       <LpButton variant="ghost" size="sm" square :class="buttonClass" aria-label="Remove" @click="clear">
 *         <LpIcon name="lucide:trash-2" :size="16" />
 *       </LpButton>
 *     </template>
 */
import { computed, nextTick, onBeforeUnmount, onMounted, markRaw, ref, shallowRef, watch } from "vue"
import { isHTMLElement, nodeWindow } from "../composables/realm"
import { clearMedia, useMediaInput, type MediaInput, type VideoSurface } from "../composables/mediaInput"
import { useClipboard } from "../composables/useClipboard"
import { MEDIA_KEYS, pressedKey } from "../composables/mediaKeys"
import { useLabels } from "../composables/useLpConfig"
import { useMergedAttrs } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"
import { useToast } from "../composables/useToast"
import { useVideoMedia, type VideoErrorCause } from "../composables/useVideoMedia"
import { provideView, useView } from "../composables/useView"
import LpButton from "./LpButton.vue"
import LpContextMenu, { type ContextMenuItemDef } from "./LpContextMenu.vue"
import LpDropdownMenu from "./LpDropdownMenu.vue"
import LpIcon from "./LpIcon.vue"
import LpLoader from "./LpLoader.vue"
import SliderStrip from "./SliderStrip.vue"
import SteadyText from "./SteadyText.vue"
import VideoFlash from "./VideoFlash.vue"
import PlayGlyph from "./PlayGlyph.vue"
import SkipGlyph from "./SkipGlyph.vue"
import VideoVolume from "./VideoVolume.vue"
import { nextSpeed, speedItems } from "./speed"
import { formatClipTime } from "./videoBackdrop"
import { FrameSampler, GivenStills, type StillSource } from "./videoFrames"
import { KNOB_MOTION } from "./slider"
import { FADE, FADE_SCALE, ICON_SWAP, OVERLAY_BUTTON } from "./videoMotion"

/** Wording of the video player. `{n}` is seconds, `{time}` the playhead's time. */
export type VideoPlayerLabels = {
  player: string
  play: string
  pause: string
  replay: string
  mute: string
  unmute: string
  volume: string
  speed: string
  normalSpeed: string
  fullscreen: string
  exitFullscreen: string
  pip: string
  exitPip: string
  captions: string
  live: string
  seek: string
  failed: string
  unsupported: string
  back: string
  forward: string
  rewind: string
  fastForward: string
  menuAt: string
  copyTime: string
  copyFrame: string
  copiedTime: string
  copiedFrame: string
  copyFailed: string
}

const props = withDefaults(
  defineProps<{
    /** An address, a file, a MediaStream, or the app's way to open something else. Left out with the `media` slot. */
    src?: MediaInput
    /** It has no end: no seek bar, a "Live" mark. Known by itself for a MediaStream and for what the app opens; an address says it here. */
    live?: boolean
    poster?: string
    /** Names the player for assistive tech: what the video is. */
    title?: string
    /** Starts on its own; a browser that refuses sound-on autoplay leaves the play button. */
    autoplay?: boolean
    loop?: boolean
    /** Starts muted (and so lets autoplay through). */
    muted?: boolean
    /** Seconds to start from. */
    startAt?: number
    /** Speeds offered in the menu. */
    rates?: number[]
    /** Keep volume and speed between videos on this device; false forgets them. */
    remember?: boolean
    /** A still of the moment under the pointer on the seek bar. */
    preview?: boolean
    /** Seconds the skip buttons and J and L move by; by the length of the clip when left out (2, 5 or 10). */
    skipSeconds?: number
    /** How long the controls stay after the last movement while it plays, in ms (default 2500). */
    hideAfter?: number
    /** What the <video> loads before play is pressed (default "metadata"). */
    preload?: "none" | "metadata" | "auto"
    /** For a file of another site that allows it: its captions show and its frames can be copied. */
    crossorigin?: "anonymous" | "use-credentials"
    /** Where the stills come from: a server's sheet, a decoder. Without it, a second <video> of the same source. */
    stills?: StillSource
    /** Start and stop gently, over a moment (default true; false with the `media` slot, whose surface may not like its speed changed). */
    ease?: boolean
    /**
     * Fit inside the box the player is given (a lightbox's stage) at the
     * video's own proportions, as a picture with object-fit: contain does,
     * instead of taking the full width at its own height. The parent sets the
     * size; a portrait phone video stands tall and narrow in a wide box.
     */
    fit?: boolean
    /** The volume: opens in the row, stands open in it, pops up over the button, or is mute alone. */
    volumeVariant?: "slide" | "row" | "popover" | "button"
    /** More items for the right-click menu. */
    menuItems?: () => ContextMenuItemDef[]
    labels?: Partial<VideoPlayerLabels>
    /**
     * Class overrides per part: root, frame (the box sized to the video), stage
     * (what holds the picture), video, bigPlay (the play button in the middle),
     * spinner (the buffering loader's box), osd (the volume or speed note at the
     * top), failure (the can't-play notice), actions (the `actions` slot's shade),
     * controls (the bottom shade with the bar), seek (the seek strip), rail (its
     * line), buffered, hover (the part up to the pointer), progress (the played
     * part), thumb (the knob), tooltip (the preview over the pointer), preview (its
     * frame), time (its time), toolbar (the button row), button (each control
     * button, also handed to the slots as `buttonClass`), clock.
     */
    ui?: UiOverrides<VideoPlayerPart>
  }>(),
  {
    src: undefined,
    stills: undefined,
    skipSeconds: undefined,
    hideAfter: 2500,
    preload: "metadata",
    crossorigin: undefined,
    ease: undefined,
    poster: undefined,
    title: undefined,
    startAt: 0,
    rates: () => [0.5, 0.75, 1, 1.25, 1.5, 2],
    remember: true,
    preview: true,
    volumeVariant: "slide",
    menuItems: undefined,
    labels: () => ({}),
  },
)

defineSlots<{
  /** <track> and <source> elements of the <video>. */
  default?(): unknown
  /** Buttons over the picture's top right corner. */
  actions?(props: { buttonClass: string }): unknown
  /** Buttons in the bar, before the speed. */
  controls?(props: { buttonClass: string }): unknown
  /**
   * What shows the picture instead of a <video>: `<hls-video>`, `<youtube-video>`,
   * a canvas under a decoder of the app's. Give `use` the element, as its
   * `ref`, or the object that answers for it (a `VideoSurface`); the controls,
   * the keys and the menus drive that.
   */
  media?(props: { use: (surface: unknown) => void }): unknown
}>()

const emit = defineEmits<{
  (e: "play"): void
  (e: "pause"): void
  (e: "ended"): void
  (e: "error", error: { cause: VideoErrorCause; message: string }): void
}>()

const text = useLabels<VideoPlayerLabels>(
  "videoPlayer",
  {
    player: "Video player — Space plays, arrows seek, F fullscreen",
    play: "Play",
    pause: "Pause",
    replay: "Play again",
    mute: "Mute",
    unmute: "Unmute",
    volume: "Volume",
    speed: "Speed",
    normalSpeed: "Normal",
    fullscreen: "Full screen",
    exitFullscreen: "Exit full screen",
    pip: "Picture in picture",
    exitPip: "Exit picture in picture",
    captions: "Captions",
    live: "Live",
    seek: "Seek",
    failed: "This video couldn't be loaded.",
    unsupported: "This browser can't play this video's format.",
    /** `{n}` is replaced by seconds. */
    back: "−{n} s",
    forward: "+{n} s",
    /** `{n}` is replaced by seconds. */
    rewind: "Back {n} seconds",
    fastForward: "Forward {n} seconds",
    /** `{time}` is replaced by the playhead's time. */
    menuAt: "At {time}",
    copyTime: "Copy time",
    copyFrame: "Copy frame",
    copiedTime: "Time copied",
    copiedFrame: "Frame copied",
    copyFailed: "Couldn't copy",
  },
  () => props.labels,
)

const rootEl = ref<HTMLElement | null>(null)
const videoEl = ref<HTMLVideoElement | null>(null)

/* What shows the picture: the <video> below, or the app's own surface from the `media` slot. */
const own = shallowRef<VideoSurface | null>(null)
const surface = computed(() => own.value ?? videoEl.value)
function use(given: unknown) {
  // A component's ref is the component; its element is what plays.
  const found = given && typeof given === "object" && "$el" in given ? given.$el : given
  own.value = found ? markRaw(found as VideoSurface) : null
}

const { address, input } = useMediaInput(videoEl, () => props.src, (cause) => media.fail(cause))
const media = useVideoMedia(surface, {
  src: () => input.value,
  live: () => props.live,
  foreign: () => !!own.value,
  ease: () => props.ease ?? !own.value,
  remember: () => props.remember,
  onError: (cause) => emit("error", { cause, message: cause === "unsupported" ? text.value.unsupported : text.value.failed }),
})
const { duration, time, playing, wantsPlay, waiting, ended, muted, rate, buffered, failure, size, live: endless } = media
watch(own, (now, _, done) => now && done(media.listen(now)))
const ready = computed(() => (duration.value > 0 || endless.value) && !failure.value)
const started = ref(false)
const widest = computed(() => formatClipTime(duration.value).replace(/\d/g, "0"))

const NEVER = Symbol()
let prepared: unknown = NEVER
watch(ready, (ok) => {
  if (!ok || prepared === input.value) return
  prepared = input.value
  if (props.startAt > 0 && !endless.value) media.seek(props.startAt)
  if (props.autoplay) media.play()
})
watch(input, () => {
  started.value = false
  dropStills()
})
watch(playing, (on) => {
  if (on) {
    started.value = true
    emit("play")
  } else emit("pause")
})
watch(ended, (on) => {
  if (on) emit("ended")
})

/* ---------- controls coming and going ---------- */

const awake = ref(true)
const menuOpen = ref(false)
const overControls = ref(false)
const scrubbing = ref(false)
let sleepTimer: ReturnType<typeof setTimeout> | undefined
const showControls = computed(
  () => !playing.value || awake.value || menuOpen.value || overControls.value || scrubbing.value || !!failure.value,
)
function wake() {
  awake.value = true
  clearTimeout(sleepTimer)
  sleepTimer = setTimeout(() => (awake.value = false), props.hideAfter)
}
watch(playing, (on) => on && wake())

/* A word over the picture for a key that has nothing else to show (a skip, the volume, the speed). */
const osd = ref("")
let osdTimer: ReturnType<typeof setTimeout> | undefined
function say(message: string) {
  osd.value = message
  clearTimeout(osdTimer)
  osdTimer = setTimeout(() => (osd.value = ""), 700)
}

/* ---------- actions ---------- */

/* A press that plays or pauses is answered in the middle of the picture too (VideoFlash). */
const flash = ref<{ shows: "play" | "pause"; n: number } | null>(null)
function togglePlayback() {
  if (!ready.value) return
  media.toggle()
  flash.value = { shows: wantsPlay.value ? "play" : "pause", n: (flash.value?.n ?? 0) + 1 }
}

/**
 * How far a skip goes (the buttons, J and L, a double tap at a side) and an
 * arrow, by the video's length: ten seconds through a six-second clip only
 * ever lands on its start or its end, and five per arrow skips most of it.
 */
const SKIP = computed(() => props.skipSeconds ?? (duration.value >= 30 ? 10 : duration.value >= 10 ? 5 : 2))
const NUDGE = computed(() => (duration.value >= 30 ? 5 : duration.value >= 10 ? 2 : 1))
function skip(seconds: number) {
  if (!ready.value || endless.value) return
  media.seek(time.value + seconds)
  say((seconds < 0 ? text.value.back : text.value.forward).replace("{n}", String(Math.abs(seconds))))
}
function setVolumeBy(delta: number) {
  media.setVolume(media.volume.value + delta)
  say(`${Math.round(media.volume.value * 100)}%`)
}
function setRate(r: number) {
  media.setRate(r)
  say(`${r}×`)
}
function stepRate(direction: 1 | -1) {
  const next = nextSpeed(props.rates, rate.value, direction)
  if (next !== undefined) setRate(next)
}

const { copy } = useClipboard()
const { error: toastError } = useToast()
function copyTime() {
  void copy(formatClipTime(time.value, "fixed"), { toast: text.value.copiedTime, errorToast: text.value.copyFailed })
}
async function copyFrame() {
  const blob = await media.captureFrame()
  if (blob) void copy(blob, { toast: text.value.copiedFrame, errorToast: text.value.copyFailed })
  else toastError(text.value.copyFailed)
}

/* ---------- fullscreen, picture in picture, captions ---------- */

type FullscreenHost = HTMLElement & { webkitRequestFullscreen?: () => void }
type FullscreenDoc = Document & { webkitFullscreenElement?: Element | null; webkitExitFullscreen?: () => void }
type AppleVideo = HTMLVideoElement & {
  webkitEnterFullscreen?: () => void
  webkitSupportsPresentationMode?: (mode: string) => boolean
  webkitSetPresentationMode?: (mode: string) => void
  webkitPresentationMode?: string
}

const fullscreen = ref(false)
const canFullscreen = ref(false)
const pip = ref(false)
const canPip = ref(false)
const hasCaptions = ref(false)
const captionsOn = ref(false)

/*
 * While the player fills the screen the browser shows nothing outside it, so
 * the kit's menus and tips, which open at the page's body, would be hidden.
 * They open inside the player then.
 */
const outer = useView()
provideView(
  computed(() => {
    const root = rootEl.value
    if (!fullscreen.value || !root) return outer.value
    return { window: nodeWindow(root), document: root.ownerDocument, portal: root }
  }),
)

function syncFullscreen() {
  const doc = rootEl.value?.ownerDocument as FullscreenDoc | undefined
  fullscreen.value = !!doc && (doc.fullscreenElement ?? doc.webkitFullscreenElement) === rootEl.value
}
function toggleFullscreen() {
  const root = rootEl.value as FullscreenHost | null
  const video = surface.value as AppleVideo | null
  if (!root) return
  const doc = root.ownerDocument as FullscreenDoc
  if (fullscreen.value) {
    if (doc.exitFullscreen) void doc.exitFullscreen().catch(() => {})
    else doc.webkitExitFullscreen?.()
  } else if (root.requestFullscreen) void root.requestFullscreen().catch(() => {})
  else if (root.webkitRequestFullscreen) root.webkitRequestFullscreen()
  else video?.webkitEnterFullscreen?.()
}

function syncPip() {
  const video = surface.value as AppleVideo | null
  if (!video) return
  pip.value = rootEl.value?.ownerDocument.pictureInPictureElement === video || video.webkitPresentationMode === "picture-in-picture"
}
function togglePip() {
  const video = surface.value as AppleVideo | null
  if (!video) return
  if (!video.requestPictureInPicture && video.webkitSetPresentationMode) {
    video.webkitSetPresentationMode(pip.value ? "inline" : "picture-in-picture")
  } else if (pip.value) void rootEl.value?.ownerDocument.exitPictureInPicture().catch(() => {})
  else void video.requestPictureInPicture?.().catch(() => {})
}

function captionTrack(): TextTrack | null {
  const tracks = surface.value?.textTracks
  if (!tracks) return null
  for (let i = 0; i < tracks.length; i++) {
    const track = tracks[i]!
    if (track.kind === "subtitles" || track.kind === "captions") return track
  }
  return null
}
function syncCaptions() {
  const track = captionTrack()
  hasCaptions.value = !!track
  captionsOn.value = track?.mode === "showing"
}
function toggleCaptions() {
  const track = captionTrack()
  if (!track) return
  track.mode = track.mode === "showing" ? "disabled" : "showing"
  syncCaptions()
}

/* ---------- seek bar ---------- */

const loadedParts = computed(() => buffered.value.map((b) => [b[0] * duration.value, b[1] * duration.value] as const))
let resumes = false
/** A hand on the bar holds the video still; it goes on from where it was let go. */
function onHold(held: boolean) {
  scrubbing.value = held
  if (held) {
    resumes = media.wantsPlay.value
    media.pause({ instant: true })
  } else if (resumes) media.play()
}
/** Off the hand it is a notch of the wheel, which nudges as an arrow does. */
function onBar(to: number) {
  if (scrubbing.value) media.seek(to)
  else skip(Math.sign(to - time.value) * NUDGE.value)
}
function onBarHover(at: number | null, pointerType: string) {
  if (props.preview && at !== null && pointerType === "mouse") wantPreview(at)
}

/* The still under the pointer: a second, hidden element, mounted the first time someone hovers. */
const PREVIEW = { width: 160, height: 90 }
const samplerEl = ref<HTMLVideoElement | null>(null)
const { address: stillsAddress } = useMediaInput(samplerEl, () => props.src)
const previewWanted = ref(false)
const previewFrame = shallowRef<HTMLCanvasElement | null>(null)
let sampler: FrameSampler | GivenStills | null = null
/* The app's stills need no element; a surface of its own without them has none to show. */
const samples = computed(() => !props.stills && !own.value && !endless.value)
function dropStills() {
  sampler?.dispose()
  sampler = null
  previewWanted.value = false
  previewFrame.value = null
}
watch(() => props.stills, dropStills)
let previewKey = ""
function wantPreview(t: number) {
  if (!props.stills && !samples.value) return
  if (!previewWanted.value) {
    previewWanted.value = true
    void nextTick(() => {
      const got = (key: string, canvas: HTMLCanvasElement) => {
        if (key === previewKey) previewFrame.value = canvas
      }
      if (props.stills && rootEl.value) sampler = new GivenStills(props.stills, () => PREVIEW, got, rootEl.value.ownerDocument)
      else if (samplerEl.value) sampler = new FrameSampler(samplerEl.value, () => PREVIEW, got)
      if (sampler) wantPreview(t)
    })
    return
  }
  // A still a second (or a two-hundredth of a long video) apart is the same still: the cache answers it.
  const grain = Math.max(1, duration.value / 200)
  const at = Math.round(t / grain) * grain
  previewKey = String(at)
  const hit = sampler?.cached(previewKey)
  if (hit) previewFrame.value = hit
  else sampler?.want([{ key: previewKey, time: at }])
}
function mountPreview(el: Element | null) {
  if (isHTMLElement(el) && previewFrame.value && previewFrame.value.parentElement !== el) el.replaceChildren(previewFrame.value)
}
const previewSize = computed(() => {
  const { width, height } = size.value
  return width && height ? { width: PREVIEW.width, height: Math.round((PREVIEW.width * height) / width) } : PREVIEW
})

/* ---------- keys and taps ---------- */

const KEYS = { ...MEDIA_KEYS, captions: "C", slower: "<", faster: ">", start: "Home", end: "End" } as const
const ACTS: Record<keyof typeof KEYS, (tenth: number) => unknown> = {
  toggle: togglePlayback,
  back: () => skip(-NUDGE.value),
  forward: () => skip(NUDGE.value),
  rewind: () => skip(-SKIP.value),
  skip: () => skip(SKIP.value),
  volumeUp: () => setVolumeBy(0.1),
  volumeDown: () => setVolumeBy(-0.1),
  mute: () => media.setMuted(!muted.value),
  full: toggleFullscreen,
  jump: (tenth) => endless.value || media.seek((tenth / 10) * duration.value),
  captions: toggleCaptions,
  slower: () => stepRate(-1),
  faster: () => stepRate(1),
  start: () => endless.value || media.seek(0),
  end: () => endless.value || media.seek(duration.value),
}
function onKeydown(event: KeyboardEvent) {
  const target = event.target as HTMLElement
  if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return
  if (target.closest("input, textarea, select, [contenteditable='true']")) return
  // The volume slider's own keys stay its own.
  if (target.getAttribute("role") === "slider" && target.dataset.part !== "seek") return
  const pressed = pressedKey(event, KEYS)
  const space = event.key === " "
  // A button's own Space stays the button's.
  if (!pressed || (space && target.tagName === "BUTTON") || (!ready.value && !space)) return
  event.preventDefault()
  ACTS[pressed.name](pressed.tenth)
  wake()
}

/*
 * A mouse click plays and pauses, a double click fills the screen. On a touch
 * screen a tap shows or hides the controls, and a double tap at either side
 * skips ten seconds, as phone players do.
 */
let lastTap = { at: 0, side: 0 }
let tapTimer: ReturnType<typeof setTimeout> | undefined
function onPictureUp(event: PointerEvent) {
  if (event.pointerType !== "touch" || !ready.value) return
  const box = (event.currentTarget as HTMLElement).getBoundingClientRect()
  const x = (event.clientX - box.left) / box.width
  const side = x < 1 / 3 ? -1 : x > 2 / 3 ? 1 : 0
  const now = event.timeStamp
  if (now - lastTap.at < 300 && side !== 0 && side === lastTap.side) {
    clearTimeout(tapTimer)
    skip(side * SKIP.value)
    lastTap = { at: 0, side: 0 }
    return
  }
  lastTap = { at: now, side }
  clearTimeout(tapTimer)
  tapTimer = setTimeout(() => {
    if (showControls.value && playing.value) awake.value = false
    else wake()
  }, 300)
}
function onPictureClick(event: MouseEvent) {
  if ((event as PointerEvent).pointerType === "touch") return
  togglePlayback()
}

/* ---------- menus ---------- */

const rateItems = computed<ContextMenuItemDef[]>(() =>
  speedItems(props.rates, rate.value, text.value.normalSpeed, setRate).map(({ selected, ...item }) => ({ ...item, icon: selected ? "lucide:check" : undefined })),
)
const menu = computed<ContextMenuItemDef[]>(() => {
  if (!ready.value) return []
  const items: ContextMenuItemDef[] = [
    { label: wantsPlay.value ? text.value.pause : text.value.play, icon: wantsPlay.value ? "lucide:pause" : "lucide:play", shortcut: "Space", onSelect: () => media.toggle() },
    { label: muted.value ? text.value.unmute : text.value.mute, icon: muted.value ? "lucide:volume-2" : "lucide:volume-x", shortcut: "M", onSelect: () => media.setMuted(!muted.value) },
  ]
  // What is live has no other place to go to and no other speed.
  if (!endless.value) {
    items.push(
      { label: text.value.rewind.replace("{n}", String(SKIP.value)), icon: "lucide:rewind", shortcut: "J", separatorBefore: true, onSelect: () => skip(-SKIP.value) },
      { label: text.value.fastForward.replace("{n}", String(SKIP.value)), icon: "lucide:fast-forward", shortcut: "L", onSelect: () => skip(SKIP.value) },
      { label: text.value.speed, icon: "lucide:gauge", separatorBefore: true, children: rateItems.value },
    )
  }
  if (hasCaptions.value) items.push({ label: text.value.captions, icon: "lucide:captions", shortcut: "C", checked: captionsOn.value, onSelect: toggleCaptions })
  if (canPip.value) items.push({ label: pip.value ? text.value.exitPip : text.value.pip, icon: "lucide:picture-in-picture-2", onSelect: togglePip })
  if (canFullscreen.value) items.push({ label: fullscreen.value ? text.value.exitFullscreen : text.value.fullscreen, icon: fullscreen.value ? "lucide:minimize" : "lucide:maximize", shortcut: "F", onSelect: toggleFullscreen })
  items.push(
    ...(endless.value ? [] : [{ label: text.value.copyTime, icon: "lucide:clock", separatorBefore: true, onSelect: copyTime }]),
    { label: text.value.copyFrame, icon: "lucide:image", separatorBefore: endless.value, onSelect: () => void copyFrame() },
  )
  const extra = props.menuItems?.() ?? []
  return [...items, ...extra.map((item, i) => (i === 0 ? { ...item, separatorBefore: true } : item))]
})
const menuTitle = computed(() => text.value.menuAt.replace("{time}", formatClipTime(time.value, "fixed")))

/* ---------- mount ---------- */

onMounted(() => {
  const root = rootEl.value as FullscreenHost | null
  if (!root) return
  const doc = root.ownerDocument
  doc.addEventListener("fullscreenchange", syncFullscreen)
  doc.addEventListener("webkitfullscreenchange", syncFullscreen)
  watch(
    surface,
    (now, _, done) => {
      const video = now as AppleVideo | null
      canFullscreen.value = !!(root.requestFullscreen || root.webkitRequestFullscreen || video?.webkitEnterFullscreen)
      canPip.value = (!!doc.pictureInPictureEnabled && !!video?.requestPictureInPicture && !video.disablePictureInPicture) || !!video?.webkitSupportsPresentationMode?.("picture-in-picture")
      syncCaptions()
      if (!video) return
      const heard: [EventTarget | undefined, string, () => void][] = [
        [video.textTracks, "addtrack", syncCaptions],
        [video.textTracks, "change", syncCaptions],
        ...["enterpictureinpicture", "leavepictureinpicture", "webkitpresentationmodechanged"].map((name): [EventTarget, string, () => void] => [video, name, syncPip]),
      ]
      for (const [on, name, run] of heard) on?.addEventListener?.(name, run)
      done(() => heard.forEach(([on, name, run]) => on?.removeEventListener?.(name, run)))
    },
    { immediate: true, flush: "post" },
  )
})
onBeforeUnmount(() => {
  clearTimeout(sleepTimer)
  clearTimeout(osdTimer)
  clearTimeout(tapTimer)
  sampler?.dispose()
  const doc = rootEl.value?.ownerDocument
  doc?.removeEventListener("fullscreenchange", syncFullscreen)
  doc?.removeEventListener("webkitfullscreenchange", syncFullscreen)
  if (samplerEl.value) clearMedia(samplerEl.value)
})

defineExpose({
  play: media.play,
  pause: media.pause,
  toggle: togglePlayback,
  seek: media.seek,
  currentTime: () => time.value,
  /** The frame on screen as a PNG, or null where it cannot be read back. */
  captureFrame: media.captureFrame,
})

/* The frame: the root itself, or under `fit` a box inside it sized to the video's proportions. */
const FRAME = "overflow-hidden rounded-card bg-black"
const ui = useUi<VideoPlayerPart>(
  "videoPlayer",
  () => ({
    root: props.fit
      ? "group/player relative flex size-full items-center justify-center text-white outline-none select-none [container-type:size] focus-visible:ring-2 focus-visible:ring-ring"
      : `group/player relative block w-full ${FRAME} text-white outline-none select-none focus-visible:ring-2 focus-visible:ring-ring`,
    frame: "@container",
    stage: "relative w-full",
    video: "absolute inset-0 size-full object-contain",
    bigPlay: "absolute top-1/2 left-1/2 flex size-16 -translate-1/2 items-center justify-center rounded-full bg-white/90 text-neutral-950 shadow-[0_8px_32px_rgb(0_0_0/0.35)] backdrop-blur-sm outline-none transition-[scale,background-color] duration-(--duration-fast) ease-(--ease-emphasized) hover:scale-105 hover:bg-white focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-black/40 active:scale-95 motion-reduce:transition-none motion-reduce:hover:scale-100 motion-reduce:active:scale-100",
    spinner: "pointer-events-none absolute inset-0 flex items-center justify-center",
    osd: "pointer-events-none absolute top-4 left-1/2 -translate-x-1/2 rounded-pill bg-black/55 px-3 py-1 text-sm font-medium tabular-nums text-white",
    failure: "absolute inset-0 flex flex-col items-center justify-center gap-2 p-4 text-center text-sm text-white/80",
    actions: "absolute inset-x-0 top-0 flex justify-end gap-0.5 bg-linear-to-b from-black/55 to-transparent px-2 pt-2 pb-8 transition-opacity duration-(--duration-medium) ease-(--ease-emphasized) motion-reduce:transition-none",
    controls: "absolute inset-x-0 bottom-0 bg-linear-to-t from-black/75 via-black/35 to-transparent px-3 pt-12 pb-2 transition-opacity duration-(--duration-medium) ease-(--ease-emphasized) motion-reduce:transition-none",
    seek: "group/seek relative flex h-4 cursor-pointer touch-none items-center outline-none pointer-coarse:h-8",
    rail: "relative h-1 w-full overflow-hidden rounded-pill bg-white/25 pointer-coarse:h-1.5 transition-[height] duration-(--duration-medium) ease-(--ease-swell) group-hover/seek:h-1.5 group-focus-visible/seek:h-1.5 group-data-[dragging]/seek:h-1.5 motion-reduce:transition-none",
    buffered: "absolute inset-y-0 bg-white/35",
    hover: "absolute inset-y-0 left-0 bg-white/25",
    progress: "absolute inset-y-0 left-0 bg-white",
    thumb: `pointer-events-none absolute top-1/2 size-3 -translate-1/2 scale-0 pointer-coarse:scale-100 rounded-full bg-white shadow ${KNOB_MOTION} group-hover/seek:scale-100 group-focus-visible/seek:scale-100 group-focus-visible/seek:ring-2 group-focus-visible/seek:ring-ring group-data-[dragging]/seek:scale-[1.3]`,
    tooltip: "pointer-events-none absolute bottom-full mb-2 flex -translate-x-1/2 flex-col items-center gap-1",
    preview: "overflow-hidden rounded-control bg-black shadow-lg ring-1 ring-white/20 [&>canvas]:size-full [&>canvas]:object-cover",
    time: "rounded-pill bg-black/70 px-2 py-0.5 text-xs tabular-nums text-white",
    toolbar: "mt-1 flex items-center gap-0.5",
    clock: "min-w-0 truncate px-1.5 text-xs tabular-nums text-white/70",
    button: OVERLAY_BUTTON,
  }),
  () => props.ui,
)
const { class: rootClass, attrs: rest } = useMergedAttrs(() => ui.value.root)
const ratio = computed(() => (size.value.width && size.value.height ? size.value.width / size.value.height : 16 / 9))
const aspect = computed(() => (size.value.width && size.value.height ? `${size.value.width} / ${size.value.height}` : "16 / 9"))
/*
 * Under `fit`, as large as the box allows at the video's proportions, but not
 * past its own size, as the lightbox does with a picture: a 320 × 180 clip
 * blown up to a screen is a smear. Never narrower than the controls need.
 */
const frameStyle = computed(() => {
  if (!props.fit || fullscreen.value) return undefined
  const natural = size.value.width ? `max(${size.value.width}px, 28rem)` : "100cqw"
  return { width: `min(100cqw, calc(100cqh * ${ratio.value}), ${natural})` }
})
</script>

<template>
  <div
    ref="rootEl"
    :class="[rootClass, fullscreen ? 'rounded-none' : '', playing && !showControls ? 'cursor-none' : '']"
    data-lp-video-player
    data-part="root"
    v-bind="rest"
    tabindex="0"
    role="region"
    :aria-label="title ?? text.player"
    :data-fullscreen="fullscreen || undefined"
    @keydown="onKeydown"
    @pointermove="wake"
    @focusin="wake"
  >
    <!-- The menu's trigger is a wrapper of its own: reka's as-child puts its ref on the element it wraps. -->
    <LpContextMenu :items="menu" :title="menuTitle" always>
    <!-- A size container, so the bar gives up what does not fit a narrow player (see the controls below). -->
    <!-- Without fit, a max height the app puts on the player is handed down to
         the frame and the stage: the stage stops there, the picture letterboxes
         inside it, and the controls on its bottom edge stay on screen. -->
    <div :class="[ui.frame, fullscreen ? 'w-full' : fit ? FRAME : '[max-height:inherit]']" data-part="frame" :style="frameStyle" data-lp-video-frame>
    <div :class="[ui.stage, fullscreen ? 'h-dvh' : fit ? '' : '[max-height:inherit]']" data-part="stage" :style="fullscreen ? undefined : { aspectRatio: aspect }">
      <div v-if="$slots.media" :class="ui.video" data-part="video" @click="onPictureClick" @dblclick="canFullscreen && toggleFullscreen()" @pointerup="onPictureUp"><slot name="media" :use="use" /></div>
      <video
        v-else
        ref="videoEl"
        :class="ui.video" data-part="video"
        :crossorigin="crossorigin"
        :src="address"
        :poster="poster"
        :loop="loop"
        :muted="$props.muted"
        :preload="preload"
        playsinline
        v-on="media.listeners"
        @click="onPictureClick"
        @dblclick="canFullscreen && toggleFullscreen()"
        @pointerup="onPictureUp"
      ><slot /></video>
      <VideoFlash :flash="flash" />
      <video
        v-if="previewWanted && samples"
        ref="samplerEl"
        class="pointer-events-none absolute size-px opacity-0"
        :crossorigin="crossorigin"
        :src="stillsAddress"
        preload="metadata"
        muted
        playsinline
        aria-hidden="true"
        tabindex="-1"
      />

      <!-- The big play button: before the first play and after the end, where a click anywhere is not yet obvious. -->
      <Transition v-bind="FADE_SCALE">
        <button
          v-if="ready && (!started || ended) && !wantsPlay"
          type="button"
          :class="ui.bigPlay" data-part="bigPlay"
          :aria-label="ended ? text.replay : text.play"
          tabindex="-1"
          @click.stop="togglePlayback"
        >
          <LpIcon v-if="ended" name="lucide:rotate-ccw" :size="26" />
          <PlayGlyph v-else :size="26" />
        </button>
      </Transition>

      <Transition v-bind="FADE">
        <div v-if="waiting && playing" :class="ui.spinner" data-part="spinner">
          <LpLoader size="lg" class="text-white" />
        </div>
      </Transition>

      <Transition v-bind="FADE">
        <span
          v-if="osd"
          :key="osd"
          :class="ui.osd" data-part="osd"
          aria-live="polite"
        >{{ osd }}</span>
      </Transition>

      <Transition v-bind="FADE">
        <div
          v-if="failure"
          role="alert"
          :class="ui.failure" data-part="failure"
        >
          <LpIcon name="lucide:video-off" :size="32" />
          <p>{{ failure === "unsupported" ? text.unsupported : text.failed }}</p>
        </div>
      </Transition>

      <!--
        The app's own actions over the picture's top right corner (a bin that
        takes the video back out of a dropzone, a download): they come and go
        with the controls, over a shade of their own.
      -->
      <div
        v-if="$slots.actions"
        :class="[ui.actions, showControls ? '' : 'pointer-events-none opacity-0']"
        data-part="actions"
        @pointerenter="overControls = true"
        @pointerleave="overControls = false"
      >
        <slot name="actions" :button-class="ui.button" />
      </div>

      <!-- Controls, over a shade that keeps them readable on a bright frame. -->
      <div
        :class="[ui.controls, showControls && !failure ? '' : 'pointer-events-none opacity-0']"
        data-part="controls"
        data-lp-player-controls
        @pointerenter="overControls = true"
        @pointerleave="overControls = false"
      >
        <!-- Seek bar: a taller strip than it looks, so it is easy to catch; it thickens under the pointer.
             A finger gets a thumb-tall strip, a thicker line and the knob in view, since nothing hovers. -->
        <SliderStrip
          v-if="!endless"
          :class="ui.seek" data-part="seek"
          dir="ltr"
          :aria-label="text.seek"
          :value="time"
          :max="duration"
          :pace="rate"
          :disabled="!ready"
          :step="NUDGE"
          :keys="false"
          wheel="hover"
          :buffered="loadedParts"
          :format="(s: number) => formatClipTime(s, 'fixed')"
          :ui="{ track: ui.rail, buffered: ui.buffered, reach: ui.hover, fill: ui.progress, mark: '', thumb: ui.thumb, hint: ui.tooltip }"
          :names="{ track: 'rail', reach: 'hover', fill: 'progress', hint: 'tooltip' }"
          @update="onBar"
          @hold="onHold"
          @hover="onBarHover"
        >
          <template #hint="{ value }">
            <span
              v-if="preview && previewFrame"
              :ref="(el) => mountPreview(el as Element | null)"
              :class="[ui.preview, 'block']" data-part="preview"
              :style="{ width: `${previewSize.width}px`, height: `${previewSize.height}px` }"
            />
            <span :class="ui.time" data-part="time">{{ formatClipTime(value, "fixed") }}</span>
          </template>
        </SliderStrip>

        <div :class="ui.toolbar" data-part="toolbar">
          <LpButton size="sm" variant="ghost" square :class="ui.button" data-part="button" :disabled="!ready" :aria-label="wantsPlay ? text.pause : ended ? text.replay : text.play" :title="wantsPlay ? text.pause : text.play" @click="media.toggle()">
            <!-- Play and pause turn into each other; replay, a different act, swaps in. -->
            <Transition v-bind="ICON_SWAP">
              <LpIcon v-if="ended && !wantsPlay" key="replay" name="lucide:rotate-ccw" :size="17" />
              <PlayGlyph v-else key="glyph" :playing="wantsPlay" :size="17" />
            </Transition>
          </LpButton>
          <!-- On a narrow player the bar sheds, in this order, what the right-click menu and the keys also give: skips, picture in picture, speed. -->
          <LpButton v-if="!endless" size="sm" variant="ghost" square :class="[ui.button, '@max-[26rem]:hidden']" data-part="button" :disabled="!ready" :aria-label="text.rewind.replace('{n}', String(SKIP))" :title="text.rewind.replace('{n}', String(SKIP))" @click="skip(-SKIP)">
            <SkipGlyph :seconds="SKIP" direction="back" :size="19" />
          </LpButton>
          <LpButton v-if="!endless" size="sm" variant="ghost" square :class="[ui.button, '@max-[26rem]:hidden']" data-part="button" :disabled="!ready" :aria-label="text.fastForward.replace('{n}', String(SKIP))" :title="text.fastForward.replace('{n}', String(SKIP))" @click="skip(SKIP)">
            <SkipGlyph :seconds="SKIP" direction="forward" :size="19" />
          </LpButton>
          <VideoVolume :media="media" :labels="text" :disabled="!ready" :variant="volumeVariant" overlay />
          <span :class="ui.clock" data-part="clock">
            <!-- Whole seconds, as a player reads: tenths ran too fast to read and shook the eye. The seek bar's hover keeps them, for aiming. -->
            <span v-if="endless" class="flex items-center gap-1.5 text-white"><span class="size-1.5 rounded-full bg-danger" aria-hidden="true" />{{ text.live }}</span>
            <template v-else><SteadyText class="text-white" :text="formatClipTime(time)" :widest="widest" /> / {{ formatClipTime(duration) }}</template>
          </span>
          <span class="flex-1" />
          <Transition v-bind="FADE_SCALE">
            <LpButton v-if="hasCaptions" size="sm" variant="ghost" square :class="[ui.button, captionsOn ? 'bg-white/15 text-white' : '']" data-part="button" :aria-label="text.captions" :title="text.captions" :aria-pressed="captionsOn" @click="toggleCaptions">
              <LpIcon name="lucide:captions" :size="16" />
            </LpButton>
          </Transition>
          <slot name="controls" :button-class="ui.button" />
          <LpDropdownMenu v-if="!endless" :items="rateItems" :title="text.speed" @update:open="(open: boolean) => (menuOpen = open)">
            <template #trigger>
              <LpButton size="sm" variant="ghost" :class="['min-w-12 px-2 text-xs tabular-nums @max-[18rem]:hidden', ui.button]" data-part="button" :disabled="!ready" :aria-label="text.speed" :title="text.speed">
                <SteadyText :text="`${rate}×`" :widest="`${Math.max(...rates)}×`.replace(/\d/g, '0')" />
              </LpButton>
            </template>
          </LpDropdownMenu>
          <LpButton v-if="canPip" size="sm" variant="ghost" square :class="[ui.button, '@max-[22rem]:hidden']" data-part="button" :disabled="!ready" :aria-label="pip ? text.exitPip : text.pip" :title="pip ? text.exitPip : text.pip" :aria-pressed="pip" @click="togglePip">
            <LpIcon name="lucide:picture-in-picture-2" :size="16" />
          </LpButton>
          <LpButton v-if="canFullscreen" size="sm" variant="ghost" square :class="ui.button" data-part="button" :aria-label="fullscreen ? text.exitFullscreen : text.fullscreen" :title="fullscreen ? text.exitFullscreen : text.fullscreen" @click="toggleFullscreen">
            <Transition v-bind="ICON_SWAP">
              <LpIcon :key="fullscreen ? 'min' : 'max'" :name="fullscreen ? 'lucide:minimize' : 'lucide:maximize'" :size="16" />
            </Transition>
          </LpButton>
        </div>
      </div>
    </div>
    </div>
    </LpContextMenu>
  </div>
</template>
