// Files are compressed at packaging time. A .bin suffix keeps CDN content
// negotiation independent of WebAssembly and model file associations.
const base=new URL('./',import.meta.url)
async function readAsset(name,progress,signal){
 const url=new URL(name+'.bin',base)
 const res=await fetch(url,{signal})
 if(!res.ok||res.headers.get('content-type')?.includes('text/html'))
  throw Error(name+'.bin returned HTTP '+res.status+'. Upload all camera files from the web ZIP.')
 const reader=res.body.getReader(),parts=[]
 let size=0
 while(true){
  const {value,done}=await reader.read()
  if(done)break
  parts.push(value);size+=value.byteLength;progress(size)
 }
 const packed=new Blob(parts)
 const header=new Uint8Array(await packed.slice(0,2).arrayBuffer())
 if(header[0]!==31||header[1]!==139)throw Error(name+'.bin is incomplete or invalid. Upload the camera files again.')
 if(typeof DecompressionStream==='undefined')throw Error('Update your browser to use built-in camera model decompression.')
 const stream=packed.stream().pipeThrough(new DecompressionStream('gzip'))
 return new Uint8Array(await new Response(stream).arrayBuffer())
}
export async function loadTracker(report,signal){
 const {HandLandmarker,FilesetResolver}=await import('./vision_bundle.mjs')
 const files=await FilesetResolver.forVisionTasks(base.href.slice(0,-1))
 const binary=files.wasmBinaryPath.split('/').pop()
 const sizes=[0,0],progress=i=>n=>{sizes[i]=n;report('Loading AI · '+((sizes[0]+sizes[1])/1048576).toFixed(1)+' MiB')}
 const [wasm,modelAssetBuffer]=await Promise.all([readAsset(binary,progress(0),signal),readAsset('hand_landmarker.task',progress(1),signal)])
 report('Starting hand detection…')
 const blob=URL.createObjectURL(new Blob([wasm],{type:'application/wasm'}))
 try{
  return await HandLandmarker.createFromOptions({...files,wasmBinaryPath:blob},{
   baseOptions:{modelAssetBuffer},runningMode:'VIDEO',numHands:2,
   minHandDetectionConfidence:.46,minHandPresenceConfidence:.46,minTrackingConfidence:.48
  })
 }finally{URL.revokeObjectURL(blob)}
}
