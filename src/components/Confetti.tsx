import { useEffect, useRef } from 'react'

const COLORS = ['#e2b15a', '#f6f1e7', '#e15a45', '#8fd9cb', '#1f8a70', '#fffaf3']

export function Confetti({ show }: { show: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    if (!show) return
    const canvas = ref.current
    if (!canvas) return
    const context = canvas.getContext('2d')
    if (!context) return
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const parent = canvas.parentElement
    const resize = () => {
      canvas.width = parent?.clientWidth || window.innerWidth
      canvas.height = parent?.clientHeight || window.innerHeight
    }
    resize()
    const pieces = Array.from({ length: reduced ? 18 : 90 }, () => ({
      x: Math.random() * canvas.width,
      y: Math.random() * -canvas.height,
      r: 4 + Math.random() * 6,
      v: 2 + Math.random() * 4,
      spin: Math.random() * 6,
      color: COLORS[Math.floor(Math.random() * COLORS.length)],
    }))
    let frame = 0
    const draw = () => {
      context.clearRect(0, 0, canvas.width, canvas.height)
      for (const piece of pieces) {
        piece.y += piece.v
        piece.x += Math.sin((piece.y + piece.spin) / 18)
        if (piece.y > canvas.height) piece.y = -10
        context.save()
        context.translate(piece.x, piece.y)
        context.rotate(piece.spin + piece.y / 40)
        context.fillStyle = piece.color
        context.fillRect(-piece.r, -piece.r / 2, piece.r * 2, piece.r)
        context.restore()
      }
      frame = window.requestAnimationFrame(draw)
    }
    frame = window.requestAnimationFrame(draw)
    window.addEventListener('resize', resize)
    return () => {
      window.cancelAnimationFrame(frame)
      window.removeEventListener('resize', resize)
    }
  }, [show])

  if (!show) return null
  return <canvas ref={ref} className="pointer-events-none absolute inset-0 z-30 h-full w-full" aria-hidden />
}
