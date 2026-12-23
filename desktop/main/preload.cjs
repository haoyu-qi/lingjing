const { contextBridge, ipcRenderer, webUtils } = require('electron')
const api = {}
for (const key of [
  'load',
  'save',
  'importMedia',
  'exportNote',
  'showFolder',
  'trash',
  'sources',
  'choose',
  'begin',
  'draft',
  'append',
  'finish',
  'layout',
  'minimize',
  'dock',
  'host',
  'join',
  'leave',
  'signal',
  'ask',
  'ocr',
]) {
  api[key] = (...args) => ipcRenderer.invoke(key, ...args)
}
api.drop = (file) => ipcRenderer.invoke('importMedia', webUtils.getPathForFile(file))
api.on = (topic, fn) => {
  if (!['action', 'room', 'state'].includes(topic)) return
  const listener = (_, data) => fn(data)
  ipcRenderer.on(topic, listener)
  return () => ipcRenderer.removeListener(topic, listener)
}
contextBridge.exposeInMainWorld('lingjing', api)
