import { GERMAN_MODELS } from "./GermanDimensions.js";
import { GERMAN_GEOMETRY } from "./GermanGeometry.js";

function thickness(def, frame, name, zone) {
    const a = def.armor;
    switch (zone) {
        case "Лоб корпуса":
            if (/верхний наклонный|скос перед|Наклонный носовой/i.test(name)) return (a.hull.glacis || a.hull.front)[0];
            if (/нижн/i.test(name)) return a.hull.lower[0];
            if (/носовая плита/i.test(name)) return (a.hull.nose || a.hull.lower)[0];
            return a.hull.front[0];
        case "Борта корпуса": return a.hull.side[0];
        case "Корма корпуса": return a.hull.rear[0];
        case "Крыша и днище корпуса": return a.hull.roof[0];
        case "Лоб башни": return a.turret.front[0];
        case "Маска": return (a.turret.mantlet || a.turret.front)[0];
        case "Борта и корма башни": return (/корм/i.test(name) ? a.turret.rear : a.turret.side)[0];
        case "Крыша и днище башни": return a.turret.roof[0];
        default: return frame === "hull" ? a.hull.side[0] : a.turret.side[0];
    }
}

export function germanModelSpec(id, def) {
    const { gear, turret, gun } = GERMAN_MODELS[id];
    const model = GERMAN_GEOMETRY[id];
    const zones = {};
    const plates = model.plates.map(([parent,name,category,pts], i) => {
        const zone = "panel" + i;
        const mm = thickness(def,parent,name,category);
        zones[zone] = {mm,g:name};
        const interior = parent === "hull" ? [0,.7,0] : parent === "turret" ? [0,.2,0] : [0,0,-.2];
        return {parent,zone,mm,pts,interior};
    });
    const modules = model.modules.map(([moduleId,type,hp,name,parent,box,rounds], order) => ({
        name,parent,shapes:[["box",...box]],game:{id:moduleId,type,hp,rounds,order},
    }));
    const outline = plates.filter(p=>p.parent==="turret").flatMap(p=>p.pts.map(([x,,z])=>[z,Math.abs(x)]));
    return {
        id,TRACK:gear.track,IDLER:gear.idler,SPROCKET:gear.sprocket,zones,plates:()=>plates,
        turretPlan:outline,
        gunPivot:[0,gun.pivotY,gun.z],muzzle:gun.muzzle,
        muzzleOffset:[gun.y-gun.pivotY,-gun.x*turret.scaleX],
        barrel:{z0:gun.tubeStart,z1:gun.muzzle,r:gun.radius,x:gun.x*turret.scaleX,y:gun.y-gun.pivotY},
        crew:model.crew.map(([id,parent,pos])=>({id,parent,pos})),
        modules,
    };
}
