// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {Lot} from '../src/view/xiyuanWest'
import type {Point,WestGrade} from '../src/content/xiyuanWest'
import {build,grade,parking} from '../src/content/hs2Outer'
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
  for(const [x,z,u,v] of [[-1089.09,-256.65,-1094.32,-256.43],[-1077.127,-257.104,-1072.881,-257.267]]){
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
  // A continuous low court now leads past the former foot of the stair.
  for(let x=-1088.9;x< -1081.6;x+=.1){
    const y=Math.max(...levels(p,x,-256.65))
    assert(Math.abs(y-.637)<.001&&y>s.height(x,-256.65),'blocked western forecourt')
  }
  assert(Math.abs(Math.max(...levels(p,-1094.32,-254.90))-2.67)<.001)
  assert(Math.abs(Math.max(...levels(p,-1094.40,-259.51))-2.67)<.001)
})

test('Huashan / both walks follow the measured kerbs from Four to Seven',()=>{
  const kerbs:[Point,Point][]=[],grates:Point[]=[],seam:Point[]=[]
  class Gauge extends Lot{
    override tri(){}
    override plant(){}
    override beam(){}
    override quad(a:Point,b:Point,c:Point,_d:Point,ink:number){
      if(ink===0x87857d)kerbs.push([a,b])
      if(ink===0x54534e)grates.push([(a[0]+c[0])/2,(a[1]+c[1])/2,(a[2]+c[2])/2])
      if(ink===0x626363&&b[0]> -1206&&b[0]< -1132)
        seam.push([(b[0]+c[0])/2,b[1],(b[2]+c[2])/2])
    }
  }
  const gauge=new Gauge({surface:s} as WestGrade,[0,0,0],1)
  build(s,(_,label)=>label.includes('外路与路边停车带')?gauge:undefined)

  // Intersect the visible risers with fixed transverse lines. These
  // span the two road meshes and the old pinch before Seven's steps.
  for(const [j,x,z,dx,dz,low,high] of [
    [1,-1307.71,-203.55,23.97,-4.86,5.53,6.02], // F0945–46
    [1,-1286.68,-209.86,25.18,-8.92,5.52,6.02],
    [2,-1272.13,-216.19,7.64,-5.77,5.52,6.02],
    [3,-1262.81,-223.09,24.31,-17.61,5.65,6.07], // F0961–65, F1230
    [3,-1241.16,-238.09,40.94,-16.68,5.65,6.07], // F0971, F1223
    [4,-1201.90,-253.02,3.76,-.99,5.76,6.21], // F0990–92, outside of the bend
    [5,-1117.33,-253.57,39.1,7.2,5.53,6.02], // F1011–18, F1185–91
    [5,-1081.44,-244.11,21.54,10.41,5.30,5.85] // F1020–22, F1179–81
  ]){
    const length=Math.hypot(dx,dz),u=dx/length,v=dz/length
    const along=([a,,b]:Point)=>(a-x)*u+(b-z)*v
    const across=([a,,b]:Point)=>(a-x)*v-(b-z)*u
    const lips:number[]=[]
    for(const [a,b] of kerbs){
      const l=along(a),r=along(b)
      if(l>0||r<=0)continue
      const d=(r*across(a)-l*across(b))/(r-l)
      if(Math.abs(d)<4)lips.push(d)
    }
    assert.equal(lips.length,2,'missing kerb at '+x)
    const width=Math.abs(lips[0]-lips[1])
    assert(width>low&&width<high,'width '+width+' at '+x)
    const deck=decks.get('hs2-outer-'+j+'-deck')!
    for(const d of lips){
      const clearance=(shift:number)=>{
        const offset=d+Math.sign(d)*shift,a=x+v*offset,b=z-u*offset
        return Math.max(...levels(deck,a,b))-s.height(a,b)
      }
      assert(Math.abs(clearance(-.12)-.068)<.018,'unseated lane at '+[x,d])
      for(const inset of [.12,1.04]){
        const h=clearance(inset)
        // At Six the dorm side drops at the crossing at station 164.
        if(j===4&&d>0)assert(h>.095&&h<.132,'crossing not lowered at '+[x,d,inset])
        else assert(h>(j===2?.073:.112),'missing flagstones at '+[x,d,inset])
      }
    }
  }

  // F0960–63 and F1228–32 are independent views of the same pair.
  assert.equal(grates.length,6)
  for(const [i,lo,hi] of [[0,5.31,5.62],[2,5.15,5.4],[4,5,5.63]]){
    const [x,,z]=grates[i],[a,,b]=grates[i+1],span=Math.hypot(a-x,b-z)
    assert(span>lo&&span<hi,'drain spacing '+span)
  }
  for(const [x,y,z] of grates){
    const h=Math.max(...[3,5].flatMap(j=>levels(decks.get('hs2-outer-'+j+'-deck')!,x,z)))
    assert(Math.abs(y-h)<.021,'grating off road at '+[x,z])
  }
  // F1181–1221 show one continuous concrete joint. Measure the
  // heading of each visible segment, independently of its stationing.
  assert(seam.length>90)
  const headings=seam.slice(1).map(([x,,z],i)=>Math.atan2(z-seam[i][2],x-seam[i][0])*180/Math.PI)
  const turn=headings.slice(1).map((a,i)=>a-headings[i])
  const total=headings[headings.length-1]-headings[0]
  assert(total>20&&total<29,'turn through Six '+total)
  assert(turn.every(v=>v>-.02&&v<.62),'sudden change in direction')
  assert(turn.filter(v=>v>.06).length>.75*turn.length,'isolated short corners')
})

test('Huashan 4–7 / both wheels of each parked two-wheeler stay below the footway',()=>{
  const wheels:number[][]=[]
  // Collect the bottom edge of each closed tread from the visual
  // mesh independently of the contact triangles generated above.
  class Probe extends Lot{
    override tri(){}
    override plant(){}
    override beam(){}
    private tread:Point[]=[]
    override quad(a:Point,b:Point,c:Point,d:Point,ink:number){
      if(ink!==0x252628||a[1]!==b[1]||c[1]!==d[1])return
      this.tread.push([(a[0]+b[0])/2,a[1],(a[2]+b[2])/2])
      // Close a complete loop before measuring either the 10-facet
      // scooter tyre or the 18-facet foreground bicycle tyre.
      const [x,y,z]=this.tread[0]
      if(Math.hypot((c[0]+d[0])/2-x,c[1]-y,(c[2]+d[2])/2-z)<1e-6){
        assert([10,18].includes(this.tread.length),'unexpected tyre profile')
        wheels.push(this.tread.reduce((l,r)=>l[1]<r[1]?l:r))
        this.tread=[]
      }
    }
  }
  const probe=new Probe({} as WestGrade,[0,0,0],1)
  build(s,(_,name)=>name.includes('外路与路边停车带')?probe:undefined)
  assert.equal(wheels.length,2*165)
  // F0985–88 and F1215–20. Both rows at Five, including the isolated
  // bicycles on the bank side, are on the road below the raised kerb.
  const five=decks.get('hs2-outer-3-deck')!
  for(const [x,z] of [[-1243.785,-233.696],[-1242.024,-234.87],[-1233.705,-238.41],
    [-1248.778,-236.059],[-1222.529,-247.22],[-1217.761,-249.256],[-1214.364,-250.791]]){
    const tyres=wheels.filter(([u,,v])=>Math.hypot(x-u,z-v)<.58)
    assert.equal(tyres.length,2,'missing pair of tyres at Five '+[x,z])
    for(const [u,y,v] of tyres){
      const hits=levels(five,u,v)
      assert.equal(hits.length,1,'overlap with footway at Five '+[u,v])
      assert(Math.abs(hits[0]-y)<.01,'tyre misses road at Five '+[u,v])
    }
  }
  // F1022–26 / F1175–80. Black scooter, mint basket, grey scooter
  // and cream headlamp, in outbound order on the road below Seven.
  for(const [x,z] of [[-1082.068,-246.654],[-1078.482,-244.514],
    [-1075.508,-243.518],[-1072.290,-243.099]]){
    const tyres=wheels.filter(([u,,v])=>Math.hypot(x-u,z-v)<.58)
    assert.equal(tyres.length,2,'missing pair of tyres at '+[x,z])
    for(const [u,y,v] of tyres){
      const h=[5,6].flatMap(i=>levels(decks.get('hs2-outer-'+i+'-deck')!,u,v))
      assert.equal(h.length,1,'overlap with footway at '+[u,v])
      assert(Math.abs(h[0]-y)<.01,'tyre misses road at Seven '+[u,v])
    }
  }
  for(const [x,y,z] of wheels){
    const support=Math.max(...[...decks.values()].flatMap(p=>levels(p,x,z)))
    assert(y-s.height(x,z)<.088,'wheel raised onto pavement at '+[x,y,z])
    assert(Math.abs(support-y)<.025,'tyre off carriageway at '+[x,y,z]+' support '+support)
  }
})

test('Huashan / f0996–1011 both footways stay raised up to their back edges',()=>{
  const deck=decks.get('hs2-outer-4-deck')!
  // Walk the two street tangents either side of the bend in the film.
  for(const [x0,z0,x1,z1] of [[-1202.17,-254.04,-1164.45,-258.79],[-1164.45,-258.79,-1129.67,-255.88]]){
    const dx=x1-x0,dz=z1-z0,l=Math.hypot(dx,dz)
    for(let i=7;i<l-7;i+=.5){
      const height=(left:number)=>{
        const x=x0+(i*dx+left*dz)/l,z=z0+(i*dz-left*dx)/l
        return Math.max(...levels(deck,x,z))
      }
      // The first two metres run across the extended outside curve.
      // Follow the flags behind the bevel instead of its sloping face.
      const arc=x0===-1202.17?Math.max(0,9-i)*.096:0
      const middle=height(0),walk=height(3.44),lip=height(-2.95-arc),back=height(-4.29-arc)
      assert([middle,walk,lip,back].every(Number.isFinite),'missing street section at '+[x0,i])
      assert(Math.min(walk,lip,back)>middle+.065,'sunken footway at '+[x0,i])
      assert(Math.abs(lip-back)<.012,'crossfall at '+[x0,i])
    }
  }
})

test('Huashan / f0988–0991 the red wagon faces west behind the bicycles on the carriageway',()=>{
  const [car]=parking(s),{x,y,z,yaw,axle,w}=car
  assert.equal(car.asset,'wagon')
  assert.deepEqual([car.length,car.width,axle,w],[4.841,1.938,1.3605,.8025])
  assert(x< -1206&&x> -1214&&Math.sin(yaw)>.88)
  // f0988 grille centre at (348,865) in the 1920 x 1080 reference.
  const frontX=x-2.343*Math.sin(yaw),frontZ=z-2.343*Math.cos(yaw)
  const bearing=Math.atan2(frontZ+248.07294,frontX+1215.84044)
  assert(Math.abs(bearing+.61847)<.014,'grille bearing at Six')
  for(const u of [-car.length/2,car.length/2])for(const v of [-car.width/2,car.width/2]){
    const a=x-u*Math.sin(yaw)+v*Math.cos(yaw),b=z-u*Math.cos(yaw)-v*Math.sin(yaw)
    const support=Math.max(...[...decks.values()].flatMap(p=>levels(p,a,b)))
    assert(Math.abs(support-s.height(a,b)-.068)<.01,'body extends over the footway')
  }
  for(const u of [-axle,axle])for(const v of [-w,w]){
    const a=x-u*Math.sin(yaw)+v*Math.cos(yaw),b=z-u*Math.cos(yaw)-v*Math.sin(yaw)
    const support=Math.max(...[...decks.values()].flatMap(p=>levels(p,a,b)))
    assert(Math.abs(support-(y+Math.tan(car.tilt)*u+Math.tan(car.roll)*v))<.014)
    assert(Math.abs(support-s.height(a,b)-.068)<.01)
  }
  // The short CCTV mast terminates at the three-camera arm. Measure
  // from its paving, which is lower on this fixture than on campus.
  const foot=levels(decks.get('hs2-outer-4-deck')!,-1199.668,-257.27)
  assert.equal(foot.length,1,'missing equipment plinth')
  const tall:number[][]=[]
  for(const p of walls)for(let i=0;i<p.length;i+=3){
    if(p[i+1]>foot[0]+3.8&&p[i+2]< -251&&p[i+2]> -260&&p[i]> -1215&&p[i]< -1192)
      tall.push([p[i],p[i+1]-foot[0],p[i+2]])
  }
  for(const [u,v] of [[-1199.785,-257.255],[-1199.55,-257.285],[-1199.643,-257.168],[-1199.692,-257.372]]){
    assert(tall.some(([a,h,b])=>Math.hypot(a-u,b-v)<.02&&Math.abs(h-3.968)<.015),'CCTV arm at '+[u,v])
  }
  assert(tall.every(([u])=>u>x+6),'pole overlaps the west bay')
})

test('Huashan / f0988–1000 the bank has visible paving and its own outer edging',()=>{
  const slabs:number[]=[],stone:number[]=[]
  class Probe extends Lot{
    override tri(a:Point,b:Point,c:Point,_ink:number,kind?:number){
      if(kind===80)slabs.push(...a,...b,...c)
      if(kind===104)stone.push(...a,...b,...c)
    }
    override plant(){}
  }
  const probe=new Probe({surface:s} as WestGrade,[0,0,0],1)
  build(s,(_,name)=>name.endsWith('外路与路边停车带 4')?probe:undefined)
  const dx=37.72,dz=-4.75,l=Math.hypot(dx,dz)
  for(let i=5;i<l-5;i+=.5){
    // The F0990 flare runs out at different stations on the two
    // edges. The inner slab and the 11 cm edging must both remain.
    const near=3.16+.09*Math.max(0,8-i),far=4.45+.05*Math.max(0,12-i)
    for(const [mesh,d] of [[slabs,near],[slabs,4.12],[stone,far]] as const){
      const x=-1202.17+(dx*i-dz*d)/l,z=-254.04+(dz*i+dx*d)/l
      const support=Math.max(...levels(decks.get('hs2-outer-4-deck')!,x,z))
      assert(levels(mesh,x,z).some(y=>Math.abs(y-support)<.003),'missing bank surface at '+[i,d])
    }
  }
})
