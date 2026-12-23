import {
  IconArrowUpRight,
  IconMicrophone,
  IconWindowMaximize,
  IconPlayerPause,
  IconPlayerPlay,
  IconPlayerStop,
  IconVideo,
} from '@tabler/icons-react'
import { useEffect, useState } from 'react'
import { api, defaults, type Layout } from './model'
import { Action } from './ui'
export function Dock() {
  const [state, setState] = useState<Layout>({ ...defaults, activity: 'idle' })
  useEffect(() => {
    document.body.style.background = 'transparent'
    document.documentElement.className = 'dock-page'
    api.dock('ready').then(setState)
    return api.on('state', setState)
  }, [])
  const { activity } = state
  return (
    <div className="dock" data-theme={state.theme}>
      {activity === 'idle' ? (
        <>
          <Action
            icon={IconMicrophone}
            title="开始录音"
            aria-label="开始录音"
            className="tool primary"
            onClick={() => api.dock('record')}
          />
          <Action
            icon={IconWindowMaximize}
            title="添加窗口"
            aria-label="添加窗口"
            className="tool"
            onClick={() => api.dock('window')}
          />
        </>
      ) : activity !== 'meeting' ? (
        <>
          <i className={'dot ' + (activity === 'recording' ? 'red' : '')} />
          <Action
            icon={activity === 'paused' ? IconPlayerPlay : IconPlayerPause}
            title="暂停或继续"
            className="tool"
            onClick={() => api.dock('pause')}
          />
          <Action
            icon={IconPlayerStop}
            title="结束并保存"
            className="tool danger"
            onClick={() => api.dock('stop')}
          />
        </>
      ) : null}
      <Action
        icon={activity === 'meeting' ? IconVideo : IconArrowUpRight}
        className="tool"
        title="返回灵镜"
        aria-label="返回灵镜"
        onClick={() => api.dock('restore')}
      />
    </div>
  )
}
