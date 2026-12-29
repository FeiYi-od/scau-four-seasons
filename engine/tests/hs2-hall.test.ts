// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {surfaceFor} from '../src/content/surface'
import {build} from '../src/content/hs2Hall'
import type {Vec} from '../src/content/schema'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'

const def=compile(loadSources('campus'),'campus')
const s=surfaceFor(def)!
const road=(id:string)=>s.roads!.meta.roads.find(q=>q[0]===id)![4]

// Sample independently of the tessellation. The dorm and the hall are on
// different datums. Neither bank defines the crossfall of the through lane.
function scan(way:number[][],limit:number,offset=0){
  for(let i=1;i<way.length;i++){
    const [x,z]=way[i-1],dx=way[i][0]-x,dz=way[i][1]-z
    const n=Math.ceil(Math.hypot(dx,dz)*8)
    let previous=s.roadHeight(x,z+offset)
    for(let j=1;j<=n;j++){
      const a=x+dx*j/n,b=z+offset+dz*j/n,h=s.roadHeight(a,b)
      assert(Math.abs(h-previous)<limit,'rise '+(h-previous)+' at '+a+', '+b)
      previous=h
    }
  }
}

test('Huashan 8 / the concrete strip meets both streets without a lip or a cross-slope spike',()=>{
  const path=road('693383718.0')
  // F1092–1130 shows two successive junctions, with the far side
  // about 19 m south of the direct exit beside the long shelter.
  const street=road('871201139.0'),opposite=road('1207094779.0')
  assert.deepEqual(path.at(-1),[-911.596324,-237.15])
  assert.deepEqual(street[1],path.at(-1))
  assert.deepEqual(street[2],opposite[0])
  assert.deepEqual(opposite[0],[-910.54,-218.25])
  const [x0,z0]=street[1],[x1,z1]=street[2]
  assert(Math.abs(Math.hypot(x0-x1,z0-z1)-18.93)<.1)
  scan(street.slice(1,3),.02)
  const lane=[...road('693294865.0'),...path.slice(1)]
  for(const d of [-.74,-.58,0,.58,.74])scan(lane,.011,d)
  // The short curve bends north of the original stair approach.
  const axis=[[-1049,-242.4],[-1040,-237.35],[-1037,-235.98],[-1033,-234.84],
    [-1024,-232.88],[-1014,-230.49],[-1011,-230.09],[-1001,-229.65],[-994,-229.51],
    [-990,-229.16],[-986,-228.63],[-983,-228.47],[-981,-228.65],[-977,-229.36],
    [-966.58,-230.37],[-915.5,-236.669],[-912,-237.1]]
  for(const d of [-1.246,1.246])scan(axis,.011,d)
  for(let i=1;i<axis.length;i++){
    const [a,b]=axis[i-1],[c,d]=axis[i]
    for(let x=a;x<c;x+=.25){
      const z=b+(d-b)*(x-a)/(c-a)
      const left=s.roadHeight(x,z-.58),right=s.roadHeight(x,z+.58)
      const max=x< -923?.027:.052
      assert(Math.abs(left-right)<1.16*max,'crossfall at '+x+', '+z)
    }
  }
})

test('Huashan 8 / the angled cabinet run leaves about three metres between kerbs',()=>{
  // Measure across the bend, normal to the travel direction in F1046–49
  // and F1156–58. A fixed offset along Z loses width on the diagonal.
  for(const [x,z,slope] of [[-1042.5,-238.745,.562],[-1040.5,-237.621,.554],[-1036.5,-235.791,.356]]){
    const centre=s.roadHeight(x,z)
    for(const side of [-1,1]){
      const at=(distance:number)=>{
        const d=side*distance/Math.hypot(1,slope)
        return s.roadHeight(x-d*slope,z+d)
      }
      assert(Math.abs(at(1.4)-centre)<.05,'kerb intrudes at '+x+', '+side)
      assert(at(1.56)>centre+.08,'kerb missing at '+x+', '+side)
    }
  }
})

test('Huashan 8 / the concrete between the lawns narrows before the east street',()=>{
  // F1090–94 and the reverse view at F1124. Test the drop to turf,
  // since both the grass and the concrete have walkable deck faces.
  const [[a,b],[c,d]]=road('693383718.0').slice(-2)
  for(const x of [-934,-929,-924]){
    const z=b+(d-b)*(x-a)/(c-a)
    const centre=s.roadHeight(x,z)
    for(const side of [-1,1]){
      const at=(distance:number)=>s.roadHeight(x,z+side*distance)
      const fall=at(1)-centre
      assert(Math.abs(at(1.32)-centre-1.32*fall)<.005,'short slab at '+x+', '+side)
      assert(at(1.42)<centre+1.42*fall-.01,'missing verge at '+x+', '+side)
    }
  }
})

test('Huashan 8 / the cabinet run falls east on both wheel tracks and meets the brick court gradually',()=>{
  // F1046–49 face the bicycle signs. F1155–58 look back past the same
  // cabinet. The opposite view checks the sign independently of pitch.
  const cabinet=[[-1044,-239.59],[-1036,-235.62],[-1033.5,-234.95]]
  const court=[[-1033.5,-234.95],[-1024.33,-232.99],[-1012.91,-230.14],
    [-1002.1,-229.65],[-992.77,-229.54]]
  for(const d of [-1.1,-.58,0,.58,1.1]){
    const [west,middle,east]=cabinet.map(([x,z])=>s.roadHeight(x,z+d))
    assert(west>middle&&middle>east&&west-east>.06,'wrong fall at '+d+' m')
    scan(court,.0058,d)
  }
  // Retain the low path below the three steps and the actual street tie.
  const top=s.roadHeight(-1031.75,-236.6),foot=s.roadHeight(-1031.75,-240.63)
  assert(top>foot+.19&&top<foot+.42)
  assert(Math.abs(s.roadHeight(-1047.6,-241.4)-.873)<.005)
  // The unbranched station at -993 is part of the climb, not a landing.
  const start=s.roadHeight(-1025,-233.13),end=s.roadHeight(-993,-229.54)
  assert(end>start&&end-start<1.2)
})

// Registered ground positions at half-second intervals. A small dip
// around the cabinet makes an endpoint-only grade sensitive to the
// crossing. Fit height against horizontal distance on each pass.
test('Huashan 8 / both passes descend east at the cabinet and limit the hill by the hall',()=>{
  const east=[ // F1044–1079
    [-1047.04,-240.11],[-1045.64,-239.32],[-1044.18,-238.48],[-1042.72,-237.64],
    [-1041.15,-236.77],[-1039.24,-235.75],[-1037.06,-234.81],[-1034.61,-234.03],
    [-1032.05,-233.49],[-1029.55,-232.99],[-1027.26,-232.71],[-1025.12,-232.45],
    [-1022.99,-232.09],[-1020.97,-231.69],[-1018.84,-231.16],[-1016.89,-230.68],
    [-1015.01,-230.25],[-1013.12,-229.87],[-1011.25,-229.63],[-1009.53,-229.40],
    [-1008.35,-229.19],[-1007.14,-229.22],[-1005.96,-229.43],[-1004.79,-229.54],
    [-1003.31,-229.59],[-1001.66,-229.49],[-999.77,-229.50],[-997.59,-229.62],
    [-995.35,-229.65],[-992.98,-229.57],[-990.47,-229.32],[-987.78,-228.89],
    [-984.83,-228.41],[-981.63,-228.09],[-978.40,-228.05],[-975.44,-228.22]
  ]
  const west=[ // F1139–1170
    [-975.08,-229.54],[-978.78,-229.51],[-982.46,-229.40],[-986.06,-229.56],
    [-989.43,-229.97],[-992.81,-230.26],[-996.07,-230.43],[-999.21,-230.47],
    [-1002.26,-230.47],[-1005.19,-230.47],[-1007.94,-230.51],[-1010.55,-230.77],
    [-1013.18,-231.24],[-1015.83,-231.90],[-1018.45,-232.65],[-1020.99,-233.36],
    [-1023.54,-233.95],[-1025.94,-234.52],[-1028.18,-235.00],[-1030.43,-235.37],
    [-1032.68,-235.79],[-1034.91,-236.24],[-1036.95,-236.87],[-1038.89,-237.62],
    [-1040.71,-238.45],[-1042.41,-239.35],[-1043.93,-240.19],[-1045.84,-241.26],
    [-1047.81,-242.28],[-1050.15,-242.27],[-1052.93,-240.76],[-1054.34,-239.99]
  ]
  const grade=(path:number[][])=>{
    let d=0,sum=0,square=0,height=0,product=0
    for(let i=0;i<path.length;i++){
      const [x,z]=path[i],h=s.roadHeight(x,z)
      if(i)d+=Math.hypot(x-path[i-1][0],z-path[i-1][1])
      sum+=d
      square+=d*d
      height+=h
      product+=d*h
    }
    const n=path.length
    return 100*(n*product-sum*height)/(n*square-sum*sum)
  }
  // Each pair shares the frame at the foot of the cabinet run.
  assert(grade(east.slice(0,12))<-.15,'F1044–1055 lost the eastward fall')
  assert(grade(west.slice(17))>.05,'F1156–1170 lost the westward rise')
  assert(Math.abs(grade(east.slice(11)))<2.5,'F1055–1079 too steep')
  assert(Math.abs(grade(west.slice(0,18)))<2.5,'F1139–1156 too steep')
})

test('Huashan 8 / the east approach rises towards the street on both tracks',()=>{
  // F1094–99 approach the road, F1120–24 travel back down the same path.
  const [[a,b],[c,d]]=road('693383718.0').slice(-2)
  const z=(x:number)=>b+(d-b)*(x-a)/(c-a)
  for(const side of [-1.2,-.58,0,.58,1.2]){
    const at=(x:number)=>s.roadHeight(x,z(x)+side)
    assert(at(-923)>at(-927)&&at(-917)>at(-923)&&at(-917)-at(-927)>.062,
      'east approach falls into the street at '+side)
    assert(at(-920)>at(-931)+.06,'rise starts too late at '+side)
    scan([[-951,z(-951)],[-915.5,z(-915.5)]],.006,side)
  }
  // The new junction height must run out along both traffic lanes.
  const [[u,v],[m,n],[r,t]]=road('871201139.0')
  for(const side of [-1.72,-.58,0,.58,1.72]){
    const from=u+(m-u)*(-256-v)/(n-v)
    scan([[from+side,-256],[m+side,n],[r+side,t]],.009)
  }
})

test('Huashan 8 / the upper stair landing can be entered and stood on from both directions',async()=>{
  await ready()
  const w=new World(def,true)
  try{
    for(const x of [-1032.25,-1031.75,-1031.25]){
      const at=(z:number):Vec=>[x,s.roadHeight(x,z),z]
      const road=at(-235.3),top=at(-236.78)
      w.physics.refresh(road)
      for(let i=0;i<=40;i++){
        const p=at(-235.3-i*.04)
        assert(w.physics.canStand(p),'blocked at '+p)
      }
      for(const [p,q] of [[road,top],[top,road]]){
        const hit=w.space.trace(p,q,'walk')
        assert.equal(hit.status,'clear',JSON.stringify(hit.reason))
        assert.equal(hit.evidence,'live')
      }
    }
  }finally{w.dispose()}
})

test('Activity centre / the mapped passage clears the projecting stair on both sides',async()=>{
  await ready()
  const w=new World(def,true)
  try{
    const way=road('860508656.0')
    for(const d of [-.74,.74]){
      for(let i=1;i<way.length;i++){
        const [x,z]=way[i-1],[u,v]=way[i]
        const n=Math.ceil(Math.hypot(u-x,v-z)*5)
        for(let j=0;j<=n;j++){
          const a=x+d+(u-x)*j/n,b=z+(v-z)*j/n
          const p:Vec=[a,s.roadHeight(a,b),b]
          if(i===1&&j===0)w.physics.refresh(p)
          assert(w.physics.canStand(p),'stair intrusion at '+p)
        }
      }
    }
  }finally{w.dispose()}
})

test('Huashan 8 / the parked bikes leave both sides of the hall spur open',async()=>{
  await ready()
  const w=new World(def,true)
  try{
    const [[x,z],[u,v]]=road('693294866.0')
    const length=Math.hypot(u-x,v-z),dx=(u-x)/length,dz=(v-z)/length
    const at=(t:number,d:number):Vec=>{
      const a=x+dx*t-dz*d,b=z+dz*t+dx*d
      return [a,s.roadHeight(a,b),b]
    }
    w.physics.refresh(at(4,0))
    for(const d of [-.74,0,.74]){
      const a=at(2,d),b=at(5.5,d)
      w.physics.ensure(a)
      w.physics.ensure(b)
      for(const [p,q] of [[a,b],[b,a]]){
        const hit=w.space.trace(p,q,'walk')
        assert.equal(hit.status,'clear',JSON.stringify(hit.reason))
        assert.equal(hit.evidence,'live')
      }
    }
  }finally{w.dispose()}
})

test('Huashan 8 / the low walk, hall passage and original door approaches have no unplanned step',()=>{
  scan([[-1047,-243.91],[-1037.68,-240.63],[-1014.5,-240.63],[-1001,-240.11]],.019)
  scan(road('693294866.0'),.012)
  scan(road('860508656.0'),.012)
  for(const id of ['hs.link.d08-09.2','hs.link.d08-09.3'])scan(road(id),.023)
  scan([[-907,-231],[-906.532,-232.62],[-906.37,-235.53],[-905.89,-238.04],
    [-905.10,-240.13],[-904.03,-241.79],[-902.68,-243.05],[-901.03,-243.93],
    [-899.04,-244.42],[-896.67,-244.49],[-894.94,-244.59]],.017)
})

test('Hall paving and planter backs / the terrain stays below each finished face',()=>{
  let checked=0
  build(s,()=>undefined,(_,faces,support)=>{
    if(!support)return
    for(let i=0;i<faces.length;i+=9){
      const x=(faces[i]+faces[i+3]+faces[i+6])/3
      const y=(faces[i+1]+faces[i+4]+faces[i+7])/3
      const z=(faces[i+2]+faces[i+5]+faces[i+8])/3
      assert(s.height(x,z)<=y+.001,'buried surface at '+x+', '+z)
      checked++
    }
  })
  assert(checked>1000)
})
