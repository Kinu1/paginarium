import { useEffect, useRef, useState } from 'react'

const preferenceKey = 'paginarium:sons:v1'
type Cue = 'page' | 'book' | 'saved'

function readPreference() {
  try {
    return localStorage.getItem(preferenceKey) === 'on'
  } catch {
    return false
  }
}

function createCue(context: AudioContext, cue: Cue) {
  const duration = cue === 'saved' ? 0.39 : cue === 'book' ? 0.24 : 0.14
  const buffer = context.createBuffer(1, Math.ceil(duration * context.sampleRate), context.sampleRate)
  const samples = buffer.getChannelData(0)
  let filteredNoise = 0
  for (let index = 0; index < samples.length; index++) {
    const time = index / context.sampleRate
    if (cue === 'saved') {
      const upper = Math.max(0, time - 0.065)
      const first = Math.sin(2 * Math.PI * 523.25 * time) * Math.exp(-13 * time)
      const second = Math.sin(2 * Math.PI * 783.99 * upper) * Math.exp(-12 * upper)
      samples[index] = 0.055 * Math.min(1, time / 0.018) * (first + second * 0.55)
    } else {
      const noise = 2 * Math.random() - 1
      filteredNoise += 0.19 * (noise - filteredNoise)
      const envelope = Math.sin(Math.PI * time / duration) ** 1.7
      samples[index] = (noise - filteredNoise) * envelope * (cue === 'book' ? 0.07 : 0.045)
    }
  }
  return buffer
}

export function useLunarSounds() {
  const [enabled, setEnabled] = useState(readPreference)
  const preference = useRef(enabled)
  const audio = useRef<AudioContext | null>(null)
  const playing = useRef<AudioBufferSourceNode | null>(null)
  const buffers = useRef(new Map<Cue, AudioBuffer>())
  const sequence = useRef(0)

  function stop() {
    const source = playing.current
    playing.current = null
    source?.stop()
  }

  async function prepareAudio() {
    if (!audio.current) audio.current = new AudioContext()
    const context = audio.current
    if (context.state !== 'running') await context.resume()
    return context
  }

  function toggleSounds() {
    const next = !preference.current
    preference.current = next
    setEnabled(next)
    try {
      localStorage.setItem(preferenceKey, next ? 'on' : 'off')
    } catch { /* A preferência continua disponível até sair desta sessão. */ }
    if (next) void prepareAudio().catch(() => {})
    else {
      sequence.current++
      stop()
    }
  }

  async function playSound(cue: Cue) {
    if (!preference.current) return
    const request = ++sequence.current
    stop()
    try {
      const context = await prepareAudio()
      if (request !== sequence.current || !preference.current) return
      const buffer = buffers.current.get(cue) ?? createCue(context, cue)
      buffers.current.set(cue, buffer)
      const source = context.createBufferSource()
      source.buffer = buffer
      source.connect(context.destination)
      source.onended = () => {
        source.disconnect()
        if (playing.current === source) playing.current = null
      }
      source.start()
      playing.current = source
    } catch { /* O som é opcional mesmo quando o navegador bloqueia a reprodução. */ }
  }

  useEffect(() => () => {
    sequence.current++
    stop()
    if (audio.current) void audio.current.close().catch(() => {})
    audio.current = null
    buffers.current.clear()
  }, [])

  return { enabled, toggleSounds, playSound }
}
