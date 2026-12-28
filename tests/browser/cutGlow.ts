import type { Locator } from "@playwright/test"

/**
 * What an element paints outside its own box (an outer shadow, a focus ring)
 * against every ancestor that cuts: overflow, clip-path, mask and paint
 * containment. Answers one line for each side that is cut off.
 *
 * Fine and left out: the edges of `frame` itself (the window's, or the page's
 * box the component fills), and an edge with more to scroll to behind it.
 * Pass a `focus` selector to go through the focusable elements one by one.
 */
export async function cutGlow(frame: Locator, { focus }: { focus?: string } = {}): Promise<string[]> {
  if (focus) await frame.page().keyboard.press("Shift")
  return frame.evaluate(async (root, focus) => {
    const SIDES = ["top", "right", "bottom", "left"] as const
    type Sides = Record<(typeof SIDES)[number], number>
    const nameOf = (el: Element) => {
      const said = el.getAttribute("aria-label") ?? el.getAttribute("title") ?? el.textContent?.trim().slice(0, 24)
      return `${el.tagName.toLowerCase()}${el.getAttribute("data-part") ? `[${el.getAttribute("data-part")}]` : ""} "${said ?? ""}"`
    }
    /** How far the outer shadows reach past each side. A ring is one with no blur. */
    function reach(el: Element): Sides {
      const out: Sides = { top: 0, right: 0, bottom: 0, left: 0 }
      const { boxShadow, outlineStyle, outlineWidth, outlineOffset } = getComputedStyle(el)
      const grow = (size: number, x = 0, y = 0) => {
        out.top = Math.max(out.top, size - y)
        out.bottom = Math.max(out.bottom, size + y)
        out.left = Math.max(out.left, size - x)
        out.right = Math.max(out.right, size + x)
      }
      if (outlineStyle !== "none") grow(Number.parseFloat(outlineWidth) + Number.parseFloat(outlineOffset))
      for (const one of boxShadow.split(/,(?![^(]*\))/)) {
        if (one.includes("inset") || boxShadow === "none") continue
        if (/transparent|\/ 0\)|rgba\([^)]*, 0\)/.test(one)) continue
        const [x = 0, y = 0, blur = 0, spread = 0] = [...one.replace(/\w+\([^)]*\)/g, "").matchAll(/(-?[\d.]+)px/g)].map((m) => Number(m[1]))
        grow(blur + spread, x, y)
      }
      return out
    }
    function cutsOf(el: Element): string[] {
      const glow = reach(el)
      const box = el.getBoundingClientRect()
      if (!box.width || !box.height || SIDES.every((side) => glow[side] <= 0) || !el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return []
      const found: string[] = []
      let place = getComputedStyle(el).position
      for (let up = el.parentElement; up && up !== root; up = up.parentElement) {
        const style = getComputedStyle(up)
        const holds = style.transform !== "none" || style.translate !== "none" || style.scale !== "none" || style.filter !== "none" || /paint|strict|content|layout/.test(style.contain)
        // An absolute element is not cut by what it is not placed in.
        if (place === "fixed" && !holds) continue
        if (place === "absolute" && !holds && style.position === "static") continue
        place = style.position
        const all = /paint|strict|content/.test(style.contain) || style.clipPath !== "none" || (style.maskImage !== "none" && style.maskImage !== "")
        const x = all || style.overflowX !== "visible"
        const y = all || style.overflowY !== "visible"
        if (!x && !y) continue
        const edge = up.getBoundingClientRect()
        const moreAbove = up.scrollTop > 1 || up.scrollHeight - up.clientHeight - up.scrollTop > 1
        const past: Sides = { top: y ? edge.top - (box.top - glow.top) : 0, bottom: y ? box.bottom + glow.bottom - edge.bottom : 0, left: x ? edge.left - (box.left - glow.left) : 0, right: x ? box.right + glow.right - edge.right : 0 }
        const frame = root.getBoundingClientRect()
        for (const side of SIDES) {
          if (glow[side] <= 0 || past[side] <= 0.5 || Math.abs(edge[side] - frame[side]) < 1.5) continue
          if (moreAbove && !focus && (side === "top" || side === "bottom") && /auto|scroll/.test(style.overflowY)) continue
          found.push(`${nameOf(el)}: ${Math.round(past[side])} of ${Math.round(glow[side])}px cut at the ${side} by ${up.getAttribute("data-part") ?? ""}.${up.className.toString().slice(0, 60)}`)
        }
      }
      return found
    }
    if (!focus) return [...root.querySelectorAll("*")].flatMap(cutsOf)
    const out: string[] = []
    // A ring that fades in is measured at once.
    const still = document.head.appendChild(document.createElement("style"))
    still.textContent = "* { transition: none !important }"
    for (const el of root.querySelectorAll<HTMLElement>(focus)) {
      if (!el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue
      el.focus()
      // What scrolls to it may glide there.
      for (let y = Number.NaN, still = 0; still < 4; ) {
        await new Promise(requestAnimationFrame)
        const now = el.getBoundingClientRect().top
        still = now === y ? still + 1 : 0
        y = now
      }
      if (document.activeElement === el) out.push(...cutsOf(el), ...[...el.querySelectorAll("*")].flatMap(cutsOf))
    }
    still.remove()
    return out
  }, focus)
}
