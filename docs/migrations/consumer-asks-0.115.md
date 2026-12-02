# Behaviour to check in 0.115.0

No API was removed.

## Undo in text fields

Every text field keeps its own undo history (`useTextHistory`, exported for
fields of your own): LpInput, LpTextarea and everything built on them, and the
search, number, tag, colour, palette, code, rename and signature-name fields.

- Ctrl+Z / Cmd+Z undoes a word at a time; Ctrl+Shift+Z / Cmd+Shift+Z and
  Ctrl+Y redo; the browser's own Undo and Redo go through the same history.
- A value the page writes is a step of its own: the clear button, a taken
  suggestion, a mask reformatting, a form reset. The browser's undo lost
  those, and how it grouped keystrokes varied from field to field.
- A restored value reaches the field as an `input` event (`inputType`
  `historyUndo` / `historyRedo`), so v-model, masks and counters update.
- A test that pressed Ctrl+Z and expected the whole typed phrase to vanish
  at once now sees one word go per press.

## LpLogViewer: Python tracebacks

A Python traceback folds whole: frames, code over several lines, the `^^^` /
`~~~` markers, `...<n lines>...`, blank lines and chained tracebacks ("The
above exception was the direct cause…"), up to the exception's line, whatever
its class (`socket.gaierror: …`). A traceback after an unrelated line (an info
record) is an error entry of its own, shown shut by its exception line; after
the logger's own failure message it stays under that message.

## LpLogViewer: the time column

A row without a `time` keeps the time column's width when any row in the
stream has one, so a plain stderr line lines up with the timestamped ones
around it. A stream with no times at all draws no time column.

## Forms

- **`invalid`** is a prop on LpSwitch, LpCheckbox, LpCheckboxGroup,
  LpRadioGroup, LpSegmented, LpSlider, LpRangeSlider, LpTreeSelect,
  LpCodeDisplay and LpRepeater, so `v-bind="form.field(...)"` binds whole,
  as on LpInput.
- LpSwitch, LpCheckbox, LpSlider, LpRangeSlider and LpSegmented set
  `aria-invalid` when invalid; they only described the error before.

## LpTable

- **`canSelect(row)`**: a row it turns down shows a disabled tick and stays
  out of "select all", a sweep across the ticks and Ctrl+A.
- The ticks have accessible names ("Select every row", "Select this row";
  `labels.selectRow` is new).

## LpDatePicker, LpDateRangePicker

A pick that closes the picker waits ~180ms first, so the chosen day lights
before the panel leaves (at once under reduced motion or a stepped look). A
test that checked the popover closed straight after a click should wait for it.

## Attachments: refusals and `maxFiles`

LpTextarea (`attachments`), LpChatComposer and LpRichEditor's field with
`attachmentsPlugin` treat a refused file as LpDropzone does: a chip with the
reason drops into the field, shakes and falls out, and the reason is read
out (the shared `FileRefusals`; `labels.fileRefusals` is a new scope, and each
of the three takes `refusalLabels` and the `refusals` / `refused` parts).

- **`FileRejection.cause` has a third value, `"count"`**: a file with no room
  left under `maxFiles` is now refused and reported through `rejected`
  instead of being skipped in silence. A `switch` over `cause` needs the case.
- Full, the paperclip stays focusable with `aria-disabled="true"` (it was
  `disabled`), and its tip and name say the limit ("File limit reached: 10").
  A test that expected the button `disabled` should check `aria-disabled`.
- `maxFiles` is live. Lowered under the files already attached, none is
  dropped: the last ones get `data-over` on their chip ("Over the limit" in
  place of the size), it is announced, nothing more is taken, and
  LpChatComposer holds its send until enough are removed.
- LpTextarea with `attachments` and `counter`: the counter is inside the
  frame, on the paperclip's line at the bottom end, instead of under the field.
