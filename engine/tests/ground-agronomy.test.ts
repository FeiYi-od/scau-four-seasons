// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {geometryReader} from '../src/adapters/mapGeometry'
import {SpatialPages} from '../src/adapters/mapGeometryPages'
import {compile} from '../src/content/compiler'
import {GroundRims} from '../src/content/groundRims'
import {loadSources} from '../src/content/load'
import {surfaceFor} from '../src/content/surface'
import {pathRoots} from '../src/view/botany/pathRoots'
import {finishRims} from '../src/view/grounds/groundRims'

const world=compile(loadSources('campus'),'campus'),surface=surfaceFor(world)!,read=geometryReader(world)
const layers=surface.layers!,{fit,roadbed,regionSites,relief}=layers
const page='b13aefc34e50a8d2',chunk=8,run=relief!.groundEdges!.rims!.get(page,chunk)
const banks=[
  [7,-17100,474,-17000,-12700,-780,-17000,-17100,506,-17900],
  [8,-17100,506,-17900,-12700,-726,-18800,-17200,701,-20100],
  [14,-17600,1290,-23100,-21700,4026,-21400,-17200,701,-20100],
  [21,-21500,3721,-12800,-21400,3651,-8500,-19200,1848,-12800],
  [25,-15900,-283,-14900,-12700,-780,-17000,-17100,474,-17000],
  [28,-15900,-283,-14900,-19200,1848,-12800,-14800,-637,-12800],
  [38,-21200,3853,100,-17000,1,0,-19000,1644,-4200],
  [54,-18200,2817,10900,-17300,1667,14500,-16100,389,10800],
  [55,-15400,-937,1800,-12800,-1347,0,-17000,1,0],
  [56,-12800,-1347,0,-15400,-937,1800,-13900,-1647,3600],
  [65,-13900,-1647,3600,-15000,-842,7200,-12900,-1520,7200],
  [67,-14000,-1075,10800,-15000,-842,7200,-16100,389,10800],
  [3526,-21700,4026,-21400,-21670,3915,-20000,-20000,3031,-20000],
  [3529,-21530,3692,-14000,-21500,3721,-12800,-20000,2760,-14000],
  [3532,-18000,1549,-14000,-18600,1931,-14000,-19200,2084,-12800],
  [3538,-18600,1931,-14000,-19885,2669,-14000,-19200,2084,-12800],
  [3542,-19005,2519,8000,-18200,2817,10900,-18580,2234,8000],
  [3544,-18000,1846,8000,-18580,2234,8000,-16100,1064,10800],
  [3559,-15400,-516,1800,-16000,-66,2200,-16000,-196,3600]
]
const soil=[
  [744,-22500,4076,-17250,-22500,4148,-17000,-22375,4153,-17125],
  [745,-22375,4056,-17250,-22500,4076,-17250,-22375,4153,-17125],
  [746,-22250,4038,-17250,-22375,4056,-17250,-22375,4153,-17125],
  [747,-22250,4038,-17250,-22250,4086,-17125,-22125,4020,-17250],
  [749,-22125,4020,-17250,-22250,4086,-17125,-22125,4019,-17125],
  [758,-23000,4162,-17125,-23000,4585,-17000,-22875,4120,-17125],
  [759,-23000,4162,-17125,-23125,4621,-17000,-23000,4585,-17000],
  [760,-22875,4120,-17125,-22875,4476,-17000,-22750,4088,-17125],
  [761,-22875,4120,-17125,-23000,4585,-17000,-22875,4476,-17000],
  [762,-22750,4088,-17125,-22750,4366,-17000,-22625,4064,-17125],
  [763,-22750,4088,-17125,-22875,4476,-17000,-22750,4366,-17000],
  [764,-22250,4086,-17125,-22250,4038,-17250,-22375,4153,-17125],
  [765,-22250,4086,-17125,-22250,4014,-17000,-22125,4019,-17125],
  [779,-23000,4585,-17000,-23125,4621,-17000,-23125,4202,-16875],
  [780,-23000,4585,-17000,-23000,4106,-16875,-22875,4476,-17000],
  [781,-22875,4476,-17000,-22875,4063,-16875,-22750,4366,-17000],
  [782,-22875,4476,-17000,-23000,4106,-16875,-22875,4063,-16875],
  [783,-22750,4366,-17000,-22500,4148,-17000,-22625,4064,-17125],
  [784,-22750,4366,-17000,-22750,4034,-16875,-22625,4016,-16875],
  [785,-22750,4366,-17000,-22875,4063,-16875,-22750,4034,-16875],
  [788,-22500,4148,-17000,-22250,4014,-17000,-22375,4153,-17125],
  [789,-22500,4148,-17000,-22750,4366,-17000,-22625,4016,-16875],
  [791,-22250,4014,-17000,-22250,4086,-17125,-22375,4153,-17125],
  [796,-23000,4106,-16875,-23000,4585,-17000,-23125,4202,-16875],
  [1036,-22000,3974,-16500,-21500,3943,-16500,-21750,3786,-16750],
  [1037,-21500,3943,-16500,-21500,3860,-16625,-21750,3786,-16750],
  [1038,-21500,3943,-16500,-22000,3974,-16500,-21750,3891,-16250],
  [1061,-21500,3949,-16375,-21500,3943,-16500,-21750,3891,-16250],
  [1077,-21500,3956,-16250,-21500,3949,-16375,-21750,3891,-16250],
  [1108,-21500,3963,-16125,-21500,3956,-16250,-21750,3891,-16250],
  [1131,-22000,3966,-16000,-21500,3970,-16000,-21750,3891,-16250],
  [1132,-21500,3970,-16000,-21500,3963,-16125,-21750,3891,-16250],
  [1367,-21500,3970,-16000,-22000,3966,-16000,-21750,3878,-15750],
  [1390,-21500,3972,-15875,-21500,3970,-16000,-21750,3878,-15750]
]
const original=[
  [307,-19200,2159,7300,-20200,2971,3700,-23400,4327,3700],
  [308,-20200,3420,3700,-21200,3853,100,-23400,4776,3700],
  [1961,-20000,2890,2000,-21000,3692,2000,-20500,3205,2500],
  [2403,-20000,2788,4250,-20250,2872,4500,-20000,2839,4500],
  [2468,-20000,2788,4250,-20000,2839,4500,-19750,2698,4250],
  [2469,-19750,2698,4250,-20000,2839,4500,-19750,2775,4500],
  [2502,-20000,2839,4500,-20000,2838,4750,-19750,2775,4500],
  [2504,-19750,2775,4500,-20000,2838,4750,-19750,2808,4750],
  [2548,-20000,2838,4750,-20000,2838,5000,-19750,2808,4750],
  [2550,-19750,2808,4750,-20000,2838,5000,-19750,2810,5000],
  [2591,-20000,2838,5000,-20000,2846,5500,-19750,2843,5250],
  [2592,-19750,2810,5000,-20000,2838,5000,-19750,2843,5250],
  [3541,-21200,3853,100,-20670,3358,2000,-20000,2890,2000],
  [3873,-20831,3450,5902,-19673,2992,5595,-20200,3420,3700],
  [3874,-20831,3450,5902,-20200,3420,3700,-23400,4776,3700]
]

test('Agronomy / only the repaired landing keeps tuft roots off the exposed stone',()=>{
  const current=pathRoots(layers)!,old=pathRoots({fit,roadbed,regionSites})!
  for(const [x,z]of [[52.47,-352.02],[52.68,-351.6],[52.75,-350.6],[52.7,-349.61]]){
    assert.equal(current(x,z),!!run)
    assert(!old(x,z))
  }
  for(const [x,z]of [[53.1,-352.8],[52.03,-353.75],[53.67,-350.9]])assert(!current(x,z))
  assert.equal(current(51.3,-372.59),run?.[6].length===36||run?.[6].length===70)
  assert.equal(current(51.25,-371.39),run?.[6].length===70)
  assert(!current(51.73,-371.39))
  assert(!current(51.75,-372.59))
  assert(Math.abs(surface.height(52.8,-351.3)+1.966)<.001)
  assert(surface.levels(53.4,-349.3).some(r=>r.id.includes('entry-3-400487945')&&Math.abs(r.y+2.07)<.001))
})

test('Agronomy / keep signed cuts queryable and apply each planted weight in its original XZ frame',()=>{
  const query=(sourceFace:number,child?:number)=>{
    const result=read({schema:1,face:{page,chunk,sourceFace,child}})
    assert(result.available&&result.selected)
    return result.selected
  }
  // The previous distributed relief has this WSP with no rim commands.
  if(!run){
    for(const [id]of original)assert.equal(query(id).rimChildren,undefined)
    return
  }
  const pages=new SpatialPages(world.atlas!,'.'),ref=pages.locate({page,chunk,sourceFace:0})
  const block=pages.blocks(ref)[chunk],n=run[4],xyz=new Int16Array(9*n),ink=new Uint8Array(12*n)
  const prior=new Uint32Array((n-run[3])/2)
  const tucked=run[6].length===70,north=tucked||run[6].length===36,extended=north||run[6].length===34
  const additive=new Set(banks.map(r=>r[0])),bed=new Set(soil.map(r=>r[0]))
  const corner=[293,-21700,4124,-21400,-20600,4602,-26000,-23800,5200,-26000]
  const plate=[297,-25900,5200,-18100,-21600,3880,-17000,-21700,4124,-21400]
  const signed=extended?[...banks,...original,...(north?[corner,plate]:[]),...(tucked?soil:[])].sort((a,b)=>a[0]-b[0]):original
  assert.deepEqual(run[6].map(r=>r[0]),signed.map(r=>r[0]))
  for(const [id,...points]of signed){
    xyz.set(points,id*9)
    const alphas=id===308?[100,103,102]:id===3874?[100,100,102]:id===297?[100,100,101]:id===293?[101,102,100]:undefined
    for(let i=0;i<3;i++)ink.set([293,297,307,308,3873,3874].includes(id)?
      [174,170,153,alphas?.[i]??0]:[153,183,97,4],id*12+4*i)
  }
  const render=()=>finishRims(run,block.fragment,block.part,xyz,ink,prior)
  const out=render()
  assert.equal(out.extra,tucked?412:north?328:extended?284:238)
  let next=n,painted=0,skirts=0,northCorners=0
  for(const [id,parent,,v]of run[6]){
    assert.equal(id,parent)
    assert.deepEqual(query(id).rimChildren,{first:1,count:v.length/9})
    const last=query(id,v.length/9)
    assert.equal(last.rim?.recipe,'tools/terrain_survey/agronomy_walk.py#panels')
    assert.equal(last.rim?.donor,id)
    if(id===293){
      assert.deepEqual(out.position.slice(id*9,id*9+9),xyz.slice(id*9,id*9+9))
      assert.deepEqual(out.position.slice(next*9,next*9+6),xyz.slice(id*9,id*9+6))
      assert.deepEqual(out.ink.slice(next*12,next*12+12),ink.slice(id*12,id*12+12))
    }
    if(additive.has(id)){
      assert.deepEqual(out.position.slice(id*9,id*9+9),xyz.slice(id*9,id*9+9))
      assert.equal(query(id).rim,undefined)
      skirts+=v.length/9
    }
    if(id===297||id===308||id===3874){
      const [x,,z,bx,,bz,cx,,cz]=Array.from(xyz.slice(id*9,id*9+9))
      const u=bx-x,w=cx-x,t=bz-z,h=cz-z
      for(let j=0;j<v.length;j+=3){
        const a=v[j]-x,b=v[j+2]-z
        const weight:number=100+((id===308?3:0)*(a*h-b*w)+(id===297?1:2)*(b*u-a*t))/(u*h-t*w)
        assert.equal(out.ink[12*next+j/3*4+3],Math.round(weight))
        if(id===297)northCorners++
        else painted++
      }
    }
    next+=2*Math.ceil(v.length/18)
  }
  assert.equal(painted,276)
  assert.equal(northCorners,north?123:0)
  assert.equal(skirts,extended?36:0)
  assert.equal(next,n+out.extra)
  if(extended){
    const priorWalk=structuredClone(run)
    if(tucked){
      priorWalk[6]=priorWalk[6].filter(([id])=>!bed.has(id))
      const previous=finishRims(priorWalk,block.fragment,block.part,xyz,ink,prior)
      assert.equal(previous.extra,328)
      assert.deepEqual(Array.from(out.parents).filter(id=>!bed.has(id)),Array.from(previous.parents))
      let from=n,to=n
      for(const [id,,,v]of run[6]){
        const size=2*Math.ceil(v.length/18)
        if(!bed.has(id)){
          assert.deepEqual(out.position.slice(from*9,(from+size)*9),previous.position.slice(to*9,(to+size)*9))
          assert.deepEqual(out.ink.slice(from*12,(from+size)*12),previous.ink.slice(to*12,(to+size)*12))
          to+=size
        }
        from+=size
      }
      assert.equal(to,n+previous.extra)
    }
    if(north){
      priorWalk[6]=priorWalk[6].filter(([id])=>id!==297&&id!==293)
      const terrace=finishRims(priorWalk,block.fragment,block.part,xyz,ink,prior)
      assert.equal(terrace.extra,284)
      assert.deepEqual(Array.from(out.parents).filter(id=>!bed.has(id)&&id!==297&&id!==293),Array.from(terrace.parents))
    }
    priorWalk[6]=priorWalk[6].filter(([id])=>!additive.has(id))
    const old=finishRims(priorWalk,block.fragment,block.part,xyz,ink,prior)
    assert.equal(old.extra,238)
    let a=n,b=n
    for(const [id,,,v]of run[6]){
      const size=2*Math.ceil(v.length/18)
      if(!bed.has(id)&&!additive.has(id)&&id!==297&&id!==293){
        assert.deepEqual(out.position.slice(a*9,(a+size)*9),old.position.slice(b*9,(b+size)*9))
        assert.deepEqual(out.ink.slice(a*12,(a+size)*12),old.ink.slice(b*12,(b+size)*12))
        b+=size
      }
      a+=size
    }
    assert.equal(b,n+old.extra)
    assert.deepEqual(Array.from(out.parents).filter(id=>!bed.has(id)&&!additive.has(id)&&id!==297&&id!==293),Array.from(old.parents))
    const lost=structuredClone(run)
    lost[6].shift()
    assert.throws(()=>new GroundRims([lost],world.atlas!.pages),/road chords/)
  }
  ink[308*12+7]--
  assert.throws(render,/Stale ground opening/)
  const changed=structuredClone(run)
  changed[6][0][3][0]++
  assert.throws(()=>new GroundRims([changed],world.atlas!.pages),/road chords/)
})
