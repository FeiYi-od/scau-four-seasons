// SPDX-License-Identifier: MIT
import {readFileSync,readdirSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {gunzipSync} from 'node:zlib'
import {strict as assert} from 'node:assert'
import {Matrix4,Vector3} from 'three'
import {Model} from '../../scripts/inspection/library/glb'
import type {SurfaceData} from '../../src/content/surface'
type Site={id:string,owner:string,asset:string,glbSHA256:string,status:string,digest:string}
type Part={id:string,name:string,role:string,bounds:[number[],number[]],triangles:number}
const folder='content/authoring/districts/'
const sites:Site[]=JSON.parse(readFileSync(folder+'index.json','utf8')).sites
const sha=(b:Buffer)=>createHash('sha256').update(b).digest('hex')
function geometry(site:Site){
  const raw=readFileSync('public/models/'+site.asset+'.glb.gz')
  assert.equal(sha(raw),site.glbSHA256,site.asset+' geometry changed')
  const file=readFileSync(folder+site.id+'.json.gz')
  assert.equal(sha(file),site.digest,site.id+' registry changed')
  const parts:Part[]=JSON.parse(gunzipSync(file).toString()).objects
  return {m:new Model(gunzipSync(raw)),parts}
}
function triangles(m:Model,each:(id:string,face:(i:number)=>Vector3,total:number)=>void){
  for(const {extras,mesh,matrix} of m.occurrences()){
    const spans=(extras as {sourceSpans?:[number,number,string][]})?.sourceSpans
    if(!spans)continue
    const placement=new Matrix4().fromArray(matrix)
    const primitives=m.g.meshes[mesh].primitives
    assert.equal(primitives.length,1)
    const p=primitives[0],pos=p.attributes.POSITION,acc=m.g.accessors[pos]
    assert(p.indices!==undefined&&acc.type==='VEC3'&&(acc.componentType===5126||acc.componentType===5122&&acc.normalized))
    const xyz=m.payload(pos),index=m.payload(p.indices),code=m.g.accessors[p.indices].componentType
    assert(code===5123||code===5125)
    const width=code===5123?2:4,f=acc.componentType===5126
    for(const [first,count,id] of spans){
      assert(first>=0&&(first+count)*3*width<=index.length)
      each(id,(i:number)=>{
        const j=index.readUIntLE((first*3+i)*width,width)*(f?12:6)
        return (f?new Vector3(xyz.readFloatLE(j),xyz.readFloatLE(j+4),xyz.readFloatLE(j+8)):
          new Vector3(xyz.readInt16LE(j),xyz.readInt16LE(j+2),xyz.readInt16LE(j+4)).divideScalar(32767)).applyMatrix4(placement)
      },count)
    }
  }
}
// Hard parts confirmed by point queries at their rendered faces. Match
// authored components, never enclosing precincts, apertures, foliage or
// decorative text. An equipment group can span many streets or floors.
const fixtures:Record<string,RegExp>={
  zhuyuan:/庭棕 · 入土干|三球灯 · 灯杆/,
  bamboo:/滨湖岸线 · (铁栏立柱|铁栏横杆|庭园灯杆)|挂壁外机 · 空调外机箱/,
  sichuang36:/^移动白板$|^竖式灯箱 [123]$/,
  sichuangfood:/木质靠背长椅|侧墙空调/,
  poyang:/圆孔石凳 · (花岗岩|靠背石立柱)/,
  ruting:/亲水步桥 · 暗色桩脚/,
  ruyuan:/儒园卧石 · (景前白石坐凳|经典语录白石)/,
  eastapproach:/^TS_ZE_SF_(Bollard_Body|Gantry_ControlBox|Prop_Stainless)$/,
  eastpool:/TS09 · (池岸救生高椅|浅池东北高杆灯|主池东岸高杆灯)/,
  eastwall:/围栏 · (边框横杆|竖框与中梃)$/,
  huijinggate:/交通指示牌背板|室内陈设 · E01\.Office\.e_inter/,
  northfield:/运动场大屏支柱|大屏支柱底座|大屏旁白色高灯杆/,
  tsnorth:/导视牌(白立柱|绿底版面)|草坪监控(立杆|配电箱)/,
  liuyistore:/铁皮房 · 垃圾桶(身|盖)/,
  liuyi:/附房 · 垃圾桶(身|盖)/,
  house14:/^LS-012\.South\.AC\.(Cap|Body)/,
  tsexpress:/^(黄柜|蓝白柜)\/柜芯$|^取件机\/黑玻璃$/
}
type Placement={id:string,p:[number,number,number],yaw?:number,view?:{asset?:string,kind:string}}
function placements(){
  const path='content/packs/'
  const map=new Map<string,Placement>()
  for(const file of readdirSync(path).sort()){
    if(!/^campus\..*\.json$/.test(file))continue
    const {entities=[]}=JSON.parse(readFileSync(path+file,'utf8')) as {entities?:Placement[]}
    for(const e of entities)if(e.view?.kind==='model'&&e.view.asset)map.set(e.view.asset,e)
  }
  return map
}
const coords=(a:Vector3,b:Vector3,c:Vector3)=>[...a.toArray(),...b.toArray(),...c.toArray()].map(x=>Math.round(x*1000)/1000)

// Signed garden contacts deliberately retained steep faces only. Reuse
// upward faces of the *same authored part*. A loose prop, a nearby tree,
// a decorative stroke or an opening must never be bridged by an AABB.
const vertex=(x:number,y:number,z:number)=>[x,y,z].map(v=>Math.round(v*100)).join(',')
const key=(a:string,b:string,c:string)=>[a,b,c].sort().join('|')
export function solidProps(surface:SurfaceData){
  const sources:Record<string,string>={},crowns:Record<string,number[][]>={}
  const structures:Record<string,number[][]>={},placement=placements()
  const known=new Set<string>()
  for(const page of new Set(Array.from(surface.pages.values()).flat())){
    if(!page.kind.startsWith('garden-'))continue
    const xyz=surface.triangles(page)
    const v=(i:number)=>vertex(xyz[i],xyz[i+1],xyz[i+2])
    for(let i=0;i<xyz.length;i+=9)known.add(key(v(i),v(i+3),v(i+6)))
  }
  for(const site of sites){
    const garden=site.asset==='linfeng'||site.asset==='arbgate'
    const select=fixtures[site.asset]
    if(site.status!=='installed'||!garden&&!select)continue
    const binding=surface.layers?.regionSites.find(s=>s.asset===site.asset)
    assert.equal(binding?.sha256,site.glbSHA256,'Stale campus contact '+site.id)
    const host=placement.get(site.asset)
    assert(host&&host.id===site.owner,'Mismatched placement '+site.asset)
    const world=new Matrix4().makeRotationY(host.yaw??0).setPosition(...host.p)
    const {m,parts}=geometry(site)
    sources[site.asset]=site.glbSHA256
    const byId=new Map(parts.map(o=>[o.id,o]))
    triangles(m,(id,local,total)=>{
      const obj=byId.get(id)
      assert(obj)
      const v=(i:number)=>local(i).applyMatrix4(world)
      if(!garden){
        if(!select.test(obj.name)||obj.triangles<4||id.endsWith('interior_shades'))return
        const faces=structures[id]??=[]
        for(let i=0;i<total*3;i+=3){
          const a=v(i),b=v(i+1),c=v(i+2)
          if(b.clone().sub(a).cross(c.clone().sub(a)).lengthSq()<1e-10)continue
          faces.push(coords(a,b,c))
        }
        return
      }
      const [[x,y,z],[u,h,w]]=obj.bounds
      if(h-y<.05||Math.max(u-x,w-z)<.2||y-surface.height((x+u)/2,(z+w)/2)>3.1)return
      let side=0,verified=0,area=0
      const faces:number[][]=[]
      for(let i=0;i<total*3;i+=3){
        const a=v(i),b=v(i+1),c=v(i+2),n=b.clone().sub(a).cross(c.clone().sub(a))
        const l=n.length()
        if(l<1e-5)continue
        const exists=known.has(key(vertex(a.x,a.y,a.z),vertex(b.x,b.y,b.z),vertex(c.x,c.y,c.z)))
        if(Math.abs(n.y)<l*.70){side++;if(exists)verified++;continue}
        if(exists||n.y<0)continue
        area+=n.y*.5
        faces.push(coords(a,b,c))
      }
      if(verified>=2&&verified>=.7*side&&area>=.023)(crowns[id]??=[]).push(...faces)
    })
  }
  return {crowns,sources,structures}
}
