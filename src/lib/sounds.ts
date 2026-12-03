let context: AudioContext | null = null
let muted = typeof localStorage !== 'undefined' && localStorage.getItem('botb-muted') === '1'

function ctx(): AudioContext | null {
  if (muted || typeof window === 'undefined') return null
  const AudioCtx = window.AudioContext
  if (!context) context = new AudioCtx()
  if (context.state === 'suspended') void context.resume()
  return context
}

export function isMuted() {
  return muted
}

export function setMuted(next: boolean) {
  muted = next
  localStorage.setItem('botb-muted', next ? '1' : '0')
  if (!next) ctx()
}

export function resumeAudio() {
  if (muted) return
  ctx()
}

function tone(
  frequency: number,
  start: number,
  duration: number,
  type: OscillatorType,
  gainValue: number,
  slideTo?: number,
) {
  const audio = ctx()
  if (!audio) return
  const osc = audio.createOscillator()
  const gain = audio.createGain()
  osc.type = type
  osc.frequency.setValueAtTime(frequency, audio.currentTime + start)
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(40, slideTo), audio.currentTime + start + duration)
  gain.gain.setValueAtTime(0.0001, audio.currentTime + start)
  gain.gain.exponentialRampToValueAtTime(gainValue, audio.currentTime + start + 0.02)
  gain.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + start + duration)
  osc.connect(gain)
  gain.connect(audio.destination)
  osc.start(audio.currentTime + start)
  osc.stop(audio.currentTime + start + duration + 0.02)
}

export function playTick() {
  tone(880, 0, 0.07, 'square', 0.04)
}

export function playReveal() {
  tone(392, 0, 0.12, 'triangle', 0.06)
  tone(523.25, 0.08, 0.18, 'triangle', 0.06)
  tone(659.25, 0.16, 0.28, 'triangle', 0.05)
}

export function playBuzz() {
  tone(220, 0, 0.18, 'sawtooth', 0.05, 90)
}

export function playCorrect() {
  tone(523.25, 0, 0.12, 'triangle', 0.06)
  tone(659.25, 0.1, 0.16, 'triangle', 0.06)
}

export function playWrong() {
  tone(196, 0, 0.2, 'square', 0.04, 110)
}

export function playWheel() {
  tone(340, 0, 0.08, 'square', 0.03)
  tone(480, 0.09, 0.08, 'square', 0.03)
}

export function playFanfare() {
  const notes = [523.25, 659.25, 783.99, 1046.5]
  notes.forEach((note, index) => tone(note, index * 0.14, 0.28, 'triangle', 0.07))
  tone(783.99, 0.62, 0.5, 'sine', 0.04)
}

export function playHeist() {
  tone(740, 0, 0.08, 'square', 0.04, 180)
  tone(220, 0.1, 0.2, 'sawtooth', 0.04)
}
