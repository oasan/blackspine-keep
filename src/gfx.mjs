// Уровни графики и правила их выбора. Без three.js — чтобы проверять тестами.
export const TIERS = {
  //     разрешение: старт и нижняя граница; torches — ламп от факелов; oct — октавы шума в дымке и пламени
  low:  { name: 'низкая',  pr: 1,    min: 0.6, post: false, lite: true,  torches: 2, fx: false, moon: 0,    heroShadow: false, samples: 0, oct: 2, webs: 2, sparks: 0.5 },
  mid:  { name: 'средняя', pr: 1.25, min: 0.8, post: true,  lite: false, torches: 3, fx: true,  moon: 1024, heroShadow: false, samples: 2, oct: 3, webs: 3, sparks: 1 },
  high: { name: 'высокая', pr: 1.75, min: 0.8, post: true,  lite: false, torches: 4, fx: true,  moon: 2048, heroShadow: true,  samples: 4, oct: 4, webs: 3, sparks: 1 }
};
export const ORDER = ['low', 'mid', 'high'];
const BUDGET = 11;                                  // мс на кадр: запас до 16,7 — в бою тяжелее, чем на входе
const ACCEPT = 15;                                  // уровень выше берём, если он укладывается хотя бы впритык: ошибёмся — Watch понизит
const TRY_NEXT = { low: 5, mid: 7 };                // следующий уровень пробуем, только если текущий идёт легко

// measure(tier) → мс на кадр. Идём снизу вверх: слабое устройство не увидит тяжёлых уровней.
export function pickTier(measure) {
  let best = 'low', ms = 0;
  for (const tier of ORDER) {
    const t = measure(tier); if (tier !== 'low' && t > ACCEPT) break;
    best = tier; ms = t; if (t > (TRY_NEXT[tier] ?? 0)) break;
  }
  const { pr, min } = TIERS[best];
  return { tier: best, ms, scale: best === 'low' && ms > BUDGET ? Math.max(min / pr, Math.sqrt(BUDGET / ms)) : 1 };
}

// Следит за частотой кадров в игре. frame() возвращает true, когда пора упростить картинку.
export class Watch {
  constructor() { this.idles = []; this.base = 1 / 60; this.reset(); }
  reset(grace = 1) { this.grace = grace; this.time = this.frames = this.bad = 0; }
  // В меню ничего не рисуется: видно, на сколько кадров способен сам экран (энергосбережение часто даёт 30)
  idle(real) { if (real > 0.004 && real < 0.1) { this.idles.push(real); if (this.idles.length > 40) this.idles.shift(); if (this.idles.length >= 15) this.base = [...this.idles].sort((a, b) => a - b)[this.idles.length >> 1]; } }
  frame(real) {
    if (real > 1) return false;                     // вкладку сворачивали
    if (this.grace > 0) { this.grace -= real; return false; }
    this.time += real; this.frames++; if (this.time < 1.5) return false;
    const avg = this.time / this.frames; this.time = this.frames = 0;
    if (avg <= Math.max(0.025, this.base * 1.25)) { this.bad = 0; return false; }
    this.bad += avg > 1 / 15 ? 2 : 1; if (this.bad < 2) return false;
    this.bad = 0; return true;
  }
}
// Что делать, когда медленно: в «авто» — уровень ниже, иначе — меньше разрешение. null — упрощать уже нечего.
export function easier(tier, quality, auto) {
  if (auto && tier !== 'low') { const t = ORDER[ORDER.indexOf(tier) - 1]; return { tier: t, quality: null }; }
  const { min } = TIERS[tier]; return quality > min + 0.01 ? { tier, quality: Math.max(min, quality * 0.8) } : null;
}
