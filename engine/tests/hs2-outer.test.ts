// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {Lot} from '../src/view/xiyuanWest'
import type {Point,WestGrade} from '../src/content/xiyuanWest'
import {build,grade} from '../src/content/hs2Outer'
import type {SurfaceData} from '../src/content/surface'

// Exercise the local contacts without instantiating a second campus.
const s={height:(x:number,z:number)=>grade(x,z,Math.min(1.77,-3.55+(x+1353)*.068))} as SurfaceData
const decks=new Map<string,number[]>(),walls:number[][]=[]
build(s,()=>undefined,(id,p,support)=>{
  if(support)decks.set(id,p)
  else walls.push(p)
})

test('Huashan outer road / the return and both ends of each terrace face upward',()=>{
  assert.deepEqual([...decks.keys()].sort(),[
    ...Array.from({length:6},(_,i)=>'hs2-outer-'+(i+1)+'-deck'),'hs2-outer-seven-roof'
  ])
  const roof=decks.get('hs2-outer-seven-roof')!
  assert.equal(roof.length,18)
  for(let i=1;i<roof.length;i+=3)assert.equal(roof[i],15.27)
  for(const [id,p] of decks){
    assert.equal(p.length%9,0)
    assert(p.every(Number.isFinite))
    for(let i=0;i<p.length;i+=9){
      const x=p[i],z=p[i+2]
      const area=(p[i+5]-z)*(p[i+6]-x)-(p[i+3]-x)*(p[i+8]-z)
      assert(area>1e-6,id+' folded at '+x+', '+z)
    }
  }
})

test('Huashan 4 and 7 / wall returns stay out of the track bend and the eastern path',()=>{
  const track=[[-1340.15,-226.55],[-1340.84,-224.63],[-1343.44,-223.51],
    [-1344.65,-221.28],[-1346.28,-214.58],[-1353.31,-202.07]]
  const walk=[[-1069.03,-238.27],[-1065.6,-244.2],[-1068.4,-254.7],[-1070,-260.11]]
  for(const [line,half] of [[track,1.625],[walk,1.025]] as const){
    let nearest=Infinity
    for(const p of walls)for(let i=0;i<p.length;i+=3){
      const x=p[i],z=p[i+2]
      for(let j=1;j<line.length;j++){
        const [a,b]=line[j-1],dx=line[j][0]-a,dz=line[j][1]-b
        const t=Math.max(0,Math.min(1,((x-a)*dx+(z-b)*dz)/(dx*dx+dz*dz)))
        nearest=Math.min(nearest,Math.hypot(x-a-t*dx,z-b-t*dz))
      }
    }
    assert(nearest>=half&&nearest<half+1,'unmatched kerb clearance '+nearest)
  }
})

function levels(p:number[],x:number,z:number){
  const hits:number[]=[]
  for(let i=0;i<p.length;i+=9){
    const a=p[i],b=p[i+2],dx=p[i+3]-a,dz=p[i+5]-b,ex=p[i+6]-a,ez=p[i+8]-b
    const det=dx*ez-dz*ex
    const u=((x-a)*ez-(z-b)*ex)/det,v=((z-b)*dx-(x-a)*dz)/det
    if(u< -1e-6||v< -1e-6||u+v>1.000001)continue
    hits.push((1-u-v)*p[i+1]+u*p[i+4]+v*p[i+7])
  }
  return hits
}

test('Huashan 4 / the flared walk follows the ground at the planter side of the bend',()=>{
  const p=decks.get('hs2-outer-1-deck')!
  for(const [x,z] of [[-1341.208,-206.181],[-1341.883,-206.271],[-1342.439,-206.034],[-1343.138,-207.051]]){
    const hits=levels(p,x,z)
    assert.equal(hits.length,1,'overlapping or missing pavement at '+x+', '+z)
    const rise=hits[0]-s.height(x,z)
    assert(rise>0&&rise<.3,'lost pavement at '+x+', '+z)
  }
})

test('Huashan 7 / both opposing flights climb from the same court to the first gallery',()=>{
  const p=decks.get('hs2-outer-5-deck')!
  for(const [x,z,u,v] of [[-1082.08,-256.84,-1087.116,-256.651],[-1077.127,-257.104,-1072.881,-257.267]]){
    let y=Math.max(...levels(p,x,z))
    assert(Math.abs(y-.637)<.001)
    for(let j=1;j<=64;j++){
      const a=x+(u-x)*j/64,b=z+(v-z)*j/64,h=Math.max(...levels(p,a,b))
      assert(h>=y-1e-6&&h-y<.065,'stair break at '+a+', '+b)
      assert(h>s.height(a,b),'buried tread')
      y=h
    }
    assert(Math.abs(y-2.67)<.001)
  }
})

test('Huashan 4–7 / both wheels of each parked two-wheeler stay below the footway',()=>{
  const wheels:number[][]=[]
  // Collect the bottom edge of each ten-sided tread from the visual
  // mesh independently of the contact triangles generated above.
  class Probe extends Lot{
    override tri(){}
    override plant(){}
    override beam(){}
    private tread:Point[]=[]
    override quad(a:Point,b:Point,c:Point,d:Point,ink:number){
      if(ink!==0x252628||a[1]!==b[1]||c[1]!==d[1])return
      this.tread.push([(a[0]+b[0])/2,a[1],(a[2]+b[2])/2])
      if(this.tread.length===10){
        wheels.push(this.tread.reduce((l,r)=>l[1]<r[1]?l:r))
        this.tread=[]
      }
    }
  }
  const probe=new Probe({} as WestGrade,[0,0,0],1)
  build(s,(_,name)=>name.includes('外路与路边停车带')?probe:undefined)
  assert.equal(wheels.length,2*109)
  for(const [x,y,z] of wheels){
    const support=Math.max(...[...decks.values()].flatMap(p=>levels(p,x,z)))
    assert(y-s.height(x,z)<.088,'wheel raised onto pavement at '+[x,y,z])
    assert(Math.abs(support-y)<.025,'tyre off carriageway at '+[x,y,z]+' support '+support)
  }
})

test('Huashan / f0996–1011 keeps one raised walk on the left and a low tree verge on the right',()=>{
  const deck=decks.get('hs2-outer-4-deck')!
  // Walk the two street tangents either side of the bend in the film.
  for(const [x0,z0,x1,z1] of [[-1202.17,-254.04,-1164.45,-258.79],[-1164.45,-258.79,-1129.67,-255.88]]){
    const dx=x1-x0,dz=z1-z0,l=Math.hypot(dx,dz)
    for(let i=7;i<l-7;i+=.5){
      const height=(left:number)=>{
        const x=x0+(i*dx+left*dz)/l,z=z0+(i*dz-left*dx)/l
        return Math.max(...levels(deck,x,z))
      }
      const middle=height(0),walk=height(3.44),verge=height(-4.04)
      assert([middle,walk,verge].every(Number.isFinite),'missing street section at '+[x0,i])
      assert(walk>middle+.065&&walk>verge+.055,'reversed cross-section at '+[x0,i])
    }
  }
})
