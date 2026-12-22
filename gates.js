// Reuse six illuminated arches across the entire circuit.
function makeArch(gold){
 const root=new T.Group(),color=gold?0xffcb37:0x21f8ff,half=gold?1.75:2.4
 const light=new T.MeshBasicMaterial({color}),trim=material(0x17253b)
 for(const side of [-1,1]){
  box(root,trim,side*half,1.8,0,.24,3.6,.24)
  box(root,light,side*half,1.8,.135,.16,3.6,.036)
  for(let j=0;j<3;j++)box(root,light,side*half,.055,j*1.65,.14,.065,1.15)
 }
 box(root,trim,0,3.56,0,half*2+.25,.5,.31)
 box(root,light,0,3.35,.18,half*2+.25,.078,.055)
 const canvas=document.createElement('canvas');canvas.width=512;canvas.height=96
 const ctx=canvas.getContext('2d')
 ctx.fillStyle='#071325';ctx.fillRect(0,0,512,96);ctx.font='italic 900 68px Arial';ctx.textAlign='center'
 ctx.fillStyle=gold?'#ffdb52':'#61ffff';ctx.fillText(gold?'◆ 350':'+35 BOOST',256,72)
 part(root,new T.PlaneGeometry(3.18,.63),new T.MeshBasicMaterial({map:new T.CanvasTexture(canvas)}),0,3.66,.21)
 for(let j=0;j<2;j++)for(let d of [-1,1]){
  const line=box(root,light,d*.53,.047,1.15+j*1.62,1.26,.035,.22)
  line.rotation.y=-d*.46
 }
 scene.add(root);root.visible=false;return root
}
const arches=Array.from({length:3},()=>[makeArch(false),makeArch(true)])
function renderGates(){
 for(const pair of arches)for(const a of pair)a.visible=false
 if(!rushMode||mode!=='run')return
 for(let i=0;i<3;i++){
  for(let g of skills.gates[skills.index+i]||[]){
   if(g.s-player.s>365)continue
   const a=arches[i][Number(g.gold)]
   a.visible=true;orient(a,g.s,g.x)
  }
 }
}
