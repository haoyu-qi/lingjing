import { useEffect, useState, type FormEvent } from 'react';
import { createRoot } from 'react-dom/client';
import {
  ArrowLeft, ArrowRight, AudioLines, Captions, ChevronDown, ChevronRight, CircleHelp,
  FileText, Headphones, House, LayoutPanelTop, MessageSquare, Mic, MicOff,
  Monitor, MonitorUp, Phone, PhoneOff, Radio, Settings, Sparkles, Users,
  Video, VideoOff, X,
} from 'lucide-react';
import './styles.css';

type Page = 'home' | 'conference' | 'preflight' | 'room' | 'output' | 'terminal'
  | 'records' | 'record' | 'models' | 'settings' | 'assistant';
type Layout = 'gallery' | 'speaker' | 'share';
type RoomPanel = 'members' | 'chat' | 'captions';
type Mode = 'edge' | 'server';
type EditorView = 'notes' | 'map' | 'cards';

const pages: Page[] = [
  'home', 'conference', 'preflight', 'room', 'output', 'terminal',
  'records', 'record', 'models', 'settings', 'assistant',
];
const initialPage = () => {
  const hash = window.location.hash.replace(/^#\/?/, '') as Page;
  return pages.includes(hash) ? hash : 'home';
};
const people = [
  { name: '林岚', initial: '林', color: '#6e9eff', background: '#223456', role: '主持人' },
  { name: '陈舟', initial: '陈', color: '#5bc9d0', background: '#203942', role: '参会者' },
  { name: '周澄', initial: '周', color: '#9eadd1', background: '#2a334c', role: '参会者' },
  { name: '王宁', initial: '王', color: '#c7a4d0', background: '#3a3047', role: '参会者' },
];
const recordRows = [
  { title: '产品周会', source: '局域网会议', date: '今天 09:30', duration: '34 分钟' },
  { title: '会场接入联调', source: '麦克风录音', date: '昨天 15:10', duration: '18 分钟' },
  { title: '会议室设备验收', source: '系统声音', date: '12 月 2 日', duration: '26 分钟' },
];
const captions = [
  { name: '林岚', time: '00:18', text: '这次先确认会场和第三方输出两条主流程。' },
  { name: '陈舟', time: '01:42', text: '虚拟设备准备就绪后，请从第三方软件里选择对应的摄像头和麦克风。' },
  { name: '周澄', time: '03:07', text: '小窗口下也要能直接访问离会和停止输出。' },
];
const navigation = [
  { page: 'home', label: '工作台', Icon: House },
  { page: 'conference', label: '视频会议', Icon: Video },
  { page: 'terminal', label: '软终端', Icon: Phone },
  { page: 'output', label: '第三方会议接入', Icon: MonitorUp },
  { page: 'records', label: '记录库', Icon: FileText },
  { page: 'models', label: '模型服务', Icon: Sparkles },
] as const;
const labels: Record<Page, string> = {
  home: '工作台', conference: '视频会议', preflight: '会前检查', room: '会场',
  output: '第三方会议接入', terminal: 'H.323 / SIP 软终端', records: '记录库',
  record: '记录详情', models: '模型服务', settings: '设置', assistant: '悬浮录音',
};
const layoutLabels: Record<Layout, string> = { gallery: '宫格', speaker: '发言者', share: '共享优先' };
const panelLabels: Record<RoomPanel, string> = { members: '成员', chat: '聊天', captions: '字幕' };
const elapsedLabel = (seconds: number) =>
  [Math.floor(seconds / 60), seconds % 60].map((part) => String(part).padStart(2, '0')).join(':');

function App() {
  const [page, setPage] = useState(initialPage);
  const [meetingName, setMeetingName] = useState('产品周会');
  const [meetingCode, setMeetingCode] = useState('');
  const [joinError, setJoinError] = useState('');
  const [mode, setMode] = useState<Mode>('edge');
  const [inRoom, setInRoom] = useState(false);
  const [joinedAt, setJoinedAt] = useState(() => Date.now());
  const [seconds, setSeconds] = useState(0);
  const [mic, setMic] = useState(true);
  const [camera, setCamera] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [layout, setLayout] = useState<Layout>('gallery');
  const [panel, setPanel] = useState<RoomPanel | null>(null);
  const [messages, setMessages] = useState([{ author: '陈舟', text: '会前检查完成，可以开始。' }]);
  const [draft, setDraft] = useState('');
  const [output, setOutput] = useState<'preview' | 'live' | 'idle'>('preview');
  const [sources, setSources] = useState({ camera: true, share: true, audio: true });
  const [protocol, setProtocol] = useState<'H.323' | 'SIP'>('H.323');
  const [address, setAddress] = useState('');
  const [call, setCall] = useState<'idle' | 'incoming' | 'connected'>('idle');
  const [videoState, setVideoState] = useState<'video' | 'waiting' | 'interrupted'>('video');
  const [dialError, setDialError] = useState('');
  const [recording, setRecording] = useState<'system' | 'mic' | null>(null);
  const [addedRecord, setAddedRecord] = useState<string | null>(null);
  const [selectedRecord, setSelectedRecord] = useState(recordRows[0].title);
  const [recordView, setRecordView] = useState<EditorView>('notes');
  const [editing, setEditing] = useState(false);
  const [notes, setNotes] = useState('先验收会议入场和第三方输出，再核对小窗口中的离会与停止按钮。');
  const [seek, setSeek] = useState(0);
  const [asr, setAsr] = useState('本机流式');
  const [summaryModel, setSummaryModel] = useState('本机模型');

  useEffect(() => {
    const update = () => setPage(initialPage());
    window.addEventListener('hashchange', update);
    return () => window.removeEventListener('hashchange', update);
  }, []);
  useEffect(() => {
    if (!inRoom) return;
    const timer = window.setInterval(() => setSeconds(Math.floor((Date.now() - joinedAt) / 1000)), 1000);
    return () => window.clearInterval(timer);
  }, [inRoom, joinedAt]);

  function go(next: Page) {
    setPage(next);
    window.location.hash = next;
    window.scrollTo(0, 0);
  }
  function startPreflight() {
    setMeetingName('产品周会');
    setMode('edge');
    go('preflight');
  }
  function join(event: FormEvent) {
    event.preventDefault();
    const code = meetingCode.trim().replace(/\s/g, '');
    if (!/^\d{6,9}$/.test(code)) {
      setJoinError('请输入 6–9 位会议号');
      return;
    }
    setJoinError('');
    setMeetingName('会议 ' + code);
    go('preflight');
  }
  function enter() {
    setJoinedAt(Date.now());
    setSeconds(0);
    setPanel(null);
    setLayout('gallery');
    setSharing(false);
    setInRoom(true);
    go('room');
  }
  function leave() {
    setInRoom(false);
    setSharing(false);
    setOutput('idle');
    go('home');
  }
  function sendMessage(event: FormEvent) {
    event.preventDefault();
    if (!draft.trim()) return;
    setMessages((current) => [...current, { author: '林岚', text: draft.trim() }]);
    setDraft('');
  }
  function dial(event: FormEvent) {
    event.preventDefault();
    if (!address.trim()) {
      setDialError(protocol === 'H.323' ? '请输入终端 IPv4 地址' : '请输入 SIP 地址');
      return;
    }
    const input = address.trim();
    const valid = protocol === 'SIP' ? /^sip:[^\s@]+@[^\s@]+$/i.test(input) : isIpv4Target(input);
    if (!valid) {
      setDialError(protocol === 'H.323' ? '请使用 IPv4 或 IPv4:端口格式' : '请使用 sip:用户@主机 格式');
      return;
    }
    setDialError('');
    setVideoState('waiting');
    setCall('connected');
  }
  function openRecord(title: string) {
    setSelectedRecord(title);
    setRecordView('notes');
    setEditing(false);
    setSeek(0);
    go('record');
  }

  function joinForm() {
    return <form className="join-form" onSubmit={join}>
      <label htmlFor="meeting-code">会议号</label>
      <input id="meeting-code" inputMode="numeric" placeholder="输入 6–9 位会议号"
        value={meetingCode} aria-invalid={!!joinError} onChange={(event) => {
          setMeetingCode(event.target.value);
          setJoinError('');
        }} />
      {joinError && <span className="field-error" role="alert">{joinError}</span>}
      <button className="button secondary" type="submit">加入会议<ArrowRight size={16} /></button>
    </form>;
  }

  function meetingTiles(kind: Layout, preview = false, showPeople = true) {
    const list = !showPeople ? [] : kind === 'speaker' ? people.slice(0, 1) : people;
    return <div className={'tiles tiles-' + kind + (preview ? ' tiles-preview' : '') + (!showPeople ? ' single-source' : '')}>
      {kind === 'share' && <div className="share-canvas">
        {sharing ? <><Monitor size={30} /><strong>正在共享 · 产品周会</strong></> : <><Monitor size={30} /><strong>等待共享内容</strong></>}
      </div>}
      {list.map((person, index) => <div className={'person-tile' + (index === 0 ? ' speaker-tile' : '')}
        style={{ backgroundColor: person.background }} key={person.name}>
        <div className="person-avatar" style={{ color: person.color }}>{person.initial}</div>
        <span className="person-name">{person.name}{index === 0 && !preview && <small>主持人</small>}</span>
        {index === 0 && <AudioLines size={16} className="tile-audio" aria-label="正在发言" />}
        {index > 1 && <MicOff size={15} className="tile-audio muted" aria-label="麦克风已静音" />}
      </div>)}
    </div>;
  }

  if (page === 'room') {
    return <main className="meeting-window">
      <header className="meeting-header">
        <div className="meeting-identity"><span className="meeting-logo"><Video size={19} /></span>
          <div><h1>{meetingName}</h1><span>{mode === 'edge' ? '局域网直连' : '服务会议'} · 演示原型</span></div>
        </div>
        <div className="meeting-status"><span className="status-dot" />{elapsedLabel(seconds)}</div>
        <label className="layout-selector"><LayoutPanelTop size={17} /><span className="sr-only">会场布局</span>
          <select value={layout} onChange={(event) => setLayout(event.target.value as Layout)}>
            {Object.entries(layoutLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select><ChevronDown size={13} />
        </label>
      </header>
      <div className="meeting-body">
        <div className="meeting-stage">{meetingTiles(layout)}</div>
        {panel && <aside className="meeting-drawer" aria-label={panelLabels[panel]}>
          <div className="drawer-heading">
            <div className="switch-tabs">{(Object.keys(panelLabels) as RoomPanel[]).map((name) =>
              <button key={name} type="button" aria-pressed={panel === name}
                onClick={() => setPanel(name)}>{panelLabels[name]}</button>)}</div>
            <button type="button" className="plain-icon" aria-label="收起侧栏" onClick={() => setPanel(null)}><X size={16} /></button>
          </div>
          {panel === 'members' && <div className="drawer-list">{people.map((person) => <div className="member" key={person.name}>
            <span className="avatar small">{person.initial}</span><span>{person.name}</span><small>{person.role}</small>
          </div>)}</div>}
          {panel === 'chat' && <>
            <div className="drawer-list" aria-live="polite">{messages.map((message, index) => <div className="chat-message" key={index}>
              <small>{message.author}</small><p>{message.text}</p>
            </div>)}</div>
            <form className="message-form" onSubmit={sendMessage}>
              <input aria-label="聊天消息" value={draft} onChange={(event) => setDraft(event.target.value)} placeholder="输入消息" />
              <button className="button primary" type="submit" disabled={!draft.trim()}>发送</button>
            </form>
          </>}
          {panel === 'captions' && <div className="drawer-list"><p className="muted-text">转写来源 · {asr}</p>
            {captions.map((caption) => <div key={caption.time} className="chat-message"><small>{caption.name} · {caption.time}</small><p>{caption.text}</p></div>)}
          </div>}
        </aside>}
      </div>
      <footer className="meeting-toolbar">
        <Control label={mic ? '静音' : '取消静音'} Icon={mic ? Mic : MicOff} onClick={() => setMic(!mic)} pressed={!mic} />
        <Control label={camera ? '关闭摄像头' : '开启摄像头'} Icon={camera ? Video : VideoOff} onClick={() => setCamera(!camera)} pressed={camera} />
        <Control label={sharing ? '停止共享' : '共享'} Icon={MonitorUp} pressed={sharing}
          onClick={() => { setSharing(!sharing); setLayout(sharing ? 'gallery' : 'share'); }} />
        <div className="toolbar-divider" />
        <Control label="成员" Icon={Users} pressed={panel === 'members'} onClick={() => setPanel(panel === 'members' ? null : 'members')} />
        <Control label="聊天" Icon={MessageSquare} pressed={panel === 'chat'} onClick={() => setPanel(panel === 'chat' ? null : 'chat')} />
        <Control label="字幕" Icon={Captions} pressed={panel === 'captions'} onClick={() => setPanel(panel === 'captions' ? null : 'captions')} />
        <Control label="外部输出" Icon={Radio} pressed={output === 'live'} onClick={() => go('output')} />
        <button className="button danger leave-button" type="button" onClick={leave}><PhoneOff size={17} />离开会议</button>
      </footer>
    </main>;
  }

  return <div className="app-shell">
    <aside className="sidebar">
      <button className="brand" type="button" onClick={() => go('home')} aria-label="灵镜工作台">
        <img src={import.meta.env.BASE_URL + 'lingjing.png'} width="37" height="37" alt="" />
        <span><strong>灵镜</strong><small>原生视频会议</small></span>
      </button>
      <nav className="navigation" aria-label="主导航">{navigation.map(({ page: route, label, Icon }) => {
        const selected = page === route || (route === 'conference' && page === 'preflight') || (route === 'records' && page === 'record');
        return <button key={route} onClick={() => go(route)} className={selected ? 'nav-button selected' : 'nav-button'} aria-label={label} aria-current={selected ? 'page' : undefined}>
          <Icon size={19} /><span>{label}</span>
        </button>;
      })}</nav>
      <div className="sidebar-bottom">
        <button onClick={() => go('assistant')} aria-label="悬浮录音" className={'nav-button' + (page === 'assistant' ? ' selected' : '')}><AudioLines size={19} /><span>悬浮录音</span></button>
        <button onClick={() => go('settings')} aria-label="设置" className={'nav-button' + (page === 'settings' ? ' selected' : '')}><Settings size={19} /><span>设置</span></button>
        <div className="build-label"><span className="mode-dot" />演示原型 <span>0.2.0</span></div>
      </div>
    </aside>
    <div className="workspace">
      <header className="workspace-header">
        <div className="crumb"><span>灵镜</span><ChevronRight size={14} />{labels[page]}</div>
        <div className="header-actions">
          {inRoom && <button className="button secondary compact" onClick={() => go('room')}><Video size={16} />返回会场</button>}
          <span className="local-mode"><span className="status-dot" />演示工作区</span><span className="avatar" aria-label="林岚">林</span>
        </div>
      </header>
      <main className="workspace-content">
        {(page === 'home' || page === 'conference') && <>
          <PageHeading title={labels[page]} />
          <div className="start-grid">
            <section className="start-hero">
              <div className="hero-tiles" aria-hidden="true"><div /><div /><div /><div /></div>
              <div className="hero-copy"><div className="hero-icon"><Video size={25} /></div>
                <h2>发起视频会议</h2><p>局域网直连或服务会议</p>
                <button className="button primary" onClick={startPreflight}>发起会议<ArrowRight size={18} /></button>
              </div>
            </section>
            <section className="card join-card"><span className="soft-icon"><Users size={22} /></span><h2>加入会议</h2>{joinForm()}</section>
          </div>
          <div className="shortcut-grid">
            <Shortcut title="H.323 / SIP 软终端" detail="直拨会议室终端" Icon={Phone} onClick={() => go('terminal')} />
            <Shortcut title="第三方会议接入" detail="合成画面与会议声音" Icon={MonitorUp} onClick={() => go('output')} />
            <Shortcut title="开始记录" detail="电脑声音或麦克风" Icon={AudioLines} onClick={() => go('assistant')} />
          </div>
          {page === 'home' ? <section className="recent-area">
            <div className="section-heading"><h2>最近记录</h2><button className="text-button" onClick={() => go('records')}>查看全部<ChevronRight size={16} /></button></div>
            <RecordList rows={recordRows.slice(0, 2)} onOpen={openRecord} />
          </section> : <section className="recent-area">
            <div className="section-heading"><h2>附近会议</h2><span className="pill">局域网演示</span></div>
            <button className="record-row nearby" onClick={() => { setMeetingName('设计评审室'); setMode('edge'); go('preflight'); }}><Video size={17} /><span><strong>设计评审室</strong><small>局域网直连 · 3 位成员</small></span><ChevronRight size={17} /></button>
          </section>}
        </>}
        {page === 'preflight' && <>
          <PageHeading title="会前检查" back={() => go('home')} />
          <div className="details-grid">
            <div className="preflight-preview stage-panel"><div className="person-avatar">林</div><span>{camera ? '本机摄像头预览 · 演示' : '摄像头已关闭'}</span>
              <div className="preview-controls"><Control Icon={mic ? Mic : MicOff} label={mic ? '静音' : '取消静音'} onClick={() => setMic(!mic)} pressed={!mic} />
                <Control Icon={camera ? Video : VideoOff} label={camera ? '关闭摄像头' : '开启摄像头'} onClick={() => setCamera(!camera)} pressed={camera} /></div>
            </div>
            <section className="card detail-panel"><h2>会议设置</h2>
              <label className="field">会议名称<input value={meetingName} onChange={(event) => setMeetingName(event.target.value)} /></label>
              <fieldset className="mode-options"><legend>连接方式</legend>
                <label className={mode === 'edge' ? 'mode-option active' : 'mode-option'}>
                  <input type="radio" name="mode" checked={mode === 'edge'} onChange={() => setMode('edge')} /><span><strong>局域网直连</strong><small>1–9 方</small></span></label>
                <label className={mode === 'server' ? 'mode-option active' : 'mode-option'}>
                  <input type="radio" name="mode" checked={mode === 'server'} onChange={() => setMode('server')} /><span><strong>服务会议</strong><small>10 方封测</small></span></label>
              </fieldset>
              <label className="field">字幕来源<select value={asr} onChange={(event) => setAsr(event.target.value)}>
                <option>本机流式</option><option>企业转写</option><option>第三方实时转写</option>
              </select></label>
              <button className="button primary" disabled={!meetingName.trim()} onClick={enter}>进入会场<ArrowRight size={17} /></button>
            </section>
          </div>
        </>}
        {page === 'output' && <>
          <PageHeading title="第三方会议接入" detail="在第三方会议软件中选用灵镜的虚拟摄像头和虚拟麦克风。" back={inRoom ? () => go('room') : () => go('home')} />
          <div className="details-grid output-grid">
            <div className="output-preview card">
              <div className="section-heading"><h2>合成预览</h2><span role="status" className={'pill' + (output === 'live' ? ' live' : '')}>
                {output === 'live' ? '输出中' : output === 'idle' ? '已停止' : '预览'}</span></div>
              <div className="stage-panel output-stage">
                {output !== 'idle' && (sources.camera || sources.share) ? meetingTiles(sources.share && (sharing || !sources.camera) ? 'share' : 'gallery', true, sources.camera)
                  : <div className="stage-empty"><VideoOff size={31} /><span>{output === 'idle' ? '视频与音频输出已停止' : '未选用画面来源'}</span></div>}
              </div>
              <div className="output-meter"><AudioLines size={19} /><span>音频</span><div className={'meter ' + (sources.audio && output !== 'idle' ? 'meter-active' : '')}><i /></div>
                <small>{sources.audio && output !== 'idle' ? '预览音量' : '静音'}</small></div>
            </div>
            <section className="card detail-panel">
              <h2>节目来源</h2>
              <div className="sources">
                {([['camera', '参会人视频'], ['share', '共享内容'], ['audio', '会议混音']] as const).map(([key, label]) =>
                  <label key={key}><span>{label}</span><input type="checkbox" checked={sources[key]}
                    onChange={(event) => setSources({ ...sources, [key]: event.target.checked })} /></label>)}
              </div>
              <div className="devices">
                <Device Icon={Video} title="灵镜虚拟摄像头" />
                <Device Icon={Mic} title="灵镜虚拟麦克风" />
              </div>
              {output === 'live' ? <button className="button danger" onClick={() => setOutput('idle')}><Radio size={17} />停止输出</button>
                : output === 'idle' ? <button className="button secondary" onClick={() => setOutput('preview')}><Monitor size={17} />重新预览</button>
                : <button className="button primary" onClick={() => setOutput('live')} disabled={!Object.values(sources).some(Boolean)}><Radio size={17} />开始输出</button>}
            </section>
          </div>
        </>}
        {page === 'terminal' && <>
          <PageHeading title="H.323 / SIP 软终端" />
          <div className="details-grid terminal-grid">
            <section className="card detail-panel">
              <div className="switch-tabs terminal-tabs">{(['H.323', 'SIP'] as const).map((value) => <button key={value} aria-pressed={protocol === value} disabled={call !== 'idle'}
                onClick={() => { setProtocol(value); setAddress(''); setDialError(''); }}>{value}</button>)}</div>
              {call === 'idle' && <form className="call-form" onSubmit={dial}>
                <label className="field">{protocol === 'H.323' ? '终端地址' : 'SIP 地址'}
                  <input value={address} placeholder={protocol === 'H.323' ? '192.0.2.24:1720' : 'sip:room@example.test'}
                    aria-invalid={!!dialError} onChange={(event) => { setAddress(event.target.value); setDialError(''); }} />
                </label>
                {dialError && <span className="field-error" role="alert">{dialError}</span>}
                {protocol === 'H.323' && <div className="dialpad" aria-label="拨号盘">
                  {['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', '⌫'].map((key) => <button className="dial-key"
                    type="button" key={key} aria-label={key === '⌫' ? '退格' : key}
                    onClick={() => { setDialError(''); setAddress((value) => key === '⌫' ? value.slice(0, -1) : value + key); }}>{key}</button>)}
                </div>}
                <button className="button primary" type="submit"><Phone size={17} />发起通话</button>
                <button className="text-button" type="button" onClick={() => { setAddress(protocol === 'H.323' ? '192.0.2.24' : 'sip:room@example.test'); setCall('incoming'); }}>模拟来电</button>
              </form>}
              {call === 'incoming' && <div className="call-form"><h2>会议室来电</h2><p>{address}</p>
                <button className="button primary" onClick={() => { setCall('connected'); setVideoState('video'); }}>接听</button>
                <button className="button secondary" onClick={() => setCall('idle')}>拒接</button></div>}
              {call === 'connected' && <div className="call-form"><span className="pill live" role="status">已接通 · 语音可用</span><p>{address}</p>
                <button className="button danger" onClick={() => setCall('idle')}><PhoneOff size={17} />挂断</button>
                <label className="field">模拟画面状态<select value={videoState} onChange={(event) => setVideoState(event.target.value as typeof videoState)}>
                  <option value="video">远端画面</option><option value="waiting">尚未收到视频数据</option><option value="interrupted">画面已中断</option>
                </select></label></div>}
            </section>
            <div className="stage-panel terminal-stage">
              <div className="stage-empty"><Video size={33} /><strong>{call === 'connected' ? { video: '远端画面 · 演示', waiting: '视频通道已建立，尚未收到视频数据', interrupted: '远端画面已中断' }[videoState] : '远端画面'}</strong>
                {call === 'connected' && videoState !== 'video' && <small>当前音频通道可继续使用</small>}</div>
            </div>
          </div>
        </>}
        {page === 'records' && <><PageHeading title="记录库" />
          <RecordList rows={addedRecord ? [{ title: addedRecord, source: '本机录音', date: '刚刚', duration: '演示' }, ...recordRows] : recordRows} onOpen={openRecord} /></>}
        {page === 'record' && <>
          <PageHeading title={selectedRecord} back={() => go('records')} />
          <div className="card playback"><Headphones size={23} /><label htmlFor="playhead">原音时间点</label>
            <input id="playhead" type="range" max="300" value={seek} onChange={(event) => setSeek(Number(event.target.value))} />
            <span>{elapsedLabel(seek)}</span></div>
          <div className="details-grid notes-grid">
            <section className="card detail-panel">
              <div className="switch-tabs">{([['notes', '纪要'], ['map', '思维导图'], ['cards', '信息卡片']] as const)
                .map(([key, label]) => <button key={key} aria-pressed={recordView === key} onClick={() => setRecordView(key)}>{label}</button>)}</div>
              {recordView === 'notes' && <div className="note-content"><h2>会议结论</h2>
                {editing ? <textarea aria-label="编辑纪要" value={notes} onChange={(event) => setNotes(event.target.value)} /> : <p>{notes}</p>}
                <button className="button secondary" onClick={() => setEditing(!editing)}>{editing ? '完成编辑' : '编辑纪要'}</button></div>}
              {recordView === 'map' && <div className="map-view"><strong>{selectedRecord}</strong>
                <details open><summary>关键结论</summary><p>{notes}</p></details>
                <details><summary>验收事项</summary><button className="text-button" onClick={() => setSeek(187)}>小窗口操作 · 03:07</button></details></div>}
              {recordView === 'cards' && <div className="info-card-group"><div className="info-feature"><small>会议结论</small><h2>{notes}</h2></div>
                <button className="record-row" onClick={() => setSeek(187)}><FileText size={17} /><span><strong>验收事项</strong><small>小窗口操作 · 03:07</small></span><ChevronRight size={16} /></button></div>}
            </section>
            <section className="card detail-panel"><h2>转写片段</h2>{captions.map((caption, index) =>
              <button className="transcript-row" key={caption.time} onClick={() => setSeek([18, 102, 187][index])}>
                <small>{caption.time} · {caption.name}</small><span>{caption.text}</span></button>)}</section>
          </div>
        </>}
        {page === 'assistant' && <>
          <PageHeading title="悬浮录音" />
          <section className="card detail-panel constrained">
            <div className="section-heading"><h2>会议软件检测</h2><span className="pill">演示</span></div>
            <div className="detection-row"><span className="status-dot" />会议软件示例进程正在运行</div>
            <div className="divider" />
            {recording ? <><span className="pill live" role="status">正在录制{recording === 'system' ? '电脑声音' : '麦克风'}</span>
              <p>{captions[0].text}</p><button className="button danger" onClick={() => {
                setAddedRecord(recording === 'system' ? '电脑声音录音' : '麦克风录音');
                setRecording(null);
                go('records');
              }}>停止并保存</button></> : <>
              <button className="button primary" onClick={() => setRecording('system')}><AudioLines size={17} />录制电脑声音</button>
              <button className="button secondary" onClick={() => setRecording('mic')}><Mic size={17} />单独录麦克风</button>
            </>}
          </section>
        </>}
        {page === 'models' && <>
          <PageHeading title="模型服务" />
          <div className="details-grid models-grid">
            <section className="card detail-panel"><span className="soft-icon"><Captions size={21} /></span><h2>本地与服务侧转写</h2>
              <label className="field">默认实时字幕来源<select value={asr} onChange={(event) => setAsr(event.target.value)}><option>本机流式</option><option>企业转写</option><option>第三方实时转写</option></select></label>
              <span className="pill">MOSS · 会后补转写</span></section>
            <section className="card detail-panel"><span className="soft-icon"><Sparkles size={21} /></span><h2>纪要模型</h2>
              <label className="field">默认纪要来源<select value={summaryModel} onChange={(event) => setSummaryModel(event.target.value)}><option>本机模型</option><option>云端兼容接口</option></select></label>
              <small>云端生成前确认发送的转写范围。</small></section>
          </div>
        </>}
        {page === 'settings' && <>
          <PageHeading title="设置" />
          <section className="card detail-panel constrained"><h2>音视频设备</h2>
            <label className="field">麦克风<select><option>系统默认麦克风</option><option>USB 麦克风 · 演示</option></select></label>
            <label className="field">摄像头<select><option>系统默认摄像头</option><option>会议室摄像头 · 演示</option></select></label>
            <Device Icon={CircleHelp} title="关于灵镜 0.2.0" />
            <p className="muted-text">此界面为交互原型。媒体、设备和服务状态均为模拟。</p>
          </section>
        </>}
      </main>
    </div>
  </div>;
}

function isIpv4Target(input: string) {
  const [host, port, ...rest] = input.split(':');
  const octets = host.split('.');
  const validHost = octets.length === 4 && octets.every((value) => /^\d{1,3}$/.test(value) && Number(value) <= 255);
  const validPort = port === undefined || (/^\d{1,5}$/.test(port) && Number(port) > 0 && Number(port) <= 65535);
  return rest.length === 0 && validHost && validPort;
}
function PageHeading({ title, detail, back }: { title: string; detail?: string; back?: () => void }) {
  return <div className="page-heading">{back && <button className="plain-icon back-button" aria-label="返回" onClick={back}><ArrowLeft size={19} /></button>}
    <div><h1>{title}</h1>{detail && <p>{detail}</p>}</div></div>;
}
function Control({ label, Icon, pressed, onClick }: {
  label: string; Icon: typeof Mic; pressed?: boolean; onClick: () => void;
}) {
  return <button type="button" className="control" aria-pressed={pressed} onClick={onClick}><Icon size={19} /><span>{label}</span></button>;
}
function Shortcut({ title, detail, Icon, onClick }: { title: string; detail: string; Icon: typeof Mic; onClick: () => void }) {
  return <button className="shortcut" onClick={onClick}><span className="soft-icon"><Icon size={21} /></span>
    <span><strong>{title}</strong><small>{detail}</small></span><ChevronRight size={16} /></button>;
}
function Device({ Icon, title }: { Icon: typeof Mic; title: string }) {
  return <div className="device"><Icon size={17} /><span>{title}</span><small>模拟</small></div>;
}
function RecordList({ rows, onOpen }: { rows: typeof recordRows; onOpen: (title: string) => void }) {
  return <div className="record-list">{rows.map((row) => <button className="record-row" onClick={() => onOpen(row.title)} key={row.title}>
    <FileText size={18} /><span><strong>{row.title}</strong><small>{row.source}</small></span>
    <small className="record-date">{row.date}</small><small>{row.duration}</small><ChevronRight size={16} />
  </button>)}</div>;
}

createRoot(document.getElementById('root')!).render(<App />);
