// SPDX-License-Identifier: GPL-3.0-only
import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {compileAtlas} from '../src/content/compileAtlas'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {geometryReader} from '../src/adapters/mapGeometry'
import {pick} from '../src/view/pick'
import {transferredFace} from '../src/view/sourceRanges'
import type {View} from '../src/view/scene'
import {SpatialPages} from '../src/adapters/mapGeometryPages'
import {paneCorners} from '../src/view/glazing'
import {covers,courses,east,firstSlope,origin,south,westWall,hallPane,hallInside,hallLight,hallTransom,transomInk} from '../src/view/historyHall/profile'
import {historyHall} from '../src/view/historyHall/fit'
import directory from '../src/view/historyHall/index.json'

test('OSM 614119155 / paired hip, gable and ridge vertices only have open edges at the eaves',()=>{
  const cells=courses(),area=new Float64Array(6)
  const edges=new Map<string,{n:number;balance:number;side:number}>()
  for(const {side,corners,gable} of cells){
    if(gable)for(const [a,b,c] of [[0,1,2],[0,2,3]]){
      const [u,v,w]=corners[b].map((x,i)=>x-corners[a][i])
      const [r,s,t]=corners[c].map((x,i)=>x-corners[a][i])
      assert(Math.hypot(v*t-w*s,w*r-u*t,u*s-v*r)>0)
    }
    if(!gable)for(const [a,b,c] of [[0,1,2],[0,2,3]]){
      const [x,,z]=corners[a],[u,,v]=corners[b],[p,,q]=corners[c]
      const top=(v-z)*(p-x)-(u-x)*(q-z)
      assert(top>0,'folded panel on side '+side)
      area[side>>2]+=.5*top
    }
    let p=corners[3]
    for(const q of corners){
      const a=p.join(','),b=q.join(',')
      assert.notEqual(a,b)
      const key=a<b?a+'/'+b:b+'/'+a
      const e=edges.get(key)??{n:0,balance:0,side}
      e.n++;e.balance+=a<b?1:-1
      edges.set(key,e)
      p=q
    }
  }
  let perimeter=0
  for(const [key,e] of edges){
    if(e.n===2){assert.equal(e.balance,0);continue}
    assert.equal(e.n,1)
    const [x,y,turn,w,d]=covers[e.side>>2]
    for(const v of key.split('/')){
      const [a,,b]=v.split(',').map(Number)
      const u=Math.abs(east*(a-origin[0])+south*(b-origin[2])-x)
      const t=Math.abs(south*(a-origin[0])-east*(b-origin[2])-y)
      const gap=Math.min(Math.abs(u-(turn?d:w)/2),Math.abs(t-(turn?w:d)/2))
      assert(gap<.0015,'unpaired interior edge '+key)
    }
    perimeter++
  }
  assert.equal(perimeter,264)
  covers.forEach(([,,,w,d],i)=>assert(Math.abs(area[i]-w*d)<.025,String(area[i])))
})

test('all 20 installed pages / the outer skin is complete before either detail band arrives',()=>{
  const {meta,surface}=compileAtlas('content/campus/atlas.json')
  const reader=new SpatialPages(meta,'.'),hall=historyHall(meta.geometry.sha256)!
  assert(hall)
  assert.equal(historyHall('stale'),undefined)
  assert.equal(hall.reserve('another page'),0)
  const panels=courses(),seen=new Set<number>(),sides=new Set<number>()
  let added=0,ceramic=0,lining=0,enamel=0,body=0,backing=0,blocks=0
  const lights=[0,0,0],levels=[0,0,0],cells=new Map<string,string>()
  let transom=0,masonry=0,sheets=0,returns=0,oak=0,cloth=0,outer=0,inner=0
  const glass=new Set<string>(),wall=new Set<string>(),lower=new Set<string>()
  for(const [key,chunks] of Object.entries(directory.pages)){
    const page=reader.locate({page:key,chunk:0,sourceFace:0})
    const parts=reader.blocks(page)
    let reserved=0
    // Some packets contain only ridge rolls or finials. They must
    // not require the history hall layer to render at all.
    for(const b of parts){
      if(String(b.chunk) in chunks||b.part[5]!==0||!(b.ink instanceof Uint8Array))continue
      const [n,x,,z,q]=b.part
      for(let i=0;i<n;i++)if(b.ink[12*i+3]===2){
        const a=x+b.position[9*i]*q-origin[0],c=z+b.position[9*i+2]*q-origin[2]
        if(Math.abs(east*a+south*c)<48&&Math.abs(south*a-east*c)<21)enamel++
      }
    }
    for(const [chunk,row] of Object.entries(chunks)){
      const b=parts[Number(chunk)],{part,fragment}=b
      const [n,x,y,z,q]=part
      assert(b.ink instanceof Uint8Array)
      const p=b.position.slice(),ink=b.ink.slice()
      surface.layers?.elevation?.adjust(key,fragment,p)
      surface.layers?.cuts?.render(key,b.chunk,fragment,p)
      surface.layers?.fit?.render(key,b.chunk,fragment,p,ink)
      const original=p.slice(),source=ink.slice()
      const result=hall.fit(key,b.chunk,part,p,ink),live=result?.position??p
      blocks++
      const pane=paneCorners(live,result?.ink??ink,x,y,z,q)
      const pairs=row[3] as number[],jambs=(row[4]??[]) as number[]
      const point=(p:Int16Array,k:number)=>[x+q*p[k],y+q*p[k+1],z+q*p[k+2]].map(t=>Math.round(t*1000))
      const edge=(p:Int16Array,k:number,j:number)=>
        point(p,k+3*j).join(',')+'/'+point(p,k+3*((j+1)%3)).join(',')
      for(let i=0;i<n;i++){
        const k=i*9,c=12*i
        if(page.level===0&&source[c+3]===6&&source[c]===60&&source[c+1]===83&&source[c+2]===89){
          sheets++
          if(ink[c+3]===hallPane||ink[c+3]===hallInside){
            assert(pane&&pane[3*i]>=4)
            if(ink[c+3]===hallPane){
              assert(ink[c]+ink[c+1]<=241&&ink[c+2]<=7)
              outer++
            }else inner++
          }
          for(let j=0;j<3;j++)glass.add(edge(original,k,j))
          assert.deepEqual(live.subarray(k,k+9),original.subarray(k,k+9))
        }
        if(live.subarray(k,k+9).some((v,j)=>v!==original[k+j])){
          assert(source[c+3]===2||source[c+3]===0)
          assert(live.subarray(k+3,k+9).every((v,j)=>v===live[k+j%3]))
          if(source[c]===183&&source[c+1]===110&&source[c+2]===80){
            masonry++
            assert.equal(point(original,k)[1],3570)
            if(original[k+1]===original[k+4])lower.add(edge(original,k,0))
          }else if(source[c]===57&&source[c+1]===38&&source[c+2]===33){
            oak++
            assert(y+Math.min(original[k+1],original[k+4],original[k+7])*q>3.62)
          }else{
            assert(y+Math.min(original[k+1],original[k+4],original[k+7])*q>3.598)
            if(ink[c+3]===2)ceramic++
            else if([217,224,153].includes(source[c])&&page.level===0)backing++
            else if([119,163].includes(source[c])){cloth++;levels[page.level]++}
            else lining++
          }
        }else if(ink[c+3]===2)enamel++
        if(ink[c+3]===hallLight||ink[c+3]===hallTransom){
          assert(page.level===0||page.level===1)
          assert(pane)
          const codes=pane.subarray(3*i,3*i+3)
          assert(codes.every(t=>t>=4))
          assert.equal(new Set(codes).size,3)
          assert.equal(new Set(Array.from(codes,t=>t>>2)).size,1)
          assert.deepEqual(live.subarray(k,k+9),original.subarray(k,k+9))
          if(ink[c+3]===hallTransom){
            assert.equal(page.level,1)
            assert.equal(source[c+3],6)
            assert.equal(transomInk[ink[c+2]],source[c]*65536+source[c+1]*256+source[c+2])
            const du=(ink[c]-128)*.00005,dv=(ink[c+1]-128)*.00005
            assert(Math.abs(du)<=.006&&Math.abs(dv)<=.006)
            // The recovered plane fits all three WSP points within
            // quantisation, including either side of the AC diagonal.
            for(const h of [3,6]){
              const dx=q*(original[k+h]-original[k]),dz=q*(original[k+h+2]-original[k+2])
              const dy=q*(original[k+h+1]-original[k+1])
              const rise=(east*dx+south*dz)*du/.326+dy*dv/.286
              assert(Math.abs(south*dx-east*dz-rise)<.0025)
            }
            transom++
          }else{
            const flags=ink[c+2],tone=flags&3
            assert(tone<=2&&(flags>>4)<=4)
            assert(ink[c]+ink[c+1]<=255)
            assert.deepEqual(Array.from(source.subarray(c,c+4)),tone===2?[169,196,194,0]:[82,105,110,6])
            lights[tone]++
          }
          for(let j=4;j<12;j++)assert.equal(ink[c+j],ink[c+(j%4)])
          if(page.level===0)assert.deepEqual(Array.from(ink.subarray(c,c+3)),[0,0,2])
          // Each sloping glass sheet has its original ABC and ACD triangles.
          // Its UV coordinates and reflection seed match on the shared edge.
          const j=codes[1]&2?1:2,diagonal=point(original,k)+'/'+point(original,k+3*j)
          assert.equal(codes[0]^codes[j],3)
          const data=[codes[0],codes[j],...ink.subarray(c,c+3)].join(',')
          if(cells.has(diagonal)){
            assert.equal(cells.get(diagonal),data)
            cells.delete(diagonal)
          }else cells.set(diagonal,data)
        }else if(ink[c+3]!==source[c+3]&&source[c+3]!==6){
          assert.equal(key,'e9b5a9f1b576b82d')
          assert.equal(b.chunk,10)
          assert(i===492||i===493)
          assert.equal(ink[c+3],westWall)
          body++
        }
      }
      if(!result){assert(!pairs.length&&!jambs.length);continue}
      assert.equal(page.level,0)
      assert.equal(result.extra,pairs.length+2*jambs.length/5)
      reserved+=result.extra
      for(let j=0;j<pairs.length;j+=2){
        const id=pairs[j],parent=pairs[j+1],panel=panels[id]
        assert(!seen.has(id));seen.add(id)
        assert.equal(result.parents[j/2],parent)
        assert.equal(source[12*parent+3],panel.gable?0:2)
        const shade:number=result.ink[(n+j)*12+3]
        if(!panel.gable){
          assert.equal(shade,firstSlope+panel.side)
          sides.add(shade)
        }else{
          const code=Array.from(source.subarray(12*parent,12*parent+3),v=>v.toString(16).padStart(2,'0')).join('')
          assert.equal(code,panel.facing)
        }
        // A shared 2 mm grid must round-trip through every integer frame.
        let a=(n+j)*9
        for(const t of [0,1,2,0,2,3])for(let k=0;k<3;k++){
          const value=[x,y,z][k]+q*result.position[a++]
          assert(Math.abs(value-panel.corners[t][k])<1e-6)
        }
      }
      for(let j=0;j<jambs.length;j+=5){
        const parent=jambs[j],a=n+pairs.length+2*j/5
        assert.equal(result.parents[pairs.length/2+j/5],parent)
        assert.equal(result.ink[12*a+3],ink[12*parent+3])
        for(const offset of [9*a,9*(a+1)]){
          const [p0,p1,p2]=[0,3,6].map(m=>point(result.position,offset+m))
          const [u,v,w]=p1.map((x,k)=>x-p0[k]),[r,s,t]=p2.map((x,k)=>x-p0[k])
          assert(Math.hypot(v*t-w*s,w*r-u*t,u*s-v*r)>0)
          for(let k=0;k<3;k++)wall.add(edge(result.position,offset,k))
          returns++
        }
      }
    }
    assert.equal(reserved+(key===directory.portico.host?3120:0),hall.reserve(key))
    added+=reserved
  }
  assert.deepEqual({added,blocks,ceramic,backing,lining,enamel,body},
    {added:7524,blocks:298,ceramic:15817,backing:18,lining:5000,enamel:4415,body:2})
  assert.deepEqual(lights,[5336,924,3136])
  assert.equal(cells.size,0)
  assert.equal(transom,80)
  assert.deepEqual(levels,[107,2159,253])
  assert.deepEqual({masonry,sheets,returns,oak,cloth,outer,inner},
    {masonry:28,sheets:632,returns:2628,oak:8,cloth:2519,outer:308,inner:308})
  // Multiple openings can share an elevation without sharing a face. Every
  // external glass edge must meet exactly one opposing reveal edge.
  const seams=[...glass].filter(e=>wall.has(e.split('/').reverse().join('/')))
  assert.equal(seams.length,157*4)
  assert.equal(lower.size,14)
  for(const e of lower)assert(wall.has(e),'original plinth edge '+e)
  assert.equal(seen.size,panels.length)
  assert.equal(sides.size,24)
})

test('six portico columns / 3,120 source faces keep all half-mm vertices, swatches and page addresses',()=>{
  const def=compile(loadSources('campus'),'campus'),atlas=def.atlas!
  const {surface}=compileAtlas('content/campus/atlas.json')
  const pages=new SpatialPages(atlas,'.'),hall=historyHall(atlas.geometry.sha256)!
  const spec=directory.portico,read=geometryReader(def)
  const host=pages.locate({page:spec.host,chunk:spec.chunk,sourceFace:0})
  const b=pages.blocks(host)[spec.chunk]
  assert(b.ink instanceof Uint8Array)
  const mat=new T.MeshBasicMaterial({side:T.DoubleSide})
  // The host also contains paving split by an earlier layer. Its parent
  // table and all previous children must survive the display transfer.
  const prior=Uint32Array.from([76,107])
  const p=new Int16Array(b.position.length+36),ink=new Uint8Array(b.ink.length+48)
  p.set(b.position);ink.set(b.ink)
  p.fill(123,b.position.length)
  const skin=hall.fit(spec.host,spec.chunk,b.part,p,ink,prior)!
  const previous=skin.position.slice()
  const porch=hall.colonnade(spec.host,spec.chunk,b.part,skin.position,skin.ink,mat)!
  assert.deepEqual(skin.parents.slice(0,2),prior)
  assert.deepEqual(skin.position,previous)
  assert(skin.position.subarray(b.position.length,b.position.length+36).every(v=>v===123))
  const g=porch.mesh.geometry,vertices=g.getAttribute('position'),pigment=g.getAttribute('ink')
  assert.equal(porch.count,3120)
  assert.equal(porch.bytes,50832)
  assert.equal(g.index!.count,3*porch.count)
  assert.equal(vertices.count,2007)
  const native=new Map(spec.pages.map(page=>{
    const ref=pages.locate({page,chunk:0,sourceFace:0})
    return [page,pages.blocks(ref)]
  }))
  const seen=new Set<string>()
  for(let face=0;face<porch.count;face++){
    const old=transferredFace(g,face)!
    assert(old)
    const src=native.get(old.page)![old.chunk]
    assert.equal(src.fragment,old.fragment)
    assert(old.sourceFace>=0&&old.sourceFace<src.part[0])
    const id=old.page+'/'+old.chunk+'/'+old.sourceFace
    assert(!seen.has(id));seen.add(id)
  }
  assert.equal(transferredFace(g,porch.count),undefined)
  let total=0
  for(const [key,blocks] of native)for(const src of blocks){
    const {chunk,fragment,part}=src
    if(!spec.spans.some(row=>spec.pages[row[0]]===key&&row[1]===chunk))continue
    assert(src.ink instanceof Uint8Array)
    const pos=src.position.slice(),colors=src.ink.slice()
    surface.layers?.elevation?.adjust(key,fragment,pos)
    surface.layers?.cuts?.render(key,chunk,fragment,pos)
    surface.layers?.fit?.render(key,chunk,fragment,pos,colors)
    for(let face=0;face<porch.count;face++){
      const old=transferredFace(g,face)!
      if(old.chunk!==chunk||old.page!==key)continue
      for(let j=0;j<3;j++){
        const i=g.index!.getX(face*3+j)
        for(let k=0;k<3;k++){
          const rendered=b.part[k+1]+b.part[4]*vertices.getComponent(i,k)
          const source=part[k+1]+part[4]*pos[old.sourceFace*9+j*3+k]
          assert(Math.abs(rendered-source)<1.e-8)
        }
        for(let k=0;k<4;k++)assert.equal(pigment.array[4*i+k],colors[old.sourceFace*12+j*4+k])
      }
      total++
    }
    const before=pos.slice()
    assert.equal(hall.colonnade(key,chunk,part,pos,colors,mat),undefined)
    for(let j=0;j<part[0];j++){
      const q=pos.subarray(j*9,j*9+9)
      if(seen.has(key+'/'+chunk+'/'+j))assert(q.every((v,i)=>v===q[i%3]))
      else assert.deepEqual(q,before.subarray(j*9,j*9+9))
    }
  }
  assert.equal(total,porch.count)
  // Use the actual renderer query and agent resolver, with only the
  // all-distance batch resident. The beam is never a column's source.
  const group=new T.Group(),scene=new T.Scene(),camera=new T.PerspectiveCamera(55,1,.01,240)
  const [,x,y,z,q]=b.part
  group.position.set(x,y,z);group.scale.setScalar(q)
  group.add(porch.mesh);scene.add(group);scene.updateMatrixWorld(true)
  const w={def,state:{tick:1},defs:new Map(def.entities.map(e=>[e.id,e]))}
  const view={scene,camera,bindings:new Map(),w,player:{root:new T.Group()}} as unknown as View
  for(const u of [-9.30,-6.535,-2.31,2.31,6.535,9.30])for(const [height,level] of [[6,1],[3.78,2]]){
    const a=origin[0]+east*u-south*5.517,c=origin[2]+south*u+east*5.517
    camera.position.set(a-135*south,height,c+135*east)
    camera.lookAt(a,height,c);camera.updateMatrixWorld()
    const hit=pick(view,.5,.5).hits[0]
    assert(hit?.tile)
    assert.equal(hit.tile.level,level)
    assert.equal(hit.tile.page,spec.pages[level-1])
    const result=read({schema:1,hit,limit:1})
    assert(result.available)
    assert.equal(result.selected!.tile.sourceFace,hit.tile.sourceFace)
    assert.equal(result.selected!.tile.chunk,hit.tile.chunk)
    assert.equal(result.selected!.tile.fragment,hit.tile.fragment)
  }
  g.dispose();mat.dispose()
})
