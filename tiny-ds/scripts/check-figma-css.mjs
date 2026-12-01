#!/usr/bin/env node
/**
 * Smoke-check that figma/variables.css matches TDR Variables Export naming.
 */
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const file = resolve(root, 'src/styles/figma/variables.css')
const css = readFileSync(file, 'utf8')

const errors = []

if (!css.includes(':root')) errors.push('missing :root block')
if (!css.includes('[data-theme="dark"]') && !css.includes("[data-theme='dark']")) {
  errors.push('missing [data-theme="dark"] block (expected while colors has dark mode)')
}

const kebabCamelLeaks = [
  '--bg-calm-inverted',
  '--bg-loud-static',
  '--bg-lead-loud-static',
  '--bg-dark-static',
  '--bg-light-static',
  '--bg-main-on-dark',
  '--bg-main-on-light',
  '--br-lead-on-dark',
  '--br-lead-on-light',
  '--link-on-dark',
  '--link-on-light',
]

for (const name of kebabCamelLeaks) {
  if (css.includes(name)) {
    errors.push(`plugin format leak: found "${name}" (expect flattened camelCase, e.g. calminverted / loudstatic / ondark)`)
  }
}

const required = [
  '--bg-lead-loud-enabled',
  '--bg-calminverted',
  '--bg-lead-loudstatic-enabled',
  '--bg-mainondark',
  '--link-ondark-enabled',
  '--fg-main',
  '--br-grey-calm-enabled',
]

for (const name of required) {
  if (!css.includes(name)) errors.push(`missing expected token ${name}`)
}

if (errors.length) {
  console.error('tokens:check failed:')
  for (const e of errors) console.error(` - ${e}`)
  process.exit(1)
}

console.log('tokens:check ok')
