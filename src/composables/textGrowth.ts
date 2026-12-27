import { nodeWindow } from "./realm"

/**
 * How much larger than usual the person reads the page: the root's font size
 * over the browser's 16px, 1 while it is not raised. A larger system font (an
 * Android web view scales every size by it) and the browser's own setting both
 * show there; page zoom does not, and needs nothing from us.
 */
export function textGrowth(el: HTMLElement): number {
  const view = nodeWindow(el)
  const growth = (Number.parseFloat(view.getComputedStyle(view.document.documentElement).fontSize) || 16) / 16
  return growth > 1.05 ? growth : 1
}
