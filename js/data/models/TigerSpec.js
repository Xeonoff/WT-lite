export const TIGER_DIMENSIONS = {
  variant: 'Pz.Kpfw. VI Tiger Ausf. E, ранний выпуск 1943 г., 8,8 cm KwK 36 L/56',
  hullLength: 6.316, lengthWithGun: 8.45, width: 3.705, widthOverTracks: 3.56, height: 3.0, clearance: 0.47,
  mass: 57, crew: 5, turretRing: 1.85,
  track: { width: 0.725, pitch: 0.13, links: 96 },
  gun: { name: '8,8 cm KwK 36 L/56', calibre: 88, barrelCalibres: 56, elevation: [-8, 15] },
  ammo: { main: 92, mg: 5100 },
  engine: 'Maybach HL 230 P45, V12, 700 л. с.',
  fuel: '530 л',
};

export const MODULE_CATEGORIES = {
  engine:       { name: 'Двигатель', color: '#e0782f' },
  cooling:      { name: 'Охлаждение', color: '#46b3c9' },
  transmission: { name: 'Трансмиссия', color: '#8f62c4' },
  fuel:         { name: 'Топливные баки', color: '#e3c13b' },
  ammo:         { name: 'Боеукладка', color: '#d8413a' },
  weapon:       { name: 'Вооружение', color: '#7c8592' },
  optics:       { name: 'Приборы наблюдения', color: '#8fd3f0' },
  radio:        { name: 'Связь', color: '#3f6fd8' },
  electric:     { name: 'Электрооборудование', color: '#57b05a' },
  turretDrive:  { name: 'Поворот башни', color: '#c65fa8' },
  suspension:   { name: 'Торсионы подвески', color: '#99a08a' },
  structure:    { name: 'Полик башни', color: '#a8ad9c' },
};

export const CREW_ROLES = {
  commander: { name: 'Командир танка', color: '#d8413a', place: 'башня, слева сзади, под командирской башенкой' },
  gunner:    { name: 'Наводчик', color: '#e3a33b', place: 'башня, слева от орудия; прицел TZF 9b' },
  loader:    { name: 'Заряжающий', color: '#2fae8f', place: 'башня, справа от орудия; люк в крыше' },
  driver:    { name: 'Механик-водитель', color: '#3f6fd8', place: 'слева в отделении управления; смотровой прибор в лобовом листе' },
  radio:     { name: 'Стрелок-радист', color: '#8f62c4', place: 'справа в отделении управления; курсовой MG 34' },
};

const TAN = angle => Math.tan(angle * Math.PI / 180);
export const H = {
  bottom: 0.47, roof: 1.80, halfLow: 0.92, halfUp: 1.57,
  noseZ: 2.93, noseTopY: 1.16, noseBotY: 0.76, lowBotZ: 2.35, driverBaseZ: 2.15,
  rearZ: -3.04, rearKneeY: 0.80, engineZ: -1.45,
  turretZ: -0.22, ringR: 0.925, // центр погона смещён на 165 мм к корме от середины корпуса
};
H.sponson = H.noseTopY + (H.noseZ - H.driverBaseZ) * TAN(10);     // верхний носовой лист: 10° к горизонту
H.noseBotZ = H.noseZ - (H.noseTopY - H.noseBotY) * TAN(24);       // НЛД: обратный наклон, 66° к горизонту
H.driverTopZ = H.driverBaseZ - (H.roof - H.sponson) * TAN(10);    // лобовой лист: 80° к горизонту
H.rearBotZ = H.rearZ + (H.rearKneeY - H.bottom) * TAN(48);
export const TRACK = { x: 1.411, width: 0.725, pitch: 0.13 };            // колея 2822 мм
export const ROAD = { r: 0.40, y: 0.455, z0: 1.77, step: 0.515, n: 8 };  // опорная длина 3605 мм
const SIDE_SHIFT = 0.04;                                          // катки левого борта смещены вперёд
export const axleZ = (i, s) => ROAD.z0 - i * ROAD.step + s * SIDE_SHIFT;

export const GUN_MOUNT = { forward: 1.22, up: 0.42, muzzle: 4.25 };
