// One local driver profile. Records and replays are stored separately.
const events=[
 ['First light',0,'finish',[1,100,81],'Complete the course'],
 ['Street lights',1,'time',[110,92,77],'Finish within 1:50'],
 ['Snow line',2,'rank',[5,3,1],'Finish fifth or better'],
 ['Sideways',0,'drift',[100,300,600],'Drift for 100 m'],
 ['Clean sweep',1,'hits',[8,4,0],'Finish with 8 hits or fewer'],
 ['Thin air',2,'time',[102,88,76],'Finish within 1:42'],
 ['Breakaway',0,'rank',[3,2,1],'Take a podium spot'],
 ['Midnight rush',1,'speed',[255,280,310],'Reach 255 km/h'],
 ['Crown run',2,'rank',[1,1,1],'Win the alpine sprint'],
 ['Dust trail',3,'time',[99,83,72],'Finish within 1:39'],
 ['Petal slide',4,'drift',[160,380,680],'Drift for 160 m'],
 ['Last ember',5,'rank',[1,1,1],'Win the final sprint']
]
const saveKey='sunshift4.driver'
const profile={xp:0,races:0,wins:0,drift:0,peak:0,clean:0,improved:0,stars:Array(9).fill(0),cars:{},used:[],daily:'',choice:0}
let durable=true
try{Object.assign(profile,JSON.parse(localStorage.getItem(saveKey))||{})}catch{durable=false}
profile.version=5
while(profile.stars.length<events.length)profile.stars.push(0)
const totalStars=()=>profile.stars.reduce((a,b)=>a+b,0)
const cleared=()=>profile.stars.filter(Boolean).length
const level=()=>1+Math.floor(profile.xp/300)
const budget=()=>Math.min(6,level()-1)
const available=i=>i<3||i>=6||cleared()>=(i-2)*3
function saveDriver(){
 try{localStorage.setItem(saveKey,JSON.stringify(profile));durable=true}catch{durable=false}
 $('saveWarning').hidden=durable
}
function build(i){
 return profile.cars[i]??={paint:fleet[i].paint,rim:0xb3bfd0,wing:true,stripe:0,power:0,grip:0,brakes:0}
}
const baseFleet=fleet.map(c=>({...c}))
function tune(i){
 const f=fleet[i],base=baseFleet[i],b=build(i)
 f.top=base.top+6*b.power;f.acc=base.acc+.42*b.power
 f.grip=base.grip+.062*b.grip;f.braking=30+3*b.brakes
 const car=models[i]
 car.painted.color.setHex(b.paint)
 car.spokes.color.setHex(b.rim)
 car.wing.forEach(m=>m.visible=b.wing)
 car.decals.forEach(m=>{m.visible=!!b.stripe;m.material.color.setHex(b.stripe)})
}
const badges=[
 ['Ignition','Finish your first race',()=>profile.races>0],
 ['Podium ace','Win a sprint',()=>profile.wins>0],
 ['Untouched','Finish with zero contacts',()=>profile.clean>0],
 ['Overdrive','Reach 300 km/h',()=>profile.peak>=300],
 ['Slide school','Drift 1 km across races',()=>profile.drift>=1000],
 ['Personal rival','Improve a previous best',()=>profile.improved>0],
 ['Three keys','Finish in three different cars',()=>profile.used.length>=3],
 ['Rising star','Earn nine career stars',()=>totalStars()>=9],
 ['Veteran','Reach driver level 5',()=>level()>=5],
 ['World champion','Win Crown Run',()=>profile.stars[8]>0],
 ['Full house','Race six different cars',()=>profile.used.length>=6],
 ['Golden season','Earn 27 stars',()=>totalStars()>=27]
]
const dailyGoal=()=>Math.floor(Date.now()/86400000)%6
const dayKey=()=>new Date().toISOString().slice(0,10)
let current=-1,peak=0,runSettled=false
function scoreEvent(i){
 const [, ,kind,limits]=events[i]
 if(i===0)return 1+Number(elapsed<=100)+Number(elapsed<=81)
 if(i===8||i===11)return rank===1?1+Number(penalty<=6)+Number(penalty===0):0
 const metric={rank,time:elapsed,hits:penalty,speed:peak,drift:driftMeters}[kind]
 return limits.filter(x=>['speed','drift'].includes(kind)?metric>=x:metric<=x).length
}
function starText(i){
 if(i===0)return 'Finish · 1:40 · 1:21'
 if(i===8||i===11)return 'Win · win with ≤6 hits · win clean'
 const [, ,kind,limits]=events[i]
 return limits.map(x=>kind==='time'?format(x):kind==='rank'?'P'+x:kind==='drift'?x+' m':kind==='hits'?x+' hits':x+' km/h').join(' · ')
}
function award(pb){
 if(runSettled)return null
 runSettled=true
 const before=badges.map(b=>b[2]()),oldLevel=level(),oldCount=cleared()
 const stars=current<0?0:scoreEvent(current)
 const fresh=current<0?0:Math.max(0,stars-profile.stars[current])
 if(fresh)profile.stars[current]=stars
 profile.races++;profile.drift+=driftMeters;profile.peak=Math.max(profile.peak,peak)
 if(!profile.used.includes(choice))profile.used.push(choice)
 if(!penalty)profile.clean++
 if(pb&&Number.isFinite(oldBest))profile.improved++
 const won=!solo&&rank===1
 if(won)profile.wins++
 const daily=course===dailyGoal()&&profile.daily!==dayKey()
 if(daily)profile.daily=dayKey()
 const xp=100+fresh*70+Number(won)*60+Number(!penalty)*40+Number(daily)*100
 profile.xp+=xp
 const messages=[]
 if(daily)messages.push('Daily course +100 XP')
 if(level()>oldLevel)messages.push('Level '+level()+(oldLevel<7?' · tuning point earned':''))
 if(oldCount<cleared()&&cleared()<=9&&cleared()%3===0)messages.push('Unlocked '+fleet[2+cleared()/3].name)
 badges.forEach(([name,_,test],i)=>{if(!before[i]&&test())messages.push('◆ '+name)})
 saveDriver()
 return {stars,xp,messages}
}
