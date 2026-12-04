/**
 * Дымовой тест сервера: два бота-клиента создают комнату, расходятся по командам,
 * начинают бой, выезжают, едут и стреляют. Запуск: node server/smoke-test.mjs [ws://localhost:8080/ws]
 */
import assert from "node:assert/strict";
import { getVehicle } from "../js/data/VehicleBuild.js";
import WebSocket from "ws";
import { PROTO_VERSION } from "../js/net/Protocol.js";

const URL = process.argv[2] || "ws://localhost:8080/ws";
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

function client(name) {
    const ws = new WebSocket(URL);
    const c = { ws, name, msgs: [], counts: {}, last: {}, events: {} };
    c.send = (o) => ws.send(JSON.stringify(o));
    ws.on("message", (d) => {
        const m = JSON.parse(d);
        c.counts[m.t] = (c.counts[m.t] || 0) + 1;
        c.last[m.t] = m;
        for (const ev of m.ev || []) c.events[ev.e] = (c.events[ev.e] || 0) + 1;
        if (m.t === "error") console.log(name, "ERROR:", m.text);
    });
    c.open = new Promise((r) => ws.on("open", r));
    return c;
}

const a = client("Alpha"), b = client("Bravo");
await Promise.all([a.open, b.open]);
a.send({ t: "hello", name: "Alpha", v: PROTO_VERSION });
b.send({ t: "hello", name: "Bravo", nation: "usa", lineups: { usa: ["m4a1", "m5a1"] }, v: PROTO_VERSION });
await wait(200);
a.send({ t: "create", name: "Тест", map: "prokhorovka", teamSize: 4 });
await wait(200);
const roomId = a.last.room.room.id;
b.send({ t: "join", id: roomId });
await wait(200);
b.send({ t: "team", team: 0 });
await wait(200);
const allies = a.last.room.room.members;
assert.deepEqual(allies.map(m => m.team), [0, 0]);
assert.deepEqual(allies.map(m => m.nation), ["ussr", "usa"]);
assert.deepEqual(allies[1].lineup, ["m4a1", "m5a1"]);
b.send({ t: "team", team: 1 });
a.send({ t: "lineup", ids: ["t34_41", "kv1"] });
b.send({ t: "lineup", nation: "usa", ids: ["m4a1", "m10_gmc", "t34_41", "m4a1"] });   // чужая машина отбрасывается
a.send({ t: "ready", v: true }); b.send({ t: "ready", v: true });
await wait(200);
const view = a.last.room.room;
assert.deepEqual(view.members[1].lineup, ["m4a1", "m10_gmc"]);
assert.equal(view.members[1].team, 1);
console.log("room:", view.members.map((m) => `${m.name}[${m.team}] ${m.lineup.join(",")} ready=${m.ready}`).join(" | "));
a.send({ t: "start" });
await wait(500);
assert.equal(b.last.start.me.nation, "usa");
for (const team of [0, 1]) {
    const bots = a.last.start.full.veh.filter(v => v.team === team);
    assert.equal(new Set(bots.map(v => getVehicle(v.def).nation)).size, 3);
}
console.log("start A:", JSON.stringify(a.last.start && a.last.start.b), "vehicles in full:", a.last.start && a.last.start.full.veh.length);
a.send({ t: "act", a: "spawn", id: "t34_41" });
b.send({ t: "act", a: "spawn", id: "m4a1" });
let t0 = Date.now();
while (Date.now() - t0 < 6000) {
    const sa = a.last.s, sb = b.last.s;
    for (const [c, s] of [[a, sa], [b, sb]]) {
        if (!s || !s.me) continue;
        const me = s.v.find((v) => v[0] === c.myId) || s.v[0];
        c.send({ t: "in", th: 1, st: 0.2, aim: [me[1] + 60, 1.2, me[2] + 10], f: 1 });
    }
    await wait(33);
    if (!a.myId && a.events.pspawn) a.myId = -1;
}
const s = a.last.s;
console.log("A counts:", JSON.stringify(a.counts));
console.log("A events:", JSON.stringify(a.events));
console.log("snapshot: tm", s.tm, "vehicles", s.v.length, "me:", !!s.me, "P:", JSON.stringify(s.P), "mode:", JSON.stringify(s.m.tk));
console.log("bytes of last snapshot:", JSON.stringify(s).length);
a.send({ t: "chat", text: "привет <b>" });
await wait(200);
console.log("chat to B:", JSON.stringify(b.last.chat));
assert.ok(a.events.pspawn && b.events.pspawn);
b.send({ t: "leaveRoom" });
await wait(200);
b.send({ t: "lineups", nation: "germany", lineups: {germany: ["pz4f2"]} });
b.send({ t: "join", id: roomId });
await wait(400);
assert.equal(b.counts.start, 2);
assert.equal(b.last.start.me.team, 1);
assert.equal(b.last.start.me.nation, "usa");
assert.deepEqual(b.last.start.me.lineup, ["m4a1", "m10_gmc"]);
assert.deepEqual(b.last.s.P.u, ["m4a1"]);
a.ws.close(); b.ws.close();
await wait(200);
process.exit(0);
