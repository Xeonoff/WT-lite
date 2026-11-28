/**
 * База техники.
 *  dims: L — длина корпуса, W — полная ширина (с гусеницами), H — высота крыши корпуса,
 *        tw — ширина гусеницы, th — высота гусеницы (м)
 *  armor: [толщина мм, наклон ° от вертикали]. Наклон лба/кормы корпуса формирует геометрию;
 *         наклон бортов и стенок башни учитывается аналитически.
 *  turret: x — смещение центра башни вперёд от центра корпуса; hl/hw — полудлина/полуширина;
 *          h — высота; shape — форма в плане; casemate — неподвижная рубка (ПТ-САУ),
 *          arc — сектор горизонтальной наводки рубки, °; open — открытая рубка без крыши
 *  gun: disp — рассеивание (мрад), aim — время сведения (с), mag — снарядов в магазине,
 *       rof — интервал выстрелов внутри магазина (с)
 *  mob: speed / reverse — км/ч; pw — л.с./т; hull / turret — скорость поворота °/с
 *  engine: type diesel|petrol — влияет на звук и шанс пожара
 *  hullForm.nose: лобовые листы сверху вниз [ключ брони, доля высоты] — например «| \\ /»:
 *        лист мехвода, скос (glacis), нижний лист; наклоны берутся из armor.hull
 *  hullForm.sponson: надгусеничные ниши — "full" (на всю ширину) или доля ширины гусеницы
 *  gun.elev: углы склонения и возвышения орудия, ° (наведение по вертикали — с конечной скоростью)
 *  layout: rear — МТО в корме (советская схема); front — трансмиссия в носу (немецкая);
 *          openRear — двигатель спереди, боевое отделение в корме
 */
import { H as T34_HULL, TRACK as T34_TRACK, GUN_MOUNT as F34 } from "./models/T34Spec.js";
import { H as TIGER_HULL, TRACK as TIGER_TRACK, GUN_MOUNT as KWK36 } from "./models/TigerSpec.js";

export const NATIONS = {
    ussr: { id: "ussr", name: "СССР", adj: "советская", flag: "★", color: "#c8402f" },
    germany: { id: "germany", name: "Германия", adj: "немецкая", flag: "✠", color: "#7f8a96" },
};

export const ROLES = {
    light: { name: "Лёгкий танк", short: "ЛТ", icon: "◇" },
    medium: { name: "Средний танк", short: "СТ", icon: "◆" },
    heavy: { name: "Тяжёлый танк", short: "ТТ", icon: "■" },
    td: { name: "ПТ-САУ", short: "ПТ", icon: "▼" },
};

export const ROLE_ORDER = ["light", "medium", "heavy", "td"];

export const VEHICLES = {
    // ─────────────────────────── СССР ───────────────────────────
    bt7: {
        name: "БТ-7", nation: "ussr", rank: 1, br: 1.7, role: "light",
        desc: "Колёсно-гусеничный быстроходный танк. Броня держит только пули и осколки, зато скорость позволяет заходить в борт и корму. Лучшее оружие — внезапность.",
        dims: { L: 5.4, W: 2.3, H: 1.2, tw: 0.36, th: 0.75 },
        hullForm: { nose: [["front", 0.38], ["glacis", 0.08], ["nose", 0.27], ["lower", 0.27]] },
        armor: {
            hull: { front: [20, 30], glacis: [10, 78], nose: [20, 40], lower: [20, 55], side: [15, 0], rear: [13, 25], roof: [10] },
            turret: { front: [15, 15], side: [15, 15], rear: [15, 15], roof: [10] },
        },
        turret: { x: 0.65, hl: 0.86, hw: 0.8, h: 0.62, shape: "round" },
        gun: { name: "20-К", cal: 45, len: 2.15, reload: 3.6, disp: 2.4, aim: 1.2, elev: [-6, 25] },
        shells: [["br240", 120], ["o240", 30], ["br240p", 12]],
        mob: { speed: 62, reverse: 12, pw: 34, hull: 52, turret: 44, mass: 14 },
        engine: { type: "petrol", cyl: 12, idle: 700, max: 2200, gears: 4 },
        crew: ["driver", "gunner", "loader"],
        titles: { gunner: "Командир-наводчик" },
        layout: "rear", paint: "4bo", details: { exhaust: 2 },
    },
    t34_41: {
        model: "t34_41",
        name: "Т-34 (1941)", nation: "ussr", rank: 1, br: 3.7, role: "medium",
        desc: "Легенда войны. Наклонный лист 45 мм под 60° держит малокалиберные снаряды, дизель редко горит, а каморный БР-350А разносит экипаж после пробития. Тесная двухместная башня — командир сам наводит орудие.",
        dims: { L: 5.92, W: 3.0, H: T34_HULL.roof, tw: T34_TRACK.width, th: 0.9, cg: 1.05 },
        hullForm: { sponson: "full" },
        armor: {
            hull: { front: [45, 60], lower: [45, 53], side: [40, 40], rear: [40, 47], roof: [16] },
            turret: { front: [52, 20], side: [45, 30], rear: [40, 30], roof: [16] },
        },
        turret: { x: T34_HULL.turretZ, hl: 1, hw: 0.9, h: 0.56, shape: "hex" },
        gun: { name: "Ф-34", cal: 76, pivot: [F34.forward, F34.up, 0], len: F34.muzzle, reload: 6.4, disp: 2.2, aim: 1.6, elev: [-5, 25] },
        shells: [["br350a", 45], ["of350", 24], ["br350p", 8]],
        mob: { speed: 54, reverse: 8, pw: 17.8, hull: 40, turret: 36, mass: 28 },
        engine: { type: "diesel", cyl: 12, idle: 600, max: 2000, gears: 4 },
        crew: ["driver", "radio", "gunner", "loader"],
        titles: { gunner: "Командир-наводчик" },
        layout: "rear", paint: "4bo", details: { exhaust: 2, drums: true },
    },
    kv1: {
        name: "КВ-1 (ЗиС-5)", nation: "ussr", rank: 1, br: 4.7, role: "heavy",
        desc: "Тяжёлый прорыв 1941 года: 75 мм брони по кругу и 90-мм маска орудия неуязвимы для большинства немецких пушек ранних рангов. Слабые места — средний лобовой лист, крыша МТО и корма. Медленный — береги борта.",
        dims: { L: 6.67, W: 3.32, H: 1.62, tw: 0.7, th: 1.2 },
        hullForm: { nose: [["front", 0.27], ["glacis", 0.22], ["lower", 0.51]], sponson: 0.44 },
        armor: {
            hull: { front: [75, 30], glacis: [60, 70], lower: [75, 25], side: [75, 0], rear: [60, 50], roof: [40] },
            turret: { front: [75, 20], side: [75, 15], rear: [75, 15], roof: [40] },
        },
        turret: { x: 0.3, hl: 1.13, hw: 1, h: 0.86, shape: "box" },
        gun: { name: "ЗиС-5", cal: 76, len: 3.3, reload: 6.6, disp: 2.2, aim: 1.8, elev: [-5, 25] },
        shells: [["br350a", 70], ["of350", 30], ["br350p", 10]],
        mob: { speed: 35, reverse: 6, pw: 12, hull: 30, turret: 24, mass: 45 },
        engine: { type: "diesel", cyl: 12, idle: 550, max: 1900, gears: 5 },
        crew: ["driver", "radio", "gunner", "loader", "commander"],
        layout: "rear", paint: "4bo", details: { exhaust: 2 },
        model: "kv1",           // детальная модель: js/data/models/KV1Spec.js + js/render/models/KV1Model.js
    },
    su76m: {
        name: "СУ-76М", nation: "ussr", rank: 1, br: 3.0, role: "td",
        desc: "Лёгкая самоходка с открытой рубкой. Отличная пушка ЗиС-3 и малый силуэт, но броня символическая, а сверху экипаж не защищён — любой фугас рядом опасен.",
        dims: { L: 5.0, W: 2.72, H: 1.14, tw: 0.42, th: 0.72 },
        armor: {
            hull: { front: [25, 30], lower: [15, 45], side: [15, 0], rear: [15, 10], roof: [7] },
            turret: { front: [25, 28], side: [10, 22], rear: [10, 0], roof: [0] },
        },
        turret: { x: -0.95, hl: 1.02, hw: 0.97, h: 0.8, shape: "casemate", casemate: true, open: true, arc: 15 },
        gun: { name: "ЗиС-3", cal: 76, len: 3.25, reload: 5.4, disp: 2.0, aim: 1.4, elev: [-5, 15] },
        shells: [["br350a", 40], ["of350", 20], ["br350p", 8]],
        mob: { speed: 45, reverse: 7, pw: 16.5, hull: 42, turret: 22, mass: 10.5 },
        engine: { type: "petrol", cyl: 6, idle: 650, max: 3400, gears: 4 },
        crew: ["driver", "gunner", "loader", "commander"],
        layout: "openRear", paint: "4bo", details: { exhaust: 1 },
    },
    t34_85: {
        name: "Т-34-85", nation: "ussr", rank: 2, br: 5.7, role: "medium",
        desc: "Т-34 с просторной трёхместной башней и 85-мм пушкой. Пробивает Тигр в борт с любой дистанции, но корпус уже уязвим для длинноствольных 75 и 88 мм.",
        dims: { L: 6.1, W: 3.0, H: 1.28, tw: 0.5, th: 0.82 },
        hullForm: { sponson: "full" },
        armor: {
            hull: { front: [45, 60], lower: [45, 53], side: [45, 40], rear: [45, 47], roof: [20] },
            turret: { front: [90, 15], side: [75, 20], rear: [52, 10], roof: [20] },
        },
        turret: { x: 0.75, hl: 1.28, hw: 1.04, h: 0.8, shape: "cast" },
        gun: { name: "ЗиС-С-53", cal: 85, len: 4.1, reload: 6.8, disp: 1.9, aim: 1.7, elev: [-5, 22] },
        shells: [["br365", 40], ["o365", 20], ["br365p", 8]],
        mob: { speed: 56, reverse: 8, pw: 15.6, hull: 38, turret: 32, mass: 32 },
        engine: { type: "diesel", cyl: 12, idle: 600, max: 2000, gears: 5 },
        crew: ["driver", "radio", "gunner", "loader", "commander"],
        layout: "rear", paint: "4bo", details: { exhaust: 2, drums: true, cupola: true, bustle: true },
    },
    is1: {
        name: "ИС-1", nation: "ussr", rank: 2, br: 6.0, role: "heavy",
        desc: "Первый «Иосиф Сталин»: толстая литая броня 100–120 мм и 85-мм орудие. Не боится лобовых попаданий 75-мм пушек, но корма и борта уязвимы.",
        dims: { L: 6.77, W: 3.07, H: 1.33, tw: 0.62, th: 0.9 },
        hullForm: { nose: [["glacis", 0.18], ["front", 0.4], ["lower", 0.42]], sponson: 0.3 },
        armor: {
            hull: { front: [120, 30], glacis: [60, 72], lower: [100, 30], side: [90, 0], rear: [60, 40], roof: [30] },
            turret: { front: [100, 15], side: [100, 15], rear: [100, 15], roof: [30] },
        },
        turret: { x: 0.55, hl: 1.28, hw: 1.08, h: 0.88, shape: "cast" },
        gun: { name: "Д-5Т", cal: 85, len: 4.0, reload: 7.4, disp: 1.9, aim: 1.9, elev: [-3, 20] },
        shells: [["br365", 40], ["o365", 15], ["br365p", 8]],
        mob: { speed: 37, reverse: 7, pw: 11.4, hull: 30, turret: 26, mass: 44 },
        engine: { type: "diesel", cyl: 12, idle: 550, max: 2000, gears: 4 },
        crew: ["driver", "gunner", "loader", "commander"],
        layout: "rear", paint: "4bo", details: { exhaust: 2, cupola: true, bustle: true },
    },
    su100: {
        name: "СУ-100", nation: "ussr", rank: 2, br: 6.0, role: "td",
        desc: "Истребитель танков на базе Т-34: мощная 100-мм пушка Д-10С и наклонная рубка 75 мм. Ограниченный сектор наводки — доворачивай корпус.",
        dims: { L: 6.1, W: 3.0, H: 1.28, tw: 0.5, th: 0.82 },
        hullForm: { sponson: "full" },
        armor: {
            hull: { front: [75, 50], lower: [45, 53], side: [45, 20], rear: [45, 47], roof: [20] },
            turret: { front: [75, 50], side: [45, 20], rear: [45, 0], roof: [20] },
        },
        turret: { x: 0.95, hl: 1.5, hw: 1.3, h: 0.7, shape: "casemate", casemate: true, arc: 8 },
        gun: { name: "Д-10С", cal: 100, len: 5.0, reload: 8.6, disp: 1.7, aim: 1.9, elev: [-2, 17] },
        shells: [["br412", 22], ["of412", 10], ["br412b", 8]],
        mob: { speed: 50, reverse: 7, pw: 16.1, hull: 36, turret: 18, mass: 31.6 },
        engine: { type: "diesel", cyl: 12, idle: 600, max: 2000, gears: 5 },
        crew: ["driver", "gunner", "loader", "commander"],
        layout: "rear", paint: "4bo", details: { exhaust: 2, cupola: true },
    },
    is2: {
        name: "ИС-2 (1944)", nation: "ussr", rank: 3, br: 6.7, role: "heavy",
        desc: "122-мм Д-25Т уничтожает почти любую цель одним пробитием — ОФ-471 снимает башни даже без пробития. Долгая перезарядка и малый боекомплект требуют точности.",
        dims: { L: 6.77, W: 3.07, H: 1.33, tw: 0.62, th: 0.9 },
        hullForm: { sponson: 0.3 },
        armor: {
            hull: { front: [110, 60], lower: [100, 30], side: [90, 15], rear: [60, 45], roof: [30] },
            turret: { front: [110, 22], side: [90, 20], rear: [90, 30], roof: [30] },
        },
        turret: { x: 0.5, hl: 1.35, hw: 1.12, h: 0.9, shape: "cast" },
        gun: { name: "Д-25Т", cal: 122, len: 5.4, reload: 15.5, disp: 1.6, aim: 2.1, brake: true, elev: [-3, 20] },
        shells: [["br471", 18], ["of471", 8], ["br471b", 6]],
        mob: { speed: 37, reverse: 7, pw: 11.3, hull: 30, turret: 22, mass: 46 },
        engine: { type: "diesel", cyl: 12, idle: 550, max: 2000, gears: 4 },
        crew: ["driver", "gunner", "loader", "commander"],
        layout: "rear", paint: "4bo", details: { exhaust: 2, cupola: true, bustle: true },
    },
    t44: {
        name: "Т-44", nation: "ussr", rank: 3, br: 6.7, role: "medium",
        desc: "Наследник Т-34 с поперечным двигателем: низкий корпус, лоб 90 мм под 60° и башня 120 мм. Скорость и броня в одном танке.",
        dims: { L: 6.07, W: 3.18, H: 1.22, tw: 0.5, th: 0.8 },
        hullForm: { sponson: 0.15 },
        armor: {
            hull: { front: [90, 60], lower: [90, 45], side: [75, 0], rear: [30, 45], roof: [20] },
            turret: { front: [120, 15], side: [90, 20], rear: [75, 15], roof: [20] },
        },
        turret: { x: 0.3, hl: 1.3, hw: 1.12, h: 0.8, shape: "cast" },
        gun: { name: "ЗиС-С-53", cal: 85, len: 4.1, reload: 6.4, disp: 1.8, aim: 1.6, elev: [-5, 25] },
        shells: [["br365", 40], ["o365", 18], ["br365p", 10]],
        mob: { speed: 51, reverse: 8, pw: 16.8, hull: 40, turret: 32, mass: 31.8 },
        engine: { type: "diesel", cyl: 12, idle: 600, max: 2000, gears: 5 },
        crew: ["driver", "gunner", "loader", "commander"],
        layout: "rear", paint: "4bo", details: { exhaust: 2, cupola: true },
    },
    isu152: {
        name: "ИСУ-152", nation: "ussr", rank: 3, br: 6.3, role: "td",
        desc: "«Зверобой»: 152-мм гаубица-пушка МЛ-20С. Фугас ОФ-540 срывает гусеницы, ломает стволы и убивает экипаж через крышу. Перезарядка долгая — каждый выстрел на вес золота.",
        dims: { L: 6.8, W: 3.07, H: 1.33, tw: 0.62, th: 0.9 },
        hullForm: { sponson: 0.35 },
        armor: {
            hull: { front: [90, 30], lower: [100, 30], side: [90, 0], rear: [60, 40], roof: [20] },
            turret: { front: [90, 30], side: [75, 15], rear: [60, 0], roof: [20] },
        },
        turret: { x: 0.95, hl: 1.85, hw: 1.42, h: 0.86, shape: "casemate", casemate: true, arc: 10 },
        gun: { name: "МЛ-20С", cal: 152, len: 3.6, reload: 17, disp: 2.1, aim: 2.2, brake: true, elev: [-3, 20] },
        shells: [["of540", 12], ["br540", 10]],
        mob: { speed: 37, reverse: 7, pw: 11.3, hull: 28, turret: 16, mass: 46 },
        engine: { type: "diesel", cyl: 12, idle: 550, max: 2000, gears: 4 },
        crew: ["driver", "gunner", "loader", "loader2", "commander"],
        titles: { loader2: "Замковый" },
        layout: "rear", paint: "4bo", details: { exhaust: 2, cupola: true },
    },

    // ───────────────────────── Германия ─────────────────────────
    pz2f: {
        name: "Pz.Kpfw. II Ausf. F", nation: "germany", rank: 1, br: 1.3, role: "light",
        desc: "Лёгкий танк с 20-мм автоматической пушкой: очередь из магазина на 10 выстрелов разбирает лёгкую технику и открытые рубки. Против Т-34 в лоб бесполезен.",
        dims: { L: 4.8, W: 2.28, H: 1.14, tw: 0.3, th: 0.7 },
        hullForm: { nose: [["front", 0.36], ["glacis", 0.1], ["nose", 0.3], ["lower", 0.24]], sponson: 0.4 },
        armor: {
            hull: { front: [30, 9], glacis: [15, 73], nose: [35, 11], lower: [35, 36], side: [20, 0], rear: [15, 10], roof: [10] },
            turret: { front: [30, 10], side: [15, 22], rear: [15, 15], roof: [10] },
        },
        turret: { x: 0.25, hl: 0.8, hw: 0.72, h: 0.62, shape: "box" },
        gun: { name: "KwK 30", cal: 20, len: 1.35, reload: 4.6, disp: 3.4, aim: 1.0, mag: 10, rof: 0.22, elev: [-10, 20] },
        shells: [["pzgr20", 120], ["sprgr20", 60], ["pzgr40_20", 30]],
        mob: { speed: 40, reverse: 10, pw: 14.7, hull: 46, turret: 40, mass: 9.5 },
        engine: { type: "petrol", cyl: 6, idle: 800, max: 2600, gears: 6 },
        crew: ["driver", "gunner", "commander"],
        titles: { gunner: "Наводчик-заряжающий" },
        layout: "front", paint: "grey", details: { exhaust: 1 },
    },
    pz3j: {
        name: "Pz.Kpfw. III Ausf. J", nation: "germany", rank: 1, br: 3.0, role: "medium",
        desc: "Рабочая лошадка вермахта: лоб 50 мм, удобная трёхместная башня и быстрая перезарядка 50-мм пушки. Подкалиберный PzGr 40 пробивает Т-34 вблизи.",
        dims: { L: 5.52, W: 2.95, H: 1.33, tw: 0.4, th: 0.78 },
        hullForm: { nose: [["front", 0.36], ["glacis", 0.08], ["nose", 0.24], ["lower", 0.32]], sponson: 0.55 },
        armor: {
            hull: { front: [50, 9], glacis: [25, 80], nose: [50, 52], lower: [50, 21], side: [30, 0], rear: [50, 10], roof: [16] },
            turret: { front: [57, 15], side: [30, 25], rear: [30, 15], roof: [10] },
        },
        turret: { x: 0.1, hl: 1.03, hw: 0.9, h: 0.76, shape: "box" },
        gun: { name: "KwK 38 L/42", cal: 50, len: 2.4, reload: 3.9, disp: 2.0, aim: 1.3, elev: [-10, 20] },
        shells: [["pzgr39_50", 50], ["sprgr38_50", 30], ["pzgr40_50", 12]],
        mob: { speed: 40, reverse: 20, pw: 13.2, hull: 38, turret: 34, mass: 21.5 },
        engine: { type: "petrol", cyl: 12, idle: 800, max: 3000, gears: 6 },
        crew: ["driver", "radio", "gunner", "loader", "commander"],
        layout: "front", paint: "grey", details: { exhaust: 2, cupola: true },
    },
    pz4f2: {
        name: "Pz.Kpfw. IV Ausf. F2", nation: "germany", rank: 1, br: 3.7, role: "medium",
        desc: "Первая «длинная» четвёрка: 75-мм KwK 40 L/43 пробивает Т-34 в лоб. Броня тонкая — играй от позиции и стреляй первым. Есть кумулятивный Hl.Gr 38B.",
        dims: { L: 5.9, W: 2.88, H: 1.35, tw: 0.4, th: 0.78 },
        hullForm: { nose: [["front", 0.36], ["glacis", 0.1], ["nose", 0.32], ["lower", 0.22]], sponson: 0.55 },
        armor: {
            hull: { front: [50, 10], glacis: [20, 73], nose: [50, 12], lower: [50, 59], side: [30, 0], rear: [20, 10], roof: [12] },
            turret: { front: [50, 10], side: [30, 25], rear: [30, 15], roof: [10] },
        },
        turret: { x: 0.12, hl: 1.12, hw: 0.92, h: 0.78, shape: "box" },
        gun: { name: "KwK 40 L/43", cal: 75, len: 3.3, reload: 6.0, disp: 1.9, aim: 1.5, brake: true, elev: [-8, 20] },
        shells: [["pzgr39_75", 50], ["sprgr34", 25], ["pzgr40_75", 8], ["hlgr38", 8]],
        mob: { speed: 40, reverse: 10, pw: 12.5, hull: 36, turret: 26, mass: 23.6 },
        engine: { type: "petrol", cyl: 12, idle: 800, max: 3000, gears: 6 },
        crew: ["driver", "radio", "gunner", "loader", "commander"],
        layout: "front", paint: "grey", details: { exhaust: 1, cupola: true, bustle: true },
    },
    stug3f: {
        name: "StuG III Ausf. F", nation: "germany", rank: 1, br: 3.7, role: "td",
        desc: "Низкая штурмовая самоходка: рубка 80 мм в лоб и та же KwK 40 L/43. Малый силуэт и хорошая задняя скорость — идеальна для засад из кустов.",
        dims: { L: 5.52, W: 2.95, H: 1.04, tw: 0.4, th: 0.78 },
        hullForm: { nose: [["glacis", 0.18], ["front", 0.4], ["lower", 0.42]], sponson: 0.55 },
        armor: {
            hull: { front: [80, 50], glacis: [30, 80], lower: [80, 23], side: [30, 0], rear: [50, 10], roof: [16] },
            turret: { front: [80, 10], side: [30, 10], rear: [30, 10], roof: [12] },
        },
        turret: { x: 0.35, hl: 1.55, hw: 1.06, h: 0.74, shape: "casemate", casemate: true, arc: 10 },
        gun: { name: "StuK 40 L/43", cal: 75, len: 3.3, reload: 6.0, disp: 1.8, aim: 1.4, brake: true, elev: [-6, 20] },
        shells: [["pzgr39_75", 40], ["sprgr34", 20], ["pzgr40_75", 8], ["hlgr38", 8]],
        mob: { speed: 40, reverse: 20, pw: 13.1, hull: 36, turret: 18, mass: 22.6 },
        engine: { type: "petrol", cyl: 12, idle: 800, max: 3000, gears: 6 },
        crew: ["driver", "gunner", "loader", "commander"],
        layout: "front", paint: "grey", details: { exhaust: 2, cupola: true },
    },
    panther_d: {
        name: "Panther Ausf. D", nation: "germany", rank: 2, br: 6.0, role: "medium",
        desc: "Лоб 80 мм под 55° держит почти всё на своём ранге, а KwK 42 L/70 пробивает любого соперника. Слабые места — борта, нижний лист и очень медленный задний ход.",
        dims: { L: 6.88, W: 3.27, H: 1.51, tw: 0.66, th: 0.95 },
        hullForm: { sponson: "full" },
        armor: {
            hull: { front: [80, 55], lower: [60, 55], side: [40, 40], rear: [40, 30], roof: [16] },
            turret: { front: [100, 12], side: [45, 25], rear: [45, 25], roof: [16] },
        },
        turret: { x: 0.3, hl: 1.38, hw: 1.08, h: 0.95, shape: "panther" },
        gun: { name: "KwK 42 L/70", cal: 75, len: 5.25, reload: 7.0, disp: 1.5, aim: 1.7, brake: true, elev: [-8, 18] },
        shells: [["pzgr39_42", 50], ["sprgr42", 20], ["pzgr40_42", 9]],
        mob: { speed: 55, reverse: 6, pw: 15.6, hull: 32, turret: 26, mass: 44.8 },
        engine: { type: "petrol", cyl: 12, idle: 700, max: 3000, gears: 7 },
        crew: ["driver", "radio", "gunner", "loader", "commander"],
        layout: "front", paint: "yellow", details: { exhaust: 2, cupola: true, skirts: 5 },
    },
    tiger_h1: {
        model: "tiger_h1",
        name: "Tiger H1", nation: "germany", rank: 2, br: 5.7, role: "heavy",
        desc: "Вертикальная 100-мм броня и точнейшая 88-мм KwK 36. Ставь корпус ромбом — угол 25–35° превращает 100 мм в 120+. Медленная башня — главный враг.",
        dims: { L: 6.32, W: 3.56, H: TIGER_HULL.roof, tw: TIGER_TRACK.width, th: 1.26, cg: 1.23 },
        hullForm: { nose: [["front", 0.46], ["glacis", 0.1], ["lower", 0.44]], sponson: "full" },
        armor: {
            hull: { front: [100, 9], glacis: [60, 80], lower: [100, 25], side: [80, 0], rear: [80, 8], roof: [26] },
            turret: { front: [110, 5], side: [80, 0], rear: [80, 0], roof: [26] },
        },
        turret: { x: TIGER_HULL.turretZ, hl: 1.38, hw: 1.12, h: 0.86, shape: "tiger" },
        gun: { name: "KwK 36", cal: 88, pivot: [KWK36.forward, KWK36.up, 0], len: KWK36.muzzle, reload: 8.0, disp: 1.5, aim: 1.8, brake: true, elev: [-8, 15] },
        shells: [["pzgr39_88", 50], ["sprgr88", 22], ["pzgr40_88", 8], ["hlgr39", 10]],
        mob: { speed: 45, reverse: 10, pw: 11.9, hull: 28, turret: 20, mass: 57 },
        engine: { type: "petrol", cyl: 12, idle: 700, max: 3000, gears: 8 },
        crew: ["driver", "radio", "gunner", "loader", "commander"],
        layout: "front", paint: "yellow", details: { exhaust: 2, cupola: true, bustle: true },
    },
    nashorn: {
        name: "Nashorn", nation: "germany", rank: 2, br: 5.3, role: "td",
        desc: "«Носорог» с 88-мм PaK 43/1 пробивает любой танк на любой дистанции. Броня 10–30 мм и открытая рубка: обнаружили — умер. Стреляй из укрытия и меняй позицию.",
        dims: { L: 5.95, W: 2.95, H: 1.22, tw: 0.4, th: 0.78 },
        hullForm: { nose: [["front", 0.36], ["glacis", 0.1], ["nose", 0.32], ["lower", 0.22]], sponson: 0.5 },
        armor: {
            hull: { front: [30, 10], glacis: [15, 73], nose: [30, 12], lower: [30, 59], side: [20, 0], rear: [20, 10], roof: [10] },
            turret: { front: [10, 30], side: [10, 15], rear: [10, 10], roof: [0] },
        },
        turret: { x: -0.85, hl: 1.48, hw: 1.2, h: 0.95, shape: "casemate", casemate: true, open: true, arc: 15 },
        gun: { name: "PaK 43/1", cal: 88, len: 6.3, reload: 7.6, disp: 1.3, aim: 1.6, brake: true, elev: [-5, 15] },
        shells: [["pzgr39_43", 30], ["sprgr43", 10], ["pzgr40_43", 6]],
        mob: { speed: 40, reverse: 8, pw: 11.5, hull: 30, turret: 20, mass: 24 },
        engine: { type: "petrol", cyl: 12, idle: 800, max: 3000, gears: 6 },
        crew: ["driver", "gunner", "loader", "commander"],
        layout: "openRear", paint: "yellow", details: { exhaust: 1 },
    },
    tiger2: {
        name: "Tiger II (H)", nation: "germany", rank: 3, br: 6.7, role: "heavy",
        desc: "Королевский Тигр: 150 мм под 50° в лоб корпуса и 180 мм башни. Почти неуязвим спереди, но тяжёл, медлителен и боеукладка в нише башни детонирует от попадания в борт башни.",
        dims: { L: 7.38, W: 3.75, H: 1.58, tw: 0.8, th: 1.0 },
        hullForm: { sponson: "full" },
        armor: {
            hull: { front: [150, 50], lower: [100, 50], side: [80, 25], rear: [80, 30], roof: [40] },
            turret: { front: [180, 9], side: [80, 21], rear: [80, 21], roof: [40] },
        },
        turret: { x: 0.2, hl: 1.72, hw: 1.24, h: 0.98, shape: "kingtiger" },
        gun: { name: "KwK 43", cal: 88, len: 6.3, reload: 9.0, disp: 1.3, aim: 1.9, brake: true, elev: [-8, 15] },
        shells: [["pzgr39_43", 50], ["sprgr43", 20], ["pzgr40_43", 8]],
        mob: { speed: 41, reverse: 10, pw: 10.1, hull: 26, turret: 20, mass: 68.5 },
        engine: { type: "petrol", cyl: 12, idle: 700, max: 3000, gears: 8 },
        crew: ["driver", "radio", "gunner", "loader", "commander"],
        layout: "front", paint: "yellow", details: { noVisor: true, exhaust: 2, cupola: true, bustle: true },
    },
    jagdpanther: {
        name: "Jagdpanther", nation: "germany", rank: 3, br: 6.7, role: "td",
        desc: "Шасси Пантеры и 88-мм PaK 43/3 в наклонной рубке 80 мм под 55°. Быстрая, хорошо бронированная в лоб — подставлять борт нельзя.",
        dims: { L: 6.88, W: 3.42, H: 1.46, tw: 0.66, th: 0.95 },
        hullForm: { sponson: "full" },
        armor: {
            hull: { front: [80, 55], lower: [60, 55], side: [50, 30], rear: [40, 35], roof: [25] },
            turret: { front: [80, 55], side: [50, 30], rear: [40, 35], roof: [25] },
        },
        turret: { x: 0.85, hl: 1.95, hw: 1.45, h: 0.78, shape: "casemate", casemate: true, arc: 12 },
        gun: { name: "PaK 43/3", cal: 88, len: 6.3, reload: 7.8, disp: 1.3, aim: 1.7, brake: true, elev: [-8, 14] },
        shells: [["pzgr39_43", 40], ["sprgr43", 12], ["pzgr40_43", 8]],
        mob: { speed: 55, reverse: 6, pw: 15.4, hull: 32, turret: 18, mass: 45.5 },
        engine: { type: "petrol", cyl: 12, idle: 700, max: 3000, gears: 7 },
        crew: ["driver", "radio", "gunner", "loader", "commander"],
        layout: "front", paint: "yellow", details: { noVisor: true, exhaust: 2, cupola: false, skirts: 5 },
    },
    panther_g: {
        name: "Panther Ausf. G", nation: "germany", rank: 3, br: 6.3, role: "medium",
        desc: "Финальная серийная Пантера: усиленные борта 50 мм, «подбородок» маски, стабильная KwK 42. Быстрая и смертоносная — главное не подставлять нижний лист.",
        dims: { L: 6.88, W: 3.27, H: 1.51, tw: 0.66, th: 0.95 },
        hullForm: { sponson: "full" },
        armor: {
            hull: { front: [80, 55], lower: [60, 55], side: [50, 30], rear: [40, 30], roof: [16] },
            turret: { front: [110, 12], side: [45, 25], rear: [45, 25], roof: [16] },
        },
        turret: { x: 0.3, hl: 1.38, hw: 1.08, h: 0.95, shape: "panther" },
        gun: { name: "KwK 42 L/70", cal: 75, len: 5.25, reload: 6.6, disp: 1.4, aim: 1.6, brake: true, elev: [-8, 18] },
        shells: [["pzgr39_42", 50], ["sprgr42", 20], ["pzgr40_42", 12]],
        mob: { speed: 55, reverse: 7, pw: 15.5, hull: 33, turret: 28, mass: 45.5 },
        engine: { type: "petrol", cyl: 12, idle: 700, max: 3000, gears: 7 },
        crew: ["driver", "radio", "gunner", "loader", "commander"],
        layout: "front", paint: "yellow", details: { noVisor: true, exhaust: 2, cupola: true, skirts: 5 },
    },
};

export const CREW_SEATS = {
    driver: { name: "Механик-водитель", short: "МЕХ" },
    radio: { name: "Радист-пулемётчик", short: "РАД" },
    gunner: { name: "Наводчик", short: "НАВ" },
    loader: { name: "Заряжающий", short: "ЗАР" },
    loader2: { name: "Заряжающий", short: "ЗР2" },
    commander: { name: "Командир", short: "КМД" },
    // экипаж «Ратте» (20 мест)
    driver_l: { name: "Мехвод (левый)", short: "МХ1" }, driver_r: { name: "Мехвод (правый)", short: "МХ2" },
    radio_1: { name: "Радист", short: "РД1" }, radio_2: { name: "Радист", short: "РД2" },
    mg_l: { name: "Стрелок MG (левый)", short: "ПЛ1" }, mg_r: { name: "Стрелок MG (правый)", short: "ПЛ2" },
    mech_1: { name: "Моторист", short: "МТ1" }, mech_2: { name: "Моторист", short: "МТ2" }, mech_3: { name: "Моторист", short: "МТ3" },
    rangefinder: { name: "Дальномерщик", short: "ДАЛ" },
    gunlayer_l: { name: "Наводчик левого 280 мм", short: "НВ1" }, gunlayer_r: { name: "Наводчик правого 280 мм", short: "НВ2" },
    loader_l: { name: "Заряжающий 280 мм", short: "ЗР1" }, loader_r: { name: "Заряжающий 280 мм", short: "ЗР2" },
    t2_cmd: { name: "Командир башни 128 мм", short: "КБ" }, t2_gunner: { name: "Наводчик 128 мм", short: "Н128" }, t2_loader: { name: "Заряжающий 128 мм", short: "З128" },
    flak_l: { name: "Зенитчик (левый)", short: "ЗН1" }, flak_r: { name: "Зенитчик (правый)", short: "ЗН2" },
};

export const MODULE_NAMES = {
    engine: "Двигатель", transmission: "Трансмиссия", fuel: "Топливный бак", ammo: "Боеукладка",
    breech: "Казённик", barrel: "Ствол", drive: "Пов. механизм", track: "Гусеница",
    radiator: "Радиатор", oil: "Масляный бак", radio: "Радиостанция", battery: "Аккумуляторы",
    hoist: "Элеваторы подачи", generator: "Генераторы", optic: "Оптика", mg: "Пулемёт", flak: "Зенитная установка",
    room: "Отсек", infirmary: "Лазарет", ammo2: "Укладка 128 мм",
};

export const MODULE_SHORT = {
    engine: "ДВИГ", transmission: "ТРАНСМ", fuel: "ТОПЛ", ammo: "БК",
    breech: "КАЗЁН", barrel: "СТВОЛ", drive: "ПОВОР", track: "ГУС",
    radiator: "РАДИАТ", oil: "МАСЛО", radio: "РАЦИЯ", battery: "АКБ",
    hoist: "ЭЛЕВ", generator: "ГЕН", optic: "ОПТ", mg: "ПУЛ", flak: "ЗЕН", room: "ОТС", infirmary: "ЛАЗ", ammo2: "БК128",
};

/**
 * Боссы: техника вне дерева исследований и подбора ботов (режим «Битва с боссом»).
 * Броня, модули, экипаж и станции вооружения — из детальной модели (js/data/models/RatteSpec.js).
 */
export const BOSSES = {
    ratte: {
        name: "P.1000 «Ратте»", short: "Ратте", nation: "germany", rank: 4, br: 9.0, role: "heavy", boss: true,
        desc: "Сухопутный крейсер Krupp: 1000 т, 35 м, две 280-мм корабельные пушки, кормовая башня 128 мм, две счетверённые зенитки и носовые пулемёты. 20 человек экипажа: каждое орудие и система работают, пока жив их расчёт. Броня 150–360 мм — ищите слабые места: приборы мехводов, шаровые установки, ворота гаража, решётки радиаторов, колпаки прицелов и дальномера, корму и открытые зенитные площадки.",
        dims: { L: 35, W: 14, H: 7.2, tw: 4.25, th: 3.6 },
        armor: {
            hull: { front: [360, 59], lower: [300, 46], side: [200, 0], rear: [150, 10], roof: [50] },
            turret: { front: [358, 23], side: [190, 0], rear: [350, 0], roof: [150] },
        },
        turret: { x: 3.5, hl: 6.3, hw: 6.0, h: 3.1, shape: "box" },
        gun: { name: "2 × 28 cm SK C/34", cal: 283, reload: 26, elev: [-8, 40], elevRate: 2.6, aim: 3 },
        shells: [["sprgr28", 40], ["psgr28", 24]],
        mob: { speed: 6, reverse: 2.5, pw: 16, hull: 5, turret: 4.5, mass: 1000 },
        engine: { type: "diesel", cyl: 20, idle: 420, max: 1500, gears: 4 },
        crew: ["driver_l", "driver_r", "radio_1", "radio_2", "mg_l", "mg_r", "mech_1", "mech_2", "mech_3", "commander", "rangefinder",
            "gunlayer_l", "gunlayer_r", "loader_l", "loader_r", "t2_cmd", "t2_gunner", "t2_loader", "flak_l", "flak_r"],
        minCrew: 6,
        model: "ratte", paint: "grey", layout: "rear",
    },
};
