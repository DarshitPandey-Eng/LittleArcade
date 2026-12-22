const fleet=[
 {name:'Apex GT',type:'01　/　BALANCED',paint:0xff4417,top:250,acc:12.2,grip:1,shape:0},
 {name:'Ion RS',type:'02　/　PRECISION',paint:0x20e4ed,top:232,acc:14.1,grip:1.22,shape:1},
 {name:'Vanta R',type:'03　/　POWER',paint:0xe4ff38,top:281,acc:10.8,grip:.86,shape:2},
 {name:'Solstice S',type:'04　/　CLUB SPORT',paint:0xffc02e,top:263,acc:13.2,grip:1.07,shape:0},
 {name:'Pulse X',type:'05　/　RALLY',paint:0xb080ff,top:247,acc:14.3,grip:1.28,shape:1},
 {name:'Spectre LM',type:'06　/　ENDURANCE',paint:0xf6f6ff,top:292,acc:11.4,grip:.96,shape:2},
 {name:'Rook V8',type:'07　/　MUSCLE',paint:0xa52b45,top:273,acc:13.6,grip:.91,shape:0,kit:1,size:[2.32,1.36,1.04],tone:.72},
 {name:'Kite 4X',type:'08　/　RALLY',paint:0xf5c33c,top:238,acc:15.1,grip:1.21,shape:1,kit:2,size:[2.02,1.54,1.57],tone:1.21},
 {name:'Prism P1',type:'09　/　PROTOTYPE',paint:0x80f5ec,top:304,acc:11.1,grip:.9,shape:2,kit:3,size:[2.36,1.08,.7],tone:1.35},
 {name:'Bison ST',type:'10　/　PICKUP',paint:0xda7532,top:224,acc:14.6,grip:1.08,shape:1,kit:4,size:[2.38,1.67,.57],tone:.65},
 {name:'Echo LX',type:'11　/　ESTATE',paint:0x527bf5,top:258,acc:12.4,grip:1.14,shape:1,kit:5,size:[2.30,1.46,1.79],tone:.91},
 {name:'Mica Spyder',type:'12　/　ROADSTER',paint:0x9aef4e,top:261,acc:13.5,grip:1.04,shape:0,kit:6,size:[2.03,1.22,.76],tone:1.12}
]
const boxGeo=new T.BoxGeometry(),rubber=new T.CylinderGeometry(.369,.369,.31,32),rim=new T.CylinderGeometry(.278,.278,.327,32)
const paintCache=new Map()
function material(color){
 if(!paintCache.has(color))paintCache.set(color,new T.MeshPhongMaterial({color,shininess:55,specular:0x333344,side:T.DoubleSide}))
 return paintCache.get(color)
}
function part(group,geo,mat,x,y,z){
 const m=new T.Mesh(geo,mat.isMaterial?mat:material(mat));m.position.set(x,y,z);group.add(m);return m
}
function box(g,color,x,y,z,w,h,d){
 const m=part(g,boxGeo,color,x,y,z);m.scale.set(w,h,d);return m
}
const lit=new T.MeshBasicMaterial({color:0xff2432}),white=new T.MeshBasicMaterial({color:0xfffbe5})
// Tapered twin exhausts fade from white hot at the tips to cyan.
const nozzle=new T.CylinderGeometry(.012,.123,1,14,1,false).rotateX(PI/2).translate(0,0,.5)
const flame=new T.ShaderMaterial({
 transparent:true,blending:T.AdditiveBlending,depthWrite:false,side:T.DoubleSide,
 vertexShader:'varying float t;void main(){t=position.z;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
 fragmentShader:'varying float t;void main(){gl_FragColor=vec4(mix(vec3(.95,1.,1.),vec3(.008,.44,1.),smoothstep(.02,.55,t)),(1.-t)*.87);}'
})
const shadowMat=new T.MeshBasicMaterial({color:0x10101e,transparent:true,opacity:.54,depthWrite:false})
const softShadow=(()=>{
 const c=document.createElement('canvas');c.width=c.height=128
 const b=c.getContext('2d');b.fillStyle='#030919';b.shadowColor='#030919';b.shadowBlur=13;b.fillRect(22,20,84,88)
 return new T.MeshBasicMaterial({map:new T.CanvasTexture(c),transparent:true,opacity:.68,depthWrite:false})
})()
// Bake rigid car parts into local coordinates. Moving wheels, brake lights,
// removable wings and workshop paint retain independent transforms/materials.
function bakeParts(parent,list,mat){
 if(list.length<2)return
 const pos=[],norm=[],tint=[],p=new V(),n=new V(),normal=new T.Matrix3()
 for(const obj of list){
  obj.updateMatrix();normal.getNormalMatrix(obj.matrix)
  const g=obj.geometry,{position,normal:ns,color}=g.attributes
  for(let k=0;k<(g.index?g.index.count:position.count);k++){
   const i=g.index?g.index.getX(k):k
   p.fromBufferAttribute(position,i).applyMatrix4(obj.matrix)
   n.fromBufferAttribute(ns,i).applyNormalMatrix(normal)
   pos.push(p.x,p.y,p.z);norm.push(n.x,n.y,n.z)
   if(mat.vertexColors){
    const c=obj.material.color
    if(color)tint.push(c.r*color.getX(i),c.g*color.getY(i),c.b*color.getZ(i))
    else tint.push(c.r,c.g,c.b)
   }
  }
  parent.remove(obj)
 }
 const geom=new T.BufferGeometry()
 geom.setAttribute('position',new T.Float32BufferAttribute(pos,3))
 geom.setAttribute('normal',new T.Float32BufferAttribute(norm,3))
 if(tint.length)geom.setAttribute('color',new T.Float32BufferAttribute(tint,3))
 part(parent,geom,mat,0,0,0)
}
const trimMaterial=new T.MeshPhongMaterial({vertexColors:true,side:T.DoubleSide,specular:0x333344,shininess:50})
function batchCar(body,wheels,flex,painted,spokes){
 const fixed=body.children.filter(m=>m.material.isMeshPhongMaterial&&!flex.includes(m))
 bakeParts(body,fixed.filter(m=>m.material===painted),painted)
 bakeParts(body,fixed.filter(m=>m.material!==painted&&m.material.color!==painted.color),trimMaterial)
 for(const {wheel} of wheels){
  bakeParts(wheel,wheel.children.filter(m=>m.material===spokes),spokes)
  bakeParts(wheel,wheel.children.filter(m=>m.material!==spokes),trimMaterial)
 }
}
function buildCar(spec,ghost=false){
 const group=new T.Group(),body=new T.Group(),wheels=[],jets=[],lamps=[]
 group.add(body);scene.add(group)
 const paint=spec.paint,black=0x101522,glass=0x14263d,shape=spec.shape
 const kit=spec.kit||0
 const [length,roof,rear]=spec.size||[[2.16,1.31,.82],[1.99,1.43,1.39],[2.33,1.22,.82]][shape]
 const shadow=part(group,new T.PlaneGeometry(3.6,length*2+2.0),softShadow,0,.042,0);shadow.rotation.x=-PI/2
 function surface(sections,colors){
  let pos=[],rgb=[]
  function point(i,j){let [z,p]=sections[i];return [p[j][0],p[j][1],z]}
  for(let i=0;i<sections.length-1;i++)for(let j=0;j<colors.length;j++){
   const a=point(i,j),b=point(i,j+1),c=point(i+1,j),d=point(i+1,j+1)
   const color=new T.Color(colors[j])
   for(let p of [a,c,b,b,c,d]){pos.push(...p);rgb.push(color.r,color.g,color.b)}
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));geo.setAttribute('color',new T.Float32BufferAttribute(rgb,3));geo.computeVertexNormals()
  part(body,geo,new T.MeshPhongMaterial({vertexColors:true,side:T.DoubleSide,shininess:35,specular:0x333333}),0,0,0)
 }
 const shell=(z,w,h)=>[z,[[-w*.92,.22],[-w,.39],[-w,h-.13],[-w*.93,h-.034],[-w*.79,h],[w*.79,h],[w*.93,h-.034],[w,h-.13],[w,.39],[w*.92,.22]]]
 surface([shell(-length,.91,.601),shell(-length+.18,1,.66),shell(-1.58,1.06,.785),shell(-1.29,1.08,.814),shell(-.78,1.025,.805),shell(.29,.982,.81),shell(.91,1.042,.837),shell(1.38,1.094,.88),shell(length-.28,1.06,.836),shell(length,1,.78)],[black,paint,paint,paint,paint,paint,paint,paint,black])
 const cabin=(z,w,h)=>[z,[[-.92,.795],[-w,h],[w,h],[.92,.795]]]
 const roofWidth=kit===3?.49:kit===4?.82:.71
 if(kit!==6){
  const back=kit===4?.32:kit===5?1.98:kit===2?1.75:rear-.4
  const fall=kit===4?.44:kit===5?2.12:kit===2?1.88:rear+.56
  surface([cabin(-1.08,.86,.81),cabin(kit===4?-.59:-.32,roofWidth,roof),cabin(back,roofWidth,roof),cabin(fall,.87,.84)],[glass,glass,glass])
  const front=kit===4?-.59:-.32
  box(body,paint,0,roof+.01,(front+back)/2,roofWidth*2+.035,.057,back-front+.065)
  for(const d of [-1,1]){
   box(body,paint,d*roofWidth,roof-.03,(front+back)/2,.065,.07,back-front+.07)
   if(kit===4||kit===5||kit===2)box(body,paint,d*(roofWidth+.917)/2,(roof+.795)/2,back,.11,roof-.74,.12).rotation.z=d*.22
  }
 }else{
  box(body,black,0,.826,0,1.72,.09,1.74)
  box(body,glass,0,1.03,-.76,1.65,.455,.055).rotation.x=.42
  for(const d of [-1,1]){
   box(body,0x50353b,.433*d,1,.15,.55,.43,.23).rotation.x=.16
   box(body,black,.433*d,1.23,.21,.37,.19,.16)
   part(body,new T.TorusGeometry(.26,.046,6,20,PI),paint,.435*d,.98,.46)
   box(body,paint,.83*d,1.03,-.76,.06,.5,.067).rotation.x=.42
  }
 }
 if(kit===1){
  box(body,black,0,.861,-1.46,.79,.18,.57)
  box(body,0x777d8c,0,.9,-1.47,.81,.043,.59)
  box(body,black,0,.6,-length-.044,1.9,.19,.05)
  for(let j=-5;j<=5;j++)box(body,0x55596b,j*.07,.56,-length-.077,.02,.19,.035)
 }
 if(kit===2){
  box(body,black,0,roof+.082,.26,.58,.1,.51)
  for(let j=-1.5;j<=1.5;j++){
   part(body,new T.CylinderGeometry(.14,.14,.16,12),black,j*.3,.72,-length-.09).rotation.x=PI/2
   part(body,new T.CylinderGeometry(.115,.115,.02,12),white,j*.3,.72,-length-.18).rotation.x=PI/2
  }
 }
 if(kit===3){
  box(body,black,0,.18,-length,2.27,.075,.35)
  box(body,paint,0,1.026,1.17,.07,.38,1.51).rotation.x=.1
  for(const d of [-1,1]){
   box(body,black,d*.85,.85,1.32,.38,.075,.93)
   box(body,paint,d*.92,.85,-1.41,.36,.09,.73)
  }
 }
 if(kit===4){
  box(body,black,0,.836,1.4,1.79,.11,1.77)
  box(body,paint,0,.99,length-.06,1.98,.42,.15)
  for(let i=-4;i<=4;i++)box(body,0x363a44,i*.18,.905,1.36,.055,.03,1.62)
  for(const d of [-1,1]){
   box(body,paint,d*.91,.996,1.4,.18,.4,1.86)
   box(body,black,d*.91,1.205,1.4,.2,.04,1.88)
   box(body,black,d*.77,1.39,.53,.084,.69,.09)
  }
  box(body,black,0,1.71,.53,1.62,.085,.1)
  for(let i=-2;i<=2;i++)box(body,white,.29*i,1.75,.47,.2,.08,.06)
 }
 if(kit===5)for(const d of [-1,1]){
  box(body,black,d*.58,1.55,.91,.06,.09,1.87)
  box(body,black,d*.83,1.117,1.21,.08,.68,.07).rotation.z=d*.24
  box(body,lit,d*.77,1.06,2.09,.13,.42,.07)
 }
 box(body,black,0,.44,length,1.97,.44,.056)
 box(body,paint,0,.711,length,1.85,.145,.06)
 box(body,paint,0,.425,-length,1.84,.35,.065)
 box(body,black,0,.25,-length,2.06,.108,.18)
 box(body,black,0,.368,-length-.04,1,.19,.055)
 box(body,black,0,.217,length,2.02,.12,.16)
 box(body,0xd8e1ed,0,.495,length+.048,.46,.135,.03)
 for(let k=-2;k<=2;k++)box(body,black,k*.17,.212,length+.07,.045,.185,.17)
 for(let side of [-1,1]){
  box(body,black,side*1.01,.219,0,.14,.126,2.3)
  box(body,paint,side*1.07,.937,-.55,.29,.113,.195)
  if(kit!==6)box(body,black,side*.8,(roof+.8)*.5,.17,.067,roof-.77,.09).rotation.z=side*.42
  box(body,black,side*.653,.503,-length-.045,.50,.142,.048)
  for(let i=0;i<3;i++)box(body,white,side*(.49+.15*i),.515,-length-.081,.119,.059,.028)
  box(body,black,side*.71,.341,-length-.051,.33,.114,.045)
  box(body,black,side*.98,.45,.666,.086,.29,.307).rotation.x=-.29
  box(body,0x303844,side*1.015,.267,-.02,.094,.035,1.92)
  box(body,black,side*1.013,.665,.33,.045,.035,.179)
  if(shape===2)box(body,black,side*.24,.73,-1.73,.137,.02,.87).rotation.x=-.245
  for(let stripe=0;stripe<3;stripe++)box(body,black,side*(.68+.08*stripe),.46,length+.047,.031,.115,.026)
  box(body,black,side*.73,.324,length+.065,.397,.132,.085)
  const jet=part(body,nozzle,flame,side*.73,.326,length+.098);jets.push(jet);jet.visible=false
  if(kit===1||kit===6){
   for(let j=0;j<2;j++){
    const lamp=part(body,new T.CylinderGeometry(.097,.097,.04,12),lit,side*(.49+j*.265),.582,length+.05)
    lamp.rotation.x=PI/2
    lamps.push(lamp)
   }
  }else if(kit===4)lamps.push(box(body,lit,side*.867,.91,length+.045,.166,.29,.05))
  else lamps.push(box(body,lit,side*.59,.58,length+.043,.72,.085,.034))
  box(body,lit,side*.92,.52,length+.041,.063,.17,.034)
  if(shape!==1&&kit!==6)box(body,black,side*.65,.947,length-.26,.065,.31,.174)
  for(let z of [-1.36,1.36]){
   const pivot=new T.Group(),wheel=new T.Group()
   pivot.position.set(side*.958,.38,z);group.add(pivot);pivot.add(wheel)
   part(wheel,rubber,0x10111b,0,0,0).rotation.z=PI/2
   part(wheel,rim,0x41485a,0,0,0).rotation.z=PI/2
   const spokesCount=[5,4,6,8,3,7,5][kit]
   for(let i=0;i<spokesCount;i++)box(wheel,0xb3bfd0,side*.166,0,0,.018,kit===4?.091:.032,.52).rotation.x=i*PI/spokesCount
   box(wheel,black,side*.181,0,0,.024,.108,.108)
   if(!ghost){
    const arch=part(body,new T.TorusGeometry(.39,.032,5,24,PI),black,side*1.078,.38,z)
    arch.rotation.y=PI/2
   }
   wheels.push({pivot,wheel})
  }
 }
 const spoiler=box(body,shape===1?paint:black,0,shape===1?.85:1.1,length-.22,2.15,.078,.33)
 if(shape===2)for(let side of [-1,1])box(body,black,side*1.02,1.1,length-.22,.057,.244,.41)
 if(!ghost){
  const plate=document.createElement('canvas');plate.width=256;plate.height=64
  const ctx=plate.getContext('2d');ctx.fillStyle='#182234';ctx.fillRect(0,0,256,64)
  ctx.fillStyle='#d9ff54';ctx.font='900 italic 43px Arial';ctx.textAlign='center';ctx.fillText(spec.badge||'SHIFT',128,48)
  part(body,new T.PlaneGeometry(.47,.14),new T.MeshBasicMaterial({map:new T.CanvasTexture(plate)}),0,.495,length+.071)
 }
 const painted=material(paint).clone(),spokes=material(0xb3bfd0).clone()
 if(kit===4)spoiler.position.set(0,1.68,-.09)
 if(kit===5)spoiler.position.set(0,1.51,1.98)
 if(kit===2)spoiler.position.set(0,1.59,1.81)
 if(kit===6)spoiler.position.y=.86
 const wing=[spoiler],decals=[]
 if(!ghost&&!spec.badge){
  body.children.forEach(m=>{
   if(m.material===material(paint))m.material=painted
   if((!kit||kit===1||kit===3)&&m.position.z>length-.31&&m.position.y>.9&&m!==spoiler)wing.push(m)
  })
  // The lower body has a separate vertex colour channel for the dark skirts.
  const shell=body.children[0],colors=shell.geometry.attributes.color
  for(let i=0;i<colors.count;i++)if(colors.getX(i)>.08)colors.setXYZ(i,1,1,1)
  shell.material.color=painted.color
  for(const {wheel} of wheels)for(const m of wheel.children)if(m.material===material(0xb3bfd0))m.material=spokes
  const stripeMat=material(0xffffff).clone()
  for(let side of [-1,1]){
   if(kit!==6)decals.push(box(body,stripeMat,side*.14,roof+.045,kit===4?-.135:(rear-.72)/2,.164,.008,kit===4?.9:rear-.035))
   decals.push(box(body,stripeMat,side*.14,.712,length+.034,.164,.137,.01))
   const hood=box(body,stripeMat,side*.14,.74,-(length+1.24)/2,.164,.012,length-1.21)
   hood.rotation.x=-Math.atan(.19/(length-1.21));decals.push(hood)
   if(spec.type.startsWith('04'))box(body,black,side*1.06,.175,0,.16,.105,2.23)
   if(spec.type.startsWith('05'))box(body,black,side*.38,roof+.116,.24,.09,.12,.82)
   if(spec.type.startsWith('06'))box(body,black,side*.77,.848,1.48,.094,.162,.69)
  }
 }
 if(!ghost)batchCar(body,wheels,[...decals,...wing],painted,spokes)
 if(ghost)group.traverse(m=>{if(m.isMesh)m.material=new T.MeshBasicMaterial({color:0x7efaff,wireframe:true,transparent:true,opacity:.32,depthWrite:false})})
 group.visible=false
 return {group,body,wheels,jets,lamps,painted,spokes,wing,decals}
}
function place(car,s,l,angle,speed,dt,turn=0,boost=false,braking=false){
 car.group.visible=true;orient(car.group,s,l,0,angle)
 car.body.rotation.z=lerp(car.body.rotation.z,-turn*.068,dt?Math.min(1,dt*10):1)
 car.body.rotation.x=lerp(car.body.rotation.x,braking?-.053:boost?.032:0,dt?Math.min(1,dt*12):1)
 car.body.position.y=speed>5?.009*sin(s*.54):0
 for(let {pivot,wheel} of car.wheels){
  if(pivot.position.z<0)pivot.rotation.y=-turn*.32
  wheel.rotation.x-=speed*dt/.369
 }
 for(const m of car.jets){
  m.visible=boost
  if(boost)m.scale.set(1,.72,1.03+.2*sin(s*.92+m.position.x)+.13*sin(s*1.47))
 }
 for(let m of car.lamps){
  m.userData.base??=m.scale.y
  m.scale.y=m.userData.base*(braking?1.42:1)
  if(m.geometry.type==='CylinderGeometry')m.scale.x=m.scale.z=braking?1.23:1
 }
}
const models=fleet.map(f=>buildCar(f)),rivals=[0x5275ff,0xffca1b,0xf756ac,0xf1f8ff,0x6bed98].map((paint,i)=>buildCar({...fleet[i%3],paint,badge:drivers[i].name.toUpperCase()})),ghostCar=buildCar(fleet[0],true)
// Short-lived smoke sprites trail the rear tyres during a slide.
const plumeCanvas=document.createElement('canvas')
plumeCanvas.width=plumeCanvas.height=64
const brush=plumeCanvas.getContext('2d'),fade=brush.createRadialGradient(32,32,0,32,32,32)
fade.addColorStop(0,'#ffffff');fade.addColorStop(1,'#ffffff00');brush.fillStyle=fade;brush.fillRect(0,0,64,64)
const smokeMap=new T.CanvasTexture(plumeCanvas)
const smoke=Array.from({length:32},()=>{
 const sprite=new T.Sprite(new T.SpriteMaterial({map:smokeMap,transparent:true,depthWrite:false}))
 scene.add(sprite);sprite.visible=false;return sprite
})
let nextParticle=0,lastPuff=0
function smokeStep(dt){
 for(let particle of smoke){
  if(mode!=='run')particle.visible=false
  if(!particle.visible)continue
  particle.position.y+=dt*1.35
  particle.scale.addScalar(dt*3.6);particle.material.opacity-=dt*.92
  if(particle.material.opacity<=0)particle.visible=false
 }
 if(mode!=='run'||!drifting||elapsed-lastPuff<.024&&elapsed>=lastPuff)return
 lastPuff=elapsed
 for(let side of [-1,1]){
  let particle=smoke[nextParticle++%smoke.length]
  particle.position.copy(at(player.s-1.45,player.x+side*.94-player.yaw*1.5,.28))
  particle.material.opacity=.43;particle.scale.setScalar(.68);particle.visible=true
 }
}
