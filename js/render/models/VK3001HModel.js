import * as T from 'three';
import { GERMAN_MODELS } from '../../data/models/GermanDimensions.js';
import { barrelGeometry, barrelMaterial } from './Barrel.js';
import { createTrackBelt } from './TrackBelt.js';
import { mergeGeometries } from './KV1Model.js';

const dims = GERMAN_MODELS.vk3001h;
const { track, road: roadWheels, idler, sprocket, returns: rollers } = dims.gear;
const rimPath = wheel => ({...wheel,r:wheel.r+.019});
const {linkCount,linkPitch,layoutTrack} = createTrackBelt(
  rimPath(idler),rimPath(sprocket),rimPath(roadWheels),[...roadWheels.z].reverse(),track,1,rollers.map(rimPath),
);
export { layoutTrack };

// Model coordinates in metres. +Z forward, +X vehicle left.
const gray=0x4a525a, light=0x5e666e, dark=0x353a40, seam=0x42494f, rubber=0x2d2d2c;
const steel=0x525457, trackMetal=0x635c54, interior=0x777b6a;
const X=new T.Vector3(1,0,0), Y=new T.Vector3(0,1,0);
const TAU=2*Math.PI;

export function createVK3001H(){
  const materialCache=new Map(), geometries=new Map();
  const armor=[],modules=[],crewStations=[],wheels=[],tracks=[];
  const root=new T.Group();root.name='VK 30.01 (H)';
  const group=(parent,name,x=0,y=0,z=0)=>{
    const g=new T.Group();g.name=name;g.position.set(x,y,z);parent.add(g);return g;
  };
  const hull=group(root,'hull'),shell=group(hull,'Бронекорпус'),trim=group(hull,'Наружное оснащение');
  const floor=group(hull,'Элементы интерьера');
  const turret=group(hull,'turret',dims.turret.x,dims.turret.y,dims.turret.z);
  const turretShell=group(turret,'Броня башни'),turretTrim=group(turret,'Оснащение башни');
  const gun=group(turret,'gun',0,0.338,dims.gun.z);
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
    const along=vertices[1].clone().sub(vertices[0]).normalize(), across=normal.clone().cross(along);
    const outline=vertices.map(p=>new T.Vector2(p.dot(along),p.dot(across)));
    for(const [a,b,c] of T.ShapeUtils.triangulateShape(outline,[])){
      tri(outer[a],outer[b],outer[c]);tri(inner[a],inner[c],inner[b]);
    }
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
  // Constant-width welded hull with a stepped bow and continuous rear envelope.
  const hullHalf=.996;
  const top=[[-2.82,1.535],[-2.46,1.666],[-1.56,1.827],[1.77,1.827],[1.86,1.475],[2.64,1.435],[2.77,1.312]];
  const belly=[[-2.82,.94],[-2.45,.64],[-1.96,.448],[2.01,.448],[2.66,.63],[2.77,.82]];
  const contour=[...belly,...top.slice().reverse()];
  const sideAt=(s,[z,y])=>[s*hullHalf,y,z];
  for(const s of [-1,1])surface(shell,s===1?'Левый борт корпуса':'Правый борт корпуса',
    contour.map(p=>sideAt(s,p)),gray,'Борта корпуса');
  for(let i=0;i<belly.length-1;i++)surface(shell,'Днище корпуса',[
    sideAt(-1,belly[i]),sideAt(1,belly[i]),sideAt(1,belly[i+1]),sideAt(-1,belly[i+1])
  ],dark,'Крыша и днище корпуса');
  const roofPartNames=['Верхний кормовой скос','Настил моторного отделения','Крыша корпуса',
    'Лобовой лист отделения управления','Передний настил','Верхняя кромка носа'];
  for(let i=0;i<top.length-1;i++){
    surface(shell,roofPartNames[i],[sideAt(-1,top[i]),sideAt(1,top[i]),sideAt(1,top[i+1]),sideAt(-1,top[i+1])],
      i===3?gray:light,i>=3?'Лоб корпуса':'Крыша и днище корпуса');
  }
  surface(shell,'Кормовой лист корпуса',[sideAt(-1,belly[0]),sideAt(1,belly[0]),sideAt(1,top[0]),sideAt(-1,top[0])],gray,'Корма корпуса');
  surface(shell,'Высокая нижняя лобовая плита',[sideAt(-1,belly.at(-1)),sideAt(1,belly.at(-1)),sideAt(1,top.at(-1)),sideAt(-1,top.at(-1))],gray,'Лоб корпуса');

  const front=group(trim,'Фурнитура лба',0,1.634,1.829);
  front.rotation.x=-Math.atan2(.09,.352);
  box(front,'Рамка смотрового прибора водителя',.570,0,.006,.459,.176,.048,seam);
  box(front,'Подъёмная крышка водителя',.570,.024,.043,.395,.101,.053,gray).rotation.x=.16;
  box(front,'Смотровая щель водителя',.570,-.023,.053,.294,.024,.016,dark);
  for(const x of [.397,.743])boltZ(front,x,-.052,.033);
  pipe(front,'Основание курсовой установки',[-.583,0,-.030],[-.583,0,.042],.128,gray,.108,32);
  oval(front,'Сферическая маска курсовой установки',-.583,0,.037,.082,.083,.061,seam);
  pipe(front,'Выступ курсового пулемёта',[-.583,-.007,.088],[-.583,-.007,.226],.024,dark,.020,16);
  for(const dx of [-.067,.068])boltZ(front,dx,.106,.019,1,.011);
  const roofSlope=-Math.atan2(top[2][1]-top[1][1],top[2][0]-top[1][0]);
  for(const s of [-1,1]){
    hatchDeck(trim,'Люк отделения управления',s*.644,1.853,1.491,.441,.490,0);
    hatchDeck(trim,'Основная крышка моторного отделения',s*.48,1.782,-1.950,.684,.668,roofSlope);
    hatchDeck(trim,'Кормовая крышка моторного отделения',s*.491,1.648,-2.515,.579,.388,roofSlope);
    const fenderX=s*1.287,fenderWidth=.563;
    const fender=[[-2.927,1.103],[-2.62,1.365],[2.68,1.427],[2.91,1.273]];
    for(let i=0;i<fender.length-1;i++){
      const [z,y]=fender[i],[z2,y2]=fender[i+1];
      surface(trim,'Грязевой щиток',[
        [fenderX-fenderWidth/2,y,z],[fenderX+fenderWidth/2,y,z],
        [fenderX+fenderWidth/2,y2,z2],[fenderX-fenderWidth/2,y2,z2]
      ],i===1?gray:light,null,.031);
    }
    for(const z of [-2.36,-1.57,.27,1.49,2.49]){
      surface(trim,'Кронштейн грязевого щитка',[
        [s*.995,1.39,z],[s*1.42,1.397,z],[s*.995,1.218,z]
      ],dark);
      box(trim,'Планка крыла',fenderX,1.403+z*.010,z,.519,.021,.044,steel);
    }
    const escape=group(trim,'Бортовой эвакуационный люк',s*1.011,1.155,.711);
    escape.rotation.y=s*Math.PI/2;
    oval(escape,'Овальная рама',0,0,0,.397,.224,.028,seam);
    oval(escape,'Бронекрышка',0,0,.014,.371,.206,.027,gray);
    for(const x of [-.206,.206])
      pipe(escape,'Петля',[x-.053,-.132,.028],[x+.053,-.132,.028],.023,steel,.023,12);
    box(escape,'Рукоятка',0,.055,.047,.169,.031,.032,dark);
    const vent=group(trim,'Бортовой короб моторной вентиляции',s*1.056,1.533,-1.472);
    box(vent,'Броневой кожух',s*.004,0,0,.274,.267,1.063,gray);
    box(vent,'Рамка вентиляции',0,.136,0,.269,.026,.864,dark);
    for(let i=0;i<14;i++)box(vent,'Ламель',0,.149,(i-6.5)*.055,.229,.024,.023,steel);
    for(const z of [-.483,.483])box(vent,'Торцевая планка',0,0,z,.285,.277,.036,light);
    const lighting=group(trim,'Фара на крыле',fenderX,1.510,2.244);
    pipe(lighting,'Стойка',[0,-.092,0],[0,-.032,0],.032,dark);
    pipe(lighting,'Корпус фары',[0,0,-.049],[0,0,.065],.097,gray,.092,32);
    pipe(lighting,'Стекло в оправе',[0,0,.064],[0,0,.074],.073,0xa09e8d);
    box(lighting,'Заслонка фары',0,.016,.074,.153,.068,.018,seam);
    for(const [z,y] of [[2.775,.961],[-2.835,.958]]){
      ring(trim,'Буксирная серьга',s*.822,y,z,.075,.023,steel,X);
      pipe(trim,'Ось крепления серьги',[s*.785,y,z],[s*.871,y,z],.033,seam,.033,16);
    }
    for(const z of [-2.66,-1.62,1.79])
      ring(trim,'Подъёмная петля корпуса',s*.849,z>0?1.826:1.68,z,.049,.012,seam,X);
  }
  pipe(trim,'Кормовой глушитель',[-.686,1.086,-2.910],[.686,1.086,-2.910],.143,0x66554a);
  for(const [x,s] of [[-.621,-1],[.621,1]]){
    ring(trim,'Хомут глушителя',x,1.086,-2.910,.141,.017,dark,X);
    pipe(trim,'Выхлопной отвод',[x+s*.04,1.085,-2.91],[x+s*.152,1.225,-2.867],.063,0x68594c);
    ring(trim,'Наружное кольцо выхлопа',x+s*.153,1.230,-2.869,.061,.011,seam);
  }
  box(trim,'Кормовой кронштейн',0,1.487,-2.856,.71,.25,.113,gray).rotation.x=-.27;
  for(const s of [-1,1])box(trim,'Скоба кормового кронштейна',s*.339,1.424,-2.911,.047,.178,.062,dark);
  pipe(trim,'Инструмент на крыле',[1.271,1.454,.31],[1.271,1.454,1.403],.018,0x6b5b48,.018,12);
  box(trim,'Лопата',1.271,1.45,1.491,.164,.045,.271,seam);
  for(const z of [.54,1.19])box(trim,'Скоба инструмента',1.271,1.462,z,.086,.034,.037,steel);
  pipe(trim,'Опора антенны',[-1.043,1.590,-1.04],[-1.043,1.722,-1.04],.040,gray);
  pipe(trim,'Антенна',[-1.043,1.722,-1.04],[-1.022,3.193,-1.20],.008,dark,.003,12);

  // Krupp 0-Serie turret: low roof, clipped forward corners, bevelled rear and roof access.
  const bottomY=.040,turretHalf=.968,frontFoldZ=.048;
  const frontSlope=-.148,cheekLean=.248;
  const turretFrontZ=y=>T.MathUtils.lerp(.950,.846,(y-bottomY)/(.575-bottomY));
  function frontSide(s,y,z){
    return [s*(turretHalf+frontSlope*(z-frontFoldZ)-cheekLean*(y-bottomY)),y,z];
  }
  const rimBase=[[-.690,bottomY,turretFrontZ(bottomY)],[.690,bottomY,turretFrontZ(bottomY)],
    frontSide(1,bottomY,frontFoldZ),
    [.953,bottomY,-.516],[.684,bottomY,-.947],[.326,bottomY,-1.073],[-.326,bottomY,-1.073],
    [-.684,bottomY,-.947],[-.953,bottomY,-.516],frontSide(-1,bottomY,frontFoldZ)];
  const roof=[frontSide(-1,.575,turretFrontZ(.575)),frontSide(1,.575,turretFrontZ(.575)),
    frontSide(1,.645,frontFoldZ),[.823,.645,-.475],[.643,.645,-.832],[.297,.645,-.967],
    [-.297,.645,-.967],[-.643,.645,-.832],[-.823,.645,-.475],frontSide(-1,.645,frontFoldZ)];
  const turretRoofZone='Крыша и днище башни';
  surface(turretShell,'Передний скат крыши башни',[roof[0],roof[1],roof[2],roof[9]],light,turretRoofZone);
  surface(turretShell,'Крыша башни Krupp',roof.slice(2),light,turretRoofZone);
  const bottomSideCut=s=>frontSide(s,bottomY,.365);
  const underside=[rimBase[0],rimBase[1],bottomSideCut(1),...rimBase.slice(2),bottomSideCut(-1)];
  surface(turretShell,'Днище башни',underside.map(([x,y,z])=>[x,y-.009,z]),gray,turretRoofZone,.032);
  for(let i=2;i<rimBase.length-1;i++){
    const j=i+1;
    surface(turretShell,'Бронелист борта или кормы башни',[
      rimBase[i],rimBase[j],roof[j],roof[i]
    ],gray,'Борта и корма башни');
  }
  for(const [s,frontCorner,sideCorner] of [[-1,0,9],[1,1,2]]){
    const toe=rimBase[frontCorner],clip=frontSide(s,.302,turretFrontZ(.302)),bottomCut=bottomSideCut(s);
    const rear=rimBase[sideCorner];
    const topFront=roof[frontCorner],topRear=roof[sideCorner];
    surface(turretShell,'Передний бортовой лист башни',[topFront,clip,bottomCut,rear,topRear],gray,'Борта и корма башни');
    surface(turretShell,'Нижний диагональный скос башни',[toe,bottomCut,clip],gray,'Лоб башни');
    surface(turretShell,'Передняя полоса у маски',[
      [s*.590,bottomY,turretFrontZ(bottomY)],toe,clip,topFront,[s*.590,.575,turretFrontZ(.575)]
    ],gray,'Лоб башни');
  }
  surface(turretShell,'Верхняя перемычка маски',[
    [-.639,.568,.838],[.639,.568,.838],[.639,.553,.962],[-.639,.553,.962]
  ],gray,'Лоб башни');
  surface(turretShell,'Нижняя перемычка маски',[
    [-.639,bottomY,turretFrontZ(bottomY)],[.639,bottomY,turretFrontZ(bottomY)],[.639,.137,.958],[-.639,.137,.958]
  ],gray,'Лоб башни');
  surface(turretShell,'Внутренняя стенка ниши маски',[
    [-.642,.102,.814],[.642,.102,.814],[.642,.573,.814],[-.642,.573,.814]
  ],dark,'Лоб башни');
  pipe(turretTrim,'Подбашенное кольцо',[0,-.016,0],[0,.043,0],.830,seam);

  const maskWidth=.626;
  const maskProfile=[[-.229,.083],[-.187,.113],[-.125,.136],[-.055,.149],[.035,.145],[.111,.130],[.177,.111],[.224,.089]];
  const maskXYZ=[],maskTriangles=[];
  for(const [y,z] of maskProfile)for(const s of [-1,1])maskXYZ.push(s*maskWidth,y,z);
  for(let i=2;i<maskXYZ.length/3;i+=2)maskTriangles.push(i-2,i-1,i,i-1,i+1,i);
  const maskGeom=new T.BufferGeometry();
  maskGeom.setAttribute('position',new T.Float32BufferAttribute(maskXYZ,3));maskGeom.setIndex(maskTriangles);maskGeom.computeVertexNormals();
  const mask=mesh(gun,'Наружная гнутая маска',maskGeom,gray);
  mask.userData={zone:'Маска',base:gray};armor.push(mask);
  const maskEnds=[maskProfile[0],maskProfile.at(-1)];
  for(const [i,[y,z]] of maskEnds.entries()){
    const backY=y+(i===0?-.024:-.020),backZ=-.124;
    surface(gun,i===0?'Нижний загиб маски':'Верхний загиб маски',[
      [-maskWidth,y,z],[maskWidth,y,z],[maskWidth,backY,backZ],[-maskWidth,backY,backZ]
    ],gray,'Маска');
  }
  const shoulder=new T.Shape();
  shoulder.moveTo(-.104,-.150);
  shoulder.lineTo(.019,-.145);
  shoulder.quadraticCurveTo(.098,-.076,.122,-.026);
  shoulder.quadraticCurveTo(.135,.015,.097,.067);
  shoulder.lineTo(.028,.144);
  shoulder.lineTo(-.109,.151);
  shoulder.closePath();
  const shoulderGeo=new T.ExtrudeGeometry(shoulder,{
    depth:.055,curveSegments:8,bevelSegments:3,bevelSize:.019,bevelThickness:.016
  });
  for(const s of [-1,1]){
    const profile=maskProfile.map(([y,z])=>[s*maskWidth,y,z]);
    surface(gun,'Торцевая щека маски',[[s*maskWidth,-.253,-.124],...profile,[s*maskWidth,.204,-.124]],gray,'Маска');
    mesh(turretTrim,'Неподвижная боковая опора маски',shoulderGeo,gray,s*.653,.321,.882).scale.x=s;
    for(const y of [.274,.369])boltZ(turretTrim,s*.724,y,.947,1,.021);
  }
  const frontDetails=group(gun,'Внешние детали оружейной установки');
  const sleeve=group(frontDetails,'Массивный кожух короткой пушки',.010,-.005,0);
  const outline=new T.Shape();
  const halfWidth=.196,middleHeight=.127,edgeHeight=.093,shoulderX=.064,corner=.021;
  outline.moveTo(-shoulderX,-middleHeight);
  outline.quadraticCurveTo(0,-.131,shoulderX,-middleHeight);
  outline.lineTo(halfWidth-corner,-edgeHeight-.008);
  outline.quadraticCurveTo(halfWidth,-edgeHeight,halfWidth,-edgeHeight+corner);
  outline.lineTo(halfWidth,edgeHeight-corner);
  outline.quadraticCurveTo(halfWidth,edgeHeight,halfWidth-corner,edgeHeight+.008);
  outline.lineTo(shoulderX,middleHeight);
  outline.quadraticCurveTo(0,.131,-shoulderX,middleHeight);
  outline.lineTo(-halfWidth+corner,edgeHeight+.008);
  outline.quadraticCurveTo(-halfWidth,edgeHeight,-halfWidth,edgeHeight-corner);
  outline.lineTo(-halfWidth,-edgeHeight+corner);
  outline.quadraticCurveTo(-halfWidth,-edgeHeight,-halfWidth+corner,-edgeHeight-.008);
  outline.closePath();
  const housingGeo=new T.ExtrudeGeometry(outline,{
    depth:.323,curveSegments:10,bevelSegments:3,bevelSize:.018,bevelThickness:.018
  });
  const housing=mesh(sleeve,'Кожух со скруглениями и суженными краями',housingGeo,gray,0,0,.138);
  housing.userData={zone:'Маска',base:gray};armor.push(housing);
  pipe(sleeve,'Круглый переход к стволу',[0,0,.471],[0,0,.601],.133,light,.088,40);
  const boreTube=new T.Mesh(barrelGeometry([[.573,.085],[.925,.076],[.925,.079],[dims.gun.muzzle,.080]],.0375,36),barrelMaterial(material(light)));
  boreTube.name='Ствол с каналом';
  group(sleeve,'barrel').add(boreTube);
  for(const s of [-1,1])boltZ(sleeve,s*.150,.081,.477,1,.018);
  pipe(frontDetails,'Накладка спаренной установки',[-.407,.033,.119],[-.407,.033,.176],.055,gray,.048,20);
  pipe(frontDetails,'Выступ спаренного пулемёта',[-.407,.033,.169],[-.407,.033,.285],.024,dark,.019,20);
  for(const x of [.362,.421])pipe(frontDetails,'Глазок прицела',[x,.004,.137],[x,.004,.154],.015,dark,.015,12);

  const cupola=group(turretTrim,'Низкая командирская башенка',0,.645,-.560);
  pipe(cupola,'Нижнее кольцо',[0,-.006,0],[0,.047,0],.340,gray,.329,40);
  pipe(cupola,'Теневой пояс',[0,.044,0],[0,.113,0],.305,dark,.305,40);
  for(let i=0;i<7;i++){
    const a=i*TAU/7;
    const scope=group(cupola,'Смотровой сегмент командирской башенки',.309*Math.sin(a),.077,.309*Math.cos(a));
    scope.rotation.y=a;
    box(scope,'Прибор наблюдения',0,0,0,.170,.050,.037,gray);
    box(scope,'Смотровое стекло',0,.002,.021,.115,.022,.012,seam);
    box(scope,'Стойка кольца',.096,0,-.008,.036,.078,.050,steel);
  }
  pipe(cupola,'Плоская крышка башенки',[0,.112,0],[0,.145,0],.349,light,.345,40);
  pipe(cupola,'Люк командира',[0,.145,0],[0,.158,0],.280,gray,.277,40);
  box(cupola,'Шарнир крышки',0,.156,-.252,.136,.043,.070,steel);
  for(const s of [-1,1]){
    const topHatch=hatchDeck(turretTrim,'Люк в крыше башни',s*.471,.658,-.281,.376,.642,.033);
    topHatch.rotation.y=s*.16;
    box(turretTrim,'Неподвижный перископ крыши',s*.480,.648,.437,.163,.083,.140,gray).rotation.y=-s*.14;
    box(turretTrim,'Смотровое стекло крыши',s*.480,.651,.508,.109,.023,.019,seam);
    ring(turretTrim,'Подъёмная серьга башни',s*.779,.588,.690,.042,.011,dark,X);
    const sideVisor=group(turretTrim,'Смотровая крышка борта башни',s*.896,.383,.025);
    sideVisor.rotation.set(0,s*Math.PI/2,0);
    sideVisor.rotateX(-.206);
    box(sideVisor,'Окантовка',0,0,0,.294,.178,.042,seam);
    box(sideVisor,'Бронекрышка',0,0,.029,.261,.143,.042,gray);
    box(sideVisor,'Щель',0,-.025,.053,.142,.017,.014,dark);
    const rearPlug=group(turretTrim,'Круглая пробка кормовой амбразуры',s*.532,.352,-.951);
    rearPlug.rotation.y=Math.PI-s*.41;
    pipe(rearPlug,'Фланец',[0,0,-.050],[0,0,.016],.109,gray,.104,30);
    pipe(rearPlug,'Круглая крышка',[0,0,.016],[0,0,.027],.077,light,.076,30);
    for(const y of [-.045,.047])boltZ(rearPlug,0,y,.027,1,.013);
  }
  pipe(turretTrim,'Круглый колпак вентиляции',[.444,.587,.718],[.444,.640,.718],.115,gray,.111,30);
  pipe(turretTrim,'Кромка вентиляции',[.444,.636,.718],[.444,.646,.718],.130,light,.125,30);

  const road=roadWheels.z;
  function wheelDisk(p,name,x,w,r,color){
    return pipe(p,name,[x-w/2,0,0],[x+w/2,0,0],r,color,r,36);
  }
  function hubBolts(p,x,r,s,n){
    for(let i=0;i<n;i++){
      const a=i*TAU/n,y=r*Math.sin(a),z=r*Math.cos(a);
      pipe(p,'Болт ступицы',[x,y,z],[x+s*.012,y,z],.014,steel,.014,6);
    }
  }
  function rim(s,z,y,r,type,index=0){
    const axle=group(hull,type,s*track.x,y,z),rotation=group(axle,'Вращающиеся детали');
    const roadIndex=road.indexOf(z);
    const wheelIndex=type==='Опорный каток' ? roadIndex : road.length+wheels.length;
    axle.name=`wheel:${s}:${wheelIndex}`;
    axle.userData={side:s,radius:r};
    wheels.push(axle);
    if(type==='Опорный каток'){
      // Alternating narrow and wide pairs share the same contact line.
      const spacing=index%2===0?.065:.168;
      axle.userData.pairSpacing=spacing;
      for(const side of [-1,1]){
        const x=side*spacing;
        wheelDisk(rotation,'Резиновый бандаж',x,.078,r,rubber);
        wheelDisk(rotation,'Стальной диск',x+side*.025,.057,r*.888,gray);
        ring(rotation,'Обод катка',x+side*.050,0,0,r*.834,.012,light,X);
        wheelDisk(rotation,'Крышка ступицы катка',x+side*.053,.034,r*.323,light);
      }
      wheelDisk(rotation,'Труба ступицы',0,2*spacing+.069,r*.235,seam);
      hubBolts(rotation,s*(spacing+.070),r*.228,s,7);
      if(index%2===1){
        for(let i=0;i<20;i++){
          const a=i*TAU/20,y=r*.738*Math.cos(a),z=r*.738*Math.sin(a);
          pipe(rotation,'Крепёж наружного диска',[s*.219,y,z],[s*.231,y,z],.013,steel,.013,6);
        }
      }
      return axle;
    }
    if(type==='Поддерживающий ролик'){
      wheelDisk(rotation,'Бандаж ролика',0,.248,r,rubber);
      wheelDisk(rotation,'Диск ролика',s*.126,.042,r*.800,gray);
      wheelDisk(rotation,'Крышка ступицы',s*.151,.043,r*.467,light);
      hubBolts(rotation,s*.172,r*.351,s,5);
      return;
    }
    const drive=z>0;
    const spokes=drive?10:8;
    for(const side of [-1,1]){
      const x=side*.167;
      ring(rotation,'Рабочий обод колеса',x,0,0,r*.882,.030,light,X);
      ring(rotation,'Внутреннее ребро обода',x,0,0,r*.799,.016,steel,X);
      for(let i=0;i<spokes;i++){
        const a=i*TAU/spokes;
        const spoke=box(rotation,'Спица',x,r*.559*Math.cos(a),r*.559*Math.sin(a),
          .072,r*.64,drive?.080:.064,gray);
        spoke.rotation.x=a;
      }
      if(drive)for(let i=0;i<16;i++){
        const a=(i+.5)*TAU/16;
        const tooth=box(rotation,'Зуб венца',x,(r-.018)*Math.cos(a),(r-.018)*Math.sin(a),.080,.084,.073,steel);
        tooth.rotation.x=a;
      }
    }
    wheelDisk(rotation,'Ступица',0,.359,r*.356,gray);
    wheelDisk(rotation,'Крышка ступицы',s*.185,.062,r*.240,light);
    hubBolts(rotation,s*.213,r*.216,s,8);
  }
  function suspension(s, axles){
    const unit=module(hull,s===1?'Торсионная подвеска · левая':'Торсионная подвеска · правая','Ходовая часть',s*1.003,.552,0);
    for(const [i,wheel] of axles.entries()){
      const z=wheel.position.z-unit.position.z, axleY=wheel.position.y-unit.position.y;
      const reach=i%2===0?.252:.328;
      pipe(unit,'Ось балансира',[s*-.045,.162,z+.162],[s*.093,.162,z+.162],.089,dark);
      const pivot=[s*.088,.162,z+.162], axle=[s*.136,axleY,z];
      const arm=pipe(unit,'Балансир',pivot,axle,.072,gray,.068);
      arm.userData.suspensionArm={wheel:wheel.name,length:arm.scale.y};
      const shift=unit.position.x-wheel.position.x;
      pipe(wheel,'Ось пары катков',[shift+s*.098,0,0],[shift+s*reach,0,0],.057,seam);
      box(unit,'Ограничитель хода',s*.049,.274,z+.079,.123,.094,.137,gray);
    }
    for(const wheel of [axles[0],axles.at(-1)]){
      const z=wheel.position.z-unit.position.z;
      pipe(unit,'Корпус амортизатора',[s*.061,.446,z+.023],[s*.117,.108,z-.032],.063,gray);
      const rod=pipe(unit,'Шток амортизатора',[s*.115,.117,z-.034],[s*.134,-.097,z-.002],.032,steel);
      rod.userData.suspensionArm={wheel:wheel.name,length:rod.scale.y};
    }
  }

  for(const s of [-1,1]){
    const axles=road.map((z,i)=>rim(s,z,roadWheels.y,roadWheels.r,'Опорный каток',i));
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
    linkPart('Шарнир трака',0,0,.035,.514,.038,.046,trackMetal);
    linkPart('Заднее ребро трака',0,0,-.035,.514,.032,.035,trackMetal);
    for(const u of [-1,1]){
      linkPart('Перемычка башмака',u*.183,0,0,.111,.032,.122,trackMetal);
      linkPart('Гребень',u*.060,.032,0,.038,.093,.054,steel,-u*.23);
    }
    linkPart('Грунтозацеп',0,-.017,.034,.512,.017,.024,0x777064);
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

  box(floor,'Пол обитаемого отделения',0,.502,.363,1.91,.067,2.99,interior);
  box(floor,'Закрытая моторная перегородка',0,1.103,-1.151,1.97,1.264,.042,interior);
  const engine=module(hull,'Двигатель Maybach HL 116','Силовая установка',0,.991,-1.947);
  box(engine,'Картер',0,-.135,0,.602,.34,1.234,0x697a65);
  box(engine,'Ряд цилиндров',0,.141,-.021,.416,.358,1.144,0x78896d);
  box(engine,'Продольная клапанная крышка',0,.338,-.021,.368,.092,1.090,0x91a187);
  for(let i=0;i<6;i++){
    const z=(i-2.5)*.171;
    pipe(engine,'Крепление крышки',[.065,.382,z],[.065,.407,z],.021,steel,.021,10);
    pipe(engine,'Условный патрубок',[.205,.17,z],[.325,.059,z],.030,0x828671);
  }
  const cooling=module(hull,'Радиаторы и вентиляторы','Охлаждение',0,1.171,-1.990);
  for(const s of [-1,1]){
    box(cooling,'Радиатор',s*.726,0,-.223,.349,.296,.573,0x688885);
    for(let i=0;i<11;i++)box(cooling,'Ребро радиатора',s*.726,.154,-.456+i*.045,.323,.018,.013,0xa0b2a7);
    ring(cooling,'Кольцо вентилятора',s*.698,.106,.299,.192,.027,0x88a09a);
    for(let i=0;i<6;i++){
      const a=i*TAU/6;
      box(cooling,'Лопасть',s*.698+.084*Math.sin(a),.105,.299+.084*Math.cos(a),.046,.024,.147,0x658984).rotation.y=a+.34;
    }
  }
  const fuel=module(hull,'Топливные баки','Силовая установка',0,.775,-1.821);
  for(const s of [-1,1]){
    box(fuel,'Объём бака',s*.751,0,.067,.386,.330,1.04,0xa0956d);
    for(const z of [-.287,.340])box(fuel,'Стяжная лента',s*.751,.013,z,.402,.349,.034,seam);
  }
  const transmission=module(hull,'КПП и бортовые передачи','Трансмиссия',0,.953,2.029);
  box(transmission,'Картер коробки',0,-.032,-.219,.625,.445,.716,0x8b7d67);
  pipe(transmission,'Поперечный кожух',[-.956,-.020,.196],[.956,-.020,.196],.141,0xa19275);
  for(const s of [-1,1])pipe(transmission,'Бортовой редуктор',[s*.927,-.02,.196],[s*1.061,-.02,.196],.211,0x897b63);
  const shaft=module(hull,'Карданный вал','Трансмиссия',0,.626,.328);
  pipe(shaft,'Кожух продольного вала',[0,0,-1.68],[0,0,1.34],.078,0x8b876d);
  for(const z of [-1.29,-.60,.24,.99])pipe(shaft,'Муфта',[0,0,z-.037],[0,0,z+.037],.101,0xa69776);
  const rack=module(hull,'Бортовые боеукладки','Снабжение',0,.826,-.172);
  for(const s of [-1,1])for(const z of [-.583,-.110,.363]){
    box(rack,'Короб укладки',s*.821,0,z,.271,.566,.411,0x8d775e);
    for(const u of [-.129,0,.129])box(rack,'Скоба',s*.821,.296,z+u,.244,.030,.030,0xb4a078);
  }
  const radio=module(hull,'Радиостанция','Связь',-.758,1.245,1.475);
  for(const y of [-.115,.061]){
    box(radio,'Блок радиостанции',0,y,0,.369,.160,.271,0x687186);
    for(const x of [-.101,0,.108])pipe(radio,'Ручка',[x,y,-.133],[x,y,-.158],.017,dark);
  }
  const driveControls=module(hull,'Приборы и органы управления','Управление',.622,1.321,1.460);
  box(driveControls,'Панель приборов',0,.061,.138,.443,.161,.084,0x68808b);
  for(const x of [-.128,0,.128])pipe(driveControls,'Шкала',[x,.061,.095],[x,.061,.081],.032,0x343f49);
  for(const s of [-1,1])pipe(driveControls,'Рычаг',[s*.171,-.51,-.021],[s*.171,.041,-.198],.021,steel,.026,12);
  const traverse=module(turret,'Погон и механизм поворота башни','Башня',0,-.052,0);
  ring(traverse,'Кольцо погона',0,0,0,.814,.042,0x9d8b6d);
  for(let i=0;i<40;i++){
    const a=i*TAU/40;
    box(traverse,'Венец',.778*Math.sin(a),-.029,.778*Math.cos(a),.032,.044,.055,0xb29b74).rotation.y=a;
  }
  box(traverse,'Узел поворота',.631,-.124,.259,.195,.283,.277,0x907a63);
  ring(traverse,'Маховик',.563,.022,.247,.089,.015,seam,X);
  const breech=module(gun,'Казённая часть KwK 37','Вооружение',.010,-.043,-.337);
  box(breech,'Корпус',0,.009,0,.428,.288,.461,0x729085);
  box(breech,'Люлька',0,-.099,.119,.463,.103,.683,0x627e77);
  pipe(breech,'Внутренняя секция',[0,.023,.208],[0,.023,.457],.117,0x81958c);
  const bowMount=module(hull,'Внутренняя часть курсовой установки','Вооружение',-.583,1.610,1.651);
  box(bowMount,'Условный кожух',0,0,0,.147,.157,.315,0x9c9077);
  const sight=module(turret,'Прицел башни','Оптика',.442,.320,.590);
  pipe(sight,'Тубус',[0,0,-.102],[0,0,.229],.053,0x67817f);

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
  seated(crewHull,'Механик-водитель',.579,.732,1.092,0,0x448a9c,1.03);
  seated(crewHull,'Радист',-.598,.727,1.058,0,0xb0884b,1.01);
  seated(crewTurret,'Наводчик',.516,-.231,.219,0,0x619268,.98);
  seated(crewTurret,'Заряжающий',-.518,-.228,-.114,.73,0x89759e,1.01);
  seated(crewTurret,'Командир',0,.032,-.643,0,0x9b5f54,1);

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
