import {mkdirSync,copyFileSync,readFileSync,writeFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
mkdirSync('dist',{recursive:true})
const copy=(file,name=file.split('/').pop())=>copyFileSync(file,'dist/'+name)
for(const file of 'index.html app.js magic.js style.css geometry.js fine.js worker.js trace.mjs typography.js shading.js outlines.js i.woff2 fonts-OFL.txt GPL.txt inter.txt lucide.txt extract.js segment.js'.split(' '))copy(file)
const lib='node_modules/'
for(const file of ['tesseract.js/dist/tesseract.min.js','tesseract.js/dist/worker.min.js','tesseract.js-core/tesseract-core-lstm.wasm.js','onnxruntime-web/dist/ort.wasm.min.js','onnxruntime-web/dist/ort-wasm-simd.wasm','onnxruntime-web/dist/ort-wasm.wasm','@rmbg/model-u2netp/u2netp.onnx','tesseract.js/dist/worker.min.js.LICENSE.txt','tesseract.js/dist/tesseract.min.js.LICENSE.txt'])copy(lib+file)
writeFileSync('dist/por.traineddata',gunzipSync(readFileSync(lib+'@tesseract.js-data/por/4.0.0_best_int/por.traineddata.gz')))
copy(lib+'tesseract.js/LICENSE.md','Tesseract-LICENSE.txt')
copy(lib+'tesseract.js-core/LICENSE','Tesseract-core-LICENSE.txt')
copy('NOTICE.txt')
