// Правила игры. Не зависят от графики и браузера; о событиях сообщают через s.events.
import { FH, HALF, FLOORS, DARK_FLOOR, floorY, LADDERS, LEVEL, WEBS, ENEMIES, PORTALS, START } from './level.mjs';

export const MAX_HP = 5, WEB_R = 1.15, WEB_SLOW = 0.16, BURN_TIME = 1.4;
const RUN = 5.4, JUMP = 10, GRAV = 27, PR = 0.35, LIMIT = HALF - 0.6;
const KIND = {
  spider: { hp: 5, scale: 1, speed: 2.9, reach: 3, alert: 3.7, wind: 0.5, rest: 0.85, lunge: 9 },
  drop: { hp: 3, scale: 0.62, speed: 3.5, reach: 2.3, alert: 1.3, wind: 0.38, rest: 0.7, lunge: 8 },
  ling: { hp: 1, scale: 0.34, speed: 4, reach: 1.9, alert: 5, wind: 0.3, rest: 0.6, lunge: 7 },
  queen: { hp: 26, scale: 1.75, speed: 2.7, reach: 4.4, alert: 7.5, wind: 0.65, rest: 0.95, lunge: 11 }
};
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

function makeEnemy(def) {
  const k = KIND[def.kind];
  return {
    ...def, home: def.x, y: floorY(def.floor) + (def.kind === 'drop' ? 4.9 : 0), vy: 0, vx: 0, dir: 1, hp: k.hp, maxHp: k.hp, scale: k.scale,
    lo: Math.max(def.lo ?? -99, -LIMIT + k.scale * 0.6), hi: Math.min(def.hi ?? 99, LIMIT - k.scale * 0.6),
    state: 'sleep', t: 0, cd: 0, hit: 0, fire: 0, burning: false, moving: 0, dead: 0, struck: false, waves: 0
  };
}

export function createWorld() {
  const items = [], pots = [];
  LEVEL.forEach((f, floor) => {
    const add = (kind, p) => {
      const [x, h] = Array.isArray(p) ? p : [p, 0.7];
      items.push({ kind, floor, x, y: floorY(floor) + h, vx: 0, vy: 0, loose: false, taken: false, age: 1 });
    };
    f.coins.forEach(p => add('coin', p));
    for (const kind of ['crystal', 'heart']) if (f[kind]) add(kind, f[kind]);
    if (f.key !== undefined) add('key', [f.key, 1.1]);
    f.pots.forEach(x => pots.push({ floor, x, alive: true }));
  });
  return {
    player: {
      x: START.x, y: 0, vx: 0, vy: 0, floor: 0, facing: 1, hp: MAX_HP, ground: true, coyote: 0, jumpBuf: 0,
      climb: null, inv: 0, attack: 0, combo: 0, comboT: 0, struck: null, queued: false, roll: 0, rollCd: 0, stun: 0, slow: 0,
      torch: false, trapped: false, run: 0, landed: 0
    },
    webs: WEBS.map((w, i) => ({ ...w, i, alive: true, burn: 0, hurt: false, gone: 0, cut: false })),
    enemies: ENEMIES.map(makeEnemy), items, pots, shots: [],
    chests: LEVEL.flatMap((f, floor) => f.chest === undefined ? [] : [{ floor, x: f.chest, open: false, t: 0 }]),
    key: false, coins: 0, crystals: 0, deaths: 0, kills: 0, time: 0, status: 'playing', portalCd: 0,
    check: { ...START }, visited: 1, prev: {}, events: [], prompt: ''
  };
}

export const spikeState = (x, time) => {      // 0 — спрятаны, 0..1 — предупреждение и подъём, 1 — опасны
  const p = (time + Math.abs(x) * 0.7) % 2.6;
  return p < 1.3 ? 0 : p < 1.75 ? 0.12 : p < 2.45 ? 1 : 0.4;
};
export const bladeAngle = (x, time) => Math.sin(time * 2 + x) * 1.05;
export const BLADE = { y: 6.1, len: 5 };

const emit = (s, type, data = {}) => s.events.push({ type, ...data });
const say = (s, text) => emit(s, 'say', { text });
const inGap = (floor, x) => LEVEL[floor].gaps.some(([a, b]) => x > a && x < b);
export const webAt = (s, x, floor, r = WEB_R) => s.webs.find(w => w.alive && w.floor === floor && Math.abs(w.x - x) < r);
const facingWeb = s => {
  const p = s.player;
  return s.webs.find(w => w.alive && w.floor === p.floor && Math.abs(w.x - p.x) < 2.3 && (w.x - p.x) * p.facing > -0.3);
};

function wake(s, e) {
  if (e.state !== 'sleep' || e.hp <= 0) return;
  e.state = e.kind === 'drop' ? 'fall' : 'alert'; e.t = 0;
  emit(s, 'wake', { x: e.x, y: e.y, kind: e.kind });
}

function hurt(s, from, text, force) {
  const p = s.player;
  if ((!force && (p.inv > 0 || p.roll > 0)) || s.status !== 'playing') return false;
  p.hp--; p.inv = 1.25; p.attack = 0; p.climb = null;
  if (!p.trapped) { p.stun = 0.22; p.vx = (p.x < from ? -1 : 1) * 6.5; if (p.ground) p.vy = 4; p.ground = false; }
  emit(s, 'hurt', { x: p.x, y: p.y + 1 });
  if (text) say(s, text);
  if (p.hp <= 0) { s.status = 'dead'; s.deaths++; emit(s, 'death', { x: p.x, y: p.y }); }
  return true;
}

function damageEnemy(s, e, n, dir) {
  const was = e.state;
  e.hp -= n; e.hit = 0.18;
  emit(s, 'hit', { x: e.x, y: e.y + 0.8 * e.scale, dir, kind: e.kind, heavy: n > 1 });
  if (was === 'sleep') wake(s, e);
  if (e.kind !== 'queen') { e.x = clamp(e.x + dir * 0.35 * n, e.lo, e.hi); if (n > 1 && was === 'wind') { e.state = 'rest'; e.t = 0; } }
  if (e.hp <= 0) {
    e.hp = 0; e.state = 'dead'; e.t = 0; e.burning = false; s.kills++;
    emit(s, 'kill', { x: e.x, y: e.y + 0.6, kind: e.kind, scale: e.scale });
    const n2 = { spider: 5, drop: 3, ling: 1, queen: 16 }[e.kind];
    for (let i = 0; i < n2; i++) spill(s, 'coin', e.x, e.y + 0.8, e.floor);
    if (e.kind === 'spider' && s.player.hp <= 3) spill(s, 'heart', e.x, e.y + 1, e.floor);
    if (e.kind === 'queen') {
      for (const o of s.enemies) if (o.kind === 'ling' && o.floor === e.floor && o.hp > 0) damageEnemy(s, o, 9, 1);
      say(s, s.key ? 'Королева мертва. Портал свободен!' : 'Королева мертва. Но для портала нужен ключ с четвёртого этажа.');
    }
  }
}

function spill(s, kind, x, y, floor) {
  s.items.push({ kind, floor, x, y, vx: (Math.random() - 0.5) * 6, vy: 4 + Math.random() * 4, loose: true, taken: false, age: 0 });
}

export function respawn(s) {
  const p = s.player, c = s.check;
  Object.assign(p, createWorld().player, { x: c.x, y: floorY(c.floor), floor: c.floor, facing: c.x > 0 ? -1 : 1, inv: 1.5 });
  s.enemies = s.enemies.filter(e => !e.summoned).map(e => e.hp > 0 && e.floor >= c.floor - 1 ? makeEnemy(ENEMIES.find(d => d.floor === e.floor && d.x === e.home && d.kind === e.kind)) : e);
  s.shots = []; s.status = 'playing'; s.prev = {};
  emit(s, 'respawn', { x: p.x, y: p.y });
}

function updatePlayer(s, input, dt) {
  const p = s.player, press = k => input[k] && !s.prev[k];
  for (const k of ['inv', 'rollCd', 'comboT', 'stun', 'slow', 'coyote', 'jumpBuf', 'landed']) p[k] = Math.max(0, p[k] - dt);
  p.torch = !!input.fire && p.roll <= 0;
  s.prompt = '';

  if (p.climb) {
    p.trapped = false;
    const c = p.climb, want = input.up ? 1 : input.down ? -1 : 0;
    if (want) c.dir = want;
    p.y += c.dir * 4.2 * dt; p.x += (c.x - p.x) * Math.min(1, dt * 14); p.vx = 0;
    c.step = (c.step || 0) + dt; if (c.step > 0.28) { c.step = 0; emit(s, 'rung', { x: p.x, y: p.y }); }
    const a = floorY(c.from), b = floorY(c.from + 1);
    if (p.y >= b || p.y <= a) {
      const top = p.y >= b; p.y = top ? b : a; p.floor = c.from + (top ? 1 : 0); p.climb = null; p.ground = true; p.vy = 0;
      if (top) reach(s);
    }
    return;
  }

  const web = webAt(s, p.x, p.floor), before = p.trapped;
  p.trapped = !!web && p.y - floorY(p.floor) < 5.4;
  if (p.trapped) {
    p.attack = 0; p.roll = 0; p.slow = 0;
    const owner = s.enemies.find(e => e.web === web.i); if (owner) wake(s, owner);
    if (!before) { emit(s, 'trapped', { x: p.x, y: p.y + 1 }); say(s, 'Вы запутались! Выползайте или жгите паутину — но огонь обожжёт и вас.'); }
  }

  const move = p.stun > 0 ? 0 : (input.right ? 1 : 0) - (input.left ? 1 : 0);
  if (move && p.attack <= 0 && p.roll <= 0) p.facing = move;

  if (press('roll') && p.roll <= 0 && p.rollCd <= 0 && !p.trapped && p.stun <= 0) {
    p.roll = 0.42; p.rollCd = 0.75; p.attack = 0; if (move) p.facing = move; emit(s, 'roll', { x: p.x, y: p.y });
  }
  if (p.roll > 0) { p.roll = Math.max(0, p.roll - dt); p.vx = p.facing * 9.5; }
  else if (p.stun <= 0) {
    let speed = RUN * (p.torch ? 0.8 : 1) * (p.slow > 0 ? 0.4 : 1) * (p.attack > 0 && p.ground ? 0.25 : 1);
    if (p.trapped) speed *= WEB_SLOW;
    p.vx += (move * speed - p.vx) * Math.min(1, dt * (p.ground ? 16 : 8));
  }

  if (press('jump')) p.jumpBuf = 0.13;
  if (p.ground) p.coyote = 0.1;
  if (p.jumpBuf > 0 && p.coyote > 0 && !p.trapped && p.roll <= 0 && p.stun <= 0) {
    p.vy = JUMP; p.ground = false; p.coyote = 0; p.jumpBuf = 0; emit(s, 'jump', { x: p.x, y: p.y });
  }
  if (!input.jump && p.vy > 4) p.vy -= 40 * dt;

  // Серия из трёх ударов; третий вдвое сильнее.
  if (press('sword')) {
    if (p.trapped) emit(s, 'deny');
    else if (p.attack > 0) p.queued = true;
    else if (p.roll <= 0 && !p.torch) startAttack(s);
  }
  if (p.attack > 0) {
    p.attack -= dt;
    const life = p.combo === 3 ? 0.46 : 0.36, done = life - p.attack;
    if (done > 0.1 && done < 0.22) strike(s);
    if (p.attack <= 0) { p.attack = 0; p.comboT = 0.35; if (p.queued) startAttack(s); }
  }

  // Движение и столкновения
  const oldX = p.x, oldY = p.y;
  p.x = clamp(p.x + p.vx * dt, -LIMIT, LIMIT);
  const base = floorY(p.floor);
  for (const [cx, w, h] of LEVEL[p.floor].crates) {
    const r = w / 2 + PR;
    if (Math.abs(p.x - cx) < r && p.y < base + h - 0.12) { p.x = oldX < cx ? Math.min(p.x, cx - r) : Math.max(p.x, cx + r); }
  }
  p.vy -= GRAV * dt; p.y += p.vy * dt;
  const wasGround = p.ground; p.ground = false;
  let support = inGap(p.floor, p.x) ? -Infinity : base;
  for (const [cx, w, h] of LEVEL[p.floor].crates) if (Math.abs(p.x - cx) < w / 2 + PR * 0.8 && oldY >= base + h - 0.15) support = Math.max(support, base + h);
  if (p.y <= support && p.vy <= 0) {
    if (!wasGround && p.vy < -6) { p.landed = 0.2; emit(s, 'land', { x: p.x, y: support, hard: p.vy < -14 }); }
    p.y = support; p.vy = 0; p.ground = true;
  } else if (p.y < base - 0.9 && p.floor > 0) { p.floor--; say(s, 'Пол обвалился — вы этажом ниже.'); }
  if (p.y > base + FH - 2.7 && p.floor < FLOORS - 1) { p.y = base + FH - 2.7; p.vy = Math.min(0, p.vy); }

  p.run += Math.abs(p.x - oldX);
  if (p.ground && Math.abs(p.vx) > 1 && p.roll <= 0) { p.stepD = (p.stepD || 0) + Math.abs(p.x - oldX); if (p.stepD > 1.25) { p.stepD = 0; emit(s, 'step', { x: p.x, y: p.y }); } }

  // Огонь
  const target = p.trapped ? web : facingWeb(s);
  if (p.torch && target) { if (!target.burn) emit(s, 'ignite', { x: target.x, y: base + 1 }); target.lit = 0.1; }
  if (p.trapped && web.burn > 0 && !web.hurt) { web.hurt = true; hurt(s, web.x, 'Огонь обжёг вас. Держите факел, чтобы освободиться.', true); if (s.status !== 'playing') return; }

  // Лестницы, порталы, сундуки
  if (p.trapped || p.stun > 0) return;
  const near = (x, r) => Math.abs(p.x - x) < r, onFloor = p.ground && p.y < base + 0.1;
  if (onFloor && p.roll <= 0) {
    const up = LADDERS[p.floor], down = LADDERS[p.floor - 1];
    if (up !== undefined && near(up, 0.8)) { s.prompt = 'W — вверх'; if (input.up) return startClimb(p, p.floor, up, 1); }
    if (down !== undefined && near(down, 0.8)) { s.prompt = 'S — вниз'; if (input.down) return startClimb(p, p.floor - 1, down, -1); }
  }
  for (const c of s.chests) if (!c.open && c.floor === p.floor && near(c.x, 1.2)) {
    s.prompt = 'E — открыть';
    if (press('use')) { c.open = true; emit(s, 'chest', { x: c.x, y: base + 0.8 }); for (let i = 0; i < 8; i++) spill(s, 'coin', c.x, base + 1, p.floor); spill(s, 'heart', c.x, base + 1, p.floor); spill(s, 'crystal', c.x, base + 1, p.floor); }
  }
  for (const q of PORTALS) if (q.floor === p.floor && near(q.x, 1.2)) {
    if (!q.exit) {
      s.prompt = 'E — войти в портал';
      if (press('use') && s.portalCd <= 0) {
        const t = PORTALS[q.to]; emit(s, 'portal', { x: q.x, y: base + 1.4 });
        p.floor = t.floor; p.x = t.x; p.y = floorY(t.floor); p.vx = p.vy = 0; s.portalCd = 0.8;
        emit(s, 'portal', { x: t.x, y: p.y + 1.4, arrive: true }); reach(s, true);
      }
    } else {
      const queen = s.enemies.some(e => e.kind === 'queen' && e.hp > 0);
      s.prompt = queen ? 'Портал запечатан королевой' : s.key ? 'E — покинуть башню' : 'Нужен ключ с 4-го этажа';
      if (press('use')) {
        if (!queen && s.key) { s.status = 'won'; emit(s, 'win', { x: q.x, y: base + 1.4 }); } else emit(s, 'deny');
      }
    }
  }
}

function startClimb(p, from, x, dir) { p.climb = { from, x, dir }; p.attack = 0; p.vx = p.vy = 0; p.ground = false; }
function startAttack(s) {
  const p = s.player;
  p.combo = p.comboT > 0 || p.queued ? p.combo % 3 + 1 : 1; p.queued = false; p.struck = new Set();
  p.attack = p.combo === 3 ? 0.46 : 0.36; if (p.ground) p.vx = p.facing * 3.4;
  emit(s, 'swing', { x: p.x + p.facing, y: p.y + 1.1, combo: p.combo });
}
function strike(s) {
  const p = s.player;
  const hits = (x, y, r) => Math.abs(x - p.x) < 1.85 + r && (x - p.x) * p.facing > -0.5 - r * 0.4 && Math.abs(y - p.y) < 2;
  for (const e of s.enemies) if (e.hp > 0 && e.floor === p.floor && !p.struck.has(e) && hits(e.x, e.y, e.scale * 0.85)) { p.struck.add(e); damageEnemy(s, e, p.combo === 3 ? 2 : 1, p.facing); }
  for (const q of s.pots) if (q.alive && q.floor === p.floor && hits(q.x, floorY(q.floor), 0.2)) {
    q.alive = false; emit(s, 'pot', { x: q.x, y: floorY(q.floor) + 0.4 });
    for (let i = 0; i < 2; i++) spill(s, 'coin', q.x, floorY(q.floor) + 0.5, q.floor);
  }
  for (const w of s.webs) if (w.alive && w.floor === p.floor && hits(w.x, floorY(w.floor), 0.1)) {
    w.alive = false; w.cut = true; emit(s, 'cut', { x: w.x, y: floorY(w.floor) + 2.5, i: w.i });
    const owner = s.enemies.find(e => e.web === w.i && e.hp > 0);
    if (owner && owner.state === 'sleep') { wake(s, owner); say(s, 'Паутина дрогнула — паук проснулся!'); }
  }
  for (const b of s.shots) if (hits(b.x, b.y - 1, 0.3)) b.dead = true;
}

function reach(s, portal) {
  const p = s.player;
  if (portal || p.floor > s.check.floor) s.check = { floor: p.floor, x: p.x };
  if (!(s.visited >> p.floor & 1)) {
    s.visited |= 1 << p.floor; emit(s, 'floor', { floor: p.floor });
    if (p.floor === DARK_FLOOR) say(s, 'Кромешная тьма. Держите факел: паучата боятся огня.');
  }
}

function updateEnemy(s, e, dt) {
  const p = s.player, k = KIND[e.kind], base = floorY(e.floor);
  e.t += dt; e.hit = Math.max(0, e.hit - dt); e.cd = Math.max(0, e.cd - dt); e.fire = Math.max(0, e.fire - dt);
  if (e.hp <= 0) { e.dead += dt; if (e.y > base) e.y = Math.max(base, e.y - 9 * dt); return; }
  const here = p.floor === e.floor && !p.climb && s.status === 'playing';
  const dx = p.x - e.x, dist = Math.abs(dx), old = e.x;

  // Горящая паутина ранит и самого паука
  const w = webAt(s, e.x, e.floor); e.burning = !!w && w.burn > 0;
  if (e.burning && e.fire <= 0) { e.fire = 0.45; damageEnemy(s, e, 1, 0); if (e.hp <= 0) return; }

  const bite = r => { if (!e.struck && here && Math.abs(p.x - e.x) < r && p.y - e.y < 1.1 * e.scale + 0.35) e.struck = hurt(s, e.x) || e.struck; };
  switch (e.state) {
    case 'sleep': if (here && dist < k.alert && p.roll <= 0) wake(s, e); break;
    case 'fall': e.vy -= 22 * dt; e.y += e.vy * dt; bite(0.8);
      if (e.y <= base) { e.y = base; e.vy = 0; e.state = 'rest'; e.t = 0; emit(s, 'slam', { x: e.x, y: base, scale: 0.4 }); } break;
    case 'alert': e.dir = Math.sign(dx) || 1; if (e.t > (e.kind === 'queen' ? 1.5 : 0.7)) { e.state = 'chase'; e.t = 0; } break;
    case 'chase': {
      if (!here) break;
      e.dir = Math.sign(dx) || 1;
      if (e.kind === 'ling' && p.torch && dist < 4.2) { e.x -= e.dir * k.speed * 1.2 * dt; e.dir *= -1; break; }
      if (e.kind === 'queen') {
        const wave = e.hp < e.maxHp * 0.33 ? 2 : e.hp < e.maxHp * 0.66 ? 1 : 0;
        if (wave > e.waves) { e.waves = wave; e.state = 'roar'; e.t = 0; emit(s, 'roar', { x: e.x, y: e.y + 2 }); break; }
        if (e.cd <= 0 && e.t > 0.4) {
          const r = Math.random(); e.cd = 1.2 - e.waves * 0.25; e.t = 0;
          e.state = dist > 5 ? (r < 0.55 ? 'spitwind' : 'leapwind') : (r < 0.7 ? 'wind' : 'leapwind');
          if (e.state === 'wind' && dist > k.reach) e.state = 'spitwind';
          emit(s, 'hiss', { x: e.x, y: e.y }); break;
        }
      } else if (dist < k.reach && e.cd <= 0) { e.state = 'wind'; e.t = 0; emit(s, 'hiss', { x: e.x, y: e.y, small: e.kind === 'ling' }); break; }
      if (dist > 1.1 + e.scale) e.x += e.dir * k.speed * dt;
      break;
    }
    case 'wind': e.x -= e.dir * 0.8 * dt; if (e.t > k.wind) { e.state = 'lunge'; e.t = 0; e.struck = false; } break;
    case 'lunge': e.x += e.dir * k.lunge * dt; bite(0.65 + e.scale * 0.75); if (e.t > 0.3) { e.state = 'rest'; e.t = 0; e.cd = 0.5; } break;
    case 'rest': if (e.t > k.rest) { e.state = 'chase'; e.t = 0; } break;
    case 'roar': if (e.t > 1.2) {
      e.state = 'chase'; e.t = 0;
      for (let i = 0; i < 2 + e.waves; i++) { const c = makeEnemy({ kind: 'ling', floor: e.floor, x: clamp(e.x + (i - 1.5) * 1.4, -11, 11), summoned: true }); c.state = 'alert'; s.enemies.push(c); }
    } break;
    case 'spitwind': if (e.t > 0.55) {
      e.state = 'rest'; e.t = 0.3;
      for (let i = 0; i <= e.waves; i++) s.shots.push({ x: e.x + e.dir * 1.8, y: e.y + 2, vx: e.dir * (6 + i * 2.4), vy: 2.6 + i * 1.1, floor: e.floor, t: 0 });
      emit(s, 'spit', { x: e.x, y: e.y + 2 });
    } break;
    case 'leapwind': if (e.t > 0.6) { e.state = 'leap'; e.t = 0; e.vy = 13; e.vx = clamp((clamp(p.x, e.lo, e.hi) - e.x) / 1, -11, 11); e.struck = false; } break;
    case 'leap': e.x += e.vx * dt; e.vy -= 26 * dt; e.y += e.vy * dt;
      if (e.y <= base) {
        e.y = base; e.vy = 0; e.state = 'rest'; e.t = -0.35; emit(s, 'slam', { x: e.x, y: base, scale: 1 });
        if (here && Math.abs(p.x - e.x) < 3 && p.y < base + 0.5) hurt(s, e.x);
      } break;
  }
  e.x = clamp(e.x, e.lo, e.hi); e.moving = (e.x - old) / dt;
}

export function update(s, input, dt) {
  s.events.length = 0;
  dt = Math.min(dt, 1 / 30);
  if (s.status !== 'playing') { for (const e of s.enemies) if (e.hp <= 0) e.dead += dt; return; }
  s.time += dt; s.portalCd = Math.max(0, s.portalCd - dt);
  updatePlayer(s, input, dt); s.prev = { ...input };
  const p = s.player;

  for (const w of s.webs) {
    if (!w.alive) { w.gone += dt; continue; }
    if (w.lit > 0) { w.lit -= dt; w.burn += dt; }
    if (w.burn >= BURN_TIME) { w.alive = false; emit(s, 'burnt', { x: w.x, y: floorY(w.floor) + 1.5, i: w.i }); }
  }
  for (const e of [...s.enemies]) updateEnemy(s, e, dt);

  // Ловушки
  const f = LEVEL[p.floor], base = floorY(p.floor);
  if (!p.climb) {
    for (const x of f.spikes) if (spikeState(x, s.time) === 1 && Math.abs(p.x - x) < 0.95 && p.y < base + 0.55) hurt(s, x);
    for (const x of f.blades) {
      const a = bladeAngle(x, s.time), bx = x + Math.sin(a) * BLADE.len, by = base + BLADE.y - Math.cos(a) * BLADE.len;
      if (Math.abs(bx - p.x) < 0.75 && by - p.y < 1.9 + 0.4) hurt(s, bx);
    }
  }
  for (const b of s.shots) {
    b.t += dt; b.vy -= 7 * dt; b.x += b.vx * dt; b.y += b.vy * dt;
    if (b.floor === p.floor && Math.abs(b.x - p.x) < 0.6 && b.y > p.y && b.y < p.y + 2 && p.roll <= 0) { if (hurt(s, b.x)) p.slow = 1.6; b.dead = true; }
    if (b.y < floorY(b.floor) || Math.abs(b.x) > HALF) b.dead = true;
    if (b.dead) emit(s, 'splat', { x: b.x, y: b.y });
  }
  s.shots = s.shots.filter(b => !b.dead);

  for (const i of s.items) if (!i.taken) {
    i.age += dt;
    const ground = floorY(i.floor) + 0.35;
    if (i.loose) {
      i.vy -= 20 * dt; i.x = clamp(i.x + i.vx * dt, -LIMIT, LIMIT); i.y += i.vy * dt;
      if (i.y < ground) { i.y = ground; i.vy *= -0.4; i.vx *= 0.6; if (Math.abs(i.vy) < 1) { i.vy = 0; i.vx = 0; } }
    }
    const dx = p.x - i.x, dy = p.y + 0.9 - i.y;
    if (i.floor === p.floor && i.age > 0.4 && Math.abs(dx) < 0.75 && Math.abs(dy) < 1.35) {
      if (i.kind === 'heart' && p.hp >= MAX_HP) continue;
      i.taken = true;
      if (i.kind === 'coin') s.coins++;
      if (i.kind === 'crystal') s.crystals++;
      if (i.kind === 'heart') p.hp++;
      if (i.kind === 'key') { s.key = true; say(s, 'Ключ найден! Теперь — на крышу.'); }
      emit(s, 'pickup', { kind: i.kind, x: i.x, y: i.y });
    }
  }
}
