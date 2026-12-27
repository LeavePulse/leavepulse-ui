import { describe, expect, test } from "bun:test"
import { isTtml, parseLyrics } from "../src/composables/lyricText"
import { parseTtml, ttmlTime } from "../src/composables/lyricTtml"

const SONG = `<?xml version="1.0"?>
<tt xmlns="http://www.w3.org/ns/ttml" xmlns:ttm="http://www.w3.org/ns/ttml#metadata" xmlns:itunes="x">
<head><metadata><ttm:agent type="person" xml:id="v1"><ttm:name type="full">Ada</ttm:name></ttm:agent><ttm:agent type="person" xml:id="v2"/><ttm:agent type="group" xml:id="v1000"/>
<translations><translation xml:lang="de"><text for="L2">Zwei &amp; drei</text></translation></translations></metadata></head>
<body><div begin="1.0" end="20.0">
<p begin="1.0" end="4.5" ttm:agent="v1" itunes:key="L1"><span begin="1.0" end="1.5">Ev</span><span begin="1.5" end="2.0">ery</span> <span begin="2.0" end="4.0">word</span><span ttm:role="x-bg"><span begin="3.5" end="4.0">oh</span> <span begin="4.0" end="5.0">yes</span></span><span ttm:role="x-translation" xml:lang="en">All words</span><span ttm:role="x-roman">evri</span></p>
<p begin="0:06.0" end="0:08.0" ttm:agent="v2" itunes:key="L2">Two &lt;b&gt; three</p>
<p begin="9s" end="11s" ttm:agent="v1000">All</p>
</div></body></tt>`

describe("TTML", () => {
  const [one, two, all] = parseTtml(SONG)
  test("words, syllables and their times", () => {
    expect(one).toMatchObject({ text: "Every word", start: 1, end: 4.5, voice: "Ada" })
    expect(one!.words!.map((w) => [w.text, w.start, w.end])).toEqual([["Every", 1, 2], ["word", 2, 4]])
    expect(one!.words![0]!.syllables).toHaveLength(2)
  })
  test("backing, translations and another alphabet stand beside the line", () => {
    expect(one!.backing).toMatchObject([{ text: "oh yes", start: 3.5, end: 5 }])
    expect(one!.translations).toEqual({ en: "All words" })
    expect(one!.roman).toBe("evri")
    expect(two!.translations).toEqual({ de: "Zwei & drei" })
  })
  test("a line without words, voices by id, a group without a side; markup stays text", () => {
    expect(two).toMatchObject({ text: "Two <b> three", start: 6, end: 8, voice: "v2" })
    expect(two!.words).toBeUndefined()
    expect(all!.voice).toBeUndefined()
  })
  test("times in every form", () => {
    expect(["12.5", "12.5s", "500ms", "1:02.5", "01:02:03", "x", "-3", undefined].map(ttmlTime)).toEqual([12.5, 12.5, 0.5, 62.5, 3723, undefined, undefined, undefined])
  })
  test("a broken file gives what can be read and never throws", () => {
    expect(parseTtml(`<tt><body><p begin="1"><span begin="1">Cut`).map((l) => l.text)).toEqual(["Cut"])
    for (const text of ["<tt", "<tt></p></tt>", "<tt><p begin='zz' end='-'>&#x0;&#9999999;a</p>", "<tt><!DOCTYPE x [<!ENTITY a 'b'>]><p>&a;</p>"]) expect(() => parseTtml(text)).not.toThrow()
  })
  test("is told from LRC, which the light parser keeps to", () => {
    expect([SONG, "<tt>", "[00:01.00]<00:01.00>a", "<tough> words"].map(isTtml)).toEqual([true, true, false, false])
    expect(parseLyrics(SONG)).toEqual([])
  })
})
