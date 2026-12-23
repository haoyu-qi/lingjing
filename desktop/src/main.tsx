import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Tooltip } from 'radix-ui'
import {
  IconAdjustments,
  IconArrowLeft,
  IconArrowRight,
  IconBook2,
  IconBookmark,
  IconBooks,
  IconCheck,
  IconChevronRight,
  IconCommand,
  IconDeviceDesktop,
  IconFileText,
  IconFolders,
  IconKeyboard,
  IconLayoutSidebar,
  IconListCheck,
  IconMicrophone,
  IconMinimize,
  IconMoon,
  IconNotes,
  IconPin,
  IconPlus,
  IconSearch,
  IconSettings,
  IconSparkles,
  IconSun,
  IconUpload,
  IconVideo,
  IconWaveSine,
  IconWindowMaximize,
  IconX,
} from '@tabler/icons-react'
import {
  api,
  clock,
  create,
  defaults,
  err,
  kinds,
  text,
  type Entry,
  type Kind,
  type Prefs,
  type Source,
  type State,
} from './model'
import { useCapture } from './capture'
import { Grain } from './Artwork'
import { Dock } from './Dock'
import { Conference } from './Conference'
import { Detail, type Panel } from './Detail'
import { Home, LibraryPage, SettingsNav, SettingsPage, shortcuts, symbols, type Setting } from './pages'
import { Action, Blank, Modal, Tool } from './ui'
import './theme.css'
import './style.css'

type Route = 'home' | 'library' | 'settings' | 'conference' | 'live' | 'detail'
type Dialog = 'commands' | 'windows' | 'remove' | 'keys' | null
const routes = {
  home: '新建记录',
  library: '记录库',
  settings: '设置',
  conference: '视频会议',
  live: '正在录制',
  detail: '记录详情',
}
const commands = [
  ['home', '新建记录', IconPlus, '⌘ N'],
  ['record', '开始录音', IconMicrophone, ''],
  ['write', '新建笔记', IconFileText, '⌘ ↵'],
  ['window', '添加窗口', IconWindowMaximize, ''],
  ['import', '导入音视频', IconUpload, ''],
  ['conference', '视频会议', IconVideo, ''],
  ['library', '记录库', IconFolders, ''],
  ['theme', '切换深浅主题', IconMoon, ''],
  ['settings', '设置', IconSettings, '⌘ ,'],
] as const
type Location = { route: Route; id?: string }

function App() {
  const [data, setData] = useState<State>({ records: [], prefs: defaults })
  const { records, prefs } = data
  const [loaded, setLoaded] = useState(false),
    [fatal, setFatal] = useState(''),
    [notice, setNotice] = useState('')
  const [failed, setFailed] = useState(false),
    [base, setBase] = useState(''),
    [directory, setDirectory] = useState('')
  const [loc, setLoc] = useState<Location>({ route: 'home' }),
    [dialog, setDialog] = useState<Dialog>(null)
  const [side, setSide] = useState(true),
    [section, setSection] = useState<Setting>('appearance')
  const [panel, setPanel] = useState<Panel>(null),
    [kind, setKind] = useState<Kind>('meeting'),
    [title, setTitle] = useState('')
  const [query, setQuery] = useState(''),
    [filter, setFilter] = useState('all')
  const [search, setSearch] = useState(''),
    [cmdIndex, setCmdIndex] = useState(0)
  const [remove, setRemove] = useState<Entry>(),
    [sources, setSources] = useState<Source[] | null>(null)
  const [mic, setMic] = useState(false),
    [meeting, setMeeting] = useState(false),
    [drag, setDrag] = useState(false)
  const [importing, setImporting] = useState(false)
  const select = useRef<((id: string) => void) | null>(null)
  const timer = useRef<number>(0),
    history = useRef<{ back: Location[]; forward: Location[] }>({ back: [], forward: [] })
  const notify = (msg: string) => {
    clearTimeout(timer.current)
    setNotice(msg)
    timer.current = window.setTimeout(() => setNotice(''), 4200)
  }
  const cap = useCapture((r) => {
    add(r)
    setLoc({ route: 'detail', id: r.id })
    notify('录制已保存到记录库')
  }, notify)
  const route = loc.route
  const record = route === 'live' ? cap.live : records.find((r) => r.id === loc.id)
  const activity = meeting ? 'meeting' : cap.live ? (cap.paused ? 'paused' : 'recording') : 'idle'
  const locked = !!cap.live || cap.busy || meeting || importing
  const blocked = () => {
    if (locked) {
      notify(meeting ? '请先离开当前会议' : importing ? '请等待文件导入完成' : '请先结束当前录制')
      return true
    }
    return false
  }
  const patch = (value: Partial<Prefs>) => setData((d) => ({ ...d, prefs: { ...d.prefs, ...value } }))
  const add = (entry: Entry) => setData((d) => ({ ...d, records: [entry, ...d.records] }))
  const edit = (id: string, fields: Partial<Entry>) =>
    setData((d) => ({ ...d, records: d.records.map((r) => (r.id === id ? { ...r, ...fields } : r)) }))
  function go(route: Route, id?: string, travel = false) {
    if (blocked()) return
    if (!travel && (route !== loc.route || id !== loc.id)) {
      if (loc.route !== 'live' && loc.route !== 'conference') history.current.back.push(loc)
      history.current.forward = []
    }
    setNotice('')
    setLoc({ route, id })
    setPanel(null)
    setDialog(null)
  }
  function travel(direction: 'back' | 'forward') {
    if (blocked()) return
    const target = history.current[direction].pop()
    if (target) {
      history.current[direction === 'back' ? 'forward' : 'back'].push(loc)
      go(target.route, target.id, true)
    }
  }
  function askRemove(r: Entry) {
    setRemove(r)
    setDialog('remove')
  }
  async function erase() {
    if (!remove) return
    try {
      if (remove.file) await api.trash(remove.file)
      setData((d) => ({ ...d, records: d.records.filter((r) => r.id !== remove.id) }))
      history.current.back = history.current.back.filter((l) => l.id !== remove.id)
      history.current.forward = history.current.forward.filter((l) => l.id !== remove.id)
      if (loc.id === remove.id) go('library', undefined, true)
      setDialog(null)
      notify('已删除记录')
    } catch (e) {
      notify(err(e))
    }
  }
  async function importFile(file?: File) {
    if (blocked()) return
    setImporting(true)
    try {
      const imported = await (file ? api.drop(file) : api.importMedia())
      if (imported) {
        const r = { ...create(kind), ...imported, title: title.trim() || imported.title }
        add(r)
        go('detail', r.id)
        setTitle('')
      }
    } catch (e) {
      notify(err(e))
    } finally {
      setImporting(false)
    }
  }
  async function capture(source?: Source) {
    const ok = await cap.start(kind, title.trim() || source?.name || '', source?.id, source ? mic : true)
    if (ok) {
      history.current.back.push(loc)
      history.current.forward = []
      setLoc({ route: 'live' })
      setPanel(null)
      setTitle('')
    }
  }
  async function pick(share?: (id: string) => void) {
    select.current = share || null
    setMic(false)
    setSources(null)
    setDialog('windows')
    try {
      setSources(await api.sources())
    } catch (e) {
      setSources([])
      notify(err(e))
    }
  }
  function run(action: string) {
    if (!loaded) return
    if (action === 'pause') return cap.pause()
    if (action === 'stop') return cap.stop()
    if (action === 'confirmClose')
      return notify(meeting ? '请先离开会议，再退出灵镜' : '请先结束录制并保存，再退出灵镜')
    if (action === 'theme') return patch({ theme: prefs.theme === 'light' ? 'dark' : 'light' })
    if (action === 'keys') return setDialog('keys')
    if (blocked()) return
    setDialog(null)
    switch (action) {
      case 'commands':
        setSearch('')
        setCmdIndex(0)
        setDialog('commands')
        return
      case 'write': {
        const r = create(kind, title)
        add(r)
        go('detail', r.id)
        setTitle('')
        return
      }
      case 'record':
        return capture()
      case 'window':
        return pick()
      case 'import':
        return importFile()
      case 'home':
        go('home')
        setTitle('')
        return
      case 'library':
      case 'conference':
      case 'settings':
        go(action)
        return
    }
  }
  useEffect(() => {
    api
      .load()
      .then((s) => {
        setData({ records: s.records, prefs: { ...defaults, ...s.prefs } })
        setBase(s.base)
        setDirectory(s.directory)
        setLoaded(true)
      })
      .catch((e) => setFatal(err(e)))
  }, [])
  useEffect(() => {
    if (loaded)
      api
        .save(data)
        .then(() => setFailed(false))
        .catch(() => setFailed(true))
  }, [data, loaded])
  useEffect(() => {
    if (!loaded) return
    api.layout({
      theme: prefs.theme,
      side: prefs.side,
      edge: prefs.edge && !dialog && !importing && !cap.busy && (route !== 'conference' || meeting),
      activity,
    })
  }, [loaded, prefs, activity, route, meeting, dialog, importing, cap.busy])
  useEffect(() => {
    const unsubscribe = api.on('action', run)
    function key(e: KeyboardEvent) {
      if (e.isComposing) return
      if (e.key === 'Escape' && !dialog) setPanel(null)
      if (dialog || (!e.metaKey && !e.ctrlKey)) return
      const cmd: Record<string, string> = {
        k: 'commands',
        n: 'home',
        ',': 'settings',
        b: 'sidebar',
        Enter: 'write',
      }
      if (cmd[e.key]) {
        e.preventDefault()
        if (e.key === 'b') setSide(!side)
        else if (e.key !== 'Enter' || route === 'home') run(cmd[e.key])
      }
    }
    window.addEventListener('keydown', key)
    return () => {
      window.removeEventListener('keydown', key)
      unsubscribe()
    }
  })
  const matches =
    dialog !== 'commands'
      ? []
      : [
          ...commands.map(([id, name, icon, key]) => ({
            id,
            name,
            icon,
            key,
            term: name,
            act: () => run(id),
          })),
          ...records.map((r) => ({
            id: r.id,
            name: r.title,
            icon: symbols[r.kind],
            key: kinds[r.kind],
            term: text(r),
            act: () => go('detail', r.id),
          })),
        ]
          .filter((c) => c.term.toLowerCase().includes(search.trim().toLowerCase()))
          .slice(0, 30)
  const showRecord = (r: Entry) => (
    <Action
      key={r.id}
      icon={r.pinned ? IconPin : symbols[r.kind]}
      className="navrow recent"
      active={record?.id === r.id}
      onClick={() => go('detail', r.id)}
    >
      <span>{r.title || '未命名记录'}</span>
      <small>{r.duration ? clock(r.duration) : ''}</small>
    </Action>
  )
  const toggle = (target: Panel) => setPanel(panel === target ? null : target)
  const theme = prefs.theme
  useEffect(() => {
    document.documentElement.dataset.theme = theme
  }, [theme])
  const recent = records.filter((r) => !r.pinned)
  const hasSide = side && route !== 'conference'
  if (!loaded) return <div className="boot">{fatal || '正在打开本机记录库…'}</div>
  return (
    <div
      className={
        'shell ' +
        (hasSide ? 'with-side ' : '') +
        (prefs.compact ? 'compact ' : '') +
        (panel ? 'inspecting ' : '') +
        (prefs.art === 'plain' ? 'plain' : '')
      }
      data-theme={theme}
      onDragOver={(e) => {
        e.preventDefault()
        if (!locked && !dialog && e.dataTransfer.types.includes('Files')) setDrag(true)
      }}
      onDragLeave={(e) => {
        if (!e.relatedTarget) setDrag(false)
      }}
      onDrop={(e) => {
        e.preventDefault()
        setDrag(false)
        if (!dialog && e.dataTransfer.files[0]) importFile(e.dataTransfer.files[0])
      }}
    >
      {prefs.art !== 'plain' && <Grain theme={theme} />}
      <header className="band">
        <div className="nav-tools">
          {route !== 'conference' && (
            <Tool label="切换侧边栏 ⌘B" icon={IconLayoutSidebar} onClick={() => setSide(!side)} />
          )}
          <Tool
            label="后退"
            icon={IconArrowLeft}
            disabled={locked || !history.current.back.length}
            onClick={() => travel('back')}
          />
          <Tool
            label="前进"
            icon={IconArrowRight}
            disabled={locked || !history.current.forward.length}
            onClick={() => travel('forward')}
          />
        </div>
        <div className="tabs">
          <span>{record?.title || routes[route]}</span>
          <Tool disabled={locked} label="新建记录 ⌘N" icon={IconPlus} onClick={() => run('home')} />
        </div>
        <div className="end-tools">
          <Tool disabled={locked} label="搜索与命令 ⌘K" icon={IconCommand} onClick={() => run('commands')} />
          <Tool label="切至后台" icon={IconMinimize} onClick={() => api.minimize()} />
          <Tool
            disabled={locked}
            label="外观设置"
            icon={IconAdjustments}
            onClick={() => {
              setSection('appearance')
              run('settings')
            }}
          />
        </div>
      </header>
      <nav className="rail">
        <Tool
          active={route === 'home' || !!record}
          label="工作台"
          icon={IconWaveSine}
          onClick={() => go('home')}
        />
        <Tool
          active={route === 'conference'}
          label="视频会议"
          icon={IconVideo}
          onClick={() => go('conference')}
        />
        <Tool active={route === 'library'} label="记录库" icon={IconFolders} onClick={() => go('library')} />
        <span className="grow" />
        <Tool label="快捷键" icon={IconKeyboard} onClick={() => run('keys')} />
        <Tool
          label={theme === 'dark' ? '浅色主题' : '深色主题'}
          icon={theme === 'dark' ? IconSun : IconMoon}
          onClick={() => run('theme')}
        />
        <Tool
          active={route === 'settings'}
          label="设置 ⌘,"
          icon={IconSettings}
          onClick={() => run('settings')}
        />
      </nav>
      <main className="frame">
        {hasSide && (
          <aside className="sidebar">
            <div className="brand line">
              <div>
                <h2>{route === 'settings' ? '设置' : '灵镜'}</h2>
                <small>// {route === 'settings' ? 'SETTINGS' : 'LINGJING'}</small>
              </div>
              <span className="grow" />
              <Tool label="搜索" icon={IconSearch} onClick={() => run('commands')} />
            </div>
            {route === 'settings' ? (
              <>
                <SettingsNav section={section} setSection={setSection} />
                <span className="grow" />
                <Action
                  className="navrow"
                  icon={IconArrowLeft}
                  onClick={() => (history.current.back.length ? travel('back') : go('home'))}
                >
                  返回工作台
                </Action>
              </>
            ) : (
              <>
                <Action
                  className="navrow new"
                  icon={IconPlus}
                  active={route === 'home'}
                  onClick={() => run('home')}
                >
                  新建记录
                  <span className="grow" />
                  <kbd>⌘ N</kbd>
                </Action>
                <div className="scroll sidelist">
                  <div className="caption">快捷操作</div>
                  <Action className="navrow" icon={IconVideo} onClick={() => run('conference')}>
                    视频会议
                  </Action>
                  <Action className="navrow" icon={IconWindowMaximize} onClick={() => run('window')}>
                    录制窗口
                  </Action>
                  <Action className="navrow" icon={IconUpload} onClick={() => run('import')}>
                    导入音视频
                  </Action>
                  {records.some((r) => r.pinned) && (
                    <>
                      <div className="caption">已置顶</div>
                      {records.filter((r) => r.pinned).map(showRecord)}
                    </>
                  )}
                  <div className="caption line">
                    最近记录
                    <span className="grow" />
                    <button onClick={() => go('library')}>
                      全部 <IconChevronRight />
                    </button>
                  </div>
                  {recent.slice(0, 12).map(showRecord)}
                  {!recent.length && <div className="empty-recent">暂时没有记录</div>}
                  {!records.length && (
                    <>
                      <div className="caption">笔记模板</div>
                      <Action
                        className="navrow"
                        icon={IconNotes}
                        onClick={() => {
                          setKind('meeting')
                          go('home')
                        }}
                        active={kind === 'meeting' && route === 'home'}
                      >
                        会议纪要
                      </Action>
                      <Action
                        className="navrow"
                        icon={IconBook2}
                        onClick={() => {
                          setKind('learning')
                          go('home')
                        }}
                        active={kind === 'learning' && route === 'home'}
                      >
                        学习笔记
                      </Action>
                      <Action
                        className="navrow"
                        icon={IconFileText}
                        onClick={() => {
                          setKind('note')
                          go('home')
                        }}
                        active={kind === 'note' && route === 'home'}
                      >
                        自由笔记
                      </Action>
                    </>
                  )}
                </div>
                <button
                  className="local"
                  onClick={() => {
                    setSection('capture')
                    run('settings')
                  }}
                >
                  <IconDeviceDesktop />
                  <div>
                    本机工作区<small>{records.length} 条记录</small>
                  </div>
                  <span className="grow" />
                  <i className="dot" />
                </button>
              </>
            )}
          </aside>
        )}
        <section className="stage">
          {route === 'home' && (
            <Home {...{ prefs, kind, title, setTitle, run }} change={setKind} busy={locked} />
          )}
          {route === 'library' && (
            <LibraryPage
              {...{ records, run, filter, setFilter, query, setQuery }}
              open={(r) => go('detail', r.id)}
              edit={(r) => edit(r.id, r)}
              remove={askRemove}
            />
          )}
          {route === 'settings' && <SettingsPage {...{ prefs, patch, section, setSection, directory }} />}
          {route === 'conference' && (
            <Conference
              notify={notify}
              leave={() => {
                setMeeting(false)
                setLoc({ route: 'home' })
              }}
              busy={setMeeting}
              select={pick}
            />
          )}
          {record && (
            <Detail
              key={route + record.id}
              {...{ record, notify, cap, base, panel, setPanel }}
              edit={(fields) => (route === 'live' ? cap.edit(fields) : edit(record.id, fields))}
              remove={() => askRemove(record)}
              model={prefs.model}
            />
          )}
        </section>
      </main>
      <nav className="rail right">
        {route === 'conference' ? null : record ? (
          <>
            <Tool
              label="时间标记"
              active={panel === 'markers'}
              icon={IconBookmark}
              onClick={() => toggle('markers')}
            />
            <Tool
              label="待办事项"
              active={panel === 'tasks'}
              icon={IconListCheck}
              onClick={() => toggle('tasks')}
            />
            <Tool
              label="查找与提问"
              active={panel === 'ask'}
              icon={IconSparkles}
              onClick={() => toggle('ask')}
            />
          </>
        ) : (
          <>
            <Tool label="搜索记录" icon={IconSearch} onClick={() => run('commands')} />
            <Tool
              label="置顶记录"
              icon={IconPin}
              onClick={() => {
                setFilter('pinned')
                setQuery('')
                go('library')
              }}
            />
            <Tool
              label="学习笔记"
              icon={IconBooks}
              onClick={() => {
                setFilter('learning')
                setQuery('')
                go('library')
              }}
            />
          </>
        )}
      </nav>
      <footer>
        <span>0.3.0 BETA 1</span>
        <span className="grow" />
        {failed ? (
          <b>保存失败，请检查可用空间</b>
        ) : importing ? (
          '正在复制文件…'
        ) : cap.live ? (
          <>
            <i className={cap.paused ? 'dot paused' : 'dot red'} />
            {cap.paused ? '已暂停　' : ''}
            {clock(cap.time)}
          </>
        ) : (
          <>
            <IconCheck />
            本地存储
          </>
        )}
        <i />
        <button onClick={() => run('commands')}>
          <IconCommand /> K　搜索与命令
        </button>
      </footer>
      {dialog === 'commands' && (
        <Modal title="搜索与命令" close={() => setDialog(null)}>
          <label className="field search">
            <IconSearch />
            <input
              autoFocus
              placeholder="搜索标题、笔记或操作"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value)
                setCmdIndex(0)
              }}
              onKeyDown={(e) => {
                if (e.nativeEvent.isComposing) return
                if (e.key === 'Enter') matches[cmdIndex]?.act()
                if (['ArrowUp', 'ArrowDown'].includes(e.key) && matches.length) {
                  e.preventDefault()
                  const i = (cmdIndex + (e.key === 'ArrowDown' ? 1 : -1) + matches.length) % matches.length
                  setCmdIndex(i)
                  document.getElementById('cmd' + i)?.scrollIntoView({ block: 'nearest' })
                }
              }}
            />
          </label>
          <div className="scroll commandlist">
            {matches.map((item, i) => (
              <Action
                id={'cmd' + i}
                key={item.id}
                className="navrow"
                icon={item.icon}
                active={cmdIndex === i}
                onClick={item.act}
              >
                <span>{item.name}</span>
                <span className="grow" />
                <small>{item.key}</small>
              </Action>
            ))}
            {!matches.length && <Blank icon={IconSearch}>没有匹配项</Blank>}
          </div>
        </Modal>
      )}
      {dialog === 'windows' && (
        <Modal wide title={select.current ? '共享窗口' : '添加窗口'} close={() => setDialog(null)}>
          <p>
            {select.current ? '选择后将替换当前摄像头画面。' : '选择后开始录制这个窗口的画面，不含系统声音。'}
          </p>
          {!select.current && (
            <label className="line">
              <input type="checkbox" checked={mic} onChange={(e) => setMic(e.target.checked)} />
              同时录制麦克风
            </label>
          )}
          <div className="scroll sources">
            {sources?.map((s) => (
              <button
                key={s.id}
                onClick={() => {
                  setDialog(null)
                  if (select.current) select.current(s.id)
                  else capture(s)
                }}
              >
                <img src={s.image} />
                <span>{s.name}</span>
              </button>
            ))}
          </div>
          {!sources?.length && (
            <Blank icon={IconWindowMaximize}>
              {sources ? '未找到窗口，请在系统设置中允许屏幕录制后重试。' : '正在读取窗口列表…'}
            </Blank>
          )}
          <Action onClick={() => pick(select.current || undefined)}>刷新列表</Action>
        </Modal>
      )}
      {dialog === 'remove' && (
        <Modal title="删除记录？" close={() => setDialog(null)}>
          <p>
            将删除「{remove?.title}」的笔记和时间标记。{remove?.file ? '本机媒体副本将移到废纸篓。' : ''}
          </p>
          <div className="line">
            <span className="grow" />
            <Action onClick={() => setDialog(null)}>取消</Action>
            <Action className="danger" onClick={erase}>
              确认删除
            </Action>
          </div>
        </Modal>
      )}
      {dialog === 'keys' && (
        <Modal title="快捷键" close={() => setDialog(null)}>
          {shortcuts.map(([name, key]) => (
            <div className="setting" key={key}>
              {name}
              <kbd>{key}</kbd>
            </div>
          ))}
        </Modal>
      )}
      {drag && (
        <div className="drop">
          <IconUpload />
          松开以导入音视频
        </div>
      )}
      {notice && (
        <div className="toast" role="status">
          {notice}
          <Tool label="关闭提示" icon={IconX} onClick={() => setNotice('')} />
        </div>
      )}
    </div>
  )
}
const root = createRoot(document.getElementById('root')!)
root.render(
  <Tooltip.Provider delayDuration={450}>{location.hash === '#dock' ? <Dock /> : <App />}</Tooltip.Provider>,
)
