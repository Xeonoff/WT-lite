import * as THREE from "three";
import { createWater } from "./Water.js";
import { pondDistance } from "../sim/Terrain.js";
import { hullToWorld } from "../sim/Armor.js";

/** The terrain owns the bed on both peers. Waves and spray run locally on visible water. */
export class BattleWater {
    constructor(scene, world, weather) {
        this.basins = [];
        this.frustum = new THREE.Frustum();
        this.viewProjection = new THREE.Matrix4();
        this.elapsed = 0;
        const wind = weather.precip === "dust" ? 1 : weather.precip === "mist" ? 0.25 : 0.55;
        const add = (x, z, width, length, level, cell, depthAt) => {
            const water = createWater({ x, z, width, length, level, wind, depthAt,
                cellsX: Math.ceil(width / cell), cellsZ: Math.ceil(length / cell), foamStrength: 1.25 });
            const bounds = new THREE.Box3(
                new THREE.Vector3(x-width/2, level-1.3, z-length/2),
                new THREE.Vector3(x+width/2, level+4, z+length/2));
            scene.add(water.mesh);
            this.basins.push({ water, bounds, level, bodies: new Set() });
        };
        for (const p of world.ponds) {
            add(p.x, p.z, 2*p.rx+4, 2*p.rz+4, p.level, 0.6, (x,z) =>
                Math.min(p.level-world.h(x,z), (1-pondDistance(p,x,z))*p.rz));
        }
        const river = world.river;
        if (river && !river.frozen) {
            const xs = river.pts.map(p => p[0]), zs = river.pts.map(p => p[1]);
            const x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
            const width = x1-x0+river.w+4, length = z1-z0+river.w+4, level = world.terrain.waterY;
            const cell = Math.max(1.0, Math.sqrt(width*length/42000));
            add((x0+x1)/2, (z0+z1)/2, width, length, level, cell, (x,z) =>
                Math.min(level-world.h(x,z), river.w/2+0.5-world.terrain.riverDist(x,z)));
        }
    }

    update(dt, battle, camera) {
        this.elapsed += dt;
        if (this.elapsed < 1/30) return;
        const elapsed = this.elapsed;
        this.elapsed = 0;
        this.frustum.setFromProjectionMatrix(this.viewProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
        for (const basin of this.basins) {
            const { bounds, water } = basin;
            const visible = this.frustum.intersectsBox(bounds);
            if (!visible && water.mesh.visible) {
                water.reset();
                basin.bodies.clear();
            }
            water.mesh.visible = visible;
            if (!visible) continue;
            const present = new Set();
            for (const v of battle.vehicles) {
                if (!v.dead && v.team !== battle.playerTeam && !v.visible[battle.playerTeam]) continue;
                const { L, W, H } = v.def.dims, reach = Math.hypot(L,W)/2;
                if (v.x < bounds.min.x-reach || v.x > bounds.max.x+reach ||
                    v.z < bounds.min.z-reach || v.z > bounds.max.z+reach) continue;
                for (let section = -1; section <= 1; section++) {
                    const id = v.id + ":" + section;
                    const [x,y,z] = hullToWorld(v, [section*L/3, H*0.52, 0]);
                    water.setBody(id, { x,y,z, width: W, length: L/3, height: H, yaw: Math.PI/2-v.a });
                    present.add(id);
                }
            }
            for (const id of basin.bodies) if (!present.has(id)) water.removeBody(id);
            basin.bodies = present;
            water.update(elapsed);
        }
    }

    surfaceHeight(x, z, level) {
        for (const basin of this.basins) {
            if (basin.level !== level || !basin.water.mesh.visible) continue;
            const { bounds, water } = basin;
            if (x < bounds.min.x || x > bounds.max.x || z < bounds.min.z || z > bounds.max.z) continue;
            const surface = water.sample(x,z);
            if (surface) return surface.height;
        }
        return level;
    }

    nearSurface(x, z, reach) {
        return this.basins.some(({bounds}) =>
            x >= bounds.min.x-reach && x <= bounds.max.x+reach &&
            z >= bounds.min.z-reach && z <= bounds.max.z+reach);
    }

    splash(x,z,radius,strength) {
        for (const { water } of this.basins) {
            if (water.mesh.visible && water.sample(x,z)) water.splash(x,z,radius,strength);
        }
    }

    dispose() {
        for (const { water } of this.basins) water.dispose();
        this.basins.length = 0;
    }
}
