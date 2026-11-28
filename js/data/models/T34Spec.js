export const T34_DIMENSIONS = {
  variant: 'Т-34 обр. 1941 г., сварная башня, 76-мм Ф-34',
  hullLength: 5.92, lengthWithGun: 6.62, width: 3.0, height: 2.405, clearance: 0.40,
  mass: 28, crew: 4, turretRing: 1.42,
  track: { width: 0.55, pitch: 0.172, links: 74 },
  gun: { name: '76-мм Ф-34', calibre: 76.2, barrelCalibres: 41.5, elevation: [-5, 26] },
  ammo: { main: '77 (чемоданы на полу и укладки на стенках боевого отделения)', mg: '46–49 дисков по 63 патрона' },
  engine: 'В-2-34, 12-цил. дизель, 500 л. с.',
  fuel: '460 л в 6 внутренних баках по бортам',
};

export const MODULE_CATEGORIES = {
  engine:       { name: 'Двигатель', color: '#e0782f' },
  cooling:      { name: 'Охлаждение', color: '#46b3c9' },
  transmission: { name: 'Трансмиссия', color: '#8f62c4' },
  fuel:         { name: 'Топливные баки', color: '#e3c13b' },
  oil:          { name: 'Масляные баки', color: '#a9743f' },
  ammo:         { name: 'Боеукладка', color: '#d8413a' },
  weapon:       { name: 'Вооружение', color: '#7c8592' },
  optics:       { name: 'Приборы наблюдения', color: '#8fd3f0' },
  radio:        { name: 'Связь', color: '#3f6fd8' },
  electric:     { name: 'Электрооборудование', color: '#57b05a' },
  air:          { name: 'Воздушный пуск', color: '#c3c8ce' },
  turretDrive:  { name: 'Поворот башни', color: '#c65fa8' },
  suspension:   { name: 'Пружины подвески', color: '#99a08a' },
};

export const CREW_ROLES = {
  commander: { name: 'Командир-наводчик', color: '#d8413a', place: 'башня, слева от орудия; сам наводит пушку (ТМФД-7, ПТ-4-7)' },
  loader:    { name: 'Заряжающий', color: '#2fae8f', place: 'башня, справа от орудия; бортовой смотровой прибор' },
  driver:    { name: 'Механик-водитель', color: '#3f6fd8', place: 'слева в отделении управления; люк в ВЛД' },
  radio:     { name: 'Стрелок-радист', color: '#8f62c4', place: 'справа в отделении управления; курсовой ДТ в ВЛД' },
};

export const H = {
  bottom: 0.40, nose: 0.80, sponson: 1.13, roof: 1.66, rearTip: 0.95,
  halfLow: 0.89, halfSp: 1.43, halfRoof: 0.985,
  noseZ: 2.96, rearZ: -2.96, turretZ: 0.55, ringR: 1.42 / 2,
};
export const TRACK = { x: 1.225, width: 0.55, pitch: 0.172 };
export const ROAD = { r: 0.415, y: 0.452, z: [1.92, 0.96, 0, -0.96, -1.92] };
export const GUN_MOUNT = { forward: 0.62, up: 0.36, muzzle: 2.495 };
