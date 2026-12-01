import { describe, expect, test } from "bun:test"
import { isTrace, joinTraces, traceHead } from "../src/components/logTools"

const java = [
  "12:00:01 INFO server started",
  "12:00:02 ERROR request failed",
  "java.lang.IllegalStateException: no session",
  "\tat com.acme.Session.get(Session.java:41)",
  "\tat com.acme.Api.handle(Api.java:12)",
  "Caused by: java.io.IOException: closed",
  "\tat com.acme.Io.read(Io.java:7)",
  "\t... 12 more",
  "12:00:03 INFO next request",
].map((message) => ({ message }))

describe("joinTraces", () => {
  test("a Java trace, its exception line and its cause fold into the line that logged it", () => {
    const out = joinTraces(java)
    expect(out.map((e) => e.n)).toEqual([0, 1, 8])
    expect(out[1]!.line.message.split("\n")).toHaveLength(7)
    expect(out[1]!.line.level).toBe("error")
    expect(out[0]!.line.level).toBeUndefined()
  })

  test("a Python traceback ends with its exception line", () => {
    const out = joinTraces(
      [
        "job crashed",
        "Traceback (most recent call last):",
        '  File "app.py", line 3, in <module>',
        "    main()",
        '  File "app.py", line 2, in main',
        "    1 / 0",
        "ZeroDivisionError: division by zero",
        "job retried",
      ].map((message) => ({ message })),
    )
    expect(out.map((e) => e.n)).toEqual([0, 7])
    expect(out[0]!.line.message.endsWith("ZeroDivisionError: division by zero")).toBe(true)
  })

  test("Node frames fold; ordinary lines and other sources stay apart", () => {
    const out = joinTraces([
      { message: "TypeError: x is undefined", source: "web" },
      { message: "    at run (/app/a.js:1:2)", source: "web" },
      { message: "    at run (/app/b.js:1:2)", source: "db" },
      { message: "Error is not a word that folds on its own", source: "web" },
    ])
    expect(out.map((e) => e.n)).toEqual([0, 2, 3])
  })

  test("a line's own level wins", () => {
    const out = joinTraces([{ message: "boom", level: "warn" }, { message: "\tat a.B(C.java:1)" }])
    expect(out[0]!.line.level).toBe("warn")
  })
})

test("isTrace and traceHead read a folded message", () => {
  const { line } = joinTraces(java)[1]!
  expect(isTrace(line.message)).toBe(true)
  expect(isTrace("two\nplain lines")).toBe(false)
  expect(traceHead(line.message)).toEqual({ head: "12:00:02 ERROR request failed", more: 6 })
})
