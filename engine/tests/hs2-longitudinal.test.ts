// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {compileAtlas} from '../src/content/compileAtlas'
import {onRoad} from '../src/content/huashanAvenue'

const {surface}=compileAtlas('content/campus/atlas.json')

// Distances follow each surveyed way, not the camera's forward axis.
// Sample across the roadway as well as along it. A ridge at one wheel
// can be invisible on the centreline. Keep kerbs and the three transverse
// strips at the No. 7 junction outside the level-run measurement.
const runs=[
  {name:'inner dormitory bench',id:'614119191.0',start:47,end:271,outer:1.02,grade:.012,reversal:.41},
  {name:'engineering approach',id:'852603769.0',start:12,end:69,outer:1.72,grade:.029,reversal:.05},
  {name:'Ningyin approach',id:'857432471.0',start:15,end:90,outer:2.3,grade:.019,reversal:.06},
  {name:'north return',id:'852603771.0',start:14,end:26,outer:1.37,grade:.065,reversal:.012}
]
for(const {name,id,start,end,outer,grade,reversal} of runs){
  test('Huashan longitudinal profile / '+name,()=>{
    const road=onRoad(surface,id)
    for(const track of [-outer,-.58,0,.58,outer]){
      const heights:number[]=[]
      let travel=0
      for(let m=start;m<=end;m+=.25){
        const [x,base,z]=road.at(m,track)
        const y=surface.roadHeight(x,z)
        const label=name+' at '+[m,track,x,z]
        assert(Number.isFinite(y)&&y>=base-.005,'buried or missing surface '+label)
        const i=heights.length
        if(i){
          const step=Math.abs(y-heights[i-1])
          assert(step<.022,'quarter-metre step '+step+' at '+label)
          travel+=step
        }
        if(i>=4)assert(Math.abs(y-heights[i-4])<grade,'one-metre pitch at '+label)
        heights.push(y)
      }
      if(id==='614119191.0'){
        // The mapped path cuts across the crown. Even its most oblique
        // crossing may change level by at most 35 mm in five metres.
        assert(Math.max(...heights)-Math.min(...heights)<.14)
        for(let i=20;i<heights.length;i++)assert(Math.abs(heights[i]-heights[i-20])<.035)
      }
      const extra=travel-Math.abs(heights.at(-1)!-heights[0])
      assert(extra<reversal,'extra rise and fall '+extra+' at offset '+track)
    }
  })
}

test('Huashan longitudinal profile / preserve the bookshop and engineering climbs',()=>{
  const y=(id:string,m:number)=>{
    const [x,,z]=onRoad(surface,id).at(m,0)
    return surface.roadHeight(x,z)
  }
  assert(y('614119191.0',47)-y('614119191.0',3)>2.1)
  assert(y('852603769.0',12)-y('852603769.0',69)>.5)
  assert(y('852603771.0',26)-y('852603771.0',14)>.52)
})

// The through line runs between the paired kerbs, several metres
// south of the navigation polyline. Test it independently of onRoad.
test('Huashan longitudinal profile / tile centre and both tyre lines',()=>{
  const guide=[
    [-1297,-243.375],[-1286,-250.94],[-1271,-260.49],[-1255,-269.215],
    [-1244,-274.44],[-1236,-278.975],[-1220,-286.105],[-1207,-289.595],
    [-1194,-292.505],[-1177,-293.715],[-1168,-293.575],[-1157,-292.57],
    [-1145,-290.76],[-1131,-288.6],[-1121,-286.375],[-1111,-285.27],
    [-1102,-284.075],[-1094,-284.105],[-1089,-283.98],[-1085,-282.615]
  ]
  for(const offset of [-.58,0,.58]){
    const h:number[]=[]
    for(let j=1;j<guide.length;j++){
      const [a,b]=guide[j-1],[u,v]=guide[j]
      for(let x=a;x<u;x+=.25){
        const z=b+(v-b)*(x-a)/(u-a)+offset
        const y=surface.roadHeight(x,z)
        const bed=surface.height(x,z)
        // Above the old roadbed cutoff the tile and ground are separate
        // supports. Test the finished face, including at the old cuts.
        assert(y>bed+.04&&y<bed+.25,'tile depth at '+[x,z])
        assert(surface.levels(x,z).some(p=>p.id.startsWith('surface.hs2-inner-')&&
          Math.abs(p.y-y)<.001),'missing tile contact at '+[x,z])
        if(h.length>=4)assert(Math.abs(y-h[h.length-4])<.012,'tile pitch at '+[x,z])
        h.push(y)
      }
    }
    const total=h.slice(1).reduce((a,y,i)=>a+Math.abs(y-h[i]),0)
    assert(total-Math.abs(h.at(-1)!-h[0])<.19,'tile reversal '+total)
  }
})

// Both ways are lane axes. A tyre can leave one of the narrow contact
// strips while the centre and the other tyre still see smooth asphalt.
for(const [id,start,end] of [
  ['613986269.0',86,132],
  ['1062376768.0',153,181],
  ['865860594.0',28,79]
] as const){
  test('Huashan longitudinal profile / continuous paved support '+id,()=>{
    const road=onRoad(surface,id)
    for(const offset of [-1.312,-1.1,-.58,0,.58,1.1,1.312]){
      let previous:number|undefined
      for(let m=start;m<=end;m+=.25){
        const [x,h,z]=road.at(m,offset)
        const y=surface.roadHeight(x,z)
        const label=[m,offset,x,z,y].join(',')
        assert(y>h+.034&&y<h+.192,'tyre left concrete '+label)
        assert(surface.levels(x,z).some(hit=>Math.abs(hit.y-y)<.001),'unsupported '+label)
        if(previous!==undefined)assert(Math.abs(y-previous)<.023,'step '+label)
        previous=y
      }
    }
  })
}
