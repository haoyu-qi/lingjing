const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const os = require('node:os')
const { Library, valid } = require('../main/storage.cjs')
const { parseInvite, Room } = require('../main/room.cjs')
function temp(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lingjing-unit-'))
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
  return new Library(dir)
}
test('import copies the media and keeps the source unchanged', async (t) => {
  const lib = temp(t)
  const source = path.join(lib.dir, '音频 02.WAV')
  fs.writeFileSync(source, 'samples')
  const { file, title } = await lib.importMedia(source)
  assert.equal(title, '音频 02')
  assert.ok(valid(file))
  assert.equal(fs.readFileSync(path.join(lib.media, file), 'utf8'), 'samples')
  assert.equal(fs.readFileSync(source, 'utf8'), 'samples')
  assert.equal(valid('../' + file), false)
  await assert.rejects(lib.importMedia('not.exe'))
})
test('recording checkpoint survives an interrupted session and is only indexed once', (t) => {
  const lib = temp(t)
  const file = lib.start({ title: '培训', video: false })
  lib.chunk(file, new Uint8Array([1, 2, 3]))
  lib.draft({
    file,
    title: '培训',
    video: false,
    markers: [{ at: 5, text: '流程' }],
    notes: '中途保存的内容',
  })
  assert.deepEqual(lib.read().records, [])
  const reopen = new Library(lib.dir)
  const state = reopen.read()
  assert.equal(state.records[0].notes, '中途保存的内容')
  assert.equal(state.records[0].markers[0].text, '流程')
  assert.equal(state.records[0].video, false)
  assert.match(state.records[0].title, /待核对/)
  reopen.write(state)
  assert.equal(new Library(lib.dir).read().records.length, 1)
  assert.equal(fs.existsSync(path.join(lib.media, file + '.json')), false)
})
test('invalid writes and an unreadable index never overwrite existing data', (t) => {
  const lib = temp(t)
  assert.throws(() => lib.chunk('../../escape', Buffer.from([3])))
  assert.throws(() => lib.write({ records: [{ id: 'abc', file: '../../escape.mp4' }] }))
  fs.writeFileSync(lib.index, 'bad data')
  assert.throws(() => lib.read())
  assert.equal(fs.readFileSync(lib.index, 'utf8'), 'bad data')
})
test('rejects public addresses, invalid tokens, filenames, and invalid ports', () => {
  const token = 'a'.repeat(24)
  for (const address of [
    '8.8.8.8:8888',
    '192.168.0.1:99999',
    '192.168.1.3:80',
    'localhost:7777',
    '10.2.5.999:8888',
  ])
    assert.throws(() => parseInvite('lingjing://' + address + '/' + token))
  assert.throws(() => parseInvite('lingjing://192.168.0.2:4000/' + token + '/extra'))
  assert.equal(parseInvite('lingjing://192.168.0.2:4000/' + token).port, 4000)
})
test('a guest cannot send room messages before approval', { timeout: 4000 }, async (t) => {
  const pending = Promise.withResolvers(),
    left = Promise.withResolvers(),
    messages = []
  const host = new Room((event) => {
    if (event.type === 'pending') pending.resolve()
    else if (event.type === 'chat') messages.push(event.text)
  })
  const guest = new Room((event) => {
    if (event.type === 'left') left.resolve()
  })
  t.after(() => {
    host.close()
    guest.close()
  })
  const invite = await host.host('127.0.0.1')
  guest.join(invite)
  await pending.promise
  guest.write({ type: 'chat', text: 'before' })
  host.send({ type: 'deny' })
  await left.promise
  assert.deepEqual(messages, [])
})
