// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import {GrassGrid,rootInset} from '../src/view/botany/grass'
import {pathInset,pathRoots} from '../src/view/botany/pathRoots'
import stencils from '../src/view/botany/pathRoots.json'
import {SpatialPages} from '../src/adapters/mapGeometryPages'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import type {Vec} from '../src/content/schema'
import {surfaceFor} from '../src/content/surface'
import {clamp,look,plane} from '../src/kernel/math'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'
import {roadParcels,roadSurfaces} from '../src/view/roads'
import {alignJoints} from '../src/view/joints'
import {drape,allowance} from '../src/view/botany/ground'
import {pavingUnder} from '../src/view/botany/paving'
import {soilFans} from '../src/view/grounds/soilFans'
import {sportsWsp} from '../src/view/huashanSportsView'

const def=compile(loadSources('campus'),'campus'),atlas=def.atlas!,s=surfaceFor(def)!

test('the public pre-grade save has a currently bound upgrade into this terrain',()=>{
  const previous='9db5c6b0f87165cdc12834b05b1d8c9f51c31e0c3e4ce25176049da4523a10dc'
  assert.equal(def.upgrades?.filter(u=>u.from.includes(previous)).length,1)
})

test('Huashan pool / remove the orphan kerb and contact only, keep the posts and fence',()=>{
  const pool=s.layers!.cuts!.sites.find(v=>v.site==='huashan-pool')!
  assert.equal(pool.sha256,def.models.hspool.sha256)
  const wall=pool.physical.find(p=>p.id==='surface.wall-ground.-44.-5')!
  assert.equal(wall.faces,59)
  assert.deepEqual(wall.drop,[[32,27]])
  const pages=new SpatialPages(atlas,'.')
  let removed=0
  for(const [page,chunk] of [['4f332c0618fa229f',5],['4f332c0618fa229f',14],
      ['509a9f670cbaba73',0],['509a9f670cbaba73',1],['509a9f670cbaba73',2]] as const){
    const {ink,part,position}=pages.blocks(pages.locate({page,chunk,sourceFace:0}))[chunk]
    const cut=pool.render.find(r=>r.page===page&&r.chunk===chunk)!
    for(let i=0;i<part[0];i++){
      if(![40,41].includes(ink[12*i+3]))continue
      assert(cut.drop.some(([a,n])=>a<=i&&i<a+n),[page,chunk,i].join('/'))
      const x=part[1]+part[4]*position[9*i],z=part[3]+part[4]*position[9*i+2]
      if(x>=-1401.4&&x<=-1389.93&&z>=-133.76&&z<=-128.18)removed++
    }
  }
  assert(removed>=196)
  const oldStone=pool.render.find(c=>c.page==='4f332c0618fa229f'&&c.chunk===21)!
  assert.deepEqual(oldStone.drop,[[1,1]])
  assert.deepEqual(oldStone.lower.map(v=>v[0]),[0,1,2])
})

test('Huashan path roots / every placed strip is signed, optional and follows its own GLB',()=>{
  const layer=s.layers!,contains=pathRoots(layer)!
  assert.equal(pathInset,rootInset)
  assert.equal(pathRoots(),undefined)
  assert.equal(pathRoots(layer),contains)
  assert(contains(-1433,-132)&&contains(-1434,-134))
  assert(!contains(-1429,-134)&&!contains(-1433.61,-130))
  const {roadbed,fit,regionSites}=layer
  assert.equal(pathRoots({regionSites,fit,roadbed:undefined}),undefined)
  assert.equal(pathRoots({regionSites,roadbed,fit:undefined}),undefined)
  const other=regionSites.map(r=>r.asset==='hspool'?{...r,sha256:'replaced'}:r)
  assert.equal(pathRoots({regionSites:other,roadbed,fit})!(-1433,-132),false)
  for(const group of stencils.groups){
    const {asset,site,sha256,indices,points,origin}=group
    assert(regionSites.some(r=>r.asset===asset&&r.site===site&&r.sha256===sha256),asset)
    assert.equal(def.models[asset].sha256,sha256)
    assert(indices.length>0&&indices.length%3===0&&points.length%2===0)
    const axis=(i:number,k:number)=>(origin[k]+points[2*indices[i]+k])*.001
    for(let i=0;i<indices.length;i+=3){
      const centre=(k:number)=>(axis(i,k)+axis(i+1,k)+axis(i+2,k))/3
      assert(contains(centre(0),centre(1)),asset+' / '+i/3)
    }
  }
})

test('Huashan path roots / entrance bands protect walks and courtyards but keep their planting strips',()=>{
  const {fit,roadbed,regionSites}=s.layers!,contains=pathRoots(s.layers)!
  for(const [asset,x,z] of [
    ['hslane',-1153,-309],['hslane',-1106.82,-291.53],['hsporch',-1210,-304.1],
    ['hsnorth',-1041.8,-487.5],['hsyard',-1041.8,-456.8],
    ['hscourts',-936.08,-263.31],['hssouth',-1379.77,-8.01]
  ] as const){
    assert(contains(x,z),asset+' entrance')
    const changed=regionSites.map(s=>s.asset===asset?{...s,sha256:'replaced'}:s)
    assert(!pathRoots({fit,roadbed,regionSites:changed})!(x,z),asset+' stale source')
  }
  for(const [x,z] of [[-1153,-307],[-1108.82,-291.53],[-1208,-304.1],[-1039.8,-487.5],[-1039.8,-456.8]])
    assert(!contains(x,z),'buried lawn at '+[x,z])
})

test('Huashan path roots / the stone courts and observatory apron keep their planted edges',()=>{
  const {fit,roadbed,regionSites}=s.layers!,contains=pathRoots(s.layers)!
  for(const [asset,x,z] of [
    ['hslake',-1176,-304],['hslake',-1167,-301.4],['hslane',-1163,-307.4],
    ['hslane',-1163,-301.4],['hseast',-779.42,-301.85],['hseast',-779.8,-299.9],
    ['hseast',-787.77,-305.53],['hseast',-772.72,-306.98]
  ] as const){
    assert(contains(x,z),asset+' missing paving at '+[x,z])
    const removed=regionSites.filter(r=>r.asset!==asset)
    assert(!pathRoots({fit,roadbed,regionSites:removed})!(x,z),asset+' removed')
  }
  // The two diagonally split parcels must meet, including the inclined end.
  for(let x=-1168.32;x<=-1162.22;x+=.1)
    for(let z=-309.35;z<=-295.9;z+=.1)assert(contains(x,z),'east court at '+[x,z])
  for(const [x,z] of [[-1176.1,-300.2],[-1160,-305],[-1161.8,-299.05],[-1165,-295.62],[-785,-296.06]])
    assert(!contains(x,z),'covered planting bed at '+[x,z])
})

test('Huashan pool / native page picks, dry paved apron and steep bank agree during streaming',()=>{
  const pages=new SpatialPages(atlas,'.'),overlay=roadSurfaces(atlas)
  const inactive=roadSurfaces({...atlas,layers:atlas.layers!.filter(e=>e.path!=='campus/hsreal.bin.gz')},false)
  const group=roadParcels.find(p=>p.id==='pool-walk')!
  const bank=[[-1370,-132.69],[-1380.22,-132.75],[-1368.36,-135.199],[-1368.43,-132.848],
              [-1370.01,-162.411],[-1370.86,-186.933],[-1368.09,-132.482],
              [-1430.482,-132.542],[-1433.407,-131.018],[-1436.8,-126.002]]
  // Follow the last shared stone panel to the concrete lane. Its far
  // corner carries the grade across the final five metres of the apron.
  const walk=Array.from({length:42},(_,i)=>[-1409.7+i,-127.58])
  const rays=bank.concat(walk)
  // The signed road panels address survey vertices before the sports
  // ground is graded. Repeat all picks and grass checks after assembly.
  const survey=s.west!.survey
  for(const surface of [survey,s])for(const keep of [false,true]){
    const checked={top:0,side:0,rim:0,padding:0}
    const levels=rays.map(():number[]=>[])
    const eye=new T.Vector3(-1433,-3,-132),grass=new GrassGrid(surface,48,.31)
    grass.reset(eye)
    for(const page of new Set(group.chunks.map(p=>p.page))){
      const ref=pages.locate({page,chunk:group.chunks.find(p=>p.page===page)!.chunk,sourceFace:0})
      let budget=allowance(ref.bounds[3])
      for(const block of pages.blocks(ref)){
        const {chunk,part,fragment}=block,[count,x,y,z,q,mat]=part
        if(mat!==0||!(block.ink instanceof Uint8Array))continue
        const p=block.position.slice(),ink=block.ink.slice()
        s.layers?.elevation?.adjust(page,fragment,p)
        s.layers?.cuts?.render(page,chunk,fragment,p,keep)
        s.layers?.roadbed?.render(page,chunk,fragment,p)
        alignJoints(s.shape.joins,p,x,y,z,q)
        s.layers?.fit?.render(page,chunk,fragment,p,ink)
        overlay.stitch(page,chunk,part,p)
        s.alignRoad?.(p,x,y,z,q)
        const relief=s.layers?.relief,b=ref.bounds
        if(relief?.touches(b[4],b[6],b[7],b[9]))relief.render(survey,p,ink,x,y,z,q)
        const covered=pavingUnder(atlas,page,chunk)
        const soil=drape(survey,p,ink,x,y,z,q,budget,s.layers?.roadbed?.protect(page,chunk,covered)??covered)
        budget-=soil.added
        const patch=group.chunks.find(row=>row.page===page&&row.chunk===chunk)
        if(!patch)continue
        assert.equal(inactive.fit(page,chunk,part,soil.position,soil.ink,soil.parents),undefined)
        const overlayFit=overlay.fit(page,chunk,part,soil.position,soil.ink,soil.parents)!
        assert.equal(overlayFit.position.length,9*(count+2*(overlayFit.parents?.length??0)))
        const fans=surface.west&&soilFans(survey,page,chunk,fragment,part,overlayFit.position,overlayFit.ink,overlayFit.parents)
        const fit=fans??overlayFit
        if(surface.west){
          surface.west.drape(fit.position,fit.ink,x,y,z,q,ref.level)
          sportsWsp(surface.west,fit.position,fit.ink,x,y,z,q,mat,ref.level)
        }
        assert.equal(fit.position.length,9*(count+2*(fit.parents?.length??0)))
        const geo=new T.BufferGeometry()
        geo.setAttribute('position',new T.BufferAttribute(fit.position,3))
        geo.setAttribute('ink',new T.BufferAttribute(fit.ink,4,true))
        const mesh=new T.Mesh(geo)
        mesh.position.set(x,y,z)
        mesh.scale.setScalar(q)
        grass.sample(mesh)
        const ids=new Set(patch.panels!.map(row=>row[0]))
        const source=(i:number)=>i<count?i:fit.parents![Math.floor((i-count)/2)]
        // A signed parent can own both a walkable top and a vertical
        // return. Verify the emitted addresses before casting downward.
        const joins=surface.west?surface.layers?.relief?.groundEdges:undefined
        const sides=joins?.get(page,chunk),rim=joins?.rims?.get(page,chunk)
        const returns=new Map<number,[number,'side'|'rim'|'padding']>()
        if(sides){
          let corner=-1
          for(let i=0;i<sides[7].length;i+=3){
            corner+=sides[7][i]
            const parent=source(Math.floor(corner/3))
            for(const k of [0,1])returns.set(sides[4]+2*i/3+k,[parent,'side'])
          }
        }
        if(rim){
          let at=rim[4]
          for(const [donor,parent,,v] of rim[6]){
            assert.equal(source(donor),parent)
            for(let j=0;j<v.length;j+=9,at++){
              const det=(v[j+3]-v[j])*(v[j+8]-v[j+2])-(v[j+5]-v[j+2])*(v[j+6]-v[j])
              if(det)continue
              for(const l of [0,2,3,5,6,8])assert.equal(fit.position[9*at+l],v[j+l])
              returns.set(at,[parent,'rim'])
            }
            if(v.length%18)returns.set(at++,[parent,'padding'])
          }
          assert.equal(at,fit.position.length/9)
        }
        for(let k=0;k<fit.position.length/9;k++){
          const parent=source(k)
          if(!ids.has(parent))continue
          const t=fit.position.subarray(k*9,k*9+9)
          const ax=x+t[0]*q,az=z+t[2]*q,bx=(t[3]-t[0])*q,bz=(t[5]-t[2])*q,
                cx=(t[6]-t[0])*q,cz=(t[8]-t[2])*q,det=bx*cz-bz*cx
          const extra=returns.get(k)
          if(extra){
            assert(k>=overlayFit.position.length/9)
            assert.equal(parent,extra[0])
            assert.equal(Math.abs(det),0)
            if(extra[1]==='side')assert(bx===0&&bz===0&&(cx!==0||cz!==0))
            if(extra[1]==='padding')assert(t.every((v,j)=>v===t[j%3]))
            checked[extra[1]]++
            continue
          }
          assert(Math.abs(det)>1e-9)
          checked.top++
          for(let r=0;r<rays.length;r++){
            const [u,v]=rays[r],a=((u-ax)*cz-(v-az)*cx)/det,b=(bx*(v-az)-bz*(u-ax))/det
            if(a<0||b<0||a+b>1)continue
            if(r>=bank.length)assert.equal(fit.ink[k*12+3],88,'shared stone at '+rays[r])
            levels[r].push(y+q*((1-a-b)*t[1]+a*t[4]+b*t[7]))
          }
        }
      }
    }
    assert.deepEqual(checked,surface.west?{top:4698,side:148,rim:12,padding:5}:{top:4641,side:0,rim:0,padding:0})
    grass.finish()
    const out=new T.InstancedBufferAttribute(new Float32Array(48*48*4),4)
    const frustum=new T.Frustum().setFromProjectionMatrix(new T.Matrix4().makeScale(.0001,.0001,.0001))
    const count=grass.collect(out,frustum,eye),contains=pathRoots(s.layers)!
    assert(count>50,'the adjoining verge must keep its grass')
    for(let i=0;i<count;i++)assert(!contains(out.getX(i),out.getZ(i)),'a tuft crosses the paved bend')
    for(const [i,[x,z]] of rays.entries()){
      const label=[surface.west?'graded':'survey',x,z,keep].join('/')
      assert(!surface.isWet(x,z),label)
      assert(levels[i].length,'missing panel at '+label)
      const delta=Math.max(...levels[i])-surface.height(x,z)
      assert(Math.abs(delta)<(i<bank.length ? .022 : .14),label+' height '+delta)
    }
  }
})

test('Huashan 12–13 / walk every lane of the west ramp out and back without a recovery',async()=>{
  await ready()
  for(const z of [-385.74,-385.45,-385,-384.6,-384.15,-383.8,-383.55]){
    const w=new World(def,true),a=w.actor
    try{
      w.run({type:'travel',id:'campus.hs.west'})
      w.advance(48)
      const route:Vec[]=[[-1096,1.18,z],[-1104.5,-.8,z+.2],[-1095.4,1.18,z],[-1095.17,1.18,-384.61]]
      for(const dst of route){
        for(let i=0;i<550&&plane(a.p,dst)>.098;i++){
          w.request({type:'look',yaw:look(a.p,dst),pitch:-.12})
          w.request({type:'move',forward:clamp(plane(a.p,dst)*2,.15,1),right:0})
          const y=a.p[1]
          for(const e of w.step()){
            assert(!['actor.recovered','transfer.blocked','command.rejected','actor.travelled'].includes(e.type))
            // Only the two outer probes can graze the real brick jambs.
            if(e.type==='actor.blocked')assert((z===-385.74||z===-383.55)&&
                ['surface.building.-35.-13','surface.building.-35.-12'].includes(e.target!))
          }
          assert(Math.abs(a.p[1]-y)<.026,'abrupt step in lane '+z)
        }
        assert(plane(a.p,dst)<.1,'stuck at '+a.p+' towards '+dst)
      }
    }finally{w.dispose()}
  }
})

// Start on the avenue. Walk and turn on the same physical support on
// both legs, including the skewed edge of each secondary path.
test('Huashan 19 / walk across all three path joins in both directions',async()=>{
  await ready()
  const routes=[
    [-1254,-387.44,-1259.4,-384.3],
    [-1272,-387.57,-1277,-384.1],
    [-1320,-387.03,-1318.53,-384.68]
  ]
  const w=new World(def,true)
  try{
    const actor=w.actor
    for(const [x,z,endX,endZ] of routes)for(const side of [-.62,0,.62]){
      const length=Math.hypot(endX-x,endZ-z)
      const dx=(endX-x)/length,dz=(endZ-z)/length
      const point=(t:number):Vec=>{
        const a=x+t*dx-side*dz,b=z+t*dz+side*dx
        return [a,s.height(a,b)+.08,b]
      }
      const home=point(0),toe=point(length-.12)
      assert(w.run({type:'visit',p:home,yaw:look(home,toe),pitch:-.1}).some(e=>e.type==='actor.travelled'))
      w.advance(45)
      assert(plane(actor.p,home)<.1&&actor.grounded)
      for(const dest of [toe,home]){
        for(let i=0;i<400&&plane(actor.p,dest)>.08;i++){
          const old:Vec=[...actor.p]
          w.request({type:'look',yaw:look(actor.p,dest),pitch:-.1})
          w.request({type:'move',forward:clamp(plane(actor.p,dest)*2,.16,1),right:0})
          for(const e of w.step()){
            assert(!['actor.recovered','actor.blocked','transfer.blocked','command.rejected',
                     'actor.travelled','actor.jumped'].includes(e.type),e.type+' at '+actor.p+' for '+e.target)
          }
          assert(actor.grounded&&Math.abs(actor.p[1]-old[1])<.038,'step at '+actor.p+' from '+old)
        }
        assert(plane(actor.p,dest)<.09,'missed '+dest+' at '+actor.p)
      }
    }
  }finally{w.dispose()}
})
