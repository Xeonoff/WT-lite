/**
 * Pz.Kpfw. VI Tiger Ausf. E (Tiger I), ранний выпуск 1943 г. — процедурная модель для three.js.
 *
 * Система координат: 1 ед. = 1 м; +Z — нос, +Y — вверх, +X — левый борт.
 * Начало координат — центр танка на уровне грунта.
 *
 * Иерархия:  Tiger › hull › turret (поворот вокруг Y) › gun (качание вокруг X)
 * Слои (userData.kind): armor | detail | running | module | crew — как у kv1-model.js и t34-model.js,
 * API совпадает.
 *
 * Источники: ru.wikipedia.org/wiki/Тигр_(танк) — ТТХ, толщины и углы листов, погон 1850 мм, башня из
 * гнутой 82-мм полосы, крыша башни с наклоном 8° впереди, ходовая (8 узлов на борт, катки в 4 ряда,
 * ведущее колесо Ø840 спереди, ленивец Ø600, 96 траков Kgs 63/725/130), двигатель, 530 л топлива.
 * Пропорции — по чертежу Sd.Kfz. 181 Tiger 1943 (the-blueprints.com, 4 вида).
 * Положение агрегатов, не описанное в источниках, помечено placement: 'estimate'.
 */
import * as THREE from 'three';
import { mergeGeometries as merge } from './KV1Model.js';
import { barrelGeometry, barrelMaterial } from './Barrel.js';
import { createTrackBelt } from './TrackBelt.js';
import { TIGER_DIMENSIONS, MODULE_CATEGORIES, CREW_ROLES, H, TRACK, ROAD, axleZ, GUN_MOUNT } from '../../data/models/TigerSpec.js';

const DEG = Math.PI / 180;
const MM = 0.001;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const TAN = a => Math.tan(a * DEG);

/* ───────────────────────── Справочные данные ───────────────────────── */

export const SPEC_ROWS = [
  ['Длина корпуса', '6 316 мм'], ['Длина с пушкой', '8 450 мм'], ['Ширина', '3 705 мм (по гусеницам ≈ 3 560)'], ['Высота', '3 000 мм'],
  ['Клиренс', '470 мм (в ру-вики — 430)'], ['Боевая масса', '57 т'], ['Погон башни', 'Ø 1 850 мм'],
  ['Орудие', '8,8 cm KwK 36 L/56, 92 выстрела'], ['Углы ВН', '−8…+15°'], ['Пулемёты', '2 × MG 34 (спаренный и курсовой)'],
  ['Двигатель', 'Maybach HL 230 P45, 700 л. с.'], ['Гусеница', 'Kgs 63/725/130: 725 мм, шаг 130 мм, 96 траков'],
  ['Подвеска', 'торсионная, 8 узлов на борт, катки Ø800 мм в шахматном порядке'], ['Экипаж', '5 чел.'],
];

export const ARMOR_ZONES = {
  'hull.front.driver':  { short: 'Лоб ↑', name: 'Лобовой лист (водителя и радиста)', mm: 100, angle: 10 },
  'hull.front.glacis':  { short: 'Крыша носа', name: 'Верхний носовой лист (почти горизонтальный)', mm: 63, angle: 80 },
  'hull.front.nose':    { short: 'НЛД', name: 'Нижний лобовой лист (обратный наклон)', mm: 100, angle: 24 },
  'hull.front.lower':   { short: 'Нос ↓', name: 'Подбой носа', mm: 63, angle: 54, est: true },
  'hull.side.upper':    { short: 'Борт ↑', name: 'Борт надгусеничной части', mm: 80, angle: 0 },
  'hull.side.lower':    { short: 'Борт ↓', name: 'Борт нижней части (за катками)', mm: 63, angle: 0 },
  'hull.sponson.floor': { short: 'Полка', name: 'Днище спонсонов', mm: 26, angle: 90, est: true },
  'hull.rear.upper':    { short: 'Корма ↑', name: 'Кормовой лист', mm: 80, angle: 8 },
  'hull.rear.lower':    { short: 'Корма ↓', name: 'Нижний кормовой лист', mm: 80, angle: 48 },
  'hull.roof':          { short: 'Крыша', name: 'Крыша корпуса', mm: 25, angle: 90 },
  'hull.roof.engine':   { short: 'Крыша МТО', name: 'Крыша моторного отделения', mm: 25, angle: 90 },
  'hull.bottom':        { short: 'Днище', name: 'Днище', mm: 26, angle: 90 },
  'turret.front':       { short: 'Лоб башни', name: 'Лобовой лист башни', mm: 100, angle: 0 },
  'turret.mantlet':     { short: 'Маска', name: 'Маска орудия (литая, 90–200 мм)', mm: 120, angle: 0 },
  'turret.side':        { short: 'Подкова', name: 'Борта и корма башни (гнутая полоса)', mm: 82, angle: 0 },
  'turret.roof':        { short: 'Крыша башни', name: 'Крыша башни', mm: 26, angle: '82–90' },
  'turret.cupola':      { short: 'Башенка', name: 'Командирская башенка', mm: 80, angle: 0, est: true },
};

export const COMPARTMENTS = [
  { id: 'control', name: 'Отделение управления и трансмиссия', z: [1.1, 2.6], color: '#3f6fd8' },
  { id: 'fighting', name: 'Боевое отделение', z: [-1.45, 1.1], color: '#d8413a' },
  { id: 'mto', name: 'Моторное отделение', z: [-2.9, -1.45], color: '#e0782f' },
];

const ARMOR_RAMP = [[15, '#4b3a8e'], [25, '#3b5ba5'], [40, '#3a8bc0'], [60, '#35ab9a'], [80, '#a9c23c'], [100, '#f0a02e'], [150, '#dc5236'], [200, '#9e1f3c']];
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

const zRear = y => H.rearZ + (y - H.rearKneeY) * TAN(8);
const zDriver = y => H.driverBaseZ - (y - H.sponson) * TAN(10);

const IDLER = { z: -2.565, y: 0.52, r: 0.30 };
const SPROCKET = { z: 2.45, y: 0.83, r: 0.37 };
const LANES = [0.27, 0.09, -0.09, -0.27];                         // ряды катков от наружного к внутреннему
// Башня: «подкова» из гнутой полосы, лобовой лист 100 мм, крыша с наклоном 8° впереди
const TT = { R: 1.12, fz: 1.38, fx: 0.82, y0: 0.03, y1: 0.86, breakZ: 0.55 };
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

function circle3D(cx, y, cz, r, n = 56) {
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

/** Гнутая вертикальная плита по ломаной outline ([{x,z}]), толщина t уходит к оси; гладкие нормали. */
function bentPlateGeometry(outline, y0, yTop, t) {
  const n = outline.length, pos = [], nrm = [];
  const nIn = outline.map((p, i) => {
    const a = outline[Math.max(0, i - 1)], b = outline[Math.min(n - 1, i + 1)];
    let nx = -(b.z - a.z), nz = b.x - a.x;
    const l = Math.hypot(nx, nz); nx /= l; nz /= l;
    if (nx * -p.x + nz * -p.z < 0) { nx = -nx; nz = -nz; }
    return { x: nx, z: nz };
  });
  const tri = (P, N, want) => {
    const g = P[1].clone().sub(P[0]).cross(P[2].clone().sub(P[0]));
    const order = g.dot(want) < 0 ? [0, 2, 1] : [0, 1, 2];
    for (const k of order) { pos.push(P[k].x, P[k].y, P[k].z); nrm.push(N[k].x, N[k].y, N[k].z); }
  };
  const quad = (P, N, want) => { tri([P[0], P[1], P[2]], [N[0], N[1], N[2]], want); tri([P[0], P[2], P[3]], [N[0], N[2], N[3]], want); };
  const O = (p, y) => V(p.x, y, p.z), I = (p, k, y) => V(p.x + k.x * t, y, p.z + k.z * t);
  const out = k => V(-k.x, 0, -k.z), inn = k => V(k.x, 0, k.z);
  const up = V(0, 1, 0), dn = V(0, -1, 0);
  for (let i = 0; i < n - 1; i++) {
    const p = outline[i], q = outline[i + 1], kp = nIn[i], kq = nIn[i + 1], yp = yTop(p), yq = yTop(q);
    quad([O(p, y0), O(q, y0), O(q, yq), O(p, yp)], [out(kp), out(kq), out(kq), out(kp)], out(kp).add(out(kq)));
    quad([I(p, kp, y0), I(q, kq, y0), I(q, kq, yq), I(p, kp, yp)], [inn(kp), inn(kq), inn(kq), inn(kp)], inn(kp).add(inn(kq)));
    quad([O(p, yp), O(q, yq), I(q, kq, yq), I(p, kp, yp)], [up, up, up, up], up);
    quad([O(p, y0), O(q, y0), I(q, kq, y0), I(p, kp, y0)], [dn, dn, dn, dn], dn);
  }
  for (const i of [0, n - 1]) {
    const p = outline[i], k = nIn[i], w = V(0, 0, 1);
    quad([O(p, y0), I(p, k, y0), I(p, k, yTop(p)), O(p, yTop(p))], [w, w, w, w], w);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  return g;
}

/* ───────────────────────── Ходовая часть: геометрия ───────────────────────── */

function dishProfile(R, w, dish) {
  const h = w / 2, hub = Math.max(0.05, R * 0.2);
  return [
    [0.001, -h * 0.6], [hub, -h * 0.6], [hub * 1.05, -h * 0.25], [R * 0.75, -h * dish], [R * 0.9, -h * 0.8], [R, -h * 0.8],
    [R, h * 0.8], [R * 0.9, h * 0.8], [R * 0.75, h * dish], [hub * 1.05, h * 0.25], [hub, h * 0.6], [0.001, h * 0.6],
  ].map(([x, y]) => new THREE.Vector2(x, y));
}
/** Каток Ø800 с резиновым бандажом; ось вращения — X. */
function roadWheelGeometries(w) {
  const steel = new THREE.LatheGeometry(dishProfile(0.345, w, 0.3), 36);
  const bolts = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    for (const side of [1, -1]) { const b = cylGeo(0.016, 0.02, 'y', 6); b.translate(Math.cos(a) * 0.12, side * w * 0.2, Math.sin(a) * 0.12); bolts.push(b); }
  }
  const s = merge([steel, ...bolts]); s.rotateZ(Math.PI / 2);
  const p = [[0.335, -w / 2], [0.385, -w / 2], [0.40, -w / 2 + 0.015], [0.40, w / 2 - 0.015], [0.385, w / 2], [0.335, w / 2]].map(([a, b]) => new THREE.Vector2(a, b));
  const rubber = new THREE.LatheGeometry(p, 40); rubber.rotateZ(Math.PI / 2);
  return { steel: s, rubber };
}
function idlerGeometry() {
  const parts = [];
  for (const x of [0.16, -0.16]) { const d = new THREE.LatheGeometry(dishProfile(IDLER.r, 0.09, 0.3), 32); d.rotateZ(Math.PI / 2); d.translate(x, 0, 0); parts.push(d); }
  parts.push(cylGeo(0.07, 0.5, 'x', 14));
  return merge(parts);
}
function sprocketGeometry() {
  const parts = [];
  for (const x of [0.2, -0.2]) {
    const d = new THREE.LatheGeometry(dishProfile(0.345, 0.05, 0.4), 32);
    d.rotateZ(Math.PI / 2); d.translate(x, 0, 0); parts.push(d);
    for (let i = 0; i < 20; i++) {
      const t = new THREE.BoxGeometry(0.05, 0.085, 0.06);
      t.translate(0, 0.378, 0);
      t.rotateX((i / 20) * Math.PI * 2); t.translate(x, 0, 0);
      parts.push(t);
    }
  }
  parts.push(cylGeo(0.16, 0.5, 'x', 20), cylGeo(0.11, 0.08, 'x', 16).translate(0.29, 0, 0));
  return merge(parts);
}
function trackLinkGeometry() {
  const W = TRACK.width, parts = [];
  const plate = new THREE.BoxGeometry(W, 0.045, 0.122); plate.translate(0, -0.0225, 0); parts.push(plate);
  const bar = new THREE.BoxGeometry(W * 0.96, 0.02, 0.03); bar.translate(0, -0.055, 0.03); parts.push(bar);
  for (const x of [0.2, -0.2]) { const h = new THREE.BoxGeometry(0.04, 0.1, 0.07); h.translate(x, 0.05, 0); parts.push(h); }
  const pin = cylGeo(0.014, W + 0.02, 'x', 8); pin.translate(0, -0.022, 0.061); parts.push(pin);
  return merge(parts);
}

/* ───────────────────────── Сборка модели ───────────────────────── */

const belts = new Map([1, -1].map(side => {
  const centers = Array.from({ length: ROAD.n }, (_, i) => axleZ(i, side));
  return [side, createTrackBelt(IDLER, SPROCKET, ROAD, centers, TRACK)];
}));

export function layoutTrack(track, offset, lift, state) {
  belts.get(track.userData.side).layoutTrack(track, offset, lift, state);
}

export function createTiger(options = {}) {
  const root = new THREE.Group(); root.name = 'Tiger';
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
    paint: options.paint ?? std('#4a5054', 0.8, 0.15),      // Panzergrau, RAL 7021
    paintDark: options.paintDark ?? std('#363b3e', 0.82, 0.18),
    steel: std('#5a5d5e', 0.55, 0.55),
    darkSteel: std('#2c2d2c', 0.6, 0.5),
    track: std('#3b3833', 0.72, 0.55),
    rubber: std('#1f1f1d', 0.92, 0.0),
    glass: std('#6f8fa3', 0.15, 0.3),
    lamp: std('#d9dcc8', 0.2, 0.4, { emissive: '#353520' }),
    ghost: std('#7d858a', 0.8, 0, { transparent: true, opacity: 0.07, depthWrite: false }),
    ghostRunning: std('#5e5b53', 0.7, 0.3, { transparent: true, opacity: 0.2, depthWrite: false }),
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
  modMats.structure.transparent = true; modMats.structure.opacity = 0.35; modMats.structure.depthWrite = false;
  const frameMat = cat => new THREE.MeshStandardMaterial({ color: MODULE_CATEGORIES[cat].color, transparent: true, opacity: 0.22, depthWrite: false });

  /* ── регистрация объектов ── */
  function addEdges(mesh, geometry) {
    const e = new THREE.LineSegments(new THREE.EdgesGeometry(geometry, 20), mats.edgeFaint);
    e.raycast = () => {}; e.visible = false; e.userData.kind = 'edge';
    mesh.add(e);
  }
  function armorMesh(parent, zone, geometry, angle) {
    const mesh = new THREE.Mesh(geometry, mats.paint);
    mesh.name = zone;
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.userData = { kind: 'armor', zone, thickness: ARMOR_ZONES[zone].mm, angle, spaced: false, baseMat: mats.paint };
    addEdges(mesh, geometry);
    parent.add(mesh);
    reg.armor.push(mesh);
    return mesh;
  }
  function plate(parent, zone, pts, interior, opts = {}) {
    const { geometry, frame } = plateGeometry(pts, ARMOR_ZONES[zone].mm * MM, interior, opts.holes);
    return armorMesh(parent, zone, geometry, Math.round(Math.asin(Math.min(1, Math.abs(frame.n.y))) / DEG));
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
  const bx = (w, h, d, x, y, z) => dmesh(new THREE.BoxGeometry(w, h, d), x, y, z);
  function running(parent, mesh, label, mat) {
    mesh.material = mat;
    mesh.castShadow = true; mesh.receiveShadow = true;
    mesh.userData = { kind: 'running', label, baseMat: mat };
    parent.add(mesh);
    reg.running.push(mesh);
    return mesh;
  }
  function module(parent, id, cat, name, desc, meshes, placement = 'estimate') {
    const g = new THREE.Group();
    g.name = 'module:' + id;
    g.userData = { kind: 'module', id, cat, name, desc, placement };
    for (const m of meshes) {
      if (!m.isInstancedMesh && !m.userData.keepMat) m.material = modMats[cat];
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
  const sym = pts => [...pts, ...pts.slice().reverse().map(p => V(-p.x, p.y, p.z))];

  /* ══════════════ БРОНЕКОРПУС ══════════════ */
  const hullIn = V(0, 1.1, 0);
  const hL = H.halfLow, hU = H.halfUp, sp = H.sponson;
  plate(hull, 'hull.front.driver', sym([V(hU, sp, H.driverBaseZ), V(hU, H.roof, H.driverTopZ)]), hullIn);
  plate(hull, 'hull.front.glacis', [V(hL, H.noseTopY, H.noseZ), V(-hL, H.noseTopY, H.noseZ), V(-hL, sp, H.driverBaseZ), V(hL, sp, H.driverBaseZ)], hullIn);
  plate(hull, 'hull.front.nose', [V(hL, H.noseBotY, H.noseBotZ), V(-hL, H.noseBotY, H.noseBotZ), V(-hL, H.noseTopY, H.noseZ), V(hL, H.noseTopY, H.noseZ)], hullIn);
  plate(hull, 'hull.front.lower', [V(hL, H.bottom, H.lowBotZ), V(-hL, H.bottom, H.lowBotZ), V(-hL, H.noseBotY, H.noseBotZ), V(hL, H.noseBotY, H.noseBotZ)], hullIn);
  plate(hull, 'hull.rear.upper', sym([V(hL, H.rearKneeY, H.rearZ), V(hL, sp, zRear(sp)), V(hU, sp, zRear(sp)), V(hU, H.roof, zRear(H.roof))]), hullIn);
  plate(hull, 'hull.rear.lower', [V(hL, H.bottom, H.rearBotZ), V(-hL, H.bottom, H.rearBotZ), V(-hL, H.rearKneeY, H.rearZ), V(hL, H.rearKneeY, H.rearZ)], hullIn);
  for (const s of [1, -1]) {
    plate(hull, 'hull.side.lower', [[H.rearBotZ, H.bottom], [H.lowBotZ, H.bottom], [H.noseBotZ, H.noseBotY], [H.noseZ, H.noseTopY], [H.driverBaseZ, sp], [zRear(sp), sp], [H.rearZ, H.rearKneeY]]
      .map(([z, y]) => V(s * hL, y, z)), hullIn);
    plate(hull, 'hull.side.upper', [[H.driverBaseZ, sp], [H.driverTopZ, H.roof], [zRear(H.roof), H.roof], [zRear(sp), sp]].map(([z, y]) => V(s * hU, y, z)), hullIn);
    plate(hull, 'hull.sponson.floor', [V(s * hL, sp, H.driverBaseZ), V(s * hU, sp, H.driverBaseZ), V(s * hU, sp, zRear(sp)), V(s * hL, sp, zRear(sp))], V(s * 1.25, 1.55, 0));
  }
  const roofRect = (z0, z1) => [V(hU, H.roof, z0), V(-hU, H.roof, z0), V(-hU, H.roof, z1), V(hU, H.roof, z1)];
  plate(hull, 'hull.roof', roofRect(H.engineZ, H.driverTopZ), hullIn, { holes: [circle3D(0, H.roof, H.turretZ, H.ringR, 64)] });
  plate(hull, 'hull.roof.engine', roofRect(zRear(H.roof), H.engineZ), hullIn);
  plate(hull, 'hull.bottom', [V(hL, H.bottom, H.rearBotZ), V(-hL, H.bottom, H.rearBotZ), V(-hL, H.bottom, H.lowBotZ), V(hL, H.bottom, H.lowBotZ)], hullIn);

  /* ══════════════ БАШНЯ ══════════════ */
  const tanA = Math.atan2(TT.fz, TT.fx) - Math.acos(TT.R / Math.hypot(TT.fx, TT.fz)); // точка касания борта и дуги
  const T0 = { x: TT.R * Math.cos(tanA), z: TT.R * Math.sin(tanA) };
  const sideX = z => TT.fx + ((T0.x - TT.fx) * (TT.fz - z)) / (TT.fz - T0.z);
  /** Полуширина башни (внешняя) в сечении z. */
  const hw = z => (z >= T0.z ? sideX(z) : Math.sqrt(Math.max(0, TT.R * TT.R - z * z)));
  const yTop = p => (p.z <= TT.breakZ ? TT.y1 : TT.y1 - (p.z - TT.breakZ) * TAN(8));
  const outline = [{ x: TT.fx, z: TT.fz }, { x: sideX(TT.breakZ), z: TT.breakZ }];
  for (let i = 0; i <= 40; i++) { const a = tanA - (i / 40) * (Math.PI + 2 * tanA); outline.push({ x: TT.R * Math.cos(a), z: TT.R * Math.sin(a) }); }
  outline.push({ x: -sideX(TT.breakZ), z: TT.breakZ }, { x: -TT.fx, z: TT.fz });
  const tIn = V(0, 0.4, 0);
  const yFront = yTop({ z: TT.fz });
  armorMesh(turret, 'turret.side', bentPlateGeometry(outline, TT.y0, yTop, ARMOR_ZONES['turret.side'].mm * MM), 0);
  plate(turret, 'turret.front', [V(TT.fx, TT.y0, TT.fz), V(-TT.fx, TT.y0, TT.fz), V(-TT.fx, yFront, TT.fz), V(TT.fx, yFront, TT.fz)], tIn,
    { holes: [[V(0.42, 0.2, TT.fz), V(-0.42, 0.2, TT.fz), V(-0.42, 0.64, TT.fz), V(0.42, 0.64, TT.fz)]] });
  plate(turret, 'turret.roof', outline.slice(1, -1).map(p => V(p.x, TT.y1, p.z)), tIn);
  plate(turret, 'turret.roof', [V(sideX(TT.breakZ), TT.y1, TT.breakZ), V(TT.fx, yFront, TT.fz), V(-TT.fx, yFront, TT.fz), V(-sideX(TT.breakZ), TT.y1, TT.breakZ)], tIn);
  // Командирская башенка раннего типа («барабан») со смотровыми щелями
  const CUP = { x: 0.47, z: -0.35, r: 0.41, h: 0.30 };
  {
    const prof = [[CUP.r - 0.08, 0], [CUP.r, 0], [CUP.r, CUP.h], [CUP.r - 0.08, CUP.h], [CUP.r - 0.08, 0]].map(([a, b]) => new THREE.Vector2(a, b));
    const g = new THREE.LatheGeometry(prof, 36); g.translate(CUP.x, TT.y1, CUP.z);
    armorMesh(turret, 'turret.cupola', g, 0);
    detail(turret, dmesh(cylGeo(CUP.r - 0.06, 0.04, 'y', 28), CUP.x, TT.y1 + CUP.h + 0.01, CUP.z), 'Люк командира', mats.paintDark);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const slit = bx(0.2, 0.035, 0.03, CUP.x + Math.sin(a) * (CUP.r + 0.005), TT.y1 + CUP.h * 0.62, CUP.z + Math.cos(a) * (CUP.r + 0.005));
      slit.rotation.y = a;
      detail(turret, slit, 'Смотровая щель башенки', mats.glass);
    }
  }
  // Маска орудия: литая плита во всю ширину лба, качается с пушкой
  {
    const w = 0.78, h = 0.33, r = 0.08;
    const sh = new THREE.Shape();
    sh.moveTo(-w + r, -h); sh.lineTo(w - r, -h); sh.quadraticCurveTo(w, -h, w, -h + r); sh.lineTo(w, h - r); sh.quadraticCurveTo(w, h, w - r, h);
    sh.lineTo(-w + r, h); sh.quadraticCurveTo(-w, h, -w, h - r); sh.lineTo(-w, -h + r); sh.quadraticCurveTo(-w, -h, -w + r, -h);
    const g = new THREE.ExtrudeGeometry(sh, { depth: 0.1, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.015, bevelSegments: 2, curveSegments: 6 });
    g.translate(0, -0.03, 0.2);
    armorMesh(gun, 'turret.mantlet', g, 0);
  }

  /* ══════════════ ОРУДИЕ 8,8 cm KwK 36 L/56 ══════════════ */
  {
    const seg = (r0, r1, z0, z1) => { const g = new THREE.CylinderGeometry(r1, r0, z1 - z0, 24); g.rotateX(Math.PI / 2); g.translate(0, 0, (z0 + z1) / 2); return g; };
    detail(gun, new THREE.Mesh(seg(0.25, 0.15, 0.31, 0.66)), 'Литой прилив маски под ствол', mats.paint, 'ghost');
    // ступенчатый ствол и двухкамерный дульный тормоз; дульный срез ≈ 5,25 м от центра корпуса
    const tube = barrelGeometry([[0.62, 0.105], [1.45, 0.105], [1.45, 0.085], [2.35, 0.085],
      [2.35, 0.076], [3.78, 0.062], [3.78, 0.07], [3.80, 0.07], [3.80, 0.118], [3.97, 0.118],
      [3.97, 0.07], [4.06, 0.07], [4.06, 0.10], [4.22, 0.10], [4.22, 0.07], [GUN_MOUNT.muzzle, 0.07]], 0.044, 24);
    const barrel = detail(gun, new THREE.Mesh(tube), 'Ствол 8,8 cm KwK 36 L/56 с дульным тормозом', barrelPaint, 'ghost');
    barrel.name = 'barrel';
    barrel.userData.recoil = true;
    for (const dy of [0.035, -0.035]) detail(gun, dmesh(cylGeo(0.022, 0.03, 'z', 10), 0.46, 0.12 + dy, 0.315), 'Окно бинокулярного прицела TZF 9b', mats.glass);
    const mg = barrelGeometry([[0.28, 0.016], [0.44, 0.016]], 0.005, 10);
    detail(gun, dmesh(mg, -0.42, 0.03, 0), 'Спаренный MG 34', barrelSteel);
  }

  /* ══════════════ ДЕТАЛИ БАШНИ ══════════════ */
  detail(turret, bx(0.5, 0.03, 0.46, -0.6, TT.y1 + 0.015, -0.05), 'Люк заряжающего', mats.paintDark);
  detail(turret, dmesh(cylGeo(0.15, 0.07, 'y', 20, 0.11), -0.5, TT.y1 + 0.035, -0.66), 'Броневой колпак вентилятора', mats.paint);
  {
    // Ящик для имущества на корме башни (Gepäckkasten)
    const a0 = Math.PI / 2 - 40 * DEG, a1 = Math.PI / 2 + 40 * DEG, r0 = TT.R + 0.03, r1 = TT.R + 0.5;
    const sh = new THREE.Shape();
    sh.absarc(0, 0, r1, a0, a1, false); sh.lineTo(Math.cos(a1) * r0, Math.sin(a1) * r0); sh.absarc(0, 0, r0, a1, a0, true); sh.closePath();
    const g = new THREE.ExtrudeGeometry(sh, { depth: 0.44, bevelEnabled: false, curveSegments: 16 });
    g.applyMatrix4(new THREE.Matrix4().makeBasis(V(1, 0, 0), V(0, 0, -1), V(0, 1, 0)));
    g.translate(0, 0.28, 0);
    detail(turret, new THREE.Mesh(g), 'Ящик для имущества (Gepäckkasten)', mats.paint, 'ghost');
  }
  for (const s of [1, -1]) {
    const a = 135 * DEG;
    detail(turret, dmesh(new THREE.SphereGeometry(0.09, 14, 10), s * Math.sin(a) * (TT.R + 0.01), 0.45, Math.cos(a) * (TT.R + 0.01)), 'Пробка пистолетного порта', mats.paintDark);
    detail(turret, bx(0.05, 0.1, 0.22, s * (hw(0.3) + 0.02), 0.6, 0.3), 'Смотровая щель в борту башни', mats.paintDark);
    for (let k = 0; k < 3; k++) {
      const z = 0.8 + k * 0.13;
      const tube = dmesh(cylGeo(0.05, 0.28, 'z', 12), s * (hw(z) + 0.09), 0.6, z);
      tube.rotation.x = -40 * DEG;
      detail(turret, tube, 'Дымовой гранатомёт (ранние машины)', mats.paintDark);
    }
  }

  /* ══════════════ ВНЕШНИЕ ДЕТАЛИ КОРПУСА ══════════════ */
  const nDr = V(0, Math.sin(10 * DEG), Math.cos(10 * DEG));
  const onDriver = (m, x, y, out = 0) => { m.position.set(x, y, zDriver(y)).addScaledVector(nDr, out); m.rotation.x = -10 * DEG; return m; };
  detail(hull, onDriver(bx(0.46, 0.2, 0.1, 0, 0, 0), 0.5, 1.58, 0.05), 'Смотровой прибор механика-водителя (Fahrersehklappe)', mats.paintDark);
  detail(hull, onDriver(bx(0.3, 0.03, 0.02, 0, 0, 0), 0.5, 1.58, 0.105), 'Смотровая щель', mats.glass);
  detail(hull, onDriver(dmesh(new THREE.SphereGeometry(0.14, 20, 14), 0, 0, 0), -0.62, 1.55, 0.0), 'Шаровая установка Kugelblende 100', mats.paintDark);
  {
    const b = barrelGeometry([[0.08, 0.016], [0.44, 0.016]], 0.005, 10);
    detail(hull, dmesh(b, -0.62, 1.55, zDriver(1.55)), 'Курсовой MG 34', barrelSteel);
  }
  for (const s of [1, -1]) {
    detail(hull, dmesh(cylGeo(0.23, 0.05, 'y', 26), s * 0.88, H.roof + 0.025, 1.62), s > 0 ? 'Люк механика-водителя' : 'Люк стрелка-радиста', mats.paintDark);
    detail(hull, bx(0.2, 0.07, 0.1, s * 0.88, H.roof + 0.085, 1.72), 'Перископ в крышке люка', mats.paintDark);
    detail(hull, dmesh(cylGeo(0.085, 0.13, 'z', 16), s * 1.25, H.roof + 0.11, 1.9), 'Фара Bosch', mats.paintDark);
    detail(hull, dmesh(cylGeo(0.07, 0.01, 'z', 16), s * 1.25, H.roof + 0.11, 1.97), 'Стекло фары', mats.lamp);
    // Буксирные проушины — продолжение бортов в носу
    const eye = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.035, 8, 16)); eye.rotation.y = Math.PI / 2;
    eye.position.set(s * (hL + 0.02), 1.0, H.noseZ + 0.05);
    detail(hull, eye, 'Буксирная проушина', mats.paintDark);
    const eyeR = eye.clone(); eyeR.position.set(s * (hL + 0.02), 0.72, H.rearZ - 0.05);
    detail(hull, eyeR, 'Буксирная проушина', mats.paintDark);
    // Надгусеничные полки и крылья
    const thin = (pts, interior) => plateGeometry(pts, 0.006, interior).geometry;
    detail(hull, new THREE.Mesh(thin([V(s * hU, sp + 0.02, H.driverBaseZ), V(s * 1.85, sp + 0.02, H.driverBaseZ), V(s * 1.85, sp + 0.02, zRear(sp)), V(s * hU, sp + 0.02, zRear(sp))], V(s * 1.7, 1.0, 0))),
      'Боковая надгусеничная полка', mats.paint, 'ghost');
    const flapTipY = sp + 0.02 - (3.02 - H.driverBaseZ) * Math.tan(2.5 * Math.PI / 180);
    detail(hull, new THREE.Mesh(thin([V(s * 0.98, sp + 0.02, H.driverBaseZ), V(s * 1.85, sp + 0.02, H.driverBaseZ), V(s * 1.85, flapTipY, 3.02), V(s * 0.98, flapTipY, 3.02)], V(s * 1.4, 0.8, 2.5))),
      'Переднее крыло', mats.paint, 'ghost');
    detail(hull, new THREE.Mesh(thin([V(s * 0.98, sp + 0.02, zRear(sp)), V(s * 1.85, sp + 0.02, zRear(sp)), V(s * 1.85, 1.0, -3.2), V(s * 0.98, 1.0, -3.2)], V(s * 1.4, 0.8, -2.6))),
      'Заднее крыло', mats.paint, 'ghost');
    // Буксирный трос вдоль борта
    detail(hull, dmesh(cylGeo(0.018, 3.4, 'z', 8), s * (hU + 0.03), 1.62, -0.2), 'Буксирный трос', mats.darkSteel);
    // Решётки моторного отделения
    for (const zc of [-1.85, -2.55]) {
      detail(hull, bx(0.82, 0.03, 0.5, s * 1.1, H.roof + 0.015, zc), 'Рамка решётки радиаторов', mats.paintDark);
      for (let i = 0; i < 6; i++) {
        const slat = bx(0.76, 0.012, 0.05, s * 1.1, H.roof + 0.04, zc - 0.2 + i * 0.08);
        slat.rotation.x = 30 * DEG;
        detail(hull, slat, 'Жалюзи радиаторов', mats.paint);
      }
    }
    // Глушители с кожухами и воздушные фильтры Feifel на кормовом листе
    const zm = zRear(1.42);
    detail(hull, dmesh(cylGeo(0.1, 0.62, 'y', 18), s * 0.42, 1.42, zm - 0.12), 'Глушитель', mats.darkSteel);
    detail(hull, bx(0.3, 0.66, 0.02, s * 0.42, 1.42, zm - 0.235), 'Кожух глушителя', mats.paint);
    detail(hull, dmesh(cylGeo(0.12, 0.36, 'y', 16), s * 1.2, 1.5, zRear(1.5) - 0.16), 'Воздушный фильтр Feifel (ранние машины)', mats.paintDark);
    detail(hull, dmesh(cylGeo(0.035, 0.9, 'z', 10), s * 1.2, H.roof + 0.06, -2.5), 'Патрубок фильтра Feifel', mats.paintDark);
  }
  detail(hull, bx(0.95, 0.04, 1.2, 0, H.roof + 0.02, -2.2), 'Люк над двигателем', mats.paintDark);
  detail(hull, dmesh(cylGeo(0.14, 0.07, 'y', 18, 0.1), 0, H.roof + 0.075, -2.2), 'Грибок вентиляции', mats.paint);
  detail(hull, bx(0.9, 0.12, 0.14, 0, 1.0, zRear(1.0) - 0.1), 'Домкрат', mats.paintDark);

  /* ══════════════ ХОДОВАЯ ЧАСТЬ: шахматное расположение катков ══════════════ */
  const wheelSingle = roadWheelGeometries(0.085), wheelDouble = roadWheelGeometries(0.17);
  const geoIdler = idlerGeometry(), geoSprocket = sprocketGeometry(), linkGeo = trackLinkGeometry();
  const wheelsBySide = { 1: [], '-1': [] };
  const wheels = [];
  for (const s of [1, -1]) {
    const side = s > 0 ? 'левый' : 'правый';
    const x = s * TRACK.x;
    for (let i = 0; i < ROAD.n; i++) {
      const z = axleZ(i, s);
      const g = new THREE.Group(); g.position.set(x, ROAD.y, z); hull.add(g);
      // нечётные узлы (1, 3, 5, 7): наружный одинарный + сдвоенный; чётные — сдвоенный + внутренний одинарный
      const set = i % 2 === 0 ? [[LANES[0], wheelSingle], [LANES[2], wheelDouble]] : [[LANES[1], wheelDouble], [LANES[3], wheelSingle]];
      for (const [lane, geo] of set) {
        const st = running(g, new THREE.Mesh(geo.steel), `Опорный каток, узел ${i + 1} (${side} борт), Ø800 мм`, mats.paint);
        const rb = running(g, new THREE.Mesh(geo.rubber), `Резиновый бандаж, узел ${i + 1}`, mats.rubber);
        st.position.x = rb.position.x = s * lane;
      }
      g.userData.radius = ROAD.r; wheelsBySide[s].push(g);
      const axLen = TRACK.x + 0.31 - 0.94;
      running(g, dmesh(cylGeo(0.05, axLen, 'x', 10), s * (0.94 + axLen / 2) - x, 0, 0), 'Ось узла подвески', mats.darkSteel);
      const pivot = V(s * 0.99, 0.66, z + 0.3), hub = V(pivot.x, ROAD.y, z);
      const arm = running(hull, limb(pivot, hub, 0.05, mats.darkSteel), 'Балансир торсионной подвески', mats.darkSteel);
      arm.userData.suspensionArm = { wheel: `wheel:${s}:${i}`, pivotY: pivot.y, pivotZ: pivot.z, length: pivot.distanceTo(hub) };
    }
    const idl = running(hull, dmesh(geoIdler, x, IDLER.y, IDLER.z), `Ленивец Ø600 мм (${side})`, mats.paint);
    idl.userData.radius = IDLER.r; wheelsBySide[s].push(idl);
    running(hull, dmesh(cylGeo(0.07, 0.5, 'x', 12), s * 1.15, IDLER.y, IDLER.z), 'Ось ленивца с механизмом натяжения', mats.darkSteel);
    const spr = running(hull, dmesh(geoSprocket, x, SPROCKET.y, SPROCKET.z), `Ведущее колесо Ø840 мм (${side})`, mats.paint);
    spr.userData.radius = SPROCKET.r; wheelsBySide[s].push(spr);
    running(hull, dmesh(cylGeo(0.27, 0.28, 'x', 22), s * 1.05, SPROCKET.y, SPROCKET.z), 'Картер бортовой передачи', mats.paintDark);

    // гусеница: нижняя ветвь по каткам, верхняя лежит на катках (поддерживающих роликов нет)
    wheelsBySide[s].forEach((wheel, i) => {
      wheel.name = `wheel:${s}:${i}`;
      wheel.userData.side = s;
      wheels.push(wheel);
    });
    const { linkCount } = belts.get(s);
    const tr = new THREE.InstancedMesh(linkGeo, mats.track, linkCount);
    tr.name = 'track_' + (s > 0 ? 'L' : 'R');
    tr.castShadow = tr.receiveShadow = true;
    tr.frustumCulled = false;
    tr.userData = { kind: 'running', label: `Гусеница Kgs 63/725/130 (${side}): ${linkCount} траков`, baseMat: mats.track, side: s, offset: 0 };
    hull.add(tr);
    reg.running.push(tr); reg.tracks.push(tr);
  }
  reg.tracks.forEach(tr => layoutTrack(tr, 0));

  /* ══════════════ ВНУТРЕННИЕ МОДУЛИ ══════════════ */
  // Трансмиссия впереди, двигатель в корме, карданный вал под поликом башни
  module(hull, 'gearbox', 'transmission', 'Коробка передач Maybach Olvar', 'Полуавтоматическая КПП между водителем и радистом; ведущие колёса — спереди',
    [box(0.62, 0.6, 1.0, 0, 0.86, 1.72)], 'source');
  module(hull, 'steering', 'transmission', 'Механизм поворота и бортовые передачи', 'Двухрадиусный механизм поворота перед КПП, бортовые редукторы у ведущих колёс',
    [box(1.55, 0.42, 0.38, 0, 0.8, 2.28), cyl(0.25, 0.3, 'x', 1.05, SPROCKET.y, SPROCKET.z), cyl(0.25, 0.3, 'x', -1.05, SPROCKET.y, SPROCKET.z)]);
  module(hull, 'driveshaft', 'transmission', 'Карданный вал', 'Вал из двух частей от двигателя к КПП, проходит под поликом башни; от него же привод поворота башни',
    [cyl(0.06, 2.72, 'z', 0, 0.6, -0.14, 12)], 'source');
  module(hull, 'engine', 'engine', 'Двигатель Maybach HL 230 P45', 'V12, 23 л, 700 л. с., бензин OZ 74 (первые 250 машин — HL 210 P30)',
    [box(0.7, 0.5, 1.2, 0, 0.84, -2.15), box(0.28, 0.32, 1.1, 0.2, 1.22, -2.15, 0, 0, -30 * DEG), box(0.28, 0.32, 1.1, -0.2, 1.22, -2.15, 0, 0, 30 * DEG)], 'source');
  for (const s of [1, -1]) {
    const sd = s > 0 ? 'левый' : 'правый', id = s > 0 ? 'L' : 'R';
    module(hull, 'radiator_' + id, 'cooling', `Радиатор и вентиляторы (${sd} борт)`, 'Радиатор и два вентилятора в бортовом отсеке МТО; всего 4 вентилятора, 120 л воды',
      [box(0.95, 0.12, 0.46, s * 1.0, 1.52, -2.6, 20 * DEG), cyl(0.2, 0.1, 'y', s * 0.78, 1.64, -2.15), cyl(0.2, 0.1, 'y', s * 1.24, 1.64, -2.15)]);
    module(hull, 'fuel_up_' + id, 'fuel', `Верхний топливный бак (${sd})`, 'Четыре бака общей ёмкостью 530 л в бортовых отсеках моторного отделения',
      [box(1.0, 0.36, 0.38, s * 1.0, 1.54, -1.7)]);
    module(hull, 'fuel_low_' + id, 'fuel', `Нижний топливный бак (${sd})`, 'Четыре бака общей ёмкостью 530 л в бортовых отсеках моторного отделения',
      [box(0.36, 0.7, 1.1, s * 0.66, 0.88, -2.15)]);
  }
  module(hull, 'batteries', 'electric', 'Аккумуляторные батареи', 'Две батареи под полом боевого отделения', [box(0.5, 0.2, 0.34, 0.33, 0.61, -1.15), box(0.5, 0.2, 0.34, -0.33, 0.61, -1.15)]);
  const tb = [];
  for (let i = 0; i < ROAD.n; i++) for (const s of [1, -1]) tb.push(cyl(0.029, 1.82, 'x', 0, 0.53, axleZ(i, s), 8));
  module(hull, 'torsion', 'suspension', 'Торсионы подвески', '16 торсионов Ø58 мм длиной 1960 мм поперёк корпуса; из-за них катки левого борта смещены вперёд', tb, 'source');
  module(hull, 'radio', 'radio', 'Радиостанция FuG 5', 'Над коробкой передач, у места стрелка-радиста', [box(0.45, 0.22, 0.3, -0.14, 1.3, 1.78)]);
  module(hull, 'hull_mg', 'weapon', 'Курсовой MG 34', 'Пулемёт в шаровой установке лобового листа', [box(0.08, 0.1, 0.5, -0.62, 1.55, 1.9)], 'source');
  module(hull, 'driver_optics', 'optics', 'Приборы механика-водителя', 'Смотровой прибор в лобовом листе и перископ в крышке люка', [box(0.4, 0.16, 0.14, 0.5, 1.58, 2.0), box(0.16, 0.12, 0.1, 0.88, 1.74, 1.72)]);

  // Боеукладка: 92 выстрела
  const roundGeo = (() => {
    const caseG = colorize(cylGeo(0.055, 0.57, 'z', 12), '#b8913a'); caseG.translate(0, 0, -0.18);
    const rim = colorize(cylGeo(0.06, 0.015, 'z', 12), '#a07c30'); rim.translate(0, 0, -0.46);
    const shell = colorize(new THREE.CylinderGeometry(0.014, 0.044, 0.36, 12).rotateX(Math.PI / 2), '#4e544a'); shell.translate(0, 0, 0.285);
    return merge([caseG, rim, shell]);
  })();
  for (const s of [1, -1]) [[0.62, 'передняя'], [-0.72, 'задняя']].forEach(([zc, nm]) => {
    const tf = [];
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) tf.push([s * (1.06 + c * 0.115), 1.385 + r * 0.105, zc]);
    const im = new THREE.InstancedMesh(roundGeo, mats.rounds, tf.length);
    const matrix = new THREE.Matrix4();
    tf.forEach(([x, y, z], i) => im.setMatrixAt(i, matrix.makeTranslation(x, y, z)));
    const frame = box(0.5, 0.45, 0.98, s * 1.235, 1.545, zc);
    frame.material = frameMat('ammo'); frame.userData.keepMat = true;
    module(hull, `ammo_sponson_${s > 0 ? 'L' : 'R'}_${zc > 0 ? 'f' : 'r'}`, 'ammo', `Укладка в спонсоне: ${s > 0 ? 'левая' : 'правая'} ${nm} (16 выстр.)`,
      'Основной боекомплект — в надгусеничных нишах по бортам боевого отделения', [frame, im]);
  });
  module(hull, 'ammo_lower', 'ammo', 'Укладки у пола (16 выстр.)', 'Ящики вдоль бортов нижней части корпуса',
    [box(0.22, 0.26, 0.95, 0.73, 0.64, 0.55), box(0.22, 0.26, 0.95, -0.73, 0.64, 0.55), box(0.22, 0.26, 0.95, 0.73, 0.64, -0.55), box(0.22, 0.26, 0.95, -0.73, 0.64, -0.55)]);
  module(hull, 'ammo_driver', 'ammo', 'Укладка рядом с водителем (6 выстр.)', 'У левого борта отделения управления', [box(0.2, 0.42, 0.95, 0.745, 0.9, 1.6)]);
  module(hull, 'ammo_floor', 'ammo', 'Укладка под поликом (6 выстр.)', 'Под полом башни', [box(0.5, 0.14, 0.95, -0.38, 0.58, 0.1)]);

  // Башня
  module(turret, 'basket', 'structure', 'Полик башни', 'Вращающийся пол боевого отделения, подвешенный к башне', [cyl(0.86, 0.03, 'y', 0, -1.02, 0, 40)], 'source');
  module(turret, 'turret_drive', 'turretDrive', 'Гидропривод поворота башни', 'Гидромотор с приводом от карданного вала и ручные дублёры', [cyl(0.17, 0.3, 'y', 0, -0.85, 0.15, 16), box(0.2, 0.2, 0.3, 0.62, -0.2, 0.75)]);
  module(gun, 'gun_breech', 'weapon', 'Казённик KwK 36', 'Вертикальный клиновой затвор, электроспуск; ВН −8…+15°',
    [box(0.42, 0.46, 0.75, 0, 0, -0.75), box(0.12, 0.12, 0.9, 0.2, 0.27, -0.35), box(0.12, 0.12, 0.9, -0.2, 0.27, -0.35), box(0.5, 0.04, 0.8, 0, -0.27, -1.2)], 'source');
  module(gun, 'coax_mg', 'weapon', 'Спаренный MG 34', 'Справа от пушки, спуск педалью наводчика', [box(0.08, 0.1, 0.7, -0.42, 0.03, -0.05)], 'source');
  module(gun, 'sight', 'optics', 'Прицел TZF 9b', 'Бинокулярный телескопический прицел слева от орудия, 2,5×', [cyl(0.04, 0.9, 'z', 0.46, 0.155, -0.15, 12), cyl(0.04, 0.9, 'z', 0.46, 0.085, -0.15, 12)], 'source');
  module(turret, 'cupola_optics', 'optics', 'Смотровые приборы башенки', 'Пять щелей со стеклоблоками по кругу командирской башенки', [cyl(0.3, 0.1, 'y', CUP.x, TT.y1 + 0.19, CUP.z, 24)], 'source');

  for (const c of COMPARTMENTS) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.012, c.z[1] - c.z[0] - 0.04),
      new THREE.MeshBasicMaterial({ color: c.color, transparent: true, opacity: 0.22, depthWrite: false }));
    m.position.set(0, H.bottom + 0.035, (c.z[0] + c.z[1]) / 2);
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
  const seatFwd = { kneeY: 0.0, kneeZ: 0.42, footY: -0.26, footZ: 0.6, handX: 0.17, handY: 0.25, handZ: 0.40 };
  const seatTurret = { kneeY: -0.05, kneeZ: 0.38, footY: -0.5, footZ: 0.42, handX: 0.16, handY: 0.3, handZ: 0.36 };
  crewman('driver', 'driver', hull, V(0.5, 0.82, 1.3), 0, seatFwd);
  crewman('radio', 'radio', hull, V(-0.5, 0.82, 1.3), 0, seatFwd);
  crewman('gunner', 'gunner', turret, V(0.52, -0.22, 0.5), 0, seatTurret);
  crewman('commander', 'commander', turret, V(CUP.x, 0.2, CUP.z), 0, seatTurret);
  crewman('loader', 'loader', turret, V(-0.56, -0.45, -0.15), Math.PI / 2, seatTurret);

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
  function setScreens() { /* экранов нет — метод для совместимости API с КВ-1 */ }
  function setTurretYaw(rad) { state.yaw = rad; turret.rotation.y = rad; }
  function setGunPitch(rad) {
    state.pitch = THREE.MathUtils.clamp(rad, TIGER_DIMENSIONS.gun.elevation[0] * DEG, TIGER_DIMENSIONS.gun.elevation[1] * DEG);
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
    for (const w of wheels) w.rotation.x = (w.userData.side > 0 ? left : right) / w.userData.radius;
  }

  const _n = new THREE.Vector3(), _m3 = new THREE.Matrix3();
  function traceArmor(raycaster) {
    const hits = raycaster.intersectObjects(reg.armor, false);
    const seen = new Set(), out = [];
    for (const h of hits) {
      if (seen.has(h.object)) continue;
      seen.add(h.object);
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
      model: 'Tiger I', variant: TIGER_DIMENSIONS.variant,
      units: 'meters', axes: { forward: '+Z', up: '+Y', left: '+X' },
      hierarchy: { hull: 'hull', turret: { node: 'turret', pivot: r3(turret.position), axis: 'Y' }, gun: { node: 'gun', pivotInTurret: r3(GUN_PIVOT), axis: 'X', elevationDeg: TIGER_DIMENSIONS.gun.elevation } },
      dimensions: TIGER_DIMENSIONS,
      track: { links: belts.get(1).linkCount, pitch: +belts.get(1).linkPitch.toFixed(4) },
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
    linkCount: belts.get(1).linkCount, wheels, zones: reg.zones, setTrackPhase,
    setMode, setScreens, setTurretYaw, setGunPitch, setSection, update, traceArmor, exportSpec,
    get mode() { return mode; },
  };
}
