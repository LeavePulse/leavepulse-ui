import { reactive } from "vue"
import { LpAddressInput, LpButton, LpFormField, LpIcon, LpInput, LpSwitch } from "../../../../src"
import type { EntryDef } from "../shared"

export default {
  name: "AddressInput",
  description:
    "Postal address form with live suggestions on the street and city fields, plus a map to drop a pin when typing won't do.\n\n- Map: the picked point is reverse-geocoded back into the fields; the picker is loaded on demand, so forms that never open the map don't pay for it.\n- Model: v-model is { line, city, postalCode, country, lat, lon }.\n- Replaceable: the geocoder (`provider`), the tile server (`tiles`) and the map itself (the `map` slot).\n- Inside an LpFormField the field's label names the whole group, its error describes it, and its invalid/disabled states reach every part; `invalid` does the same on its own.",
  components: { LpAddressInput, LpFormField, LpSwitch, LpInput, LpButton, LpIcon },
  state: () =>
    reactive({ value: { line: "", city: "", postalCode: "", country: "" }, broken: false, locked: false }),
  template: `<div class="flex w-full max-w-xl flex-col gap-3">
  <div class="flex gap-6">
    <LpSwitch v-model="broken" label="Field error" />
    <LpSwitch v-model="locked" label="Field disabled" />
  </div>
  <LpFormField label="Delivery address" :error="broken ? 'We do not deliver there yet.' : undefined" :disabled="locked">
    <LpAddressInput v-model="value" second-line />
  </LpFormField>
  <p class="text-xs text-muted">{{ JSON.stringify(value) }}</p>
</div>`,
  thumb: `<div class="flex w-64 flex-col gap-2">
  <div class="flex gap-2">
    <LpInput model-value="Karlova 12" icon="lucide:map-pin" class="min-w-0 flex-1" />
    <LpButton variant="outline" square aria-label="Pick on a map"><LpIcon name="lucide:map" :size="16" /></LpButton>
  </div>
  <div class="flex gap-2">
    <LpInput model-value="Prague" class="min-w-0 flex-1" />
    <LpInput model-value="110 00" class="w-24" />
  </div>
</div>`,
} satisfies EntryDef
