// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import {limit,treeBed,type Section} from '../src/content/huashanFork'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {surfaceFor} from '../src/content/surface'
import {vergeNormals} from '../src/view/grounds/verge'
import {alignJoints} from '../src/view/joints'
import {SiteFit} from '../src/content/siteFit'
import {SpatialPages} from '../src/adapters/mapGeometryPages'
import {GeometryPlacements} from '../src/adapters/mapGeometryPlacement'
const d=compile(loadSources('campus'),'campus')
const atlas=d.atlas!,s=surfaceFor(d)!,fit=s.layers!.fit!
const lookup=new GeometryPlacements(s,atlas)
const pages=new SpatialPages(atlas,'.')
const frame=(u:number,v:number,h:number)=>{
  const c=Math.cos(.02519472535650491),r=Math.sin(.02519472535650491)
  return [-1177.5611161602665+c*u-r*v,2.127001833170493+h,-421.53458014693234-r*u-c*v]
}

test('site fit / both lips and 58 graded forecourt strips stay continuously supported at survey resolution',()=>{
  const survey=s.west!.survey
  // The signed shore predates the street overlay. Project its kerb and
  // parent first, then check the exposed top at the same world position.
  const edge:Section=[[-1190,-2.871],[-1188,-2.878],[-1186,-2.903],[-1182,-2.99],
    [-1180,-3.026],[-1178,-3.028],[-1176,-2.992],[-1174,-2.91],[-1172,-2.874],
    [-1170,-2.917],[-1168,-3.063],[-1167,-3.092]]
  const ramp:Section=[[442,2.13],[443,2.137],[444,2.173],[445,2.22],
    [447,2.284],[448,2.305],[449,2.34]]
  const walk:Section=[[449.97,2.5],[450.6,2.564],[451.1,2.593],[452,2.603]]
  // Raycast the rendered planter panels. The planting turns into paving
  // at the rear, so a single interpolated grid height cannot describe it.
  const vertices:number[]=[]
  treeBed(s,(a,b,c,d)=>vertices.push(...a,...b,...c,...a,...c,...d))
  const grove=new T.Mesh(new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(vertices,3)),
    new T.MeshBasicMaterial({side:T.DoubleSide}))
  const ray=new T.Raycaster(new T.Vector3(),new T.Vector3(0,-1,0))
  let n=0,paved=0,taper=0,panels=0,planted=0
  function probe(u:number,v:number,h:number){
    const [x,y,z]=frame(u,v,h)
    // Check the exposed surface and the actual parent independently.
    // A shallow new apron should never add a second landing below it.
    const levels=survey.levels(x,z,1.76,true),live=survey.levels(x,z)
    const current=live.at(-1),prior=levels.at(-1)
    if(current?.id.startsWith('surface.relief-kerb.')){
      assert.ok((v===-14.05||v===-13.95)&&x>-1125.16&&x<-1112.5)
      assert.ok(prior&&current.y>prior.y&&current.y-prior.y<=.095)
      assert.equal(live.length,1)
      taper++
    }else assert.deepEqual(live,levels)
    // The new bend follows the graded bank on the outside of the
    // terrace. Its paving is a separate contact above the clipped land.
    if(v===-14.05&&x>-1124){
      assert.ok(levels.some(q=>q.id.startsWith('surface.land.')&&Math.abs(q.y-survey.height(x,z))<.006))
      if(x>-1121.3){
        assert.ok(levels.some(q=>q.id.startsWith('surface.hsreal-east-steps.')&&Math.abs(q.y+2.86)<.006))
        paved++
      }
    }else assert.ok(levels.some(q=>Math.abs(q.y-y)<.012),JSON.stringify({x,y,z,levels}))
    const top=s.levels(x,z).at(-1)
    assert.ok(top)
    assert.deepEqual(top,s.levels(x,z,1.76,true).at(-1))
    let expected=y,kind='floor'
    if(u===72){
      if(z< -449.96){kind='hs-avenue-walk';expected=limit(walk,-z)}
      else expected=z< -449?2.37:limit(ramp,-z)
    }else if(v===-14.05&&x< -1166.9){
      kind='land';expected=limit(edge,x)
    }else if(v===-14.05&&x< -1146){
      kind='xiyuan-junction-porch'
    }else if(v===-14.05||x> -1130){
      ray.ray.origin.set(x,5,z)
      const hit=ray.intersectObject(grove)[0]
      if(hit){
        kind='xiyuan-grove';expected=hit.point.y
        panels++
        if(expected> -2)planted++
      }else{
        assert.ok(x> -1112.8&&v===-14.05)
        kind='xiyuan-junction-1';expected=-1.697+.074*(x+1112.663)
      }
    }
    const tolerance=kind.startsWith('xiyuan-') ? .006 : .012
    assert.ok(top.id.startsWith('surface.'+kind+'.')&&Math.abs(top.y-expected)<tolerance,
      JSON.stringify({x,z,expected,kind,top}))
    n++
  }
  for(let i=0;i<621;i++)for(const v of [-14.05,-13.95])probe(-12.81+.125*i,v,-5)
  for(let i=0;i<579;i++)probe(72,-.25+.05*i,.003)
  assert.equal(n,1821)
  assert.equal(paved,71)
  assert.equal(taper,203)
  assert.equal(panels,406)
  assert.equal(planted,218)
  const [x,y,z]=d.entities.find(e=>e.id==='campus.xy.street')!.p
  assert.ok(s.levels(x,z).some(q=>Math.abs(y-q.y)<.005&&q.id.startsWith('surface.floor.')))
})
test('site fit / the plaza and lab approach inserts attach to actual supports with source addresses',()=>{
  const front=fit.frontages
  for(const [name,x,z] of [['q37',846.1,-256.35],['q36',891.1,-229.4]]as const){
    const record=front.find(a=>a.spec.id===name)!
    const id='surface.sitefit-'+name+'-floor.'+Math.floor(x/32)+'.'+Math.floor(z/32)
    assert.ok(record.spec.hosts.length)
    assert.equal(s.layers!.source(id)!.apron?.id,name)
    assert.ok(record.spec.faces>=record.spec.contacts&&record.spec.contacts>0)
    assert.equal(record.data.length,record.spec.faces*22+record.spec.clumps*10)
    const found=s.levels(x,z).filter(q=>q.id===id)
    assert.ok(found.length,JSON.stringify({name,x,z,levels:s.levels(x,z)}))
  }
  const copy=fit.payload!.slice()
  copy[fit.palette!.data.length+21]=255
  assert.throws(()=>new SiteFit(fit.spec,atlas.pages,fit.spec.roadbed,fit.file,copy))
})

test('site fit / live contact face maps to the unsigned parent index even across fan subdivision and original riser removal',()=>{
  const cutPrefix=new Map([['surface.floor.-33.-13',21],['surface.floor.-32.-13',4]])
  for(const row of fit.spec.contact){
    let next=row.faces
    for(const [face,source,parts]of row.divide??[]){
      const parent=lookup.contact({id:row.page,activeFace:face})
      assert.equal(parent.sourceFace,face+(cutPrefix.get(row.page)??0))
      assert.deepEqual(parent.triangle.flat().map(v=>Math.round(100*v)),source)
      assert.equal(lookup.contact({id:row.page,sourceFace:parent.sourceFace}).activeFace,face)
      for(let i=9;i<parts.length;i+=9,next++){
        const child=lookup.contact({id:row.page,activeFace:next})
        assert.equal(child.sourceFace,parent.sourceFace)
        assert.equal(child.activeFace,next)
        assert.equal(child.placement?.site,'sitefit')
        assert.ok(child.activeTriangle?.flat().every(Number.isFinite))
      }
    }
    for(const [first,n]of row.omit??[]){
      const cut=lookup.contact({id:row.page,sourceFace:first})
      assert.equal(cut.activeFace,null)
      assert.equal(cut.placement?.site,'sitefit')
      const [,index]=fit.activeSpan([row.page,first+n,1])
      assert.equal(lookup.contact({id:row.page,activeFace:index}).sourceFace,first+n)
    }
    if(row.move?.length){
      // SiteFit moves index the surviving buffer after district cuts.
      const activeFace=Math.floor(row.move[0][0]/9)
      const hit=lookup.contact({id:row.page,activeFace})
      assert.equal(hit.placement?.site,'sitefit')
      assert.equal(hit.placement?.sha256,fit.file.sha256)
      assert.equal(lookup.contact({id:row.page,sourceFace:hit.sourceFace}).activeFace,activeFace)
    }
  }
  const id='surface.retaining.-35.-13'
  const cut=lookup.contact({id,sourceFace:0})
  assert.equal(cut.placement?.site,'huashan-yard')
  assert.equal(cut.activeFace,null)
  assert.equal(lookup.contact({id,activeFace:0}).sourceFace,3)
})
test('site fit / source addresses, all page variants, material ownership and retirement stay aligned',()=>{
  const withdrawn=new Map<string,number>()
  const gymPaint:string[]=[]
  let moved=0,removed=0,retiredPaint=0,retiredFinish=0,movedThenRemoved=0
  // A later GLB may replace a *subset* of an older painted WSP chunk.
  // Split at each independently signed cut and verify both ends of
  // every surviving and retired run. The fallback retains its colour,
  // but picking it must identify the replacement rather than a finish.
  const cuts=s.layers!.cuts!.sites.flatMap(({asset,sha256,render})=>
    render.map(({page,chunk,drop})=>({page,chunk,drop,asset,sha256})))
  for(const part of fit.spec.display){
    const b=pages.blocks(pages.locate({page:part.page,chunk:part.chunk,sourceFace:0}))[part.chunk]
    const p=lookup.fitted(b)!
    // A later parcel can already own the clearance beneath its road.
    // Verify its signed source and then the exact input to the grading pass.
    const prior=b.position.slice()
    s.layers?.elevation?.adjust(part.page,b.fragment,prior)
    s.layers?.cuts?.render(part.page,b.chunk,b.fragment,prior)
    s.layers?.roadbed?.render(part.page,b.chunk,b.fragment,prior)
    const [,x,y,z,step]=b.part
    alignJoints(s.shape.joins,prior,x,y,z,step)
    // Omission happens after all moves. The address stays valid but
    // every vertex of a retired triangle resolves to its fitted first one.
    const intervals=cuts.filter(c=>c.page===part.page&&c.chunk===part.chunk)
      .flatMap(c=>c.drop.map(([i,n])=>({first:i,last:i+n,asset:c.asset,sha256:c.sha256})))
    // A fully loaded district may retire a previously graded face. In
    // that case check both its pre-load move and the live degenerate
    // triangle. It must never turn back into a slab at another elevation.
    let fallback:Int16Array|undefined
    const omitted=new Set<number>()
    for(const [i,n]of part.omit??[])for(let j=i;j<i+n;j++)omitted.add(j)
    for(const [i,from,to]of part.move??[]){
      const face=Math.floor(i/9)
      const owner=intervals.find(r=>r.first<=face&&face<r.last)
      if(owner){
        if(!fallback){
          fallback=b.position.slice()
          s.layers!.elevation?.adjust(part.page,b.fragment,fallback)
          s.layers!.cuts!.render(part.page,b.chunk,b.fragment,fallback,true)
          s.layers!.roadbed?.render(part.page,b.chunk,b.fragment,fallback)
          alignJoints(s.shape.joins,fallback,x,y,z,step)
          assert(b.ink instanceof Uint8Array)
          fit.render(part.page,b.chunk,b.fragment,fallback,b.ink.slice())
        }
        assert.equal(fallback[i],to)
        const at=face*9
        for(let j=0;j<9;j++)assert.equal(p[at+j],prior[at+j%3])
        assert.equal(lookup.edit(b,face)?.placement.sha256,owner.sha256)
        withdrawn.set(owner.asset,(withdrawn.get(owner.asset)??0)+1)
        moved++
        continue
      }
      assert.equal(prior[i],from)
      prior[i]=to
      if(omitted.has(Math.floor(i/9)))movedThenRemoved++
      else assert.equal(p[i],to)
      moved++
    }
    for(const i of omitted){
      assert.equal(lookup.edit(b,i)?.placement.status,'retired')
      for(let j=0;j<9;j++)assert.equal(p[9*i+j],prior[9*i+j%3])
      removed++
    }
    for(const [i,n,style]of part.finish??[]){
      const breaks=new Set([i,i+n])
      for(const [first,len]of part.omit??[]){
        if(i<first&&first<i+n)breaks.add(first)
        if(i<first+len&&first+len<i+n)breaks.add(first+len)
      }
      for(const {first,last} of intervals){
        if(i<first&&first<i+n)breaks.add(first)
        if(i<last&&last<i+n)breaks.add(last)
      }
      const span=[...breaks].sort((a,b)=>a-b)
      for(let j=1;j<span.length;j++){
        const start=span[j-1],end=span[j]
        const prior=intervals.find(r=>r.first<=start&&r.last>=end)
        if(prior?.asset==='qb020'){
          for(let at=start;at<end;at++)gymPaint.push([part.page,part.chunk,b.fragment,at,style].join('/'))
        }else if(prior)retiredPaint+=end-start
        if(omitted.has(start))retiredFinish+=end-start
        for(const at of [start,end-1]){
          const hit=lookup.edit(b,at)
          if(omitted.has(at)){
            assert.equal(prior,undefined)
            assert.equal(hit?.placement.status,'retired')
            assert.equal(hit?.placement.site,'sitefit')
            assert.equal(hit?.placement.sha256,fit.file.sha256)
            assert.equal(hit?.finish,undefined)
            continue
          }
          if(!prior){assert.equal(hit?.finish,style);continue}
          assert.equal(hit?.placement.status,'retired')
          assert.equal(hit?.placement.asset,prior.asset)
          assert.equal(hit?.placement.sha256,prior.sha256)
          assert.equal(hit?.finish,undefined)
        }
      }
    }
  }
  // old_gym._cutouts and its middle-band counterpart withdraw the
  // painted remnants of the same raised landing. Keep the count for
  // every earlier building independent, and verify each material ID.
  assert.deepEqual(gymPaint.sort(),[
    '4b2b7a624f57779f/25/1355/159/103',
    '4b2b7a624f57779f/25/1355/166/148',
    '4b2b7a624f57779f/25/1355/169/132',
    '9c6cfb3af80027ca/10/4273/1932/163',
    '9c6cfb3af80027ca/10/4273/1933/163',
    '9c6cfb3af80027ca/10/4273/1934/132',
  ])
  assert.equal(retiredPaint,27464)
  assert.equal(retiredFinish,4046)
  // Lower court and access roads replace the previous pavement. Count
  // every resolution and retain the original signed addresses for picking.
  assert.deepEqual(Object.fromEntries(withdrawn),{hs053:276})
  assert.equal(moved,202327)
  assert.equal(movedThenRemoved,4990)
  assert.equal(removed,60698)
})
test('site fit / Huashan 13 north cut follows the basement plinth without raising the corridor',()=>{
  const r=.935,c=Math.cos(.003)*r,a=Math.sin(.003)*r
  // The four western panels join the bend at z=-404 to the lower court
  // and corridor sills. Keep the original diagonal in each panel.
  const run=[1.65,1.65,1.64,1.64,1.63]
  for(const {surface,foot,sill} of [
    {surface:s.west!.survey,foot:[-2.14,-1.06,.10,-.56,.77],sill:[.60,.60,.60,.60,.83]},
    {surface:s,foot:[-1.32,-1.06,-.53,-.61,.77],sill:[-.891,-2.436,-2.285,-.442,.822]}
  ]){
    let bank=0
    for(let i=0;i<310;i++)for(const v of [27.16,27.65,28.31]){
      const u=.25+i*.25,x=-1106+c*u-a*v,z=-377.1-a*u-c*v
      const levels=surface.levels(x,z)
      // The 2.05 m cut returns to the upper plinth from x=-1046 to -1044.
      let y=2.995-.119-.032*(v-27)-2.05*Math.min(1,Math.max(0,(-1044-x)/2))
      if(x<-1098){
        const panel=(x+1106)/2,k=Math.floor(panel),t=panel-k,d=z+404
        y=d<t*run[k+1]?
          foot[k]*(1-t)+foot[k+1]*t+(sill[k+1]-foot[k+1])*d/run[k+1]:
          foot[k]*(1-t)+sill[k+1]*t+(sill[k]-foot[k])*(d-t*run[k+1])/run[k]
        const floor=x< -1101 ? .66 : .95
        assert(y<floor&&levels.some(q=>q.id.startsWith('surface.hs17-floor.')&&Math.abs(q.y-floor)<.001))
        bank++
      }
      assert.ok(levels.some(q=>q.id.startsWith('surface.land.')&&Math.abs(q.y-y)<.013),JSON.stringify({x,z,y,levels}))
    }
    assert.equal(bank,102)
  }
})

test('site fit / adjacent LOD origins agree on the terrain normal, preserving other paints and face IDs',()=>{
  const [x,y,z]=frame(66.934,-13.825,-4.92)
  const a=new Uint8Array(Array(3).fill([153,183,97,4]).flat())
  const b=new Uint8Array([174,170,153,100,174,170,153,102,174,170,153,103])
  const c=new Uint8Array(Array(3).fill([94,99,55,4]).flat())
  const p=new Int16Array([0,0,0,20,20,0,0,0,50])
  const q=new Float32Array([400,100,-120,510,115,-120,400,160,-170])
  const original=c.slice()
  vergeNormals(s,p,a,x,y,z,.01)
  vergeNormals(s,q,b,x-4,y-1,z+1.2,.01)
  vergeNormals(s,p,c,x,y,z,.01)
  assert.equal(a[2],0)
  assert.notEqual(a[0],128)
  assert.deepEqual(a.subarray(0,3),b.subarray(0,3))
  assert.deepEqual([...b].filter((_,i)=>i%4===3),[100,102,103])
  assert.deepEqual(c,original)
})

test('site fit / a stale source, duplicate block, wet or changed grid cannot partially modify an active map',()=>{
  const stale=structuredClone(fit.spec)
  assert.throws(()=>new SiteFit(stale,atlas.pages,'0'.repeat(64),fit.file))
  stale.display.push(stale.display[0])
  assert.throws(()=>new SiteFit(stale,atlas.pages,fit.spec.roadbed,fit.file,fit.payload))
  const before=s.grid.slice()
  assert.throws(()=>new SiteFit(fit.spec,atlas.pages,fit.spec.roadbed,fit.file,fit.payload).mount(s))
  assert.deepEqual(s.grid,before)
  const r=fit.spec.display.find(b=>b.move?.length)!
  const bad=new Int16Array(r.faces*9),ink=new Uint8Array(r.faces*12)
  bad[r.move![0][0]]=r.move![0][1]+1
  const saved=bad.slice()
  assert.throws(()=>fit.render(r.page,r.chunk,r.fragment,bad,ink))
  assert.deepEqual(bad,saved)
})
test('site fit / exact floor materials reuse the authored density, contact chart is seamless and unlit',()=>{
  const {size,data,axes,volume}=fit.palette!
  assert.equal(data.length,size*size*4)
  assert.equal(axes.length,3)
  assert.ok(volume[0]<-2.87&&volume[1]>2.45)
  const max=[0,0,0,0],min=[255,255,255,255]
  for(let i=0;i<data.length;i++){
    const c=i%4,x=(i>>2)%size,y=Math.floor((i>>2)/size)
    min[c]=Math.min(min[c],data[i])
    max[c]=Math.max(max[c],data[i])
    if(c===3&&(!x||!y||x===size-1||y===size-1))assert.ok(data[i]<12)
  }
  assert.ok(min.every((v,i)=>max[i]-v>60))
  const ids=new Set(fit.spec.display.flatMap(b=>b.finish?.map(r=>r[2])??[]))
  assert.deepEqual([...ids].filter(i=>i<100).sort(),[80,81,82,83,84,85,86,87,96,97,98,99])
  assert.ok([...ids].filter(i=>i>100&&i<=163).length>15)
  assert.throws(()=>new SiteFit(fit.spec,atlas.pages,fit.spec.roadbed,fit.file,data.subarray(1)))
  const stale=structuredClone(fit.spec)
  stale.display.find(b=>b.finish?.length)!.finish![0][2]=91
  assert.throws(()=>new SiteFit(stale,atlas.pages,fit.spec.roadbed,fit.file,fit.payload))
})
