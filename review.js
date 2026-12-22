// A bounded ring of positions only. No images or hand landmarks are retained.
const recent=new Array(181)
let written=0,sampled=-1
function captureTraffic(force=false){
 if(!force&&elapsed-sampled<1/15-.00001)return
 sampled=elapsed
 const cars=[]
 for(const r of pack)if(r.s-player.s<38&&r.s-player.s>-12)cars.push([r.x,r.s-player.s,r.touch])
 recent[written++%recent.length]={at:elapsed,x:player.x,speed:Math.round(player.v*3.6),lives:flow.lives,cars}
}
function reviewTraffic(){
 const data=Array.from({length:Math.min(written,recent.length)},(_,i)=>recent[(Math.max(0,written-recent.length)+i)%recent.length])
 if(data.length<2)return
 const details=document.createElement('details')
 details.id='review'
 details.innerHTML='<summary>Review the last '+Math.ceil(data.at(-1).at-data[0].at)+' seconds</summary><canvas width="560" height="290"></canvas><button>Play</button><input type="range" aria-label="Replay position" min="0" max="'+(data.length-1)+'" value="'+(data.length-1)+'">'
 $('copy').append(details)
 const c=details.querySelector('canvas').getContext('2d'),slider=details.querySelector('input'),btn=details.querySelector('button')
 let frame=0
 function draw(){
  const f=data[+slider.value]
  c.fillStyle='#0a1629';c.fillRect(0,0,560,290)
  c.fillStyle='#253349';c.fillRect(22,0,272,290)
  c.fillStyle='#8794aa'
  for(let x of [112,202])for(let y=-22+(f.at*115)%32;y<290;y+=32)c.fillRect(x,y,2,16)
  function car(x,gap,color){
   const left=158+21.4*x-20,top=208-gap*10-21
   c.fillStyle=color;c.beginPath();c.roundRect(left,top,40,42,7);c.fill()
   c.fillStyle='#102034';c.fillRect(left+5,top+8,30,10)
  }
  for(const [x,z,hit] of f.cars)car(x,z,hit?'#ff5268':'#ffb664')
  car(f.x,0,'#beff61')
  c.fillStyle='#93adcc';c.font='bold 18px monospace';c.fillText('RUN REVIEW',324,54)
  c.fillStyle='#fff';c.font='bold 29px monospace';c.fillText(f.speed+' km/h',324,112)
  c.fillStyle='#ff687a';c.fillText('♥'.repeat(f.lives)+'♡'.repeat(3-f.lives),324,162)
  c.fillStyle='#bbcde0';c.font='20px monospace';c.fillText(format(f.at),324,237)
 }
 function stop(){cancelAnimationFrame(frame);frame=0;btn.textContent='Play'}
 btn.onclick=()=>{
  if(frame){stop();return}
  if(+slider.value===data.length-1)slider.value=0
  const start=performance.now(),base=data[+slider.value].at
  btn.textContent='Pause'
  function run(now){
   if(!details.isConnected||!details.open||mode!=='finish'){stop();return}
   while(data[+slider.value+1]?.at<=base+(now-start)/1000)slider.stepUp()
   draw()
   if(+slider.value===data.length-1)stop()
   else frame=requestAnimationFrame(run)
  }
  frame=requestAnimationFrame(run)
 }
 slider.oninput=()=>{stop();draw()}
 details.ontoggle=()=>{if(!details.open)stop();else{draw();details.scrollIntoView({block:'nearest'})}}
}
