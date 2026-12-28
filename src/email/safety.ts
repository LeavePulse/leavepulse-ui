import type { Element } from "domhandler"
import { COMPONENT_NAMES } from "../component-names"

/** Why a letter was not made. The message names the component and what to use instead. */
export class EmailError extends Error {
  override name = "EmailError"
  constructor(
    message: string,
    readonly component?: string,
  ) {
    super(message)
  }
}
export type EmailWarningCode = "lost-style" | "raw-data" | "size" | "missing-icon" | "missing-alt" | "low-contrast"
/** What a mail app will show differently from the page, or what is worth a second look. */
export interface EmailWarning {
  code: EmailWarningCode
  message: string
}

const NAMES = new Set<string>(COMPONENT_NAMES)
/** The components with an email form. Everything else is refused by name until it has one. */
export const EMAIL_COMPONENTS = [
  "LpAlert",
  "LpAvatar",
  "LpBadge",
  "LpButton",
  "LpCard",
  "LpDataList",
  "LpDivider",
  "LpEmptyState",
  "LpIcon",
  "LpInsight",
  "LpLink",
  "LpProgress",
  "LpSection",
  "LpStat",
  "LpStatGroup",
  "LpStatus",
  "LpTimeline",
] as const

interface Instance {
  type: { __name?: string; name?: string }
  vnode: { ctx: Instance | null; props: { name?: unknown } | null }
}
const nameOf = (i: Instance) => i.type.__name ?? i.type.name ?? ""
/** Drawn by a kit component's own template, not by the letter. */
const inKit = (i: Instance | null): boolean => !!i && (NAMES.has(nameOf(i)) || inKit(i.vnode.ctx))

/** A mixin that notes the kit components a letter itself uses and that have no email form. */
export function watchComponents(allow: readonly string[], unfit: Set<string>, icons: Set<string>) {
  const fit = new Set<string>([...EMAIL_COMPONENTS, ...allow])
  return {
    beforeCreate(this: { $: unknown }) {
      const instance = this.$ as Instance
      const name = nameOf(instance)
      const icon = name === "LpIcon" ? instance.vnode.props?.name : null
      if (typeof icon === "string") icons.add(icon.includes(":") ? icon : `lucide:${icon}`)
      if (NAMES.has(name) && !fit.has(name) && !inKit(instance.vnode.ctx)) unfit.add(name)
    },
  }
}
export function refuseUnfit(unfit: Set<string>): void {
  const [name] = unfit
  if (!name) return
  throw new EmailError(`${[...unfit].join(", ")} cannot be part of an email. Use a button with a link to a page instead. Components that can: ${EMAIL_COMPONENTS.join(", ")}.`, name)
}

const CONTROLS = new Set("input textarea select button video audio canvas iframe form dialog object embed".split(" "))
const ROLES = /^(dialog|alertdialog|menu|menubar|listbox|combobox|slider|switch|checkbox|radio|radiogroup|tablist|tab|textbox|grid|tree)$/
export function refuseControls(el: Element): void {
  const role = el.attribs.role ?? ""
  if (!CONTROLS.has(el.name) && !ROLES.test(role)) return
  throw new EmailError(`<${el.name}${role ? ` role="${role}"` : ""}> cannot be part of an email: nothing inside a message can be clicked or typed into except a link. Link to a page with it instead.`)
}

const LINK = /^(https?:\/\/|mailto:)[^\s]+$/i
export function linkOf(el: Element): string {
  const href = (el.attribs.href ?? "").trim()
  if (LINK.test(href)) return href
  throw new EmailError(`A link in an email needs a full http, https or mailto address, got "${href.slice(0, 80)}" on "${labelOf(el).slice(0, 40)}".`)
}
const labelOf = (el: Element): string => el.children.map((c) => (c.type === "text" ? (c as unknown as { data: string }).data : "children" in c ? labelOf(c as Element) : "")).join("").trim()

const PROBE = "<i data-lp-probe></i>"
/** The same data with a tag inside every string, to see whether the component prints any of them raw. */
export function probed(value: unknown, depth = 0): unknown {
  if (typeof value === "string") return LINK.test(value) ? value : value + PROBE
  if (depth > 6 || value === null || typeof value !== "object") return value
  if (Array.isArray(value)) return value.map((v) => probed(v, depth + 1))
  if (Object.getPrototypeOf(value) !== Object.prototype) return value
  return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, probed(v, depth + 1)]))
}
export const leaks = (html: string): boolean => html.includes(PROBE)
