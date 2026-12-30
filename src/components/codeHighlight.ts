/*
 * Tiny, dependency-free syntax highlighter for LpCodeBlock. NOT a full parser —
 * a single regex tokenizer that covers strings, comments, annotations, numbers,
 * keywords, booleans and punctuation well enough for snippets (config, API
 * examples, CLI, JVM build files). Languages are just extra keyword sets over
 * the same tokenizer; JS/TS, Python, Rust, and the JVM trio (Kotlin/Java/Groovy)
 * share most of it. For pixel-perfect IDE highlighting a consumer can pass
 * pre-highlighted HTML instead; this keeps the kit zero-dependency and
 * synchronous (shiki is heavy and async). Tokens map to kit colour classes so
 * highlighting follows the theme.
 */

export type CodeLang =
  | "ts"
  | "js"
  | "json"
  | "bash"
  | "html"
  | "python"
  | "rust"
  | "yaml"
  | "toml"
  | "properties"
  | "kotlin"
  | "java"
  | "groovy"
  | "plain"

/** The file extension each language is saved with. */
export const CODE_EXTENSIONS: Record<CodeLang, string> = {
  ts: "ts",
  js: "js",
  json: "json",
  bash: "sh",
  html: "html",
  python: "py",
  rust: "rs",
  yaml: "yaml",
  toml: "toml",
  properties: "properties",
  kotlin: "kt",
  java: "java",
  groovy: "groovy",
  plain: "txt",
}

/**
 * The name a snippet is saved under: its title when that already reads as a
 * file name ("server.properties"), else the title (or "code") with the
 * language's extension.
 */
export function codeFileName(title: string | undefined, lang: CodeLang): string {
  const name = (title ?? "").trim().replace(/[\\/:*?"<>|\u0000-\u001f]+/g, "").replace(/\s+/g, "-")
  if (/\.[A-Za-z0-9]{1,10}$/.test(name)) return name
  return `${name || "code"}.${CODE_EXTENSIONS[lang] ?? "txt"}`
}

export interface Token {
  text: string
  /** CSS class for this token, or "" for plain text. */
  cls: string
}

// Token colours. Each has a variable of its own (`--lp-code-string`, …), so an
// app whose `action` means "running" can keep that green out of its files;
// unset, the theme's semantic colours are used, muted so code reads calmly.
const C = {
  comment: "text-[color:var(--lp-code-comment,var(--color-muted))] italic",
  string: "text-[color:var(--lp-code-string,var(--color-action))]",
  number: "text-[color:var(--lp-code-number,var(--color-accent))]",
  keyword: "text-[color:var(--lp-code-keyword,var(--color-brand))]",
  boolean: "text-[color:var(--lp-code-boolean,var(--color-accent))]",
  property: "text-[color:var(--lp-code-property,var(--color-muted-strong))]",
  func: "text-[color:var(--lp-code-func,var(--color-brand))]",
  punct: "text-[color:var(--lp-code-punct,var(--color-muted))]",
}

const KEYWORDS = new Set([
  // JS/TS
  "const", "let", "var", "function", "return", "if", "else", "for", "while",
  "import", "export", "from", "default", "class", "extends", "new", "await",
  "async", "type", "interface", "enum", "public", "private", "readonly",
  "as", "in", "of", "try", "catch", "finally", "throw", "switch", "case",
  "break", "continue", "typeof", "instanceof", "void", "yield",
  // shell
  "echo", "cd", "sudo", "npm", "npx", "git", "curl",
  // python
  "def", "elif", "lambda", "pass", "with", "global", "nonlocal", "del",
  "raise", "except", "and", "or", "not", "is", "assert", "yield", "match",
  // rust
  "fn", "mut", "impl", "trait", "struct", "mod", "pub", "use", "crate",
  "self", "Self", "move", "ref", "where", "dyn", "unsafe", "loop", "macro",
  "use", "super", "static",
  // kotlin
  "fun", "val", "object", "companion", "data", "sealed", "override", "open",
  "internal", "lateinit", "init", "when", "is", "vararg", "inline", "reified",
  "suspend", "operator", "infix", "tailrec", "external", "annotation",
  "constructor", "by", "get", "set", "field", "it", "run", "let", "apply",
  "also", "with",
  // java (extra, beyond shared C-family already above)
  "package", "implements", "abstract", "final", "synchronized", "volatile",
  "transient", "native", "strictfp", "protected", "throws", "boolean", "int",
  "long", "short", "byte", "char", "float", "double", "String", "record",
  // groovy adds few over java: def, trait already covered; add its extras
  "def", "each", "closure",
])

const BOOLEANS = new Set([
  "true", "false", "null", "undefined", // js
  "None", "True", "False", // python
  "Some", "Ok", "Err", // rust common variants read as constants
])

/*
 * Comment syntax is the one thing the shared tokenizer cannot guess: `#` opens
 * a comment in shell, Python, YAML and TOML but is a private field in
 * TypeScript, and `//` is a comment in C-family code but part of every URL in a
 * YAML file. So each language names its own comment forms.
 */
type CommentStyle = "c" | "hash" | "html" | "none"

const COMMENTS: Record<CodeLang, CommentStyle> = {
  ts: "c",
  js: "c",
  json: "none",
  bash: "hash",
  html: "html",
  python: "hash",
  rust: "c",
  yaml: "hash",
  toml: "hash",
  // Not used: a .properties file goes through its own line reader (tokenizeProperties).
  properties: "hash",
  kotlin: "c",
  java: "c",
  groovy: "c",
  plain: "none",
}

const COMMENT_PATTERN: Record<CommentStyle, string> = {
  c: "\\/\\/[^\\n]*|\\/\\*[\\s\\S]*?\\*\\/",
  // A `#` only starts a comment at the start of a word, so `a#b` in a URL or
  // `${#arr[@]}` in shell stay code.
  hash: "(?<![\\w$])#[^\\n]*",
  html: "<!--[\\s\\S]*?-->",
  none: "(?!)",
}

/** Where an unterminated block comment opens on a line, and what closes it. */
const BLOCK: Partial<Record<CommentStyle, { open: string; close: string }>> = {
  c: { open: "/*", close: "*/" },
  html: { open: "<!--", close: "-->" },
}

const masters = new Map<CommentStyle, RegExp>()

// One master regex per comment style, alternation ordered so longer/greedier
// rules win first. Order: comments → strings → numbers → identifiers → punctuation.
function masterFor(style: CommentStyle): RegExp {
  let re = masters.get(style)
  if (!re) {
    re = new RegExp(
      [
        `(${COMMENT_PATTERN[style]})`, // 1 comment
        "(\"(?:\\\\.|[^\"\\\\])*\"|'(?:\\\\.|[^'\\\\])*'|`(?:\\\\.|[^`\\\\])*`)", // 2 string
        "(@[A-Za-z_$][\\w$]*)", // 3 annotation (@Override, @ConfigSerializable — JVM)
        "(\\b\\d[\\d_]*(?:\\.\\d+)?(?:e[+-]?\\d+)?[fFlLdD]?\\b)", // 4 number (JVM suffixes)
        "(#?[A-Za-z_$][\\w$]*)", // 5 identifier (keyword/bool/func/prop/plain), incl. #private
        "([{}()\\[\\];:,.<>=+\\-*/%!&|?]+)", // 6 punctuation
      ].join("|"),
      "g",
    )
    masters.set(style, re)
  }
  return re
}

function classifyIdent(name: string, before: string, after: string): string {
  if (KEYWORDS.has(name)) return C.keyword
  if (BOOLEANS.has(name)) return C.boolean
  if (after.startsWith("(")) return C.func // call/def
  if (before.endsWith(".")) return C.property // member access
  return ""
}

/** Tokenize one line into coloured spans. JSON keys get the property colour. */
export function tokenizeLine(line: string, lang: CodeLang): Token[] {
  if (lang === "plain") return line ? [{ text: line, cls: "" }] : []
  if (lang === "properties") return tokenizeProperties([line])[0]!
  const out: Token[] = []
  let last = 0
  let m: RegExpExecArray | null
  const master = masterFor(COMMENTS[lang])
  master.lastIndex = 0
  while ((m = master.exec(line)) !== null) {
    if (m.index > last) out.push({ text: line.slice(last, m.index), cls: "" })
    const [full, comment, str, annotation, num, ident, punct] = m
    if (comment != null) out.push({ text: full, cls: C.comment })
    else if (annotation != null) out.push({ text: full, cls: C.func })
    else if (str != null) {
      // JSON: a quoted token immediately followed by ":" is a key.
      const isKey = lang === "json" && line.slice(m.index + full.length).trimStart().startsWith(":")
      out.push({ text: full, cls: isKey ? C.property : C.string })
    } else if (num != null) out.push({ text: full, cls: C.number })
    else if (ident != null) {
      const after = line.slice(m.index + full.length).trimStart()
      const before = line.slice(0, m.index).trimEnd()
      // YAML (`key:`) / TOML (`key =`) leading key gets the property colour, like
      // JSON keys — only when it's the first token of the line (the key position).
      const isConfigKey =
        (lang === "yaml" && before === "" && after.startsWith(":")) ||
        (lang === "toml" && before === "" && after.startsWith("="))
      out.push({
        text: full,
        cls: isConfigKey ? C.property : classifyIdent(ident, before, after),
      })
    } else if (punct != null) out.push({ text: full, cls: C.punct })
    last = m.index + full.length
  }
  if (last < line.length) out.push({ text: line.slice(last), cls: "" })
  return out
}

/**
 * Tokenize a whole snippet, carrying a block comment (`/* … *\/`, `<!-- … -->`)
 * across the lines it spans. `tokenizeLine` alone sees each line in isolation
 * and coloured the middle of a doc comment as code.
 */
export function tokenizeLines(lines: string[], lang: CodeLang): Token[][] {
  if (lang === "properties") return tokenizeProperties(lines)
  const block = BLOCK[COMMENTS[lang]]
  if (!block) return lines.map((line) => tokenizeLine(line, lang))
  const out: Token[][] = []
  let open = false
  for (const line of lines) {
    let rest = line
    const tokens: Token[] = []
    if (open) {
      const end = rest.indexOf(block.close)
      if (end === -1) {
        out.push(rest ? [{ text: rest, cls: C.comment }] : [])
        continue
      }
      tokens.push({ text: rest.slice(0, end + block.close.length), cls: C.comment })
      rest = rest.slice(end + block.close.length)
      open = false
    }
    const lineTokens = tokenizeLine(rest, lang)
    // A closed comment is already a comment token, so an opener left in plain
    // code is one the line never closes: from there on, the line is comment.
    const at = lineTokens.findIndex(
      (t) => t.cls !== C.comment && t.cls !== C.string && t.text.includes(block.open),
    )
    if (at >= 0) {
      const cut = lineTokens[at].text.indexOf(block.open)
      const tail = lineTokens
        .slice(at)
        .map((t) => t.text)
        .join("")
        .slice(cut)
      tokens.push(...lineTokens.slice(0, at))
      if (cut > 0) tokens.push({ text: lineTokens[at].text.slice(0, cut), cls: lineTokens[at].cls })
      tokens.push({ text: tail, cls: C.comment })
      open = true
    } else tokens.push(...lineTokens)
    out.push(tokens)
  }
  return out
}

/*
 * Java `.properties` (Minecraft's server.properties among them), read the way
 * java.util.Properties reads it rather than through the regex tokenizer: the
 * format is line-based and its rules are its own.
 *
 * - A line whose first non-blank character is `#` or `!` is a comment.
 * - The key runs to the first unescaped `=`, `:` or blank; blanks, then one
 *   `=` or `:`, then blanks part it from the value.
 * - A backslash escapes the next character (`\t`, `\n`, `\uXXXX`, `\=`, `\\` …).
 * - A line ending in an odd number of backslashes goes on in the next line,
 *   whose leading blanks are dropped; a comment line never goes on.
 *
 * Keys take the property colour and values the string colour (a value that is
 * all `true`/`false` or a number takes that colour instead); escapes and the
 * continuation backslash stand out.
 */
type PropertiesPart = "key" | "separator" | "value"

const PROPERTY_ESCAPE = /\\(?:u[0-9a-fA-F]{4}|[\s\S])/y
const BLANKS = /[ \t\f]*/y

export function tokenizeProperties(lines: readonly string[]): Token[][] {
  const out: Token[][] = []
  // Where a logical line stands when a natural line ends in a continuation; null: a fresh line.
  let carried: PropertiesPart | null = null
  // The value began on an earlier line, so it is never read as one number or flag.
  let valueCarried = false
  for (const line of lines) {
    const tokens: Token[] = []
    const push = (text: string, cls: string) => {
      if (!text) return
      const prev = tokens[tokens.length - 1]
      if (prev && prev.cls === cls) prev.text += text
      else tokens.push({ text, cls })
    }
    const blanksAt = (text: string, at: number) => {
      BLANKS.lastIndex = at
      return BLANKS.exec(text)![0]
    }
    const lead = blanksAt(line, 0)
    push(lead, "")
    let body = line.slice(lead.length)
    if (carried === null && (!body || body[0] === "#" || body[0] === "!")) {
      push(body, C.comment)
      out.push(tokens)
      continue
    }
    const continues = /\\*$/.exec(body)![0].length % 2 === 1
    if (continues) body = body.slice(0, -1)

    let part: PropertiesPart = carried ?? "key"
    let valueFrom = part === "value" ? tokens.length : -1
    let i = 0
    while (i < body.length) {
      const ch = body[i]!
      if (part === "separator") {
        const before = blanksAt(body, i)
        push(before, "")
        i += before.length
        // Split by a continuation before its `=`: the next line may still bring one.
        if (i === body.length && continues) break
        if (body[i] === "=" || body[i] === ":") {
          push(body[i]!, C.punct)
          const after = blanksAt(body, ++i)
          push(after, "")
          i += after.length
        }
        part = "value"
        valueFrom = tokens.length
      } else if (ch === "\\") {
        PROPERTY_ESCAPE.lastIndex = i
        const escape = PROPERTY_ESCAPE.exec(body)![0]
        push(escape, C.keyword)
        i += escape.length
      } else if (part === "key" && (ch === "=" || ch === ":" || ch === " " || ch === "\t" || ch === "\f")) {
        part = "separator"
      } else {
        push(ch, part === "key" ? C.property : C.string)
        i++
      }
    }
    // A value that is all on this line and plainly a flag or a number reads as one.
    const value = valueFrom >= 0 ? tokens.slice(valueFrom) : []
    if (!continues && !valueCarried && value.length === 1 && value[0]!.cls === C.string) {
      if (/^(?:true|false)$/.test(value[0]!.text)) value[0]!.cls = C.boolean
      else if (/^-?\d+(?:\.\d+)?$/.test(value[0]!.text)) value[0]!.cls = C.number
    }
    if (continues) push("\\", C.punct)
    valueCarried = continues && part === "value" && (valueCarried || value.length > 0)
    carried = continues ? part : null
    out.push(tokens)
  }
  return out
}
