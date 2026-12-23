import { useEffect, useRef } from 'react'
import type { Prefs } from './model'

// A deterministic point field, projected along a twisting sound wave. Only repaint on resize.
export function Artwork({ art, theme }: Pick<Prefs, 'art' | 'theme'>) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current!
    if (art === 'plain') return
    const ctx = canvas.getContext('2d')!
    const render = () => {
      const dpr = Math.min(2, devicePixelRatio)
      const w = canvas.clientWidth,
        h = canvas.clientHeight
      if (!w || !h) return
      canvas.width = w * dpr
      canvas.height = h * dpr
      ctx.scale(dpr, dpr)
      const dark = theme === 'dark',
        tide = art === 'tide'
      let seed = 1357
      const random = () => {
        seed = (seed * 16807) % 2147483647
        return seed / 2147483647
      }
      const { exp, sin, pow } = Math
      const color = (u: number, v: number) => {
        const hue = 219 + 31 * sin(u * 8 + v * 0.75) + (tide ? -42 : 0)
        return 'hsl(' + hue + ' 98% ' + (dark ? 69 + 16 * v : 47 + 10 * v) + '%)'
      }
      ctx.globalCompositeOperation = dark ? 'lighter' : 'source-over'
      function glow(x: number, y: number, r: number, intensity: number, c: string) {
        const g = ctx.createRadialGradient(x, y, 0, x, y, r)
        g.addColorStop(0, c)
        g.addColorStop(1, 'color-mix(in srgb,' + c + ' 0%,transparent)')
        ctx.globalAlpha = intensity
        ctx.fillStyle = g
        ctx.fillRect(x - r, y - r, r * 2, r * 2)
      }
      const density = Math.min(1, w / 540)
      const mid = h * 0.52
      if (dark) glow(w * 0.42, mid, h * 0.65, 0.14, tide ? '#29d5ff' : '#463eff')
      if (dark) glow(w * 0.62, mid, h * 0.42, 0.13, '#008aea')
      for (let k = 0; k < 1900; k++) {
        const u = random(),
          x = w * u,
          y = h * random(),
          r = random() ** 5 * 1.2 + 0.25
        ctx.fillStyle = dark ? '#b4d6ff' : '#405ff7'
        ctx.globalAlpha = sin(u * Math.PI) * sin((y / h) * Math.PI) * random() * 0.6
        ctx.fillRect(x, y, r, r)
      }
      // Project an asymmetric fan of sine curves. The silhouette tapers at the band edges.
      const height = Math.min(h * 0.37, w * 0.128)
      function point(u: number, t: number) {
        const x = u - 0.5
        const envelope = exp(-pow(x * 4.45, 2))
        const phi = t * 3.25 + x * 7
        const trace = sin(x * 16 - 1.18 + phi) * 0.74 + sin(x * 9 + 0.43 - phi * 0.65) * 0.33
        return mid + height * (envelope * trace + 0.14 * sin(21 * x - t * 4) * sin(Math.PI * u))
      }
      for (let j = 0; j <= 84; j++) {
        const t = j / 84
        const g = ctx.createLinearGradient(0, 0, w, 0)
        for (let a = 0; a <= 16; a++) g.addColorStop(a / 16, color(a / 16, t))
        ctx.strokeStyle = g
        ctx.lineWidth = j % 14 === 0 ? 0.9 : 0.42
        ctx.globalAlpha = (0.1 + 0.23 * (1 - t)) * density * (dark ? 1 : 0.9)
        ctx.beginPath()
        for (let x = 0; x <= w; x += 1.5) ctx.lineTo(x, point(x / w, t))
        ctx.stroke()
        for (let i = 0; i < 235 * density; i++) {
          const u = random(),
            x = u * w
          const spill = random() ** 5 * height * 0.62
          const y = point(u, t) + (random() - 0.5) * (spill + 2)
          const size = 0.5 + random() ** 4 * 1.3
          ctx.globalAlpha = (0.14 + random() * 0.74) * sin(Math.PI * u) ** 1.4
          ctx.fillStyle = color(u, t)
          ctx.fillRect(x, y, size, size)
          if (dark && random() > 0.995) glow(x, y, 6, 0.34, color(u, 1))
        }
      }
      for (let i = 0; i < 75 * density; i++) {
        const u = 0.15 + random() * 0.7,
          x = u * w,
          y = point(u, random()) + (random() - 0.5) * height * 1.6
        const r = random() ** 3 * 1.6 + 0.3
        if (dark) glow(x, y, 7 * r, 0.18, color(u, 0.5))
        ctx.globalAlpha = 0.85
        ctx.fillStyle = dark ? '#e5f6ff' : '#344de0'
        ctx.beginPath()
        ctx.arc(x, y, r * 0.7, 0, Math.PI * 2)
        ctx.fill()
      }
    }
    const observer = new ResizeObserver(render)
    observer.observe(canvas)
    return () => observer.disconnect()
  }, [theme, art])
  return art === 'plain' ? null : <canvas ref={ref} className="art" aria-hidden />
}

// Light falling through the title bar and the top edge of the workspace.
export function Grain({ theme }: Pick<Prefs, 'theme'>) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current!
    const ctx = canvas.getContext('2d')!
    const w = (canvas.width = 1920),
      h = (canvas.height = 460)
    let seed = 623
    const rand = () => {
      seed = (seed * 48271) % 2147483647
      return seed / 2147483647
    }
    const data = ctx.createImageData(w, h)
    const dark = theme === 'dark'
    for (let x = 0; x < w; x++) {
      const u = (x / w - 0.64) * 6
      const beam =
        (0.45 + 0.34 * Math.sin(x * 0.13) * Math.sin(x * 0.043) + 0.3 * rand()) *
        (0.78 + 0.26 * Math.cos(x * 0.7))
      const light = beam * Math.exp(-u * u * 1.7) + Math.exp(-((u - 0.48) ** 2) * 42) * 0.38
      for (let y = 0; y < h; y++) {
        const j = (y * w + x) * 4
        const grain = rand() ** 3
        const k = light * (1 - y / h) ** 3.6
        data.data[j] = dark ? 134 : 73
        data.data[j + 1] = dark ? 205 : 99
        data.data[j + 2] = 255
        data.data[j + 3] = (grain * 15 + k * (grain * 190 + 92)) * (1 - y / h)
      }
    }
    ctx.putImageData(data, 0, 0)
  }, [theme])
  return <canvas ref={ref} className="grain" aria-hidden />
}

export function Meter({ stream, paused }: { stream: MediaStream; paused: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current!,
      ctx = canvas.getContext('2d')!
    if (!stream.getAudioTracks().length || paused) return
    const context = new AudioContext()
    const analyser = context.createAnalyser()
    const source = context.createMediaStreamSource(stream)
    source.connect(analyser)
    analyser.fftSize = 512
    const buffer = new Uint8Array(analyser.fftSize)
    const levels = Array<number>(48).fill(0)
    let frame = 0,
      last = 0
    const draw = (time: number) => {
      frame = requestAnimationFrame(draw)
      if (time - last < 55) return
      last = time
      analyser.getByteTimeDomainData(buffer)
      levels.shift()
      levels.push(
        Math.min(1, Math.sqrt(buffer.reduce((sum, x) => sum + (x - 128) ** 2, 0) / buffer.length) / 32),
      )
      ctx.clearRect(0, 0, 288, 52)
      ctx.fillStyle = getComputedStyle(canvas).color
      levels.forEach((level, i) => ctx.fillRect(i * 6, 24 - level * 22, 3, 4 + level * 44))
    }
    draw(0)
    return () => {
      cancelAnimationFrame(frame)
      source.disconnect()
      context.close()
    }
  }, [stream, paused])
  return <canvas width="288" height="52" className="meter" ref={ref} aria-label="实时麦克风电平" />
}
