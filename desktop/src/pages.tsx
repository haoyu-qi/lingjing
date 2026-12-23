import {
  IconAdjustments,
  IconArrowUpRight,
  IconBooks,
  IconCheck,
  IconChevronRight,
  IconClock,
  IconDeviceDesktop,
  IconFileText,
  IconFolderOpen,
  IconHeadphones,
  IconKeyboard,
  IconMicrophone,
  IconMoon,
  IconMovie,
  IconNotes,
  IconPalette,
  IconPin,
  IconPinnedOff,
  IconSearch,
  IconSparkles,
  IconSun,
  IconTrash,
  IconUpload,
  IconVideo,
  IconWindowMaximize,
  IconWriting,
} from '@tabler/icons-react'
import { api, clock, date, kinds, text, type Entry, type Kind, type Prefs } from './model'
import { Artwork } from './Artwork'
import { Action, Blank, Choice, Tool } from './ui'

export const symbols = { meeting: IconNotes, learning: IconBooks, note: IconFileText }
export const settings = { appearance: '外观', capture: '录制与存储', model: '本机模型', keys: '快捷键' }
export const settingIcons = {
  appearance: IconPalette,
  capture: IconAdjustments,
  model: IconSparkles,
  keys: IconKeyboard,
}
export type Setting = keyof typeof settings
export const shortcuts = [
  ['新建记录', '⌘ N'],
  ['搜索与命令', '⌘ K'],
  ['展开或收起侧边栏', '⌘ B'],
  ['打开设置', '⌘ ,'],
  ['保存为笔记', '⌘ ↵'],
  ['关闭面板或弹窗', 'Esc'],
]

export function Home({
  prefs,
  kind,
  change,
  title,
  setTitle,
  run,
  busy,
}: {
  prefs: Prefs
  kind: Kind
  change: (k: Kind) => void
  title: string
  setTitle: (s: string) => void
  run: (s: string) => void
  busy: boolean
}) {
  return (
    <div className="home">
      <div className="home-inner">
        <div className="hero-art">
          <Artwork {...prefs} />
        </div>
        <h1>今天想记录什么？</h1>
        <div className="composer">
          <div className="line">
            <Choice icon={symbols[kind]} value={kind} items={kinds} change={change} label="记录类型" />
            <span className="grow" />
            <span className="source">
              <IconMicrophone />
              默认麦克风
            </span>
          </div>
          <input
            aria-label="记录标题"
            placeholder="输入标题，或直接开始录音…"
            maxLength={150}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.nativeEvent.isComposing && !e.metaKey && title.trim()) run('write')
            }}
          />
          <div className="line">
            <Action icon={IconUpload} onClick={() => run('import')}>
              导入文件
            </Action>
            <Action icon={IconWindowMaximize} onClick={() => run('window')}>
              添加窗口
            </Action>
            <span className="grow" />
            <Action className="primary" onClick={() => run('record')} icon={IconMicrophone} disabled={busy}>
              {busy ? '正在准备' : '开始录音'}
            </Action>
          </div>
          <i className="portal-composer-edge" />
        </div>
        <div className="home-links">
          <Action icon={IconVideo} onClick={() => run('conference')}>
            视频会议
          </Action>
          <b />
          <Action icon={IconWriting} onClick={() => run('write')}>
            新建笔记
          </Action>
        </div>
      </div>
    </div>
  )
}
export function LibraryPage({
  records,
  open,
  edit,
  remove,
  run,
  query,
  setQuery,
  filter,
  setFilter,
}: {
  records: Entry[]
  open: (r: Entry) => void
  edit: (r: Entry) => void
  remove: (r: Entry) => void
  run: (s: string) => void
  query: string
  setQuery: (q: string) => void
  filter: string
  setFilter: (s: string) => void
}) {
  const found = records.filter(
    (r) =>
      (filter === 'all' || r.kind === filter || (filter === 'pinned' && r.pinned)) &&
      text(r).toLowerCase().includes(query.trim().toLowerCase()),
  )
  return (
    <div className="scroll">
      <div className="page">
        <div className="line">
          <h1>记录库</h1>
          <span className="grow" />
          <Action className="filled" icon={IconUpload} onClick={() => run('import')}>
            导入音视频
          </Action>
        </div>
        <label className="field search">
          <IconSearch />
          <input
            aria-label="搜索记录"
            placeholder="搜索标题、笔记或时间标记"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <div className="line filters">
          {Object.entries({ all: '全部', pinned: '已置顶', ...kinds }).map(([id, label]) => (
            <Action key={id} active={filter === id} onClick={() => setFilter(id)}>
              {label}
            </Action>
          ))}
        </div>
        {found.map((r) => (
          <div key={r.id} className="library-row">
            <button onClick={() => open(r)} className="result grow">
              {r.file ? r.video ? <IconMovie /> : <IconHeadphones /> : <IconFileText />}
              <div>
                <strong>{r.title}</strong>
                <small>
                  {kinds[r.kind]}　{date(r.created)} {r.duration ? ' · ' + clock(r.duration) : ''}
                </small>
              </div>
            </button>
            <Tool
              label={r.pinned ? '取消置顶' : '置顶'}
              icon={r.pinned ? IconPinnedOff : IconPin}
              active={!!r.pinned}
              onClick={() => edit({ ...r, pinned: !r.pinned })}
            />
            <Tool label="删除记录" icon={IconTrash} onClick={() => remove(r)} />
          </div>
        ))}
        {!found.length && (
          <Blank icon={IconClock}>
            {records.length ? '没有符合条件的记录' : '录音、视频和笔记都会保存在这里'}
            <Action
              icon={records.length ? IconSearch : IconArrowUpRight}
              onClick={() => {
                if (records.length) {
                  setFilter('all')
                  setQuery('')
                } else run('home')
              }}
            >
              {records.length ? '清除筛选' : '新建记录'}
            </Action>
          </Blank>
        )}
      </div>
    </div>
  )
}
type SettingsProps = {
  prefs: Prefs
  patch: (value: Partial<Prefs>) => void
  section: Setting
  setSection: (key: Setting) => void
  directory: string
}
export function SettingsNav({ section, setSection }: Pick<SettingsProps, 'section' | 'setSection'>) {
  return (
    <>
      {(Object.keys(settings) as Setting[]).map((key) => (
        <Action
          className="navrow"
          key={key}
          active={section === key}
          icon={settingIcons[key]}
          onClick={() => setSection(key)}
        >
          {settings[key]}
        </Action>
      ))}
    </>
  )
}
export function SettingsPage({ prefs, patch, section, setSection, directory }: SettingsProps) {
  const names = { echo: '蓝调声波', tide: '青色潮汐', plain: '纯色' }
  return (
    <div className="scroll">
      <div className="page settings">
        <div className="inline-settings">
          <SettingsNav section={section} setSection={setSection} />
        </div>
        <h1>{settings[section]}</h1>
        {section === 'appearance' && (
          <>
            <p>选择工作台的主题、间距和背景。</p>
            <section>
              <div className="setting">
                主题
                <div className="segments">
                  <Action
                    icon={IconMoon}
                    active={prefs.theme === 'dark'}
                    onClick={() => patch({ theme: 'dark' })}
                  >
                    深色
                  </Action>
                  <Action
                    icon={IconSun}
                    active={prefs.theme === 'light'}
                    onClick={() => patch({ theme: 'light' })}
                  >
                    浅色
                  </Action>
                </div>
              </div>
              <div className="setting">
                列表间距
                <div className="segments">
                  <Action active={!prefs.compact} onClick={() => patch({ compact: false })}>
                    宽松
                  </Action>
                  <Action active={prefs.compact} onClick={() => patch({ compact: true })}>
                    紧凑
                  </Action>
                </div>
              </div>
            </section>
            <h3>工作台背景</h3>
            <div className="backgrounds">
              {(Object.keys(names) as Prefs['art'][]).map((art) => (
                <button
                  className={art === prefs.art ? 'selected' : ''}
                  key={art}
                  onClick={() => patch({ art })}
                >
                  <Artwork art={art} theme={prefs.theme} />
                  <span>
                    {names[art]}
                    {art === prefs.art && <IconCheck />}
                  </span>
                </button>
              ))}
            </div>
          </>
        )}
        {section === 'capture' && (
          <>
            <p>录音使用系统默认麦克风。录制窗口只采集所选画面，可另行开启麦克风。</p>
            <section>
              <div className="setting">
                主窗退到后台时显示悬浮条
                <button
                  aria-label="后台悬浮条"
                  role="switch"
                  aria-checked={prefs.edge}
                  onClick={() => patch({ edge: !prefs.edge })}
                />
              </div>
              <div className="setting">
                吸附位置
                <div className="segments">
                  <Action active={prefs.side === 'left'} onClick={() => patch({ side: 'left' })}>
                    左侧
                  </Action>
                  <Action active={prefs.side === 'right'} onClick={() => patch({ side: 'right' })}>
                    右侧
                  </Action>
                </div>
              </div>
            </section>
            <h3>文件位置</h3>
            <button className="path" onClick={() => api.showFolder()}>
              <IconFolderOpen />
              <span>{directory}</span>
              <IconChevronRight />
            </button>
            <p>导入时会在本机保存副本。删除记录时仅将副本移到废纸篓。</p>
          </>
        )}
        {section === 'model' && (
          <>
            <p>在记录详情中提问时，可向本机运行的 Ollama 提交这条记录的笔记和标记。留空时仅按关键词查找。</p>
            <label>
              本地模型名称
              <input
                className="field"
                placeholder="例如 qwen3:8b"
                value={prefs.model}
                onChange={(e) => patch({ model: e.target.value })}
              />
            </label>
            <div className="meta">
              <IconDeviceDesktop />
              127.0.0.1:11434
            </div>
            <p>请使用已下载的本地模型。此设置不会下载模型，也不会自动处理音视频。</p>
          </>
        )}
        {section === 'keys' && (
          <section>
            {shortcuts.map(([name, key]) => (
              <div className="setting" key={key}>
                {name}
                <kbd>{key}</kbd>
              </div>
            ))}
          </section>
        )}
      </div>
    </div>
  )
}
