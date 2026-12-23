// Single guest, trusted LAN only. Signalling ends with the window. No relay or remote directory.
const net = require('node:net')
const os = require('node:os')
const { randomBytes } = require('node:crypto')
const allowed = (ip) =>
  net.isIPv4(ip) && /^(10\.|192\.168\.|172\.(1[6-9]|2[0-9]|3[01])\.|127\.0\.0\.1$)/.test(ip)
function address() {
  return (
    Object.values(os.networkInterfaces())
      .flat()
      .find((a) => a && !a.internal && allowed(a.address))?.address || '127.0.0.1'
  )
}
function parseInvite(invite) {
  const match = /^lingjing:\/\/([\d.]+):(\d{4,5})\/([a-f0-9]{24})$/.exec(invite.trim())
  if (!match || !allowed(match[1]) || +match[2] < 1024 || +match[2] > 65535)
    throw Error('请粘贴完整的局域网邀请链接')
  return { ip: match[1], port: +match[2], token: match[3] }
}
const signals = new Set(['offer', 'answer', 'ice', 'chat', 'devices'])
class Room {
  constructor(event) {
    this.event = event
    this.sockets = new Set()
  }
  close() {
    this.server?.close()
    this.server = undefined
    for (const s of this.sockets) s.destroy()
    this.sockets.clear()
    this.peer = undefined
    this.approved = false
  }
  host(ip = address()) {
    this.close()
    const token = randomBytes(12).toString('hex')
    return new Promise((resolve, reject) => {
      const server = net.createServer((socket) => {
        if (this.peer) return socket.destroy()
        this.listen(socket, token)
      })
      this.server = server
      server.maxConnections = 4
      server.on('error', reject)
      server.listen(0, ip, () => resolve('lingjing://' + ip + ':' + server.address().port + '/' + token))
    })
  }
  join(invite) {
    const { ip, port, token } = parseInvite(invite)
    this.close()
    const socket = net.createConnection(port, ip, () => this.write({ type: 'join', token }))
    this.peer = socket
    this.listen(socket)
  }
  listen(socket, token) {
    this.sockets.add(socket)
    let pending = ''
    socket.setEncoding('utf8')
    socket.setTimeout(12000, () => socket.destroy())
    socket.on('error', () => socket.destroy())
    socket.on('close', () => {
      this.sockets.delete(socket)
      if (this.peer !== socket) return
      this.peer = undefined
      this.approved = false
      this.event({ type: 'left' })
    })
    socket.on('data', (chunk) => {
      if (!this.sockets.has(socket)) return
      pending += chunk
      if (pending.length > 262144) return socket.destroy()
      while (pending.includes('\n')) {
        const pos = pending.indexOf('\n')
        let data
        try {
          data = JSON.parse(pending.slice(0, pos))
        } catch {
          return socket.destroy()
        }
        pending = pending.slice(pos + 1)
        if (!data || typeof data.type !== 'string') return socket.destroy()
        if (token && !this.peer && data.type === 'join' && data.token === token) {
          this.peer = socket
          this.event({ type: 'pending', ip: socket.remoteAddress })
          this.write({ type: 'waiting' })
          socket.setTimeout(90000)
        } else if (socket !== this.peer) return socket.destroy()
        else if (!token && data.type === 'waiting') {
          socket.setTimeout(90000)
          this.event({ type: 'waiting' })
        } else if (!token && data.type === 'admitted') {
          socket.setTimeout(0)
          this.approved = true
          this.event({ type: 'admitted' })
        } else if (this.approved && signals.has(data.type)) this.event(data)
      }
    })
  }
  send(data) {
    if (this.server && data.type === 'deny') return this.peer?.destroy()
    if (this.server && data.type === 'admit' && this.peer) {
      this.peer.setTimeout(0)
      this.approved = true
      this.write({ type: 'admitted' })
      this.event({ type: 'create-offer' })
    } else if (this.approved && signals.has(data.type)) this.write(data)
  }
  write(data) {
    this.peer?.write(JSON.stringify(data) + '\n')
  }
}
module.exports = { Room, parseInvite }
