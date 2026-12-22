const pad={turn:0,gas:0,brake:0,boost:false,drift:false,start:false}
function pollPad(){
 if(hand.active||!['run','paused'].includes(mode))return
 let controller
 try{controller=Array.from(navigator.getGamepads?.()||[]).find(g=>g?.connected&&g.mapping==='standard')}catch{}
 const stick=controller?.axes[0]||0,press=i=>controller?.buttons[i]?.value||0
 pad.turn=Math.sign(stick)*clamp((abs(stick)-.12)/.88,0,1)
 pad.gas=press(7);pad.brake=press(6);pad.boost=press(0)>.5;pad.drift=press(2)>.5
 const start=press(9)>.5
 if(start&&!pad.start){if(mode==='run')pause();else resume()}
 pad.start=start
}
const rushLayer=$('rushFX'),pen=rushLayer.getContext('2d')
let kick=0,surge=0,sweep=0,lastRush=0,touchTurn=0,steerPointer=null
function speedView(dt){
 const effect=options.motion/2,speed=clamp((player.v-27)/58,0,1)
 surge=lerp(surge,boosting?1:0,1-Math.exp(-dt*8))
 const amount=effect*clamp(speed*speed*.8+surge*.78,0,1)
 if(!amount&&!lastRush)return
 lastRush=amount
 const w=Math.min(1280,innerWidth),h=Math.round(w*innerHeight/innerWidth)
 if(rushLayer.width!==w||rushLayer.height!==h){rushLayer.width=w;rushLayer.height=h}
 pen.clearRect(0,0,w,h)
 if(amount<.01)return
 sweep+=dt*(.52+speed+surge*.7)
 const cx=w*(.5+.058*steering),cy=h*.43
 pen.save();pen.translate(cx,cy)
 const glow=pen.createRadialGradient(0,0,w*.26,0,0,w*.65)
 glow.addColorStop(0,'rgba(0,0,0,0)')
 glow.addColorStop(1,surge>.3?'rgba(51,211,255,.46)':'rgba(8,12,29,.42)')
 pen.globalAlpha=amount;pen.fillStyle=glow;pen.fillRect(-cx,-cy,w,h)
 for(let i=0;i<(quality===0?38:74);i++){
  const a=i*2.39996,t=(i*.61803+sweep*(.9+(i%9)*.04))%1
  const x=cos(a)*w*.54,y=sin(a)*h*.62
  const f=.57+t*t*.8,l=.014+amount*(.045+.135*t)
  pen.globalAlpha=amount*sin(PI*t)*(.23+.3*(i%4)/3)
  pen.strokeStyle=surge>.35&&i%2?'#69eeff':'#fffcf1'
  pen.lineWidth=.65+t*1.95;pen.beginPath();pen.moveTo(x*f,y*f);pen.lineTo(x*(f+l),y*(f+l));pen.stroke()
 }
 pen.restore()
}
function carPicker(){
 const cards=fleet.map((f,i)=>{
  const free=available(i),col=build(i).paint.toString(16).padStart(6,'0')
  return '<button data-car="'+i+'" '+(free?'':'disabled')+' class="'+(choice===i?'selected':'')+'"><i style="background:#'+col+'"></i><b>'+f.name+'</b><small>'+(free?drives[i]+' · '+(baseFleet[i].top+6*build(i).power)+' km/h':'Round '+3*(i-2))+'</small></button>'
 }).join('')
 modal('driver','GARAGE   /   '+fleet.filter((_,i)=>available(i)).length+' OF '+fleet.length,'Select car','<main class="lineup">'+cards+'</main>','Drive now',()=>begin(false),'Back',garage)
 for(const b of document.querySelectorAll('[data-car]'))b.onclick=()=>{const i=Number(b.dataset.car);if(available(i)){choice=i;garage()}}
}
$('picker').onclick=carPicker
function clearTouch(){
 touchTurn=0;steerPointer=null
 for(const button of document.querySelectorAll('[data-key]'))button.classList.remove('held')
}
function installTouch(){
 const buttons=[...document.querySelectorAll('[data-key]')]
 const arrows=buttons.slice(0,2)
 for(const b of buttons){
  const steer=arrows.includes(b)
  const move=e=>{
   if(e.pointerId!==steerPointer)return
   const left=arrows[0].getBoundingClientRect().left,right=arrows[1].getBoundingClientRect().right
   const x=(2*e.clientX-left-right)/(right-left)
   touchTurn=clamp(Math.sign(x)*Math.max(0,abs(x)-.06)*1.68,-1,1)
   arrows.forEach((v,i)=>v.classList.toggle('held',i?touchTurn>0:touchTurn<0))
  }
  b.onpointerdown=e=>{
   e.preventDefault();b.setPointerCapture(e.pointerId)
   if(steer){steerPointer=e.pointerId;move(e)}
   else{keys[b.dataset.key]=true;b.classList.add('held')}
  }
  b.onpointermove=e=>{if(steer)move(e)}
  b.onlostpointercapture=b.onpointercancel=b.onpointerup=e=>{
   if(steer){
    if(e.pointerId!==steerPointer)return
    steerPointer=null;touchTurn=0;arrows.forEach(v=>v.classList.remove('held'))
   }else{keys[b.dataset.key]=false;b.classList.remove('held')}
  }
  b.oncontextmenu=e=>e.preventDefault()
 }
}
