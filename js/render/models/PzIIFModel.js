import * as T from 'three';
import { GERMAN_MODELS } from '../../data/models/GermanDimensions.js';
import { barrelGeometry, barrelMaterial } from './Barrel.js';
import { createTrackBelt } from './TrackBelt.js';
import { mergeGeometries } from './KV1Model.js';

const dims = GERMAN_MODELS.pz2f;
const { track, road: roadWheels, idler, sprocket, returns: rollers } = dims.gear;
const rimPath = wheel => ({...wheel,r:wheel.r+.019});
const {linkCount,linkPitch,layoutTrack} = createTrackBelt(
  rimPath(idler),rimPath(sprocket),rimPath(roadWheels),[...roadWheels.z].reverse(),track,1,rollers.map(rimPath),
);
export { layoutTrack };

// Model coordinates in metres. +Z forward, +X vehicle left.
const gray=0x485058, light=0x5a6269, dark=0x32373b, seam=0x3a4147, rubber=0x27292a;
const steel=0x525457, trackMetal=0x625c51, interior=0x777b6a;
const X=new T.Vector3(1,0,0), Y=new T.Vector3(0,1,0);
const TAU=2*Math.PI;

export function createPzIIF(){
  const materialCache=new Map(), geometries=new Map();
  const armor=[],modules=[],crewStations=[],wheels=[],tracks=[];
  const root=new T.Group();root.name='Pz. Kpfw. II Ausf. F';
  const group=(parent,name,x=0,y=0,z=0)=>{
    const g=new T.Group();g.name=name;g.position.set(x,y,z);parent.add(g);return g;
  };
  const hull=group(root,'hull'),shell=group(hull,'Бронекорпус'),trim=group(hull,'Наружное оснащение');
  const floor=group(hull,'Элементы интерьера');
  const turretWidthScale=dims.turret.scaleX;
  const turret=group(hull,'turret',dims.turret.x,dims.turret.y,dims.turret.z);
  turret.scale.x=turretWidthScale;
  const turretShell=group(turret,'Обшивка башни'), turretTrim=group(turret,'Оснащение башни');
  const gun=group(turret,'gun',0,0.292,dims.gun.z);
  const crewHull=group(hull,'Экипаж · корпус'),crewTurret=group(turret,'Экипаж · башня');
  const v=(x,y,z)=>new T.Vector3(x,y,z);
  function geometry(key,build){
    if(!geometries.has(key))geometries.set(key,build());
    return geometries.get(key);
  }
  function material(color){
    if(!materialCache.has(color))materialCache.set(color,new T.MeshStandardMaterial({color,roughness:.83,side:T.DoubleSide}));
    return materialCache.get(color);
  }
  const ghost=new T.MeshStandardMaterial({color:0x8597a2,transparent:true,opacity:.14,depthWrite:false,side:T.DoubleSide,forceSinglePass:true});
  function mesh(parent,name,geo,color,x=0,y=0,z=0){
    const part=new T.Mesh(geo,material(color));
    part.name=name;part.position.set(x,y,z);parent.add(part);return part;
  }
  const cube=geometry('box',()=>new T.BoxGeometry());
  function box(p,n,x,y,z,w,h,d,c=gray){
    const part=mesh(p,n,cube,c,x,y,z);part.scale.set(w,h,d);return part;
  }
  function oval(p,n,x,y,z,w,h,d,c){
    const part=mesh(p,n,geometry('sphere',()=>new T.SphereGeometry(1,20,12)),c,x,y,z);
    part.scale.set(w,h,d);return part;
  }
  function pipe(p,n,a,b,r,c=steel,rt=r,sides=24){
    const start=v(...a), delta=v(...b).sub(start);
    const geo=geometry(['cyl',r,rt,sides].join(','),()=>new T.CylinderGeometry(rt,r,1,sides));
    const part=mesh(p,n,geo,c);
    part.position.copy(start).addScaledVector(delta,.5);part.scale.y=delta.length();
    part.quaternion.setFromUnitVectors(Y,delta.normalize());return part;
  }
  function ring(p,n,x,y,z,r,t,c,norm=Y){
    const part=mesh(p,n,geometry(['torus',r,t].join(','),()=>new T.TorusGeometry(r,t,8,40)),c,x,y,z);
    part.quaternion.setFromUnitVectors(v(0,0,1),norm);return part;
  }
  function surface(p,name,pts,color,zone,thickness=.012){
    const vertices=pts.map(q=>v(...q));
    const normal=vertices[1].clone().sub(vertices[0]).cross(vertices[2].clone().sub(vertices[0])).normalize();
    const outer=vertices.map(q=>q.clone().addScaledVector(normal,thickness/2));
    const inner=vertices.map(q=>q.clone().addScaledVector(normal,-thickness/2));
    const xyz=[];
    const tri=(a,b,c)=>xyz.push(...a.toArray(),...b.toArray(),...c.toArray());
    for(let i=1;i<pts.length-1;i++){tri(outer[0],outer[i],outer[i+1]);tri(inner[0],inner[i+1],inner[i]);}
    for(let i=0;i<pts.length;i++){
      const j=(i+1)%pts.length;tri(outer[i],inner[i],inner[j]);tri(outer[i],inner[j],outer[j]);
    }
    const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3));geo.computeVertexNormals();
    const part=mesh(p,name,geo,color);
    if(zone){part.userData={zone,base:color};armor.push(part);}
    return part;
  }
  function module(parent,name,category,x=0,y=0,z=0){
    const part=group(parent,name,x,y,z);part.userData={category,placement:'schematic'};modules.push(part);return part;
  }

  const profile=[[-2.27,.56,.83],[-1.92,.36,.86],[1.74,.36,.86],[2.18,.41,.85],[2.28,.92,.80],[1.37,1.26,.86],[-2.06,1.09,.86]];
  const hullPoint=(s,i)=>[s*profile[i][2],profile[i][1],profile[i][0]];
  for(const s of [-1,1])surface(shell,s===1?'Левый борт ванны':'Правый борт ванны',profile.map((_,i)=>hullPoint(s,i)),gray,'Борта корпуса');
  for(const [i,j,n,c,z] of [
    [0,1,'Нижний кормовой скос',dark,'Корма корпуса'],[1,2,'Днище',dark,'Крыша и днище корпуса'],
    [2,3,'Нижний подгиб носа',dark,'Лоб корпуса'],[3,4,'Носовая плита',gray,'Лоб корпуса'],
    [4,5,'Верхний наклонный лист',light,'Лоб корпуса'],[5,6,'Настил корпуса',gray,'Крыша и днище корпуса'],
    [6,0,'Кормовая плита',gray,'Корма корпуса']
  ])surface(shell,n,[hullPoint(-1,i),hullPoint(1,i),hullPoint(1,j),hullPoint(-1,j)],c,z);

  const upperBottom=[[-.85,1.25,1.38],[.85,1.25,1.38],[.85,1.15,-.90],[-.85,1.15,-.90]];
  const upperTop=[[-.77,1.39,1.19],[.77,1.39,1.19],[.77,1.39,-.78],[-.77,1.39,-.78]];
  for(const [i,n,z] of [[0,'Спрямлённый лоб надстройки','Лоб корпуса'],[1,'Левый борт надстройки','Борта корпуса'],
    [2,'Задний лист надстройки','Корма корпуса'],[3,'Правый борт надстройки','Борта корпуса']]){
    const j=(i+1)%4;
    surface(shell,n,[upperBottom[i],upperBottom[j],upperTop[j],upperTop[i]],gray,z);
  }
  surface(shell,'Крыша боевого отделения',upperTop,light,'Крыша и днище корпуса');

  const bayFront=-.77,bayRear=profile[6][0],deckSplit=-.06;
  const bayFraction=z=>(z-bayRear)/(bayFront-bayRear);
  const engineDeckY=z=>T.MathUtils.lerp(1.13,1.36,bayFraction(z));
  const serviceDeckY=z=>T.MathUtils.lerp(1.105,1.26,bayFraction(z));
  const hullDeckY=z=>profile[6][1]+(z-bayRear)*(profile[5][1]-profile[6][1])/(profile[5][0]-bayRear);
  const deckX=z=>T.MathUtils.lerp(.856,.815,bayFraction(z));
  function bayDeck(side,name,roofY){
    const outerFront=[side*deckX(bayFront),roofY(bayFront),bayFront];
    const outerRear=[side*deckX(bayRear),roofY(bayRear),bayRear];
    const innerFront=[deckSplit,roofY(bayFront),bayFront];
    const innerRear=[deckSplit,roofY(bayRear),bayRear];
    const below=([x,y,z])=>[x,hullDeckY(z)-.004,z];
    surface(shell,name,[outerFront,outerRear,innerRear,innerFront],gray,'Крыша и днище корпуса');
    surface(shell,'Боковой лист моторного отделения',[
      below(outerFront),below(outerRear),outerRear,outerFront
    ],gray,'Борта корпуса');
    surface(shell,'Кормовой лист моторного настила',[
      below(outerRear),below(innerRear),innerRear,outerRear
    ],gray,'Корма корпуса');
    surface(shell,'Передняя стенка моторного настила',[
      below(outerFront),below(innerFront),innerFront,outerFront
    ],gray,'Крыша и днище корпуса');
  }
  bayDeck(-1,'Крышка моторного отделения',engineDeckY);
  bayDeck(1,'Кормовой настил',serviceDeckY);
  surface(shell,'Стенка уступа моторного настила',[
    [deckSplit,serviceDeckY(bayFront),bayFront],[deckSplit,serviceDeckY(bayRear),bayRear],
    [deckSplit,engineDeckY(bayRear),bayRear],[deckSplit,engineDeckY(bayFront),bayFront]
  ],gray,'Крыша и днище корпуса');
  const engineDeckAngle=-Math.atan2(engineDeckY(bayFront)-engineDeckY(bayRear),bayFront-bayRear);
  for(const z of [-1.32,-1.81]){
    box(trim,'Рамка вентиляционной решётки',-.40,engineDeckY(z)+.016,z,.54,.035,.30,dark).rotation.x=engineDeckAngle;
    for(let i=0;i<11;i++)box(trim,'Ламель',-.635+i*.047,engineDeckY(z)+.038,z,.018,.022,.275,light).rotation.x=engineDeckAngle;
  }
  const hatch=box(trim,'Люк в наклонном листе',.31,1.102,1.87,.54,.025,.53,gray);hatch.rotation.x=.357;
  const rearHatchZ=-1.21;
  const rearHatch=box(trim,'Люк за надстройкой',.43,serviceDeckY(rearHatchZ)+.019,rearHatchZ,.53,.041,.54,light);
  rearHatch.rotation.x=-Math.atan2(serviceDeckY(bayFront)-serviceDeckY(bayRear),bayFront-bayRear);
  for(const x of [-.28,.06,.32])box(trim,'Петля люка',x+.19,1.21,1.60,.075,.038,.060,seam);
  function visor(p,name,x,y,z,w,h,s=1){
    const g=group(p,name,x,y,z);
    box(g,'Основание',0,0,0,w,h,.033,light);
    const lid=box(g,name,0,.012,s*.025,w*.92,h*.53,.046,gray);lid.rotation.x=s*.22;
    for(const u of [-1,1])pipe(g,'Крепёж',[u*w*.37,-h*.30,0],[u*w*.37,-h*.30,s*.023],.014,dark,.014,8);
    return g;
  }
  visor(trim,'Смотровой прибор водителя',.39,1.298,1.335,.49,.126);
  visor(trim,'Ложный смотровой блок',-.37,1.298,1.335,.44,.126);
  for(const s of [-1,1]){
    visor(trim,'Бортовой смотровой блок',s*.840,1.293,.99,.24,.11).rotation.y=s*Math.PI/2;
    for(const z of [1.58,2.15]){
      const hook=ring(trim,'Буксирная серьга',s*.64,z>2?.93:1.20,z,.043,.018,dark,X);
      hook.rotation.z=Math.PI/2;
    }
    const x=s*.966;
    const fenderStations=[[-2.37,.89],[-1.94,1.10],[1.84,1.13],[2.30,.96]];
    for(let i=0;i<fenderStations.length-1;i++){
      const [z,y]=fenderStations[i],[z2,y2]=fenderStations[i+1];
      surface(trim,'Надгусеничная полка',[[x-.16,y,z],[x+.16,y,z],[x+.16,y2,z2],[x-.16,y2,z2]],gray,null,.025);
      if(i!==1){
        for(let k=0;k<8;k++){
          const t=(k+.5)/8;
          box(trim,'Рифление крыла',x,T.MathUtils.lerp(y,y2,t)+.014,T.MathUtils.lerp(z,z2,t),.293,.013,.014,light);
        }
      }
    }
    for(const z of [-1.73,-.76,.35,1.49])
      surface(trim,'Кронштейн крыла',[[s*.84,1.09,z],[s*1.08,1.09,z],[s*.84,.93,z]],seam);
    pipe(trim,'Корпус фары',[s*.98,1.207,1.66],[s*.98,1.207,1.76],.070,dark);
    pipe(trim,'Стекло фары',[s*.98,1.207,1.758],[s*.98,1.207,1.770],.058,0xaba99b);
    box(trim,'Щель светомаскировки',s*.98,1.22,1.772,.096,.017,.013,dark);
  }
  function toolBox(x,z,length){
    box(trim,'Бортовой ящик',x,1.205,z,.272,.195,length,gray);
    box(trim,'Крышка ящика',x,1.312,z,.286,.029,length+.018,light);
    for(const u of [-.28,.28]){
      box(trim,'Скоба',x+Math.sign(x)*.141,1.271,z+u*length,.025,.068,.042,dark);
      box(trim,'Защёлка',x+Math.sign(x)*.153,1.263,z+u*length,.022,.042,.024,steel);
    }
  }
  toolBox(.97,-1.52,.76);toolBox(-.97,-.51,.81);toolBox(-.97,-1.64,.61);
  for(const x of [.86,1.069])box(trim,'Ложе антенны',x,1.161,.39,.027,.042,1.35,0x4d453b);
  pipe(trim,'Основание антенны',[.86,1.133,-.75],[.86,1.235,-.75],.048,dark);
  pipe(trim,'Антенна',[.86,1.231,-.75],[.85,2.98,-.89],.009,dark,.004,10);
  pipe(trim,'Лопата',[1.013,1.165,.14],[1.013,1.173,.90],.021,0x605243,.021,10);
  box(trim,'Полотно лопаты',1.013,1.166,.99,.119,.023,.20,dark);
  pipe(trim,'Глушитель',[-.56,.91,-2.22],[.53,.91,-2.22],.122,0x64544a);
  pipe(trim,'Кожух глушителя',[-.43,.91,-2.22],[.40,.91,-2.22],.134,seam);
  for(let i=0;i<6;i++)for(let j=0;j<13;j++){
    const a=.98+ i*.39;
    pipe(trim,'Перфорация глушителя',[-.39+j*.061,.91+.131*Math.cos(a),-2.22-.131*Math.sin(a)],
      [-.39+j*.061,.91+.137*Math.cos(a),-2.22-.137*Math.sin(a)],.009,dark,.009,6);
  }
  pipe(trim,'Выхлопной патрубок',[.49,.91,-2.22],[.66,.96,-2.25],.042,0x514740);
  ring(trim,'Кромка патрубка',.669,.962,-2.25,.042,.006,steel,X);
  box(trim,'Кормовой фонарь',-.69,.964,-2.185,.077,.056,.030,0x57372b);

  const sideX=y=>T.MathUtils.lerp(.752,.645,(y-.045)/(.53-.045));
  const cheekSteps=20;
  const cheekBottom=.155,cheekTop=.49,baseY=.045;
  const cylinderY=.30,cylinderZ=.543,cheekRadius=.194;
  const cheekY=t=>T.MathUtils.lerp(cheekBottom,cheekTop,t);
  // The cheek is cut from a cylinder along X, with its outer edge trimmed by the turret side.
  const arcZ=t=>cylinderZ+Math.sqrt(cheekRadius**2-(cheekY(t)-cylinderY)**2);
  const cheekInner=t=>T.MathUtils.lerp(.454,.430,t);
  const openingBackZ=.521;
  function cheekPoint(s,t,outer){
    const y=cheekY(t),x=outer?sideX(y):cheekInner(t);
    return [s*x,y,arcZ(t)];
  }
  const turretBase=[[-.566,baseY,.646],[.566,baseY,.646],[.752,baseY,.04],[.752,baseY,-.38],
    [.47,baseY,-.78],[-.49,baseY,-.78],[-.752,baseY,-.42],[-.752,baseY,.04]];
  const turretRoof=[cheekPoint(-1,1,true),cheekPoint(1,1,true),[.645,.53,.30],[.645,.53,-.33],
    [.398,.50,-.66],[-.416,.50,-.66],[-.645,.53,-.36],[-.645,.53,.30]];
  const lowerFaceBottom=s=>[s*cheekInner(0),baseY,arcZ(0)+.024];
  // Shared vertices keep the curved plate smooth while leaving a hard lower seam.
  function curvedPlate(parent,name,zone,color,edges){
    const xyz=[],indices=[];
    for(let i=0;i<=cheekSteps;i++){
      xyz.push(...edges(i/cheekSteps).flat());
      if(i>0){
        const a=i*2-2;
        indices.push(a,a+1,a+2,a+1,a+3,a+2);
      }
    }
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3));geo.setIndex(indices);geo.computeVertexNormals();
    const plate=mesh(parent,name,geo,color);
    plate.userData={zone,base:color};armor.push(plate);
    return plate;
  }
  for(const [i,name] of [[2,'Левый борт башни'],[3,'Левый кормовой скос'],[4,'Корма башни'],[5,'Правый кормовой скос'],[6,'Правый борт башни']]){
    surface(turretShell,name,[turretBase[i],turretBase[i+1],turretRoof[i+1],turretRoof[i]],gray,'Борта и корма башни');
  }
  for(const s of [-1,1]){
    const side=s===1?'Левая':'Правая';
    curvedPlate(turretShell,side+' скруглённая щека','Лоб башни',gray,t=>
      [cheekPoint(s,t,s===-1),cheekPoint(s,t,s===1)]);
    curvedPlate(turretShell,side+' внутренняя стенка амбразуры','Лоб башни',gray,t=>{
      const front=cheekPoint(s,t,false);
      return [front,[front[0]+s*.012,front[1],openingBackZ]];
    });
    const mid=s===1?2:7, front=s===1?1:0;
    const edge=Array.from({length:cheekSteps+1},(_,i)=>cheekPoint(s,i/cheekSteps,true));
    surface(turretShell,'Передняя часть борта башни',[turretBase[mid],...edge,turretRoof[mid]],gray,'Борта и корма башни');
    surface(turretShell,'Нижний скос вдоль борта',[turretBase[front],edge[0],turretBase[mid]],gray,'Лоб башни');
    surface(turretShell,'Нижний скос под щекой',[
      turretBase[front],edge[0],cheekPoint(s,0,false),lowerFaceBottom(s)
    ],gray,'Лоб башни');
  }
  surface(turretShell,'Центральный нижний лобовой лист',[
    lowerFaceBottom(-1),lowerFaceBottom(1),cheekPoint(1,0,false),cheekPoint(-1,0,false)
  ],gray,'Лоб башни');
  const bottomOutline=[lowerFaceBottom(-1),lowerFaceBottom(1),...turretBase.slice(1),turretBase[0]];
  surface(turretShell,'Днище башни',bottomOutline.map(([x,y,z])=>[x,y-.015,z]),gray,'Крыша и днище башни',.036);
  surface(turretShell,'Нижняя полка амбразуры',[
    cheekPoint(-1,0,false),cheekPoint(1,0,false),
    [.475,cheekBottom+.009,openingBackZ-.004],[-.475,cheekBottom+.009,openingBackZ-.004]
  ],gray,'Лоб башни');
  const lintelEdge=.91;
  surface(turretShell,'Верхняя перемычка амбразуры',[
    cheekPoint(-1,1,false),cheekPoint(1,1,false),
    [cheekInner(lintelEdge),cheekY(lintelEdge),arcZ(lintelEdge)-.011],
    [-cheekInner(lintelEdge),cheekY(lintelEdge),arcZ(lintelEdge)-.011]
  ],light,'Лоб башни');
  surface(turretShell,'Тень в амбразуре',[
    [-.478,.115,openingBackZ],[.478,.115,openingBackZ],[.46,.493,openingBackZ],[-.46,.493,openingBackZ]
  ],dark,'Лоб башни');
  surface(turretShell,'Передний скос крыши',[turretRoof[0],turretRoof[1],turretRoof[2],turretRoof[7]],light,'Крыша и днище башни');
  const topFlat=turretRoof.slice(2).map(([x,y,z])=>[x,.53,z]);
  surface(turretShell,'Крыша башни',topFlat,light,'Крыша и днище башни');
  for(let i=0;i<topFlat.length-1;i++){
    if(turretRoof[i+2][1]===.53&&turretRoof[i+3][1]===.53)continue;
    surface(turretShell,'Скос крыши башни',[turretRoof[i+2],turretRoof[i+3],topFlat[i+1],topFlat[i]],gray,'Крыша и днище башни');
  }
  pipe(turretTrim,'Основание башни',[0,-.031,0],[0,.044,0],.629,dark).scale.x=1/turretWidthScale;
  const cupola=group(turretTrim,'Оснащение командирской башенки',.08,0,-.18);
  cupola.scale.x=1/turretWidthScale;
  pipe(cupola,'Командирская башенка',[0,.529,0],[0,.631,0],.317,gray);
  for(let i=0;i<8;i++){
    const a=i*TAU/8;
    const scope=group(cupola,'Смотровой сегмент башенки',.300*Math.sin(a),.590,.300*Math.cos(a));
    scope.rotation.y=a;
    box(scope,'Смотровая щель',0,0,0,.175,.051,.049,dark);
    box(scope,'Стеклоблок',0,-.002,.026,.119,.024,.009,0x28383c);
    box(scope,'Перемычка башенки',.107,0,.006,.046,.085,.045,light);
  }
  pipe(cupola,'Крышка командирского люка',[0,.629,0],[0,.666,0],.328,light);
  pipe(cupola,'Круглый люк',[0,.666,0],[0,.679,0],.264,gray);
  box(cupola,'Петля крышки люка',0,.681,-.229,.13,.052,.064,dark);
  for(const s of [-1,1]){
    visor(turretTrim,'Смотровой прибор башни',s*.696,.247,-.053,.28,.133).rotation.y=s*1.61;
    for(const [x,z] of [[.57,.23],[.34,-.53]])ring(turretTrim,'Подъёмная петля',s*x,.539,z,.032,.010,dark,X);
  }
  visor(turretTrim,'Кормовой смотровой прибор',0,.258,-.733,.251,.139,-1);

  function mantletPoint(s,t){
    const u=T.MathUtils.lerp(.035,.955,t);
    // The moving edge overlaps the fixed opening wall throughout its travel.
    return [s*(cheekInner(u)+.041),cheekY(u)-gun.position.y,arcZ(u)-.037-gun.position.z];
  }
  curvedPlate(gun,'Утопленная скруглённая маска','Маска',gray,t=>[mantletPoint(-1,t),mantletPoint(1,t)]);
  const lowerMaskLeft=mantletPoint(-1,0),lowerMaskRight=mantletPoint(1,0);
  const turnUnder=([x,y,z])=>[x,y-.034,z-.112];
  surface(gun,'Нижняя кромка маски',[
    lowerMaskLeft,lowerMaskRight,turnUnder(lowerMaskRight),turnUnder(lowerMaskLeft)
  ],gray,'Маска');
  for(const s of [-1,1]){
    curvedPlate(gun,'Кромка маски','Маска',seam,t=>{
      const edge=mantletPoint(s,t),[x,y,z]=edge;
      return [edge,[x,y,z-.020]];
    });
  }
  const weapons=group(gun,'Внешние части вооружения');
  const barrel=group(weapons,'barrel',.205,.006);
  barrel.scale.x=1/turretWidthScale;
  pipe(barrel,'Втулка ствола',[0,0,.063],[0,0,.170],.078,dark,.052);
  const boreTube=new T.Mesh(barrelGeometry([[.151,.036],[1.15,.023],[1.15,.028],[1.244,.045],[1.244,.047],[dims.gun.muzzle,.047]],.010,36),barrelMaterial(material(light)));
  boreTube.name='Ствол с каналом';
  barrel.add(boreTube);
  const mgCover=box(weapons,'Накладка спаренного пулемёта',-.293,.020,.091,.185,.142,.037,gray);
  mgCover.rotation.x=-.29;
  pipe(weapons,'Отверстие спаренного пулемёта',[-.315,-.025,.110],[-.315,-.025,.126],.031,rubber);
  box(weapons,'Смотровая крышка на маске',-.080,.003,.088,.158,.075,.026,light).rotation.x=-.28;

  // Each short leaf-spring stack connects its swing axle to the hull.
  const road=roadWheels.z;
  function disk(p,n,w,r,c,offset=0){
    return pipe(p,n,[offset-w/2,0,0],[offset+w/2,0,0],r,c,r,32);
  }
  function rim(s,z,y,r,type){
    const axle=group(hull,type,s*track.x,y,z);
    const rotating=group(axle,type);
    const roadIndex=road.indexOf(z);
    const index=type==='Опорный каток' ? roadIndex : road.length+wheels.length;
    axle.name=`wheel:${s}:${index}`;
    axle.userData={side:s,radius:r};
    wheels.push(axle);
    if(type==='Опорный каток'||type==='Поддерживающий ролик'){
      disk(rotating,'Резиновый бандаж',type==='Опорный каток'?.161:.114,r,rubber);
      disk(rotating,'Диск',.163,r*.87,light,s*.010);
      disk(rotating,'Ступица',.038,r*.31,gray,s*.105);
      if(type==='Опорный каток'){
        ring(rotating,'Шов обода',s*.095,0,0,r*.81,.007,seam,X);
        for(let i=0;i<6;i++){
          const a=i*TAU/6;
          pipe(rotating,'Болт ступицы',[s*.125,.058*Math.sin(a),.058*Math.cos(a)],[s*.137,.058*Math.sin(a),.058*Math.cos(a)],.012,dark,.012,6);
        }
      }
    }else{
      for(const x of [-.083,.083]){
        disk(rotating,'Колесо',.037,r*.87,gray,x);
        ring(rotating,'Стальное ребро',x,0,0,r*.90,.022,steel,X);
      }
      disk(rotating,'Конический центр',.185,r*.55,gray,s*.015);
      disk(rotating,'Крышка ступицы',.045,r*.24,light,s*.118);
      const drive=z>0,count=drive?18:10;
      for(let i=0;i<count;i++){
        const a=i*TAU/count;
        const radius=drive?r-.023:r*.70;
        const detail=box(rotating,drive?'Зуб ведущего колеса':'Ребро направляющего колеса',s*.091,
          radius*Math.cos(a),radius*Math.sin(a),.056,drive?.069:r*.42,drive?.065:.020,steel);
        detail.rotation.x=a;
      }
    }
    return axle;
  }
  function suspension(s, axles){
    const assembly=module(hull,s===1?'Рессорная подвеска · левая':'Рессорная подвеска · правая','Ходовая часть',s*.86,.54,-.25);
    for(const wheel of axles){
      const local=wheel.position.z-assembly.position.z, axleY=wheel.position.y-assembly.position.y;
      pipe(assembly,'Ось рычага',[s*-.05,.125,local+.20],[s*.096,.125,local+.20],.077,dark);
      const pivot=[s*.09,.125,local+.20], axle=[s*.13,axleY,local];
      const arm=pipe(assembly,'Качающийся рычаг',pivot,axle,.051,gray);
      arm.userData.suspensionArm={wheel:wheel.name,length:arm.scale.y};
      const shift=assembly.position.x-wheel.position.x;
      pipe(wheel,'Палец катка',[shift+s*.06,0,0],[shift+s*.143,0,0],.068,gray);
      for(let leaf=0;leaf<4;leaf++)for(let seg=0;seg<5-leaf;seg++){
        const a=seg*.079,b=a+.084;
        const h0=.115+leaf*.014-a*a*.75,h1=.115+leaf*.014-b*b*.75;
        const spring=box(assembly,'Лист рессоры',s*.032,(h0+h1)/2,local+.23-(a+b)/2,
          .092,.012,Math.hypot(h1-h0,b-a)+.004,leaf%2===0?steel:seam);
        spring.rotation.x=Math.atan2(h1-h0,b-a);
      }
      box(assembly,'Ограничитель хода',s*.022,-.009,local,.068,.068,.092,dark);
    }
  }
  for(const s of [-1,1]){
    const axles=road.map(z=>rim(s,z,roadWheels.y,roadWheels.r,'Опорный каток'));
    suspension(s,axles);
    for(const roller of rollers)rim(s,roller.z,roller.y,roller.r,'Поддерживающий ролик');
    rim(s,idler.z,idler.y,idler.r,'Направляющее колесо');
    rim(s,sprocket.z,sprocket.y,sprocket.r,'Ведущее колесо');
    const byColor=new Map();
    function linkPart(name,x,y,z,w,h,d,color,tilt=0){
      const segment=new T.BoxGeometry(w,h,Math.min(d,linkPitch)).rotateZ(tilt).translate(x,y,z);
      if(!byColor.has(color))byColor.set(color,[]);
      byColor.get(color).push(segment);
    }
    linkPart('Шарнир трака',0,0,.035,.283,.027,.031,trackMetal);
    linkPart('Заднее ребро трака',0,0,-.035,.283,.025,.023,trackMetal);
    for(const u of [-1,1]){
      linkPart('Перемычка башмака',u*.097,0,0,.048,.024,.080,trackMetal);
      linkPart('Гребень',u*.032,.032,0,.026,.067,.040,steel,-u*.23);
    }
    linkPart('Грунтозацеп',0,-.017,.034,.285,.012,.012,0x777064);
    for(const [color,segments] of byColor){
      const belt=new T.InstancedMesh(mergeGeometries(segments),material(color),linkCount);
      for(const geometry of segments)geometry.dispose();
      belt.name=`track_${s===1?'L':'R'}_${color}`;
      belt.userData.side=s;
      belt.frustumCulled=false;
      hull.add(belt);
      tracks.push(belt);
      layoutTrack(belt,0);
    }
  }

  box(floor,'Пол обитаемого отделения',0,.400,.26,1.61,.055,2.91,interior);
  const bulkheadZ=-.88,bulkheadBottom=.375;
  for(const [left,right,roofY] of [[-.856,deckSplit,engineDeckY],[deckSplit,.856,serviceDeckY]]){
    const top=roofY(bulkheadZ)-.008;
    box(floor,'Моторная перегородка',(left+right)/2,(top+bulkheadBottom)/2,bulkheadZ,
      right-left,top-bulkheadBottom,.045,interior);
  }
  const engine=module(hull,'Maybach HL 62 · двигатель','Силовая установка',-.43,.75,-1.53);
  box(engine,'Картер',0,-.04,0,.40,.25,1.06,0x657960);
  box(engine,'Блок цилиндров',0,.14,0,.38,.23,.98,0x728a66);
  box(engine,'Клапанная крышка',0,.277,0,.31,.062,.96,0x61775b);
  for(let i=0;i<6;i++){
    const z=(i-2.5)*.147;
    pipe(engine,'Крепление крышки',[.115,.275,z],[.115,.323,z],.018,dark,.018,8);
    pipe(engine,'Патрубок',[.17,.17,z],[.236,.08,z],.025,steel);
  }
  const gearbox=module(hull,'Коробка передач и бортовые передачи','Трансмиссия',-.18,.67,1.72);
  box(gearbox,'Картер коробки',-.11,0,-.04,.51,.36,.52,0x8d8167);
  pipe(gearbox,'Поперечный кожух',[ -.58,-.029,.12],[.97,-.029,.12],.10,0x827862);
  for(const x of [-.57,.96])pipe(gearbox,'Конечный редуктор',[x-.046,-.029,.12],[x+.046,-.029,.12],.18,0xa69470);
  const shaft=module(hull,'Продольный привод','Трансмиссия',-.50,.50,.31);
  pipe(shaft,'Кожух вала',[0,0,-1.37],[0,0,1.26],.070,0x897b63);
  const cooling=module(hull,'Радиатор и вентилятор','Охлаждение',.33,.81,-1.63);
  box(cooling,'Радиатор',0,0,-.165,.65,.26,.35,0x608383);
  for(let i=0;i<12;i++)box(cooling,'Ребро радиатора',-.28+i*.051,.142,-.165,.019,.026,.32,0x91a8a2);
  ring(cooling,'Кожух вентилятора',0,.061,.17,.183,.026,0x61827d);
  for(let i=0;i<6;i++){
    const a=i*TAU/6;
    box(cooling,'Лопасть',.085*Math.sin(a),.066,.17+.085*Math.cos(a),.057,.032,.146,0x6f8b86).rotation.y=a+.39;
  }
  const fuel=module(hull,'Топливные баки','Силовая установка',-.66,.66,.10);
  for(const z of [-.41,.30]){
    box(fuel,'Бак',0,0,z,.27,.44,.60,0x9e8f62);
    for(const d of [-.18,.18])box(fuel,'Стяжная лента',0,.01,z+d,.286,.461,.025,0x626657);
  }
  const rack=module(hull,'Боеукладки','Снабжение',.68,.66,-.08);
  for(const z of [-.47,-.08,.31]){
    box(rack,'Секционный короб',0,0,z,.238,.43,.35,0x87745a);
    for(const d of [-.099,0,.099])box(rack,'Крышка секции',0,.227,z+d,.220,.031,.090,0xaa946f);
  }
  const radio=module(hull,'Радиостанция','Связь',.66,.95,-.758);
  for(const y of [-.124,.05]){
    box(radio,'Блок радиостанции',0,y,0,.33,.142,.26,0x6a7389);
    for(const x of [-.095,0,.095])pipe(radio,'Ручка настройки',[x,y,-.13],[x,y,-.154],.018,dark);
  }
  const traverse=module(turret,'Погон и механизм поворота','Башня',0,-.035,0);
  traverse.scale.x=1/turretWidthScale;
  ring(traverse,'Кольцо погона',0,0,0,.600,.036,0x9a8064);
  for(let i=0;i<36;i++){
    const a=i*TAU/36;
    box(traverse,'Зубчатый венец',.565*Math.sin(a),-.014,.565*Math.cos(a),.033,.045,.051,0xa78a67).rotation.y=a;
  }
  box(traverse,'Корпус редуктора',.507,-.107,.26,.16,.22,.23,0x8e775f);
  ring(traverse,'Маховик',.50,.091,.26,.078,.011,0xb49872,X);
  const breech=module(gun,'Казённая часть и люлька KwK','Вооружение',.205,.004,-.260);
  box(breech,'Казённая часть',0,0,0,.171,.179,.309,0x80918b);
  box(breech,'Люлька',0,-.074,.044,.197,.085,.474,0x697f77);
  pipe(breech,'Крепление к маске',[0,0,.146],[0,0,.421],.061,0x697f77);
  const mg=module(gun,'Спаренный пулемёт · внутренняя часть','Вооружение',-.284,-.02,-.219);
  box(mg,'Коробка пулемёта',0,0,0,.099,.102,.25,0x8d8270);
  pipe(mg,'Опора', [0,-.025,.114],[0,-.025,.353],.033,0x877e70);
  const control=module(hull,'Место механика-водителя · приборы','Управление',.365,.866,1.092);
  box(control,'Панель приборов',0,.055,.112,.35,.143,.077,0x687f86);
  for(const s of [-1,1])pipe(control,'Рычаг',[s*.151,-.31,0],[s*.151,.049,.071],.020,steel,.024);

  function seated(parent,role,x,y,z,heading,color,scale){
    const p=group(parent,role,x,y,z);p.rotation.y=heading;p.scale.setScalar(scale);
    p.userData.category='Экипаж';crewStations.push(p);
    oval(p,'Корпус',0,.30,.006,.166,.241,.105,color);
    oval(p,'Таз',0,.096,-.014,.143,.096,.107,color);
    oval(p,'Голова',0,.602,.024,.093,.113,.095,0xc09e7f);
    oval(p,'Головной убор',0,.666,.014,.097,.054,.098,0x47494a);
    for(const s of [-1,1]){
      pipe(p,'Бедро',[s*.085,.095,0],[s*.111,.082,.246],.074,color,.066);
      pipe(p,'Голень',[s*.111,.082,.246],[s*.111,-.125,.291],.054,color,.042);
      oval(p,'Ботинок',s*.111,-.130,.322,.050,.045,.087,0x424343);
      pipe(p,'Плечо',[s*.138,.428,.016],[s*.187,.261,.076],.052,color,.047);
      pipe(p,'Предплечье',[s*.187,.261,.076],[s*.12,.248,.225],.044,color,.033);
      oval(p,'Кисть',s*.115,.247,.232,.038,.029,.048,0xc09e7f);
    }
    box(p,'Сиденье',0,.005,-.012,.286,.037,.222,dark);
  }
  seated(crewHull,'Механик-водитель',.388,.47,.785,0,0x427c8c,.92);
  seated(crewHull,'Радист',.420,.488,-.471,Math.PI-.32,0xb08347,.90);
  seated(crewTurret,'Командир-наводчик',-.065,-.133,-.10,.05,0x9e5b53,.96);

  const internal=modules.filter(part=>part.userData.category!=='Ходовая часть');
  function setMode(mode){
    const inside=mode==='modules';
    trim.visible=turretTrim.visible=!inside;
    crewHull.visible=crewTurret.visible=floor.visible=inside;
    for(const part of internal)part.visible=inside;
    for(const part of armor)part.material=inside ? ghost : material(part.userData.base);
  }
  setMode('exterior');
  return {root,hull,turret,gun,armor,modules,crew:crewStations,wheels,tracks,zones:[],setMode,wheelFrames:wheels,
    frames:{hull,turret,gun,barrel:root.getObjectByName('barrel')},battleHidden:[floor,...internal]};
}
