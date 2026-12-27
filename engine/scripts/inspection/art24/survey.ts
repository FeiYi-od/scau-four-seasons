// SPDX-License-Identifier: MIT
// LS-027. Resolve owners in the original WSP (all distance bands). A rectangle
// would remove the public road, the tree line and the steps of the neighbour.
import assert from 'node:assert/strict'
import {gunzipSync} from 'node:zlib'
import {readFileSync,writeFileSync} from 'node:fs'
import {SpatialPages} from '../../../src/adapters/mapGeometryPages'
import {compile} from '../../../src/content/compiler'
import {loadSources} from '../../../src/content/load'
import {surfaceFor} from '../../../src/content/surface'
import type {SiteCut} from '../../../src/content/siteCuts'

const host='campus.plot.613986253'
const campus=compile(loadSources('campus'),'campus')
const s=surfaceFor(campus)!,e=s.layers!.elevation!,atlas=campus.atlas!
const components=e.components(),owners=e.components(host)
const previous=s.layers!.cuts!.all.find(r=>r.asset==='art24')
const cm=(x:number)=>Math.round(x*100)
function runs(n:number,owns:(i:number)=>boolean) {
  const rows:[number,number][]=[]
  for(let i=0;i<n;i++)if(owns(i)){
    const last=rows.at(-1)
    if(last&&last[0]+last[1]===i)last[1]++
    else rows.push([i,1])
  }
  return rows
}
const render:SiteCut['render']=[],physical:SiteCut['physical']=[]
const pages=new SpatialPages(atlas,'.')
// Rows 178/179 have signed step tops. Their sides, footings and handrails
// predate component ids. Project them onto the actual two local stair frames.
// In particular, keep the irregular terrain tessellation BETWEEN the risers.
type Stair={key:string;row:number;width:number;route:{centers:number[][];outside:number[]}}
const register=JSON.parse(gunzipSync(readFileSync('content/authoring/structures/entrances.json.gz')).toString())
assert.equal(register.geometry,atlas.geometry.sha256)
assert.equal(register.contact,atlas.contact.sha256)
const stairs:Stair[]=register.items.filter((r:Stair)=>host==='campus.plot.'+r.key)
assert.deepEqual(stairs.map(r=>r.row),[178,179])
function stair(t:number[],stone=false){
  for(const {row,width,route:{centers:[[x,,z]],outside:[u,v]}} of stairs){
    const north=row===178
    let ok=true
    for(let j=0;j<9;j+=3){
      const dx=t[j]-x,dz=t[j+2]-z,a=dx*u+dz*v,b=Math.abs(dx*v-dz*u)
      if(a<-.792||a>(north?5.37:1.65)||b>width*.5+.012||b<(north?1.016:1.62)||
        t[j+1]<-.54||t[j+1]>2.62||stone&&Math.min(Math.abs(b-1.2),
          Math.abs(b-width*.5+.037),Math.abs(b-width*.5))>.009){ok=false;break}
    }
    if(ok)return true
  }
  return false
}
const bands:Record<number,number>={}
let linked=0,matched=0
for(const ref of pages.near(-633,-254,45))for(const block of pages.blocks(ref)){
  const {chunk,fragment,part:[faces,x,y,z,scale,mat],position:p,ink}=block
  assert.equal(ink.length,12*faces)
  const lower:SiteCut['render'][number]['lower']=[]
  const drop=runs(faces,i=>{
    const owner=e.component(ref.page,fragment+i)
    if(owner){if(owner.host===host){linked++;return true}return false}
    if(mat!==0||!(ink instanceof Uint8Array))return false
    const type=ink[i*12+3],stone=type===0&&ink[12*i]===174&&ink[12*i+1]===170&&ink[12*i+2]===153
    const points:number[]=[]
    for(let k=i*9;k<i*9+9;k+=3){
      const a=x+p[k]*scale,h=y+p[k+1]*scale,b=z+p[k+2]*scale
      // Every copy of a shared corner underneath the inner courtyard.
      if((type===4||stone)&&a>=-652.3&&a<=-648&&b>=-269&&b<=-249.4&&h>2.01)
        lower.push([k/3,p[k+1],Math.round((2.01-y)/scale)])
      points.push(a,h,b)
    }
    return type!==4&&stair(points,stone)
  })
  if(drop.length||lower.length){
    render.push({page:ref.page,chunk,fragment,faces,drop,lower})
    bands[ref.level]=(bands[ref.level]??0)+drop.reduce((a,r)=>a+r[1],0)
  }
}
let first=0,offset=s.raw.length-s.shape.pages.reduce((sum,r)=>sum+r[3]*18,0)
for(const [x,z,kind,faces,x0,z0,x1,z1] of s.shape.pages){
  if(x0<=-590&&x1>=-678&&z0<=-209&&z1>=-299){
    const drop=runs(faces,i=>{
      const j=e.contact.part(first+i)
      if(j!==undefined){if(components[j].host===host){matched++;return true}return false}
      if(kind!=='wall-ground')return false
      const tri=Array.from({length:9},(_,k)=>{
        const at=offset+2*k*faces+i,value=s.raw[at]|s.raw[at+faces]<<8
        return (value<<16>>16)*.01+(k%3===0?x*32:k%3===2?z*32:0)
      })
      return stair(tri)
    })
    if(drop.length)physical.push({id:'surface.'+kind+'.'+x+'.'+z,faces,drop})
  }
  first+=faces;offset+=18*faces
}
const count=(r:{drop:[number,number][]}[])=>r.reduce((n,o)=>o.drop.reduce((a,t)=>a+t[1],n),0)
assert.equal(linked,owners.reduce((a,p)=>a+p.faces,0))
assert.equal(matched,owners.reduce((a,p)=>a+p.matched,0))
assert.deepEqual([linked,matched,owners.reduce((a,p)=>a+p.added,0)],[2593,441,531])
assert.deepEqual([count(render)-linked,count(physical)-matched],[1960,162])
console.log('Legacy returns and railings',count(render)-linked,count(physical)-matched)
assert.deepEqual(Object.keys(bands),['0','1','2'])
// Pull the actual projected terrain, not the DEM datum in the stand-alone
// scene. Undo our own tree edit only. No cut into the common road grid.
const trees=s.trees.slice()
for(const [i,x,y,z] of previous?.trees??[])trees.set([x*.01,y*.01,z*.01],i*6)
const roots=[]
for(let i=0;i<trees.length;i+=6){
  const [x,y,z,w,h]=trees.subarray(i,i+5)
  if(x>=-656&&x<=-595&&z>=-285&&z<=-220)roots.push([i/6,cm(x),cm(y),cm(z),cm(w),cm(h)])
}
const grid:number[][]=[],changes:number[][]=[]
const old=s.grid.slice()
for(const [i,h] of previous?.survey?.grid??[])old[i]=h
for(let z=-268;z<=-250;z+=2)for(let x=-652;x<=-648;x+=2){
  const k=(z-s.shape.z)/2*s.cols+(x-s.shape.x)/2
  if(old[k]>201)changes.push([k,old[k],201])
}
for(let x=-656;x<=-594;x+=2)for(let z=-286;z<=-220;z+=2)
  grid.push([x,z,cm(s.height(x,z,old))])
const road=s.roads!.meta.roads.find(([id])=>id==='857432471.0')!
assert.equal(road[1],'粤汉路')
const basis={geometry:atlas.geometry.sha256,contact:atlas.contact.sha256,
  parentLayer:atlas.layers!.find(r=>r.path==='campus/architecture.bin.gz')!.sha256}
const data={basis,host,bands,render,physical,roots,grid,road,
  survey:{road:s.layers!.roadbed!.file!.sha256,grid:changes},
  transplant:cm(s.height(-610.6,-256.55))}
writeFileSync(process.argv[2],JSON.stringify(data))
console.log('LS-027',bands,count(physical),'matched faces',roots.length,'trees')
