# Variable Palette — FR / AC (MVP)

## Goal

Generate a canvas color guide from local COLOR variables: mode frame → path groups → color cards (fill = color, name, alias badge, HEX, rgba%).

## Functional requirements

- Single-select one local Variable Collection
- One mode frame per collection mode (named after the mode)
- Same group + card order in every mode frame (side-by-side alignment)
- Groups by variable path prefix (`a/b/c` → group `a/b`, label `c`)
- Card (210×157, radius 8): filled with the color; top = label + alias pill; bottom = `#HEX` + `rgba(r, g, b, N%)` right-aligned
- HEX follows the full alias chain (including other collections) to the final color for that mode
- Contrast ink: cream on dark fills, dark on light fills
- Alias pill shows direct alias target (link icon + name); hidden if value is raw
- Upsert via pluginData: add missing cards (even if HEX unresolved); remove deleted; drop empty groups; reorder to match
- Select an existing palette frame → update only that canvas; report up to date / added / removed
- Local COLOR only; no network

## Acceptance criteria

1. Given a collection with COLOR — When create — Then mode frames + groups + cards appear.
2. Given names like `color-card/border` — Then group `color-card`, card title `border`.
3. Given a COLOR alias — Then badge shows the aliased variable name; HEX/rgba show values for the selected mode.
4. Given re-run after new COLOR — Then only missing cards are added.
5. Given re-run after COLOR removed from the collection — Then its card is removed; empty groups disappear.
6. Given light and dark fills — Then text contrast remains readable.
7. Given Day + Night frames — Then the same variable sits at the same group/card position in both.
8. Given a selected palette frame — When update selected — Then only that canvas syncs; status says up to date or added/removed counts.

## Out of scope

Remote libraries; non-COLOR types; CSS export.
