import type { Component } from "vue"
import { EmailError } from "./safety"
import type { EmailOptions, EmailResult } from "./types"

export { checkEmail } from "./check"
export { EMAIL_COMPONENTS, EmailError } from "./safety"
export type { EmailWarning, EmailWarningCode } from "./safety"
export type { EmailImage } from "./picture"
export type { EmailOptions, EmailResult } from "./types"

const PACKAGES = "@tailwindcss/node @resvg/resvg-js htmlparser2 css-select postcss postcss-selector-parser postcss-value-parser"

/**
 * Turns a component into an email: tables and inline styles in `html`, the same
 * words in `text`, icons as pictures. For a server or a build script, without a browser.
 */
export async function renderEmail(component: Component, options: EmailOptions = {}): Promise<EmailResult> {
  const { render } = await import("./render").catch((error: unknown) => {
    if ((error as { code?: string })?.code !== "ERR_MODULE_NOT_FOUND") throw error
    throw new EmailError(`An email needs a few packages the pages do not. Install them: npm i ${PACKAGES}`)
  })
  return render(component, options)
}
