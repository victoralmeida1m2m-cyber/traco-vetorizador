const $=s=>document.querySelector(s),el=id=>document.getElementById(id),c=$('canvas'),ctx=c.getContext('2d',{willReadFrequently:true}),stage=el('stage'),paper=el('paper'),result=el('result'),line=el('line'),save=el('save')
let fine=true,sub=1;let edits=new Map();let mode=1,split=.5,zoom=1,x=0,y=0,drag,mono=false,layers=[],worker,timer,sourceName,seq=0
function demo(){
 c.width=360;c.height=270;ctx.save();ctx.scale(.6,.6)
 const ink='#191b22',red='#f05035',white='#ffffff'
 function path(d,color=ink){ctx.fillStyle=color;ctx.fill(new Path2D(d))}
 ctx.fillStyle=white;ctx.fillRect(0,0,600,450)
 ctx.fillStyle=red;ctx.beginPath();ctx.arc(310,201,151,0,7);ctx.fill()
 ctx.fillStyle=white
 for(let i=0;i<6;i++)ctx.fillRect(130,152+i*17,360,2+i*1.25)
 path('M70 294L144 226 161 231 219 166 237 175 297 97 319 125 331 122 380 190 399 173 448 228 466 223 538 299 404 336 238 348Z')
 path('M170 250L219 175 232 190 216 184 205 213 201 207ZM226 230L298 108 282 157 295 145 270 189 273 173 250 217 255 192ZM305 128L320 149 330 135 373 202 344 177 347 192 319 160 325 177ZM341 263L400 182 392 208 407 201 387 234 389 220ZM411 201L450 241 435 234 440 248Z',white)
 path('M59 317Q150 261 259 294Q350 322 531 271L517 329Q300 404 59 317')
 function pine(a,b,h){
 ctx.save();ctx.translate(a,b);ctx.scale(h/100,h/100)
 path('M-2 0L-2 -16 -26 -10 -15 -21 -24 -19 -11 -33 -20 -30 -9 -45 -17 -42 -8 -58 -12 -56 -5 -73 -9 -71 0 -100 9 -71 5 -73 12 -56 8 -58 17 -42 9 -45 20 -30 11 -33 24 -19 15 -21 26 -10 2 -16 2 0')
 ctx.restore()
 }
 for(let [a,h] of [[75,89],[106,145],[138,102],[166,81],[197,62],[222,46],[377,44],[410,78],[439,59],[470,124],[503,161],[532,87]])pine(a,322,h)
 path('M50 312Q152 270 260 302Q345 324 422 295L550 319Q495 349 408 359L491 357Q401 379 298 375L371 388Q263 403 140 366L221 370Q154 359 89 338L168 349Z')
 path('M257 289Q395 298 310 316Q231 330 348 339Q451 352 289 381L231 375Q410 356 292 348Q119 329 279 311Q347 301 257 289',white)
 for(let [a,b,h] of [[127,112,1],[178,87,.67],[449,117,.75],[482,92,.51]]){ctx.save();ctx.translate(a,b);ctx.scale(h,h);path('M-26 -9Q-10 -11 0 -1Q9 -13 27 -12Q8 -6 1 8Q-8 -4 -26 -9');ctx.restore()}
 ctx.restore();load('Montanha.png')
}
function layout(){
 let sec=$('section'),h=sec.clientHeight-['#modes','.zoom','footer'].reduce((v,s)=>{let a=$(s),m=getComputedStyle(a);return v+a.offsetHeight+(s==='footer'?0:parseFloat(m.marginTop)+parseFloat(m.marginBottom))},0)-4
 let factor=Math.min((sec.clientWidth-40)/c.width,h/c.height)
 stage.style.width=c.width*factor+'px';stage.style.height=c.height*factor+'px';view()
}
function view(){
 let w=stage.clientWidth,h=stage.clientHeight
 x=Math.max(-w*(zoom-1)/2,Math.min(w*(zoom-1)/2,x));y=Math.max(-h*(zoom-1)/2,Math.min(h*(zoom-1)/2,y))
 paper.style.transform='translate('+x+'px,'+y+'px) scale('+zoom+')'
 let v=mode===0?100:mode===2?0:50+((split-.5)*100-x/w*100)/zoom
 c.style.clipPath='inset(0 '+(100-v)+'% 0 0)';result.style.clipPath='inset(0 0 0 '+v+'%)'
 line.style.left=split*100+'%';line.hidden=mode!==1
 document.querySelectorAll('em').forEach((a,i)=>a.hidden=mode!==1||(i?split>.82:split<.18))
 el('percent').textContent=Math.round(zoom*100)+'%'
 magicUI.frame()
 stage.style.background=el('grid').checked?'repeating-conic-gradient(#eee 0 25%,white 0 50%) 0/20px 20px':'white'
}
function scale(z){zoom=Math.min(16,Math.max(1,z));view()}
el('fit').onclick=()=>scale(1);el('more').onclick=()=>scale(zoom*1.5);el('less').onclick=()=>scale(zoom/1.5)
stage.onwheel=e=>{e.preventDefault();scale(zoom*(e.deltaY>0?.86:1.16))}
stage.onpointerdown=e=>{if(magicUI.start(e))return;stage.setPointerCapture(e.pointerId);drag={slide:line.contains(e.target)||zoom===1&&mode===1,x:e.clientX-x,y:e.clientY-y};move(e)}
function move(e){if(magicUI.move(e)||!drag)return
 if(drag.slide)split=Math.max(.03,Math.min(.97,(e.clientX-stage.getBoundingClientRect().left)/stage.clientWidth))
 else{x=e.clientX-drag.x;y=e.clientY-drag.y}view()}
stage.onpointermove=move;stage.onlostpointercapture=()=>{drag=null;magicUI.end()}
function tabs(id,fn){let buttons=[...el(id).children];buttons.forEach((b,i)=>b.onclick=()=>{buttons.forEach(a=>a.classList.toggle('active',a===b));fn(i)})}
tabs('modes',i=>{mode=i;view()})
tabs('types',i=>{mono=!!i;el('colors').hidden=mono;el('bgLabel').style.display=mono?'none':'';el('bw').hidden=!mono;queue()})
function load(name){
 edits.clear();sourceName=name;el('name').textContent=name;el('size').textContent=c.width+' × '+c.height+' px';el('thumb').src=c.toDataURL()
 zoom=1;split=.5;layout();queue()
}
function queue(){
 magicUI.clear()
 clearTimeout(timer);worker?.terminate();worker=null;save.disabled=true;
 el('details').textContent='Analisando…'
 el('stats').textContent=''
 result.replaceChildren();layers=[];el('swatches').replaceChildren()
 el('status').textContent='Vetorizando…'
 for(let r of el('settings').querySelectorAll('[type=range]')){
 r.style.setProperty('--pos',(r.value-r.min)/(r.max-r.min)*100+'%')
 r.previousElementSibling.lastElementChild.textContent=r.value+(['detail','smooth'].includes(r.id)?'%':r.id==='noise'?' px²':'')
 }
 timer=setTimeout(()=>{
 const current=worker=new Worker(fine?'fine.js?v=7':'worker.js?v=7',{type:'module'})
 worker.onerror=fail
 worker.onmessage=({data})=>{
 if(current!==worker)return
 current.terminate()
 el('details').textContent=(data.adjusted||0)+' formas ajustadas pela geometria'+(data.rebuilt?' · '+data.rebuilt+' por fonte':'')
 if(data.error)return fail()
 sub=data.s||1;layers=data.layers;el('swatches').replaceChildren()
 layers.forEach(l=>{
 let original=l.color;l.color=edits.get(original)||original;let a=document.createElement('input');a.type='color';a.value=l.color;a.title='Editar cor '+l.color;a.oninput=e=>{e.stopPropagation();l.color=a.value;edits.set(original,a.value);draw()};el('swatches').append(a)
 })
 el('magic').disabled=!layers.length;if(magicUI.ready())return;draw();save.disabled=!layers.length;el('status').textContent=layers.length?'Vetor pronto':'Sem formas • ajuste os controles'
 }
 let img=ctx.getImageData(0,0,c.width,c.height),config={img,rebuild:el("rebuild").checked,round:el('round').checked,straight:el('straight').checked,uniform:el('uniform').checked,mono,inv:el('inv').checked,remove:el('remove').checked}
 el('settings').querySelectorAll('[type=range]').forEach(r=>config[r.id]=+r.value)
 worker.postMessage(config,[img.data.buffer])
 },150)
}
function fail(){if(magicUI.ready())return;el('details').textContent='Processamento interrompido.';el('status').textContent='Falha ao vetorizar';message('Tente reduzir a imagem ou a quantidade de cores.')}
function svg(out=false){
 if(magicUI.ready())return magicUI.svg(out)
 return '<svg xmlns="http://www.w3.org/2000/svg" width="'+c.width+'" height="'+c.height+'" viewBox="0 0 '+c.width+' '+c.height+'"><g transform="translate(0 '+c.height+') scale('+(.1/sub)+' '+(-.1/sub)+')" fill-rule="evenodd">'+layers.map(l=>'<g '+(out?'fill="none" stroke="#5737cd" stroke-width="'+(5*sub)+'"':'fill="'+l.color+'"')+'>'+l.paths.map(d=>'<path d="'+d+'"/>').join('')+'</g>').join('')+'</g></svg>'
}
function draw(){result.innerHTML=svg(el('outline').classList.contains('active'));if(magicUI.ready()){magicUI.frame();return}el('stats').textContent=layers.reduce((n,l)=>n+l.paths.length,0)+' caminhos · '+layers.length+(layers.length===1?' cor':' cores')}
el('outline').onclick=()=>{el('outline').classList.toggle('active');if(mode===0)el('modes').lastElementChild.click();draw()}
el('settings').oninput=e=>e.target.id==='grid'?view():queue()
el('reset').onclick=()=>{if(!magicUI.discard())return;edits.clear();el('settings').reset();el('profiles').firstElementChild.click();el('types').firstElementChild.click();el('outline').classList.remove('active');view()}
save.onclick=()=>{
 let a=document.createElement('a');a.href=URL.createObjectURL(new Blob([svg()],{type:'image/svg+xml'}));a.download=sourceName.replace(/\.[^.]+$/,'')+'.svg';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}
function message(s){el('toast').textContent=s;el('toast').hidden=false;setTimeout(()=>el('toast').hidden=true,4500)}
async function upload(f){
 if(!f||!magicUI.discard())return
 let id=++seq
 try{
 if(!/^image\/(png|jpeg|webp|bmp)$/.test(f.type))throw Error()
 let img=await createImageBitmap(f);if(id!==seq)return
 let k=Math.min(1,4096/Math.max(img.width,img.height),Math.sqrt(4500000/(img.width*img.height)))
 c.width=Math.max(1,Math.round(img.width*k));c.height=Math.max(1,Math.round(img.height*k));ctx.drawImage(img,0,0,c.width,c.height);img.close()
 if(k<1)message('Imagem reduzida para '+c.width+' × '+c.height+' px para processamento local.')
 load(f.name||'Imagem.png')
 }catch{message('Use uma imagem PNG, JPEG, BMP ou WebP válida.')}
}
el('openFile').onclick=el('swap').onclick=()=>el('file').click()
el('file').onchange=e=>{upload(e.target.files[0]);e.target.value=''}
window.ondragover=e=>e.preventDefault();window.ondrop=e=>{e.preventDefault();upload(e.dataTransfer.files[0])}
window.onpaste=e=>{if(e.clipboardData.files.length)upload(e.clipboardData.files[0])}
const magicUI=makeLayers();window.onresize=layout;demo();document.fonts.ready.then(layout)

tabs('profiles',i=>{
 fine=!i
 el("restorePanel").hidden=!fine;el("inkControls").hidden=!fine
 el('hint').textContent=fine?'Preserva traços finos, acentos e vazados.':'Suaviza detalhes e reduz pontos isolados.'
 for(let [id,value] of Object.entries(fine?{detail:96,smooth:66,noise:0,threshold:128,weight:0}:{detail:85,smooth:72,noise:3,threshold:150}))el(id).value=value
 queue()
})
