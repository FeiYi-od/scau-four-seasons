// SPDX-License-Identifier: MIT
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {readCage} from '../src/view/atelier/cage'
import {faceSurface} from '../src/view/atelier/surface'
import {coiffure} from '../src/view/atelier/hair'
import {basePortrait,looks,resolvePortrait,isPortraitPatch} from '../src/content/portrait'
import {PortraitPatchSchema} from '../src/content/schema'
import {portraitVariation,regions} from '../src/content/portraitVariation'
import {recipes} from '../src/content/portraitFeatures'

const cage=readCage(Uint8Array.from(gunzipSync(readFileSync('public/models/atelier.bin.gz'))).buffer)
const ids=[...cage.tag.keys()]
const rim=ids.filter(i=>[26,36].includes(cage.tag[i]))
const ref=cage.forms[0]
const lining=ids.filter(i=>cage.tag[i]===2).map(i=>[i,rim.find(j=>
  [0,1,2].every(k=>ref[j*5+k]===ref[i*5+k]))??-1]).filter(([,j])=>j>=0)

test('mouth / every lining vertex follows the rim through speech, smiles and blinking on all four heads',()=>{
  assert.equal(lining.length,rim.length)
  assert.ok(rim.length>=32)
  assert.equal(recipes.嘴唇.length,16)
  for(const look of looks){
    const silhouettes=new Set<string>()
    for(const [name,patch] of recipes.嘴唇){
      assert(isPortraitPatch(patch))
      const g=faceSurface(cage,{...basePortrait(look),...patch})
      const pos=g.getAttribute('position'),moves=g.morphAttributes.position!
      const seam=(tag:number)=>rim.find(i=>cage.tag[i]===tag&&ref[i*5]===0)!
      const upper=seam(26),lower=seam(36)
      const gap=pos.getY(upper)-pos.getY(lower)
      const opening=gap+moves[1].getY(upper)-moves[1].getY(lower)
      assert.ok(Math.abs(gap)<.96&&opening>4&&opening<10,[look,name,gap,opening].join(' '))
      for(const a of [pos,...moves])for(const [i,j] of lining){
        assert.equal(a.getX(i),a.getX(j));assert.equal(a.getY(i),a.getY(j));assert.equal(a.getZ(i),a.getZ(j))
      }
      silhouettes.add(rim.map(i=>[pos.getX(i),pos.getY(i),pos.getZ(i)].map(v=>Math.round(v*10))).join())
      g.dispose()
    }
    assert.equal(silhouettes.size,recipes.嘴唇.length)
  }
})

test('mouth / partial edits preserve chosen pigment, pose, wardrobe, and other facial features',()=>{
  const partial={lipSpan:.2,lipEdge:-.3,lipColor:'#a4585f',lipShine:.71,lipDepth:-.5} as const
  assert.deepEqual(PortraitPatchSchema.parse(partial),partial)
  assert(!PortraitPatchSchema.safeParse({lipEdge:1.01}).success)
  assert(!PortraitPatchSchema.safeParse({lipColor:'auto.png'}).success)
  const p=resolvePortrait({...basePortrait('lin'),...partial})
  const picks=new Set<number>()
  for(let i=0;i<24;i++){
    const v=portraitVariation(p,i,'mouth')
    const local=new Set<string>(regions.mouth)
    for(const k of Object.keys(p) as (keyof typeof p)[])if(!local.has(k))assert.equal(p[k],v[k])
    const keep=portraitVariation(p,i,'cast',1,{locks:['face']})
    assert.equal(keep.lipColor,p.lipColor)
    picks.add(v.lipBow)
  }
  assert.ok(picks.size>=19)
})

test('hair / bends change lengthwise silhouette without moving the cap or adding triangles',()=>{
  for(const style of ['ribbon','side','wave','cascade'] as const){
    const p={...basePortrait('qiao'),style}
    const a=coiffure({...p,hairWave:-1,flyaway:-1},true,cage),b=coiffure({...p,hairWave:1,flyaway:1},true,cage)
    const ch=a.getAttribute('chart'),u=a.getAttribute('position'),v=b.getAttribute('position')
    assert.equal(a.index!.count,b.index!.count)
    let moved=0
    for(let i=0;i<ch.count;i++){
      const d=Math.hypot(u.getX(i)-v.getX(i),u.getY(i)-v.getY(i),u.getZ(i)-v.getZ(i))
      assert.ok(d<14,style+' strand displacement in mm: '+d)
      if(ch.getW(i)===3||ch.getY(i)===0)assert.equal(d,0)
      if(d>.7)moved++
    }
    assert.ok(moved>350)
    a.dispose();b.dispose()
  }
})
