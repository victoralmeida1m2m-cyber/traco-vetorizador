import {contours,bounds} from './geometry.js?v=6'
import outlines from './outlines.js?v=6'

// Compare silhouettes on an equal-area grid. Input and reference share
// an even-odd scan converter, independent of browser fonts and hinting.
function rasterize(rings,box){
 const {x,y,w,h}=box,rows=Array.from({length:32},()=>[])
 for(const P of rings){
  let [a,b]=P.at(-1)
  for(const [u,v] of P){
   const lo=Math.max(0,Math.ceil(32*(Math.min(b,v)-y)/h-.5))
   const hi=Math.min(32,Math.ceil(32*(Math.max(b,v)-y)/h-.5))
   for(let j=lo;j<hi;j++){
    const t=(y+(j+.5)*h/32-b)/(v-b)
    rows[j].push(Math.max(0,Math.min(32,Math.round(32*(a+(u-a)*t-x)/w))))
   }
   a=u;b=v
  }
 }
 return Int32Array.from(rows,row=>{
  row.sort((a,b)=>a-b)
  let mask=0
  for(let i=1;i<row.length;i+=2) mask|=2**row[i]-2**row[i-1]
  return mask
 })
}
function curves(cmds){
 const rings=[];let P
 for(const [op,a,b,c,d,e,f] of cmds){
  if(op==='M'){P=[];rings.push(P)}
  if(op==='C'){
   const [x,y]=P.at(-1)
   for(let j=1;j<=10;j++){
    const t=j/10,s=1-t
    P.push([s**3*x+3*s*s*t*a+3*s*t*t*c+t**3*e,s**3*y+3*s*s*t*b+3*s*t*t*d+t**3*f])
   }
  }else if(op!=='Z')P.push([a,b])
 }
 return rings
}
function count(v){
 v-=(v>>>1)&0x55555555
 v=(v&0x33333333)+((v>>>2)&0x33333333)
 return (((v+(v>>>4))&0x0f0f0f0f)*0x01010101)>>>24
}
let models
function match(item,partial=false){
 if(!models)models=outlines.map(([char,aspect,cmd])=>{
  const rings=curves(cmd)
  return {char,aspect,cmd,n:rings.length,bits:rasterize(rings,{x:0,y:0,w:1000,h:1000})}
 })
 const input=rasterize(item.rings,item),ratio=item.w/item.h
 let best=0,pick
 for(const m of models){
  if(!partial&&m.n!==item.rings.length)continue
  const delta=Math.abs(Math.log(ratio/m.aspect))
  if(delta>.54)continue
  let difference=0,total=0
  for(let i=0;i<32;i++){
   difference+=count(input[i]^m.bits[i])
   total+=count(input[i]|m.bits[i])
  }
  const score=1-difference/total-.035*delta
  if(score>best){best=score;pick=m}
 }
 return {score:best,model:pick}
}
function draw(box,model){
 return model.cmd.map(([op,...args])=>op+args.map((v,i)=>Math.round(100*(i%2?box.y+box.h*v/1000:box.x+box.w*v/1000))/100).join(' ')).join('')
}
const median=a=>a.sort((a,b)=>a-b)[a.length>>1]
function boxFor(path,i,unit){
 if(path.length>45000)return
 const rings=contours(path)
 if(!rings.length||rings.length>5||rings.some(P=>P.length>6000||P.length<3))return
 const [cx,cy,a,b]=bounds(rings[0])
 if(b<unit*4||a<unit||a/b>2.2||a/b<.065)return
 return {i,rings,x:cx-a,y:cy-b,w:2*a,h:2*b,cy}
}
// Derive rows from neighboring glyphs. A tall connected component may
// span two rows. Split only if both resulting shapes match independently.
export function restore(paths,unit,width,height){
 const out=new Map()
 if(paths.length<3||paths.length>2000)return out
 const boxes=paths.map((p,i)=>boxFor(p,i,unit)).filter(Boolean)
 const rows=[]
 for(const box of boxes.sort((a,b)=>a.cy-b.cy)){
  const row=rows.find(r=>Math.abs(r.cy-box.cy)<r.h*.22&&box.h/r.h>.74&&box.h/r.h<1.33)
  if(row)row.items.push(box)
  else rows.push({cy:box.cy,h:box.h,items:[box]})
 }
 const lines=[]
 for(const r of rows){
  if(r.items.length<3)continue
  const y=median(r.items.map(b=>b.y)),top=median(r.items.map(b=>b.y+b.h)),h=top-y
  const candidates=[]
  for(const b of r.items){
   if(b.y+b.h>=height*unit-unit*.25||b.y<=unit*.25||b.x<=unit*.25||b.x+b.w>=width*unit-unit*.25)continue
   let m=match(b)
   // A closed aperture can look like a counter, e.g. in a distressed S.
   // Only open it for a strong shape match well above the competing score.
   if(m.score<.84&&b.rings.length===2){
    const alt=match(b,true)
    if(alt.score>.91&&alt.score>m.score+.09&&/^[SsCc]$/.test(alt.model.char))m=alt
   }
   if(m.score>=.855)candidates.push({b,...m})
  }
  if(candidates.length<3||candidates.length<r.items.length*.48)continue
  lines.push({y,top,h})
  for(const {b,model} of candidates){
   let rect={...b}
   // Keep natural overshoot on bowls. Align only near-baseline flat terminals.
   if(/^[AEFHIKLMNTVWXZ1]$/.test(model.char)){
    const low=Math.abs(b.y-y)<h*.035?y:b.y
    const high=Math.abs(b.y+b.h-top)<h*.035?top:b.y+b.h
    rect.y=low;rect.h=high-low
   }
   out.set(b.i,draw(rect,model))
  }
 }
 for(const b of boxes){
  if(out.has(b.i))continue
  for(let i=1;i<lines.length;i++){
   const lower=lines[i-1],upper=lines[i],gap=upper.y-lower.top
   if(gap<unit*3||gap>lower.h*.65||Math.abs(b.y-lower.y)>lower.h*.07||Math.abs(b.y+b.h-upper.top)>upper.h*.09)continue
   const piece=(y,top)=>{
    const X=b.rings[0].filter(p=>p[1]>=y&&p[1]<=top).map(p=>p[0])
    return {...b,x:Math.min(...X),w:Math.max(...X)-Math.min(...X),y,h:top-y}
   }
   const l=piece(b.y,lower.top),u=piece(upper.y,b.y+b.h)
   if(!(l.w>unit&&u.w>unit))continue
   const one=match(l,true),two=match(u,true)
   if(one.score<.87||two.score<.87||one.model.n!==1||two.model.n!==1)continue
   let model=two.model
   if(model.char==='C'||model.char==='c'){
    const mark=models.slice(models.indexOf(model)+1,models.indexOf(model)+55).find(m=>m.char===(model.char==='C'?'Ç':'ç'))
    if(!mark)continue
    model=mark
    const extra=Math.min(gap*.78,u.h*.25)
    u.h+=extra;u.y-=extra
   }else continue
   out.set(b.i,draw(l,one.model)+draw(u,model))
  }
 }
 return out
}

// Suggestions are only shown in the editable text dialog.
export function suggest(paths,unit){
 if(paths.length>120)return ''
 return paths.map((p,i)=>boxFor(p,i,unit)).filter(Boolean).sort((a,b)=>a.x-b.x).map(b=>{
  const result=match(b)
  return result.score>.79?result.model.char:'?'
 }).join('')
}
