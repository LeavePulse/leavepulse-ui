import type { Page } from "@playwright/test"

export interface Finger {
  x: number
  y: number
  id?: number
}

export interface Fingers {
  start: (points: Finger[]) => Promise<void>
  move: (points: Finger[]) => Promise<void>
  end: () => Promise<void>
  cancel: () => Promise<void>
}

type Phase = "start" | "move" | "end" | "cancel"

/*
 * Fingers on the screen. Chromium takes them through its DevTools protocol, as
 * the screen would report them. The other browsers have no such door in
 * Playwright, so the page itself sends what a finger makes there: touch and
 * pointer events to the element first touched (or the one that captured the
 * pointer), a click when a finger that stayed put leaves. The browser's own
 * scrolling under a finger is not played there.
 */
export async function fingers(page: Page): Promise<Fingers> {
  if (page.context().browser()?.browserType().name() === "chromium") {
    const cdp = await page.context().newCDPSession(page)
    const send = (type: "touchStart" | "touchMove" | "touchEnd" | "touchCancel", points: Finger[] = []) =>
      cdp.send("Input.dispatchTouchEvent", { type, touchPoints: points }).then(() => {})
    return {
      start: (points) => send("touchStart", points),
      move: (points) => send("touchMove", points),
      end: () => send("touchEnd"),
      cancel: () => send("touchCancel"),
    }
  }
  await page.evaluate(install)
  const play = (phase: Phase, points: Finger[] = []) =>
    page.evaluate(([name, at]) => (window as unknown as { lpTouch: (phase: string, points: unknown) => void }).lpTouch(name as string, at), [phase, points] as const)
  return {
    start: (points) => play("start", points),
    move: (points) => play("move", points),
    end: () => play("end"),
    cancel: () => play("cancel"),
  }
}

function install() {
  const host = window as unknown as { lpTouch?: (phase: Phase, points: Finger[]) => void }
  if (host.lpTouch) return
  const FIRST_ID = 9000
  const SLOP = 10
  interface Down {
    id: number
    target: Element
    start: Finger
    at: Finger
    moved: boolean
  }
  const down = new Map<number, Down>()
  const captured = new Map<number, Element>()
  const proto = Element.prototype
  const { setPointerCapture, releasePointerCapture, hasPointerCapture } = proto
  proto.setPointerCapture = function (id) {
    if (id < FIRST_ID) return setPointerCapture.call(this, id)
    captured.set(id, this)
  }
  proto.releasePointerCapture = function (id) {
    if (id < FIRST_ID) return releasePointerCapture.call(this, id)
    captured.delete(id)
  }
  proto.hasPointerCapture = function (id) {
    return id < FIRST_ID ? hasPointerCapture.call(this, id) : captured.get(id) === this
  }
  let held = false
  const targetOf = (d: Down) => {
    const owner = captured.get(d.id)
    if (owner?.isConnected) return owner
    return d.target.isConnected ? d.target : document.documentElement
  }
  function pointer(name: string, d: Down) {
    const primary = d.id === FIRST_ID
    const up = name === "pointerup" || name === "pointercancel"
    const init = { bubbles: true, cancelable: true, composed: true, pointerId: d.id, pointerType: "touch", isPrimary: primary, clientX: d.at.x, clientY: d.at.y, button: name === "pointermove" ? -1 : 0, buttons: up ? 0 : 1, view: window }
    targetOf(d).dispatchEvent(new PointerEvent(name, init))
  }
  function touch(name: string, changed: Down[], live: Down[]) {
    const list = (of: Down[]) => of.map((d) => ({ identifier: d.id, target: d.target, clientX: d.at.x, clientY: d.at.y, pageX: d.at.x + scrollX, pageY: d.at.y + scrollY, screenX: d.at.x, screenY: d.at.y }))
    const first = changed[0]
    if (!first) return true
    const event = new Event(name, { bubbles: true, cancelable: true, composed: true })
    Object.defineProperties(event, { touches: { value: list(live) }, targetTouches: { value: list(live.filter((d) => d.target === first.target)) }, changedTouches: { value: list(changed) } })
    return (first.target.isConnected ? first.target : document.documentElement).dispatchEvent(event)
  }
  host.lpTouch = (phase, points) => {
    if (phase === "start") {
      points.forEach((p, i) => {
        const id = FIRST_ID + (p.id ?? i)
        const target = document.elementFromPoint(p.x, p.y) ?? document.documentElement
        down.set(id, { id, target, start: p, at: p, moved: false })
      })
      held = false
      for (const d of down.values()) pointer("pointerdown", d)
      if (!touch("touchstart", [...down.values()], [...down.values()])) held = true
      return
    }
    if (phase === "move") {
      points.forEach((p, i) => {
        const d = down.get(FIRST_ID + (p.id ?? i))
        if (!d) return
        d.at = p
        d.moved ||= Math.hypot(p.x - d.start.x, p.y - d.start.y) > SLOP
        pointer("pointermove", d)
      })
      touch("touchmove", [...down.values()], [...down.values()])
      return
    }
    const all = [...down.values()]
    down.clear()
    for (const d of all) pointer(phase === "end" ? "pointerup" : "pointercancel", d)
    const native = touch(phase === "end" ? "touchend" : "touchcancel", all, [])
    captured.clear()
    const only = all.length === 1 ? all[0]! : null
    if (phase === "end" && native && !held && only && !only.moved && only.target.isConnected) {
      only.target.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, composed: true, clientX: only.at.x, clientY: only.at.y, detail: 1, view: window }))
    }
  }
}
