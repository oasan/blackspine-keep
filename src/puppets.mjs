// Рисованные куклы: детали вырезаны из листов и собраны на скелет, движение считается процедурно.
import * as THREE from 'three';
import { tex } from './assets.mjs';
import { flame, glowSprite } from './fx.mjs';

const lerp = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), ease = u => u * u * (3 - 2 * u);

function sheet(map, glow = 0.5) {
  const m = new THREE.MeshStandardMaterial({ map, bumpMap: map, bumpScale: 2.5, emissiveMap: map, emissive: new THREE.Color(1, 1, 1), emissiveIntensity: glow, roughness: 0.6, metalness: 0.1, alphaTest: 0.45, side: THREE.DoubleSide, alphaToCoverage: true });
  const flash = { value: 0 }; m.userData.flash = flash;
  m.onBeforeCompile = s => { s.uniforms.flash = flash; s.fragmentShader = 'uniform float flash;\n' + s.fragmentShader.replace('#include <opaque_fragment>', 'outgoingLight=mix(outgoingLight,vec3(1.0,.72,.6),flash);\n#include <opaque_fragment>'); };
  return m;
}
// Кусок листа: rect и pivot в пикселях исходника, scale — метров на пиксель
function piece(mat, size, [x, y, w, h], [px, py], scale, z = 0) {
  const g = new THREE.PlaneGeometry(w * scale, h * scale); g.translate((x + w / 2 - px) * scale, -(y + h / 2 - py) * scale, 0);
  const uv = g.attributes.uv; for (let i = 0; i < 4; i++) uv.setXY(i, (x + uv.getX(i) * w) / size[0], 1 - (y + (1 - uv.getY(i)) * h) / size[1]);
  const m = new THREE.Mesh(g, mat); m.position.z = z; m.castShadow = true; m.receiveShadow = true; return m;
}
const joint = (parent, x, y, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; };

export class Hero {
  constructor(scene) {
    const S = this.S = 0.0017, size = [1536, 1024], mat = this.mat = sheet(tex.hero, 0.42), P = (r, p, z) => piece(mat, size, r, p, S, z);
    this.group = new THREE.Group(); scene.add(this.group);
    this.flip = joint(this.group, 0, 0); this.spin = joint(this.flip, 0, 0.95); this.pelvis = joint(this.spin, 0, 0);
    this.torso = joint(this.pelvis, 0, 0); this.torso.add(P([598, 20, 304, 555], [748, 405], 0.02));
    this.head = joint(this.torso, 14 * S, 345 * S, 0.03); this.head.add(P([162, 133, 266, 297], [280, 392], 0));
    this.eye = glowSprite(0x3aa0ff, 0.2, 0.8); this.eye.position.set(96 * S, 110 * S, 0.05); this.head.add(this.eye);
    const arm = (x, y, z) => { const a = joint(this.torso, x * S, y * S, z); a.add(P([36, 636, 172, 299], [124, 700], 0.01)); const b = joint(a, -6 * S, -190 * S, -0.005); b.add(P([284, 630, 126, 336], [342, 672], 0)); return [a, b, joint(b, 16 * S, -245 * S, 0)]; };
    this.armN = arm(-72, 285, 0.06); this.armF = arm(78, 285, -0.05);
    const leg = (x, z) => { const a = joint(this.pelvis, x * S, 4 * S, z); a.add(P([510, 628, 158, 332], [590, 668], 0.004)); const b = joint(a, 4 * S, -245 * S, 0.006); b.add(P([772, 615, 150, 358], [842, 672], 0)); const c = joint(b, 0, -258 * S, -0.004); c.add(P([1027, 750, 249, 154], [1086, 790], 0)); return [a, b, c]; };
    this.legN = leg(-28, 0.01); this.legF = leg(42, -0.03);
    // Дальние конечности темнее
    const far = this.farMat = sheet(tex.hero, 0.22); far.color.setScalar(0.6); for (const j of [this.armF[0], this.legF[0]]) j.traverse(o => { if (o.isMesh) o.material = far; });

    const im = new THREE.MeshStandardMaterial({ map: tex.sword, bumpMap: tex.sword, emissiveMap: tex.sword, emissive: 0xffffff, emissiveIntensity: 0.5, alphaTest: 0.4, side: THREE.DoubleSide, metalness: 0.4, roughness: 0.35, alphaToCoverage: true });
    const sg = piece(im, [1024, 1536], [323, 28, 378, 1479], [512, 1290], 0.0012); sg.rotation.z = Math.PI; this.sword = joint(this.armN[2], 0, 0, -0.008); this.sword.add(sg);
    this.tip = joint(this.sword, 0, -1.45); this.mid = joint(this.sword, 0, -0.35);
    const tm = new THREE.MeshStandardMaterial({ map: tex.torch, emissiveMap: tex.torch, emissive: 0xffffff, emissiveIntensity: 0.6, alphaTest: 0.4, side: THREE.DoubleSide });
    // У рисованного факела своё пламя — берём только рукоять, огонь живой
    this.torch = joint(this.armF[2], 0, 0, 0.01); const tg = piece(tm, [1086, 1448], [445, 372, 258, 978], [556, 1130], 0.00105); this.torch.add(tg);
    this.flamePos = joint(this.torch, 0, 0.72); this.flame = flame(0.95); this.flameHolder = new THREE.Group(); this.flameHolder.add(this.flame); this.flameGlow = glowSprite(0xff8a30, 4.5, 0.35); this.flameGlow.position.y = 0.3; this.flameHolder.add(this.flameGlow); scene.add(this.flameHolder);

    // Плащ — цепочка точек Верле, по которой гнётся полотно
    this.capeN = 10; const cg = this.capeGeo = new THREE.PlaneGeometry(1, 1, 5, this.capeN - 1), uv = cg.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, (1062 + uv.getX(i) * 287) / 1536, 1 - (29 + (1 - uv.getY(i)) * 543) / 1024);
    this.cape = new THREE.Mesh(cg, mat); this.cape.castShadow = true; this.cape.frustumCulled = false; scene.add(this.cape); this.chain = null;
    this.pose = null; this.dead = 0; this.v = new THREE.Vector3();
  }
  target(p, s, time) {
    const o = { lean: -0.06, head: 0.02, aN: -0.2, aN2: 0.55, aF: 0.25, aF2: 0.55, lN: 0.16, lN2: -0.2, lF: -0.2, lF2: -0.12, sw: 1.05, drop: 0, rate: 16 };
    const b = Math.sin(time * 2.1); o.lean += b * 0.012; o.aN += b * 0.03; o.aF -= b * 0.03;
    const speed = Math.abs(p.vx);
    if (s.status === 'dead') return { ...o, lean: -0.5, head: -0.4, aN: 0.9, aN2: 0.5, aF: 1.1, aF2: 0.2, lN: 0.9, lN2: -1.5, lF: 0.3, lF2: -1.3, sw: 1.2, rate: 9 };
    if (p.climb) { const c = Math.sin(p.y * 4.4); Object.assign(o, { lean: -0.02, aN: 2.2 + c * 0.5, aN2: 0.7, aF: 2.2 - c * 0.5, aF2: 0.7, lN: 0.75 - c * 0.45, lN2: -1.15 + c * 0.4, lF: 0.75 + c * 0.45, lF2: -1.15 - c * 0.4, sw: 2.4 }); }
    else if (p.trapped) { const j = Math.sin(time * 9) * 0.16; Object.assign(o, { lean: -0.2 + j * 0.5, head: j, aN: 0.9 + j, aN2: 1.1, aF: 1.4 - j, aF2: 0.9, lN: 0.35 + j, lN2: -0.6, lF: -0.35 - j, lF2: -0.3 }); }
    else if (!p.ground) { const up = clamp(p.vy / 9, -1, 1); Object.assign(o, { lean: -0.12 - up * 0.06, aN: -0.7 + up * 0.3, aN2: 0.7, aF: 0.9 - up * 0.4, aF2: 0.7, lN: 0.75 + up * 0.25, lN2: -1.1 - up * 0.2, lF: -0.25 - up * 0.2, lF2: -0.55 }); }
    else if (speed > 0.6) {
      const f = p.run * 2.15, a = clamp(speed / 5, 0.35, 1), L = (ph) => [Math.sin(ph) * 0.78 * a + 0.12, -(0.28 + 1.05 * Math.max(0, Math.cos(ph))) * a];
      const [n1, n2] = L(f), [f1, f2] = L(f + Math.PI); Object.assign(o, { lean: -0.25 * a, head: 0.14 * a, lN: n1, lN2: n2, lF: f1, lF2: f2, aN: -Math.sin(f) * 0.6 * a - 0.15, aN2: 0.85, aF: Math.sin(f) * 0.7 * a, aF2: 1.05, sw: 0.75, rate: 30, drop: Math.abs(Math.sin(f)) * 0.03 });
    }
    if (p.landed > 0) { o.lN += 0.35; o.lN2 -= 0.7; o.lF -= 0.1; o.lF2 -= 0.6; o.lean -= 0.18; }
    if (p.torch && !p.climb) { Object.assign(o, { aF: 1.75 + Math.sin(time * 3) * 0.05, aF2: 0.55, aN: Math.min(o.aN, 0.1) }); }
    if (p.stun > 0) Object.assign(o, { lean: 0.35, head: 0.3, aN: -0.7, aF: 1.3, lN: 0.5, rate: 30 });
    if (p.attack > 0) {
      const life = p.combo === 3 ? 0.46 : 0.36, u = 1 - p.attack / life, w = u < 0.25 ? 0 : ease(clamp((u - 0.25) / 0.3, 0, 1));
      const K = { 1: [2.75, 0.35, 1.0, 0.15, 0.55, 0.35], 2: [-0.75, 2.35, 0.5, 0.35, 0.2, 0.75], 3: [3.35, 0.15, 1.1, 0.05, 0.9, 0.2] }[p.combo];
      Object.assign(o, { aN: lerp(K[0], K[1], w), aN2: lerp(K[2], K[3], w), sw: lerp(K[4], K[5], w), lean: lerp(0.12, p.combo === 3 ? -0.5 : -0.28, w), aF: lerp(0.9, -0.6, w), lN: -0.45, lN2: -0.25, lF: 0.62, lF2: -0.55, head: 0.15, rate: 45 });
    }
    return o;
  }
  update(s, dt, time) {
    const p = s.player, T = this.target(p, s, time); this.pose ||= { ...T }; const q = this.pose, k = 1 - Math.exp(-T.rate * dt); for (const n in T) q[n] = lerp(q[n], T[n], k);
    this.group.position.set(p.x, p.y, 0); this.z = lerp(this.z ?? 0, p.climb ? -2.15 : 0, 1 - Math.exp(-14 * dt)); this.group.position.z = this.z;
    const face = p.facing; this.turn = lerp(this.turn ?? face, face, 1 - Math.exp(-22 * dt)); this.flip.scale.x = Math.abs(this.turn) < 0.12 ? 0.12 * face : this.turn;
    this.torso.rotation.z = q.lean; this.head.rotation.z = q.head - q.lean * 0.6;
    const set = (j, a, b) => { j[0].rotation.z = a; j[1].rotation.z = b; }; set(this.armN, q.aN - q.lean * 0.3, q.aN2); set(this.armF, q.aF - q.lean * 0.3, q.aF2); set(this.legN, q.lN, q.lN2); set(this.legF, q.lF, q.lF2);
    this.legN[2].rotation.z = clamp(-(q.lN + q.lN2) * 0.8, -0.5, 0.9); this.legF[2].rotation.z = clamp(-(q.lF + q.lF2) * 0.8, -0.5, 0.9); this.sword.rotation.z = q.sw; this.torch.rotation.z = -(q.lean * 0.7 + q.aF + q.aF2) - 0.2;
    // Таз опускается так, чтобы нижняя стопа стояла на полу
    const reach = (a, b) => (Math.cos(a) * 245 + Math.cos(a + b) * 258 + 112) * this.S; const low = Math.max(reach(q.lN, q.lN2), reach(q.lF, q.lF2));
    this.dead = s.status === 'dead' ? Math.min(1, this.dead + dt * 1.6) : 0; const d = ease(this.dead);
    let spin = 0, sy = low - q.drop; if (p.roll > 0) { const u = 1 - p.roll / 0.42; spin = -Math.PI * 2 * ease(u); sy = lerp(low, 0.55, Math.sin(u * Math.PI)); }
    this.spin.position.y = sy * (1 - d * 0.62); this.spin.rotation.z = spin + d * 1.35;
    const tuck = p.roll > 0 ? 0.8 : 1; this.spin.scale.setScalar(lerp(this.spin.scale.x, tuck, 0.4));
    this.mat.userData.flash.value = this.farMat.userData.flash.value = p.inv > 1.1 && s.status === 'playing' && p.stun > 0 ? 0.13 : 0;
    this.group.visible = this.cape.visible = !(p.inv > 0 && p.stun <= 0 && s.status === 'playing' && Math.sin(time * 38) > 0.55);
    this.torch.visible = this.flameHolder.visible = p.torch; this.sword.visible = !p.climb;
    this.group.updateMatrixWorld(true); this.flamePos.getWorldPosition(this.flameHolder.position);
    const f = this.flameScale = lerp(this.flameScale ?? 0, p.torch ? 1 : 0, 1 - Math.exp(-14 * dt)); this.flame.scale.set(0.8 * f, 1 * f, 1);
    this.updateCape(p, dt, time);
  }
  updateCape(p, dt, time) {
    const a = this.v.set(-40 * this.S, 338 * this.S, 0); this.torso.localToWorld(a); const N = this.capeN, seg = 0.125, f = p.facing;
    if (!this.chain || Math.hypot(this.chain[0].x - a.x, this.chain[0].y - a.y) > 2) this.chain = Array.from({ length: N }, (_, i) => ({ x: a.x - f * i * 0.03, y: a.y - i * seg, ox: a.x - f * i * 0.03, oy: a.y - i * seg }));
    const c = this.chain, h = Math.min(dt, 1 / 40); c[0].x = a.x; c[0].y = a.y;
    for (let i = 1; i < N; i++) { const n = c[i], vx = (n.x - n.ox) * 0.93, vy = (n.y - n.oy) * 0.93; n.ox = n.x; n.oy = n.y; const w = (-f * (2.2 + Math.abs(p.vx) * 1.1) + Math.sin(time * 5 + i * 0.7) * 2.6) * (i / N); n.x += vx + w * h * h * 3; n.y += vy - 12 * h * h; }
    for (let it = 0; it < 5; it++) for (let i = 1; i < N; i++) { const A = c[i - 1], B = c[i], dx = B.x - A.x, dy = B.y - A.y, l = Math.hypot(dx, dy) || 1, e = (l - seg) / l; if (i > 1) { A.x += dx * e / 2; A.y += dy * e / 2; B.x -= dx * e / 2; B.y -= dy * e / 2; } else { B.x -= dx * e; B.y -= dy * e; } }
    // Полотно не проходит сквозь тело и пол
    for (let i = 1; i < N; i++) { const back = a.x - f * (0.02 + i * 0.022); if (this.dead < 0.1 && p.roll <= 0 && (c[i].x - back) * f > 0) c[i].x = back; c[i].y = Math.max(c[i].y, p.y + 0.04); }
    const pos = this.capeGeo.attributes.position;
    for (let r = 0; r < N; r++) { const A = c[Math.max(0, r - 1)], B = c[Math.min(N - 1, r + 1)], l = Math.hypot(B.x - A.x, B.y - A.y) || 1, nx = -(B.y - A.y) / l, ny = (B.x - A.x) / l, w = lerp(0.34, 0.72, r / N); for (let i = 0; i < 6; i++) { const u = (i / 5 - 0.5) * w * f; pos.setXYZ(r * 6 + i, c[r].x + nx * u - f * 0.04, c[r].y + ny * u, this.z - 0.012 + Math.sin(u * 14 + time * 4 + r * 0.5) * 0.008); } }
    pos.needsUpdate = true; this.capeGeo.computeVertexNormals();
  }
}

const SPIDER = {
  sheet: 'spider', size: [1683, 935], S: 0.0021, abdomen: [[158, 12, 802, 608], [235, 420]], head: [[1113, 106, 472, 457], [1480, 370]], femur: [[94, 685, 502, 171], [142, 771], 408], tibia: [[675, 698, 707, 141], [718, 770], 662], fang: [[1456, 623, 126, 298], [1520, 675]],
  eyes: [[1175, 330, 0.5], [1272, 338, 0.62], [1337, 328, 0.25], [1145, 303, 0.2], [1236, 380, 0.2]], glow: 0xff2a10, jaw: [[1190, 500], [1268, 505]], hips: [[1290, 455], [1360, 465], [1430, 450], [1490, 420]]
};
const QUEEN = {
  sheet: 'queen', size: [1683, 935], S: 0.0021, abdomen: [[47, 8, 849, 597], [150, 400]], head: [[1001, 36, 639, 486], [1500, 380]], femur: [[37, 647, 617, 227], [100, 745], 520], tibia: [[728, 701, 699, 141], [780, 760], 640], fang: [[1482, 571, 157, 350], [1560, 625]],
  eyes: [[1030, 365, 0.5], [1118, 368, 0.7], [1183, 345, 0.3], [1165, 376, 0.2], [1092, 398, 0.2]], glow: 0xd030ff, jaw: [[1070, 440], [1150, 455]], hips: [[1230, 440], [1310, 455], [1400, 450], [1480, 430]]
};
const REST = [-2.0, -1.15, 0.95, 1.95];

export class Spider {
  constructor(scene, e) {
    const D = this.D = e.kind === 'queen' ? QUEEN : SPIDER, S = D.S; this.e = e; this.scene = scene;
    this.mat = sheet(tex[D.sheet], 0.5); this.far = sheet(tex[D.sheet], 0.2); this.far.color.setScalar(0.5);
    const P = (def, mat = this.mat) => piece(mat, D.size, def[0], def[1], S);
    this.root = new THREE.Group(); this.root.scale.setScalar(e.scale); scene.add(this.root);
    this.body = joint(this.root, 0, 1); this.abdomen = joint(this.body, 0.12, 0.12, 0); this.abdomen.add(P(D.abdomen));
    this.head = joint(this.body, 0.02, 0.08, 0.2); this.head.add(P(D.head));
    const hp = ([x, y]) => [(x - D.head[1][0]) * S, -(y - D.head[1][1]) * S];
    this.eyes = D.eyes.map(([x, y, s]) => { const g = glowSprite(D.glow, s, 0.8), [a, b] = hp([x, y]); g.position.set(a, b, 0.06); this.head.add(g); g.userData.s = s; return g; });
    this.fangs = D.jaw.map((q, i) => { const [a, b] = hp(q), j = joint(this.head, a, b, i ? 0.02 : -0.02); const m = P(D.fang); m.scale.setScalar(0.8); j.add(m); return j; });
    this.legs = []; for (const near of [true, false]) D.hips.forEach((q, i) => {
      const [a, b] = hp(q), m = near ? this.mat : this.far, up = joint(this.root, 0, 0, near ? 0.05 + i * 0.012 : -0.3 - i * 0.012); const thin = m => { m.scale.y = e.kind === 'queen' ? 0.62 : 0.66; return m; }; up.add(thin(P(D.femur, m))); const lo = joint(up, D.femur[2] * S, 0, 0.004); lo.add(thin(P(D.tibia, m))); up.children[0].position.z = 0.006;
      this.legs.push({ hip: [a + 0.2, b + 0.22], up, lo, near, i, rest: REST[i] + (near ? 0 : 0.35), foot: null, step: 1, from: 0, to: 0, group: (i + (near ? 0 : 1)) % 2 });
    });
    this.L1 = D.femur[2] * S; this.L2 = D.tibia[2] * S;
    if (e.kind === 'drop') { this.thread = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1, 4), new THREE.MeshBasicMaterial({ color: 0x8a97b0 })); scene.add(this.thread); }
    this.h = 0.5; this.q = { h: 0.45, tilt: 0, front: 0, jaw: 0, eye: 0 };
  }
  dispose() { this.scene.remove(this.root); if (this.thread) this.scene.remove(this.thread); this.root.traverse(o => { o.geometry?.dispose?.(); }); this.mat.dispose(); this.far.dispose(); }
  update(dt, time) {
    const e = this.e, k = e.scale, dir = e.dir, root = this.root, dead = e.hp <= 0, st = e.state, hang = e.kind === 'drop' && (st === 'sleep' || st === 'fall'), q = this.q;
    if (dead && e.dead > 3.4) { root.visible = false; return; }
    if (this.dir !== dir) { this.dir = dir; for (const l of this.legs) l.foot = null; }
    root.position.set(e.x, e.y - (dead ? Math.max(0, e.dead - 2) * 0.9 * k : 0), 0); root.scale.set(-dir * k, k, k);
    const T = { h: 0.98, tilt: 0, front: 0, jaw: Math.sin(time * 5 + e.x) * 0.06, eye: 1 };
    if (st === 'sleep') Object.assign(T, { h: 0.55 + Math.sin(time * 1.4 + e.home) * 0.025, eye: 0.25, jaw: 0 });
    if (st === 'alert' || st === 'roar') Object.assign(T, { h: 1.15, tilt: -0.28, front: 1, jaw: 0.4 + Math.sin(time * 30) * 0.12, eye: 1.7 });
    if (st === 'wind') Object.assign(T, { h: 1.05, tilt: -0.34, front: 0.9, jaw: 0.5, eye: 2 }); if (st === 'lunge') Object.assign(T, { h: 0.8, tilt: 0.12, front: 0.25, jaw: -0.2, eye: 2 });
    if (st === 'leapwind') Object.assign(T, { h: 0.5, tilt: -0.12, eye: 2 }); if (st === 'leap') Object.assign(T, { h: 1, tilt: -0.1, front: 0.4, eye: 2 }); if (st === 'spitwind') Object.assign(T, { h: 0.95, tilt: -0.22, jaw: 0.6, eye: 1.8 }); if (st === 'rest') Object.assign(T, { h: 0.82 + Math.sin(time * 9) * 0.03 });
    if (dead) Object.assign(T, { h: 0.55, eye: 0, jaw: 0.2 });
    const s = 1 - Math.exp(-(st === 'lunge' ? 26 : 11) * dt); for (const n in T) q[n] = lerp(q[n], T[n], s);
    const moving = Math.abs(e.moving) > 0.4, bob = moving ? Math.abs(Math.sin(time * 11)) * 0.05 : Math.sin(time * 2 + e.home) * 0.015;
    this.body.position.y = q.h + bob; this.body.rotation.z = q.tilt; this.body.scale.y = lerp(this.body.scale.y, dead || hang ? -1 : 1, 0.2);
    this.abdomen.rotation.z = -q.tilt * 0.7 + Math.sin(time * (moving ? 11 : 1.8)) * 0.02; const br = 1 + Math.sin(time * (st === 'sleep' ? 1.4 : 3.5) + e.home) * 0.018; this.abdomen.scale.set(br, 2 - br, 1);
    this.fangs.forEach((f, i) => f.rotation.z = (i ? 1 : -1) * q.jaw);
    for (const g of this.eyes) { const p = 0.85 + Math.sin(time * 7 + g.userData.s * 40) * 0.15; g.material.opacity = Math.min(1, q.eye * 0.42 * p); g.scale.setScalar(g.userData.s * (0.5 + q.eye * 0.4)); }
    this.mat.userData.flash.value = this.far.userData.flash.value = e.hit > 0.06 ? 0.28 : 0;
    if (e.burning) this.mat.userData.flash.value = 0.04 + Math.random() * 0.08;

    const local = wx => (wx - e.x) / (-dir * k), air = hang || st === 'leap' || e.y > root.userData.base + 0.2; root.userData.base ??= e.kind === 'drop' ? e.y - 4.9 : e.y;
    const c = Math.cos(q.tilt), sn = Math.sin(q.tilt), flipY = this.body.scale.y;
    for (const l of this.legs) {
      const hx = l.hip[0] * c - l.hip[1] * flipY * sn, hy = this.body.position.y + l.hip[0] * sn + l.hip[1] * flipY * c; let fx, fy;
      if (dead || hang) { const u = dead ? Math.min(1, e.dead * 3) : 1, w = Math.sin(time * (dead ? 22 * Math.max(0, 1 - e.dead) : 1.6) + l.i) * 0.08; fx = lerp(l.rest, l.rest * 0.32, u); fy = lerp(0, this.body.position.y + (hang ? -0.95 : 0.95) + w + l.i % 2 * 0.15, u); if (hang) fy = this.body.position.y - 0.75 - l.i % 2 * 0.2 + w; l.foot = null; }
      else if (air) { fx = l.rest * 1.05; fy = -0.35 + Math.sin(time * 14 + l.i) * 0.06; l.foot = null; }
      else {
        const want = e.x - dir * k * l.rest + (moving ? e.moving * 0.12 : 0); l.foot ??= want;
        if (l.step >= 1 && Math.abs(want - l.foot) > 0.42 * k && !this.legs.some(o => o.group !== l.group && o.step < 0.6)) { l.step = 0; l.from = l.foot; l.to = want + (moving ? Math.sign(e.moving) * 0.32 * k : 0); }
        if (Math.abs(want - l.foot) > 1.5 * k) l.foot = l.to = want;
        if (l.step < 1) { l.step = Math.min(1, l.step + dt / (moving ? 0.1 : 0.2)); l.foot = lerp(l.from, l.to, ease(l.step)); }
        fx = local(l.foot); fy = l.step < 1 ? Math.sin(l.step * Math.PI) * 0.4 : 0; if (!l.near) fy += 0.1;
        if (l.i === 0 && q.front > 0.02) { fx = lerp(fx, -1.75, q.front); fy = lerp(fy, 1.75 + Math.sin(time * 16 + (l.near ? 0 : 2)) * 0.12, q.front); }
      }
      // Обратная кинематика: колено всегда выше
      const dx = fx - hx, dy = fy - hy, d = clamp(Math.hypot(dx, dy), 0.25, this.L1 + this.L2 - 0.01), base = Math.atan2(dy, dx), A = Math.acos(clamp((this.L1 ** 2 + d * d - this.L2 ** 2) / (2 * this.L1 * d), -1, 1)), sgn = (dx > 0 ? 1 : -1) * (hang ? -1 : 1);
      const a1 = base + sgn * A, kx = hx + Math.cos(a1) * this.L1, ky = hy + Math.sin(a1) * this.L1, a2 = Math.atan2(fy - ky, fx - kx);
      l.up.position.x = hx; l.up.position.y = hy; const m = Math.cos(a1) < 0 ? -1 : 1; l.up.rotation.z = a1; l.up.scale.y = m; l.lo.rotation.z = (a2 - a1) * m;
    }
    if (this.thread) { const top = root.userData.base + 6.2, on = hang && st === 'sleep'; this.thread.visible = on; if (on) { const y = e.y + 0.9 * k; this.thread.position.set(e.x, (top + y) / 2, 0); this.thread.scale.y = top - y; } }
  }
}
