import assert from "node:assert/strict";
import { test } from "node:test";
import { MAP_ORDER } from "../js/data/Maps.js";
import { BUILDINGS } from "../js/data/Buildings.js";
import { segObb } from "../js/core/Utils.js";
import { Battle } from "../js/sim/Battle.js";
import { collideStatic } from "../js/sim/World.js";
import { NetBattle } from "../js/net/NetBattle.js";
import { Room } from "./Room.js";
import { brokenByImpact, fractureTemplate } from "../js/sim/BuildingFracture.js";
import { resolveWorldContact, vehicleObb } from "../js/sim/Physics.js";
import { Shot, updateShots } from "../js/sim/Projectiles.js";
import { SHELLS } from "../js/data/Shells.js";

test("Range buildings leave the firing lanes and suspension course clear in every biome", () => {
    for (const mapId of MAP_ORDER) {
        const battle = new Battle({ mode: "range", seed: 18, mapId, nation: "usa", lineup: ["m4a1"] });
        const w = battle.world, spawn = battle.modeCtl.playerSpawnPoint();
        assert.equal(w.buildings.length, 3);
        for (const b of w.buildings) {
            for (const s of [...battle.modeCtl.slots, ...w.course]) {
                assert.ok(segObb(spawn.x, spawn.z, s.x, s.z, b, 3) < 0);
            }
            assert.equal(w.waterLevelAt(b.x, b.z), null);
            const spec = BUILDINGS[b.type];
            const top = b.h + spec.rise * b.scale * (spec.lean ? .5 : 1);
            const t = w.rayObstacle("building", b, [b.x, b.y+30, b.z], [0,-1,0], 40);
            assert.ok(Math.abs(30-t-top) < 1e-6);
        }
    }
});

test("Crushed buildings disappear from the authoritative world and a late joiner's replica", () => {
    const client = id => ({ id, key: id, name: id, sendRaw() {}, send(msg) {
        if (msg.t === "start") this.start = structuredClone(msg);
    } });
    const host = client("host"), guest = client("guest");
    const room = new Room("buildings", host, { mode: "boss", map: "winter_town" }, () => {});
    try {
        room.add(host);
        assert.equal(room.start(host), null);
        const w = room.battle.world, house = w.buildings[0];
        const damaged = w.buildings.find(o=>Math.hypot(o.x-house.x,o.z-house.z)>50);
        const door = fractureTemplate(damaged.type).units.find(u=>u.kind==="door");
        const point = worldPoint(damaged,door.p);
        room.run(()=>w.damageBuilding(damaged,point,[1,0,0],"projectile",6));
        assert.deepEqual([...damaged.broken],[door.id]);
        const boss = room.battle.vehicles.find(v => v.def.boss);
        const obb = { x: house.x, z: house.z, a: house.a, hl: boss.def.dims.L/2, hw: boss.def.dims.W/2 };
        room.run(() => collideStatic(w, boss, obb, 1/30));
        assert.ok(house.dead);
        assert.equal(room.add(guest), null);
        const replica = new NetBattle(guest.start, {}).world;
        assert.deepEqual([...replica.buildings[w.buildings.indexOf(damaged)].broken],[door.id]);
        const layout = world => world.buildings.map(b => [b.type, b.x, b.y, b.z, !!b.dead]);
        assert.deepEqual(layout(replica), layout(w));
        for (const world of [w, replica]) {
            assert.ok(!world.query(house.x, house.z, 10).some(e => e.o === world.buildings[0]));
        }
    } finally {
        room.stop();
    }
});

function worldPoint(b,p) {
    const c=Math.cos(b.a), s=Math.sin(b.a);
    return [b.x+(c*p.x-s*p.z)*b.scale,b.y+p.y*b.scale,b.z+(s*p.x+c*p.z)*b.scale];
}

test("Brick walls accumulate local damage; inserts and roofs still break on a direct hit", () => {
    for (const type of ["shop","flats","tower"]) {
        const house = () => ({type,x:0,y:0,z:0,a:0,scale:1});
        const layout = fractureTemplate(type);
        const wall = layout.panels[0].parts.find(c=>c.p.y<.5 && c.p.x < -BUILDINGS[type].w*.32);
        const point = wall.p.clone().addScaledVector(wall.panel.normal,wall.panel.depth*.42).toArray();
        for (const [kind,power] of [["projectile",6],["blast",2.5],["collision",14]]) {
            const b = house();
            assert.ok(!brokenByImpact(b,point,kind,power).includes(wall.id));
            assert.ok(!brokenByImpact(house(),point,kind,power).includes(wall.id));
            assert.ok(brokenByImpact(b,point,kind,power).includes(wall.id));
        }
        const roof = layout.panels.at(-1).parts[0];
        assert.ok(brokenByImpact(house(),roof.p.toArray(),"projectile",6).includes(roof.id));
        for (const kind of ["window","door"]) {
            const insert = layout.units.find(u=>u.kind===kind);
            assert.deepEqual(brokenByImpact(house(),insert.p.toArray(),"projectile",6),[insert.id]);
        }
    }
});

test("Shots open a real passage through two walls, without removing the roof or adjacent wall", () => {
    const battle=new Battle({mode:"range",mapId:"bocage",seed:3,lineup:["m4a1"]});
    const w=battle.world, b=w.buildings.find(o=>o.type==="annex"), f=fractureTemplate(b.type);
    for(const unit of [f.units.find(u=>u.kind==="window"),f.units.find(u=>u.kind==="door")]) {
        const n=unit.panel.normal, p=worldPoint(b,unit.p);
        const dir=[-n.x*Math.cos(b.a)+n.z*Math.sin(b.a),0,-n.z*Math.cos(b.a)-n.x*Math.sin(b.a)];
        const start=p.map((v,i)=>v-dir[i]*2);
        const ray=()=>w.rayObstacle("building",b,start,dir,25);
        assert.ok(Math.abs(ray()-2)<.001);
        const fire=()=>{
            battle.shots.push(new Shot(null,SHELLS.m74,start,dir));
            updateShots(battle,.06);
        };
        fire();
        assert.ok(b.broken.has(unit.id));
        assert.ok(ray()>4);
        fire();
        assert.equal(ray(),-1);
    }
    assert.ok(!b.dead && b.spans.length && b.broken.size < f.cells.length/2);
    // Removing the entire ring of supports detaches the roof by graph connectivity.
    for (const cell of f.cells.filter(c=>c.box.min.y<.04)) {
        w.damageBuilding(b,worldPoint(b,cell.p),[0,0,1],"collision",20);
    }
    assert.ok(f.panels.slice(4).every(panel=>panel.parts.every(c=>b.broken.has(c.id))));
    assert.ok(b.dead);
});

test("Slow contact leaves a barn intact; a ram opens a traversable breach", () => {
    for (const speed of [.7,8]) {
        const battle = new Battle({mode:"range",mapId:"bocage",seed:3,lineup:["m4a1"]});
        const world = battle.world, b = world.buildings.find(o=>o.type==="barn");
        const v = battle.spawnPlayer("m4a1");
        const nx = -Math.sin(b.a), nz = Math.cos(b.a);
        const distance = b.hw + v.def.dims.L/2 - .05;
        v.a = b.a-Math.PI/2;
        v.x = b.x+distance*nx;
        v.z = b.z+distance*nz;
        v.v = speed;
        resolveWorldContact(world,v,1/30,battle);
        assert.equal(!!b.broken, speed>1);
        const noseInWall = vehicleObb(v);
        noseInWall.x -= nx*.45;
        noseInWall.z -= nz*.45;
        assert.equal(!!collideStatic(world,v,noseInWall,1/30), speed<1);
    }
});
