const {
  app,
  BrowserWindow,
  dialog,
  desktopCapturer,
  ipcMain,
  Menu,
  nativeTheme,
  screen,
  session,
  shell,
} = require('electron')
const fs = require('node:fs')
const path = require('node:path')
const { execFile } = require('node:child_process')
const { Library, formats, valid } = require('./storage.cjs')
const { Room } = require('./room.cjs')

app.setName('灵镜')
const dir = process.env.LINGJING_DATA_DIR || path.join(app.getPath('appData'), 'com.lingjing.desktop.beta')
fs.mkdirSync(dir, { recursive: true, mode: 0o700 })
app.setPath('userData', dir)
const lib = new Library(dir)
let main,
  dock,
  selected,
  timer,
  quitting = false
let state = { edge: true, side: 'right', theme: 'dark', activity: 'idle' }
const send = (topic, msg) => {
  if (main && !main.isDestroyed()) main.webContents.send(topic, msg)
}
const room = new Room((data) => send('room', data))
const options = {
  show: false,
  backgroundColor: '#07071a',
  webPreferences: {
    preload: path.join(__dirname, 'preload.cjs'),
    sandbox: true,
    contextIsolation: true,
    nodeIntegration: false,
    backgroundThrottling: false,
  },
}
const page = path.resolve(__dirname, '../dist/index.html')
function surface() {
  clearTimeout(timer)
  if (!dock || dock.isDestroyed() || main.isDestroyed()) return
  if (!state.edge || quitting || (main.isFocused() && !main.isMinimized())) return dock.hide()
  const { x, y, width, height } = screen.getDisplayMatching(main.getBounds()).workArea
  const size = state.activity === 'meeting' ? 58 : state.activity === 'idle' ? 156 : 202
  dock.setBounds({
    x: state.side === 'left' ? x + 5 : x + width - 63,
    y: y + Math.round((height - size) / 2),
    width: 58,
    height: size,
  })
  dock.showInactive()
}
function restore() {
  if (main.isMinimized()) main.restore()
  main.show()
  main.focus()
  surface()
}
function handle(name, fn, shared = false) {
  ipcMain.handle(name, (e, ...args) => {
    if (
      (e.sender !== main.webContents && !(shared && e.sender === dock.webContents)) ||
      e.senderFrame !== e.sender.mainFrame
    )
      throw Error('无效的窗口')
    return fn(...args)
  })
}
function connect() {
  handle('load', () => lib.read())
  handle('save', (data) => lib.write(data))
  handle('importMedia', async (source) => {
    if (!source) {
      const result = await dialog.showOpenDialog(main, {
        title: '导入音视频',
        properties: ['openFile'],
        filters: [{ name: '媒体', extensions: formats }],
      })
      source = result.filePaths[0]
    }
    return source ? lib.importMedia(source) : null
  })
  handle('showFolder', () => shell.openPath(dir))
  handle('trash', async (file) => {
    if (!valid(file) || lib.active.has(file)) throw Error('无法删除此媒体')
    const target = path.join(lib.media, file)
    if (fs.existsSync(target)) await shell.trashItem(target)
  })
  handle('exportNote', async (name, content) => {
    const { filePath } = await dialog.showSaveDialog(main, {
      defaultPath: name.replace(/[\\/:*?"<>|]/g, '_') + '.md',
      filters: [{ name: 'Markdown', extensions: ['md'] }],
    })
    if (filePath) await fs.promises.writeFile(filePath, content)
    return !!filePath
  })
  handle('sources', async () => {
    const list = await desktopCapturer.getSources({
      types: ['window'],
      thumbnailSize: { width: 360, height: 225 },
    })
    return list
      .filter((s) => s.name && s.name !== '灵镜' && !s.thumbnail.isEmpty())
      .map((s) => ({ id: s.id, name: s.name, image: s.thumbnail.toDataURL() }))
  })
  handle('choose', (id) => {
    selected = { id, until: Date.now() + 10000 }
  })
  session.defaultSession.setDisplayMediaRequestHandler(async (request, done) => {
    const source = selected
    selected = null
    if (!source || source.until < Date.now() || request.frame !== main.webContents.mainFrame) return done({})
    try {
      const list = await desktopCapturer.getSources({
        types: ['window'],
        thumbnailSize: { width: 0, height: 0 },
      })
      const video = list.find((s) => s.id === source.id)
      done(video ? { video } : {})
    } catch {
      done({})
    }
  })
  session.defaultSession.setPermissionRequestHandler((wc, perm, cb) =>
    cb(wc === main.webContents && ['media', 'display-capture'].includes(perm)),
  )
  handle('begin', (draft) => lib.start(draft))
  handle('draft', (draft) => lib.draft(draft))
  handle('append', (file, chunk) => lib.chunk(file, chunk))
  handle('finish', (file) => lib.finish(file))
  handle('layout', (data) => {
    state = data
    nativeTheme.themeSource = data.theme
    dock.webContents.send('state', data)
    surface()
  })
  handle('minimize', () => main.minimize())
  handle(
    'dock',
    (action) => {
      if (action === 'ready') return state
      if (['restore', 'window'].includes(action) || state.activity === 'meeting') restore()
      if (state.activity === 'meeting') return
      if (['record', 'window', 'pause', 'stop'].includes(action)) send('action', action)
    },
    true,
  )
  handle('host', () => room.host())
  handle('join', (invite) => room.join(invite))
  handle('signal', (data) => room.send(data))
  handle('leave', () => room.close())
  handle('ask', async (model, prompt) => {
    if (!model || /:cloud$|-cloud$/.test(model)) throw Error('请填写本机模型名称')
    const response = await fetch('http://127.0.0.1:11434/api/generate', {
      method: 'POST',
      redirect: 'error',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model, prompt, stream: false }),
      signal: AbortSignal.timeout(90000),
    })
    if (!response.ok) throw Error('本机 Ollama 模型不可用')
    const result = await response.json()
    if (!result.response) throw Error('本机模型未返回内容')
    return result.response
  })
  handle(
    'ocr',
    (data) =>
      new Promise((resolve, reject) => {
        const exe = path.join(__dirname, '../bin/vision')
        if (!fs.existsSync(exe)) return reject(Error('请使用 macOS 安装包识别画面'))
        const child = execFile(exe, [], { timeout: 30000, maxBuffer: 4 * 1024 * 1024 }, (err, out) =>
          err ? reject(Error('未能识别此画面')) : resolve(out.trim()),
        )
        child.stdin.on('error', () => {})
        child.stdin.end(Buffer.from(data))
      }),
  )
}
function launch() {
  main = new BrowserWindow({
    ...options,
    width: 1280,
    height: 836,
    minWidth: 840,
    minHeight: 610,
    titleBarStyle: 'hidden',
    trafficLightPosition: { x: 21, y: 22 },
  })
  dock = new BrowserWindow({
    ...options,
    width: 58,
    height: 156,
    frame: false,
    resizable: false,
    focusable: false,
    skipTaskbar: true,
    transparent: true,
    hasShadow: false,
    backgroundColor: '#00000000',
    alwaysOnTop: true,
    type: 'panel',
  })
  dock.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true })
  dock.setContentProtection(true)
  for (const win of [main, dock]) {
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
    win.webContents.on('will-navigate', (e) => e.preventDefault())
  }
  main.on('focus', surface)
  main.on('restore', () => setTimeout(surface, 80))
  main.on('blur', () => {
    clearTimeout(timer)
    timer = setTimeout(surface, 400)
  })
  main.on('minimize', surface)
  main.on('close', (e) => {
    if (state.activity !== 'idle' && !quitting) {
      e.preventDefault()
      main.minimize()
    }
  })
  main.on('closed', () => {
    room.close()
    dock.destroy()
    app.quit()
  })
  main.webContents.on('render-process-gone', () => {
    room.close()
    state.activity = 'idle'
  })
  screen.on('display-metrics-changed', surface)
  main.once('ready-to-show', () => main.show())
  app.on('activate', () => {
    if (!main.isDestroyed()) restore()
  })
  Menu.setApplicationMenu(
    Menu.buildFromTemplate([
      {
        label: '灵镜',
        submenu: [
          { role: 'about', label: '关于灵镜' },
          { type: 'separator' },
          { role: 'hide', label: '隐藏灵镜' },
          { role: 'quit', label: '退出灵镜' },
        ],
      },
      {
        label: '编辑',
        submenu: ['undo', 'redo', 'cut', 'copy', 'paste', 'selectAll'].map((role) => ({ role })),
      },
      {
        label: '窗口',
        submenu: [
          { role: 'minimize', label: '最小化' },
          { role: 'togglefullscreen', label: '切换全屏' },
        ],
      },
    ]),
  )
  connect()
  main.loadFile(page)
  dock.loadFile(page, { hash: 'dock' })
}
if (!app.requestSingleInstanceLock()) app.quit()
else {
  app.on('second-instance', () => {
    if (main) restore()
  })
  app.on('before-quit', (e) => {
    if (state.activity !== 'idle' && !quitting && !main.isDestroyed()) {
      e.preventDefault()
      restore()
      send('action', 'confirmClose')
    } else quitting = true
  })
  app.whenReady().then(launch)
}
