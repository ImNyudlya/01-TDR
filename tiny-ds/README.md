# tiny-ds

Лёгкий каркас design system: **React + TypeScript + CSS** на Vite.

## Scripts

```bash
npm run dev          # local playground
npm run build        # typecheck + production build
npm run preview      # preview build
npm run test         # unit tests (Vitest)
npm run test:watch   # watch mode
npm run typecheck    # tsc -b
npm run lint         # oxlint
npm run tokens:apply # stdin/file → src/styles/figma/variables.css
npm run tokens:check # naming contract vs TDR Variables Export
```

## Structure

```
src/
  components/          # UI primitives
  styles/
    figma/
      palette.css      # _palette hex (until merged into plugin dump)
      variables.css    # drop-in from TDR Variables Export
    tokens.css         # type / space / radius (non-color)
    base.css
  App.tsx
scripts/
  apply-figma-css.mjs
  check-figma-css.mjs
```

Alias: `@/` → `src/`.

## Figma plugin format

Контракт и workflow — в [`promts.md`](./promts.md).

Кратко: экспорт плагина кладётся в `src/styles/figma/variables.css` без переименования токенов  
(`loudStatic` → `--…-loudstatic…`, не `loud-static`).

Тема: `html[data-theme="dark"]`. Компоненты читают semantic-токены (`--bg-lead-loud-enabled`, …).
