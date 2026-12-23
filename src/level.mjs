// Геометрия башни и расстановка. Единица — метр, пол этажа k находится на высоте k * FH.
export const FH = 7;          // высота этажа
export const SLAB = 0.8;      // толщина перекрытия
export const HALF = 13;       // половина ширины башни внутри
export const FLOORS = 8;
export const DARK_FLOOR = 5;
export const floorY = k => k * FH;

export const NAMES = [
  'Врата башни', 'Каменный ярус', 'Заросшая галерея', 'Хранилище ключа',
  'Ритуальный зал', 'Тёмный склеп', 'Темница', 'Крыша башни'
];

// ladders[k] ведёт с этажа k на k + 1
export const LADDERS = [5, -9, 10, -6, 10.5, -10, 9];

// gaps — проломы в полу; spikes и blades работают по таймеру со сдвигом фазы
export const LEVEL = [
  { crates: [[-3.4, 1.3, 1.1]], pots: [-7.5, 0.5, 8], coins: [-5.5, -4.6, [-3.4, 2.1], 1.8, 2.6], torches: [-8.6, -1.6, 7.2], gaps: [], spikes: [], blades: [] },
  { crates: [], pots: [9.5, 11, -11.4], coins: [3, 2.2, -2.2, -3, -6.8], torches: [8, -2.8, -11], gaps: [], spikes: [], blades: [], crystal: [11.9, 0.8] },
  { crates: [[-5.6, 1.2, 1.1]], pots: [-11.6, 8.6], coins: [[-3, 1.9], [-1.8, 2.5], [-0.6, 1.9], 5, 6], torches: [-7.4, 1.4, 8.2], gaps: [[-3, -0.6]], spikes: [], blades: [], heart: [11.9, 0.8] },
  { crates: [], pots: [3, 11.8, -2.9], coins: [7.4, [5.6, 2], 3.8, -2, -4], torches: [8, 1.4, -4.2, -11.2], gaps: [], spikes: [5.6], blades: [], chest: -9.2, key: -11.6 },
  { crates: [], pots: [-3.6, 12], coins: [-2, 0.7, 3.2, 7, 8], torches: [-8.4, 0.7, 8.9], gaps: [], spikes: [], blades: [-1, 2.4], crystal: [-12.1, 0.8] },
  { crates: [], pots: [6.8, -11.9], coins: [8, 4.5, [-3, 2.3], -6, -8], torches: [], gaps: [[-4.1, -1.9]], spikes: [], blades: [], heart: [12.1, 0.8], crystal: [-0.6, 0.8] },
  { crates: [[-1.4, 1.2, 1.1]], pots: [-12, 6.8, 11.6], coins: [-7, [-4.4, 2.1], -3, 1, 6], torches: [-8, 1.2, 7.4], gaps: [], spikes: [-4.4, 0.3], blades: [-6.6], heart: [12, 0.8] },
  { crates: [], pots: [11.8], coins: [], torches: [11.2, -9.2], gaps: [], spikes: [], blades: [], heart: [11, 0.8] }
];

export const WEBS = [
  { floor: 1, x: 0.4 }, { floor: 2, x: 3.2 }, { floor: 3, x: 0 }, { floor: 4, x: 5.4 },
  { floor: 5, x: 2 }, { floor: 6, x: 4 }
];

// Паук с web: i просыпается от вибрации паутины i.
export const ENEMIES = [
  { kind: 'spider', floor: 1, x: -5, web: 0 },
  { kind: 'spider', floor: 2, x: 7, web: 1, lo: 0.6 },
  { kind: 'drop', floor: 2, x: -7.4, hi: -3.6 },
  { kind: 'spider', floor: 3, x: -8, web: 2 },
  { kind: 'spider', floor: 4, x: 8, web: 3, lo: 3.4 },
  { kind: 'ling', floor: 5, x: 6, lo: -1.2 }, { kind: 'ling', floor: 5, x: 5.2, lo: -1.2 }, { kind: 'ling', floor: 5, x: 0.2, lo: -1.2 },
  { kind: 'spider', floor: 5, x: -7.4, web: 4, hi: -4.8 },
  { kind: 'drop', floor: 6, x: 2.2 }, { kind: 'spider', floor: 6, x: 7, web: 5, lo: 2 },
  { kind: 'ling', floor: 6, x: -2.9, hi: -2.2, lo: -5 },
  { kind: 'queen', floor: 7, x: -4 }
];

export const PORTALS = [
  { floor: 0, x: 10.4, to: 1 }, { floor: 4, x: -10.6, to: 0 },
  { floor: 7, x: -10.8, exit: true }
];
export const START = { floor: 0, x: -10.8 };
