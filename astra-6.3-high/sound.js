let ctx, master
let enabled = true
export function startSound() {
  if (!window.AudioContext) return
  if (!ctx) {
    ctx = new AudioContext()
    master = ctx.createGain()
    master.connect(ctx.destination)
    master.gain.value = enabled ? 0.23 : 0
  }
  if (ctx.state === 'suspended') ctx.resume()
}
export function toggle() {
  enabled = !enabled
  startSound()
  if (ctx) master.gain.setTargetAtTime(enabled ? 0.23 : 0, ctx.currentTime, 0.015)
  chime([392, 587])
  return enabled
}
export function chime(notes) {
  if (!enabled || !ctx) return
  notes.forEach((f, i) => {
    const t = ctx.currentTime + 0.116 * i
    for (const h of [1, 2.006, 3.98]) {
      const sine = ctx.createOscillator(),
        gain = ctx.createGain()
      sine.frequency.value = f * h
      sine.connect(gain)
      gain.connect(master)
      gain.gain.setValueAtTime(0, t)
      gain.gain.linearRampToValueAtTime(0.42 / (h * h), t + 0.009)
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 2.35 / Math.sqrt(h))
      sine.start(t)
      sine.stop(t + 2.4)
    }
  })
}
