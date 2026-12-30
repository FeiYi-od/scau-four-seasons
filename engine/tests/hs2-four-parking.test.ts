// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {build,grade} from '../src/content/hs2Outer'
import type {SurfaceData} from '../src/content/surface'
import type {Point,WestGrade} from '../src/content/xiyuanWest'
import {Lot} from '../src/view/xiyuanWest'

type XZ=[number,number]
const span=([x,z]:XZ,[a,b]:XZ)=>Math.hypot(x-a,z-b)
const mid=([x,z]:XZ,[a,b]:XZ):XZ=>[(x+a)/2,(z+b)/2]
const surface={height:(x:number,z:number)=>grade(x,z,Math.min(1.77,-3.55+(x+1353)*.068))} as SurfaceData
const wheels:XZ[]=[],hulls:XZ[][]=[],kerbs:[XZ,XZ][]=[],paint=new Set<number>()

// Read the tyre loops and vertical contact faces independently. A parked
// vehicle must not have a second, invisible rectangular collider.
class Probe extends Lot{
  private tyre:Point[]=[]
  override tri(_a:Point,_b:Point,_c:Point,ink:number){paint.add(ink)}
  override beam(_a:Point,_b:Point,_w:number,_h:number,ink:number){paint.add(ink)}
  override plant(){}
  override quad(a:Point,b:Point,c:Point,d:Point,ink:number){
    paint.add(ink)
    if(ink===0x87857d)kerbs.push([[a[0],a[2]],[b[0],b[2]]])
    if(ink!==0x252628||a[1]!==b[1]||c[1]!==d[1])return
    this.tyre.push([(a[0]+b[0])/2,a[1],(a[2]+b[2])/2])
    const [x,y,z]=this.tyre[0]
    if(Math.hypot((c[0]+d[0])/2-x,c[1]-y,(c[2]+d[2])/2-z)<1e-6){
      const [a,,b]=this.tyre.reduce((l,r)=>l[1]<r[1]?l:r)
      if(a> -1323&&a< -1269)wheels.push([a,b])
      this.tyre=[]
    }
  }
}
const probe=new Probe({surface} as WestGrade,[0,0,0],1)
build(surface,(_,name)=>name.includes('外路与路边停车带')&&Number(name.at(-1))<=2?probe:undefined)
build(surface,()=>undefined,(id,p)=>{
  if(!/^hs2-outer-[12]-wall$/.test(id))return
  let ring:XZ[]=[]
  for(let i=0;i<p.length;i+=18){
    if(p[i]< -1323||Math.abs(p[i+7]-p[i+4]-1.116)>1e-6)continue
    ring.push([p[i],p[i+2]])
    if(span(ring[0],[p[i+3],p[i+5]])<1e-6){
      hulls.push(ring)
      ring=[]
    }
  }
  assert.equal(ring.length,0,'open parking hull on '+id)
})

test('Four / the five clusters use the photographed mix of two-wheelers',()=>{
  assert.equal(wheels.length,40)
  const breaks=[-1312,-1296,-1289,-1283,-1269],groups=breaks.map(()=>0)
  let bicycles=0
  for(const [i,r] of hulls.entries()){
    assert.equal(r.length,8)
    const front=mid(r[0],r[1]),back=mid(r[4],r[5]),centre=mid(front,back)
    const a=wheels[2*i],b=wheels[2*i+1]
    assert(span(centre,mid(a,b))<.001,'detached collision at '+centre)
    assert(Math.abs(span(a,b)-1.004)<.001,'stretched wheelbase at '+centre)
    assert(span(front,a)<.3&&span(back,b)<.3,'reversed wheel pair at '+centre)
    if(span(front,back)>1.5)bicycles++
    groups[breaks.findIndex(x=>centre[0]<x)]++
  }
  assert.deepEqual(groups,[1,8,5,2,4])
  assert.equal(bicycles,5)
  // Burgundy frame, wicker basket, cream quilt, helmet and delivery box.
  for(const tint of [0x9c2a43,0xb88155,0xf8f5ec,0xf2c360,0x464949])assert(paint.has(tint),tint.toString(16))
})

// Sample the perimeter at most 2.5 cm apart against continuous line segments.
function distance(ring:XZ[],line:XZ[]){
  let nearest=Infinity
  for(const [i,[x,z]] of ring.entries()){
    const next=ring[(i+1)%ring.length],n=Math.ceil(span(ring[i],next)/.025)
    for(let j=0;j<n;j++){
      const a=x+(next[0]-x)*j/n,b=z+(next[1]-z)*j/n
      for(let k=1;k<line.length;k++){
        const [u,v]=line[k-1],dx=line[k][0]-u,dz=line[k][1]-v
        const t=Math.max(0,Math.min(1,((a-u)*dx+(b-v)*dz)/(dx*dx+dz*dz)))
        nearest=Math.min(nearest,Math.hypot(a-u-t*dx,b-v-t*dz))
      }
    }
  }
  return nearest
}

const centre:XZ[]=[[-1353.31,-202.07],[-1324.21,-200.2],[-1300.24,-205.06],[-1275.06,-213.98],
  [-1267.42,-219.75],[-1243.11,-237.36]]
test('Four / keep the parking between the visible kerbs and preserve the through lane',()=>{
  // Measure the actual risers. At the bend a nearest-centreline projection
  // underestimates the clearance at the tip of a front wheel.
  for(const r of hulls){
    let near=Infinity,far=Infinity
    const x=mid(r[0],r[4])[0]
    for(const [a,b] of kerbs){
      if(Math.abs(a[0]-x)>5)continue
      const gap=distance(r,[a,b])
      const i=centre.findIndex(p=>p[0]>a[0]),[u,v]=centre[i-1],[j,k]=centre[i]
      if(a[1]<v+(a[0]-u)*(k-v)/(j-u))near=Math.min(near,gap)
      else far=Math.min(far,gap)
    }
    assert(near>.05&&near<.15,'front wheel clearance '+near+' at '+x)
    assert(far>4.1&&far<4.7,'remaining width '+far+' at '+x)
  }
})

test('Four / clear both recorded runs, the stair mouth and the gap between neighbours',()=>{
  // Registered camera centres, not the rendered road spline. The return
  // passes the parked wheels more closely than the outbound run.
  const outbound:XZ[]=[[-1320.929,-200.462],[-1318.095,-201.029],[-1315.211,-201.517],
    [-1312.381,-201.999],[-1309.556,-202.479],[-1306.729,-203.023],[-1303.818,-203.587],
    [-1301.011,-204.145],[-1298.359,-204.919],[-1295.790,-205.807],[-1293.398,-206.641],
    [-1291.084,-207.513],[-1288.753,-208.396],[-1286.269,-209.337],[-1283.714,-210.305],
    [-1281.085,-211.3],[-1278.379,-212.322],[-1274.925,-213.697]]
  const inbound:XZ[]=[[-1268.292,-220.208],[-1271.385,-217.965],[-1274.379,-215.901],
    [-1277.218,-214.193],[-1279.897,-212.922],[-1282.474,-211.973],[-1285.021,-211.185],
    [-1287.610,-210.391],[-1290.295,-209.471],[-1293.061,-208.464],[-1295.879,-207.448],
    [-1298.729,-206.519],[-1301.594,-205.739],[-1304.465,-205.08],[-1307.33,-204.489],
    [-1310.175,-203.908],[-1312.982,-203.298],[-1315.762,-202.681]]
  const stair:XZ[]=[[-1298.937,-205.522],[-1300.163,-209.755]]
  for(const [i,r] of hulls.entries()){
    assert(distance(r,outbound)>1.9,'f0945–0962 at '+i)
    assert(distance(r,inbound)>.48,'f1234–1251 at '+i)
    assert(distance(r,centre)>1.28,'road centre at '+i)
    assert(distance(r,stair)>1.2,'stair approach at '+i)
    if(i)assert(distance(r,[...hulls[i-1],hulls[i-1][0]])>.2,'touching vehicles at '+i)
  }
})
