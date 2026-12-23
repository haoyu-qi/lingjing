import { useEffect, useRef, useState } from 'react'
import {
  IconArrowUp,
  IconCopy,
  IconDeviceDesktop,
  IconMessages,
  IconMicrophone,
  IconMicrophoneOff,
  IconPhoneOff,
  IconUser,
  IconVideo,
  IconVideoOff,
} from '@tabler/icons-react'
import { api, err, type Signal } from './model'
import { Action, Tool } from './ui'
import { windowStream } from './capture'

type Props = {
  notify: (s: string) => void
  leave: () => void
  busy: (state: boolean) => void
  select: (fn: (id: string) => void) => void
}
export function Conference({ notify, leave, busy, select }: Props) {
  const [phase, setPhase] = useState<'setup' | 'host' | 'guest'>('setup')
  const [status, setStatus] = useState('会前检查'),
    [pending, setPending] = useState(''),
    [invite, setInvite] = useState('')
  const [ready, setReady] = useState(false),
    [chat, setChat] = useState(false),
    [text, setText] = useState('')
  const [messages, setMessages] = useState<string[]>([])
  const [mic, setMic] = useState(false),
    [cam, setCam] = useState(false),
    [share, setShare] = useState(false)
  const [remoteCam, setRemoteCam] = useState(false),
    [remoteMic, setRemoteMic] = useState(false)
  const local = useRef(new MediaStream()),
    remote = useRef(new MediaStream())
  const preview = useRef<HTMLVideoElement>(null),
    guest = useRef<HTMLVideoElement>(null)
  const pc = useRef<RTCPeerConnection | null>(null),
    mounted = useRef(true)
  const [requesting, setRequesting] = useState(false)
  const enabled = () => ({
    type: 'devices',
    mic: local.current.getAudioTracks().length > 0,
    cam: local.current.getVideoTracks().length > 0,
  })
  useEffect(() => {
    mounted.current = true
    const unlisten = api.on('room', async (msg) => {
      try {
        switch (msg.type) {
          case 'pending':
            setPending(msg.ip ?? '未知设备')
            return
          case 'waiting':
            setStatus('等待主持人批准')
            return
          case 'left':
            pc.current?.close()
            pc.current = null
            setReady(false)
            setPending('')
            setChat(false)
            setMessages([])
            setText('')
            setRemoteCam(false)
            setRemoteMic(false)
            setStatus('对方已离开或无法连接，请重新进入会议')
            return
          case 'chat':
            if (typeof msg.text === 'string') setMessages((old) => [...old.slice(-199), '对方　' + msg.text])
            return
          case 'devices':
            setRemoteCam(!!msg.cam)
            setRemoteMic(!!msg.mic)
            return
          case 'create-offer':
          case 'admitted': {
            setReady(true)
            setStatus('正在连接媒体')
            const peer = new RTCPeerConnection({ iceServers: [] })
            pc.current = peer
            remote.current = new MediaStream()
            if (guest.current) guest.current.srcObject = remote.current
            peer.ontrack = (e) => remote.current.addTrack(e.track)
            peer.onconnectionstatechange = () => {
              if (peer !== pc.current) return
              if (peer.connectionState === 'connected') setStatus('已连接 · 2 人')
              if (['failed', 'disconnected'].includes(peer.connectionState))
                setStatus('媒体连接中断 · 仍可聊天')
            }
            peer.onicecandidate = (e) => {
              if (e.candidate) api.signal({ type: 'ice', ice: e.candidate.toJSON() })
            }
            await api.signal(enabled())
            if (msg.type === 'create-offer') {
              for (const k of ['audio', 'video'])
                peer.addTransceiver(local.current.getTracks().find((t) => t.kind === k) ?? k, {
                  direction: 'sendrecv',
                })
              await peer.setLocalDescription(await peer.createOffer())
              await api.signal({ type: 'offer', sdp: peer.localDescription!.toJSON() })
            }
            return
          }
          default:
            break
        }
        const peer = pc.current
        if (!peer) return
        if (msg.type === 'offer' && msg.sdp) {
          await peer.setRemoteDescription(msg.sdp)
          for (const tr of peer.getTransceivers()) {
            tr.direction = 'sendrecv'
            const track = local.current.getTracks().find((t) => t.kind === tr.receiver.track.kind)
            if (track) await tr.sender.replaceTrack(track)
          }
          await peer.setLocalDescription(await peer.createAnswer())
          await api.signal({ type: 'answer', sdp: peer.localDescription!.toJSON() })
        } else if (msg.type === 'answer' && msg.sdp) await peer.setRemoteDescription(msg.sdp)
        else if (msg.type === 'ice' && msg.ice) await peer.addIceCandidate(msg.ice)
      } catch (e) {
        notify(err(e))
      }
    })
    return () => {
      mounted.current = false
      unlisten()
      pc.current?.close()
      local.current.getTracks().forEach((t) => t.stop())
      api.leave()
    }
  }, [])
  useEffect(() => {
    if (preview.current) preview.current.srcObject = local.current
    if (guest.current) guest.current.srcObject = remote.current
  }, [phase, ready, cam, share])
  async function toggle(kind: 'audio' | 'video', id?: string) {
    if (requesting) return
    setRequesting(true)
    const old = local.current.getTracks().find((t) => t.kind === kind)
    let track: MediaStreamTrack | undefined
    try {
      if (!old || id) {
        const stream = id
          ? await windowStream(id)
          : await navigator.mediaDevices.getUserMedia({ [kind]: true })
        track = stream.getTracks()[0]
        if (!mounted.current) {
          track.stop()
          return
        }
        track.onended = () => {
          if (track && local.current.getTracks().includes(track)) toggle(kind)
        }
      }
      const trans = pc.current?.getTransceivers().find((t) => t.receiver.track.kind === kind)
      await trans?.sender.replaceTrack(track ?? null)
      if (old) {
        old.stop()
        local.current.removeTrack(old)
      }
      if (track) local.current.addTrack(track)
      if (kind === 'audio') setMic(!!track)
      else {
        setCam(!!track)
        setShare(!!id)
      }
      if (pc.current) await api.signal(enabled())
    } catch (e) {
      track?.stop()
      notify(err(e))
    } finally {
      setRequesting(false)
    }
  }
  async function enter(host: boolean) {
    try {
      if (host) {
        const url = await api.host()
        setInvite(url)
        setStatus(url.includes('127.0.0.1') ? '仅本机 · 未找到局域网地址' : '等待对方加入')
      } else {
        await api.join(invite)
        setStatus('正在申请加入')
      }
      setPhase(host ? 'host' : 'guest')
      busy(true)
    } catch (e) {
      notify(err(e))
    }
  }
  function send(msg: Signal) {
    api.signal(msg).catch((e) => notify(err(e)))
  }
  return (
    <div className="conference">
      <div className="call-body">
        <div className="call-title line">
          <h2>{phase === 'setup' ? '视频会议' : '局域网会议'}</h2>
          <span className="grow" />
          <span className="meta">{status}</span>
        </div>
        <div className={'tiles' + (ready ? ' pair' : '')}>
          <div className="tile">
            <video ref={preview} muted autoPlay playsInline hidden={!cam} className={share ? '' : 'mirror'} />
            {!cam && (
              <>
                <IconUser size={40} />
                <p>摄像头已关闭</p>
              </>
            )}
            <small>
              {mic ? <IconMicrophone /> : <IconMicrophoneOff />}
              {share ? '正在共享窗口' : '我'}
            </small>
          </div>
          {ready && (
            <div className="tile">
              <video ref={guest} autoPlay playsInline hidden={!remoteCam} />
              {!remoteCam && <IconUser size={40} />}
              <small>{remoteMic ? <IconMicrophone /> : <IconMicrophoneOff />}对方</small>
            </div>
          )}
        </div>
        {pending && (
          <div className="line admission">
            {pending} 申请加入
            <span className="grow" />
            <Action
              onClick={() => {
                send({ type: 'deny' })
                setPending('')
              }}
            >
              拒绝
            </Action>
            <Action
              className="primary"
              onClick={() => {
                send({ type: 'admit' })
                setPending('')
              }}
            >
              允许加入
            </Action>
          </div>
        )}
        {phase === 'setup' ? (
          <>
            <p>两人视频会议，仅限可信局域网。邀请和聊天通过本地网络传输。</p>
            <div className="line">
              <Action className="primary" icon={IconVideo} onClick={() => enter(true)}>
                发起会议
              </Action>
              <input
                className="field grow"
                aria-label="邀请链接"
                value={invite}
                onChange={(e) => setInvite(e.target.value)}
                placeholder="粘贴灵镜邀请链接"
              />
              <Action className="filled" disabled={!invite.trim()} onClick={() => enter(false)}>
                加入
              </Action>
            </div>
          </>
        ) : (
          phase === 'host' &&
          !ready && (
            <div className="line invite">
              <code>{invite}</code>
              <Action
                icon={IconCopy}
                onClick={() => navigator.clipboard.writeText(invite).then(() => notify('已复制邀请链接'))}
              >
                复制邀请
              </Action>
            </div>
          )
        )}
        <div className="line controls">
          <Tool
            label={mic ? '静音' : '打开麦克风'}
            icon={mic ? IconMicrophone : IconMicrophoneOff}
            active={mic}
            disabled={requesting}
            onClick={() => toggle('audio')}
          />
          <Tool
            label={cam ? '关闭画面' : '打开摄像头'}
            icon={cam ? IconVideo : IconVideoOff}
            active={cam}
            disabled={requesting}
            onClick={() => toggle('video')}
          />
          {ready && (
            <>
              <Tool
                label={share ? '停止共享' : '共享窗口'}
                icon={IconDeviceDesktop}
                active={share}
                onClick={() => (share ? toggle('video') : select((id) => toggle('video', id)))}
              />
              <Tool label="聊天" icon={IconMessages} active={chat} onClick={() => setChat(!chat)} />
            </>
          )}
          <Action icon={IconPhoneOff} className="danger" onClick={leave}>
            {phase === 'setup' ? '取消' : '离开会议'}
          </Action>
        </div>
      </div>
      {chat && (
        <aside className="inspector">
          <h3>会中聊天</h3>
          <div className="scroll grow">
            {messages.map((m, i) => (
              <p className="chatline" key={i}>
                {m}
              </p>
            ))}
          </div>
          <form
            className="line field"
            onSubmit={(e) => {
              e.preventDefault()
              if (ready && text.trim()) {
                send({ type: 'chat', text })
                setMessages((m) => [...m.slice(-199), '我　' + text])
                setText('')
              }
            }}
          >
            <input
              aria-label="发送消息"
              placeholder="写消息"
              maxLength={2000}
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
            <Tool type="submit" label="发送" icon={IconArrowUp} disabled={!ready || !text.trim()} />
          </form>
        </aside>
      )}
    </div>
  )
}
