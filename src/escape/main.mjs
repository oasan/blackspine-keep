// «Побег»: кадр, камера, две кнопки, экраны. Рисуем без постобработки — игра рассчитана на телефоны.
import * as THREE from 'three';
import { loadAssets, titleUrl, tex } from '../assets.mjs';
import { itemMesh } from '../tower.mjs';
import { Hero, Spider } from '../puppets.mjs';
import { clock, Particles, Trail } from '../fx.mjs';
import { initAudio, play, setFire, mood, toggleMute, suspend } from '../audio.mjs';
import { Watch } from '../gfx.mjs';
import { dress, syncTwins } from '../lite.mjs';
import { createWorld, update, floorY, FH, HALF, MAX_HP, STRUGGLE } from './sim.mjs';
import { Floor, initView, mats } from './view.mjs';

const $ = id => document.getElementById(id), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), damp = (a, b, r, dt) => a + (b - a) * (1 - Math.exp(-r * dt));
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, debug = location.hash === '#debug'; $('title').style.backgroundImage = `url(${titleUrl})`;
const load = k => { try { return +localStorage.getItem(k) || 0; } catch { return 0; } }, save = (k, v) => { try { localStorage.setItem(k, v); } catch {} };

let renderer; try { renderer = new THREE.WebGLRenderer({ canvas: $('game'), antialias: true, powerPreference: 'high-performance' }); } catch { $('load').textContent = 'Нужен браузер с поддержкой WebGL'; throw new Error('no webgl'); }
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.7;
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x050a16); scene.fog = new THREE.FogExp2(0x0a1430, 0.008); const camera = new THREE.PerspectiveCamera(32, 1, 0.5, 140);
const hemi = new THREE.HemisphereLight(0x6a88d0, 0x2a1c14, 1), moon = new THREE.DirectionalLight(0x8fb0ff, 1.2), heroLight = new THREE.PointLight(0xffa050, 0, 13, 1.5), queenLight = new THREE.PointLight(0xb040ff, 40, 14, 1.4); scene.add(hemi, moon, moon.target, heroLight, queenLight);
const lamps = [0, 1].map(() => { const l = new THREE.PointLight(0xff9a4a, 0, 12, 1.6); scene.add(l); return l; });

let quality = Math.min(devicePixelRatio, 2), dist = 30, state, mode = 'title', time = 0, stop = 0, shake = 0, hurtV = 0, best = load('blackspine-escape-best'), overAt = 0, hintFloor = -1;
let hero, trail, glow, shine, queen, gloom; const floors = new Map(), spiders = new Map(), items = new Map(), blobs = [], watch = new Watch(), cam = { x: 0, y: 3 }, qe = { kind: 'queen', scale: 2.1, dir: 1, x: 0, y: 0, home: 0, state: 'chase', hp: 1, hit: 0, moving: 1, dead: 0 };
function resize() {
  const w = innerWidth, h = innerHeight, t = Math.tan(camera.fov * Math.PI / 360); renderer.setPixelRatio(quality); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
  dist = clamp(4.7 / (t * camera.aspect), 24, 36); if (glow) glow.scale.value = shine.scale.value = h * quality / (2 * t);
}

// ——— Две кнопки: левая и правая половина экрана ———
const held = { jump: new Set(), act: new Set() }, taps = new Set(), KEYS = { Space: 'jump', ArrowLeft: 'jump', KeyA: 'jump', ArrowUp: 'jump', KeyJ: 'act', ArrowRight: 'act', KeyD: 'act', KeyF: 'act' };
const release = () => { held.jump.clear(); held.act.clear(); taps.clear(); paint(); }, paint = () => { for (const k in held) $(k).classList.toggle('on', held[k].size > 0); };
const press = (k, id) => { held[k].add(id); taps.add(k); paint(); };
$('pad').addEventListener('pointerdown', e => { e.preventDefault(); try { $('pad').setPointerCapture(e.pointerId); } catch {} press(e.clientX < innerWidth / 2 ? 'jump' : 'act', e.pointerId); });
for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) $('pad').addEventListener(n, e => { held.jump.delete(e.pointerId); held.act.delete(e.pointerId); paint(); });
addEventListener('contextmenu', e => e.preventDefault());
addEventListener('keydown', e => { if (e.repeat) return; if (e.code === 'Escape' || e.code === 'KeyP') return pause(mode === 'play'); if (e.code === 'KeyM') return mute(); const k = KEYS[e.code]; if (mode === 'play') { if (k) { e.preventDefault(); press(k, e.code); } } else if ((e.code === 'Space' || e.code === 'Enter') && !$('start').hidden) { e.preventDefault(); if (mode === 'pause') pause(false); else if (mode === 'title' || ready()) start(); } });
addEventListener('keyup', e => { for (const k in held) held[k].delete(e.code); paint(); }); const away = () => { release(); if (mode === 'play' && !debug) pause(true); }; addEventListener('blur', away); document.addEventListener('visibilitychange', () => document.hidden && away());

// ——— Экраны ———
const show = id => { for (const s of document.querySelectorAll('.screen')) s.hidden = s.id !== id; document.body.dataset.mode = mode; }, ready = () => mode === 'over' && performance.now() - overAt > 450;
const drop = m => { scene.remove(m); m.traverse(o => o.isMesh && o.geometry.dispose()); };
function reset() {
  for (const m of [floors, spiders]) { for (const v of m.values()) v.dispose(); m.clear(); } for (const m of items.values()) drop(m); items.clear();
  state = createWorld(); hero.chain = hero.pose = null; hero.z = 0; Object.assign(cam, { x: 0, y: 3 }); hintFloor = -1; stop = shake = hurtV = 0; $('hint').className = '';
}
function start() { initAudio(); reset(); release(); mode = 'play'; show(); }
function pause(on) { if (mode !== (on ? 'play' : 'pause')) return; mode = on ? 'pause' : 'play'; release(); show(on ? 'pause' : undefined); suspend(on); }
function mute() { $('mute').textContent = toggleMute() ? 'Звук: выкл' : 'Звук: вкл'; }
function over() {
  if (mode !== 'dying') return; mode = 'over'; overAt = performance.now(); const n = state.top + 1, rec = n > best; if (rec) { best = n; save('blackspine-escape-best', n); }
  $('cause').textContent = { queen: 'Королева догнала вас', spikes: 'Шипы оказались острее', spider: 'Паук оказался быстрее' }[state.cause]; $('score').textContent = n; $('record').textContent = rec ? 'Новый рекорд!' : `Рекорд: ${best}`; $('record').classList.toggle('new', rec); $('stats').textContent = `Монеты: ${state.coins} · Пауки: ${state.kills}`; show('over');
}
$('start').onclick = start; $('resume').onclick = () => pause(false); $('restart').onclick = start; $('mute').onclick = mute; $('pauseBtn').onclick = () => pause(true); $('over').addEventListener('pointerdown', () => ready() && start());

// ——— События ———
const burst = (n, f) => { for (let i = 0; i < n; i++) f(Math.random() * 6.283, Math.random()); };
const sparks = (x, y, n, color, sp = 6, up = 2) => burst(n, (a, r) => shine.add({ x, y, z: 0.4, vx: Math.cos(a) * sp * r, vy: Math.sin(a) * sp * r + up, life: 0.3 + r * 0.5, size: 0.06 + r * 0.1, color, gravity: 11, drag: 1.5 }));
const dust = (x, y, n, s = 1) => burst(n, (a, r) => glow.add({ x: x + (r - 0.5) * s, y: y + 0.1, z: 0.3, vx: Math.cos(a) * 2 * s * r, vy: r * 1.1, life: 0.4 + r * 0.6, size: 0.25 + r * 0.3, grow: 0.8, color: [0.42, 0.44, 0.52], alpha: 0.28, drag: 2.5 }));
const goo = (x, y, n, dir = 0) => burst(n, (a, r) => glow.add({ x, y, z: 0.4, vx: Math.cos(a) * 4 * r + dir * 4 * r, vy: Math.sin(a) * 4 * r + 2.5, life: 0.5 + r * 0.6, size: 0.08 + r * 0.14, color: [0.32, 0.01, 0.06], gravity: 15, alpha: 0.95 }));
const silk = (x, y, n, h = 3.5) => burst(n, (a, r) => glow.add({ x: x + Math.random() * 2 - 1, y: y + (Math.random() - 0.5) * h, z: 0.3, vx: Math.cos(a) * 1.8, vy: -0.4 - r, life: 0.7 + r, size: 0.06 + r * 0.07, color: [0.72, 0.78, 0.9], alpha: 0.7, drag: 1.4, gravity: 0.6 }));
const buzz = ms => { try { navigator.vibrate?.(ms); } catch {} };
const banner = (small, big) => { const b = $('banner'); b.innerHTML = `<small>${small}</small>${big}`; b.classList.remove('on'); void b.offsetWidth; b.classList.add('on'); };
const ON = {
  floor: e => { const n = e.floor + 1; if (best > 1 && n === best + 1) banner('Этаж ' + n, 'Новый рекорд!'); else if (n % 10 === 0) banner('Этаж', n); },
  hit: e => { goo(e.x, e.y, 10, e.dir); sparks(e.x, e.y, 8, [2.4, 1.6, 0.9]); stop = 0.05; shake = Math.max(shake, 0.16); buzz(12); },
  kill: e => { goo(e.x, e.y, 24); sparks(e.x, e.y + 0.4, 6 + e.coins * 2, [2.4, 1.6, 0.4], 5, 3); stop = 0.09; shake = 0.3; },
  hurt: e => { hurtV = 1; shake = 0.55; stop = 0.09; sparks(e.x, e.y, 14, [2.5, 0.3, 0.2]); buzz(60); },
  death: e => { mode = 'dying'; $('hint').className = ''; buzz(150); if (e.cause === 'queen') { shake = 1; hurtV = 1; goo(e.x, e.y + 1, 40); } setTimeout(over, 1000); },
  land: e => dust(e.x, e.y, e.hard ? 12 : 5), jump: e => dust(e.x, e.y, 5, 0.6), step: e => dust(e.x, e.y, 1, 0.4), slam: e => { dust(e.x, e.y, 10, 1.4); shake = Math.max(shake, 0.15); }, fell: () => { shake = Math.max(shake, 0.2); },
  cut: e => { silk(e.x, e.y, 45); shake = Math.max(shake, 0.12); }, trapped: e => { silk(e.x, e.y, 6, 1.5); buzz(8); }, ignite: e => sparks(e.x, e.y, 12, [3, 1.2, 0.3]),
  burnt: e => burst(36, (a, r) => shine.add({ x: e.x + Math.random() * 2 - 1, y: e.y + Math.random() * 3 - 1, z: 0.3, vx: Math.cos(a), vy: 1 + r * 2.5, life: 0.6 + r, size: 0.05 + r * 0.08, color: [3, 1.1, 0.25], drag: 0.7 })),
  pickup: e => sparks(e.x, e.y, e.kind === 'coin' ? 6 : 24, e.kind === 'coin' ? [2.4, 1.6, 0.4] : [3, 0.4, 0.5], 3)
};
const audible = e => (e.type !== 'floor' || e.floor % 5 === 0) && play(e);

// ——— Сцена ———
function sync(dt) {
  const p = state.player, q = state.queen, view = Math.floor(cam.y / FH);
  for (let k = Math.max(0, view - 2); k <= view + 3; k++) if (state.floors[k] && !floors.has(k)) { floors.set(k, new Floor(scene, state.floors[k], state.floors[k + 1], best > 1 && k === best - 1)); if (dt) break; }   // не больше этажа за кадр
  for (const [k, f] of floors) if (k < view - 3 || k > view + 5) { f.dispose(); floors.delete(k); } else f.sync(p, dt, time);

  hero.update({ player: { ...p, trapped: !!p.trapped }, status: state.status === 'dead' ? 'dead' : 'playing' }, dt, time); hero.group.updateMatrixWorld(true);
  const tip = hero.tip.getWorldPosition(new THREE.Vector3()), mid = hero.mid.getWorldPosition(new THREE.Vector3()), u = 1 - p.attack / (p.combo === 3 ? 0.46 : 0.36); trail.color.value.set(p.combo === 3 ? 0xffb060 : 0x9cc4ff); trail.update(mid, tip, p.attack > 0 && u > 0.2 && u < 0.75, dt);

  const alive = new Set(state.enemies); for (const e of state.enemies) if (!spiders.has(e) && Math.abs(e.y - cam.y) < 13 && e.dead < 3.4) { const s = new Spider(scene, e); dress(s.root, true); spiders.set(e, s); }
  for (const [e, s] of spiders) { if (!alive.has(e) || e.dead > 3.4 || e.y < cam.y - 16) { s.dispose(); spiders.delete(e); continue; } s.root.userData.base = e.state === 'sleep' ? floorY(e.floor + 1) - 6.65 : floorY(e.floor); s.update(dt, time); if (e.state === 'sleep') s.thread.visible = true; }

  const have = new Set(state.items); for (const i of state.items) if (!i.taken && !items.has(i) && Math.abs(i.y - cam.y) < 13) { const m = itemMesh(i.kind, mats); dress(m, true); scene.add(m); items.set(i, m); }
  for (const [i, m] of items) { if (i.taken || !have.has(i)) { drop(m); items.delete(i); continue; } m.position.set(i.x, i.y + Math.sin(time * 2.4 + i.x) * 0.07, 0.1); m.userData.spin.rotation.y = time * 2.4 + i.x; }

  // Королева ползёт по правой стене шахты: кукла идёт «по полу», а мы кладём её набок
  qe.x = q.y - 1.2; qe.y = 0; qe.moving = state.status === 'dead' && state.cause !== 'queen' ? 0 : 2.4; qe.state = p.y - q.y < 3.5 ? 'wind' : 'chase'; queen.root.userData.base = 0; queen.update(dt, time);
  queen.root.position.set(3 + Math.sin(time * 0.7) * 0.25, qe.x, 2.9); queen.root.rotation.z = Math.PI / 2; queenLight.position.set(0, q.y - 0.5, 3.5); queenLight.intensity = 36 + Math.sin(time * 5) * 8;
  gloom.position.set(0, q.y - 6.2, 2.4);
  if (Math.random() < dt * 24) glow.add({ x: Math.random() * 11 - 5.5, y: q.y - 1 + Math.random(), z: 2.6, vy: 0.8 + Math.random(), life: 1.6, size: 0.5, grow: 0.7, color: [0.09, 0.02, 0.14], alpha: 0.5 });

  // Свет
  const near = [...floors.values()].map(f => f.torch).sort((a, b) => Math.abs(a.y - p.y - 2) - Math.abs(b.y - p.y - 2)); lamps.forEach((l, i) => { const t = near[i]; if (!t) return; if (l.userData.t !== t) { l.userData.t = t; l.userData.k = 0; l.position.set(t.x, t.y, t.z); } l.userData.k = damp(l.userData.k, 1, 5, dt); l.intensity = l.userData.k * 46 * (0.9 + 0.08 * Math.sin(time * 11 + t.x)); });
  const F = hero.flameHolder.position; heroLight.position.set(F.x, F.y + 0.25, F.z + 0.8); heroLight.intensity = hero.flameScale * 40; if (p.torch && Math.random() < dt * 30) shine.add({ x: F.x, y: F.y + 0.2, z: 0.3, vx: Math.random() - 0.5, vy: 1.5 + Math.random(), life: 0.8, size: 0.07, color: [3, 1.1, 0.25] });
  setFire(p.torch ? 0.7 : 0); mood.danger = damp(mood.danger, mode === 'play' ? clamp((9 - (p.y - q.y)) / 5, 0, 1) : 0, 1.5, dt);
  // Пятна вместо теней
  let n = 0; const put = (x, y, w, a) => { const b = blobs[n++]; if (!b || a <= 0) return; b.visible = true; b.position.set(x, y + 0.04, 0); b.scale.set(w, w * 0.55, 1); b.material.opacity = a; }; blobs.forEach(b => b.visible = false);
  if (!p.climb && p.y >= floorY(p.floor) - 0.05) put(p.x, floorY(p.floor), 1.7, 0.75 - (p.y - floorY(p.floor)) * 0.2); for (const e of spiders.keys()) if (e.hp > 0) put(e.x, floorY(e.floor), 4 * e.scale, 0.75 - (e.y - floorY(e.floor)) * 0.25);
  glow.update(dt); shine.update(dt);
}
function moveCamera(dt) {
  const p = state.player, half = Math.tan(camera.fov * Math.PI / 360) * dist * camera.aspect, edge = Math.max(0, HALF + 0.7 - half); cam.x = damp(cam.x, clamp(p.x * 0.6, -edge, edge), 4, dt);
  cam.y = damp(cam.y, (p.climb ? p.y : Math.min(p.y, floorY(p.floor))) + 3, 4, dt); if (p.y < cam.y - 7) cam.y = p.y + 7;
  shake = damp(shake, 0, 7, dt); const s = calm ? 0 : shake * 0.3, sx = Math.sin(time * 71) * s, sy = Math.sin(time * 87) * s; camera.position.set(cam.x + sx, cam.y + 1.4 + sy, dist); camera.lookAt(cam.x + sx, cam.y + sy, 0); moon.target.position.set(0, cam.y, -1); moon.position.set(-9, cam.y + 12, 25);
}
const shown = {}, set = (k, v, f) => { if (shown[k] !== v) { shown[k] = v; f(v); } };
function hud() {
  const p = state.player, d = p.y - state.queen.y;
  set('hp', p.hp, v => { $('hearts').innerHTML = Array.from({ length: MAX_HP }, (_, i) => `<svg viewBox="0 0 24 22" class="${i < v ? '' : 'off'}"><path d="M12 21C5 15 1 11 1 6.5A5.5 5.5 0 0 1 12 4a5.5 5.5 0 0 1 11 2.5C23 11 19 15 12 21z"/></svg>`).join(''); $('hearts').setAttribute('aria-label', `Здоровье ${v} из ${MAX_HP}`); });
  set('fl', state.top + 1, v => $('floor').textContent = v); set('co', state.coins, v => $('coins').textContent = v);
  set('danger', Math.round(clamp((6 - d) / 5, 0, 1) * 20) / 20, v => $('danger').style.opacity = v);
  // Подсказки: первые этажи учат, а в паутине — всегда
  const f = state.floors[p.floor], h = p.trapped ? ['both', `Вы застряли! Тапайте: ${STRUGGLE - p.taps}`] : f.hint && !p.climb && hintFloor < p.floor ? f.hint : null; if (p.climb) hintFloor = Math.max(hintFloor, p.floor);
  set('hint', h ? h.join('|') : '', () => { $('hint').className = h ? 'on ' + h[0] : ''; if (h) $('hint').textContent = h[1]; for (const k in held) $(k).classList.toggle('call', !!h && (h[0] === k || h[0] === 'both')); });
}
let acc = 0, last = 0;
function tick(dt) {
  time += dt; clock.value = time; let g = dt; if (stop > 0) { stop -= dt; g = dt * 0.06; }
  acc = Math.min(acc + g, 0.1); while (acc >= 1 / 120) { acc -= 1 / 120; update(state, { jump: held.jump.size > 0 || taps.has('jump'), act: held.act.size > 0 || taps.has('act') }, 1 / 120); taps.clear(); for (const e of [...state.events]) { ON[e.type]?.(e); audible(e); } }
  sync(g); moveCamera(dt); hud(); hurtV = damp(hurtV, 0, 4, dt); set('hurt', hurtV < 0.01 ? '0' : (hurtV * 0.8).toFixed(2), v => $('hurtveil').style.opacity = v); draw();
}
function draw() { syncTwins(); renderer.render(scene, camera); }
function loop(now) {
  requestAnimationFrame(loop); const real = (now - last) / 1000; last = now; if (document.hidden || real <= 0) return; if (mode === 'title' || mode === 'pause') return watch.idle(real);
  if (watch.frame(real) && quality > 0.7) { quality = Math.max(0.7, quality * 0.8); resize(); watch.reset(); } tick(Math.min(real, 0.05));
}
(async () => {
  await loadAssets(v => { $('bar').style.width = `${v * 100}%`; }); await document.fonts?.load('60px Forum', 'Р').catch(() => {});
  initView(); glow = new Particles(scene, 500, false); shine = new Particles(scene, 600, true); hero = new Hero(scene); trail = new Trail(scene); queen = new Spider(scene, qe); dress(hero.group, true); dress(hero.cape, true); dress(queen.root, true);
  gloom = new THREE.Mesh(new THREE.PlaneGeometry(26, 14), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 v;void main(){gl_FragColor=vec4(.028,.006,.045,.94*(1.-smoothstep(.35,1.,v.y)));}' })); gloom.renderOrder = 13; scene.add(gloom);
  for (let i = 0; i < 12; i++) { const b = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: tex.glow, color: 0, transparent: true, depthWrite: false })); b.rotation.x = -Math.PI / 2; b.renderOrder = 1; scene.add(b); blobs.push(b); }
  addEventListener('resize', resize); resize(); reset(); sync(0); moveCamera(1); draw(); if (best) $('best').textContent = `Рекорд: этаж ${best}`;
  $('loading').hidden = true; $('start').hidden = false; requestAnimationFrame(loop);
  if (debug) window.__game = { get state() { return state; }, get mode() { return mode; }, get floors() { return floors; }, get quality() { return quality; }, start, held, press, tick, cam, renderer, scene };
})().catch(e => { $('load').textContent = 'Не удалось запустить игру: ' + e.message; console.error(e); });
