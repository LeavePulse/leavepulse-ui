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
