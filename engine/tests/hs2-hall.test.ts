// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {surfaceFor} from '../src/content/surface'
import {build} from '../src/content/hs2Hall'

const s=surfaceFor(compile(loadSources('campus'),'campus'))!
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
  assert.deepEqual(path.at(-1),[-911.596324,-237.15])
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

test('Huashan 8 / the two offset mouths each meet the through street at their own level',()=>{
  // f1092–1130: preserve the run past the garden stone between turns.
  const west=road('693383718.0').at(-1)!,east=road('1207094779.0')[0]
  const street=road('871201139.0')
  const index=([x,z]:number[])=>street.findIndex(([a,b])=>x===a&&z===b)
  const a=index(west),b=index(east)
  assert(a>=0&&b>a)
  assert(Math.abs(Math.hypot(east[0]-west[0],east[1]-west[1])-18.93)<.1)
  scan(street.slice(a,b+1),.02)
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
