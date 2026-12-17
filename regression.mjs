// Run with Node 22+ and @resvg/resvg-js installed. Optional baseline directory.
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {Resvg} from '@resvg/resvg-js'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
const baseline=process.argv[2], dir=process.env.RESULTS
globalThis.window={};globalThis.self=globalThis;globalThis.onmessage=null
const env=process
globalThis.process=undefined
let result
globalThis.postMessage=r=>result=r
async function engine(url){
 await import(url)
 return onmessage
}
const old=baseline&&await engine(pathToFileURL(resolve(baseline,'fine.js')))
const fine=await engine('./fine.js'),art=await engine('./worker.js')
const cases=['DejaVu Serif','DejaVu Sans Mono','Caveat','Lato','Playfair Display'].map((font,i)=>'<text x="9" y="86" font-family="'+font+'" font-size="76" font-weight="700">'+['Régua','04%','Lua','B','Q8'][i]+'</text>')
cases.push('<path d="M10 10H42V90H10Z M65 90L97 10H120L152 90H131L109 30L85 90Z"/><circle cx="207" cy="50" r="34" fill="none" stroke="#000" stroke-width="12"/>',
'<path d="M10 15H60Q100 15 100 50T60 85H10Z M30 32V68H60C90 68 90 32 60 32Z" fill-rule="evenodd"/><path d="M185 6L198 36L235 40L209 63L215 97L185 79L153 97L160 63L134 40L171 36Z"/>',
'<path d="M10 30Q80 100 112 30T224 60" fill="none" stroke="black" stroke-width="3"/><circle cx="18" cy="75" r="3"/>')
const scores=[]
for(const scale of [.5,1,2])for(const [id,body] of cases.entries()){
 const w=260*scale,h=108*scale
 const svg=content=>'<svg xmlns="http://www.w3.org/2000/svg" width="'+w+'" height="'+h+'">'+content+'</svg>'
 const render=content=>new Resvg(svg(content)).render()
 const ref=render('<g transform="scale('+scale+')">'+body+'</g>').pixels
 const data=Buffer.alloc(ref.length)
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const i=(y*w+x)*4
  const shift=Math.round(scale*(.77*Math.sin(y*1.64/scale)+.44*Math.sin(y*.42/scale)))
  const a=x+shift>=0&&x+shift<w?ref[i+shift*4+3]:0
  if(id%2){data[i+3]=a}
  else{data.fill(255-a,i,i+3);data[i+3]=255}
 }
 const opts={img:{data,width:w,height:h},n:2,mono:true,inv:false,threshold:128,uniform:true,remove:true,weight:0,detail:96,noise:0,smooth:66,rebuild:false}
 async function run(fn,enable=true){
  await fn({data:{...opts,straight:enable,round:enable}})
  assert(!result.error,result.error)
  const t=.1/(result.s||1),paths=result.layers.flatMap(l=>l.paths)
  assert(paths.length&&!paths.some(p=>/NaN|Infinity/.test(p)))
  const out='<g transform="translate(0 '+h+') scale('+t+' '+(-t)+')" fill-rule="evenodd">'+paths.map(d=>'<path d="'+d+'"/>').join('')+'</g>'
  const a=render(out).pixels
  let union=0,inter=0
  for(let i=3;i<a.length;i+=4){union+=Math.max(ref[i],a[i]);inter+=Math.min(ref[i],a[i])}
  const edge=[]
  if(id===5)for(let y=18*scale;y<80*scale;y++){
   let ink=0
   for(let x=0;x<24*scale;x++)ink+=a[(y*w+x)*4+3]/255
   edge.push(ink)
  }
  return {score:inter/union,rings:paths.join('').match(/m/ig)?.length,edge:Math.sqrt(edge.reduce((s,v)=>s+(v-scale*14)**2,0)/edge.length),out}
 }
 const raw=await run(fine,false),now=await run(fine),before=old?await run(old):raw
 assert.equal(raw.rings,now.rings)
 assert(now.score>.55)
 if(id===5){
  const rotated=Buffer.alloc(data.length)
  for(let y=0;y<h;y++)for(let x=0;x<w;x++)rotated[4*(x*h+h-y-1)+3]=data[4*(y*w+x)+3]
  await fine({data:{...opts,img:{data:rotated,width:h,height:w}}})
  assert(!result.error&&result.layers[0].paths.length===3)
 }
 const illustration=await run(art),base=await run(art,false)
 assert.equal(illustration.rings,base.rings)
 scores.push([before.score,now.score])
 console.log(scale,id,before.score.toFixed(4),now.score.toFixed(4),id===5?[before.edge,now.edge]:'')
 if(dir&&scale===2&&id===5){
  fs.writeFileSync(dir+'/compare.json',JSON.stringify([before.out,now.out]))
  fs.writeFileSync(dir+'/input.raw',data)
 }
}
console.log('means', [0,1].map(i=>scores.reduce((a,b)=>a+b[i],0)/scores.length),'improved',scores.filter(([a,b])=>b>a).length)
globalThis.process=env
