// Mudfield 500 — tiny WebAudio synth: a blip on pickup, a chime on the
// finish. No audio files, no loop: one short oscillator burst per event.
// The context is created lazily on the first key press, so the game stays
// silent (and autoplay-safe) until the player actually starts a race.

// createSound returns the small API the rest of the game uses: unlock
// once from a key press, then pickup and finish for the two sounds.
// Nothing here touches the DOM except the AudioContext itself.
export function createSound() {
  let ctx = null;
  // Create the AudioContext on first use and resume it if the browser
  // suspended it. Browsers only allow audio after a gesture, so unlock
  // is called from the key handler, never from the render loop.
  function unlock() {
    if (!ctx) {
      const AudioCtor = window.AudioContext || window.webkitAudioContext;
      if (AudioCtor) ctx = new AudioCtor();
    }
    if (ctx && ctx.state === 'suspended') ctx.resume();
  }
  // One decaying oscillator burst. The exponential ramp keeps the tone
  // from clicking at the start and end, and the gain is kept low so the
  // synth sits under the race instead of over it.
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
    // A short triangle blip when an item box is picked up.
    pickup() {
      unlock();
      tone(880, 0.1, 'triangle', 0.07);
    },
    // A three-note rising chime (C, E, G) when the player finishes.
    finish() {
      unlock();
      tone(523, 0.15, 'sine', 0.09);
      setTimeout(() => tone(659, 0.15, 'sine', 0.09), 110);
      setTimeout(() => tone(784, 0.25, 'sine', 0.09), 220);
    },
  };
}
