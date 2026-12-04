import { Vector3, Box3, Triangle } from "../vendor/three.module.js";
import { BUILDINGS, buildingSheets, openingLayout } from "../data/Buildings.js";
const V = (x,y,z) => new Vector3(x,y,z);
const templates = new Map();
const fract=n=>n-Math.floor(n);
const noise=(x,y)=>fract(Math.sin(x*127.13+y*311.7)*43758.5453);
function clip(poly,nx,ny,limit){
  const out=[];
  for(let i=0;i<poly.length;i++){
    const a=poly[i],b=poly[(i+1)%poly.length],da=a[0]*nx+a[1]*ny-limit,db=b[0]*nx+b[1]*ny-limit;
    if(da<=0)out.push(a);
    if((da<0)!==(db<0)){const t=da/(da-db);out.push([a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1])]);}
  }
  return out;
}

function subdivide(origin,u,v,width,height,outline,style,stories,side,wallHeight,seed,cells) {
  const wood=['izba','barn','annex'].includes(style),roof=['tile','slate','tin','earth'].includes(style);
  const spacing=style==='izba'?[1.27,.32]:wood?[.39,1.36]:roof?[.62,.74]:[.73,.63];
  const cols=Math.ceil(width/spacing[0]),rows=Math.ceil(height/spacing[1]);
  const su=width/cols,sv=height/rows,normal=u.clone().cross(v).normalize();
  const border=outline??[[0,0],[width,0],[width,height],[0,height]];
  const openings = openingLayout(style,width,height,side,stories,wallHeight);
  // Subtract each rectangular insert before extruding wall fragments. Only cut
  // polygons with positive overlap, leaving the irregular grid elsewhere intact.
  function cutOpenings(polygon){
    let pieces=[polygon];
    for(const o of openings){
      const planes=[[-1,0,-o.x],[1,0,o.x+o.w],[0,-1,-o.y],[0,1,o.y+o.h]];
      pieces=pieces.flatMap(poly=>{
        if(!poly.length||planes.some(([x,y,d])=>poly.every(p=>p[0]*x+p[1]*y>=d-1e-7)))return [poly];
        let inside=poly;const outside=[];
        for(const [x,y,d] of planes){
          const part=clip(inside,-x,-y,-d);
          if(part.length>=3)outside.push(part);
          inside=clip(inside,x,y,d);
        }
        return outside;
      });
    }
    return pieces.filter(p=>p.length>=3&&Math.abs(p.reduce((a,q,i)=>{const n=p[(i+1)%p.length];return a+q[0]*n[1]-q[1]*n[0];},0))>1e-7);
  }
  const openingEdge=(p,q)=>openings.some(o=>[o.x,o.x+o.w].some(x=>Math.abs(p[0]-x)+Math.abs(q[0]-x)<1e-6)
    ||[o.y,o.y+o.h].some(y=>Math.abs(p[1]-y)+Math.abs(q[1]-y)<1e-6));
  const domain=border.map(([x,y])=>[x/su,y/sv]);
  const sites=[];
  for(let j=0;j<rows;j++)for(let i=0;i<cols;i++)sites.push([i+.15+.70*noise(i+seed,j+.12),j+.15+.70*noise(i+.25,j+seed)]);
  const at=([x,y],n=0)=>origin.clone().addScaledVector(u,x).addScaledVector(v,y).addScaledVector(normal,n);

  const parts=[], edges=new Map();
  const panel={origin,u,v,normal,width,height,openings,at,parts,roof,depth:wood?.15:roof?.12:.27};
  const depth=panel.depth;
  for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
    const a=sites[j*cols+i];let poly=domain;
    for(let jj=Math.max(0,j-2);jj<=Math.min(rows-1,j+2);jj++)for(let ii=Math.max(0,i-2);ii<=Math.min(cols-1,i+2);ii++){
      if(ii===i&&jj===j)continue;
      const b=sites[jj*cols+ii],nx=b[0]-a[0],ny=b[1]-a[1];
      poly=clip(poly,nx,ny,(a[0]+b[0])*nx*.5+(a[1]+b[1])*ny*.5);
    }
    if(poly.length<3)continue;
    for(const part of cutOpenings(poly.map(([x,y])=>[x*su,y*sv]))){
    poly=part;
    const center=poly.reduce((p,q)=>[p[0]+q[0]/poly.length,p[1]+q[1]/poly.length],[0,0]);
    const c={p:at(center,-depth*.42),polygon:poly.map(q=>at(q)),links:new Set(),id:cells.length,panel,xy:poly};
    c.box=new Box3().setFromPoints(c.polygon);c.box.expandByPoint(c.p);

    parts.push(c);
    cells.push(c);
    for(let k=0;k<poly.length;k++){
      const a=poly[k],b=poly[(k+1)%poly.length];
      const encode=p=>p.map(n=>Math.round(n*1e5)).join('/');
      const key=[encode(a),encode(b)].sort().join(':');
      const old=edges.get(key);
      if(old){old.c.links.add(c);c.links.add(old.c);old.shared=true;}
      else edges.set(key,{c,p:at(a),q:at(b)});
    }
    }
  }
  panel.bound=[...edges.values()].filter(e=>!e.shared);
  return panel;
}

export function fractureTemplate(type) {
  if(templates.has(type))return templates.get(type);
  const spec=BUILDINGS[type],cells=[],panels=[],units=[];
  buildingSheets(spec,(o,u,v,w,h,style,side,outline)=>{
    panels.push(subdivide(V(...o),V(...u),V(...v),w,h,outline,style,spec.stories,side,spec.h,4*(1+panels.length)+side,cells));
  });
  // Weld intersecting panel boundaries, including eaves and gables with different tessellation.
  const seams=[];
  for(const s of panels)for(const e of s.bound){
    const n=Math.max(1,Math.ceil(e.p.distanceTo(e.q)/.11));
    for(let j=0;j<=n;j++)seams.push({c:e.c,s,p:e.p.clone().lerp(e.q,j/n)});
  }
  const buckets=new Map(),spacing=.18;
  for(const a of seams){
    const ix=Math.floor(a.p.x/spacing),iy=Math.floor(a.p.y/spacing),iz=Math.floor(a.p.z/spacing);
    for(let x=ix-1;x<=ix+1;x++)for(let y=iy-1;y<=iy+1;y++)for(let z=iz-1;z<=iz+1;z++){
      for(const b of buckets.get(x+','+y+','+z)??[])if(a.c!==b.c&&a.p.distanceToSquared(b.p)<(a.s === b.s ? .004 : .030)){
        a.c.links.add(b.c);b.c.links.add(a.c);
      }
    }
    const k=ix+','+iy+','+iz;
    if(!buckets.has(k)) buckets.set(k,[]);
    buckets.get(k).push(a);
  }

  for(const panel of panels){
    panel.units=panel.openings.map(o=>{
      const center=panel.at([o.x+o.w/2,o.y+o.h/2]);
      const anchors=new Set();
      for(const e of panel.bound){
        const mid=e.p.clone().lerp(e.q,.5).sub(center);
        const a=Math.abs(mid.dot(panel.u)),b=Math.abs(mid.dot(panel.v));
        if((Math.abs(a-o.w/2)<.008 && b<o.h/2+.005)||(Math.abs(b-o.h/2)<.008 && a<o.w/2+.005))anchors.add(e.c);
      }
      const unit={...o,p:center,id:cells.length+units.length,panel,anchors};
      units.push(unit);
      return unit;
    });
  }
  const result={cells,panels,units,parts:[...cells,...units]};
  templates.set(type,result);
  return result;
}

const tri = new Triangle(), nearest = new Vector3();
const threshold = {shop:8, flats:10, izba:6, barn:5, annex:4, porch:4, tower:11, adobe:7};

function modelPoint(b, point) {
    const dx = point[0]-b.x, dz = point[2]-b.z, c = Math.cos(b.a), s = Math.sin(b.a);
    return V(dx*c+dz*s, point[1]-b.y, dz*c-dx*s).multiplyScalar(1/b.scale);
}

export function brokenByImpact(b, point, kind, power) {
    if (kind==="collision" && power<threshold[b.type]) return [];
    const layout = fractureTemplate(b.type), p = modelPoint(b,point);
    const radius = kind==="projectile" ? .38 : kind==="blast" ? power/b.scale :
        Math.min(2.8,.58+(power-threshold[b.type])*.067);
    const lost = new Set(), alive = id => !lost.has(id) && !b.broken?.has(id);
    for (const unit of layout.units) {
        if (!alive(unit.id)) continue;
        const delta = nearest.copy(p).sub(unit.p);
        const distance = Math.hypot(Math.max(0,Math.abs(delta.dot(unit.panel.u))-unit.w/2),
            Math.max(0,Math.abs(delta.dot(unit.panel.v))-unit.h/2), Math.max(0,Math.abs(delta.dot(unit.panel.normal))-.14));
        if (distance <= (kind==="projectile" ? .018 : radius)) {
            lost.add(unit.id);
            if (kind==="projectile") return [unit.id];
        }
    }
    let direct = 0;
    const wallHP = BUILDINGS[b.type].wallHP;
    // Blast power is a radius and collision power is an impulse; convert to game damage.
    const damage = kind==="blast" ? power*2.5 : kind==="collision" ? power*.48 : power;
    for (const cell of layout.cells) {
        const masonry = wallHP && !cell.panel.roof;
        const reach = masonry ? radius*.72 : radius;
        if (!alive(cell.id) || cell.box.distanceToPoint(p)>reach+.01) continue;
        const poly = cell.polygon;
        for (let i=1;i<poly.length-1;i++) {
            tri.set(poly[0],poly[i],poly[i+1]);
            if (tri.closestPointToPoint(p,nearest).distanceToSquared(p)<=reach*reach) {
                if (masonry) {
                    const remaining = (b.wallHealth?.get(cell.id) ?? wallHP) - damage;
                    if (remaining > 0) {
                        (b.wallHealth ??= new Map()).set(cell.id, remaining);
                        break;
                    }
                }
                lost.add(cell.id); direct++; break;
            }
        }
    }
    if (direct) {
        const queue=layout.cells.filter(c=>alive(c.id) && c.box.min.y<.04);
        const supported=new Set(queue);
        for (let i=0;i<queue.length;i++) for (const n of queue[i].links) {
            if (alive(n.id) && !supported.has(n)) { supported.add(n); queue.push(n); }
        }
        for (const c of layout.cells) if (alive(c.id) && !supported.has(c)) lost.add(c.id);
        if (b.wallHealth) for (const id of lost) b.wallHealth.delete(id);
        for (const u of layout.units) if (alive(u.id) && [...u.anchors].some(c=>lost.has(c.id))) lost.add(u.id);
    }
    return [...lost];
}

function contains(poly,x,y) {
    for (let i=0;i<poly.length;i++) {
        const a=poly[i], b=poly[(i+1)%poly.length];
        if ((b[0]-a[0])*(y-a[1])-(b[1]-a[1])*(x-a[0]) < -1e-7) return false;
    }
    return true;
}

// Ray parameter stays in world units even when the two vectors describe a segment.
export function rayFracture(b, localPoint, localDir, limit) {
    const layout=fractureTemplate(b.type), p=V(...localPoint).multiplyScalar(1/b.scale);
    const d=V(...localDir).multiplyScalar(1/b.scale), pt=new Vector3();
    let best=Infinity;
    for (const panel of layout.panels) {
        const den=d.dot(panel.normal);
        if (Math.abs(den)<1e-9) continue;
        const t=pt.copy(panel.origin).sub(p).dot(panel.normal)/den;
        if (t<0 || t>limit || t>=best) continue;
        pt.copy(p).addScaledVector(d,t).sub(panel.origin);
        const x=pt.dot(panel.u), y=pt.dot(panel.v);
        if (x<0 || x>panel.width || y<0 || y>panel.height) continue;
        if (panel.units.some(u=>!b.broken.has(u.id) && x>=u.x && x<=u.x+u.w && y>=u.y && y<=u.y+u.h) ||
            panel.parts.some(c=>!b.broken.has(c.id) && contains(c.xy,x,y))) best=t;
    }
    return best===Infinity ? -1 : best;
}

// Horizontal wall spans left at chassis height. Merge neighbouring spans before SAT.
export function wallSpans(b, height = 2) {
    const spans=[], c=Math.cos(b.a), s=Math.sin(b.a);
    for (const panel of fractureTemplate(b.type).panels.slice(0,4)) {
        const intervals=[];
        for (const cell of panel.parts) {
            if (b.broken.has(cell.id) || cell.box.min.y*b.scale>height || cell.box.max.y*b.scale<.18) continue;
            const xs=cell.xy.map(p=>p[0]);
            intervals.push([Math.min(...xs),Math.max(...xs)]);
        }
        for (const u of panel.units) if (!b.broken.has(u.id) && u.y*b.scale<height) intervals.push([u.x,u.x+u.w]);
        intervals.sort((a,b)=>a[0]-b[0]);
        const merged=[];
        for (const interval of intervals) {
            const last=merged.at(-1);
            if (last && interval[0]<=last[1]+.02) last[1]=Math.max(last[1],interval[1]);
            else merged.push(interval);
        }
        for (const [lo,hi] of merged) {
            const p=panel.at([(lo+hi)/2,0]).multiplyScalar(b.scale);
            spans.push({x:b.x+c*p.x-s*p.z,z:b.z+s*p.x+c*p.z,a:b.a+Math.atan2(panel.u.z,panel.u.x),
                hl:(hi-lo)*b.scale/2,hw:panel.depth*b.scale/2,building:b});
        }
    }
    return spans;
}
