# TDR Variables Export — FR / AC (MVP)

## Цель

Экспорт локальных COLOR-переменных из одной или нескольких коллекций в CSS custom properties, чтобы semantic-alias и primitive/palette работали в одном файле.

## Functional requirements

- Читает локальные переменные типа COLOR из **выбранных** коллекций (мультивыбор)
- Генерирует CSS custom property на каждую переменную
- Экспортирует **все** modes каждой коллекции по их оригинальным именам
- Сливает одинаковые селекторы (`:root`, `[data-theme="…"]`) в один блок
- UI: чеклист коллекций + готовый CSS + «Скопировать»
- Alias-переменные → `var(--other-token)` (без разворачивания в hex)

## Зафиксированные решения

- Режимы: все modes. Селектор: `Light` (ci) → `:root`; иначе `[data-theme="{slug}"]` из оригинального имени mode.
- Имена переменных: `color/bg/surface` → `--color-bg-surface` (`/` → `-`, lowercase).
- Несколько коллекций: порядок выбора сохраняется (раньше → раньше в блоке); одинаковые `--имя` — побеждает последняя выбранная коллекция.
- Scope: только локальные коллекции и COLOR.
- Raw RGB(A) → `#RRGGBB` или `#RRGGBBAA` при alpha < 1.
- Сеть не используется; копирование через Clipboard API в UI.

## Acceptance criteria

1. Given файл с ≥1 локальной коллекцией — When плагин открыт — Then UI показывает чеклист коллекций, можно выбрать несколько.
2. Given выбраны palette + semantic с COLOR — When экспорт — Then в одном CSS есть и hex-примитивы, и `var(--…)` семантики; блоки с одним селектором слиты.
3. Given alias на другую COLOR — Then в CSS `var(--…)`, не hex.
4. Given «Скопировать» при непустом CSS — When клик — Then текст в буфере + feedback «Скопировано».
5. Given ничего не выбрано или нет COLOR — Then empty/error в UI, без падения.
6. Non-COLOR переменные не попадают в вывод.

## Out of scope

FLOAT/STRING/BOOLEAN; remote libraries; скачивание `.css`; Tokens Studio JSON; resolve alias → hex; кастомный маппинг селекторов.
