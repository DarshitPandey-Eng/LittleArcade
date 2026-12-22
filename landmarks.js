// Bake scenery into the road's 200 m chunks. Side distances are local to the road.
function landmarks(s){
 const bearing=heading(s),c=cos(bearing),q=sin(bearing)
 const origin=at(s)
 const pt=(x,y,z=0)=>new V(origin.x+x*c+z*q,origin.y+y,origin.z+x*q-z*c)
 function block(x,y,z,w,h,d,col){
  const p=(i,j,k)=>pt(x+i*w/2,y+j*h,z+k*d/2)
  for(let n of [-1,1]){
   quad(p(n,0,-1),p(n,0,1),p(n,1,1),p(n,1,-1),col)
   quad(p(-1,0,n),p(1,0,n),p(1,1,n),p(-1,1,n),col)
  }
  quad(p(-1,1,-1),p(1,1,-1),p(1,1,1),p(-1,1,1),col)
  quad(p(-1,0,-1),p(1,0,-1),p(1,0,1),p(-1,0,1),col)
 }
 function beam(a,b,t,color){
  const axis=b.clone().sub(a).normalize()
  const u=new V(0,1,0).cross(axis).normalize().multiplyScalar(t)
  const v=axis.clone().cross(u)
  const offset=(p,i,j)=>p.clone().addScaledVector(u,i).addScaledVector(v,j)
  for(const k of [-1,1]){
   quad(offset(a,k,1),offset(a,k,-1),offset(b,k,-1),offset(b,k,1),color)
   quad(offset(a,-1,k),offset(a,1,k),offset(b,1,k),offset(b,-1,k),color)
  }
 }
 const ink=0x18243b,cream=0xffefcc,red=0xe14432,light=0xaffcff
 if(tunnel(s))return
 if(s%48===0){
  for(const n of [-1,1]){
   block(n*7.28,.48,0,.18,1.46,.18,ink)
   block(n*7.28,1.46,0,.22,.44,.22,route().accent)
  }
 }
 if(bridge(s))return
 if(course===0){
  if(s%480===144){
   const p=pt(-43,-origin.y-19)
   rockStack(p,22,[[0,1],[12,.65],[14,.55],[14,0]],[0x674856,0xa96748,0xbab76b])
   rockStack(p,4,[[14,1],[23,.87],[30,.76],[38,.6],[38,1],[39,1],[39,.57],[43,.57],[43,.85],[46,0]],[cream,red,cream,ink,ink,ink,0xffe068,ink,red])
   for(let n of [-1,1])block(-43+2*n,20-origin.y,0,.24,4,.25,ink)
  }
  if(s%160===48){
   const y=-18-origin.y,x=-54-19*(1+sin(s))
   block(x,y,0,10,1.4,3,0xf8ead7)
   block(x,y+1,0,.21,14,.25,ink)
   tri(pt(x,y+15),pt(x-6,y+2),pt(x,y+2),0xfafaff)
   tri(pt(x+.3,y+11),pt(x+5,y+2),pt(x+.3,y+2),s%320===48?0xff632b:0x00addd)
  }
 }else if(course===1){
  if(s%64===0)for(const n of [-1,1]){
   const color=n>0?0xff3788:0x3dedff
   block(n*7.45,0,0,.24,8,.24,ink)
   beam(pt(n*7.45,8),pt(n*4.7,9),.13,ink)
   block(n*4.6,8.8,0,1.54,.18,.8,color)
   block(n*7.32,3.3,0,.14,3.2,.28,color)
  }
  if(s%304===80){
   block(0,9,0,42,3.8,5,ink)
   for(const y of [9.1,12.6])block(0,y,-2.6,42,.17,.16,0xfb51c7)
   for(let j=-10;j<=10;j++)block(j*1.93,10,-2.57,1.5,1.86,.09,j%3?0x4091d9:0x86f6ff)
  }
 }else if(course===2&&s%384===128){
  for(const n of [-1,1]){
   block(n*19,-2,0,.64,21,.64,0x364865)
   block(n*19,18,0,1,.64,5,ink)
  }
  for(const n of [-1,1]){
   beam(pt(-20,18,2*n),pt(20,18,2*n),.067,ink)
   const x=n===1?-6:10,z=n*2
   block(x,15,z,.17,3,.17,ink)
   block(x,11.4,z,4.4,1.65,3.2,n===1?red:0xffb13a)
   block(x,13,z,4.3,1.9,3.1,0x203955)
   block(x,14.87,z,4.6,.31,3.5,0xf8fdff)
   block(x,13,z-1.57,.15,1.9,.1,cream)
  }
 }else if(course===3&&s%320===160){
  for(const n of [-1,1]){
   rockStack(pt(n*17,-3),7,[[0,1],[12,.86],[14,.9],[20,.72],[27,1],[30,0]],[0xb8492a,0xffb35e,0xcf5e36,0xb84524,0xef8944],-n*.12)
   beam(pt(n*15,17),pt(n*6,25),3.3,0xb44e30)
  }
  block(0,22,0,31,5,8,0xb94c2c);block(0,27,0,29,1.6,7,0xf3954e)
 }else if(course===4&&s%352===96){
  const x=s%704===96?-27:27
  for(let j=0;j<5;j++){
   const w=15-j*1.8,y=j*6
   block(x,y,0,w,6,w,0xa32f23)
   for(let k=-1;k<=1;k++)block(x+k*w*.28,y+2,-w/2-.1,w*.18,2.4,.3,0xffca74)
   rockStack(pt(x,y+5,0),w*.96,[[0,1],[.5,1],[3,.42],[3,0]],[0xfca034,0x222c42,0x172534])
  }
  cone(pt(x,31),.76,7,6,0xfbae45)
 }else if(course===5&&s%240===72){
  for(const n of [-1,1]){
   const base=pt(n*10,-1)
   rockStack(base,2.2,[[0,1],[1,.8],[8,.44],[12,0]],[0xff4204,0xffb028,0xff6524],n*.13)
   for(let j=0;j<9;j++)cone(pt(n*(10+sin(j*2)*2),10+j*1.3,cos(j)*3),.29,1.4,4,0xff960c)
  }
 }
}
