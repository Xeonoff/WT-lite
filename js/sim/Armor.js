import { rayAabb, clamp, DEG } from "../core/Utils.js";
import { SHELL_TYPES, penAt, ricoChance } from "../data/Shells.js";

/* ─────────── Преобразования систем координат ───────────
 * hull   — центр корпуса на земле, x вперёд, y вверх, z вправо
 * turret — центр башни на крыше корпуса, поворачивается вместе с башней
 * gun    — цапфы орудия; в рубке ПТ-САУ поворачивается в секторе наводки
 */
const rot = (p, a) => {
    const c = Math.cos(a), s = Math.sin(a);
    return [p[0] * c - p[2] * s, p[1], p[0] * s + p[2] * c];
};
const irot = (p, a) => {
    const c = Math.cos(a), s = Math.sin(a);
    return [p[0] * c + p[2] * s, p[1], -p[0] * s + p[2] * c];
};
/** Качание орудия: положительный угол поднимает ствол (+X к +Y) */
const pitchUp = (p, a) => {
    if (!a) return p;
    const c = Math.cos(a), s = Math.sin(a);
    return [p[0] * c - p[1] * s, p[0] * s + p[1] * c, p[2]];
};
const pitchDown = (p, a) => pitchUp(p, -a);

/** Крен: положительный угол опускает правый борт (+Y к +Z) */
const rollR = (p, a) => {
    if (!a) return p;
    const c = Math.cos(a), s = Math.sin(a);
    return [p[0], p[1] * c - p[2] * s, p[1] * s + p[2] * c];
};
const unroll = (p, a) => rollR(p, -a);

/*
 * Корпус стоит на рельефе: v.y — высота опоры, v.pitch — тангаж (+ нос вверх), v.roll — крен.
 * Мир = сдвиг(x, y, z) · курс(a) · тангаж · крен · точка корпуса.
 */
export function worldToHull(v, p) {
    const q = irot([p[0] - v.x, p[1] - (v.y || 0), p[2] - v.z], v.a);
    return unroll(pitchDown(q, v.pitch || 0), v.roll || 0);
}
export function hullToWorld(v, p) {
    const r = rot(pitchUp(rollR(p, v.roll || 0), v.pitch || 0), v.a);
    return [r[0] + v.x, r[1] + (v.y || 0), r[2] + v.z];
}
export function dirWorldToHull(v, d) { return unroll(pitchDown(irot(d, v.a), v.pitch || 0), v.roll || 0); }
export function dirHullToWorld(v, d) { return rot(pitchUp(rollR(d, v.roll || 0), v.pitch || 0), v.a); }

function turretOrigin(v) { return [v.def.turret.x, v.def.dims.H, v.def.turret.z || 0]; }

/*
 * Кормовая башня (у «Ратте»): turret2 — на крыше корпуса в def.turret2.origin, поворот v.t2.yaw;
 * gun2 — цапфы def.turret2.pivot, качание v.t2.pitch.
 */
const T2_ZERO = { yaw: 0, pitch: 0 };
function t2ToHull(v, frame, p, dir) {
    const F = v.def.turret2, st = v.t2 || T2_ZERO;
    let q = p;
    if (frame === "gun2") {
        q = pitchUp(q, st.pitch);
        if (!dir) q = [q[0] + F.pivot[0], q[1] + F.pivot[1], q[2] + F.pivot[2]];
    }
    const r = rot(q, st.yaw);
    return dir ? r : [r[0] + F.origin[0], r[1] + F.origin[1], r[2] + F.origin[2]];
}
function hullToT2(v, frame, p, dir) {
    const F = v.def.turret2, st = v.t2 || T2_ZERO;
    let q = dir ? irot(p, st.yaw) : irot([p[0] - F.origin[0], p[1] - F.origin[1], p[2] - F.origin[2]], st.yaw);
    if (frame === "gun2") {
        if (!dir) q = [q[0] - F.pivot[0], q[1] - F.pivot[1], q[2] - F.pivot[2]];
        q = pitchDown(q, st.pitch);
    }
    return q;
}
const isT2 = (frame) => frame === "turret2" || frame === "gun2";

export function frameToHull(v, frame, p) {
    if (frame === "hull") return p;
    if (isT2(frame)) return t2ToHull(v, frame, p, false);
    let q = p;
    if (frame === "gun") {
        const piv = v.def.gunPivot;
        const r = rot(pitchUp(q, v.gp || 0), v.gunRel());
        q = [r[0] + piv[0], r[1] + piv[1], r[2] + piv[2]];
    }
    const r = rot(q, v.turretRel());
    const o = turretOrigin(v);
    return [r[0] + o[0], r[1] + o[1], r[2] + o[2]];
}

export function hullToFrame(v, frame, p) {
    if (frame === "hull") return p;
    if (isT2(frame)) return hullToT2(v, frame, p, false);
    const o = turretOrigin(v);
    let q = irot([p[0] - o[0], p[1] - o[1], p[2] - o[2]], v.turretRel());
    if (frame === "gun") {
        const piv = v.def.gunPivot;
        q = pitchDown(irot([q[0] - piv[0], q[1] - piv[1], q[2] - piv[2]], v.gunRel()), v.gp || 0);
    }
    return q;
}

export function dirFrameToHull(v, frame, d) {
    if (frame === "hull") return d;
    if (isT2(frame)) return t2ToHull(v, frame, d, true);
    let q = d;
    if (frame === "gun") q = rot(pitchUp(q, v.gp || 0), v.gunRel());
    return rot(q, v.turretRel());
}

export function dirHullToFrame(v, frame, d) {
    if (frame === "hull") return d;
    if (isT2(frame)) return hullToT2(v, frame, d, true);
    let q = irot(d, v.turretRel());
    if (frame === "gun") q = pitchDown(irot(q, v.gunRel()), v.gp || 0);
    return q;
}

/** Мировые координаты дульного среза */
export function muzzleWorld(v, lateral = 0) {
    const { len, muzzleOffset } = v.def.gun;
    const y = muzzleOffset?.[0] || 0, z = muzzleOffset?.[1] || 0;
    return hullToWorld(v, frameToHull(v, "gun", [len, y, z + lateral]));
}
export function gunPivotWorld(v) {
    return hullToWorld(v, frameToHull(v, "gun", [0, 0, 0]));
}

/* ─────────── Пересечение луча с выпуклым многогранником (Кируса–Бека) ─────────── */
export function rayConvex(o, d, planes, tMax = Infinity) {
    let tE = -Infinity, tX = Infinity, pE = null;
    for (const p of planes) {
        const den = p.n[0] * d[0] + p.n[1] * d[1] + p.n[2] * d[2];
        const num = p.d - (p.n[0] * o[0] + p.n[1] * o[1] + p.n[2] * o[2]);
        if (Math.abs(den) < 1e-12) {
            if (num < 0) return null;
            continue;
        }
        const t = num / den;
        if (den < 0) { if (t > tE) { tE = t; pE = p; } }
        else if (t < tX) tX = t;
        if (tE > tX) return null;
    }
    if (tX < 0 || tE > tMax || !pE) return null;
    return { t0: tE, t1: tX, plane: pE };
}

/**
 * Первая деталь машины на луче (в мировых координатах).
 * skip — множество id деталей, которые нужно пропустить (уже пройденные экраны).
 */
export function raycastVehicle(v, p0, dir, maxT, skip) {
    const o = worldToHull(v, p0), d = dirWorldToHull(v, dir);
    let best = null, bestMain = null;
    for (const part of v.def.parts) {
        if (skip && skip.has(part.id)) continue;
        const o2 = part.frame === "hull" ? o : hullToFrame(v, part.frame, o);
        const d2 = part.frame === "hull" ? d : dirHullToFrame(v, part.frame, d);
        let r, n, face, main = false;
        if (part.kind === "convex") {
            r = rayConvex(o2, d2, part.planes, maxT);
            if (!r || r.t0 < 0) continue;
            n = r.plane.n; face = r.plane.face; main = !!r.plane.main;
        } else {
            r = rayAabb(o2, d2, part.min, part.max, maxT);
            if (!r || r.t0 < 0) continue;
            n = [0, 0, 0]; n[r.axis] = r.sign;
            face = r.axis === 2 ? "side" : r.axis === 1 ? (r.sign > 0 ? "roof" : "bottom") : r.sign > 0 ? "front" : "rear";
            if (part.faceMap && part.faceMap[face]) face = part.faceMap[face];
        }
        const cand = { part, t: r.t0, tExit: r.t1, o: o2, d: d2, n, face, main, edge: part.kind === "convex" && !!r.plane.edge };
        if (!best || r.t0 < best.t - 1e-5 || (r.t0 < best.t + 1e-5 && main && !best.main)) best = cand;
        if (main && (!bestMain || r.t0 < bestMain.t)) bestMain = cand;
    }
    if (!best) return null;
    // стык листов детальной модели: торец листа считается частью соседнего листа, если его грань рядом
    if (best.edge && bestMain && bestMain.t - best.t < 0.1) best = bestMain;
    const pt = [best.o[0] + best.d[0] * best.t, best.o[1] + best.d[1] * best.t, best.o[2] + best.d[2] * best.t];
    return {
        part: best.part, id: best.part.id, frame: best.part.frame, t: best.t, tExit: best.tExit,
        point: pt, dir: best.d, normal: best.n, face: best.face,
        world: [p0[0] + dir[0] * best.t, p0[1] + dir[1] * best.t, p0[2] + dir[2] * best.t],
    };
}

const PLATE_NAMES = {
    hull: { front: "ВЛД", glacis: "лобовой скос", nose: "средний лобовой лист", lower: "НЛД", side: "борт корпуса", rear: "корма корпуса", roof: "крыша корпуса", bottom: "днище" },
    turret: { front: "лоб башни", side: "борт башни", rear: "корма башни", roof: "крыша башни", bottom: "погон" },
    casemate: { front: "лоб рубки", side: "борт рубки", rear: "корма рубки", roof: "крыша рубки", bottom: "погон" },
};

/** Толщина и наклон бронелиста в точке попадания */
export function plateInfo(v, hit) {
    const A = v.def.armor;
    const id = hit.id;
    if (hit.part.spaced) {
        return { thick: hit.part.spaced, vslope: 0, name: hit.part.spacedName || (hit.part.skirt ? "противокумулятивный экран" : "гусеница"), spaced: true, skirt: !!hit.part.skirt };
    }
    const md = hit.part.module ? (v.mods ? v.mods[hit.part.module] : v.def.modules.find((m) => m.id === hit.part.module)) : null;
    if (md && md.type === "barrel") return { thick: 25, vslope: 0, name: "ствол орудия", barrel: true };
    // лист детальной модели: толщина и название — свои, наклон — в самой геометрии
    const pl = hit.part.plate || (hit.part.plates && (hit.part.plates[hit.face] || hit.part.plates.side));
    if (pl) return { thick: pl.mm, vslope: 0, name: pl.name, face: pl.zone, plate: true, weak: !!(pl.weak || hit.part.weak) };
    let src, names;
    if (id === "hull") { src = A.hull; names = PLATE_NAMES.hull; }
    else { src = A.turret; names = v.def.turret.casemate ? PLATE_NAMES.casemate : PLATE_NAMES.turret; }
    let face = hit.face;
    if (face === "bottom") face = id === "hull" ? "bottom" : "front";
    let thick, vslope = 0;
    if (face === "bottom") thick = 20;
    else {
        const a = src[face] || src.side;
        thick = a[0];
        // наклон бортов корпуса и стенок башни — аналитически
        if ((id !== "hull" || face === "side") && face !== "roof") vslope = a[1] || 0;
        if (id === "hull" && face === "side" && hit.part.sideSlope !== undefined) vslope = hit.part.sideSlope;
    }
    if (id === "turret" && face === "roof" && v.def.turret.open) thick = 0;
    const name = (id === "hull" && v.def.noseNames && v.def.noseNames[face]) || names[face] || face;
    return { thick, vslope, name, face };
}

/** Нормаль с учётом наклона листа от вертикали */
export function tiltedNormal(n, vslope) {
    if (!vslope || Math.abs(n[1]) > 0.3) return n;
    const hl = Math.hypot(n[0], n[2]) || 1;
    const c = Math.cos(vslope * DEG), s = Math.sin(vslope * DEG);
    return [(n[0] / hl) * c, s, (n[2] / hl) * c];
}

/**
 * Детерминированная оценка: приведённая броня, угол, шанс рикошета.
 * pen0 — пробитие снаряда в этой точке (с учётом дистанции и экранов)
 */
export function evalPlate(shell, v, hit, pen0) {
    const info = plateInfo(v, hit);
    const T = SHELL_TYPES[shell.type];
    const n = tiltedNormal(hit.normal, info.vslope);
    const d = hit.dir;
    const cosT = clamp(-(d[0] * n[0] + d[1] * n[1] + d[2] * n[2]), 0, 1);
    const theta = Math.acos(cosT) / DEG;
    const overmatch = shell.type !== "HEAT" && shell.type !== "HE" && info.thick > 0 && shell.cal > info.thick * 2.6;
    const norm = shell.type === "HE" ? 0 : overmatch ? Math.max(T.norm, theta * 0.35) : T.norm;
    const thetaN = Math.max(0, theta - norm);
    const eff = info.thick / Math.max(0.14, Math.cos(thetaN * DEG));
    const ricoP = shell.type === "HE" || overmatch || info.thick === 0 ? 0 : ricoChance(T, theta);
    return { info, theta, eff, pen: pen0, ricoP, overmatch, canPen: pen0 >= eff, normal: n };
}

/** Потеря пробития на разнесённой броне (гусеница / экран) */
export function spacedLoss(shell, ev) {
    if (shell.type === "HEAT") return ev.info.skirt ? 0.5 : 0.35;   // доля потери кумулятивной струи
    return ev.eff;                                              // мм для кинетики
}

/**
 * Трассировка выстрела до первой «основной» детали (корпус / башня / ствол)
 * через гусеницы и экраны. Не меняет состояние машины.
 * Возвращает { layers:[{hit, ev}], main:{hit, ev}|null, pen }
 */
export function traceShot(shell, v, p0, dir, maxT, distance) {
    let pen = penAt(shell, distance);
    const skip = new Set();
    const layers = [];
    // каждый следующий слой ищем от исходной точки, пропуская уже пройденные экраны:
    // выход из гусеницы лежит вплотную к борту, и луч оттуда начинался бы «внутри» корпуса
    for (let i = 0; i < 4; i++) {
        const hit = raycastVehicle(v, p0, dir, maxT, skip);
        if (!hit) return { layers, main: null, pen };
        const ev = evalPlate(shell, v, hit, pen);
        if (hit.part.spaced) {
            layers.push({ hit, ev });
            skip.add(hit.id);
            if (shell.type === "HE") return { layers, main: null, pen, stoppedBy: hit };
            const loss = spacedLoss(shell, ev);
            pen = shell.type === "HEAT" ? pen * (1 - loss) - ev.info.thick : pen - loss;
            if (pen <= 0) return { layers, main: null, pen: 0, stoppedBy: hit };
            continue;
        }
        return { layers, main: { hit, ev: evalPlate(shell, v, hit, pen) }, pen };
    }
    return { layers, main: null, pen };
}
