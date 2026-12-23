/* Game rules are independent of rendering and browser input. */
(function (root) {
  const W = 960, H = 1200, STEP = 150;
  const floorY = floor => H - 30 - floor * STEP;
  const ladderX = [260, 710, 250, 700, 270, 710, 270];
  const DARK_FLOOR = 5, SPIDER_ALERT_DISTANCE = 145;
  const WEB_TRAP_RADIUS = 53, WEB_SPEED_FACTOR = 0.14;
  function createWorld() {
    return {
      player: { x: 115, y: floorY(0), floor: 0, facing: 1, hp: 5, climb: null, invulnerable: 0, cooldown: 0, swing: 0, key: false },
      webs: [1, 2, 3, 4, 5, 6, 7].map((floor, i) => ({ floor, x: i % 2 ? 450 : 480, alive: true, burn: 0, burnHurt: false, owner: i })),
      spiders: [1, 2, 3, 4, 5, 6, 7].map((floor, i) => ({ floor, x: i % 2 ? 180 : 790, home: i % 2 ? 180 : 790, hp: 3, awake: false, hit: 0, burning: false, fireCooldown: 0 })),
      camera: 600, time: 0, status: 'playing', portalCooldown: 0,
      message: 'Найдите ключ на 4-м этаже, затем выход на 8-м.', messageTime: 6,
      particles: [], keyX: 820, keyFloor: 3
    };
  }
  function say(s, text) { s.message = text; s.messageTime = 4; }
  function nearbyWeb(s) {
    const p = s.player;
    return s.webs.find(w => w.alive && w.floor === p.floor && Math.abs(w.x - p.x) < 85 && (w.x - p.x) * p.facing >= -15);
  }
  function caughtWeb(s) {
    const p = s.player;
    return !p.climb && s.webs.find(w => w.alive && w.floor === p.floor && Math.abs(w.x - p.x) <= WEB_TRAP_RADIUS);
  }
  function hurt(s, message) {
    s.player.hp = Math.max(0, s.player.hp - 1);
    s.player.invulnerable = 1.3;
    say(s, message);
    if (s.player.hp === 0) { s.status = 'lost'; say(s, 'Башня забрала ещё одного путника. Нажмите R.'); }
  }
  function update(s, input, dt) {
    dt = Math.min(dt, 0.04);
    if (s.status !== 'playing') return;
    s.time += dt; s.messageTime -= dt; s.portalCooldown = Math.max(0, s.portalCooldown - dt);
    const p = s.player;
    const previousFloor = p.floor;
    p.cooldown = Math.max(0, p.cooldown - dt); p.swing = Math.max(0, p.swing - dt); p.invulnerable = Math.max(0, p.invulnerable - dt);
    if (p.climb) {
      const target = floorY(p.climb.target);
      p.y += Math.sign(target - p.y) * Math.min(Math.abs(target - p.y), 125 * dt);
      if (Math.abs(target - p.y) < 1) { p.floor = p.climb.target; p.climb = null; }
    } else {
      const previousTrap = caughtWeb(s);
      const move = (input.right ? 1 : 0) - (input.left ? 1 : 0);
      if (move) {
        p.facing = move;
        p.x = Math.max(65, Math.min(895, p.x + move * 190 * (previousTrap ? WEB_SPEED_FACTOR : 1) * dt));
      }
      const trap = caughtWeb(s);
      if (trap) {
        p.swing = 0;
        s.spiders[trap.owner].awake = true;
        if (trap !== previousTrap) say(s, 'Вы запутались! Меч бесполезен. Выползайте или жгите паутину: огонь отнимет сердце.');
      }
      const direction = input.up ? 1 : input.down ? -1 : 0;
      const index = direction > 0 ? p.floor : p.floor - 1;
      if (!trap && direction && index >= 0 && index < ladderX.length && Math.abs(p.x - ladderX[index]) < 32) {
        p.x = ladderX[index]; p.climb = { target: p.floor + direction };
      }
      if (!trap && !p.climb && input.sword && p.cooldown <= 0) {
        p.cooldown = 0.42; p.swing = 0.2;
        const web = nearbyWeb(s);
        if (web) { web.alive = false; s.spiders[web.owner].awake = true; say(s, 'Вибрация паутины разбудила паука!'); }
        for (const enemy of s.spiders) if (enemy.hp > 0 && enemy.floor === p.floor && Math.abs(enemy.x - p.x) < 100 && (enemy.x - p.x) * p.facing > -12) {
          enemy.hp--; enemy.awake = true; enemy.hit = 0.2; enemy.x = Math.max(65, Math.min(895, enemy.x + p.facing * 25));
          if (enemy.hp === 0) say(s, 'Паук побеждён. Путь свободен.');
        }
      }
      const web = trap || nearbyWeb(s);
      if (input.fire && web) {
        web.burn += dt;
      }
      if (trap && trap.burn > 0 && !trap.burnHurt) {
        trap.burnHurt = true;
        hurt(s, 'Огонь обжёг вас: −1 сердце. Продолжайте жечь, чтобы освободиться.');
        if (s.status === 'lost') return;
      }
      if (web && web.burn >= 1.4) { web.alive = false; say(s, trap ? 'Паутина сгорела. Вы свободны!' : 'Паутина сгорела без шума.'); }
      if (!trap && input.interact && s.portalCooldown <= 0) {
        if (p.floor === 0 && Math.abs(p.x - 845) < 55) { p.floor = 4; p.x = 140; p.y = floorY(4); s.portalCooldown = 1.2; say(s, 'Портал перенёс вас на 5-й этаж.'); }
        else if (p.floor === 4 && Math.abs(p.x - 140) < 55) { p.floor = 0; p.x = 845; p.y = floorY(0); s.portalCooldown = 1.2; say(s, 'Портал перенёс вас на 1-й этаж.'); }
        else if (p.floor === 7 && Math.abs(p.x - 850) < 65) {
          if (p.key) { s.status = 'won'; say(s, 'Вы выбрались из Blackspine Keep!'); }
          else say(s, 'Выход заперт. Ключ лежит на 4-м этаже.');
        }
      }
      if (p.floor === s.keyFloor && Math.abs(p.x - s.keyX) < 32 && !p.key) { p.key = true; say(s, 'Ключ найден! Доберитесь до выхода на 8-м этаже.'); }
    }
    if (p.floor === DARK_FLOOR && previousFloor !== p.floor) say(s, 'Здесь кромешная тьма. Удерживайте F: факел освещает лишь пару шагов.');
    for (const enemy of s.spiders) {
      enemy.hit = Math.max(0, enemy.hit - dt);
      enemy.fireCooldown = Math.max(0, enemy.fireCooldown - dt);
      if (enemy.hp <= 0) { enemy.burning = false; continue; }
      if (enemy.hp > 0 && !enemy.awake && enemy.floor === p.floor && !p.climb && Math.abs(enemy.x - p.x) <= SPIDER_ALERT_DISTANCE) {
        enemy.awake = true;
        say(s, 'Паук почувствовал ваше приближение!');
      }
      if (enemy.awake && enemy.floor === p.floor && !p.climb) {
        const diff = p.x - enemy.x;
        if (Math.abs(diff) > 32) {
          enemy.x += Math.sign(diff) * 100 * dt;
        }
      }
      enemy.burning = s.webs.some(w => w.alive && w.burn > 0 && w.floor === enemy.floor && Math.abs(enemy.x - w.x) <= WEB_TRAP_RADIUS);
      if (enemy.burning && enemy.fireCooldown <= 0) {
        enemy.hp--; enemy.awake = true; enemy.hit = 0.2; enemy.fireCooldown = 0.45;
        say(s, enemy.hp === 0 ? 'Паук сгорел в паутине!' : 'Горящая паутина обжигает паука!');
        if (enemy.hp === 0) { enemy.burning = false; continue; }
      }
      if (enemy.awake && enemy.floor === p.floor && !p.climb) {
        if (Math.abs(p.x - enemy.x) < 46 && p.invulnerable <= 0) {
          hurt(s, caughtWeb(s) ? 'Паук атакует! Выползайте или сжигайте паутину.' : 'Паук атакует! Отступите или ударьте мечом.');
        }
      }
    }
    const cameraTarget = Math.max(0, Math.min(H - 600, p.y - 380));
    s.camera += (cameraTarget - s.camera) * (1 - Math.exp(-7 * dt));
  }
  root.KeepWorld = { W, H, STEP, DARK_FLOOR, SPIDER_ALERT_DISTANCE, WEB_TRAP_RADIUS, WEB_SPEED_FACTOR, floorY, ladderX, createWorld, update, nearbyWeb, caughtWeb };
  if (typeof module !== 'undefined') module.exports = root.KeepWorld;
})(globalThis);
