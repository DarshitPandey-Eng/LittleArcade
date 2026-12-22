function starsUI(n){return '<span class="stars">'+'★'.repeat(n)+'<i>'+'★'.repeat(3-n)+'</i></span>'}
function setEvent(i){
 if(i>cleared()||i>=events.length)return
 endless=trafficMode=rushMode=false;current=i
 if(i>=0){solo=events[i][2]!=='rank';chooseRoute(events[i][1])}
 garage()
}
function tour(){
 const cards=events.map(([name,track,kind,_,goal],i)=>{
  const locked=i>cleared()
  return '<button class="event track'+track+'" data-event="'+i+'" '+(locked?'disabled':'')+'><small>0'+(i+1)+'　/　'+routes[track].name.toUpperCase()+'</small><strong>'+name+'</strong><span>'+goal+'</span><footer>'+(locked?'CLEAR ROUND '+i:starsUI(profile.stars[i])+'　↗')+'</footer></button>'
 }).join('')
 modal('tour','CHAMPIONSHIP　 /　 '+totalStars()+' OF 36 STARS','World Tour','<p>Earn one star to advance. Rounds 3, 6 and 9 unlock cars. Replay events to improve your rating.</p><main class="cards">'+cards+'</main>',cleared()===12?'Replay final':'Continue　↗',()=>setEvent(Math.min(cleared(),11)),'Free play',()=>setEvent(-1))
 for(const el of document.querySelectorAll('[data-event]'))el.onclick=()=>setEvent(Number(el.dataset.event))
}
$('tour').onclick=$('mission').onclick=tour
function driverCard(){
 const done=badges.filter(b=>b[2]()).length
 const stats=[['Races',profile.races],['Wins',profile.wins],['Peak',profile.peak+' km/h'],['Drift',(profile.drift/1000).toFixed(1)+' km']]
 const info='<p>'+profile.xp+' XP　 •　 '+(300-profile.xp%300)+' XP to next level　 •　 '+totalStars()+' stars</p><progress max="300" value="'+profile.xp%300+'"></progress><main class="stats">'+stats.map(([k,v])=>'<span>'+k+'<strong>'+v+'</strong></span>').join('')+'</main>'
 const daily='<button id="dailyRun">Daily course　 /　'+routes[dailyGoal()].name+'　'+(profile.daily===dayKey()?'✓ Complete':' +100 XP　 ↗')+'</button>'
 const cars='<p>'+[3,4,5].map(i=>fleet[i].name+' '+(available(i)?'✓':'· Round '+3*(i-2))).join('　 /　 ')+'</p>'
 const awards='<small>ACHIEVEMENTS　 '+done+' / '+badges.length+'</small><main class="badges">'+badges.map(([name,desc,test])=>'<span class="'+(test()?'earned':'')+'"><b>'+(test()?'◆ ':'◇ ')+name+'</b>'+desc+'</span>').join('')+'</main>'
 modal('driver','DRIVER PROFILE　 /　 '+cleared()+' ROUNDS CLEARED','Level '+level(),info+daily+cars+awards,'World Tour',tour,'Garage',garage)
 $('dailyRun').onclick=()=>{setEvent(-1);chooseRoute(dailyGoal())}
}
$('profile').onclick=driverCard
function workshop(){
 const angle=orbit;garage();orbit=angle
 $('selection').hidden=true;$('work').hidden=false
 const b=build(choice),f=fleet[choice],used=b.power+b.grip+b.brakes
 const paint=[0xff4417,0xffc02e,0xd9ff38,0x20e4ed,0x355dff,0xb080ff,0xfc3c94,0xf6f6ff,0x262734]
 function palette(key,title,list){
  return '<small>'+title+'</small><div class="swatches">'+list.map(col=>{
   const hex='#'+col.toString(16).padStart(6,'0')
   return '<button title="'+(col?hex:'No stripes')+'" aria-label="'+key+' '+(col?hex:'off')+'" data-style="'+key+'" data-color="'+col+'" style="background:'+(col?hex:'#131c28')+'" aria-pressed="'+(b[key]===col)+'">'+(col?'':'×')+'</button>'
  }).join('')+'</div>'
 }
 const mods=[['power','Engine',f.top+' km/h'],['grip','Tyres',Math.round(100*f.grip)+'% grip'],['brakes','Brakes',f.braking+' m/s²']]
 $('work').innerHTML='<small>WORKSHOP　 /　 '+f.name.toUpperCase()+'</small><h2>Make it yours.</h2>'+palette('paint','BODY',paint)+'<div class="finishes"><main>'+palette('rim','WHEELS',[0xb3bfd0,0xe1aa44,0x1b1c22,0xf2faff])+'</main><main>'+palette('stripe','STRIPES',[0,0x151623,0xfffdf0,0xfce93d])+'</main></div><button id="wing">Rear wing　'+(b.wing?'ON':'OFF')+'</button><small>UPGRADES　 '+(budget()-used)+' / '+budget()+' POINTS FREE</small>'+mods.map(([k,n,v])=>'<div class="upgrade"><span>'+n+'<small>'+v+'</small></span><button data-mod="'+k+'" data-delta="-1" '+(!b[k]?'disabled':'')+'>−</button><b>'+b[k]+'/3</b><button data-mod="'+k+'" data-delta="1" '+(b[k]===3||used>=budget()?'disabled':'')+'>+</button></div>').join('')+'<p>'+(budget()===6?'All points earned. Redistribute any time.':'Earn one point per level up to level 7. Each car has its own allocation.')+'</p><button class="lime" id="done">Back to garage　↗</button>'
 $('done').onclick=garage
 $('wing').onclick=()=>{b.wing=!b.wing;workshop()}
 for(const el of document.querySelectorAll('[data-style]'))el.onclick=()=>{b[el.dataset.style]=Number(el.dataset.color);workshop()}
 for(const el of document.querySelectorAll('[data-mod]'))el.onclick=()=>{b[el.dataset.mod]+=Number(el.dataset.delta);workshop()}
}
$('shop').onclick=workshop
function showResults(reward,saved,pb,cam){
 const {stars,xp,messages}=reward
 const i=current,next=i>=0&&i<11&&stars>0
 const headline=i>=0?(stars?(i===11?'Champion!':'Round clear'):'Try again'):solo?(pb?'New best!':'Run complete'):rank===1?'Victory!':'Place '+rank+' / 6'
 const objective=i<0?'':'<header class="rating">'+starsUI(stars)+'<small>'+events[i][4]+'</small></header>'
 const stats=[['Time',format(elapsed)],['Previous best',format(oldBest)],['Peak',peak+' km/h'],['Drift',Math.floor(driftMeters)+' m'],['Hits',penalty],['Position',solo?'Solo':rank+' / 6']]
 const score='<main class="stats results">'+stats.map(([k,v])=>'<span>'+k+'<strong>'+v+'</strong></span>').join('')+'</main>'
 const rivalsList=solo?'':'<details><summary>Rival results</summary>'+pack.slice().sort((a,b)=>a.finished&&b.finished?a.time-b.time:b.s-a.s).map(r=>'<div>'+r.driver.name+' · '+r.driver.style+' <b>'+(r.time?format(r.time):Math.round(END-r.s)+' m left')+'</b></div>').join('')+'</details>'
 const bonus=(!solo?'<p>Clean passes '+skills.passes+'　•　Draft '+skills.draftTime.toFixed(1)+' s</p>':'')+'<div><b>+ '+xp+' XP</b><b>LEVEL '+level()+'</b></div><progress value="'+profile.xp%300+'" max="300"></progress>'+messages.map(m=>'<p class="unlocked">'+m+'</p>').join('')
 modal('finish',fleet[choice].name.toUpperCase()+'　 /　 '+(i>=0?events[i][0]:(solo?'TIME ATTACK':'RIVAL SPRINT')),headline,objective+score+bonus+rivalsList+(saved?'':'Record storage unavailable.'),next?'Next round　↗':'Race again',next?()=>setEvent(i+1):()=>begin(cam),'Garage',garage)
 if((stars||(!solo&&rank===1)||solo&&pb&&i<0)&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
  const shower=document.createElement('aside')
  shower.className='confetti'
  for(let j=0;j<54;j++){
   const chip=document.createElement('i')
   chip.style.cssText='left:'+Math.random()*100+'%;background:'+['var(--lime)','#fff','#f9785a','#52edfa'][j%4]+';animation-delay:'+Math.random()*.48+'s;animation-duration:'+(1.35+Math.random()*.85)+'s'
   shower.append(chip)
  }
  $('veil').append(shower);setTimeout(()=>shower.remove(),2900)
 }
}
