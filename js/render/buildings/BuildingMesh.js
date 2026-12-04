import * as T from "three";
import { BUILDINGS, buildingSheets } from "../../data/Buildings.js";
import { fractureTemplate } from "../../sim/BuildingFracture.js";
import { paintSurface } from "./Surfaces.js";

// The viewer draws individual fracture cells. Intact map buildings share a single
// indexed exterior and texture atlas per design, including their mounted trim.
export function buildingTemplate(type, biome, intactMaterial = null) {
    const spec = BUILDINGS[type], { w, h, d, rise, stories } = spec;
    const layout = intactMaterial ? fractureTemplate(type) : null;
    const pieces = [], byId = new Map();
    let owner = null;
    function piece(id, center, kind) {
        const part = { id, center, kind, ranges: [] };
        pieces.push(part);
        if (!byId.has(id)) byId.set(id, []);
        byId.get(id).push(part);
        return part;
    }
    const atlas = layout ? null : document.createElement("canvas");
    const ctx = atlas?.getContext("2d");
    if (atlas) {
        atlas.width = atlas.height = 1024;
        ctx.fillStyle = "white";
        ctx.fillRect(0, 0, 1024, 1024);
    }
    const positions = [], colors = [], uvs = [], indices = [];
    let slot = 0;
    function face(points, uv, tint) {
        const offset = positions.length / 3;
        if (owner) owner.ranges.push([offset,points.length]);
        const color = new T.Color(tint);
        points.forEach((p, i) => {
            positions.push(...p);
            colors.push(color.r, color.g, color.b);
            uvs.push(...(uv ? uv[i] : [.9, .1]));
        });
        for (let i = 1; i < points.length - 1; i++) indices.push(offset, offset + i, offset + i + 1);
    }
    function mount(x,y,z) {
        if (!layout) return;
        const pos = new T.Vector3(x,y,z);
        let nearest = null, best = Infinity;
        for (const p of pieces) if (p.kind === "wall") {
            const dist = p.center.distanceToSquared(pos);
            if (dist < best) { nearest = p; best = dist; }
        }
        owner = nearest;
    }
    function box(x, y, z, width, height, depth, color, rx = 0) {
        mount(x,y,z);
        const corners = [];
        for (const sz of [-1, 1]) for (const sy of [-1, 1]) for (const sx of [-1, 1]) {
            const dy = sy * height / 2, dz = sz * depth / 2;
            corners.push([x + sx * width / 2, y + dy * Math.cos(rx) - dz * Math.sin(rx), z + dy * Math.sin(rx) + dz * Math.cos(rx)]);
        }
        for (const sides of [[4,5,7,6],[1,0,2,3],[0,4,6,2],[5,1,3,7],[6,7,3,2],[0,1,5,4]]) {
            face(sides.map(i => corners[i]), null, color);
        }
    }
    function sheet(origin, u, v, width, height, style, side, outline, isRoof = false) {
        const points = outline || [[0,0],[width,0],[width,height],[0,height]];
        const panel = layout?.panels[slot];
        const { canvas, openings } = panel || paintSurface(style,width,height,side,stories,h);
        const left = slot % 3 * 340 + 4, top = Math.floor(slot / 3) * 340 + 4;
        slot++;
        if (!layout) {
            ctx.drawImage(canvas, left, top, 332, 332);
            // Extrude the border pixels into the padding for mipmapped distant views.
            for (const edge of [0, 1]) {
                ctx.drawImage(canvas, edge * (canvas.width-1), 0, 1, canvas.height, left-4+edge*336, top, 4, 332);
                ctx.drawImage(canvas, 0, edge * (canvas.height-1), canvas.width, 1, left, top-4+edge*336, 332, 4);
            }
            if (isRoof && biome === "winter") {
                ctx.fillStyle = "rgba(228,236,232,.68)";
                ctx.fillRect(left-4, top-4, 340, 340);
            }
        }
        const at = (x,y) => origin.map((n,k) => n + x*u[k] + y*v[k]);
        const uv = ([x,y]) => [(left+332*x/width)/1024, 1-(top+332*(1-y/height))/1024];
        if (!panel) face(points.map(([x,y])=>at(x,y)),points.map(uv),0xffffff);
        else {
            const inside = ["barn","izba","annex"].includes(style) ? 0x92785d : 0xaa8c76;
            for (const cell of panel.parts) {
                owner = piece(cell.id, cell.p, "wall");
                const front = cell.polygon.map(p=>p.toArray());
                const back = cell.xy.map(q=>panel.at(q,-panel.depth).toArray());
                face(front,cell.xy.map(uv),0xffffff);
                face(back.slice().reverse(),null,inside);
                const rim = cell.xy.map(([x,y]) => {
                    const chip = Math.sin(x*19+y*41)*.022;
                    return panel.at([x+chip,y-chip*.6],-panel.depth*.28).toArray();
                });
                for (let k=0;k<front.length;k++) {
                    const j=(k+1)%front.length;
                    face([front[k],rim[k],rim[j],front[j]],null,0xd5b99a);
                    face([rim[k],back[k],back[j],rim[j]],null,inside);
                }
            }
            for (const unit of panel.units) {
                const {x,y,w,h} = unit;
                const corners = [[x,y],[x+w,y],[x+w,y+h],[x,y+h]];
                const insert = polygon => {
                    const center = polygon.reduce((p,q)=>p.add(panel.at(q)),new T.Vector3()).divideScalar(polygon.length);
                    owner = piece(unit.id,center,unit.kind);
                    owner.hinge = panel.u;
                    const front=polygon.map(q=>panel.at(q,-.018).toArray());
                    const back=polygon.map(q=>panel.at(q,unit.kind === "door" ? -.08 : -.035).toArray());
                    face(front,polygon.map(uv),0xffffff);
                    face(back.slice().reverse(),polygon.map(uv).reverse(),0xf1efdb);
                    for (let k=0;k<front.length;k++) {
                        const j=(k+1)%front.length;
                        face([front[k],back[k],back[j],front[j]],null,unit.kind === "door" ? 0x89765a : 0xaacece);
                    }
                };
                // The casing stays on its jamb when the glazed leaf or door falls out.
                const trim = (cx,cy,width,height) => {
                    const p=panel.at([cx,cy],-.04);
                    box(p.x,p.y,p.z,u[0] ? width : .14,height,u[2] ? width : .14,0xcfc2a5);
                };
                trim(x-.016,y+h/2,.04,h+.08);
                trim(x+w+.016,y+h/2,.04,h+.08);
                trim(x+w/2,y+h+.02,w+.06,.05);
                if (unit.kind === "window") trim(x+w/2,y-.02,w+.06,.05);
                if (unit.kind === "door") insert(corners);
                else {
                    // Eight triangular shards around the impact focus, as in openings.js.
                    const focus = [x+w*.47,y+h*.54];
                    for (let k=0;k<4;k++) {
                        const a=corners[k], b=corners[(k+1)%4], mid=[(a[0]+b[0])/2,(a[1]+b[1])/2];
                        insert([focus,a,mid]); insert([focus,mid,b]);
                    }
                }
            }
        }
        for (const o of openings) if (o.kind === "window") {
            const [x,y,z] = at(o.x + o.w/2, o.y - .035);
            box(x, y, z, u[0] ? o.w+.15 : .20, .085, u[2] ? o.w+.15 : .20, 0xcac2a7);
        }
        owner = null;
    }
    box(0, -.21, 0, w, .44, d, 0x767265);
    buildingSheets(spec, sheet);
    if (type === "shop" || type === "adobe") {
        const y = type === "shop" ? 2.22 : 2.54;
        for (let i=0;i<14;i++) {
            const cx = -w*.44+(i+.5)*w*.88/14, color = i%2 ? 0x74877a : 0xe7d8ab;
            box(cx,y,d/2+.38,w*.88/14,.08,.83,color,.15);
            box(cx,y-.12,d/2+.78,w*.88/14,.15,.055,color);
        }
    }
    if (["shop","izba","flats"].includes(type)) {
        const base = h+rise*.7;
        box(-w*.29,base+.55,d*.15,.49,1.25,.54,0x926c59);
        box(-w*.29,base+1.19,d*.15,.57,.12,.61,0x6a6057);
    }
    if (type === "flats") for (const y of [2.84,5.44]) {
        box(0,y,d/2+.34,1.75,.14,.82,0xa19c8c);
        for (const cx of [-.78,-.39,0,.39,.78]) box(cx,y+.41,d/2+.69,.037,.8,.037,0x606962);
        box(0,y+.80,d/2+.69,1.63,.047,.047,0x606962);
    }
    if (type === "tower") {
        box(0,6.47,d/2+.035,.99,.99,.08,0x464c46);
        box(0,6.47,d/2+.085,.87,.87,.035,0xe9dcc0);
        box(0,6.60,d/2+.12,.045,.29,.025,0x404541);
        box(.12,6.47,d/2+.12,.26,.047,.025,0x404541);
    }
    const geometry = new T.BufferGeometry();
    geometry.setAttribute("position",new T.Float32BufferAttribute(positions,3));
    geometry.setAttribute("color",new T.Float32BufferAttribute(colors,3));
    geometry.setAttribute("uv",new T.Float32BufferAttribute(uvs,2));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    if (layout) {
        const pos = geometry.attributes.position;
        for (const part of pieces) {
            const bounds = new T.Box3(), v = new T.Vector3();
            for (const [start,count] of part.ranges) for (let i=start;i<start+count;i++) bounds.expandByPoint(v.fromBufferAttribute(pos,i));
            part.corners=[];
            for (const x of [bounds.min.x,bounds.max.x]) for (const y of [bounds.min.y,bounds.max.y])
                for (const z of [bounds.min.z,bounds.max.z]) part.corners.push(new T.Vector3(x,y,z).sub(part.center));
        }
        geometry.computeBoundingSphere();
        return {geometry,material:intactMaterial,pieces,byId};
    }
    const map = new T.CanvasTexture(atlas);
    map.colorSpace = T.SRGBColorSpace;
    map.anisotropy = 4;
    return { geometry, material: new T.MeshStandardMaterial({ map, vertexColors: true, roughness: .91 }) };
}
