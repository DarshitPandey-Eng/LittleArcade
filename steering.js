// All angles are radians. Filter tremor near rest but bypass the slow path on a flick.
function responsiveAngle(){
 let value=0,previous=0,stamp=null
 return (raw,now)=>{
  const dt=stamp===null?0:now-stamp
  const diff=raw-value
  const alpha=dt<=0||dt>220?1:1-Math.exp(-dt/lerp(68,raw*value<0?4:7,clamp((abs(diff)-.022)/.16,0,1)))
  value+=diff*alpha
  // Only lead sustained movement, never extrapolate a direction change.
  let lead=0
  if(options.predict&&dt>8&&dt<135&&previous*(raw-value)>0&&abs(diff)>.04)
   lead=clamp((raw-previous)*Math.min(lag*.36,23)/dt,-.048,.048)
  previous=raw;stamp=now
  return value+lead
 }
}
let anchor=null,training=null,depthBase=0,depthNow=0
const wheelNames=['Assisted','Realistic','Classic','One-handed']
function trainingKey(){return 'sunshift51.wheel.'+options.scheme}
function savedWheel(){
 try{return JSON.parse(localStorage.getItem(trainingKey()))||{}}catch{return {}}
}
let learnt={}
function resetSteering(){
 anchor=null;depthBase=depthNow=0;learnt=savedWheel()
 hand.power=0;hand.hardSince=null;hand.hard=false;hand.axis=0;hand.full=0
 filteredAngle=responsiveAngle()
}
function steerSample(raw,now,partial=false){
 const single=options.hands===1
 const dead=Math.max(options.deadzone*PI/180,Math.min(.072,spread*2.6))
 // Re-centre only inside the dead zone. Deliberate steering stays held.
 if(!partial&&abs(raw)<dead*.63&&abs(hand.axis)<.015)neutral+=raw*.012
 const a=filteredAngle(raw,now)
 const range=single?.61:options.range*PI/180
 const linear=clamp((abs(a)-dead)*options.sensitivity*.01/(range-dead),0,1)
 hand.axis=Math.sign(a)*linear*(.82+.18*linear)
 if(abs(hand.axis)>.85){
  if(hand.hardSince===null)hand.hardSince=now
  hand.hard=now-hand.hardSince>=260
 }else{hand.hardSince=null;hand.hard=false}
 if(practising)$('testSteer').textContent='Steering  '+Math.round(hand.axis*100)+'%'
}
function partialWheel(p,now,ratio){
 if(!anchor||options.hands!==2||p.length!==1||now-hand.full>185||training)return false
 const [x,y]=p[0],dx=x-anchor.x
 if(abs(dx)<anchor.r*.21||abs(dx)>anchor.r*1.8)return false
 const angle=Math.atan2((y-anchor.y)*Math.sign(dx)*ratio,abs(dx))
 steerSample(angle-neutral,now,true)
 // Don't invent a missing pedal gesture or refresh the full-pair timestamp.
 hand.boost=false
 trackingStatus('ONE HAND LOST')
 return true
}
function guide(now,raw,poses){
 const t=training
 if(!t)return false
 if(now-t.prev>500)t.since=null
 t.prev=now
 const single=options.hands===1
 const labels=[single?'Move left':'Turn left comfortably',single?'Move right':'Turn right comfortably','Open your palm'+(single?'':'s'),'Extend one thumb from a fist']
 const test=[raw<-(single?.18:.21),raw>(single?.18:.21),poses.every(p=>p.grip<.29),poses.some(p=>p.grip>.26&&p.extension>.31)]
 const i=t.index
 if(!test[i])t.since=null
 else if(t.since===null)t.since=now
 const held=t.since===null?0:now-t.since
 $('heading').textContent=(i+2)+' / 5'
 trackingStatus(labels[i]+'  '+Math.min(100,Math.round(held/4))+'%')
 if(held<400)return true
 if(i<2)t.turns.push(abs(raw))
 if(i===2)t.open=clamp(Math.max(...poses.map(p=>p.grip))+.08,.13,.29)
 if(i===3)t.thumb=clamp(Math.max(...poses.map(p=>p.extension))*.77,.38,.94)
 t.index++;t.since=null
 if(t.index===4){
  const range=(t.turns[0]+t.turns[1])/2
  if(single)options.sensitivity=clamp(Math.round(61/range),65,150)
  else options.range=clamp(Math.round(range*180/PI),20,55)
  learnt={thumb:t.thumb,open:t.open,grip:gripBase}
  try{localStorage.setItem(trainingKey(),JSON.stringify(learnt))}catch{}
  applySettings();training=null;calibration()
 }
 return true
}
function wheelGuide(){
 const link=document.createElement('button')
 link.id='learnWheel'
 link.textContent=training?'Skip guided setup':'Personalise wheel'
 link.onclick=()=>{
  if(training){options.skipLearn=true;applySettings()}
  training=training?null:{index:0,since:null,turns:[]}
  calibration()
 }
 $('copy').append(link)
}
function learntBefore(){return !!savedWheel().thumb||options.skipLearn}
