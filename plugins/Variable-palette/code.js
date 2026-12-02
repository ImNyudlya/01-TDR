"use strict";
/**
 * Variable Palette — canvas color guide from any local COLOR variable collection.
 * Layout: one frame per selected mode → path groups → color cards.
 */
const PLUGIN_META_KEY = 'variable-palette';
const MODE_ID_KEY = 'modeId';
const GROUP_KEY = 'groupKey';
const VARIABLE_ID_KEY = 'variableId';
const COLOR_SNAPSHOT_KEY = 'colorSnapshot';
const META_VERSION = 7;
const CARD_WIDTH = 210;
const CARD_HEIGHT = 157;
const CARD_GAP = 16;
const CARD_ROW_GAP = 24;
const GROUP_GAP = 16;
const MODE_GAP = 36;
const CONTENT_WIDTH = 1340;
const COLOR_CREAM = { r: 251 / 255, g: 248 / 255, b: 243 / 255 };
const COLOR_INK = { r: 23 / 255, g: 43 / 255, b: 77 / 255 };
const COLOR_PAGE_BG = { r: 251 / 255, g: 248 / 255, b: 243 / 255 };
figma.showUI(__html__, { width: 400, height: 760 });
function isRgbValue(value) {
    return (typeof value === 'object' &&
        value !== null &&
        !('type' in value) &&
        'r' in value &&
        'g' in value &&
        'b' in value);
}
function isAliasValue(value) {
    return (typeof value === 'object' &&
        value !== null &&
        'type' in value &&
        value.type === 'VARIABLE_ALIAS');
}
/** Alias + separate opacity (e.g. glass/background → color/black-l/03 @ 30%). */
function isComposedColorValue(value) {
    return (typeof value === 'object' &&
        value !== null &&
        !('type' in value) &&
        'color' in value &&
        'opacity' in value);
}
function colorAliasFromValue(value) {
    if (isAliasValue(value))
        return value;
    if (isComposedColorValue(value) && isAliasValue(value.color))
        return value.color;
    return null;
}
function channelToHex(channel) {
    const clamped = Math.round(Math.min(1, Math.max(0, channel)) * 255);
    return clamped.toString(16).padStart(2, '0').toUpperCase();
}
function toRgba(color) {
    return {
        r: color.r,
        g: color.g,
        b: color.b,
        a: 'a' in color ? color.a : 1,
    };
}
function colorToHex(color) {
    return `#${channelToHex(color.r)}${channelToHex(color.g)}${channelToHex(color.b)}`;
}
/** Reference format: rgba(179, 179, 179, 100%) */
function colorToRgbaCss(color) {
    const r = Math.round(Math.min(1, Math.max(0, color.r)) * 255);
    const g = Math.round(Math.min(1, Math.max(0, color.g)) * 255);
    const b = Math.round(Math.min(1, Math.max(0, color.b)) * 255);
    const pct = Math.round(Math.min(1, Math.max(0, color.a)) * 100);
    return `rgba(${r}, ${g}, ${b}, ${pct}%)`;
}
/** Stable card color fingerprint including alpha. */
function colorSnapshot(color) {
    const a = Math.round(Math.min(1, Math.max(0, color.a)) * 100) / 100;
    return `${colorToHex(color)}|${a}`;
}
function readCardColorSnapshot(card) {
    const stored = card.getPluginData(COLOR_SNAPSHOT_KEY);
    if (stored)
        return stored;
    const colorFrame = findDirectChildFrame(card, 'color-frame');
    if (!colorFrame)
        return '';
    const texts = colorFrame.children.filter((c) => c.type === 'TEXT');
    const hex = texts[0]?.characters ?? '';
    const rgba = texts[1]?.characters ?? '';
    if (!hex || hex === '—')
        return '';
    const match = rgba.match(/,\s*(\d+)%\s*\)/);
    const a = match ? Number(match[1]) / 100 : 1;
    return `${hex}|${a}`;
}
function writeCardColorSnapshot(card, color) {
    if (!color) {
        card.setPluginData(COLOR_SNAPSHOT_KEY, '');
        return;
    }
    card.setPluginData(COLOR_SNAPSHOT_KEY, colorSnapshot(color));
}
function relativeLuminance(color) {
    const lin = (c) => c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    return 0.2126 * lin(color.r) + 0.7152 * lin(color.g) + 0.0722 * lin(color.b);
}
/** Light text on dark/mid fills; dark text on light fills. */
function contrastInk(color) {
    // Composite over white for translucent fills.
    const a = color.a;
    const composited = {
        r: color.r * a + (1 - a),
        g: color.g * a + (1 - a),
        b: color.b * a + (1 - a),
    };
    return relativeLuminance(composited) < 0.55 ? COLOR_CREAM : COLOR_INK;
}
/** Text/icon color that sits on contrastInk(color). */
function onContrastInk(ink) {
    return relativeLuminance(ink) < 0.55 ? COLOR_CREAM : COLOR_INK;
}
function splitVariableName(name) {
    const i = name.lastIndexOf('/');
    if (i <= 0)
        return { group: name, label: name };
    return { group: name.slice(0, i), label: name.slice(i + 1) };
}
function parseRootMeta(raw) {
    if (!raw)
        return null;
    try {
        const data = JSON.parse(raw);
        if (data && typeof data.collectionId === 'string')
            return data;
    }
    catch {
        /* ignore */
    }
    return null;
}
function getRootMeta(node) {
    if (!('getPluginData' in node))
        return null;
    return parseRootMeta(node.getPluginData(PLUGIN_META_KEY));
}
function setRootMeta(node, collectionId, modeId) {
    node.setPluginData(PLUGIN_META_KEY, JSON.stringify({ collectionId, modeId, version: META_VERSION }));
}
const YIELD_EVERY = 20;
function yieldToMain() {
    return new Promise((resolve) => {
        setTimeout(resolve, 0);
    });
}
function reportProgress(message) {
    figma.ui.postMessage({ type: 'progress', message });
}
function modeBucket(name) {
    const n = name.trim().toLowerCase();
    if (n === 'light' ||
        n === 'day' ||
        n === 'day mode' ||
        n.includes('light') ||
        n.includes('day')) {
        return 'light';
    }
    if (n === 'dark' ||
        n === 'night' ||
        n === 'night mode' ||
        n.includes('dark') ||
        n.includes('night')) {
        return 'dark';
    }
    return 'other';
}
/**
 * Map a mode from the selected collection onto another collection for alias reads.
 * exact name → light/dark bucket → same index → sole mode on the target.
 * Never picks an arbitrary multi-mode fallback (that caused Light values in Night).
 */
function mapModeId(source, sourceModeId, target) {
    const sourceMode = source.modes.find((m) => m.modeId === sourceModeId);
    if (!sourceMode)
        return null;
    const exact = target.modes.find((m) => m.name.trim().toLowerCase() === sourceMode.name.trim().toLowerCase());
    if (exact)
        return exact.modeId;
    const bucket = modeBucket(sourceMode.name);
    if (bucket !== 'other') {
        const byBucket = target.modes.find((m) => modeBucket(m.name) === bucket);
        if (byBucket)
            return byBucket.modeId;
    }
    const index = source.modes.findIndex((m) => m.modeId === sourceModeId);
    if (index >= 0 && index < target.modes.length) {
        return target.modes[index].modeId;
    }
    // Brand-like collections often have one mode (e.g. t2card) — safe to use for any theme.
    if (target.modes.length === 1) {
        return target.modes[0].modeId;
    }
    return null;
}
async function ensureCollection(collectionId, ctx) {
    const cached = ctx.collectionById.get(collectionId);
    if (cached)
        return cached;
    const remote = await figma.variables.getVariableCollectionByIdAsync(collectionId);
    if (remote)
        ctx.collectionById.set(remote.id, remote);
    return remote;
}
async function resolveVariableName(id, variableById) {
    const cached = variableById.get(id);
    if (cached)
        return cached.name;
    const remote = await figma.variables.getVariableByIdAsync(id);
    if (!remote)
        return null;
    variableById.set(remote.id, remote);
    return remote.name;
}
async function aliasTargetName(variable, modeId, variableById) {
    const raw = variable.valuesByMode[modeId];
    const alias = colorAliasFromValue(raw);
    if (!alias)
        return null;
    const name = await resolveVariableName(alias.id, variableById);
    if (!name)
        return null;
    if (isComposedColorValue(raw)) {
        if (typeof raw.opacity === 'number') {
            return `${name} · ${Math.round(raw.opacity * 100)}%`;
        }
        if (isAliasValue(raw.opacity)) {
            const opacityName = await resolveVariableName(raw.opacity.id, variableById);
            if (opacityName)
                return `${name} · ${opacityName}`;
        }
    }
    return name;
}
/**
 * Final RGB for labels/HEX: same resolution as the bound fill on the mode frame.
 * Prefer resolveForConsumer; fall back to valuesByMode alias walk (no mode mutation).
 */
async function resolveColorValue(variable, modeId, ctx, seen = new Set()) {
    const visit = `${variable.id}:${modeId}`;
    if (ctx.cache.has(visit))
        return ctx.cache.get(visit) ?? null;
    if (seen.has(visit))
        return null;
    if (seen.size === 0) {
        try {
            const result = variable.resolveForConsumer(ctx.consumer);
            if (result.resolvedType === 'COLOR' && isRgbValue(result.value)) {
                const color = toRgba(result.value);
                ctx.cache.set(visit, color);
                return color;
            }
        }
        catch {
            /* manual walk */
        }
    }
    seen.add(visit);
    const raw = variable.valuesByMode[modeId];
    if (raw === undefined) {
        ctx.cache.set(visit, null);
        return null;
    }
    if (isAliasValue(raw)) {
        let target = ctx.variableById.get(raw.id);
        if (!target) {
            const remote = await figma.variables.getVariableByIdAsync(raw.id);
            if (!remote || remote.resolvedType !== 'COLOR') {
                ctx.cache.set(visit, null);
                return null;
            }
            target = remote;
            ctx.variableById.set(target.id, target);
        }
        const targetModeId = await modeIdForTarget(variable, modeId, target, ctx);
        if (!targetModeId) {
            ctx.cache.set(visit, null);
            return null;
        }
        const color = await resolveColorValue(target, targetModeId, ctx, seen);
        ctx.cache.set(visit, color);
        return color;
    }
    if (isComposedColorValue(raw)) {
        let base = null;
        if (isAliasValue(raw.color)) {
            let target = ctx.variableById.get(raw.color.id);
            if (!target) {
                const remote = await figma.variables.getVariableByIdAsync(raw.color.id);
                if (remote && remote.resolvedType === 'COLOR') {
                    target = remote;
                    ctx.variableById.set(target.id, target);
                }
            }
            if (target) {
                const targetModeId = await modeIdForTarget(variable, modeId, target, ctx);
                if (targetModeId) {
                    base = await resolveColorValue(target, targetModeId, ctx, seen);
                }
            }
        }
        else if (isRgbValue(raw.color)) {
            base = toRgba(raw.color);
        }
        if (!base) {
            ctx.cache.set(visit, null);
            return null;
        }
        let opacity = base.a;
        if (typeof raw.opacity === 'number') {
            opacity = raw.opacity;
        }
        else if (isAliasValue(raw.opacity)) {
            let opacityVar = ctx.variableById.get(raw.opacity.id);
            if (!opacityVar) {
                const remote = await figma.variables.getVariableByIdAsync(raw.opacity.id);
                if (remote) {
                    opacityVar = remote;
                    ctx.variableById.set(opacityVar.id, opacityVar);
                }
            }
            if (opacityVar) {
                const opacityModeId = await modeIdForTarget(variable, modeId, opacityVar, ctx);
                if (opacityModeId) {
                    const opacityRaw = opacityVar.valuesByMode[opacityModeId];
                    if (typeof opacityRaw === 'number')
                        opacity = opacityRaw;
                }
            }
        }
        const color = { r: base.r, g: base.g, b: base.b, a: opacity };
        ctx.cache.set(visit, color);
        return color;
    }
    if (isRgbValue(raw)) {
        const color = toRgba(raw);
        ctx.cache.set(visit, color);
        return color;
    }
    ctx.cache.set(visit, null);
    return null;
}
/** Pick which mode to read on an alias target so the chain matches this mode's value. */
async function modeIdForTarget(sourceVariable, sourceModeId, target, ctx) {
    if (target.valuesByMode[sourceModeId] !== undefined) {
        return sourceModeId;
    }
    const sourceCollection = (await ensureCollection(sourceVariable.variableCollectionId, ctx)) ??
        ctx.sourceCollection;
    const targetCollection = await ensureCollection(target.variableCollectionId, ctx);
    if (!targetCollection)
        return null;
    const mapped = mapModeId(sourceCollection, sourceModeId, targetCollection);
    if (mapped && target.valuesByMode[mapped] !== undefined) {
        return mapped;
    }
    // Single-mode collections (e.g. Brand): only one value to read.
    const modeIds = Object.keys(target.valuesByMode);
    if (modeIds.length === 1)
        return modeIds[0];
    return null;
}
let fontSemiBold = { family: 'Inter', style: 'Semi Bold' };
let fontBold = { family: 'Inter', style: 'Bold' };
async function loadFonts() {
    const inter = [
        { family: 'Inter', style: 'Regular' },
        { family: 'Inter', style: 'Semi Bold' },
        { family: 'Inter', style: 'Bold' },
    ];
    const roboto = [
        { family: 'Roboto', style: 'Regular' },
        { family: 'Roboto', style: 'Bold' },
        { family: 'Roboto', style: 'Bold' },
    ];
    try {
        for (const f of inter)
            await figma.loadFontAsync(f);
        fontSemiBold = inter[1];
        fontBold = inter[2];
        return;
    }
    catch {
        /* fallback */
    }
    for (const f of roboto)
        await figma.loadFontAsync(f);
    fontSemiBold = roboto[1];
    fontBold = roboto[2];
}
async function createText(characters, opts) {
    const text = figma.createText();
    text.fontName = opts.font;
    text.fontSize = opts.fontSize;
    text.characters = characters;
    text.fills = [{ type: 'SOLID', color: opts.color }];
    text.textAlignHorizontal = opts.align ?? 'LEFT';
    text.textAutoResize = 'HEIGHT';
    text.textTruncation = 'DISABLED';
    if (opts.wrap) {
        text.textAutoResize = 'HEIGHT';
    }
    return text;
}
function solidPaint(color) {
    return {
        type: 'SOLID',
        color: { r: color.r, g: color.g, b: color.b },
        opacity: color.a,
    };
}
/** Fill shows this variable. Fallback RGB is used if binding is rejected. */
function paintForVariable(variable, fallback) {
    const base = solidPaint(fallback);
    try {
        return figma.variables.setBoundVariableForPaint(base, 'color', variable);
    }
    catch {
        return base;
    }
}
/**
 * Appearance shows only the selected collection's mode.
 * Clear explicit modes on every other collection.
 */
function pinSelectedCollectionMode(frame, source, modeId, collections) {
    try {
        frame.setExplicitVariableModeForCollection(source, modeId);
    }
    catch {
        /* ignore */
    }
    for (const collection of collections) {
        if (collection.id === source.id)
            continue;
        try {
            frame.clearExplicitVariableModeForCollection(collection);
        }
        catch {
            /* ignore */
        }
    }
}
function lockFixed(node, width, height) {
    node.layoutSizingHorizontal = 'FIXED';
    if (height === undefined) {
        node.layoutSizingVertical = 'HUG';
    }
    else {
        node.layoutSizingVertical = 'FIXED';
        node.resize(width, height);
    }
}
async function createColorCard(variable, ctx) {
    const resolvedColor = await resolveColorValue(variable, ctx.modeId, ctx);
    const resolved = Boolean(resolvedColor);
    // Bound fill still works via pinned mode; fallback only for ink / HEX labels.
    const color = resolvedColor ?? { r: 0.85, g: 0.85, b: 0.85, a: 1 };
    const aliasName = await aliasTargetName(variable, ctx.modeId, ctx.variableById);
    const { label } = splitVariableName(variable.name);
    const ink = contrastInk(color);
    const card = figma.createFrame();
    card.name = variable.name;
    card.layoutMode = 'VERTICAL';
    card.primaryAxisSizingMode = 'AUTO';
    card.counterAxisSizingMode = 'FIXED';
    card.resize(CARD_WIDTH, CARD_HEIGHT);
    card.minHeight = CARD_HEIGHT;
    card.primaryAxisAlignItems = 'SPACE_BETWEEN';
    card.itemSpacing = 8;
    card.paddingTop = 16;
    card.paddingRight = 16;
    card.paddingBottom = 16;
    card.paddingLeft = 16;
    card.cornerRadius = 8;
    card.fills = [paintForVariable(variable, color)];
    card.setPluginData(VARIABLE_ID_KEY, variable.id);
    writeCardColorSnapshot(card, resolved ? color : null);
    const textBlock = figma.createFrame();
    textBlock.name = 'text-block';
    textBlock.layoutMode = 'VERTICAL';
    textBlock.primaryAxisSizingMode = 'AUTO';
    textBlock.counterAxisSizingMode = 'FIXED';
    textBlock.resize(CARD_WIDTH - 32, 10);
    textBlock.itemSpacing = 6;
    textBlock.fills = [];
    card.appendChild(textBlock);
    lockFixed(textBlock, CARD_WIDTH - 32);
    const nameText = await createText(label, {
        fontSize: 12,
        font: fontBold,
        color: ink,
    });
    textBlock.appendChild(nameText);
    nameText.layoutSizingHorizontal = 'FILL';
    nameText.layoutSizingVertical = 'HUG';
    if (aliasName) {
        const badge = figma.createFrame();
        badge.name = 'token-value';
        badge.layoutMode = 'HORIZONTAL';
        badge.primaryAxisSizingMode = 'FIXED';
        badge.counterAxisSizingMode = 'AUTO';
        badge.itemSpacing = 4;
        badge.paddingTop = 4;
        badge.paddingRight = 6;
        badge.paddingBottom = 4;
        badge.paddingLeft = 6;
        badge.cornerRadius = 4;
        badge.fills = [{ type: 'SOLID', color: ink }];
        badge.counterAxisAlignItems = 'CENTER';
        textBlock.appendChild(badge);
        badge.layoutSizingHorizontal = 'FILL';
        badge.layoutSizingVertical = 'HUG';
        const aliasText = await createText(aliasName, {
            fontSize: 10,
            font: fontSemiBold,
            color: onContrastInk(ink),
            wrap: true,
        });
        badge.appendChild(aliasText);
        aliasText.layoutSizingHorizontal = 'FILL';
        aliasText.layoutSizingVertical = 'HUG';
    }
    const colorFrame = figma.createFrame();
    colorFrame.name = 'color-frame';
    colorFrame.layoutMode = 'VERTICAL';
    colorFrame.primaryAxisSizingMode = 'AUTO';
    colorFrame.counterAxisSizingMode = 'FIXED';
    colorFrame.resize(CARD_WIDTH - 32, 10);
    colorFrame.itemSpacing = 4;
    colorFrame.fills = [];
    card.appendChild(colorFrame);
    lockFixed(colorFrame, CARD_WIDTH - 32);
    const hexText = await createText(resolved ? colorToHex(color) : '—', {
        fontSize: 10,
        font: fontSemiBold,
        color: ink,
        align: 'RIGHT',
    });
    colorFrame.appendChild(hexText);
    hexText.layoutSizingHorizontal = 'FILL';
    hexText.layoutSizingVertical = 'HUG';
    const rgbaText = await createText(resolved ? colorToRgbaCss(color) : 'unresolved', {
        fontSize: 10,
        font: fontSemiBold,
        color: ink,
        align: 'RIGHT',
    });
    colorFrame.appendChild(rgbaText);
    rgbaText.layoutSizingHorizontal = 'FILL';
    rgbaText.layoutSizingVertical = 'HUG';
    return { card, resolved };
}
async function refreshColorCard(card, variable, ctx) {
    const resolvedColor = await resolveColorValue(variable, ctx.modeId, ctx);
    const resolved = Boolean(resolvedColor);
    const color = resolvedColor ?? { r: 0.85, g: 0.85, b: 0.85, a: 1 };
    const nextSnapshot = resolved ? colorSnapshot(color) : '';
    const prevSnapshot = readCardColorSnapshot(card);
    const updated = Boolean(nextSnapshot) && prevSnapshot !== nextSnapshot;
    const ink = contrastInk(color);
    const aliasName = await aliasTargetName(variable, ctx.modeId, ctx.variableById);
    card.fills = [paintForVariable(variable, color)];
    writeCardColorSnapshot(card, resolved ? color : null);
    const textBlock = findDirectChildFrame(card, 'text-block');
    if (textBlock) {
        let badge = findDirectChildFrame(textBlock, 'token-value');
        for (const child of [...textBlock.children]) {
            if (child.type === 'TEXT') {
                child.fills = [{ type: 'SOLID', color: ink }];
            }
        }
        if (!aliasName) {
            if (badge)
                badge.remove();
        }
        else {
            if (!badge) {
                badge = figma.createFrame();
                badge.name = 'token-value';
                badge.layoutMode = 'HORIZONTAL';
                badge.itemSpacing = 4;
                badge.paddingTop = 4;
                badge.paddingRight = 6;
                badge.paddingBottom = 4;
                badge.paddingLeft = 6;
                badge.cornerRadius = 4;
                badge.counterAxisAlignItems = 'CENTER';
                textBlock.appendChild(badge);
                const aliasText = await createText(aliasName, {
                    fontSize: 10,
                    font: fontSemiBold,
                    color: onContrastInk(ink),
                    wrap: true,
                });
                badge.appendChild(aliasText);
            }
            badge.primaryAxisSizingMode = 'FIXED';
            badge.counterAxisSizingMode = 'AUTO';
            badge.layoutSizingHorizontal = 'FILL';
            badge.layoutSizingVertical = 'HUG';
            badge.fills = [{ type: 'SOLID', color: ink }];
            for (const t of badge.children) {
                if (t.type === 'TEXT') {
                    t.textTruncation = 'DISABLED';
                    t.textAutoResize = 'HEIGHT';
                    t.characters = aliasName;
                    t.fills = [{ type: 'SOLID', color: onContrastInk(ink) }];
                    t.layoutSizingHorizontal = 'FILL';
                    t.layoutSizingVertical = 'HUG';
                }
            }
        }
    }
    const colorFrame = findDirectChildFrame(card, 'color-frame');
    if (colorFrame) {
        const texts = colorFrame.children.filter((c) => c.type === 'TEXT');
        if (texts[0]) {
            texts[0].characters = resolved ? colorToHex(color) : '—';
            texts[0].fills = [{ type: 'SOLID', color: ink }];
        }
        if (texts[1]) {
            texts[1].characters = resolved ? colorToRgbaCss(color) : 'unresolved';
            texts[1].fills = [{ type: 'SOLID', color: ink }];
        }
    }
    return { resolved, updated };
}
function findNodeWithPluginData(root, key, value) {
    if ('getPluginData' in root && root.getPluginData(key) === value) {
        if (root.type === 'FRAME')
            return root;
    }
    if ('children' in root) {
        for (const child of root.children) {
            const found = findNodeWithPluginData(child, key, value);
            if (found)
                return found;
        }
    }
    return null;
}
function findModeFrame(collectionId, modeId) {
    for (const node of figma.currentPage.children) {
        if (node.type !== 'FRAME')
            continue;
        const meta = getRootMeta(node);
        if (meta &&
            meta.collectionId === collectionId &&
            meta.modeId === modeId &&
            meta.version === META_VERSION) {
            return node;
        }
    }
    return null;
}
/** Walk up from a node to the palette mode frame (plugin meta). */
function resolvePaletteFrame(node) {
    let current = node;
    while (current) {
        if (current.type === 'FRAME') {
            const meta = getRootMeta(current);
            if (meta && meta.modeId && meta.version === META_VERSION) {
                return current;
            }
        }
        current = current.parent;
    }
    return null;
}
function getSelectedPaletteFrames() {
    const frames = [];
    const seen = new Set();
    for (const node of figma.currentPage.selection) {
        const frame = resolvePaletteFrame(node);
        if (!frame || seen.has(frame.id))
            continue;
        seen.add(frame.id);
        frames.push(frame);
    }
    return frames;
}
async function notifySelection() {
    const frames = getSelectedPaletteFrames();
    if (frames.length === 0) {
        figma.ui.postMessage({
            type: 'selection',
            canSync: false,
            count: 0,
            frames: [],
        });
        return;
    }
    const collections = await figma.variables.getLocalVariableCollectionsAsync();
    const allColor = await figma.variables.getLocalVariablesAsync('COLOR');
    const byId = new Map(collections.map((c) => [c.id, c]));
    const payload = [];
    for (const frame of frames) {
        const meta = getRootMeta(frame);
        const collectionId = meta?.collectionId ?? '';
        const modeId = meta?.modeId ?? '';
        const collection = byId.get(collectionId);
        const mode = collection?.modes.find((m) => m.modeId === modeId);
        const variables = allColor.filter((v) => v.variableCollectionId === collectionId);
        const diff = await diffFrameVariables(frame, variables, collection, modeId, collections);
        payload.push({
            collectionId,
            collectionName: collection?.name ?? 'Unknown collection',
            modeId,
            modeName: mode?.name ?? 'Unknown mode',
            toAdd: diff.toAdd,
            toRemove: diff.toRemove,
            toUpdate: diff.toUpdate,
        });
    }
    figma.ui.postMessage({
        type: 'selection',
        canSync: true,
        count: payload.length,
        frames: payload,
    });
}
/** Drop combined or older palettes for this collection. Returns where they sat. */
function removeOutdated(collectionId) {
    let pos = null;
    for (const node of [...figma.currentPage.children]) {
        if (node.type !== 'FRAME')
            continue;
        const meta = getRootMeta(node);
        if (!meta || meta.collectionId !== collectionId)
            continue;
        if (meta.version === META_VERSION && meta.modeId)
            continue;
        if (!pos)
            pos = { x: node.x, y: node.y };
        node.remove();
    }
    return pos;
}
function collectIds(root, key, into) {
    if ('getPluginData' in root) {
        const value = root.getPluginData(key);
        if (value)
            into.add(value);
    }
    if ('children' in root) {
        for (const child of root.children)
            collectIds(child, key, into);
    }
}
/** Map variableId → card node for cards already on a palette frame. */
function collectCardNodes(root) {
    const map = new Map();
    const walk = (node) => {
        if (node.type === 'FRAME') {
            const variableId = node.getPluginData(VARIABLE_ID_KEY);
            if (variableId)
                map.set(variableId, node);
        }
        if ('children' in node) {
            for (const child of node.children)
                walk(child);
        }
    };
    walk(root);
    return map;
}
async function diffFrameVariables(modeFrame, variables, collection, modeId, collections) {
    const onCanvas = collectCardNodes(modeFrame);
    const alive = new Map(variables.map((v) => [v.id, v]));
    const toAdd = [];
    const toRemove = [];
    const toUpdate = [];
    for (const [id, variable] of alive) {
        if (!onCanvas.has(id))
            toAdd.push(variable.name);
    }
    for (const [id, card] of onCanvas) {
        if (!alive.has(id))
            toRemove.push(card.name);
    }
    if (collection && modeId) {
        pinSelectedCollectionMode(modeFrame, collection, modeId, collections);
        for (const [id, variable] of alive) {
            const card = onCanvas.get(id);
            if (!card)
                continue;
            try {
                const result = variable.resolveForConsumer(modeFrame);
                if (result.resolvedType !== 'COLOR' || !isRgbValue(result.value))
                    continue;
                const next = colorSnapshot(toRgba(result.value));
                const prev = readCardColorSnapshot(card);
                if (prev && prev !== next)
                    toUpdate.push(variable.name);
            }
            catch {
                /* ignore unresolved for pending preview */
            }
        }
    }
    toAdd.sort((a, b) => a.localeCompare(b));
    toRemove.sort((a, b) => a.localeCompare(b));
    toUpdate.sort((a, b) => a.localeCompare(b));
    return { toAdd, toRemove, toUpdate };
}
function mergeUniqueNames(...lists) {
    const set = new Set();
    for (const list of lists) {
        for (const name of list)
            set.add(name);
    }
    return [...set].sort((a, b) => a.localeCompare(b));
}
/** Remove cards whose variable no longer exists; drop empty groups. */
function removeObsoleteCards(modeFrame, aliveVariableIds) {
    const obsolete = [];
    const walk = (node) => {
        if (node.type === 'FRAME') {
            const variableId = node.getPluginData(VARIABLE_ID_KEY);
            if (variableId && !aliveVariableIds.has(variableId)) {
                obsolete.push(node);
                return;
            }
        }
        if ('children' in node) {
            for (const child of node.children)
                walk(child);
        }
    };
    walk(modeFrame);
    const names = obsolete.map((card) => card.name).sort((a, b) => a.localeCompare(b));
    for (const card of obsolete)
        card.remove();
    removeEmptyGroups(modeFrame);
    return { count: obsolete.length, names };
}
function removeEmptyGroups(modeFrame) {
    for (const child of [...modeFrame.children]) {
        if (child.type !== 'FRAME')
            continue;
        if (child.name === 'Index') {
            child.remove();
            continue;
        }
        if (!child.getPluginData(GROUP_KEY))
            continue;
        const cards = findDirectChildFrame(child, 'Cards');
        const hasCards = cards
            ? cards.children.some((n) => n.type === 'FRAME' && Boolean(n.getPluginData(VARIABLE_ID_KEY)))
            : false;
        if (!hasCards)
            child.remove();
    }
}
function removeIndex(modeFrame) {
    for (const child of [...modeFrame.children]) {
        if (child.type === 'FRAME' && child.name === 'Index') {
            child.remove();
        }
    }
}
function findDirectChildFrame(parent, name) {
    for (const child of parent.children) {
        if (child.type === 'FRAME' && child.name === name)
            return child;
    }
    return null;
}
function findDirectChildWithPluginData(parent, key, value) {
    for (const child of parent.children) {
        if (child.type === 'FRAME' && child.getPluginData(key) === value) {
            return child;
        }
    }
    return null;
}
/** Keep group + card order identical across mode frames. */
function reorderModeContent(modeFrame, groupNames, grouped) {
    let groupIndex = 0;
    for (const groupName of groupNames) {
        const group = findDirectChildWithPluginData(modeFrame, GROUP_KEY, groupName);
        if (!group)
            continue;
        modeFrame.insertChild(groupIndex, group);
        groupIndex += 1;
        const cards = findDirectChildFrame(group, 'Cards');
        if (!cards)
            continue;
        const vars = grouped.get(groupName) ?? [];
        let cardIndex = 0;
        for (const variable of vars) {
            const card = findDirectChildWithPluginData(cards, VARIABLE_ID_KEY, variable.id);
            if (!card)
                continue;
            cards.insertChild(cardIndex, card);
            cardIndex += 1;
        }
    }
}
function createModeFrame(collectionName, collectionId, mode) {
    const frame = figma.createFrame();
    frame.name = `Variable Palette / ${collectionName} / ${mode.name}`;
    frame.layoutMode = 'VERTICAL';
    frame.primaryAxisSizingMode = 'AUTO';
    frame.counterAxisSizingMode = 'FIXED';
    frame.resize(CONTENT_WIDTH + 48, 100);
    frame.itemSpacing = MODE_GAP;
    frame.paddingTop = 24;
    frame.paddingRight = 24;
    frame.paddingBottom = 24;
    frame.paddingLeft = 24;
    frame.cornerRadius = 15;
    frame.fills = [{ type: 'SOLID', color: COLOR_PAGE_BG }];
    frame.setPluginData(MODE_ID_KEY, mode.modeId);
    setRootMeta(frame, collectionId, mode.modeId);
    figma.currentPage.appendChild(frame);
    return frame;
}
async function ensureGroup(modeFrame, groupName) {
    const existing = findNodeWithPluginData(modeFrame, GROUP_KEY, groupName);
    if (existing) {
        let cards = findDirectChildFrame(existing, 'Cards');
        if (!cards) {
            cards = makeCardsRow();
            existing.appendChild(cards);
            cards.layoutSizingHorizontal = 'FILL';
            cards.layoutSizingVertical = 'HUG';
        }
        return { group: existing, cards };
    }
    const group = figma.createFrame();
    group.name = groupName;
    group.layoutMode = 'VERTICAL';
    group.primaryAxisSizingMode = 'AUTO';
    group.counterAxisSizingMode = 'FIXED';
    group.resize(CONTENT_WIDTH, 10);
    group.itemSpacing = GROUP_GAP;
    group.fills = [];
    group.setPluginData(GROUP_KEY, groupName);
    modeFrame.appendChild(group);
    group.layoutSizingHorizontal = 'FILL';
    group.layoutSizingVertical = 'HUG';
    const title = await createText(groupName, {
        fontSize: 18,
        font: fontSemiBold,
        color: COLOR_INK,
    });
    group.appendChild(title);
    const cards = makeCardsRow();
    group.appendChild(cards);
    cards.layoutSizingHorizontal = 'FILL';
    cards.layoutSizingVertical = 'HUG';
    return { group, cards };
}
function makeCardsRow() {
    const cards = figma.createFrame();
    cards.name = 'Cards';
    cards.layoutMode = 'HORIZONTAL';
    cards.layoutWrap = 'WRAP';
    cards.primaryAxisSizingMode = 'FIXED';
    cards.counterAxisSizingMode = 'AUTO';
    cards.itemSpacing = CARD_GAP;
    cards.counterAxisSpacing = CARD_ROW_GAP;
    cards.fills = [];
    cards.resize(CONTENT_WIDTH, 10);
    return cards;
}
function nextSlot(origin) {
    if (origin)
        return origin;
    let maxX = 0;
    for (const child of figma.currentPage.children) {
        if ('x' in child && 'width' in child) {
            maxX = Math.max(maxX, child.x + child.width);
        }
    }
    return { x: maxX + 100, y: 0 };
}
function groupVariables(variables) {
    const map = new Map();
    for (const v of variables) {
        const { group } = splitVariableName(v.name);
        const list = map.get(group) ?? [];
        list.push(v);
        map.set(group, list);
    }
    for (const list of map.values()) {
        list.sort((a, b) => a.name.localeCompare(b.name));
    }
    return map;
}
async function syncModeFrame(modeFrame, args) {
    const { collection, mode, collections, grouped, groupNames, variableById, collectionById, aliveVariableIds, total, } = args;
    let processed = args.processed;
    let added = 0;
    let updated = 0;
    let skipped = 0;
    const addedNames = [];
    const updatedNames = [];
    pinSelectedCollectionMode(modeFrame, collection, mode.modeId, collections);
    const removedResult = removeObsoleteCards(modeFrame, aliveVariableIds);
    const removed = removedResult.count;
    const removedNames = removedResult.names;
    const ctx = {
        variableById,
        collectionById,
        sourceCollection: collection,
        modeId: mode.modeId,
        consumer: modeFrame,
        cache: new Map(),
    };
    const existingIds = new Set();
    collectIds(modeFrame, VARIABLE_ID_KEY, existingIds);
    for (const groupName of groupNames) {
        const vars = grouped.get(groupName) ?? [];
        const { cards } = await ensureGroup(modeFrame, groupName);
        for (const variable of vars) {
            processed += 1;
            if (existingIds.has(variable.id)) {
                const existingCard = findDirectChildWithPluginData(cards, VARIABLE_ID_KEY, variable.id);
                if (existingCard) {
                    const result = await refreshColorCard(existingCard, variable, ctx);
                    if (!result.resolved)
                        skipped += 1;
                    if (result.updated) {
                        updated += 1;
                        updatedNames.push(variable.name);
                    }
                }
            }
            else {
                const { card, resolved } = await createColorCard(variable, ctx);
                if (!resolved)
                    skipped += 1;
                cards.appendChild(card);
                card.layoutSizingHorizontal = 'FIXED';
                card.layoutSizingVertical = 'HUG';
                existingIds.add(variable.id);
                added += 1;
                addedNames.push(variable.name);
            }
            if (processed % YIELD_EVERY === 0) {
                reportProgress(`Updating ${mode.name} · ${processed} / ${total}…`);
                await yieldToMain();
            }
        }
    }
    removeIndex(modeFrame);
    removeEmptyGroups(modeFrame);
    reorderModeContent(modeFrame, groupNames, grouped);
    addedNames.sort((a, b) => a.localeCompare(b));
    updatedNames.sort((a, b) => a.localeCompare(b));
    return {
        added,
        removed,
        updated,
        skipped,
        processed,
        addedNames,
        removedNames,
        updatedNames,
    };
}
async function buildPalette(collectionId, modeIds) {
    if (!collectionId) {
        return { type: 'error', message: 'Select a collection.' };
    }
    if (!modeIds || modeIds.length === 0) {
        return { type: 'error', message: 'Select at least one mode.' };
    }
    const collections = await figma.variables.getLocalVariableCollectionsAsync();
    const collection = collections.find((c) => c.id === collectionId);
    if (!collection) {
        return { type: 'error', message: 'Collection not found.' };
    }
    if (collection.modes.length === 0) {
        return { type: 'error', message: 'Collection has no modes.' };
    }
    reportProgress('Reading variables…');
    await yieldToMain();
    const allColor = await figma.variables.getLocalVariablesAsync('COLOR');
    const variables = allColor
        .filter((v) => v.variableCollectionId === collection.id)
        .sort((a, b) => a.name.localeCompare(b.name));
    if (variables.length === 0) {
        return {
            type: 'error',
            message: 'No local COLOR variables in this collection.',
        };
    }
    const variableById = new Map(allColor.map((v) => [v.id, v]));
    const collectionById = new Map(collections.map((c) => [c.id, c]));
    const grouped = groupVariables(variables);
    const groupNames = [...grouped.keys()].sort((a, b) => a.localeCompare(b));
    await loadFonts();
    const selected = collection.modes.filter((mode) => modeIds.includes(mode.modeId));
    if (selected.length === 0) {
        return { type: 'error', message: 'Selected modes were not found.' };
    }
    const replaced = removeOutdated(collection.id);
    let slot = nextSlot(replaced);
    const frames = [];
    let added = 0;
    let created = 0;
    let removed = 0;
    let updated = 0;
    let skipped = 0;
    let processed = 0;
    const addedNameLists = [];
    const removedNameLists = [];
    const updatedNameLists = [];
    const total = variables.length * selected.length;
    const aliveVariableIds = new Set(variables.map((v) => v.id));
    for (const mode of selected) {
        let modeFrame = findModeFrame(collection.id, mode.modeId);
        let isNew = false;
        if (!modeFrame) {
            modeFrame = createModeFrame(collection.name, collection.id, mode);
            modeFrame.x = slot.x;
            modeFrame.y = slot.y;
            slot = { x: slot.x + CONTENT_WIDTH + 48 + 80, y: slot.y };
            isNew = true;
        }
        frames.push(modeFrame);
        const stats = await syncModeFrame(modeFrame, {
            collection,
            mode,
            collections,
            variables,
            grouped,
            groupNames,
            variableById,
            collectionById,
            aliveVariableIds,
            total,
            processed,
        });
        processed = stats.processed;
        skipped += stats.skipped;
        removed += stats.removed;
        updated += stats.updated;
        removedNameLists.push(stats.removedNames);
        updatedNameLists.push(stats.updatedNames);
        if (isNew)
            created += stats.added;
        else
            added += stats.added;
        addedNameLists.push(stats.addedNames);
    }
    figma.currentPage.selection = frames;
    figma.viewport.scrollAndZoomIntoView(frames);
    await notifySelection();
    const addedNames = mergeUniqueNames(...addedNameLists);
    const removedNames = mergeUniqueNames(...removedNameLists);
    const updatedNames = mergeUniqueNames(...updatedNameLists);
    const upToDate = created === 0 && added === 0 && removed === 0 && updated === 0;
    if (created > 0 && added === 0 && removed === 0 && updated === 0) {
        figma.notify(`Palette created · ${collection.name} · cards: ${created}`);
    }
    else if (upToDate) {
        figma.notify(`Palette up to date · no changes · ${collection.name}`);
    }
    else {
        const parts = [];
        if (created)
            parts.push(`new: ${created}`);
        if (added)
            parts.push(`added: ${added}`);
        if (updated)
            parts.push(`updated: ${updated}`);
        if (removed)
            parts.push(`removed: ${removed}`);
        figma.notify(`Palette updated · ${parts.join(' · ')} · ${collection.name}`);
    }
    return {
        type: 'result',
        created,
        added,
        removed,
        updated,
        skipped,
        modes: selected.length,
        collectionName: collection.name,
        scope: 'build',
        upToDate,
        addedNames,
        removedNames,
        updatedNames,
    };
}
async function syncSelectedPalettes() {
    const frames = getSelectedPaletteFrames();
    if (frames.length === 0) {
        return {
            type: 'error',
            message: 'Select a Variable Palette frame on the canvas.',
        };
    }
    reportProgress('Reading variables…');
    await yieldToMain();
    await loadFonts();
    const collections = await figma.variables.getLocalVariableCollectionsAsync();
    const allColor = await figma.variables.getLocalVariablesAsync('COLOR');
    const collectionById = new Map(collections.map((c) => [c.id, c]));
    const variableById = new Map(allColor.map((v) => [v.id, v]));
    let added = 0;
    let removed = 0;
    let updated = 0;
    let skipped = 0;
    let processed = 0;
    const addedNameLists = [];
    const removedNameLists = [];
    const updatedNameLists = [];
    const frameNames = [];
    const collectionNames = new Set();
    // Precompute totals for progress.
    let total = 0;
    const jobs = [];
    for (const modeFrame of frames) {
        const meta = getRootMeta(modeFrame);
        if (!meta || !meta.modeId)
            continue;
        const collection = collectionById.get(meta.collectionId);
        if (!collection) {
            return {
                type: 'error',
                message: `Collection missing for “${modeFrame.name}”.`,
            };
        }
        const mode = collection.modes.find((m) => m.modeId === meta.modeId);
        if (!mode) {
            return {
                type: 'error',
                message: `Mode missing for “${modeFrame.name}”.`,
            };
        }
        const variables = allColor
            .filter((v) => v.variableCollectionId === collection.id)
            .sort((a, b) => a.name.localeCompare(b.name));
        const grouped = groupVariables(variables);
        const groupNames = [...grouped.keys()].sort((a, b) => a.localeCompare(b));
        total += variables.length;
        jobs.push({
            modeFrame,
            collection,
            mode,
            variables,
            grouped,
            groupNames,
            aliveVariableIds: new Set(variables.map((v) => v.id)),
        });
        frameNames.push(mode.name);
        collectionNames.add(collection.name);
    }
    if (jobs.length === 0) {
        return {
            type: 'error',
            message: 'Select a Variable Palette frame on the canvas.',
        };
    }
    for (const job of jobs) {
        const stats = await syncModeFrame(job.modeFrame, {
            collection: job.collection,
            mode: job.mode,
            collections,
            variables: job.variables,
            grouped: job.grouped,
            groupNames: job.groupNames,
            variableById,
            collectionById,
            aliveVariableIds: job.aliveVariableIds,
            total,
            processed,
        });
        processed = stats.processed;
        added += stats.added;
        removed += stats.removed;
        updated += stats.updated;
        skipped += stats.skipped;
        addedNameLists.push(stats.addedNames);
        removedNameLists.push(stats.removedNames);
        updatedNameLists.push(stats.updatedNames);
    }
    const collectionName = [...collectionNames].join(', ');
    const addedNames = mergeUniqueNames(...addedNameLists);
    const removedNames = mergeUniqueNames(...removedNameLists);
    const updatedNames = mergeUniqueNames(...updatedNameLists);
    const upToDate = added === 0 && removed === 0 && updated === 0;
    if (upToDate) {
        figma.notify(`Canvas up to date · no changes · ${frameNames.join(', ')}`);
    }
    else {
        const parts = [];
        if (added)
            parts.push(`added: ${added}`);
        if (updated)
            parts.push(`updated: ${updated}`);
        if (removed)
            parts.push(`removed: ${removed}`);
        figma.notify(`Canvas updated · ${parts.join(' · ')} · ${frameNames.join(', ')}`);
    }
    await notifySelection();
    return {
        type: 'result',
        created: 0,
        added,
        removed,
        updated,
        skipped,
        modes: jobs.length,
        collectionName,
        scope: 'selected',
        upToDate,
        frameNames,
        addedNames,
        removedNames,
        updatedNames,
    };
}
async function sendCollections() {
    try {
        const collections = await figma.variables.getLocalVariableCollectionsAsync();
        figma.ui.postMessage({
            type: 'collections',
            collections: collections.map((c) => ({
                id: c.id,
                name: c.name,
                modes: c.modes.map((m) => ({ modeId: m.modeId, name: m.name })),
            })),
        });
        if (collections.length === 0) {
            figma.ui.postMessage({
                type: 'error',
                message: 'No local variable collections in this file.',
            });
        }
    }
    catch (error) {
        const message = error instanceof Error ? error.message : 'Failed to load collections.';
        figma.ui.postMessage({ type: 'error', message });
    }
}
figma.ui.onmessage = async (msg) => {
    if (msg.type === 'ready') {
        await sendCollections();
        await notifySelection();
        return;
    }
    if (msg.type === 'build-palette') {
        try {
            const result = await buildPalette(msg.collectionId, msg.modeIds || []);
            figma.ui.postMessage(result);
        }
        catch (error) {
            const message = error instanceof Error ? error.message : 'Failed to build palette.';
            figma.ui.postMessage({ type: 'error', message });
        }
        return;
    }
    if (msg.type === 'sync-selected') {
        try {
            const result = await syncSelectedPalettes();
            figma.ui.postMessage(result);
        }
        catch (error) {
            const message = error instanceof Error ? error.message : 'Failed to update selected canvas.';
            figma.ui.postMessage({ type: 'error', message });
        }
    }
};
figma.on('selectionchange', () => {
    void notifySelection();
});
