// The components' own API, generated from their types (npm run gen:meta).
import raw from "./meta.json"

export type PropMeta = {
  name: string
  type: string
  required: boolean
  default?: string
  description?: string
  choices?: string[]
}
export type EventMeta = {
  name: string
  type: string
  description?: string
}
export interface ComponentMeta {
  /** The package entry it is imported from, when not the main one. */
  module?: string
  props: PropMeta[]
  events: EventMeta[]
  slots: EventMeta[]
  /** The parts its `ui` prop restyles, and its key in `lpConfig({ ui })`. */
  ui?: { key?: string; parts: string[] }
}

export const meta = raw as Record<string, ComponentMeta>

export const slotNames = (name: string) => meta[name]?.slots.map((s) => s.name) ?? []
