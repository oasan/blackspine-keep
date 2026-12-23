// Трёхмерная башня: перекрытия, стены, лестницы, реквизит. Рисованные комнаты служат задними стенами.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { tex } from './assets.mjs';
import { FH, SLAB, HALF, FLOORS, DARK_FLOOR, floorY, LADDERS, LEVEL, PORTALS } from './level.mjs';
import { flame, glowSprite, portalSurface, mist, shaft } from './fx.mjs';
import { BLADE } from './sim.mjs';

const BACK = -4, FRONT = 1.7;
const ROOMS = [['entry', 0.785], ['stone', 0.8], ['garden', 0.715], ['vault', 0.785], ['ritual', 0.773], ['crypt', 0.785], ['prison', 0.762]];
const GLOW = [0.5, 0.62, 0.62, 0.5, 0.95, 0.05, 0.6];
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
export const between = (a, b) => a + rnd() * (b - a);

export const place = (g, x, y, z, rx = 0, ry = 0, rz = 0) => g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1)));
// UV по мировым координатам, чтобы кладка не тянулась; tint — цвет вершин
export function finish(g, tile = 3.4, tint = 1, shift = 0) {
  g = g.index ? g.toNonIndexed() : g; const p = g.attributes.position, n = g.attributes.normal, uv = new Float32Array(p.count * 2), c = new Float32Array(p.count * 3).fill(tint);
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i)), x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const [u, v] = ay > ax && ay > az ? [x, z] : ax > az ? [z, y] : [x, y]; uv[i * 2] = u / tile + shift; uv[i * 2 + 1] = v / tile + shift * 0.7;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g;
}
export const box = (w, h, d, x, y, z, tile, tint, shift) => finish(place(new THREE.BoxGeometry(w, h, d), x, y, z), tile, tint, shift);
export function stone(w, h, d, x, y, z, rough = 0.05, tint = 1) {      // камень с неровными гранями
  const g = new THREE.BoxGeometry(w, h, d, 2, 2, 1), p = g.attributes.position, seen = new Map();
  for (let i = 0; i < p.count; i++) {
    const k = [p.getX(i), p.getY(i), p.getZ(i)].map(v => v.toFixed(3)).join(); if (!seen.has(k)) seen.set(k, [between(-rough, rough), between(-rough, rough), between(-rough, rough)]);
    const [a, b, c] = seen.get(k), edge = Math.abs(p.getX(i)) > w * 0.4 && Math.abs(p.getY(i)) > h * 0.4 ? 0.9 : 1; p.setXYZ(i, p.getX(i) * edge + a, p.getY(i) * edge + b, p.getZ(i) + c);
  }
  g.computeVertexNormals(); return finish(place(g, x, y, z), 3.4, tint, rnd());
}

export function makeMats() {
  return {
    wall: new THREE.MeshStandardMaterial({ map: tex.wall, bumpMap: tex.wall, bumpScale: 3, roughness: 0.92, vertexColors: true, color: 0xb9bfd0 }),
    floor: new THREE.MeshStandardMaterial({ map: tex.floor, bumpMap: tex.floor, bumpScale: 3, roughness: 0.62, metalness: 0.05, vertexColors: true, color: 0xd8dcea }),
    wood: new THREE.MeshStandardMaterial({ map: tex.wood, bumpMap: tex.wood, bumpScale: 2, roughness: 0.85, vertexColors: true, color: 0xe8c9a8 }),
    iron: new THREE.MeshStandardMaterial({ color: 0x4c5058, roughness: 0.5, metalness: 0.75, vertexColors: true }),
    steel: new THREE.MeshStandardMaterial({ color: 0xb4bcc8, roughness: 0.3, metalness: 0.9, vertexColors: true }),
    gold: new THREE.MeshStandardMaterial({ color: 0xffc04a, roughness: 0.3, metalness: 0.85, emissive: 0x6a3c00, emissiveIntensity: 0.8 }),
    clay: new THREE.MeshStandardMaterial({ color: 0x9a5a3a, roughness: 0.8 }),
    dark: new THREE.MeshBasicMaterial({ color: 0x03050a })
  };
}

export function buildTower(scene) {
  const mats = makeMats();
  const t = { mats, floors: [], torches: [], portals: [], blades: [], spikes: [], chests: [], pots: [], banners: [], sky: null };

  for (let k = 0; k < FLOORS; k++) {
    const y = floorY(k), f = LEVEL[k], roof = k === FLOORS - 1, group = new THREE.Group(); scene.add(group);
    const parts = { wall: [], floor: [], wood: [], iron: [], steel: [] }, add = (m, ...g) => parts[m].push(...g);

    // Перекрытие с проломами и люком лестницы
    const cuts = f.gaps.map(([a, b]) => [a, b]);
    const spans = holes => { let x = -HALF, r = []; for (const [a, b] of [...holes].sort((p, q) => p[0] - q[0])) { r.push([x, a]); x = b; } r.push([x, HALF]); return r; };
    const slab = (a, b, z0, z1) => {
      add('wall', box(b - a, SLAB - 0.06, z1 - z0, (a + b) / 2, y - SLAB / 2 - 0.03, (z0 + z1) / 2, 3.4, 0.8));
      const top = finish(place(new THREE.PlaneGeometry(b - a, z1 - z0), (a + b) / 2, y, (z0 + z1) / 2, -Math.PI / 2), 4.4, 1, k * 0.37); add('floor', top);
    };
    const hatch = k > 0 ? [[LADDERS[k - 1] - 0.75, LADDERS[k - 1] + 0.75]] : [];
    for (const [a, b] of spans(cuts)) slab(a, b, -1.15, FRONT);
    for (const [a, b] of spans([...cuts, ...hatch])) slab(a, b, BACK, -1.15);
    for (const [a, b] of hatch) slab(a, b, BACK, -3.1);
    // Кромка из отдельных камней
    for (const [a, b] of spans(cuts)) for (let x = a; x < b - 0.05;) {
      const w = Math.min(between(0.7, 1.5), b - x); const h = SLAB + between(-0.04, 0.1);
      add('wall', stone(w - 0.05, h, 0.42, x + w / 2, y - SLAB / 2 + 0.03, FRONT + between(-0.06, 0.08), 0.035, between(0.75, 1.15))); x += w;
    }
    for (const [a, b] of cuts) for (const [x, s] of [[a, 1], [b, -1]]) for (let i = 0; i < 6; i++) add('wall', stone(between(0.3, 0.7), between(0.2, 0.4), between(0.4, 0.8), x + s * between(-0.05, 0.15), y - between(0.2, 0.6), BACK + 0.6 + i * 0.95, 0.08, 0.9));

    // Стены
    if (!roof) {
      const [room, walk] = ROOMS[k], h = walk * 724 * (2 * HALF / 2172), view = tex[room].clone(); view.needsUpdate = true;
      const g = new THREE.PlaneGeometry(2 * HALF, h); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - walk + uv.getY(i) * walk);
      const back = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: view, bumpMap: view, bumpScale: 5, emissiveMap: view, emissive: 0xffffff, emissiveIntensity: GLOW[k], roughness: 0.85, color: k === DARK_FLOOR ? 0xffffff : 0xd8d8e0 }));
      back.position.set(0, y + h / 2, BACK); back.receiveShadow = true; group.add(back); t.floors[k] = { back };
      const shade = new THREE.PlaneGeometry(2 * HALF, 6.4, 1, 6), n = shade.attributes.position.count, col = new Float32Array(n * 4);
      [0.88, 0.5, 0.08, 0, 0, 0.12, 0.62].forEach((a, r) => { for (let i = 0; i < 2; i++) col[(r * 2 + i) * 4 + 3] = a; }); shade.setAttribute('color', new THREE.BufferAttribute(col, 4));
      const sh = new THREE.Mesh(shade, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false })); sh.position.set(0, y + 3.1, BACK + 0.03); group.add(sh);
      for (let x = -11.2; x < 12; x += 3.2) { add('wood', box(0.34, 0.36, 5.4, x, y + FH - SLAB - 0.2, -1.3, 1.6, 0.6)); add('wood', box(0.26, 0.9, 0.26, x, y + FH - SLAB - 0.75, BACK + 0.2, 1.6, 0.55)); }
      for (const s of [-1, 1]) {
        add('wall', box(1.6, FH, 5.7, s * (HALF + 0.8), y + FH / 2 - SLAB, -1.15, 3.4, 0.8));
        for (let i = 0; i < 9; i++) add('wall', stone(between(0.7, 1.3), 0.76, 0.5, s * (HALF + 0.5 + between(0, 0.3)), y - 0.35 + i * 0.78, FRONT + between(-0.05, 0.12), 0.04, between(0.7, 1.1)));
        add('wall', stone(1.1, FH, 1.1, s * (HALF + 1.9), y + FH / 2 - SLAB, 0.4, 0.05, 0.6));
      }
    } else {
      for (let x = -13.6; x <= 13.7; x += 1.7) { add('wall', stone(1.7, 1, 0.7, x, y + 0.5, BACK, 0.05, 0.75)); if (Math.round(x * 10) % 3) add('wall', stone(1.05, between(0.6, 1.1), 0.7, x, y + 1.4, BACK, 0.06, 0.8)); }
      for (const s of [-1, 1]) for (let i = 0; i < 4 + (s > 0 ? 4 : 2); i++) add('wall', stone(1.5, 0.8, 1.5, s * 13.6, y + 0.4 + i * 0.78, -2.6, 0.06, 0.8));
      for (const [x, n] of [[-7.6, 7], [6.4, 8], [-1, 4]]) { for (let i = 0; i < n; i++) add('wall', stone(0.95, 0.72, 0.9, x + between(-0.03, 0.03), y + 0.36 + i * 0.7, -3.1, 0.06, 0.85)); add('wall', stone(1.35, 0.3, 1.3, x, y + 0.15, -3.1, 0.04)); }
    }

    // Факелы на пилястрах
    for (const x of f.torches) {
      if (!roof) { add('wall', box(1, 5.7, 0.5, x, y + 2.85, BACK + 0.2, 3.4, 0.85), box(1.3, 0.5, 0.75, x, y + 0.25, BACK + 0.3, 3.4, 1), box(1.3, 0.35, 0.75, x, y + 5.5, BACK + 0.3, 3.4, 1)); }
      const ty = y + (roof ? 1.5 : 2.9), tz = roof ? -2.4 : BACK + 0.85;
      if (roof) for (let i = 0; i < 3; i++) add('iron', finish(place(new THREE.CylinderGeometry(0.035, 0.05, 1.7, 5), x + Math.sin(i * 2.1) * 0.3, y + 0.75, tz + Math.cos(i * 2.1) * 0.3, -Math.cos(i * 2.1) * 0.25, 0, Math.sin(i * 2.1) * 0.25)));
      else add('iron', box(0.09, 0.09, 0.6, x, ty - 0.3, tz - 0.35), finish(place(new THREE.CylinderGeometry(0.06, 0.035, 0.7, 6), x, ty - 0.32, tz)));
      add('iron', finish(place(new THREE.CylinderGeometry(roof ? 0.4 : 0.17, roof ? 0.22 : 0.08, 0.24, 8, 1, true), x, ty + 0.02, tz)));
      const fl = flame(roof ? 1.7 : 1.05); fl.position.set(x, ty + 0.05, tz + 0.05); group.add(fl); const gl = glowSprite(0xff7a22, 4, 0.22); gl.position.set(x, ty + 0.4, tz + 0.1); group.add(gl);
      t.torches.push({ x, y: ty + 0.5, z: tz + 0.6, floor: k });
    }
    // Лестница наверх
    if (LADDERS[k] !== undefined) {
      const x = LADDERS[k], h = FH + 1.1; for (const s of [-1, 1]) add('wood', box(0.13, h, 0.13, x + s * 0.48, y + h / 2, -2.55, 1.2, 0.95));
      for (let i = 0.35; i < h - 0.15; i += 0.42) add('wood', finish(place(new THREE.CylinderGeometry(0.05, 0.05, 0.98, 6), x, y + i, -2.52, 0, 0, Math.PI / 2 + between(-0.03, 0.03)), 1.2, between(0.8, 1.1)));
    }
    // Ящики, бочки, обломки
    for (const [x, w, h] of f.crates) {
      add('wood', box(w - 0.1, h - 0.08, 1.3, x, y + h / 2, 0, 1.5, 0.75));
      for (const z of [-0.65, 0.65]) { for (const s of [-1, 1]) { add('wood', box(0.16, h, 0.12, x + s * (w / 2 - 0.08), y + h / 2, z, 1, 1.1), box(w, 0.16, 0.12, x, y + h / 2 + s * (h / 2 - 0.08), z, 1, 1.15)); } add('wood', finish(place(new THREE.BoxGeometry(0.14, Math.hypot(w, h) * 0.86, 0.08), x, y + h / 2, z, 0, 0, Math.atan2(w, h)), 1, 1)); }
      for (const s of [-1, 1]) add('wood', box(w, 0.14, 0.2, x, y + h - 0.06, s * 0.55, 1, 1.2), box(0.16, h, 0.2, x + s * (w / 2 - 0.06), y + h / 2, 0, 1, 1));
    }
    for (let i = 0; i < 26; i++) {
      const x = between(-12.4, 12.4), s = between(0.08, 0.32); if (f.gaps.some(([a, b]) => x > a - 0.3 && x < b + 0.3) || Math.abs(x - (LADDERS[k - 1] ?? 99)) < 1) continue;
      add('wall', finish(place(new THREE.DodecahedronGeometry(s), x, y + s * 0.5, i % 3 ? between(BACK + 0.4, -2.7) : between(1.1, 1.5), rnd() * 3, rnd() * 3), 2, between(0.6, 1.1), rnd()));
    }
    // Цепи и тёмные силуэты переднего плана
    if (!roof) for (let i = 0; i < 5; i++) {
      const x = between(-12, 12), n = Math.floor(between(4, 13)), z = i < 3 ? between(-3.2, -2.8) : 1.3; if (LADDERS[k] !== undefined && Math.abs(x - LADDERS[k]) < 1) continue;
      for (let j = 0; j < n; j++) add('iron', finish(place(new THREE.TorusGeometry(0.085, 0.024, 5, 8).scale(1, 1.5, 1), x + Math.sin(j * 0.3 + i) * 0.02, y + FH - SLAB - 0.1 - j * 0.2, z, 0, j % 2 * Math.PI / 2)));
    }
    for (const x of f.spikes) add('iron', box(2, 0.05, 1.7, x, y + 0.02, 0));

    for (const [m, list] of Object.entries(parts)) if (list.length) { const mesh = new THREE.Mesh(mergeGeometries(list), mats[m]); mesh.castShadow = mesh.receiveShadow = true; group.add(mesh); }

    // Подвижное
    for (const x of f.spikes) {
      const g = mergeGeometries([-0.7, -0.25, 0.2, 0.65].flatMap(a => [-0.5, 0, 0.5].map(z => finish(place(new THREE.ConeGeometry(0.1, 0.8, 6), a + (z ? 0.1 : 0), 0.4, z)))));
      const m = new THREE.Mesh(g, mats.steel); m.castShadow = true; m.position.set(x, y - 0.8, 0); group.add(m); t.spikes.push({ m, x, y });
    }
    for (const x of f.blades) {
      const g = new THREE.Group(); g.position.set(x, y + BLADE.y, 0);
      const s = new THREE.Shape(); s.absarc(0, 0, 1, Math.PI * 1.08, Math.PI * 1.92, false); s.absarc(0, 0.55, 1.05, Math.PI * 1.80, Math.PI * 1.20, true);
      const blade = new THREE.Mesh(finish(new THREE.ExtrudeGeometry(s, { depth: 0.05, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 1 })), mats.steel); blade.position.y = -BLADE.len + 0.75;
      const rod = new THREE.Mesh(mergeGeometries([box(0.1, BLADE.len - 0.3, 0.1, 0, -BLADE.len / 2 + 0.15, 0), finish(place(new THREE.CylinderGeometry(0.2, 0.2, 0.4, 10), 0, 0, 0, Math.PI / 2))]), mats.iron);
      g.add(blade, rod); g.traverse(o => o.castShadow = true); group.add(g); t.blades.push({ g, x });
    }
    for (const x of f.pots) {
      const m = new THREE.Mesh(new THREE.LatheGeometry([[0, 0], [0.2, 0], [0.34, 0.25], [0.32, 0.45], [0.17, 0.62], [0.16, 0.7], [0.22, 0.76]].map(p => new THREE.Vector2(...p)), 14), mats.clay);
      m.position.set(x, y, 0.1); m.castShadow = true; group.add(m); t.pots.push(m);
    }
    if (f.chest !== undefined) {
      const g = new THREE.Group(); g.position.set(f.chest, y, -0.9);
      const body = new THREE.Mesh(mergeGeometries([box(1.3, 0.6, 0.85, 0, 0.3, 0, 1, 0.9)]), mats.wood), lid = new THREE.Group(); lid.position.set(0, 0.6, -0.42);
      const top = new THREE.Mesh(finish(place(new THREE.CylinderGeometry(0.42, 0.42, 1.3, 12, 1, false, 0, Math.PI), 0, 0, 0.42, 0, 0, Math.PI / 2), 1, 1), mats.wood); lid.add(top);
      for (const x of [-0.5, 0, 0.5]) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.63, 0.9), mats.gold); b.position.set(x, 0.3, 0); g.add(b); const r = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.035, 5, 12, Math.PI), mats.gold); r.rotation.y = Math.PI / 2; r.position.set(x, 0, 0.42); lid.add(r); }
      g.add(body, lid); g.traverse(o => o.castShadow = true); group.add(g); const gl = glowSprite(0xffb040, 3, 0); gl.position.set(0, 0.8, 0.3); g.add(gl); t.chests.push({ lid, glow: gl });
    }
    // Порталы
    for (const q of PORTALS) if (q.floor === k) {
      const g = new THREE.Group(); g.position.set(q.x, y, -2.6); const blocks = [];
      for (const s of [-1, 1]) for (let i = 0; i < 5; i++) blocks.push(stone(0.5, 0.44, 0.7, s * 1.08, 0.24 + i * 0.44, 0, 0.03, between(0.9, 1.3)));
      for (let i = 0; i < 9; i++) { const a = Math.PI * (i + 0.5) / 9; const b = new THREE.BoxGeometry(0.5, 0.42, 0.72); blocks.push(finish(place(b, Math.cos(a) * 1.1, 2.3 + Math.sin(a) * 1.15, 0, 0, 0, a), 3.4, between(0.9, 1.3), rnd())); }
      blocks.push(stone(3, 0.16, 1.5, 0, 0.08, 0.2, 0.02, 1.1), stone(0.5, 0.7, 0.8, 0, 3.6, 0, 0.03, 1.4));
      const arch = new THREE.Mesh(mergeGeometries(blocks), mats.wall); arch.castShadow = arch.receiveShadow = true;
      const s = portalSurface(q.exit ? '#ffb648' : '#8f4dff', q.exit ? '#3a1602' : '#12052e'); s.scale.set(1.75, 3.3, 1); s.position.set(0, 1.72, 0.05);
      const gl = glowSprite(q.exit ? 0xffa040 : 0x8040ff, 7, 0.35); gl.position.set(0, 1.8, 0.5); g.add(arch, s, gl); group.add(g);
      t.portals.push({ s, gl, exit: q.exit, x: q.x, y: y + 1.8, floor: k });
      t.torches.push({ x: q.x, y: y + 1.8, z: -1.4, floor: k, color: q.exit ? 0xffa040 : 0x8a4cff, portal: true });
    }
    // Знамёна
    for (const x of { 1: [-6.8, 6.3], 4: [-5.4], 6: [-4.6, 10.4], 7: [-7.6, 6.4] }[k] || []) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1.25, 3.7, 4, 14), new THREE.MeshStandardMaterial({ map: tex.banner, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 1, color: 0xffffff, emissiveMap: tex.banner, emissive: 0x555555 }));
      m.position.set(x, y + (roof ? 3.1 : 3.9), roof ? -2.5 : BACK + 0.45); m.castShadow = true; group.add(m); t.banners.push({ m, base: m.geometry.attributes.position.array.slice(), wind: roof ? 0.4 : 0.09 });
    }
    // Воздух
    const m = mist(2 * HALF, 2, ['#5a6a90', '#5a7ac0', '#5fae90', '#8a7350', '#7a50b8', '#2a3850', '#6070a0', '#6a90e0'][k], k === DARK_FLOOR ? 0.2 : 0.36); m.position.set(0, y + 0.95, 1.2); group.add(m);
    const m2 = mist(2 * HALF, 3, ['#40507a', '#4a6ab0', '#4a9a80', '#705a40', '#6a44a8', '#1a2438', '#506090', '#5a80d0'][k], k === DARK_FLOOR ? 0.2 : 0.7); m2.position.set(0, y + 1.45, -2.4); group.add(m2);
    for (const [x, w, c, s] of { 0: [[-0.6, 4, '#4a7cff', 0.2]], 1: [[-0.5, 4.5, '#4f86ff', 0.3], [-9.3, 3, '#4f86ff', 0.2]], 2: [[8, 6, '#58e0b8', 0.24]], 4: [[0.2, 6, '#9a50ff', 0.24]], 6: [[-10, 3, '#5a80e0', 0.2]], 7: [[4, 9, '#6a9aff', 0.12]] }[k] || []) { const h = shaft(w, 7.6, c, s); h.position.set(x, y + 3, -2.2); h.rotation.z = -0.32; group.add(h); }
    if (!roof) for (const s of [-1, 1]) {                                       // паутина по углам
      const g = new THREE.PlaneGeometry(2.4, 2.4), uv = g.attributes.uv; for (let i = 0; i < 4; i++) uv.setXY(i, uv.getX(i) * 0.42, 0.62 + uv.getY(i) * 0.38);
      const w = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: tex.web, transparent: true, opacity: k === DARK_FLOOR ? 0.05 : 0.32, color: 0x8fa0c0, depthWrite: false, side: THREE.DoubleSide })); w.position.set(s * 11.85, y + 5.1, -2.4); w.scale.x = -s; group.add(w);
    }
    t.floors[k] = { ...t.floors[k], group };
  }
  const lining = new THREE.Mesh(new THREE.PlaneGeometry(2 * HALF + 3, floorY(FLOORS - 1) + 1), mats.dark); lining.position.set(0, floorY(FLOORS - 1) / 2 - 0.6, BACK - 0.3); scene.add(lining);
  // Основание башни
  const base = new THREE.Mesh(box(2 * HALF + 5, 14, 6, 0, -7.8, -1.2, 3.4, 0.55), mats.wall); base.receiveShadow = true; scene.add(base);

  const skyMat = new THREE.MeshBasicMaterial({ map: tex.sky, fog: false, depthWrite: false, color: 0x8a92ac });
  t.sky = new THREE.Mesh(new THREE.PlaneGeometry(3, 1), skyMat); t.sky.renderOrder = -10; scene.add(t.sky);
  return t;
}

export function itemMesh(kind, mats) {
  const g = new THREE.Group(); let color = 0xffb040;
  if (kind === 'coin') { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.05, 18), mats.gold); m.rotation.x = Math.PI / 2; const r = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.03, 6, 18), mats.gold); g.add(m, r); }
  if (kind === 'crystal') { color = 0x50b0ff; const mat = new THREE.MeshStandardMaterial({ color: 0x60c0ff, emissive: 0x1a78ff, emissiveIntensity: 1.6, roughness: 0.1, metalness: 0.2, flatShading: true }); for (const [x, s, r] of [[0, 1, 0], [0.17, 0.6, -0.4], [-0.16, 0.7, 0.4]]) { const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.25), mat); m.scale.set(0.55 * s, 1.5 * s, 0.55 * s); m.position.set(x, -0.1 * Math.abs(r), 0); m.rotation.z = r; g.add(m); } }
  if (kind === 'heart') { color = 0xff3040; const s = new THREE.Shape(); s.moveTo(0, -0.26); s.bezierCurveTo(-0.38, 0, -0.3, 0.3, -0.13, 0.27); s.quadraticCurveTo(-0.02, 0.26, 0, 0.14); s.quadraticCurveTo(0.02, 0.26, 0.13, 0.27); s.bezierCurveTo(0.3, 0.3, 0.38, 0, 0, -0.26); const m = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 0.08, bevelSize: 0.04, bevelThickness: 0.05, bevelSegments: 3 }), new THREE.MeshStandardMaterial({ color: 0xff2238, emissive: 0xa00818, emissiveIntensity: 1.3, roughness: 0.25 })); m.position.z = -0.04; g.add(m); }
  if (kind === 'key') { const r = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.055, 8, 20), mats.gold); r.position.y = 0.3; g.add(r); for (const [w, h, x, y] of [[0.09, 0.65, 0, -0.15], [0.22, 0.08, 0.12, -0.42], [0.17, 0.08, 0.1, -0.27]]) { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.09), mats.gold); b.position.set(x, y, 0); g.add(b); } g.scale.setScalar(1.25); }
  const s = glowSprite(color, kind === 'coin' ? 0.9 : kind === 'key' ? 3.6 : 2, kind === 'coin' ? 0.25 : 0.6); s.material.depthTest = false; g.userData.spin = new THREE.Group(); g.userData.spin.add(...g.children); g.add(g.userData.spin, s); g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  return g;
}
