/** All sound is synthesised with Web Audio, so the game ships no audio files. */
let ctx: AudioContext | null = null;
let sfxGain: GainNode, musicGain: GainNode;
let sfxOn = true, musicOn = true;
let musicTimer = 0;
let hum: { stop: () => void } | null = null;

function ac(): AudioContext | null {
  if (ctx) return ctx;
  try {
    ctx = new AudioContext();
    sfxGain = ctx.createGain(); sfxGain.gain.value = sfxOn ? 0.5 : 0; sfxGain.connect(ctx.destination);
    musicGain = ctx.createGain(); musicGain.gain.value = musicOn ? 0.1 : 0; musicGain.connect(ctx.destination);
  } catch { ctx = null; }
  return ctx;
}

/** Browsers only allow sound after a user gesture. */
export function unlockAudio() {
  const c = ac();
  if (!c) return;
  void c.resume();
  if (!musicTimer) { musicTimer = window.setInterval(playChord, 6000); playChord(); }
}
export function setAudio(sfx: boolean, music: boolean) {
  sfxOn = sfx; musicOn = music;
  if (!ctx) return;
  sfxGain.gain.setTargetAtTime(sfx ? 0.5 : 0, ctx.currentTime, 0.05);
  musicGain.gain.setTargetAtTime(music ? 0.1 : 0, ctx.currentTime, 0.4);
}

function tone(f: number, at: number, len: number, type: OscillatorType, vol: number, slide = 0) {
  if (!ctx) return;
  const t = ctx.currentTime + at;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + len);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(g).connect(sfxGain); o.start(t); o.stop(t + len);
}
function noise(at: number, len: number, freq: number, vol: number, q = 1) {
  if (!ctx) return;
  const t = ctx.currentTime + at;
  const buf = ctx.createBuffer(1, Math.max(1, ctx.sampleRate * len), ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 2;
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = buf; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q; g.gain.value = vol;
  s.connect(f).connect(g).connect(sfxGain); s.start(t);
}

export type Sfx = 'pick' | 'rotate' | 'snap' | 'screw' | 'plug' | 'error' | 'warn' | 'click' | 'win' | 'powerOn' | 'beep' | 'powerOff' | 'paste';
export function sfx(name: Sfx) {
  if (!sfxOn || !ac()) return;
  switch (name) {
    case 'pick': tone(520, 0, 0.07, 'sine', 0.2, 700); break;
    case 'rotate': noise(0, 0.05, 2400, 0.4); break;
    case 'click': noise(0, 0.025, 3200, 0.5, 2); break;
    case 'snap': noise(0, 0.04, 1800, 0.9, 2); noise(0.07, 0.05, 900, 1, 2); tone(140, 0.07, 0.1, 'sine', 0.4, 70); break;
    case 'plug': noise(0, 0.06, 1200, 0.8, 1.5); noise(0.09, 0.03, 2800, 0.8, 3); break;
    case 'screw': for (let i = 0; i < 7; i++) noise(i * 0.055, 0.035, 1500 + i * 120, 0.5, 4); break;
    case 'paste': noise(0, 0.35, 500, 0.35, 0.7); break;
    case 'error': tone(210, 0, 0.16, 'triangle', 0.4, 150); tone(150, 0.14, 0.22, 'triangle', 0.4, 105); break;
    case 'warn': tone(440, 0, 0.12, 'triangle', 0.25); tone(370, 0.13, 0.18, 'triangle', 0.25); break;
    case 'win': [392, 494, 587, 784].forEach((f, i) => tone(f, i * 0.11, 0.5, 'triangle', 0.24)); break;
    case 'powerOn': noise(0, 0.03, 2600, 0.9, 2); tone(50, 0.05, 1.2, 'sawtooth', 0.06, 130); break;
    case 'powerOff': tone(130, 0, 0.7, 'sawtooth', 0.06, 40); break;
    case 'beep': tone(1000, 0, 0.13, 'square', 0.07); break;
  }
}

/** Continuous fan noise while the computer is running. */
export function fanHum(on: boolean) {
  if (!on) { hum?.stop(); hum = null; return; }
  if (hum || !ac() || !ctx) return;
  const c = ctx;
  const buf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0, last = 0; i < d.length; i++) { last = (last + 0.03 * (Math.random() * 2 - 1)) / 1.03; d[i] = last * 3; }
  const s = c.createBufferSource(), g = c.createGain();
  s.buffer = buf; s.loop = true; g.gain.setValueAtTime(0, c.currentTime); g.gain.linearRampToValueAtTime(0.22, c.currentTime + 1.5);
  s.connect(g).connect(sfxGain); s.start();
  hum = { stop: () => { g.gain.setTargetAtTime(0, c.currentTime, 0.25); s.stop(c.currentTime + 1.2); } };
}

// A slow generative pad: a few chords in D dorian with an occasional high note.
const CHORDS = [[146.8, 220, 261.6, 329.6], [130.8, 196, 246.9, 329.6], [174.6, 220, 261.6, 392], [146.8, 196, 293.7, 349.2]];
let bar = 0;
function playChord() {
  if (!ctx || !musicOn || document.hidden) return;
  const t = ctx.currentTime;
  const notes = CHORDS[bar++ % CHORDS.length];
  notes.forEach((f, i) => {
    const o = ctx!.createOscillator(), g = ctx!.createGain();
    o.type = i ? 'sine' : 'triangle'; o.frequency.value = f; o.detune.value = (Math.random() - 0.5) * 8;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.3, t + 2); g.gain.linearRampToValueAtTime(0.0001, t + 7);
    o.connect(g).connect(musicGain); o.start(t); o.stop(t + 7.1);
  });
  for (let i = 0; i < 2; i++) if (Math.random() > 0.4) {
    const o = ctx.createOscillator(), g = ctx.createGain(); const at = t + 1 + i * 2 + Math.random();
    o.frequency.value = notes[1 + Math.floor(Math.random() * 3)] * 2;
    g.gain.setValueAtTime(0.0001, at); g.gain.linearRampToValueAtTime(0.22, at + 0.04); g.gain.exponentialRampToValueAtTime(0.0001, at + 2.2);
    o.connect(g).connect(musicGain); o.start(at); o.stop(at + 2.3);
  }
}
