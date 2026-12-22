'use strict'
const $=id=>document.getElementById(id),T=THREE,V=T.Vector3,{sin,cos,abs,PI}=Math
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),lerp=(a,b,f)=>a+(b-a)*f
const scene=new T.Scene(),camera=new T.PerspectiveCamera(61,1,.08,1650)
const renderer=new T.WebGLRenderer({canvas:$('world'),antialias:true,powerPreference:'high-performance'})
let scale=1,slow=0,fast=0
function adapt(seconds){
 if(quality===2||seconds<=0)return
 slow=seconds>.023?slow+1:Math.max(0,slow-2)
 fast=seconds<.018?fast+1:0
 const target=slow>=24?Math.max(.7,scale-.1):fast>=210?Math.min(1,scale+.1):scale
 if(Math.abs(target-scale)>.01){scale=target;slow=fast=0;resize()}
}
const resize=()=>{
 renderer.setPixelRatio((quality===2?1:scale)*Math.min(devicePixelRatio,[.8,1.35,2][quality],Math.sqrt([850000,1950000,3500000][quality]/(innerWidth*innerHeight))))
 renderer.setSize(innerWidth,innerHeight);camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix()
}
onresize=resize;resize()
scene.fog=new T.FogExp2(0xffddc3,.0026)
const ambient=new T.HemisphereLight(0xfff7ed,0x8388bf,.93);scene.add(ambient)
const ground=new T.Group();scene.add(ground)
const sun=new T.DirectionalLight(0xffdfaf,.87);sun.position.set(-70,65,-65);scene.add(sun)
const sky=new T.Mesh(new T.SphereGeometry(1350,48,24),new T.ShaderMaterial({
 side:T.BackSide,depthWrite:false,uniforms:{haze:{value:new T.Color()},zenith:{value:new T.Color()},night:{value:0},clock:{value:0}},
 vertexShader:'varying vec3 dir;void main(){dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
 fragmentShader:`uniform vec3 haze,zenith; uniform float night;uniform float clock;
 float hash(vec2 x){return fract(sin(dot(x,vec2(127.1,311.7)))*43758.545);}
 float noise(vec2 x){
  vec2 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);
 } varying vec3 dir;
 void main(){
 vec3 d=normalize(dir);float h=max(d.y,0.);
 vec3 c=mix(haze,zenith,smoothstep(.0,.38,h));
 vec2 uv=d.xz/(max(d.y,.01)+.08)*1.45+vec2(clock*.009,0.);
 float cloud=.64*noise(uv)+.25*noise(uv*2.7)+.11*noise(uv*6.1);
 float mass=smoothstep(.49,.68,cloud)*smoothstep(.01,.12,h);
 c=mix(c,mix(vec3(1.,.91,.84),vec3(.28,.19,.42),night),mass*(.42+.14*smoothstep(.66,.78,cloud)));
 vec2 stars=d.xz/(d.y+1.12)*440.;
 c+=vec3(.74,.82,1.)*night*step(.992,hash(floor(stars)))*(1.-smoothstep(.06,.34,length(fract(stars)-.5)))*smoothstep(.02,.23,h);
 float r=length(d-normalize(vec3(-.38,.175,-1.)));
 c+=(1.-night)*(vec3(.64,.31,.12)*exp(-r*5.)+vec3(.8,.9,.7)*(1.-smoothstep(.056,.059,r)));
 c+=night*vec3(.8,.89,1.)*(1.-smoothstep(.041,.044,r));
 gl_FragColor=vec4(c,1.);}`
}))
sky.renderOrder=-2;scene.add(sky)
const END=4800,points=[],base=-120
function bend(s){return (heading(s+5)-heading(s-5))*.1}
function bank(s){return -bend(s)*6}
function path(){points.length=0;let px=0,pz=0
for(let s=base;s<=END+650;s++){
 points.push([px,pz]);px+=sin(heading(s+.5));pz-=cos(heading(s+.5))
}
}
let repeatOffset
function setLoop(value){
 if(looping===value)return
 looping=value;rebuild()
}
function visibleRoad(anchor,menu){
 const far=[510,760,1100][quality]
 for(const chunk of ground.children){
  let delta=chunk.userData.end-anchor
  if(looping){
   const shift=delta<-END/2?1:delta>END/2?-1:0
   delta+=shift*END
   chunk.position.copy(repeatOffset).multiplyScalar(shift)
  }
  chunk.visible=delta>-(menu?far:130)&&delta<far+205
 }
}
function at(s,l=0,y=0){
 const j=Math.floor(s)-base,f=s-Math.floor(s),p=points[j],q=points[j+1],a=heading(s)
 return new V(lerp(p[0],q[0],f)+cos(a)*l,height(s)+y+bank(s)*l,lerp(p[1],q[1],f)+sin(a)*l)
}
function orient(obj,s,l,h=0,slip=0){
 obj.position.copy(at(s,l,h))
 obj.rotation.set(Math.atan(height(s+.5)-height(s-.5)),-heading(s)-slip,bank(s),'YXZ')
}
let seed=81
function random(){seed=(seed*16807)%2147483647;return seed/2147483647}
let verts=[],cols=[]
function tri(a,b,c,color){
 const co=new T.Color(color)
 for(const p of [a,b,c]){verts.push(p.x,p.y,p.z);cols.push(co.r,co.g,co.b)}
}
function quad(a,b,c,d,col){tri(a,b,d,col);tri(b,c,d,col)}
function flush(end){
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(verts,3));g.setAttribute('color',new T.Float32BufferAttribute(cols,3))
 g.computeVertexNormals();const mesh=new T.Mesh(g,new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}))
 mesh.receiveShadow=mesh.castShadow=true;mesh.userData.end=end;ground.add(mesh)
 verts=[];cols=[]
}
function strip(s,e,l,r,y,z,col){quad(at(s,l,y),at(s,r,z),at(e,r,z),at(e,l,y),col)}
function cone(p,r,h,n,col,offset=0){
 let last=new V(p.x+r,p.y,p.z),top=new V(p.x+offset,p.y+h,p.z)
 for(let i=1;i<=n;i++){
  let next=new V(p.x+r*cos(2*PI*i/n),p.y,p.z+r*sin(2*PI*i/n))
  tri(last,next,top,col);last=next
 }
}
function pine(p,h){
 cone(p,h*.055,h*.8,4,0x342c39)
 for(let k=0;k<3;k++)cone(p.clone().add(new V(0,h*(.12+.22*k),0)),h*(.245-k*.047),h*.47,6,course===2?[0x25465b,0x72a4b6,0xd5f7ff][k]:[0x104147,0x145354,0x227061][k])
}
const tunnel=s=>course===3?s>=3600&&s<3800:course===4?false:course===5?s>=1232&&s<1456:course===1?s>=2800&&s<3020:s>=2020&&s<2380
const bridge=s=>course===3?s>=1860&&s<2120:course===4?s>=2976&&s<3200:course===5?s>=2160&&s<2740:(s>=600&&s<1000)||(s>=3280&&s<3680)
function gantry(s,finish){
 for(let side of [-1,1]){
  strip(s,s+1,side*7,side*7,0,7,0x192f44)
  strip(s,s+1,side*6.93,side*6.93,.5,6,0xd4ff36)
 }
 for(let i=-7;i<7;i++)for(let j=0;j<2;j++){
  let y=5.5+j*.75
  quad(at(s,i,y),at(s,i+1,y),at(s,i+1,y+.75),at(s,i,y+.75),(i+j)%2?0x101622:finish?0xffffff:0xc7ff31)
 }
}
function rebuild(){
 while(ground.children.length){const obj=ground.children[ground.children.length-1];ground.remove(obj);obj.geometry.dispose();obj.material.dispose()}
 seed=81;path();repeatOffset=at(END).sub(at(0))
 const r=route(),u=sky.material.uniforms
 u.haze.value.setHex(r.haze);u.zenith.value.setHex(r.sky);u.night.value=Number(course===1||course===5)
 scene.fog.color.setHex(r.haze);scene.fog.density=r.fog
 sun.color.setHex(r.sun);sun.intensity=course===1?.52:.86;ambient.intensity=course===1?.74:.96
 lake.material.color.setHex(r.water)
 for(let s=looping?0:-100;s<(looping?END:END+300);s+=4){
 if(s%8===0)landmarks(s)
 const e=s+4,inside=tunnel(s),span=bridge(s)
 strip(s,e,-7,7,0,0,inside?0x242d40:r.road)
 if(course===1&&!inside){
  // Reflected bands from the illuminated guardrails on wet asphalt.
  for(let d of [-1,1]){
   const t=.5+.5*cos(s*.177)
   strip(s,e,d*4.95,d*5.56,.006,.006,d>0?0x371838:0x102d43)
   if(s%16)strip(s,s+3,d*(5.12-t*.57),d*5.28,.010,.010,d>0?0x732049:0x135376)
  }
 }
 for(let side of [-1,1]){
  const band=(a,b,y,z,color)=>strip(s,e,a*side,b*side,y,z,color)
  band(6.12,6.26,.012,.012,0xfff2ca)
  band(6.35,7,.009,.009,s%8?r.accent:0xf8f0dc)
  if(s%12===0)band(2.06,2.16,.012,.012,0xfff5ec)
  band(7,7,-.3,.7,inside?0x102039:0x566373)
  band(7,7.28,.7,.7,0xd7d9d3)
  band(6.987,6.987,.49,.58,inside?0x1edbff:0x242735)
  if(s%12===0)band(6.978,6.978,.42,.63,0xffb039)
  if(course===1){
   const neon=side===1?0xff2d83:0x34eaff
   band(6.96,6.96,.55,.7,neon)
   band(5.61,6.08,.015,.015,side===1?0x67194e:0x135475)
   if(!inside&&s%32===0)tower(s,side,53,13,55+random()*105)
  }
  if(inside){
   band(7,7,.7,5,0x293251);band(7,4,5,7,0x41475c);band(4,0,7,7,0x192136)
   if(s%12===0)band(4,3.55,6.94,6.94,0xc0faff)
   if(s%24===0)band(6.95,6.95,.7,5,0x49abc9)
  }else if(span){
   if(s%40===0){
    band(7.2,7.2,.4,14,0xae3932)
    band(7.2,0,14,14,0xde5835)
    for(let k of [-18,-10,10,18])quad(at(s,side*7.1,13),at(s,side*7.1,13.45),at(s+k,side*7.1,1.1),at(s+k,side*7.1,.65),0xffd192)
   }
  }else{
   if(course===1){
    band(7,62,-.2,-.4,0x111832)
    if(s%24===0)tower(s,side,22,9,12+random()*58)
   }else if(course===0){
    band(7,13,-.2,-1,0xe8b178)
    band(13,side>0?54:20,-1,side>0?-8:-40,0xc08f61)
    if(s%20===0)palm(s,side*10,6+random()*5)
    if(side>0&&s%16===0)cone(at(s,34,-10),17+random()*6,20+random()*38,8,0xb46149,3)
   }else if(course>=3){landscape(s,side,band)}else{
   band(7,18,-.2,-1,0xf6faff);band(18,58,-1,-9,0xc7deee)
   if(s%8===0){
    let l=10+random()*12
    pine(at(s,l*side,-.7),4+random()*10)
    if(random()<.55)pine(at(s+3,(l+9)*side,-3),8+random()*10)
   }
   if(side===1&&s%20===0)cone(at(s,side*36,-8),16+random()*9,19+random()*34,7,0x778eae,7)
   }
  }
  if(!inside&&s%24===0&&abs(bend(s))>.005&&bend(s)*side<0){
   let offset=0;const sign=(x,y)=>at(s-offset,side*(6.9-x),y)
   quad(sign(0,.8),sign(1.5,.8),sign(1.5,2.35),sign(0,2.35),0x162137);offset=.055
   for(let k of [-1,1])quad(sign(.25,1.57+.6*k),sign(.78,1.57+.6*k),sign(1.39,1.57),sign(.86,1.57),0xe0ff30)
  }
 }
 if(course!==1&&course!==5&&s%80===0)for(let side of course===0?[1]:[-1,1]){
  const h=90+random()*185,r=h*.92,p=at(s,side*(260+random()*150),-79)
  cone(p,r,h,8,course===0?0xb67565:0x526681);if(course===2)cone(p.clone().add(new V(0,.71*h,0)),r*.30,h*.30,8,0xfff4ea)
 }
 if(s===0||s===END||s===1600||s===3200)gantry(s,s===END)
 if((s+(looping?4:0))%200===0)flush(s+4)
}
if(verts.length)flush(END+300)
}
const lake=new T.Mesh(new T.PlaneGeometry(9000,9000),new T.MeshBasicMaterial({color:0x3298ae}));lake.rotation.x=-PI/2;lake.position.set(0,-18,-2200);scene.add(lake)

rebuild()
