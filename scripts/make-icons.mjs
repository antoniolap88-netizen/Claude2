// Genera le icone PNG della PWA da public/favicon.svg (usa Playwright).
// Uso: node scripts/make-icons.mjs
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
const { chromium } = createRequire(import.meta.url)('playwright')

const svg = readFileSync(new URL('../public/favicon.svg', import.meta.url), 'utf8')
const out = (f) => new URL(`../public/${f}`, import.meta.url).pathname
const browser = await chromium.launch()
const page = await browser.newPage()
const render = async (size, file, { pad = 0, round = true } = {}) => {
  await page.setViewportSize({ width: size, height: size })
  const s = round ? svg : svg.replace('rx="112"', 'rx="0"')
  await page.setContent(`<body style="margin:0;background:#1c1c1c"><div style="width:${size}px;height:${size}px;display:flex;align-items:center;justify-content:center">
    <div style="width:${size - pad * 2}px;height:${size - pad * 2}px">${s.replace('<svg ', '<svg width="100%" height="100%" ')}</div></div></body>`)
  await page.screenshot({ path: out(file), omitBackground: false })
}
await render(192, 'icon-192.png', { round: false })
await render(512, 'icon-512.png', { round: false })
await render(512, 'icon-maskable-512.png', { pad: 56, round: false })
await render(180, 'apple-touch-icon.png', { round: false })
await browser.close()
console.log('ok')
