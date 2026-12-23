import { useEffect, useRef, useState } from 'react'
import { api, create, err, type Entry, type Kind } from './model'

export async function windowStream(id: string) {
  await api.choose(id)
  return navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 15 }, audio: false })
}
type Active = {
  draft: Entry
  recorder: MediaRecorder
  stream: MediaStream
  started: number
  elapsed: number
  stopping: boolean
}

export function useCapture(done: (r: Entry) => void, notify: (s: string) => void) {
  const current = useRef<Active | null>(null)
  const [live, setLive] = useState<Entry | null>(null)
  const [paused, setPaused] = useState(false)
  const [time, setTime] = useState(0)
  const [busy, setBusy] = useState(false)
  const pending = useRef(false)
  function elapsed() {
    const a = current.current
    return a ? a.elapsed + (a.recorder.state === 'recording' ? (performance.now() - a.started) / 1000 : 0) : 0
  }
  useEffect(() => {
    if (!live || paused) return
    const timer = setInterval(() => setTime(elapsed()), 250)
    return () => clearInterval(timer)
  }, [!!live, paused])
  function edit(patch: Partial<Entry>) {
    const a = current.current
    if (!a) return
    a.draft = { ...a.draft, ...patch }
    setLive(a.draft)
    api.draft(a.draft).catch((e) => notify(err(e)))
  }
  function pause() {
    const a = current.current
    if (!a || a.stopping) return
    if (a.recorder.state === 'paused') {
      a.started = performance.now()
      a.recorder.resume()
      setPaused(false)
    } else if (a.recorder.state === 'recording') {
      a.elapsed = elapsed()
      a.recorder.pause()
      setTime(a.elapsed)
      setPaused(true)
    }
  }
  function stop() {
    const a = current.current
    if (!a || a.stopping) return
    a.stopping = true
    a.elapsed = elapsed()
    setBusy(true)
    if (a.recorder.state !== 'inactive') a.recorder.stop()
    a.stream.getTracks().forEach((t) => t.stop())
  }
  async function start(kind: Kind, title: string, sourceId?: string, mic = true) {
    if (pending.current || current.current) return
    pending.current = true
    setBusy(true)
    const stream = new MediaStream()
    try {
      if (sourceId) {
        const windowMedia = await windowStream(sourceId)
        windowMedia.getVideoTracks().forEach((t) => stream.addTrack(t))
      }
      if (mic) {
        const sound = await navigator.mediaDevices.getUserMedia({ audio: true })
        sound.getTracks().forEach((t) => stream.addTrack(t))
      }
      const video = !!sourceId
      const recorder = new MediaRecorder(stream, {
        mimeType: video ? 'video/webm;codecs=vp8' : 'audio/webm;codecs=opus',
      })
      const seed = { ...create(kind, title), video }
      const file = await api.begin(seed)
      const draft = { ...seed, id: file.split('.')[0], file }
      const a: Active = { draft, recorder, stream, started: performance.now(), elapsed: 0, stopping: false }
      let writes = Promise.resolve(),
        failure = ''
      recorder.ondataavailable = ({ data }) => {
        if (!data.size || failure) return
        writes = writes
          .then(async () => api.append(file, new Uint8Array(await data.arrayBuffer())))
          .catch((e) => {
            failure = err(e)
            stop()
          })
      }
      recorder.onerror = () => {
        failure = '录制中断，请核对已保存的片段'
        stop()
      }
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop())
        try {
          await writes
          await api.finish(file)
          done({ ...a.draft, duration: a.elapsed })
          if (failure) notify(failure)
        } catch (e) {
          notify(err(e))
        } finally {
          current.current = null
          setLive(null)
          setBusy(false)
          setPaused(false)
        }
      }
      stream.getTracks().forEach((track) => track.addEventListener('ended', stop, { once: true }))
      recorder.start(1000)
      current.current = a
      setTime(0)
      setLive(draft)
      setPaused(false)
      return true
    } catch (e) {
      stream.getTracks().forEach((t) => t.stop())
      notify(err(e))
      return false
    } finally {
      pending.current = false
      setBusy(false)
    }
  }
  return { live, stream: current.current?.stream, time, busy, paused, edit, start, stop, pause }
}
export type Capture = ReturnType<typeof useCapture>
