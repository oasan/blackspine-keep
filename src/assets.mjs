import * as THREE from 'three';
import entry from '../build/art/room-entry.webp'; import stone from '../build/art/room-stone.webp'; import garden from '../build/art/room-garden.webp';
import vault from '../build/art/room-vault.webp'; import ritual from '../build/art/room-ritual.webp'; import crypt from '../build/art/room-crypt.webp';
import prison from '../build/art/room-prison.webp'; import web from '../build/art/web.webp'; import sword from '../build/art/sword.webp';
import torch from '../build/art/torch.webp'; import hero from '../build/art/hero.webp'; import spider from '../build/art/spider.webp';
import queen from '../build/art/queen.webp'; import floor from '../build/art/floor.webp'; import wall from '../build/art/wall.webp';
import banner from '../build/art/banner.webp'; import sky from '../build/art/sky.webp'; import title from '../build/art/title.webp';

export const titleUrl = title;
const sources = { entry, stone, garden, vault, ritual, crypt, prison, web, sword, torch, hero, spider, queen, floor, wall, banner, sky };
export const tex = {};

function wood() {                                  // доски рисуем сами — отдельная картинка не нужна
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
  for (let i = 0; i < 4; i++) {
    g.fillStyle = ['#5d3d24', '#694629', '#543720', '#62412a'][i]; g.fillRect(i * 64, 0, 64, 256);
    for (let k = 0; k < 46; k++) { g.strokeStyle = `rgba(${k % 3 ? '20,10,4' : '150,105,65'},${0.08 + Math.random() * 0.2})`; g.lineWidth = Math.random() * 2; const x = i * 64 + Math.random() * 64; g.beginPath(); g.moveTo(x, 0); g.bezierCurveTo(x + Math.random() * 8 - 4, 90, x + Math.random() * 8 - 4, 170, x, 256); g.stroke(); }
    g.fillStyle = '#150b05'; g.fillRect(i * 64, 0, 3, 256);
  }
  return new THREE.CanvasTexture(c);
}
function glow() {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  for (let i = 0; i <= 10; i++) r.addColorStop(i / 10, `rgba(255,255,255,${(1 - i / 10) ** 2.4})`); g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

export async function loadAssets(progress) {
  const names = Object.keys(sources); let done = 0;
  await Promise.all(names.map(async name => {
    const t = await new THREE.TextureLoader().loadAsync(sources[name]);
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; tex[name] = t; progress(++done / names.length);
  }));
  tex.wood = wood(); tex.glow = glow();
  for (const n of ['floor', 'wall', 'wood']) { tex[n].wrapS = tex[n].wrapT = THREE.RepeatWrapping; tex[n].colorSpace = THREE.SRGBColorSpace; tex[n].anisotropy = 8; }
}
