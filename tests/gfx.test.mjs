import test from 'node:test';
import assert from 'node:assert/strict';
import { TIERS, pickTier, Watch, easier } from '../src/gfx.mjs';

const pick = ms => { const seen = []; const r = pickTier(t => (seen.push(t), ms[t])); return { ...r, seen }; };
test('быстрое устройство получает высокую графику', () => assert.equal(pick({ low: 1, mid: 3, high: 6 }).tier, 'high'));
test('среднее — среднюю', () => { assert.equal(pick({ low: 3, mid: 9, high: 30 }).tier, 'mid'); assert.equal(pick({ low: 2, mid: 6, high: 20 }).tier, 'mid'); });
test('слабое сразу остаётся на низкой, тяжёлые уровни даже не пробует', () => { const r = pick({ low: 8 }); assert.equal(r.tier, 'low'); assert.deepEqual(r.seen, ['low']); assert.equal(r.scale, 1); });
test('очень слабому заодно снижается разрешение, но не ниже границы', () => {
  const a = pick({ low: 16 }).scale; assert.ok(a < 1 && a > 0.6); assert.equal(pick({ low: 500 }).scale, TIERS.low.min);
});
const play = (w, fps, sec) => { for (let t = 0; t < sec; t += 1 / fps) if (w.frame(1 / fps)) return t; return null; };
test('ровные 60 кадров ничего не меняют', () => assert.equal(play(new Watch(), 60, 60), null));
test('медленная игра замечается за несколько секунд, даже при 3 кадрах в секунду', () => { for (const fps of [3, 10, 20, 30]) { const t = play(new Watch(), fps, 20); assert.ok(t !== null && t < 5, `${fps}: ${t}`); } });
test('экран, который сам выдаёт 30 кадров, не считается медленным', () => { const w = new Watch(); for (let i = 0; i < 40; i++) w.idle(1 / 30); assert.equal(play(w, 30, 60), null); assert.notEqual(play(w, 18, 20), null); });
test('разовая заминка и свёрнутая вкладка не снижают графику', () => { const w = new Watch(); play(w, 60, 3); assert.equal(w.frame(0.4), false); assert.equal(w.frame(30), false); assert.equal(play(w, 60, 10), null); });
test('упрощение: в «авто» по уровням, вручную только разрешение, и когда-нибудь заканчивается', () => {
  assert.equal(easier('high', 1.75, true).tier, 'mid'); assert.equal(easier('high', 1.75, false).tier, 'high');
  let q = 1, n = 0, r; while ((r = easier('low', q, true))) { assert.equal(r.tier, 'low'); q = r.quality; assert.ok(++n < 10); } assert.equal(q, TIERS.low.min);
});
