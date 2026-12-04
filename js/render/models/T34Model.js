/**
 * Т-34 обр. 1941 г. (сварная башня, 76-мм пушка Ф-34) — процедурная модель для three.js.
 *
 * Система координат: 1 ед. = 1 м; +Z — нос, +Y — вверх, +X — левый борт.
 * Начало координат — центр танка на уровне грунта.
 *
 * Иерархия:  T-34 › hull › turret (поворот вокруг Y) › gun (качание вокруг X)
 * Слои (userData.kind): armor | detail | running | module | crew
 *   armor  — броневые листы, каждый отдельный меш: { zone, thickness (мм), angle (° от вертикали) }
 *   module — внутренние агрегаты (хитбоксы модулей): { id, cat, name, desc, placement }
 *   crew   — члены экипажа: { id, role, name }
 *
 * API совпадает с kv1-model.js, поэтому обе модели подключаются в игру одинаково.
 *
 * Источники: ru.wikipedia.org/wiki/Т-34 (таблица ТТХ, разделы «Броневой корпус и башня»,
 * «Вооружение», «Двигатель и трансмиссия», «Ходовая часть»), фото Т-34 обр. 1941 г.
 * в музеях Кубинки и Паролы. Положение агрегатов, не описанное в источниках, помечено placement: 'estimate'.
 */
import { barrelGeometry, barrelMaterial } from "./Barrel.js";
import * as THREE from 'three';
import { mergeGeometries as merge } from './KV1Model.js';
import { T34_DIMENSIONS, MODULE_CATEGORIES, CREW_ROLES, H, TRACK, ROAD, GUN_MOUNT } from '../../data/models/T34Spec.js';
import { createTrackBelt } from './TrackBelt.js';

const DEG = Math.PI / 180;
const MM = 0.001;
const V = (x, y, z) => new THREE.Vector3(x, y, z);

/* ───────────────────────── Справочные данные ───────────────────────── */

/** Строки таблицы ТТХ для вьюера. */
export const SPEC_ROWS = [
  ['Длина корпуса', '5 920 мм'], ['Длина с пушкой', '6 620 мм'], ['Ширина', '3 000 мм'], ['Высота', '2 405 мм'],
  ['Клиренс', '400 мм'], ['Боевая масса', '≈ 28 т'], ['Погон башни', 'Ø 1 420 мм'],
  ['Орудие', '76-мм Ф-34, 41,5 клб (3 162 мм)'], ['Углы ВН', '−5…+26°'], ['Двигатель', 'В-2-34, 500 л. с.'],
  ['Гусеница', '550 мм, шаг 172 мм'], ['Подвеска', 'Кристи, 5 сдвоенных катков Ø830 мм на борт'], ['Экипаж', '4 чел.'],
];

export const ARMOR_ZONES = {
  'hull.front.upper':   { short: 'ВЛД', name: 'Верхний лобовой лист', mm: 45, angle: 60 },
  'hull.front.lower':   { short: 'НЛД', name: 'Нижний лобовой лист', mm: 45, angle: 53 },
  'hull.side.upper':    { short: 'Борт ↑', name: 'Борт корпуса, верхний (наклонный)', mm: 40, angle: 40 },
  'hull.side.lower':    { short: 'Борт ↓', name: 'Борт корпуса, нижний', mm: 45, angle: 0 },
  'hull.sponson.floor': { short: 'Полка', name: 'Днище надгусеничной полки', mm: 13, angle: 90, est: true },
  'hull.roof.turret':   { short: 'Крыша', name: 'Крыша подбашенной коробки', mm: 20, angle: 90 },
  'hull.roof.engine':   { short: 'Крыша МТО', name: 'Крыша моторно-трансмиссионного отделения', mm: 16, angle: 90 },
  'hull.rear.upper':    { short: 'Корма ↑', name: 'Кормовой лист, верхний', mm: 40, angle: 47 },
  'hull.rear.lower':    { short: 'Корма ↓', name: 'Кормовой лист, нижний', mm: 40, angle: 45 },
  'hull.bottom.front':  { short: 'Днище', name: 'Днище, лобовая часть', mm: 16, angle: 90 },
  'hull.bottom.rear':   { short: 'Днище', name: 'Днище под МТО', mm: 13, angle: 90 },
  'hull.bottom.aft':    { short: 'Днище', name: 'Днище, кормовая оконечность', mm: 40, angle: 90 },
  'turret.front':       { short: 'Лоб башни', name: 'Лоб башни (полуцилиндр)', mm: 45, angle: '0–60' },
  'turret.mantlet':     { short: 'Маска', name: 'Маска орудия Ф-34 (литая)', mm: 40, angle: 0 },
  'turret.side':        { short: 'Борт башни', name: 'Борт башни (скруглённые скулы)', mm: 45, angle: 30 },
  'turret.rear':        { short: 'Корма башни', name: 'Корма башни', mm: 45, angle: 30 },
  'turret.niche.floor': { short: 'Ниша', name: 'Днище кормовой ниши', mm: 13, angle: 90 },
  'turret.niche.wall':  { short: 'Ниша', name: 'Стенка под нишей', mm: 45, angle: 0, est: true },
  'turret.roof':        { short: 'Крыша башни', name: 'Крыша башни', mm: 15, angle: '84–90' },
};

export const COMPARTMENTS = [
  { id: 'control', name: 'Отделение управления', z: [1.20, 2.75], color: '#3f6fd8' },
  { id: 'fighting', name: 'Боевое отделение', z: [-0.55, 1.20], color: '#d8413a' },
  { id: 'mto', name: 'Моторно-трансмиссионное отделение', z: [-2.6, -0.55], color: '#e0782f' },
];

const ARMOR_RAMP = [[10, '#4b3a8e'], [20, '#3b5ba5'], [30, '#3a8bc0'], [40, '#35ab9a'], [60, '#a9c23c'], [75, '#f0a02e'], [90, '#dc5236'], [100, '#9e1f3c']];
export const ARMOR_RAMP_STOPS = ARMOR_RAMP;

export function armorColor(mm) {
  const r = ARMOR_RAMP;
  if (mm <= r[0][0]) return new THREE.Color(r[0][1]);
  for (let i = 1; i < r.length; i++) {
    if (mm <= r[i][0]) {
      const t = (mm - r[i - 1][0]) / (r[i][0] - r[i - 1][0]);
      return new THREE.Color(r[i - 1][1]).lerp(new THREE.Color(r[i][1]), t);
    }
  }
  return new THREE.Color(r[r.length - 1][1]);
}

/* ───────────────────────── Основные размеры ───────────────────────── */

const zGlacis = y => H.noseZ - (y - H.nose) * Math.tan(60 * DEG);   // ВЛД 60° от вертикали
const zRearUp = y => H.rearZ + (y - H.rearTip) * Math.tan(47 * DEG); // корма 47°
const Z = {
  lowFront: H.noseZ - (H.nose - H.bottom) * Math.tan(53 * DEG),      // НЛД 53°
  lowRear: H.rearZ + (H.rearTip - H.bottom) * Math.tan(45 * DEG),    // нижняя корма 45°
  spFront: zGlacis(H.sponson), spRear: zRearUp(H.sponson),
  roofFront: zGlacis(H.roof), roofRear: zRearUp(H.roof),
};
const halfAt = y => H.halfSp - (y - H.sponson) * Math.tan(40 * DEG); // наклонный борт 40°

const IDLER = { z: 2.60, y: 0.56, r: 0.30 };
const SPROCKET = { z: -2.58, y: 0.55, r: 0.31 };
const GUN_PIVOT = V(0, GUN_MOUNT.up, GUN_MOUNT.forward);

/* ───────────────────────── Геометрические утилиты ───────────────────────── */

function planeFrame(pts, interior) {
  const n = new THREE.Vector3();
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    n.x += (a.y - b.y) * (a.z + b.z);
    n.y += (a.z - b.z) * (a.x + b.x);
    n.z += (a.x - b.x) * (a.y + b.y);
  }
  n.normalize();
  const c = pts.reduce((s, p) => s.add(p), new THREE.Vector3()).multiplyScalar(1 / pts.length);
  if (n.dot(c.clone().sub(interior)) < 0) n.negate();
  const o = pts[0].clone();
  const u = pts[1].clone().sub(o);
  u.sub(n.clone().multiplyScalar(u.dot(n))).normalize();
  const v = new THREE.Vector3().crossVectors(n, u);
  return { o, u, v, n, c };
}

const to2D = (p, f) => { const d = p.clone().sub(f.o); return new THREE.Vector2(d.dot(f.u), d.dot(f.v)); };

function plateGeometry(pts, t, interior, holes = []) {
  const f = planeFrame(pts, interior);
  const shape = new THREE.Shape(pts.map(p => to2D(p, f)));
  for (const h of holes) shape.holes.push(new THREE.Path(h.map(p => to2D(p, f))));
  const g = new THREE.ExtrudeGeometry(shape, { depth: t, bevelEnabled: false, curveSegments: 1 });
  g.translate(0, 0, -t);
  g.applyMatrix4(new THREE.Matrix4().makeBasis(f.u, f.v, f.n).setPosition(f.o));
  return { geometry: g, frame: f };
}

function circle3D(cx, y, cz, r, n = 48) {
  const out = [];
  for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; out.push(V(cx + Math.cos(a) * r, y, cz + Math.sin(a) * r)); }
  return out;
}

function cylGeo(r, len, axis = 'y', seg = 20, r2 = r) {
  const g = new THREE.CylinderGeometry(r2, r, len, seg);
  if (axis === 'x') g.rotateZ(-Math.PI / 2);
  if (axis === 'z') g.rotateX(Math.PI / 2);
  return g;
}

function colorize(g, hex) {
  const c = new THREE.Color(hex);
  const n = g.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return g;
}

function limb(a, b, r, mat) {
  const d = b.clone().sub(a);
  const len = Math.max(0.001, d.length() - 2 * r);
  const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 4, 10), mat);
  m.position.copy(a).add(b).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize());
  return m;
}

/* ───────────────────────── Ходовая часть: геометрия ───────────────────────── */

/** Диск колеса (ось Y до поворота): профиль тарелки со ступицей. */
function dishProfile(R, w, dish) {
  const h = w / 2;
  return [
    [0.001, -h * 0.6], [0.08, -h * 0.6], [0.085, -h * 0.25], [R * 0.75, -h * dish], [R * 0.9, -h * 0.8], [R, -h * 0.8],
    [R, h * 0.8], [R * 0.9, h * 0.8], [R * 0.75, h * dish], [0.085, h * 0.25], [0.08, h * 0.6], [0.001, h * 0.6],
  ].map(([x, y]) => new THREE.Vector2(x, y));
}
function ribbedDisc(R, w, ribs, x) {
  const parts = [new THREE.LatheGeometry(dishProfile(R, w, 0.2), 36)];
  for (let i = 0; i < ribs; i++) {
    const a = (i / ribs) * Math.PI * 2;
    for (const side of [-1, 1]) {
      const s = new THREE.BoxGeometry(0.04, R * 0.55, 0.02);
      s.translate(0, R * 0.48, side * w * 0.22);
      s.rotateZ(a);
      parts.push(s.rotateX(Math.PI / 2));
    }
  }
  const g = merge(parts);
  g.rotateZ(Math.PI / 2);
  g.translate(x, 0, 0);
  return g;
}
function tireGeo(Ri, Ro, w, x) {
  const p = [[Ri, -w / 2], [Ro - 0.02, -w / 2], [Ro, -w / 2 + 0.02], [Ro, w / 2 - 0.02], [Ro - 0.02, w / 2], [Ri, w / 2]].map(([a, b]) => new THREE.Vector2(a, b));
  const g = new THREE.LatheGeometry(p, 40);
  g.rotateZ(Math.PI / 2); g.translate(x, 0, 0);
  return g;
}

function roadWheelGeometries() {
  const steel = merge([ribbedDisc(0.34, 0.12, 8, 0.11), ribbedDisc(0.34, 0.12, 8, -0.11), cylGeo(0.06, 0.34, 'x', 14),
    cylGeo(0.10, 0.04, 'x', 18).translate(0.19, 0, 0), cylGeo(0.10, 0.04, 'x', 18).translate(-0.19, 0, 0)]);
  const rubber = merge([tireGeo(0.33, ROAD.r, 0.14, 0.11), tireGeo(0.33, ROAD.r, 0.14, -0.11)]);
  return { steel, rubber };
}
function idlerGeometry() {
  return merge([ribbedDisc(IDLER.r, 0.10, 6, 0.11), ribbedDisc(IDLER.r, 0.10, 6, -0.11), cylGeo(0.06, 0.36, 'x', 14)]);
}
function sprocketGeometry() {
  const parts = [];
  for (const x of [0.115, -0.115]) {
    const d = new THREE.LatheGeometry(dishProfile(SPROCKET.r, 0.05, 0.4), 32);
    d.rotateZ(Math.PI / 2); d.translate(x, 0, 0); parts.push(d);
  }
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const r = cylGeo(0.05, 0.20, 'x', 12);
    r.translate(0, Math.cos(a) * 0.255, Math.sin(a) * 0.255);
    parts.push(r);
  }
  parts.push(cylGeo(0.13, 0.30, 'x', 18), cylGeo(0.09, 0.06, 'x', 16).translate(0.18, 0, 0));
  return merge(parts);
}
function trackLinkGeometry(horn) {
  const parts = [];
  const plate = new THREE.BoxGeometry(TRACK.width, 0.035, 0.162); plate.translate(0, -0.0175, 0); parts.push(plate);
  for (const x of [-0.19, 0, 0.19]) { const c = new THREE.BoxGeometry(0.13, 0.012, 0.035); c.translate(x, -0.041, 0.03); parts.push(c); }
  for (const x of [-0.19, 0.19]) { const c = new THREE.BoxGeometry(0.05, 0.012, 0.11); c.translate(x, -0.041, -0.02); parts.push(c); }
  const pin = cylGeo(0.016, TRACK.width + 0.02, 'x', 8); pin.translate(0, -0.017, 0.078); parts.push(pin);
  if (horn) { const h = new THREE.BoxGeometry(0.07, 0.10, 0.10); h.translate(0, 0.05, 0); parts.push(h); }
  return merge(parts);
}

const belt = createTrackBelt(SPROCKET, IDLER, ROAD, ROAD.z, TRACK, 2);
const { linkCount, linkPitch } = belt;
export const layoutTrack = belt.layoutTrack;

export function createT34(options = {}) {
  const root = new THREE.Group(); root.name = 'T-34';
  const hull = new THREE.Group(); hull.name = 'hull'; root.add(hull);
  const turret = new THREE.Group(); turret.name = 'turret';
  turret.position.set(0, H.roof, H.turretZ); hull.add(turret);
  const gun = new THREE.Group(); gun.name = 'gun'; gun.position.copy(GUN_PIVOT); turret.add(gun);

  const reg = { armor: [], screens: [], details: [], running: [], tracks: [], modules: [], crew: [], zones: [] };
  const section = new THREE.Plane(V(-1, 0, 0), 1000);
  const clip = [section];
  const std = (color, rough = 0.7, metal = 0.2, extra = {}) =>
    new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, envMapIntensity: 0.45, clippingPlanes: clip, ...extra });

  const mats = {
    paint: options.paint ?? std('#4a5634', 0.8, 0.15),
    paintDark: options.paintDark ?? std('#3a442b', 0.82, 0.18),
    steel: std('#5e5b53', 0.55, 0.55),
    darkSteel: std('#33312d', 0.6, 0.5),
    track: std('#3b3833', 0.72, 0.55),
    rubber: std('#1f1f1d', 0.92, 0.0),
    glass: std('#6f8fa3', 0.15, 0.3),
    lamp: std('#d9dcc8', 0.2, 0.4, { emissive: '#353520' }),
    ghost: std('#7d8a6c', 0.8, 0, { transparent: true, opacity: 0.07, depthWrite: false }),
    ghostRunning: std('#5e5b53', 0.7, 0.3, { transparent: true, opacity: 0.22, depthWrite: false }),
    edgeDark: new THREE.LineBasicMaterial({ color: '#1b1f18', transparent: true, opacity: 0.55, clippingPlanes: clip }),
    edgeFaint: new THREE.LineBasicMaterial({ color: '#566052', transparent: true, opacity: 0.45, depthWrite: false, clippingPlanes: clip }),
    rounds: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, metalness: 0.8 }),
    skin: new THREE.MeshStandardMaterial({ color: '#c8a084', roughness: 0.8 }),
    helmet: new THREE.MeshStandardMaterial({ color: '#2c2621', roughness: 0.9 }),
  };
  const barrelPaint = barrelMaterial(mats.paint);
  const barrelSteel = barrelMaterial(mats.darkSteel);
  const armorMats = new Map();
  const armorMat = mm => {
    if (!armorMats.has(mm)) armorMats.set(mm, std(armorColor(mm), 0.62, 0.05));
    return armorMats.get(mm);
  };
  const modMats = {}, modDim = {};
  for (const [k, c] of Object.entries(MODULE_CATEGORIES)) {
    modMats[k] = new THREE.MeshStandardMaterial({ color: c.color, roughness: 0.5, metalness: 0.15, emissive: c.color, emissiveIntensity: 0.18 });
    modDim[k] = new THREE.MeshStandardMaterial({ color: c.color, roughness: 0.6, transparent: true, opacity: 0.16, depthWrite: false });
  }

  /* ── регистрация объектов ── */
  function addEdges(mesh, geometry) {
    const e = new THREE.LineSegments(new THREE.EdgesGeometry(geometry, 20), mats.edgeFaint);
    e.raycast = () => {}; e.visible = false; e.userData.kind = 'edge';
    mesh.add(e);
  }
  function plate(parent, zone, pts, mm, interior, opts = {}) {
    const { geometry, frame } = plateGeometry(pts, mm * MM, interior, opts.holes);
    const mesh = new THREE.Mesh(geometry, mats.paint);
    mesh.name = zone;
    mesh.castShadow = mesh.receiveShadow = true;
    const angle = Math.round(Math.asin(Math.min(1, Math.abs(frame.n.y))) / DEG);
    mesh.userData = { kind: 'armor', zone, thickness: mm, angle, spaced: false, baseMat: mats.paint };
    addEdges(mesh, geometry);
    parent.add(mesh);
    reg.armor.push(mesh);
    return mesh;
  }
  function detail(parent, mesh, label, mat = mats.paint, xray = 'hide') {
    mesh.material = mat;
    mesh.castShadow = true; mesh.receiveShadow = true;
    mesh.userData = { ...mesh.userData, kind: 'detail', label, baseMat: mat, xray };
    parent.add(mesh);
    reg.details.push(mesh);
    return mesh;
  }
  const dmesh = (geo, x, y, z) => { const m = new THREE.Mesh(geo); m.position.set(x, y, z); return m; };
  function running(parent, mesh, label, mat) {
    mesh.material = mat;
    mesh.castShadow = true; mesh.receiveShadow = true;
    mesh.userData = { kind: 'running', label, baseMat: mat };
    parent.add(mesh);
    reg.running.push(mesh);
    return mesh;
  }
  function module(parent, id, cat, name, desc, meshes, placement = 'source') {
    const g = new THREE.Group();
    g.name = 'module:' + id;
    g.userData = { kind: 'module', id, cat, name, desc, placement };
    for (const m of meshes) {
      if (!m.isInstancedMesh) m.material = modMats[cat];
      m.userData.moduleId = id;
      m.userData.baseMat = m.material;
      g.add(m);
    }
    g.visible = false;
    parent.add(g);
    reg.modules.push(g);
    return g;
  }
  const box = (w, h, d, x, y, z, rx = 0, ry = 0, rz = 0) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d)); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); return m;
  };
  const cyl = (r, l, axis, x, y, z, seg = 20) => { const m = new THREE.Mesh(cylGeo(r, l, axis, seg)); m.position.set(x, y, z); return m; };

  /* ══════════════ БРОНЕКОРПУС ══════════════ */
  const hullIn = V(0, 1.0, 0);
  const sym = (pts) => [...pts, ...pts.slice().reverse().map(p => V(-p.x, p.y, p.z))];

  // ВЛД 45/60°: одна плита на всю ширину, расширяется над гусеницами
  plate(hull, 'hull.front.upper', sym([
    V(H.halfLow, H.nose, H.noseZ), V(H.halfLow, H.sponson, Z.spFront), V(H.halfSp, H.sponson, Z.spFront), V(H.halfRoof, H.roof, Z.roofFront),
  ]), 45, hullIn);
  // НЛД 45/53°
  plate(hull, 'hull.front.lower', [V(H.halfLow, H.bottom, Z.lowFront), V(-H.halfLow, H.bottom, Z.lowFront), V(-H.halfLow, H.nose, H.noseZ), V(H.halfLow, H.nose, H.noseZ)], 45, hullIn);
  // Корма: верх 40/47°, низ 40/45°
  plate(hull, 'hull.rear.upper', sym([
    V(H.halfLow, H.rearTip, H.rearZ), V(H.halfLow, H.sponson, Z.spRear), V(H.halfSp, H.sponson, Z.spRear), V(H.halfRoof, H.roof, Z.roofRear),
  ]), 40, hullIn);
  plate(hull, 'hull.rear.lower', [V(H.halfLow, H.bottom, Z.lowRear), V(-H.halfLow, H.bottom, Z.lowRear), V(-H.halfLow, H.rearTip, H.rearZ), V(H.halfLow, H.rearTip, H.rearZ)], 40, hullIn);

  for (const s of [1, -1]) {
    plate(hull, 'hull.side.lower', [[Z.lowRear, H.bottom], [Z.lowFront, H.bottom], [H.noseZ, H.nose], [Z.spFront, H.sponson], [Z.spRear, H.sponson], [H.rearZ, H.rearTip]]
      .map(([z, y]) => V(s * H.halfLow, y, z)), 45, hullIn);
    plate(hull, 'hull.side.upper', [V(s * H.halfSp, H.sponson, Z.spFront), V(s * H.halfRoof, H.roof, Z.roofFront), V(s * H.halfRoof, H.roof, Z.roofRear), V(s * H.halfSp, H.sponson, Z.spRear)], 40, hullIn);
    plate(hull, 'hull.sponson.floor', [V(s * H.halfLow, H.sponson, Z.spFront), V(s * H.halfSp, H.sponson, Z.spFront), V(s * H.halfSp, H.sponson, Z.spRear), V(s * H.halfLow, H.sponson, Z.spRear)],
      13, V(s * 1.15, 1.3, 0));
  }
  const roofRect = (z0, z1) => [V(H.halfRoof, H.roof, z0), V(-H.halfRoof, H.roof, z0), V(-H.halfRoof, H.roof, z1), V(H.halfRoof, H.roof, z1)];
  plate(hull, 'hull.roof.turret', roofRect(-0.45, Z.roofFront), 20, hullIn, { holes: [circle3D(0, H.roof, H.turretZ, H.ringR, 56)] });
  plate(hull, 'hull.roof.engine', roofRect(Z.roofRear, -0.45), 16, hullIn);
  const bottomRect = (z0, z1) => [V(H.halfLow, H.bottom, z0), V(-H.halfLow, H.bottom, z0), V(-H.halfLow, H.bottom, z1), V(H.halfLow, H.bottom, z1)];
  plate(hull, 'hull.bottom.front', bottomRect(0.5, Z.lowFront), 16, hullIn);
  plate(hull, 'hull.bottom.rear', bottomRect(-2.2, 0.5), 13, hullIn);
  plate(hull, 'hull.bottom.aft', bottomRect(Z.lowRear, -2.2), 40, hullIn);

  /* ══════════════ БАШНЯ (сварная, обр. 1941) ══════════════ */
  // По чертежу Т-34-76 обр. 1941 (виды спереди, сверху, сбоку). Лоб — полоса полуцилиндра 45 мм вокруг
  // оси цапф между передними кромками бортов. Скулы, борта и кормовые скосы — одна стенка 45 мм под 30°
  // от основания до крыши, в плане со скруглёнными углами (основание ≈1,68 м, крыша ≈1,06 м, высота ≈0,54 м).
  // Кормовой лист 30°, под нишей — вертикальная стенка, днище ниши 13 мм.
  const T = { y0: 0.02, y1: 0.56, yn: 0.20, zw: -0.74, cy: GUN_PIVOT.y, cz: GUN_PIVOT.z, R: 0.40, rearZ: -1.16 };
  const zf = y => T.cz + Math.sqrt(Math.max(0, T.R * T.R - (y - T.cy) ** 2));
  const TAN30 = Math.tan(30 * DEG);
  const inset = y => (y - T.y0) * TAN30;
  const zr = y => T.rearZ + inset(y);
  const tIn = V(0, 0.35, -0.1);

  // Контур стенки у основания, левая половина: [z, x] от лба к корме. Концы продлены за лоб и за корму —
  // на каждой высоте контур обрезается полуцилиндром лба и плоскостью кормового листа.
  const baseOutline = (() => {
    const ctrl = [[1.30, 0.38], [0.57, 0.84], [-0.70, 0.73], [-1.40, 0.05]];
    const cut = [0, 0.30, 0.30, 0];
    const pts = [{ z: ctrl[0][0], x: ctrl[0][1] }];
    for (let i = 1; i < ctrl.length - 1; i++) {
      const [pz, px] = ctrl[i];
      const toward = j => { const dz = ctrl[j][0] - pz, dx = ctrl[j][1] - px, l = Math.hypot(dz, dx); return { z: pz + (dz / l) * cut[i], x: px + (dx / l) * cut[i] }; };
      const a = toward(i - 1), b = toward(i + 1);
      for (let k = 0; k <= 12; k++) {
        const t = k / 12, u = 1 - t;
        pts.push({ z: u * u * a.z + 2 * u * t * pz + t * t * b.z, x: u * u * a.x + 2 * u * t * px + t * t * b.x });
      }
    }
    pts.push({ z: ctrl[ctrl.length - 1][0], x: ctrl[ctrl.length - 1][1] });
    return pts;
  })();
  /** Нормаль в плане внутрь башни для отрезка a→b. */
  const segIn = (a, b) => { const dz = b.z - a.z, dx = b.x - a.x, l = Math.hypot(dz, dx); return { z: -dx / l, x: dz / l }; };
  /** Контур на высоте, где стенка ушла внутрь на d (стыки со скосом, стороны остаются параллельными основанию). */
  const offsetOutline = d => {
    const n = baseOutline.length;
    return baseOutline.map((p, i) => {
      const n1 = i > 0 ? segIn(baseOutline[i - 1], p) : segIn(p, baseOutline[1]);
      const n2 = i < n - 1 ? segIn(p, baseOutline[i + 1]) : n1;
      let nz = n1.z + n2.z, nx = n1.x + n2.x;
      const l = Math.hypot(nz, nx); nz /= l; nx /= l;
      const k = d / Math.max(0.3, nz * n1.z + nx * n1.x);
      return { z: p.z + nz * k, x: p.x + nx * k };
    });
  };
  /** Участок контура между сечениями z = zFront и z = zBack (zFront > zBack). */
  const trim = (pts, zFront, zBack) => {
    const out = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      const at = z => ({ z, x: a.x + ((b.x - a.x) * (z - a.z)) / (b.z - a.z) });
      if (a.z >= zFront && b.z < zFront) out.push(at(zFront));
      else if (out.length && a.z < zFront) out.push(a);
      if (out.length && a.z > zBack && b.z <= zBack) { out.push(at(zBack)); break; }
    }
    return out;
  };
  const level = (y, zBack) => trim(offsetOutline(inset(y)), zf(y), zBack);
  const resample = (poly, n) => {
    const acc = [0];
    for (let i = 1; i < poly.length; i++) acc.push(acc[i - 1] + Math.hypot(poly[i].z - poly[i - 1].z, poly[i].x - poly[i - 1].x));
    const total = acc[acc.length - 1], out = [];
    for (let k = 0; k < n; k++) {
      const s = (total * k) / (n - 1);
      let i = 1;
      while (i < acc.length - 1 && acc[i] < s) i++;
      const t = (s - acc[i - 1]) / Math.max(1e-9, acc[i] - acc[i - 1]);
      out.push({ z: poly[i - 1].z + (poly[i].z - poly[i - 1].z) * t, x: poly[i - 1].x + (poly[i].x - poly[i - 1].x) * t });
    }
    return out;
  };
  const lowerYs = [T.y0, 0.08, 0.14, T.yn];
  const upperYs = [T.yn, 0.26, 0.32, 0.38, 0.44, 0.50, T.y1];

  // Стенка башни: гладкая оболочка 45 мм под 30° (левая половина + зеркальная правая)
  {
    const M = 40, WALL = 0.045;
    const pos = [], nrm = [];
    const tri = (p, ns, want) => {
      const g = p[1].clone().sub(p[0]).cross(p[2].clone().sub(p[0]));
      const flip = g.dot(want) < 0;
      const order = flip ? [0, 2, 1] : [0, 1, 2];
      const flat = g.normalize().multiplyScalar(flip ? -1 : 1);
      for (const k of order) { pos.push(p[k].x, p[k].y, p[k].z); const n = ns ? ns[k] : flat; nrm.push(n.x, n.y, n.z); }
    };
    const quad = (a, b, c, d, ns, want) => {
      tri([a, b, c], ns && [ns[0], ns[1], ns[2]], want);
      tri([a, c, d], ns && [ns[0], ns[2], ns[3]], want);
    };
    const wall = (ys, back) => {
      const grid = ys.map(y => {
        const row = resample(level(y, back(y)), M);
        return row.map((p, i) => {
          const n = segIn(row[Math.max(0, i - 1)], row[Math.min(M - 1, i + 1)]);
          const out = V(-n.x * Math.cos(30 * DEG), Math.sin(30 * DEG), -n.z * Math.cos(30 * DEG)).normalize();
          const o = V(p.x, y, p.z);
          return { o, i: o.clone().addScaledVector(out, -WALL), n: out };
        });
      });
      const neg = v => v.clone().negate();
      const last = ys.length - 1;
      for (let l = 0; l < last; l++) for (let i = 0; i < M - 1; i++) {
        const A = grid[l][i], B = grid[l][i + 1], C = grid[l + 1][i + 1], D = grid[l + 1][i];
        const want = A.n.clone().add(C.n);
        quad(A.o, B.o, C.o, D.o, [A.n, B.n, C.n, D.n], want);
        quad(A.i, B.i, C.i, D.i, [neg(A.n), neg(B.n), neg(C.n), neg(D.n)], neg(want));
      }
      for (let i = 0; i < M - 1; i++) {
        quad(grid[0][i].o, grid[0][i + 1].o, grid[0][i + 1].i, grid[0][i].i, null, V(0, -1, 0));
        quad(grid[last][i].o, grid[last][i + 1].o, grid[last][i + 1].i, grid[last][i].i, null, V(0, 1, 0));
      }
      for (let l = 0; l < last; l++) {
        quad(grid[l][0].o, grid[l + 1][0].o, grid[l + 1][0].i, grid[l][0].i, null, V(0, 0, 1));
        quad(grid[l][M - 1].o, grid[l + 1][M - 1].o, grid[l + 1][M - 1].i, grid[l][M - 1].i, null, V(0, 0, -1));
      }
    };
    wall(lowerYs, () => T.zw);
    wall(upperYs, zr);
    // правая половина — зеркало по X с обратным обходом треугольников
    const n0 = pos.length;
    for (let t = 0; t < n0; t += 9) for (const k of [0, 2, 1]) {
      pos.push(-pos[t + k * 3], pos[t + k * 3 + 1], pos[t + k * 3 + 2]);
      nrm.push(-nrm[t + k * 3], nrm[t + k * 3 + 1], nrm[t + k * 3 + 2]);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
    const m = new THREE.Mesh(g, mats.paint);
    m.name = 'turret.side';
    m.castShadow = m.receiveShadow = true;
    m.userData = { kind: 'armor', zone: 'turret.side', thickness: 45, angle: 30, spaced: false, baseMat: mats.paint };
    addEdges(m, g);
    turret.add(m); reg.armor.push(m);
  }

  // Лоб — полоса полуцилиндра вокруг оси цапф между передними кромками бортов
  const frontX = y => level(y, y < T.yn ? T.zw : zr(y))[0].x;
  const frontYs = [...lowerYs, ...upperYs.slice(1)];
  for (let i = 0; i < frontYs.length - 1; i++) {
    const a = frontYs[i], b = frontYs[i + 1], xa = frontX(a), xb = frontX(b);
    plate(turret, 'turret.front', [V(xa, a, zf(a)), V(-xa, a, zf(a)), V(-xb, b, zf(b)), V(xb, b, zf(b))], 45, tIn);
  }
  const mirror = pts => [...pts, ...pts.slice().reverse().map(p => V(-p.x, p.y, p.z))];
  const lastX = (y, zBack) => { const l = level(y, zBack); return l[l.length - 1].x; };
  plate(turret, 'turret.rear', [V(lastX(T.yn, zr(T.yn)), T.yn, zr(T.yn)), V(-lastX(T.yn, zr(T.yn)), T.yn, zr(T.yn)),
    V(-lastX(T.y1, zr(T.y1)), T.y1, zr(T.y1)), V(lastX(T.y1, zr(T.y1)), T.y1, zr(T.y1))], 45, tIn);
  plate(turret, 'turret.roof', mirror(level(T.y1, zr(T.y1)).map(p => V(p.x, T.y1, p.z))), 15, tIn);
  plate(turret, 'turret.niche.floor', mirror(trim(offsetOutline(inset(T.yn)), T.zw, zr(T.yn)).map(p => V(p.x, T.yn, p.z))), 13, tIn);
  plate(turret, 'turret.niche.wall', [V(lastX(T.y0, T.zw), T.y0, T.zw), V(-lastX(T.y0, T.zw), T.y0, T.zw),
    V(-lastX(T.yn, T.zw), T.yn, T.zw), V(lastX(T.yn, T.zw), T.yn, T.zw)], 45, tIn);
  /** Полуширина башни (внешняя) на высоте y в сечении z. */
  const hw = (y, z) => {
    const p = offsetOutline(inset(y));
    if (z >= p[0].z) return p[0].x;
    for (let i = 1; i < p.length; i++) if (p[i].z <= z) return p[i - 1].x + ((p[i].x - p[i - 1].x) * (z - p[i - 1].z)) / (p[i].z - p[i - 1].z);
    return p[p.length - 1].x;
  };
  const roofRearZ = zr(T.y1);

  // Маска Ф-34 (40 мм): гнутый сегмент, облегающий полуцилиндр лба (соосен оси цапф), ≈0,48 × 0,40 м
  const MANT = { r0: T.R + 0.005, r1: T.R + 0.045, a: 28 * DEG, w: 0.48 };
  {
    const sh = new THREE.Shape();
    sh.absarc(0, 0, MANT.r1, -MANT.a, MANT.a, false);
    sh.lineTo(Math.cos(MANT.a) * MANT.r0, Math.sin(MANT.a) * MANT.r0);
    sh.absarc(0, 0, MANT.r0, MANT.a, -MANT.a, true);
    sh.closePath();
    const g = new THREE.ExtrudeGeometry(sh, { depth: MANT.w - 0.02, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.008, bevelSegments: 2, curveSegments: 20 });
    g.applyMatrix4(new THREE.Matrix4().makeBasis(V(0, 0, 1), V(0, 1, 0), V(-1, 0, 0)));
    g.translate((MANT.w - 0.02) / 2, 0, 0);
    const m = new THREE.Mesh(g, mats.paint);
    m.castShadow = true;
    m.userData = { kind: 'armor', zone: 'turret.mantlet', thickness: 40, angle: 0, baseMat: mats.paint };
    addEdges(m, g);
    gun.add(m); reg.armor.push(m);
  }

  /* ══════════════ ВНЕШНИЕ ДЕТАЛИ КОРПУСА ══════════════ */
  const nGl = V(0, Math.sin(30 * DEG), Math.cos(30 * DEG)); // нормаль ВЛД (60° от вертикали)
  const onGlacis = (m, x, y, out = 0) => { m.position.set(x, y, zGlacis(y)).addScaledVector(nGl, out); m.rotation.x = -60 * DEG; return m; };

  // Люк механика-водителя (слева) с перископами
  detail(hull, onGlacis(new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.62, 0.06)), 0.30, 1.28, 0.03), 'Люк механика-водителя', mats.paint);
  detail(hull, onGlacis(new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.10, 0.12)), 0.30, 1.40, 0.10), 'Призменный смотровой прибор в крышке люка', mats.paintDark);
  detail(hull, onGlacis(new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.012, 0.01)), 0.30, 1.44, 0.165), 'Призма', mats.glass);
  for (const dx of [0.40, -0.40]) {
    const p = onGlacis(new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.12, 0.10)), 0.30 + dx, 1.42, 0.05);
    p.rotation.y = dx > 0 ? 0.5 : -0.5;
    detail(hull, p, 'Боковой перископический прибор механика-водителя', mats.paintDark);
  }
  for (const y of [1.06, 1.50]) detail(hull, onGlacis(new THREE.Mesh(cylGeo(0.025, 0.12, 'x', 10)), 0.30, y, 0.065), 'Петля люка', mats.darkSteel);
  // Курсовой ДТ в шаровой установке с броневым колпаком (справа)
  {
    const cap = onGlacis(new THREE.Mesh(new THREE.SphereGeometry(0.15, 22, 14, 0, Math.PI * 2, 0, Math.PI / 2)), -0.52, 1.30, 0.0);
    cap.rotation.x = -60 * DEG + Math.PI / 2;
    detail(hull, cap, 'Броневой колпак курсового пулемёта', mats.paint);
    detail(hull, onGlacis(new THREE.Mesh(new THREE.SphereGeometry(0.075, 16, 12)), -0.52, 1.30, 0.13), 'Шаровая установка ДТ', mats.paintDark);
    const b = barrelGeometry([[0, 0.012], [0.28, 0.012]], 0.005, 10);
    detail(hull, dmesh(b, -0.52, 1.30 + 0.13 * nGl.y, zGlacis(1.30) + 0.13 * nGl.z), 'Курсовой пулемёт ДТ', barrelSteel);
  }
  // Фары
  for (const x of [0.78, -0.78]) {
    detail(hull, dmesh(cylGeo(0.085, 0.12, 'z', 18), x, 1.52, zGlacis(1.52) + 0.10), 'Фара', mats.paintDark);
    detail(hull, dmesh(cylGeo(0.07, 0.01, 'z', 18), x, 1.52, zGlacis(1.52) + 0.165), 'Стекло фары', mats.lamp);
    detail(hull, dmesh(new THREE.BoxGeometry(0.04, 0.10, 0.06), x, 1.47, zGlacis(1.47) + 0.04), 'Кронштейн фары', mats.paintDark);
  }
  // Буксирные крюки
  for (const x of [0.55, -0.55]) {
    const hook = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.026, 8, 16, Math.PI));
    hook.position.set(x, 0.66, H.noseZ - 0.08); hook.rotation.set(0, Math.PI / 2, -Math.PI / 2 + 37 * DEG);
    detail(hull, hook, 'Буксирный крюк', mats.paintDark);
    const hr = hook.clone(); hr.position.set(x, 0.72, H.rearZ + 0.26); hr.rotation.set(0, Math.PI / 2, -Math.PI / 2 - 45 * DEG);
    detail(hull, hr, 'Буксирный крюк', mats.paintDark);
  }
  // Антенна радиостанции (правый борт)
  detail(hull, dmesh(cylGeo(0.05, 0.10, 'y', 14), -1.10, H.sponson + 0.30, 1.20), 'Ввод антенны 71-ТК-3', mats.paintDark);
  detail(hull, dmesh(cylGeo(0.005, 1.6, 'y', 6), -1.10, H.sponson + 1.15, 1.20), 'Антенна', mats.darkSteel);
  // Крыша МТО: люк над двигателем, жалюзи, решётка
  detail(hull, dmesh(new THREE.BoxGeometry(0.72, 0.04, 0.95), 0, H.roof + 0.02, -1.30), 'Люк над двигателем', mats.paint);
  detail(hull, dmesh(cylGeo(0.12, 0.05, 'y', 18), 0, H.roof + 0.06, -1.30), 'Колпак воздухоочистителя', mats.paintDark);
  for (const s of [1, -1]) {
    detail(hull, dmesh(new THREE.BoxGeometry(0.26, 0.03, 1.25), s * 0.66, H.roof + 0.015, -1.30), 'Рамка жалюзи', mats.paintDark);
    for (let i = 0; i < 11; i++) {
      const slat = dmesh(new THREE.BoxGeometry(0.22, 0.012, 0.07), s * 0.66, H.roof + 0.04, -0.78 - i * 0.104);
      slat.rotation.x = 30 * DEG;
      detail(hull, slat, 'Жалюзи над радиаторами', mats.paint);
    }
  }
  for (let i = 0; i < 9; i++) detail(hull, dmesh(new THREE.BoxGeometry(1.70, 0.015, 0.025), 0, H.roof + 0.02, -1.92 - i * 0.03), 'Решётка воздухоотвода', mats.darkSteel);
  // Верхний кормовой лист: круглый люк трансмиссии и выхлопные патрубки
  {
    const nR = V(0, Math.sin(47 * DEG), -Math.cos(47 * DEG));
    const y = 1.32, z = zRearUp(y);
    const hatch = dmesh(cylGeo(0.32, 0.04, 'y', 32), 0, y, z).translateOnAxis(nR, 0.02);
    hatch.quaternion.setFromUnitVectors(V(0, 1, 0), nR);
    detail(hull, hatch, 'Круглый люк трансмиссионного отделения', mats.paint);
    for (const x of [0.52, -0.52]) {
      const yy = 1.25, zz = zRearUp(yy);
      const pipe = dmesh(cylGeo(0.055, 0.22, 'z', 14), x, yy, zz - 0.06);
      detail(hull, pipe, 'Выхлопной патрубок', mats.darkSteel);
      const hood = dmesh(new THREE.BoxGeometry(0.20, 0.12, 0.16), x, yy + 0.07, zz - 0.04);
      hood.rotation.x = -20 * DEG;
      detail(hull, hood, 'Броневой колпак выхлопа', mats.paint);
    }
  }
  // Надгусеничные полки и крылья
  const thin = (pts, interior) => plateGeometry(pts, 0.006, interior).geometry;
  for (const s of [1, -1]) {
    detail(hull, new THREE.Mesh(thin([V(s * H.halfSp, H.sponson, Z.spFront), V(s * 1.50, H.sponson, Z.spFront), V(s * 1.50, H.sponson, Z.spRear), V(s * H.halfSp, H.sponson, Z.spRear)], V(s * 1.46, 0.8, 0))), 'Кромка надгусеничной полки', mats.paint, 'ghost');
    detail(hull, new THREE.Mesh(thin([V(s * 0.93, H.sponson, Z.spFront), V(s * 1.50, H.sponson, Z.spFront), V(s * 1.50, 0.98, 2.98), V(s * 0.93, 0.98, 2.98)], V(s * 1.2, 0.7, 2.5))), 'Переднее крыло', mats.paint, 'ghost');
    detail(hull, new THREE.Mesh(thin([V(s * 0.93, H.sponson, Z.spRear), V(s * 1.50, H.sponson, Z.spRear), V(s * 1.50, 1.04, -3.0), V(s * 0.93, 1.04, -3.0)], V(s * 1.2, 0.7, -2.5))), 'Заднее крыло', mats.paint, 'ghost');
    // Поручни на наклонных бортах
    for (const z of [0.9, -0.2, -1.3]) {
      const y = 1.42, x = s * (halfAt(y) + 0.05);
      const rail = dmesh(cylGeo(0.012, 0.45, 'z', 6), x, y, z);
      detail(hull, rail, 'Поручень десанта', mats.darkSteel);
    }
  }
  // Ящик ЗИП и запасные траки
  detail(hull, dmesh(new THREE.BoxGeometry(0.30, 0.18, 0.70), -1.30, H.sponson + 0.09, -2.0), 'Ящик ЗИП', mats.paint);
  for (let i = 0; i < 2; i++) {
    const y = H.nose + 0.08 + i * 0.17 * Math.cos(60 * DEG);
    const tr = dmesh(new THREE.BoxGeometry(0.50, 0.035, 0.16), -0.05, y, zGlacis(y) + 0.04);
    tr.rotation.x = -60 * DEG;
    detail(hull, tr, 'Запасной трак на ВЛД', mats.track);
  }

  /* ══════════════ ДЕТАЛИ БАШНИ ══════════════ */
  // Большой люк башни (обр. 1941), откидывается вперёд
  {
    const zA = 0.32, zM = -0.45, zB = roofRearZ + 0.10;
    const hx = z => hw(T.y1, z) - 0.10;
    const g = plateGeometry([V(hx(zA), T.y1, zA), V(-hx(zA), T.y1, zA), V(-hx(zM), T.y1, zM), V(-hx(zB) + 0.04, T.y1, zB), V(hx(zB) - 0.04, T.y1, zB), V(hx(zM), T.y1, zM)], 0.03, V(0, 0, 0)).geometry;
    const m = new THREE.Mesh(g); m.position.y = 0.03;
    detail(turret, m, 'Люк башни (откидной, обр. 1941)', mats.paint);
    detail(turret, dmesh(cylGeo(0.03, 0.62, 'x', 10), 0, T.y1 + 0.04, zA - 0.02), 'Петли люка', mats.paintDark);
    detail(turret, dmesh(cylGeo(0.07, 0.10, 'y', 14), 0, T.y1 + 0.10, -0.30), 'Смотровой прибор в люке', mats.paintDark);
  }
  detail(turret, dmesh(new THREE.BoxGeometry(0.11, 0.17, 0.15), 0.28, T.y1 + 0.08, 0.52), 'Панорама ПТ-К / прицел ПТ-4-7', mats.paintDark);
  detail(turret, dmesh(new THREE.BoxGeometry(0.09, 0.05, 0.01), 0.28, T.y1 + 0.12, 0.60), 'Головка прицела', mats.glass);
  detail(turret, dmesh(cylGeo(0.10, 0.06, 'y', 18, 0.07), -0.24, T.y1 + 0.03, 0.50), 'Колпак вентилятора', mats.paint);
  // Бортовые смотровые приборы, пистолетные порты, поручни
  for (const s of [1, -1]) {
    const y = 0.40, z = 0.15, x = s * (hw(y, z) + 0.03);
    const dev = dmesh(new THREE.BoxGeometry(0.06, 0.12, 0.22), x, y, z);
    dev.rotation.z = s * 30 * DEG;
    detail(turret, dev, 'Бортовой смотровой прибор', mats.paintDark);
    const port = dmesh(cylGeo(0.045, 0.05, 'x', 14), s * (hw(0.34, -0.45) + 0.02), 0.34, -0.45);
    port.rotation.z = s * 30 * DEG;
    detail(turret, port, 'Пистолетный порт', mats.paintDark);
    const rail = dmesh(cylGeo(0.012, 0.60, 'z', 6), s * (hw(0.24, -0.15) + 0.05), 0.24, -0.15);
    detail(turret, rail, 'Поручень башни', mats.darkSteel);
  }

  /* ══════════════ ОРУДИЕ Ф-34 ══════════════ */
  {
    // Ствол 41,5 клб = 3162 мм: ~2,49 м впереди цапф (длина с пушкой 6,62 м)
    const tube = barrelGeometry([[0.49, 0.058], [2.425, 0.046], [2.425, 0.052], [GUN_MOUNT.muzzle, 0.052]], 0.038);
    const barrel = detail(gun, dmesh(tube, 0, 0, 0), 'Ствол 76-мм пушки Ф-34', barrelPaint, 'ghost');
    barrel.name = 'barrel';
    barrel.userData.recoil = true;
    // Бронировка противооткатных устройств перед маской: прямая призма, в сечении — вертикальные
    // бока и скошенный к узкому верху «домик»
    const recoil = { z0: MANT.r1 - 0.01, len: 0.36, w: 0.20, wTop: 0.11, lo: -0.13, knee: -0.01, hi: 0.11 };
    const hs = new THREE.Shape();
    hs.moveTo(-recoil.w / 2, recoil.lo); hs.lineTo(recoil.w / 2, recoil.lo); hs.lineTo(recoil.w / 2, recoil.knee);
    hs.lineTo(recoil.wTop / 2, recoil.hi); hs.lineTo(-recoil.wTop / 2, recoil.hi); hs.lineTo(-recoil.w / 2, recoil.knee); hs.closePath();
    const hg = new THREE.ExtrudeGeometry(hs, { depth: recoil.len, bevelEnabled: false });
    hg.translate(0, 0, recoil.z0);
    detail(gun, new THREE.Mesh(hg), 'Бронировка противооткатных устройств', mats.paint, 'ghost');
    detail(gun, dmesh(cylGeo(0.07, 0.05, 'z', 16), 0, 0, recoil.z0 + recoil.len + 0.02), 'Обойма ствола', mats.paint, 'ghost');
    const coax = barrelGeometry([[MANT.r1 - 0.03, 0.013], [MANT.r1 + 0.09, 0.013]], 0.005, 10);
    detail(gun, dmesh(coax, -0.15, 0.03, 0), 'Спаренный пулемёт ДТ', barrelSteel);
    detail(gun, dmesh(cylGeo(0.03, 0.02, 'z', 12), 0.15, 0.06, MANT.r1 - 0.002), 'Окно прицела ТМФД-7', mats.glass);
  }

  /* ══════════════ ХОДОВАЯ ЧАСТЬ (Кристи) ══════════════ */
  const wheelGeo = roadWheelGeometries(), geoIdler = idlerGeometry(), geoSprocket = sprocketGeometry();
  const wheelsBySide = { 1: [], '-1': [] };
  const linkGeo = { horn: trackLinkGeometry(true), flat: trackLinkGeometry(false) };

  for (const s of [1, -1]) {
    const x = s * TRACK.x;
    const sideName = s > 0 ? 'левый' : 'правый';
    [...ROAD.z].forEach((z, i) => {
      const g = new THREE.Group(); g.position.set(x, ROAD.y, z); hull.add(g);
      running(g, new THREE.Mesh(wheelGeo.steel), `Опорный каток ${i + 1} (${sideName} борт), Ø830 мм`, mats.steel);
      running(g, new THREE.Mesh(wheelGeo.rubber), `Резиновый бандаж катка ${i + 1}`, mats.rubber);
      g.userData.radius = ROAD.r; wheelsBySide[s].push(g);
      const pivot = V(s * 0.97, 0.66, z + 0.30), hub = V(s * 0.97, ROAD.y, z);
      const arm = running(hull, limb(pivot, hub, 0.05, mats.darkSteel), 'Балансир подвески Кристи', mats.darkSteel);
      arm.userData.suspensionArm = { wheel: `wheel:${s}:${i}`, pivotY: pivot.y, pivotZ: pivot.z, length: pivot.distanceTo(hub) };
      running(hull, dmesh(cylGeo(0.08, 0.10, 'x', 14), s * 0.94, 0.66, z + 0.30), 'Ось балансира', mats.paintDark);
    });
    const idler = running(hull, dmesh(geoIdler, x, IDLER.y, IDLER.z), `Направляющее колесо — ленивец (${sideName})`, mats.steel);
    idler.userData.radius = IDLER.r; wheelsBySide[s].push(idler);
    running(hull, limb(V(s * 0.96, IDLER.y + 0.12, IDLER.z - 0.25), V(s * 0.96, IDLER.y, IDLER.z), 0.05, mats.darkSteel), 'Кривошип натяжения', mats.darkSteel);
    const spr = running(hull, dmesh(geoSprocket, x, SPROCKET.y, SPROCKET.z), `Ведущее колесо с роликами (${sideName})`, mats.steel);
    spr.userData.radius = SPROCKET.r; wheelsBySide[s].push(spr);
    running(hull, dmesh(cylGeo(0.20, 0.14, 'x', 22), s * 0.97, SPROCKET.y, SPROCKET.z), 'Картер бортовой передачи', mats.paintDark);
    for (const kind of ['horn', 'flat']) {
      const tr = new THREE.InstancedMesh(linkGeo[kind], mats.track, linkCount / 2);
      tr.name = `track_${s > 0 ? 'L' : 'R'}_${kind}`;
      tr.castShadow = tr.receiveShadow = true;
      tr.frustumCulled = false;
      tr.userData = { kind: 'running', label: `Гусеница (${sideName}): ${linkCount} траков, гребневые и плоские, 550 мм`, baseMat: mats.track, side: s, parity: kind === 'horn' ? 0 : 1, offset: 0 };
      hull.add(tr);
      reg.running.push(tr); reg.tracks.push(tr);
    }
  }

  const wheels = [];
  for (const side of [1, -1]) {
    wheelsBySide[side].forEach((wheel, i) => {
      wheel.name = `wheel:${side}:${i}`;
      wheel.userData.side = side;
      wheels.push(wheel);
    });
  }
  reg.tracks.forEach(tr => layoutTrack(tr, 0));

  /* ══════════════ ВНУТРЕННИЕ МОДУЛИ ══════════════ */
  // МТО
  module(hull, 'engine', 'engine', 'Двигатель В-2-34', '12-цилиндровый V-образный дизель, 38,9 л, 500 л. с.',
    [box(0.60, 0.46, 1.42, 0, 0.82, -1.28), box(0.28, 0.32, 1.32, 0.19, 1.19, -1.28, 0, 0, -32 * DEG), box(0.28, 0.32, 1.32, -0.19, 1.19, -1.28, 0, 0, 32 * DEG),
      box(0.44, 0.14, 1.30, 0, 0.53, -1.28)]);
  module(hull, 'air_cleaner', 'engine', 'Воздухоочиститель «Помон»', 'Воздухоочиститель над двигателем (на машинах 1940–1941 гг. работал ненадёжно)',
    [cyl(0.22, 0.16, 'y', 0, 1.50, -1.05, 24)]);
  module(hull, 'radiators', 'cooling', 'Радиаторы', 'Два трубчатых радиатора по обе стороны от двигателя; 80 л воды',
    [box(0.10, 0.55, 1.25, 0.50, 1.05, -1.28, 0, 0, 25 * DEG), box(0.10, 0.55, 1.25, -0.50, 1.05, -1.28, 0, 0, -25 * DEG)]);
  module(hull, 'fan', 'cooling', 'Вентилятор', 'Центробежный вентилятор на маховике двигателя', [cyl(0.40, 0.12, 'z', 0, 0.95, -2.08, 28)], 'estimate');
  module(hull, 'oil', 'oil', 'Масляные баки (2 × 40 л)', 'Два бака маслосистемы двигателя', [box(0.24, 0.20, 0.22, 1.06, 1.25, -1.60), box(0.24, 0.20, 0.22, -1.06, 1.25, -1.60)], 'estimate');
  module(hull, 'transmission', 'transmission', 'Трансмиссия', 'Главный фрикцион, 4-ступенчатая КПП, бортовые фрикционы с ленточными тормозами, бортовые передачи',
    [cyl(0.30, 0.18, 'z', 0, 0.95, -2.25, 24), box(0.70, 0.45, 0.38, 0, 0.75, -2.46), cyl(0.24, 0.24, 'x', 0.52, 0.66, -2.52), cyl(0.24, 0.24, 'x', -0.52, 0.66, -2.52),
      cyl(0.19, 0.14, 'x', 0.79, SPROCKET.y, SPROCKET.z), cyl(0.19, 0.14, 'x', -0.79, SPROCKET.y, SPROCKET.z)]);
  // Топливо: 6 внутренних баков по бортам между кожухами пружин (460 л)
  const fuelSpots = [[0.80, 0.68, 'боевое отделение'], [-1.12, 0.70, 'МТО'], [-1.95, 0.40, 'МТО, корма']];
  for (const s of [1, -1]) fuelSpots.forEach(([z, len, where], i) => {
    module(hull, `fuel_${s > 0 ? 'L' : 'R'}${i + 1}`, 'fuel', `Топливный бак ${s > 0 ? 'левый' : 'правый'} №${i + 1}`,
      `Внутренний бак по борту между кожухами пружин подвески (${where}); всего 6 баков, 460 л`,
      [box(0.17, 0.62, len, s * 0.755, 0.79, z), box(0.26, 0.22, len, s * 1.05, 1.26, z)]);
  });
  // Пружины подвески Кристи — в кожухах у бортов
  const springs = [];
  for (const s of [1, -1]) ROAD.z.forEach(z => { springs.push(limb(V(s * 0.79, 0.55, z + 0.30), V(s * 0.80, 1.48, z + 0.18), 0.07, null)); });
  module(hull, 'springs', 'suspension', 'Пружины подвески Кристи', 'Наклонные цилиндрические пружины в кожухах вдоль бортов, по одной на каток', springs);
  // Боевое отделение
  module(hull, 'batteries', 'electric', 'Аккумуляторные батареи', '4 × 6СТЭ-128, сети 12 и 24 В',
    [-0.45, -0.17, 0.17, 0.45].map(x => box(0.26, 0.24, 0.19, x, 0.54, -0.44)), 'estimate');
  // Отделение управления
  module(hull, 'air', 'air', 'Баллоны сжатого воздуха', 'Основной способ пуска двигателя — сжатым воздухом; баллоны у левого борта отделения управления',
    [cyl(0.075, 0.50, 'y', 0.68, 0.72, 2.12, 14), cyl(0.075, 0.50, 'y', 0.68, 0.72, 1.95, 14)], 'estimate');
  module(hull, 'radio', 'radio', 'Радиостанция 71-ТК-3', 'Радиостанция у рабочего места стрелка-радиста (справа)', [box(0.30, 0.25, 0.34, -0.66, 0.98, 2.10)], 'estimate');
  module(hull, 'hull_mg', 'weapon', 'Курсовой ДТ', 'Шаровая установка в ВЛД: ±12° по горизонтали, −6…+16° по вертикали',
    [box(0.07, 0.10, 0.36, -0.52, 1.24, 1.92), cyl(0.07, 0.04, 'y', -0.52, 1.31, 1.90, 16)]);
  module(hull, 'driver_optics', 'optics', 'Приборы механика-водителя', 'Призменный прибор в люке и два боковых перископа под 60° к оси танка',
    [box(0.22, 0.12, 0.18, 0.30, 1.36, 2.08), box(0.08, 0.14, 0.10, 0.70, 1.38, 2.0), box(0.08, 0.14, 0.10, -0.10, 1.38, 2.0)]);

  // Боеукладка: 77 выстрелов — чемоданы на полу (68) и укладки на стенках (9)
  const roundGeo = (() => {
    const caseG = colorize(cylGeo(0.043, 0.48, 'z', 12), '#b8913a'); caseG.translate(0, 0, -0.12);
    const rim = colorize(cylGeo(0.048, 0.015, 'z', 12), '#a07c30'); rim.translate(0, 0, -0.36);
    const shell = colorize(new THREE.CylinderGeometry(0.012, 0.038, 0.28, 12).rotateX(Math.PI / 2), '#4e544a'); shell.translate(0, 0, 0.26);
    const band = colorize(cylGeo(0.040, 0.02, 'z', 12), '#c27a3e'); band.translate(0, 0, 0.13);
    return merge([caseG, rim, shell, band]);
  })();
  function roundsMesh(transforms) {
    const im = new THREE.InstancedMesh(roundGeo, mats.rounds, transforms.length);
    const dummy = new THREE.Object3D();
    transforms.forEach(([x, y, z, rx, ry], i) => { dummy.position.set(x, y, z); dummy.rotation.set(rx, ry, 0); dummy.updateMatrix(); im.setMatrixAt(i, dummy.matrix); });
    im.userData.kind = 'rounds';
    return im;
  }
  {
    const cases = [];
    for (const x of [-0.48, -0.16, 0.16, 0.48]) for (const z of [0.10, 0.92]) cases.push(box(0.28, 0.16, 0.80, x, 0.50, z));
    module(hull, 'ammo_floor', 'ammo', 'Чемоданы на полу (68 выстр.)', '8 ящиков-«чемоданов» на полу боевого отделения; экипаж стоит на них', cases, 'estimate');
  }
  {
    const tfR = [], tfL = [];
    for (let i = 0; i < 6; i++) tfR.push([-0.72, 1.00, -0.25 + i * 0.09, -Math.PI / 2, 0]);
    for (let i = 0; i < 3; i++) tfL.push([0.72, 1.00, -0.20 + i * 0.09, -Math.PI / 2, 0]);
    const mk = (x, n) => { const f = box(0.12, 0.80, n * 0.09 + 0.04, x, 1.00, -0.25 + (n - 1) * 0.045 + (x > 0 ? 0.05 : 0)); return f; };
    const g = module(hull, 'ammo_wall', 'ammo', 'Укладки на стенках (9 выстр.)', 'Выстрелы в хомутиках на бортах боевого отделения',
      [mk(-0.72, 6), mk(0.72, 3), roundsMesh([...tfR, ...tfL])], 'estimate');
    const tr = new THREE.MeshStandardMaterial({ color: MODULE_CATEGORIES.ammo.color, transparent: true, opacity: 0.22, depthWrite: false });
    for (const c of g.children) if (!c.isInstancedMesh) { c.material = tr; c.userData.baseMat = tr; }
  }
  // Башня
  module(gun, 'gun_breech', 'weapon', 'Казённик Ф-34', 'Пушка на цапфах в лобовой части башни; ВН −5°30′…+26°48′, винтовой подъёмный механизм',
    [box(0.26, 0.26, 0.40, 0, 0, -0.40), box(0.09, 0.09, 0.62, 0, 0.13, -0.15), box(0.30, 0.05, 0.28, 0, -0.16, -0.74)]);
  module(gun, 'coax_mg', 'weapon', 'Спаренный ДТ', 'Пулемёт в спаренной установке с пушкой', [box(0.08, 0.12, 0.56, -0.20, 0.03, 0.05), cyl(0.07, 0.04, 'y', -0.20, 0.11, 0.0, 14)]);
  module(gun, 'sight_tmfd', 'optics', 'Телескопический прицел ТМФД-7', 'Прицел командира-наводчика, слева от пушки', [cyl(0.035, 0.85, 'z', 0.20, 0.06, -0.02, 12)]);
  module(turret, 'sight_pt', 'optics', 'Панорама ПТ-К / ПТ-4-7', 'Перископический прибор слева в передней части крыши башни', [box(0.10, 0.22, 0.12, 0.28, 0.42, 0.50)]);
  module(turret, 'turret_vision', 'optics', 'Бортовые смотровые приборы', 'Перископические приборы в обоих бортах башни', [box(0.08, 0.14, 0.18, 0.50, 0.40, 0.15), box(0.08, 0.14, 0.18, -0.50, 0.40, 0.15)]);
  module(turret, 'turret_drive', 'turretDrive', 'Механизм поворота башни', 'Электромотор МБ-20А и ручной привод, слева', [box(0.24, 0.26, 0.30, 0.62, 0.15, 0.28), cyl(0.07, 0.22, 'x', 0.44, 0.15, 0.28)]);
  module(turret, 'mg_drums', 'ammo', 'Диски ДТ в нише', 'Пулемётные диски по 63 патрона; 46–49 дисков на танк', [box(0.60, 0.16, 0.22, 0, 0.30, -0.92)], 'estimate');

  for (const c of COMPARTMENTS) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.012, c.z[1] - c.z[0] - 0.04),
      new THREE.MeshBasicMaterial({ color: c.color, transparent: true, opacity: 0.22, depthWrite: false }));
    m.position.set(0, H.bottom + 0.03, (c.z[0] + c.z[1]) / 2);
    m.raycast = () => {};
    m.userData = { kind: 'zone', id: c.id, name: c.name };
    m.visible = false;
    hull.add(m); reg.zones.push(m);
  }

  /* ══════════════ ЭКИПАЖ ══════════════ */
  function crewman(id, role, parent, pos, rotY, pose) {
    const g = new THREE.Group();
    g.name = 'crew:' + id;
    g.position.copy(pos); g.rotation.y = rotY;
    const suit = new THREE.MeshStandardMaterial({ color: CREW_ROLES[role].color, roughness: 0.85 });
    const parts = [
      limb(V(0, 0.04, 0), V(0, 0.50, -0.02), 0.14, suit),
      new THREE.Mesh(new THREE.SphereGeometry(0.1, 16, 12), mats.skin),
      new THREE.Mesh(new THREE.SphereGeometry(0.112, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), mats.helmet),
    ];
    parts[1].position.set(0, 0.66, 0.01);
    parts[2].position.set(0, 0.67, 0.0);
    for (const sx of [1, -1]) {
      const knee = V(sx * 0.12, pose.kneeY, pose.kneeZ);
      const foot = V(sx * 0.13, pose.footY, pose.footZ);
      parts.push(limb(V(sx * 0.1, 0, 0.02), knee, 0.07, suit), limb(knee, foot, 0.055, suit));
      const el = V(sx * 0.24, 0.2, 0.14);
      parts.push(limb(V(sx * 0.2, 0.44, -0.02), el, 0.05, suit), limb(el, V(sx * pose.handX, pose.handY, pose.handZ), 0.045, suit));
    }
    for (const p of parts) { p.userData.crewId = id; p.castShadow = true; g.add(p); }
    g.userData = { kind: 'crew', id, role, name: CREW_ROLES[role].name, place: CREW_ROLES[role].place };
    g.visible = false;
    parent.add(g);
    reg.crew.push(g);
    return g;
  }
  const seatedFwd = { kneeY: 0.0, kneeZ: 0.42, footY: -0.20, footZ: 0.58, handX: 0.17, handY: 0.25, handZ: 0.40 };
  const turretSeat = { kneeY: -0.34, kneeZ: 0.30, footY: -0.84, footZ: 0.32, handX: 0.16, handY: 0.30, handZ: 0.36 };
  crewman('driver', 'driver', hull, V(0.33, 0.62, 1.58), 0, seatedFwd);
  crewman('radio', 'radio', hull, V(-0.42, 0.62, 1.55), 0, seatedFwd);
  crewman('commander', 'commander', turret, V(0.36, -0.25, 0.02), 0, turretSeat);
  crewman('loader', 'loader', turret, V(-0.38, -0.26, -0.18), Math.PI / 2 - 0.4, turretSeat);

  /* ══════════════ API ══════════════ */
  let mode = 'exterior';
  const state = { yaw: 0, pitch: 0 };

  function setMode(m) {
    mode = m;
    const xr = m !== 'exterior';
    for (const p of reg.armor) {
      p.material = m === 'exterior' ? p.userData.baseMat : m === 'armor' ? armorMat(p.userData.thickness) : mats.ghost;
      const e = p.children.find(c => c.userData.kind === 'edge');
      if (e) { e.visible = xr; e.material = m === 'armor' ? mats.edgeDark : mats.edgeFaint; }
    }
    for (const d of reg.details) {
      if (!xr) { d.visible = true; d.material = d.userData.baseMat; }
      else if (d.userData.xray === 'ghost') { d.visible = true; d.material = mats.ghost; }
      else d.visible = false;
    }
    for (const r of reg.running) r.material = xr ? mats.ghostRunning : r.userData.baseMat;
    for (const g of reg.modules) {
      g.visible = m === 'modules' || m === 'crew';
      g.traverse(o => { if (o.isMesh && !o.isInstancedMesh) o.material = m === 'crew' ? modDim[g.userData.cat] : o.userData.baseMat; });
      g.children.filter(c => c.isInstancedMesh).forEach(c => { c.visible = m === 'modules'; });
    }
    for (const c of reg.crew) {
      c.visible = m === 'crew' || m === 'modules';
      c.traverse(o => { if (o.isMesh) { o.material.transparent = m === 'modules'; o.material.opacity = m === 'modules' ? 0.35 : 1; o.material.depthWrite = m !== 'modules'; } });
    }
    for (const z of reg.zones) z.visible = m === 'modules' || m === 'crew';
  }
  function setScreens() { /* у Т-34 обр. 1941 г. экранов нет — метод для совместимости с КВ-1 */ }
  function setTurretYaw(rad) { state.yaw = rad; turret.rotation.y = rad; }
  function setGunPitch(rad) {
    state.pitch = THREE.MathUtils.clamp(rad, T34_DIMENSIONS.gun.elevation[0] * DEG, T34_DIMENSIONS.gun.elevation[1] * DEG);
    gun.rotation.x = -state.pitch;
  }
  function setSection(value) { section.constant = value == null ? 1000 : value; }

  function update(dt, vLeft = 0, vRight = 0) {
    for (const tr of reg.tracks) {
      const v = tr.userData.side > 0 ? vLeft : vRight;
      if (!v) continue;
      tr.userData.offset -= v * dt;
      layoutTrack(tr, tr.userData.offset);
    }
    for (const s of [1, -1]) {
      const v = s > 0 ? vLeft : vRight;
      if (!v) continue;
      for (const w of wheelsBySide[s]) w.rotation.x += (v * dt) / w.userData.radius;
    }
  }

  function setTrackPhase(left, right) {
    for (const tr of reg.tracks) layoutTrack(tr, -(tr.userData.side > 0 ? left : right));
    for (const wheel of wheels) wheel.rotation.x = (wheel.userData.side > 0 ? left : right) / wheel.userData.radius;
  }

  const _n = new THREE.Vector3(), _m3 = new THREE.Matrix3();
  function traceArmor(raycaster) {
    const hits = raycaster.intersectObjects(reg.armor, false);
    // Один меш может пересекаться лучом несколько раз (стенка башни — общая оболочка обоих бортов):
    // попадания в тот же меш ближе 0,3 м к предыдущему — выход из того же листа
    const lastHit = new Map(), out = [];
    for (const h of hits) {
      const prev = lastHit.get(h.object);
      lastHit.set(h.object, h.distance);
      if (prev !== undefined && h.distance - prev < 0.3) continue;
      _m3.getNormalMatrix(h.object.matrixWorld);
      _n.copy(h.face.normal).applyMatrix3(_m3).normalize();
      const cos = Math.abs(_n.dot(raycaster.ray.direction));
      const t = h.object.userData.thickness;
      out.push({
        object: h.object, zone: h.object.userData.zone, point: h.point.clone(), distance: h.distance,
        thickness: t, impactAngle: Math.acos(Math.min(1, cos)) / DEG,
        effective: cos > 0.05 ? t / cos : Infinity, spaced: false,
      });
    }
    return out;
  }

  function exportSpec() {
    const r3 = v => [+v.x.toFixed(3), +v.y.toFixed(3), +v.z.toFixed(3)];
    root.updateMatrixWorld(true);
    const box3 = new THREE.Box3();
    return {
      model: 'T-34', variant: T34_DIMENSIONS.variant,
      units: 'meters', axes: { forward: '+Z', up: '+Y', left: '+X' },
      hierarchy: { hull: 'hull', turret: { node: 'turret', pivot: r3(turret.position), axis: 'Y' }, gun: { node: 'gun', pivotInTurret: r3(GUN_PIVOT), axis: 'X', elevationDeg: T34_DIMENSIONS.gun.elevation } },
      dimensions: T34_DIMENSIONS,
      track: { links: linkCount, pitch: +linkPitch.toFixed(4), perimeter: +belt.length.toFixed(3) },
      armor: Object.entries(ARMOR_ZONES).map(([zone, z]) => ({
        zone, ...z, plates: reg.armor.filter(p => p.userData.zone === zone).map(p => ({ measuredAngle: p.userData.angle })),
      })),
      modules: reg.modules.map(g => {
        box3.setFromObject(g);
        return { id: g.userData.id, category: g.userData.cat, name: g.userData.name, description: g.userData.desc, placement: g.userData.placement, parent: g.parent.name, bboxWorld: { min: r3(box3.min), max: r3(box3.max) } };
      }),
      crew: reg.crew.map(g => ({ id: g.userData.id, role: g.userData.role, name: g.userData.name, place: g.userData.place, parent: g.parent.name, position: r3(g.position) })),
    };
  }

  setMode('exterior');
  setTurretYaw(0);
  setGunPitch(options.gunPitch ?? 0);

  return {
    root, hull, turret, gun, section, materials: mats,
    armor: reg.armor, screens: reg.screens, details: reg.details, running: reg.running,
    tracks: reg.tracks, modules: reg.modules, crew: reg.crew,
    wheels, zones: reg.zones, linkCount, setTrackPhase,
    setMode, setScreens, setTurretYaw, setGunPitch, setSection, update, traceArmor, exportSpec,
    get mode() { return mode; },
  };
}
