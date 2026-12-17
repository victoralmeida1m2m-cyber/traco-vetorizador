function makeLayers(){
 let original=false,job=null,lastTap=null
 let stack=null,selected=new Set(),serial=0,undo=[],redo=[],gesture=null,dirty=false,editing=false
 const panel=el('editor'),list=el('stack'),frame=document.createElement('div')
 frame.id='frame';frame.hidden=true
 frame.innerHTML='<button id="handle" aria-label="Redimensionar"></button>'
 stage.append(frame)
 const escape=s=>s.replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';')
 const matrix=m=>[m.a,m.b,m.c,m.d,m.e,m.f]
 const identity=[1,0,0,1,0,0]
 const box=(x,y,w,h)=>({x,y,w,h})
 function bounds(parts){
  let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity
  for(const {m:[a,b,c,d,e,f],rect:{x,y,w,h}} of parts){
   for(const u of [x,x+w])for(const v of [y,y+h]){
    const X=a*u+c*v+e,Y=b*u+d*v+f
    left=Math.min(left,X);right=Math.max(right,X);top=Math.min(top,Y);bottom=Math.max(bottom,Y)
   }
  }
  return box(left,top,Math.max(.001,right-left),Math.max(.001,bottom-top))
 }
 const chosen=()=>stack.filter(l=>selected.has(l.id))
 const pieces=()=>chosen().flatMap(l=>l.parts)
 const make=(parts,name,locked=false)=>({id:++serial,name,locked,parts,hidden:false})
 const byId=id=>stack.find(l=>l.id===id)
 function build(){
  draw()
  const paths=[...result.querySelectorAll('path')]
  if(paths.length>4000){message('Há mais de 4.000 formas. Aumente a remoção de ruído e tente novamente.');return false}
  const factor=.1/sub
  let k=0
  stack=[]
  for(const layer of layers){
   const parts=layer.paths.map(d=>{
    const {x,y,width,height}=paths[k++].getBBox()
    return {d,color:layer.color,rect:box(x*factor,c.height-(y+height)*factor,width*factor,height*factor),m:identity}
   })
   // Preserve compound paths. Cluster only disjoint, similarly sized
   // silhouettes on a common baseline within a single ink.
   const rows=[],free=[]
   for(const p of parts.sort((a,b)=>a.rect.x-b.rect.x)){
    const {x,y,w,h}=p.rect
    if(k===parts.length&&w>=c.width*.995&&h>=c.height*.995){
     stack.push(make([p],'Fundo',true));continue
    }
    if(w>h*2.2||h<4||w<1){free.push(p);continue}
    const row=rows.find(r=>Math.abs(y+h-r.base)<h*.19&&h/r.h>.7&&h/r.h<1.42&&x-r.end>=-.04*h&&x-r.end<.4*h)
    if(row){row.parts.push(p);row.end=x+w}
    else rows.push({base:y+h,h,end:x+w,parts:[p]})
   }
   for(const r of rows)if(r.parts.length<2)free.push(...r.parts)
   for(const r of rows.filter(r=>r.parts.length>1)){
    const b=bounds(r.parts)
    for(let i=free.length-1;i>=0;i--){
     const {x,y,w,h}=free[i].rect
     if(h<b.h*.38&&w<b.h*.7&&x>=b.x&&x+w<=b.x+b.w&&y+h<=b.y+b.h*.12&&y+h>b.y-.28*b.h)r.parts.push(...free.splice(i,1))
    }
    stack.push(make(r.parts,'Bloco '+(serial+1)))
   }
   for(const p of free)stack.push(make([p],'Forma '+(serial+1)))
  }
  return true
 }
 function content(parts,out=false){
  return parts.map(p=>{
   const paint=out?'fill="none" stroke="#5737cd" stroke-width="0.5"':'fill="'+p.color+'"'
   const shape=p.image?'<image x="'+p.rect.x+'" y="'+p.rect.y+'" width="'+p.rect.w+'" height="'+p.rect.h+'" href="'+p.image+'" preserveAspectRatio="none" />':p.text?'<text x="'+p.rect.x+'" y="'+(p.rect.y+p.rect.h*.81)+'" font-size="'+p.rect.h+'" font-family="'+escape(p.font)+'" font-weight="'+(p.bold?700:400)+'" textLength="'+p.rect.w+'" lengthAdjust="spacingAndGlyphs" xml:space="preserve">'+escape(p.text)+'</text>':
    '<path transform="translate(0 '+c.height+') scale('+(.1/sub)+' '+(-.1/sub)+')" d="'+p.d+'" '+(out?'stroke-width="'+(5*sub)+'"':'')+'/>'
   return '<g transform="matrix('+p.m.join(' ')+')" '+paint+'>'+shape+'</g>'
  }).join('')
 }
 function svg(out){
  return '<svg xmlns="http://www.w3.org/2000/svg" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" width="'+c.width+'" height="'+c.height+'" viewBox="0 0 '+c.width+' '+c.height+'" fill-rule="evenodd">'+stack.filter(l=>!l.hidden).map(l=>'<g id="layer-'+l.id+'" inkscape:groupmode="layer" inkscape:label="'+escape(l.name)+'" data-layer="'+l.id+'" '+(l.locked?'data-locked=""':'')+'><title>'+escape(l.name)+'</title>'+content(l.parts,out)+'</g>').join('')+'</svg>'
 }
 function position(){
  frame.hidden=!editing||mode!==2||!selected.size
  if(frame.hidden)return
  const {x,y,w,h}=bounds(pieces()),a=paper.getBoundingClientRect(),s=stage.getBoundingClientRect()
  const k=a.width/c.width
  Object.assign(frame.style,{left:a.left-s.left+x*k+'px',top:a.top-s.top+y*k+'px',width:w*k+'px',height:h*k+'px'})
 }
 function snapshot(){
  return {stack:stack.map(l=>({...l,parts:l.parts.map(p=>({...p}))})),selection:[...selected]}
 }
 function remember(state=snapshot()){
  dirty=true;undo.push(state);if(undo.length>40)undo.shift();redo=[]
 }
 function history(from,to){
  if(!from.length)return
  to.push(snapshot());const previous=from.pop()
  stack=previous.stack;selected=new Set(previous.selection);dirty=undo.length>0;render()
 }
 const icons={hide:'M2 12Q12 -2 22 12Q12 26 2 12Z M15 12A3 3 0 1 1 9 12A3 3 0 1 1 15 12',show:'M3 3L21 21M2 12Q12 -2 22 12Q12 26 2 12Z',lock:'M5 10H19V21H5Z M8 10V7A4 4 0 0 1 16 7',unlock:'M5 10H19V21H5Z M8 10V7A4 4 0 0 1 16 7V10'}
 function icon(action,label){
  return '<button data-action="'+action+'" aria-label="'+label+'" title="'+label+'"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linejoin="round"><path d="'+icons[action]+'"/></svg></button>'
 }
 function render(scroll=false){
  draw()
  if(original)el('liveText').disabled=!stack.some(l=>l.parts.some(p=>p.sourceText))
  const set=chosen(),one=set[0],multiple=set.length>1
  el('stats').textContent=stack.filter(l=>!l.hidden).length+' de '+stack.length+' camadas visíveis'
  save.disabled=!stack.some(l=>!l.hidden)
  el('undo').disabled=!undo.length;el('redo').disabled=!redo.length
  el('inspector').hidden=!one
  el('group').disabled=!multiple
  el('splitGroup').disabled=!set.some(l=>l.parts.length>1)
  if(one){
   const bitmap=pieces().some(p=>p.image)
   el('paint').hidden=bitmap
   el('paint').value=one.parts[0].color||'#000000'
   el('layerName').disabled=multiple;el('layerName').value=multiple?set.length+' selecionadas':one.name
   el('editText').textContent=!multiple&&one.parts.length===1&&(one.parts[0].text||one.parts[0].sourceText)?'Editar texto':'Converter em texto editável'
   el('raise').disabled=selected.has(stack.at(-1).id)&&!multiple
   el('lower').disabled=stack.indexOf(one)===(stack[0].locked&&stack[0].name==='Fundo'?1:0)&&!multiple
  }
  el('count').textContent=stack.length+' camadas'
  list.innerHTML=stack.slice().reverse().map(l=>{
   const b=bounds(l.parts)
   return '<div class="item '+(selected.has(l.id)?'current ':'')+(l.hidden?'muted':'')+'" data-id="'+l.id+'"><button class="choose" data-action="pick" title="'+escape(l.name)+'"><svg viewBox="'+[b.x,b.y,b.w,b.h].join(' ')+'" fill-rule="evenodd">'+content(l.parts)+'</svg><span>'+escape(l.name)+'</span></button>'+icon(l.hidden?'show':'hide',l.hidden?'Mostrar':'Ocultar')+icon(l.locked?'unlock':'lock',l.locked?'Desbloquear':'Bloquear')+'</div>'
  }).join('')
  if(scroll)list.querySelector('.current')?.scrollIntoView({block:'nearest'})
 }
 function pick(l,add){
  if(!add)selected.clear()
  if(l&&!l.locked&&!l.hidden){
   if(add&&selected.has(l.id))selected.delete(l.id)
   else selected.add(l.id)
  }
 }
 function vector(){if(mode!==2)el('modes').lastElementChild.click()}
 list.onclick=e=>{
  const btn=e.target.closest('button');if(!btn)return
  const l=byId(+btn.closest('.item').dataset.id),a=btn.dataset.action
  if(a==='pick'){
   if(l.locked||l.hidden)return message(l.hidden?'Mostre a camada para editar.':'Desbloqueie a camada para editar.')
   vector();pick(l,e.shiftKey||e.ctrlKey||e.metaKey)
  }else{
   remember();selected.delete(l.id)
   if(a==='show'||a==='hide')l.hidden=!l.hidden
   else l.locked=!l.locked
  }
  render()
 }
 function apply(parts,transform,initial){
  parts.forEach((p,i)=>p.m=matrix(transform.multiply(new DOMMatrix(initial?initial[i]:p.m))))
 }
 function transform(size,angle=0){
  const ps=pieces(),b=bounds(ps),x=b.x+b.w/2,y=b.y+b.h/2
  apply(ps,new DOMMatrix().translate(x,y).rotate(angle).scale(size).translate(-x,-y))
 }
 function order(up){
  const delta=up?1:-1
  for(let i=up?stack.length-2:1;up?i>=0:i<stack.length;i-=delta){
   const other=stack[i+delta]
   if(selected.has(stack[i].id)&&!selected.has(other.id)&&!(other.locked&&other.name==='Fundo'))[stack[i],stack[i+delta]]=[other,stack[i]]
  }
 }
 function replace(ls){
  const i=stack.findLastIndex(l=>selected.has(l.id))
  stack.splice(i+1,0,...ls);stack=stack.filter(l=>!selected.has(l.id));selected=new Set(ls.map(l=>l.id))
 }
 const actions={
  group:()=>replace([make(pieces(),'Grupo '+(serial+1))]),
  splitGroup:()=>{stack=stack.flatMap(l=>{
   if(!selected.has(l.id)||l.parts.length===1)return [l]
   selected.delete(l.id)
   return l.parts.map(p=>{const a=make([p],p.text||'Forma '+(serial+1));selected.add(a.id);return a})
  })},
  trash:()=>replace([]),raise:()=>order(true),lower:()=>order(false),
  grow:()=>transform(1.1),shrink:()=>transform(1/1.1),turn:()=>transform(1,15),
  copyLayer:()=>{
   const copies=chosen().map(l=>make(l.parts.map(p=>({...p})),l.name+' • cópia'))
   const delta=Math.min(c.width,c.height)*.035
   apply(copies.flatMap(l=>l.parts),new DOMMatrix().translate(delta,delta))
   stack.push(...copies);selected=new Set(copies.map(l=>l.id))
  }
 }
 for(const [id,action] of Object.entries(actions))el(id).onclick=()=>{
  if(!selected.size)return
  vector();remember();action();render(true)
 }
 el('undo').onclick=()=>history(undo,redo)
 el('redo').onclick=()=>history(redo,undo)
 el('layerName').onchange=e=>{
  if(selected.size!==1)return
  remember();const l=chosen()[0];l.name=e.target.value.trim()||l.name;render()
 }
 el('paint').onchange=e=>{remember();for(const p of pieces())p.color=e.target.value;render()}
 let adding=false
 async function textDialog(create){
  vector();adding=create
  const ps=create?[]:pieces(),existing=ps.length===1&&ps[0].text?ps[0]:null
  el('words').value=existing?.text||ps.filter(p=>p.sourceText).map(p=>p.sourceText).join(' ')
  el('font').value=existing?.font||'Arial';el('bold').checked=existing?.bold??ps[0]?.bold??true
  el('textHeading').textContent=create?'Adicionar texto':existing?'Editar texto':'Converter em texto'
  el('textNote').textContent=create?'O texto ficará editável no SVG.':existing?'Escolha a fonte e altere o conteúdo.':'Confira a sugestão ou digite o texto. Aplicar substitui as formas selecionadas pela fonte escolhida.'
  if(ps.some(p=>p.sourceText))el('textNote').textContent='Revise os caracteres reconhecidos. A fonte escolhida substituirá o recorte original.'
  el('textBox').showModal();el('words').focus()
  if(!create&&!existing&&ps.every(p=>p.d)){
   try{
    const {suggest}=await import('./typography.js?v=8')
    if(el('textBox').open&&!el('words').value)el('words').value=suggest(ps.map(p=>p.d),10*sub)
   }catch{message('Digite o texto para substituir a seleção.')}
  }
 }
 el('addText').onclick=()=>textDialog(true)
 el('editText').onclick=()=>textDialog(false)
 el('cancelText').onclick=()=>el('textBox').close()
 el('textForm').onsubmit=e=>{
  e.preventDefault()
  const text=el('words').value.trim(),font=el('font').value,bold=el('bold').checked
  if(!text)return el('words').focus()
  const ps=adding?[]:pieces(),prev=ps.length===1&&ps[0].text?ps[0]:null
  const source=ps.length===1&&ps[0].sourceText?ps[0]:null
  const b=prev?prev.rect:source?source.rect:ps.length?bounds(ps):box(0,0,0,c.height*.12)
  ctx.save();ctx.font=(bold?'bold ':'')+'100px "'+font+'"'
  let w=ctx.measureText(text).width*b.h/100;ctx.restore()
  if(!adding&&!prev)w=b.w
  w=Math.min(w,c.width)
  const rect=adding?box((c.width-w)/2,(c.height-b.h)/2,w,b.h):box(b.x,b.y,w,b.h)
  const layer=make([{text,font,bold,rect,color:ps[0]?.color||'#222233',m:prev?.m||source?.m||identity}],text)
  remember()
  if(adding){stack.push(layer);selected=new Set([layer.id])}else replace([layer])
  el('textBox').close();render(true)
 }
 function start(e){
  if(!editing||mode!==2||e.button!==0)return false
  const resize=e.target.id==='handle'
  if(!resize){
   const hit=e.target.closest('[data-layer]')
   let l=hit&&byId(+hit.dataset.layer)
   if(original){
    const box=paper.getBoundingClientRect(),cursor=new DOMPoint((e.clientX-box.left)*c.width/box.width,(e.clientY-box.top)*c.height/box.height)
    l=stack.slice().reverse().find(item=>!item.locked&&!item.hidden&&item.parts.some(p=>{
     const q=cursor.matrixTransform(new DOMMatrix(p.m).inverse()),r=p.rect
     const x=Math.floor(q.x-r.x),y=Math.floor(q.y-r.y)
     return x>=0&&y>=0&&x<r.w&&y<r.h&&(p.sourceText||!p.alpha||p.alpha[y*r.w+x]>10)
    }))
   }
   const add=e.shiftKey||e.ctrlKey||e.metaKey
   if(!l||!selected.has(l.id)||add)pick(l,add)
   if(l&&!add&&selected.size===1&&lastTap?.id===l.id&&performance.now()-lastTap.time<430&&l.parts.some(p=>p.text||p.sourceText)){
    lastTap=null;textDialog(false);return true
   }
   lastTap=l?{id:l.id,time:performance.now()}:null
   render(true)
   if(!l||l.locked||add||!selected.size)return !!l
  }
  const ps=pieces()
  if(!ps.length)return false
  stage.setPointerCapture(e.pointerId)
  gesture={resize,ps,box:bounds(ps),old:ps.map(p=>p.m),x:e.clientX,y:e.clientY,k:c.width/paper.getBoundingClientRect().width}
  return true
 }
 function move(e){
  const g=gesture;if(!g)return false
  const dx=(e.clientX-g.x)*g.k,dy=(e.clientY-g.y)*g.k,b=g.box
  if(!g.moved&&Math.hypot(dx,dy)<2*g.k)return true
  if(!g.moved){lastTap=null;remember();g.moved=true}
  const scale=Math.max(.05,Math.min(30,1+(dx*b.w+dy*b.h)/(b.w*b.w+b.h*b.h)))
  const t=g.resize?new DOMMatrix().translate(b.x,b.y).scale(scale).translate(-b.x,-b.y):new DOMMatrix().translate(dx,dy)
  apply(g.ps,t,g.old)
  for(const l of chosen()){
   const node=result.querySelector('#layer-'+l.id)
   if(node)l.parts.forEach((p,i)=>node.children[i+1].setAttribute('transform','matrix('+p.m.join(' ')+')'))
  }
  position();return true
 }
 function end(){const moved=gesture?.moved;gesture=null;if(moved)render()}
 const release=document.createElement('button')
 release.id='retrace';release.textContent='Refazer vetorização';release.hidden=true
 el('settings').before(release)
 release.onclick=()=>{
  if(!discard())return
  clear();if(!layers.length)return queue()
  draw();el('magic').disabled=false;save.disabled=false
 }
 function show(on){
  release.hidden=on||!dirty
  el('sourceTools').hidden=on||dirty&&!original
  el('sourceBar').hidden=!original
  el('magic').hidden=on||dirty&&original
  el('heading').textContent=on?(original?'Editar imagem':'Editar vetor'):'Vetorização'
  el('outline').disabled=original
  el('settings').inert=!on&&dirty
  editing=on;panel.hidden=!on;el('settings').hidden=on
  stage.classList.toggle('editing',on);position()
 }
 function discard(){return !dirty||confirm('Esta ação refaz o vetor e descarta as edições de camadas. Continuar?')}
 function clear(){
  job?.abort();job=null;lastTap=null;original=false
  el('separate').textContent='Camadas mágicas';el('sourceNote').textContent='Separe textos, objetos e fundo da imagem original.'
  stack=null;selected.clear();serial=0;gesture=null;undo=[];redo=[];dirty=false;show(false);el('magic').disabled=true;list.replaceChildren()
 }
 el('magic').onclick=()=>{
  if(job)return
  if(original){clear();if(!layers.length)return queue();draw();el('magic').disabled=false}
  if(!stack&&!build())return
  el('guide').textContent='Arraste para mover. Use Shift + clique para selecionar várias camadas.'
  el('status').textContent='Camadas vetoriais'
  show(true);vector();render()
 }
 el('back').onclick=()=>{
  if(original)el('separate').textContent='Voltar às camadas mágicas'
  show(false);el('status').textContent='Vetor pronto'
  if(dirty)message('Camadas preservadas. Use Refazer vetorização para liberar os ajustes.')
 }
 // Keep completed edits visible until explicitly retracing.
 for(const event of ['pointerdown','keydown','click'])el('settings').addEventListener(event,e=>{
  if(!job&&stack&&!dirty&&e.target.id!=='grid'&&e.key!=='Tab'){
   clear();draw();el('magic').disabled=false;save.disabled=!layers.length
  }
 },true)
 window.addEventListener('keydown',e=>{
  if(!editing||gesture||el('textBox').open||e.target.matches('input,select,textarea'))return
  const cmd=e.ctrlKey||e.metaKey,key=e.key.toLowerCase()
  let action=cmd&&key==='z'?e.shiftKey?'redo':'undo':cmd&&key==='y'?'redo':cmd&&key==='d'?'copyLayer':cmd&&key==='g'?e.shiftKey?'splitGroup':'group':key==='delete'||key==='backspace'?'trash':e.shiftKey&&key==='pageup'?'raise':e.shiftKey&&key==='pagedown'?'lower':null
  if(action){e.preventDefault();el(action).click();return}
  if(key==='escape'){selected.clear();render();return}
  if(!selected.size||!key.startsWith('arrow'))return
  e.preventDefault();remember()
  const n=e.shiftKey?10:1
  apply(pieces(),new DOMMatrix().translate(key==='arrowleft'?-n:key==='arrowright'?n:0,key==='arrowup'?-n:key==='arrowdown'?n:0));render()
 })
 function openOriginal(){
  original=true;show(true);vector();render()
  el('guide').textContent='Arraste para mover. Clique duas vezes em um texto para editar.'
  el('status').textContent='Camadas mágicas'
  el('outline').classList.remove('active')
 }
 const note=el('sourceNote')
 el('separate').onclick=async()=>{
  if(original)return openOriginal()
  if(job){job.abort();job=null;note.textContent='Análise cancelada.';el('separate').textContent='Camadas mágicas';el('settings').inert=false;return}
  if(dirty&&!discard())return
  const controller=job=new AbortController()
  const timeout=setTimeout(()=>{if(job===controller)el('separate').click()},90000)
  el('separate').textContent='Cancelar análise'
  el('settings').inert=true
  try{
   const {items,warnings}=await separateArtwork(c,m=>{if(job===controller)note.textContent=m},controller.signal)
   if(job!==controller)return
   if(!items.length)throw Error('Sem conteúdo')
   for(const p of items){
    if(p.locked)continue
    const img=new Image();img.src=p.image;await img.decode()
    if(job!==controller)return
    const tile=document.createElement('canvas');tile.width=p.w;tile.height=p.h
    const g=tile.getContext('2d');g.drawImage(img,0,0)
    const rgba=g.getImageData(0,0,p.w,p.h).data
    p.alpha=Uint8Array.from({length:p.w*p.h},(_,i)=>rgba[4*i+3])
   }
   selected.clear();serial=0;undo=[];redo=[];dirty=false
   stack=items.map(p=>make([{...p,m:identity,rect:box(p.x,p.y,p.w,p.h)}],p.name,!!p.locked))
   const texts=items.filter(p=>p.sourceText).length
   el('analysis').textContent=texts+' textos · '+items.filter(p=>!p.sourceText&&!p.locked).length+' objetos. '+warnings.join(' ')
   el('liveText').disabled=!texts
   note.textContent='Imagem original separada.'
   el('outline').classList.remove('active')
   openOriginal()
  }catch(e){
   if(job===controller)note.textContent='Não foi possível separar a imagem. Tente outra imagem ou edite o vetor.'
  }finally{
   clearTimeout(timeout)
   if(job===controller){job=null;el('settings').inert=false;el('separate').textContent='Camadas mágicas'}
  }
 }
 el('liveText').onclick=()=>{
  const ps=stack.filter(l=>!l.locked).flatMap(l=>l.parts).filter(p=>p.sourceText)
  if(!ps.length)return
  remember()
  for(const p of ps){
   p.text=p.sourceText;p.font='Arial';delete p.image;delete p.alpha;delete p.sourceText
  }
  render();message('Revise a leitura e as fontes. Ctrl + Z restaura a aparência original.')
 }
 el('png').onclick=async()=>{
  const url=URL.createObjectURL(new Blob([svg()],{type:'image/svg+xml'}))
  try{
   const image=new Image();image.src=url;await image.decode()
   const output=document.createElement('canvas');output.width=c.width;output.height=c.height
   output.getContext('2d').drawImage(image,0,0)
   const a=document.createElement('a');a.download=sourceName.replace(/\.[^.]+$/,'')+'-camadas.png'
   const file=await new Promise(resolve=>output.toBlob(resolve,'image/png'))
   if(!file)throw Error('PNG')
   a.href=URL.createObjectURL(file);document.body.append(a);a.click();a.remove()
   setTimeout(()=>URL.revokeObjectURL(a.href),30000)
  }catch{message('Falha ao exportar PNG.')}finally{URL.revokeObjectURL(url)}
 }

 return {ready:()=>!!stack,svg,frame:position,start,move,end,discard,clear}
}
