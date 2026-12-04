import * as T from 'three';

import { H, GUN_MOUNT, ROAD, REAR, FRONT, TRACK } from '../../data/models/BT7Spec.js';
import { createTrackBelt } from './TrackBelt.js';
import { barrelGeometry, barrelMaterial } from './Barrel.js';
import { mergeGeometries } from './KV1Model.js';

const stations = [REAR, ...[...ROAD.z].reverse().map(z => ({ z, y: ROAD.y, r: ROAD.r })), FRONT];
const rim = wheel => ({ ...wheel, r: wheel.r + 0.018 });
const { linkCount, linkPitch, layoutTrack } = createTrackBelt(rim(REAR), rim(FRONT), rim(ROAD), ROAD.z, TRACK);
export { layoutTrack };

// Metres, +Z forward, +Y up, +X left. Dimensions of details are visual estimates.
export function createBT7(options = {}) {
  const root = new T.Group(), wheels = [], tracks = [], armor = [], modules = [], crew = [];
  root.name = 'BT-7 • 1935';
  function group(parent, name, x=0, y=0, z=0) {
    const obj = new T.Group(); obj.name=name; obj.position.set(x,y,z); parent.add(obj); return obj;
  }
  const hull=group(root,'hull'), shell=group(hull,'Кузов'), turret=group(hull,'turret',0,H.roof,H.turretZ);
  const tower=group(turret,'Обшивка башни'), gun=group(turret,'gun',0,GUN_MOUNT.up,GUN_MOUNT.forward);
  const green=0x53603d, edge=0x434d36, metal=0x484742, rubber=0x292925;
  const materials=new Map();
  if (options.paint) materials.set(green, options.paint);
  if (options.paintDark) materials.set(edge, options.paintDark);
  function paint(color) {
    if (!materials.has(color)) materials.set(color,new T.MeshStandardMaterial({color,roughness:.83,side:T.DoubleSide}));
    return materials.get(color);
  }
  function mesh(p,g,c,x,y,z,name) {
    const obj=new T.Mesh(g,paint(c)); obj.position.set(x,y,z); obj.name=name; p.add(obj); return obj;
  }
  const box=(p,w,h,d,c,x,y,z,n)=>mesh(p,new T.BoxGeometry(w,h,d),c,x,y,z,n);
  const cyl=(p,r,s,h,c,x,y,z,n)=>mesh(p,new T.CylinderGeometry(r,s,h,48),c,x,y,z,n);
  function panel(p,points,name) {
    const positions=[];
    for(let i=1;i<points.length-1;i++) positions.push(...points[0],...points[i],...points[i+1]);
    const g=new T.BufferGeometry(); g.setAttribute('position',new T.Float32BufferAttribute(positions,3)); g.computeVertexNormals();
    const normal = g.attributes.normal;
    const nx = Math.abs(normal.getX(0)), ny = Math.abs(normal.getY(0)), nz = Math.abs(normal.getZ(0));
    const uv = [];
    for (let i = 0; i < positions.length; i += 3) {
      const [x,y,z] = positions.slice(i, i + 3);
      uv.push((nx > nz ? z : x) * 0.4, (ny > Math.max(nx,nz) ? z : y) * 0.4);
    }
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    const obj=mesh(p,g,green,0,0,0,name); armor.push(obj); return obj;
  }
  // Successive transverse frames narrow toward the driver's nose.
  const frames=[[-2.78,.74,.72,1.13],[-2.46,.86,.43,1.48],[-.65,.88,.40,1.57],[1.04,.86,.40,1.57],[1.68,.64,.41,1.29],[2.78,.30,.68,.80]];
  const ring=([z,w,b,t])=>[[-w,b,z],[w,b,z],[w,t,z],[-w,t,z]];
  panel(shell,ring(frames[0]).reverse(),'Корма');
  frames.slice(1).forEach((frame,i)=>{
    const a=ring(frames[i]), b=ring(frame);
    ['Днище','Левый борт',i>=3?'Нос':'Настил','Правый борт'].forEach((name,j)=>{
      const k=(j+1)%4; panel(shell,[a[j],a[k],b[k],b[j]],name);
    });
  });
  panel(shell,ring(frames.at(-1)),'Нос');
  // Body width excluding the frame aerial: roughly 0.60 of the fender span
  // on the 1935 four-view sheet (bronetehnika.narod.ru/bt7/bt7_58.gif).
  const widthFactor=.85;
  cyl(tower,.75*widthFactor,.75*widthFactor,.08,edge,0,.03,0,'Погон');
  // Four tangent cubic arcs form one continuous outline, including the bustle.
  const outline=new T.Shape();
  outline.moveTo(0,-.805);
  outline.bezierCurveTo(.445,-.805,.805,-.445,.805,0);
  outline.bezierCurveTo(.805,.30,.67,.51,.53,.73);
  outline.bezierCurveTo(.39,.95,.37,1.03,0,1.03);
  outline.bezierCurveTo(-.37,1.03,-.39,.95,-.53,.73);
  outline.bezierCurveTo(-.67,.51,-.805,.30,-.805,0);
  outline.bezierCurveTo(-.805,-.445,-.445,-.805,0,-.805);
  const skin=new T.ExtrudeGeometry(outline,{depth:.582,bevelEnabled:true,bevelSegments:3,bevelThickness:.014,bevelSize:.014,curveSegments:20});
  skin.rotateX(-Math.PI/2);
  skin.scale(widthFactor,1,1);
  const wall=mesh(tower,skin,green,0,.08,0,'Башня с кормовой нишей'); armor.push(wall);
  for(const s of [-1,1]){
    box(tower,.52*widthFactor,.048,.59,edge,s*.295*widthFactor,.701,-.04,'Створка люка');
    box(tower,.18,.035,.043,metal,s*.31*widthFactor,.738,-.13,'Ручка');
    box(tower,.032,.078,.22,edge,s*.805*widthFactor,.47,.01,'Смотровой прибор');
    box(shell,.34,.06,4.76,green,s*.97,1.21,-.16,'Надгусеничная полка');
    box(shell,.25,.19,.82,edge,s*.97,1.325,-.46,'Инструментальный ящик');
    const light=cyl(shell,.104,.115,.14,edge,s*.73,1.405,1.39,'Фара'); light.rotation.x=Math.PI/2;
    const lens=cyl(shell,.086,.086,.012,0xc0b997,s*.73,1.405,1.467,'Стекло'); lens.rotation.x=Math.PI/2;
  }
  const hatch=box(shell,.60,.075,.53,edge,0,1.445,1.39,'Люк водителя'); hatch.rotation.x=.413;
  box(shell,.31,.05,.06,metal,0,1.56,1.27,'Смотровая щель');
  for(let i=0;i<13;i++) box(shell,1.12,.038,.045,edge,0,1.535+(i*.003),-1.95+i*.084,'Жалюзи');
  for(const s of [-1,1]){
    const pipe=cyl(shell,.068,.078,.42,metal,s*.36,1.45,-2.43,'Выхлоп'); pipe.rotation.x=-1.05;
  }
  const mantlet=box(gun,.75,.42,.20,edge,0,0,.075,'Маска');
  const breech=component(gun,'Казённик орудия','weapon',0,0,-.17);
  box(breech,.21,.23,.47,0x758080,0,0,0,'Корпус казённика');
  box(breech,.235,.21,.08,0x53666a,0,0,-.22,'Торец');
  const barrel = new T.Mesh(barrelGeometry([[.135,.12],[.565,.099],[.565,.068],[GUN_MOUNT.muzzle,.044]],.0225), barrelMaterial(paint(green)));
  barrel.name = 'barrel'; barrel.userData.recoil = true; gun.add(barrel);
  const dtBarrel = new T.Mesh(barrelGeometry([[.13,.031],[.37,.024]],.005), barrelMaterial(paint(metal)));
  dtBarrel.name = 'Спаренный ДТ'; dtBarrel.position.x = -.25; gun.add(dtBarrel);
  for(const s of [-1,1]){
    const side=group(hull,'Ходовая',s*TRACK.x,0,0);
    side.userData={category:'Колёсно-гусеничный движитель',title:'Ходовая · '+(s===1?'левый борт':'правый борт')};
    stations.forEach(({z,y,r},i)=>{
      const title=i===0?'Ведущее колесо':i===5?'Ленивец':'Опорный каток '+i;
      const roadWheel = i > 0 && i < stations.length - 1;
      const index = roadWheel ? i - 1 : ROAD.z.length + Number(i > 0);
      const wheel = group(side, `wheel:${s}:${index}`, 0, y, z);
      wheel.userData = { title, side: s, radius: r };
      wheels.push(wheel);
      // The inner end is inset into the hull at the mounting height, including the tapered nose.
      const innerX=i===5?.34:i===4?.57:.70;
      const mountY=i===0||i===5?y:y+.18;
      const from=new T.Vector3((innerX-TRACK.x)*s,mountY,z);
      const to=new T.Vector3(0,y,z);
      const arm=cyl(side,.082,.10,from.distanceTo(to),edge,0,0,0,'Кронштейн · '+title);
      if (roadWheel) arm.userData.suspensionArm = { wheel: wheel.name, pivotY: from.y, pivotZ: from.z, dx: to.x - from.x, length: from.distanceTo(to) };
      arm.position.addVectors(from,to).multiplyScalar(.5);
      arm.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),to.clone().sub(from).normalize());
      box(side,.095,.20,.22,green,from.x,from.y,from.z,'Опора · '+title);
      const disc=(rad,width,color,x)=>{
        const v=cyl(wheel,rad,rad,width,color,x,0,0,'Диск'); v.rotation.z=Math.PI/2; return v;
      };
      disc(r,.235,i===0?metal:rubber,0);
      disc(r*.82,.255,green,0); disc(r*.52,.272,edge,0); disc(r*.29,.30,green,0);
      const bolts = [];
      for(let j=0;j<8;j++){
        const a=j*Math.PI/4;
        const bolt = new T.CylinderGeometry(.019,.019,.018,6).rotateZ(Math.PI/2);
        bolts.push(bolt.translate(s*.14, r*.62*Math.cos(a), r*.62*Math.sin(a)));
      }
      mesh(wheel,mergeGeometries(bolts),metal,0,0,0,'Болты');
    });
    const belt = new T.InstancedMesh(new T.BoxGeometry(TRACK.width,.033,linkPitch*.965),paint(metal),linkCount);
    belt.name = s > 0 ? 'track_L' : 'track_R';
    belt.userData.side = s;
    hull.add(belt); tracks.push(belt); layoutTrack(belt,0);
  }
  const engine=group(hull,'Двигатель М-17Т',0,.89,-1.58);
  box(engine,.62,.34,1.18,metal,0,-.08,0,'Картер');
  for(const s of [-1,1]) box(engine,.22,.33,1.10,0xa27049,s*.225,.15,0,'Блок цилиндров').rotation.z=-s*.42;
  modules.push(engine);
  function component(parent,name,cat,x,y,z) {
    const obj=group(parent,name,x,y,z);
    obj.userData={cat,placement:'estimate'}; modules.push(obj); return obj;
  }
  engine.userData={cat:'engine',placement:'estimate'};
  const transmission=component(hull,'Коробка передач','transmission',0,.85,-2.36);
  box(transmission,.52,.30,.34,0x89725e,0,0,0,'Картер');
  for(const s of [-1,1]){
    const suffix=s===1?' · слева':' · справа';
    const cooler=component(hull,'Радиатор'+suffix,'cooling',s*.53,1.06,-1.64);
    box(cooler,.14,.42,.90,0x4f8586,0,0,0,'Сердцевина');
    for(let i=0;i<9;i++) box(cooler,.157,.39,.023,0x719b98,0,0,-.36+.09*i,'Секция');
    const drive=component(hull,'Бортовая передача'+suffix,'transmission',s*.53,.82,-2.42);
    cyl(drive,.13,.13,.52,0x907658,0,0,0,'Корпус передачи').rotation.z=Math.PI/2;
    for(let i=1;i<=4;i++){
      const spring=component(hull,'Подвеска катка '+i+suffix,'suspension',s*(i===4?.54:.72),.87,stations[i].z);
      cyl(spring,.066,.066,.54,0x667885,0,0,0,'Направляющая');
      for(let j=0;j<7;j++) cyl(spring,.082,.082,.031,0x98a3a2,0,j*.06-.18,0,'Виток');
    }
  }
  const controls=component(hull,'Пост управления','controls',0,.98,1.78);
  const traverse=component(turret,'Механизм поворота башни','turret',0,0,0);
  const race=mesh(traverse,new T.TorusGeometry(.644*widthFactor,.037,10,64),0xb59965,0,-.025,0,'Кольцо');
  race.rotation.x=Math.PI/2;
  box(traverse,.16,.12,.19,0x8e794f,.56*widthFactor,.05,-.16,'Кожух привода');
  // Representative inventory volumes for the game, not a reconstruction of stowage.
  for(const s of [-1,1]){
    const rack=component(hull,'Боеукладка '+(s===1?'А':'Б'),'ammo',s*.33,.79,.19);
    rack.userData.placement='symbolic';
    box(rack,.24,.21,.38,0xa7834f,0,0,0,'Кассета');
    for(let i=0;i<3;i++) box(rack,.22,.025,.02,0xcbae76,0,.115,i*.09-.09,'Перемычка');
    const tank=component(hull,'Топливный бак '+(s===1?'А':'Б'),'fuel',s*.37,.82,-.63);
    tank.userData.placement='symbolic';
    box(tank,.24,.27,.39,0x73865c,0,0,0,'Ёмкость');
    cyl(tank,.046,.046,.028,edge,0,.146,.11,'Крышка');
  }
  box(controls,.31,.16,.09,0x677d83,0,0,0,'Панель приборов');
  for(const s of [-1,1]) cyl(controls,.018,.018,.28,metal,s*.20,-.06,-.12,'Рычаг');
  const fan=component(hull,'Вентилятор','cooling',0,1.22,-2.23);
  cyl(fan,.24,.24,.05,metal,0,0,0,'Ступица');
  for(let i=0;i<3;i++) box(fan,.43,.028,.055,0x80a09d,0,.038,0,'Лопасти').rotation.y=i*Math.PI/3;
  for(const s of [-1,1]){
    const sight=component(turret,'Смотровой прибор'+(s===1?' · слева':' · справа'),'optics',s*.64*widthFactor,.46,.02);
    box(sight,.22,.11,.14,0x647f82,0,0,0,'Оптика');
  }
  function person(p,name,color,x,y,z){
    const g=group(p,name,x,y,z); crew.push(g);
    cyl(g,.14,.18,.34,color,0,0,0,'Корпус');
    mesh(g,new T.SphereGeometry(.115,20,16),0xc19d78,0,.27,0,'Голова');
  }
  person(hull,'Механик-водитель',0x3f6fd8,0,1.03,1.37);
  person(turret,'Командир-наводчик',0xd8413a,.31,.04,0); person(turret,'Заряжающий',0x2fae8f,-.31,.04,0);
  for (const [groups, key] of [[modules,'moduleId'],[crew,'crewId']]) {
    for (const g of groups) g.traverse(o => { if (o.isMesh) o.userData[key] = g.name; });
  }
  function setMode(mode) {
    const inside = mode === 'modules';
    shell.visible = tower.visible = barrel.visible = dtBarrel.visible = mantlet.visible = !inside;
    for (const group of [...modules, ...crew]) group.visible = inside;
  }
  setMode('exterior');
  return { root, hull, turret, gun, wheels, tracks, armor, modules, crew, zones: [], setMode };
}
