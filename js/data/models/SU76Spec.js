// Координаты импортированной модели: +Z вперёд, +X влево, +Y вверх.
export const H = { roof: 1.32, casemateZ: -1.23, fenderBottom: .9625 };
export const MOUNT = { x: .24, y: 1.72, z: -.19, muzzle: 2.583 };
export const TRACK = { x: 1.17, width: .31, pitch: .112, top: .96 };
export const ROAD = { z: [1.47, .84, .22, -.41, -1.03, -1.64], y: .281, r: .251 };
export const IDLER = { z: -2.17, y: .55, r: .246 };
export const SPROCKET = { z: 2.02, y: .64, r: .281 };
export const RETURN = [{z:-1.34,y:.69,r:.108}, {z:-.16,y:.72,r:.108}, {z:1.03,y:.75,r:.108}];
export const SHIELD = { radius: .67, z: -.53, y: -.23, start: -Math.PI/15, halfWidth: .359 };

// Толщина листов соответствует существующему игровому балансу СУ-76М.
const zones = {};
const panels = [];
function plate(zone, name, mm, pts, interior = [0,.85,0], parent = "hull") {
    zones[zone] = { mm, g: name };
    panels.push({zone, mm, pts, interior, parent, name});
}
const frames = [[-2.17,.98,.44,1.31],[-1.92,1.04,.35,1.32],[-.35,1.04,.35,1.32],[1.10,1.02,.35,1.31],[2.18,.96,.60,.99]];
const ring = ([z,w,b,t]) => [[-w,b,z],[w,b,z],[w,t,z],[-w,t,z]];
plate("hull.rear","Кормовой лист",15,ring(frames[0]));
for (let i=0; i<frames.length-1; i++) {
    const a=ring(frames[i]), b=ring(frames[i+1]);
    for (const [j,side,name,mm] of [[0,"bottom","Днище",7],[1,"left","Левый борт",15],[3,"right","Правый борт",15]]) {
        const k=(j+1)%4;
        // Излом по высоте и ширине: те же треугольники, что в обшивке.
        plate(`hull.${side}.${i}.a`,name,mm,[a[j],a[k],b[k]]);
        plate(`hull.${side}.${i}.b`,name,mm,[a[j],b[k],b[j]]);
    }
    if (i>=2) plate(i===3 ? "hull.front" : "hull.deck",i===3 ? "Наклонный носовой лист" : "Моторный настил",
        i===3 ? 25 : 7,[a[2],a[3],b[3],b[2]]);
}
plate("hull.nose","Нижний носовой лист",15,ring(frames.at(-1)));
for (const s of [-1,1]) {
    const bottom=[s*1.17,1.29,-.32], front=[s*.96,2.11,-.72], rear=[s*1.17,1.29,-2.14];
    const top=[s*.97,2.11,-1.55], topRear=[s*1.04,1.78,-2.14];
    const interior=[0,1.5,-1.2];
    const name=s===1 ? "Левый борт рубки" : "Правый борт рубки";
    plate(`shield.side.${s}.a`,name,10,[bottom,front,top],interior);
    plate(`shield.side.${s}.b`,name,10,[bottom,top,topRear],interior);
    plate(`shield.side.${s}.c`,name,10,[bottom,topRear,rear],interior);
    plate(`shield.floor.${s}`,"Основание рубки",7,[[s*.96,1.29,-2.14],rear,bottom,[s*.96,1.29,-.32]],[0,1.45,-1.2]);
    const edge=s===1 ? .53 : -.075;
    plate(`shield.front.${s}`,"Скула рубки",25,[bottom,[edge,1.29,-.32],[edge,2.11,-.72],front],interior);
    plate(`shield.rear.${s}`,"Кормовой щиток",10,[rear,[s*.44,1.29,-2.14],[s*.44,1.74,-2.14],topRear],interior);
}
plate("shield.gate","Кормовая дверца",10,[[-.43,1.24,-2.18],[.43,1.24,-2.18],[.43,1.54,-2.18],[-.43,1.54,-2.18]]);
plate("shield.beam","Перемычка лобового щита",25,[[-.075,2.0675,-.67],[.535,2.0675,-.67],[.535,2.1125,-.67],[-.075,2.1125,-.67]],
    [0,1.9,-1]);

const { radius, z, y, start, halfWidth } = SHIELD;
const shieldPlates = Array.from({length: 8}, (_, i) => {
    const at = (s, t) => [s*halfWidth, y+radius*Math.sin(t), z+radius*Math.cos(t)];
    const a=start+i*Math.PI/16, b=a+Math.PI/16;
    return {zone:"mantlet", mm:25, parent:"gun", pts:[at(-1,a),at(1,a),at(1,b),at(-1,b)], interior:[0,y,z]};
});
zones.mantlet = {mm:25,g:"Подвижный щит"};
export const BODY_PANELS = panels;

// Объёмы модулей привязаны к блокам модели, идентификаторы сохранены для оснащения.
const box = (w,h,d,x,y,z) => ["box",w,h,d,x,y,z];
const component = (id,type,hp,name,shapes,extra={},parent="hull") => ({
    id,parent,name,shapes,game:{id,type,hp,...extra},
});
export const CREW = [
    {id:"driver",name:"Механик-водитель",pos:[.39,.52,1.13],heading:0,color:0x467384,scale:.91},
    {id:"commander",name:"Командир",pos:[-.48,1.19,-1.05],heading:.40,color:0x925b43,open:true},
    {id:"gunner",name:"Наводчик",pos:[.65,1.19,-1.27],heading:-.28,color:0x547459,open:true},
    {id:"loader",name:"Заряжающий",pos:[.32,1.19,-1.92],heading:-.57,color:0x847041,open:true},
].map(seat => ({...seat,parent:"hull"}));

export const SU76_SPEC = {
    id:"su76m", H, TRACK, IDLER, SPROCKET, zones,
    plates: () => [...BODY_PANELS,...shieldPlates],
    belly: {min:[-1.92,.04,-.94],max:[1.92,.35,.94],side:"hull.left.0.a",zone:"hull.bottom.0.a"},
    turretPlan:[[-.91,1.17],[.91,1.17]],
    gunPivot:[MOUNT.x,MOUNT.y-H.roof,MOUNT.z-H.casemateZ], muzzle:MOUNT.muzzle,
    barrel:{z0:.29,z1:MOUNT.muzzle,r:.097},
    crew:CREW,
    modules:[
        component("engine","engine",140,"Силовой агрегат ГАЗ-203",[box(.42,.5,1.45,-.52,.90,.465)]),
        component("transmission","transmission",110,"Коробка передач",[box(.64,.30,.39,0,.84,1.70)]),
        component("fuel1","fuel",70,"Топливный бак",[box(.40,.34,.44,.39,.74,.45)]),
        component("ammo1","ammo",60,"Укладка у левого борта",[box(.38,.30,.78,-.73,1.17,-1.48)],{rounds:30,order:0}),
        component("ammo2","ammo",60,"Укладка под настилом",[box(.47,.26,.73,.57,.73,-1.12)],{rounds:30,order:1}),
        component("ammo4","ammo",55,"Кормовая укладка",[box(.61,.28,.28,-.49,.72,-1.96)],{rounds:8,order:2}),
        component("breech","breech",120,"Казённая часть",[box(.32,.29,.744,0,0,-.71)],{},"gun"),
    ],
};
