import { useState, useRef, useEffect } from 'react'
import {
  IconArrowUp,
  IconBookmark,
  IconCheck,
  IconCopy,
  IconDownload,
  IconFileText,
  IconListCheck,
  IconMicrophone,
  IconPin,
  IconPlayerPause,
  IconPlayerPlay,
  IconPlayerStop,
  IconScan,
  IconSparkles,
  IconTrash,
  IconX,
} from '@tabler/icons-react'
import { api, clock, date, err, kinds, markdown, templates, type Entry, type Marker } from './model'
import { Meter } from './Artwork'
import type { Capture } from './capture'
import { Action, Blank, Choice, Tool } from './ui'

export type Panel = 'markers' | 'tasks' | 'ask' | null
type Props = {
  record: Entry
  edit: (patch: Partial<Entry>) => void
  remove: () => void
  base: string
  notify: (s: string) => void
  cap: Capture
  panel: Panel
  setPanel: (p: Panel) => void
  model: string
}
export function Detail({ record: r, edit, remove, base, notify, cap, panel, setPanel, model }: Props) {
  const live = cap.live?.id === r.id
  const video = useRef<HTMLVideoElement>(null),
    audio = useRef<HTMLAudioElement>(null)
  const [t, setT] = useState(0),
    [ocr, setOCR] = useState(false)
  const [mark, setMark] = useState(''),
    [query, setQuery] = useState(''),
    [loading, setLoading] = useState(false),
    [answer, setAnswer] = useState('')
  const time = live ? cap.time : t
  const latest = useRef(r)
  latest.current = r
  const media = () => (r.video ? video.current : audio.current)
  useEffect(() => {
    if (live && video.current && cap.stream) video.current.srcObject = cap.stream
  }, [live, cap.stream])
  function jump(at: number) {
    const el = media()
    if (el && !live) {
      el.currentTime = at
      el.play().catch((e) => notify(err(e)))
    }
  }
  function add(text: string, task = false, at = time) {
    const entry = { at, text: text.trim() || '重点 ' + clock(at), task }
    edit({ markers: [...latest.current.markers, entry] })
    setMark('')
    setPanel(task ? 'tasks' : 'markers')
  }
  function update(i: number, value?: Marker) {
    edit({ markers: r.markers.flatMap((m, j) => (j !== i ? [m] : value ? [value] : [])) })
  }
  async function scan() {
    const el = video.current
    if (!el?.videoWidth) return notify('请先播放到需要识别的画面')
    const canvas = document.createElement('canvas')
    const scale = Math.min(1, 1920 / el.videoWidth)
    canvas.width = el.videoWidth * scale
    canvas.height = el.videoHeight * scale
    canvas.getContext('2d')!.drawImage(el, 0, 0, canvas.width, canvas.height)
    setOCR(true)
    try {
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.93))
      if (!blob) throw Error('画面不可用')
      const result = await api.ocr(new Uint8Array(await blob.arrayBuffer()))
      if (result && video.current === el) add(result, false, time)
      else notify('画面中未识别到文字')
    } catch (e) {
      notify(err(e))
    } finally {
      setOCR(false)
    }
  }
  const hits = query.trim()
    ? [...r.notes.split('\n').map((text) => ({ text, at: -1 })), ...r.markers].filter((m) =>
        m.text.toLowerCase().includes(query.trim().toLowerCase()),
      )
    : []
  async function ask() {
    if (!query.trim() || loading || !model.trim()) return
    const context = r.notes + '\n' + r.markers.map((m) => clock(m.at) + ' ' + m.text).join('\n')
    if (!context.trim()) return notify('请先写笔记或添加标记')
    setLoading(true)
    try {
      setAnswer(
        await api.ask(
          model.trim(),
          '仅根据以下本机笔记作答，保留已有时间码，没有依据的内容请说明。\n' +
            context.slice(0, 20000) +
            '\n问题：' +
            query,
        ),
      )
    } catch (e) {
      notify(err(e))
    } finally {
      setLoading(false)
    }
  }
  const attrs = {
    src: base + r.file,
    controls: true,
    preload: 'metadata',
    onTimeUpdate: () => setT(media()?.currentTime || 0),
    onError: () => notify('无法播放，请检查文件和媒体编码'),
  }
  const list = r.markers
    .map((m, i) => ({ ...m, i }))
    .filter((m) => panel !== 'tasks' || m.task)
    .sort((a, b) => a.at - b.at)
  return (
    <>
      <div className="detail">
        <div className="detail-head line">
          <Choice
            icon={IconFileText}
            label="记录类型"
            value={r.kind}
            change={(kind) => edit({ kind })}
            items={kinds}
          />
          <span className="grow" />
          {!live && (
            <>
              <Tool
                label={r.pinned ? '取消置顶' : '置顶'}
                icon={IconPin}
                active={r.pinned}
                onClick={() => edit({ pinned: !r.pinned })}
              />
              <Tool
                label="复制 Markdown"
                icon={IconCopy}
                onClick={() =>
                  navigator.clipboard.writeText(markdown(r)).then(() => notify('已复制到剪贴板'))
                }
              />
              <Tool
                label="导出 Markdown"
                icon={IconDownload}
                onClick={() =>
                  api
                    .exportNote(r.title, markdown(r))
                    .then((ok) => ok && notify('已导出 Markdown'))
                    .catch((e) => notify(err(e)))
                }
              />
              <Tool label="删除记录" icon={IconTrash} onClick={remove} />
            </>
          )}
        </div>
        <div className="scroll">
          <div className="paper">
            <input
              className="title"
              aria-label="编辑记录标题"
              value={r.title}
              placeholder="未命名记录"
              maxLength={150}
              onChange={(e) => edit({ title: e.target.value })}
              onBlur={() => {
                if (!r.title.trim()) edit({ title: '未命名记录' })
              }}
            />
            <div className="meta">
              {date(r.created)}　·　
              {live
                ? cap.paused
                  ? '已暂停'
                  : '正在记录'
                : r.file
                  ? r.video
                    ? '视频'
                    : '音频'
                  : '文字记录'}{' '}
              {r.duration ? ' · ' + clock(r.duration) : ''}
            </div>
            {r.file &&
              (live ? (
                r.video ? (
                  <video className="play" ref={video} autoPlay muted playsInline />
                ) : null
              ) : r.video ? (
                <video className="play" ref={video} {...attrs} />
              ) : (
                <audio ref={audio} {...attrs} />
              ))}
            {live && (
              <div className="recorder line">
                <i className={'dot ' + (cap.paused ? 'paused' : 'red')} />
                {cap.stream?.getAudioTracks().length ? <IconMicrophone /> : null}
                <strong>{clock(time)}</strong>
                {cap.stream && <Meter stream={cap.stream} paused={cap.paused} />}
                <span className="grow" />
                <Tool
                  label={cap.paused ? '继续录制' : '暂停录制'}
                  icon={cap.paused ? IconPlayerPlay : IconPlayerPause}
                  onClick={cap.pause}
                />
                <Action icon={IconPlayerStop} className="danger" disabled={cap.busy} onClick={cap.stop}>
                  结束并保存
                </Action>
              </div>
            )}
            <div className="line paper-tools">
              <h3>笔记</h3>
              <span className="grow" />
              {!r.notes && templates[r.kind] && (
                <Action onClick={() => edit({ notes: templates[r.kind] })}>插入提纲</Action>
              )}
              {r.video && (
                <Action icon={IconScan} disabled={ocr} onClick={scan}>
                  {ocr ? '识别中' : '提取画面文字'}
                </Action>
              )}
              <Action icon={IconBookmark} onClick={() => add('')}>
                标重点
              </Action>
            </div>
            <textarea
              className="notes"
              aria-label="编辑笔记"
              placeholder="写下要点、想法或会后需要跟进的事…"
              value={r.notes}
              onChange={(e) => edit({ notes: e.target.value })}
            />
          </div>
        </div>
      </div>
      {panel && (
        <aside className="inspector">
          <div className="line">
            <h3>
              {panel === 'markers'
                ? '时间标记'
                : panel === 'tasks'
                  ? '待办事项'
                  : model.trim()
                    ? '问本机模型'
                    : '查找原文'}
            </h3>
            <span className="grow" />
            <Tool label="关闭面板" icon={IconX} onClick={() => setPanel(null)} />
          </div>
          {panel === 'ask' ? (
            <>
              <p>
                {model.trim()
                  ? '仅提交这条记录的文字 · ' + model
                  : '按关键词查找笔记和标记，可在设置中接入本机模型。'}
              </p>
              <form
                className="field line"
                onSubmit={(e) => {
                  e.preventDefault()
                  ask()
                }}
              >
                <input
                  aria-label="查找或提问"
                  placeholder={model ? '输入问题' : '输入关键词'}
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value)
                    setAnswer('')
                  }}
                />
                {model && <Action type="submit" icon={IconArrowUp} aria-label="提问" disabled={loading} />}
              </form>
              <div className="scroll">
                {loading && <p>正在查询本机模型…</p>}
                {answer && (
                  <>
                    <p className="answer">{answer}</p>
                    <Action
                      className="filled"
                      onClick={() => {
                        edit({ notes: r.notes + '\n\n' + answer })
                        setAnswer('')
                      }}
                    >
                      插入笔记
                    </Action>
                  </>
                )}
                {hits.map((hit, i) => (
                  <button key={i} onClick={() => hit.at >= 0 && jump(hit.at)} className="hit">
                    {hit.at >= 0 ? clock(hit.at) : '笔记'}　{hit.text}
                  </button>
                ))}
                {!loading && query && !hits.length && !answer && (
                  <Blank icon={IconSparkles}>没有匹配的原文</Blank>
                )}
              </div>
            </>
          ) : (
            <>
              <form
                className="line field"
                onSubmit={(e) => {
                  e.preventDefault()
                  if (mark.trim()) add(mark, panel === 'tasks')
                }}
              >
                <input
                  placeholder={panel === 'tasks' ? '添加待办' : '标记此处 ' + clock(time)}
                  aria-label="添加内容"
                  value={mark}
                  onChange={(e) => setMark(e.target.value)}
                />
                <Tool label="添加" type="submit" icon={IconArrowUp} disabled={!mark.trim()} />
              </form>
              <div className="scroll">
                {!list.length && (
                  <Blank icon={panel === 'tasks' ? IconListCheck : IconBookmark}>
                    {panel === 'tasks' ? '还没有待办事项' : '标记后可以回到对应片段'}
                  </Blank>
                )}
                {list.map(({ i, ...m }) => (
                  <div className="marker" key={i}>
                    <div className="line">
                      <button disabled={live || !r.file} onClick={() => jump(m.at)}>
                        {clock(m.at)}
                      </button>
                      <span className="grow" />
                      <Tool
                        label={m.task ? '移出待办' : '转为待办'}
                        active={m.task}
                        icon={IconListCheck}
                        onClick={() => update(i, { ...m, task: !m.task, done: false })}
                      />
                      <Tool label="移除" icon={IconX} onClick={() => update(i)} />
                    </div>
                    <div className="line">
                      {m.task && (
                        <Action
                          icon={m.done ? IconCheck : undefined}
                          className="box"
                          aria-label="完成待办"
                          active={m.done}
                          onClick={() => update(i, { ...m, done: !m.done })}
                        />
                      )}
                      <textarea
                        className={m.done ? 'done' : ''}
                        value={m.text}
                        aria-label="编辑标记"
                        onChange={(e) => update(i, { ...m, text: e.target.value })}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </aside>
      )}
    </>
  )
}
