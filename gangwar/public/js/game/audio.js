// Alle Geräusche werden im Browser erzeugt (Web Audio) – keine Sounddateien.
export class Sfx {
  constructor() { this.ctx = null; this.volume = 0.7; }
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
    this.ctx = new C();
    this.master = this.ctx.createGain(); this.master.gain.value = this.volume;
    const comp = this.ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 6;
    this.master.connect(comp); comp.connect(this.ctx.destination);
    const len = this.ctx.sampleRate * 1.2, buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.noise = buf;
  }
  setVolume(v) { this.volume = v; if (this.master) this.master.gain.value = v; }
  out(gain, pan) {
    const g = this.ctx.createGain(); g.gain.value = gain;
    if (pan && this.ctx.createStereoPanner) { const p = this.ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); g.connect(p); p.connect(this.master); } else g.connect(this.master);
    return g;
  }
  burst({ dur = 0.2, freq = 1800, q = 0.7, type = 'lowpass', gain = 0.5, pan = 0, sweep = 0.3, delay = 0 }) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + delay, src = this.ctx.createBufferSource(); src.buffer = this.noise;
    const f = this.ctx.createBiquadFilter(); f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(freq, t); f.frequency.exponentialRampToValueAtTime(Math.max(60, freq * sweep), t + dur);
    const g = this.out(1, pan); g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    src.connect(f); f.connect(g); src.start(t, Math.random() * 0.5); src.stop(t + dur + 0.02);
  }
  tone({ freq = 440, to, dur = 0.12, type = 'sine', gain = 0.3, pan = 0, delay = 0 }) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + delay, o = this.ctx.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(freq, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
    const g = this.out(1, pan); g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    o.connect(g); o.start(t); o.stop(t + dur + 0.02);
  }
  // dist: Entfernung in Metern, pan: -1 links … 1 rechts
  shot(id, dist = 0, pan = 0) {
    if (!this.ctx) return;
    const a = Math.max(0, 1 - dist / 95) ** 1.6; if (a <= 0.01) return;
    const far = Math.min(1, dist / 60);
    const P = { kobra: [0.11, 2600, 150, 0.5], loewe: [0.2, 1700, 85, 0.85], wespe: [0.085, 3200, 170, 0.42], falke: [0.13, 2300, 120, 0.6], wolf: [0.17, 1800, 95, 0.72], baer: [0.3, 1300, 65, 0.95], adler: [0.38, 1500, 60, 1] }[id] || [0.13, 2300, 120, 0.6];
    this.burst({ dur: P[0], freq: P[1] * (1 - far * 0.6), gain: P[3] * a, pan, sweep: 0.2 });
    this.tone({ freq: P[2] * 1.8, to: P[2] * 0.5, dur: P[0] * 0.9, type: 'triangle', gain: P[3] * a * 0.9, pan });
    this.burst({ dur: P[0] * 3.2, freq: 900, gain: P[3] * a * 0.16, pan, sweep: 0.3, delay: 0.03 });
    if (id === 'baer' && dist < 2) { this.burst({ dur: 0.07, freq: 1400, gain: 0.25, delay: 0.42 }); this.burst({ dur: 0.07, freq: 1900, gain: 0.25, delay: 0.6 }); }
    if (id === 'adler' && dist < 2) { this.burst({ dur: 0.06, freq: 2200, gain: 0.2, delay: 0.5 }); this.burst({ dur: 0.06, freq: 1700, gain: 0.2, delay: 0.85 }); }
  }
  reload(dur) { this.burst({ dur: 0.06, freq: 2400, gain: 0.22 }); this.burst({ dur: 0.07, freq: 1500, gain: 0.26, delay: dur * 0.5 }); this.burst({ dur: 0.05, freq: 3000, gain: 0.25, delay: dur * 0.88 }); this.tone({ freq: 900, to: 500, dur: 0.04, gain: 0.08, delay: dur * 0.88 }); }
  empty() { this.burst({ dur: 0.03, freq: 3500, gain: 0.2 }); }
  swap() { this.burst({ dur: 0.09, freq: 1200, gain: 0.14, type: 'bandpass' }); }
  step(run) { this.burst({ dur: 0.07, freq: run ? 520 : 380, gain: run ? 0.14 : 0.08, sweep: 0.4 }); }
  land() { this.burst({ dur: 0.12, freq: 300, gain: 0.22, sweep: 0.3 }); }
  slide() { this.burst({ dur: 0.5, freq: 1200, gain: 0.12, type: 'bandpass', sweep: 0.5 }); }
  hit(head) { this.tone({ freq: head ? 1500 : 950, dur: 0.06, type: 'square', gain: 0.1 }); if (head) this.tone({ freq: 2300, dur: 0.09, gain: 0.12, delay: 0.03 }); }
  kill() { this.tone({ freq: 660, dur: 0.1, type: 'triangle', gain: 0.22 }); this.tone({ freq: 990, dur: 0.22, type: 'triangle', gain: 0.22, delay: 0.09 }); }
  hurt() { this.burst({ dur: 0.12, freq: 500, gain: 0.3, sweep: 0.4 }); this.tone({ freq: 130, to: 70, dur: 0.16, gain: 0.3 }); }
  death() { this.tone({ freq: 220, to: 50, dur: 0.7, type: 'sawtooth', gain: 0.2 }); }
  impact(dist, pan) { const a = Math.max(0, 1 - dist / 30); if (a > 0.05) this.burst({ dur: 0.05, freq: 3800, gain: 0.12 * a, pan, type: 'bandpass' }); }
  capture(mine) { const n = mine ? [523, 659, 784] : [392, 330, 262]; n.forEach((f, i) => this.tone({ freq: f, dur: 0.22, type: 'triangle', gain: 0.2, delay: i * 0.12 })); }
  ui() { this.tone({ freq: 720, dur: 0.05, gain: 0.1 }); }
  end(win) { const n = win ? [392, 523, 659, 784, 1047] : [392, 349, 311, 262]; n.forEach((f, i) => this.tone({ freq: f, dur: 0.35, type: 'triangle', gain: 0.22, delay: i * 0.16 })); }
}
