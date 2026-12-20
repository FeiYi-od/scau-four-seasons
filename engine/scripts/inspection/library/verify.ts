// SPDX-License-Identifier: MIT
// Run against an assembled campus. Entries come from the compiled world,
// then Three.js independently reads the single-mesh GLBs back from disk.
import assert from 'node:assert/strict'
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {gunzipSync,gzipSync} from 'node:zlib'
import {Box3} from 'three'
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js'
import {compile,hash} from '../../../src/content/compiler'
import {loadSources} from '../../../src/content/load'
import {searchLibrary} from '../../../src/adapters/mapLibrary'
import {catalog} from './catalog'
import {exportBundle} from './export'

const [folder,output]=process.argv.slice(2)
assert.ok(folder&&output,'verify.ts ASSEMBLED_CAMPUS NEW_DIRECTORY')
const root=resolve(folder),out=resolve(output)
process.chdir(root)
const d=compile(loadSources('campus'),'campus')
const c=catalog(d,root)
mkdirSync(out)
const summary=searchLibrary(c,d,{schema:1,layer:'assets'})
const scan=[...c.prototypes.values()].map(({id,signature,scope,uses})=>({
  id,signature,scope,instances:uses.map(i=>i.id)
}))
const rows=[...c.instances.values()]
const ledger={schema:1,version:d.version,map:d.id,assets:[...c.assets.values()],prototypes:scan,instances:rows}
const archive=gzipSync(JSON.stringify(ledger),{level:9})
writeFileSync(join(out,'library.json.gz'),archive,{flag:'wx'})
const loader=new GLTFLoader()
const checks=[]
for(const [test,asset,role,room,page,expected]of [
  ['dorm-seat','dorm9','seat','305','dorm9/taishan-dorm-09',4],
  ['window','dorm9','window',undefined,'dorm9/taishan-dorm-09',132],
  ['eastlab-seat','eastlab','seat',undefined,'blender/taishan-eastlab',23],
  ['shop-seat','ts13','seat',undefined,'shop/ts-shop-13',17]
]as const){
  const hit=searchLibrary(c,d,{schema:1,asset,role,room}).items[0]
  assert.ok(hit)
  const target=join(out,test)
  const stats=exportBundle(c,d,hit.id,root,target)
  const data=JSON.parse(gunzipSync(readFileSync(join(root,'content/authoring',page+'.json.gz'))).toString())
  const bounds=new Map<string,number[][]>(data.objects.map((o:{id:string;bounds:number[][]})=>[o.id,o.bounds]))
  const glb=await loader.parseAsync(Uint8Array.from(readFileSync(join(target,'placed.glb'))).buffer,'')
  assert.equal(glb.scene.children.length,expected)
  const placements=c.prototypes.get(hit.id)!.uses
  const errors=glb.scene.children.map((child,i)=>{
    const box=new Box3().setFromObject(child,true)
    const minMax=box.min.toArray().concat(box.max.toArray())
    const source=placements[i].sources[0]
    assert.equal(child.userData.source,source.id)
    return Math.max(...bounds.get(source.id)!.flat().map((v,k)=>Math.abs(v-minMax[k])))
  })
  const maximum=Math.max(...errors)
  assert.ok(maximum<.003,'Original object bounds no longer match '+test)
  checks.push({test,maximum,...stats})
}
const court=searchLibrary(c,d,{schema:1,asset:'arena',node:'court'}).items[0]
assert.ok(court)
const prototype=c.prototypes.get(court.id)!
assert.ok(prototype.signature.uv&&prototype.signature.imageBytes>0)
checks.push({test:'court',...exportBundle(c,d,court.id,root,join(out,'court'))})
const roles=searchLibrary(c,d,{schema:1,asset:'arena',role:'seat'})
assert.equal(roles.total,4)
assert.equal(roles.counts.instances,7570)
const ground=searchLibrary(c,d,{schema:1,node:'instance-seat.honey',ordinal:7,layer:'instances'}).items[0]
assert.ok(ground)
checks.push({test:'one-honey-seat',...exportBundle(c,d,ground.id,root,join(out,'one-honey-seat'))})
const metrics={schema:1,version:d.version,counts:summary.counts,assets:summary.items,
  withoutSource:rows.filter(i=>!i.sources.length).map(({node,asset,host})=>({node,asset,host})),
  merged:rows.filter(i=>i.sources.length>1).map(i=>({asset:i.asset,node:i.node,parts:i.sources.length})),
  index:{bytes:archive.length,sha256:hash(archive)},checks}
writeFileSync(join(out,'report.json'),JSON.stringify(metrics,null,2)+'\n',{flag:'wx'})
console.log(JSON.stringify({counts:metrics.counts,bytes:archive.length,checks:checks.length}))
