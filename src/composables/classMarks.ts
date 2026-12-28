import { getCurrentInstance, useAttrs } from "vue"

/*
 * Which classes in a string came from the app. A state the template adds after
 * a part's classes (`[ui.step, active ? "opacity-100" : "opacity-40"]`) must
 * not beat what the app said about that part, but by then the two are one
 * string. So each of the app's has a form feed before it: HTML reads that as a
 * space, a string without an override carries none, and `partClass` puts the
 * app's last. docs/flex.md, 1.
 */
export const MARK = "\f"

/** The kit's classes and the app's, told apart. */
export function splitMarks(text: string): [kit: string, app: string] {
  const out: [string[], string[]] = [[], []]
  for (const [, mark, name] of text.matchAll(/(\f?)(\S+)/g)) out[mark ? 1 : 0].push(name!)
  return [out[0].join(" "), out[1].join(" ")]
}

/* Not Vue's: that trims each piece, and with it the mark of a part that has only the app's classes. */
export const flat = (value: unknown): string =>
  typeof value === "string"
    ? value
    : Array.isArray(value)
      ? value.map(flat).join(" ")
      : value && typeof value === "object"
        ? Object.entries(value).map(([name, on]) => (on ? name : "")).join(" ")
        : ""

type Owner = { type?: { __lpKit?: boolean }; attrs?: { class?: unknown }; vnode: { ctx?: Owner | null } }

/* The kit component whose template an instance stands in, if it is one of the kit's. */
function kitOwner(instance: Owner | null | undefined): Owner | undefined {
  const owner = instance?.vnode.ctx
  return owner?.type?.__lpKit ? owner : undefined
}

/** Whether the component being set up stands in the template of another kit component. */
export const ownedByKit = (): boolean => !!kitOwner(getCurrentInstance() as Owner | null)

/** Every class in a string the app's. */
export const markAll = (text: string): string => text.replace(/\f?(\S+)/g, `${MARK}$1`)

/* A class from a kit component's template is the kit's, unless that one only passes its own on. */
function given(instance: Owner | null, text: string): string {
  if (!text) return ""
  const owner = kitOwner(instance)
  if (!owner) return markAll(text)
  return owner.attrs?.class === text ? given(owner, text) : text
}

/**
 * The `class` handed to this component, the app's part of it marked: for a
 * component that puts it somewhere itself. `useMergedAttrs` does it for the rest.
 */
export function useGivenClass(): () => string {
  const instance = getCurrentInstance() as Owner | null
  const attrs = useAttrs()
  return () => given(instance, flat(attrs.class))
}

/** The same for an instance at hand. */
export const givenTo = (instance: Owner): string => given(instance, flat(instance.attrs?.class))
