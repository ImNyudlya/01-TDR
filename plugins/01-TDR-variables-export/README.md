# TDR Variables Export

Figma-плагин: экспорт локальных **COLOR**-переменных выбранной коллекции в CSS custom properties.

## Что делает

- Читает локальные COLOR из **одной или нескольких** коллекций (palette + semantic)
- Имена: `color/bg/surface` → `--color-bg-surface`
- Все modes по оригинальному имени: `Light` → `:root`, остальные → `[data-theme="{имя}"]`
- Одинаковые селекторы сливаются в один блок — alias вроде `var(--grey-100)` резолвятся, если primitive тоже выбран
- Alias → `var(--other-token)`
- UI: чеклист коллекций + готовый CSS + «Скопировать»

## Install (Figma Desktop)

1. **Plugins → Development → Import plugin from manifest…**
2. Выберите `manifest.json` в этой папке
3. Запуск: **Plugins → Development → TDR Variables Export**

Имена modes берутся из Figma как есть (не нужен фиксированный Light/Dark).

## Develop

```bash
npm install
npm run build
# или: npm run watch
```

После правок `code.ts` пересоберите, чтобы обновить `code.js`.

Подробные FR/AC — в [`prompts.md`](./prompts.md).
