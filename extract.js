// Source artwork stays in the browser. Only static model files are downloaded.
async function separateArtwork(source,progress,signal){
 const width=source.width,height=source.height
 const local=file=>new URL(file,location.href).href
 const warnings=[]
 let ocr,segmenter
 const stop=()=>{ocr?.terminate();segmenter?.terminate()}
 signal.addEventListener('abort',stop,{once:true})
 try{
  progress('Lendo textos…')
  let lines=[]
  try{
   if(!window.Tesseract)await new Promise((ok,fail)=>{
    const tag=document.createElement('script');tag.src=local('tesseract.min.js')
    tag.onload=ok;tag.onerror=fail;document.head.append(tag)
   })
   ocr=await Tesseract.createWorker('por',1,{
    workerPath:local('worker.min.js'),workerBlobURL:false,corePath:local('tesseract-core-lstm.wasm.js'),
    langPath:local('.'),gzip:false,cacheMethod:'none',errorHandler:()=>{},
    logger:m=>{if(m.status==='recognizing text')progress('Lendo textos · '+Math.round(100*m.progress)+'%')}
   })
   signal.throwIfAborted()
   const canvas=document.createElement('canvas'),ratio=Math.min(2,2400/Math.max(width,height))
   canvas.width=Math.round(width*ratio)||1;canvas.height=Math.round(height*ratio)||1
   const g=canvas.getContext('2d')
   g.fillStyle='white';g.fillRect(0,0,canvas.width,canvas.height);g.drawImage(source,0,0,canvas.width,canvas.height)
   await ocr.setParameters({tessedit_pageseg_mode:'11',user_defined_dpi:'300'})
   const {data}=await ocr.recognize(canvas,{}, {blocks:true,text:true})
   for(const block of data.blocks||[])for(const p of block.paragraphs)for(const line of p.lines){
    const text=line.text.trim(),{x0,y0,x1,y1}=line.bbox
    if(text.length<2||line.confidence<32||!/[\p{L}\p{N}]/u.test(text))continue
    lines.push({text,x:Math.floor(x0/ratio),y:Math.floor(y0/ratio),r:Math.ceil(x1/ratio),b:Math.ceil(y1/ratio),confidence:line.confidence})
   }
   // Re-read crowded text by projection when the first pass contains
   // uncertain characters. Suppress narrow bridges between baselines.
   if(lines.some(l=>l.confidence<77)&&width>80&&height>40){
    const src=source.getContext('2d').getImageData(0,0,width,height).data
    const lum=i=>src[4*i+3]<40?255:(src[4*i]+2*src[4*i+1]+src[4*i+2])/4
    let bg=0
    for(let j=0;j<width;j++)bg+=lum(j)+lum((height-1)*width+j)
    bg/=2*width
    const counts=new Uint32Array(height)
    for(let j=0;j<width*height;j++)if(Math.abs(lum(j)-bg)>65)counts[Math.floor(j/width)]++
    const spans=[]
    let start=-1
    for(let y=0;y<=height;y++){
     if(counts[y]>width*.048){if(start<0)start=y}
     else if(start>=0){if(y-start>10)spans.push([start,y]);start=-1}
    }
    if(spans.length>=2&&spans.length<=12){
     await ocr.setParameters({tessedit_pageseg_mode:'7'})
     for(const [start,end] of spans){
      const mid=(start+end)/2,old=lines.filter(l=>l.y<=mid&&l.b>=mid)
      if(!old.length||old.every(l=>l.confidence>80))continue
      const scale=Math.min(2,88/(end-start))
      const row=document.createElement('canvas')
      row.width=Math.ceil(width*scale)+40;row.height=Math.ceil((end-start)*scale)+40
      const rc=row.getContext('2d')
      rc.fillStyle='white';rc.fillRect(0,0,row.width,row.height)
      if(bg<120)rc.filter='invert(1)'
      rc.drawImage(source,0,start,width,end-start,20,20,width*scale,(end-start)*scale)
      const next=(await ocr.recognize(row,{}, {blocks:true})).data
      const line=next.blocks?.[0]?.paragraphs?.[0]?.lines?.[0]
      if(!line||line.confidence<45||line.confidence<Math.max(...old.map(l=>l.confidence))-5||line.text.trim().length<3)continue
      const {x0,x1}=line.bbox
      const x=Math.max(0,Math.floor((x0-20)/scale)),r=Math.min(width,Math.ceil((x1-20)/scale))
      if(x>Math.min(...old.map(l=>l.x))+6||r<Math.max(...old.map(l=>l.r))-6)continue
      lines=lines.filter(l=>!old.includes(l))
      lines.push({text:line.text.trim(),confidence:line.confidence,x,r,y:start,b:end})
     }
    }
   }
  }catch{warnings.push('Leitura de texto indisponível.')}
  ocr?.terminate();ocr=null;signal.throwIfAborted()
  progress('Separando os objetos…')
  const pixels=source.getContext('2d').getImageData(0,0,width,height)
  const result=await new Promise((resolve,reject)=>{
   segmenter=new Worker(local('segment.js?v=10'))
   const abort=()=>reject(new Error('cancelado'))
   signal.addEventListener('abort',abort,{once:true})
   segmenter.onmessage=({data})=>{
    if(data.status)return progress(data.status)
    if(data.error)return reject(new Error(data.error))
    resolve(data)
   }
   segmenter.onerror=abort
   segmenter.postMessage({pixels,lines},[pixels.data.buffer])
  })
  warnings.push(...result.warnings)
  return {items:result.items,warnings}
 }finally{stop();signal.removeEventListener('abort',stop)}
}
