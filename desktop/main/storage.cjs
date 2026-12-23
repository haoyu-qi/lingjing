const fs = require('node:fs')
const path = require('node:path')
const { randomUUID } = require('node:crypto')
const { pathToFileURL } = require('node:url')

const formats = ['mp3', 'wav', 'm4a', 'aac', 'flac', 'ogg', 'mp4', 'webm', 'mov', 'm4v']
const video = ['mp4', 'webm', 'mov', 'm4v']
function valid(name) {
  return (
    typeof name === 'string' &&
    /^[a-f0-9-]{36}\.[a-z0-9]+$/.test(name) &&
    formats.includes(name.split('.')[1])
  )
}

class Library {
  constructor(dir) {
    this.dir = dir
    this.media = path.join(dir, 'media')
    this.index = path.join(dir, 'library.json')
    this.active = new Set()
    this.finished = new Set()
    fs.mkdirSync(this.media, { recursive: true, mode: 0o700 })
  }
  read() {
    const state = fs.existsSync(this.index)
      ? JSON.parse(fs.readFileSync(this.index, 'utf8'))
      : { records: [] }
    if (!Array.isArray(state.records)) throw Error('记录库格式异常，已停止写入')
    const known = new Set(state.records.map((r) => r.file))
    // No raw media is ever removed during recovery, even if the index write was interrupted.
    for (const file of fs.readdirSync(this.media)) {
      if (!valid(file) || known.has(file) || this.active.has(file)) continue
      const stat = fs.statSync(path.join(this.media, file))
      const meta = path.join(this.media, file + '.json')
      let previous
      if (fs.existsSync(meta)) {
        try {
          previous = JSON.parse(fs.readFileSync(meta, 'utf8'))
        } catch {
          /* Recover the media independently. */
        }
      }
      if (!stat.size && state.records.some((r) => r.id === file.split('.')[0])) continue
      if (previous) this.finished.add(file)
      if (stat.size || previous?.notes || previous?.markers?.length) {
        state.records.unshift({
          kind: 'meeting',
          created: stat.birthtimeMs,
          notes: '',
          markers: [],
          video: video.includes(file.split('.')[1]),
          ...previous,
          id: file.split('.')[0],
          file: stat.size ? file : undefined,
          title: '待核对 · ' + (previous?.title || '恢复的媒体'),
        })
      }
    }
    return { ...state, directory: this.dir, base: pathToFileURL(this.media + path.sep).href }
  }
  write({ records, prefs }) {
    if (!Array.isArray(records) || records.some((r) => !r.id || (r.file && !valid(r.file))))
      throw Error('无法保存记录库')
    const tmp = this.index + '.tmp'
    fs.writeFileSync(tmp, JSON.stringify({ records, prefs }), { mode: 0o600, flush: true })
    fs.renameSync(tmp, this.index)
    for (const record of records) {
      const file = record.file || record.id + '.webm'
      if (valid(file) && !this.active.has(file) && this.finished.delete(file)) {
        fs.rmSync(path.join(this.media, file + '.json'), { force: true })
        const target = path.join(this.media, file)
        if (!record.file && fs.existsSync(target) && !fs.statSync(target).size) fs.rmSync(target)
      }
    }
  }
  async importMedia(source) {
    const ext = path.extname(source).slice(1).toLowerCase()
    if (!formats.includes(ext) || !fs.statSync(source).isFile()) throw Error('不支持此格式')
    const id = randomUUID(),
      file = id + '.' + ext
    const dest = path.join(this.media, file)
    await fs.promises.copyFile(source, dest + '.part', fs.constants.COPYFILE_EXCL)
    await fs.promises.rename(dest + '.part', dest)
    return { id, file, title: path.parse(source).name, video: video.includes(ext) }
  }
  draft(data) {
    if (!this.active.has(data.file)) throw Error('录制已结束')
    const dest = path.join(this.media, data.file + '.json')
    fs.writeFileSync(dest + '.tmp', JSON.stringify(data), { mode: 0o600 })
    fs.renameSync(dest + '.tmp', dest)
  }
  start(data) {
    const file = randomUUID() + '.webm'
    fs.writeFileSync(path.join(this.media, file), '', { flag: 'wx', mode: 0o600 })
    this.active.add(file)
    this.draft({ ...data, file })
    return file
  }
  chunk(file, chunk) {
    if (!this.active.has(file) || !(chunk instanceof Uint8Array)) throw Error('录音已结束')
    fs.appendFileSync(path.join(this.media, file), chunk)
  }
  finish(file) {
    if (!this.active.delete(file)) throw Error('录音已结束')
    this.finished.add(file)
    if (!fs.statSync(path.join(this.media, file)).size) throw Error('未采集到有效媒体')
  }
}
module.exports = { Library, formats, valid }
