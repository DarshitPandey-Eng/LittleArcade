// Each row leaves a gap. Bounded speed variation keeps rows from merging.
let trafficMode=false,endless=false,flow
const trafficModels=[]
function commuter(i){
 const group=new T.Group(),body=new T.Group()
 const paint=[0x32b7c8,0xffad24,0xf6f8ff,0xd83650,0x717c98,0x8d70fa][i%6]
 const tall=i%4===2,glass=0x15283a,trim=0x101521
 // Bake the body, windows, wheels and lamps into a single draw call.
 const pos=[],colors=[],normals=[]
 function part(x,y,z,w,h,d,c,tyre=false){
  const geo=tyre?new T.CylinderGeometry(.345,.345,w,12).rotateZ(PI/2):new T.BoxGeometry(w,h,d)
  geo.translate(x,y,z)
  const color=new T.Color(c),a=geo.attributes
  for(const j of geo.index.array){
   pos.push(a.position.getX(j),a.position.getY(j),a.position.getZ(j))
   normals.push(a.normal.getX(j),a.normal.getY(j),a.normal.getZ(j))
   colors.push(color.r,color.g,color.b)
  }
  geo.dispose()
 }
 part(0,.64,0,1.94,.76,4.24,paint)
 part(0,.35,0,1.97,.17,4.3,trim)
 part(0,1.19,tall?.36:.08,1.72,tall?.88:.52,tall?3.24:2.52,glass)
 part(0,tall?1.65:1.47,tall?.36:.08,1.78,.1,tall?3.28:2.54,paint)
 part(0,.76,2.13,1.92,.27,.04,trim)
 part(0,.59,2.16,.48,.15,.03,0xfff6cd)
 for(const side of [-1,1]){
  part(.86*side,1.2,.25,.04,tall?.88:.48,.11,trim)
  part(.71*side,.78,2.17,.46,.16,.06,0xff1337)
  part(.71*side,.8,-2.13,.42,.15,.05,0xffffff)
  part(.96*side,1.09,-.9,.27,.13,.18,paint)
  for(const z of [-1.38,1.38]){
   part(.9*side,.35,z,.23,0,0,trim,true)
   part(1.02*side,.35,z,.025,.33,.33,0xa2adbd)
  }
 }
 const geo=new T.BufferGeometry()
 for(const [key,data] of Object.entries({position:pos,color:colors,normal:normals}))geo.setAttribute(key,new T.Float32BufferAttribute(data,3))
 body.add(new T.Mesh(geo,new T.MeshLambertMaterial({vertexColors:true})))
 group.add(body);scene.add(group);group.visible=false
 const indicator=new T.Mesh(new T.BoxGeometry(.25,.18,.08),new T.MeshBasicMaterial({color:0xffc329}))
 indicator.visible=false;body.add(indicator)
 return {group,body,wheels:[],jets:[],lamps:[],indicator}
}
function startTraffic(){
 written=0;sampled=-1
 flow={laps:0,streak:0,best:0,until:0,serial:0,lives:3,passed:0,close:0,bonus:0,wall:0,n:0,tail:0,gap:1,seed:347+course*131+options.skill*7}
 fillTraffic()
}
function fillTraffic(){
 const f=flow,rand=()=>((f.seed=f.seed*16807%2147483647)/2147483647)
 while(f.tail<player.s+350&&(endless||f.tail<END-50)){
  const stage=Math.min(2,Math.floor((f.tail+f.laps*END)/1600))
  f.tail+=f.n===0?55:-Math.min(9,f.laps*3)+[99,84,72][options.skill]-stage*10+rand()*20
  const pair=f.n>1&&rand()<.24+stage*.16+options.skill*.09
  const gap=clamp(f.gap+(rand()<.5?-1:1),0,2)
  const blocked=[0,1,2].filter(i=>i!==gap)
  if(!pair)blocked.splice(rand()<.5?0:1,1)
  for(const lane of blocked){
   let car=trafficModels.find(c=>!c.used)
   if(!car){car=commuter(trafficModels.length);trafficModels.push(car)}
   car.used=true
   const change=!pair&&f.n>1&&rand()<.26+.09*options.skill
   const dir=lane===1?(rand()<.5?-1:1):1-lane
   pack.push({id:++f.serial,dir:change?dir:0,from:(lane-1)*4.22,s:f.tail+rand()*5,x:(lane-1)*4.22,yaw:0,v:16,phase:rand()*6,car,min:Infinity})
  }
  f.n++;f.gap=gap
 }
}
function loseLife(reason){
 hit();flow.streak=flow.until=0;flow.lives--
 notify(reason+'  −1 ♥',.95)
 if(!flow.lives)finishTraffic()
}
function trafficStep(dt){
 const p=player,f=flow
 if(endless&&p.s>=END){
  p.s-=END;f.tail-=END;f.laps++
  for(const r of pack)r.s-=END
  trackMarks.count=0;lastSkid=null
  notify('STRETCH '+(f.laps+1),1.2)
 }
 if(elapsed>f.until)f.streak=0
 if(abs(p.x)<5.45)f.wall=0
 // Traffic slows to a queue if the player stops for a long time.
 const speed=16*clamp((p.s+560-f.tail)/115,0,1)
 f.tail+=speed*dt
 for(let i=pack.length-1;i>=0;i--){
  const r=pack[i]
  r.v=Math.max(0,speed+2.1*cos(elapsed*.42+r.phase));r.s+=dt*r.v
  const dz=r.s-p.s
  if(r.dir&&dz<225){
   if(!r.signal)r.signal=elapsed
   const t=clamp((elapsed-r.signal-1.1)/1.25,0,1)
   r.x=r.from+r.dir*4.22*t*t*(3-2*t)
   r.yaw=r.dir*.12*sin(PI*t)
   if(t>=1)r.dir=0
  }
  const dx=abs(r.x-p.x)
  if(dz< -14||(!endless&&r.s>END+18)){
   r.car.used=r.car.group.visible=false;pack.splice(i,1);continue
  }
  if(abs(dz)<4.32){
   r.min=Math.min(r.min,dx)
   if(dx<2.1){
    if(!r.touch){
     r.touch=r.hit=true
     p.v*=.79
     loseLife('TRAFFIC')
     if(!f.lives)return
    }
    const side=p.x===r.x?(r.x>0?-1:1):Math.sign(p.x-r.x)
    if(abs(r.x+2.12*side)<5.83){
     p.x=r.x+2.12*side;p.lateral=side*2.5
    }else{p.s=r.s-4.33;p.v=Math.min(p.v,Math.max(0,r.v));p.lateral=-side*3}
   }
  }
  if(dx>2.35||abs(dz)>4.65)r.touch=false
  if(dz< -4.65&&!r.passed){
   r.passed=true
   if(!r.hit){
    f.passed++
    if(r.min<2.85){
     kick=elapsed+.23
     f.close++;f.streak=Math.min(5,f.streak+1);f.best=Math.max(f.best,f.streak);f.until=elapsed+5
     f.bonus+=100*f.streak;energy=Math.min(100,energy+10)
     popup('CLOSE PASS  +'+100*f.streak+'  •  +10 BOOST','#75efff')
    }
   }
  }
 }
 captureTraffic()
 fillTraffic()
 if(!endless&&p.s>=END)finishTraffic()
}
function turnSignals(r){
 const lamp=r.car.indicator
 lamp.visible=!!(r.dir&&r.signal&&Math.floor((elapsed-r.signal)*4)%2===0)
 if(lamp.visible)lamp.position.set(.86*r.dir,.78,2.22)
}
function metres(){return Math.floor(flow.laps*END+Math.min(player.s,END))}
function trafficScore(){return metres()+flow.passed*50+flow.bonus+(!endless&&player.s>=END?flow.lives*500:0)}
function trafficHud(){
 if(endless)$('remaining').textContent=(metres()/1000).toFixed(2)+' KM'
 const badge=$('combo')
 badge.hidden=!flow.streak
 if(flow.streak){
  badge.firstElementChild.textContent=flow.streak+'×  CLOSE PASS'
  badge.lastElementChild.style.transform='scaleX('+clamp((flow.until-elapsed)/5,0,1)+')'
 }
 $('rank').textContent='♥'.repeat(flow.lives)+'♡'.repeat(3-flow.lives)
 $('gap').textContent=flow.passed+' PASSED  ·  '+trafficScore().toLocaleString()+' PTS'
 $('rank').setAttribute('aria-label',flow.lives+' lives left')
}
function finishTraffic(){
 if(runSettled)return
 captureTraffic(true)
 const win=!endless&&flow.lives>0,cam=hand.active,score=trafficScore(),prev=record().points||0
 stopWheel()
 let saved=true
 if(score>prev)try{localStorage.setItem(storageKey(),JSON.stringify({points:score}))}catch{saved=false}
 const reward=win||endless&&metres()>=END?award(false):null
 runSettled=true
 beep(win?420:140,.5,win?990:42)
 const rows=[['Distance',metres()+' m'],['Clean passes',flow.passed],['Close calls',flow.close],['Top combo',flow.best+'×'],['Best',Math.max(prev,score)],['Time',format(elapsed)]]
 modal('finish',(endless?'ENDLESS  /  ':'TRAFFIC  /  ')+(win?'ROAD CLEAR':'OUT OF LIVES')+(score>prev?'  •  NEW BEST':''),score.toLocaleString()+' pts',
 '<main class="stats results">'+rows.map(([k,v])=>'<span>'+k+'<strong>'+v+'</strong></span>').join('')+'</main><p>'+(win?'Finish bonus  +'+flow.lives*500+' pts  ·  +'+reward.xp+' XP '+reward.messages.join(' · '):(reward?'+'+reward.xp+' XP  ·  ':'')+'Watch the amber indicators for lane changes.')+'</p>'+(saved?'':'Could not save this score.'),'Run again',()=>begin(cam),'Garage',garage)
 reviewTraffic()
}
// A straightened view of the next 130 metres, including cars alongside.
function laneRadar(){
 const x=l=>110+l*13.5
 map.save()
 map.fillStyle='#081229cf'
 map.beginPath();map.roundRect(14,7,192,287,19);map.fill()
 map.textAlign='center';map.fillStyle='#e8efff';map.font='bold 16px monospace'
 map.fillText('TRAFFIC   130 m',110,32)
 map.setLineDash([8,10]);map.lineWidth=2;map.strokeStyle='#a1b9dd85'
 for(const lane of [81,139]){
  map.beginPath();map.moveTo(lane,45);map.lineTo(lane,281);map.stroke()
 }
 map.setLineDash([])
 function marker(cx,y,color){
  map.fillStyle=color;map.beginPath();map.roundRect(cx-12,y-13,24,26,6);map.fill()
  map.fillStyle='#081229';map.fillRect(cx-9,y-6,18,6)
 }
 for(const r of pack){
  const gap=r.s-player.s
  if(gap>130||gap< -10)continue
  const danger=abs(r.x-player.x)<2.15&&gap<Math.max(10,(player.v-r.v)*1.3)
  marker(x(r.x),253-gap*1.48,danger?'#ff4e5a':'#ffb566')
 }
 marker(x(player.x),253,'#baff57')
 map.restore()
}
