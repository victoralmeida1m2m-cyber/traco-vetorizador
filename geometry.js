// Potrace emits closed paths with relative moves, lines and cubic curves.
// Work in its original coordinate system, including compound counters.
function contours(path){
 const tokens=path.match(/[a-z]|-?\d+(?:\.\d+)?/ig),rings=[]
 let x=0,y=0,cmd,i=0,ring
 const num=()=>+tokens[i++]
 while(i<tokens.length){
  if(/[a-z]/i.test(tokens[i]))cmd=tokens[i++]
  if(cmd==='z'||cmd==='Z'){[x,y]=ring[0];cmd=null;continue}
  if(!cmd||!/[mlc]/i.test(cmd))return []
  const a=cmd===cmd.toLowerCase()?x:0,b=cmd===cmd.toLowerCase()?y:0
  if(cmd==='m'||cmd==='M'){
   ring=[];rings.push(ring);cmd=cmd==='m'?'l':'L'
  }
  if(cmd.toLowerCase()==='c'){
   const u=num()+a,v=num()+b,p=num()+a,q=num()+b,X=num()+a,Y=num()+b
   for(let j=1;j<9;j++){
    const t=j/9,s=1-t
    ring.push([s**3*x+3*s*s*t*u+3*s*t*t*p+t**3*X,s**3*y+3*s*s*t*v+3*s*t*t*q+t**3*Y])
   }
   x=X;y=Y
  }else{x=num()+a;y=num()+b}
  ring.push([x,y])
 }
 return rings
}
const length=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])
function simplify(P,eps){
 let far=a=>P.reduce((i,p,j)=>length(p,a)>length(P[i],a)?j:i,0)
 let l=far(P[0]),r=far(P[l])
 if(l>r)[l,r]=[r,l]
 const out=[]
 function split(i,j,depth){
  let a=P[i%P.length],b=P[j%P.length],best=eps*length(a,b),idx
  for(let k=i+1;k<j;k++){
   let p=P[k%P.length],d=Math.abs((p[0]-a[0])*(b[1]-a[1])-(p[1]-a[1])*(b[0]-a[0]))
   if(d>best){idx=k;best=d}
  }
  if(idx&&depth<12){split(i,idx,depth+1);split(idx,j,depth+1)}
  else out.push(i%P.length)
 }
 split(l,r,0);split(r,l+P.length,0)
 return out
}
// Fit only the middle of each edge so rounded end pixels cannot bend a stem.
function fit(P,i,j,size,unit){
 const a=P[i],b=P[j],len=length(a,b)
 if(len<Math.max(unit*1.6,size*.065))return
 const ux=(b[0]-a[0])/len,uy=(b[1]-a[1])/len
 const samples=[]
 let p=a
 for(let k=i;k!==j;k=(k+1)%P.length){
  const q=P[(k+1)%P.length],steps=Math.min(90,Math.ceil(length(p,q)*90/len))
  for(let t=0;t<steps;t++){
   const x=p[0]+(q[0]-p[0])*t/steps,y=p[1]+(q[1]-p[1])*t/steps
   const f=((x-a[0])*ux+(y-a[1])*uy)/len
   if(f>.15&&f<.85)samples.push([x,y])
  }
  p=q
 }
 if(samples.length<5)return
 let x=0,y=0,xx=0,xy=0,yy=0
 for(let [u,v] of samples){x+=u;y+=v}
 x/=samples.length;y/=samples.length
 for(let [u,v] of samples){xx+=(u-x)**2;yy+=(v-y)**2;xy+=(u-x)*(v-y)}
 let angle=Math.atan2(2*xy,xx-yy)/2
 if(Math.abs(Math.sin(angle))<.025)angle=0
 if(Math.abs(Math.cos(angle))<.025)angle=Math.PI/2
 const A=-Math.sin(angle),B=Math.cos(angle),C=A*x+B*y
 let error=0
 for(let [u,v] of samples)error+=(A*u+B*v-C)**2
 if(Math.sqrt(error/samples.length)>Math.max(.23*unit,Math.min(len*.015,size*.006)))return
 return {A,B,C,len}
}
function polygon(P,unit,ratio){
 if(P.length<4||P.length>6000)return
 const xs=P.map(p=>p[0]),ys=P.map(p=>p[1])
 const size=Math.max(Math.max(...xs)-Math.min(...xs),Math.max(...ys)-Math.min(...ys))
 if(size<unit*7)return
 const ids=simplify(P,Math.max(.37*unit,size*ratio))
 // The two initial split points may lie halfway along a straight crossbar.
 for(let k=ids.length-1;k>=0&&ids.length>3;k--){
  const a=P[ids[(k+ids.length-1)%ids.length]],b=P[ids[k]],c=P[ids[(k+1)%ids.length]]
  if(Math.abs((b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]))<Math.max(.32*unit,size*.006)*length(a,c)&&length(a,b)+length(b,c)<1.03*length(a,c))ids.splice(k,1)
 }
 const n=ids.length
 if(n<3||n>26)return
 const edges=ids.map((i,k)=>fit(P,i,ids[(k+1)%n],size,unit))
 if(edges.some(e=>!e))return
 const points=[]
 if(n>4&&!edges.some((a,i)=>Math.abs(a.A*edges[(i+1)%n].B-a.B*edges[(i+1)%n].A)>.89))return
 for(let k=0;k<n;k++){
  const a=edges[(k+n-1)%n],b=edges[k],det=a.A*b.B-b.A*a.B
  if(Math.abs(det)<.43)return
  const p=[(a.C*b.B-b.C*a.B)/det,(a.A*b.C-b.A*a.C)/det]
  if(length(p,P[ids[k]])>Math.min(.25*Math.min(a.len,b.len),Math.max(unit*1.15,size*.06)))return
  points.push(p.map(v=>Math.round(v*100)/100))
 }
 return 'M'+points.map(p=>p.join(' ')).join('L')+'Z'
}
export function regularize(path,unit){
 if(path.length>70000)return path
 const rings=contours(path)
 if(!rings.length)return path
 const result=rings.map(P=>polygon(P,unit,.026)||polygon(P,unit,.044)||polygon(P,unit,.061))
 return result.every(Boolean)?result.join(' '):path
}
