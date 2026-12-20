// SPDX-License-Identifier: MIT
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {basePortrait,campusKits,isPortraitPatch,looks,styles,type Portrait} from '../src/content/portrait'
import {genderOptions,genderOf,lookbook} from '../src/content/portraitPresets'
import {portraitVariation,locks,designAt,regions,variationModes} from '../src/content/portraitVariation'
import {portraitDesk} from '../src/authoring/portraitDesk'

test('lookbook / deterministic shuffled collections, actual kit changes and stable gender on consecutive rolls',()=>{
  assert.equal(new Set(lookbook.map(p=>p.id)).size,lookbook.length)
  for(const {model,styles,kits} of lookbook){
    assert(isPortraitPatch(model))
    assert(styles.length>1&&kits.length>1)
  }
  for(const gender of genderOptions){
    const pool=lookbook.filter(row=>gender==='any'||row.gender===gender)
    for(const start of [-2,-1,0,1,2,726]){
      const run=pool.map((_,i)=>designAt(start*pool.length+i,gender).id)
      assert.deepEqual([...run].sort(),pool.map(p=>p.id).sort())
    }
    const worn=new Set<string>(),hair=new Set<string>(),faces=new Set<string>()
    let p=basePortrait('qiao')
    for(let seed=-600;seed<600;seed++){
      const before=structuredClone(p),q=portraitVariation(p,seed,'cast',1,{gender},'sprig')
      assert(isPortraitPatch(q))
      assert.deepEqual(q,portraitVariation(p,seed,'cast',1,{gender},'sprig'))
      assert.deepEqual(p,before)
      assert.notEqual(q.attire,p.attire==='authored'?'sprig':p.attire)
      assert.notEqual(q.style,p.style)
      assert.equal(q.patch,0)
      if(gender!=='any')assert.equal(genderOf(q),gender)
      assert.equal(q.bodyFrame,genderOf(q)==='female'?0:1)
      if(!q.bodyFrame)assert(q.chinDepth>=.1)
      hair.add(q.style);faces.add(q.look);worn.add(q.attire)
      p=q
    }
    assert.deepEqual([...worn].sort(),[...campusKits].sort())
    if(gender==='any'){
      assert.deepEqual([...hair].sort(),[...styles].sort())
      assert.deepEqual([...faces].sort(),[...looks].sort())
    }
  }
})

test('lookbook / locks partition every field, optional controls and restricted shuffles never reset manual work',()=>{
  const p:Portrait={...basePortrait('ning'),attire:'pine',browColor:'#331407',hairColor:'#1f1716',irisColor:'#1c3456',lipColor:'#b8756d',
    patch:.18,freckles:.42,chinDepth:-.75,tips:.48,bodyFrame:.63,height:191,headSize:1.05}
  const cast=(seed:number,keys:typeof locks[number][])=>portraitVariation(p,seed,'cast',1,{gender:'male',locks:keys})
  const byPin={face:['browColor','irisColor','lipColor','look','irisTint',...regions.bone,...regions.upper,...regions.lower,...regions.nose,...regions.ears],
    hair:['style','dye','hairColor','tipColor',...regions.hair],skin:regions.skin.filter(k=>k!=='irisTint'),attire:['attire','model'],body:regions.body}
  assert.deepEqual(Object.values(byPin).flat().sort(),Object.keys(p).sort())
  for(const key of locks){
    const a=cast(91,[key]),b=cast(91,[])
    for(const k of Object.keys(p) as (keyof Portrait)[]){
      assert.equal(a[k],(byPin[key] as readonly string[]).includes(k)?p[k]:b[k],key+' / '+k)
    }
  }
  assert.deepEqual(cast(88,[...locks]),p)
  for(const mode of variationModes){
    assert.deepEqual(portraitVariation(p,1,mode,0),p)
    const q=portraitVariation(p,7489,mode)
    assert(isPortraitPatch(q))
    if(mode==='cast'||mode==='face'||mode==='hair')continue
    const allowed:readonly string[]=mode==='attire'?['attire']:regions[mode]
    for(const k of Object.keys(q) as (keyof Portrait)[])if(!allowed.includes(k))assert.equal(q[k],p[k])
  }
  assert.doesNotThrow(()=>portraitVariation(p,3,'cast',1,{}))
  for(const invalid of [null,false,['face'],{gender:'random'},{locks:['floor']},{locks:'face'},{typo:true}]){
    assert.throws(()=>portraitVariation(p,3,'cast',1,invalid as never))
  }
})

test('lookbook / agent can preview one full outfit and commit or undo a matching candidate',()=>{
  const base=basePortrait('lin')
  let overlay:Partial<Portrait>|null=null
  const {api}=portraitDesk({list:()=>[{id:'li',name:'李',outfit:'home',authored:base,appearance:{...base,...overlay},overlay}],
    write(_,after){overlay=after}})
  const options={gender:'female',locks:['skin']} as const
  const q=api.variation('li',2026,'cast',1,options)
  assert.equal(overlay,null)
  assert.equal(genderOf(q.appearance),'female')
  assert.equal(q.appearance.tone,base.tone)
  assert.notEqual(q.appearance.attire,'home')
  assert.deepEqual(api.vary('li',2026,'cast',1,options).appearance,q.appearance)
  assert.deepEqual(api.undo('li').appearance,base)
})
