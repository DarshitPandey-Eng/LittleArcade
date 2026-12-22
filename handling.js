// One input format for touch, keys, steering-only camera and full gestures.
function controlsForTick(){
 const axis=Number(!!(keys.KeyD||keys.ArrowRight))-Number(!!(keys.KeyA||keys.ArrowLeft))||touchTurn||(!hand.active?pad.turn:0)
 const wheel=hand.active&&!axis,gestures=hand.active&&!options.hybrid
 const boost=!!(keys.KeyB||keys.ShiftLeft||keys.ShiftRight||!hand.active&&pad.boost||gestures&&hand.boost)
 const brake=!!(keys.KeyS||keys.ArrowDown||!hand.active&&pad.brake>.06||hand.active&&hand.brake)
 const manualPower=keys.KeyW||keys.ArrowUp
 const power=manualPower?1:gestures?hand.power:options.manual&&!hand.active?pad.gas:Number(!options.manual)
 return {brakePower:!hand.active&&!keys.KeyS&&!keys.ArrowDown?pad.brake:1,turn:axis||(wheel?hand.axis:0),wheel,boost,brake,
  drift:!!(keys.Space||!hand.active&&pad.drift||gestures&&!boost&&options.autoDrift&&hand.hard&&(options.scheme!==1||brake)),
  gas:power}
}
const drives=['AWD','FWD','RWD','RWD','AWD','RWD','RWD','AWD','RWD','AWD','FWD','RWD']
function driveTick(p,f,cmd,dt){
 const type=drives[choice],rear=type==='RWD',front=type==='FWD'
 const speed=clamp(p.v/86,0,1),k=bend(p.s)
 const assist=options.assist*.01
 const lane=clamp(Math.round(p.x/4.22),-1,1)*4.22
 const nudge=options.lanes&&abs(cmd.turn)<.04&&p.v>8?clamp((lane-p.x)*.12-p.lateral*.04,-.15,.15):0
 const centre=nudge+clamp(p.v*p.v*k*.007,-.3,.3)*(1-abs(cmd.turn))*assist
 // A quick tap trims the line. Hold for full lock. Reverse immediately to catch a slide.
 const direction=Math.sign(cmd.turn)
 if(p.direction!==direction){p.direction=direction;p.held=0}
 p.held=(p.held||0)+dt
 const keyTurn=cmd.wheel||touchTurn||pad.turn||!direction?cmd.turn:cmd.turn*lerp([.38,.52,.78][options.response],1,clamp(p.held/[.26,.165,.09][options.response],0,1))
 const target=clamp(keyTurn+centre,-1,1)
 const quick=abs(target-steering)>.18||target*steering<0
 const rate=cmd.wheel?(quick?69:29)*(1-.12*speed):(target*steering<0?24:!cmd.turn?19:[10,14,19][options.response])*(1-.2*speed)
 steering=lerp(steering,target,1-Math.exp(-dt*rate))
 let danger=Infinity
 if(options.warnings||options.emergency){
  for(const r of pack){
   const dz=r.s-p.s,closing=p.v-r.v
   if(!r.finished&&dz>0&&closing>2&&abs(r.x-p.x)<2.05)danger=Math.min(danger,(dz-4.4)/closing)
  }
 }
 p.alert=options.warnings&&danger<1.15
 p.autoStop=options.emergency&&danger<.65&&abs(cmd.turn)<.38
 braking=cmd.brake||p.autoStop
 const pressure=p.autoStop?1:braking?(cmd.brakePower??1):0
 p.pressure+=clamp(pressure-p.pressure,-dt*8,dt*4.6)
 drifting=cmd.drift&&abs(steering)>.19&&p.v>20&&!p.autoStop&&(!braking||cmd.wheel&&options.scheme===1)
 if(energy<.3)depleted=true
 if(energy>=12)depleted=false
 boosting=cmd.boost&&!depleted&&energy>.1&&!braking&&!drifting
 if(drifting)driftMeters+=p.v*dt
 energy=clamp(energy+dt*(boosting?-29:drifting?25:3.2),0,100)
 const top=f.top/3.6,grade=height(p.s+.5)-height(p.s-.5)
 const corner=options.corner&&cmd.wheel&&!boosting&&p.v>34?clamp((abs(steering)-.58)*2.15,0,.9):0
 const gas=boosting?1:cmd.gas*(1-corner)
 throttle=braking?0:lerp(throttle,Number(gas),1-Math.exp(-dt*(gas?9:21)))
 const launch=type==='AWD'?1+.06*(1-speed):1
 const draft=skills.drafting?1.045:1
 const drive=throttle*f.acc*launch*(1-(p.v/(top*draft))**2)-(1-throttle)*(3+p.v*.075)-grade*9.8
 const brakeForce=f.braking*route().grip*p.pressure
 const rolling=(drifting?4:0)+(abs(p.x)>5.3?Math.min(15,p.v*.38):0)
 p.v=clamp(p.v+dt*((braking?0:drive+(boosting?20:0))-brakeForce-rolling),0,top+18)
 const counter=p.lateral*steering<0
 const grip=f.grip*route().grip*(drifting?(rear?.61:.73):1)*(1-.14*p.pressure)*(counter&&options.recovery?1+.22*assist:1)
 const slip=clamp(p.v*p.v*k,-50,50)
 const aim=steering*Math.min(13,p.v*.65)*(1.18-speed*(front?.41:.34))*(drifting?1.19:1)
 const limit=47*grip
 const demand=(aim-p.lateral)*(cmd.wheel&&quick?7.9:5.4)*grip
 const force=limit*Math.tanh(demand/limit)
 p.lateral=clamp(p.lateral+(force-slip*(drifting?.65:.45))*dt,-16,16)
 p.x+=p.lateral*dt
 const yaw=clamp(p.lateral/(14+p.v),-.22,.22)+steering*(drifting?(rear?.35:.26):.058)
 p.yaw=lerp(p.yaw,yaw,dt*(counter?12:9))
}
let frameMean=1/60,diagnosticAt=-1
function measureFrame(dt){if(dt>0)frameMean=lerp(frameMean,dt,.08)}
function diagnostics(){
 if(!options.metrics||elapsed>=diagnosticAt&&elapsed-diagnosticAt<.25)return
 diagnosticAt=elapsed
 $('diag').textContent=Math.round(1/frameMean)+' FPS   /   '+Math.round((quality===2?1:scale)*100)+'% RENDER'+(hand.active?'   /   '+Math.round(lag)+' ms AI':'')
}
