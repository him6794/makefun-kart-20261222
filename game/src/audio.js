// WebAudio synth for Mudfield 500: no samples, just oscillator bursts. One voice per
// event — a pickup blip, countdown beeps, and a three-note finish chime.
export function createSound() {
  let context = null;
  let silenced = false;

  function ensureContext() {
    if (!context) {
      const Ctor = window.AudioContext || window.webkitAudioContext;
      if (Ctor) context = new Ctor();
    }
    if (context && context.state === 'suspended') context.resume();
  }

  function blip(freq, length, wave = 'sine', volume = 0.08, delay = 0) {
    if (!context || silenced) return;
    const start = context.currentTime + delay;
    const oscillator = context.createOscillator();
    const envelope = context.createGain();
    oscillator.type = wave;
    oscillator.frequency.value = freq;
    envelope.gain.setValueAtTime(volume, start);
    envelope.gain.exponentialRampToValueAtTime(0.001, start + length);
    oscillator.connect(envelope).connect(context.destination);
    oscillator.start(start);
    oscillator.stop(start + length);
  }

  return {
    unlock: ensureContext,
    setMuted(value) { silenced = value; },
    pickup() {
      ensureContext();
      blip(880, 0.1, 'triangle', 0.07);
    },
    count(final) {
      ensureContext();
      blip(final ? 1046 : 440, final ? 0.3 : 0.12, 'square', 0.06);
    },
    finish() {
      ensureContext();
      blip(523, 0.15, 'sine', 0.09);
      blip(659, 0.15, 'sine', 0.09, 0.11);
      blip(784, 0.25, 'sine', 0.09, 0.22);
    },
  };
}
