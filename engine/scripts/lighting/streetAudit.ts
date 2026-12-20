// SPDX-License-Identifier: MIT
// Scan the same quantised geometry as the renderer. No source project or
// previously baked lamp coordinates are needed. Run with tsx.
import {strict as assert} from 'node:assert'
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {readSpatialAsset} from '../../src/content/compileAtlas'
import {unpack,type Atlas,type Page} from '../../src/content/surface'
import {decodeFragment,type Fragment} from '../../src/view/pageGeometry'
import {modelLamps,roadLamps,type StreetLamp} from '../../src/view/lighting/streetSources'
import {furniture} from '../../src/view/grounds/furniture'

const out=process.env.QA_OUT||'local/street-audit'
const lights:StreetLamp[]=[],add=(light:StreetLamp)=>lights.push(light)
const loader=new GLTFLoader().register(()=>({name:'no_images',loadTexture:async()=>new T.Texture()}))
const arena=gunzipSync(readFileSync('public/models/arena.glb.gz'))
const model=await loader.parseAsync(Uint8Array.from(arena).buffer,'')
modelLamps(model.scene,add)
const court=new T.Group()
furniture(court,JSON.parse(readFileSync('content/venues/grounds.json','utf8')).boxes)
modelLamps(court,add)

const {geometry}:Atlas=JSON.parse(readFileSync('content/campus/atlas.json','utf8'))
const {header,data}=unpack<{pages:Page[]}>(readSpatialAsset(geometry))
let offset=0,scanned=0,fragments=0,lensFaces=0,elapsed=0
const arms=new Map<string,T.Vector3[]>()
const key=(x:number,z:number)=>Math.floor(x)+'/'+Math.floor(z)
// Independently measure the top of the arm casting. A matching colour
// alone does not establish a lamp or which way it points.
function housings(p:Int16Array,c:Uint8Array,x:number,y:number,z:number,s:number){
  for(let i=0,j=0;j<c.length;i+=9,j+=12){
    if(c[j+3]===30)lensFaces++
    if(c[j]!==169||c[j+1]!==175||c[j+2]!==173||c[j+3])continue
    const dx=(p[i+3]-p[i])*s,dz=(p[i+5]-p[i+2])*s
    const u=(p[i+6]-p[i])*s,v=(p[i+8]-p[i+2])*s
    if(Math.abs(Math.hypot(dx,dz)-.215)>.007||Math.abs(Math.hypot(u,v)-1.0816)>.008||dx*v-dz*u>0)continue
    const point=new T.Vector3(x+p[i]*s+u*.5,y+(p[i+1]+p[i+7])*.5*s,z+p[i+2]*s+v*.5)
    const k=key(point.x,point.z)
    if(!arms.has(k))arms.set(k,[])
    arms.get(k)!.push(point)
  }
}
for(const row of header.pages){
  const [level,x,z,,,,,,,,length,hash]=row
  const bytes=data.subarray(offset,offset+length)
  offset+=length
  const page=unpack<Fragment[]>(gunzipSync(bytes))
  let at=0,start=0
  for(const part of page.header){
    const [n,u,h,v,s,material]=part
    if(material===0){
      if(level===1){
        const decode=decodeFragment(page.data,at,part)
        let next=decode.next()
        while(!next.done)next=decode.next()
        const {position,ink}=next.value
        assert(ink instanceof Uint8Array)
        const clock=performance.now()
        roadLamps(position,ink,u,h,v,s,'scene.wsp#1/'+x+'/'+z+'@'+hash,start,add)
        elapsed+=performance.now()-clock
        housings(position,ink,u,h,v,s)
        fragments++;scanned+=n
      }else{
        const end=at+n*22
        for(let i=end-n;i<end;i++)if(page.data[i]===30)lensFaces++
      }
    }
    at+=n*(material>=2?27:22);start+=n
  }
  assert.equal(at,page.data.length)
}
const count=Object.fromEntries(['road','promenade','lantern','entry','arcade'].map(kind=>[kind,lights.filter(l=>l.source===kind).length]))
const errors:number[]=[],vertical:number[]=[]
for(const {source,x,y,z,role} of lights)if(source==='road'){
  const u=Math.abs(role)-2,v=Math.sign(role)*Math.sqrt(Math.max(0,1-u*u))
  const p=new T.Vector3(x-.31*u,y+.1895,z-.31*v)
  let best=Infinity,dy=Infinity
  for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)
    for(const arm of arms.get(key(p.x+i,p.z+j))??[]){
      const d=Math.hypot(p.x-arm.x,p.z-arm.z)
      if(d<best){best=d;dy=Math.abs(p.y-arm.y)}
    }
  errors.push(best);vertical.push(dy)
}
const report={count,pages:header.pages.length,fragments,scanned,scanMs:elapsed,lensFaces,
  matched:errors.filter(e=>e<.012).length,maxPlanError:Math.max(...errors),maxHeightError:Math.max(...vertical)}
console.log(report)
mkdirSync(out,{recursive:true})
writeFileSync(out+'/sources.json',JSON.stringify({report,lights},null,2)+'\n')
assert.deepEqual(count,{road:1463,promenade:4,lantern:12,entry:7,arcade:18})
assert.equal(lights.length,new Set(lights.map(l=>l.ref)).size)
assert.equal(count.road*12,lensFaces)
assert.equal(report.matched,count.road)
assert(report.maxHeightError<.07,'Housing-to-lens elevation differs from the measured apron grade')
