// SPDX-License-Identifier: MIT
// Index the perimeter of the actual rubber mesh, including WSP splits
// shared by adjacent pages and by different levels of detail.
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {compile} from '../../../src/content/compiler'
import {loadSources} from '../../../src/content/load'
import {isField,localPoint} from '../../../src/content/pitch'
import {SpatialPages} from '../../../src/adapters/mapGeometryPages'

const d=compile(loadSources('campus'),'campus'),field=d.entities.find(isField)!
const reader=new SpatialPages(d.atlas!,'.')
type Edge={a:string;b:string;page:string;chunk:number;corner:number;outer:boolean}
const edges=new Map<string,Edge[]>()
for(const ref of reader.near(field.p[0],field.p[2],93)){
  for(const {part,position:p,ink,chunk} of reader.blocks(ref)){
    const [n,x,y,z,h,m]=part
    if(m!==0)continue
    for(let i=0;i<n;i++){
      const j=12*i,k=9*i,rgb=ink[j]*65536+ink[j+1]*256+ink[j+2]
      const outer=rgb===0xaf4937
      if(ink[j+3]!==0||!outer&&rgb!==0xbb5842)continue
      const keys=[0,3,6].map(di=>{
        const X=x+h*p[k+di],Y=y+h*p[k+di+1],Z=z+h*p[k+di+2]
        const [u,,w]=localPoint(field,[X,Y,Z])
        const r=Math.hypot(u,Math.max(0,Math.abs(w)-42.195))
        if(Math.abs(r-(outer?46.26:36.5))>.22||Math.abs(Y+2.87)>.001)return
        return Math.round(1000*X)+','+Math.round(1000*Z)
      })
      for(let e=0;e<3;e++){
        const a=keys[e],b=keys[(e+1)%3]
        if(!a||!b)continue
        const address=a<b?a+'/'+b:b+'/'+a
        if(!edges.has(address))edges.set(address,[])
        edges.get(address)!.push({a,b,page:ref.page,chunk,corner:3*i+e,outer})
      }
    }
  }
}
const curb:Record<string,Record<number,number[]>>={}
const loops=[new Map<string,string>(),new Map<string,string>()]
for(const row of edges.values()){
  const {a,b,page,chunk,corner,outer}=row[0]
  if(row.length>1){
    assert.equal(row.length,2)
    assert(row[1].a===b&&row[1].b===a)
    continue
  }
  const next=loops[+outer]
  assert(!next.has(a))
  next.set(a,b)
  const table=curb[page]??={}
  ;(table[chunk]??=[]).push(corner)
}
for(const [i,next] of loops.entries()){
  assert.equal(next.size,i?123:80)
  const start=next.keys().next().value!
  let at=start
  do{
    const to=next.get(at)!
    assert(next.delete(at))
    at=to
  }while(at!==start)
  assert.equal(next.size,0)
}
const path='src/view/grounds/curb.json',text=JSON.stringify(curb)+'\n'
if(process.argv.includes('--write'))writeFileSync(path,text)
else assert.equal(readFileSync(path,'utf8'),text)
console.log('Liuyi curb: 203 matched edges across',Object.keys(curb).length,'pages')
