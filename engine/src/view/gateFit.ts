// SPDX-License-Identifier: MIT
// Compiled source-face ranges only. No scene search, collision override,
// camera-dependent offsets or edits to the signed WSP input.
import * as T from 'three'
import type {Fragment} from './pageGeometry'
import type {Entity} from '../content/schema'
import type {Atlas} from '../content/surface'
import {LatheFinish,meridian,packAxis} from './latheFinish'
import {registeredFixtures} from './fixtureDistance'
import data from './gateFit.json'

const sides=25,triangles=(4*2+1)*sides
type Base=number[]
type Run={start:number;end:number;delta:number}
type Frame={fragment:number[];rows:Run[];bases:Base[]}
type Page={chunks:Map<number,Frame>;extra:number}

// One small child per affected chunk. Source triangles and authoring pick IDs
// stay exactly where they were. A foot cannot outlive its parent bollard.
function granite(bases:Base[],fragment:Fragment,material:T.Material,turned:boolean){
  const [,x,y,z,step]=fragment
  const xyz=new Int16Array(triangles*bases.length*9)
  const rgba=new Uint8Array(triangles*bases.length*12)
  const normals=turned?new Uint16Array(xyz.length/3):undefined
  let a=0,b=0
  for(const [,,,,cx,cz,low,top,r,neck] of bases){
    // Keep the original moulding heights. Extend its lowest cylindrical
    // course down to the measured apron. The throat closes the web cut.
    const radii=[r+.008,r+.008,r+.013,r,neck,0]
    const heights=[low,top-.043,top-.029,top-.015,top,top]
    const tone=[91,108,91,75,73,73]
    const profile=meridian(heights.map((h,j)=>[h,radii[j]]),.87)
    function corner(side:number,level:number,strip:number){
      const angle=(side%sides)*Math.PI*2/sides
      if(normals){
        const n=level===strip?profile.start[strip]:profile.end[strip]
        normals[a/3]=packAxis(n.r*Math.cos(angle),n.y,n.r*Math.sin(angle),3)
      }
      xyz[a++]=Math.round((cx+radii[level]*Math.cos(angle)-x)/step)
      xyz[a++]=Math.round((heights[level]-y)/step)
      xyz[a++]=Math.round((cz+radii[level]*Math.sin(angle)-z)/step)
      const t=tone[level]
      rgba[b++]=t;rgba[b++]=t-3;rgba[b++]=t-9;rgba[b++]=19
    }
    for(let i=0;i<sides;i++)for(let j=0;j<5;j++){
      corner(i,j,j);corner(i,j+1,j);corner(i+1,j,j)
      if(j===4)continue
      corner(i+1,j,j);corner(i,j+1,j);corner(i+1,j+1,j)
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.BufferAttribute(xyz,3))
  g.setAttribute('ink',new T.BufferAttribute(rgba,4,true))
  if(normals)g.setAttribute('paneCorner',new T.BufferAttribute(normals,1))
  g.computeBoundingBox();g.computeBoundingSphere()
  const mesh=new T.Mesh(g,material)
  mesh.name='gate.plinth.fine.'+bases.map(v=>v[2]).join('.')
  // Resolve each generated plinth to the first original face of its own globe.
  mesh.userData.sourceBatch={per:triangles,first:bases.map(b=>b[3])}
  mesh.matrixAutoUpdate=false
  mesh.receiveShadow=true
  return {mesh,bytes:xyz.byteLength+rgba.byteLength+(normals?.byteLength??0),count:xyz.length/9}
}

export class GateFit{
  private pages=new Map<string,Page>()
  readonly finish?:LatheFinish
  constructor(sha:string,atlas?:Pick<Atlas,'fragments'|'geometry'>,entities?:Entity[]){
    if(sha!==data.geometry)return
    if(atlas&&entities)this.finish=new LatheFinish(data.geometry,atlas,entities)
    for(const [page,chunk,...fragment] of data.frames){
      const id=data.pages[page]
      let item=this.pages.get(id)
      if(!item)this.pages.set(id,item={chunks:new Map(),extra:0})
      item.chunks.set(chunk,{fragment,rows:[],bases:[]})
    }
    for(const [,,leaves,delta,...runs] of data.vessels){
      let n=0
      for(let i=0;i<runs.length;i+=4){
        const page=this.pages.get(data.pages[runs[i]])!
        const frame=page.chunks.get(runs[i+1])!,first=runs[i+2],count=runs[i+3]
        if(first<0||count<1||first+count>frame.fragment[0])throw Error('Invalid gate fit')
        frame.rows.push({start:first*9+1,end:(first+count)*9,delta})
        n+=count
      }
      if(n!==972+leaves)throw Error('Incomplete planter')
    }
    for(const b of data.bases){
      const page=this.pages.get(data.pages[b[0]])!
      page.chunks.get(b[1])!.bases.push(b)
      page.extra+=triangles
    }
  }
  distances(atlas:Atlas,entities:Entity[]){
    // A third-party registration in the same chunk must not enter the
    // projection. Require the source span as well as its owning entity.
    return registeredFixtures((id,i,first,n,stone)=>{
      const c=this.pages.get(id)?.chunks.get(i)
      if(!c)return false
      if(stone)return n===2064&&c.bases.some(b=>b[3]===first)
      return c.rows.some(r=>r.start===first*9+1&&r.end===(first+n)*9)
    },atlas,entities)
  }
  reserve(page:string){return this.pages.get(page)?.extra??0}
  fit(page:string,chunk:number,fragment:Fragment,p:Int16Array,material:T.Material){
    const f=this.pages.get(page)?.chunks.get(chunk)
    if(!f)return
    if(fragment[5]!==0||f.fragment.some((value,i)=>value!==fragment[i])||
      p.length!==fragment[0]*9)throw Error('Stale fitting projection')
    for(const {start,end,delta} of f.rows)for(let i=start;i<end;i+=3)p[i]+=delta
    if(f.bases.length)return granite(f.bases,fragment,material,!!this.finish)
  }
}
