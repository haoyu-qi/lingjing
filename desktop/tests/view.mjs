import { _electron as electron } from 'playwright'
import { mkdtemp, mkdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
export async function openApp(id = 'a') {
  const dir = await mkdtemp(join(tmpdir(), 'lingjing-test-' + id + '-'))
  await mkdir('test-output', { recursive: true })
  const app = await electron.launch({
    args: [
      ...(process.env.LINGJING_EXEC ? [] : [resolve('.')]),
      '--use-fake-device-for-media-stream',
      '--use-fake-ui-for-media-stream',
    ],
    executablePath: process.env.LINGJING_EXEC,
    env: { ...process.env, LINGJING_DATA_DIR: dir },
  })
  const errors = []
  app.on('window', (w) => {
    w.on('pageerror', (e) => {
      errors.push(e.message)
      console.error(e)
    })
  })
  await app.firstWindow()
  const page = await Promise.any(
    [0, 1].map(async (i) => {
      for (let retry = 0; retry < 100; retry++) {
        const win = app.windows()[i]
        if (win && win.url().endsWith('index.html')) return win
        await new Promise((r) => setTimeout(r, 60))
      }
      throw Error('No main window')
    }),
  )
  page.setDefaultTimeout(5500)
  page.on('console', (m) => {
    if (m.type() === 'error') console.error(m.text())
  })
  await page.locator('.shell').waitFor()
  async function shot(name) {
    await page.evaluate(() => document.fonts.ready)
    await page.waitForTimeout(300)
    await page.screenshot({ path: 'test-output/' + name + '.png', scale: 'css' })
  }
  async function size(w, h) {
    await app.evaluate(
      ({ BrowserWindow }, [w, h]) => {
        const win = BrowserWindow.getAllWindows().find((x) => !x.webContents.getURL().endsWith('dock'))
        win.setSize(w, h)
        win.center()
      },
      [w, h],
    )
  }
  return { app, page, dir, errors, shot, size }
}
if (process.argv[1].endsWith('/view.mjs')) {
  const { app, page, shot, size } = await openApp()
  try {
    await shot('home')
    await size(900, 700)
    await shot('home-compact')
    await page.getByLabel('浅色主题').click()
    await shot('light')
  } finally {
    await app.close()
  }
}
