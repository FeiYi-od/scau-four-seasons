// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {compileAtlas} from '../src/content/compileAtlas'
import {axis} from '../src/content/hs2Boulevard'
import {onRoad} from '../src/content/huashanAvenue'

const {surface}=compileAtlas('content/campus/atlas.json')

// Distances follow each surveyed way, not the camera's forward axis.
// Sample across the roadway as well as along it. A ridge at one wheel
// can be invisible on the centreline. Keep kerbs and the three transverse
// strips at the No. 7 junction outside the level-run measurement.
const runs=[
  {name:'laboratory outbound',id:'613986269.0',start:72,end:141,outer:1.84,grade:.035,reversal:.012},
  {name:'laboratory return',id:'1062376768.0',start:127,end:191,outer:1.84,grade:.04,reversal:.015},
  {name:'hospital approach',id:'871350035.0',start:33,end:144,outer:3.4,grade:.09,reversal:.012},
  {name:'lower yard descent',id:'871350035.0',start:150,end:280,outer:3.4,grade:.078,reversal:.012},
  // The east junction tie slopes away from the avenue. Measure its
  // reversal separately so a second rise cannot cancel the first.
  {name:'Food college avenue',id:'858352690.0',start:14,end:111.5,outer:3.82,grade:.023,reversal:.044},
  {name:'Teaching 3 return',id:'858352690.0',start:111.5,end:130,outer:3.82,grade:.033,reversal:.024},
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
      // The two overlapping video windows show a continuous climb,
      // even where the earlier terrain grid flattened at station 66.
      if(id==='871350035.0'&&start===33){
        for(let m=54;m<=86;m++){
          const i=(m-start)*4
          assert(heights[i]-heights[i-4]>.061,'false shelf at '+[m,track])
        }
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
  ['613986269.0',72,141],
  ['1062376768.0',127,191],
  ['865860594.0',28,79]
] as const){
  test('Huashan longitudinal profile / continuous paved support '+id,()=>{
    const road=onRoad(surface,id)
    const outer=id==='865860594.0'?[]:[-1.84,1.84]
    for(const offset of [-1.312,-1.1,-.58,0,.58,1.1,1.312,...outer]){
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

test('Food college / no false crest on the avenue or suspended entry over the cycle lane',()=>{
  const lane=onRoad(surface,'858352690.0')
  for(const d of [-3.82,-.58,0,.58,3.82]){
    const heights:number[]=[]
    for(let i=22;i<=78;i++){
      const [x,,z]=lane.at(i,d)
      heights.push(surface.roadHeight(x,z))
    }
    assert(Math.max(...heights)-Math.min(...heights)<.125,'level approach at '+d)
  }
  // From the active asphalt to the original front steps. Read the
  // installed contacts directly, independently of navigation waypoints.
  let last:number|undefined
  for(let i=0;i<=160;i++){
    const x=-672.855+.014*i/8,z=-130.641-i/8
    const slab=surface.levels(x,z).find(hit=>hit.id.startsWith('surface.buildings-hs037-apron.')||
      hit.id.startsWith('surface.hs2-boulevard-deck-'))
    assert(slab,'no paved contact at '+z)
    assert(Math.abs(slab.y-surface.height(x,z))<.06,'floating approach at '+z)
    if(last!==undefined)assert(Math.abs(slab.y-last)<.038,'disconnected entry at '+z)
    last=slab.y
  }
})

// Survey the teaching frontage on the live kerb alignment. The western
// bridge and the flight approach share a quiet run. Only the eastern
// tie to Hongze Road has a sustained grade. Keep its transverse strips.
test('Teaching 1 / through lanes, bridge and three stair approaches',()=>{
  const street=(x:number,d:number)=>surface.roadHeight(x,axis(x)+d)
  for(const d of [-3.85,-.58,0,.58,3.85]){
    const h:number[]=[]
    let travel=0
    for(let x=-900;x<=-758;x+=.25){
      const y=street(x,d),n=h.length
      if(n){
        const step=Math.abs(y-h[n-1])
        assert(step<.021,'unexpected ledge at '+[x,d,step])
        travel+=step
      }
      if(n>=4){
        const grade=Math.abs(y-h[n-4])
        assert(grade<(x<=-805?.022:.046),'pitch at '+[x,d,grade])
      }
      h.push(y)
    }
    assert(travel-Math.abs(h.at(-1)!-h[0])<.15,'false dip on teaching frontage '+d)
    assert(Math.max(...h)-Math.min(...h)<2)
  }
  // Left, middle and right of the clear opening (before the grass return) must each clear the kerb,
  // and all must meet the same bottom step without a drop.
  for(const x of [-819,-813,-808]){
    const edge=axis(x)-4.95
    let previous=street(x,-4.97)
    for(let i=1;i<=23;i++){
      const z=edge-i*.2
      const top=surface.levels(x,z).find(q=>q.id.startsWith('surface.hs2-teach-one-deck-'))
      assert(top&&top.y>=surface.height(x,z)-.002,'missing entry at '+[x,z])
      assert(Math.abs(top.y-previous)<.025,'abrupt entry at '+[x,z,previous,top.y])
      previous=top.y
    }
    assert(Math.abs(previous-.227)<.025,'toe of stairs at '+x)
  }
})

// Both outer tyre traces just graze the asphalt before the kerbs
// begin. Check the span across the edge as well as the join along it.
test('Teaching 1 / western shoulder meets the through junction',()=>{
  for(const [x,z] of [[-903.37387,-151.83736],[-903.35113,-144.27264]]){
    const d=z-axis(x),side=Math.sign(d)
    const profile=[]
    for(let i=-10;i<=10;i++){
      const v=z+side*.04*i
      profile.push(surface.roadHeight(x,v))
    }
    for(let i=1;i<profile.length;i++)
      assert(Math.abs(profile[i]-profile[i-1])<.009,'shoulder ledge at '+[x,z,i,profile[i],profile[i-1]])
  }
})

test('Teaching 1 / the near lamp stands in the grass return at F0521',()=>{
  const x=-804.862,z=-140.603
  for(const [u,v] of [[0,0],[.12,0],[-.12,0],[0,.12],[0,-.12]]){
    const ground=surface.levels(x+u,z+v).find(q=>q.id.startsWith('surface.hs2-teach-one-deck-'))
    assert(ground&&Math.abs(ground.y-.368)<.012,'pole collar at '+[u,v,ground?.y])
    assert(ground.y>surface.height(x+u,z+v),'buried turf around lamp')
  }
})

test('Track turn / f0918 paving and curb share the edge without exposing the old bank',()=>{
  for(let j=0;j<=218;j++){
    const z=-239.56+j*.02
    for(let i=-10;i<=10;i++){
      const x=-1337.66-.456*(z+239.61)+i*.02
      const y=surface.roadHeight(x,z)
      assert(surface.levels(x,z).some(q=>q.id.startsWith('surface.hs2-pool-')&&Math.abs(q.y-y)<.005),
        'edge gap at '+[x,z,y])
    }
  }
  const h=surface.roadHeight(-1338.5,-238.031)-surface.roadHeight(-1338.26,-238.031)
  assert(h>.07&&h<.13,'wrong curb reveal '+h)
})
