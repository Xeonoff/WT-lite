import { openingLayout } from "../../data/Buildings.js";

// Continuous facade maps keep courses, joinery and weathering aligned across fractures.
export function paintSurface(style,w,h,side,stories=1,wallHeight=h){
  const openings=openingLayout(style,w,h,side,stories,wallHeight);
  const canvas=document.createElement('canvas'),density=54;
  canvas.width=Math.ceil(w*density);canvas.height=Math.ceil(h*density);
  const ctx=canvas.getContext('2d');ctx.scale(canvas.width/w,canvas.height/h);
  let seed=13573+side*33;
  const rnd=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const rect=(x,y,a,b,col)=>{ctx.fillStyle=col;ctx.fillRect(x,y,a,b);};
  const line=(x,y,xx,yy,col,l)=>{ctx.strokeStyle=col;ctx.lineWidth=l;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(xx,yy);ctx.stroke();};
  const boards=['izba','barn','annex'].includes(style);
  const base=({izba:'#866549',barn:'#916752',annex:'#89917b',shop:'#dfc49d',tower:'#b69076',flats:'#d4c4ad',
    tile:'#98634c',slate:'#5d7074',earth:'#baa589',tin:'#838d84',brick:'#9a715a'})[style];
  rect(0,0,w,h,base);
  if(style==='izba'){
    for(let i=0;i<h;i+=.235){
      const g=ctx.createLinearGradient(0,i,0,i+.235);
      for(const [t,c] of [[0,'#534337'],[.22,'#a4815c'],[.50,'#a07c58'],[.87,'#785a42'],[1,'#594738']])g.addColorStop(t,c);
      rect(0,i,w,.235,g);
      for(let j=0;j<w*4;j++)line(rnd()*w,i+.03+rnd()*.14,rnd()*w,i+.10,'#64503924',.009);
    }
  }else if(boards||style==='tin'){
    const step=style==='tin'?.42:.21;
    for(let u=0;u<w;u+=step){
      rect(u,0,step,h,'rgba(50,38,30,'+rnd()*.18+')');rect(u,0,.018,h,'#51483c8c');
      rect(u+.022,0,.012,h,'#fff4d057');
      for(let j=0;j<h*3;j++){const x=u+rnd()*step,y=rnd()*h;line(x,y,x+.009,y+rnd()*.7,'#51483c38',.011);}
    }
  }else if(['tile','slate','brick','tower'].includes(style)){
    const brick=['tower','brick'].includes(style),a=brick?.40:.28,b=brick?.17:.32;
    for(let j=0;j<h/b;j++)for(let i=-1;i<w/a+1;i++){
      const u=(i+(j%2)*.5)*a,y=j*b;
      rect(u,y,a-.015,b-.016,rnd()>.5?'#ffdea521':'#321e242b');
      rect(u,y+b-.022,a,.021,brick?'#c4ac92':'#3b302e81');
      rect(u,y,.014,b,brick?'#c4ac92':'#4a393273');
    }
  }
  for(let i=0;i<w*h*190;i++){
    const x=rnd()*w,y=rnd()*h;
    rect(x,y,.007+rnd()*.031,.01+rnd()*.019,i%3?'#352b2414':'#fffbea33');
  }
  if(['slate','tile','tin','brick','earth'].includes(style))return {canvas,openings};
  const eave=style==='izba'||style==='barn'?.75:0;
  const floorH=Math.min(h-eave,wallHeight)/stories;
  rect(0,h-.28,w,.28,boards?'#656451':'#938a79');
  for(let j=0;j<stories;j++)if(!boards){rect(0,h-j*floorH-.09,w,.095,'#998a74');rect(0,h-j*floorH-.16,w,.075,'#e8d6b5');}

  for(const opening of openings){
      const {x,w:a,h:b}=opening, cx=x+a/2, top=h-opening.y-b;
      if(opening.kind==='door'){
        rect(cx-a/2-.07,h-b-.16,a+.14,b+.15,'#534a3a');
        rect(cx-a/2,h-b-.09,a,b,boards?'#78674b':'#466358');
        for(let u=.08;u<a;u+=.14)rect(cx-a/2+u,h-b-.09,.012,b,'#332d2b71');
        if(boards){
          line(cx-a*.47,h-.16,cx+a*.47,h-b,'#b39971',.085);
          rect(cx-a/2,h-.3,a,.085,'#b39971');
        }else rect(cx-a*.33,h-b+.10,a*.66,b*.41,'#8eaaa5');
        rect(cx+a*.29,h-.97,.096,.025,'#e3ceb0');
        continue;
      }
      const trim=style==='izba'?'#a4c3b9':boards?'#d4c7ad':'#e9decb';
      rect(x-.09,top-.08,a+.2,b+.22,'#50483996');
      rect(x-.065,top-.07,a+.13,b+.14,trim);
      const g=ctx.createLinearGradient(0,top,0,top+b);g.addColorStop(0,'#41555b');g.addColorStop(.45,'#779091');g.addColorStop(1,'#394645');
      rect(x,top,a,b,g);rect(x+a*.48,top,.045,b,trim);rect(x,top+b*.37,a,.045,trim);
      if(style==='izba'){
        rect(x-.16,top-.14,a+.32,.11,'#cde0cf');rect(x-.13,top+b+.04,a+.26,.1,'#b6cfc2');
        for(let u=0;u<a;u+=.14)rect(x+u,top-.21,.078,.075,'#cde0cf');
      }else rect(x-.11,top+b+.05,a+.22,.075,'#ded4bd');
  }
  return {canvas,openings};
}
