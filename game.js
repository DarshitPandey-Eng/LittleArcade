'use strict'
let rushMode=false,throttle=0,mode='menu',choice=0,solo=false,orbit=0,drag=null,hood=false,muted=false
let depleted=false,player,pack=[],elapsed,count,energy,steering,boosting,braking,drifting,damage,driftMeters,gate,msg='',expiry,ghost=[],replay=[],oldBest,rank,penalty
const keys={},stepSize=1/120
function format(t){
 if(!Number.isFinite(t))return '—'
 const cs=Math.round(100*t)
 return Math.floor(cs/6000)+':'+(cs%6000/100).toFixed(2).padStart(5,'0')
}
const storageKey=()=>trafficMode?(endless?'sunshift5.endless.':'sunshift5.traffic.')+course+'.'+choice+'.'+options.skill:rushMode?'sunshift45.rush.'+course+'.'+choice:'sunshift4.'+(current<0?'free':current)+'.'+course+'.'+choice+'.'+Number(solo)
function record(){
 try{return JSON.parse(localStorage.getItem(storageKey()))||{}}catch{return {}}
}
function modal(state,tag,title,copy,button,action,other,callback){
 $('veil').querySelector('.confetti')?.remove();$('veil').dataset.state=state;$('veil').scrollTop=0;mode=state;$('garage').hidden=$('hud').hidden=true;$('veil').hidden=false
 $('heading').textContent=title;$('eyebrow').textContent=tag;$('copy').innerHTML=copy
 $('primary').textContent=button;$('primary').onclick=action;$('secondary').textContent=other;$('secondary').onclick=callback
}
function hideCars(){for(const c of trafficModels)c.used=c.group.visible=false;for(let c of [...models,...rivals,ghostCar])c.group.visible=false}
function garage(){
 setLoop(false)
 $('work').hidden=true;$('selection').hidden=false;stopWheel();hideCars();trackMarks.count=0;mode='menu';orbit=0;drag=null;$('garage').hidden=false;$('hud').hidden=$('veil').hidden=true
 select(0)
}
function select(change){
 hideCars()
 do{choice=(choice+change+fleet.length)%fleet.length}while(change&&!available(choice))
 if(!available(choice))choice=0
 tune(choice)
 profile.choice=choice;saveDriver()
 const f=fleet[choice]
 $('name').textContent=f.name;$('model').textContent=f.type+'  ·  '+drives[choice]
 $('stats').innerHTML=[['TOP SPEED',Math.min(100,f.top/3)],['LAUNCH',f.acc*6.6],['GRIP',Math.min(f.grip*80,100)]].map(([n,v])=>'<div>'+n+'<span><i style="width:'+v+'%"></i></span></div>').join('')
 $('race').classList.toggle('selected',!solo);$('trial').classList.toggle('selected',solo&&!rushMode&&!trafficMode)
 $('detail').textContent=solo?'Race your best ghost through three timed sectors. Set a clean first run to create a ghost.':'Draft behind rivals to charge boost. Pass cleanly for another 12%.'
 $('record').textContent='BEST　'+format(record().time)
 $('rush').classList.toggle('selected',rushMode)
 if(rushMode){
  $('detail').textContent='Gold scores more. Cyan refills boost. Chain 24 gates for up to 3× points.'
  $('record').textContent='BEST　'+(record().points||0)+' PTS'
 }
 $('endless').classList.toggle('selected',endless)
 $('traffic').classList.toggle('selected',trafficMode&&!endless)
 $('conditions').textContent='0'+(course+1)+' / 06　 •　'+route().label+'　 •　'+(endless?'ENDLESS':'4.80 KM')
 if(trafficMode){
  $('detail').textContent=endless?'Three lives. Chain close passes within 5 seconds for up to 5× points.':'3 lives. Dodge traffic and barriers for 4.8 km. Close passes refill boost.'
  $('record').textContent='BEST  '+(record().points||0)+' PTS'
 }
 if(typeof setupControls==='function')setupControls()
 
 $('profile').textContent='LV '+level()+'　★ '+totalStars()
 $('tour').textContent=current<0?'World Tour':'Tour '+(current+1)+'/12'
 $('routeTabs').hidden=$('modes').hidden=current>=0
 $('mission').hidden=current<0
 if(current>=0){
  const ev=events[current]
  $('mission').innerHTML='<small>WORLD TOUR　 /　 '+(current+1)+' OF 12　 ↗</small>'+ev[0]+'　'+starsUI(profile.stars[current])
  $('detail').textContent=ev[4]+' • '+(solo?'Solo':'Sprint')+' • '+starText(current)
 }
 place(models[choice],route().garage,0,0,0,0)
}
$('prev').onclick=()=>select(-1);$('next').onclick=()=>select(1)
$('endless').onclick=()=>{rushMode=false;endless=trafficMode=solo=true;select(0)}
$('traffic').onclick=()=>{endless=false;rushMode=false;trafficMode=solo=true;select(0)}
$('race').onclick=()=>{endless=trafficMode=false;rushMode=solo=false;select(0)};$('trial').onclick=()=>{endless=trafficMode=false;rushMode=false;solo=true;select(0)}
$('rush').onclick=()=>{endless=trafficMode=false;rushMode=solo=true;select(0)}
$('garage').onpointerdown=e=>{if(!e.target.closest('button,select,input')){drag=e.clientX;$('garage').setPointerCapture(e.pointerId)}}
$('garage').onpointermove=e=>{if(drag!==null){orbit+=(e.clientX-drag)*.009;drag=e.clientX}}
$('garage').onlostpointercapture=()=>drag=null
$('help').onclick=()=>modal('help','QUICK GUIDE','Driving guide','<b>Hold W, ↑ or GAS to accelerate.</b> Release to coast. Select Auto in the garage for automatic throttle. Steer with A / D or arrows. Hold S or ↓ to brake. Use Space while turning to drift and B to boost. Follow a rival closely to charge boost. Endless repeats the course with changing traffic until your third hit. Chain close passes within five seconds for up to 5× bonus points. In Traffic, survive 4.8 km with three lives. Each new car or barrier hit costs a life. In Gate Rush, aim your car centre between the posts. Gold gives 350 points, cyan gives 150 and boost. Drift or boost through a gate for a bonus.<p>C switches view, Esc pauses, R restarts and M toggles sound. On touchscreens slide between arrows for fine control. Hold Shift for boost. Standard gamepad uses the left stick, triggers, A for boost and X for drift. Tap the car name to see the full garage.</p><b>AI wheel</b> uses your camera locally. '+instructions()+' Select Try gestures for untimed practice. Camera auto drift is optional in Driver assists.','Got it',garage,'Drive now',()=>begin(false))
let audio,master,motor,second,engine,wind,shift=0
function soundInit(){
 if(audio){audio.resume();return}
 try{
  audio=new AudioContext();master=audio.createGain();master.connect(audio.destination)
  engine=audio.createGain();engine.gain.value=0
  const delay=audio.createDelay(.4),echo=audio.createGain()
  delay.delayTime.value=.14;echo.gain.value=0
  engine.connect(delay).connect(echo).connect(master);engine.echo=echo
  const filter=audio.createBiquadFilter();filter.frequency.value=470;engine.connect(filter).connect(master)
  motor=audio.createOscillator();motor.type='sawtooth';motor.connect(engine);motor.start()
  second=audio.createOscillator();second.type='triangle';second.connect(engine);second.start()
  const buf=audio.createBuffer(1,audio.sampleRate,audio.sampleRate),samples=buf.getChannelData(0)
  for(let i=0;i<samples.length;i++)samples[i]=Math.random()*2-1
  const noise=audio.createBufferSource(),band=audio.createBiquadFilter()
  noise.buffer=buf;noise.loop=true;band.type='bandpass';band.frequency.value=1100
  wind=audio.createGain();wind.gain.value=0;noise.connect(band).connect(wind).connect(master);noise.start()
 }catch{muted=true}
}
function beep(hz,duration=.16,end=hz){
 if(!master||muted)return
 const o=audio.createOscillator(),g=audio.createGain(),s=audio.currentTime
 o.frequency.value=hz;o.frequency.exponentialRampToValueAtTime(end,s+duration);g.gain.value=.08;g.gain.exponentialRampToValueAtTime(.0001,s+duration)
 o.connect(g).connect(master);o.start();o.stop(s+duration)
}
function mix(){
 if(!master)return
 const time=audio.currentTime,live=mode==='run',speed=player?.v||0,gear=Math.min(6,1+Math.floor(speed/12)),pitch=(fleet[choice].tone||1)*(42+speed*.91+(speed-(gear-1)*12)*4.4)
 engine.echo.gain.setTargetAtTime(live&&tunnel(player.s)?.36:0,time,.08)
 master.gain.setTargetAtTime(muted?0:.67,time,.025)
 motor.frequency.setTargetAtTime(pitch,time,.056);second.frequency.setTargetAtTime(pitch*2.02,time,.05)
 engine.gain.setTargetAtTime(live?(gear!==shift?.012:.046):0,time,.04)
 wind.gain.setTargetAtTime(live?drifting?.2:boosting?.155:(elapsed<kick?.125:0)+speed*speed*.000013+(course===1&&!tunnel(player.s)?.045:0):0,time,.045);shift=gear
}
function begin(cam,test=false){
 setLoop(endless)
 $('combo').hidden=true
 $('diag').hidden=!options.metrics
 surge=sweep=kick=0;clearTouch();pen.clearRect(0,0,rushLayer.width,rushLayer.height);throttle=0;peak=0;runSettled=false;soundInit();hideCars();stopWheel();trackMarks.count=0;lastSkid=null
 player={id:0,pressure:0,s:0,x:0,v:0,lateral:0,yaw:0};elapsed=damage=steering=driftMeters=penalty=0
 boosting=braking=drifting=false;depleted=false;energy=65;gate=1;msg='';expiry=0
 pack=solo?[]:rivals.map((car,i)=>({id:i+1,car,s:9+i*8,x:i%2?2.35:-2.35,v:0,lane:i%2?2.35:-2.35,think:.17*i,driver:drivers[i],finished:false,charge:1,burst:0,passed:false}))
 rank=1+pack.length;const saved=record();oldBest=saved.time||Infinity;ghost=solo?saved.samples||[]:[];replay=[]
 startSkills(saved)
 lastMap=-1;if(trafficMode)startTraffic()
 $('hud').classList.toggle('traffic',trafficMode)
 $('rank').removeAttribute('aria-label')
 $('rankLabel').textContent=trafficMode?'LIVES':rushMode?'POINTS':solo?'SECTOR':'POSITION'
 $('touch').hidden=cam&&!options.hybrid||(!matchMedia('(pointer:coarse)').matches&&innerWidth>700)
 if(cam)calibrationStart(test);else resume()
}
function calibrationStart(test){$('garage').hidden=true;enableWheel(test)}
function resume(){
 clearTouch()
 $('centre').hidden=!hand.active;mode='run';count=elapsed===0?3:2;$('garage').hidden=$('veil').hidden=true;$('hud').hidden=false;camBox.hidden=!hand.active
 $('touch').hidden=hand.active&&!options.hybrid||(!matchMedia('(pointer:coarse)').matches&&innerWidth>700)
 for(let k in keys)keys[k]=false
}
function pause(){
 if(mode!=='run')return
 camBox.hidden=true
 modal('paused',route().name.toUpperCase()+'　 /　 '+format(elapsed),'Paused','Press R to restart or C to change the camera.','Resume',()=>hand.active?calibration():resume(),'Garage',garage)
}
function notify(str,duration=1.25){msg=str;expiry=elapsed+duration}
function finish(){
 if(runSettled)return
 if(trafficMode){finishTraffic();return}
 if(rushMode){finishRush();return}
 const pb=elapsed<oldBest
 let saved=true
 if(pb)try{localStorage.setItem(storageKey(),JSON.stringify({time:elapsed,samples:solo?replay:[]}))}catch{saved=false}
 const cam=hand.active;stopWheel();beep(392,.66,990)
 const reward=award(pb)
 if(reward)showResults(reward,saved,pb,cam)
}
function hit(){if(rushMode)skills.chain=0;damage=.52;penalty++;beep(110,.28,28);notify('CONTACT',.55)}
function step(dt){
 if(mode!=='run')return
 if(count>0){
  const before=Math.ceil(count);count-=dt
  if(Math.ceil(count)!==before)beep(count>0?380:760)
  return
 }
 elapsed+=dt;damage=Math.max(0,damage-dt)
 const p=player
 driveTick(p,fleet[choice],controlsForTick(),dt)
 if(abs(p.x)>5.83){
  p.x=Math.sign(p.x)*5.69;p.lateral=-Math.sign(p.x)*Math.max(2,abs(p.lateral)*.45)
  if(trafficMode){
   if(flow.wall!==Math.sign(p.x)){
    flow.wall=Math.sign(p.x);p.v*=.74;loseLife('BARRIER')
    if(!flow.lives)return
   }
  }else if(!damage){p.v*=.74;hit()}
 }
 p.s+=p.v*dt*Math.max(.88,cos(p.yaw))
 peak=Math.max(peak,Math.floor(p.v*3.6));if(trafficMode){trafficStep(dt);return}rivalsStep(dt);skillStep(dt)
 if(solo&&!rushMode&&elapsed<900&&replay.length<=elapsed*12)replay.push([+p.s.toFixed(2),+p.x.toFixed(2),+p.yaw.toFixed(3)])
 if(gate<3&&p.s>=gate*1600){
  const ref=ghost.findIndex(x=>x[0]>=gate*1600),delta=elapsed-ref/12
  if(!rushMode)notify('S'+gate+'　'+(ref<0?format(elapsed):(delta>0?'+':'')+delta.toFixed(2)+' s'),2)
  beep(580,.23,880);gate++
 }
 if(p.s>=END)finish()
}
const map=$('map').getContext('2d')
let lastMap=-1
function drawMap(){
 if(elapsed>=lastMap&&elapsed-lastMap<.066)return
 lastMap=elapsed
 map.clearRect(0,0,220,300)
 if(trafficMode){laneRadar();return}
 const p=player,dir=heading(p.s),anchor=at(p.s)
 function xy(s,x){
  const pt=at(s,x).sub(anchor)
  return [110+(pt.x*cos(dir)+pt.z*sin(dir))*.53,252-(pt.x*sin(dir)-pt.z*cos(dir))*.57]
 }
 map.beginPath()
 for(let i=-60;i<390&&p.s+i<=END;i+=4)map.lineTo(...xy(p.s+i,0))
 map.lineCap='round';map.lineWidth=17;map.strokeStyle='#0c142dbb';map.stroke();map.lineWidth=6;map.strokeStyle='#ffffffbd';map.stroke()
 for(let r of [...pack,p]){
  map.beginPath();map.arc(...xy(r.s,r.x),r===p?10:6,0,PI*2)
  map.fillStyle=r===p?'#d6ff45':'#ff7347';map.fill()
 }
}
function hud(){
 $('goal').hidden=current<0
 if(current>=0){
  const ev=events[current],dynamic={drift:Math.floor(driftMeters)+' m',speed:peak+' km/h',hits:penalty+' hits'}
  $('goal').textContent=ev[4]+(dynamic[ev[2]]?'　•　'+dynamic[ev[2]]:'')
 }
 const next=pack.filter(r=>r.s>player.s).sort((a,b)=>a.s-b.s)[0]
 $('gap').textContent=solo?(oldBest<Infinity?'PB  '+format(oldBest):'FIRST RUN'):next?next.driver.name.toUpperCase()+'  +'+Math.round(next.s-player.s)+' m':'LEADING'
 $('remaining').textContent=Math.max(0,(END-player.s)/1000).toFixed(2)+' KM'
 
 $("hud").classList.toggle('boost',boosting);$("hud").classList.toggle('hit',damage>.28)
 $('cockpit').hidden=!hood;$('steering').style.transform='rotate('+(steering*75)+'deg)'
 const v=player.v,gear=Math.min(6,1+Math.floor(v/12))
 $('rank').textContent=solo?gate+' / 3':rank+' / 6'
 $('time').textContent=format(elapsed);$('km').textContent=Math.round(v*3.6)
 $('gear').textContent='G'+gear;$('rpm').style.width=Math.min(100,20+(v-12*(gear-1))*6.6)+'%'
 $('charge').style.width=energy+'%';$('nitro').textContent=(boosting?'BOOSTING':drifting?'DRIFT +':'BOOST')+'　'+Math.floor(energy)+'%'
 $('progress').firstElementChild.style.width=player.s/END*100+'%'
 $('notice').textContent=count>0?Math.ceil(count):elapsed<.75?'GO!':expiry>elapsed?msg:drifting?'DRIFT':boosting?'BOOST':''
 skillsHud();if(trafficMode)trafficHud();drawMap();diagnostics()
}
function render(dt,now){
 sky.material.uniforms.clock.value=now*.001
 const menuView=['menu','help','settings','tour','driver'].includes(mode)
 visibleRoad(menuView?route().garage:player.s,menuView)
 if(menuView){
  const mobile=innerWidth<=700,a=orbit+1.01+.095*sin(now*.00042),l=mobile?Math.max(7.8,5.95/camera.aspect):Math.max(8.25,12.4/camera.aspect)
  camera.position.copy(at(route().garage+cos(a)*l,sin(a)*l,2.06+.25*sin(now*.00045)))
  const centre=at(route().garage,0,.68)
  camera.fov=mobile?51:39
  camera.lookAt(centre)
  camera.updateProjectionMatrix()
  camera.projectionMatrix.elements[8]=mobile?0:-.345
  camera.projectionMatrix.elements[9]=mobile?-.414:.07
 }else if(player){
  const p=player
  place(models[choice],p.s,p.x,p.yaw,p.v,dt,steering,boosting,braking)
  models[choice].group.visible=!hood
  for(let r of pack){
   if(r.finished||r.s<p.s-10||r.s>p.s+450){r.car.group.visible=false;continue}
   place(r.car,r.s,r.x,r.yaw,r.v,dt,0,r.boost)
   if(trafficMode)turnSignals(r)
  }
  ghostCar.group.visible=false
  let f=elapsed*12,i=Math.floor(f)
  if(solo&&ghost[i+1]){
   const [s,x,y]=ghost[i].map((n,j)=>lerp(n,ghost[i+1][j],f-i))
   if(abs(s-p.s)>3&&s<p.s+400&&s>p.s-6)place(ghostCar,s,x,y,p.v,dt)
  }
  if(mode==='run')speedView(dt)
  const intensity=options.motion*.5
  const velocity=clamp(p.v/88,0,1)
  const distance=hood?.8:(innerWidth<650?-8.5:-7.3)+intensity*(velocity*.62+surge*.42)
  const shake=intensity*(damage*.09*sin(now*.113)+surge*.014*sin(now*.065))
  camera.position.copy(at(p.s+distance,p.x*(hood?1:.94)+shake,hood?1.19:3.06-intensity*(velocity*.34+surge*.13)))
  camera.lookAt(at(p.s+(hood?21:14),p.x*.84+steering*.8+intensity*clamp(p.lateral*.035,-.35,.35),hood?.97:.76))
  camera.rotateZ(bank(p.s)*.36-steering*.017-intensity*p.lateral*.002)
  const target=(hood?73:59)+5+intensity*(velocity*velocity*12+surge*7-4)+(innerWidth<650?9:0)
  camera.fov=lerp(camera.fov,target,count>2?1:1-Math.exp(-7*dt))
  camera.updateProjectionMatrix()
  if(mode==='run'&&count>1.25&&elapsed===0&&!hood){
   const intro=(count-1.25)/1.25,smooth=intro*intro*(3-2*intro)
   camera.position.copy(at(-7.3+smooth*4.5,4.4*smooth,3.06-smooth*1.9))
   camera.lookAt(at(14-smooth*14,0,.76))
  }
  if(mode==='run')hud()
 }
 renderGates(now);lighting();atmosphere(now);smokeStep(dt);sky.position.copy(camera.position);renderer.render(scene,camera)
}
$('drive').onclick=()=>begin(false);$('hands').onclick=()=>begin(true)
$('pause').onclick=pause
$('mute').onclick=()=>{muted=!muted;$('mute').textContent=muted?'OFF':'♪'}
$('view').onclick=()=>hood=!hood
onkeydown=e=>{
 if(mode!=='run'&&mode!=='paused')return
 if(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code))e.preventDefault()
 keys[e.code]=true;if(e.repeat)return
 if(e.code==='Escape'){if(mode==='paused')$('primary').click();else pause()}
 if(e.code==='KeyC')$('view').click()
 if(e.code==='KeyM')$('mute').click()
 if(e.code==='KeyR')begin(hand.active)
}
onkeyup=e=>keys[e.code]=false
installTouch()
onblur=pause;document.onvisibilitychange=()=>{if(document.hidden)pause()}
let prev=performance.now(),acc=0,renderedAt=-1000,renderedMode,skippedDt=0
function frame(now){
 pollPad()
 const dt=clamp((now-prev)/1000,0,.15);prev=now;measureFrame(dt)
 track(now)
 if(mode==='run'){
  adapt(dt)
  acc+=dt
  while(acc>=stepSize){step(stepSize);acc-=stepSize}
 }else acc=0
 skippedDt+=dt
 // The camera worker runs independently of background scene redraws.
 const interval=mode==='run'?0:mode==='menu'?(drag!==null?0:32):mode==='align'?120:220
 if(mode!==renderedMode||now-renderedAt>=interval){
  render(Math.min(.15,skippedDt),now);mix()
  renderedAt=now;renderedMode=mode;skippedDt=0
 }
 requestAnimationFrame(frame)
}
choice=Number.isInteger(profile.choice)&&profile.choice>=0&&profile.choice<fleet.length?profile.choice:0;garage();requestAnimationFrame(frame)
