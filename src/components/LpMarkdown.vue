<script lang="ts">
// The root class is merged with the consumer's (useMergedAttrs).
export default { inheritAttrs: false }

/** LpMarkdown's parts, for its `ui` prop, `lpConfig({ ui: { markdown } })` and `[data-part]` CSS. */
export type MarkdownPart = "root" | "paragraph" | "heading" | "list" | "item" | "quote" | "code" | "inlineCode" | "link" | "mention" | "rule" | "caret" | "table" | "cell"

/** What the `#link` slot gets. */
export interface MarkdownLinkSlot {
  /** The address as written (already checked by `safeHref`; null when it is not safe to follow). */
  href: string | null
  /** The link's words, without marks. */
  text: string
  /** A bare URL or `<url>` rather than `[words](url)`. */
  auto: boolean
}

/** What the `#mention` slot gets. */
export interface MarkdownMentionSlot {
  /** The mention as written ("@bob", "<@123>"). */
  text: string
}

/** What the `#code` slot gets: a fenced block. */
export interface MarkdownCodeSlot {
  code: string
  /** The fence's language, lower-cased, as written ("typescript"); "" without one. */
  lang: string
  /** The closing fence has not arrived yet (streaming). */
  open: boolean
}
</script>

<script setup lang="ts">
/*
 * Markdown for chat text, safe to feed while it streams in: an assistant's
 * answer drawn as it arrives, a message from history, a short help text.
 *
 *   <LpMarkdown :text="answer" :streaming="!finished" />
 *   <LpMarkdown :text="message">
 *     <template #mention="{ text }"><LpPersonChip :name="text.slice(1)" /></template>
 *     <template #link="{ href, text }"><RouterLink :to="href">{{ text }}</RouterLink></template>
 *   </LpMarkdown>
 *
 * - Paragraphs, headings, lists (nested), quotes, fenced code, rules; bold,
 *   italic, struck, inline code, links, bare URLs and @mentions. No HTML: the
 *   text is drawn as text, so nothing in it can become markup, and a link
 *   that is not http(s), mailto, tel or a path is drawn as its words only.
 * - `streaming`: the end of a text still arriving is read as meant (a fence
 *   not yet closed is a code block, `**bol` is already bold, a half-written
 *   link shows its words), a caret blinks after the last word, and each new
 *   block fades in. The same text, finished, reads as Markdown does.
 * - `#` is drawn as h3 by default (`headingLevel`): a message is part of a
 *   page, and h1 and h2 belong to the page. Deeper ones follow, down to h6.
 * - Code blocks are LpCodeBlock (highlighted when the kit knows the language,
 *   with a copy button); `#code` draws them yourself.
 * - `#link` and `#mention` draw links and mentions your way (a router link,
 *   a person's chip); `mention` sets what a mention looks like.
 */
import { computed, h, TransitionGroup, useSlots, type VNodeChild } from "vue"
import { useMergedAttrs } from "../composables/useMergedClass"
import { useUi, type UiOverrides } from "../composables/useUi"
import LpCodeBlock from "./LpCodeBlock.vue"
import type { Unchecked } from "./unchecked"
import { codeLangOf, DEFAULT_MENTION, inlineText, parseMarkdown, safeHref, type MdBlock, type MdInline } from "./markdown"

const props = withDefaults(
  defineProps<{
    /** The Markdown source. */
    text: string
    /** The text is still arriving: read its end as meant, show the caret, fade new blocks in. */
    streaming?: boolean
    /** The element `#` is drawn as: 1..6, 3 by default; deeper headings follow, capped at h6. */
    headingLevel?: number
    /** A single line break inside a paragraph breaks the line (chat). Off, it is a space (documents). */
    breaks?: boolean
    /** What a mention looks like, matched where a word starts. False: no mentions. Default `@name`. */
    mention?: Unchecked<RegExp | false>
    /** `__words__` underlines, as Discord writes it, instead of bold. */
    underline?: boolean
    /** Where links open. Default a new tab for addresses with a scheme, the same tab for paths. */
    linkTarget?: "_blank" | "_self"
    /**
     * Classes for the parts: root, paragraph, heading, list, item, quote, code
     * (a fenced block's frame), inlineCode, link, mention, rule, caret.
     */
    ui?: UiOverrides<MarkdownPart>
  }>(),
  { streaming: false, headingLevel: 3, breaks: true, mention: undefined, linkTarget: undefined },
)

defineSlots<{
  link?: (props: MarkdownLinkSlot) => VNodeChild
  mention?: (props: MarkdownMentionSlot) => VNodeChild
  code?: (props: MarkdownCodeSlot) => VNodeChild
}>()
const slots = useSlots()

const blocks = computed(() =>
  parseMarkdown(props.text, { streaming: props.streaming, breaks: props.breaks, mention: props.mention === undefined ? DEFAULT_MENTION : props.mention, underline: props.underline }),
)

const ui = useUi<MarkdownPart>(
  "markdown",
  () => ({
    root: "lp-markdown min-w-0 text-sm leading-6 text-ink [overflow-wrap:anywhere]",
    paragraph: "my-2 first:mt-0 last:mb-0",
    heading: "mb-1 mt-4 font-semibold text-ink first:mt-0 last:mb-0",
    list: "my-2 ps-5 first:mt-0 last:mb-0",
    item: "my-0.5 ps-0.5",
    quote: "my-2 border-s-2 border-line-strong ps-3 text-muted-strong first:mt-0 last:mb-0",
    code: "my-2 first:mt-0 last:mb-0",
    inlineCode: "rounded-inner bg-ink/[0.06] px-1 py-px font-mono text-[0.9em]",
    link: "text-brand underline decoration-brand/40 underline-offset-2 transition-colors duration-(--duration-fast) hover:decoration-brand",
    mention: "rounded-inner bg-brand-soft px-1 font-medium text-brand",
    rule: "my-4 border-line",
    table: "my-2 block max-w-full overflow-x-auto first:mt-0 last:mb-0 [&_table]:w-full [&_table]:border-collapse",
    cell: "border border-line px-2.5 py-1.5 align-top",
    caret: "lp-md-caret ms-0.5 inline-block h-[1.1em] w-[0.45em] translate-y-[0.2em] rounded-[1px] bg-current opacity-70",
  }),
  () => props.ui,
)
const { class: rootClass, attrs: rest } = useMergedAttrs(() => ui.value.root)

const HEADING_SIZE = ["text-lg", "text-base", "text-sm", "text-sm", "text-xs", "text-xs"]

function renderInline(nodes: readonly MdInline[]): VNodeChild[] {
  return nodes.map((n) => {
    switch (n.t) {
      case "text":
        return n.v
      case "br":
        return h("br")
      case "strong":
        return h("strong", { class: "font-semibold" }, renderInline(n.c))
      case "em":
        return h("em", renderInline(n.c))
      case "del":
        return h("del", { class: "text-muted" }, renderInline(n.c))
      case "u":
        return h("u", { class: "underline-offset-2" }, renderInline(n.c))
      case "code":
        return h("code", { class: ui.value.inlineCode, "data-part": "inlineCode" }, n.v)
      case "mention":
        return slots.mention ? slots.mention({ text: n.v }) : h("span", { class: ui.value.mention, "data-part": "mention" }, n.v)
      case "link": {
        const href = safeHref(n.href)
        const text = inlineText(n.c)
        if (slots.link) return slots.link({ href, text, auto: !!n.auto })
        if (!href) return h("span", renderInline(n.c))
        const external = /^[a-z][a-z0-9+.-]*:/i.test(href)
        const target = props.linkTarget ?? (external ? "_blank" : undefined)
        return h(
          "a",
          { href, target, rel: target === "_blank" ? "noopener noreferrer" : undefined, class: ui.value.link, "data-part": "link" },
          renderInline(n.c),
        )
      }
    }
  })
}

/* The caret goes after the last words of the last block that has words, while the text streams. */
const caret = () => h("span", { class: ui.value.caret, "data-part": "caret", "data-lp-progress": "", "aria-hidden": "true" })

function renderBlocks(list: readonly MdBlock[], last: boolean): VNodeChild[] {
  return list.map((b, i) => renderBlock(b, last && i === list.length - 1, i))
}

function renderBlock(b: MdBlock, last: boolean, key: number): VNodeChild {
  const withCaret = (children: VNodeChild[]) => (last && props.streaming ? [...children, caret()] : children)
  switch (b.t) {
    case "p":
      return h("p", { key, class: ui.value.paragraph, "data-part": "paragraph" }, withCaret(renderInline(b.c)))
    case "h": {
      const level = Math.min(6, Math.max(1, Math.round(props.headingLevel)) + b.level - 1)
      return h(`h${level}`, { key, class: [ui.value.heading, HEADING_SIZE[b.level - 1]], "data-part": "heading", "data-level": b.level }, withCaret(renderInline(b.c)))
    }
    case "hr":
      return h("hr", { key, class: ui.value.rule, "data-part": "rule" })
    case "table": {
      const cell = (tag: "th" | "td", content: MdInline[], i: number) =>
        h(tag, { class: [ui.value.cell, tag === "th" ? "font-semibold text-ink bg-surface-soft" : "", b.align[i] === "center" ? "text-center" : b.align[i] === "right" ? "text-right" : "text-left"], "data-part": "cell" }, renderInline(content))
      return h("div", { key, class: ui.value.table, "data-part": "table" }, [
        h("table", [
          h("thead", [h("tr", b.head.map((c, i) => cell("th", c, i)))]),
          h("tbody", b.rows.map((row, r) => h("tr", { key: r }, row.map((c, i) => cell("td", c, i))))),
        ]),
      ])
    }
    case "quote":
      return h("blockquote", { key, class: ui.value.quote, "data-part": "quote" }, renderBlocks(b.c, last))
    case "list":
      return h(
        b.ordered ? "ol" : "ul",
        { key, class: [ui.value.list, b.ordered ? "list-decimal" : "list-disc"], start: b.ordered && b.start !== 1 ? b.start : undefined, "data-part": "list" },
        b.items.map((item, k) =>
          h(
            "li",
            { key: k, class: [ui.value.item, b.tight ? "[&>p]:my-0" : ""], "data-part": "item" },
            renderBlocks(item, last && k === b.items.length - 1),
          ),
        ),
      )
    case "code":
      return h(
        "div",
        { key, class: ui.value.code, "data-part": "code", "data-open": b.open ? "" : undefined },
        slots.code
          ? slots.code({ code: b.v, lang: b.lang, open: b.open })
          : h(LpCodeBlock, { modelValue: b.v, lang: codeLangOf(b.lang) ?? "plain", copyable: !b.open, title: codeLangOf(b.lang) ? undefined : b.lang || undefined }),
      )
  }
}

const Body = () =>
  h(
    TransitionGroup,
    {
      enterActiveClass: "transition-[opacity,translate] duration-(--duration-medium) ease-(--ease-emphasized) motion-reduce:transition-none",
      enterFromClass: props.streaming ? "translate-y-1 opacity-0" : "",
    },
    () => renderBlocks(blocks.value, true),
  )
</script>

<template>
  <div v-bind="rest" :class="rootClass" :data-streaming="streaming ? '' : undefined" :aria-busy="streaming ? 'true' : undefined" data-lp-markdown data-part="root">
    <Body />
  </div>
</template>

<style>
.lp-md-caret {
  animation: lp-md-caret 1s steps(2, jump-none) infinite;
}
@keyframes lp-md-caret {
  50% {
    opacity: 0;
  }
}
@media (prefers-reduced-motion: reduce) {
  .lp-md-caret {
    animation: none;
  }
}
</style>
