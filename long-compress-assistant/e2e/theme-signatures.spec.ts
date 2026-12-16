import { expect, test } from '@playwright/test'

test('theme cards match the artwork and shape of each live workspace', async ({page}) => {
  test.setTimeout(90000)
  await page.setViewportSize({width: 1280, height: 800})
  await page.emulateMedia({colorScheme: 'dark', reducedMotion: 'no-preference'})
  await page.addInitScript(() => {
    window.__TAURI_IPC__ = (message: Record<string, any>) => {
      const result = message.cmd === 'load_app_settings'
        ? JSON.stringify({theme: 'light', autoCheckUpdates: false})
        : undefined
      ;(window as any)['_' + message.callback]?.(result)
    }
  })
  await page.goto('/#/settings', {waitUntil: 'domcontentloaded'})
  const cards = page.locator('.settings-theme-card:not([data-theme="auto"])')
  const current = page.locator('.app-sidebar .nav-entry[aria-current]')
  const main = page.locator('.app-main')
  await expect(cards).toHaveCount(9)
  const mark = current.locator('.nav-indicator')
  const artwork = new Set<string>()
  const geometry = new Set<string>()
  const layout = await main.boundingBox()
  for (const card of await cards.all()) {
    const name = await card.getAttribute('data-theme')
    await card.click()
    await expect(card).toHaveAttribute('aria-pressed', 'true')
    const preview = await card.locator('.settings-theme-preview').evaluate(el =>
      getComputedStyle(el, '::before').backgroundImage)
    const header = await main.evaluate(async el => {
      const style = getComputedStyle(el, '::before')
      const url = style.backgroundImage.match(/^url\("(.+)"\)$/)?.[1]
      if (!url || style.display === 'none' || style.pointerEvents !== 'none') return null
      const image = new Image()
      image.src = url
      await image.decode()
      return image.naturalWidth ? style.backgroundImage : null
    })
    expect(header, name + ' header').toBe(preview)
    expect(artwork.has(preview), name + ' needs its own artwork').toBe(false)
    artwork.add(preview)
    await expect(mark).not.toHaveCSS('animation-name', 'none')
    await expect(mark).toHaveCSS('animation-iteration-count', '1')
    const shape = await current.evaluate(el => {
      const mark = getComputedStyle(el.querySelector('.nav-indicator')!)
      return [getComputedStyle(el).borderRadius, mark.clipPath, mark.borderRadius, mark.rotate].join('|')
    })
    expect(geometry.has(shape), name + ' navigation shape').toBe(false)
    geometry.add(shape)
    expect(await main.boundingBox(), name + ' keeps the workspace stable').toEqual(layout)
  }

  // Check the in-app accessibility flags independently from OS media preferences.
  await page.evaluate(() => document.documentElement.classList.add('reduce-motion', 'high-contrast'))
  await expect(mark).toHaveCSS('animation-name', 'none')
  await expect.poll(() => main.evaluate(el => getComputedStyle(el, '::before').display)).toBe('none')
  await page.evaluate(() => document.documentElement.classList.remove('reduce-motion', 'high-contrast'))
  await expect(mark).not.toHaveCSS('animation-name', 'none')

  await page.locator('.settings-theme-card[data-theme="auto"]').click()
  await expect(page.locator('html')).toHaveClass(/\bdark\b/)
  await page.emulateMedia({colorScheme: 'light', reducedMotion: 'reduce'})
  await expect(page.locator('html')).toHaveClass(/\blight\b/)
  await expect(mark).toHaveCSS('animation-name', 'none')
  await page.emulateMedia({forcedColors: 'active'})
  await expect.poll(() => main.evaluate(el => getComputedStyle(el, '::before').display)).toBe('none')
})
