// Простые двойники материалов для слабых устройств: без рельефа, бликов и отражений.
import * as THREE from 'three';

const twins = new Map(), originals = new WeakMap();
function twin(m) {
  let t = twins.get(m); if (t) return t;
  t = new THREE.MeshLambertMaterial({ map: m.map, emissiveMap: m.emissiveMap, alphaTest: m.alphaTest, side: m.side, vertexColors: m.vertexColors, flatShading: m.flatShading, transparent: m.transparent, opacity: m.opacity });
  t.color = m.color; t.emissive = m.emissive; t.emissiveIntensity = m.emissiveIntensity;      // цвета общие с оригиналом
  if (m.userData.flash) t.onBeforeCompile = m.onBeforeCompile;
  twins.set(m, t); originals.set(t, m); m.addEventListener('dispose', () => { t.dispose(); twins.delete(m); }); return t;
}
export function dress(root, lite) {
  root.traverse(o => { const m = o.material; if (!m) return; if (lite && m.isMeshStandardMaterial) o.material = twin(m); else if (!lite && originals.has(m)) o.material = originals.get(m); });
}
export function syncTwins() { for (const [m, t] of twins) t.emissiveIntensity = m.emissiveIntensity; }
