import * as THREE from "three";
import { wheelTravel } from "../../sim/Suspension.js";

/** Путь ленты вокруг окружностей (обход против часовой стрелки в плоскости Z–Y). */
function buildBeltPath(circles) {
  const n = circles.length;
  const tan = [];
  for (let i = 0; i < n; i++) {
    const a = circles[i], b = circles[(i + 1) % n];
    const dz = b.z - a.z, dy = b.y - a.y, L = Math.hypot(dz, dy);
    const phi = Math.atan2(dy, dz);
    const beta = -Math.acos(THREE.MathUtils.clamp((a.r - b.r) / L, -1, 1));
    const nz = Math.cos(phi + beta), ny = Math.sin(phi + beta);
    tan.push({ p1: [a.z + a.r * nz, a.y + a.r * ny], p2: [b.z + b.r * nz, b.y + b.r * ny], ang: Math.atan2(ny, nz) });
  }
  const segs = [];
  let total = 0;
  for (let i = 0; i < n; i++) {
    const t = tan[i];
    const len = Math.hypot(t.p2[0] - t.p1[0], t.p2[1] - t.p1[1]);
    segs.push({ type: 'line', a: t.p1, b: t.p2, len, s0: total }); total += len;
    const c = circles[(i + 1) % n];
    const a0 = t.ang, a1 = tan[(i + 1) % n].ang;
    let d = ((a1 - a0) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
    if (d > Math.PI * 1.5) d = 0; // вогнутый участок (лента лишь касается катка) — без обхода
    if (d * c.r > 1e-6) { segs.push({ type: 'arc', c, a0, d, len: d * c.r, s0: total }); total += d * c.r; }
  }
  function at(s) {
    s = ((s % total) + total) % total;
    let lo = 0, hi = segs.length - 1;
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (segs[mid].s0 <= s) lo = mid; else hi = mid - 1; }
    const g = segs[lo], u = (s - g.s0) / g.len;
    if (g.type === 'line') {
      const dz = g.b[0] - g.a[0], dy = g.b[1] - g.a[1];
      return { z: g.a[0] + dz * u, y: g.a[1] + dy * u, dz, dy };
    }
    const a = g.a0 + g.d * u;
    return { z: g.c.z + g.c.r * Math.cos(a), y: g.c.y + g.c.r * Math.sin(a), dz: -Math.sin(a), dy: Math.cos(a) };
  }
  return { total, at };
}

// Угол верхней общей касательной; колёса идут от носа к корме.
function upperAngle(a, b) {
  const dz = a.z - b.z, dy = a.y - b.y;
  return Math.atan2(dy, dz) + Math.asin((a.r - b.r) / Math.hypot(dz, dy));
}

export function createTrackBelt(rear, front, road, centers, track, stride = 1, returnRollers = []) {
  const lowerCircles = [rear, ...[...centers].reverse().map(z => ({ z, y: road.y, r: road.r }))];
  function supportedPath(state, lane) {
    const upper = [front];
    const wheels = centers.map(z => ({ z, y: road.y + (state ? wheelTravel(state, lane, z) : 0), r: road.r }));
    const supports = returnRollers.length ? wheels.concat(returnRollers).sort((a,b) => b.z-a.z) : wheels;
    for (const next of [...supports, rear]) {
      // Если лента уже натянута между соседями, вывешенный каток её вниз не тянет.
      while (upper.length >= 2 && upperAngle(upper.at(-2), upper.at(-1)) >= upperAngle(upper.at(-1), next)) upper.pop();
      upper.push(next);
    }
    return buildBeltPath([...lowerCircles, ...upper.slice(0, -1)]);
  }

  const belt = supportedPath(null, 0);
  const suspensionPaths = new WeakMap();
  function pathFor(state, lane) {
    if (!state) return belt;
    let cached = suspensionPaths.get(state);
    if (!cached || cached.version !== state.version) {
      cached = { version: state.version, lanes: [] };
      suspensionPaths.set(state, cached);
    }
    return cached.lanes[lane] ??= supportedPath(state, lane);
  }
  const linkCount = stride * Math.ceil(Math.round(belt.total / track.pitch) / stride);

  const linkPitch = belt.total / linkCount;

  const dummy = new THREE.Object3D();
  function layoutTrack(tr, offset, lift, state) {
    const x = tr.userData.side * track.x;
    const path = pathFor(state, tr.userData.side > 0 ? 0 : 1);
    const lengthScale = path.total / belt.total;
    // За крайними опорными катками нижняя ветвь подходит к неподвижным осям.
    const lowerLift = (z, y) => lift(z, y) * THREE.MathUtils.clamp(Math.min(
      (z - rear.z) / (centers.at(-1) - rear.z),
      (front.z - z) / (front.z - centers[0])), 0, 1);
    for (let i = 0; i < tr.count; i++) {
      const p = path.at(((stride * i + (tr.userData.parity ?? 0)) * linkPitch + offset) * lengthScale);
      const onGroundRun = lift && p.dz > 0;
      const dy = onGroundRun ? lowerLift(p.z, p.y) : 0;
      const slope = onGroundRun ? (lowerLift(p.z + 0.025, p.y) - lowerLift(p.z - 0.025, p.y)) / 0.05 : 0;
      dummy.position.set(x, p.y + dy, p.z);
      dummy.rotation.set(Math.atan2(-p.dy - slope * p.dz, p.dz), 0, 0);
      dummy.updateMatrix();
      tr.setMatrixAt(i, dummy.matrix);
    }
    tr.instanceMatrix.needsUpdate = true;
  }
  return { linkCount, linkPitch, length: belt.total, layoutTrack };
}
