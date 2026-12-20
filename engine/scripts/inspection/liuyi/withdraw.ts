// SPDX-License-Identifier: MIT
// Liuyi #41. Retire only the superseded court, sand and pole triangles.
// Spans refer to original WSP indices. Never filter by a world-space rectangle at runtime.
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {compile} from '../../../src/content/compiler'
import {loadSources} from '../../../src/content/load'
import {isField,localPoint} from '../../../src/content/pitch'
import {SpatialPages} from '../../../src/adapters/mapGeometryPages'

const w=compile(loadSources('campus'),'campus'),field=w.entities.find(isField)!,atlas=w.atlas!
const file='scripts/inspection/liuyi/withdrawal.json'
const groups={court:0,sand:0,ring:0,pole:0}
const base=JSON.parse(readFileSync('scripts/inspection/liuyi/replaced.json','utf8'))
assert.equal(base.geometry,atlas.geometry.sha256)
assert.equal(base.contact,atlas.contact.sha256)
const court=new Set([0xece9d9,0x797b72,0x326c61,0x538575,0xb6c0be,0x23574f,0x356c89,0x8caba9,0x934d42])
const oldLamps=new Set([0xb6c0be,0x797b72,0x4c5558])
const pages=new SpatialPages(atlas,'.')
const render=[]
for(const ref of pages.near(field.p[0],field.p[2],96))
  for(const {position:p,ink,chunk,part,fragment} of pages.blocks(ref)){
    const [faces,x,y,z,step,m]=part
    if(m!==0)continue
    const prior=base.cuts.liuyi.render.find((r:{page:string;chunk:number})=>r.page===ref.page&&r.chunk===chunk)
    const drop:[number,number][]=[]
    for(let i=0;i<faces;i++){
      const j=i*12,k=i*9,c=ink[j]*65536+ink[j+1]*256+ink[j+2]
      if(ink[j+3]!==0||!court.has(c)&&!oldLamps.has(c)&&c!==0xc4a071)continue
      const mean=(a:number)=>(p[k+a]+p[k+a+3]+p[k+a+6])*step/3
      const [u,h,v]=localPoint(field,[x+mean(0),y+mean(1),z+mean(2)])
      const label=Math.abs(u)<16&&v< -51.5&&v> -68&&court.has(c)?'court':
        Math.abs(u)<25&&v>51.5&&v<67&&c===0xc4a071?'sand':
        Math.abs(u)<5&&v>52.4&&v<55&&c===0xece9d9&&Math.abs(h-.013)<.001?'ring':
        Math.abs(Math.abs(u)-46.5)<1&&Math.abs(Math.abs(v)-59)<3&&oldLamps.has(c)?'pole':null
      if(!label||prior?.drop.some(([start,n]:number[])=>i>=start&&i<start+n))continue
      groups[label]++
      const prev=drop.at(-1)
      if(prev&&prev[0]+prev[1]===i)prev[1]++
      else drop.push([i,1])
    }
    if(drop.length)render.push({page:ref.page,chunk,fragment,faces,drop,lower:[]})
  }
// Two contacts per northern page already belong to the main goal replacement.
// Leave those records in place. The remaining 44 formed two basket frames.
const physical=[[-11,-22,12],[-8,-22,12],[-11,-18,12],[-8,-18,12],[-10,-22,24],[-9,-22,24]]
  .map(([x,z,faces])=>({id:'surface.wall-ground.'+x+'.'+z,faces,drop:[faces===24?[2,22]:[0,12]]}))
console.log(groups,render.length,'chunks')
assert.deepEqual(groups,{court:768,sand:32,ring:76,pole:176})
const text=JSON.stringify({geometry:base.geometry,contact:base.contact,render,physical})+'\n'
if(process.argv.includes('--write'))writeFileSync(file,text)
else assert.equal(readFileSync(file,'utf8'),text)
