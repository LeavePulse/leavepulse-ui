import { expect, test } from "bun:test"
import { layered } from "../scripts/kitSfc"
import { joinRoot } from "../src/composables/useMergedClass"

const flat = (css: string) => layered(css).replace(/\s+/g, "")
const ORDER = "@layerproperties,theme,base,components,utilities;"

test("a component's rules go under the utilities, a transition's stay over them", () => {
  expect(flat(".a{x:1}.r-enter-active{y:1}.b{z:1}")).toBe(`${ORDER}@layercomponents{.a{x:1}}.r-enter-active{y:1}@layercomponents{.b{z:1}}`)
  expect(flat("@media (x){.a{x:1}.r-move{y:1}}")).toBe(`${ORDER}@media(x){.r-move{y:1}}@layercomponents{@media(x){.a{x:1}}}`)
  expect(flat("@keyframes k{to{x:1}}")).toBe("@keyframesk{to{x:1}}")
})

test("a rule marked as over utilities stays where it is, one with a layer of its own keeps it", () => {
  expect(flat("/* over utilities: a sheet */\n.a{x:1}.b{y:1}")).toBe(`${ORDER}.a{x:1}@layercomponents{.b{y:1}}`)
  expect(flat("/*\n * over utilities: a longer note\n */\n.a{x:1}.b{y:1}")).toBe(`${ORDER}.a{x:1}@layercomponents{.b{y:1}}`)
  expect(flat("@layer base{.a{x:1}}")).toBe(`${ORDER}@layerbase{.a{x:1}}`)
})

test("a root's own classes are left as they are when nothing of the app's is given", () => {
  expect(joinRoot("p-2 text-ink", "shrink-0")).toBe("p-2 text-ink")
})
