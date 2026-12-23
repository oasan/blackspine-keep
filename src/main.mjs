import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { loadAssets, titleUrl, tex } from './assets.mjs';
import { createWorld, update, respawn, spikeState, bladeAngle, BURN_TIME, MAX_HP } from './sim.mjs';
import { FH, FLOORS, DARK_FLOOR, NAMES, floorY } from './level.mjs';
import { buildTower, itemMesh } from './tower.mjs';
import { Hero, Spider } from './puppets.mjs';
import { clock, flame, glowSprite, webMesh, Particles, Trail } from './fx.mjs';
import { initAudio, play, setFire, mood, toggleMute, suspend } from './audio.mjs';
import { TIERS, ORDER, pickTier, Watch, easier } from './gfx.mjs';
import { dress, syncTwins } from './lite.mjs';

const $ = id => document.getElementById(id), lerp = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), damp = (a, b, r, dt) => lerp(a, b, 1 - Math.exp(-r * dt));
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
$('title').style.backgroundImage = `url(${titleUrl})`;

let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas: $('game'), powerPreference: 'high-performance' }); } catch { $('load').textContent = 'Нужен браузер с поддержкой WebGL'; throw new Error('no webgl'); }
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.25;
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x050a16); scene.fog = new THREE.FogExp2(0x0a1430, 0.012);
const camera = new THREE.PerspectiveCamera(32, 1, 0.5, 120);
const pmrem = new THREE.PMREMGenerator(renderer); scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.16;

const hemi = new THREE.HemisphereLight(0x5a78c0, 0x2a1c14, 0.75), moon = new THREE.DirectionalLight(0x8fb0ff, 1.15);
moon.castShadow = true; moon.shadow.mapSize.set(2048, 2048); Object.assign(moon.shadow.camera, { left: -17, right: 17, top: 13, bottom: -13, near: 1, far: 60 }); moon.shadow.bias = -0.0006; moon.shadow.normalBias = 0.03; scene.add(hemi, moon, moon.target);
const pool = Array.from({ length: 4 }, () => { const l = new THREE.PointLight(0xff8a3a, 0, 13, 1.7); scene.add(l); return { l, src: null, k: 0 }; });
const heroLight = new THREE.PointLight(0xffa050, 0, 15, 1.5); heroLight.castShadow = true; heroLight.shadow.mapSize.set(512, 512); heroLight.shadow.bias = -0.004; heroLight.shadow.normalBias = 0.05; heroLight.shadow.radius = 4; scene.add(heroLight);
const fxLight = new THREE.PointLight(0xffffff, 0, 10, 1.6); scene.add(fxLight);

const target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }), composer = new EffectComposer(renderer, target);
composer.addPass(new RenderPass(scene, camera)); composer.addPass(new ShaderPass({ uniforms: { tDiffuse: { value: null } }, vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: 'uniform sampler2D tDiffuse;varying vec2 v;void main(){vec4 c=texture2D(tDiffuse,v);gl_FragColor=vec4(clamp(c.rgb,0.,24.),1.);if(!(c.r+c.g+c.b<1e6))gl_FragColor=vec4(0.,0.,0.,1.);}' })); const bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.55, 0.65, 0.82); composer.addPass(bloom); composer.addPass(new OutputPass());
const grade = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, t: clock, hurt: { value: 0 }, dark: { value: 0 }, fade: { value: 0 }, aspect: { value: 1 } },
  vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader: `uniform sampler2D tDiffuse;uniform float t,hurt,dark,fade,aspect;varying vec2 vUv;
  float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
  void main(){vec2 d=vUv-.5;float r=length(d*vec2(1.,.85));vec2 o=d*r*(.004+hurt*.02);vec3 c=vec3(texture2D(tDiffuse,vUv+o).r,texture2D(tDiffuse,vUv).g,texture2D(tDiffuse,vUv-o).b);
  float l=dot(c,vec3(.3,.59,.11));c=mix(vec3(l),c,1.14);c=mix(c,c*vec3(.86,.95,1.16),(1.-smoothstep(0.,.45,l))*.55);c*=mix(vec3(1.),vec3(1.05,1.,.93),smoothstep(.3,.9,l));
  c*=1.-smoothstep(.32,.88,r)*(.62+dark*.25);c=mix(c,vec3(.55,.02,.02),hurt*smoothstep(.2,.75,r)*.75);c+=(h(vUv+fract(t))-.5)*.022;gl_FragColor=vec4(c*(1.-fade),1.);}`
}); composer.addPass(grade);

let quality = Math.min(devicePixelRatio, 1), gfx = TIERS.low;
function resize() { const w = innerWidth, h = innerHeight; renderer.setPixelRatio(quality); renderer.setSize(w, h, false); composer.setPixelRatio(gfx.post ? quality : 1); composer.setSize(gfx.post ? w : 4, gfx.post ? h : 4); camera.aspect = w / h; if (w > h && document.body.classList.contains('touch')) camera.setViewOffset(w, h, 0, h * .11, w, h); else camera.clearViewOffset(); camera.updateProjectionMatrix(); if (glow) glow.scale.value = shine.scale.value = h * quality / (2 * Math.tan(camera.fov * Math.PI / 360)); }
let glow, shine, tower, hero, trail, spiders = new Map(), items = new Map(), shots = new Map(), webs = [], webFires = [];
let state = createWorld(), mode = 'title', time = 0, stop = 0, shake = 0, hurt = 0, fade = 1, dangerT = 0, flash = 0;
const cam = { x: -6, y: 4, look: 0, zoom: 1 };

// ——— Уровень графики ———
let tierName = 'low', choice = 'auto', autoPick = null, blobs = [], halos = []; const watch = new Watch(); try { const v = localStorage.getItem('blackspine-gfx'); if (TIERS[v]) choice = v; } catch {}
function applyTier(name, scale = 1) {
  const T = gfx = TIERS[tierName = name]; quality = Math.max(T.min, Math.min(devicePixelRatio, T.pr) * scale);
  moon.castShadow = T.moon > 0; if (T.moon && moon.shadow.mapSize.x !== T.moon) moon.shadow.mapSize.set(T.moon, T.moon); if (moon.shadow.map && moon.shadow.map.width !== T.moon) { moon.shadow.map.dispose(); moon.shadow.map = null; }
  heroLight.castShadow = false; if (!T.heroShadow && heroLight.shadow.map) { heroLight.shadow.map.dispose(); heroLight.shadow.map = null; }
  fxLight.visible = T.fx; pool.forEach((o, i) => { o.l.visible = i < T.torches; if (i >= T.torches) { o.src = null; o.k = 0; } });
  for (const t of [composer.renderTarget1, composer.renderTarget2]) if (t.samples !== T.samples) { t.samples = T.samples; t.dispose(); }
  dress(scene, T.lite); syncTwins(); scene.traverse(o => { const m = o.material; if (m?.isShaderMaterial && m.fragmentShader.includes('fbm(vec2 p)') && m.defines?.OCT !== T.oct) { m.defines = { ...m.defines, OCT: T.oct }; m.needsUpdate = true; } });
  webs.forEach(w => w.children.forEach((m, i) => m.visible = i < T.webs)); glow.keep = shine.keep = T.sparks; blobs.forEach(b => b.visible = false); halos.forEach(h => h.visible = T.lite); renderer.toneMappingExposure = T.lite ? 1.75 : 1.25;
  $('vignette').hidden = T.post; $('veil').style.opacity = $('hurtveil').style.opacity = 0; resize(); watch.reset(); label();
}
function draw() {
  if (gfx.post) return composer.render();
  syncTwins(); renderer.setRenderTarget(null); renderer.render(scene, camera);
  for (const [id, v] of [['veil', fade], ['hurtveil', hurt * 0.8]]) { const o = v < 0.01 ? '0' : v.toFixed(2), s = $(id).style; if (s.opacity !== o) s.opacity = o; }
}
// Рисуем несколько кадров подряд и дожидаемся видеокарты: чтение пикселя не вернётся, пока кадр не готов
function measure(name) {
  applyTier(name); heroLight.castShadow = gfx.heroShadow; const gl = renderer.getContext(), px = new Uint8Array(4), list = [], from = performance.now();
  const frame = () => { const t = performance.now(); draw(); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return performance.now() - t; };
  frame(); const begin = performance.now(); while (list.length < 3 || (list.length < 10 && performance.now() - begin < 250)) list.push(frame());
  const ms = list.sort((a, b) => a - b)[list.length >> 1]; if (debug) console.log(`gfx ${name}: ${ms.toFixed(1)} мс, всего ${(performance.now() - from).toFixed(0)}`); return ms;
}
function setChoice(c) {
  choice = c; if (c === 'auto') { autoPick ||= pickTier(measure); applyTier(autoPick.tier, autoPick.scale); } else applyTier(c);
}
function label() { $('gfx').textContent = `Графика: ${choice === 'auto' ? `авто (${gfx.name})` : gfx.name}`; }
$('gfx').onclick = () => { const all = ['auto', ...ORDER]; setChoice(all[(all.indexOf(choice) + 1) % all.length]); try { localStorage.setItem('blackspine-gfx', choice); } catch {} syncScene(0.001); draw(); };
function tooSlow() {
  const e = easier(tierName, quality, choice === 'auto'); if (!e) return;
  if (e.tier !== tierName) { applyTier(e.tier); if (autoPick) autoPick = { tier: e.tier, scale: 1 }; } else { quality = e.quality; resize(); if (autoPick && choice === 'auto') autoPick.scale = quality / Math.min(devicePixelRatio, gfx.pr); watch.reset(); }
}
// Вместо настоящих теней на низкой графике — мягкие пятна под ногами
function syncBlobs() {
  let n = 0; const put = (x, y, z, w, a) => { const b = blobs[n++]; if (!b || a <= 0) return; b.visible = true; b.position.set(x, y + 0.03, z); b.scale.set(w, w * 0.55, 1); b.material.opacity = a; }, p = state.player, y = p.ground ? p.y : floorY(p.floor);
  blobs.forEach(b => b.visible = false); if (!p.climb && p.y >= y - 0.05) put(p.x, y, 0, 1.7, 0.75 - (p.y - y) * 0.2);
  for (const [e, s] of spiders) if (s.root.visible && e.hp > 0) { const g = floorY(e.floor); put(e.x, g, 0, 4.2 * e.scale, 0.8 - Math.max(0, e.y - g) * 0.18); }
}

// ——— Ввод ———
const KEYS = { KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', Space: 'jump', KeyJ: 'sword', KeyX: 'sword', KeyF: 'fire', KeyK: 'fire', KeyE: 'use', ShiftLeft: 'roll', ShiftRight: 'roll', KeyL: 'roll' };
const held = new Set(), taps = new Set(), press = k => { held.add(k); taps.add(k); };
addEventListener('keydown', e => { const k = KEYS[e.code]; if (k && mode === 'play') { e.preventDefault(); if (!e.repeat) press(k); } if (e.repeat) return; if (e.code === 'Escape' || e.code === 'KeyP') pause(mode === 'play'); if (e.code === 'KeyM') mute(); if (e.code === 'Enter' && !e.target.closest('button')) ({ title: start, dead: revive, pause: () => pause(false), won: restart })[mode]?.(); });
addEventListener('keyup', e => held.delete(KEYS[e.code])); addEventListener('blur', () => { held.clear(); if (mode === 'play' && !debug) pause(true); });
$('game').addEventListener('pointerdown', e => { if (e.pointerType === 'mouse' && mode === 'play') press(e.button === 2 ? 'fire' : 'sword'); }); addEventListener('pointerup', e => { if (e.pointerType === 'mouse') { held.delete('sword'); held.delete('fire'); } }); addEventListener('contextmenu', e => e.preventDefault());
for (const b of document.querySelectorAll('[data-k]')) { b.addEventListener('pointerdown', e => { e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch {} press(b.dataset.k); }); for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(n, () => held.delete(b.dataset.k)); }
if (matchMedia('(pointer: coarse)').matches) document.body.classList.add('touch');

// ——— Экраны ———
const show = id => { for (const s of document.querySelectorAll('.screen')) s.hidden = s.id !== id; $('hud').hidden = id === 'title'; document.body.dataset.mode = mode; };
const fmt = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`; let best; try { best = +localStorage.getItem('blackspine-best') || 0; } catch { best = 0; } if (best) $('best').textContent = `Лучшее время: ${fmt(best)}`;
function start() { initAudio(); mode = 'play'; show(); fade = 1; held.clear(); banner(0); toast('Доберитесь до портала на крыше. Ключ к нему — на четвёртом этаже.', 6); }
function restart() { state = createWorld(); for (const m of [spiders, items, shots]) { for (const v of m.values()) v.dispose ? v.dispose() : scene.remove(v); m.clear(); } tower.pots.forEach(p => p.visible = true); hero.chain = null; hero.pose = null; for (const w of webs) { w.visible = true; Object.assign(w.userData, {}); } cam.x = -6; cam.y = 4; start(); }
function pause(on) { if (on ? mode !== 'play' : mode !== 'pause') return; mode = on ? 'pause' : 'play'; held.clear(); show(on ? 'pause' : undefined); suspend(on); }
function revive() { respawn(state); syncEnemies(true); mode = 'play'; fade = 1; hero.chain = null; hero.pose = null; held.clear(); show(); }
function mute() { const m = toggleMute(); $('mute').textContent = m ? 'Звук: выкл' : 'Звук: вкл'; }
$('start').onclick = start; $('resume').onclick = () => pause(false); $('restart').onclick = $('again').onclick = restart; $('revive').onclick = revive; $('mute').onclick = mute; $('pauseBtn').onclick = () => pause(true);
let toastT = 0; function toast(text, t = 4) { $('toast').textContent = text; $('toast').classList.add('on'); toastT = t; }
function banner(k) { const b = $('banner'); b.innerHTML = `<small>Этаж ${k + 1}</small>${NAMES[k]}`; b.classList.remove('on'); void b.offsetWidth; b.classList.add('on'); }

// ——— События правил: звук, частицы, тряска ———
const burst = (n, f) => { for (let i = 0; i < n; i++) f(Math.random() * Math.PI * 2, Math.random()); };
const sparks = (x, y, n, color, sp = 6, up = 2) => burst(n, (a, r) => shine.add({ x, y, z: 0.3, vx: Math.cos(a) * sp * r, vy: Math.sin(a) * sp * r + up, vz: (Math.random() - 0.3) * 3, life: 0.3 + r * 0.5, size: 0.05 + r * 0.09, color, gravity: 11, drag: 1.5 }));
const dust = (x, y, n, s = 1, color = [0.42, 0.44, 0.52]) => burst(n, (a, r) => glow.add({ x: x + (r - 0.5) * s, y: y + 0.1, z: Math.random() - 0.3, vx: Math.cos(a) * 2 * s * r, vy: r * 1.1, life: 0.5 + r * 0.7, size: 0.25 + r * 0.3, grow: 0.8, color, alpha: 0.28, drag: 2.5 }));
const goo = (x, y, n, dir = 0) => burst(n, (a, r) => glow.add({ x, y, z: 0.35, vx: Math.cos(a) * 4 * r + dir * 4 * r, vy: Math.sin(a) * 4 * r + 2.5, vz: Math.random() * 2, life: 0.6 + r * 0.7, size: 0.07 + r * 0.13, color: [0.32, 0.01, 0.06], gravity: 15, alpha: 0.95, floor: floorY(state.player.floor) + 0.03 }));
const silk = (x, y, n) => burst(n, (a, r) => glow.add({ x: x + (Math.random() - 0.5) * 2, y: y + (Math.random() - 0.5) * 4, z: Math.random() - 0.4, vx: Math.cos(a) * 1.6, vy: -0.4 - r, life: 1 + r * 1.4, size: 0.05 + r * 0.06, color: [0.72, 0.78, 0.9], alpha: 0.7, drag: 1.4, gravity: 0.6 }));
const lightAt = (x, y, color, power) => { fxLight.position.set(x, y, 1.6); fxLight.color.set(color); flash = power; };
const ON = {
  say: e => toast(e.text), floor: e => banner(e.floor),
  hit: e => { goo(e.x, e.y, 12, e.dir); sparks(e.x, e.y, 9, [2.4, 1.6, 0.9]); stop = Math.max(stop, e.heavy ? 0.1 : 0.055); shake = Math.max(shake, e.heavy ? 0.28 : 0.14); lightAt(e.x, e.y, 0xffc890, 14); },
  kill: e => { goo(e.x, e.y, e.kind === 'ling' ? 14 : 46); dust(e.x, e.y - 0.5, 14, 2 * e.scale); stop = e.kind === 'queen' ? 0.35 : 0.13; shake = e.kind === 'queen' ? 1 : 0.35; if (e.kind === 'queen') { sparks(e.x, e.y + 1, 120, [2.2, 0.6, 3], 12, 5); lightAt(e.x, e.y + 1, 0xc050ff, 90); } },
  hurt: e => { hurt = 1; shake = 0.5; stop = 0.09; sparks(e.x, e.y, 14, [2.5, 0.3, 0.2]); }, death: () => { mode = 'dying'; setTimeout(() => { if (mode !== 'dying') return; mode = 'dead'; show('dead'); }, 1500); },
  land: e => { dust(e.x, e.y, e.hard ? 14 : 6); if (e.hard) shake = 0.2; }, step: e => dust(e.x, e.y, 2, 0.4), jump: e => dust(e.x, e.y, 5, 0.6), roll: e => dust(e.x, e.y, 9, 0.9),
  slam: e => { dust(e.x, e.y, 34 * e.scale + 6, 5 * e.scale); shake = Math.max(shake, 0.75 * e.scale); }, roar: () => { shake = 0.55; }, wake: e => { if (e.kind === 'queen') { shake = 0.6; toast('Королева Чёрного Шипа пробудилась', 4); } },
  cut: e => { silk(e.x, e.y, 60); webs[e.i].userData.cut.value = 0.001; }, burnt: e => { burst(50, (a, r) => shine.add({ x: e.x + (Math.random() - 0.5) * 2.4, y: e.y + Math.random() * 4 - 1.2, z: Math.random() - 0.4, vx: Math.cos(a), vy: 1 + r * 2.5, life: 0.8 + r * 1.3, size: 0.04 + r * 0.08, color: [3, 1.1, 0.25], drag: 0.7 })); },
  ignite: e => sparks(e.x, e.y, 14, [3, 1.2, 0.3]), pot: e => { burst(16, (a, r) => glow.add({ x: e.x, y: e.y, z: 0.2, vx: Math.cos(a) * 3.5 * r, vy: Math.sin(a) * 3 + 2, vz: Math.random() * 2, life: 0.9, size: 0.08 + r * 0.14, color: [0.45, 0.22, 0.12], alpha: 1, gravity: 14, floor: floorY(state.player.floor) + 0.04 })); shake = 0.1; },
  pickup: e => { const c = { coin: [2.4, 1.6, 0.4], crystal: [0.5, 1.4, 3], heart: [3, 0.4, 0.5], key: [3, 2, 0.6] }[e.kind]; sparks(e.x, e.y, e.kind === 'coin' ? 8 : 34, c, e.kind === 'coin' ? 3 : 6); if (e.kind !== 'coin') lightAt(e.x, e.y, new THREE.Color(...c), 22); },
  chest: e => { sparks(e.x, e.y, 46, [3, 1.9, 0.5], 5, 5); lightAt(e.x, e.y, 0xffb040, 40); }, portal: e => { sparks(e.x, e.y, 70, [1.5, 0.7, 3.2], 7, 1); lightAt(e.x, e.y, 0x9a60ff, 60); if (e.arrive) { fade = 0.9; hero.chain = null; cam.x = e.x; cam.y = e.y + 1.5; } },
  spit: e => silk(e.x, e.y, 10), splat: e => burst(14, (a, r) => glow.add({ x: e.x, y: e.y, z: 0.2, vx: Math.cos(a) * 3 * r, vy: Math.sin(a) * 3 * r, life: 0.5, size: 0.12 + r * 0.16, color: [0.75, 0.7, 0.9], alpha: 0.8, gravity: 6 })),
  respawn: e => { sparks(e.x, e.y + 1, 50, [0.7, 1.4, 3], 5, 2); lightAt(e.x, e.y + 1, 0x60a0ff, 40); cam.x = e.x; cam.y = e.y + 2.7; },
  win: e => { mode = 'won'; sparks(e.x, e.y, 140, [3, 1.8, 0.6], 10, 3); lightAt(e.x, e.y, 0xffb050, 120); if (!best || state.time < best) { best = state.time; try { localStorage.setItem('blackspine-best', best); } catch {} } $('stats').innerHTML = [['Время', fmt(state.time)], ['Монеты', state.coins], ['Кристаллы', `${state.crystals} / 4`], ['Убито пауков', state.kills], ['Гибелей', state.deaths]].map(([a, b]) => `<div><b>${b}</b>${a}</div>`).join(''); setTimeout(() => show('won'), 1300); }
};

function syncEnemies(reset) {
  if (reset) { for (const s of spiders.values()) s.dispose(); spiders.clear(); }
  for (const e of state.enemies) if (!spiders.has(e) && !(e.hp <= 0 && e.dead > 3)) { const s = new Spider(scene, e); if (gfx.lite) dress(s.root, true); spiders.set(e, s); }
}

function syncScene(dt) {
  const p = state.player, dark = p.floor === DARK_FLOOR && !(p.climb && p.y < floorY(DARK_FLOOR) - 1);
  hero.update(state, dt, time); hero.group.updateMatrixWorld(true);
  const tip = hero.tip.getWorldPosition(new THREE.Vector3()), mid = hero.mid.getWorldPosition(new THREE.Vector3()), life = p.combo === 3 ? 0.46 : 0.36, u = 1 - p.attack / life; trail.color.value.set(p.combo === 3 ? 0xffb060 : 0x9cc4ff); trail.update(mid, tip, p.attack > 0 && u > 0.2 && u < 0.75, dt);

  syncEnemies(); for (const [e, s] of spiders) { const vis = Math.abs(e.floor - p.floor) <= 1 || Math.abs(e.y - cam.y) < 9; s.root.visible = vis; if (vis) s.update(dt, time); else if (s.thread) s.thread.visible = false; if (e.hp <= 0 && e.dead > 3.5) { s.dispose(); spiders.delete(e); } if (e.burning && Math.random() < dt * 40) shine.add({ x: e.x + Math.random() * 2 - 1, y: e.y + Math.random(), z: 0.4, vy: 2.5, life: 0.6, size: 0.12, color: [3, 1, 0.2] }); }

  for (const i of state.items) { let m = items.get(i); if (i.taken) { if (m) { scene.remove(m); items.delete(i); } continue; } if (!m) { m = itemMesh(i.kind, tower.mats); if (gfx.lite) dress(m, true); scene.add(m); items.set(i, m); } m.visible = Math.abs(i.y - cam.y) < 9; m.position.set(i.x, i.y + (i.loose ? 0 : Math.sin(time * 2.4 + i.x) * 0.08), 0.1); m.userData.spin.rotation.y = time * (i.kind === 'heart' ? 1.4 : 2.4) + i.x; }
  for (const b of state.shots) if (!shots.has(b)) { const m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.24, 1), new THREE.MeshStandardMaterial({ color: 0xe8e0ff, emissive: 0x6a40a0, emissiveIntensity: 1 })); m.add(glowSprite(0xb070ff, 1.4, 0.5)); if (gfx.lite) dress(m, true); scene.add(m); shots.set(b, m); }
  for (const [b, m] of shots) { if (!state.shots.includes(b)) { scene.remove(m); shots.delete(b); continue; } m.position.set(b.x, b.y, 0.1); m.rotation.x = m.rotation.y = b.t * 9; if (Math.random() < 0.5) glow.add({ x: b.x, y: b.y, life: 0.4, size: 0.18, color: [0.7, 0.65, 0.9], alpha: 0.4 }); }

  let burning = 0;
  state.webs.forEach((w, i) => {
    const m = webs[i], U = m.userData, on = w.alive && w.burn > 0; m.visible = Math.abs(w.floor - p.floor) <= 1 && (w.alive || w.gone < 0.7);
    U.burn.value = w.alive ? w.burn / BURN_TIME : w.cut ? U.burn.value : 1; U.cut.value = w.cut ? Math.min(1, w.gone * 1.7) : 0; if (!w.alive && !w.cut) m.visible = false;
    U.shake.value = damp(U.shake.value, p.trapped && Math.abs(p.x - w.x) < 1.6 && w.floor === p.floor ? 1 : 0, 8, dt);
    const near = p.torch && w.floor === p.floor ? clamp(1 - Math.abs(p.x - w.x) / 7, 0, 1) : 0; U.warm.value = damp(U.warm.value, near * 0.8, 6, dt); U.light.value = damp(U.light.value, (w.floor === DARK_FLOOR ? 0.05 : 0.62) + near * 0.8, 6, dt);
    webFires[i].forEach((f, j) => { f.visible = on && m.visible; const b = U.burn.value; f.position.set(w.x + (j - 1.5) * 0.7, floorY(w.floor) + clamp((b * 1.15 - 0.335) * 13 + (j % 2) * 0.6 - 0.2, 0, 5.4), 0.3 + j * 0.05); f.scale.set(1, 1.3 + Math.sin(time * 9 + j) * 0.2, 1); });
    if (on && m.visible) { burning = 1; if (Math.random() < dt * 60) shine.add({ x: w.x + Math.random() * 2.4 - 1.2, y: floorY(w.floor) + U.burn.value * 5, z: 0.4, vx: Math.random() - 0.5, vy: 1.5 + Math.random() * 2, life: 1, size: 0.05 + Math.random() * 0.06, color: [3, 1.1, 0.25] }); }
  });

  // Реквизит
  for (const s of tower.spikes) { const a = spikeState(s.x, state.time); s.m.position.y = damp(s.m.position.y, s.y - 0.8 + a * 0.8, a === 1 ? 40 : 12, dt); }
  for (const b of tower.blades) b.g.rotation.z = bladeAngle(b.x, state.time);
  state.pots.forEach((q, i) => tower.pots[i].visible = q.alive); state.chests.forEach((c, i) => { const m = tower.chests[i]; m.lid.rotation.x = damp(m.lid.rotation.x, c.open ? -1.9 : 0, 7, dt); m.glow.material.opacity = damp(m.glow.material.opacity, c.open ? 0.5 : 0.1, 4, dt); });
  for (const b of tower.banners) { const a = b.m.geometry.attributes.position; for (let i = 0; i < a.count; i++) { const y = b.base[i * 3 + 1], k = (1.85 - y) / 3.7; a.setX(i, b.base[i * 3] + Math.sin(time * 1.6 + k * 3) * k * b.wind); a.setZ(i, Math.sin(time * 2.2 + b.base[i * 3] * 3 + k * 5) * k * b.wind * 0.8); } a.needsUpdate = true; b.m.geometry.computeVertexNormals(); }
  const queen = state.enemies.find(e => e.kind === 'queen'), sealed = queen.hp > 0 || !state.key; for (const q of tower.portals) { const k = q.exit && sealed ? -0.2 : 1; q.s.material.uniforms.power.value = damp(q.s.material.uniforms.power.value, k, 2, dt); q.gl.material.opacity = (0.28 + Math.sin(time * 2) * 0.05) * (k > 0 ? 1 : 0.3); if (k > 0 && Math.abs(q.floor - p.floor) < 2 && Math.random() < dt * 14) { const a = Math.random() * 6.28; shine.add({ x: q.x + Math.cos(a) * 0.9, y: q.y + Math.sin(a) * 1.6, z: -2.3, vx: -Math.cos(a) * 0.5, vy: 0.6, vz: 0.8, life: 1.6, size: 0.07, color: q.exit ? [3, 1.7, 0.5] : [1.5, 0.7, 3] }); } }

  // Свет: ближайшие источники плавно передают друг другу лампы
  const want = tower.torches.map(t => ({ t, d: Math.abs(t.x - cam.x) + Math.abs(t.y - p.y - 1) * 1.8 + (t.floor === p.floor ? 0 : 3) })).sort((a, b) => a.d - b.d).slice(0, gfx.torches).map(o => o.t);
  for (const l of pool) { if (!l.l.visible) continue; const keep = want.includes(l.src); if (!keep && l.k < 0.03) { l.src = want.find(t => !pool.some(o => o.src === t)) || null; if (l.src) { l.l.position.set(l.src.x, l.src.y, l.src.z); l.l.color.set(l.src.color || 0xff9a4a); } } l.k = damp(l.k, keep ? 1 : 0, 7, dt); const n = l.src ? l.src.x * 3 : 0; l.l.intensity = l.k * (l.src?.portal ? 26 : 34) * (gfx.lite ? 1.6 : 1) * (0.88 + 0.08 * Math.sin(time * 11 + n) + 0.06 * Math.sin(time * 23.7 + n * 2)); }
  for (const t of tower.torches) if (!t.portal && Math.abs(t.floor - p.floor) < 2 && Math.random() < dt * 4) shine.add({ x: t.x, y: t.y, z: t.z - 0.4, vx: Math.random() * 0.6 - 0.3, vy: 1.2 + Math.random(), life: 1.3, size: 0.035 + Math.random() * 0.04, color: [3, 1.1, 0.25] });
  const F = hero.flameHolder.position, tl = hero.flameScale; heroLight.position.set(F.x, F.y + 0.25, F.z + 0.75); heroLight.intensity = tl * (dark ? 46 : 30) * (0.9 + 0.07 * Math.sin(time * 13) + 0.05 * Math.sin(time * 29)); heroLight.castShadow = gfx.heroShadow && tl > 0.05; if (p.torch && Math.random() < dt * 26) shine.add({ x: F.x, y: F.y + 0.2, z: F.z, vx: -p.vx * 0.05 + Math.random() - 0.5, vy: 1.4 + Math.random() * 1.4, life: 0.9, size: 0.04 + Math.random() * 0.05, color: [3, 1.1, 0.25] });
  if (burning) { const w = state.webs.find(w => w.alive && w.burn > 0); fxLight.position.set(w.x, floorY(w.floor) + 2, 1.4); fxLight.color.set(0xff7a28); flash = Math.max(flash, 34); } flash = damp(flash, 0, 7, dt); fxLight.intensity = flash;
  const k = 3 * dt; grade.uniforms.dark.value = lerp(grade.uniforms.dark.value, dark ? 1 : 0, k); const D = grade.uniforms.dark.value, roof = p.floor === FLOORS - 1 ? 1 : 0; hemi.intensity = lerp(0.8 + roof * 0.35, 0.035, D); moon.intensity = lerp(1.25 + roof * 0.9, 0.03, D); scene.environmentIntensity = lerp(0.17, 0.01, D);
  setFire(Math.max(p.torch ? 0.5 : 0, burning)); hero.mat.emissiveIntensity = lerp(0.42, 0.05, D); hero.farMat.emissiveIntensity = lerp(0.22, 0.02, D); for (const s of spiders.values()) if (s.e.floor === DARK_FLOOR) { s.mat.emissiveIntensity = lerp(0.5, 0.06, D); s.far.emissiveIntensity = lerp(0.2, 0.02, D); }
  if (Math.random() < dt * 14) glow.add({ x: cam.x + Math.random() * 20 - 10, y: cam.y + Math.random() * 9 - 4.5, z: Math.random() * 4 - 2.5, vx: Math.random() * 0.3 - 0.15, vy: Math.random() * 0.16 - 0.04, life: 6, size: 0.035 + Math.random() * 0.03, color: [0.75, 0.7, 0.6], alpha: D > 0.5 ? 0.05 : 0.32 });
  glow.update(dt); shine.update(dt); if (!gfx.post) syncBlobs();
}

function moveCamera(dt) {
  const p = state.player, portrait = camera.aspect < 1.1, boss = p.floor === FLOORS - 1 && state.enemies.some(e => e.kind === 'queen' && e.hp > 0 && e.state !== 'sleep');
  cam.zoom = damp(cam.zoom, boss ? 1.18 : p.climb ? 1.08 : 1, 1.6, dt); const dist = (portrait ? 21 : 17.2) * cam.zoom, half = Math.tan(camera.fov * Math.PI / 360) * dist * camera.aspect, edge = Math.max(0, 14.6 - half);
  cam.look = damp(cam.look, p.facing * 1.5 + p.vx * 0.12, 1.8, dt); const ty = p.climb ? p.y + 1.7 : Math.max(floorY(p.floor), p.y - 1) + 2.75;
  cam.x = damp(cam.x, clamp(p.x + cam.look, -edge, edge), 4.5, dt); cam.y = damp(cam.y, ty, p.ground || p.climb ? 5 : 2.6, dt); if (p.y < cam.y - 4.5) cam.y = p.y + 4.5;
  shake = damp(shake, 0, 7, dt); const s = calm ? 0 : shake * 0.28, sx = Math.sin(time * 71) * s, sy = Math.sin(time * 87 + 1) * s; camera.position.set(cam.x * 0.93 + sx, cam.y + 1.25 + sy, dist); camera.lookAt(cam.x + sx * 0.5, cam.y - 0.05 + sy * 0.5, 0);
  moon.target.position.set(cam.x * 0.4, cam.y, -1); moon.position.set(cam.x * 0.4 - 11, cam.y + 12, 25); const Sy = tower.sky, h = 62; Sy.scale.set(h, h, 1); const rise = cam.y / (FLOORS * FH); Sy.position.set(cam.x * 0.75 - 22 + 10, cam.y + 22 - rise * 22 - 6, -46);
  for (let i = 0; i < FLOORS; i++) tower.floors[i].group.visible = Math.abs(floorY(i) + 3 - cam.y) < 11;
}

let shown = {};
function hud() {
  const p = state.player, set = (k, v, f) => { if (shown[k] !== v) { shown[k] = v; f(v); } };
  set('hp', p.hp, v => $('hearts').innerHTML = Array.from({ length: MAX_HP }, (_, i) => `<svg viewBox="0 0 24 22" class="${i < v ? '' : 'off'}"><path d="M12 21C5 15 1 11 1 6.5A5.5 5.5 0 0 1 12 4a5.5 5.5 0 0 1 11 2.500C23 11 19 15 12 21z"/></svg>`).join('')); $('hearts').setAttribute('aria-label', `Здоровье ${p.hp} из ${MAX_HP}`);
  set('coins', state.coins, v => $('coins').textContent = v); set('cr', state.crystals, v => $('crystals').textContent = v); set('key', state.key, v => $('key').classList.toggle('off', !v)); set('fl', p.floor, v => $('floor').innerHTML = `${NAMES[v]}<small>этаж ${v + 1} из ${FLOORS}</small>`);
  set('pr', mode === 'play' ? state.prompt : '', v => { $('prompt').textContent = v; $('prompt').classList.toggle('on', !!v); });
  const q = state.enemies.find(e => e.kind === 'queen'), on = q.hp > 0 && q.state !== 'sleep' && p.floor === q.floor; set('boss', on, v => $('boss').classList.toggle('on', v)); if (on) $('bossbar').style.width = `${q.hp / q.maxHp * 100}%`;
}

let last = 0, acc = 0; const debug = location.hash === '#debug';
function tick(dt) {
  time += dt; clock.value = time; let g = dt; if (stop > 0) { stop -= dt; g = dt * 0.06; }
  if (mode === 'play' || mode === 'dying' || mode === 'won') {
    const input = {}; for (const k of held) input[k] = true; for (const k of taps) input[k] = true;
    acc = Math.min(acc + g, 0.1); while (acc >= 1 / 120) { acc -= 1 / 120; update(state, input, 1 / 120); taps.clear(); for (const e of [...state.events]) { ON[e.type]?.(e); play(e); } state.events.length = 0; if (stop > 0) { acc = 0; break; } }
    syncScene(g); moveCamera(dt);
    const alarm = state.enemies.some(e => e.hp > 0 && e.floor === state.player.floor && e.state !== 'sleep' && mode === 'play'); dangerT = damp(dangerT, alarm ? 1 : 0, alarm ? 4 : 0.6, dt); mood.danger = dangerT;
    if (toastT > 0 && (toastT -= dt) <= 0) $('toast').classList.remove('on'); hud();
  } else if (mode === 'dead') { syncScene(dt * 0.4); moveCamera(dt); }
  hurt = damp(hurt, 0, 4, dt); fade = damp(fade, mode === 'dead' ? 0.45 : 0, 3.5, dt); grade.uniforms.hurt.value = hurt; grade.uniforms.fade.value = fade; draw();
}
function loop(now) {
  requestAnimationFrame(loop); const real = (now - last) / 1000; last = now; if (document.hidden || real <= 0) return; if (mode === 'title' || mode === 'pause') return watch.idle(real);
  if (watch.frame(real)) tooSlow();
  tick(Math.min(real, 0.05));
}

(async () => {
  await loadAssets(v => { $('bar').style.width = `${v * 100}%`; });
  tower = buildTower(scene); glow = new Particles(scene, 700, false); shine = new Particles(scene, 900, true); hero = new Hero(scene); trail = new Trail(scene);
  state.webs.forEach(w => { const m = webMesh(); m.position.set(w.x, floorY(w.floor), 0); scene.add(m); webs.push(m); webFires.push([0, 1, 2, 3].map(() => { const f = flame(1.3); f.visible = false; scene.add(f); return f; })); });
  for (let i = 0; i < 10; i++) { const b = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: tex.glow, color: 0, transparent: true, depthWrite: false })); b.rotation.x = -Math.PI / 2; b.visible = false; b.renderOrder = 1; scene.add(b); blobs.push(b); }
  for (const t of tower.torches) if (!t.portal) { const h = glowSprite(0xff7020, 5.5, 0.42); h.position.set(t.x, t.y, t.z - 0.3); h.visible = false; tower.floors[t.floor].group.add(h); halos.push(h); }   // свечение для низкой графики
  applyTier('low'); syncScene(0.016); moveCamera(1); addEventListener('resize', resize);
  $('load').textContent = 'Подбираю графику…'; await new Promise(r => setTimeout(r, 60)); setChoice(choice); tick(0.016); syncScene(0.016); draw();
  $('loading').hidden = true; $('start').hidden = false; $('start').focus(); requestAnimationFrame(loop);
  if (debug) window.__game = { setChoice, measure, tooSlow, get gfx() { return { tier: tierName, choice, quality, base: watch.base }; }, scene, camera, composer, bloom, target, get state() { return state; }, get mode() { return mode; }, start, revive, held, press, tick, THREE, renderer, cam, hero, setMode: m => mode = m };
})().catch(e => { $('load').textContent = 'Не удалось запустить игру: ' + e.message; console.error(e); });
