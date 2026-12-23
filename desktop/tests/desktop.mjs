import assert from 'node:assert/strict'
import { join } from 'node:path'
import { readFile, stat, writeFile } from 'node:fs/promises'
import { openApp } from './view.mjs'

const ctx = await openApp()
const { page: p, app, shot, size, dir } = ctx
const click = (label, page = p) => page.getByRole('button', { name: label, exact: true }).first().click()
const cmd = (k, page = p) => page.keyboard.press('Meta+' + k)
const input = (name, page = p) => page.getByRole('textbox', { name, exact: true })
const visible = (text, page = p) => page.getByText(text, { exact: true }).first().waitFor()
const stay = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
let other
async function layout(name) {
  await shot(name)
  const bad = await p.evaluate(() =>
    [
      ...document.querySelectorAll(
        'body,.stage,.frame,.sidebar,.home,.page,.detail,.inspector,.paper,.conference,.composer,.controls,.dialog,.band',
      ),
    ]
      .filter((el) => el.scrollWidth > el.clientWidth + 1)
      .map((el) => el.className),
  )
  assert.deepEqual(bad, [], name + ' overflow')
}
try {
  await layout('home')
  await size(840, 610)
  await layout('minimum')
  await size(900, 700)
  await layout('home-compact')
  await click('浅色主题')
  await layout('light')
  await click('深色主题')
  await cmd('k')
  await visible('开始录音')
  await layout('commands')
  await p.keyboard.press('Escape')
  await click('外观设置')
  await layout('settings')
  await click('青色潮汐')
  await click('蓝调声波')
  await click('录制与存储')
  await click('左侧')
  await click('工作台')
  await input('记录标题').fill('产品设计评审')
  await click('新建笔记')
  await input('编辑笔记').fill('周五前完成两套主题的可读性检查。')
  await click('标重点')
  await input('编辑标记').fill('核对小窗口文字')
  await click('转为待办')
  await click('待办事项')
  await click('完成待办')
  await layout('task')
  await click('查找与提问')
  await input('查找或提问').fill('周五')
  await visible('笔记　周五前完成两套主题的可读性检查。')
  await click('置顶')
  const outfile = join(dir, 'export.md')
  await app.evaluate(({ dialog }, filePath) => {
    dialog.showSaveDialog = async () => ({ filePath })
  }, outfile)
  await click('导出 Markdown')
  await visible('已导出 Markdown')
  assert.match(await readFile(outfile, 'utf8'), /\[x\] 00:00 核对小窗口文字/)
  await click('记录库')
  await layout('library')
  await p.reload()
  await visible('产品设计评审')
  await click('工作台')
  await input('记录标题').fill('培训录音')
  await click('开始录音')
  await visible('结束并保存')
  await stay(1250)
  await click('暂停录制')
  await layout('paused')
  await click('继续录制')
  await click('标重点')
  await stay(500)
  await click('结束并保存')
  await p.locator('audio').waitFor()
  const saved = await p.evaluate(() => window.lingjing.load())
  assert.equal(saved.records.length, 2)
  assert.ok(saved.records[0].duration > 1)
  assert.ok((await stat(join(dir, 'media', saved.records[0].file))).size > 1024)
  await p.locator('audio').evaluate((el) => el.play())
  await layout('record')
  await click('工作台')
  await click('切至后台')
  await stay(650)
  const dock = app.windows().find((w) => w.url().endsWith('#dock'))
  assert.ok(dock)
  const bounds = await app.evaluate(({ BrowserWindow, screen }) => {
    const w = BrowserWindow.getAllWindows().find((x) => x.webContents.getURL().endsWith('#dock'))
    return {
      visible: w.isVisible(),
      dx: w.getBounds().x - screen.getDisplayMatching(w.getBounds()).workArea.x,
    }
  })
  assert.ok(bounds.visible)
  assert.equal(bounds.dx, 5)
  await dock.screenshot({ path: 'test-output/dock.png', scale: 'css', omitBackground: true })
  await dock.getByLabel('开始录音').click()
  await dock.getByTitle('暂停或继续').waitFor()
  await stay(1300)
  await dock.getByTitle('暂停或继续').click()
  await p.locator('.recorder .paused').waitFor({ state: 'attached' })
  await dock.getByTitle('暂停或继续').click()
  await stay(550)
  await dock.getByTitle('结束并保存').click()
  await dock.getByLabel('开始录音').waitFor()
  const after = await p.evaluate(() => window.lingjing.load())
  assert.ok(after.records.length === 3 && after.records[0].duration > 1)
  await dock.getByLabel('返回灵镜').click()
  await stay(450)
  assert.equal(
    await app.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()
        .find((x) => x.webContents.getURL().endsWith('#dock'))
        .isVisible(),
    ),
    false,
  )
  await size(1280, 836)
  await click('记录库')
  await p.locator('.result').last().click()
  await click('时间标记')
  await layout('detail')
  const mediaPath = join(dir, 'test.wav')
  const wav = Buffer.alloc(16044)
  wav.write('RIFF')
  wav.writeUInt32LE(wav.length - 8, 4)
  wav.write('WAVEfmt ', 8)
  wav.writeUInt32LE(16, 16)
  wav.writeUInt16LE(1, 20)
  wav.writeUInt16LE(1, 22)
  wav.writeUInt32LE(8000, 24)
  wav.writeUInt32LE(16000, 28)
  wav.writeUInt16LE(2, 32)
  wav.writeUInt16LE(16, 34)
  wav.write('data', 36)
  wav.writeUInt32LE(16000, 40)
  await writeFile(mediaPath, wav)
  await app.evaluate(({ dialog }, file) => {
    dialog.showOpenDialog = async () => ({ filePaths: [file] })
  }, mediaPath)
  await click('导入音视频')
  await p.locator('audio').waitFor()
  assert.equal(await input('编辑记录标题').inputValue(), 'test')
  console.log('OK: shell, shortcuts, notes, export, persistence, recording, audio, dock, import')
  if (process.env.LINGJING_EXEC) {
    const result = await p.evaluate(async () => {
      const c = document.createElement('canvas')
      c.width = 600
      c.height = 130
      const g = c.getContext('2d')
      g.fillStyle = 'white'
      g.fillRect(0, 0, c.width, c.height)
      g.fillStyle = 'black'
      g.font = '52px sans-serif'
      g.fillText('Lingjing 12345', 48, 86)
      const data = await new Promise((r) => c.toBlob(r))
      return window.lingjing.ocr(new Uint8Array(await data.arrayBuffer()))
    })
    assert.match(result, /12345/)
    console.log('OK: Apple Vision', result)
  }
  await app.evaluate(({ shell }, dir) => {
    shell.trashItem = async (file) => {
      if (!file.startsWith(dir + '/media/')) throw Error('wrong target')
      await process.getBuiltinModule('fs').promises.rename(file, file + '.trash')
    }
  }, dir)
  await click('删除记录')
  await click('确认删除')
  await p.locator('.library-row').first().waitFor()
  assert.equal((await stat(mediaPath)).size, 16044)
  await click('后退')
  await p.locator('.paper,.home,.page').first().waitFor()
  await click('工作台')
  await p.evaluate(() => {
    const devices = navigator.mediaDevices
    devices.getUserMedia = async () => {
      throw new DOMException('Permission denied', 'NotAllowedError')
    }
  })
  await click('开始录音')
  await p.getByText(/未获得权限/).waitFor()
  await p.reload()
  await visible('今天想记录什么？')
  // Only a synthetic window is offered. No user desktop pixels enter this test.
  await app.evaluate(({ desktopCapturer, nativeImage }) => {
    desktopCapturer.getSources = async () => [
      {
        name: '演示窗口',
        id: 'window:77:0',
        thumbnail: nativeImage.createFromBitmap(Buffer.alloc(4 * 32 * 32, 210), { width: 32, height: 32 }),
      },
    ]
  })
  await p.evaluate(() => {
    navigator.mediaDevices.getDisplayMedia = async () => {
      const c = document.createElement('canvas')
      c.width = 800
      c.height = 450
      const g = c.getContext('2d')
      let x = 0
      function paint() {
        g.fillStyle = 'white'
        g.fillRect(0, 0, 800, 450)
        g.fillStyle = '#141432'
        g.font = 'bold 54px sans-serif'
        g.fillText('Workshop 2026', 90, 180)
        g.fillStyle = '#3838ec'
        g.fillRect(90, 220, 40 + (x++ % 360), 12)
      }
      paint()
      const stream = c.captureStream(12)
      const interval = setInterval(() => {
        if (stream.active) paint()
        else clearInterval(interval)
      }, 95)
      return stream
    }
  })
  await click('添加窗口')
  await click('演示窗口')
  await visible('结束并保存')
  await p.waitForFunction(() => document.querySelector('video')?.videoWidth > 0)
  await stay(1100)
  if (process.env.LINGJING_EXEC) {
    await click('提取画面文字')
    await p.locator('.marker textarea').waitFor()
    assert.match(await p.locator('.marker textarea').inputValue(), /2026/)
    await layout('window')
  }
  await click('结束并保存')
  await p.locator('video[controls]').waitFor()
  await p.locator('video[controls]').evaluate((el) => el.play())
  await p.waitForFunction(() => document.querySelector('video')?.currentTime > 0)
  await click('工作台')
  console.log('OK: microphone denial, synthetic window recording, video playback')
  await click('视频会议')
  await layout('conference')
  await click('发起会议')
  const invite = await p.locator('code').innerText()
  other = await openApp('b')
  const b = other.page
  await click('视频会议', b)
  await input('邀请链接', b).fill(invite)
  await click('加入', b)
  await click('允许加入')
  await visible('已连接 · 2 人', p)
  await visible('已连接 · 2 人', b)
  await click('打开摄像头', p)
  await b.locator('.tile video').last().waitFor({ state: 'visible' })
  await b.waitForFunction(() => document.querySelectorAll('.tile video')[1]?.videoWidth > 0)
  await click('聊天', p)
  await click('聊天', b)
  await input('发送消息', b).fill('双向聊天测试')
  await click('发送', b)
  await p.getByText('对方　双向聊天测试').waitFor()
  await input('发送消息', p).fill('收到')
  await click('发送', p)
  await b.getByText('对方　收到').waitFor()
  await layout('meeting')
  await click('离开会议', b)
  await click('离开会议', p)
  assert.deepEqual([...ctx.errors, ...other.errors], [])
  console.log('OK: approval, WebRTC frames, chat in both directions, leave')
} catch (e) {
  console.error(
    'Main:',
    await p
      .locator('body')
      .innerText()
      .catch(() => null),
  )
  if (other)
    console.error(
      'Guest:',
      await other.page
        .locator('body')
        .innerText()
        .catch(() => null),
    )
  await shot('failure').catch(() => {})
  throw e
} finally {
  for (const current of [other, ctx]) {
    if (current) await current.app.evaluate(({ app }) => app.exit(0)).catch(() => {})
  }
}
