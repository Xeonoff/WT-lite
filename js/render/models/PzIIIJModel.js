import * as T from 'three';
import { GERMAN_MODELS } from '../../data/models/GermanDimensions.js';
import { barrelGeometry, barrelMaterial } from './Barrel.js';
import { createTrackBelt } from './TrackBelt.js';
import { mergeGeometries } from './KV1Model.js';

const dims = GERMAN_MODELS.pz3j;
const { track, road: roadWheels, idler, sprocket, returns: rollers } = dims.gear;
const rimPath = wheel => ({...wheel,r:wheel.r+.019});
const {linkCount,linkPitch,layoutTrack} = createTrackBelt(
  rimPath(idler),rimPath(sprocket),rimPath(roadWheels),[...roadWheels.z].reverse(),track,1,rollers.map(rimPath),
);
export { layoutTrack };

// Model coordinates in metres. +Z forward, +X vehicle left.
const gray=0x4c535b, light=0x5c636b, dark=0x353a40, seam=0x42494f, rubber=0x2d2d2c;
const steel=0x525457, trackMetal=0x6a6257, interior=0x777b6a;
const X=new T.Vector3(1,0,0), Y=new T.Vector3(0,1,0);
const TAU=2*Math.PI;

export function createPzIIIJ(){
  const materialCache=new Map(), geometries=new Map();
  const armor=[],modules=[],crewStations=[],wheels=[],tracks=[];
  const root=new T.Group();root.name='Pz. Kpfw. III Ausf. J';
  const group=(parent,name,x=0,y=0,z=0)=>{
    const g=new T.Group();g.name=name;g.position.set(x,y,z);parent.add(g);return g;
  };
  const hull=group(root,'hull'),shell=group(hull,'Бронекорпус'),trim=group(hull,'Наружное оснащение');
  const floor=group(hull,'Элементы интерьера');
  const turret=group(hull,'turret',dims.turret.x,dims.turret.y,dims.turret.z);
  const turretShell=group(turret,'Броня башни'),turretTrim=group(turret,'Оснащение башни');
  const gun=group(turret,'gun',0,0.335,dims.gun.z);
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

  const section=[[-2.76,.58,1.01,1.18],[-2.44,.38,1.02,1.23],[2.30,.38,1.03,1.14],[2.66,.51,1.02,.96],[2.74,.70,1.02,.87]];
  const lowerPoint=(i,s,top)=>[s*section[i][2],section[i][top?3:1],section[i][0]];
  for(const s of [-1,1]){
    const name=s===1?'Левый борт ванны':'Правый борт ванны';
    for(let i=0;i<section.length-1;i++)surface(shell,name,[
      lowerPoint(i,s,false),lowerPoint(i+1,s,false),lowerPoint(i+1,s,true),lowerPoint(i,s,true)
    ],gray,'Борта корпуса');
  }
  for(let i=0;i<section.length-1;i++)surface(shell,'Днище корпуса',[
    lowerPoint(i,-1,false),lowerPoint(i+1,-1,false),lowerPoint(i+1,1,false),lowerPoint(i,1,false)
  ],dark,'Крыша и днище корпуса');
  surface(shell,'Нижняя носовая плита',[lowerPoint(4,-1,false),lowerPoint(4,1,false),lowerPoint(4,1,true),lowerPoint(4,-1,true)],gray,'Лоб корпуса');
  surface(shell,'Нижняя кормовая плита',[lowerPoint(0,-1,false),lowerPoint(0,1,false),lowerPoint(0,1,true),lowerPoint(0,-1,true)],gray,'Корма корпуса');

  const stationsHull=[
    [-2.76,1.01,1.18],[-2.47,1.16,1.36],[-.95,1.18,1.47],
    [-.84,1.18,1.60],[1.32,1.18,1.60],[1.37,1.22,1.31],[2.35,1.10,1.22],[2.74,1.02,.87]
  ];
  const upperPoint=(s,[z,x,y])=>[s*x,y,z];
  const deckNames=[
    ['Верхний кормовой лист','Корма корпуса'],['Закрытый моторный настил','Крыша и днище корпуса'],
    ['Стенка за башней','Корма корпуса'],['Крыша боевого отделения','Крыша и днище корпуса'],
    ['Лобовой лист отделения управления','Лоб корпуса'],['Носовой настил','Лоб корпуса'],['Наклонная носовая плита','Лоб корпуса']
  ];
  function lowerY(z){
    const i=Math.min(section.length-2,section.findIndex((_,j)=>j+1===section.length||z<=section[j+1][0]));
    const a=section[i],b=section[i+1];
    return T.MathUtils.lerp(a[3],b[3],(z-a[0])/(b[0]-a[0]))-.007;
  }
  for(let i=0;i<stationsHull.length-1;i++){
    const a=stationsHull[i],b=stationsHull[i+1],[name,zone]=deckNames[i];
    surface(shell,name,[upperPoint(-1,a),upperPoint(1,a),upperPoint(1,b),upperPoint(-1,b)],light,zone);
    for(const s of [-1,1])surface(shell,'Борт надстройки',[
      upperPoint(s,a),upperPoint(s,b),[s*1.02,lowerY(b[0]),b[0]],[s*1.02,lowerY(a[0]),a[0]]
    ],gray,'Борта корпуса');
  }
  function boltZ(p,x,y,z,direction=1,r=.014){
    pipe(p,'Крепёж',[x,y,z],[x,y,z+direction*.015],r,steel,r,6);
  }
  function hatchDeck(p,name,x,y,z,w,d,angle){
    const hatch=group(p,name,x,y,z);
    hatch.rotation.x=angle;
    box(hatch,'Окантовка',0,0,0,w+.024,.021,d+.026,dark);
    box(hatch,'Крышка',0,.012,0,w,.031,d,gray);
    for(const s of [-1,1]){
      pipe(hatch,'Петля',[s*w*.26-.053,.022,d*.46],[s*w*.26+.053,.022,d*.46],.023,steel,.023,12);
      pipe(hatch,'Стойка рукоятки',[s*.060,.024,-d*.25],[s*.060,.072,-d*.25],.012,dark);
    }
    pipe(hatch,'Рукоятка',[-.060,.072,-d*.25],[.060,.072,-d*.25],.012,dark);
    return hatch;
  }
  const front=group(trim,'Приборы лобового листа',0,1.454,1.354);
  front.rotation.x=-Math.atan2(.05,.29);
  box(front,'Рамка смотрового прибора водителя',.593,0,0,.491,.193,.061,light);
  box(front,'Подъёмная смотровая крышка',.593,.014,.047,.418,.116,.055,gray).rotation.x=.21;
  box(front,'Смотровая щель',.593,-.037,.055,.242,.025,.027,dark);
  for(const x of [.401,.784])for(const y of [-.064,.070])boltZ(front,x,y,.046);
  const ball=group(front,'Шаровая установка курсового пулемёта',-.575,0,.033);
  pipe(ball,'Накладка',[0,0,-.028],[0,0,.050],.147,gray,.131,32);
  oval(ball,'Сфера',0,0,.050,.096,.096,.065,seam);
  pipe(ball,'Выступ пулемёта',[0,-.006,.102],[0,-.006,.228],.024,dark,.021,16);
  for(const s of [-1,1]){
    hatchDeck(trim,'Передний люк обслуживания',s*.571,1.260,1.95,.66,.57,.092);
    const deflector=box(trim,'Отражатель перед погоном',s*.894,1.628,1.185,.395,.060,.060,seam);
    deflector.rotation.y=s*.44;
    deflector.rotation.x=.32;
    const fenderX=s*1.272;
    const fenderSections=[[-2.76,.97],[-2.51,1.23],[2.38,1.23],[2.74,1.09]];
    for(let i=0;i<fenderSections.length-1;i++){
      const [z,y]=fenderSections[i],[z1,y1]=fenderSections[i+1];
      surface(trim,'Надгусеничная полка',[
        [fenderX-.196,y,z],[fenderX+.196,y,z],[fenderX+.196,y1,z1],[fenderX-.196,y1,z1]
      ],i===1?gray:light,null,.024);
    }
    for(const z of [-2.25,-1.54,-.62,.31,1.24,2.21]){
      box(trim,'Край надгусеничной полки',s*1.461,1.221,z,.027,.043,.76,seam);
      surface(trim,'Кронштейн полки',[[s*1.05,1.21,z],[s*1.41,1.21,z],[s*1.07,1.04,z]],dark);
    }
    const head=group(trim,'Фара',s*1.256,1.343,2.13);
    pipe(head,'Корпус',[0,0,-.055],[0,0,.067],.091,gray,.090,24);
    pipe(head,'Стекло',[0,0,.067],[0,0,.076],.073,0xb1ae99);
    box(head,'Светомаскировка',0,.030,.074,.128,.056,.017,seam);
    for(const [z,y] of [[2.659,.79],[-2.755,.64]]){
      ring(trim,'Буксирная серьга',s*.844,y,z,.087,.025,steel,X);
      pipe(trim,'Ось серьги',[s*.80,y,z],[s*.89,y,z],.038,dark);
    }
    const escape=box(trim,'Бортовой аварийный люк',s*1.04,.697,-.04,.036,.314,.507,gray);
    escape.rotation.x=-.04;
    for(const z of [-.22,.139])pipe(trim,'Петля бортового люка',[s*1.07,.845,z-.050],[s*1.07,.845,z+.050],.018,steel,.018,10);

    hatchDeck(trim,'Крышка моторного отделения',s*.58,1.448,-1.51,.60,.56,-.075);
    hatchDeck(trim,'Кормовой смотровой люк двигателя',s*.58,1.401,-2.14,.61,.47,-.075);
    const grille=group(trim,'Бортовая вентиляционная решётка',s*1.02,1.431,-1.69);
    grille.rotation.x=-.072;
    box(grille,'Рамка',0,0,0,.232,.047,.86,dark);
    for(let i=0;i<16;i++)box(grille,'Ламель',0,.030,(i-7.5)*.046,.190,.019,.022,steel);
    const exhaust=group(trim,'Выхлопной тракт',s*.60,.916,-2.735);
    pipe(exhaust,'Глушитель',[-.314,0,0],[.313,0,0],.125,0x5d4c40);
    for(const x of [-.229,.229])ring(exhaust,'Хомут',x,0,0,.123,.015,seam,X);
    pipe(exhaust,'Наконечник',[s*.27,0,-.01],[s*.35,-.058,-.158],.049,dark);
  }
  function toolCase(x,z,len){
    box(trim,'Ящик инструмента',x,1.314,z,.279,.168,len,gray);
    box(trim,'Крышка ящика',x,1.403,z,.294,.028,len+.026,light);
    for(const d of [-.26,.26])box(trim,'Петля ящика',x+Math.sign(x)*.145,1.371,z+d*len,.025,.071,.037,dark);
  }
  toolCase(1.287,-.69,.74);toolCase(-1.284,1.17,.69);toolCase(-1.288,-1.99,.55);
  for(const [x,z] of [[1.282,.43],[-1.276,-.41]]){
    pipe(trim,'Рукоять инструмента',[x,1.282,z-.37],[x,1.282,z+.34],.021,0x6b5541,.021,12);
    box(trim,'Лопатка инструмента',x,1.285,z-.43,.112,.036,.21,steel);
    for(const d of [-.17,.16])box(trim,'Фиксатор инструмента',x,1.295,z+d,.085,.035,.035,dark);
  }
  pipe(trim,'Основание антенны',[1.18,1.54,-.70],[1.18,1.655,-.70],.041,dark);
  pipe(trim,'Антенна',[1.18,1.655,-.70],[1.16,3.11,-.87],.009,seam,.004,10);
  box(trim,'Кормовой фонарь',-.97,1.128,-2.63,.116,.069,.046,0x633f36);
  for(const [x,y,z] of [[-.81,1.31,2.25],[.83,1.31,2.25],[.77,1.35,-2.43],[-.77,1.35,-2.43]])
    ring(trim,'Подъёмная петля корпуса',x,y,z,.039,.013,steel,X);

  const turretBaseY=.043, sideFoldZ=.085, sideFoldX=1.040, sideLean=.232;
  const frontSideSlope=-.250, rearSideSlope=.345;
  const sidePoint=(s,y,z,slope)=>[s*(sideFoldX+slope*(z-sideFoldZ)-sideLean*(y-turretBaseY)),y,z];
  const frontZ=y=>T.MathUtils.lerp(.890,.844,(y-turretBaseY)/(.555-turretBaseY));
  function sideCorners(s){
    return {
      frontTop:sidePoint(s,.555,frontZ(.555),frontSideSlope),
      frontCut:sidePoint(s,.217,frontZ(.217),frontSideSlope),
      toe:[s*.696,turretBaseY,frontZ(turretBaseY)],
      sideCut:sidePoint(s,turretBaseY,.470,frontSideSlope),
      foldTop:sidePoint(s,.665,sideFoldZ,frontSideSlope),
      foldBottom:sidePoint(s,turretBaseY,sideFoldZ,frontSideSlope),
      rearTop:sidePoint(s,.665,-.937,rearSideSlope),
      rearBottom:sidePoint(s,turretBaseY,-1.003,rearSideSlope)
    };
  }
  const [rightSide,leftSide]=[-1,1].map(sideCorners);
  const turretRoofZone='Крыша и днище башни';
  surface(turretShell,'Передняя часть крыши башни',[
    rightSide.frontTop,leftSide.frontTop,leftSide.foldTop,rightSide.foldTop
  ],light,turretRoofZone);
  surface(turretShell,'Кормовая часть крыши башни',[
    rightSide.foldTop,leftSide.foldTop,leftSide.rearTop,rightSide.rearTop
  ],light,turretRoofZone);
  const bottom=[rightSide.toe,leftSide.toe,leftSide.sideCut,leftSide.foldBottom,leftSide.rearBottom,
    rightSide.rearBottom,rightSide.foldBottom,rightSide.sideCut];
  surface(turretShell,'Замкнутое днище башни',bottom.map(([x,y,z])=>[x,y-.010,z]),gray,turretRoofZone,.027);
  surface(turretShell,'Кормовой лист башни',[
    leftSide.rearBottom,rightSide.rearBottom,rightSide.rearTop,leftSide.rearTop
  ],gray,'Борта и корма башни');
  for(const [s,corners] of [[-1,rightSide],[1,leftSide]]){
    const side=s===1?'левый':'правый';
    const {frontTop,frontCut,toe,sideCut,foldTop,foldBottom,rearTop,rearBottom}=corners;
    surface(turretShell,'Передний бортовой лист башни · '+side,[
      frontTop,frontCut,sideCut,foldBottom,foldTop
    ],gray,'Борта и корма башни');
    surface(turretShell,'Задний бортовой лист башни · '+side,[
      foldTop,foldBottom,rearBottom,rearTop
    ],gray,'Борта и корма башни');
    surface(turretShell,'Нижний угловой скос лба · '+side,[toe,sideCut,frontCut],gray,'Лоб башни');
  }
  const muzzleOpening=.656;
  for(const [s,corners] of [[-1,rightSide],[1,leftSide]])surface(turretShell,'Неподвижная часть лба башни',[
    [s*muzzleOpening,turretBaseY,frontZ(turretBaseY)],corners.toe,corners.frontCut,corners.frontTop,
    [s*muzzleOpening,.555,frontZ(.555)]
  ],gray,'Лоб башни');
  surface(turretShell,'Нижняя перемычка лба башни',[
    [-muzzleOpening,.043,.890],[muzzleOpening,.043,.890],[muzzleOpening,.15,.880],[-muzzleOpening,.15,.880]
  ],gray,'Лоб башни');
  surface(turretShell,'Верхняя перемычка за маской',[
    [-.696,.552,.820],[.696,.552,.820],[.696,.543,.889],[-.696,.543,.889]
  ],gray,'Лоб башни');
  surface(turretShell,'Внутренняя стенка за маской',[[-.688,.08,.820],[.688,.08,.820],[.688,.574,.820],[-.688,.574,.820]],dark,'Лоб башни');
  pipe(turretTrim,'Опора погона',[0,-.026,0],[0,.043,0],.843,seam);
  const mantletProfile=[[-.230,.003],[-.198,.077],[-.150,.118],[-.083,.148],[.012,.155],[.107,.143],[.187,.104],[.224,.045]];
  const mantletHalfWidth=y=>.712-Math.max(0,y)*.046;
  const vtx=[],triangles=[];
  for(const [y,z] of mantletProfile)for(const side of [-1,1])vtx.push(side*mantletHalfWidth(y),y,z);
  for(let i=2;i<vtx.length/3;i+=2)triangles.push(i-2,i-1,i,i-1,i+1,i);
  const maskGeo=new T.BufferGeometry();
  maskGeo.setAttribute('position',new T.Float32BufferAttribute(vtx,3));maskGeo.setIndex(triangles);maskGeo.computeVertexNormals();
  const mask=mesh(gun,'Гнутая наружная маска',maskGeo,gray);
  mask.userData={zone:'Маска',base:gray};armor.push(mask);
  surface(gun,'Нижний загиб маски',[[-.712,-.23,.003],[.712,-.23,.003],[.712,-.249,-.115],[-.712,-.249,-.115]],gray,'Маска');
  const [mantletTopY,mantletTopZ]=mantletProfile.at(-1);
  const topReturn=s=>[s*mantletHalfWidth(mantletTopY),mantletTopY-.026,-.125];
  surface(gun,'Верхний загиб маски',[
    [-mantletHalfWidth(mantletTopY),mantletTopY,mantletTopZ],
    [mantletHalfWidth(mantletTopY),mantletTopY,mantletTopZ],topReturn(1),topReturn(-1)
  ],gray,'Маска');
  for(const s of [-1,1]){
    const edge=mantletProfile.map(([y,z])=>[s*mantletHalfWidth(y),y,z]);
    surface(gun,'Торец маски',[[s*.712,-.249,-.115],...edge,topReturn(s)],gray,'Маска');
  }
  const tube=group(gun,'Наружные детали орудийной установки');
  const housingOutline=new T.Shape();
  const hx=.252,hy=.108,r=.044;
  housingOutline.moveTo(-hx+r,-hy);
  housingOutline.lineTo(hx-r,-hy);
  housingOutline.quadraticCurveTo(hx,-hy,hx,-hy+r);
  housingOutline.lineTo(hx,hy-r);
  housingOutline.quadraticCurveTo(hx,hy,hx-r,hy);
  housingOutline.lineTo(-hx+r,hy);
  housingOutline.quadraticCurveTo(-hx,hy,-hx,hy-r);
  housingOutline.lineTo(-hx,-hy+r);
  housingOutline.quadraticCurveTo(-hx,-hy,-hx+r,-hy);
  const housingGeo=new T.ExtrudeGeometry(housingOutline,{
    depth:.194,curveSegments:10,bevelSegments:3,bevelSize:.018,bevelThickness:.017
  });
  const housing=mesh(tube,'Скруглённый прямоугольный кожух',housingGeo,gray,.024,-.003,.117);
  housing.userData={zone:'Маска',base:gray};armor.push(housing);
  pipe(tube,'Гнездо ствола',[.024,-.003,.316],[.024,-.003,.483],.108,gray,.062,36);
  const boreTube=new T.Mesh(barrelGeometry([[.472,.063],[.515,.060],[1.435,.045],[1.435,.048],[dims.gun.muzzle,.048]],.025,36),barrelMaterial(material(light)));
  boreTube.name='Ствол с каналом';
  group(tube,'barrel',.024,-.003).add(boreTube);
  pipe(tube,'Спаренная установка',[-.342,-.014,.135],[-.342,-.014,.285],.039,gray,.025,20);
  box(tube,'Крышка проёма прицела',.371,.033,.153,.136,.076,.040,dark);
  for(const x of [-.574,.571]){
    box(tube,'Броневая крышка смотрового прибора',x,.016,.148,.167,.125,.036,light);
    for(const dx of [-.058,.058])boltZ(tube,x+dx,.062,.17,1,.011);
  }

  const cupola=group(turretTrim,'Командирская башенка',0,.651,-.581);
  pipe(cupola,'Опорный фланец',[0,-.01,0],[0,.051,0],.379,seam,.365,36);
  pipe(cupola,'Основание башенки',[0,.051,0],[0,.125,0],.368,gray,.333,36);
  pipe(cupola,'Корпус башенки',[0,.125,0],[0,.224,0],.333,dark,.332,36);
  for(let i=0;i<5;i++){
    const a=(i+.5)*TAU/5;
    const slot=group(cupola,'Смотровые приборы башенки',Math.sin(a)*.321,.158,Math.cos(a)*.321);
    slot.rotation.y=a;
    box(slot,'Створка бронекрышки',0,0,.016,.242,.098,.044,gray);
    box(slot,'Глубина смотровой щели',0,.009,.039,.160,.029,.012,dark);
    for(const dx of [-.094,.094])boltZ(slot,dx,-.022,.038,1,.012);
  }
  pipe(cupola,'Кольцо крышки',[0,.221,0],[0,.256,0],.354,light,.351,36);
  pipe(cupola,'Круглая крышка люка',[0,.256,0],[0,.276,0],.298,gray,.294,36);
  box(cupola,'Шов створок люка',0,.277,0,.016,.014,.576,dark);
  for(const x of [-.156,.156])box(cupola,'Шарнир люка',x,.289,-.230,.114,.051,.067,steel);
  pipe(turretTrim,'Колпак вентилятора',[.285,.633,.260],[.285,.700,.260],.117,gray,.111,32);
  pipe(turretTrim,'Крышка вентилятора',[.285,.700,.260],[.285,.717,.260],.126,light,.122,32);
  function fitToTurretSide(name,s,y,z,slope){
    const part=group(turretTrim,name,...sidePoint(s,y,z,slope));
    const normal=v(s,sideLean,-slope).normalize();
    const up=Y.clone().addScaledVector(normal,-Y.dot(normal)).normalize();
    part.position.addScaledVector(normal,.007);
    part.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(up.clone().cross(normal),up,normal));
    return part;
  }
  for(const s of [-1,1]){
    const door=fitToTurretSide('Двустворчатый бортовой люк башни',s,.361,-.383,rearSideSlope);
    box(door,'Окантовка',0,0,0,.594,.406,.026,dark);
    box(door,'Передняя створка',-s*.144,0,.020,.280,.386,.034,gray);
    box(door,'Задняя створка',s*.144,0,.020,.280,.386,.034,gray);
    for(const x of [-.279,.279])for(const y of [-.119,.119])
      pipe(door,'Петля люка',[x,y-.049,.033],[x,y+.049,.033],.022,steel,.022,12);
    box(door,'Смотровой прибор люка',-s*.134,.037,.046,.173,.085,.032,light);
    box(door,'Смотровая щель',-s*.134,.021,.066,.104,.018,.011,dark);
    for(const x of [-.044,.052])box(door,'Рукоятка',x,-.075,.063,.021,.085,.025,steel);
    const viewport=fitToTurretSide('Передний бортовой смотровой прибор',s,.391,.401,frontSideSlope);
    box(viewport,'Накладка',0,0,.013,.332,.166,.044,gray);
    box(viewport,'Смотровая крышка',0,.006,.040,.285,.125,.028,light);
    box(viewport,'Смотровая щель',0,-.036,.052,.134,.019,.013,seam);
    for(const x of [-.114,.114])for(const y of [-.099,.099])boltZ(viewport,x,y,0,1,.012);
    ring(turretTrim,'Подъёмная петля башни',s*.728,.623,.42,.042,.012,dark,X);
  }
  const bin=group(turretTrim,'Кормовой ящик башни',0,.278,-1.106);
  box(bin,'Корпус укладки',0,0,-.037,1.264,.434,.390,gray);
  const binLid=box(bin,'Наклонная крышка',0,.237,-.024,1.280,.067,.441,light);
  binLid.rotation.x=-.11;
  for(const x of [-.378,.378]){
    box(bin,'Петля крышки',x,.233,-.238,.118,.095,.027,steel);
    box(bin,'Защёлка',x,.154,-.248,.046,.105,.042,dark);
    box(bin,'Кронштейн ящика',x,-.173,.201,.058,.26,.042,seam);
  }

  const road=roadWheels.z;
  function wheelDisk(parent,name,x,width,radius,color){
    return pipe(parent,name,[x-width/2,0,0],[x+width/2,0,0],radius,color,radius,36);
  }
  function wheelBolts(parent,count,x,rad,s){
    for(let i=0;i<count;i++){
      const a=i*TAU/count,y=rad*Math.cos(a),z=rad*Math.sin(a);
      pipe(parent,'Болт колеса',[x,y,z],[x+s*.014,y,z],.013,steel,.013,6);
    }
  }
  function rim(s,z,y,r,type){
    const axle=group(hull,type,s*track.x,y,z),rotating=group(axle,'Вращающиеся детали');
    const roadIndex=road.indexOf(z);
    const index=type==='Опорный каток' ? roadIndex : road.length+wheels.length;
    axle.name=`wheel:${s}:${index}`;
    axle.userData={side:s,radius:r};
    wheels.push(axle);
    if(type==='Опорный каток'||type==='Поддерживающий ролик'){
      const roadWheel=type==='Опорный каток',spacing=roadWheel?.108:.068;
      const tireW=roadWheel?.090:.065;
      for(const side of [-1,1]){
        const x=side*spacing;
        wheelDisk(rotating,'Резиновый бандаж',x,tireW,r,rubber);
        wheelDisk(rotating,'Штампованный диск',x+side*.023,tireW*.61,r*.82,gray);
        ring(rotating,'Кромка диска',x+side*tireW*.41,0,0,r*.806,.013,light,X);
      }
      wheelDisk(rotating,'Ступица',s*(spacing+.032),.076,r*(roadWheel?.405:.55),light);
      if(roadWheel){
        wheelBolts(rotating,8,s*(spacing+.072),r*.327,s);
        for(let i=0;i<8;i++){
          const a=i*TAU/8,y=r*.58*Math.sin(a),z=r*.58*Math.cos(a);
          pipe(rotating,'Тень выштамповки',[s*.153,y,z],[s*.160,y,z],.031,dark,.035,12);
        }
      }
      return axle;
    }
    const drive=z>0,spokes=drive?8:7;
    for(const side of [-1,1]){
      const x=side*.127;
      ring(rotating,'Наружный обод',x,0,0,r*.891,.036,light,X);
      ring(rotating,'Внутреннее ребро обода',x,0,0,r*.809,.014,steel,X);
      for(let i=0;i<spokes;i++){
        const a=i*TAU/spokes;
        const spoke=box(rotating,'Спица',x,(r*.58)*Math.cos(a),(r*.58)*Math.sin(a),.062,r*.60,drive?.15:.070,gray);
        spoke.rotation.x=a;
      }
      if(drive)for(let i=0;i<20;i++){
        const a=i*TAU/20;
        const tooth=box(rotating,'Зуб ведущего колеса',x,(r-.015)*Math.cos(a),(r-.015)*Math.sin(a),.069,.078,.068,steel);
        tooth.rotation.x=a;
      }
    }
    wheelDisk(rotating,'Массивная ступица',0,.330,r*.37,gray);
    wheelDisk(rotating,'Крышка ступицы',s*.171,.036,r*.203,light);
    wheelBolts(rotating,drive?10:7,s*.175,r*.288,s);
  }
  function suspension(s, axles){
    const assembly=module(hull,s===1?'Торсионная подвеска · левая':'Торсионная подвеска · правая','Ходовая часть',s*1.041,.51,.02);
    for(const wheel of axles){
      const zz=wheel.position.z-assembly.position.z, axleY=wheel.position.y-assembly.position.y;
      pipe(assembly,'Шарнир балансира',[-s*.13,.077,zz+.174],[s*.056,.077,zz+.174],.085,seam);
      const pivot=[s*.057,.077,zz+.174], axle=[s*.093,axleY,zz];
      const arm=pipe(assembly,'Балансир',pivot,axle,.072,gray,.059,16);
      arm.userData.suspensionArm={wheel:wheel.name,length:arm.scale.y};
      const shift=assembly.position.x-wheel.position.x;
      pipe(wheel,'Ось катка',[shift+s*.07,0,0],[shift+s*.164,0,0],.055,dark);
      box(assembly,'Ограничитель хода',s*.005,.169,zz+.085,.117,.065,.111,steel);
    }
    for(const wheel of [axles[0],axles.at(-1)]){
      const zz=wheel.position.z-assembly.position.z;
      pipe(assembly,'Корпус амортизатора',[s*.028,.511,zz+.104],[s*.051,.135,zz+.077],.059,gray);
      const rod=pipe(assembly,'Шток амортизатора',[s*.051,.145,zz+.077],[s*.083,-.118,zz+.022],.034,steel);
      rod.userData.suspensionArm={wheel:wheel.name,length:rod.scale.y};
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
    linkPart('Шарнир трака',0,0,.035,.382,.032,.036,trackMetal);
    linkPart('Заднее ребро трака',0,0,-.035,.382,.027,.027,trackMetal);
    for(const u of [-1,1]){
      linkPart('Перемычка башмака',u*.140,0,0,.083,.026,.098,trackMetal);
      linkPart('Гребень',u*.051,.032,0,.033,.081,.044,steel,-u*.23);
    }
    linkPart('Грунтозацеп',0,-.017,.034,.380,.014,.014,0x777064);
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

  box(floor,'Пол обитаемого отделения',0,.415,.38,1.96,.055,3.07,interior);
  box(floor,'Сплошная моторная перегородка',0,.91,-.98,2.18,.977,.038,0x747765);
  const engine=module(hull,'Двигатель Maybach HL 120','Силовая установка',0,.792,-1.78);
  box(engine,'Картер',0,-.132,0,.61,.30,1.05,0x738270);
  for(const s of [-1,1]){
    const bank=group(engine,'Крышка ряда цилиндров',s*.224,.133,0);
    bank.rotation.z=-s*.29;
    box(bank,'Блок',0,0,0,.310,.327,.962,0x70816b);
    box(bank,'Рёбра крышки',0,.179,0,.256,.082,.906,0x91a087);
    for(let i=0;i<6;i++){
      const z=(i-2.5)*.139;
      pipe(bank,'Колпачок',[0,.215,z],[0,.252,z],.022,seam,.022,10);
    }
  }
  const cooler=module(hull,'Радиаторы и вентиляторы','Охлаждение',0,.99,-1.84);
  for(const s of [-1,1]){
    box(cooler,'Радиатор',s*.715,0,-.185,.319,.284,.53,0x638180);
    for(let i=0;i<12;i++)box(cooler,'Ребро радиатора',s*.715,.149,-.412+i*.041,.296,.019,.014,0xa5b7ae);
    ring(cooler,'Кольцо вентилятора',s*.719,.065,.281,.180,.024,0x769796);
    for(let i=0;i<7;i++){
      const a=i*TAU/7;
      box(cooler,'Лопасть',s*.719+.088*Math.sin(a),.065,.281+.088*Math.cos(a),.038,.018,.149,0x60807f).rotation.y=a+.30;
    }
  }
  const fuel=module(hull,'Топливные баки','Силовая установка',0,.648,-1.42);
  for(const s of [-1,1]){
    box(fuel,'Защищённый бак',s*.793,0,.12,.340,.373,.64,0x9a8b67);
    for(const z of [-.099,.32])box(fuel,'Лента крепления',s*.793,0,z,.357,.394,.036,dark);
  }
  const shaft=module(hull,'Карданный вал','Трансмиссия',0,.52,.33);
  pipe(shaft,'Кожух вала',[0,0,-1.35],[0,0,1.34],.082,0x968567);
  for(const z of [-.68,.46,1.13])pipe(shaft,'Муфта',[0,0,z-.050],[0,0,z+.050],.115,0xb09b75);
  const transmission=module(hull,'КПП и бортовые передачи','Трансмиссия',0,.735,1.84);
  box(transmission,'Картер КПП',0,0,-.18,.61,.45,.73,0x8a7b63);
  pipe(transmission,'Поперечный кожух',[-.91,-.061,.234],[.91,-.061,.234],.126,0xa19171);
  for(const s of [-1,1])pipe(transmission,'Бортовой редуктор',[s*.897,-.061,.234],[s*1.02,-.061,.234],.205,0x8d7e64);
  const control=module(hull,'Приборы и рычаги водителя','Управление',.62,1.122,1.576);
  box(control,'Панель приборов',0,.055,.016,.462,.170,.137,0x627b86);
  for(const x of [-.12,0,.12])pipe(control,'Шкала',[x,.078,-.053],[x,.078,-.066],.041,0x344b53);
  for(const s of [-1,1])pipe(control,'Рычаг',[s*.17,-.47,-.106],[s*.17,.038,-.244],.022,steel,.031,12);
  const radio=module(hull,'Радиостанция','Связь',-.717,1.003,1.49);
  for(const y of [-.097,.081]){
    box(radio,'Панель радиостанции',0,y,0,.420,.155,.273,0x676f86);
    for(const x of [-.13,.05,.132])pipe(radio,'Ручка',[x,y,-.136],[x,y,-.159],.019,dark);
  }
  const racks=module(hull,'Бортовые боеукладки','Снабжение',0,.712,-.09);
  for(const s of [-1,1])for(const z of [-.54,-.073,.404]){
    box(racks,'Секция укладки',s*.900,.018,z,.257,.48,.411,0x8d7b62);
    for(const u of [-.12,.005,.129])box(racks,'Верхняя скоба',s*.901,.266,z+u,.216,.035,.029,0xb39e74);
  }
  const basket=module(turret,'Погон и механизм поворота башни','Башня',0,-.064,0);
  ring(basket,'Погон',0,0,0,.818,.037,0x938368);
  for(let i=0;i<42;i++){
    const a=i*TAU/42;
    box(basket,'Венец',.786*Math.sin(a),-.021,.786*Math.cos(a),.038,.038,.049,0xaf9b75).rotation.y=a;
  }
  for(const s of [-1,1])pipe(basket,'Опора рабочего места',[s*.712,-.023,-.19],[s*.624,-.548,-.19],.033,0x82755e);
  box(basket,'Условное основание пола башни',0,-.542,-.053,1.26,.071,1.07,0x867863);
  const breach=module(gun,'Казённая часть KwK 38','Вооружение',.024,-.030,-.348);
  box(breach,'Корпус казённика',0,.023,.003,.388,.325,.45,0x6c8580);
  box(breach,'Люлька',0,-.106,.204,.419,.115,.607,0x7c9389);
  pipe(breach,'Соединение со щитом',[0,.023,.192],[0,.023,.473],.125,0x617974);
  const bowMount=module(hull,'Установка курсового пулемёта','Вооружение',-.575,1.331,1.313);
  box(bowMount,'Внутренняя часть',0,0,0,.163,.153,.357,0xa09376);
  const sight=module(turret,'Прицел и органы управления башни','Оптика',.420,.200,.501);
  pipe(sight,'Тубус',[0,.141,-.085],[0,.148,.270],.062,0x7f9094);
  ring(sight,'Маховик',0,-.005,-.054,.108,.015,0x595d60,X);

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
  seated(crewHull,'Механик-водитель',.606,.621,1.105,0,0x448b9b,1);
  seated(crewHull,'Радист',-.634,.614,1.075,0,0xab844e,1);
  seated(crewTurret,'Наводчик',.552,-.197,.174,0,0x679264,.98);
  seated(crewTurret,'Заряжающий',-.573,-.188,-.157,.67,0x89779e,1.04);
  seated(crewTurret,'Командир',0,.032,-.616,.032,0x9c6051,.97);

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
