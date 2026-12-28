import { afterAll, beforeAll, describe, expect, test } from "bun:test"
import { addTracks, chapterAt, createQueue, isSavedQueue, moveEntry, removeEntry, restart, restoreEntries, restoreQueue, saveQueue, setShuffle, stepFrom, type PlayerTrack, type QueueState } from "../src/composables/playerQueue"
import { createAudioPlayer, type AudioPlayerOptions } from "../src/composables/useAudioPlayer"
import type { PlayerEngineEvents } from "../src/composables/playerEngine"

const tracks = (...ids: string[]): PlayerTrack[] => ids.map((id) => ({ id, title: id.toUpperCase(), src: `/${id}.mp3` }))
const ids = (state: QueueState) => state.entries.map((entry) => entry.track.id).join("")
/** A repeatable "random". */
const dice = (seed = 7) => () => ((seed = (seed * 9301 + 49297) % 233280) / 233280)

describe("queue", () => {
  test("shuffle keeps what played and the current track, deals the rest once, and gives the order back", () => {
    const state = createQueue(tracks(..."abcdefgh"), 2)
    const mixed = setShuffle(state, true, dice())
    expect(ids(mixed).slice(0, 3)).toBe("abc")
    expect([...ids(mixed)].sort().join("")).toBe("abcdefgh")
    expect(ids(mixed)).not.toBe("abcdefgh")
    const back = setShuffle(mixed, false)
    expect(ids(back)).toBe("abcdefgh")
    expect(back.entries[back.index]!.track.id).toBe("c")
  })

  test("a new queue under shuffle starts with the chosen track", () => {
    const state = createQueue(tracks(..."abcde"), 3, true, dice())
    // What stood before the chosen one counts as played.
    expect(state.entries[state.index]!.track.id).toBe("d")
  })

  test("the same track twice is two entries, moved and removed on their own", () => {
    const state = createQueue(tracks("a", "b", "a"))
    const moved = moveEntry(state, state.entries[2]!.key, 0)
    expect(ids(moved)).toBe("aab")
    expect(moved.index).toBe(1)
    expect(ids(removeEntry(moved, moved.entries[0]!.key))).toBe("ab")
  })

  test("play next goes right after the current one, and removing the current leaves the next in its place", () => {
    const state = addTracks(createQueue(tracks("a", "b"), 0), tracks("x"), "next")
    expect(ids(state)).toBe("axb")
    const without = removeEntry(state, state.entries[0]!.key)
    expect(without.entries[without.index]!.track.id).toBe("x")
  })

  test("steps pass over unavailable tracks, and find nothing among only such", () => {
    const list = tracks("a", "b", "c")
    list[1]!.unavailable = true
    expect(stepFrom(createQueue(list), 1, false)).toBe(2)
    expect(stepFrom(createQueue(list.map((track) => ({ ...track, unavailable: true }))), 1, true)).toBe(-1)
  })

  test("a shuffled queue that starts over never opens with the track that just ended", () => {
    for (let seed = 1; seed < 40; seed++) {
      const state = { ...createQueue(tracks("a", "b", "c", "d"), 0, true, dice(seed)), index: 3 }
      const last = state.entries[3]
      expect(restart(state, dice(seed)).entries[0]).not.toBe(last)
    }
  })

  test("what is saved comes back: order, home order, place; broken data is refused", () => {
    const state = setShuffle(createQueue(tracks(..."abcdef"), 1), true, dice())
    const saved = JSON.parse(JSON.stringify(saveQueue(state, 42)))
    expect(isSavedQueue(saved)).toBe(true)
    const back = restoreQueue(saved)
    expect(ids(back)).toBe(ids(state))
    expect(ids(setShuffle(back, false))).toBe("abcdef")
    expect(saved.at).toBe(42)
    for (const bad of [null, {}, { ...saved, home: [0] }, { ...saved, index: 99 }, { ...saved, tracks: [{}] }, { ...saved, home: saved.home.map(() => 0) }]) expect(isSavedQueue(bad)).toBe(false)
  })

  test("a long queue is saved around the current track", () => {
    const saved = saveQueue(createQueue(tracks(...Array.from({ length: 1000 }, (_, i) => `t${i}`)), 700), 0)!
    expect(saved.tracks).toHaveLength(300)
    expect(saved.tracks[saved.index]!.id).toBe("t700")
  })
})

describe("chapters", () => {
  test("the chapter at a time", () => {
    const chapters = [{ start: 0, title: "a" }, { start: 60, title: "b" }]
    expect([-1, 0, 59, 60, 900].map((time) => chapterAt(chapters, time))).toEqual([-1, 0, 0, 1, 1])
    expect(chapterAt([], 5)).toBe(-1)
  })
})

function rig(options: AudioPlayerOptions = {}) {
  let events!: PlayerEngineEvents
  const calls: string[] = []
  const player = createAudioPlayer({
    remember: false,
    exclusive: false,
    mediaSession: false,
    engine: (given) => {
      events = given
      return {
        load: (source, { play, at }) => void calls.push(`load ${source.track.id} ${play} ${at}`),
        play: () => void calls.push("play"),
        pause: () => void calls.push("pause"),
        seek: (seconds) => void calls.push(`seek ${seconds}`),
        setVolume: (volume) => void calls.push(`volume ${volume}`),
        unload: () => void calls.push("unload"),
        destroy() {},
      }
    },
    ...options,
  })
  return { player, calls, say: () => events }
}

// The player listens to the window for the network coming back.
const bare = globalThis as { window?: unknown }
const hadWindow = Object.hasOwn(bare, "window")
beforeAll(() => {
  if (!hadWindow) bare.window = { addEventListener() {}, removeEventListener() {}, performance }
})
// Left behind, the stub would stand in for the window of the files that run after this one.
afterAll(() => {
  if (!hadWindow) delete bare.window
})

describe("player", () => {
  test("plays a list from a row, believes only the engine, and goes on by itself", () => {
    const { player, calls, say } = rig()
    player.play(tracks("a", "b"), 0)
    expect(player.status.value).toBe("loading")
    expect(player.showsPause.value).toBe(true)
    say().playing()
    expect(player.status.value).toBe("playing")
    say().ended()
    expect(player.track.value!.id).toBe("b")
    say().playing()
    say().ended()
    // Past the end it rests on the first track, silent.
    expect([player.track.value!.id, player.wantsPlay.value]).toEqual(["a", false])
    expect(calls.filter((call) => call.startsWith("load"))).toEqual(["load a true 0", "load b true 0", "load a false 0"])
  })

  test("a refused start waits for a press and shows play", () => {
    const { player, calls, say } = rig()
    player.play(tracks("a"))
    say().blocked()
    expect([player.status.value, player.showsPause.value]).toEqual(["blocked", false])
    player.toggle()
    expect(calls.at(-1)).toBe("play")
  })

  test("a broken track is passed over; a queue of broken ones stops after one round", () => {
    const { player, say } = rig()
    player.play(tracks("a", "b", "c"))
    say().error("decode")
    expect(player.skipped.value!.id).toBe("a")
    expect(player.track.value!.id).toBe("b")
    say().error("load")
    say().error("load")
    expect([player.status.value, player.wantsPlay.value]).toEqual(["error", false])
  })

  test("repeat walks round: off, the queue, one track", () => {
    const { player, calls, say } = rig()
    player.play(tracks("a", "b"), 1)
    player.cycleRepeat()
    expect(player.repeat.value).toBe("all")
    say().playing()
    say().ended()
    expect(player.track.value!.id).toBe("a")
    const { cycleRepeat } = player
    cycleRepeat()
    say().ended()
    expect(calls.slice(-2)).toEqual(["seek 0", "play"])
    cycleRepeat()
    expect(player.repeat.value).toBe("off")
  })

  test("previous starts the track over when it is well in, and steps back near its start", () => {
    const { player, say } = rig()
    player.play(tracks("a", "b"), 1)
    say().time(20)
    player.previous()
    expect([player.track.value!.id, player.time.value]).toEqual(["b", 0])
    player.previous()
    expect(player.track.value!.id).toBe("a")
  })

  test("the lock screen steps as far as the buttons do", () => {
    const handlers: Record<string, (details: object) => void> = {}
    const given = globalThis as { MediaMetadata?: unknown }
    const before = Object.getOwnPropertyDescriptor(given, "MediaMetadata")
    given.MediaMetadata = class {}
    Object.defineProperty(navigator, "mediaSession", {
      configurable: true,
      value: { setActionHandler: (name: string, run: never) => void (handlers[name] = run), setPositionState() {} },
    })
    try {
      const { player, say } = rig({ mediaSession: true })
      player.play({ id: "a", title: "A", src: "/a", duration: 100 })
      expect(handlers.seekforward).toBeUndefined()
      say().playing()
      handlers.seekforward!({})
      handlers.seekforward!({})
      handlers.seekbackward!({})
      expect(player.skipSeconds).toBe(15)
      expect(player.time.value).toBeCloseTo(15, 1)
      player.destroy()
    } finally {
      delete (navigator as { mediaSession?: unknown }).mediaSession
      if (before) Object.defineProperty(given, "MediaMetadata", before)
      else delete given.MediaMetadata
    }
  })

  test("the media keys go to the player that started last, and only it gives them back", () => {
    const keys = new Map<string, unknown>()
    const session = { metadata: null as { title: string } | null, playbackState: "none", setActionHandler: (name: string, run: unknown) => void (run ? keys.set(name, run) : keys.delete(name)), setPositionState() {} }
    const given = globalThis as { MediaMetadata?: unknown }
    const before = Object.getOwnPropertyDescriptor(given, "MediaMetadata")
    given.MediaMetadata = class { title: string; constructor(of: { title: string }) { this.title = of.title } }
    Object.defineProperty(navigator, "mediaSession", { configurable: true, value: session })
    try {
      const [one, two] = [rig({ mediaSession: true }), rig({ mediaSession: true })]
      one.player.load(tracks("a"))
      two.player.load(tracks("b"))
      expect(keys.size).toBe(0)
      one.player.play()
      one.say().playing()
      expect(session.metadata!.title).toBe("A")
      two.player.play()
      two.say().playing()
      one.player.destroy()
      expect([session.metadata!.title, session.playbackState, keys.size > 0]).toEqual(["B", "playing", true])
      two.player.pause()
      expect(keys.size > 0).toBe(true)
      two.player.clear()
      expect([session.metadata, keys.size]).toEqual([null, 0])
      two.player.destroy()
    } finally {
      delete (navigator as { mediaSession?: unknown }).mediaSession
      if (before) Object.defineProperty(given, "MediaMetadata", before)
      else delete given.MediaMetadata
    }
  })

  test("players of one name share how they sound, with nothing going round; repeat is each one's own", async () => {
    const { effect } = await import("vue")
    const [one, two, apart] = [rig({ remember: "voices" }), rig({ remember: "voices" }), rig({ remember: "other" })]
    for (const { player } of [one, two, apart]) player.play(tracks("a"))
    let runs = 0
    const seen = effect(() => void (two.player.volume.value, runs++))
    one.calls.length = two.calls.length = 0
    one.player.setVolume(0.4)
    one.player.setRate(1.5)
    two.player.setMuted(true)
    expect([two.player.volume.value, two.player.rate.value, one.player.muted.value]).toEqual([0.4, 1.5, true])
    expect([one.calls, two.calls]).toEqual([["volume 0.4", "volume 0"], ["volume 0.4", "volume 0"]])
    expect(runs).toBe(2)
    expect([apart.player.volume.value, apart.player.muted.value]).toEqual([1, false])
    one.player.setRepeat("one")
    expect(two.player.repeat.value).toBe("off")
    seen.effect.stop()
    two.player.destroy()
    apart.player.destroy()
  })

  test("a player closed in the middle of a change hears nothing after it", async () => {
    const { watch } = await import("vue")
    const [one, two] = [rig({ remember: "closing" }), rig({ remember: "closing" })]
    for (const { player } of [one, two]) player.play(tracks("a"))
    const stop = watch(one.player.volume, () => two.player.destroy(), { flush: "sync" })
    one.player.setVolume(0.3)
    const heard = two.calls.length
    one.player.setVolume(0.6)
    expect(two.calls.length).toBe(heard)
    stop()
    one.player.destroy()
    // The name is given up a tick later: one made at once still finds it as it was left.
    const next = rig({ remember: "closing" })
    expect(next.player.volume.value).toBe(0.6)
    next.player.destroy()
    await Bun.sleep(1)
    const later = rig({ remember: "closing" })
    expect(later.player.volume.value).toBe(1)
    later.player.destroy()
  })

  test("preload none asks for nothing before a press, and starts where it was put", async () => {
    let asked = 0
    const lazy = { preload: "none" as const, resolve: (track: PlayerTrack) => (asked++, Promise.resolve(track.src!)) }
    const { player, calls, say } = rig(lazy)
    player.load([{ ...tracks("a")[0]!, duration: 90 }, ...tracks("b")])
    await Bun.sleep(1)
    expect([asked, calls, player.status.value, player.showsPause.value, player.duration.value]).toEqual([0, [], "paused", false, 90])
    player.seek(40)
    player.play()
    await Bun.sleep(1)
    expect([asked, calls.at(-1)]).toEqual([1, "load a true 40"])
    say().playing()
    await Bun.sleep(1)
    // The next one is not asked for ahead.
    expect(asked).toBe(1)
    // It does not open: play is the way to try again.
    player.clear()
    player.load(tracks("a"))
    player.play()
    await Bun.sleep(1)
    say().error("load")
    expect(player.status.value).toBe("error")
    player.play()
    await Bun.sleep(1)
    expect([player.status.value, calls.filter((call) => call === "load a true 0").length]).toEqual(["loading", 2])
  })

  test("preload none with a kept place goes there on a press, unless another was chosen", async () => {
    const store = { get: () => Promise.resolve(50), set() {} }
    const one = rig({ preload: "none", resume: true, resumeStore: store })
    one.player.load([{ ...tracks("a")[0]!, duration: 90 }])
    await Bun.sleep(1)
    expect(one.player.time.value).toBe(50)
    one.player.seek(0)
    one.player.play()
    expect(one.calls.at(-1)).toBe("load a true 0")
  })

  test("seek stays inside the track; a stream has nowhere to go", () => {
    const { player, calls, say } = rig({ skipSeconds: 30 })
    player.play({ id: "a", title: "A", src: "/a", duration: 100, chapters: [{ start: 0, title: "x" }, { start: 50, title: "y" }] })
    player.seekBy(player.skipSeconds)
    expect([player.time.value, player.chapter.value]).toEqual([30, 0])
    player.seek(500)
    expect([player.time.value, player.chapter.value]).toEqual([100, 1])
    say().duration(Infinity)
    const before = calls.length
    player.seek(3)
    expect([player.live.value, calls.length]).toEqual([true, before])
  })

  test("the queue and the place come back on the next visit, paused and without waking the engine", () => {
    const store = new Map<string, string>()
    const had = Object.getOwnPropertyDescriptor(bare.window as object, "localStorage")
    Object.defineProperty(bare.window as object, "localStorage", { configurable: true, value: { getItem: (key: string) => store.get(key) ?? null, setItem: (key: string, value: string) => void store.set(key, value), removeItem: (key: string) => void store.delete(key) } })
    try {
      const first = rig({ rememberQueue: "test" })
      first.player.play(tracks("a", "b", "c"), 1)
      first.say().playing()
      first.say().time(33)
      return Promise.resolve()
        .then(() => first.player.pause())
        .then(() => new Promise((done) => setTimeout(done, 5)))
        .then(() => {
          const second = rig({ rememberQueue: "test" })
          expect([second.player.track.value!.id, second.player.time.value, second.player.status.value]).toEqual(["b", 33, "paused"])
          expect(second.calls).toEqual([])
          second.player.play()
          expect(second.calls.at(-1)).toBe("load b true 33")
        })
    } finally {
      if (had) setTimeout(() => Object.defineProperty(bare.window as object, "localStorage", had), 50)
    }
  })
})

describe("sleep timer and slots", () => {
  const volumes: number[] = []
  let events: PlayerEngineEvents
  const quiet = () =>
    createAudioPlayer({
      remember: false,
      rememberQueue: false,
      exclusive: false,
      mediaSession: false,
      engine: ((to: PlayerEngineEvents) => {
        events = to
        return { load() {}, play() {}, pause() {}, seek() {}, unload() {}, destroy() {}, setVolume: (volume: number) => void volumes.push(volume) }
      }) as AudioPlayerOptions["engine"],
    })

  test("minutes end in silence, the person's own volume kept; null calls it off", async () => {
    const player = quiet()
    player.play(tracks("a", "b"))
    player.setVolume(0.8)
    volumes.length = 0
    player.setSleep(0.02 / 60)
    expect(player.sleep.value?.after).toBeCloseTo(0.02 / 60)
    await Bun.sleep(400)
    expect(player.sleep.value).toBeNull()
    expect(player.wantsPlay.value).toBe(false)
    expect(player.volume.value).toBe(0.8)
    expect(volumes.at(-1)).toBeCloseTo(0.8)
    player.setSleep(30)
    player.setSleep(null)
    expect(player.sleep.value).toBeNull()
    player.destroy()
  })

  test("the end of the track stops there, with the next one ready", () => {
    const player = quiet()
    player.play(tracks("a", "b"))
    player.setSleep("track")
    events.ended()
    expect(player.track.value?.id).toBe("b")
    expect(player.wantsPlay.value).toBe(false)
    expect(player.sleep.value).toBeNull()
    player.destroy()
  })

  test("a slot's scope is alive, and redraws only for what it reads", async () => {
    const { effect } = await import("vue")
    const { playerScope } = await import("../src/components/playerParts")
    const player = quiet()
    player.play(tracks("a"))
    const scope = playerScope(player, { get time() { return 7 } })
    let runs = 0
    let seen = 0
    effect(() => void (runs++, (seen = scope.volume)))
    player.setVolume(0.3)
    expect(seen).toBe(0.3)
    const before = runs
    events.time(3)
    expect(runs).toBe(before)
    expect(scope.time).toBe(7)
    expect(scope.track?.id).toBe("a")
    player.destroy()
  })

  test("kept in reactive() it is still the same player, its refs still refs", async () => {
    const { isRef, reactive } = await import("vue")
    const player = quiet()
    const state = reactive({ player })
    expect(state.player).toBe(player)
    expect(isRef(state.player.entries)).toBe(true)
    player.destroy()
  })
})

describe("undo", () => {
  test("an entry goes back beside its neighbours, wherever they are now, in both orders", () => {
    const state = createQueue(tracks(..."abcde"), 0)
    const [, b, c] = state.entries
    const moved = moveEntry(removeEntry(state, c!.key), b!.key, 3)
    expect(ids(moved)).toBe("adeb")
    const back = restoreEntries(moved, state, [c!.key])
    expect(ids(back)).toBe("adebc")
    expect(back.home).toHaveLength(5)
    // Both neighbours gone: at the end, before the next one that stands, or alone.
    expect(ids(restoreEntries(removeEntry(state, state.entries[0]!.key), state, [state.entries[0]!.key]))).toBe("abcde")
    expect(ids(restoreEntries(createQueue([]), state, state.entries.map((one) => one.key)))).toBe("abcde")
  })

  test("what plays is not touched by a removal elsewhere coming back", () => {
    const { player, calls, say } = rig()
    player.play(tracks("a", "b", "c"), 1)
    say().playing()
    say().time(40)
    player.remove(player.entries.value[0]!.key)
    player.remove(player.entries.value[1]!.key)
    const before = calls.length
    expect(player.undoable.value!.tracks[0]!.id).toBe("c")
    expect([player.undo(), player.undo(), player.undo()]).toEqual([true, true, false])
    expect(player.entries.value.map((one) => one.track.id).join("")).toBe("abc")
    expect([player.track.value!.id, player.time.value, player.status.value]).toEqual(["b", 40, "playing"])
    expect(calls.slice(before)).toEqual([])
  })

  test("the played track and a cleared queue come back at their second, unless something else was chosen", () => {
    const { player, calls, say } = rig()
    player.play(tracks("a", "b", "c"), 0)
    say().playing()
    say().time(30)
    player.remove(player.entry.value!.key)
    expect(player.track.value!.id).toBe("b")
    player.undo()
    expect([player.track.value!.id, player.time.value, player.wantsPlay.value]).toEqual(["a", 30, true])
    expect(calls.at(-1)).toBe("load a true 30")
    player.pause()
    player.clear()
    expect(player.track.value).toBe(null)
    expect(player.undoable.value!.cleared).toBe(true)
    player.undo()
    expect([player.track.value!.id, player.time.value, player.wantsPlay.value, player.entries.value.length]).toEqual(["a", 30, false, 3])
    player.remove(player.entry.value!.key)
    player.jump(player.entries.value[1]!.key)
    player.undo()
    expect([player.track.value!.id, player.entries.value.length]).toEqual(["c", 3])
  })

  test("the offer ends by itself, with another list, and can be off", async () => {
    const { player } = rig({ undoSeconds: 0.03 })
    player.play(tracks("a", "b"))
    player.remove(player.entries.value[1]!.key)
    expect(player.undoable.value).not.toBe(null)
    await new Promise((done) => setTimeout(done, 80))
    expect([player.undoable.value, player.undo()]).toEqual([null, false])
    const other = rig().player
    other.play(tracks("a", "b"))
    other.clear()
    other.play(tracks("c"))
    expect(other.undo()).toBe(false)
    const never = rig({ undoSeconds: 0 }).player
    never.play(tracks("a"))
    never.clear()
    expect(never.undoable.value).toBe(null)
  })
})

describe("resume", () => {
  const long = (...names: string[]): PlayerTrack[] => tracks(...names).map((track) => ({ ...track, duration: 3000 }))
  const shelf = () => {
    const kept = new Map<string, number>()
    return { kept, resumeStore: { get: (one: PlayerTrack) => kept.get(one.id), set: (one: PlayerTrack, at: number | null) => void (at === null ? kept.delete(one.id) : kept.set(one.id, at)) } }
  }
  const tick = () => new Promise((done) => setTimeout(done, 0))

  test("each recording goes on from its own place; one heard to the end starts over", async () => {
    const { kept, resumeStore } = shelf()
    const { player, calls, say } = rig({ resume: 1200, resumeStore })
    player.play([...long("a", "b"), { id: "song", title: "S", src: "/s", duration: 200 }])
    say().playing()
    say().time(700)
    player.next()
    expect(kept.get("a")).toBe(700)
    say().playing()
    say().time(100)
    await tick()
    player.pause()
    await tick()
    expect(kept.get("b")).toBe(100)
    player.jump(player.entries.value[0]!.key)
    expect([calls.at(-1), player.time.value]).toEqual(["load a true 700", 700])
    player.jump(player.entries.value[2]!.key)
    say().playing()
    say().time(90)
    player.jump(player.entries.value[1]!.key)
    expect(kept.has("song")).toBe(false)
    say().playing()
    say().ended()
    expect(kept.has("b")).toBe(false)
  })

  test("off by default; a rule of the app's, a place asked for and a stream", () => {
    const { kept, resumeStore } = shelf()
    kept.set("a", 500).set("b", 600)
    const plain = rig({ resumeStore })
    plain.player.play(long("a"))
    expect(plain.calls.at(-1)).toBe("load a true 0")
    const own = rig({ resumeStore, resume: (track) => track.id === "b" })
    own.player.play(long("a"))
    expect(own.calls.at(-1)).toBe("load a true 0")
    own.player.load(long("b"))
    expect(own.calls.at(-1)).toBe("load b false 600")
    own.player.load(long("b"), 0, 0)
    expect(own.calls.at(-1)).toBe("load b false 0")
    own.player.play({ ...long("b")[0]!, live: true })
    expect(own.calls.at(-1)).toBe("load b true 0")
  })

  test("several players keep one shelf: none writes over the places of another", async () => {
    const kept = new Map<string, string>()
    const page = globalThis as { window?: Record<string, unknown> }
    const before = page.window
    page.window = { addEventListener() {}, removeEventListener() {}, performance, localStorage: { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => void kept.set(key, value), removeItem: (key: string) => void kept.delete(key) } }
    const one = rig({ resume: true })
    const other = rig({ resume: true })
    for (const [{ player, say }, name, at] of [[one, "a", 700], [other, "b", 90]] as const) {
      player.play(long(name))
      await tick()
      say().playing()
      say().time(at)
      await tick()
      player.pause()
      await tick()
    }
    expect(JSON.parse(kept.get("lp-player:places")!)).toEqual({ a: 700, b: 90 })
    one.player.destroy()
    other.player.destroy()
    await tick()
    page.window = before
  })

  test("a place from a server is waited for; a store that fails starts from the beginning", async () => {
    const slow = rig({ resume: true, resumeStore: { get: async () => 321, set: async () => { throw new Error("offline") } } })
    slow.player.play(long("a"))
    await tick()
    expect(slow.calls.at(-1)).toBe("load a true 321")
    slow.player.pause()
    const broken = rig({ resume: true, resumeStore: { get: () => Promise.reject(new Error("offline")), set() { throw new Error("full") } } })
    broken.player.play(long("a"))
    await tick()
    expect(broken.calls.at(-1)).toBe("load a true 0")
    broken.say().playing()
    broken.say().time(50)
    await tick()
    broken.player.pause()
    await tick()
    expect(broken.player.status.value).toBe("paused")
  })
})
