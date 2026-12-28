import type { EmailWarning } from "./safety"

const RULES: [found: RegExp, code: EmailWarning["code"], message: string][] = [
  [/<(script|form|input|button|select|textarea|iframe|video|audio|object|embed)\b/i, "lost-style", "It has a control or a script. Mail apps remove those."],
  [/<svg\b/i, "missing-icon", "It has an inline svg. Gmail and Outlook do not show one; use a png."],
  [/\bvar\(|\bcolor-mix\(|\boklch\(/i, "lost-style", "It has CSS variables or modern colours. Gmail and Outlook drop the whole declaration."],
  [/display:\s*(inline-)?(flex|grid)/i, "lost-style", "It lays things out with flex or grid. Outlook puts them one under another; use a table."],
  [/position:\s*(absolute|fixed|sticky)/i, "lost-style", "It places something by position. Mail apps drop that."],
  [/<(?:a|area)\b[^>]*\bhref="(?!https?:|mailto:|tel:)/i, "lost-style", "It has a link without a full http, https or mailto address."],
  [/<img\b(?![^>]*\balt=)/i, "missing-alt", "It has a picture without an alt."],
]
/** Looks an email over, one made elsewhere too, for what mail apps would drop. */
export function checkEmail(html: string): EmailWarning[] {
  const plain = html.replace(/<!--[\s\S]*?-->/g, "")
  const found: EmailWarning[] = RULES.filter(([rule]) => rule.test(plain)).map(([, code, message]) => ({ code, message }))
  const kilobytes = Math.round(new TextEncoder().encode(html).length / 1024)
  if (kilobytes > 102) found.push({ code: "size", message: `It is ${kilobytes} KB. Gmail cuts a message after 102 KB.` })
  return found
}
