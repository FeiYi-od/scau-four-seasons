// SPDX-License-Identifier: MIT
// node --import tsx scripts/inspection/contact-wire.mjs [--browser] [--runs=9] [--throttle=4] [--out=local/wire]
// Non-shipping experiment. Leave the source atlas and gzip files untouched.
// Browser runs compare preloaded packets, not simulated download speeds.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {mkdirSync,mkdtempSync,readFileSync,writeFileSync} from 'node:fs'
import {createServer} from 'node:http'
import {join,resolve,relative} from 'node:path'
import {fileURLToPath} from 'node:url'
import {parseArgs} from 'node:util'
import {gunzipSync,gzipSync} from 'node:zlib'
import {build} from 'esbuild'
import {contactWireStream,streamContactWire,decodeContactWire,encodeContactWire,maxContactWireBytes} from '../../src/content/contactWire.ts'

const root=fileURLToPath(new URL('../../',import.meta.url))
const {values:args}=parseArgs({options:{
  browser:{type:'boolean'},runs:{type:'string',default:'9'},throttle:{type:'string',default:'1'},
  out:{type:'string'},atlas:{type:'string',default:'content/campus/atlas.json'},
  layer:{type:'string',default:'campus/architecture.bin.gz'}
}})
const runs=Number(args.runs),rate=Number(args.throttle)
assert(Number.isInteger(runs)&&runs>=3&&runs<=40&&Number.isFinite(rate)&&rate>=1&&rate<=8)
const atlas=JSON.parse(readFileSync(resolve(root,args.atlas),'utf8'))
const refs=[atlas.contact,atlas.layers?.find(r=>r.path===args.layer)]
assert(refs.every(Boolean),'Expected a ground file and a matching --layer=... in --atlas=...')
const describe=b=>({bytes:b.length,sha256:createHash('sha256').update(b).digest('hex')})
const inflate=b=>gunzipSync(b,{maxOutputLength:maxContactWireBytes})
const median=v=>{
  const sorted=v.slice().sort((a,b)=>a-b)
  return (sorted[(v.length-1)>>1]+sorted[v.length>>1])/2
}
const round=n=>Math.round(10*n)/10
const packets=new Map()
const files=refs.map(({path,bytes,sha256},i)=>{
  const dir=resolve(root,'public'),file=resolve(dir,path)
  assert(!relative(dir,file).startsWith('..')&&bytes>0&&bytes<=8*1024*1024)
  const source=readFileSync(file)
  assert.deepEqual(describe(source),{bytes,sha256})
  const raw=inflate(source),start=performance.now(),filtered=encodeContactWire(raw)
  const wire=gzipSync(filtered,{level:8}),encodeMs=performance.now()-start
  const restored=decodeContactWire(inflate(wire),raw.length)
  assert(raw.equals(restored),'Restored bytes differ from the source')
  assert.deepEqual(describe(restored),describe(raw))
  assert.deepEqual(describe(source),{bytes,sha256})
  assert(wire.length<source.length,'Not beneficial; keep original')
  packets.set('/source'+i,source);packets.set('/wire'+i,wire)
  const view=new DataView(filtered.buffer),pages=view.getUint32(20,true),tables=view.getUint32(24,true)
  const scratchBytes=4*pages+2*(3*4096+8)
  const streamScratch=scratchBytes+28+(28+4+4*pages+8*tables)+Math.min(filtered.length,(tables?2:1)*1024*1024)
  return {
    path,source:{bytes,sha256},raw:describe(raw),filteredBytes:filtered.length,wire:describe(wire),
    exact:true,encodeMs:round(encodeMs),scratchBytes,
    // Typed arrays held by the benchmark, excluding HTTP fixture copies, GC,
    // engine queues, Blob internals and WebCrypto's private digest input.
    streamScratch,streamBuffers:wire.length+raw.length+streamScratch,
    sourceBuffers:bytes+raw.length,wireBuffers:wire.length+filtered.length+raw.length+scratchBytes
  }
})
for(const [i,f] of files.entries()){
  const payload=contactWireStream(packets.get('/wire'+i))
  const restored=await streamContactWire(payload,f.filteredBytes,f.raw.bytes)
  assert(inflate(packets.get('/source'+i)).equals(restored),'Streaming mismatch')
}
const sum=f=>files.reduce((total,r)=>total+f(r),0)
const saved=sum(x=>x.source.bytes-x.wire.bytes)
const report={codec:'WCT1',node:process.version,files,saved,
  percent:round(100*saved/sum(x=>x.source.bytes)),
  buffers:{source:sum(x=>x.sourceBuffers),wire:sum(x=>x.wireBuffers),stream:sum(x=>x.streamBuffers)}}
console.table(files.map(x=>({path:x.path,source:x.source.bytes,wire:x.wire.bytes,restored:x.raw.bytes,exact:x.exact})))
console.log('saved',saved,'bytes',report.percent+'%','live typed array sizes',report.buffers)

async function browserRun(){
  const {launch}=await import('../chrome.mjs')
  const mod=await build({entryPoints:[fileURLToPath(new URL('./contact-wire/browser.mjs',import.meta.url))],
    write:false,minify:true,format:'esm',platform:'browser',target:'es2022',bundle:true})
  const server=createServer((req,res)=>{
    if(req.url==='/'){res.setHeader('Content-Type','text/html');return res.end('<title>Contact transport</title>')}
    if(req.url==='/measure.mjs'){
      res.setHeader('Content-Type','text/javascript');return res.end(mod.outputFiles[0].contents)
    }
    if(!packets.has(req.url)){res.statusCode=404;return res.end()}
    res.setHeader('Content-Type','application/octet-stream');res.end(packets.get(req.url))
  })
  await new Promise((resolve,reject)=>server.once('error',reject).listen(0,'127.0.0.1',resolve))
  let browser
  try{
    browser=await launch()
    const page=await browser.newPage()
    await page.goto('http://127.0.0.1:'+server.address().port+'/')
    if(rate!==1){
      // CDP throttling affects the page but is not a reliable worker throttle.
      const client=await page.context().newCDPSession(page)
      await client.send('Emulation.setCPUThrottlingRate',{rate})
    }
    const result=await page.evaluate(async opts=>(await import('/measure.mjs')).measure(...opts),[files,runs,rate===1])
    const summary=[...new Set(result.samples.map(row=>row.mode))].map(mode=>{
      const rows=result.samples.filter(r=>r.mode===mode),warm=rows.slice(1)
      return {mode,cold:round(rows[0].total),warmMedian:round(median(warm.map(r=>r.total))),
        inflateAndRestoreMedian:files.map((_,i)=>round(median(warm.map(r=>{
          const m=r.files[i]
          return m.stream??m.inflate+m.restore
        }))))}
    })
    console.table(summary)
    console.log('corruption fallback checks',result.recovery)
    return {version:browser.version(),rate,summary,...result}
  }finally{
    await browser?.close()
    server.closeAllConnections()
    await new Promise(r=>server.close(r))
  }
}
if(args.browser)report.browser=await browserRun()
if(args.out){
  const base=resolve(args.out)
  mkdirSync(base,{recursive:true})
  const dir=mkdtempSync(join(base,'contact-wire-'))
  files.forEach((f,i)=>{
    f.sidecar='contact.'+f.wire.sha256.slice(0,12)+'.wct.gz'
    writeFileSync(join(dir,f.sidecar),packets.get('/wire'+i))
  })
  writeFileSync(join(dir,'report.json'),JSON.stringify(report,null,2)+'\n')
  console.log(dir)
}
