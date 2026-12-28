import type { App } from "vue"
import type { LpConfig } from "../composables/useLpConfig"
import type { TokenSet } from "../theme/tokens"
import type { EmailImage } from "./picture"
import type { EmailWarning } from "./safety"

export interface EmailOptions {
  props?: Record<string, unknown>
  /** One theme, or a pair: the dark one is used where the mail app has a dark mode. */
  theme?: TokenSet | { light: TokenSet; dark?: TokenSet }
  /** What `lpConfig` takes: the look, the labels, the defaults of components. */
  config?: LpConfig
  /** Runs on the app before the render, for plugins and globals the component needs. */
  setup?: (app: App) => void
  subject?: string
  /** The line a mail list shows after the subject. */
  preview?: string
  lang?: string
  dir?: "ltr" | "rtl"
  /** A path to your Tailwind stylesheet, or its text. The kit's own styles by default. */
  css?: string
  /** `cid` attaches pictures to the message; a function puts one on your address and returns it. */
  images?: "cid" | ((image: EmailImage) => string | Promise<string>)
  /** Pictures the letter may use, by the `src` it names them with: bytes, or a path on this machine. */
  files?: Record<string, Uint8Array | string>
  /** Kit components to let through though they have no checked email form. */
  allow?: readonly string[]
}
export interface EmailResult {
  html: string
  text: string
  images: EmailImage[]
  /** Bytes of `html`. Gmail cuts a message after 102 KB. */
  size: number
  warnings: EmailWarning[]
}
