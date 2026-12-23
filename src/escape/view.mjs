// Этажи «Побега»: собираются на ходу из камня и рисованных комнат большой башни, пройденные удаляются.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { tex } from '../assets.mjs';
import { box, stone, finish, place, between, makeMats } from '../tower.mjs';
import { flame, glowSprite, webMesh } from '../fx.mjs';
import { dress } from '../lite.mjs';
import { FH, SLAB, HALF, END, CRATE, floorY, dirOf } from './sim.mjs';

const BACK = -4, FRONT = 1.7, ROOMS = [['entry', 0.785], ['stone', 0.8], ['garden', 0.715], ['vault', 0.785], ['ritual', 0.773], ['prison', 0.762]];
export let mats; const rooms = {};
export function initView() {
  mats = makeMats();
  for (const [n] of ROOMS) rooms[n] = new THREE.MeshStandardMaterial({ map: tex[n], emissiveMap: tex[n], emissive: 0xffffff, emissiveIntensity: 0.5, roughness: 0.85, color: 0xd8d8e0 });
  mats.shade = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false });
}
function label(text) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 96; const g = c.getContext('2d'); g.font = '60px Forum, Georgia, serif'; g.textAlign = 'center'; g.fillStyle = '#ffd592'; g.shadowColor = '#000'; g.shadowBlur = 10; g.fillText(text, 256, 66);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
export class Floor {
  constructor(scene, f, above, record) {
    const k = f.k, y = floorY(k), group = this.group = new THREE.Group(), dir = dirOf(k); this.scene = scene; this.own = []; this.f = f; this.torches = []; this.webs = new Map();
    const parts = { wall: [], floor: [], wood: [], iron: [], steel: [] }, add = (m, ...g) => parts[m].push(...g);
    const spans = holes => { let x = -HALF; const r = []; for (const [a, b] of [...holes].sort((p, q) => p[0] - q[0])) { r.push([x, a]); x = b; } r.push([x, HALF]); return r; };
    const slab = (a, b, z0, z1) => { add('wall', box(b - a, SLAB - 0.06, z1 - z0, (a + b) / 2, y - SLAB / 2 - 0.03, (z0 + z1) / 2, 3.4, 0.8)); add('floor', finish(place(new THREE.PlaneGeometry(b - a, z1 - z0), (a + b) / 2, y, (z0 + z1) / 2, -Math.PI / 2), 4.4, 1, k * 0.37)); };
    const hatch = k ? [[-dir * END - 0.75, -dir * END + 0.75]] : [];
    for (const [a, b] of spans(f.gaps)) slab(a, b, -1.15, FRONT); for (const [a, b] of spans([...f.gaps, ...hatch])) slab(a, b, BACK, -1.15); for (const [a, b] of hatch) slab(a, b, BACK, -3.1);
    for (const [a, b] of spans(f.gaps)) for (let x = a; x < b - 0.05;) { const w = Math.min(between(0.7, 1.5), b - x); add('wall', stone(w - 0.05, SLAB + between(-0.04, 0.08), 0.42, x + w / 2, y - SLAB / 2 + 0.02, FRONT, 0.035, between(0.75, 1.15))); x += w; }
    // Задняя стена — случайный кусок рисованной комнаты
    const [room, walk] = ROOMS[(k + (k / 6 | 0)) % ROOMS.length], full = walk * 724 * 26 / 2172, u = 2 * HALF / 26, u0 = between(0.02, 0.98 - u), g = new THREE.PlaneGeometry(2 * HALF, FH), uv = g.attributes.uv;
    for (let i = 0; i < 4; i++) uv.setXY(i, u0 + uv.getX(i) * u, 1 - walk + uv.getY(i) * walk * FH / full);
    const back = new THREE.Mesh(g, rooms[room]); back.position.set(0, y + FH / 2, BACK); group.add(back);
    const sg = new THREE.PlaneGeometry(2 * HALF, FH, 1, 4), col = new Float32Array(40); [0.85, 0.35, 0, 0.1, 0.6].forEach((a, r) => { col[r * 8 + 3] = col[r * 8 + 7] = a; }); sg.setAttribute('color', new THREE.BufferAttribute(col, 4)); const sh = new THREE.Mesh(sg, mats.shade); sh.position.set(0, y + FH / 2, BACK + 0.03); group.add(sh);
    for (const s of [-1, 1]) { add('wall', box(3.6, FH, 5.7, s * (HALF + 1.8), y + FH / 2 - SLAB, -1.15, 3.4, 0.7)); for (let i = 0; i < 7; i++) add('wall', stone(between(0.7, 1.2), 0.72, 0.5, s * (HALF + 0.5 + between(0, 0.25)), y - 0.3 + i * 0.745, FRONT, 0.04, between(0.7, 1.1))); }
    for (const x of [-3.2, 0, 3.2]) if (!above?.gaps.some(([a, b]) => x > a - 0.2 && x < b + 0.2)) add('wood', box(0.3, 0.3, 5.2, x, y + FH - SLAB - 0.18, -1.3, 1.6, 0.6));
    if (!k) add('wall', box(2 * HALF + 7.2, 16, 5.4, 0, -SLAB - 8, -1.2, 3.4, 0.6));   // фундамент
    // Лестница наверх
    const lx = dir * END, h = FH + 0.9; for (const s of [-1, 1]) add('wood', box(0.13, h, 0.13, lx + s * 0.48, y + h / 2, -2.55, 1.2, 1.05)); for (let i = 0.35; i < h - 0.1; i += 0.42) add('wood', finish(place(new THREE.CylinderGeometry(0.05, 0.05, 0.98, 6), lx, y + i, -2.52, 0, 0, Math.PI / 2), 1.2, between(0.9, 1.2)));
    const w = CRATE.w, ch = CRATE.h; for (const x of f.crates) { add('wood', box(w - 0.1, ch - 0.06, 1.2, x, y + ch / 2, 0, 1.5, 0.8)); for (const z of [-0.6, 0.6]) { for (const s of [-1, 1]) add('wood', box(0.15, ch, 0.12, x + s * (w / 2 - 0.08), y + ch / 2, z, 1, 1.2), box(w, 0.15, 0.12, x, y + ch / 2 + s * (ch / 2 - 0.08), z, 1, 1.25)); add('wood', finish(place(new THREE.BoxGeometry(0.13, 1.35, 0.08), x, y + ch / 2, z, 0, 0, 0.85), 1, 1.1)); } }
    for (const x of f.spikes) { add('iron', box(1.5, 0.06, 1.5, x, y + 0.03, 0)); for (const a of [-0.55, -0.18, 0.18, 0.55]) for (const z of [-0.45, 0, 0.45]) add('steel', finish(place(new THREE.ConeGeometry(0.1, 0.75, 6), x + a, y + 0.4, z))); }
    for (let i = 0; i < 9; i++) { const x = between(-5.2, 5.2), s = between(0.07, 0.22); if (f.gaps.some(([a, b]) => x > a - 0.3 && x < b + 0.3) || Math.abs(x + dir * END) < 1) continue; add('wall', finish(place(new THREE.DodecahedronGeometry(s), x, y + s * 0.5, i % 2 ? between(-3.6, -2.7) : between(1.1, 1.5), i, i * 2), 2, between(0.6, 1.1))); }
    // Факел на стене ближе к лестнице: подсказывает, куда бежать
    const tx = dir * 2.9, ty = y + 2.7, tz = BACK + 0.6; add('iron', box(0.09, 0.09, 0.6, tx, ty - 0.3, tz - 0.3), finish(place(new THREE.CylinderGeometry(0.17, 0.08, 0.24, 8, 1, true), tx, ty, tz)));
    const fl = flame(1.05); fl.position.set(tx, ty + 0.05, tz); const halo = glowSprite(0xff7020, 5, 0.42); halo.position.set(tx, ty + 0.4, tz + 0.1); group.add(fl, halo); this.torch = { x: tx, y: ty + 0.5, z: tz + 0.8 };
    for (const [m, list] of Object.entries(parts)) if (list.length) { const mesh = new THREE.Mesh(mergeGeometries(list), mats[m]); group.add(mesh); list.forEach(o => o.dispose()); }
    if (record) { const m = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 0.6), new THREE.MeshBasicMaterial({ map: label('Ваш рекорд'), transparent: true, depthWrite: false })); m.position.set(0, y + 3.7, BACK + 0.3); const line = new THREE.Mesh(new THREE.PlaneGeometry(2 * HALF, 0.07), new THREE.MeshBasicMaterial({ color: 0xffb648 })); line.position.set(0, y - 0.02, FRONT + 0.3); group.add(m, line); }
    group.traverse(o => { if (o.isMesh && o !== fl) this.own.push(o.geometry); });
    for (const q of f.webs) { const m = webMesh(); m.scale.y = 0.75; m.position.set(q.x, y, 0); m.userData.light.value = 0.75; m.children[2].visible = false; group.add(m); m.children.forEach(c => this.own.push(c.geometry)); this.own.push(m.children[0].material); const fires = [0, 1, 2].map(() => { const a = flame(1.3); a.visible = false; group.add(a); return a; }); this.webs.set(q, { m, fires }); }
    dress(group, true); scene.add(group);
  }
  sync(p, dt, time) {
    for (const [w, { m, fires }] of this.webs) {
      const U = m.userData, y = floorY(w.floor); U.burn.value = w.cut ? U.burn.value : Math.min(1, w.burn / 0.9); U.cut.value = w.cut ? Math.min(1, w.gone * 1.7) : 0; m.visible = w.alive || (w.cut && w.gone < 0.6);
      U.shake.value += ((p.trapped === w ? 1 : 0) - U.shake.value) * Math.min(1, dt * 8); U.warm.value += ((p.torch && w.floor === p.floor ? 0.7 : 0) - U.warm.value) * Math.min(1, dt * 6);
      fires.forEach((f, j) => { f.visible = w.alive && w.burn > 0; f.position.set(w.x + (j - 1) * 0.8, y + Math.min(3.6, U.burn.value * 4 + (j % 2) * 0.5), 0.3); f.scale.y = 1.3 + Math.sin(time * 9 + j) * 0.2; });
    }
  }
  dispose() { this.scene.remove(this.group); for (const o of this.own) o.dispose(); }
}
