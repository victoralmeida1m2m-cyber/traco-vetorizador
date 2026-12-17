import {regularize} from './geometry.js?v=7'
import {flatInks} from './shading.js'
import {init,potrace} from './trace.mjs'
import {palette,nearest,distance} from './worker.js?v=7'

// Select solid inks before edge blends. Retain a real intermediate ink
// when it occurs inside flat regions, rather than just at transitions.
function inks(d,w,h,n){
 const hist=new Map(),step=Math.max(1,Math.floor(Math.sqrt(w*h/300000)))
 for(let y=0;y<h;y+=step)for(let x=0;x<w;x+=step){
  const a=(y*w+x)*4
  if(d[a+3]<128)continue
  const key=(d[a]>>3)*1024+(d[a+1]>>3)*32+(d[a+2]>>3)
  let v=hist.get(key)||[0,0,0,0,0]
  v[3]++
  let flat=true
  for(let j=0;j<3;j++){
   v[j]+=(d[a+j]-v[j])/v[3]
   if(x===0||y===0||x===w-1||y===h-1||Math.abs(d[a+j]-d[a+j-4])>6||Math.abs(d[a+j]-d[a+j-4*w])>6||Math.abs(d[a+j]-d[a+j+4])>6||Math.abs(d[a+j]-d[a+j+4*w])>6)flat=false
  }
  if(flat)v[4]++
  hist.set(key,v)
 }
 const P=[...hist.values()].sort((a,b)=>b[3]-a[3])
 if(!P.length)return []
 if(P.slice(0,n*2).reduce((s,p)=>s+p[3],0)<P.reduce((s,p)=>s+p[3],0)*.55)return palette(d,n)
 const C=[P[0]]
 while(C.length<n){
  let top=0,best
  for(let p of P.slice(0,2048)){
   let delta=distance(p,C[nearest(p,C)])
   if(delta<180)continue
   if(p[4]<Math.max(2,p[3]*.07)&&C.some((a,i)=>C.slice(i+1).some(b=>{
    let u=distance(p,a),v=distance(p,b),l=distance(a,b)
    return u<l&&v<l&&u-(l+u-v)**2/(4*l)<200
   })))continue
   let score=delta*Math.sqrt(p[3]+10*p[4])
   if(score>top){top=score;best=p}
  }
  if(!best)break
  C.push(best)
 }
 return C
}
function raster(field,w,h,s,cut,mask){
 const W=w*s
 for(let y=0;y<h*s;y++){
  let v=Math.max(0,(y+.5)/s-.5),j=Math.floor(v),f=v-j,a=j*w,b=Math.min(j+1,h-1)*w
  for(let x=0;x<W;x++){
   let u=Math.max(0,(x+.5)/s-.5),i=Math.floor(u),t=u-i,k=Math.min(w-1,i+1)
   let left=field[a+i]*(1-f)+field[b+i]*f,right=field[a+k]*(1-f)+field[b+k]*f
   let p=(y*W+x)*4
   mask[p]=mask[p+1]=mask[p+2]=left*(1-t)+right*t>=cut?0:255
  }
 }
}
self.onmessage=async({data:{img,n,mono,inv,threshold,smooth,noise,detail,remove,weight,uniform,straight=true,round=true,rebuild=false}})=>{
try{
 await init()
 const restore=rebuild?(await import("./typography.js?v=6")).restore:null
 let rebuilt=0,adjusted=0
 const {width:w,height:h,data:d}=img,L=w*h
 const flat=uniform&&flatInks(d,w,h,n)
 let C=mono?[[0,0,0]]:flat?.inks||inks(d,w,h,n)
 if(uniform&&!mono&&C.length>2){
  const hue=p=>{let lo=Math.min(...p.slice(0,3)),hi=Math.max(...p.slice(0,3));return hi-lo>45?p.slice(0,3).map(v=>(v-lo)/(hi-lo)):null}
  C=C.filter((p,i)=>{const a=hue(p);return !a||!C.slice(0,i).some(q=>{const b=hue(q);return b&&a.every((v,j)=>Math.abs(v-b[j])<.105&&Math.abs(p[j]-q[j])<57)})})
 }
 const luminance=p=>(.299*p[0]+.587*p[1]+.114*p[2])/255
 const paper=flat&&!flat.transparent?luminance(flat.bg):null
 const ink=flat&&flat.inks.length===2?luminance(flat.inks[1]):null
 const normalize=mono&&paper!==null&&ink!==null&&(inv?ink-paper:paper-ink)>.22
 const s=Math.min(6,Math.max(1,Math.floor(Math.sqrt(5000000/L))))
 const first=new Int8Array(L).fill(-1),second=new Int8Array(L).fill(-1),mix=new Float32Array(L),border=C.map(()=>0)
 let clear=0,opaque=true
 for(let i=0;i<L;i++){
  const p=i*4,alpha=d[p+3]/255,r=d[p],g=d[p+1],b=d[p+2]
  if(alpha<.99)opaque=false
  if(mono){
   first[i]=0
   let lum=(.299*r+.587*g+.114*b)/255
   mix[i]=(normalize?Math.max(0,Math.min(1,(lum-paper)/(ink-paper))):inv?lum:1-lum)*alpha
   continue
  }
  if(alpha>0&&C.length){
   let rgb=[r,g,b],a=first[i]=nearest(rgb,C),u=distance(rgb,C[a]),best=u
   mix[i]=1
   if(u>4)for(let j=0;j<C.length;j++){
    if(j===a)continue
    let l=distance(C[a],C[j]),t=(u+l-distance(rgb,C[j]))/(2*l)
    if(t<=0||t>.501)continue
    let err=u-t*t*l
    if(err<best){best=err;second[i]=j;mix[i]=1-t}
   }
  }
  if(i<w||i>=L-w||i%w===0||i%w===w-1)alpha<.5||first[i]<0?clear++:border[first[i]]++
 }
 const bg=!mono&&Math.max(...border)>clear?border.indexOf(Math.max(...border)):-1
 const mask=new Uint8ClampedArray(L*s*s*4).fill(255),field=new Float32Array(L),layers=[]
 for(let k of C.keys()){
  if(remove&&k===bg)continue
  let paths
  if(k===bg&&opaque){
   paths=['M0 0H'+w*s*10+'V'+h*s*10+'H0Z']
  }else{
   for(let i=0;i<L;i++)field[i]=mono?mix[i]:(first[i]===k?mix[i]:second[i]===k?1-mix[i]:0)*d[i*4+3]/255
   const original=round&&smooth>0&&denoise(field,w,h,Math.min(.69,smooth*.007))
   const cut=(mono?(inv?threshold/255:1-threshold/255):.5)-weight/100
   async function trace(values){
    raster(values,w,h,s,Math.max(.001,Math.min(.999,cut)),mask)
    let svg=await potrace({width:w*s,height:h*s,data:mask},{extractcolors:false,turdsize:Math.round(noise*s*s),alphamax:smooth*.0134,opticurve:1,opttolerance:.015+(100-detail)*.008})
    return[...svg.matchAll(/<path d="([^"]+)"/g)].map(m=>m[1])
   }
   paths=await trace(field)
   if(original){
    // The same number of holes overall can hide a lost dot and a new
    // opening. Compare the distribution per component as well.
    const signature=ps=>ps.map(d=>d.match(/m/ig)?.length||0).sort((a,b)=>a-b).join(',')
    const raw=await trace(original)
    if(signature(raw)!==signature(paths))paths=raw
   }
  }
  if(k!==bg||!opaque){
   const clean=restore?.(paths,10*s,w,h)||new Map()
   rebuilt+=clean.size
   paths=paths.map((p,i)=>{
    if(clean.has(i))return clean.get(i)
    const result=regularize(p,10*s,straight,round,smooth,detail)
    if(result!==p)adjusted++
    return result
   })
  }
  if(paths.length){
   const layer={paths,color:'#'+C[k].slice(0,3).map(x=>Math.round(x).toString(16).padStart(2,'0')).join('')}
   k===bg?layers.unshift(layer):layers.push(layer)
  }
 }
 postMessage({layers,s,rebuilt,adjusted})
}catch(e){postMessage({error:String(e)})}
}

// Reduce alternating pixel noise before thresholding, without eroding
// isolated strokes, corners or single-pixel gaps.
function denoise(field,w,h,strength){
 // Estimate stroke width from the coverage-to-perimeter ratio.
 let mass=0,tv=0,rough=0
 for(let i=w;i<field.length;i++){
  const v=field[i]
  mass+=v
  tv+=Math.abs(v-field[i-1])+Math.abs(v-field[i-w])
  if(i+w<field.length&&i%w&&i%w<w-1){
   const ripple=(a,b)=>Math.max(0,Math.min(Math.abs(v-a),Math.abs(v-b))-Math.abs(a-b))
   rough+=ripple(field[i-w],field[i+w])+ripple(field[i-1],field[i+1])
  }
 }
 if(!tv||rough/tv<.018||Math.min(mass,field.length-mass)*2/tv<5)return
 const src=field.slice()
 for(let y=1;y<h-1;y++)for(let i=y*w+1;i<(y+1)*w-1;i++){
  const v=src[i],l=src[i-1],r=src[i+1],t=src[i-w],b=src[i+w]
  if(l===r&&t===b&&l===t&&v===t)continue
  const a=src[i-w-1],c=src[i-w+1],d=src[i+w-1],e=src[i+w+1]
  const gx=Math.abs(2*(r-l)+c+e-a-d),gy=Math.abs(2*(t-b)+a+c-d-e)
  const weight=Math.min(1,Math.hypot(gx,gy)/3)*strength
  if(Math.max(l,r)<.25&&v>.75||Math.max(t,b)<.25&&v>.75||
     Math.min(l,r)>.75&&v<.25||Math.min(t,b)>.75&&v<.25)continue
  field[i]=v+weight*((2*(l+r+t+b)+a+c+d+e)/12-v)
 }
 return src
}
