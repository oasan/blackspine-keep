import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, update, respawn, MAX_HP } from '../src/sim.mjs';
import { floorY, LADDERS, LEVEL, ENEMIES, DARK_FLOOR } from '../src/level.mjs';

const at = (floor, x, facing = 1) => { const s = createWorld(); Object.assign(s.player, { floor, x, y: floorY(floor), facing }); return s; };
const run = (s, input, seconds) => { const log = []; for (let t = 0; t < seconds; t += 1 / 60) { update(s, input, 1 / 60); log.push(...s.events.map(e => e.type)); } return log; };
const calm = s => { s.enemies = []; return s; };

test('каждая лестница поднимает на следующий этаж', () => {
  LADDERS.forEach((x, k) => { const s = calm(at(k, x)); run(s, { up: true }, 2); assert.equal(s.player.floor, k + 1); });
});
test('лестница работает и вниз', () => { const s = calm(at(1, LADDERS[0])); run(s, { down: true }, 2); assert.equal(s.player.floor, 0); });
test('прыжка хватает, чтобы залезть на ящик', () => {
  const s = calm(at(0, -5.5)); run(s, { right: true, jump: true }, 0.4); run(s, { right: true }, 0.12); run(s, {}, 0.5);
  assert.ok(s.player.y > 1, `y=${s.player.y}`);
});
test('без прыжка ящик не пройти', () => { const s = calm(at(0, -6)); run(s, { right: true }, 2); assert.ok(s.player.x < -3.4); });
test('в пролом можно упасть, а с разбега — перепрыгнуть', () => {
  const s = calm(at(2, -3.4)); run(s, { right: true }, 1.4); assert.equal(s.player.floor, 1);
  const j = calm(at(2, -4.2)); run(j, { right: true }, 0.18); run(j, { right: true, jump: true }, 0.8); assert.equal(j.player.floor, 2); assert.ok(j.player.x > -0.6);
});
test('меч рубит паутину и будит паука', () => { const s = at(1, 2.2, -1); run(s, { sword: true }, 0.3); assert.equal(s.webs[0].alive, false); assert.notEqual(s.enemies[0].state, 'sleep'); });
test('факел сжигает паутину тихо и без ожога', () => { const s = at(1, 2.2, -1); run(s, { fire: true }, 1.6); assert.equal(s.webs[0].alive, false); assert.equal(s.enemies[0].state, 'sleep'); assert.equal(s.player.hp, MAX_HP); });
test('поджог изнутри отнимает ровно одно сердце', () => { const s = calm(at(1, 0.4)); run(s, { fire: true }, 1.7); assert.equal(s.webs[0].alive, false); assert.equal(s.player.hp, MAX_HP - 1); });
test('в паутине меч не работает, движение почти стоит', () => { const s = calm(at(1, 0.4)); run(s, { right: true, sword: true }, 0.5); assert.ok(s.webs[0].alive); assert.ok(s.player.x < 1); });
test('паук гибнет в горящей паутине', () => { const s = at(1, 2.4, -1); const e = s.enemies[0]; e.x = 0.4; e.hp = 2; e.lo = 0.3; e.hi = 0.5; run(s, { fire: true }, 1.3); assert.equal(e.hp, 0); });
test('паук атакует, перекат спасает', () => {
  const s = at(1, -3); run(s, {}, 4); assert.ok(s.player.hp < MAX_HP);
  const r = at(1, -3); r.enemies[0].state = 'lunge'; r.player.roll = 0.42; run(r, {}, 0.3); assert.equal(r.player.hp, MAX_HP);
});
test('паучата отступают от факела', () => { const s = at(DARK_FLOOR, 8, -1); s.enemies = s.enemies.filter(e => e.kind === 'ling').slice(0, 1); s.enemies[0].state = 'chase'; run(s, { fire: true }, 1.5); assert.ok(s.enemies[0].x < 5.5); assert.equal(s.player.hp, MAX_HP); });
test('портал ведёт в ритуальный зал', () => { const s = at(0, 10.4); update(s, { use: true }, 1 / 60); assert.equal(s.player.floor, 4); });
test('финал требует ключ и смерть королевы', () => {
  const s = at(7, -10.8); s.enemies = s.enemies.filter(e => e.kind === 'queen'); s.enemies[0].state = 'x';
  const use = () => { update(s, {}, 1 / 60); update(s, { use: true }, 1 / 60); };
  use(); assert.equal(s.status, 'playing'); s.enemies[0].hp = 0; use(); assert.equal(s.status, 'playing'); s.key = true; use(); assert.equal(s.status, 'won');
});
test('после гибели герой возвращается на входе этажа, ключ сохраняется', () => {
  const s = calm(at(2, LADDERS[2])); run(s, { up: true }, 2); s.key = true; s.player.hp = 1; s.enemies = [];
  s.player.x = 5.6; run(s, {}, 3); assert.equal(s.status, 'dead'); respawn(s);
  assert.equal(s.player.floor, 3); assert.equal(s.player.hp, MAX_HP); assert.ok(s.key); assert.equal(s.player.x, LADDERS[2]);
});
test('предметы не стоят над проломами вне прыжка, враги — в своих границах', () => {
  for (const e of ENEMIES) assert.ok(e.x >= (e.lo ?? -99) && e.x <= (e.hi ?? 99));
  LEVEL.forEach(f => f.pots.forEach(x => assert.ok(!f.gaps.some(([a, b]) => x > a && x < b))));
});
