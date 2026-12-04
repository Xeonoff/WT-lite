// Размеры и оси в системе координат модели (+Z вперёд).
export const H = { roof: 1.57, turretZ: 0.48, fenderBottom: 1.18 };
export const GUN_MOUNT = { forward: 0.67, up: 0.35, muzzle: 1.6645 };
export const TRACK = { x: 0.98, width: 0.305, pitch: 0.155 };
export const ROAD = { y: 0.445, r: 0.414, z: [1.63, 0.54, -0.56, -1.67] };
export const REAR = { z: -2.42, y: 0.82, r: 0.29 };
export const FRONT = { z: 2.40, y: 0.79, r: 0.27 };

export const MODULE_CATEGORIES = {
  engine: { name: 'Силовая установка', color: '#a27049' },
  transmission: { name: 'Трансмиссия', color: '#907658' },
  cooling: { name: 'Охлаждение', color: '#719b98' },
  suspension: { name: 'Ходовая', color: '#98a3a2' },
  controls: { name: 'Управление', color: '#677d83' },
  turret: { name: 'Башенное оборудование', color: '#b59965' },
  ammo: { name: 'Боекомплект', color: '#a7834f' },
  fuel: { name: 'Топливная система', color: '#73865c' },
  optics: { name: 'Наблюдение', color: '#647f82' },
  weapon: { name: 'Вооружение', color: '#758080' },
};
