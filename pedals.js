let practice=false,practising=false,calibrationFrame=0,gripBase=0
let input
function clearPedals(){
 hand.power=0;hand.gas=hand.brake=hand.boost=false
 input={last:-Infinity,gas:-Infinity,open:0,action:0,release:0,until:0,armed:false}
}
function instructions(){
 if(options.hybrid)return 'Steer with your hands. Use W, S and B or the touch pedals for gas, brake and boost.'
 const how=['Auto gas.','Move hands towards the camera for gas, back to coast.','Grip for gas.','Make a fist for gas.'][options.scheme]
 const gesture=['', 'Extend one thumb','Pinch','Thumb or pinch'][triggerStyle()]
 return (options.hands===1?'Move sideways. ':'Tilt to steer. ')+how+' Open '+(options.scheme===2?'both palms':'a palm')+(options.swap?' to boost. ':' to brake. ')+gesture+(options.swap?' to brake.':' to boost.')
}
// Measure curl with both fingertip reach and joint bend. Image-space measurements
// still work when a tracker supplies no world landmarks.
function triggerStyle(){return options.trigger||(options.scheme===2?2:1)}
function readPose(image,world,aspect){
 const use=world?.length===21&&world.every(p=>Number.isFinite(p.z))
 const a=use?world:image
 const d=(i,j)=>Math.hypot(a[i].x-a[j].x,(a[i].y-a[j].y)*(use?1:aspect),(a[i].z||0)-(a[j].z||0))
 const width=d(5,17),length=d(0,9)
 if(Math.min(width,length)<.00001)return use?readPose(image,null,aspect):null
 let bends=[]
 for(const m of [5,9,13,17]){
  const chain=d(m,m+1)+d(m+1,m+2)+d(m+2,m+3)
  const reach=d(0,m+3)/Math.max(.00001,d(0,m+1))
  bends.push(clamp(Math.max((1-d(m,m+3)/Math.max(.00001,chain))*1.65,(1.24-reach)*1.6),0,1))
 }
 bends.sort((x,y)=>x-y)
 const grip=(bends[1]+bends[2])*.5
 const extension=(d(4,17)**2-d(4,5)**2-width**2)/(2*width**2)
 return {grip,extension,pinch:d(4,8)/length}
}
function handFeedback(h,poses,now){
 const slots=options.hands===1?['—']:['—','—']
 for(let i=0;i<poses.length;i++){
  const p=poses[i]
  if(!p)continue
  const side=slots.length===1?0:h.length===2?Number(h[i][9].x<h[1-i][9].x):h[i][9].x>.5?0:1
  slots[side]=Math.round(p.grip*100)+'%'
 }
 const found=poses.length===options.hands&&poses.every(Boolean)
 hand.confidence=lerp(hand.confidence,Number(found),.21)
 const label=slots.length===1?'Grip '+slots[0]:'L '+slots[0]+'   R '+slots[1]
 $('readout').textContent=label+'   ·   '+(hand.confidence>.8?'Stable':found?'Locking':'Lost')
}
function applyPose(poses,now){
 if(options.hybrid){
  hand.power=0;hand.gas=hand.brake=hand.boost=false
  trackingStatus('STEER ONLY')
  if(practising)$('testSteer').textContent='Turn '+Math.round(hand.axis*100)+'%'
  return
 }
 if(!input||now-input.last>300)clearPedals()
 const t=input;t.last=now
 const strongest=Math.max(...poses.map(p=>p.grip))
 const grip=poses.length===1||!options.gasHand?strongest:poses[options.gasHand-1].grip
 const threshold=clamp((learnt.grip||gripBase)*.61,.38,.58)+[-.08,0,.1][options.grip]
 const style=triggerStyle()
 const thumbLimit=clamp((learnt.thumb||.64)+[-.12,0,.13][options.grip],.32,1.1)
 const action=poses.some(p=>
  (style!==2&&p.grip>.34&&p.extension>thumbLimit)||
  (style!==1&&p.grip<.55&&p.pinch<[.4,.33,.26][options.grip]))
 const open=!action&&(options.scheme===2?strongest:Math.min(...poses.map(p=>p.grip)))<(learnt.open||.18)
 if(grip>=threshold-(hand.gas?.09:0))t.gas=now
 if(open)t.open||=now;else t.open=0
 if(action)t.action||=now;else t.action=0
 const pressed=t.action&&now-t.action>=45,palms=t.open&&now-t.open>=90
 const fire=options.swap?palms:pressed
 const brake=options.swap?pressed:palms
 if(!(options.swap?open:action)){
  t.release||=now
  if(now-t.release>=120)t.armed=true
 }else t.release=0
 const available=practising||(count<=0&&!depleted&&energy>1)
 if(brake||!available)t.until=0
 else if(fire&&t.armed){t.until=now+950;t.armed=false}
 hand.brake=!!brake;hand.boost=now<t.until;const depth=clamp((depthNow/Math.max(1,depthBase)-1.025)/.235,0,1)
 hand.power=hand.brake?0:options.scheme===0?1:options.scheme===1?lerp(hand.power,depth,.52):Number(now-t.gas<155)
 if(hand.power<.025)hand.power=0
 hand.gas=hand.power>0
 const color=hand.brake?'#ff8868':hand.boost?'#ffdc59':hand.gas?'#bffe56':'#88edff'
 trackingStatus(hand.brake?'BRAKE':hand.boost?'BOOST':fire&&!available?(count>0?'WAIT FOR GO':'CHARGING'):hand.gas?'GAS '+Math.round(hand.power*100)+'%':'COAST')
 $('signal').style.color=color
 ctx.fillStyle='#091329bb';ctx.fillRect(6,29,12,182)
 ctx.fillStyle=color;ctx.fillRect(8,209-178*hand.power,8,178*hand.power)
 ctx.fillStyle='#ff795b';if(hand.brake)ctx.fillRect(304,31,9,178)
 if(practising)$('testSteer').textContent='Grip '+Math.round(grip*100)+'%   •   Turn '+Math.round(hand.axis*100)+'%'
}
