// SPDX-License-Identifier: MIT
// From engine/: node --import tsx scripts/inspection/sitefit/overlapSupport.ts overlap.json NEW.json [--box x0 z0 x1 z1]
// Probe the representative point on source 2. Never use a cluster's peak as
// its height here, or substitute the highest floor at the same XZ. --box
// tests the point, not its cluster bounds. Use reportSHA256 + index to look
// up both source faces. Positive deltas are above the supporting contact.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync,writeFileSync} from 'node:fs'
import {z} from 'zod'
import {SpatialPages,type Block} from '../../../src/adapters/mapGeometryPages'
import {compile} from '../../../src/content/compiler'
import {loadSources} from '../../../src/content/load'
import type {Vec} from '../../../src/content/schema'
import {surfaceFor} from '../../../src/content/surface'
import {ready} from '../../../src/kernel/physics'
import {World} from '../../../src/kernel/world'

const [input,output,...args]=process.argv.slice(2)
assert(output&&(!args.length||args.length===5&&args[0]==='--box'),'Expected overlap.json NEW.json [--box x0 z0 x1 z1]')
const n=z.number(),id=z.int().nonnegative()
const rect=z.tuple([n,n,n,n]).refine(([x,y,u,v])=>x<u&&y<v)
const face=z.object({page:z.string().regex(/^[0-9a-f]{16}$/),band:id,chunk:id,fragment:id,face:id,
  ink:z.string().regex(/^[0-9a-f]{8}$/),material:z.enum(['soil','road','walk','pad','brick','quartz','finish','stripe','slate'])})
const site=z.object({kind:z.enum(['soil-above','soil-near','stripe-above','paving-near','repeat']),
  point:z.tuple([n,n,n]),box:rect,gap:n,low:n,peak:n,sources:z.tuple([face,face])})
const raw=readFileSync(input),doc=JSON.parse(raw.toString('utf8'))
assert(doc.schema===1&&doc.settings?.palette===2,'Expected an overlap.py report with palette 2')
const rows=z.array(site).parse(doc.sites),area=rect.parse(doc.rect)
const box=args.length?rect.parse(args.slice(1).map(Number)):area
const inside=([l,t,r,b]:number[],x:number,z:number)=>x>=l&&x<=r&&z>=t&&z<=b
assert(inside(area,box[0],box[1])&&inside(area,box[2],box[3]),'Requested box leaves the capture')
assert.equal(rows.length,doc.summary.sites,'Incomplete overlap report')
const game=compile(loadSources('campus'),'campus'),atlas=game.atlas!,surface=surfaceFor(game)!
assert.equal(doc.world,game.version,'Different authoring world')
for(const key of ['geometry','contact','navigation'] as const)assert.equal(doc[key],atlas[key]?.sha256,key)
assert.equal(doc.source,atlas.source,'Different survey')
assert.deepEqual(doc.layers,atlas.layers,'Different contact layers or order')
const selected=rows.map(({point:[x,,z],box:b,gap,low,peak,kind,sources:[a,c]},index)=>{
  assert(inside(area,x,z)&&inside(b,x,z)&&surface.inBounds(x,z)&&low<=gap&&gap<=peak,'Invalid witness '+index)
  assert(kind.startsWith('soil-')===(a.material==='soil')&&(kind==='stripe-above')===(a.material==='stripe')&&
    (kind==='repeat')===(a.ink===c.ink)&&(kind!=='soil-above'||gap>=0)&&(kind!=='soil-near'||gap<=0)&&
    c.material!=='soil'&&c.material!=='stripe','Inconsistent source order '+index)
  return {index,x,z,cell:surface.cell(x,z)}
}).filter(({x,z})=>inside(box,x,z))

// A subdivided or shifted witness can lie outside its *raw* parent. Check
// the actual WSP address, not a second height from the unmounted mesh.
const pages=new SpatialPages(atlas,'.')
let page='',blocks:Block[]=[]
const refs=selected.flatMap(({index})=>rows[index].sources.map((src,i)=>({index,src,i})))
for(const {index,src,i} of refs.sort((a,b)=>a.src.page.localeCompare(b.src.page))){
  if(src.page!==page){
    page=src.page
    blocks=pages.blocks(pages.locate({page,chunk:src.chunk,sourceFace:src.face}))
  }
  const b=blocks[src.chunk]
  assert(b&&b.ref.level===src.band&&b.fragment===src.fragment&&b.part[5]===0&&src.face<b.part[0],
    'Invalid WSP source '+index+' '+[page,src.chunk,src.fragment,src.face].join('/'))
  // The mounted vertices still use this block's signed Int16 coordinate frame.
  const {point:[x,y,z],gap}=rows[index]
  assert([x,i?y:y+gap,z].every((v,d)=>Math.abs(v-b.part[d+1])<=32768*b.part[4]+.001),
    'Witness outside WSP frame '+index)
}

await ready()
const world=new World(game,true),p=world.physics
const counts:Record<string,number>={},round=(v:number)=>+v.toFixed(6)
let cell:number|undefined
try{
  const checks=selected.sort((a,b)=>a.cell-b.cell).map(({index,cell:k,x,z})=>{
    const {point,kind,gap}=rows[index],y=point[1]
    if(cell!==k){p.refresh(point);cell=k}
    p.ensure(point)
    const h=p.support(point,.38,.43,['player'])
    const foot:Vec|undefined=h&&[x,h.y+.009,z]
    const clear=foot&&p.canStand(foot)
    const state=!foot?'no-contact-in-window':clear?'point-clear':'check-clearance'
    counts[state]=(counts[state]??0)+1
    const other=surface.levels(x,z).filter(q=>!h||Math.abs(q.y-h.y)>.02)
    return {index,kind,point,gap,contact:h?.id??null,contactY:h?round(h.y):null,state,
      pavingMinusFoot:h?round(y-h.y):null,
      soilMinusFoot:h&&kind.startsWith('soil-')?round(y+gap-h.y):null,
      blocker:foot&&!clear?p.outside(foot)??p.standBlocker(foot,['player']):undefined,
      water:foot&&p.waterAt(foot)?.id,otherLevels:other.length?other.map(q=>[q.id,round(q.y)]):undefined}
  }).sort((a,b)=>a.index-b.index)
  const result={schema:1,world:game.version,reportSHA256:createHash('sha256').update(raw).digest('hex'),
    total:rows.length,box,counts,checks,note:'Zero-based overlap.sites index. Signed metres at this point. Static clearance only, not route evidence.'}
  writeFileSync(output,JSON.stringify(result)+'\n',{flag:'wx'})
  console.log(checks.length,'of',rows.length,counts)
}finally{world.dispose()}
