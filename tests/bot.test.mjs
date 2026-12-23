// Бот проходит башню целиком теми же кнопками, что и человек.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, update, respawn, spikeState, bladeAngle, BLADE } from '../src/sim.mjs';
import { LADDERS, LEVEL, PORTALS, floorY } from '../src/level.mjs';

function brain(s, m) {
  const p = s.player, f = LEVEL[p.floor], i = {}; if (p.climb) return { up: true };
  const foes = s.enemies.filter(e => e.hp > 0 && e.floor === p.floor), queen = foes.find(e => e.kind === 'queen');
  let goal = p.floor === 3 && !s.key ? f.key : p.floor === 7 ? (queen ? queen.x : PORTALS[2].x) : LADDERS[p.floor];
  const dir = Math.sign(goal - p.x) || 1, go = d => { i[d > 0 ? 'right' : 'left'] = true; };
  const web = s.webs.find(w => w.alive && w.floor === p.floor && Math.abs(w.x - p.x) < 2.2 && (w.x - p.x) * dir > 0), foe = foes.filter(e => e.y - p.y < 2).sort((a, b) => Math.abs(a.x - p.x) - Math.abs(b.x - p.x))[0];
  if (p.trapped) { go(-dir); return i; }
  const danger = foe && ['wind', 'lunge', 'leap'].includes(foe.state) && Math.abs(foe.x - p.x) < 5;
  if (danger && (foe.state !== 'wind' || foe.t > 0.35) && p.rollCd <= 0) { go(foe.x - p.x); i.roll = true; return i; }
  if (foe && Math.abs(foe.x - p.x) < 2 + foe.scale * 0.6) { const d = Math.sign(foe.x - p.x) || 1; if (p.facing !== d) go(d); else i.sword = m.n % 8 < 3; return i; }
  if (web && Math.abs(web.x - p.x) < 1.8) { if (p.facing !== dir) go(dir); i.fire = true; return i; }
  if (p.floor < 7 && goal === LADDERS[p.floor] && Math.abs(goal - p.x) < 0.5) return { up: true };
  if (p.floor === 7 && !queen && Math.abs(goal - p.x) < 0.9) return { use: m.n % 6 === 0 };
  const ahead = (x, r) => (x - p.x) * dir > 0 && (x - p.x) * dir < r;
  for (const x of f.spikes) if (ahead(x, 1.9) && !ahead(x, 1.1) && ((s.time + Math.abs(x) * 0.7) % 2.6) > 0.55) return i;
  for (const x of f.blades) if (ahead(x, 1.9) && !ahead(x, 0.6)) { const a = bladeAngle(x, s.time) * dir; if (!(a > 0.55 && bladeAngle(x, s.time + 0.05) * dir > a)) return i; }
  go(dir); const edge = f.gaps.some(([a, b]) => ahead(dir > 0 ? a : b, 0.5)), crate = f.crates.some(([x, w]) => ahead(x - dir * w / 2, 1.1));
  if (p.ground && (edge || crate)) m.jump = 22; if (m.jump-- > 0) i.jump = true;
  return i;
}

test('игра проходима от входа до портала', () => {
  let wins = 0; const log = [];
  for (let run = 0; run < 6; run++) {
    const s = createWorld(), m = { n: 0, jump: 0 }; let far = 0;
    for (; m.n < 60 * 900 && s.status !== 'won'; m.n++) { update(s, brain(s, m), 1 / 60); far = Math.max(far, s.player.floor); if (s.status === 'dead') respawn(s); }
    if (s.status === 'won') wins++; log.push(`${s.status} ${Math.round(s.time)}с этаж ${s.player.floor + 1} x=${s.player.x.toFixed(1)} гибелей ${s.deaths} монет ${s.coins}`);
  }
  console.log(log.join('\n')); assert.equal(wins, 6, log.join('\n'));
});
