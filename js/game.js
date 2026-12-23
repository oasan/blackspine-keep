(function () {
  const canvas = document.getElementById('game');
  const held = new Set();
  let state = KeepWorld.createWorld(), previous = performance.now();
  const health = document.getElementById('health'), objective = document.getElementById('objective');
  const floor = document.getElementById('floor'), message = document.getElementById('message');
  function restart() { state = KeepWorld.createWorld(); held.clear(); canvas.focus({ preventScroll: true }); }
  document.getElementById('restart').addEventListener('click', restart);
  const artToggle = document.getElementById('art-toggle');
  function updateArtToggle() {
    artToggle.textContent = KeepArt.enabled ? 'Графика: рисованная' : 'Графика: схема';
    artToggle.setAttribute('aria-pressed', String(KeepArt.enabled));
  }
  KeepArt.ready.then(results => {
    const failed = results.filter(result => !result.loaded);
    artToggle.disabled = false;
    updateArtToggle();
    if (failed.length) artToggle.title = 'Некоторые изображения не загрузились; используется схематичная отрисовка.';
  });
  artToggle.addEventListener('click', () => {
    KeepArt.enabled = !KeepArt.enabled;
    updateArtToggle();
    held.clear();
    canvas.focus({ preventScroll: true });
  });
  const controlKeys = ['a', 'd', 'w', 's', 'f', 'e', ' ', 'arrowleft', 'arrowright', 'arrowup', 'arrowdown'];
  function inputKey(e) { return e.code.startsWith('Key') ? e.code.slice(3).toLowerCase() : e.key.toLowerCase(); }
  window.addEventListener('keydown', e => {
    if (e.target.closest('button') && (e.key === ' ' || e.key === 'Enter')) return;
    const key = inputKey(e);
    if (controlKeys.includes(key)) { e.preventDefault(); held.add(key); }
    if (key === 'r') restart();
  });
  window.addEventListener('keyup', e => held.delete(inputKey(e)));
  window.addEventListener('blur', () => held.clear());
  document.addEventListener('visibilitychange', () => { held.clear(); previous = performance.now(); });
  document.querySelectorAll('[data-key]').forEach(button => {
    const key = button.dataset.key;
    button.addEventListener('pointerdown', e => { e.preventDefault(); button.setPointerCapture(e.pointerId); held.add(key); });
    for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) button.addEventListener(event, () => held.delete(key));
  });
  function frame(now) {
    const input = {
      left: held.has('a') || held.has('arrowleft'), right: held.has('d') || held.has('arrowright'),
      up: held.has('w') || held.has('arrowup'), down: held.has('s') || held.has('arrowdown'),
      sword: held.has(' '), fire: held.has('f'), interact: held.has('e')
    };
    KeepWorld.update(state, input, (now - previous) / 1000); previous = now;
    KeepRender.draw(state, input);
    health.textContent = '♥ '.repeat(state.player.hp) + '♡ '.repeat(5 - state.player.hp);
    objective.textContent = state.player.key ? 'Ключ найден · выход на 8-м этаже' : 'Найдите ключ на 4-м этаже';
    floor.textContent = `Этаж ${state.player.floor + 1} / 8`;
    message.textContent = state.messageTime > 0 || state.status !== 'playing' ? state.message
      : KeepWorld.caughtWeb(state) ? 'В паутине: движение замедлено, меч не работает. Выползайте или удерживайте F (−1 сердце).'
      : 'Меч: пробел · тихо сжечь паутину: удерживать F · портал / выход: E';
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
