import { $ } from "../core/Utils.js";
import { Settings } from "../core/Settings.js";
import { Profile, LINEUP_MAX } from "../core/Profile.js";
import { Events } from "../core/Events.js";
import { NATIONS, ROLES, ROLE_ORDER } from "../data/Vehicles.js";
import { ALL_VEHICLES, getVehicle, vehiclesOf } from "../data/VehicleBuild.js";
import { SHELLS, SHELL_TYPES } from "../data/Shells.js";
import { MAPS, MAP_ORDER, MODES, WEATHER, BIOME_WEATHER } from "../data/Maps.js";
import { drawScheme, freshSnap } from "../render/Xray.js";
import { REFERENCE } from "./Reference.js";
import { enhanceSelect } from "./Dropdown.js";
import { ARMOR_SCALE, WEAK_ZONE_COLOR } from "../render/ArmorView.js";
import { defaultServerUrl, normalizeServerUrl } from "../net/NetClient.js";
import { MODULE_CATEGORIES as KV1_CATEGORIES, CREW_ROLES as KV1_CREW } from "../data/models/KV1Spec.js";
import { MODULE_CATEGORIES as BT7_CATEGORIES } from "../data/models/BT7Spec.js";
import { MODULE_CATEGORIES as T34_CATEGORIES } from "../data/models/T34Spec.js";
import { MODULE_CATEGORIES as TIGER_CATEGORIES } from "../data/models/TigerSpec.js";
import { MODULE_CATEGORIES as RATTE_CATEGORIES, CREW_ROLES as RATTE_CREW, SPEC_ROWS as RATTE_ROWS } from "../data/models/RatteSpec.js";
import { BOSSES } from "../data/Vehicles.js";
import { drawMissionMap } from "./MissionMap.js";
import { ArchiveView, archiveButtons } from "./ArchiveView.js";
import { treeEquipment } from "./Equipped.js";
import { HangarEquipment } from "./HangarEquipment.js";
import { CASES } from "../data/Archive.js";
import { archiveArt } from "./ArchiveArt.js";

/** Легенда режима «Модули» для машин с детальной моделью */
const DETAILED_LEGEND = { bt7: { cats: BT7_CATEGORIES }, kv1: { cats: KV1_CATEGORIES, crew: KV1_CREW }, ratte: { cats: RATTE_CATEGORIES, crew: RATTE_CREW }, t34_41: { cats: T34_CATEGORIES }, tiger_h1: { cats: TIGER_CATEGORIES } };

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

const SCREENS = ["menu", "hangarScr", "onlineScr", "spawnScr", "pauseScr", "resultScr", "settingsScr", "refScr", "loading"];

export class Screens {
    constructor(game) {
        this.game = game;
        this.sel = { mode: Profile.data.lastMode || "domination", map: Profile.data.lastMap || "random", weather: "random" };
        this.hangarSel = null;
        this.equipment = new HangarEquipment($("hEquipment"), () => {
            const equipped = Profile.equipment();
            for (const el of $("tree").querySelectorAll(".tcard")) {
                el.querySelector(".treeDocs")?.remove();
                el.insertAdjacentHTML("beforeend",treeEquipment(getVehicle(el.dataset.v),equipped[el.dataset.v]));
            }
            this.olPushLineups();
        });
        this.hangarNation = Profile.data.nation;
        this.modal = [];
        this.archive = new ArchiveView($("archiveBody"), () => {
            this.renderHangar();
            this.olPushLineups();
        });
        this.hMode = "model";
        this.ol = { rooms: [], room: null, chat: [], filled: false };
        this.bindStatic();
        this.bindOnline();
        game.hangar.attach($("hView"), (pk, ptr) => this.armorTip(pk, ptr));
        Events.on("profile", () => { if (this.current === "menu") this.renderMenu(); });
    }

    show(id) {
        this.equipment.close();
        if (id !== "hangarScr") this.closeArchive();
        for (const s of SCREENS) if (!["settingsScr", "refScr"].includes(s)) $(s).classList.toggle("hidden", s !== id);
        this.current = id;
        document.body.classList.toggle("inMenu", id === "menu" || id === "hangarScr");
        if (id !== "hangarScr" && this.hMode !== "model") this.setHangarMode("model");
        if (id === "menu") this.renderMenu();
        if (id === "hangarScr") {
            const r = this.hangarReturn === "onlineScr" && this.ol.room;
            $("hBackBtn").textContent = this.hangarReturn === "onlineScr" ? (r ? "◂ В КОМНАТУ" : "◂ ОНЛАЙН") : "◂ МЕНЮ";
            this.renderHangar();
        }
        if (id === "onlineScr") { this.olPushLineups(); this.renderOnline(); }
    }

    /** Ангар из онлайн-хаба: соединение и комната сохраняются, первой открываем выбранную ветку */
    openOnlineHangar() {
        this.hangarReturn = "onlineScr";
        const me = this.olMe();
        this.hangarNation = me?.nation || Profile.data.nation;
        this.hangarSel = null;
        this.show("hangarScr");
    }
    hangarBack() {
        const to = this.hangarReturn || "menu";
        this.hangarReturn = null;
        this.show(to);
    }
    hideAll() {
        this.equipment.close();
        this.closeArchive();
        for (const s of SCREENS) if (!["settingsScr", "refScr"].includes(s)) $(s).classList.add("hidden");
        this.current = null;
        document.body.classList.remove("inMenu");
    }
    openModal(id) {
        this.equipment.close();
        $(id).classList.remove("hidden");
        if (!this.modal.includes(id)) this.modal.push(id);
        if (id === "settingsScr") this.renderSettings();
        if (id === "refScr") this.renderRef(this.refTab || "damage");
    }
    closeModal() {
        const id = this.modal.pop();
        if (id) $(id).classList.add("hidden");
        if (id === "archiveScr") {
            this.archive.stopReel();
            $("hangarScr").inert = false;
            $("archiveButtons").querySelector(`[data-v="${this.archive.kind}"]`)?.focus();
        }
        return !!id;
    }
    get modalOpen() { return this.modal.length > 0; }
    closeArchive() {
        if (!this.modal.includes("archiveScr")) return;
        this.archive.stopReel();
        this.modal = this.modal.filter(id => id !== "archiveScr");
        $("archiveScr").classList.add("hidden");
        $("hangarScr").inert = false;
    }

    click() { this.game.audio.init(); this.game.audio.ui("click"); }

    bindStatic() {
        document.addEventListener("click", (e) => {
            const t = e.target.closest("[data-act]");
            if (!t) return;
            this.click();
            const act = t.dataset.act;
            const g = this.game;
            switch (act) {
                case "play": this.startBattle(); break;
                case "hangar": this.hangarReturn = null; this.show("hangarScr"); break;
                case "hBack": this.hangarBack(); break;
                case "archive":
                    this.archive.show(this.hangarSel, t.dataset.v);
                    this.openModal("archiveScr");
                    $("hangarScr").inert = true;
                    $("archiveScr").querySelector("[data-act=closeModal]").focus();
                    break;
                case "olHangar": this.openOnlineHangar(); break;
                case "spectate": g.startSpectate(); break;
                case "specBack": g.stopSpectate(true); break;
                case "menu": this.show("menu"); break;
                case "settings": this.openModal("settingsScr"); break;
                case "ref": this.openModal("refScr"); break;
                case "closeModal": this.closeModal(); break;
                case "resume": g.resume(); break;
                case "leave": g.leaveBattle(); break;
                case "again": if (this.lastOnline) g.toMenu("onlineScr"); else this.startBattle(); break;
                case "toHangar": g.toMenu("hangarScr"); break;
                case "toMenu": g.toMenu("menu"); break;
                case "spawn": if (this.spawnSel) g.spawn(this.spawnSel); break;
                case "change": g.resume(); this.openSpawn({ title: "СМЕНА ТЕХНИКИ" }); break;
                case "nation": Profile.setNation(t.dataset.v); this.hangarNation = t.dataset.v; this.renderMenu(); break;
                case "mode": this.sel.mode = t.dataset.v; this.renderMenu(); break;
                case "hNation": this.hangarNation = t.dataset.v; this.hangarSel = null; this.renderHangar(); break;
                case "hSel": this.hangarSel = t.dataset.v; this.renderHangar(); break;
                case "research": if (Profile.research(t.dataset.v)) { g.audio.ui("good"); this.renderHangar(); } else g.audio.ui("bad"); break;
                case "lineup": Profile.toggleLineup(t.dataset.v); this.renderHangar(); this.olPushLineups(); break;
                case "testdrive": this.testDrive(t.dataset.v); break;
                case "spSel": this.spawnSel = t.dataset.v; this.renderSpawn(); break;
                case "refTab": this.renderRef(t.dataset.v); break;
                case "resetProgress": if (confirm("Сбросить прогресс и удалить все контейнеры, личные дела и чертежи?")) { Profile.reset(); this.renderSettings(); } break;
                case "resetSettings": Settings.reset(); this.renderSettings(); break;
                case "hMode": this.setHangarMode(t.dataset.v); break;
                case "online": this.show("onlineScr"); break;
                case "olBack": this.show("menu"); break;
                case "olConnect": this.olConnect(); break;
                case "olRefresh": g.net.send({ t: "rooms" }); break;
                case "olCreate": g.net.send({ t: "create", name: $("olRoomName").value || g.net.name, mode: $("olMode").value, map: $("olMap").value, teamSize: +$("olSize").value }); break;
                case "olJoin": g.net.send({ t: "join", id: t.dataset.v }); break;
                case "olNation": Profile.setNation(t.dataset.v); this.olPushLineups(); break;
                case "olTeam": g.net.send({ t: "team", team: +t.dataset.v }); break;
                case "olReady": { const me = this.olMe(); g.net.send({ t: "ready", v: !(me && me.ready) }); break; }
                case "olStart": g.net.send({ t: "start" }); break;
                case "olRejoin": g.net.send({ t: "rejoin" }); break;
                case "olLeaveRoom": g.net.send({ t: "leaveRoom" }); this.ol.room = null; this.ol.chat = []; this.renderOnline(); break;
                case "hReset": g.hangar.resetView(); break;
            }
        });
        document.addEventListener("mouseover", (e) => {
            if (e.target.closest && e.target.closest("button, .card, .tcard") && this.game.audio.ready) this.game.audio.ui("hover");
        });
        $("mapSel").addEventListener("change", (e) => { this.sel.map = e.target.value; this.renderMenu(); });
        $("wxSel").addEventListener("change", (e) => { this.sel.weather = e.target.value; });
    }

    /* ─────────── Главное меню ─────────── */
    renderMenu() {
        const d = Profile.data;
        const nation = d.nation;
        $("profChips").innerHTML = Object.values(NATIONS).map((n) =>
            `<button class="chipx ${n.id === nation ? "on" : ""}" aria-pressed="${n.id === nation}" data-act="nation" data-v="${n.id}">${n.name} · <b>${d.rp[n.id]}</b> ОИ</button>`).join("") +
            `<span class="chipx stat">боёв <b>${d.stats.battles}</b> · побед <b>${d.stats.wins}</b> · уничтожено <b>${d.stats.kills}</b> · рекорд волн <b>${d.bestWave}</b></span>`;
        $("modeCards").innerHTML = Object.entries(MODES).map(([id, m]) =>
            `<button class="modePick" aria-pressed="${this.sel.mode === id}" data-act="mode" data-v="${id}"><i aria-hidden="true"></i>${m.name}</button>`).join("");
        const mode = MODES[this.sel.mode];
        $("modeBrief").innerHTML = `<b>${mode.short}</b><p>${mode.desc}</p>`;
        $("modeBrief").scrollTop = 0;
        drawMissionMap($("missionMap"), this.sel.mode);
        const ms = $("mapSel");
        ms.innerHTML = `<option value="random">Случайная карта</option>` + MAP_ORDER.map((id) => `<option value="${id}">${MAPS[id].name} · ${MAPS[id].biome === "summer" ? "лето" : MAPS[id].biome === "winter" ? "зима" : "пустыня"}</option>`).join("");
        ms.value = this.sel.map;
        const wx = $("wxSel");
        const pool = this.sel.map === "random" ? Object.keys(WEATHER) : [...new Set(BIOME_WEATHER[MAPS[this.sel.map].biome])];
        if (this.sel.weather !== "random" && !pool.includes(this.sel.weather)) this.sel.weather = "random";
        wx.innerHTML = `<option value="random">Случайная</option>` + pool.map((id) => `<option value="${id}">${WEATHER[id].name}</option>`).join("");
        wx.value = this.sel.weather;
        enhanceSelect(ms);
        enhanceSelect(wx);
        const lu = Profile.lineup(nation);
        $("pChange").classList.add("hidden");
        $("lineupPrev").innerHTML = lu.map((id) => {
            const v = getVehicle(id);
            return `<div class="lslot"><img src="${this.game.hangar.thumbnail(id)}" alt=""><b>${v.name}</b><span>${ROLES[v.role].short} · БР ${v.br.toFixed(1)}</span></div>`;
        }).join("") + Array(Math.max(0, LINEUP_MAX - lu.length)).fill(`<div class="lslot empty" data-act="hangar">+</div>`).join("");
        const br = lu.length ? Math.max(...lu.map((id) => getVehicle(id).br)) : 0;
        $("lineupBR").textContent = "Боевой рейтинг сетапа: " + br.toFixed(1) + (["domination", "duel"].includes(this.sel.mode) ? " · смешанные команды" : "");
        $("mapNote").textContent = this.sel.map === "random" ? "" : MAPS[this.sel.map].desc;
        const vehicleId = Profile.data.lastVehicle[nation] && Profile.isResearched(Profile.data.lastVehicle[nation]) ? Profile.data.lastVehicle[nation] : lu[0];
        this.game.hangar.show(vehicleId);
        const vehicle = getVehicle(vehicleId);
        $("menuVehicle").innerHTML = vehicle ? `<b>${vehicle.name}</b><span>${NATIONS[nation].name} · ${ROLES[vehicle.role].short} · БР ${vehicle.br.toFixed(1)}</span>` : "";
    }

    startBattle() {
        // одиночный бой — выходим из онлайн-комнаты, чтобы её бой не перехватил игру
        if (this.ol.room) { this.game.net.send({ t: "leaveRoom" }); this.ol.room = null; }
        const nation = Profile.data.nation;
        const lineup = Profile.lineup(nation);
        if (!lineup.length) { this.show("hangarScr"); return; }
        let map = this.sel.map;
        if (map === "random") map = MAP_ORDER[Math.floor(Math.random() * MAP_ORDER.length)];
        Profile.data.lastMode = this.sel.mode;
        Profile.data.lastMap = this.sel.map;
        Profile.save();
        this.game.startBattle({ mode: this.sel.mode, mapId: map, nation, lineup, weather: this.sel.weather, difficulty: Settings.get("difficulty") });
    }

    testDrive(id) {
        if (this.ol.room) { this.game.net.send({ t: "leaveRoom" }); this.ol.room = null; }
        const v = getVehicle(id);
        let map = this.sel.map === "random" ? MAP_ORDER[Math.floor(Math.random() * MAP_ORDER.length)] : this.sel.map;
        const all = vehiclesOf(v.nation).sort((a, b) => a.br - b.br).map((q) => q.id);
        this.game.startBattle({ mode: "range", mapId: map, nation: v.nation, lineup: all, firstVehicle: id, difficulty: Settings.get("difficulty") });
    }

    /* ─────────── Ангар ─────────── */
    renderHangar() {
        $("archiveButtons").innerHTML = archiveButtons();
        const nation = this.hangarNation;
        const d = Profile.data;
        $("hNations").innerHTML = Object.values(NATIONS).map((n) =>
            `<button class="tab ${n.id === nation ? "on" : ""}" data-act="hNation" data-v="${n.id}">${n.name}</button>`).join("") +
            `<span class="rp">Очки исследований: <b>${d.rp[nation]}</b></span>`;
        const list = vehiclesOf(nation);
        const equipped = Profile.equipment();
        const lineup = Profile.lineup(nation);
        let html = `<div class="trow head"><div class="rk"></div>${ROLE_ORDER.map((r) => `<div class="rh">${ROLES[r].icon} ${ROLES[r].name}</div>`).join("")}</div>`;
        for (const rank of [1, 2, 3]) {
            const open = Profile.rankOpen(nation, rank);
            html += `<div class="trow"><div class="rk ${open ? "" : "locked"}">${["", "I", "II", "III"][rank]}<small>ранг</small></div>`;
            for (const role of ROLE_ORDER) {
                const vs = list.filter((v) => v.rank === rank && v.role === role);
                html += `<div class="tcell">` + vs.map((v) => {
                    const res = Profile.isResearched(v.id);
                    const inL = lineup.includes(v.id);
                    const st = res ? (inL ? "в сетапе" : "исследована") : open ? Profile.cost(v.id) + " ОИ" : "закрыто";
                    return `<div class="tcard ${res ? "res" : open ? "can" : "lock"} ${inL ? "inl" : ""} ${this.hangarSel === v.id ? "on" : ""}" data-act="hSel" data-v="${v.id}">
                        <img src="${this.game.hangar.thumbnail(v.id)}" alt=""><b>${v.name}</b><span>БР ${v.br.toFixed(1)} · ${st}</span>${treeEquipment(v,equipped[v.id])}</div>`;
                }).join("") + `</div>`;
            }
            html += `</div>`;
        }
        // боссы нации: только осмотр (модель, броня, модули) — в бою встречаются в «Битве с боссом»
        const bosses = Object.values(BOSSES).filter((v) => v.nation === nation);
        if (bosses.length) {
            html += `<div class="trow bossrow"><div class="rk boss">☠<small>босс</small></div><div class="tcell wide">` + bosses.map((v) =>
                `<div class="tcard boss ${this.hangarSel === v.id ? "on" : ""}" data-act="hSel" data-v="${v.id}">
                    <img src="${this.game.hangar.thumbnail(v.id)}" alt=""><b>${v.name}</b><span>осмотр · «Битва с боссом»</span></div>`).join("") + `</div></div>`;
        }
        $("tree").innerHTML = html;
        if (!this.hangarSel || getVehicle(this.hangarSel).nation !== nation) this.hangarSel = lineup[0] || list[0].id;
        this.renderDetail(this.hangarSel);
        $("hLineup").innerHTML = `<span class="lbl">СЕТАП (${lineup.length}/${LINEUP_MAX})</span>` + lineup.map((id) => {
            const v = getVehicle(id);
            return `<div class="lslot sm" data-act="hSel" data-v="${id}"><img src="${this.game.hangar.thumbnail(id)}" alt=""><b>${v.name}</b></div>`;
        }).join("");
        this.game.hangar.show(this.hangarSel);
        if (this.hMode !== "model") this.setHangarMode(this.hMode);
        if (!getVehicle(this.hangarSel).boss) d.lastVehicle[nation] = this.hangarSel;
    }

    renderDetail(id) {
        const v = getVehicle(id);
        this.equipment.show(v);
        if (v.boss) { this.renderBossDetail(v); return; }
        const res = Profile.isResearched(id);
        const inL = Profile.lineup(v.nation).includes(id);
        const A = v.armor;
        const arm = (a) => `${a[0]}${a[1] ? "<small>/" + a[1] + "°</small>" : ""}`;
        const crew = v.crew.map((s) => v.crewTitles[s]).join(", ");
        const shells = v.shells.map(([sid, n]) => {
            const s = SHELLS[sid], T = SHELL_TYPES[s.type];
            return `<tr><td><b>${s.name}</b></td><td style="color:${T.color}">${T.short}</td><td>${s.type === "HE" ? "ОФ " + s.pen[0] : s.pen[0] + " / " + s.pen[1]} мм</td><td>${Math.round(s.vel)} м/с</td><td>×${n}</td></tr>`;
        }).join("");
        const can = Profile.canResearch(id);
        $("hDetail").innerHTML = `
            <div class="dh"><div><h2>${v.name}</h2><div class="sub">${NATIONS[v.nation].name} · ${ROLES[v.role].name} · ранг ${["", "I", "II", "III"][v.rank]} · <b>БР ${v.br.toFixed(1)}</b></div></div></div>
            <p class="desc">${v.desc}</p>
            ${(() => { const st = Profile.data.vstats && Profile.data.vstats[id]; return st ? `<div class="vst">В боях: <b>${st.spawns}</b> выездов · уничтожено <b>${st.kills}</b></div>` : ""; })()}
            <canvas id="hScheme" width="680" height="260"></canvas>
            <table class="stats">
                <tr><th>Броня корпуса</th><td>лоб ${arm(A.hull.front)} · борт ${arm(A.hull.side)} · корма ${arm(A.hull.rear)} мм</td></tr>
                <tr><th>${v.turret.casemate ? "Броня рубки" : "Броня башни"}</th><td>лоб ${arm(A.turret.front)} · борт ${arm(A.turret.side)} · корма ${arm(A.turret.rear)} мм${v.turret.open ? " · <span class='warn'>открыта сверху</span>" : ""}</td></tr>
                <tr><th>Подвижность</th><td>${v.mob.speed} км/ч вперёд · ${v.mob.reverse} назад · ${v.mob.pw} л.с./т · ${v.engine.type === "diesel" ? "дизель" : "бензин"}</td></tr>
                <tr><th>Наводка</th><td>корпус ${v.mob.hull}°/с · ${v.turret.casemate ? "рубка ±" + v.turret.arc + "°, " : "башня "}${(v.mob.turret * 1.5).toFixed(0)}°/с</td></tr>
                <tr><th>Орудие</th><td>${v.gun.name} ${v.gun.cal} мм · ${v.gun.mag > 1 ? "магазин " + v.gun.mag + ", " : ""}перезарядка ${v.gun.reload} с · сведение ${v.gun.aim} с</td></tr>
                <tr><th>Экипаж (${v.crew.length})</th><td>${crew}</td></tr>
            </table>
            <table class="shells"><tr><th>Снаряд</th><th>Тип</th><th>Пробитие 10/1000 м</th><th>Скорость</th><th>БК</th></tr>${shells}</table>
            <div class="btnrow">
                ${res ? `<button class="big" data-act="lineup" data-v="${id}">${inL ? "УБРАТЬ ИЗ СЕТАПА" : "В СЕТАП"}</button>` :
                    `<button class="big" data-act="research" data-v="${id}" ${can ? "" : "disabled"}>ИССЛЕДОВАТЬ · ${Profile.cost(id)} ОИ</button>`}
                <button class="ghost" data-act="testdrive" data-v="${id}">ТЕСТ-ДРАЙВ</button>
            </div>
            ${!res && !Profile.rankOpen(v.nation, v.rank) ? `<div class="note">Откройте любую машину ранга ${["", "I", "II", "III"][v.rank - 1]}, чтобы исследовать этот ранг.</div>` : ""}`;
        const cv = $("hScheme");
        const g = cv.getContext("2d");
        g.setTransform(2, 0, 0, 2, 0, 0);
        drawScheme(g, { def: v, snap: freshSnap(v), x: 0, y: 0, w: 340, h: 130, labels: true });
    }

    /** Карточка босса: описание, ТТХ, слабые места — без исследования и сетапа */
    renderBossDetail(v) {
        const weak = [...new Set(v.parts.filter((p) => p.weak).map((p) => (p.plate ? p.plate.name : p.weakName) + " — " + (p.plate ? p.plate.mm : p.plates.front.mm) + " мм"))];
        $("hDetail").innerHTML = `
            <div class="dh"><div><h2>${v.name}</h2><div class="sub">${NATIONS[v.nation].name} · босс · проект Krupp 1942 г.</div></div></div>
            <p class="desc">${v.desc}</p>
            <canvas id="hScheme" width="680" height="260"></canvas>
            <table class="stats">${RATTE_ROWS.map(([k, t]) => `<tr><th>${k}</th><td>${t}</td></tr>`).join("")}
                <tr><th>В игре</th><td>${v.mob.speed} км/ч · главный калибр — залп раз в ${v.gun.reload} с · экипаж ${v.crew.length}, без ${v.minCrew - 1} последних машина потеряна</td></tr>
            </table>
            <div class="note"><b>Слабые места:</b> ${weak.join(" · ")}. Корма и скосы — 150 мм, борт над гусеницами — 200 мм, лоб — 300–360 мм. Гусеницы прикрыты 100-мм экранами.</div>
            <div class="note">Встречается в режиме «Битва с боссом» (одиночный бой и онлайн). Включите «Броня» и «Модули» над моделью — там видны листы, погреба, двигатели и все 20 мест экипажа.</div>`;
        const cv = $("hScheme");
        const g = cv.getContext("2d");
        g.setTransform(2, 0, 0, 2, 0, 0);
        drawScheme(g, { def: v, snap: freshSnap(v), x: 0, y: 0, w: 340, h: 130, labels: false });
    }

    /* ─────────── Осмотр машины: режимы и подсказка по броне ─────────── */
    setHangarMode(mode) {
        this.hMode = mode;
        this.game.hangar.setMode(mode);
        document.querySelectorAll("#hViewBar [data-act=hMode]").forEach((b) => b.classList.toggle("on", b.dataset.v === mode));
        const lg = $("hLegend");
        lg.classList.toggle("hidden", mode === "model");
        $("hViewHint").textContent = mode === "model" ? "ЛКМ + движение — вращать · колесо — масштаб · двойной клик — сброс"
            : "Наведите на броню, чтобы увидеть толщину и угол попадания";
        if (mode === "armor") {
            const max = ARMOR_SCALE[ARMOR_SCALE.length - 1][0];
            const grad = ARMOR_SCALE.map(([t, c]) => `${c} ${(t / max) * 100}%`).join(", ");
            const weak = this.game.hangar.def?.parts.some((p) => p.weak || p.plate?.weak);
            lg.innerHTML = `<div class="lt">Толщина брони, мм</div><div class="lb" style="background:linear-gradient(90deg, ${grad})"></div>
                <div class="ln">${[0, 30, 80, 150, max].map((t) => `<span>${t}${t === max ? "+" : ""}</span>`).join("")}</div>
                <div class="lk" style="margin-top:6px"><span><i style="background:#5a6068"></i>гусеницы и экраны</span>
                    ${weak ? `<span><i style="border:1px solid ${WEAK_ZONE_COLOR}"></i>ослабленная зона</span>` : ""}</div>`;
        } else if (mode === "modules") {
            const def = this.game.hangar.def;
            const D = def && DETAILED_LEGEND[def.model];
            const categories = new Set(this.game.hangar.vm?.model?.modules.map(m => m.userData.cat));
            const keys = D
                ? [...Object.entries(D.cats).filter(([id]) => categories.has(id)).map(([, c]) => [c.color, c.name.toLowerCase()]), ["#d8413a", "экипаж — по должностям"]]
                : [["#ff4d3d", "боеукладка"], ["#ff9a2e", "топливо"], ["#9aa7b4", "двигатель и трансмиссия"], ["#c9b07a", "орудие"], ["#59b4ff", "экипаж"]];
            lg.innerHTML = `<div class="lt">Модули и экипаж</div><div class="lk">${keys.map(([c, n]) => `<span><i style="background:${c}"></i>${n}</span>`).join("")}</div>`;
        }
        if (mode === "model") this.armorTip(null);
    }

    armorTip(pk, ptr) {
        const el = $("armorTip");
        if (!pk || !ptr) { if (this.tipKey) { el.classList.add("hidden"); this.tipKey = ""; } return; }
        const { info, theta, eff, hit } = pk;
        const def = this.game.hangar.def;
        const key = [def.id, hit.id, info.name, info.thick, info.vslope, Math.round(theta), Math.round(eff)].join("|");
        if (key !== this.tipKey) {
            this.tipKey = key;
            const where = info.barrel ? "орудие" : hit.id === "hull" ? "корпус"
                : hit.id === "turret2" ? "кормовая башня"
                : hit.id === "turret" ? (def.turret.casemate ? "рубка" : "башня") : "ходовая часть";
            el.innerHTML = info.spaced
                ? `<b>${info.name[0].toUpperCase() + info.name.slice(1)}</b><span class="num">${info.thick}</span>мм · разнесённая броня<br>снижает пробитие, подрывает фугасы`
                : `<b>${info.name[0].toUpperCase() + info.name.slice(1)}</b><span class="num">${Math.round(info.thick)}</span>мм · ${info.weak ? "ослабленная зона" : where}<br>`
                  + `угол попадания <em>${Math.round(theta)}°</em> · по линии взгляда <em>${Math.round(eff)} мм</em>`
                  + (info.vslope ? `<br>наклон листа ${info.vslope}°` : "");
            el.classList.remove("hidden");
        }
        const w = el.offsetWidth, h = el.offsetHeight;
        const x = Math.min(ptr.x + 18, innerWidth - w - 8), y = Math.min(ptr.y + 18, innerHeight - h - 8);
        el.style.left = x + "px";
        el.style.top = y + "px";
    }

    /* ─────────── Онлайн: подключение, комнаты, лобби комнаты ─────────── */
    bindOnline() {
        const net = this.game.net;
        const refresh = () => { if (this.current === "onlineScr") this.renderOnline(); };
        net.on("welcome", (m) => { this.ol.rooms = m.rooms; refresh(); });
        net.on("rooms", (m) => { this.ol.rooms = m.rooms; refresh(); });
        net.on("room", (m) => {
            const first = !this.ol.room || this.ol.room.id !== m.room.id;
            this.ol.room = m.room;
            if (first) this.ol.chat = m.room.chat.slice();
            refresh();
        });
        net.on("chat", (m) => {
            this.ol.chat.push(m);
            if (this.ol.chat.length > 80) this.ol.chat.shift();
            if (this.current === "onlineScr") this.renderOnlineChat();
        });
        net.on("error", (m) => {
            if (this.current === "onlineScr") { $("olErr").textContent = m.text; this.toast(m.text); }
        });
        net.on("close", () => { this.ol.room = null; refresh(); });
        $("olMode").addEventListener("change", () => {
            const md = $("olMode").value;
            $("olSize").closest(".olField").classList.toggle("hidden", md === "duel");
            $("olSizeL").textContent = md === "boss" ? "Игроков (все против «Ратте»)" : "Машин в команде";
            if (md === "boss" && +$("olSize").value > 4) { $("olSize").value = "4"; enhanceSelect($("olSize")); }
        });
        $("olChatIn").addEventListener("keydown", (e) => {
            if (e.key !== "Enter") return;
            const text = e.target.value.trim();
            if (text) net.send({ t: "chat", text });
            e.target.value = "";
        });
    }

    toast(text) {
        const d = document.createElement("div");
        d.className = "errbox";
        d.textContent = text;
        document.body.appendChild(d);
        setTimeout(() => d.remove(), 4000);
    }

    olLineups() { return Object.fromEntries(Object.keys(NATIONS).map(id => [id, Profile.lineup(id)])); }
    onlineEquipment() {
        const gear = Profile.equipment();
        const lineup = Object.values(this.olLineups()).flat();
        return Object.fromEntries(lineup.filter(id => gear[id]).map(id => [id, gear[id]]));
    }

    /** Сообщить серверу актуальные сетапы всех наций (для входа в идущий бой) и сетап в комнате */
    olPushLineups() {
        if (!this.game.net.connected) return;
        this.game.net.send({ t: "lineups", nation: Profile.data.nation, lineups: this.olLineups(), equipment: this.onlineEquipment() });
    }

    olMe() {
        const r = this.ol.room;
        return r ? r.members.find((m) => m.id === this.game.net.id) : null;
    }

    olConnect() {
        const name = $("olName").value.trim() || "Танкист";
        const raw = $("olServer").value.trim();
        Profile.data.netName = name;
        Profile.data.netServer = raw;
        Profile.save();
        $("olErr").textContent = "";
        $("olConnectBtn").disabled = true;
        $("olStatus").textContent = "подключение…";
        // ключ игрока хранится в браузере: по нему сервер возвращает в бой с прежним сетапом и очками
        if (!Profile.data.netToken) {
            Profile.data.netToken = Array.from(crypto.getRandomValues(new Uint8Array(12)), (x) => x.toString(16).padStart(2, "0")).join("");
            Profile.save();
        }
        this.game.net.connect(normalizeServerUrl(raw), name, { token: Profile.data.netToken, nation: Profile.data.nation, lineups: this.olLineups(), equipment: this.onlineEquipment() })
            .then(() => { this.renderOnline(); })
            .catch((e) => { $("olErr").textContent = "Не удалось подключиться: " + e.message; this.renderOnline(); })
            .finally(() => { $("olConnectBtn").disabled = false; });
    }

    renderOnline() {
        const net = this.game.net;
        const on = net.connected;
        const room = on ? this.ol.room : null;
        const st = $("olStatus");
        st.textContent = on ? `в сети · ${net.name}` + (net.rtt ? ` · пинг ${Math.round(net.rtt)} мс` : "") : "не подключено";
        st.classList.toggle("on", on);
        $("olConnect").classList.toggle("hidden", on);
        $("olLobby").classList.toggle("hidden", !on || !!room);
        $("olRoom").classList.toggle("hidden", !room);
        if (!this.ol.filled) {
            this.ol.filled = true;
            $("olName").value = Profile.data.netName || "";
            $("olServer").value = Profile.data.netServer || defaultServerUrl();
        }
        if (!on) return;
        if (!room) this.renderRooms();
        else this.renderRoom(room);
    }

    renderRooms() {
        const list = this.ol.rooms;
        const mapName = (id) => (id === "random" ? "случайная карта" : MAPS[id] ? MAPS[id].name : id);
        $("olRooms").innerHTML = list.length ? list.map((r) => `
            <div class="olRoomRow">
                <div><b>${esc(r.name)}</b><span>${r.mode === "duel" ? "дуэль 1 на 1" : r.mode === "boss" ? "битва с «Ратте»" : "превосходство"} · ${esc(mapName(r.map))} · создатель ${esc(r.host)}</span></div>
                <em class="${r.state === "battle" ? "live" : ""}">${r.state === "battle" ? "идёт бой" : "набор"} · ${r.players}/${r.max}</em>
                <button class="ghost sm" data-act="olJoin" data-v="${esc(r.id)}">ВОЙТИ</button>
            </div>`).join("") : `<div class="olEmpty">Комнат пока нет — создайте свою</div>`;
        const ms = $("olMap");
        if (!ms.options.length) {
            ms.innerHTML = `<option value="random">Случайная карта</option>` + MAP_ORDER.map((id) => `<option value="${id}">${MAPS[id].name}</option>`).join("");
            $("olSize").innerHTML = [2, 3, 4, 5, 6, 8].map((n) => `<option value="${n}" ${n === 6 ? "selected" : ""}>${n}</option>`).join("");
            if (!$("olRoomName").value) $("olRoomName").value = "Бой " + (this.game.net.name || "");
        }
        enhanceSelect(ms);
        enhanceSelect($("olSize"));
        enhanceSelect($("olMode"));
        $("olSize").closest(".olField").classList.toggle("hidden", $("olMode").value === "duel");
    }

    renderRoom(r) {
        const net = this.game.net;
        const me = this.olMe();
        const host = r.host === net.id;
        const S = r.settings;
        const mapName = S.map === "random" ? "случайная" : MAPS[S.map].name;
        $("olRoomTitle").textContent = r.name;
        const boss = S.mode === "boss";
        $("olRoomInfo").textContent = (r.state === "battle" ? "идёт бой · " : "") + (S.mode === "duel" ? "дуэль 1 на 1" : boss ? `битва с «Ратте» · до ${S.teamSize} игроков` : `превосходство ${S.teamSize} × ${S.teamSize}`) + ` · карта: ${mapName}`;
        const picker = $("olNationPicker");
        picker.hidden = r.state !== "lobby";
        picker.innerHTML = '<span class="lbl">МОЙ СЕТАП</span>' + Object.values(NATIONS).map(n =>
            `<button class="tab ${me?.nation === n.id ? "on" : ""}" aria-pressed="${me?.nation === n.id}" data-act="olNation" data-v="${n.id}">${n.name}</button>`).join("");
        for (const team of [0, 1]) {
            const mem = r.members.filter((m) => m.team === team);
            const bots = boss ? 0 : Math.max(0, S.teamSize - mem.length);
            const rows = mem.map((m) => {
                const veh = m.lineup.map((id) => getVehicle(id)).filter(Boolean);
                return `<div class="olMem ${m.id === net.id ? "me" : ""}">
                    <div class="olMemTop"><b>${m.id === r.host ? "★ " : ""}${esc(m.name)}</b> <small>${NATIONS[m.nation].name}</small>
                    <span class="${m.ready ? "ok" : ""}">${r.state === "battle" ? (m.inBattle ? "в бою" : "в лобби") : m.ready ? "готов" : "не готов"}</span></div>
                    <div class="olLu">${veh.map((v) => `<img src="${this.game.hangar.thumbnail(v.id)}" alt="" title="${v.name}">`).join("") || "<i>нет сетапа</i>"}
                    ${m.id === net.id && r.state === "lobby" ? `<button class="ghost sm" data-act="olHangar" title="Изменить сетап в ангаре">ИЗМЕНИТЬ</button>` : ""}</div>
                </div>`;
            }).join("");
            const canMove = me && me.team !== team && r.state === "lobby" && !boss && mem.length < S.teamSize;
            $("olTeam" + team).className = "olTeam " + (me && me.team === team ? "mine" : "");
            $("olTeam" + team).innerHTML = `<div class="olTeamHead"><b>${boss ? (team === 0 ? "Защитники штаба" : "Колонна «Ратте»") : `Команда ${team + 1}`}</b><span>${boss ? (team === 0 ? `${mem.length} игр.` : "ИИ") : `${mem.length} игр. · ${bots} бот.`}</span>
                ${canMove ? `<button class="ghost sm" data-act="olTeam" data-v="${team}">ПЕРЕЙТИ</button>` : ""}</div>${rows}`;
        }
        const hs = $("olHostSet");
        if (host && r.state === "lobby") {
            if (!hs.dataset.built) {
                hs.dataset.built = "1";
                hs.innerHTML = `<label class="olField"><span>Режим</span><select id="olRMode"><option value="domination">Превосходство</option><option value="duel">Дуэль 1 на 1</option><option value="boss">Битва с боссом «Ратте»</option></select></label>
                    <label class="olField"><span>Карта</span><select id="olRMap"><option value="random">Случайная карта</option>${MAP_ORDER.map((id) => `<option value="${id}">${MAPS[id].name}</option>`).join("")}</select></label>
                    <label class="olField"><span id="olRSizeL">Машин в команде</span><select id="olRSize">${[2, 3, 4, 5, 6, 8].map((n) => `<option value="${n}">${n}</option>`).join("")}</select></label>`;
                const send = () => net.send({ t: "settings", mode: $("olRMode").value, map: $("olRMap").value, teamSize: +$("olRSize").value });
                $("olRMode").addEventListener("change", send);
                $("olRMap").addEventListener("change", send);
                $("olRSize").addEventListener("change", send);
            }
            $("olRMode").value = S.mode || "domination";
            enhanceSelect($("olRMode"));
            $("olRMap").value = S.map;
            $("olRSize").value = String(S.teamSize >= 2 ? S.teamSize : 6);
            $("olRSizeL").textContent = boss ? "Игроков (все против «Ратте»)" : "Машин в команде";
            $("olRSize").closest(".olField").classList.toggle("hidden", S.mode === "duel");
            enhanceSelect($("olRMap"));
            enhanceSelect($("olRSize"));
            hs.classList.remove("hidden");
        } else {
            hs.classList.add("hidden");
            hs.innerHTML = "";
            delete hs.dataset.built;
        }
        const rb = $("olReadyBtn");
        if (r.state === "battle") {
            rb.textContent = "ВЕРНУТЬСЯ В БОЙ ▸";
            rb.dataset.act = "olRejoin";
        } else {
            rb.textContent = me && me.ready ? "НЕ ГОТОВ" : "ГОТОВ";
            rb.dataset.act = "olReady";
        }
        rb.classList.toggle("alt", !!(me && me.ready));
        $("olStartBtn").classList.toggle("hidden", !host || r.state !== "lobby");
        this.renderOnlineChat();
    }

    renderOnlineChat() {
        const log = $("olChatLog");
        if (!log) return;
        log.innerHTML = "";
        for (const m of this.ol.chat) {
            const d = document.createElement("div");
            d.className = "olMsg";
            const b = document.createElement("b");
            b.className = m.team === 0 ? "t0" : "t1";
            b.textContent = m.from + ": ";
            d.append(b, document.createTextNode(m.text));
            log.append(d);
        }
        log.scrollTop = log.scrollHeight;
    }

    /* ─────────── Выбор техники в бою ─────────── */
    openSpawn(opts = {}) {
        this.spawnOpts = opts;
        const b = this.game.battle;
        if (!this.spawnSel || !b.canSpawn(this.spawnSel).ok) {
            const ok = b.lineup.find((l) => b.canSpawn(l.id).ok);
            this.spawnSel = ok ? ok.id : null;
        }
        this.renderSpawn();
        $("spawnScr").classList.remove("hidden");
        this.current = "spawnScr";
    }
    closeSpawn() { $("spawnScr").classList.add("hidden"); if (this.current === "spawnScr") this.current = null; }

    renderSpawn() {
        const b = this.game.battle;
        if (!b) return;
        const o = this.spawnOpts || {};
        $("spTitle").textContent = o.title || "ВЫБОР ТЕХНИКИ";
        $("spTitle").className = o.dead ? "bad" : "";
        const free = !!(b.modeCtl && b.modeCtl.freeSpawns);
        $("spCause").innerHTML = (o.cause ? o.cause + "<br>" : "") + (b.mode === "range" ? "Полигон: любая машина бесплатно" : b.mode === "boss" ? "Битва с боссом: каждая машина сетапа выезжает один раз и бесплатно. Остановите «Ратте», пока он не дошёл до штаба." : free ? "Дуэль: каждая машина сетапа выезжает один раз и бесплатно. Кончится техника — бой проигран." : b.spawns === 0 ? "Первый выезд бесплатный. Следующие — за очки возрождения (ОВ): попадания, крит. повреждения, уничтожения, захват точек." : "Не хватает ОВ? Через " + 25 + " с после гибели неиспользованная машина выедет из резерва бесплатно.");
        $("spSP").textContent = b.mode === "range" ? "∞" : free ? "не нужны" : b.sp;
        $("spCards").innerHTML = b.lineup.map((l) => {
            const v = getVehicle(l.id);
            const c = b.canSpawn(l.id);
            const cost = b.spawnCost(l.id);
            const st = c.ok ? (c.reserve ? "резервный выезд" : cost ? cost + " ОВ" : "бесплатно") : c.reason;
            return `<div class="card sp ${c.ok ? "" : "dis"} ${this.spawnSel === l.id ? "on" : ""}" ${c.ok ? `data-act="spSel" data-v="${l.id}"` : ""}>
                <img src="${this.game.hangar.thumbnail(l.id)}" alt=""><b>${v.name}</b><span>${ROLES[v.role].short} · БР ${v.br.toFixed(1)}</span><em>${st}</em></div>`;
        }).join("");
        $("spGo").disabled = !this.spawnSel || !b.canSpawn(this.spawnSel).ok;
        $("spNone").classList.toggle("hidden", b.hasSpawnsLeft());
        $("spWatch").classList.toggle("hidden", b.mode === "range" || !this.game.specList().length);
    }

    /* ─────────── Итоги ─────────── */
    showResults(r, extra) {
        const s = r.stats;
        const drop = $("resArchive");
        drop.classList.toggle("hidden", !r.drop);
        drop.innerHTML = r.drop && Object.hasOwn(CASES,r.drop) ? `<img alt="" src="${archiveArt(r.drop,true)}"><span>Получено в ангар<b>${CASES[r.drop]}</b></span>` : "";
        $("resTitle").textContent = r.draw ? "НИЧЬЯ" : r.win ? "ПОБЕДА" : "ПОРАЖЕНИЕ";
        $("resTitle").className = r.draw ? "" : r.win ? "win" : "lose";
        $("resReason").textContent = r.reason || "";
        const rows = [
            ["Уничтожено", s.kills], ["Помощь", s.assists], ["Попаданий", s.hits + " / " + s.shots],
            ["Пробитий", s.pens], ["Критических", s.crits], ["Захватов", s.caps],
        ];
        if (r.mode === "waves") rows.unshift(["Отбито волн", s.wave]);
        rows.push(["Потеряно машин", s.deaths]);
        $("resStats").innerHTML = rows.map(([k, v]) => `<div class="orow"><span>${k}</span><b>${v}</b></div>`).join("");
        this.lastOnline = !!extra.online;
        if (extra.online && r.pilots) {
            rows.push(["Игроки", r.pilots.map((p) => `${esc(p.name)} (${p.kills})`).join(", ") || "—"]);
            $("resStats").innerHTML = rows.map(([k, v]) => `<div class="orow"><span>${k}</span><b>${v}</b></div>`).join("");
        }
        $("resAgain").textContent = extra.online ? "В КОМНАТУ ▸" : "ЕЩЁ БОЙ ▸";
        $("resRP").innerHTML = r.mode === "range" ? "Полигон не приносит очков исследования" :
            `Очки исследований: <b>+${s.rp}</b> (${NATIONS[extra.nation].name}) · всего <b>${Profile.data.rp[extra.nation]}</b>` + (extra.next ? `<br><span class="hint">Следующая цель: ${extra.next}</span>` : "");
        $("resultScr").classList.remove("hidden");
        this.current = "resultScr";
    }

    /* ─────────── Настройки ─────────── */
    renderSettings() {
        const S = Settings.all();
        const slider = (k, label, min, max, step, fmt) =>
            `<label class="set"><span>${label}</span><input type="range" min="${min}" max="${max}" step="${step}" value="${S[k]}" data-k="${k}" style="--p:${((S[k] - min) / (max - min)) * 100}%"><em>${fmt(S[k])}</em></label>`;
        const toggle = (k, label) => `<label class="set tg"><span>${label}</span><input type="checkbox" ${S[k] ? "checked" : ""} data-k="${k}"><i></i></label>`;
        const select = (k, label, opts) => `<label class="set"><span>${label}</span><select data-k="${k}">${opts.map(([v, t]) => `<option value="${v}" ${S[k] === v ? "selected" : ""}>${t}</option>`).join("")}</select></label>`;
        const pct = (v) => Math.round(v * 100) + "%";
        $("setBody").innerHTML = `
            <div class="sgrp"><h4>ЗВУК</h4>
                ${slider("master", "Общая громкость", 0, 1, 0.05, pct)}
                ${slider("sfx", "Эффекты", 0, 1, 0.05, pct)}
                ${slider("engine", "Двигатели и гусеницы", 0, 1, 0.05, pct)}
            </div>
            <div class="sgrp"><h4>ГРАФИКА И КАМЕРА</h4>
                ${select("quality", "Качество", [["high", "Высокое"], ["medium", "Среднее"], ["low", "Низкое"]])}
                ${slider("tilt", "Наклон камеры", 0, 35, 1, (v) => v + "°")}
                ${slider("lookSens", "Мышь в виде сзади", 0.3, 2.5, 0.05, (v) => Math.round(v * 100) + "%")}
                ${toggle("showFps", "Показывать FPS")}
            </div>
            <div class="sgrp"><h4>ИГРА</h4>
                ${select("difficulty", "Противник", [["easy", "Новобранцы"], ["normal", "Ветераны"], ["hard", "Асы"]])}
                ${toggle("xray", "Рентген своих попаданий")}
                ${toggle("xrayIncoming", "Рентген попаданий по вам")}
                ${toggle("hullAssist", "Доворот корпуса ПТ-САУ за прицелом")}
                ${select("wheel", "Колесо мыши", [["zoom", "Масштаб камеры"], ["shell", "Смена снаряда"]])}
                ${toggle("hints", "Подсказки управления")}
                ${toggle("unlockAll", "Открыть всю технику (режим теста)")}
            </div>
            <div class="btnrow"><button class="ghost" data-act="resetSettings">СБРОСИТЬ НАСТРОЙКИ</button><button class="ghost danger" data-act="resetProgress">СБРОСИТЬ ПРОГРЕСС</button></div>`;
        $("setBody").querySelectorAll("select").forEach(enhanceSelect);
        $("setBody").querySelectorAll("[data-k]").forEach((el) => {
            const k = el.dataset.k;
            el.addEventListener("input", () => {
                let v = el.type === "checkbox" ? el.checked : el.type === "range" ? +el.value : el.value;
                if (el.type === "range") el.style.setProperty("--p", ((v - +el.min) / (+el.max - +el.min)) * 100 + "%");
                Settings.set(k, v);
                const em = el.parentElement.querySelector("em");
                if (em) em.textContent = k === "tilt" ? v + "°" : Math.round(v * 100) + "%";
                if (k === "unlockAll" && this.current === "hangarScr") this.renderHangar();
            });
        });
    }

    /* ─────────── Справочник ─────────── */
    renderRef(tab) {
        this.refTab = tab;
        $("refTabs").innerHTML = REFERENCE.map((s) => `<button class="tab ${s.id === tab ? "on" : ""}" data-act="refTab" data-v="${s.id}">${s.title}</button>`).join("");
        const sec = REFERENCE.find((s) => s.id === tab) || REFERENCE[0];
        let html = `<h2>${sec.title}</h2>`;
        if (sec.intro) html += `<p class="intro">${sec.intro}</p>`;
        if (sec.rows) html += `<table class="reft">${sec.rows.map(([k, v]) => `<tr><th>${k}</th><td>${v}</td></tr>`).join("")}</table>`;
        if (sec.id === "shells") {
            html += `<table class="reft">${Object.values(SHELL_TYPES).map((t) => `<tr><th style="color:${t.color}">${t.short} · ${t.name}</th><td>${t.desc}</td></tr>`).join("")}</table>`;
        }
        if (sec.id === "vehicles") {
            html += `<div class="refv">${ALL_VEHICLES.map((v) => `<div class="card rv"><img src="${this.game.hangar.thumbnail(v.id)}" alt=""><b>${v.name}</b><span>${NATIONS[v.nation].name} · ${ROLES[v.role].name} · БР ${v.br.toFixed(1)}</span><p>${v.desc}</p><em>${v.gun.name} ${v.gun.cal} мм · лоб ${v.armor.hull.front[0]}/${v.armor.hull.front[1]}° · ${v.mob.speed} км/ч · экипаж ${v.crew.length}</em></div>`).join("")}</div>`;
        }
        $("refBody").innerHTML = html;
        $("refBody").scrollTop = 0;
    }
}

