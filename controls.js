const options={motion:matchMedia("(prefers-reduced-motion: reduce)").matches?0:2,response:1,scheme:0,skipLearn:false,autoDrift:false,lanes:false,warnings:true,emergency:false,corner:true,recovery:true,gasHand:0,hybrid:false,metrics:false,assist:40,grip:1,trigger:0,manual:true,skill:1,quality:1,hands:2,sensitivity:100,deadzone:3,swap:false,predict:true,range:36}
try{const saved=JSON.parse(localStorage.getItem('sunshift4.prefs'))||{};for(const k of Object.keys(options))if(typeof saved[k]===typeof options[k])options[k]=saved[k]}catch{}
options.hands=options.scheme===3?1:2
function applySettings(){
 options.hands=options.scheme===3?1:2
 quality=options.quality;resize()
 try{localStorage.setItem('sunshift4.prefs',JSON.stringify(options))}catch{}
}
function field(key,label,choices,min,max,suffix){
 const control=choices?'<select id="opt'+key+'">'+choices.map(([value,name])=>'<option value="'+value+'" '+(options[key]===value?'selected':'')+'>'+name+'</option>').join('')+'</select>':'<input type="range" min="'+min+'" max="'+max+'" id="opt'+key+'" value="'+options[key]+'"><output id="val'+key+'">'+options[key]+suffix+'</output>'
 return '<label>'+label+control+'</label>'
}
function preferences(){
 const toggle=(key,label)=>field(key,label,[[true,'On'],[false,'Off']])
 const group=(title,body)=>'<details class="adjust"><summary>'+title+'</summary>'+body+'</details>'
 const form=field('scheme','AI Wheel',wheelNames.map((s,i)=>[i,s]))+'<p id="schemeHint"></p>'+
 field('hybrid','Camera pedals',[[false,'Use preset'],[true,'Keys or touch']])+
 field('manual','Keys / touch throttle',[[true,'Manual'],[false,'Automatic']])+
 group('Driving and speed',field('response','Key response',[[0,'Smooth'],[1,'Balanced'],[2,'Quick']])+field('motion','Speed effects',[[0,'Off'],[1,'Subtle'],[2,'Full']]))+
 group('Steering and gestures',field('range','Full turn',null,20,55,'°')+field('sensitivity','Sensitivity',null,55,150,'%')+field('deadzone','Dead zone',null,0,10,'°')+toggle('predict','Motion prediction')+
 field('gasHand','Classic throttle hand',[[0,'Either'],[1,'Left'],[2,'Right']])+field('grip','Gesture detection',[[0,'Forgiving'],[1,'Normal'],[2,'Precise']])+field('trigger','Boost gesture',[[0,'Preset'],[1,'Thumb out'],[2,'Pinch'],[3,'Either']])+field('swap','Open palm',[[false,'Brake'],[true,'Boost']]))+
 group('Driver assists',field('assist','Bend assist',null,0,100,'%')+toggle('lanes','Lane centring')+toggle('warnings','Collision warnings')+toggle('emergency','Emergency braking')+toggle('corner','Corner speed')+toggle('recovery','Slide recovery')+toggle('autoDrift','Camera auto drift'))+
 group('Race and display',field('skill','Rivals',[[0,'Club'],[1,'Pro'],[2,'Expert']])+field('quality','Graphics',[[0,'Performance'],[1,'Balanced'],[2,'High']])+toggle('metrics','Performance display'))
 modal('settings','DRIVER SETUP','Settings',form+'<p>Choose Try gestures in the garage to practise or personalise steering.</p>','Save',()=>{
  for(const key of Object.keys(options)){
   if(!$('opt'+key))continue;const value=$('opt'+key).value
   options[key]=typeof options[key]==='boolean'?value==='true':Number(value)
  }
  applySettings();garage()
 },'Cancel',garage)
 const explain=()=>{$('schemeHint').textContent=['Automatic gas. Open either palm to brake. Extend a thumb to boost.','Move both hands closer for gas, back to coast. Open either palm to brake.','Grip for gas. Open both palms to brake. Pinch to boost.','Steer sideways. Make a fist for gas, open to brake and extend your thumb to boost.'][Number($('optscheme').value)]}
 $('optscheme').onchange=explain;explain()
 for(const key of ['range','sensitivity','deadzone','assist'])$('opt'+key).oninput=e=>$('val'+key).textContent=e.target.value+(['assist','sensitivity'].includes(key)?'%':'°')
}
$('settings').onclick=preferences
const tabs=[...$('routeTabs').children]
function chooseRoute(i){
 if(i!==course){course=i;rebuild()}
 const r=route()
 document.documentElement.style.setProperty('--lime',r.color)
 $('conditions').textContent='0'+(course+1)+' / 06　 •　'+r.label+'　 •　4.80 KM'
 const [one,two]=r.name.toUpperCase().split(' ')
 $('destination').innerHTML=one+'<br><em>'+two+'</em>'
 tabs.forEach((b,j)=>{b.classList.toggle('selected',i===j);b.setAttribute('aria-pressed',i===j)})
 const path=Array.from({length:241},(_,i)=>[i*.94+7,27+heading(i*20)*22])
 $('outline').innerHTML='<polyline points="'+path.map(p=>p.join(',')).join(' ')+'" fill="none" stroke="white" stroke-width="2"/>'+[0,240].map(i=>'<circle cx="'+path[i][0]+'" cy="'+path[i][1]+'" r="4.5" fill="'+r.color+'"/>').join('')
 orbit=0;select(0)
}
tabs.forEach((el,i)=>el.onclick=()=>chooseRoute(i))
chooseRoute(0);applySettings();$('endless').click()

$('pedal').onclick=()=>{options.manual=!options.manual;applySettings();select(0)}
$('difficulty').onclick=()=>{options.skill=(options.skill+1)%3;applySettings();select(0)}
function setupControls(){
 $('pedal').textContent=options.manual?'Throttle · Manual':'Throttle · Auto'
 $('difficulty').textContent=trafficMode?'Traffic · '+['Light','Busy','Dense'][options.skill]:'Rivals · '+['Club','Pro','Expert'][options.skill]
 $('difficulty').disabled=solo&&!trafficMode
 $('gasKey').hidden=!options.manual
}

$('tryCam').onclick=()=>begin(true,true)
$('centre').onclick=()=>{if(mode==='run'&&hand.active)calibration()}
