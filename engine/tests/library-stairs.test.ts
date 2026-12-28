// SPDX-License-Identifier: GPL-3.0-only
import assert from 'node:assert/strict'
import test from 'node:test'
import {SpatialPages} from '../src/adapters/mapGeometryPages'
import {compileAtlas} from '../src/content/compileAtlas'
import {paneCorners} from '../src/view/glazing'
import screen from '../src/view/libraryScreen.json'
import {libraryStairs} from '../src/view/libraryStairs'
import {backingCorner,SurfaceLayers} from '../src/view/surfaceLayers'

test('614119184 / only the 32 south stair cores behind the original grey strips receive a depth tag',()=>{
  const {meta}=compileAtlas('content/campus/atlas.json'),reader=new SpatialPages(meta,'.')
  const previous=new SurfaceLayers(meta.geometry.sha256,screen)
  const next=new SurfaceLayers(meta.geometry.sha256,{...screen,backings:[...screen.backings,...libraryStairs.backings]})
  const stale=new SurfaceLayers('stale',libraryStairs)
  const a=11.73*Math.PI/180,c=Math.cos(a),s=Math.sin(a)
  const steps=Array.from({length:32},()=>({front:[] as number[],back:[] as number[]}))
  for(const [page,chunk] of [['d7276bd282ea2425',0],['6b6637b1fcaed0d9',4]] as const){
    const block=reader.blocks(reader.locate({page,chunk,sourceFace:0}))[chunk]
    const {position:p,ink,part:[n,x,y,z,q]}=block
    assert(ink instanceof Uint8Array)
    const uv=paneCorners(p,ink,x,y,z,q,0),copy=ink.slice()
    const old=previous.encode(page,chunk,n,ink,uv)??uv
    const tags=next.encode(page,chunk,n,ink,uv)!
    assert.equal(stale.encode(page,chunk,n,ink,uv),undefined)
    assert.throws(()=>next.encode(page,chunk,n+1,ink,uv),/Stale backing span/)
    assert.deepEqual(ink,copy)
    for(let i=0;i<n;i++){
      // Reconstruct the two vertical rectangles from the authored X, depth
      // and height in local library coordinates, independent of the face list.
      const colour:number=ink[i*12]*65536+ink[i*12+1]*256+ink[i*12+2]
      const grey:boolean=colour===0x8e877c,pale:boolean=colour===0xd8ceba
      let core=false
      if(grey||pale){
        const u:number[]=[],d:number[]=[],h:number[]=[]
        for(let j=9*i;j<9*i+9;j+=3){
          const dx=x+496+p[j]*q,dz=z+19+p[j+2]*q
          u.push(dx*c-dz*s+9.92);d.push(dx*s+dz*c);h.push(y+p[j+1]*q)
        }
        const k=Math.round((Math.max(...h)-4.05-(grey?.017:0))/.146)-1
        const top=4.05+(k+1)*.146,width=grey?13.9155:14
        if(steps[k]&&Math.abs(Math.min(...u)+width)<.002&&Math.abs(Math.max(...u)-width)<.002&&
          Math.abs(Math.min(...h)-(grey?top-.109:4.05))<.002&&Math.abs(Math.max(...h)-top-(grey?.017:0))<.002&&
          d.every(v=>Math.abs(v-(33.8-k*.512+(grey?.276:.2585)))<.002)){
          steps[k][grey?'front':'back'].push(...d)
          core=pale
        }
      }
      for(let j=3*i;j<3*i+3;j++)assert.equal(tags[j],core?backingCorner+17:old?.[j]??0,page+'/'+i)
    }
    // Original sight line at (1152,767) in the 1344 x 840 survey.
    if(chunk===0){
      assert.equal(tags[3*1020],0)
      assert.equal(tags[3*1414],backingCorner+17)
      assert.equal(tags[3*1067],backingCorner+12)
    }
  }
  for(const {front,back} of steps){
    assert.equal(front.length,6)
    assert.equal(back.length,6)
    assert(Math.min(...front)-Math.max(...back)>.0149)
    assert(Math.max(...front)-Math.min(...back)<.020)
  }
})
