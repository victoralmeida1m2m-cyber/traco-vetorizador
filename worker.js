import {regularize} from './geometry.js?v=7'
import {init,potrace} from './trace.mjs'
export function distance(a,b){let r=a[0]-b[0],g=a[1]-b[1],v=a[2]-b[2];return r*r+g*g+v*v+.65*((r-g)**2+(g-v)**2+(v-r)**2)}
export function nearest(p,C){
 let d=Infinity,k=-1
 C.forEach((c,i)=>{let v=distance(p,c);if(v<d){k=i;d=v}})
 return k
}
export function palette(data,n){
 let bins=new Map()
 for(let i=0;i<data.length;i+=4*Math.max(1,Math.floor(data.length/800000))){
 if(data[i+3]<128)continue
 let key=(data[i]>>3)*1024+(data[i+1]>>3)*32+(data[i+2]>>3)
 let v=bins.get(key)||[0,0,0,0];v[3]++
 for(let j=0;j<3;j++)v[j]+=(data[i+j]-v[j])/v[3]
 bins.set(key,v)
 }
 let P=[...bins.values()].sort((a,b)=>b[3]-a[3]),C=P.slice(0,1)
 while(C.length<n&&C.length){
 let max=0,w
 for(let p of P){let s=distance(p,C[nearest(p,C)])*Math.sqrt(p[3]);if(s>max){max=s;w=p}}
 if(!w)break
 C.push(w)
 }
 for(let r=0;r<7;r++){
 let sums=C.map(()=>[0,0,0,0])
 for(let p of P){let a=sums[nearest(p,C)];a[3]+=p[3];for(let j=0;j<3;j++)a[j]+=p[j]*p[3]}
 C=sums.filter(a=>a[3]).map(a=>a.slice(0,3).map(x=>x/a[3]))
 }
 return C
}
onmessage=async({data:{img,n,mono,inv,threshold,smooth,noise,detail,remove,straight=true,round=true}})=>{
try{
await init()
let {width:w,height:h,data:d}=img,C=mono?[[0,0,0]]:palette(d,n),labels=new Int16Array(w*h),border=C.map(()=>0),clear=0
for(let i=0;i<labels.length;i++){
 let a=i*4,r=d[a],g=d[a+1],b=d[a+2]
 let k=labels[i]=d[a+3]<128?-1:mono?((.299*r+.587*g+.114*b<threshold)!==inv?0:-1):nearest([r,g,b],C)
 if(i<w||i>=w*(h-1)||i%w===0||i%w===w-1)k<0?clear++:border[k]++
}
let bg=remove&&!mono&&Math.max(...border)>clear?border.indexOf(Math.max(...border)):-1
let mask=new Uint8ClampedArray(d.length).fill(255),layers=[],adjusted=0
for(let k=0;k<C.length;k++){
 if(k===bg)continue
 for(let i=0;i<labels.length;i++)mask[i*4]=mask[i*4+1]=mask[i*4+2]=labels[i]===k?0:255
 let svg=await potrace({width:w,height:h,data:mask},{extractcolors:false,turdsize:noise,alphamax:smooth*.0134,opticurve:1,opttolerance:.02+(100-detail)*.008})
 let paths=[...svg.matchAll(/<path d="([^"]+)"/g)].map(m=>m[1])
 paths=paths.map(p=>{
  const result=regularize(p,10,straight,round,smooth,detail)
  if(result!==p)adjusted++
  return result
 })
 if(paths.length)layers.push({paths,color:'#'+C[k].slice(0,3).map(x=>Math.round(x).toString(16).padStart(2,'0')).join('')})
}
postMessage({layers,adjusted})
}catch(e){postMessage({error:String(e)})}
}
