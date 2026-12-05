import * as THREE from 'three';

const clamp = THREE.MathUtils.clamp;

/** Fixed world-space basin. All distances in metres, all times in seconds.
 * depthAt(x,z) is signed depth below level. Zero and negative values are land.
 * Body coordinates describe the centre of an oriented bounding box, yaw in radians.
 */
export function createWater({
  width = 32, length = 40, cellsX = 120, cellsZ = 152,
  x = 0, z = 0, level = 0, depthAt = () => 2,
  wind = 0.45, foamStrength = 1, damping = 0.19
} = {}) {
  if (![width,length,cellsX,cellsZ,x,z,level,wind,foamStrength,damping].every(Number.isFinite)
    || width<=0 || length<=0 || !Number.isInteger(cellsX) || !Number.isInteger(cellsZ)
    || Math.min(cellsX,cellsZ)<4 || damping<0) throw new RangeError('Invalid basin parameters');
  const nx=cellsX+1, nz=cellsZ+1, size=nx*nz;
  const dx=width/cellsX, dz=length/cellsZ, x0=x-width/2, z0=z-length/2;
  const field=()=>new Float32Array(size);
  const wet = [];
  const depth=field(), height=field(), velocity=field(), footprint=field();
  const shoreGain=field(), shoreDecay=field();
  const fluxX=field(), fluxZ=field(), source=field();
  const lastSource=field(),surfaceContact=field();
  let foam=field(), nextFoam=field(), pending=0, time=0;
  const geometry=new THREE.PlaneGeometry(width,length,cellsX,cellsZ);
  geometry.rotateX(-Math.PI/2);
  const pos=geometry.attributes.position;
  const normals=geometry.attributes.normal;
  normals.setUsage(THREE.DynamicDrawUsage);
  // PlaneGeometry rows progress from -Z to +Z after rotation.
  const signal=new THREE.BufferAttribute(new Float32Array(size*3),3).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('signal',signal);
  pos.setUsage(THREE.DynamicDrawUsage);
  let maxDepth=0;
  for(let j=0;j<nz;j++) for(let i=0;i<nx;i++){
    const k=j*nx+i, d=depthAt(x0+i*dx,z0+j*dz);
    if(!Number.isFinite(d))throw new RangeError('depthAt must return finite depths');
    if(d>0)wet.push(k);
    depth[k]=d; maxDepth=Math.max(maxDepth,d);
    signal.array[3*k+1]=d;
  }
  // Face coefficients for div(g D grad h). A dry interface has zero normal flux.
  const waveDepth=d=>Math.max(0,Math.min(3,d));
  for(let k=0;k<size;k++){
    const d=waveDepth(depth[k]);
    if(k%nx<cellsX)fluxX[k]=9.81*Math.min(d,waveDepth(depth[k+1]))/(dx*dx);
    if(k+nx<size)fluxZ[k]=9.81*Math.min(d,waveDepth(depth[k+nx]))/(dz*dz);
  }
  // Long river grids contain mostly dry land. Do not send those triangles to the GPU.
  const triangles = [], indices = geometry.index.array;
  for (let i=0;i<indices.length;i+=3) {
    const a=indices[i],b=indices[i+1],c=indices[i+2];
    if(depth[a]>0||depth[b]>0||depth[c]>0)triangles.push(a,b,c);
  }
  geometry.setIndex(triangles);
  const step=Math.min(1/45,.82/Math.sqrt(Math.max(.01,9.81*waveDepth(maxDepth))*(1/dx**2+1/dz**2)));
  // An absorbing shallow-water band. Precompute its gain and per-step
  // damping so the wind, passing hulls and impact waves share one shoreline.
  for (const k of wet) {
    const gain=THREE.MathUtils.smoothstep(depth[k],0,1);
    shoreGain[k]=gain;
    shoreDecay[k]=Math.exp(-(damping + 5*(1-gain)**2)*step);
  }
  const options={wind:clamp(wind,0,1.5),foamStrength:clamp(foamStrength,0,2)};
  const material=new THREE.ShaderMaterial({
    side:THREE.DoubleSide,transparent:true,depthWrite:false,
    fog:true,
    uniforms:THREE.UniformsUtils.merge([THREE.UniformsLib.fog,
      {uTime:{value:0},uWind:{value:options.wind},uFoam:{value:options.foamStrength}}]),
    vertexShader:`
      #include <fog_pars_vertex>
      attribute vec3 signal;
      varying vec3 vWorld; varying vec3 vSignal; varying vec3 vNormal;
      void main(){vec4 w=modelMatrix*vec4(position,1.);vWorld=w.xyz;vSignal=signal;
        vNormal=mat3(modelMatrix)*normal;
        vec4 mvPosition=viewMatrix*w;gl_Position=projectionMatrix*mvPosition;
        #include <fog_vertex>
      }
    `,
    fragmentShader:`
      #include <fog_pars_fragment>
      uniform float uTime,uWind,uFoam; varying vec3 vWorld; varying vec3 vSignal; varying vec3 vNormal;
      float hash(vec2 p){return fract(sin(dot(mod(p,127.),vec2(127.1,311.7)))*43758.5453);}
      float noise(vec2 p){vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
      void main(){
        float dep=vSignal.y; if(dep<.015)discard;
        vec2 p=vWorld.xz; float t=uTime;
        vec3 n=normalize(vNormal);
        float bands=sin(dot(p,vec2(2.2,3.8))+1.15*t+1.6*noise(p*.5));
        float rip=sin(dot(p,vec2(3.2,-2.8))-1.4*t);
        n=normalize(n+vec3(.024*(rip+bands),0.,.043*bands)*uWind*smoothstep(.0,.55,dep));
        vec3 viewDir=normalize(cameraPosition-vWorld);
        float fres=pow(1.-clamp(dot(viewDir,n),0.,1.),3.);
        vec3 base=mix(vec3(.092,.34,.248),vec3(.014,.125,.146),smoothstep(.05,2.4,dep));
        vec3 refl=reflect(-viewDir,n);
        vec3 sky=mix(vec3(.27,.44,.47),vec3(.62,.77,.79),smoothstep(.04,.8,refl.y));
        vec3 color=mix(base,sky,.15+.68*fres);
        color+=vec3(.98,.85,.58)*.73*pow(max(dot(refl,normalize(vec3(-.5,.65,-.3))),0.),85.);
        float lace=noise(p*7.+vec2(.13*t,0.))*.65+noise(p*21.)*.35;
        float f=clamp(vSignal.x*uFoam,0.,1.);
        float white=smoothstep(.45,.83,f*.57+lace*.57)*smoothstep(.0,.13,f);
        white*=.42+.58*smoothstep(.18,.63,lace);
        color=mix(color,vec3(.87,.95,.89),white*.96);
        float bank=smoothstep(.015,.20,dep);
        float bodyContact=clamp(vSignal.z,0.,1.);
        float opacity=clamp(.26+.25*dep+.42*fres,.22,.93)*(1.-.32*bodyContact);
        gl_FragColor=vec4(color,bank*mix(opacity,.98,white));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }
    `
  });
  const mesh=new THREE.Mesh(geometry,material);
  mesh.name='Water surface';mesh.position.set(x,level,z);mesh.renderOrder=2;
  mesh.frustumCulled=false;
  // A fixed pool draws the entire spray in one call. Coordinates are local to the lake.
  const capacity=2304, drops=[];
  const spray=new THREE.InstancedMesh(new THREE.SphereGeometry(1,6,4),
    new THREE.MeshStandardMaterial({
      color:0xf0f8f2,emissive:0xcadcd3,emissiveIntensity:.62,roughness:.50
    }),capacity);
  spray.name='Water spray';spray.count=0;spray.renderOrder=3;spray.frustumCulled=false;
  spray.instanceMatrix.setUsage(THREE.DynamicDrawUsage);mesh.add(spray);
  const dummy=new THREE.Object3D(),up=new THREE.Vector3(0,1,0),direction=new THREE.Vector3();
  let seed=54733, sprayCredit=0,sourceReady=false,sourceElapsed=0;
  function random(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;}
  function droplet(px,pz,impact,nx,nz){
    if(drops.length>=capacity)return;
    const surface=sample(px,pz);
    if(!surface)return;
    const angle=Math.atan2(nz,nx)+(random()-.5)*1.6;
    const lateral=(.32+random()*.49)*impact;
    drops.push({x:px-x,y:surface.height-level+.022,z:pz-z,vx:Math.cos(angle)*lateral,
      vz:Math.sin(angle)*lateral,vy:(.40+.41*random())*impact+.40,
      radius:(.0075+.0095*random())*(1+.18*impact),age:0});
  }
  // Spread returning aerated water across the four adjoining wet grid nodes.
  function depositFoam(d){
    const u=(d.x+width*.5)/dx,v=(d.z+length*.5)/dz;
    const i=clamp(Math.floor(u),0,cellsX-1),j=clamp(Math.floor(v),0,cellsZ-1);
    const fx=u-i,fz=v-j;
    const amount=Math.min(.045,1.8*d.radius*d.radius*(1+Math.abs(d.vy))/(dx*dz));
    for(let row=0;row<2;row++)for(let col=0;col<2;col++){
      const k=(j+row)*nx+i+col;
      if(depth[k]>0)foam[k]=Math.min(1,foam[k]+amount*(col?fx:1-fx)*(row?fz:1-fz));
    }
  }
  function moveDrops(){
    for(let i=drops.length-1;i>=0;i--){
      const d=drops[i];d.age+=step;d.vy-=9.81*step;
      d.x+=d.vx*step;d.y+=d.vy*step;d.z+=d.vz*step;
      if(d.vy<0){
        const surface=sample(d.x+x,d.z+z);
        if(!surface||d.y<=surface.height-level||d.age>2){
          if(surface&&d.y<=surface.height-level)depositFoam(d);
          drops[i]=drops[drops.length-1];drops.pop();
        }
      }
    }
  }
  function drawDrops(){
    spray.count=drops.length;
    drops.forEach((d,i)=>{
      dummy.position.set(d.x,d.y,d.z);
      direction.set(d.vx,d.vy,d.vz).normalize();dummy.quaternion.setFromUnitVectors(up,direction);
      dummy.scale.set(d.radius,d.radius*(1.15+.19*Math.abs(d.vy)),d.radius);
      dummy.updateMatrix();spray.setMatrixAt(i,dummy.matrix);
    });
    spray.instanceMatrix.needsUpdate=true;
  }
  const bodies=new Map();
  function setBody(id,body){
    const {x,y,z,width,length,height,yaw=0}=body;
    if(![x,y,z,width,length,height,yaw].every(Number.isFinite)||Math.min(width,length,height)<=0)
      throw new RangeError('Invalid water interactor');
    bodies.set(id,{x,y,z,width,length,height,yaw});
  }
  function displace(){
    source.fill(0);surfaceContact.fill(0);
    for(const b of bodies.values()){
      const vertical=clamp(level-(b.y-b.height/2),0,b.height);
      if(vertical===0)continue;
      const c=Math.cos(b.yaw),s=Math.sin(b.yaw);
      const halfW=b.width*.5+Math.max(dx,b.width*.27),halfL=b.length*.5+Math.max(dz,b.length*.27);
      const rx=Math.abs(c)*halfW+Math.abs(s)*halfL;
      const rz=Math.abs(s)*halfW+Math.abs(c)*halfL;
      const i0=Math.max(0,Math.floor((b.x-rx-x0)/dx)), i1=Math.min(cellsX,Math.ceil((b.x+rx-x0)/dx));
      const j0=Math.max(0,Math.floor((b.z-rz-z0)/dz)), j1=Math.min(cellsZ,Math.ceil((b.z+rz-z0)/dz));
      // Deeply submerged bodies cease generating surface wakes.
      const coupling=Math.exp(-Math.max(0,level-b.y-b.height/2)*2.8);
      for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){
        const k=j*nx+i;if(depth[k]<=0)continue;
        const px=x0+i*dx-b.x,pz=z0+j*dz-b.z;
        const ax=(px*c-pz*s)/halfW,az=(px*s+pz*c)/halfL;
        const u=Math.max(0,1-ax*ax-az*az);
        const mask=u*u*(3-2*u);
        source[k]+=mask*Math.min(vertical,depth[k])*coupling;
        if(b.y+b.height/2>=level&&mask>.03)surfaceContact[k]=1;
      }
    }
  }
  function contactSpray(){
    if(sourceReady){
      for(let j=1;j<cellsZ;j++)for(let i=1;i<cellsX;i++){
        const k=j*nx+i;
        if(!surfaceContact[k])continue;
        const rate=(source[k]-lastSource[k])/sourceElapsed;
        // Positive displaced volume per area per second is a local impact proxy.
        if(rate<=.18)continue;
        const impact=Math.min(4,rate);
        sprayCredit+=60*(impact-.18)*impact*dx*dz*sourceElapsed;
        const count=Math.floor(sprayCredit);sprayCredit-=count;
        for(let n=0;n<Math.min(48,count);n++){
          droplet(x0+(i+random()-.5)*dx,z0+(j+random()-.5)*dz,impact,
            (source[k-1]-source[k+1])/dx,(source[k-nx]-source[k+nx])/dz);
        }
      }
    }
    sourceReady=true;lastSource.set(source);sourceElapsed=0;
  }
  const follow=1-Math.exp(-step/.26);
  function advance(){
    const fade=Math.exp(-step*.54);
    for(const k of wet){
      const h=height[k];
      let a=0;
      if(fluxX[k])a+=fluxX[k]*(height[k+1]-h);
      if(fluxZ[k])a+=fluxZ[k]*(height[k+nx]-h);
      if(k%nx&&fluxX[k-1])a+=fluxX[k-1]*(height[k-1]-h);
      if(k>=nx&&fluxZ[k-nx])a+=fluxZ[k-nx]*(height[k-nx]-h);
      velocity[k]=(velocity[k]+a*step)*shoreDecay[k];
    }
    for(const k of wet){
      const change=(source[k]-footprint[k])*follow;
      footprint[k]+=change;
      height[k]=clamp(height[k]+step*velocity[k]+.44*change,-1.2,1.2);
      const breaking=Math.max(0,Math.abs(velocity[k])-.30)*Math.min(2,1/(depth[k]+.15));
      // Local diffusion gives froth a fringe; decay leaves an intermittent wake.
      const f=foam[k];
      let spread=0;
      if(fluxX[k])spread+=foam[k+1]-f;
      if(fluxZ[k])spread+=foam[k+nx]-f;
      if(k%nx&&fluxX[k-1])spread+=foam[k-1]-f;
      if(k>=nx&&fluxZ[k-nx])spread+=foam[k-nx]-f;
      nextFoam[k]=clamp(f*fade+.9*step*spread+2.8*Math.abs(change)+.8*step*breaking,0,1);
    }
    [foam,nextFoam]=[nextFoam,foam];time+=step;moveDrops();
  }
  function update(dt){
    if(!Number.isFinite(dt)||dt<0)throw new RangeError('Invalid delta time');
    const elapsed=Math.min(.15,dt);pending+=elapsed;sourceElapsed+=elapsed;
    if(pending>=step){displace();contactSpray();}
    while(pending>=step){advance();pending-=step;}
    for(const k of wet){
      const px=pos.getX(k),pz=pos.getZ(k),w=options.wind*Math.min(1,Math.max(0,depth[k])*1.5);
      const swell=w*(.07*Math.sin(.69*pz+.44*px-time*1.35)+.035*Math.sin(1.3*px-.58*pz+1.6*time));
      pos.array[3*k+1]=(height[k]+swell)*shoreGain[k];
      signal.array[3*k]=foam[k]+Math.max(0,swell-.065)*2.5;
      signal.array[3*k+2]=surfaceContact[k] ? THREE.MathUtils.smoothstep(source[k],.02,.22) : 0;
    }
    for(const k of wet){
      const i=k%nx,j=Math.floor(k/nx);
      const left=i?k-1:k,right=i<cellsX?k+1:k;
      const back=j?k-nx:k,front=j<cellsZ?k+nx:k;
      normals.setXYZ(k,(pos.getY(left)-pos.getY(right))/((right-left)*dx),1,
        (pos.getY(back)-pos.getY(front))/((front-back)/nx*dz));
    }
    normals.needsUpdate=signal.needsUpdate=pos.needsUpdate=true;
    material.uniforms.uTime.value=time;material.uniforms.uWind.value=options.wind;
    material.uniforms.uFoam.value=options.foamStrength;
    drawDrops();
  }
  function sample(px,pz){
    const u=(px-x0)/dx,v=(pz-z0)/dz;
    if(u<0||u>cellsX||v<0||v>cellsZ)return null;
    const i=Math.min(cellsX-1,Math.floor(u)),j=Math.min(cellsZ-1,Math.floor(v)),k=j*nx+i;
    function interp(read){
      return THREE.MathUtils.lerp(THREE.MathUtils.lerp(read(k),read(k+1),u-i),
        THREE.MathUtils.lerp(read(k+nx),read(k+nx+1),u-i),v-j);
    }
    const d=interp(k=>depth[k]);
    return d<=0?null:{height:level+interp(k=>pos.getY(k)),depth:d,foam:interp(k=>foam[k])};
  }
  function reset(){
    for(const buffer of [height,velocity,foam,nextFoam,footprint,source])buffer.fill(0);
    lastSource.fill(0);drops.length=0;sourceReady=false;sourceElapsed=sprayCredit=0;seed=54733;
    surfaceContact.fill(0);
    bodies.clear();time=pending=0;update(0);
  }
  /** One-shot impact. strength is vertical wave velocity in m/s. */
  function splash(px,pz,radius=1,strength=1){
    if(![px,pz,radius,strength].every(Number.isFinite)||radius<=0)throw new RangeError('Invalid impact');
    const r=Math.max(radius,dx,dz),v=clamp(strength,-4,4);
    const impact=Math.abs(v);
    const count=Math.min(capacity,Math.floor(40*r*r*Math.max(0,impact-.18)*impact));
    for(let n=0;n<count&&drops.length<capacity;n++){
      const a=random()*2*Math.PI,dist=r*Math.sqrt(random())*.8,c=Math.cos(a),s=Math.sin(a);
      droplet(px+c*dist,pz+s*dist,impact,c,s);
    }
    for(let j=Math.max(0,Math.floor((pz-r*2-z0)/dz));j<=Math.min(cellsZ,Math.ceil((pz+r*2-z0)/dz));j++){
      for(let i=Math.max(0,Math.floor((px-r*2-x0)/dx));i<=Math.min(cellsX,Math.ceil((px+r*2-x0)/dx));i++){
        const k=j*nx+i;if(depth[k]<=0)continue;
        const q=((x0+i*dx-px)**2+(z0+j*dz-pz)**2)/(r*r);
        const falloff=Math.exp(-2*q);
        velocity[k]+=v*(1-2*q)*falloff;
        foam[k]=Math.min(1,foam[k]+Math.abs(v)*falloff*.6);
      }
    }
  }
  update(0);
  return {mesh,options,setBody,removeBody:id=>bodies.delete(id),splash,update,sample,reset,
    dispose(){mesh.removeFromParent();spray.dispose();spray.geometry.dispose();spray.material.dispose();
      geometry.dispose();material.dispose();bodies.clear();drops.length=0;}};
}
