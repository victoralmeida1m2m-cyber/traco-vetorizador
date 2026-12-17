// Estimate solid inks from local contrast peaks, ignoring blended edge colors.
// Use the estimates for the palette only. Keep original fractional coverage.
export function flatInks(d,w,h,n){
 const N=w*h, border=new Map()
 const rgb=i=>[d[i*4],d[i*4+1],d[i*4+2]]
 const max=a=>Math.max(...a),min=a=>Math.min(...a),chroma=a=>max(a)-min(a)
 const diff=(a,b)=>Math.max(Math.abs(a[0]-b[0]),Math.abs(a[1]-b[1]),Math.abs(a[2]-b[2]))
 const hue=p=>{let c=chroma(p);return c<22?[0,0,0]:p.map(v=>(v-min(p))/c)}
 function edge(i){
  const k=d[4*i+3]<64?-1:(d[4*i]>>4)*256+(d[4*i+1]>>4)*16+(d[4*i+2]>>4)
  const bin=border.get(k)||{count:0,i}
  bin.count++;border.set(k,bin)
 }
 for(let x=0;x<w;x++){edge(x);edge(N-w+x)}
 for(let y=1;y<h-1;y++){edge(y*w);edge(y*w+w-1)}
 const [key,dominant]=[...border].sort((a,b)=>b[1].count-a[1].count)[0]
 if(dominant.count<(w+h)*.85||w<4||h<4)return
 const transparent=key<0,bg=rgb(dominant.i),light=min(bg)>170
 const groups=[],step=Math.max(1,Math.floor(Math.sqrt(N/180000)))
 let shadows=0,partial=0,peaks=0
 const neighbors=[1,-1,w,-w]
 for(let y=1;y<h-1;y+=step)for(let x=1;x<w-1;x+=step){
  const i=y*w+x,a=d[4*i+3],p=rgb(i)
  if(transparent&&a<225){
   if(a>4&&a<112&&neighbors.every(off=>Math.abs(d[4*(i+off)+3]-a)<24))partial++
   continue
  }
  if(a<170)continue
  const contrast=diff(p,bg),c=chroma(p)
  if(!transparent&&contrast<4)continue
  let peak=true,slope=0
  for(let off of neighbors){
   let q=rgb(i+off)
   slope=Math.max(slope,diff(p,q))
   if(!transparent&&diff(q,bg)>contrast+9)peak=false
  }
  if(!transparent&&contrast<97&&c<22&&light&&slope>0&&slope<25)shadows++
  if(!peak||(!transparent&&contrast<100&&c<22&&light&&slope>0))continue
  const H=hue(p)
  let g=groups.find(g=>diff(H,g.hue)<.18)
  if(!g){g={hue:H,values:[],flat:0};groups.push(g)}
  g.values.push(p)
  if(slope===0)g.flat++
  peaks++
 }
 if(!peaks)return
 const colors=[]
 let gradient=false
 for(let g of groups.sort((a,b)=>b.values.length-a.values.length)){
  let P=g.values
  if(shadows>=6&&!transparent&&light&&max(g.hue)===0)P=P.filter(p=>diff(p,bg)>95)
  if(P.length<Math.max(2,peaks*.001))continue
  P.sort((a,b)=>max(a)+min(a)-max(b)-min(b))
  const at=f=>P[Math.floor((P.length-1)*f)]
  let ref=at(.5)
  if(!transparent&&light&&max(g.hue)===0&&max(at(.2))<4)ref=at(.1)
  const spread=diff(at(.08),at(.92))
  if((max(g.hue)>0||transparent||max(at(.2))>4)&&P.length>=5&&spread>14&&g.flat<P.length*.65)gradient=true
  // Preserve distinct solid fills separated by a clear brightness gap.
  if(g.flat>P.length*.5&&spread>30){
   let gap=P.findIndex((p,j)=>j>0&&diff(p,P[j-1])>28&&j>P.length*.05&&j<P.length*.95)
   if(gap>0){colors.push(P[Math.floor(gap/2)]);ref=P[Math.floor((P.length+gap)/2)]}
  }
  colors.push(ref)
 }
 if(!colors.length||(!gradient&&shadows<6&&partial<6))return
 const inks=transparent?colors:[bg,...colors]
 if(inks.length>n||!transparent&&colors.some(p=>diff(p,bg)<10))return
 return {inks,transparent,bg,shadows,gradient}
}
