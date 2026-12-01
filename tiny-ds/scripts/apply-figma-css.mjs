#!/usr/bin/env node
/**
 * Apply CSS clipboard dump from TDR Variables Export into the DS drop-in file.
 *
 * Usage:
 *   pbpaste | npm run tokens:apply
 *   npm run tokens:apply -- path/to/export.css
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const target = resolve(root, 'src/styles/figma/variables.css')

const inputPath = process.argv[2]
const raw = inputPath
  ? readFileSync(resolve(process.cwd(), inputPath), 'utf8')
  : readFileSync(0, 'utf8')

const css = raw.trim()
if (!css.includes(':root') || !css.includes('--')) {
  console.error('Expected CSS with :root and custom properties from the Figma plugin.')
  process.exit(1)
}

const header = `/**
 * GENERATED — paste from TDR Variables Export (do not hand-edit names).
 * Contract:
 * - name: lowercase, "/" → "-", camelCase flattened (loudStatic → loudstatic)
 * - Light → :root ; other modes → [data-theme="{mode}"]
 * - Prefer exporting _palette + colors together so aliases resolve
 *
 * Updated: ${new Date().toISOString()}
 */

`

writeFileSync(target, `${header}${css}\n`)
console.log(`Wrote ${target}`)
