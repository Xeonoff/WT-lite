// Метры в локальной системе дома. Фасад обращён к +Z, конёк идёт вдоль X.
export const BUILDINGS = {
    shop:  { w: 8, h: 5.8, d: 5.8, rise: 1.85, stories: 2, wall: "shop", roof: "tile", wallHP: 9 },
    flats: { w: 11.2, h: 7.8, d: 6.4, rise: 1.28, stories: 3, wall: "flats", roof: "tile", wallHP: 9 },
    izba:  { w: 6.3, h: 3.05, d: 5.1, rise: 2, stories: 1, wall: "izba", roof: "slate" },
    barn:  { w: 6, h: 3.2, d: 5.4, rise: 1.7, stories: 1, wall: "barn", roof: "tin" },
    annex: { w: 4.4, h: 2.55, d: 3.15, rise: .95, stories: 1, wall: "annex", roof: "tin", lean: true },
    porch: { w: 2.5, h: 2.02, d: 3.05, rise: .65, stories: 1, wall: "annex", roof: "tin", lean: true },
    tower: { w: 4.2, h: 7.7, d: 4.2, rise: .95, stories: 3, wall: "tower", roof: "slate", wallHP: 9 },
    adobe: { w: 6.2, h: 3.25, d: 5, rise: 0, stories: 1, wall: "shop", roof: "earth" },
};

const palette = {
    village: ["izba", "izba", "barn", "annex"],
    bocage: ["shop", "barn", "flats", "annex"],
    town: ["flats", "shop", "flats", "shop"],
    desert: ["adobe", "adobe", "adobe", "annex"],
};

export function buildingType(gen, rng) {
    const choices = palette[gen];
    return choices[rng.int(0, choices.length - 1)];
}

// Общий объём скатов для прицела и снарядов. У пристройки высокая стена сзади.
export function roofPlanes(b, spec) {
    const rise = spec.rise * b.scale;
    const run = spec.lean ? 2 * b.hw : b.hw;
    const slope = rise / run;
    const peak = b.h + (spec.lean ? rise / 2 : rise);
    const halfLength = b.hl + .14 * b.scale;
    const planes = [
        { n: [1, 0, 0], d: halfLength }, { n: [-1, 0, 0], d: halfLength },
        { n: [0, 0, 1], d: b.hw }, { n: [0, 0, -1], d: b.hw },
        { n: [0, -1, 0], d: -b.h }, { n: [0, 1, slope], d: peak },
    ];
    if (!spec.lean) planes.push({ n: [0, 1, -slope], d: peak });
    return planes;
}

// The simulation and both render paths enumerate these sheets in the same order.
export function buildingSheets(spec, sheet) {
    const { w,h,d,rise,lean } = spec;
    const x = -w/2, z = -d/2, up = [0,1,0];
    sheet([x,0,-z],[1,0,0],up,w,h,spec.wall,0);
    sheet([-x,0,z],[-1,0,0],up,w,h+(lean ? rise : 0),spec.wall,2);
    for (const right of [true,false]) {
        const contour = [[0,0],[d,0],[d,h+(lean && right ? rise : 0)]];
        if (!lean && rise) contour.push([d/2,h+rise]);
        contour.push([0,h+(lean && !right ? rise : 0)]);
        sheet([right ? -x : x,0,right ? -z : z],[0,0,right ? -1 : 1],up,d,h+rise,spec.wall,right ? 1 : 3,contour);
    }
    for (const back of (lean || !rise ? [false] : [false,true])) {
        const run = lean || !rise ? d : d/2, length = Math.hypot(run,rise);
        sheet([back ? -x+.14 : x-.14,h,back ? z : -z],[back ? -1 : 1,0,0],
            [0,rise/length,(back ? run : -run)/length],w+.28,length,spec.roof,1,null,true);
    }
}

export function openingLayout(style,w,h,side,stories,wallHeight) {
    if (["slate","tile","tin","brick","earth"].includes(style)) return [];
    const openings = [];
    const eave = style === "izba" || style === "barn" ? .75 : 0;
    const floorH = Math.min(h-eave,wallHeight)/stories;
    const cols = Math.max(1,Math.round(w/(style==="barn" ? 3 : 2.15)));
    for (let j=0;j<stories;j++) for (let i=0;i<cols;i++) {
        const cx = (i+.5)*w/cols;
        if (j===0 && side===0 && i===(style==="shop" ? 0 : Math.floor(cols/2))) {
            const width=style==="barn" ? Math.min(2.85,w/cols) : .94;
            openings.push({kind:"door",x:cx-width/2,y:.09,w:width,h:Math.min(2.48,floorH*.90)});
        } else if (style!=="barn" || side!==0) {
            const width=Math.min(w/cols*.64,style==="shop" && j===0 ? 1.68 : style==="barn" ? .78 : 1.15);
            const height=Math.min(floorH*.62,style==="barn" ? .7 : 1.47);
            openings.push({kind:"window",x:cx-width/2,y:(j+.53)*floorH-height/2,w:width,h:height});
        }
    }
    return openings;
}
