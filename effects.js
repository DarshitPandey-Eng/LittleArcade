// Camera-local particles and tyre marks, pooled to avoid creating per-frame meshes.
const drops=new Float32Array(1000*6),precip=new T.BufferGeometry()
precip.setAttribute('position',new T.BufferAttribute(drops,3))
const rain=new T.LineSegments(precip,new T.LineBasicMaterial({color:0xaedcff,transparent:true,opacity:.31,depthWrite:false}))
rain.frustumCulled=false;scene.add(rain)
const snow=new T.Points(precip,new T.PointsMaterial({size:.085,color:0xffffff,transparent:true,opacity:.83,depthWrite:false}))
snow.frustumCulled=false;scene.add(snow)
const trackMarks=new T.InstancedMesh(new T.PlaneGeometry(.228,1),new T.MeshBasicMaterial({color:0x11131b,transparent:true,opacity:.64,depthWrite:false}),320)
trackMarks.count=0;trackMarks.frustumCulled=false;scene.add(trackMarks)
const dummy=new T.Object3D(),tread=new T.Object3D()
let lastSkid=null,skidIndex=0
function streak(s,l,len,ang){
 orient(dummy,s,l,.035,ang);tread.rotation.x=-PI/2;tread.scale.y=len
 tread.updateMatrix();dummy.updateMatrix()
 trackMarks.setMatrixAt(skidIndex++%320,dummy.matrix.multiply(tread.matrix))
 trackMarks.count=Math.min(320,trackMarks.count+1);trackMarks.instanceMatrix.needsUpdate=true
}
const beamTex=document.createElement('canvas');beamTex.width=128;beamTex.height=256
const lightBrush=beamTex.getContext('2d')
lightBrush.scale(1,2)
const gradient=lightBrush.createRadialGradient(64,64,0,64,64,64)
gradient.addColorStop(0,'#fff');gradient.addColorStop(1,'#ffffff00')
lightBrush.fillStyle=gradient;lightBrush.fillRect(0,0,128,128)
const headlights=part(scene,new T.PlaneGeometry(8,21),new T.MeshBasicMaterial({map:new T.CanvasTexture(beamTex),transparent:true,opacity:.32,color:0xbddfff,blending:T.AdditiveBlending,depthWrite:false}),0,0,0)
function atmosphere(now){
 const race=mode==='run',p=player,live=race&&!tunnel(p.s)
 headlights.visible=race&&(course===1||course===5||tunnel(p.s))&&quality>0
 if(headlights.visible){
  orient(headlights,p.s+10,p.x*.88,.22);headlights.rotateX(-PI/2)
 }
 if(race&&(drifting||braking&&p.v>24)&&quality){
  const l=p.x-1.38*p.yaw
  if(lastSkid&&p.s-lastSkid.s<12&&p.s>lastSkid.s){
   const ds=p.s-lastSkid.s,dl=l-lastSkid.x
   for(let side of [-1,1])streak(p.s-ds*.5-1.38,l-dl*.5+side*.92,Math.hypot(ds,dl)+.08,Math.atan2(dl,ds))
  }
  lastSkid={s:p.s,x:l}
 }else lastSkid=null
 trackMarks.visible=race
 const wet=course===1
 snow.material.color.setHex(course===4?0xff95c5:course===5?0xffad50:0xffffff)
 const show=course!==0&&course!==3&&(live||mode==='menu')
 snow.visible=show&&!wet;rain.visible=show&&wet
 if(!show)return
 const t=now*.001,n=[160,450,1000][quality]
 precip.setDrawRange(0,2*n)
 for(let i=0;i<n;i++){
  const j=6*i,x=(i*13.419%32)-16+(wet?0:sin(t+i)),y=course===5?(i*8.321+t*2.8)%14-4:10-(i*7.312+t*(wet?15:1.7))%15,z=(i*3.297+(race?p.s:t)*.64)%32-29
  drops[j]=x;drops[j+1]=y;drops[j+2]=z
  drops[j+3]=x+(wet?.053:1.4);drops[j+4]=y+(wet?.48:2.6);drops[j+5]=z+(wet?-.23:-2)
 }
 precip.attributes.position.needsUpdate=true
 for(let obj of [snow,rain]){obj.position.copy(camera.position);obj.quaternion.copy(camera.quaternion)}
}
// Keep the shadow camera close to the action over the full route.
scene.add(sun.target)
sun.shadow.mapSize.set(1024,1024)
Object.assign(sun.shadow.camera,{left:-24,right:24,top:24,bottom:-24,near:2,far:160})
sun.shadow.camera.updateProjectionMatrix()
sun.shadow.bias=-.00038;sun.shadow.normalBias=.04
renderer.shadowMap.type=T.PCFSoftShadowMap
for(const car of [...models,...rivals])car.group.traverse(m=>{if(m.isMesh&&!m.material.transparent)m.castShadow=true})
const puddles=[]
for(let i=0;i<7;i++){
 const glow=new T.Mesh(new T.PlaneGeometry(3.1,5.5),new T.MeshBasicMaterial({map:headlights.material.map,color:0xff2248,opacity:.54,transparent:true,depthWrite:false,blending:T.AdditiveBlending}))
 puddles.push(glow);scene.add(glow)
}
function lighting(){
 const high=quality===2
 sun.castShadow=renderer.shadowMap.enabled=high
 const racing=mode==='run',anchor=racing?player.s:route().garage
 sun.target.position.copy(at(anchor,0))
 sun.position.copy(sun.target.position).add(new V(-39,42,-32))
 for(let i=0;i<puddles.length;i++){
  const light=puddles[i],r=i===0?player:pack[i-1]
  light.visible=!!(course===1&&quality>0&&racing&&r&&!r.finished&&r.s>player.s-3&&r.s<player.s+105)
  if(light.visible){orient(light,r.s-3.5,r.x,.056);light.rotateX(-PI/2);light.material.opacity=i===0&&braking?.86:.43}
 }
}
