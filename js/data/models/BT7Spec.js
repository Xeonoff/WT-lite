// Размеры и оси в системе координат модели (+Z вперёд).
export const H = { roof: 1.57, turretZ: 0.48, fenderBottom: 1.18 };
export const GUN_MOUNT = { forward: 0.67, up: 0.35, muzzle: 1.6645 };
export const TRACK = { x: 0.98, width: 0.305, pitch: 0.155 };
export const ROAD = { y: 0.445, r: 0.414, z: [1.63, 0.54, -0.56, -1.67] };
export const REAR = { z: -2.42, y: 0.82, r: 0.29 };
export const FRONT = { z: 2.40, y: 0.79, r: 0.27 };
export const DRIVER_HATCH = { w: 0.60, h: 0.075, d: 0.53, y: 1.445, z: 1.39, pitch: 0.413 };

// Поперечные сечения: продольная координата, полуширина, высота днища и крыши.
const HULL_SECTIONS = [
  [-2.78, 0.74, 0.72, 1.13], [-2.46, 0.86, 0.43, 1.48], [-0.65, 0.88, 0.40, 1.57],
  [1.04, 0.86, 0.40, 1.57], [1.68, 0.64, 0.41, 1.29], [2.78, 0.30, 0.68, 0.80],
];

export function hullPanels() {
  const rings = HULL_SECTIONS.map(([z, w, bottom, top]) => [[-w, bottom, z], [w, bottom, z], [w, top, z], [-w, top, z]]);
  const panels = [{ name: "Корма", zone: "rear", points: [...rings[0]].reverse() }];
  for (let i = 0; i < rings.length - 1; i++) {
    const a = rings[i], b = rings[i + 1];
    const bands = [["Днище", "bottom"], ["Левый борт", "side"], ["Настил", "roof"], ["Правый борт", "side"]];
    if (i === 3) bands[2] = ["Верхний лобовой лист", "front"];
    if (i === 4) bands[2] = ["Носовой скос", "nose"];
    bands.forEach(([name, zone], j) => {
      const k = (j + 1) % 4;
      panels.push({ name, zone, points: [a[j], a[k], b[k], b[j]] });
    });
  }
  panels.push({ name: "Носовая плита", zone: "lower", points: rings.at(-1) });
  return panels;
}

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
