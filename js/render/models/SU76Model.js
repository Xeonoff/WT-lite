import * as T from 'three';
import { H, MOUNT, TRACK, ROAD, IDLER, SPROCKET, RETURN, SHIELD, BODY_PANELS, CREW, SU76_SPEC } from '../../data/models/SU76Spec.js';
import { barrelGeometry, barrelMaterial } from './Barrel.js';
import { createTrackBelt } from './TrackBelt.js';

const stations = [IDLER, ...[...ROAD.z].reverse().map(z => ({z,y:ROAD.y,r:ROAD.r})), SPROCKET];
const rim = wheel => ({ ...wheel, r: wheel.r+.018 });
const { linkCount, linkPitch, layoutTrack } = createTrackBelt(
  rim(IDLER), rim(SPROCKET), rim(ROAD), ROAD.z, TRACK, 1, RETURN.map(rim),
);
export { layoutTrack };

// Metres. +Z nose, +X vehicle left.
export function createSU76M(){
  const root=new T.Group(), armor=[], modules=[], wheels=[], tracks=[];
  root.name='СУ-76М';
  const olive=0x626c44,shadow=0x485137,steel=0x484741,rubber=0x292c29,interior=0x75805c;
  const caches=new Map(),mats=new Map(),visibleOutside=new Set();
  const V=(x,y,z)=>new T.Vector3(x,y,z);
  const group=(p,n,x=0,y=0,z=0)=>{const g=new T.Group();g.name=n;g.position.set(x,y,z);p.add(g);return g;};
  const hull=group(root,'hull'),shell=group(hull,'Обшивка'),trim=group(hull,'Наружные детали');
  const crewLayer=group(hull,'Экипаж'), fittings=group(hull,'Оснащение рубки');
  const turret=group(hull,'turret',0,H.roof,H.casemateZ);
  const gun=group(turret,'gun',MOUNT.x,MOUNT.y-H.roof,MOUNT.z-H.casemateZ);
  gun.rotation.order='YXZ';
  function mat(c){if(!mats.has(c))mats.set(c,new T.MeshStandardMaterial({color:c,roughness:.84,side:T.DoubleSide}));return mats.get(c);}
  function mesh(p,g,c,n,x=0,y=0,z=0){const m=new T.Mesh(g,mat(c));m.name=n;m.position.set(x,y,z);p.add(m);return m;}
  function geo(key,make){if(!caches.has(key))caches.set(key,make());return caches.get(key);}
  function box(p,n,x,y,z,w,h,d,c=olive){
    const m=mesh(p,geo('box',()=>new T.BoxGeometry()),c,n,x,y,z);m.scale.set(w,h,d);return m;
  }
  function cylinder(p,n,a,b,r,s=r,c=olive,segments=24){
    const delta=b.clone().sub(a),mid=b.clone().add(a).multiplyScalar(.5);
    const m=mesh(p,geo([r,s,segments].join('/'),()=>new T.CylinderGeometry(s,r,1,segments)),c,n);
    m.position.copy(mid);m.scale.y=delta.length();m.quaternion.setFromUnitVectors(V(0,1,0),delta.normalize());return m;
  }
  function rod(p,n,a,b,r,c=steel){return cylinder(p,n,V(...a),V(...b),r,r,c,12);}
  function panel(n,points,zone,c=olive,p=shell){
    const a=points.map(pt=>V(...pt)),normal=a[1].clone().sub(a[0]).cross(a[2].clone().sub(a[0])).normalize();
    const offset=normal.multiplyScalar(.009),pos=[];
    const add=(v,w,q)=>pos.push(...v.toArray(),...w.toArray(),...q.toArray());
    const b=a.map(v=>v.clone().sub(offset)),f=a.map(v=>v.clone().add(offset));
    for(let i=1;i<a.length-1;i++){add(f[0],f[i],f[i+1]);add(b[0],b[i+1],b[i]);}
    for(let i=0;i<a.length;i++){const j=(i+1)%a.length;add(f[i],b[i],b[j]);add(f[i],b[j],f[j]);}
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.computeVertexNormals();
    const obj=mesh(p,g,c,n);obj.userData={zone};armor.push(obj);return obj;
  }
  function module(p,n,category,external=false,x=0,y=0,z=0){
    const o=group(p,n,x,y,z);o.userData={category,placement:'estimate'};modules.push(o);if(external)visibleOutside.add(o);return o;
  }
  for (const { name,pts,zone } of BODY_PANELS) panel(name,pts,zone);
  for (const s of [-1,1]) {
    box(trim,'Бортовой ящик',s*1.17,1.07,-1.28,.31,.18,1.40,shadow);
    for(const z of [-1.77,-.85])box(trim,'Замок ящика',s*1.329,1.10,z,.017,.08,.046,steel);
    box(trim,'Надгусеничная полка',s*1.17,.985,0,.37,.045,4.53);
    for(const end of [-1,1]){
      const wing=box(trim,'Откидное крыло',s*1.17,.84,end*2.36,.37,.038,.40);
      wing.rotation.x=end*.69;
    }
  }
  cylinder(trim,'Запасной каток',V(.69,.96,-2.16),V(.69,.96,-2.26),.25,.25,rubber);
  cylinder(trim,'Диск запасного катка',V(.69,.96,-2.25),V(.69,.96,-2.27),.207,.207,olive);
  cylinder(trim,'Крепление запасного катка',V(.69,.96,-2.26),V(.69,.96,-2.30),.062,.062,steel);
  for(const s of [-1,1]){
    const eye=mesh(trim,geo('eye',()=>new T.TorusGeometry(.059,.015,8,24)),shadow,'Буксирная проушина',s*.73,.74,2.19);
    eye.rotation.y=.30*s;
    rod(trim,'Подножка',[s*.23,.76,-2.17],[s*.23,.64,-2.29],.021);
  }
  rod(trim,'Ступень',[.23,.64,-2.29],[-.23,.64,-2.29],.022);
  for(const x of [-.38,.38])box(trim,'Петля дверцы',x,1.36,-2.19,.08,.035,.035,steel);
  box(fittings,'Пол боевого отделения',0,.95,-1.22,1.96,.055,1.78,interior);
  for(let i=0;i<15;i++)box(fittings,'Рифление настила',0,.987,-2.0+i*.105,1.83,.012,.016,shadow);
  const driver=box(trim,'Люк механика-водителя',.29,1.185,1.59,.59,.056,.52);
  driver.rotation.x=.286;
  const service=group(trim,'Крышка обслуживания',-.60,1.127,1.76);service.rotation.x=.286;
  box(service,'Крышка',0,.018,0,.52,.035,.39,shadow);
  for(const x of [-.215,0,.215])for(const z of [-.15,.15])
    cylinder(service,'Головка болта',V(x,.034,z),V(x,.048,z),.014,.014,steel,6);
  box(trim,'Смотровой колпак',.29,1.23,1.57,.23,.089,.14,shadow).rotation.x=.286;
  box(trim,'Крышка моторного люка',-.60,1.346,.40,.59,.038,1.29);
  for(let i=0;i<19;i++)box(trim,'Жалюзи',-.88,1.37,-.20+i*.066,.22,.03,.024,steel);
  for(const z of [-.72,-1.37]){
    rod(trim,'Выпускная труба',[-.84,1.37,z+.66],[-1.18,1.26,z],.047,steel);
    rod(trim,'Глушитель',[-1.18,1.26,z],[-1.18,1.26,z-.38],.086,shadow);
  }
  rod(trim,'Фара',[.88,1.31,1.12],[.88,1.31,1.25],.09,shadow);
  rod(trim,'Стекло фары',[.88,1.31,1.25],[.88,1.31,1.26],.075,0xcfc7a1);
  rod(trim,'Скатка брезента',[1.12,1.69,-1.34],[1.12,1.69,-.63],.109,0x8c8668);
  for(const z of [-1.23,-.77])rod(trim,'Ремень',[1.12,1.69,z],[1.12,1.69,z+.035],.115,0x544b3c);
  for(const x of [-.73,.73])for(const z of [-1.69,-.83]){
    rod(trim,'Поручень',[x,1.40,z],[x,1.48,z],.018);rod(trim,'Поручень',[x,1.48,z],[x,1.48,z+.14],.018);
    rod(trim,'Поручень',[x,1.48,z+.14],[x,1.4,z+.14],.018);
  }
  const tube=group(gun,'barrel');
  // The sleeve has a rounded trapezoidal end view, wider below the barrel.
  const profile=new T.Shape();
  profile.moveTo(-.132,-.216);
  profile.quadraticCurveTo(-.209,-.216,-.199,-.127);
  profile.lineTo(-.150,.097);
  profile.quadraticCurveTo(-.131,.218,0,.224);
  profile.quadraticCurveTo(.131,.218,.150,.097);
  profile.lineTo(.199,-.127);
  profile.quadraticCurveTo(.209,-.216,.132,-.216);
  profile.lineTo(-.132,-.216);
  const sleeve=new T.ExtrudeGeometry(profile,{
    depth:1.22,curveSegments:16,bevelEnabled:true,bevelSegments:3,bevelSize:.008,bevelThickness:.008
  });
  // The front lip leans back toward the top in the side elevation.
  const sleevePos=sleeve.attributes.position;
  for(let i=0;i<sleevePos.count;i++)
    sleevePos.setZ(i,sleevePos.getZ(i)*(1-.16*sleevePos.getY(i)/1.22));
  sleeve.computeVertexNormals();
  mesh(tube,sleeve,olive,'Кожух',0,0,-.35);
  const muzzle = new T.Mesh(barrelGeometry([
    [.80,.097],[2.18,.065],[2.18,.081],[2.24,.081],[2.24,.097],[MOUNT.muzzle,.096],
  ],.038,32),barrelMaterial(mat(olive)));
  muzzle.name='Ствол с дульным тормозом';
  tube.add(muzzle);
  for(const s of [-1,1])for(const z of [2.34,2.47])box(tube,'Окно дульного тормоза',s*.091,0,z,.012,.080,.083,0x292d27);
  // A quarter-circle in the YZ plane. Extruding this closed section also
  // supplies both cheeks and the rear face as part of the same moving mesh.
  const shieldProfile=new T.Shape();
  const {radius,z:centerZ,y:centerY,start,halfWidth} = SHIELD;
  // In section coordinates +X maps to -Z, +Y remains up.
  shieldProfile.moveTo(-centerZ-radius*Math.cos(start),centerY+radius*Math.sin(start));
  shieldProfile.absarc(-centerZ,centerY,radius,Math.PI-start,Math.PI-start-Math.PI/2,true);
  shieldProfile.lineTo(.585,.414);
  shieldProfile.lineTo(.295,-.39);
  shieldProfile.closePath();
  const shieldGeo=new T.ExtrudeGeometry(shieldProfile,{
    depth:2*halfWidth,curveSegments:32,bevelEnabled:true,bevelSize:.006,bevelThickness:.006,bevelSegments:2
  });
  shieldGeo.translate(0,0,-halfWidth);shieldGeo.rotateY(Math.PI/2);
  const shield=mesh(gun,shieldGeo,olive,'Подвижный щит');
  shield.userData={zone:'mantlet'};armor.push(shield);
  const breech=module(gun,'Казённая часть','Орудийная установка',true);
  box(breech,'Казённик',0,0,-.68,.30,.29,.68,shadow);
  box(breech,'Затыльник',0,.02,-1.03,.32,.26,.09,steel);
  const pedestal=module(hull,'Тумба установки','Орудийная установка',true,.24,1.06,-.67);
  cylinder(pedestal,'Стойка',V(0,-.08,0),V(0,.47,0),.225,.145,shadow);
  for(const s of [-1,1])rod(pedestal,'Щека',[s*.17,.30,0],[s*.17,.65,.30],.06,olive);
  const sight=module(gun,'Прицел','Оптика',true,.24,.10,-.45);
  rod(sight,'Тубус',[0,0,0],[0,.17,.035],.044);
  const grip=module(gun,'Маховик','Орудийная установка',true,.255,-.10,-.66);
  const hand=mesh(grip,new T.TorusGeometry(.108,.014,8,30),steel,'Обод');hand.rotation.y=Math.PI/2;
  for(let i=0;i<3;i++){const a=i*2*Math.PI/3;rod(grip,'Спица',[0,0,0],[0,.105*Math.cos(a),.105*Math.sin(a)],.009);}
  const engine=module(hull,'Силовой агрегат ГАЗ-203','Силовая установка',false,-.52,.86,.46);
  for(const z of [-.38,.39]){
    box(engine,'Блок двигателя',0,0,z,.42,.42,.68,0x737d72);
    box(engine,'Крышка блока',0,.23,z,.35,.08,.67,0x939c8c);
  }
  function unit(n,cat,x,y,z,w,h,d,c,out=false,p=hull){
    const g=module(p,n,cat,out,x,y,z);box(g,n,0,0,0,w,h,d,c);return g;
  }
  unit('Коробка передач','Трансмиссия',0,.84,1.70,.64,.30,.39,0x897866);
  const radiator=unit('Радиатор','Охлаждение',-.85,.92,.47,.13,.44,.85,0x618684);
  for(let i=0;i<11;i++)box(radiator,'Ребро',0,0,-.37+i*.073,.15,.41,.016,0x93a29a);
  unit('Панель водителя','Управление',.38,1.04,1.37,.34,.15,.09,0x61767c);
  unit('Радиостанция','Связь',.80,1.31,-1.06,.23,.24,.30,0x555e4d,true);
  function storage(id,color,out=false) {
    const spec=SU76_SPEC.modules.find(m=>m.id===id);
    const [,w,h,d,x,y,z]=spec.shapes[0];
    return unit(spec.name,'Снабжение',x,y,z,w,h,d,color,out);
  }
  const store=storage('ammo1',0x928263,true);
  storage('ammo2',0x928263);
  storage('ammo4',0x928263);
  for(let i=0;i<7;i++)box(store,'Разделитель',0,.16,-.32+i*.104,.34,.035,.018,shadow);
  storage('fuel1',0x778263);
  const crewStations=[];
  // Seated silhouettes, oriented towards the front or the centre of the compartment.
  function seated(id,role,x,y,z,heading,color,scale=1){
    const person=group(crewLayer,role,x,y,z);
    person.rotation.y=heading;person.scale.setScalar(scale);
    person.userData.crewId=id;
    crewStations.push(person);
    const sphere=geo('figure',()=>new T.SphereGeometry(1,16,12));
    function oval(name,x,y,z,rx,ry,rz,c=color){
      const part=mesh(person,sphere,c,name,x,y,z);
      part.scale.set(rx,ry,rz);
      return part;
    }
    oval('Корпус',0,.32,0,.178,.254,.115).rotation.x=.09;
    oval('Таз',0,.10,-.015,.155,.11,.114);
    oval('Голова',0,.646,.033,.102,.132,.104,0xc0a488);
    oval('Шлемофон',0,.699,.017,.11,.099,.112,0x57554e);
    for(const s of [-1,1]){
      oval('Наушник',s*.099,.65,.017,.023,.058,.045,0x484944);
      const hip=[s*.09,.10,0],knee=[s*.12,.085,.27],ankle=[s*.12,-.15,.33];
      rod(person,'Бедро',hip,knee,.077,color);
      rod(person,'Голень',knee,ankle,.054,color);
      oval('Сапог',ankle[0],-.151,.366,.057,.048,.101,0x464942);
      const shoulder=[s*.14,.45,.014],elbow=[s*.203,.25,.086],wrist=[s*.125,.26,.24];
      rod(person,'Плечо',shoulder,elbow,.057,color);
      rod(person,'Предплечье',elbow,wrist,.043,color);
      oval('Кисть',wrist[0],wrist[1],.252,.043,.036,.053,0xc0a488);
    }
    person.traverse(part => { if (part.isMesh) part.userData.crewId=id; });
  }
  for (const seat of CREW) seated(seat.id,seat.name,...seat.pos,seat.heading,seat.color,seat.scale);
  for(const person of crewStations.slice(1)){
    const {x,z}=person.position;
    box(fittings,'Откидное сиденье',x,1.16,z,.33,.062,.25,0x4e4d3e).rotation.y=person.rotation.y;
  }

  for (const s of [-1,1]) {
    const side=group(hull,s===1 ? 'Ходовая · слева' : 'Ходовая · справа',s*TRACK.x,0,0);
    [...stations,...RETURN].forEach(({z,y,r},i) => {
      const road=i>0 && i<=ROAD.z.length;
      const title=road ? 'Опорный каток '+(7-i) : i===0 ? 'Ленивец' : i===7 ? 'Ведущая звёздочка' : 'Поддерживающий ролик';
      const index = road ? i-1 : i===0 ? ROAD.z.length : i;
      const wheel=group(side,`wheel:${s}:${index}`,0,y,z);
      wheel.userData={title,side:s,radius:r};
      wheels.push(wheel);
      const pivot=[-s*.30,road ? y+.18 : y,road ? z+.12 : z];
      const arm=rod(side,'Рычаг подвески',pivot,[0,y,z],road ? .065 : .049,shadow);
      if (road) arm.userData.suspensionArm={wheel:wheel.name,pivotY:pivot[1],pivotZ:pivot[2],
        dx:-pivot[0],length:arm.scale.y};
      const disc=(n,rad,a,b,c)=>cylinder(wheel,n,V(s*a,0,0),V(s*b,0,0),rad,rad,c);
      disc('Обод',r,-.105,.105,i===7?steel:rubber);disc('Диск',r*.86,-.112,.117,olive);
      disc('Штамповка',r*.70,.117,.126,shadow);disc('Ступица',r*.31,.124,.154,olive);disc('Колпак',r*.17,.152,.16,steel);
      if(i<=7)for(let j=0;j<(i===7?14:6);j++){
        const a=2*Math.PI*j/(i===7?14:6),radius=i===7?r:r*.48;
        const m=box(wheel,i===7?'Зуб венца':'Болт',i===7?0:s*.13,radius*Math.cos(a),radius*Math.sin(a),
          i===7?.175:.013,i===7?.048:.024,i===7?.045:.023,i===7?steel:olive);
        m.rotation.x=a;
      }
    });
    const links=new T.InstancedMesh(new T.BoxGeometry(TRACK.width,.027,linkPitch*.97),mat(steel),linkCount);
    const ribs=new T.InstancedMesh(new T.BoxGeometry(.294,.048,.027),mat(0x56544b),linkCount);
    for (const [belt,suffix] of [[links,''],[ribs,'_ribs']]) {
      belt.name=(s===1 ? 'track_L' : 'track_R')+suffix;
      belt.userData.side=s;
      hull.add(belt);
      tracks.push(belt);
      layoutTrack(belt,0);
    }
  }
  function setMode(mode) {
    const inside=mode==='modules';
    crewLayer.visible=inside;
    shell.visible=trim.visible=fittings.visible=tube.visible=shield.visible=!inside;
    for (const part of modules) part.visible=inside || visibleOutside.has(part);
  }
  setMode('exterior');
  return {root,hull,turret,gun,frames:{hull,gun,tube}, armor, modules, crew:crewStations, wheels, tracks, zones:[],setMode,
    battleHidden:modules.filter(part=>!visibleOutside.has(part))};
}
