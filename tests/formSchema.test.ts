import { describe, expect, test } from "bun:test"
import { nextTick } from "vue"
import { schemaErrors, useForm, type StandardSchema } from "../src/composables/useForm"

/* A hand-rolled Standard Schema, as zod or valibot would present one. */
const serverSchema: StandardSchema = {
  "~standard": {
    version: 1,
    validate: (value) => {
      const v = value as { name: string; port: number; slots: { max: number } }
      const issues: { message: string; path?: (string | { key: string })[] }[] = []
      if (!v.name) issues.push({ message: "Name is required", path: ["name"] })
      if (v.port < 1024) issues.push({ message: "Port must be 1024 or higher", path: [{ key: "port" }] })
      if (v.slots.max > 500) issues.push({ message: "At most 500 slots", path: ["slots", "max"] })
      if (v.name === "admin" && v.port === 25565) issues.push({ message: "That pair is reserved" })
      return issues.length ? { issues } : { value }
    },
  },
}

describe("useForm with a Standard Schema", () => {
  test("schemaErrors files issues under their path's first key, and pathless ones under form", async () => {
    expect(await schemaErrors(serverSchema, { name: "", port: 80, slots: { max: 900 } })).toEqual({
      name: "Name is required",
      port: "Port must be 1024 or higher",
      slots: "At most 500 slots",
    })
    expect(await schemaErrors(serverSchema, { name: "admin", port: 25565, slots: { max: 10 } })).toEqual({ form: "That pair is reserved" })
  })

  test("a submit runs the schema and blocks an invalid form; a touched field sees only its own issue", async () => {
    const form = useForm({ initial: { name: "", port: 80, slots: { max: 10 } }, schema: serverSchema })
    let sent = false
    await form.handleSubmit(() => (sent = true))()
    expect(sent).toBe(false)
    expect(form.errors.value).toMatchObject({ name: "Name is required", port: "Port must be 1024 or higher" })

    const fresh = useForm({ initial: { name: "", port: 80, slots: { max: 10 } }, schema: serverSchema })
    expect(await fresh.validate("port")).toBe(false)
    expect(fresh.errors.value).toEqual({ port: "Port must be 1024 or higher" })

    form.set("name", "survival")
    form.set("port", 25565)
    await nextTick()
    await new Promise((r) => setTimeout(r, 0))
    await form.handleSubmit(() => (sent = true))()
    expect(sent).toBe(true)
  })
})

test("a full validate runs the schema once, not once per field", async () => {
  let runs = 0
  const counting: StandardSchema = { "~standard": { version: 1, validate: (value) => (runs++, { value }) } }
  const form = useForm({ initial: { a: "", b: "", c: "" }, schema: counting })
  await form.validate()
  expect(runs).toBe(1)
})
