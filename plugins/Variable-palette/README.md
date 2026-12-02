# Variable Palette

Figma plugin that builds a **canvas color guide** from any local COLOR variable collection.

Works with whatever collections and mode names exist in the file — no fixed naming scheme.

## What you get

- Pick one collection and any of its modes (one / several / all)
- One frame per selected mode
- Groups by path prefix, then color cards
- Cards: color fill bound to the variable, short name, alias badge, `#HEX`, `rgba(…, N%)`
- Re-run syncs cards: adds missing, removes deleted variables

## Install (Figma Desktop)

1. **Plugins → Development → Import plugin from manifest…**
2. Select `manifest.json` in this folder
3. Run **Plugins → Development → Variable Palette**

## Develop

```bash
npm install
npm run build
# or: npm run watch
```

Rebuild after editing `code.ts` so `code.js` updates.

See [`prompts.md`](./prompts.md) for FR/AC.
