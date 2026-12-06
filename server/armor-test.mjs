import assert from "node:assert/strict";
import { test } from "node:test";
import { ALL_VEHICLES, getVehicle } from "../js/data/VehicleBuild.js";
import { VISUAL_WEAK_ZONES } from "../js/data/models/VisualWeakZones.js";
import { SHELLS } from "../js/data/Shells.js";
import { dirFrameToHull, frameToHull, plateInfo, raycastVehicle, traceShot } from "../js/sim/Armor.js";
import { Shot, updateShots } from "../js/sim/Projectiles.js";
import { Vehicle } from "../js/sim/Vehicle.js";

test("Modeled vision ports and MG mounts are hit before the thicker armor behind them", () => {
    const skip = new Set(["barrel"]);
    for (const [id, fixtures] of Object.entries(VISUAL_WEAK_ZONES)) {
        const def = getVehicle(id);
        const weak = def.parts.filter((p) => p.plate?.weak);
        assert.equal(weak.length, fixtures.length, id);

        // Rotate the turret to check that the parts still follow the model when it turns.
        const pose = { def, x: 0, y: 0, z: 0, a: 0, turretRel: () => 0.3, gunRel: () => 0 };
        const base = { ...pose, def: { ...def, parts: def.parts.filter((p) => !p.weak) } };
        for (const part of weak) {
            const label = `${id} — ${part.plate.name}`;
            const center = frameToHull(pose, part.frame, part.center);
            const normal = dirFrameToHull(pose, part.frame, part.planes[0].n);
            const start = center.map((v, i) => v + normal[i] * 2);
            const dir = normal.map((n) => -n);
            const hit = raycastVehicle(pose, start, dir, 3, skip);
            assert.ok(hit?.part === part, label);
            assert.ok(plateInfo(pose, hit).weak, label);

            const backing = raycastVehicle(base, start, dir, 3, skip);
            assert.ok(backing && plateInfo(base, backing).thick > part.plate.mm, label);
        }
    }
});

test("The VK 30.01 (H) turret face and mantlet are both 80 mm", () => {
    const def = getVehicle("vk3001h");
    const pose = { def, x: 0, y: 0, z: 0, a: 0, turretRel: () => 0, gunRel: () => 0 };
    const face = raycastVehicle(pose, [5, def.dims.H + 0.30, 0.69], [-1, 0, 0], 6);
    assert.equal(face?.frame, "turret");
    assert.equal(plateInfo(pose, face).thick, 80);
    const mantlet = raycastVehicle(pose, [5, def.dims.H + 0.53, 0.62], [-1, 0, 0], 6);
    assert.equal(mantlet?.frame, "gun");
    assert.equal(plateInfo(pose, mantlet).thick, 80);
});

test("Track-height shots can cross the ground clearance while the side and floor still intercept shots", () => {
    for (const def of [...ALL_VEHICLES, getVehicle("ratte")]) {
        const pose = { def, x: 0, y: 0, z: 0, a: 0, turretRel: () => 0, gunRel: () => 0 };
        const z = def.dims.W / 2 + 1;
        const low = def.boss ? 0.5 : 0.2;
        const dir = [0, 0, -1];
        const spaced = new Set(def.parts.filter((p) => p.spaced).map((p) => p.id));
        const trackHit = traceShot(SHELLS.m82, pose, [0, low, z], dir, 2 * z, 20);
        assert.ok(trackHit.layers.length > 0 && trackHit.main === null, def.id);
        assert.equal(raycastVehicle(pose, [0, low, z], dir, 2 * z, spaced), null, def.id);
        assert.equal(raycastVehicle(pose, [0, def.boss ? 3 : 0.68, z], dir, 2 * z, spaced)?.id, "hull", def.id);
        const floor = raycastVehicle(pose, [0, 0.05, 0], [0, 1, 0], 6);
        assert.ok(floor?.id === "hull" && floor.normal[1] < -0.9 && plateInfo(pose, floor).thick > 0, def.id);
    }
});

test("A projectile through the VK's lower tracks damages only running gear", () => {
    const v = new Vehicle(getVehicle("vk3001h"), 0, 40, 40, 0);
    const shot = new Shot(null, SHELLS.m82, [40, 0.2, 45], [0, 0, -1]);
    let result;
    const battle = {
        vehicles: [v], shots: [shot], world: { S: 100, terrain: { ray: () => -1 }, querySeg: () => [] },
        onShellHit(_shot, _vehicle, hit) { result = hit; },
    };
    updateShots(battle, 0.02);
    assert.ok(result?.dmg.length > 0);
    assert.ok(result.dmg.every((d) => d.type === "track"));
    assert.equal(result.plate, "");
});
