// «Побег»: правила бесконечного подъёма. Две кнопки — jump и act. Без графики, о событиях сообщает s.events.
export const FH = 5.2, SLAB = 0.45, HALF = 5.6, END = 4.6, LEN = END * 2;   // рыцарь бежит от -END к END и обратно
export const MAX_HP = 3, BURN_TIME = 0.9, HOLD = 0.18, STRUGGLE = 5, GAP_MAX = 11;
export const floorY = k => k * FH, dirOf = k => (k % 2 ? -1 : 1), at = (k, d) => dirOf(k) * (d - END);
const JUMP = 10, GRAV = 27, CLIMB = 6.5, PR = 0.32, REACH = 2, TORCH_REACH = 3;
const KIND = { ling: { hp: 1, scale: 0.36, speed: 2 }, drop: { hp: 2, scale: 0.62, speed: 6 }, spider: { hp: 3, scale: 0.9, speed: 1.3 } };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// ——— Этажи: d — путь от входа до лестницы, 0..LEN. from — с какого этажа встречается ———
const arc = (d, h = 2.3) => [[d - 1, h - 0.7], [d, h], [d + 1, h - 0.7]], row = (a, n) => Array.from({ length: n }, (_, i) => [a + i * 0.8, 0.8]);
export const LAYOUTS = {
  coins:       { from: 0, w: 1, coins: row(2.6, 6) },
  spikes:      { from: 1, w: 2, spikes: [4.8], coins: arc(4.8) },
  crate:       { from: 0, w: 1, crates: [4.8], coins: [[4.8, 1.9]] },
  gap:         { from: 3, w: 3, gaps: [[3.8, 5.8]], coins: arc(4.8) },
  ling:        { from: 1, w: 2, foes: [['ling', 6.4]], coins: row(2.6, 2) },
  web:         { from: 2, w: 3, webs: [5.2], coins: row(7, 2) },
  twoSpikes:   { from: 5, w: 2, spikes: [2.9, 7], coins: arc(2.9) },
  gapLing:     { from: 5, w: 2, gaps: [[2.2, 4.1]], foes: [['ling', 7.4]], coins: arc(3.2) },
  spider:      { from: 6, w: 2, foes: [['drop', 6.8]], coins: row(2.6, 2) },
  lings:       { from: 7, w: 2, foes: [['ling', 5.6], ['ling', 6.9], ['ling', 8]] },
  webGap:      { from: 8, w: 2, webs: [3.6], gaps: [[6, 7.9]], coins: arc(7) },
  crateWeb:    { from: 8, w: 2, crates: [2.7], webs: [6.7] },
  twoWebs:     { from: 10, w: 2, webs: [3.4, 7] },
  spikeSpider: { from: 11, w: 2, spikes: [2.9], foes: [['drop', 7.2]], coins: arc(2.9) },
  bigSpider:   { from: 13, w: 2, foes: [['spider', 6.8]] },
  webSpikes:   { from: 14, w: 2, webs: [3.4], spikes: [6.9], coins: arc(6.9) }
};
const TUTORIAL = ['coins', 'spikes', 'ling', 'web'];
const HINTS = { spikes: ['jump', 'Тап слева — прыжок'], ling: ['act', 'Тап справа — меч'], web: ['act', 'Держать справа — сжечь тихо\nТап — разрубить, но паук проснётся'] };

function makeFloor(s, k) {
  let name = TUTORIAL[k];
  if (!name) {
    const prev = s.floors[k - 1].name, list = Object.entries(LAYOUTS).filter(([n, l]) => l.from <= k && n !== prev && !(k > 12 && n === 'coins'));
    let r = s.rnd() * list.reduce((a, [, l]) => a + l.w, 0); name = list.find(([, l]) => (r -= l.w) < 0)?.[0] ?? list[0][0];
  }
  const l = LAYOUTS[name], y = floorY(k), sort = ([a, b]) => a < b ? [a, b] : [b, a];
  const f = { k, name, hint: HINTS[TUTORIAL[k]], gaps: (l.gaps || []).map(g => sort(g.map(d => at(k, d)))), spikes: (l.spikes || []).map(d => at(k, d)), crates: (l.crates || []).map(d => at(k, d)), webs: [] };
  for (const d of l.webs || []) {
    const w = { floor: k, x: at(k, d), alive: true, burn: 0, gone: 0, cut: false }; f.webs.push(w); s.webs.push(w);
    s.enemies.push(w.owner = makeEnemy('drop', k, at(k, d - 1.3), 'sleep', y + FH - SLAB - 1.25));
  }
  for (const [kind, d] of l.foes || []) s.enemies.push(makeEnemy(kind, k, at(k, d), 'wait', y));
  for (const [d, h] of l.coins || []) s.items.push({ kind: 'coin', floor: k, x: at(k, d), y: y + h, taken: false });
  if (k > 4 && k % 9 === 0) s.items.push({ kind: 'heart', floor: k, x: at(k, 1.6), y: y + 1, taken: false });
  s.floors[k] = f;
}
function makeEnemy(kind, floor, x, state, y) {
  const k = KIND[kind];
  return { kind, floor, x, y, home: x, vy: 0, dir: -dirOf(floor), hp: k.hp, scale: k.scale, state, t: 0, hit: 0, moving: 0, dead: 0, burning: false, struck: false };
}
export const CRATE = { w: 1.2, h: 1.05 };

export function createWorld(seed = (Math.random() * 1e9) | 0) {
  let a = seed; const rnd = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const s = {
    rnd, floors: [], webs: [], enemies: [], items: [], events: [], prev: {}, time: 0, coins: 0, kills: 0, top: 0, status: 'playing', cause: '',
    queen: { y: -12, speed: 0 },
    player: { x: -END, y: 0, vx: 0, vy: 0, floor: 0, facing: 1, hp: MAX_HP, ground: true, coyote: 0, jumpBuf: 0, climb: false, inv: 0, attack: 0, combo: 0, comboT: 0, struck: null, queued: false, roll: 0, stun: 0, torch: false, trapped: null, taps: 0, hold: 0, armed: false, run: 0, landed: 0 }
  };
  for (let k = 0; k < 6; k++) makeFloor(s, k);
  return s;
}
export const runSpeed = k => 4.6 + Math.min(1.4, k * 0.03);
export const queenSpeed = t => 0.9 + Math.min(t, 150) * 0.007 + Math.max(0, t - 150) * 0.003;   // рано или поздно догонит любого

const emit = (s, type, data = {}) => s.events.push({ type, ...data });
const inGap = (s, k, x) => s.floors[k].gaps.some(([a, b]) => x > a && x < b);
const webAhead = (s, r) => { const p = s.player, dir = dirOf(p.floor); return s.webs.find(w => w.alive && w.floor === p.floor && (w.x - p.x) * dir > -0.5 && (w.x - p.x) * dir < r); };
const foesNear = s => { const p = s.player; return s.enemies.filter(e => e.hp > 0 && e.state !== 'sleep' && e.floor === p.floor && Math.abs(e.x - p.x) < REACH + e.scale * 0.8 && Math.abs(e.y - p.y) < 2); };

function die(s, cause) { if (s.status !== 'playing') return; s.status = 'dead'; s.cause = cause; emit(s, 'death', { x: s.player.x, y: s.player.y, cause }); }
function hurt(s, cause) {
  const p = s.player; if (p.inv > 0 || s.status !== 'playing') return false;
  p.hp--; p.inv = 1.4; p.attack = 0; p.queued = false; p.stun = 0.22; p.vx = -dirOf(p.floor) * 4.5; if (p.ground) p.vy = 4; p.ground = false;
  emit(s, 'hurt', { x: p.x, y: p.y + 1 }); if (p.hp <= 0) die(s, cause); return true;
}
function wake(s, e) { if (e.state !== 'sleep' || e.hp <= 0) return; e.state = 'fall'; e.t = 0; emit(s, 'wake', { x: e.x, y: e.y, kind: e.kind }); }
function cut(s, w) { w.alive = false; w.cut = true; emit(s, 'cut', { x: w.x, y: floorY(w.floor) + 2.2 }); wake(s, w.owner); }

function startAttack(s) {
  const p = s.player, dir = dirOf(p.floor); p.combo = p.comboT > 0 || p.queued ? p.combo % 3 + 1 : 1; p.queued = false; p.struck = new Set(); p.attack = p.combo === 3 ? 0.46 : 0.36;
  // Меч сам поворачивается к ближайшему врагу: отдельной кнопки «назад» нет
  const near = foesNear(s).sort((a, b) => Math.abs(a.x - p.x) - Math.abs(b.x - p.x))[0]; p.facing = near && !webAhead(s, REACH) ? Math.sign(near.x - p.x) || dir : dir;
  emit(s, 'swing', { combo: p.combo });
}
function strike(s) {
  const p = s.player;
  for (const e of foesNear(s)) if (!p.struck.has(e) && (e.x - p.x) * p.facing > -0.5) {
    p.struck.add(e); e.hp -= p.combo === 3 ? 2 : 1; e.hit = 0.18; e.x = clamp(e.x + p.facing * 0.9, -HALF + 0.6, HALF - 0.6); if (e.state !== 'fall') { e.state = 'rest'; e.t = 0; }
    emit(s, 'hit', { x: e.x, y: e.y + 0.8 * e.scale, dir: p.facing, heavy: p.combo === 3 });
    if (e.hp <= 0) { e.state = 'dead'; s.kills++; const n = { ling: 1, drop: 3, spider: 6 }[e.kind]; s.coins += n; emit(s, 'kill', { x: e.x, y: e.y + 0.6, kind: e.kind, scale: e.scale, coins: n }); }
  }
  const w = webAhead(s, REACH); if (w && p.facing === dirOf(p.floor)) cut(s, w);
}

function updatePlayer(s, input, dt) {
  const p = s.player, dir = dirOf(p.floor), jump = input.jump && !s.prev.jump, act = input.act && !s.prev.act, release = !input.act && s.prev.act;
  for (const k of ['inv', 'comboT', 'stun', 'coyote', 'jumpBuf', 'landed']) p[k] = Math.max(0, p[k] - dt);
  if (jump) p.jumpBuf = 0.15;
  p.hold = input.act ? p.hold + dt : 0;

  if (p.climb) {
    p.torch = false; p.armed = false; p.y += CLIMB * dt; p.vx = 0; p.step = (p.step || 0) + dt; if (p.step > 0.2) { p.step = 0; emit(s, 'rung'); }
    if (p.y >= floorY(p.floor + 1)) {
      p.floor++; p.y = floorY(p.floor); p.climb = false; p.ground = true; p.vy = 0; p.facing = dirOf(p.floor);
      if (p.floor > s.top) { s.top = p.floor; emit(s, 'floor', { floor: p.floor }); }
      while (s.floors.length < p.floor + 6) makeFloor(s, s.floors.length);
    }
    return;
  }

  if (p.trapped) {
    p.torch = false; p.armed = false; p.vx = 0;
    if (jump || act) { p.taps++; p.jumpBuf = 0; emit(s, 'trapped', { x: p.x, y: p.y + 1 }); if (p.taps >= STRUGGLE) { cut(s, p.trapped); p.trapped = null; } }
  } else {
    // Тап — меч, удержание — факел. Рядом с паутиной ждём, что выберет игрок; в остальных случаях бьём сразу.
    if (act) { if (webAhead(s, TORCH_REACH + 0.8)) p.armed = true; else if (p.attack > 0) p.queued = true; else startAttack(s); }
    if (p.armed && release) { p.armed = false; if (p.attack > 0) p.queued = true; else startAttack(s); }
    if (p.hold > HOLD) p.armed = false;
  }
  p.torch = !p.trapped && p.hold > HOLD && p.attack <= 0;

  if (p.attack > 0) {
    p.attack -= dt; const done = (p.combo === 3 ? 0.46 : 0.36) - p.attack; if (done > 0.08 && done < 0.24) strike(s);
    if (p.attack <= 0) { p.attack = 0; p.comboT = 0.4; p.facing = dir; if (p.queued) startAttack(s); }
  } else p.facing = dir;

  if (p.stun <= 0 && !p.trapped) {
    const speed = runSpeed(p.floor) * (p.torch ? 0.5 : 1) * (p.attack > 0 && p.ground ? 0.65 : 1); p.vx += (dir * speed - p.vx) * Math.min(1, dt * 14);
  }
  if (p.ground) p.coyote = 0.1;
  if (p.jumpBuf > 0 && p.coyote > 0 && !p.trapped && p.stun <= 0) { p.vy = JUMP; p.ground = false; p.coyote = p.jumpBuf = 0; emit(s, 'jump', { x: p.x, y: p.y }); }
  if (!input.jump && p.vy > 4) p.vy -= 40 * dt;

  const oldX = p.x, oldY = p.y, base = floorY(p.floor), f = s.floors[p.floor]; p.x += p.vx * dt;
  const web = webAhead(s, TORCH_REACH);
  if (p.torch && web) { if (!web.burn) emit(s, 'ignite', { x: web.x, y: base + 1 }); web.burn += dt; web.lit = true; if ((web.x - p.x) * dir < 1.4) p.x = oldX;
    if (web.burn >= BURN_TIME) { web.alive = false; emit(s, 'burnt', { x: web.x, y: base + 1.5 }); } }
  for (const x of f.crates) { const r = CRATE.w / 2 + PR; if (Math.abs(p.x - x) < r && p.y < base + CRATE.h - 0.12) p.x = oldX < x ? Math.min(p.x, x - r) : Math.max(p.x, x + r); }
  p.x = clamp(p.x, -HALF + 0.5, HALF - 0.5);
  p.vy -= GRAV * dt; p.y += p.vy * dt; const was = p.ground; p.ground = false;
  let support = inGap(s, p.floor, p.x) ? -Infinity : base; for (const x of f.crates) if (Math.abs(p.x - x) < CRATE.w / 2 + PR * 0.8 && oldY >= base + CRATE.h - 0.15) support = base + CRATE.h;
  if (p.y <= support && p.vy <= 0 && oldY >= support - 0.4) { if (!was && p.vy < -6) { p.landed = 0.15; emit(s, 'land', { x: p.x, y: support, hard: p.vy < -14 }); } p.y = support; p.vy = 0; p.ground = true; }
  else if (p.y < base - 0.9 && p.floor > 0) { p.floor--; p.attack = 0; emit(s, 'fell', { x: p.x, y: p.y }); return; }
  p.run += Math.abs(p.x - oldX); p.stepD = (p.stepD || 0) + (p.ground ? Math.abs(p.x - oldX) : 0); if (p.stepD > 1.25) { p.stepD = 0; emit(s, 'step', { x: p.x, y: p.y }); }

  if (!p.trapped) { const w = webAhead(s, 0.45); if (w) { p.trapped = w; p.taps = 0; p.attack = 0; p.torch = false; p.queued = false; p.x = w.x - dir * 0.3; emit(s, 'trapped', { x: p.x, y: p.y + 1 }); emit(s, 'stuck'); } }
  for (const x of f.spikes) if (Math.abs(p.x - x) < 0.75 && p.y < base + 0.5) hurt(s, 'spikes');
  if (p.x * dir >= END && !p.trapped && p.stun <= 0 && p.y >= base - 0.1) { p.climb = true; p.x = END * dir; p.attack = 0; p.queued = false; p.torch = false; p.ground = false; p.vy = 0; p.facing = dir; }
}

function updateEnemy(s, e, dt) {
  const p = s.player, k = KIND[e.kind], base = floorY(e.floor), old = e.x, here = p.floor === e.floor && !p.climb && s.status === 'playing'; e.t += dt; e.hit = Math.max(0, e.hit - dt);
  if (e.hp <= 0) { e.dead += dt; e.y = Math.max(base, e.y - 9 * dt); return; }
  const dx = p.x - e.x, dist = Math.abs(dx), go = n => { e.state = n; e.t = 0; };
  const bite = r => { if (here && !e.struck && Math.abs(p.x - e.x) < r && p.y - e.y < 0.95 * e.scale + 0.25) e.struck = hurt(s, 'spider'); };
  const touch = 0.35 + 0.75 * e.scale, hunter = e.owned;
  switch (e.state) {
    case 'sleep': break;
    case 'fall': e.vy -= 22 * dt; e.y += e.vy * dt; if (e.y <= base) { e.y = base; e.owned = true; go('rest'); emit(s, 'slam', { x: e.x, y: base, scale: 0.3 }); } break;
    case 'wait': if (here && dist < 5 && (e.x - p.x) * dirOf(e.floor) > 0) { go('alert'); emit(s, 'hiss', { small: e.kind === 'ling' }); } break;
    case 'alert': e.dir = Math.sign(dx) || 1; if (e.t > 0.35) go('chase'); break;
    case 'rest': if (e.t > 0.45) { e.struck = false; go('chase'); } break;
    case 'chase':
      if (!hunter) {                                   // сидевшие на этаже идут навстречу, но вдогонку не бегут
        if (!here || (e.x - p.x) * dirOf(e.floor) < -0.8) break; e.dir = Math.sign(dx) || 1; e.struck = false; bite(touch);
        if (e.kind === 'ling' && p.torch && dist < 4) { e.x = clamp(e.x - e.dir * 4.5 * dt, -HALF + 0.5, HALF - 0.5); break; }
        if (dist > touch * 0.6) e.x += e.dir * (e.kind === 'drop' ? 1.6 : k.speed) * dt; break;
      }
      if (p.floor > e.floor || (p.floor === e.floor && p.climb)) {   // разбуженный гонится и по лестнице
        const d = dirOf(e.floor), lx = END * d; e.dir = d; if ((lx - e.x) * d > 0.1) e.x += d * k.speed * dt; else { e.y += CLIMB * 0.9 * dt; if (e.y >= floorY(e.floor + 1)) { e.floor++; e.y = floorY(e.floor); go('rest'); } }
      } else if (here) { e.y = base; e.dir = Math.sign(dx) || 1; if (dist < 1.9) { go('wind'); e.struck = false; emit(s, 'hiss', { small: true }); } else e.x += e.dir * k.speed * dt; }
      break;
    case 'wind': e.dir = Math.sign(dx) || 1; if (!here) { go('chase'); break; } if (dist > 1.6) e.x += e.dir * runSpeed(p.floor) * dt; if (e.t > 0.4) go('lunge'); break;
    case 'lunge': e.x += e.dir * 11 * dt; bite(touch + 0.2); if (e.t > 0.26) go('rest'); break;
  }
  e.x = clamp(e.x, -HALF + 0.4, HALF - 0.4); e.moving = (e.x - old) / dt;
}

export function update(s, input, dt) {
  s.events.length = 0;
  if (s.status !== 'playing') { if (s.cause === 'queen') s.queen.y += 3 * dt; for (const e of s.enemies) if (e.hp <= 0) e.dead += dt; for (const w of s.webs) if (!w.alive) w.gone += dt; return; }
  s.time += dt; const p = s.player, q = s.queen; for (const w of s.webs) w.lit = false;
  updatePlayer(s, input, dt); s.prev = { ...input };
  for (const e of s.enemies) updateEnemy(s, e, dt);
  for (const w of s.webs) if (!w.alive) w.gone += dt;
  for (const i of s.items) if (!i.taken && Math.abs(p.x - i.x) < 0.75 && Math.abs(p.y + 0.9 - i.y) < 1.3) { if (i.kind === 'heart') { if (p.hp >= MAX_HP) continue; p.hp++; } else s.coins++; i.taken = true; emit(s, 'pickup', { kind: i.kind, x: i.x, y: i.y }); }
  // Королева: не отстаёт дальше GAP_MAX, поэтому запас нельзя накопить навсегда
  if (s.top > 0 || s.time > 4) { q.speed = queenSpeed(s.time); q.y = Math.max(q.y + q.speed * dt, p.y - GAP_MAX); }
  if (q.y > p.y + 0.3) die(s, 'queen');
  const low = Math.floor(q.y / FH) - 1, keep = o => o.floor >= low;
  if (s.webs.length && !keep(s.webs[0])) { s.webs = s.webs.filter(keep); s.enemies = s.enemies.filter(e => keep(e) && e.dead < 4); s.items = s.items.filter(i => keep(i) && !i.taken); }
}
