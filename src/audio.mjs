// Весь звук синтезируется на лету: файлов нет.
let ctx, master, music, noiseBuf, verb; let muted = false;
export function initAudio() {
  if (ctx) return ctx.resume(); const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
  ctx = new AC(); master = ctx.createGain(); master.gain.value = muted ? 0 : 0.7; const comp = ctx.createDynamicsCompressor(); master.connect(comp).connect(ctx.destination);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const ir = ctx.createBuffer(2, ctx.sampleRate * 2.6, ctx.sampleRate); for (let c = 0; c < 2; c++) { const a = ir.getChannelData(c); for (let i = 0; i < a.length; i++) a[i] = (Math.random() * 2 - 1) * (1 - i / a.length) ** 3.2; }
  verb = ctx.createConvolver(); verb.buffer = ir; const vg = ctx.createGain(); vg.gain.value = 0.5; verb.connect(vg).connect(master);
  music = ctx.createGain(); music.gain.value = 0.32; music.connect(master); music.connect(verb); ambience(); setInterval(schedule, 400); fire();
}
export function toggleMute() { muted = !muted; if (master) master.gain.setTargetAtTime(muted ? 0 : 0.7, ctx.currentTime, 0.05); return muted; }
export const suspend = on => { if (ctx) on ? ctx.suspend() : ctx.resume(); };

function env(g, t, a, peak, d) { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); }
function tone(f0, f1, dur, vol, type = 'sine', { delay = 0, wet = 0.4, out = master, attack = 0.004 } = {}) {
  const t = ctx.currentTime + delay, o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur); env(g, t, attack, vol, dur); o.connect(g); g.connect(out);
  if (wet) { const w = ctx.createGain(); w.gain.value = wet; g.connect(w).connect(verb); } o.start(t); o.stop(t + dur + attack + 0.05);
}
function noise(f0, f1, dur, vol, { q = 1, type = 'bandpass', delay = 0, wet = 0.3, attack = 0.004 } = {}) {
  const t = ctx.currentTime + delay, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = noiseBuf; s.loop = true; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur); env(g, t, attack, vol, dur); s.connect(f).connect(g).connect(master);
  if (wet) { const w = ctx.createGain(); w.gain.value = wet; g.connect(w).connect(verb); } s.start(t, Math.random()); s.stop(t + dur + attack + 0.05);
}
const S = {
  step: () => { noise(300 + Math.random() * 200, 120, 0.07, 0.22, { type: 'lowpass' }); noise(3200, 2400, 0.03, 0.03, { q: 4 }); },
  rung: () => tone(190 + Math.random() * 40, 110, 0.07, 0.14, 'triangle'),
  jump: () => noise(500, 1200, 0.14, 0.1), roll: () => noise(300, 900, 0.3, 0.22, { attack: 0.08 }),
  land: e => { tone(110, 45, 0.14, 0.35); noise(500, 120, 0.12, 0.25, { type: 'lowpass' }); },
  swing: e => { noise(700, e.combo === 3 ? 3400 : 2600, 0.17, 0.32, { q: 2.2, attack: 0.05 }); },
  hit: e => { tone(e.heavy ? 150 : 210, 50, 0.16, 0.5, 'triangle'); noise(1800, 300, 0.12, 0.4); tone(2400, 1500, 0.07, 0.06, 'square'); },
  kill: () => { noise(900, 100, 0.6, 0.45, { type: 'lowpass' }); tone(420, 50, 0.7, 0.24, 'sawtooth'); },
  hurt: () => { tone(260, 80, 0.28, 0.4, 'sawtooth'); noise(700, 200, 0.2, 0.4); }, death: () => { tone(220, 40, 1.8, 0.4, 'sawtooth'); [220, 208, 165].forEach((f, i) => tone(f, f, 1.8, 0.16, 'triangle', { delay: 0.3 + i * 0.35, wet: 1 })); },
  wake: e => { const k = e.kind === 'queen' ? 0.5 : e.kind === 'ling' ? 2 : 1; tone(900 * k, 260 * k, 0.55, 0.12, 'sawtooth', { wet: 0.8 }); noise(2600 * k, 900 * k, 0.6, 0.28, { q: 5, wet: 0.8 }); }, roar: () => { tone(130, 42, 1.3, 0.45, 'sawtooth', { wet: 1 }); noise(1400, 300, 1.2, 0.45, { q: 2, wet: 1 }); },
  hiss: e => noise(e.small ? 5200 : 3400, 1700, 0.32, 0.16, { q: 3 }), slam: e => { tone(90, 26, 0.6, 0.9 * (0.4 + e.scale * 0.6)); noise(600, 60, 0.5, 0.6 * e.scale + 0.1, { type: 'lowpass' }); }, spit: () => { noise(500, 1800, 0.18, 0.3); tone(300, 700, 0.12, 0.12); }, splat: () => noise(900, 200, 0.16, 0.22),
  cut: () => { noise(5000, 900, 0.35, 0.3, { q: 0.8 }); [1300, 1720, 2100].forEach((f, i) => tone(f, f * 0.5, 0.3, 0.06, 'triangle', { delay: i * 0.03 })); }, trapped: () => noise(1500, 500, 0.3, 0.25, { q: 2 }), ignite: () => noise(300, 1500, 0.6, 0.4, { attack: 0.15 }), burnt: () => noise(1800, 200, 0.9, 0.4),
  pot: () => { noise(3500, 1200, 0.18, 0.4); [1900, 2500, 1400].forEach((f, i) => tone(f, f * 0.8, 0.09, 0.09, 'triangle', { delay: i * 0.035 })); }, deny: () => tone(150, 120, 0.12, 0.2, 'square'),
  pickup: e => { const n = { coin: [1320, 1980], crystal: [880, 1320, 1760, 2640], heart: [523, 659, 784], key: [523, 659, 784, 1047, 1319] }[e.kind]; n.forEach((f, i) => tone(f, f, e.kind === 'coin' ? 0.16 : 0.5, 0.1, 'sine', { delay: i * 0.07, wet: 0.7 })); },
  chest: () => { tone(120, 190, 0.3, 0.2, 'sawtooth'); [392, 494, 587, 784].forEach((f, i) => tone(f, f, 0.6, 0.11, 'triangle', { delay: 0.2 + i * 0.09, wet: 0.8 })); }, portal: () => { tone(120, 900, 0.8, 0.18, 'sine', { wet: 1 }); tone(180, 1350, 0.8, 0.1, 'triangle', { wet: 1 }); noise(400, 3000, 0.8, 0.16, { wet: 1 }); },
  floor: () => [147, 220, 294].forEach((f, i) => tone(f, f, 1.6, 0.13, 'triangle', { delay: i * 0.1, wet: 1 })), win: () => [294, 370, 440, 587, 740, 880].forEach((f, i) => tone(f, f, 2.4, 0.15, 'triangle', { delay: i * 0.16, wet: 1 }))
};
export function play(e) { if (ctx && !muted) S[e.type]?.(e); }

function ambience() { const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), l = ctx.createOscillator(), lg = ctx.createGain(); s.buffer = noiseBuf; s.loop = true; f.type = 'bandpass'; f.frequency.value = 330; f.Q.value = 1.6; g.gain.value = 0.045; l.frequency.value = 0.07; lg.gain.value = 170; l.connect(lg).connect(f.frequency); s.connect(f).connect(g).connect(master); s.start(); l.start(); }
let fireGain; function fire() { const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(); fireGain = ctx.createGain(); s.buffer = noiseBuf; s.loop = true; f.type = 'lowpass'; f.frequency.value = 620; fireGain.gain.value = 0; s.connect(f).connect(fireGain).connect(master); s.start(); }
let nextPop = 0; export function setFire(level) { if (!ctx) return; fireGain.gain.setTargetAtTime(level * 0.12, ctx.currentTime, 0.1); if (level > 0 && !muted && ctx.currentTime > nextPop) { nextPop = ctx.currentTime + Math.random() * 0.22; noise(1500 + Math.random() * 3000, 900, 0.02, 0.1 * level, { q: 3, wet: 0.1 }); } }

// Музыка: медленные ноты в ре миноре; в бою добавляются барабаны и бас
let bar = 0, next = 0; export const mood = { danger: 0 };
const CH = [[146.8, 174.6, 220], [116.5, 146.8, 174.6], [98, 146.8, 233.1], [110, 138.6, 164.8]];
function schedule() {
  if (!ctx || ctx.state !== 'running') return; const beat = 0.5; if (next < ctx.currentTime) next = ctx.currentTime + 0.05;
  while (next < ctx.currentTime + 0.9) {
    const at = next - ctx.currentTime, i = bar % 64, c = CH[(i / 16) | 0], o = { delay: at, out: music, wet: 0 };
    if (i % 16 === 0) c.forEach(f => { tone(f / 2, f / 2 * 1.002, 8, 0.12, 'sawtooth', { ...o, attack: 1.6 }); tone(f, f, 7, 0.09, 'triangle', { ...o, attack: 2.4 }); });
    if (i % 2 === 0 && Math.random() < 0.42) { const f = c[(Math.random() * 3) | 0] * (Math.random() < 0.4 ? 4 : 2); tone(f, f, 2.2, 0.1, 'sine', o); }
    if (mood.danger > 0.3) { if ([0, 3, 6].includes(i % 8)) tone(95, 38, 0.3, 0.9 * mood.danger, 'sine', o); tone(c[0] / 2, c[0] / 2, 0.2, 0.25 * mood.danger, 'sawtooth', o); if (i % 4 === 2) tone(c[2], c[2] * 0.99, 0.25, 0.1 * mood.danger, 'square', o); }
    next += mood.danger > 0.3 ? beat / 2 * 1.1 : beat; bar++;
  }
}
