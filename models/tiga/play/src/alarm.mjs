// A single original, non-musical electronic warning. The visual timer owns
// the cadence; there is deliberately no audio interval or background loop.
export function alarmPulse(rate = 48000) {
  const count = Math.round(rate * .336)
  const data = new Float32Array(count)
  const tau = Math.PI * 2
  let phase = 0, overtone = 0, pickup = 0
  for (let i = 0; i < count; i++) {
    const t = i / rate
    // A charging edge, a soft pitch knee, then a damped resonant tail.
    const sweep = 1 / (1 + Math.exp((t - .066) / .013))
    const f = 748 + 434 * sweep + 96 * Math.exp(-t / .011) +
      14 * Math.sin(52 * t) * Math.exp(-t * 9) - 44 * t
    phase += tau * f / rate
    overtone += tau * (2.019 * f + 9) / rate
    pickup += tau * (1284 - 140 * Math.exp(-t / .006)) / rate
    const gate = 1 - Math.exp(-t * 600)
    const tail = Math.exp(-Math.max(0, t - .095) * 23)
    const env = gate * tail * (.68 + .32 * Math.exp(-t * 10))
    const reed = Math.sin(phase + .155 * Math.sin(phase * 1.997)) +
      .198 * Math.sin(overtone) * Math.exp(-t * 11)
    const front = .24 * Math.exp(-t * 50) * gate * Math.sin(pickup)
    const release = Math.min(1, (count - 1 - i) / (.024 * rate))
    data[i] = .226 * release * (env * reed + front)
  }
  // Reflections are kept within this one-shot buffer so muting cuts all tails.
  for (const [delay, level] of [[.043, .081], [.094, .057]]) {
    const d = Math.round(delay * rate)
    for (let i = count - 1; i >= d; i--) {
      const release = Math.min(1, (count - 1 - i) / (.04 * rate))
      data[i] += level * data[i - d] * release
    }
  }
  return data
}

export function timerAlarm() {
  let context, sample, high = false
  const voices = new Set()
  function unlock() {
    const Audio = globalThis.AudioContext || globalThis.webkitAudioContext
    if (!Audio) return
    try {
      if (!context || context.state === 'closed') {
        context = new Audio({ latencyHint: 'interactive' })
        const data = alarmPulse(context.sampleRate)
        sample = context.createBuffer(1, data.length, context.sampleRate)
        sample.getChannelData(0).set(data)
      }
      if (context.state === 'suspended' || context.state === 'interrupted') {
        context.resume().catch(() => {})
      }
    } catch {
      // Browsers without an audio device still run the light and simulation.
      context = sample = undefined
    }
  }
  function reset() {
    high = false
    for (const { source, gain, bus } of voices) {
      const t = bus.currentTime
      gain.gain.cancelScheduledValues(t)
      gain.gain.setValueAtTime(gain.gain.value, t)
      gain.gain.linearRampToValueAtTime(0, t + .009)
      source.stop(t + .01)
    }
    voices.clear()
  }
  function update(enabled, redPulse, secondsLeft = Infinity) {
    if (!enabled || secondsLeft <= 0 || globalThis.document?.hidden) {
      if (high || voices.size) reset()
      return
    }
    if (!redPulse) { high = false; return }
    if (high || !sample || context?.state !== 'running') return
    high = true
    const source = context.createBufferSource(), gain = context.createGain()
    const urgency = 1 - Math.min(1, Math.max(0, secondsLeft / 12))
    source.buffer = sample
    source.playbackRate.value = 1 + urgency * .073
    gain.gain.value = .72 + urgency * .14
    source.connect(gain).connect(context.destination)
    const voice = { source, gain, bus: context }
    voices.add(voice)
    source.onended = () => {
      source.disconnect(); gain.disconnect(); voices.delete(voice)
    }
    source.start()
  }
  return { unlock, update, reset }
}
