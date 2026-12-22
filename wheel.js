const camBox=$('cam'),video=camBox.querySelector('video'),ctx=$('overlay').getContext('2d')
const hand={gas:false,active:false,axis:0,brake:false,boost:false,last:0,confidence:0}
let sent=0,lag=0,spread=0,frameTicket=0
let worker,ready,busy,lastFrame,stable,neutral,filteredAngle,loadingTimer
let session=0,localTracker=null,controller=null,stall,previewTimer
function disposeEngine(){
 clearTimeout(loadingTimer);clearTimeout(stall)
 worker?.terminate();worker=null
 controller?.abort();controller=null
 localTracker?.close();localTracker=null
 ready=busy=false
}
function stopWheel(){
 training=null;clearPedals();practice=practising=false
 if(frameTicket&&video.cancelVideoFrameCallback)video.cancelVideoFrameCallback(frameTicket)
 frameTicket=0;session++;disposeEngine();clearTimeout(previewTimer)
 video.srcObject?.getTracks().forEach(t=>t.stop());video.srcObject=null
 hand.active=hand.gas=hand.brake=hand.boost=false;hand.axis=hand.last=0
 camBox.hidden=true;document.body.classList.remove('setup');document.body.append(camBox)
}
function calibration(){
 clearPedals();hand.confidence=0;$('readout').textContent='';practising=false;calibrationFrame=0;gripBase=0;$('signal').style.color=''
 spread=0;stable=neutral=0;resetSteering()
 hand.axis=0;hand.last=0;hand.gas=hand.brake=hand.boost=false
 const setup=training?'Hold level, then follow the prompts below the preview.':options.hands===1?'Hold one hand near the middle of the preview.':'Hold two loose fists level for 1.5 seconds.'
 $('latency').textContent=''
 modal('align',practice?'PRACTICE　 /　 NO RACE TIMER':'AI WHEEL　 /　 LOCAL CAMERA',training?'1 / 5':wheelNames[options.scheme],setup+(training?'':' '+instructions()),practice?'Recalibrate':'Use keys / touch',()=>{if(practice){training=null;calibration()}else{stopWheel();resume()}},'Garage',garage)
 if(practice&&!training){
  const meter=document.createElement('small');meter.id='testSteer';meter.textContent='Hold still for 1.5 seconds';$('copy').append(meter)
  const start=document.createElement('button');start.id='launchCam';start.textContent='Start race　↗';start.onclick=()=>{training=null;practice=false;calibration()};$('copy').append(start)
 }
 wheelGuide();$('copy').append(camBox);camBox.hidden=false;document.body.classList.add('setup');$('signal').textContent=ready?'SHOW HANDS':'WAITING FOR CAMERA'
}
function cameraError(reason,details=''){
 const info={
  protocol:['Open the secure site','Open the HTTPS game address directly or use the local launcher.'],
  frame:['Open in a new tab','This preview cannot access the camera. Open the game directly in a browser tab.'],
  NotAllowedError:['Permission blocked','Allow camera access for this site in the browser and in your device privacy settings.'],
  NotReadableError:['Camera busy','Close other apps or tabs using this camera, then retry.'],
  NotFoundError:['No camera found','Connect or enable a camera and retry.'],
  preview:['Video unavailable','The camera did not supply a live video stream. Try another camera or browser.'],
  tracking:['Tracking unavailable','Camera access worked. The hand tracker could not start.'],
  ended:['Camera disconnected','The video stream stopped. Reconnect the camera or check your browser settings.']
 }[reason]||['Camera unavailable','Check that your browser can start video capture.']
 const retryPractice=practice;stopWheel()
 modal('error','AI WHEEL　 /　 '+(reason==='tracking'?'HAND TRACKING':'CAMERA'),info[0],info[1]+'<p id="problem"></p><button id="useKeys">Continue with keys or touch</button>','Retry',()=>enableWheel(retryPractice),'Garage',garage)
 $('problem').textContent=String(details).slice(0,240)
 $('useKeys').onclick=resume
 if(reason==='frame'){
  const a=document.createElement('a');a.href=location.href;a.target='_blank';a.rel='noopener';a.textContent='Open game in new tab ↗';a.style.color='var(--lime)';$('problem').append(a)
 }
}
function trackingStatus(text){
 if(text!==$('signal').textContent)$('signal').textContent=text
}
function incoming(data){
 clearTimeout(stall);busy=false
 if(mode!=='run'&&mode!=='align')return
 lag=performance.now()-sent
 $('latency').textContent=(localTracker?'COMPATIBILITY':'WORKER')+' • '+Math.round(lag)+' ms'
 processHands(data.landmarks||data,performance.now(),data.worldLandmarks)
}
function startTracking(owner){
 const id=session
 function fallback(e){
  if(id!==session||worker!==owner)return
  console.warn('Worker tracking failed',e)
  compatibility(id)
 }
 try{
  owner=worker=new Worker(new URL('tracker.js',document.baseURI))
  owner.onerror=e=>{e.preventDefault();fallback(e.message)}
  owner.onmessageerror=()=>fallback('Unreadable worker response')
  owner.onmessage=({data})=>{
   if(id!==session||owner!==worker)return
   if(data.progress){trackingStatus(data.progress);return}
   if(data.error){
    if(/\.bin (returned|is incomplete)/.test(data.error))cameraError('tracking',data.error)
    else fallback(data.error)
    return
   }
   if(data==='ready'){clearTimeout(loadingTimer);ready=true;trackingStatus('SHOW HANDS');return}
   incoming(data)
  }
  loadingTimer=setTimeout(()=>fallback('Worker startup timed out'),90000)
  owner.postMessage(null)
 }catch(e){compatibility(id)}
}
async function compatibility(id){
 if(id!==session)return
 disposeEngine()
 trackingStatus('Switching to compatibility mode…')
 controller=new AbortController()
 const signal=controller.signal
 loadingTimer=setTimeout(()=>{if(id===session)cameraError('tracking','Model loading timed out. Check your connection and retry.')},90000)
 try{
  const {loadTracker}=await import('./vision-loader.mjs')
  if(id!==session)return
  const local=await loadTracker(t=>{if(id===session)trackingStatus(t)},signal)
  if(id!==session){local.close();return}
  clearTimeout(loadingTimer);localTracker=local;ready=true;trackingStatus('SHOW HANDS')
 }catch(e){if(id===session)cameraError('tracking',e.message)}
}
async function enableWheel(test=false){
 stopWheel();practice=test===true;const id=session
 if(!isSecureContext||!navigator.mediaDevices?.getUserMedia){cameraError('protocol');return}
 if(self!==top&&document.featurePolicy?.allowsFeature('camera')===false){cameraError('frame');return}
 hand.active=true
 if(!practice&&!options.hybrid&&!learntBefore())training={index:0,since:null,turns:[]}
 calibration()
 try{
  let stream
  try{
   stream=await navigator.mediaDevices.getUserMedia({video:{width:{ideal:640},height:{ideal:480},frameRate:{ideal:30,max:60},facingMode:{ideal:'user'}},audio:false})
  }catch(e){
   if(id!==session)return
   if(e.name!=='OverconstrainedError')throw e
   stream=await navigator.mediaDevices.getUserMedia({video:true,audio:false})
  }
  if(id!==session){stream.getTracks().forEach(t=>t.stop());return}
  const cameraTrack=stream.getVideoTracks()[0]
  if(!cameraTrack){stream.getTracks().forEach(t=>t.stop());cameraError('NotFoundError');return}
  cameraTrack.onended=()=>{if(id===session)cameraError('ended')}
  video.muted=true;video.playsInline=true;video.srcObject=stream;lastFrame=-1;sent=0
  trackingStatus('OPENING VIDEO')
  previewTimer=setTimeout(()=>{if(id===session)cameraError('preview')},15000)
  await video.play()
  if(id!==session)return
  clearTimeout(previewTimer);trackingStatus('CAMERA READY • LOADING AI')
  if(typeof Worker==='undefined'||typeof createImageBitmap!=='function'||typeof OffscreenCanvas==='undefined')compatibility(id)
  else startTracking()
  // Sample new frames independently of the render cadence, never queue inference.
  if(video.requestVideoFrameCallback){
   const pump=()=>{
    if(id!==session)return
    if(!localTracker&&hand.active&&!document.hidden&&mode!=='paused')sampleVideo(performance.now())
    frameTicket=video.requestVideoFrameCallback(pump)
   }
   frameTicket=video.requestVideoFrameCallback(pump)
  }
 }catch(e){if(id===session)cameraError(video.srcObject?'preview':e.name,e.message)}
}
function processHands(h,now,world=[]){
 ctx.clearRect(0,0,320,240)
 const p=h.map(a=>[0,5,9,13,17].reduce(([x,y],i)=>[x+(1-a[i].x)*64,y+a[i].y*48],[0,0])).sort((a,b)=>a[0]-b[0])
 for(const a of h){
  ctx.strokeStyle='#61e5ff';ctx.lineWidth=2
  for(const chain of [[0,1,2,3,4],[0,5,6,7,8],[5,9,10,11,12],[9,13,14,15,16],[13,17,18,19,20],[17,0]]){
   ctx.beginPath()
   for(const i of chain)ctx.lineTo(320-320*a[i].x,240*a[i].y)
   ctx.stroke()
  }
  for(const j of a){
   ctx.beginPath();ctx.arc(320-320*j.x,240*j.y,3,0,7);ctx.fillStyle='#b1ffec';ctx.fill()
  }
 }
 const single=options.hands===1
 const poses=h.map((a,i)=>readPose(a,world?.[i],(video.videoHeight||480)/(video.videoWidth||640)))
 for(let i=0;i<poses.length;i++)if(poses[i])poses[i].screenX=1-h[i][9].x
 handFeedback(h,poses,now)
 const ratio=(video.videoHeight||480)/(video.videoWidth||640)*4/3
 const aligning=mode==='align'&&!practising
 if(p.length!==options.hands||(!single&&Math.hypot(p[1][0]-p[0][0],(p[1][1]-p[0][1])*ratio)<34)){
  if(training)training.since=null
  if(!aligning&&partialWheel(p,now,ratio))return
  if(now-hand.last>185){clearPedals();if(mode==='run')hand.brake=true}
  stable=0;trackingStatus(single?'SHOW ONE HAND':'SHOW TWO HANDS');return
 }
 const [[x,y],[u,v]=[x,y]]=p
 let angle=single?(x-160)/155:Math.atan2((v-y)*ratio,u-x)
 if(!single&&u-x<18&&abs(hand.axis)>.75&&now-hand.full<160)angle=Math.sign(hand.axis)*abs(angle)
 depthNow=h.reduce((sum,a)=>sum+Math.hypot((a[0].x-a[9].x)*320,(a[0].y-a[9].y)*240*ratio),0)/h.length
 if(!single)anchor={x:(x+u)/2,y:(y+v)/2,r:Math.hypot((v-y)*ratio,u-x)/2}
 hand.full=now
 const radius=single?43:Math.hypot(v-y,u-x)*.5
 ctx.save();ctx.translate((x+u)/2,(y+v)/2);ctx.rotate(single?angle-neutral:angle)
 ctx.strokeStyle='#d6ff45';ctx.lineWidth=6;ctx.beginPath();ctx.arc(0,0,radius,0,7);ctx.moveTo(-radius,0);ctx.lineTo(radius,0);ctx.moveTo(0,0);ctx.lineTo(0,radius);ctx.stroke();ctx.restore()
 if(aligning){
  if(training&&training.centred){
   if(poses.every(Boolean))guide(now,angle-neutral,poses)
   return
  }
  if(!poses.every(Boolean)){stable=0;trackingStatus('SHOW PALMS CLEARLY');return}
  ctx.fillStyle='#ccff6555';ctx.fillRect(25,119,270,2)
  const off=abs(angle)>(single?.38:.23)
  if(!stable||off||abs(angle-neutral)>.1||now-calibrationFrame>500){
   neutral=angle;stable=now;spread=0;gripBase=0;depthBase=depthNow
  }
  depthBase=lerp(depthBase,depthNow,.18);calibrationFrame=now
  gripBase=lerp(gripBase,Math.max(...poses.map(p=>p.grip)),.2)
  spread=lerp(spread,abs(angle-neutral),.14);neutral=lerp(neutral,angle,.15)
  $('signal').textContent=off?(single?'CENTRE YOUR HAND':'LEVEL YOUR HANDS'):'HOLD　'+Math.min(100,Math.floor((now-stable)/15))+'%'
  if(now-stable>=1500){
   clearPedals()
   if(training){training.centred=true;return}
   if(practice){practising=true;$('heading').textContent='Try the wheel';hand.last=now;return}
   document.body.append(camBox);document.body.classList.remove('setup');hand.last=now;resume();if(video.paused)video.play().catch(()=>{if(hand.active)cameraError('preview')})}
  return
 }
 hand.last=now
 steerSample(angle-neutral,now)
 if(poses.includes(null)){clearPedals();trackingStatus('STEERING ONLY');return}
 applyPose(poses.sort((a,b)=>a.screenX-b.screenX),now)
}
function track(now){
 if(!hand.active||mode==='paused'||document.hidden)return
 if(!frameTicket||localTracker||now-sent>120)sampleVideo(now)
 if(mode==='run'&&now-hand.last>Math.max(260,Math.min(450,lag*1.55))){
  clearPedals();hand.axis*=.8;hand.brake=true;trackingStatus('TRACKING LOST')
  if(now-hand.last>1150)calibration()
 }
}
function sampleVideo(now){
 const interval=localTracker?48:14
 if(ready&&!busy&&video.readyState>=2&&lastFrame!==video.currentTime&&now-sent>=interval){
  sent=performance.now();busy=true;lastFrame=video.currentTime
  const owner=worker,id=session
  if(localTracker){
   try{incoming(localTracker.detectForVideo(video,sent))}
   catch(e){cameraError('tracking',e.message);return}
  }else{
   stall=setTimeout(()=>{if(owner===worker&&session===id)compatibility(id)},9000)
   createImageBitmap(video).then(frame=>{
    if(owner!==worker||id!==session){frame.close();return}
    try{owner.postMessage(frame,[frame])}catch(e){frame.close();throw e}
   }).catch(()=>{if(id===session&&owner===worker)compatibility(id)})
  }
 }

}
window.addEventListener('pagehide',()=>{if(hand.active)garage()})
