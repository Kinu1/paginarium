import { expect, type Locator } from '@playwright/test'
import { readFile } from 'node:fs/promises'

/** Confere a textura usada de fato no SVG, tanto embutida pelo Vite como servida por URL. */
export async function conferirLuasDeObservatorio(group: Locator, rightInset: number) {
  const textures = group.locator('.jr-luna image')
  await expect(textures).toHaveCount(5)
  const hrefs = await textures.evaluateAll(nodes => nodes.map(node => (node as SVGImageElement).href.baseVal))
  expect(new Set(hrefs).size).toBe(1)
  const image = await textures.first().evaluate(async node => {
    const img = new Image()
    img.src = (node as SVGImageElement).href.baseVal
    await img.decode()
    return { src: img.src, width: img.naturalWidth, height: img.naturalHeight }
  })
  expect(image.width).toBeGreaterThan(0)
  expect(image.height).toBe(image.width)
  const texture = await readFile('web/src/features/diary/lua-observatorio.webp')
  const bytes = image.src.startsWith('data:image/webp;base64,')
    ? Buffer.from(image.src.slice('data:image/webp;base64,'.length), 'base64')
    : await (await group.page().request.get(image.src)).body()
  expect(bytes.equals(texture)).toBe(true)
  await expect(group.locator('.jr-luna').last().locator('svg').last()).toHaveCSS('clip-path', `inset(0px ${rightInset}% 0px 0px)`)
}
