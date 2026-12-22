const routes=[
 {name:'Pacific Coast',label:'GOLDEN HOUR',color:'#ffd357',accent:0xff7235,grip:1,sky:0x337fc2,haze:0xffcf9f,fog:.0024,sun:0xffdea7,water:0x208cb0,road:0x393947,garage:117},
 {name:'Neon District',label:'NIGHT RAIN',color:'#62faff',accent:0xff298b,grip:.90,sky:0x070a29,haze:0x69378b,fog:.005,sun:0x96afff,water:0x16214e,road:0x151c37,garage:410},
 {name:'Alpine Fury',label:'LIGHT SNOW',color:'#a8e7ff',accent:0x2779cf,grip:.82,sky:0x3e6da8,haze:0xddeaff,fog:.0044,sun:0xdbeaff,water:0x6188ac,road:0x4b566d,garage:798},
 {name:'Red Canyon',label:'DESERT SUN',color:'#ffba61',accent:0xf14319,grip:.96,sky:0x299ed0,haze:0xffca87,fog:.0027,sun:0xffdea0,water:0xc65425,road:0x473b43,garage:427},
 {name:'Sakura Pass',label:'PETAL FALL',color:'#ffabc9',accent:0xf74783,grip:.94,sky:0x86acd9,haze:0xffd4df,fog:.0038,sun:0xffdbed,water:0x7699b7,road:0x443947,garage:361},
 {name:'Ember Rift',label:'VOLCANIC NIGHT',color:'#ff925d',accent:0xff621e,grip:.89,sky:0x140a32,haze:0xb73738,fog:.0045,sun:0xff8366,water:0xff3600,road:0x252034,garage:190}
]
let course=0,quality=1
const route=()=>routes[course]
let looping=false
// Ease into the start of the next stretch. Keep the altitude gain on climbs.
function loopValue(s,raw,rise){
 if(!looping)return raw(s)
 const lap=Math.floor(s/4800),x=s-lap*4800,t=clamp((x-4160)/640,0,1)
 return lap*rise+(t===0?raw(x):lerp(raw(x),raw(x-4800)+rise,t*t*(3-2*t)))
}
function heading(s){return loopValue(s,roadAngle,0)}
function height(s){return loopValue(s,roadHeight,course===2?76.8:course===4?57.6:0)}
function roadAngle(s){
 if(course===3)return .59*sin(s/210)+.24*sin(s/68)+.11*sin(s/33)
 if(course===4)return .61*sin(s/108)+.23*sin(s/49)+.12*sin(s/31)
 if(course===5)return .61*Math.tanh(1.5*sin(s/134))+.32*sin(s/60)

 if(course===0)return .46*sin(s/173)+.24*sin(s/98)+.16*sin(s/49)
 if(course===1)return .52*Math.tanh(2*sin(s/162))+.16*sin(s/61)
 return .55*sin(s/145)+.30*sin(s/79)+.19*sin(s/46)
}
function roadHeight(s){
 if(course===3)return 9*sin(s/143)+3*sin(s/54)
 if(course===4)return 12*sin(s/147)+3*sin(s/89)+s*.012
 if(course===5)return 8*sin(s/110)+4*sin(s/72)

 if(course===0)return 6*sin(s/161)+2.8*sin(s/64)
 if(course===1)return 2.8*sin(s/90)+3*sin(s/200)
 return 11*sin(s/178)+4*sin(s/78)+.016*s
}
function palm(s,l,h){
 const p=at(s,l,-1),top=p.clone().add(new V(l*.09,h,0))
 for(let i=0;i<5;i++){
  const f=a=>new V(.22*cos(a),0,.22*sin(a)),a=2*PI*i/5,b=a+1.257
  quad(p.clone().add(f(a)),p.clone().add(f(b)),top.clone().add(f(b)),top.clone().add(f(a)),0x805240)
 }
 for(let i=0;i<9;i++){
  const a=i*.699+s,r=3.4+random()*2
  const v=(d,y,w)=>top.clone().add(new V(d*cos(a)+w*sin(a),y,d*sin(a)-w*cos(a)))
  let m=v(r*.55,1,.72),n=v(r*.55,1,-.72),tip=v(r,-1.6+random()*2,0)
  tri(top,m,n,0x337c4a);tri(m,n,tip,i%2?0x196641:0x4b8743)
 }
}
function tower(s,side,l,w,h){
 const p=at(s,l*side,-3),c=side===1?0x2a2451:0x181f46
 const pts=(a,b,y)=>p.clone().add(new V(w*a*cos(heading(s))+w*b*sin(heading(s)),y,w*a*sin(heading(s))-w*b*cos(heading(s))))
 const neon=[0xf73197,0x34e8ff,0xac75ff,0xff8466][Math.floor(random()*4)]
 for(let i=0;i<4;i++){
  const face=(x,y)=>pts([x,1,-x,-1][i],[-1,x,1,-x][i],y)
  quad(face(-1,0),face(1,0),face(1,h),face(-1,h),c)
  const panel=(a,b,y,dy,col)=>{
   const lift=u=>{const pt=face(u,y);pt.x+=(pt.x-p.x)*.004;pt.z+=(pt.z-p.z)*.004;return pt}
   const a1=lift(a),b1=lift(b)
   quad(a1,b1,b1.clone().add(new V(0,dy,0)),a1.clone().add(new V(0,dy,0)),col)
  }
  panel(-1,-.96,0,h,neon);panel(-1,1,h-.7,.55,neon)
  if(i===0||i===(side===1?3:1))for(let y=5;y<h-3;y+=4){
   panel(-.91,.91,y,1.4,random()<.23?neon:0x414785)
   if(random()<.5)panel(-.86,-.3,y,.84,0xffdfa5)
  }
 }
}

// Layered octagonal forms for sandstone, flowering canopies and basalt.
function rockStack(p,r,levels,colors,lean=0){
 const n=8,point=(j,k)=>new V(p.x+lean*levels[j][0]+r*levels[j][1]*cos(k*PI/4),p.y+levels[j][0],p.z+r*levels[j][1]*sin(k*PI/4))
 for(let j=0;j<levels.length-1;j++)for(let k=0;k<n;k++)
  quad(point(j,k),point(j,k+1),point(j+1,k+1),point(j+1,k),colors[j])
}
function landscape(s,side,band){
 if(course===3){
  band(7,24,-.17,-1,0xf3ac56);band(24,70,-1,-6,0xe37c43)
  if(s%24===0){
   const h=13+random()*47
   rockStack(at(s,side*(30+random()*13),-7),13+random()*5,[[0,1],[h*.36,.8],[h*.42,.82],[h*.68,.68],[h*.73,.71],[h,.57],[h,0]],[0xa43c2d,0xffaf67,0xcd5531,0xfa9354,0xa93824,0xf7884a],side*.12)
  }
  if(s%16===0){
   const p=at(s,side*(10+random()*6),-.7)
   rockStack(p,.32,[[0,1],[3.5,1],[3.8,0]],[0x276245,0x42854d])
   for(let d of [-1,1]){
    const v=p.clone().add(new V(d*.65,1.3,0))
    rockStack(v,.21,[[0,1],[1.1+random(),1],[2,0]],[0x317450,0x408451])
    quad(p.clone().add(new V(0,1,0)),v,v.clone().add(new V(0,.45,0)),p.clone().add(new V(0,1.45,0)),0x2f6949)
   }
  }
 }else if(course===4){
  band(7,24,-.14,-.8,0x739564);band(24,65,-.8,6,0x486c65)
  if(s%12===0){
   const root=at(s,side*(10+random()*5),-.7),h=4+random()*3
   rockStack(root,.52,[[0,1],[h,.5]],[0x4e2d36],-.18*side)
   for(let k=-1;k<=1;k++){
    const pink=k===0?0xffbacc:0xf37da8
    rockStack(root.clone().add(new V(k*2.8-side,h-abs(k),k)),3.6,[[0,.3],[1,1],[3,.83],[4.5,0]],[0xb44170,pink,0xffd5e6])
   }
   pine(at(s,side*24),13+random()*15)
  }
  if(s%144===0){
   band(7.45,7.45,-1,8,0xc02219)
   band(9.7,0,8,8,0x331928);band(8.9,0,7.5,7.5,0xf53b1b)
   const post=(x,h)=>at(s,side*x,h)
   for(let y of [6,7.5])quad(post(0,y),post(9,y),post(9,y+.4),post(0,y+.4),0xd62f19)
  }
 }else{
  band(7,9,-.3,-1,0x26182e);band(9,36,-1,-2,0xff4b05);band(36,90,-2,-4,0x340d27)
  band(6.96,6.96,.28,.54,0xff5204)
  if(s%8===0){
   const h=5+random()*21
   rockStack(at(s,side*(13+random()*13),-3),3+random()*3,[[0,1],[h*.72,.88],[h*.75,.86],[h,.84],[h,0]],[0x20182d,0xff5228,0x382639,0x603650],side*.12)
  }
  if(s%120===0){
   rockStack(at(s,side*93,-9),60,[[0,1],[61,.28],[64,.25],[64,0]],[0x37233c,0xff4015,0xff9736])
  }
 }
}
