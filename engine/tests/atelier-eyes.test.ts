// SPDX-License-Identifier: MIT
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {readCage} from '../src/view/atelier/cage'
import {faceSurface} from '../src/view/atelier/surface'
import {portraitVariation,regions} from '../src/content/portraitVariation'
import {basePortrait,looks,isPortraitPatch} from '../src/content/portrait'
import {recipes} from '../src/content/portraitFeatures'
import {eyeGap} from '../scripts/inspection/atelier/measure'

const cage=readCage(Uint8Array.from(gunzipSync(readFileSync('public/models/atelier.bin.gz'))).buffer)
test('eyes / all authored eyelids seal, pupils stay round on the deformed surface',()=>{
  assert(recipes.眼睛.length>=12)
  for(const look of looks){
    const variants=new Set<string>()
    for(const [name,patch] of recipes.眼睛){
      assert(isPortraitPatch(patch))
      const p={...basePortrait(look),...patch}
      const g=faceSurface(cage,p),a=g.getAttribute('position'),c=g.getAttribute('chart'),b=g.morphAttributes.position![0]
      for(const side of [-1,1]){
        const gap=(t:number)=>eyeGap(cage.tag,i=>[a.getX(i),a.getY(i)+b.getY(i)*t,a.getZ(i)+b.getZ(i)*t],side)
        const open=gap(0),mid=gap(.6),closed=gap(1)
        const note=look+' / '+name+' / '+side+' / '+[open.opening,mid.opening,closed.opening,closed.overlap]
        assert(open.opening>4&&open.opening>mid.opening&&mid.opening>closed.opening,note)
        assert(closed.opening<=.05&&closed.overlap<=.36,note)
        if(side===1)variants.add(JSON.stringify([open.top,open.bottom]))
        let axis=-1,count=0
        for(let i=0;i<c.count;i++){
          if(cage.tag[i]!==1||a.getX(i)*side<=0)continue
          assert.equal(b.getX(i),0)
          assert.equal(b.getY(i),0)
          assert.equal(b.getZ(i),0)
          if(axis<0)axis=i
          assert(Math.abs((c.getX(i)-c.getX(axis))*p.headSize-a.getX(i)+a.getX(axis))<.001)
          assert(Math.abs((c.getY(i)-c.getY(axis))*p.headSize-a.getY(i)+a.getY(axis))<.001)
          count++
        }
        assert(count>10,note)
      }
      g.dispose()
    }
    assert.equal(variants.size,recipes.眼睛.length)
  }
})

test('eyes / reroll the opening and the iris independently without losing the artist’s colours',()=>{
  const base={...basePortrait('jun'),irisColor:'#613d24' as const,pupil:.32,lash:-.6,glint:.28}
  for(const mode of ['iris','eye'] as const){
    const next=portraitVariation(base,125,mode)
    assert.notDeepEqual(next,base)
    assert.equal(next.irisColor,base.irisColor)
    for(const k of regions[mode==='iris'?'eye':'iris'])assert.equal(next[k],base[k],k)
  }
})

test('eyes / small to large, lid depth stays in front of the same-eye cornea at closure',()=>{
  for(const look of looks){
    let prior=0
    for(const eyeSize of [-1,-.5,0,.5,1]){
      const g=faceSurface(cage,{...basePortrait(look),eyeSize})
      const a=g.getAttribute('position'),b=g.morphAttributes.position![0]
      const opening=eyeGap(cage.tag,i=>[a.getX(i),a.getY(i),a.getZ(i)],1)
      const width=opening.top.at(-1)![0]-opening.top[0][0]
      assert(width*opening.opening>prior*1.08)
      prior=width*opening.opening
      const z=(i:number)=>a.getZ(i)+b.getZ(i)
      const central=(tag:number)=>Array.from(cage.tag.keys()).filter(i=>cage.tag[i]===tag&&Math.abs(a.getX(i)-32)<4.8)
      const iris=Math.max(...central(1).map(z))
      for(const tag of [10,13])for(const i of central(tag))assert(z(i)>iris)
      g.dispose()
    }
  }
})

test('identity / outfit and face rolls both bound combined proportions, while leaving eye spacing and arches distinct',()=>{
  for(const gender of ['male','female'] as const)for(const mode of ['cast','face'] as const){
    const base=basePortrait(gender==='male'?'lin':'qiao')
    const set=Array.from({length:600},(_,i)=>portraitVariation(base,i-80,mode,1,{gender}))
    for(const p of set){
      const spread=.58*p.faceWidth+.58*p.jaw+.33*p.chinWidth+.36*p.fullness
      const height=.83*p.length+.87*p.midface+.71*p.chin
      assert.ok(spread-.72*height<1&&spread-.72*height> -1.12)
      assert.ok(Math.abs(p.spacing)<=.68&&p.chinDepth<=.39)
      if(gender==='female')assert.ok(p.chinDepth>=.12)
    }
    for(const key of ['spacing','browPeak','browTail','eyeSize'] as const){
      const values=set.map(p=>p[key])
      assert.ok(Math.max(...values)-Math.min(...values)>1,key)
    }
  }
})

test('cast / long runs distribute visibly different silhouettes, eye opening and nose profiles with hair locked',()=>{
  for(const gender of ['male','female'] as const){
    const base=basePortrait(gender==='male'?'lin':'qiao')
    for(const first of [-24,0,1512,52704]){
      const samples=Array.from({length:12},(_,i)=>portraitVariation(base,first+i,'cast',1,
        {gender,locks:['hair','skin','attire','body']}))
      for(const [key,min] of [['jaw',.64],['chinWidth',.58],['chin',.39],['eyeSize',.54],
          ['bridge',.81],['tilt',.5],['midface',.5],['noseLength',.56]] as const){
        const values=samples.map(s=>s[key])
        assert(Math.max(...values)-Math.min(...values)>min,gender+' '+first+' '+key+' '+values.join(','))
      }
      assert(samples.every(p=>p.style===base.style&&isPortraitPatch(p)))
    }
  }
})
