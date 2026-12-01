/**
 * TDR Variables Export — local COLOR variables → CSS custom properties.
 */

type CollectionInfo = { id: string; name: string };

type UiToPlugin =
  | { type: 'ready' }
  | { type: 'select-collections'; collectionIds: string[] };

type PluginToUi =
  | { type: 'collections'; collections: CollectionInfo[] }
  | { type: 'css'; css: string; warning?: string }
  | { type: 'error'; message: string };

figma.showUI(__html__, { width: 360, height: 520 });

function nameToCssVar(figmaName: string): string {
  const slug = figmaName
    .trim()
    .toLowerCase()
    .replace(/\//g, '-')
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9_-]/g, '-');
  return `--${slug}`;
}

function channelToHex(channel: number): string {
  const clamped = Math.round(Math.min(1, Math.max(0, channel)) * 255);
  return clamped.toString(16).padStart(2, '0');
}

function colorToHex(color: RGB | RGBA): string {
  const r = channelToHex(color.r);
  const g = channelToHex(color.g);
  const b = channelToHex(color.b);
  const a = 'a' in color ? color.a : 1;
  if (a < 1) {
    return `#${r}${g}${b}${channelToHex(a)}`;
  }
  return `#${r}${g}${b}`;
}

function isRgbValue(value: VariableValue): value is RGB | RGBA {
  return (
    typeof value === 'object' &&
    value !== null &&
    !('type' in value) &&
    'r' in value &&
    'g' in value &&
    'b' in value
  );
}

function isAliasValue(value: VariableValue): value is VariableAlias {
  return (
    typeof value === 'object' &&
    value !== null &&
    'type' in value &&
    value.type === 'VARIABLE_ALIAS'
  );
}

/** Slug for data-theme from the mode's original Figma name. */
function modeNameToThemeSlug(modeName: string): string {
  return modeName
    .trim()
    .toLowerCase()
    .replace(/\//g, '-')
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9_-]/g, '-');
}

/**
 * CSS selector for a mode: Light → :root; any other name → [data-theme="{slug}"].
 */
function modeToSelector(modeName: string): string {
  if (modeName.trim().toLowerCase() === 'light') {
    return ':root';
  }
  return `[data-theme="${modeNameToThemeSlug(modeName)}"]`;
}

function buildCssBlock(selector: string, declarations: string[]): string {
  if (declarations.length === 0) return '';
  return `${selector} {\n${declarations.join('\n')}\n}`;
}

async function valueToCss(
  value: VariableValue,
  variableById: Map<string, Variable>,
): Promise<string | null> {
  if (isAliasValue(value)) {
    const target = variableById.get(value.id);
    if (!target) {
      const remote = await figma.variables.getVariableByIdAsync(value.id);
      if (!remote) return null;
      return `var(${nameToCssVar(remote.name)})`;
    }
    return `var(${nameToCssVar(target.name)})`;
  }
  if (isRgbValue(value)) {
    return colorToHex(value);
  }
  return null;
}

/**
 * Export COLOR from one or more collections into a single CSS string.
 * Declarations with the same selector (e.g. :root) are merged so palette +
 * semantic tokens land in one block and aliases like var(--grey-100) resolve.
 */
async function exportCollectionsCss(collectionIds: string[]): Promise<PluginToUi> {
  const uniqueIds = [...new Set(collectionIds.filter(Boolean))];
  if (uniqueIds.length === 0) {
    return {
      type: 'error',
      message: 'Выберите хотя бы одну коллекцию.',
    };
  }

  const allCollections = await figma.variables.getLocalVariableCollectionsAsync();
  const selected = uniqueIds
    .map((id) => allCollections.find((c) => c.id === id))
    .filter((c): c is VariableCollection => Boolean(c));

  if (selected.length === 0) {
    return { type: 'error', message: 'Коллекции не найдены.' };
  }

  const allColor = await figma.variables.getLocalVariablesAsync('COLOR');
  const variableById = new Map(allColor.map((v) => [v.id, v]));

  const selectedIdSet = new Set(selected.map((c) => c.id));
  const variables = allColor.filter((v) => selectedIdSet.has(v.variableCollectionId));

  if (variables.length === 0) {
    return {
      type: 'error',
      message: 'В выбранных коллекциях нет локальных COLOR-переменных.',
    };
  }

  // selector → map(cssVar → declaration line) — later collections override same name
  const bySelector = new Map<string, Map<string, string>>();

  // Preserve user selection order: earlier collections first (primitives before semantic).
  for (const collection of selected) {
    if (collection.modes.length === 0) continue;

    const collectionVars = variables
      .filter((v) => v.variableCollectionId === collection.id)
      .sort((a, b) => a.name.localeCompare(b.name));

    for (const mode of collection.modes) {
      const selector = modeToSelector(mode.name);
      let decls = bySelector.get(selector);
      if (!decls) {
        decls = new Map();
        bySelector.set(selector, decls);
      }

      for (const variable of collectionVars) {
        const raw = variable.valuesByMode[mode.modeId];
        if (raw === undefined) continue;
        const cssValue = await valueToCss(raw, variableById);
        if (!cssValue) continue;
        const cssName = nameToCssVar(variable.name);
        decls.set(cssName, `  ${cssName}: ${cssValue};`);
      }
    }
  }

  // Prefer :root first, then other theme selectors alphabetically.
  const selectors = [...bySelector.keys()].sort((a, b) => {
    if (a === ':root') return -1;
    if (b === ':root') return 1;
    return a.localeCompare(b);
  });

  const blocks: string[] = [];
  for (const selector of selectors) {
    const decls = bySelector.get(selector);
    if (!decls || decls.size === 0) continue;
    const block = buildCssBlock(selector, [...decls.values()]);
    if (block) blocks.push(block);
  }

  if (blocks.length === 0) {
    return {
      type: 'error',
      message: 'Не удалось сформировать CSS: нет значений COLOR в режимах коллекций.',
    };
  }

  const missing = uniqueIds.length - selected.length;
  const warning =
    missing > 0
      ? `Часть коллекций не найдена (${missing}). Экспортировано: ${selected.map((c) => c.name).join(', ')}.`
      : undefined;

  return { type: 'css', css: blocks.join('\n\n') + '\n', warning };
}

async function sendCollections(): Promise<void> {
  try {
    const collections = await figma.variables.getLocalVariableCollectionsAsync();
    const payload: PluginToUi = {
      type: 'collections',
      collections: collections.map((c) => ({ id: c.id, name: c.name })),
    };
    figma.ui.postMessage(payload);

    if (collections.length === 0) {
      figma.ui.postMessage({
        type: 'error',
        message: 'В файле нет локальных коллекций переменных.',
      } satisfies PluginToUi);
    }
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'Не удалось загрузить коллекции.';
    figma.ui.postMessage({ type: 'error', message } satisfies PluginToUi);
  }
}

figma.ui.onmessage = async (msg: UiToPlugin) => {
  if (msg.type === 'ready') {
    await sendCollections();
    return;
  }

  if (msg.type === 'select-collections') {
    try {
      const cssPayload = await exportCollectionsCss(msg.collectionIds);
      figma.ui.postMessage(cssPayload);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Ошибка экспорта.';
      figma.ui.postMessage({ type: 'error', message } satisfies PluginToUi);
    }
  }
};
