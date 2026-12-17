// Layout analysis operates on the original pixels, independently of Potrace.
const N=320
async function saliency(src,w,h){
 importScripts('ort.wasm.min.js')
 ort.env.wasm.numThreads=1
 ort.env.wasm.wasmPaths=new URL('.',location.href).href
 const model=await ort.InferenceSession.create('u2netp.onnx',{executionProviders:['wasm']})
 try{
  const a=new OffscreenCanvas(w,h),b=new OffscreenCanvas(N,N)
  a.getContext('2d').putImageData(new ImageData(src,w,h),0,0)
  const g=b.getContext('2d');g.drawImage(a,0,0,N,N)
  const data=g.getImageData(0,0,N,N).data,area=N*N,f=new Float32Array(3*area)
  for(let k=0;k<3;k++)for(let i=0;i<area;i++)f[k*area+i]=(data[4*i+k]/255-[.485,.456,.406][k])/[.229,.224,.225][k]
  const output=await model.run({[model.inputNames[0]]:new ort.Tensor('float32',f,[1,3,N,N])},[model.outputNames[0]])
  const m=output[model.outputNames[0]].data
  let min=1,max=0
  for(const v of m){min=Math.min(v,min);max=Math.max(v,max)}
  if(max-min<.18)return null
  const alpha=new Uint8ClampedArray(w*h)
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
   const u=x*(N-1)/w,v=y*(N-1)/h,j=Math.floor(v)*N+Math.floor(u),s=u%1,t=v%1
   const p=(1-t)*((1-s)*m[j]+s*m[j+1])+t*((1-s)*m[j+N]+s*m[j+N+1])
   alpha[y*w+x]=255*(p-min)/(max-min)
  }
  return alpha
 }finally{await model.release()}
}
function tone(d,i){
 return (d[4*i]>>4)*256+(d[4*i+1]>>4)*16+(d[4*i+2]>>4)
}
function palette(d,indices){
 const bins=new Map()
 for(const i of indices){
  if(d[4*i+3]<40)continue
  const key=tone(d,i),v=bins.get(key)||[0,0,0,0]
  for(let k=0;k<3;k++)v[k]+=d[4*i+k]
  v[3]++;bins.set(key,v)
 }
 const v=[...bins.values()].sort((a,b)=>b[3]-a[3])[0]
 return v?v.slice(0,3).map(n=>Math.round(n/v[3])):[255,255,255]
}
function delta(d,i,bg){
 return Math.max(Math.abs(d[4*i]-bg[0]),Math.abs(d[4*i+1]-bg[1]),Math.abs(d[4*i+2]-bg[2]))
}
const hex=color=>'#'+color.map(n=>n.toString(16).padStart(2,'0')).join('')
function rim(x,y,r,b,w){
 const ids=[]
 for(let i=x;i<r;i++)ids.push(y*w+i,(b-1)*w+i)
 for(let j=y;j<b;j++)ids.push(j*w+x,j*w+r-1)
 return ids
}
// Extend visible background colors through each hole from four directions.
// Interpolate only inside the mask. Flat backgrounds remain exactly flat.
function fill(d,mask,w,h,transparent,bg){
 const run=new Int32Array(w*h).fill(-1),dist=new Uint16Array(w*h).fill(65535)
 const pass=(start,stride,len,count,next)=>{
  for(let k=0;k<count;k++){
   let origin=-1,step=0
   for(let j=0,i=start+k*next;j<len;j++,i+=stride){
    if(!mask[i]){origin=i;step=0;continue}
    if(origin<0)continue
    if(++step<dist[i]){dist[i]=step;run[i]=origin}
   }
  }
 }
 if(!transparent){
  pass(0,1,w,h,w);pass(w-1,-1,w,h,w);pass(0,w,h,w,1);pass(w*(h-1),-w,h,w,1)
 }
 for(let i=0;i<mask.length;i++)if(mask[i]){
  const j=run[i]
  for(let k=0;k<4;k++)d[4*i+k]=transparent?0:j>=0?d[4*j+k]:k===3?255:bg[k]
 }
 if(transparent)return
 for(let s=16;s>=1;s>>=1)for(let y=s;y<h-s;y++)for(let x=s;x<w-s;x++){
  const i=y*w+x
  if(!mask[i])continue
  for(let k=0;k<3;k++){
   const j=4*i+k,r=4*s
   d[j]=(d[j-r]+d[j+r]+d[j-w*r]+d[j+w*r]+2*d[j])/6
  }
 }
}
async function png(bytes,w,h){
 const cv=new OffscreenCanvas(w,h)
 cv.getContext('2d').putImageData(new ImageData(bytes,w,h),0,0)
 return new FileReaderSync().readAsDataURL(await cv.convertToBlob())
}
// Fit a smooth backdrop only when the sampled border supports it.
function gradient(d,w,h,ring){
 const corners=[0,w-1,w*(h-1),w*h-1]
 const predict=(i,k)=>{
  const x=i%w/(w-1),y=Math.floor(i/w)/(h-1)
  return ((1-x)*d[k]+x*d[4*corners[1]+k])*(1-y)+((1-x)*d[4*corners[2]+k]+x*d[4*corners[3]+k])*y
 }
 if(w<5||h<5||ring.filter(i=>Math.abs(d[4*i]-predict(i,0))+Math.abs(d[4*i+1]-predict(i,1))+Math.abs(d[4*i+2]-predict(i,2))<18).length<ring.length*.93)return null
 const map=new Uint8ClampedArray(d.length)
 for(let i=0;i<w*h;i++){
  for(let k=0;k<3;k++)map[4*i+k]=predict(i,k)
  map[4*i+3]=255
 }
 return map
}
async function extract({pixels,lines}){
 const {width:w,height:h,data:d}=pixels,L=w*h
 const ring=rim(0,0,w,h,w),bg=palette(d,ring)
 const transparent=ring.filter(i=>d[4*i+3]<8).length>ring.length*.48
 const flat=ring.filter(i=>delta(d,i,bg)<24).length>ring.length*.76
 const plane=!flat&&!transparent&&gradient(d,w,h,ring)
 const masks=new Uint8Array(L),words=[],items=[],warnings=[]
 if(!flat&&!transparent)warnings.push('Fundo estimado. Confira as bordas ao mover.')
 for(const line of lines.slice(0,100)){
  const x=Math.max(0,line.x-2),y=Math.max(0,line.y-2),r=Math.min(w,line.r+2),b=Math.min(h,line.b+2),W=r-x,H=b-y
  if(W<4||H<4||H>h*.72&&W<w*.5)continue
  const local=palette(d,rim(x,y,r,b,w)),indices=[],strong=[]
  for(let v=y;v<b;v++)for(let u=x;u<r;u++){
   const i=v*w+u
   if(masks[i]||d[4*i+3]===0)continue
   const diff=transparent?d[i*4+3]:plane?delta(d,i,plane.subarray(4*i,4*i+3)):delta(d,i,local)
   if(diff>10)indices.push(i)
   if(diff>65)strong.push(i)
  }
  const coverage=indices.length/(W*H)
  if(coverage<.035||coverage>.93||!strong.length)continue
  const ink=palette(d,strong),cut=new Uint8ClampedArray(W*H*4)
  for(const i of indices){
   const j=((Math.floor(i/w)-y)*W+(i%w-x))*4
   cut.set(d.subarray(4*i,4*i+4),j);masks[i]=1
  }
  words.push({name:line.text,sourceText:line.text,x,y,w:W,h:H,color:hex(ink),bold:coverage>.34,image:await png(cut,W,H),confidence:line.confidence})
 }
 function restore(){
  if(!plane)return fill(d,masks,w,h,transparent,bg)
  for(let i=0;i<L;i++)if(masks[i])for(let k=0;k<4;k++)d[i*4+k]=plane[i*4+k]
 }
 if(words.length)restore()
 masks.fill(0)
 let sal=null
 if(!plane&&!flat&&!transparent){
  postMessage({status:'Identificando o primeiro plano…'})
  try{sal=await saliency(d,w,h)}catch{warnings.push('Modelo indisponível. Separação por contraste.')}
 }
 for(let i=0;i<L;i++)masks[i]=transparent?d[4*i+3]>0:sal?sal[i]>100:plane?delta(d,i,plane.subarray(4*i,4*i+3))>12:delta(d,i,bg)>(flat?17:52)
 postMessage({status:'Montando as camadas…'})
 const queue=new Int32Array(L),labels=new Int32Array(L),regions=[]
 let id=0
 for(let i=0;i<L;i++){
  if(!masks[i]||labels[i])continue
  let x=w,y=h,r=0,b=0,n=1
  queue[0]=i;labels[i]=++id
  for(let t=0;t<n;t++){
   const j=queue[t],u=j%w,v=Math.floor(j/w)
   x=Math.min(x,u);r=Math.max(r,u);y=Math.min(y,v);b=Math.max(b,v)
   for(let a=Math.max(0,v-1);a<=Math.min(v+1,h-1);a++)for(let z=Math.max(0,u-1);z<=Math.min(w-1,u+1);z++){
    const k=a*w+z
    if(masks[k]&&!labels[k]){labels[k]=id;queue[n++]=k}
   }
  }
  if(n>=Math.max(4,L*.000028)&&n<L*.96)regions.push({id,x,y,w:r-x+1,h:b-y+1,n})
 }
 regions.sort((a,b)=>b.n-a.n)
 masks.fill(0)
 let area=0
 for(const part of regions.slice(0,90)){
  const {id,x,y,w:W,h:H}=part
  if((area+=W*H)>L*6)break
  const cut=new Uint8ClampedArray(W*H*4)
  for(let v=0;v<H;v++)for(let u=0;u<W;u++){
   const i=(y+v)*w+x+u,j=(v*W+u)*4
   if(labels[i]!==id)continue
   masks[i]=1;cut.set(d.subarray(4*i,4*i+4),j)
  }
  items.push({name:'Objeto '+(items.length+1),image:await png(cut,W,H),x,y,w:W,h:H})
 }
 if(items.length)restore()
 if(!items.length&&!words.length)warnings.push('Nenhum recorte seguro. Use as camadas vetoriais.')
 if(!transparent||d.some((v,i)=>i%4===3&&v>0))items.unshift({image:await png(d,w,h),name:'Fundo',locked:true,x:0,y:0,w,h})
 return {items:items.concat(words),warnings}
}
onmessage=async e=>{try{postMessage(await extract(e.data))}catch(err){postMessage({error:String(err)})}}
