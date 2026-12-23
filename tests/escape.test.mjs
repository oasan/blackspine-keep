// «Побег»: бот играет теми же двумя кнопками, плюс проверки основных правил.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, update, LAYOUTS, dirOf, floorY, END, MAX_HP } from '../src/escape/sim.mjs';

const DT = 1 / 60, noQueen = s => { s.queen.y = -1e6; s.time = 0; };
// burn: жечь паутину или рубить; skill — доля замеченных вовремя угроз
function bot(s, m, burn = true) {
  const p = s.player, dir = dirOf(p.floor), f = s.floors[p.floor], i = {}, ahead = x => (x - p.x) * dir; m.n = (m.n || 0) + 1;
  if (p.climb) return i;
  if (p.trapped) return { jump: m.n % 8 < 4 };
  const web = s.webs.find(w => w.alive && w.floor === p.floor && ahead(w.x) > 0 && ahead(w.x) < (burn ? 2.9 : 1.9));
  const foe = s.enemies.find(e => e.hp > 0 && e.floor === p.floor && !['sleep', 'fall'].includes(e.state) && Math.abs(e.x - p.x) < 1.7 + e.scale * 0.8);
  if (foe) i.act = m.n % 8 < 4; else if (web) i.act = burn || m.n % 8 < 4;
  const danger = f.spikes.some(x => ahead(x) > 0 && ahead(x) < 1.5) || f.crates.some(x => ahead(x) > 0 && ahead(x) < 1.6) || f.gaps.some(([a, b]) => { const e = ahead(dir > 0 ? a : b); return e > 0 && e < 0.5; });
  if (danger && p.ground) m.jump = 20; if (m.jump-- > 0) i.jump = true; return i;
}
function floorWorld(name) {                             // нужный этаж ставим третьим, чтобы не зависеть от случая
  for (let seed = 0; seed < 4000; seed++) { const s = createWorld(seed); for (const k of [4, 5]) if (s.floors[k].name === name) return [s, k]; } return null;
}

test('бот уверенно поднимается, и сжигая, и разрубая паутину', () => {
  for (const burn of [true, false]) {
    const tops = []; for (let seed = 1; seed <= 20; seed++) { const s = createWorld(seed), m = {}; for (let n = 0; n < 60 * 180 && s.status === 'playing'; n++) update(s, bot(s, m, burn), DT); tops.push(s.top); }
    tops.sort((a, b) => a - b); console.log(burn ? 'жжёт' : 'рубит', tops.join(' ')); assert.ok(tops[10] >= 20, 'медиана ' + tops[10]);
  }
});
test('каждый вид этажа проходим', () => {
  const seen = new Map();
  for (let seed = 1; seed <= 60; seed++) { const s = createWorld(seed), m = {}; let k = 0, hp = MAX_HP;
    for (let n = 0; n < 60 * 150 && s.floors.length < 60; n++) { noQueen(s); s.player.hp = MAX_HP; update(s, bot(s, m), DT); if (s.top > k) { const f = s.floors[k].name; seen.set(f, (seen.get(f) || 0) + 1); k = s.top; } } assert.ok(s.top >= 40, `застрял: сид ${seed}, ${s.floors[s.player.floor].name}`); }
  assert.deepEqual(Object.keys(LAYOUTS).filter(n => !seen.has(n)), []);
});
test('кто ничего не нажимает, застревает и достаётся Королеве', () => {
  const s = createWorld(3); for (let n = 0; n < 60 * 90 && s.status === 'playing'; n++) update(s, {}, DT); assert.equal(s.status, 'dead'); assert.ok(s.top <= 4);
});
const toWeb = () => { const s = createWorld(5); noQueen(s); const w = s.webs[0], p = s.player, dir = dirOf(w.floor); Object.assign(p, { floor: w.floor, y: floorY(w.floor), x: w.x - dir * 2.6, facing: dir }); return [s, w]; };
test('удержание сжигает паутину, паук спит', () => {
  const [s, w] = toWeb(); for (let n = 0; n < 90 && w.alive; n++) update(s, { act: true }, DT); assert.ok(!w.alive && !w.cut); assert.equal(w.owner.state, 'sleep'); assert.equal(s.player.trapped, null);
});
test('тап разрубает паутину и будит паука', () => {
  const [s, w] = toWeb(); for (let n = 0; n < 60 && w.alive; n++) update(s, { act: n >= 14 && n < 18 }, DT); assert.ok(w.cut); assert.notEqual(w.owner.state, 'sleep');
});
test('из паутины выбираются пятью тапами', () => {
  const [s, w] = toWeb(); for (let n = 0; n < 60 && !s.player.trapped; n++) update(s, {}, DT); assert.ok(s.player.trapped);
  for (let n = 0; n < 5; n++) { assert.ok(w.alive); update(s, { jump: true }, DT); update(s, {}, DT); } assert.ok(!w.alive); assert.equal(s.player.trapped, null);
});
test('провал роняет этажом ниже, и подъём продолжается', () => {
  const [s, k] = floorWorld('gap'), p = s.player; noQueen(s); s.enemies = []; s.webs = []; Object.assign(p, { floor: k, y: floorY(k), x: -END * dirOf(k), facing: dirOf(k) });
  let fell = false; for (let n = 0; n < 200 && !fell; n++) { update(s, {}, DT); fell = s.events.some(e => e.type === 'fell'); } assert.ok(fell); assert.equal(p.floor, k - 1);
});
