const test = require('node:test');
const assert = require('node:assert/strict');
const { createWorld, update, floorY, ladderX, caughtWeb, nearbyWeb } = require('../js/world.js');
function tick(s, input, count = 1) {
  for (let i = 0; i < count; i++) update(s, input, 1 / 60);
}
function atWeb() {
  const s = createWorld();
  Object.assign(s.player, { floor: 1, y: floorY(1), x: 410 });
  return s;
}
test('fire from outside removes web quietly without hurting the hero', () => {
  const s = atWeb();
  tick(s, { fire: true }, 90);
  assert.equal(s.webs[0].alive, false);
  assert.equal(s.spiders[0].awake, false);
  assert.equal(s.player.hp, 5);
});
test('sword wakes only the owner of the destroyed web', () => {
  const s = atWeb();
  tick(s, { sword: true });
  assert.equal(s.webs[0].alive, false);
  assert.equal(s.spiders[0].awake, true);
  assert.equal(s.spiders[1].awake, false);
});
test('walking into a web wakes its owner and strongly slows movement', () => {
  const s = atWeb();
  tick(s, { right: true }, 8);
  assert.ok(caughtWeb(s));
  assert.equal(s.spiders[0].awake, true);
  assert.equal(s.spiders[1].awake, false);
  const start = s.player.x;
  tick(s, { right: true }, 30);
  assert.ok(s.player.x - start > 12 && s.player.x - start < 14);
  assert.equal(s.webs[0].alive, true);
});
test('hero can crawl out on either side, then regains normal speed', () => {
  for (const direction of ['left', 'right']) {
    const s = atWeb();
    s.player.x = 480; s.spiders[0].hp = 0;
    tick(s, { [direction]: true }, 130);
    assert.ok(!caughtWeb(s));
    const start = s.player.x;
    tick(s, { [direction]: true }, 10);
    assert.ok(Math.abs(s.player.x - start) > 30);
    assert.equal(s.webs[0].alive, true);
  }
});
test('sword cannot damage web or enemy while trapped', () => {
  const s = atWeb();
  s.player.x = 480; s.spiders[0].x = 540;
  tick(s, { sword: true }, 30);
  assert.equal(s.webs[0].alive, true);
  assert.equal(s.spiders[0].hp, 3);
  assert.equal(s.player.swing, 0);
});
test('burning while trapped costs one heart, bypasses invulnerability, and frees hero', () => {
  const s = atWeb();
  s.player.x = 480; s.player.facing = -1; s.player.invulnerable = 1;
  s.spiders[0].hp = 0;
  tick(s, { fire: true });
  assert.equal(s.player.hp, 4);
  tick(s, {}, 5);
  tick(s, { fire: true }, 90);
  assert.equal(s.player.hp, 4, 'damage occurs once per web');
  assert.equal(s.webs[0].alive, false);
  assert.ok(!caughtWeb(s));
});
test('entering burning web hurts; ignition at one heart is lethal', () => {
  const s = atWeb();
  tick(s, { fire: true }, 10);
  s.player.x = 480;
  tick(s, {});
  assert.equal(s.player.hp, 4);
  const fatal = atWeb();
  fatal.player.x = 480; fatal.player.hp = 1;
  tick(fatal, { fire: true });
  assert.equal(fatal.player.hp, 0);
  assert.equal(fatal.status, 'lost');
});
test('trap cannot be escaped with a ladder or portal', () => {
  const s = atWeb();
  s.player.x = 710; s.webs[0].x = 710;
  tick(s, { up: true });
  assert.equal(s.player.climb, null);
  const portal = createWorld();
  Object.assign(portal.player, { floor: 4, y: floorY(4), x: 140 });
  portal.webs.find(w => w.floor === 4).x = 140;
  tick(portal, { interact: true });
  assert.equal(portal.player.floor, 4);
});
test('spiders cross their webs freely while pursuing', () => {
  const s = atWeb();
  s.player.x = 400;
  s.spiders[0].x = 510; s.spiders[0].awake = true;
  tick(s, {}, 30);
  assert.ok(s.spiders[0].x < 480);
});
test('burning web damages and wakes a spider, then can burn it to death', () => {
  const s = createWorld();
  s.spiders[0].x = s.webs[0].x;
  s.webs[0].burn = 0.2;
  tick(s, {});
  assert.equal(s.spiders[0].hp, 2);
  assert.equal(s.spiders[0].awake, true);
  assert.equal(s.spiders[0].burning, true);
  tick(s, {}, 10);
  assert.equal(s.spiders[0].hp, 2, 'fire damage has a cooldown');
  tick(s, {}, 50);
  assert.equal(s.spiders[0].hp, 0);
  assert.equal(s.spiders[0].burning, false);
  assert.equal(s.player.hp, 5);
});
test('fire stops damaging a spider once it leaves the web', () => {
  const s = createWorld();
  s.spiders[0].x = s.webs[0].x;
  s.webs[0].burn = 0.2;
  tick(s, {});
  s.spiders[0].x = 600;
  tick(s, {}, 120);
  assert.equal(s.spiders[0].hp, 2);
  assert.equal(s.spiders[0].burning, false);
});
test('unlit, destroyed and other-floor webs cannot burn a spider', () => {
  for (const mode of ['unlit', 'destroyed', 'other-floor']) {
    const s = createWorld();
    s.spiders[0].x = s.webs[0].x;
    if (mode !== 'unlit') s.webs[0].burn = 0.2;
    if (mode === 'destroyed') s.webs[0].alive = false;
    if (mode === 'other-floor') s.spiders[0].floor = 2;
    tick(s, {}, 120);
    assert.equal(s.spiders[0].hp, 3, mode);
    assert.equal(s.spiders[0].burning, false, mode);
  }
});
test('a moving spider entering fire takes damage even when it is not the web owner', () => {
  const s = atWeb();
  s.player.x = 350;
  s.webs[0].burn = 0.2;
  Object.assign(s.spiders[1], { floor: 1, x: 540, awake: true });
  tick(s, {}, 10);
  assert.equal(s.spiders[1].hp, 2);
  assert.equal(s.spiders[1].burning, true);
});
test('a spider killed by fire cannot attack the hero in that frame', () => {
  const s = atWeb();
  s.player.x = 480;
  Object.assign(s.webs[0], { burn: 0.2, burnHurt: true });
  Object.assign(s.spiders[0], { x: 480, hp: 1, awake: true });
  tick(s, {});
  assert.equal(s.spiders[0].hp, 0);
  assert.equal(s.player.hp, 5);
});
test('stairs work both ways, portals work both ways with a cooldown', () => {
  const s = createWorld();
  s.player.x = ladderX[0];
  tick(s, { up: true }, 90);
  assert.equal(s.player.floor, 1);
  tick(s, { down: true }, 90);
  assert.equal(s.player.floor, 0);
  s.player.x = 845;
  tick(s, { interact: true });
  assert.equal(s.player.floor, 4);
  tick(s, { interact: true });
  assert.equal(s.player.floor, 4);
  tick(s, {}, 80);
  tick(s, { interact: true });
  assert.equal(s.player.floor, 0);
});
test('exit requires a key', () => {
  const s = createWorld();
  Object.assign(s.player, { floor: 7, y: floorY(7), x: 850 });
  tick(s, { interact: true });
  assert.equal(s.status, 'playing');
  s.player.key = true;
  tick(s, { interact: true });
  assert.equal(s.status, 'won');
});
test('a complete route with fire and combat reaches the key and exit through player controls', () => {
  const s = createWorld();
  function walkTo(x) {
    for (let i = 0; i < 1500 && Math.abs(s.player.x - x) > 3; i++) {
      const enemy = s.spiders.find(e => e.hp > 0 && e.floor === s.player.floor && Math.abs(e.x - s.player.x) <= 145);
      if (enemy) s.player.facing = Math.sign(enemy.x - s.player.x) || 1;
      const retreat = enemy && s.player.cooldown > 0 && Math.abs(enemy.x - s.player.x) < 90;
      const burnSafely = !enemy && !!nearbyWeb(s) && !caughtWeb(s);
      tick(s, {
        left: enemy ? retreat && enemy.x > s.player.x : !burnSafely && s.player.x > x,
        right: enemy ? retreat && enemy.x < s.player.x : !burnSafely && s.player.x < x,
        fire: true, sword: !!enemy && s.player.cooldown <= 0 && Math.abs(enemy.x - s.player.x) < 100
      });
    }
    assert.ok(Math.abs(s.player.x - x) <= 3, `target ${x} is reachable`);
  }
  for (let floor = 0; floor < 7; floor++) {
    if (floor === 3) walkTo(820);
    walkTo(ladderX[floor]);
    tick(s, { up: true }, 90);
    assert.equal(s.player.floor, floor + 1);
  }
  walkTo(850);
  tick(s, { interact: true });
  assert.equal(s.status, 'won');
  assert.ok(s.player.hp > 0);
  assert.ok(s.spiders.some(e => e.awake));
  assert.ok(s.camera < 10);
});
test('proximity wakes a spider on the same floor, even with a torch', () => {
  const s = atWeb();
  s.player.x = 640;
  tick(s, {});
  assert.equal(s.spiders[0].awake, false);
  s.player.x = 650;
  tick(s, { fire: true });
  assert.equal(s.spiders[0].awake, true);
  assert.ok(s.spiders[0].x < 790, 'awakened spider starts approaching');
  const otherFloor = createWorld();
  otherFloor.player.x = 790;
  tick(otherFloor, {});
  assert.equal(otherFloor.spiders[0].awake, false);
});
test('awake spider can kill; sword can defeat an awake spider', () => {
  const s = atWeb();
  s.player.x = 790; s.spiders[0].awake = true;
  tick(s, {}, 500);
  assert.equal(s.status, 'lost');
  const fight = atWeb();
  fight.player.x = 720; fight.spiders[0].awake = true;
  tick(fight, { sword: true }, 60);
  assert.equal(fight.spiders[0].hp, 0);
  assert.equal(fight.status, 'playing');
});
