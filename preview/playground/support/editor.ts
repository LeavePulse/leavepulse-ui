// Shared by the preview entries that came from editor.ts.
import { defineNodeBlock } from "../../../src/editor"
import StepBlock from "../editor/StepBlock.vue"
import avatarSample from "../../assets/avatar-sample.png"

export const stepPlugin = defineNodeBlock({
  name: "steps",
  component: StepBlock,
  attrs: { done: 2, total: 5 },
  block: { label: "Progress", description: "A counter the team ticks off", icon: "lucide:gauge", group: "custom", keywords: ["steps", "progress"] },
})

export const people = [
  { id: "1", label: "Ann", description: "Moderator" },
  { id: "2", label: "Ben", description: "Support" },
  { id: "3", label: "Cleo", description: "Event host" },
]

export const channels = [
  { id: "10", label: "rules", icon: "lucide:hash" },
  { id: "11", label: "gate-1", icon: "lucide:volume-2" },
]

export const matching = <T extends { label: string }>(rows: T[], query: string) => rows.filter((row) => row.label.toLowerCase().includes(query.toLowerCase()))

export const sample = {
  type: "doc",
  content: [
    { type: "heading", attrs: { level: 1 }, content: [{ type: "text", text: "Moderator handbook" }] },
    { type: "paragraph", content: [{ type: "text", text: "Type " }, { type: "text", marks: [{ type: "code" }], text: "/" }, { type: "text", text: " on an empty line for blocks, select text for formatting, drag a block by its handle." }] },
    { type: "callout", attrs: { tone: "warning" }, content: [{ type: "paragraph", content: [{ type: "text", marks: [{ type: "bold" }], text: "Never" }, { type: "text", text: " hand out a mute without a reason in the log." }] }] },
    { type: "image", attrs: { src: avatarSample, alt: "Mentor", width: 28, align: "wrapRight", caption: "Your mentor for the first week" } },
    { type: "paragraph", content: [{ type: "text", text: "The picture floats to the right and this text runs around it. Hover it to pick another placement, drag its edge to resize, click under it to edit the caption." }] },
    { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "First shift" }] },
    { type: "taskList", content: [
      { type: "taskItem", attrs: { checked: true }, content: [{ type: "paragraph", content: [{ type: "text", text: "Read the rules" }] }] },
      { type: "taskItem", attrs: { checked: false }, content: [{ type: "paragraph", content: [{ type: "text", text: "Sit in a gate with a mentor" }] }] },
    ] },
    { type: "steps", attrs: { done: 2, total: 5 } },
    { type: "columns", content: [
      { type: "column", content: [{ type: "heading", attrs: { level: 3 }, content: [{ type: "text", text: "Day" }] }, { type: "paragraph", content: [{ type: "text", text: "Gates and voice rooms, two people on duty." }] }] },
      { type: "column", content: [{ type: "heading", attrs: { level: 3 }, content: [{ type: "text", text: "Night" }] }, { type: "paragraph", content: [{ type: "text", text: "One gate, the rest on call." }] }] },
    ] },
    { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Sanctions" }] },
    { type: "table", content: [
      { type: "tableRow", content: [
        { type: "tableHeader", content: [{ type: "paragraph", content: [{ type: "text", text: "Rule" }] }] },
        { type: "tableHeader", content: [{ type: "paragraph", content: [{ type: "text", text: "First time" }] }] },
      ] },
      { type: "tableRow", content: [
        { type: "tableCell", content: [{ type: "paragraph", content: [{ type: "text", text: "Spam" }] }] },
        { type: "tableCell", content: [{ type: "paragraph", content: [{ type: "text", text: "Warning" }] }] },
      ] },
    ] },
  ],
}
