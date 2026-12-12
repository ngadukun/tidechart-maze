"use strict";
/* The Tidechart — every sound is synthesised with WebAudio; no audio files.
   A soft two-oscillator pad hums under the chart-house, and short cues mark
   steps, keys, gates, sentry alarms and the win arpeggio. */

const TideAudio = (() => {
  let ctx = null;
  let master = null;
  let padNodes = null;
  let muted = false;

  function ensureContext() {
    if (ctx) { if (ctx.state === "suspended") ctx.resume(); return ctx; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.5;
    master.connect(ctx.destination);
    return ctx;
  }

  function tone(freq, dur, type, vol, delay, glideTo) {
    if (!ensureContext() || muted) return;
    const t0 = ctx.currentTime + (delay || 0);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type || "sine";
    osc.frequency.setValueAtTime(freq, t0);
    if (glideTo) osc.frequency.exponentialRampToValueAtTime(glideTo, t0 + dur);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(vol || 0.15, t0 + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain).connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  function noiseBurst(dur, vol, filterFreq, delay) {
    if (!ensureContext() || muted) return;
    const t0 = ctx.currentTime + (delay || 0);
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = filterFreq || 700;
    const gain = ctx.createGain();
    gain.gain.value = vol || 0.12;
    src.connect(filter).connect(gain).connect(master);
    src.start(t0);
  }

  function startPad() {
    if (!ensureContext() || padNodes) return;
    const gain = ctx.createGain();
    gain.gain.value = 0.035;
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 420;
    const oscs = [110, 164.81, 220].map((freq, i) => {
      const osc = ctx.createOscillator();
      osc.type = i === 2 ? "triangle" : "sine";
      osc.frequency.value = freq;
      osc.detune.value = i * 4 - 4;
      osc.connect(filter);
      osc.start();
      return osc;
    });
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.frequency.value = 0.07;
    lfoGain.gain.value = 130;
    lfo.connect(lfoGain).connect(filter.frequency);
    lfo.start();
    filter.connect(gain).connect(master);
    padNodes = { oscs, lfo, gain };
  }

  return {
    unlock() { ensureContext(); startPad(); },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.5;
      return muted;
    },
    get muted() { return muted; },
    step() { noiseBurst(0.05, 0.045, 500); },
    dash() { noiseBurst(0.16, 0.09, 1400); },
    bump() { tone(90, 0.09, "square", 0.05); },
    key() { tone(1318.5, 0.22, "sine", 0.16); tone(1975.5, 0.3, "sine", 0.12, 0.07); },
    gate() { tone(72, 0.35, "square", 0.14, 0, 48); noiseBurst(0.25, 0.12, 300, 0.02); tone(523.25, 0.2, "triangle", 0.1, 0.18); },
    checkpoint() { tone(659.25, 0.18, "triangle", 0.1); tone(987.77, 0.24, "triangle", 0.09, 0.09); },
    alarm() { tone(880, 0.16, "sawtooth", 0.1, 0, 622); tone(880, 0.16, "sawtooth", 0.1, 0.18, 622); },
    splash() { noiseBurst(0.4, 0.16, 900); tone(196, 0.4, "sine", 0.08, 0, 98); },
    tick() { tone(1567.98, 0.06, "sine", 0.07); },
    win() { [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => tone(f, 0.42, "triangle", 0.15, i * 0.11)); },
    lose() { [392, 329.63, 261.63, 196].forEach((f, i) => tone(f, 0.5, "triangle", 0.13, i * 0.16)); }
  };
})();

window.TideAudio = TideAudio;
