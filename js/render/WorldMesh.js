import * as THREE from "three";
import { mkCanvas, seeded } from "../core/Utils.js";
import { groundTexture } from "./Textures.js";

import { FractureView } from "./buildings/FractureView.js";
import { buildingTemplate } from "./buildings/BuildingMesh.js";
import { pondOutline } from "../sim/Terrain.js";

const tmpM = new THREE.Matrix4();
const tmpQ = new THREE.Quaternion();
const tmpS = new THREE.Vector3();
const tmpP = new THREE.Vector3();
const tmpC = new THREE.Color();
const UP = new THREE.Vector3(0, 1, 0);

function setInst(mesh, i, x, y, z, rotY, sx, sy, sz) {
    tmpQ.setFromAxisAngle(UP, rotY);
    tmpP.set(x, y, z);
    tmpS.set(sx, sy, sz);
    tmpM.compose(tmpP, tmpQ, tmpS);
    mesh.setMatrixAt(i, tmpM);
}

function instanced(geo, mat, n, shadow = true) {
    const m = new THREE.InstancedMesh(geo, mat, Math.max(1, n));
    m.count = n;
    m.castShadow = shadow;
    m.receiveShadow = true;
    return m;
}

/**
 * Сетка рельефа: квадрат size×size с началом (x0, z0), seg×seg клеток, высоты — из рельефа карты.
 * UV — по всему квадрату (v = 1 у z0, как у повёрнутой плоскости). shadeOut — затемнение за границей карты.
 */
function terrainGeometry(T, x0, z0, size, seg, lift = 0, shadeOut = null) {
    const n = seg + 1;
    const pos = new Float32Array(n * n * 3), uv = new Float32Array(n * n * 2);
    const col = shadeOut ? new Float32Array(n * n * 3) : null;
    for (let j = 0; j < n; j++) {
        for (let i = 0; i < n; i++) {
            const k = j * n + i;
            const x = x0 + (i / seg) * size, z = z0 + (j / seg) * size;
            pos[k * 3] = x; pos[k * 3 + 1] = T.groundHeight(x, z) + lift; pos[k * 3 + 2] = z;
            uv[k * 2] = i / seg; uv[k * 2 + 1] = 1 - j / seg;
            if (col) {
                const S = shadeOut;
                const out = Math.max(-x, -z, x - S, z - S, 0);
                const c = 1 - 0.42 * Math.min(1, out / 6);
                col[k * 3] = c; col[k * 3 + 1] = c * 0.97; col[k * 3 + 2] = c * 0.96;
            }
        }
    }
    const idx = new Uint32Array(seg * seg * 6);
    let q = 0;
    for (let j = 0; j < seg; j++) for (let i = 0; i < seg; i++) {
        const a = j * n + i, b = a + 1, c = a + n, d = c + 1;
        idx[q++] = a; idx[q++] = c; idx[q++] = b;
        idx[q++] = b; idx[q++] = c; idx[q++] = d;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    if (col) g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.computeVertexNormals();
    return g;
}

export class WorldMesh {
    constructor(world) {
        this.world = world;
        this.biome = world.biome;
        this.group = new THREE.Group();
        this.buildGround();
        for (const ramp of world.course || []) this.buildRamp(ramp);
        this.buildRiver();
        this.buildBuildings();
        this.buildTrees();
        this.buildBushes();
        this.buildRocks();
        this.buildFences();
        this.buildHedges();
        this.buildHay();
        this.buildPoints();
        this.buildBorder();
    }

    /* ─────────── Земля ─────────── */
    buildGround() {
        const w = this.world, S = w.S, B = this.biome;
        const margin = 260;
        const gt = groundTexture(B);
        const tile = 26;
        gt.repeat.set((S + margin * 2) / tile, (S + margin * 2) / tile);
        const gm = new THREE.MeshStandardMaterial({ map: gt, roughness: 0.97, metalness: 0, vertexColors: true });
        // рельеф; за границей карты земля темнее (вместо отдельной плоскости-маски)
        const T = w.terrain;
        const size = S + margin * 2;
        const ground = new THREE.Mesh(terrainGeometry(T, -margin, -margin, size, Math.round(size / 4), 0, S), gm);
        ground.receiveShadow = true;
        this.group.add(ground);

        // слой декалей: поля, дороги
        const PX = 2;
        const c = mkCanvas(Math.ceil(S * PX), Math.ceil(S * PX)), g = c.getContext("2d");
        g.scale(PX, PX);
        const r = seeded(w.seed + 11);
        for (const f of w.fields) {
            g.save();
            g.translate(f.x, f.z);
            g.rotate(f.a);
            g.fillStyle = B.field[f.col % B.field.length];
            g.globalAlpha = 0.55;
            g.fillRect(-f.hl, -f.hw, f.hl * 2, f.hw * 2);
            if (f.stripes) {
                g.globalAlpha = 0.18;
                g.fillStyle = "#000";
                for (let y = -f.hw; y < f.hw; y += 2.2) g.fillRect(-f.hl, y, f.hl * 2, 0.6);
            }
            g.restore();
        }
        g.globalAlpha = 1;
        // пятна грязи
        for (let i = 0; i < 60; i++) {
            g.fillStyle = B.dirt;
            g.globalAlpha = 0.12 + r() * 0.12;
            g.beginPath();
            g.ellipse(r() * S, r() * S, 4 + r() * 14, 3 + r() * 9, r() * 6.3, 0, 6.283);
            g.fill();
        }
        g.globalAlpha = 1;
        g.lineCap = "round";
        g.lineJoin = "round";
        if (w.river) {
            const R = w.river;
            const line = (lw, style, alpha) => {
                g.strokeStyle = style; g.lineWidth = lw; g.globalAlpha = alpha;
                g.beginPath();
                R.pts.forEach(([x, z], i) => (i ? g.lineTo(x, z) : g.moveTo(x, z)));
                g.stroke();
            };
            if (R.frozen) { line(R.w + 6, "#9aa7b0", 0.5); line(R.w, "#dbe9f1", 0.95); }
            else { line(R.w + 7, "#5d5038", 0.55); line(R.w + 3, "#7b6a4a", 0.6); line(R.w, "#2a3f45", 0.95); }
            g.globalAlpha = 1;
            for (const c of w.bridges) {
                if (c.kind !== "ford") continue;
                g.save(); g.translate(c.x, c.z); g.rotate(c.a + Math.PI / 2);
                g.fillStyle = "rgba(150,130,95,.75)";
                g.fillRect(-c.hl, -c.hw, c.hl * 2, c.hw * 2);
                g.restore();
            }
        }
        for (const rd of w.roads) {
            g.strokeStyle = B.road;
            g.lineWidth = rd.w;
            g.globalAlpha = rd.kind === "path" ? 0.6 : rd.kind === "street" ? 0.7 : 0.85;
            g.beginPath();
            rd.pts.forEach(([x, z], i) => (i ? g.lineTo(x, z) : g.moveTo(x, z)));
            g.stroke();
            if (rd.kind !== "street") {
                g.strokeStyle = "rgba(0,0,0,.18)";
                g.lineWidth = 0.6;
                for (const off of [-rd.w * 0.22, rd.w * 0.22]) {
                    g.beginPath();
                    rd.pts.forEach(([x, z], i) => {
                        const n = rd.pts[Math.min(i + 1, rd.pts.length - 1)], p = rd.pts[Math.max(0, i - 1)];
                        const ax = n[0] - p[0], az = n[1] - p[1], l = Math.hypot(ax, az) || 1;
                        const px = x - az / l * off, pz = z + ax / l * off;
                        i ? g.lineTo(px, pz) : g.moveTo(px, pz);
                    });
                    g.stroke();
                }
            }
        }
        g.globalAlpha = 1;
        // Контактные тени под кронами, утоптанная земля у домов.
        for (const t of w.trees) {
            const gr = g.createRadialGradient(t.x, t.z, 0, t.x, t.z, t.r * 1.3);
            gr.addColorStop(0, "rgba(0,0,0,.22)");
            gr.addColorStop(1, "rgba(0,0,0,0)");
            g.fillStyle = gr;
            g.fillRect(t.x - t.r * 1.4, t.z - t.r * 1.4, t.r * 2.8, t.r * 2.8);
        }
        for (const b of w.buildings) {
            g.save();
            g.translate(b.x, b.z);
            g.rotate(b.a);
            g.fillStyle = w.map.biome === "winter" ? "rgba(112,108,94,.23)" : "rgba(144,120,82,.30)";
            g.fillRect(-b.hl - .6, -b.hw - .6, b.hl * 2 + 1.2, b.hw * 2 + 2.4);
            g.restore();
        }
        // A silty bed shows through the shallows; feather its edge into the terrain.
        for (const p of w.ponds) {
            const bank = pondOutline(p);
            g.save();
            g.translate(p.x,p.z);
            g.fillStyle = w.map.biome === "desert" ? "#89734d" : "#635d49";
            for (let i=0; i<10; i++) {
                const scale = 1.16-i*0.025;
                g.globalAlpha = 0.12;
                g.beginPath();
                bank.forEach(([x,z], index) => index ? g.lineTo(x*scale,z*scale) : g.moveTo(x*scale,z*scale));
                g.closePath();
                g.fill();
            }
            g.restore();
        }
        const dt = new THREE.CanvasTexture(c);
        this.decalTex = dt;
        dt.colorSpace = THREE.SRGBColorSpace;
        dt.anisotropy = 4;
        // Paint the map detail on the ground itself. Independent grids intersect
        // where the bed curves, exposing alternating triangles of grass and silt.
        gm.onBeforeCompile = shader => {
            shader.uniforms.mapDetail = { value: dt };
            shader.uniforms.mapExtent = { value: S };
            shader.vertexShader = "uniform float mapExtent; varying vec2 vMapDetail;\n" + shader.vertexShader
                .replace("#include <begin_vertex>", `#include <begin_vertex>
                    vMapDetail = vec2(position.x, mapExtent - position.z) / mapExtent;`);
            shader.fragmentShader = "uniform sampler2D mapDetail; varying vec2 vMapDetail;\n" + shader.fragmentShader
                .replace("#include <map_fragment>", `#include <map_fragment>
                    vec4 detail = texture2D(mapDetail, vMapDetail);
                    if (all(greaterThanEqual(vMapDetail, vec2(0.0))) && all(lessThanEqual(vMapDetail, vec2(1.0))))
                        diffuseColor.rgb = mix(diffuseColor.rgb, detail.rgb, detail.a);`);
        };
    }

    buildRamp(ramp) {
        const positions = [];
        for (const top of [false, true]) {
            const w = ramp.hw - (top ? 1.5 : 0), l = top ? ramp.flat : ramp.run;
            for (const [x, z] of [[-w, -l], [-w, l], [w, l], [w, -l]]) {
                positions.push(x, top ? ramp.rise : 0, z + ramp.skew * x);
            }
        }
        const indices = [4, 5, 6, 4, 6, 7];
        for (let i = 0; i < 4; i++) {
            const j = (i + 1) % 4;
            indices.push(i, j, i + 4, j, j + 4, i + 4);
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
        geo.setIndex(indices);
        geo.computeVertexNormals();
        const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0x9b9486, flatShading: true, roughness: 0.97 }));
        mesh.position.set(ramp.x, ramp.base, ramp.z);
        mesh.castShadow = mesh.receiveShadow = true;
        this.group.add(mesh);
    }

    /* ─────────── Река и переправы ─────────── */
    buildRiver() {
        const w = this.world, R = w.river;
        if (!R) return;
        if (R.frozen) this.buildIce(w, R);
        // мосты
        const wood = new THREE.MeshStandardMaterial({ color: R.frozen ? 0x7d7a74 : 0x6b5638, roughness: 0.95 });
        for (const c of w.bridges) {
            const g = new THREE.Group();
            g.position.set(c.x, c.kind === "bridge" ? c.y : w.terrain.waterY, c.z);
            g.rotation.y = -(c.a + Math.PI / 2);
            if (c.kind === "bridge") {
                const deck = new THREE.Mesh(new THREE.BoxGeometry(c.hl * 2, 0.12, c.hw * 2), wood);
                deck.position.y = 0.1;
                deck.receiveShadow = true;
                g.add(deck);
                for (const s of [-1, 1]) {
                    const rail = new THREE.Mesh(new THREE.BoxGeometry(c.hl * 2, 0.7, 0.14), wood);
                    rail.position.set(0, 0.45, s * (c.hw - 0.1));
                    rail.castShadow = true;
                    g.add(rail);
                }
                for (const sx of [-0.3, 0.3]) for (const s of [-1, 1]) {
                    const pile = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 3, 6), wood);
                    pile.position.set(sx * c.hl, -1.2, s * (c.hw - 0.3));
                    g.add(pile);
                }
            } else {
                const shoal = new THREE.Mesh(new THREE.PlaneGeometry(c.hl * 2, c.hw * 2), new THREE.MeshStandardMaterial({ color: 0x9a8a62, transparent: true, opacity: 0.55, depthWrite: false, roughness: 1 }));
                shoal.rotation.x = -Math.PI / 2;
                shoal.position.y = -0.21;
                shoal.renderOrder = 2;
                g.add(shoal);
            }
            this.group.add(g);
        }
    }

    buildIce(w, R) {
        const pos = [], idx = [];
        const n = R.pts.length;
        for (let i = 0; i < n; i++) {
            const p = R.pts[i], q = R.pts[Math.min(n - 1, i + 1)], o = R.pts[Math.max(0, i - 1)];
            const dx = q[0] - o[0], dz = q[1] - o[1], l = Math.hypot(dx, dz) || 1;
            const nx = -dz / l, nz = dx / l;
            const wy = w.terrain.waterY + 0.04;
            pos.push(p[0] + nx * (R.w / 2 + 0.6), wy, p[1] + nz * (R.w / 2 + 0.6), p[0] - nx * (R.w / 2 + 0.6), wy, p[1] - nz * (R.w / 2 + 0.6));
            if (i < n - 1) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
        geo.setIndex(idx);
        geo.computeVertexNormals();
        // нормали вверх (лента плоская)
        const nrm = geo.attributes.normal;
        for (let i = 0; i < nrm.count; i++) nrm.setXYZ(i, 0, 1, 0);
        const mat = new THREE.MeshStandardMaterial({ color: 0xd8e8f2, roughness: 0.25, metalness: 0.05, transparent: true, opacity: 0.75, depthWrite: false });
        const water = new THREE.Mesh(geo, mat);
        water.receiveShadow = true;
        water.renderOrder = 1;
        this.group.add(water);
    }


    /* ─────────── Здания ─────────── */
    buildBuildings() {
        const batches = new Map();
        this.buildingInstances = new Map();
        this.fractureTemplates = new Map();
        this.damagedBuildings = new Map();
        this.movingBuildings = new Set();
        this.buildingTextures = [];
        for (const building of this.world.buildings) {
            if (building.dead) continue;
            if (!batches.has(building.type)) batches.set(building.type, []);
            batches.get(building.type).push(building);
        }
        for (const [type, buildings] of batches) {
            const { geometry, material } = buildingTemplate(type, this.world.map.biome);
            const mesh = instanced(geometry, material, buildings.length);
            mesh.name = "buildings:" + type;
            this.buildingTextures.push(material.map);
            buildings.forEach((b, index) => {
                setInst(mesh, index, b.x, b.y, b.z, -b.a, b.scale, b.scale, b.scale);
                this.buildingInstances.set(b, { mesh, index });
            });
            mesh.instanceMatrix.needsUpdate = true;
            this.group.add(mesh);
            for (const b of buildings) if (b.broken?.size) this.breakPieces(b,b.broken,[0,0,0],0);
        }
    }

    breakPieces(b, ids, dir, power) {
        const instance=this.buildingInstances.get(b);
        if (!instance) return;
        let view=this.damagedBuildings.get(b);
        if (!view) {
            let template=this.fractureTemplates.get(b.type);
            if (!template) {
                template=buildingTemplate(b.type,this.world.map.biome,instance.mesh.material);
                this.fractureTemplates.set(b.type,template);
            }
            view=new FractureView(template,b);
            this.hide(instance.mesh,instance.index);
            this.group.add(view.mesh);
            this.damagedBuildings.set(b,view);
        }
        let budget = 160;
        for (const moving of this.movingBuildings) budget -= this.damagedBuildings.get(moving).moving.length;
        view.release(ids || view.template.byId.keys(),dir,power,budget);
        if (view.moving.length || b.dead) this.movingBuildings.add(b);
    }

    updateFractures(dt) {
        for (const b of this.movingBuildings) {
            const view=this.damagedBuildings.get(b);
            view.update(dt);
            if (!view.moving.length) {
                this.movingBuildings.delete(b);
                if (b.dead) { view.dispose(); this.damagedBuildings.delete(b); }
            }
        }
    }

    /* ─────────── Деревья ─────────── */
    buildTrees() {
        const w = this.world, B = this.biome;
        const n = w.trees.length;
        const trunkGeo = new THREE.CylinderGeometry(0.22, 0.34, 1, 6);
        trunkGeo.translate(0, 0.5, 0);
        const trunkMat = new THREE.MeshStandardMaterial({ color: B.trunk, roughness: 1 });
        let crownGeo;
        if (B.treeKind === "pine") {
            const a = new THREE.ConeGeometry(1, 1, 7);
            a.translate(0, 0.5, 0);
            crownGeo = a;
        } else if (B.treeKind === "palm") {
            crownGeo = new THREE.ConeGeometry(1, 0.42, 7);
            crownGeo.rotateX(Math.PI);
            crownGeo.translate(0, 0.21, 0);
        } else {
            crownGeo = new THREE.IcosahedronGeometry(1, 1);
            const pos = crownGeo.attributes.position;
            const r = seeded(5);
            for (let i = 0; i < pos.count; i++) {
                const k = 0.85 + r() * 0.3;
                pos.setXYZ(i, pos.getX(i) * k, pos.getY(i) * k, pos.getZ(i) * k);
            }
            crownGeo.computeVertexNormals();
        }
        const crownMat = new THREE.MeshStandardMaterial({ roughness: 0.95, flatShading: B.treeKind !== "palm" });
        this.trunks = instanced(trunkGeo, trunkMat, n);
        this.crowns = instanced(crownGeo, crownMat, n);
        w.trees.forEach((t, i) => {
            tmpC.setHex(B.tree[i % B.tree.length]).multiplyScalar(0.85 + t.tint * 0.3);
            this.crowns.setColorAt(i, tmpC);
            this.placeTree(t);
        });
        if (this.crowns.instanceColor) this.crowns.instanceColor.needsUpdate = true;
        this.group.add(this.trunks, this.crowns);
    }

    treeDims(t) {
        const kind = this.biome.treeKind;
        if (kind === "pine") return { trunkH: t.h * 0.25, crownY: t.h * 0.18, cs: [t.r, t.h * 0.85, t.r] };
        if (kind === "palm") return { trunkH: t.h * 0.85, crownY: t.h * 0.82, cs: [t.r * 1.2, t.r * 0.9, t.r * 1.2] };
        return { trunkH: t.h * 0.42, crownY: t.h * 0.58, cs: [t.r, t.r * 0.85, t.r] };
    }

    placeTree(t) {
        const d = this.treeDims(t);
        const base = new THREE.Matrix4().makeTranslation(t.x, t.y - 0.15, t.z);
        let rot = new THREE.Matrix4();
        if (t.fallen) {
            const axis = new THREE.Vector3(-Math.sin(t.fallA), 0, Math.cos(t.fallA));
            rot.makeRotationAxis(axis, -Math.PI * 0.47);
        }
        const trunk = new THREE.Matrix4().compose(new THREE.Vector3(0, 0, 0), new THREE.Quaternion(), new THREE.Vector3(1, d.trunkH, 1));
        this.trunks.setMatrixAt(t.idx, base.clone().multiply(rot).multiply(trunk));
        const crown = new THREE.Matrix4().compose(new THREE.Vector3(0, d.crownY, 0), new THREE.Quaternion().setFromAxisAngle(UP, t.tint * 6), new THREE.Vector3(...d.cs));
        this.crowns.setMatrixAt(t.idx, base.clone().multiply(rot).multiply(crown));
        this.trunks.instanceMatrix.needsUpdate = true;
        this.crowns.instanceMatrix.needsUpdate = true;
    }

    /* ─────────── Кусты, камни, заборы, стога ─────────── */
    buildBushes() {
        const w = this.world, B = this.biome;
        const geo = new THREE.IcosahedronGeometry(1, 1);
        const mat = new THREE.MeshStandardMaterial({ roughness: 1, flatShading: true });
        const m = instanced(geo, mat, w.bushes.length);
        w.bushes.forEach((b, i) => {
            setInst(m, i, b.x, b.y + b.r * 0.32, b.z, b.tint * 6, b.r, b.r * 0.62, b.r * (0.85 + b.tint * 0.3));
            tmpC.setHex(B.bush[i % B.bush.length]).multiplyScalar(0.85 + b.tint * 0.3);
            m.setColorAt(i, tmpC);
        });
        if (m.instanceColor) m.instanceColor.needsUpdate = true;
        this.group.add(m);
    }

    buildRocks() {
        const w = this.world, B = this.biome;
        const geo = new THREE.DodecahedronGeometry(1, 0);
        const mat = new THREE.MeshStandardMaterial({ roughness: 0.95, flatShading: true });
        const m = instanced(geo, mat, w.rocks.length);
        w.rocks.forEach((o, i) => {
            setInst(m, i, o.x, o.y + o.h * 0.3, o.z, o.rot, o.r * o.sx, o.h * 0.75, o.r * o.sz);
            tmpC.setHex(B.rock[i % B.rock.length]).multiplyScalar(0.85 + o.tint * 0.3);
            m.setColorAt(i, tmpC);
        });
        if (m.instanceColor) m.instanceColor.needsUpdate = true;
        this.group.add(m);
    }

    buildFences() {
        const w = this.world, B = this.biome;
        const geo = new THREE.BoxGeometry(1, 1, 1);
        geo.translate(0, 0.5, 0);
        this.fenceMesh = instanced(geo, new THREE.MeshStandardMaterial({ color: B.fence, roughness: 1 }), w.fences.length);
        w.fences.forEach((f, i) => setInst(this.fenceMesh, i, f.x, f.y - 0.3, f.z, -f.a, f.hl * 2, f.h + 0.3, 0.14));
        this.fenceMesh.instanceMatrix.needsUpdate = true;
        this.group.add(this.fenceMesh);
    }

    buildHedges() {
        const w = this.world, B = this.biome;
        const hs = w.hedges;
        if (!hs.length) return;
        const geo = new THREE.IcosahedronGeometry(1, 1);
        const pos = geo.attributes.position;
        const rr = seeded(17);
        for (let i = 0; i < pos.count; i++) {
            const k = 0.82 + rr() * 0.3;
            pos.setXYZ(i, pos.getX(i) * k, pos.getY(i) * k, pos.getZ(i) * k);
        }
        geo.computeVertexNormals();
        this.hedgeMesh = instanced(geo, new THREE.MeshStandardMaterial({ roughness: 1, flatShading: true }), hs.length * 2);
        hs.forEach((h, i) => {
            for (let k = 0; k < 2; k++) {
                const off = (k ? 0.5 : -0.5) * h.hl;
                const x = h.x + Math.cos(h.a) * off, z = h.z + Math.sin(h.a) * off;
                setInst(this.hedgeMesh, i * 2 + k, x, w.h(x, z) + h.h * 0.42, z, -h.a + h.tint, h.hl * 0.68, h.h * 0.62, h.hw * 1.35);
                tmpC.setHex(B.bush[(i + k) % B.bush.length]).multiplyScalar(0.8 + h.tint * 0.25);
                this.hedgeMesh.setColorAt(i * 2 + k, tmpC);
            }
        });
        if (this.hedgeMesh.instanceColor) this.hedgeMesh.instanceColor.needsUpdate = true;
        this.hedgeMesh.instanceMatrix.needsUpdate = true;
        this.group.add(this.hedgeMesh);
    }

    buildHay() {
        const w = this.world, B = this.biome;
        const geo = new THREE.SphereGeometry(1, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2);
        this.hayMesh = instanced(geo, new THREE.MeshStandardMaterial({ color: B.hay, roughness: 1 }), w.hay.length);
        w.hay.forEach((hy, i) => setInst(this.hayMesh, i, hy.x, hy.y - 0.1, hy.z, 0, hy.r, hy.h, hy.r));
        this.hayMesh.instanceMatrix.needsUpdate = true;
        this.group.add(this.hayMesh);
    }

    hide(mesh, i) {
        tmpM.makeScale(0, 0, 0);
        mesh.setMatrixAt(i, tmpM);
        mesh.instanceMatrix.needsUpdate = true;
    }

    /** Изменения мира: падение деревьев, сломанные заборы и стога */
    onChange(e) {
        if (e.type === "fracture") {
            this.breakPieces(e.o,e.ids,e.direction,e.power);
        } else if (e.type === "building") {
            this.breakPieces(e.o,null,[0,-1,0],2);
        } else if (e.type === "tree") this.placeTree(e.o);
        else if (e.type === "fence") {
            const f = e.o;
            // повалить забор
            setInst(this.fenceMesh, f.idx, f.x, f.y + 0.05, f.z, -f.a + 0.3, f.hl * 2, 0.12, 1.0);
            this.fenceMesh.instanceMatrix.needsUpdate = true;
        } else if (e.type === "hay") this.hide(this.hayMesh, e.o.idx);
        else if (e.type === "hedge") {
            const h = e.o;
            // пролом: остаются низкие обломки кустарника
            for (let k = 0; k < 2; k++) {
                const off = (k ? 0.5 : -0.5) * h.hl;
                const x = h.x + Math.cos(h.a) * off, z = h.z + Math.sin(h.a) * off;
                setInst(this.hedgeMesh, h.idx * 2 + k, x, this.world.h(x, z) + 0.15, z, -h.a, h.hl * 0.6, 0.35, h.hw * 1.1);
            }
            this.hedgeMesh.instanceMatrix.needsUpdate = true;
        }
    }

    /* ─────────── Точки захвата ─────────── */
    buildPoints() {
        this.pointMeshes = [];
        for (const p of this.world.points) {
            const g = new THREE.Group();
            g.position.set(p.x, p.y, p.z);
            const ringMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.75, depthWrite: false });
            const ring = new THREE.Mesh(new THREE.RingGeometry(p.r - 0.7, p.r, 72), ringMat);
            ring.rotation.x = -Math.PI / 2;
            ring.position.y = 0.06;
            const discMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.08, depthWrite: false });
            const disc = new THREE.Mesh(new THREE.CircleGeometry(p.r - 0.7, 72), discMat);
            disc.rotation.x = -Math.PI / 2;
            disc.position.y = 0.05;
            const progMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide });
            const prog = new THREE.Mesh(new THREE.RingGeometry(p.r + 0.3, p.r + 1.2, 72, 1, 0, 0.001), progMat);
            prog.rotation.x = -Math.PI / 2;
            prog.position.y = 0.07;
            const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 7, 6), new THREE.MeshStandardMaterial({ color: 0x8b8b80 }));
            pole.position.y = 3.5;
            pole.castShadow = true;
            const flagMat = new THREE.MeshStandardMaterial({ color: 0xffffff, side: THREE.DoubleSide, roughness: 0.9 });
            const flag = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.4, 6, 1), flagMat);
            flag.position.set(1.15, 6.2, 0);
            flag.castShadow = true;
            g.add(ring, disc, prog, pole, flag);
            this.group.add(g);
            this.pointMeshes.push({ p, ring, disc, prog, flag, ringMat, discMat, progMat, flagMat, lastProg: null });
        }
    }

    updatePoints(points, playerTeam, t) {
        if (!points) return;
        const ALLY = 0x4aa3ff, ENEMY = 0xff4a3d, NEUTRAL = 0xe8e2cf;
        for (const pm of this.pointMeshes) {
            const st = points.find((q) => q.id === pm.p.id);
            if (!st) continue;
            const owner = st.owner === undefined ? -1 : st.owner;
            const col = owner === -1 ? NEUTRAL : owner === playerTeam ? ALLY : ENEMY;
            pm.ringMat.color.setHex(col);
            pm.discMat.color.setHex(col);
            pm.flagMat.color.setHex(col);
            // прогресс захвата
            let prog = st.prog !== undefined ? st.prog : 0;
            if (st.cap !== undefined) prog = -st.cap;
            const frac = Math.abs(prog) / 100;
            const key = Math.round(frac * 100) * Math.sign(prog);
            if (key !== pm.lastProg) {
                pm.lastProg = key;
                pm.prog.geometry.dispose();
                pm.prog.geometry = new THREE.RingGeometry(pm.p.r + 0.3, pm.p.r + 1.2, 72, 1, Math.PI / 2, Math.max(0.001, frac * Math.PI * 2));
                const progTeam = prog > 0 ? 0 : 1;
                pm.progMat.color.setHex(frac < 0.01 ? NEUTRAL : progTeam === playerTeam ? ALLY : ENEMY);
            }
            // флаг колышется
            const pos = pm.flag.geometry.attributes.position;
            for (let i = 0; i < pos.count; i++) {
                const x = pos.getX(i);
                pos.setZ(i, Math.sin(t * 4 + x * 2.2) * 0.12 * (x + 1.1));
            }
            pos.needsUpdate = true;
        }
    }

    /* ─────────── Граница карты ─────────── */
    buildBorder() {
        const S = this.world.S, T = this.world.terrain;
        const pts = [];
        const corners = [[0, 0], [S, 0], [S, S], [0, S], [0, 0]];
        for (let c = 0; c < 4; c++) {
            const [ax, az] = corners[c], [bx, bz] = corners[c + 1];
            for (let k = 0; k < S / 4; k++) {
                const x = ax + (bx - ax) * k / (S / 4), z = az + (bz - az) * k / (S / 4);
                pts.push(new THREE.Vector3(x, T.height(x, z) + 0.15, z));
            }
        }
        pts.push(pts[0].clone());
        const lineGeo = new THREE.BufferGeometry().setFromPoints(pts);
        this.group.add(new THREE.Line(lineGeo, new THREE.LineBasicMaterial({ color: 0xff5040, transparent: true, opacity: 0.7 })));
    }

    dispose() {
        for (const view of this.damagedBuildings.values()) view.dispose();
        for (const template of this.fractureTemplates.values()) template.geometry.dispose();
        this.group.traverse((o) => {
            if (o.isInstancedMesh) o.dispose();
            if (o.geometry) o.geometry.dispose();
            if (o.material) for (const m of [].concat(o.material)) m.dispose();
        });
        for (const tex of this.buildingTextures) tex.dispose();
        if (this.decalTex) this.decalTex.dispose();
    }
}
