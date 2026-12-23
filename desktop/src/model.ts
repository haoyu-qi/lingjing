export type Kind = 'meeting' | 'learning' | 'note'
export type Marker = { at: number; text: string; task?: boolean; done?: boolean }
export type Entry = {
  id: string
  title: string
  kind: Kind
  created: number
  notes: string
  markers: Marker[]
  file?: string
  video?: boolean
  pinned?: boolean
  duration?: number
}
export type Source = { id: string; name: string; image: string }
export type Prefs = {
  theme: 'dark' | 'light'
  art: 'echo' | 'tide' | 'plain'
  edge: boolean
  side: 'left' | 'right'
  model: string
  name: string
  compact: boolean
}
export type Activity = 'idle' | 'recording' | 'paused' | 'meeting'
export type Layout = Pick<Prefs, 'theme' | 'edge' | 'side'> & { activity: Activity }
export type Signal = {
  type: string
  ip?: string
  text?: string
  sdp?: RTCSessionDescriptionInit
  ice?: RTCIceCandidateInit
  mic?: boolean
  cam?: boolean
}
export type State = { records: Entry[]; prefs: Prefs }
type Library = State & { directory: string; base: string }
type Imported = Pick<Entry, 'id' | 'title' | 'file' | 'video'> | null
interface Bridge {
  load(): Promise<Library>
  save(data: State): Promise<void>
  importMedia(): Promise<Imported>
  drop(file: File): Promise<Imported>
  exportNote(name: string, md: string): Promise<boolean>
  trash(file: string): Promise<void>
  showFolder(): Promise<string>
  sources(): Promise<Source[]>
  choose(id: string): Promise<void>
  begin(draft: Entry): Promise<string>
  draft(draft: Entry): Promise<void>
  append(file: string, chunk: Uint8Array): Promise<void>
  finish(file: string): Promise<void>
  layout(data: Layout): Promise<void>
  minimize(): Promise<void>
  dock(action: string): Promise<Layout>
  on(topic: 'room', fn: (data: Signal) => void): () => void
  on(topic: 'state', fn: (data: Layout) => void): () => void
  on(topic: 'action', fn: (action: string) => void): () => void
  host(): Promise<string>
  join(invite: string): Promise<void>
  leave(): Promise<void>
  signal(data: Signal): Promise<void>
  ask(model: string, prompt: string): Promise<string>
  ocr(data: Uint8Array): Promise<string>
}
declare global {
  interface Window {
    lingjing: Bridge
  }
}
export const api = window.lingjing
export const defaults: Prefs = {
  theme: 'dark',
  art: 'echo',
  edge: true,
  side: 'right',
  model: '',
  name: '我',
  compact: false,
}
export const kinds: Record<Kind, string> = { meeting: '会议纪要', learning: '学习笔记', note: '自由笔记' }
export const templates: Record<Kind, string> = {
  meeting: '讨论要点\n\n会议决议\n\n下一步\n',
  learning: '核心概念\n\n操作步骤\n\n复习问题\n',
  note: '',
}
export function create(kind: Kind, title = '', notes = ''): Entry {
  return {
    id: crypto.randomUUID(),
    title:
      title.trim() ||
      kinds[kind] +
        ' · ' +
        new Date().toLocaleString('zh-CN', {
          month: 'numeric',
          day: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        }),
    created: Date.now(),
    kind,
    notes,
    markers: [],
  }
}
export function clock(t = 0) {
  const stamp = Math.floor(Math.max(0, t))
  return [Math.floor(stamp / 3600), Math.floor(stamp / 60) % 60, stamp % 60]
    .slice(stamp >= 3600 ? 0 : 1)
    .map((n) => String(n).padStart(2, '0'))
    .join(':')
}
export function date(t: number) {
  return new Date(t).toLocaleString('zh-CN', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}
export function text(r: Entry) {
  return [r.title, r.notes, ...r.markers.map((m) => m.text)].join('\n')
}
export function markdown(r: Entry) {
  const lines = r.markers.map(
    (m) => '- ' + (m.task ? (m.done ? '[x] ' : '[ ] ') : '') + clock(m.at) + ' ' + m.text,
  )
  return (
    [
      '# ' + r.title,
      date(r.created) + ' · ' + kinds[r.kind],
      r.notes,
      ...(lines.length ? ['## 时间标记与待办', lines.join('\n')] : []),
    ].join('\n\n') + '\n'
  )
}
export function err(e: unknown) {
  const msg = e instanceof Error ? e.message : String(e)
  if (/denied|notallowed|not permitted/i.test(msg))
    return '未获得权限，请在系统设置的「隐私与安全性」中检查麦克风、摄像头或屏幕录制。'
  if (/device not found|notfound/i.test(msg)) return '未检测到可用设备，请检查系统输入。'
  if (/fetch failed|ECONNREFUSED/i.test(msg)) return '无法连接本机 Ollama。请检查服务和模型名称。'
  return msg.replace(/^Error invoking remote method .*?: Error: /, '')
}
