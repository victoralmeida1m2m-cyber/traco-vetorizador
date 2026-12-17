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
   ring=[];ring.original="";rings.push(ring);cmd=cmd==='m'?'l':'L'
  }
  const start=!ring.length
  if(cmd.toLowerCase()==='c'){
   const u=num()+a,v=num()+b,p=num()+a,q=num()+b,X=num()+a,Y=num()+b
   for(let j=1;j<9;j++){
    const t=j/9,s=1-t
    ring.push([s**3*x+3*s*s*t*u+3*s*t*t*p+t**3*X,s**3*y+3*s*s*t*v+3*s*t*t*q+t**3*Y])
   }
   ring.original+="C"+[u,v,p,q,X,Y].join(" ")
   x=X;y=Y
  }else{x=num()+a;y=num()+b;ring.original+=(start?"M":"L")+x+" "+y}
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
// Smooth small steps using a symmetric filter along the contour. Keep
// corners and skip tiny glyphs. Reconstruct each span with shared tangents.
function polish(P,unit,amount,inner,straight,detail){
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
  // A second, wider estimate removes periodic ripples along gentle
  // sections. Subtract the expected drift for constant curvature.
  const base=value/weight
  const l=get(i-5),r=get(i+5)
  const bend=length(p,l)+length(p,r)
  if(length(l,r)>.95*bend&&![2,3,4].some(k=>sharp[(i+k)%n]||sharp[(i+n-k)%n])){
   const wide=(get(i-4)[j]+get(i+4)[j]+get(i-3)[j]+get(i+3)[j])/4
   const mid=(get(i-2)[j]+get(i+2)[j]+get(i-1)[j]+get(i+1)[j])/4
   const filtered=(v+4*mid)/5-(wide-mid)*.20
   return v+Math.min(1,amount/66)*(.8*filtered+.2*base-v)
  }
  return v+Math.min(1,amount/68)*(base-v)
 }))
 const aligned=straight&&size>=unit*42&&alignRuns(S,T,sharp,step,unit,size)
 if(!amount&&!aligned)return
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
// Find long, nearly linear runs by fitting the two halves separately.
// Their slopes must agree, which distinguishes a straight from a slow arc.
function alignRuns(S,T,sharp,step,unit,size){
 const n=S.length,limit=Math.min(2*unit,Math.max(unit*.25,size*.008))
 const widths=[19,15,11]
 const best=new Float64Array(n),aligned=new Array(n)
 for(const r of widths){
  if(2*r>=n||r*step<2.1*unit)continue
  for(let i=0;i<n;i++){
   if(best[i]||sharp[i])continue
   let x=0,y=0,ok=true
   for(let j=-r;j<=r;j++){
    const k=(i+j+n)%n
    if(sharp[k]&&Math.abs(j)<r){ok=false;break}
    x+=S[k][0];y+=S[k][1]
   }
   if(!ok)continue
   x/=2*r+1;y/=2*r+1
   let dx=0,dy=0
   for(let j=1;j<=r;j++){
    const a=S[(i-j+n)%n],b=S[(i+j)%n]
    dx+=j*(b[0]-a[0]);dy+=j*(b[1]-a[1])
   }
   const m=Math.hypot(dx,dy)
   if(!m)continue
   let A=-dy/m,B=dx/m
   if(Math.abs(A)<.015){A=0;B=1}
   if(Math.abs(B)<.015){A=1;B=0}
   let sum=0,drift=0
   for(let j=-r;j<=r;j++){
    const p=S[(i+j+n)%n],e=A*(p[0]-x)+B*(p[1]-y)
    sum+=e*e;drift+=e*Math.abs(j)
   }
   if(sum>(2*r+1)*limit**2||Math.abs(drift)>r*r*limit*.45)continue
   for(let j=-r;j<=r;j++){
    const k=(i+j+n)%n,q=r-Math.abs(j)*.7
    if(sharp[k]||best[k]>=q)continue
    if(Math.abs(A*B)>.1&&r<15)continue
    const p=T[k],e=A*(p[0]-x)+B*(p[1]-y)
    if(Math.abs(e)>limit*2.4)continue
    best[k]=q;aligned[k]=[p[0]-e*A,p[1]-e*B]
   }
  }
 }
 for(let i=0;i<n;i++)if(aligned[i])T[i]=aligned[i]
 return aligned.some(Boolean)
}
function area(P){
 let v=0,last=P.at(-1)
 for(const p of P){v+=last[0]*p[1]-last[1]*p[0];last=p}
 return Math.abs(v)/2
}
function inside([x,y],P){
 let odd=false,last=P.at(-1)
 for(const p of P){
  if((p[1]>y)!==(last[1]>y)&&x<(last[0]-p[0])*(y-p[1])/(last[1]-p[1])+p[0])odd=!odd
  last=p
 }
 return odd
}
// Reject intersections between rings and self-intersections. Sweep short
// segments in x order and cap work on unusually complex graphics.
function valid(rings){
 const segments=[]
 for(let r=0;r<rings.length;r++){
  const P=rings[r]
  if(r&&(!inside(P[0],rings[0])||rings.slice(1,r).some(q=>inside(P[0],q)||inside(q[0],P))))return false
  for(let i=0;i<P.length;i++){
   const a=P[i],b=P[(i+1)%P.length]
   if(length(a,b)<.001)continue
   segments.push({a,b,i,r,l:Math.min(a[0],b[0]),h:Math.max(a[0],b[0]),lo:Math.min(a[1],b[1]),hi:Math.max(a[1],b[1])})
  }
 }
 segments.sort((a,b)=>a.l-b.l)
 const cross=(a,b,p)=>(b[0]-a[0])*(p[1]-a[1])-(b[1]-a[1])*(p[0]-a[0])
 let work=0
 for(let k=0;k<segments.length;k++){
  const a=segments[k]
  for(let j=k+1;j<segments.length&&segments[j].l<=a.h;j++){
   if(++work>350000)return false
   const b=segments[j]
   if(a.hi<b.lo||a.lo>b.hi)continue
   if(a.r===b.r&&[a.a,a.b].some(v=>length(v,b.a)<.001||length(v,b.b)<.001))continue
   if(cross(a.a,a.b,b.a)*cross(a.a,a.b,b.b)<=0&&cross(b.a,b.b,a.a)*cross(b.a,b.b,a.b)<=0)return false
  }
 }
 return true
}
function compatible(P,Q,unit,detail){
 const [x,y,a,b]=bounds(P),[X,Y,A,B]=bounds(Q)
 const allowance=Math.max(.55*unit,Math.min(10*unit,Math.max(Math.min(a,b),Math.max(a,b)*.46)*(.064+(100-detail)*.00065)))
 if(Math.abs(x-X)+Math.abs(a-A)>allowance||Math.abs(y-Y)+Math.abs(b-B)>allowance)return false
 const base=area(P)
 if(!base||Math.abs(area(Q)-base)>base*(.042+(100-detail)*.0005))return false
 // Measure both directions against the actual segments, independent of
 // winding and start point. Permit isolated corner extensions only when
 // the average displacement and the change in area remain small.
 const size=Math.min(a,b)*2
 const reach=Math.max(.85*unit,Math.min(14*unit,Math.max(size*.06,Math.max(a,b)*.05)))
 const rms=Math.max(.45*unit,Math.min(3*unit,Math.max(size*.023,Math.max(a,b)*.014)))
 function close(A,B){
  let sum=0
  const points=sample(A,128)
  if(!points.length)return false
  for(const [x,y] of points){
   let best=Infinity,u=B.at(-1)
   for(const v of B){
    const dx=v[0]-u[0],dy=v[1]-u[1],X=x-u[0],Y=y-u[1]
    const t=Math.max(0,Math.min(1,(X*dx+Y*dy)/(dx*dx+dy*dy||1)))
    best=Math.min(best,(X-t*dx)**2+(Y-t*dy)**2)
    u=v
   }
   if(best>reach**2)return false
   sum+=best
  }
  return sum<=points.length*rms**2
 }
 return close(P,Q)&&close(Q,P)
}
export function regularize(path,unit,straight=true,round=true,smooth=66,detail=96){
 if(path.length>90000||(!straight&&!round))return path
 const rings=contours(path)
 if(!rings.length||rings.length>96||rings.some(p=>p.length<3||p.length>6000))return path
 let changed=false
 const out=rings.map((P,i)=>{
  const candidates=[]
  if(round&&smooth>0&&(rings.length===1||rings.length===2&&rings.every(R=>oval(R,unit))))candidates.push(oval(P,unit)?.path)
  if(straight)candidates.push(polygon(P,unit,.026)||polygon(P,unit,.044)||polygon(P,unit,.061))
  if(round&&smooth>0||straight)candidates.push(polish(P,unit,round?smooth:0,i>0,straight,detail))
  for(const d of candidates){
   if(!d||d.includes('NaN'))continue
   const Q=contours(d)[0]
   if(!Q||Q.length>6000||!compatible(P,Q,unit,detail))continue
   changed=true
   return d
  }
  return P.original+'Z'
 })
 if(!changed)return path
 const next=contours(out.join(''))
 if(next.length!==rings.length||!valid(next))return path
 return out.join('')
}
