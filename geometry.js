// Potrace emits closed paths with relative moves, lines and cubic curves.
// Work in its original coordinate system, including compound counters.
export function contours(path){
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
// Sample uniformly by distance, so dense clusters of nodes have no extra weight.
function sample(P,n){
 let D=[0]
 for(let i=0;i<P.length;i++)D.push(D[i]+length(P[i],P[(i+1)%P.length]))
 const total=D[P.length],out=[]
 if(!total)return []
 for(let i=0,k=0;i<n;i++){
  const s=total*i/n
  while(k<P.length-1&&D[k+1]<=s)k++
  const f=(s-D[k])/(D[k+1]-D[k]||1)
  out.push(P[k].map((v,j)=>v+(P[(k+1)%P.length][j]-v)*f))
 }
 return out
}
export function bounds(P){
 const xs=P.map(p=>p[0]),ys=P.map(p=>p[1])
 const l=Math.min(...xs),r=Math.max(...xs),b=Math.min(...ys),t=Math.max(...ys)
 return [(l+r)/2,(b+t)/2,(r-l)/2,(t-b)/2]
}
const pair=(x,y)=>[x,y].map(v=>Math.round(v*100)/100).join(' ')
// Test both rings before replacing either. Rounded rectangles, triangles,
// bowls with stems and non-concentric openings must not turn into O's.
function oval(P,unit){
 const [x,y,a,b]=bounds(P)
 if(Math.min(a,b)<unit*1.45||Math.max(a/b,b/a)>5)return
 const S=sample(P,128)
 if(!S.length)return
 let best
 for(const n of [2,2.15,2.3,2.45,2.6]){
  let sum=0,worst=0
  for(const [u,v] of S){
   const err=Math.abs((Math.abs((u-x)/a)**n+Math.abs((v-y)/b)**n)**(1/n)-1)
   sum+=err*err;worst=Math.max(worst,err)
  }
  const rms=Math.sqrt(sum/S.length)
  if(!best||best.rms>rms)best={rms,worst,n}
 }
 if(best.rms>.071||best.worst>.21)return
 const k=(Math.pow(.5,1/best.n)-.5)/.375
 let path='M'+pair(x+a,y)
 for(let i=0;i<4;i++){
  const u=[1,0,-1,0][i],v=[0,1,0,-1][i]
  path+='C'+pair(x+a*(u-k*v),y+b*(v+k*u))+' '+pair(x+a*(k*u-v),y+b*(k*v+u))+' '+pair(x-a*v,y+b*u)
 }
 return {x,y,a,b,path:path+'Z'}
}
function roundLetter(rings,unit){
 if(rings.length!==2)return
 const A=oval(rings[0],unit),B=oval(rings[1],unit)
 if(!A||!B||A.a<4*unit||A.b<4*unit)return
 if(Math.abs(A.x-B.x)>A.a*.1||Math.abs(A.y-B.y)>A.b*.1)return
 if(B.a>A.a*.88||B.b>A.b*.9)return
 return A.path+B.path
}
// Smooth small steps using a symmetric filter along the contour. Keep
// corners and skip tiny glyphs. Reconstruct each span with shared tangents.
function polish(P,unit,amount,inner){
 const [,,a,b]=bounds(P),size=2*Math.max(a,b)
 if(size<unit*(inner?9:32)||Math.min(a,b)<2*unit)return
 let perimeter=0
 for(let i=0;i<P.length;i++)perimeter+=length(P[i],P[(i+1)%P.length])
 const step=Math.max(unit*.75,Math.min(size*.023,unit*5))
 const n=Math.ceil(perimeter/step)
 if(n<20||n>1600)return
 const S=sample(P,n)
 const get=i=>S[(i+n)%n]
 const sharp=S.map(([x,y],i)=>{
  const l=get(i-2),r=get(i+2)
  return ((x-l[0])*(r[0]-x)+(y-l[1])*(r[1]-y))<.46*length(l,S[i])*length(r,S[i])
 })
 const T=S.map((p,i)=>p.map((v,j)=>{
  if(sharp[i]||sharp[(i+1)%n]||sharp[(i+n-1)%n])return v
  let value=0,weight=0
  for(let k=-3;k<=3;k++){
   let w=[8,6,3,1][Math.abs(k)]
   value+=get(i+k)[j]*w;weight+=w
  }
  return v+Math.min(1,amount/68)*(value/weight-v)
 }))
 // Fit longer cubic spans when every intermediate sample stays close.
 const at=i=>T[(i+n)%n]
 let out='M'+pair(...T[0])
 const tol=Math.min(unit*.57,step*.18)
 function span(i,j){
  const a=at(i),b=at(j),count=j-i
  const h=(k,dir)=>at(k).map((v,c)=>{
   if(sharp[k%n])return v+(at(k+dir)[c]-v)*count/3
   return v+dir*(at(k+1)[c]-at(k-1)[c])*count/6
  })
  const u=h(i,1),v=h(j,-1)
  let max=tol,idx=-1,line=true
  for(let k=i+1;k<j;k++){
   const t=(k-i)/count,s=1-t,p=at(k)
   if(length(p,a.map((x,c)=>s*x+t*b[c]))>tol*.6)line=false
   const err=length(p,a.map((x,c)=>s**3*x+3*s*s*t*u[c]+3*s*t*t*v[c]+t**3*b[c]))
   if(err>max){idx=k;max=err}
  }
  if(count>1&&line){out+='L'+pair(...b);return}
  if(idx>0){const mid=Math.floor((i+j)/2);span(i,mid);span(mid,j);return}
  out+='C'+pair(...u)+' '+pair(...v)+' '+pair(...b)
 }
 for(let i=0,j=1;j<=n;j++){
  if(j===n||sharp[j]||j-i>=24){span(i,j);i=j}
 }
 return out+'Z'
}
export function regularize(path,unit,straight=true,round=true,smooth=66){
 if(path.length>70000)return path
 const rings=contours(path)
 if(!rings.length||rings.some(p=>p.length<3||p.length>6000))return path
 if(round){
  const ovalPath=roundLetter(rings,unit)
  if(ovalPath)return ovalPath
 }
 if(straight){
  const result=rings.map(P=>polygon(P,unit,.026)||polygon(P,unit,.044)||polygon(P,unit,.061))
  if(result.every(Boolean))return result.join(' ')
 }
 if(round&&smooth>0){
  const result=rings.map((P,i)=>polish(P,unit,smooth,i>0))
  if(result.every(Boolean))return result.join(' ')
 }
 return path
}
