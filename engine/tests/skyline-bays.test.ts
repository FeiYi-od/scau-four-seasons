// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test from 'node:test'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {SpatialPages} from '../src/adapters/mapGeometryPages'
import skyline from '../src/adapters/skylineBays.json'
import {paneCorners} from '../src/view/glazing'
import {shellCorners,wallCode,firstWall,stride,type ShellPlan} from '../src/view/shellPlan'
import {backingCorner} from '../src/view/surfaceLayers'

test('a shared corner retains its elevation, bay count and facade phase exactly on GPU upload',()=>{
  for(const phase of [0,1,252,255])for(const col of [0,1,36])for(const n of [1,5,7])
  for(const y of [-1.78,-.78,n+.09,n+.94]){
    const packed=Math.fround(wallCode(col,y,n)+phase/256)
    const code=Math.floor(packed)-firstWall,v=code%120
    assert.ok(packed>=firstWall&&packed<backingCorner)
    assert.equal((packed-Math.floor(packed))*256,phase)
    assert.equal(Math.floor(code/stride),col)
    assert.equal(Math.floor(code%stride/120)+1,n)
    assert.ok(Math.abs((v<64?(v-92)/48:n+(v-64)/48)-y)<=1/96)
  }
  assert.throws(()=>wallCode(37,2.02,2))
  assert.throws(()=>wallCode(1,-.3,2))
  const ink=new Uint8Array(12),p=new Uint8Array([15,13,14])
  assert.equal(shellCorners(skyline,'custom',1,ink,p),p)
  ink[3]=1
  const spec={geometry:'',pages:{site:{0:[0,132,34500,35500,34600]}}}
  assert.throws(()=>shellCorners(spec,'site',0,ink,p))
  ink[3]=0
  assert.throws(()=>shellCorners(spec,'site',0,ink,undefined))
})

test('every signed background corner belongs to one plain source wall and a verified complete quad',()=>{
  const atlas=compile(loadSources('campus'),'campus').atlas!,reader=new SpatialPages(atlas,'.')
  assert.equal(skyline.geometry,atlas.geometry.sha256)
  const plan:ShellPlan=skyline
  let triangles=0
  const pairs=new Map<string,number[][]>()
  for(const [page,chunks] of Object.entries(plan.pages)){
    const ref=reader.locate({level:0,page,chunk:0,sourceFace:0})
    const blocks=reader.blocks(ref)
    for(const [chunk,row] of Object.entries(chunks)){
      const {part,position,ink}=blocks[Number(chunk)]
      assert.ok(ink instanceof Uint8Array)
      const original=ink.slice(),prior=paneCorners(position,ink,part[1],part[2],part[3],part[4])
      const out=shellCorners(plan,page,Number(chunk),ink,prior)!
      assert.deepEqual(ink,original)
      assert.equal(out.length,position.length/3)
      assert.equal(row.length%5,0)
      for(let i=0;i<row.length;i+=5){
        const ix=row[i]*3
        const pts:string[]=[]
        const corners=[]
        for(let j=ix;j<ix+3;j++){
          assert.equal(ink[4*j+3],1)
          assert.equal(out[j],row[i+2+j-ix]+row[i+1]/256)
          corners.push(out[j])
          pts.push([Math.round((part[1]+position[j*3]*part[4])*100),Math.round((part[3]+position[j*3+2]*part[4])*100)].join(','))
        }
        const key=[...new Set(pts)].sort().join('/')
        const faces=pairs.get(key)??[]
        faces.push(corners);pairs.set(key,faces)
        triangles++
      }
    }
  }
  assert.equal(triangles,skyline.summary.facades*2)
  assert.equal(pairs.size,skyline.summary.facades)
  assert.ok(skyline.summary.split>700)
  for(const [key,faces] of pairs){
    assert.equal(faces.length,2,key)
    assert.equal(new Set(faces.flat()).size,4,key)
    assert.equal(new Set(faces.flat().map(c=>c%1)).size,1,key)
  }
})
