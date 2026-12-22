// Gate placements are stable for each course so different runs are comparable.
let skills
function startSkills(saved){
 skills={points:0,chain:0,bestChain:0,collected:0,bonus:0,index:0,prev:saved.points||0,passes:0,draftTime:0,drafting:false,ghostIndex:0,flash:0,
 gates:Array.from({length:24},(_,i)=>{
  const s=140+i*200,side=sin((i+1)*1.91+course*.85)>0?1:-1
  const gold={s,x:side*3.3,half:1.75,gold:true},blue={s,x:-side*2.75,half:2.4,gold:false}
  return i%4===2?[{...gold,x:side*2.4}]:i%4===3?[{...blue,x:-side*2.25}]:[gold,blue]
 })}
 $('feedback').textContent=''
}
function popup(text,color){
 $('feedback').textContent=text;$('feedback').style.color=color;skills.flash=elapsed+1.25
}
function skillStep(dt){
 const h=skills,p=player
 if(rushMode){
  const gates=h.gates[h.index]
  if(!gates||p.s<gates[0].s)return
  h.index++
  const chosen=gates.find(g=>abs(g.x-p.x)<=g.half)
  if(!chosen){h.chain=0;popup('MISSED','#ff987c');return}
  h.chain++;h.collected++;h.bestChain=Math.max(h.bestChain,h.chain)
  const mult=Math.min(3,1+Math.floor((h.chain-1)/3))
  const bonus=drifting?150:boosting?100:0
  const value=((chosen.gold?350:150)+bonus)*mult
  h.points+=value;h.bonus+=bonus*mult
  if(!chosen.gold)energy=Math.min(100,energy+35)
  popup((drifting?'DRIFT':boosting?'BOOST':chosen.gold?'GOLD':'CHARGE')+'  +'+value+'   ×'+mult,chosen.gold?'#ffdc65':'#4bfaff')
  beep(370+mult*100,.19,750+mult*120)
 }else if(!solo){
  h.drafting=false
  for(const r of pack){
   const gap=r.s-p.s,side=abs(p.x-r.x)
   if(!r.finished&&gap>6&&gap<22&&side<1.6&&p.v>23&&!braking){
    h.drafting=true
   }
   if(!r.passed&&gap< -4.5){
    r.passed=true
    if(!damage&&!r.contact){
     h.passes++;energy=Math.min(100,energy+12)
     popup('CLEAN PASS  +12 BOOST','#8ffff2');beep(420,.18,850)
    }
   }
   if(damage>0&&abs(gap)<6&&side<2.6)r.contact=true
  }
  if(h.drafting){h.draftTime+=dt;energy=Math.min(100,energy+dt*9)}
 }else{
  while(h.ghostIndex<ghost.length&&ghost[h.ghostIndex][0]<p.s)h.ghostIndex++
 }
}
function skillsHud(){
 const h=skills
 $('feedback').style.opacity=clamp((h.flash-elapsed)*4,0,1)
 $('gasState').textContent=braking?'BRAKE':throttle>.2?'GAS':options.manual?'COAST':'AUTO'
 $('brakeBar').style.width=Math.round(player.pressure*100)+'%'
 $('warning').hidden=!player.autoStop&&!player.alert
 $('warning').textContent=player.autoStop?'AUTO BRAKE':'CAR AHEAD'
 $('gasBar').style.width=(100*throttle)+'%'
 if(rushMode){
  $('rank').textContent=h.points.toLocaleString()
  $('gap').textContent=h.collected+'/24　CHAIN '+h.chain
  const upcoming=h.gates[h.index]
  $('goal').hidden=false
  $('goal').textContent=upcoming?'Gate '+(h.index+1)+'  •  '+Math.max(0,Math.ceil(upcoming[0].s-player.s))+' m　'+upcoming.slice().sort((a,b)=>a.x-b.x).map(g=>(g.x<0?'← ':'')+(g.gold?'350':'⚡')+(g.x>0?' →':'')).join('  '):'Finish the run'
 }else if(!solo&&h.drafting)$('gap').textContent='SLIPSTREAM  +BOOST'
 else if(solo&&ghost.length&&h.ghostIndex<ghost.length&&elapsed>1){
  const split=elapsed-h.ghostIndex/12
  $('gap').textContent='GHOST '+(split>0?'+':'')+split.toFixed(1)+' s'
 }
 if(count<=0&&player.v<.7&&options.manual&&throttle<.1)$('notice').textContent=hand.active&&!options.hybrid?(options.scheme===1?'MOVE CLOSER FOR GAS':options.scheme===0?'RELEASE BRAKE':'GRIP FOR GAS'):$('touch').hidden?'HOLD W OR ↑':'HOLD GAS'
}
function finishRush(){
 const h=skills,pb=h.points>h.prev
 let stored=true
 if(pb)try{localStorage.setItem(storageKey(),JSON.stringify({points:h.points}))}catch{stored=false}
 const cam=hand.active;stopWheel()
 const medal=h.points>=13800?'Gold':h.points>=8500?'Silver':h.points>=4000?'Bronze':'Practice'
 const reward=award(pb&&h.prev>0)
 if(!reward)return
 const next=[4000,8500,13800].find(v=>v>h.points)
 beep(360,.68,1220)
 const stats=[['Gates',h.collected+'/24'],['Best chain',h.bestChain],['Trick points',h.bonus],['Time',format(elapsed)],['Prior best',h.prev],['XP','+'+reward.xp]]
 const breakdown=stats.map(([k,v])=>'<span>'+k+'<strong>'+v+'</strong></span>').join('')
 const target=next?(next-h.points).toLocaleString()+' points to the next medal.':'Gold medal earned!'
 const tip=h.collected<16?'Use the wider cyan gates to keep your chain alive.':'Drift through a gate for 150 extra points before the multiplier.'
 modal('finish','GATE RUSH　 /　 '+medal.toUpperCase()+(pb?'　 /　 NEW BEST':''),h.points.toLocaleString()+' pts','<main class="stats results">'+breakdown+'</main><p><b>'+target+'</b> '+tip+'</p>'+reward.messages.join(' · ')+(stored?'':' Score could not be saved.'),'Run again',()=>begin(cam),'Garage',garage)
}
