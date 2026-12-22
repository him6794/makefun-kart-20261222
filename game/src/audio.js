// Mudfield 500 — tiny WebAudio synth: a blip on pickup, a chime on the
// finish. No audio files, no loop: one short oscillator burst per event.
// The context is created lazily on the first key press, so the game stays
// silent (and autoplay-safe) until the player actually starts a race.

export function createSound() {
  let ctx = null;
  function unlock() {
    if (!ctx) {
      const AudioCtor = window.AudioContext || window.webkitAudioContext;
      if (AudioCtor) ctx = new AudioCtor();
    }
    if (ctx && ctx.state === 'suspended') ctx.resume();
  }
  function tone(freq, duration, type = 'sine', gain = 0.08) {
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    amp.gain.setValueAtTime(gain, ctx.currentTime);
    amp.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
    osc.connect(amp).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + duration);
  }
  return {
    unlock,
    pickup() {
      unlock();
      tone(880, 0.1, 'triangle', 0.07);
    },
    finish() {
      unlock();
      tone(523, 0.15, 'sine', 0.09);
      setTimeout(() => tone(659, 0.15, 'sine', 0.09), 110);
      setTimeout(() => tone(784, 0.25, 'sine', 0.09), 220);
    },
  };
}
