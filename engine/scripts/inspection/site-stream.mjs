// SPDX-License-Identifier: MIT
// Headless exercise of one actual HTTP bundle, an unavailable local model,
// and the same installation from a single offline HTML.
import assert from 'node:assert/strict'
import {createReadStream,mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {once} from 'node:events'
import {createServer} from 'node:http'
import {resolve,join,extname} from 'node:path'
import {pathToFileURL} from 'node:url'
import {cleanShot,launch} from '../chrome.mjs'

const root=resolve(process.argv[2]),out=resolve(process.argv[3]??join(root,'checks/stream'))
const dist=join(root,'dist/worlds/campus')
const {manifest,artifacts}=JSON.parse(readFileSync(join(dist,'meta.json'),'utf8'))
const entry=manifest.maps.campus
const deferred=new Map(entry.regions.map(r=>[entry.paths[r.asset],r.asset]))
assert.deepEqual([...deferred.values()].sort(),['dorm9','eastlab','ts13'])
const requests=[]
let missing=''
const server=createServer((req,res)=>{
  const path=decodeURIComponent(new URL(req.url,'http://localhost/').pathname).slice(1)||'index.html'
  if(path==='favicon.ico'){res.writeHead(204).end();return}
  requests.push(path)
  if(path===missing||!Object.hasOwn(artifacts,path)){res.writeHead(404).end();return}
  const type={'.js':'text/javascript','.json':'application/json','.html':'text/html; charset=utf-8'}[extname(path)]??'application/octet-stream'
  res.writeHead(200,{'Content-Type':type,'Content-Length':artifacts[path].bytes,'Cache-Control':'private, max-age=600'})
  const f=createReadStream(join(dist,path))
  f.on('error',err=>res.destroy(err))
  res.on('close',()=>f.destroy())
  f.pipe(res)
})
mkdirSync(out)
server.listen(4526,'127.0.0.1')
await once(server,'listening')
let browser
try{
  browser=await launch()
  const report={version:entry.version,regions:entry.regions,results:[]}
  for(const label of ['http','offline-touch','http-unavailable']){
    const mobile=label==='offline-touch',failure=label==='http-unavailable'
    missing=failure?entry.paths.eastlab:''
    requests.length=0
    const ctx=await browser.newContext({offline:mobile,viewport:mobile?{width:844,height:390}:{width:1160,height:740},
      isMobile:mobile,hasTouch:mobile,locale:'zh-CN',serviceWorkers:'block'})
    const page=await ctx.newPage(),errors=[]
    page.setDefaultTimeout(120000)
    page.on('pageerror',error=>errors.push(String(error)))
    const url=mobile?pathToFileURL(join(dist,'五山引擎.html')):new URL('http://127.0.0.1:4526/')
    url.searchParams.set('capture','')
    const start=Date.now()
    await page.goto(url.href)
    await page.waitForFunction(()=>window.wushan?.profile)
    const first=Date.now()-start
    const shots=[]
    async function visit(id,key,target=null){
      const sample=await page.evaluate(async id=>{
        const w=window.wushan,t=performance.now()
        if(id)w.command({type:'travel',id})
        w.renderSteps(40)
        const before=w.metrics().campus.stream.sites
        for(let i=0;i<2;i++){await w.warm();w.renderSteps(4)}
        const {p,grounded}=w.data().state.actor
        const m=w.metrics()
        return {ms:Math.round(performance.now()-t),p,grounded,version:w.pick(.5,.5).version,
          draws:m.draws,triangles:m.triangles,geometries:m.geometries,textures:m.textures,bytes:m.resources.readBytes,
          before,sites:m.campus.stream.sites,errors:m.campus.errors,rejected:w.events(0).events.filter(e=>e.type==='command.rejected')}
      },id)
      const network=requests.filter(q=>deferred.has(q)).map(q=>deferred.get(q))
      shots.push({id,key,network,...sample})
      writeFileSync(join(out,label+'.json'),JSON.stringify({label,first,shots,errors},null,2))
      console.log(label,key,sample.sites.ready,sample.sites.masked,sample.sites.loads,sample.sites.evicted,sample.ms,network)
      assert.equal(sample.version,entry.version)
      assert.ok(sample.grounded&&sample.draws>0&&sample.triangles>1000)
      assert.deepEqual(sample.rejected,[])
      assert.deepEqual(sample.errors,[])
      assert.deepEqual(errors,[])
      if(target){
        assert.ok(sample.sites.ready.includes(target),'No model at '+key)
        assert.ok(sample.sites.masked>0,'No visible source masked at '+key)
      }else assert.deepEqual(sample.sites.ready,[])
      if(!failure)assert.deepEqual(sample.sites.errors,[])
      if(mobile||!id)assert.deepEqual(network,[])
      if(key!=='start')await cleanShot(page,join(out,label+'-'+key+'.jpg'))
      return sample
    }
    const a=await visit(null,'start')
    assert.equal(a.sites.loads,0)
    assert.equal(a.sites.residentSourceBytes,0)
    if(failure){
      const b=await visit('east.south','missing')
      assert.equal(b.sites.failed,1)
      assert.equal(b.sites.errors[0].asset,'eastlab')
      assert.equal(b.sites.masked,0)
      await visit('ts13.aisle','neighbour','ts13')
    }else{
      await visit('east.south','entrance','eastlab')
      await visit('east.room','lab','eastlab')
      await visit('dorm9.room','room','dorm9')
      await visit('ts13.aisle','shop','ts13')
      const b=await visit('arena.point.plaza','plaza')
      assert.equal(b.sites.evicted,b.sites.loads)
      assert.equal(b.sites.maskBytes,0)
      const c=await visit('east.south','reentry','eastlab')
      assert.ok(c.sites.loads>=4)
      if(!mobile)assert.deepEqual([...new Set(c.sites.ready)].sort(),['eastlab'])
    }
    if(!mobile)assert.deepEqual(requests.filter(path=>!Object.hasOwn(artifacts,path)),[])
    report.results.push({label,first,shots,errors,modelRequests:requests.filter(k=>deferred.has(k))})
    await ctx.close()
  }
  writeFileSync(join(out,'result.json'),JSON.stringify(report,null,2))
}finally{
  await browser?.close()
  server.closeAllConnections()
  server.close()
}
