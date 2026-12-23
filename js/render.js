(function () {
  const { W, H, DARK_FLOOR, floorY, ladderX } = KeepWorld;
  const canvas = document.getElementById('game'), c = canvas.getContext('2d');
  const darknessCanvas = document.createElement('canvas');
  darknessCanvas.width = W; darknessCanvas.height = 600;
  const darkness = darknessCanvas.getContext('2d');
  function line(x1, y1, x2, y2, color, width = 1) {
    c.strokeStyle = color; c.lineWidth = width; c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke();
  }
  function glow(x, y, radius, color) {
    const g = c.createRadialGradient(x, y, 0, x, y, radius); g.addColorStop(0, color); g.addColorStop(1, 'transparent');
    c.fillStyle = g; c.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }
  function text(value, x, y, color = '#bec5cd', size = 12, align = 'left') {
    c.fillStyle = color; c.font = `${size}px Georgia`; c.textAlign = align; c.fillText(value, x, y);
  }
  function arch(x, y, color = '#0b1420') {
    c.fillStyle = color; c.beginPath(); c.moveTo(x - 28, y); c.lineTo(x - 28, y - 60);
    c.quadraticCurveTo(x - 28, y - 88, x, y - 105); c.quadraticCurveTo(x + 28, y - 88, x + 28, y - 60); c.lineTo(x + 28, y); c.fill();
    c.strokeStyle = '#354252'; c.lineWidth = 5; c.stroke();
  }
  function flame(x, y, t, size = 1) {
    glow(x, y - 12, 90 * size, '#ff8b232a');
    c.save(); c.translate(x, y); c.scale(size, size);
    c.fillStyle = '#f09635'; c.beginPath(); c.moveTo(-8, 0); c.quadraticCurveTo(-11, -14, 2 + Math.sin(t * 12) * 4, -29); c.quadraticCurveTo(3, -14, 9, -10); c.quadraticCurveTo(12, 3, -8, 0); c.fill();
    c.fillStyle = '#ffdfa1'; c.beginPath(); c.ellipse(0, -5, 4, 9, 0, 0, Math.PI * 2); c.fill(); c.restore();
  }
  function portal(x, y, t, exit = false) {
    glow(x, y - 40, 100, exit ? '#ddb76425' : '#9160ff35'); arch(x, y, '#151329');
    if (KeepArt.get('room')) {
      c.save();
      for (const side of [-1, 1]) for (let i = 0; i < 5; i++) {
        c.fillStyle = i % 2 ? '#424b55' : '#343d47'; c.fillRect(x + side * 33 - 6, y - 59 + i * 12, 12, 11);
        line(x + side * 33 - 5, y - 58 + i * 12, x + side * 33 + 5, y - 58 + i * 12, '#81858a', 1);
      }
      for (let i = 0; i <= 7; i++) {
        const angle = Math.PI + i * Math.PI / 7;
        c.save(); c.translate(x + Math.cos(angle) * 33, y - 59 + Math.sin(angle) * 37); c.rotate(angle + Math.PI / 2);
        c.fillStyle = i % 2 ? '#46515d' : '#37434f'; c.fillRect(-6, -6, 12, 13);
        line(-5, -5, 5, -5, '#85878c'); c.restore();
      }
      c.restore();
    }
    c.save(); c.translate(x, y - 43);
    c.strokeStyle = exit ? '#d2b476' : '#9e78ef'; c.lineWidth = 2;
    for (let i = 0; i < 5; i++) { c.globalAlpha = 0.25 + i * 0.14; c.beginPath(); c.ellipse(Math.sin(t * 2 + i) * 4, 0, 9 + i * 3, 18 + i * 5, Math.sin(t + i) * 0.2, 0, Math.PI * 2); c.stroke(); }
    if (KeepArt.get('room')) for (let i = 0; i < 12; i++) {
      const angle = t * 0.7 + i * 2.4;
      c.globalAlpha = 0.4 + Math.sin(t * 2 + i) * 0.3;
      c.fillStyle = exit ? '#f5d78d' : '#cbb4ff';
      c.fillRect(Math.cos(angle) * (9 + i % 4 * 4), Math.sin(angle) * 35, 1.5, 1.5);
    }
    c.restore(); text(exit ? 'ВЫХОД · E' : 'ПОРТАЛ · E', x, y + 20, exit ? '#d2b476' : '#ae94e4', 10, 'center');
  }
  function drawWeb(w, t) {
    const y = floorY(w.floor), x = w.x;
    const burning = w.burn > 0;
    glow(x, y - 50, 60, burning ? '#ed92322a' : '#d6deee05');
    c.save(); c.globalAlpha = 1 - Math.min(0.8, w.burn / 1.5);
    const webArt = KeepArt.get('web');
    if (webArt) {
      KeepArt.sprite(c, 'web', x, y - 3, 104, 120);
      c.restore();
      if (burning) { flame(x - 10, y - 10, t, 0.8); flame(x + 17, y - 30, t + 1, 0.6); }
      return;
    }
    const cy = y - 62, color = burning ? '#d3a478' : '#b1bdcf90';
    for (let j = 0; j < 10; j++) {
      const a = Math.PI * 2 * j / 10; line(x, cy, x + Math.cos(a) * 43, cy + Math.sin(a) * 57, color);
    }
    for (let r = 1; r <= 5; r++) {
      c.beginPath();
      for (let j = 0; j <= 10; j++) {
        const a = Math.PI * 2 * j / 10, px = x + Math.cos(a) * 43 * r / 5, py = cy + Math.sin(a) * 57 * r / 5;
        if (!j) c.moveTo(px, py); else c.lineTo(px, py);
      }
      c.strokeStyle = color; c.lineWidth = 1; c.stroke();
    }
    line(x - 43, y - 115, x + 42, y - 4, color); line(x + 43, y - 115, x - 42, y - 4, color);
    c.restore();
    if (burning) { flame(x - 10, y - 10, t, 0.8); flame(x + 17, y - 30, t + 1, 0.6); }
  }
  function spider(e, t) {
    if (e.hp <= 0) return;
    const y = floorY(e.floor), x = e.x;
    c.save(); c.translate(x, y - 15);
    c.fillStyle = '#0007'; c.beginPath(); c.ellipse(0, 15, 49, 6, 0, 0, Math.PI * 2); c.fill();
    const spiderArt = KeepArt.get('spider');
    if (spiderArt) {
      const breath = Math.sin(t * (e.awake ? 10 : 2)) * (e.awake ? 0.025 : 0.012);
      c.save(); c.translate(0, 15); c.scale(1 + breath, 1 - breath);
      if (e.hit > 0) c.filter = 'brightness(1.7)';
      KeepArt.sprite(c, 'spider', 0, 0, 128, 76);
      c.restore();
      if (e.burning) { flame(-15, 5, t, 0.7); flame(12, -5, t + 1, 0.65); }
      if (e.awake) {
        text('!', 0, -64, '#ff667a', 24, 'center');
        for (let i = 0; i < 3; i++) { c.fillStyle = i < e.hp ? '#c65f70' : '#34303c'; c.fillRect(-15 + i * 11, -53, 8, 3); }
      } else text('z z', 26, -64 + Math.sin(t * 2) * 3, '#8ca5c6', 13);
      c.restore();
      return;
    }
    for (const side of [-1, 1]) for (let i = 0; i < 4; i++) {
      const wiggle = e.awake ? Math.sin(t * 12 + i * 1.8) * 5 : Math.sin(t + i) * 1.5;
      c.beginPath(); c.moveTo(side * 12, -10 + i * 4); c.lineTo(side * (31 + i * 3), -28 + i * 8 + wiggle); c.lineTo(side * (49 - i * 3), 14); c.strokeStyle = '#0a0b12'; c.lineWidth = 7; c.stroke(); c.strokeStyle = '#57435a'; c.lineWidth = 2; c.stroke();
    }
    c.fillStyle = e.hit > 0 ? '#bb6674' : '#282234'; c.strokeStyle = '#685064'; c.lineWidth = 2;
    c.beginPath(); c.ellipse(3, -15, 23, 18, -0.1, 0, Math.PI * 2); c.fill(); c.stroke();
    c.fillStyle = '#171521'; c.beginPath(); c.ellipse(-2, -2, 14, 11, 0, 0, Math.PI * 2); c.fill();
    for (const xx of [-8, -3, 3, 8]) { c.fillStyle = e.awake ? '#ff536c' : '#7c5468'; c.beginPath(); c.arc(xx, -4, 2, 0, Math.PI * 2); c.fill(); }
    if (e.burning) { flame(-15, 5, t, 0.7); flame(12, -5, t + 1, 0.65); }
    if (e.awake) { text('!', 0, -48, '#ff667a', 24, 'center'); for (let i = 0; i < 3; i++) { c.fillStyle = i < e.hp ? '#c65f70' : '#34303c'; c.fillRect(-15 + i * 11, -39, 8, 3); } }
    else text('z z', 19, -42 + Math.sin(t * 2) * 3, '#8ca5c6', 13);
    c.restore();
  }
  function hero(p, s, input) {
    if (p.invulnerable > 0 && Math.floor(s.time * 12) % 2) return;
    c.save(); c.translate(p.x, p.y); c.scale(p.facing, 1);
    const trapped = !!KeepWorld.caughtWeb(s);
    const walk = (input.left || input.right || p.climb) ? Math.sin(s.time * (trapped ? 3 : 13)) * (trapped ? 2 : 5) : 0;
    c.fillStyle = '#0008'; c.beginPath(); c.ellipse(0, -1, 18, 4, 0, 0, Math.PI * 2); c.fill();
    const heroArt = KeepArt.get('hero');
    const trappedArt = trapped && heroArt && KeepArt.get('hero-trapped');
    if (heroArt) {
      c.translate(0, -Math.abs(walk) * 0.25);
      c.rotate(walk * 0.004);
      KeepArt.sprite(c, trappedArt ? 'hero-trapped' : 'hero', 0, 0, 44, 58);
    } else {
    c.fillStyle = '#78404d'; c.beginPath(); c.moveTo(-8, -37); c.lineTo(-22 - walk, -8); c.lineTo(3, -12); c.fill();
    line(-5, -18, -7 + walk, -2, '#a5b3bf', 6); line(4, -18, 7 - walk, -2, '#8597a6', 6);
    c.fillStyle = '#647c8e'; c.fillRect(-9, -36, 18, 22); c.fillStyle = '#c1c8c8'; c.fillRect(-7, -34, 14, 4);
    c.fillStyle = '#b7c1c8'; c.beginPath(); c.arc(0, -43, 10, 0, Math.PI * 2); c.fill(); c.fillStyle = '#192c39'; c.fillRect(1, -46, 9, 4);
    line(6, -30, 18, -24, '#91a6b8', 5);
    }
    if (input.fire && !p.climb) {
      if (heroArt && KeepArt.get('torch')) {
        glow(27, -60, 64, '#ff8b2325');
        c.save(); c.globalAlpha = 0.94 + Math.sin(s.time * 13) * 0.06;
        KeepArt.prop(c, 'torch', 19, -29, 16, 44, 0.25, 0.86);
        c.restore();
      } else { line(17, -24, 26, -49, '#a17a4c', 4); flame(27, -50, s.time, 0.7); }
    }
    else if (!trapped) {
      if (heroArt && KeepArt.get('sword')) {
        const swing = p.swing > 0 ? 1.05 + (0.2 - p.swing) * 3 : 2;
        KeepArt.prop(c, 'sword', 19, -29, 12, 45, swing, 0.86);
      } else {
      line(16, -25, p.swing > 0 ? 64 : 35, p.swing > 0 ? -30 : -12, '#d1dfe8', heroArt ? 2 : 4);
      line(18, -31, 13, -21, '#c9a56a', 3);
      }
    }
    if (!trapped && p.swing > 0) { c.beginPath(); c.arc(5, -26, 65, -0.7, 0.8); c.strokeStyle = '#e0eaf1bd'; c.lineWidth = 4; c.stroke(); }
    if (trapped && !trappedArt) {
      for (let i = 0; i < 5; i++) {
        line(-15, -34 + i * 6, 16, -26 + i * 6, '#cfdaeaac');
        line(-14, -26 + i * 5, 14, -35 + i * 5, '#cfdaea80');
      }
    }
    c.restore();
  }
  function darkFloor(s, input) {
    const bottom = floorY(DARK_FLOOR), top = bottom - 150;
    darkness.clearRect(0, 0, W, 600);
    darkness.save();
    darkness.beginPath(); darkness.rect(43, top - s.camera, 880, 150); darkness.clip();
    darkness.fillStyle = '#000'; darkness.fillRect(0, 0, W, 600);
    const p = s.player;
    if (input.fire && !p.climb && p.floor === DARK_FLOOR) {
      const x = p.x + p.facing * 27, y = p.y - 60 - s.camera;
      const radius = 62 + Math.sin(s.time * 13) * 2;
      const light = darkness.createRadialGradient(x, y, 0, x, y, radius);
      light.addColorStop(0, '#000'); light.addColorStop(0.25, '#000d'); light.addColorStop(1, 'transparent');
      darkness.globalCompositeOperation = 'destination-out';
      darkness.fillStyle = light; darkness.fillRect(x - radius, y - radius, radius * 2, radius * 2);
    }
    darkness.restore();
    c.drawImage(darknessCanvas, 0, 0);
    // Eyes stay visible even where the room is completely black.
    c.save(); c.translate(0, -s.camera);
    c.beginPath(); c.rect(43, top, 880, 150); c.clip();
    c.shadowBlur = 7;
    for (const e of s.spiders) if (e.floor === DARK_FLOOR && e.hp > 0) {
      c.fillStyle = e.awake ? '#ff536c' : '#bc536b'; c.shadowColor = c.fillStyle;
      const eyeY = KeepArt.get('spider') ? bottom - 27 : bottom - 19;
      const eyeOffsets = KeepArt.get('spider') ? [-12, -7, -1, 4] : [-8, -3, 3, 8];
      for (const dx of eyeOffsets) { c.beginPath(); c.arc(e.x + dx, eyeY, 2, 0, Math.PI * 2); c.fill(); }
    }
    c.fillStyle = '#c9efff'; c.shadowColor = '#8dd9ff';
    for (const dx of (KeepArt.get('hero') ? [8, 12] : [3, 7])) c.fillRect(p.x + p.facing * dx - 1, p.y - 46, 2, 2);
    c.restore();
  }
  function draw(s, input) {
    c.clearRect(0, 0, 960, 600); c.fillStyle = '#111d2b'; c.fillRect(0, 0, W, 600);
    c.save(); c.translate(0, -s.camera);
    for (let f = 0; f < 8; f++) {
      const y = floorY(f);
      if (y < s.camera - 30 || y - 150 > s.camera + 600) continue;
      const roomArt = KeepArt.room(f);
      if (roomArt) {
        c.save(); c.beginPath(); c.rect(43, y - 150, 880, 176); c.clip();
        c.drawImage(roomArt, 43, y - 150, 880, 187);
        c.restore();
        if (f !== DARK_FLOOR) for (const x of [85, 875]) {
          if (KeepArt.get('torch')) {
            glow(x, y - 70, 85, '#ff92232d');
            KeepArt.prop(c, 'torch', x, y - 44, 14, 42, 0, 0.86);
          } else { line(x, y - 63, x, y - 38, '#9c784c', 5); flame(x, y - 64, s.time + f + x, 0.65); }
        }
      } else {
      const bg = c.createLinearGradient(0, y - 150, 0, y); bg.addColorStop(0, '#101a27'); bg.addColorStop(1, f % 2 ? '#1c2530' : '#172330');
      c.fillStyle = bg; c.fillRect(45, y - 150, 870, 150);
      for (let row = 0; row < 4; row++) for (let col = 0; col < 16; col++) {
        c.strokeStyle = '#8290a00c'; c.lineWidth = 1; c.strokeRect(45 + col * 58 + (row % 2) * 29, y - 145 + row * 35, 57, 34);
      }
      for (const x of [190, 390, 585, 790]) { arch(x, y - 4); glow(x, y - 55, 55, '#426c9a12'); for (let i = -1; i <= 1; i++) line(x + i * 12, y - 84, x + i * 12, y - 5, '#233447', 3); }
      for (const x of [85, 875]) { line(x, y - 63, x, y - 38, '#9c784c', 5); if (f !== DARK_FLOOR) flame(x, y - 64, s.time + f + x, 0.65); }
      for (let i = 0; i < 22; i++) { c.fillStyle = i % 3 ? '#35414d' : '#3d4b58'; c.fillRect(43 + i * 40, y, 39, 17); line(43 + i * 40, y + 1, 80 + i * 40, y + 1, '#74808a', 1); }
      c.fillStyle = '#080d14'; c.fillRect(43, y + 17, 880, 9);
      }
      for (const x of [20, 925]) {
        if (roomArt) c.drawImage(roomArt, 0, 0, 22, 150, x, y - 150, 22, 150);
        else { c.fillStyle = '#26333f'; c.fillRect(x, y - 150, 22, 150); for (let i = 0; i < 6; i++) line(x, y - i * 25, x + 22, y - i * 25, '#101923', 2); }
      }
      text(String(f + 1).padStart(2, '0'), 33, y - 78, '#c2b18e', 16, 'center');
      text(KeepArt.floors[f].name, 70, y - 108, roomArt ? '#c5b48c' : '#5b6a79', 9);
    }
    ladderX.forEach((x, i) => {
      const bottom = floorY(i), top = floorY(i + 1);
      if (KeepArt.get('ladder')) {
        KeepArt.sprite(c, 'ladder', x, bottom, 34, bottom - top + 8);
        return;
      }
      line(x - 13, top - 8, x - 13, bottom, '#927653', 5); line(x + 13, top - 8, x + 13, bottom, '#927653', 5);
      for (let y = top; y < bottom; y += 15) { line(x - 13, y, x + 13, y, '#b09467', 4); line(x - 12, y + 3, x + 12, y + 3, '#342a21', 1); }
    });
    portal(845, floorY(0), s.time); portal(140, floorY(4), s.time); portal(850, floorY(7), s.time, true);
    if (!s.player.key) { const x = s.keyX, y = floorY(s.keyFloor) - 70; glow(x, y, 50, '#e5b45a30'); c.strokeStyle = '#edcc7f'; c.lineWidth = 3; c.beginPath(); c.arc(x, y - 9 + Math.sin(s.time * 2) * 3, 6, 0, Math.PI * 2); c.stroke(); line(x, y - 3, x, y + 12, '#edcc7f', 3); line(x, y + 10, x + 7, y + 10, '#edcc7f', 3); text('КЛЮЧ', x, y - 27, '#d6bc83', 10, 'center'); }
    for (const w of s.webs) if (w.alive) drawWeb(w, s.time);
    for (const e of s.spiders) spider(e, s.time);
    glow(s.player.x, s.player.y - 35, 80, '#90b2d612'); hero(s.player, s, input);
    c.restore();
    const v = c.createLinearGradient(0, 0, 0, 600); v.addColorStop(0, '#05091060'); v.addColorStop(0.12, 'transparent'); v.addColorStop(0.88, 'transparent'); v.addColorStop(1, '#05091060'); c.fillStyle = v; c.fillRect(0, 0, 960, 600);
    darkFloor(s, input);
    if (s.status !== 'playing') {
      c.fillStyle = '#07101bce'; c.fillRect(0, 0, 960, 600);
      text(s.status === 'won' ? 'Башня пройдена' : 'Вы погибли', 480, 267, '#e2cfaa', 38, 'center');
      text(s.status === 'won' ? 'Ключ найден. Пауки остались во тьме.' : 'Тише с паутиной. Быстрее с мечом.', 480, 310, '#aebccd', 17, 'center');
      text('R или «Начать заново» — новая попытка', 480, 355, '#c6af87', 14, 'center');
    }
  }
  window.KeepRender = { draw };
})();
