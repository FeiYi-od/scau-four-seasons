// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {compileAtlas} from '../src/content/compileAtlas'
import {onRoad} from '../src/content/huashanAvenue'

const {surface:s}=compileAtlas('content/campus/atlas.json')

// f0699–0720. The rider cuts across the paved frontage on the hall
// side of the wagon. The signed road axis stays much farther out.
const trace=[
  [-1252.9342,-161.9768],[-1253.9539,-159.7909],[-1254.8907,-157.4378],
  [-1255.6849,-155.0168],[-1256.2942,-152.5371],[-1256.7111,-150.0286],
  [-1256.9991,-147.4588],[-1257.0825,-144.7944],[-1256.9990,-141.8629],
  [-1257.0739,-138.8527],[-1257.6102,-136.1010],[-1258.6547,-133.6858],
  [-1259.9800,-131.6263],[-1261.3804,-129.6547],[-1262.9280,-127.7958],
  [-1264.6714,-126.1471],[-1266.3032,-124.6014],[-1267.7013,-122.9941],
  [-1268.9028,-121.3963],[-1270.0111,-119.8622],[-1271.1960,-118.4124],
  [-1272.3899,-116.9665]
]
function finished(x:number,z:number){
  const layers=s.levels(x,z).filter(q=>q.id.startsWith('surface.hs2-engineering-road-')||
    q.id.startsWith('surface.hs2-engineering-deck-'))
  assert(layers.length,'gap in paving at '+[x,z])
  const y=s.roadHeight(x,z)
  assert(Math.abs(y-Math.max(...layers.map(q=>q.y)))<.005,'tyre below paving at '+[x,z])
  return y
}

test('Engineering / the lobby apron supports both tracks around the wagon',()=>{
  for(const d of [-.8,-.58,0,.58,.8]){
    const path=trace.map(([x,z],i)=>{
      const [a,b]=trace[Math.max(0,i-1)],[u,v]=trace[Math.min(i+1,trace.length-1)]
      const t=d/Math.hypot(u-a,v-b)
      return [x-(v-b)*t,z+(u-a)*t]
    })
    let prev=finished(path[1][0],path[1][1])
    for(let i=1;i<path.length-2;i++){
      const [x,z]=path[i],[u,v]=path[i+1],n=Math.ceil(Math.hypot(u-x,v-z)/.04)
      for(let k=1;k<=n;k++){
        const y=finished(x+(u-x)*k/n,z+(v-z)*k/n)
        assert(Math.abs(y-prev)<.011,'step at '+[i,k,d])
        prev=y
      }
    }
  }
})

test('Engineering / the outer apron meets the curved road without an exposed slit',()=>{
  for(const [lo,hi,r] of [[-36,-34,27.39],[15,19,25.21]]){
    for(let a=lo;a<=hi;a+=.25){
      const t=a*Math.PI/180
      for(let i=-20;i<=25;i++){
        const radius=r+.02*i
        finished(-1280.46+radius*Math.cos(t),-146.32+radius*Math.sin(t))
      }
    }
  }
  const way=onRoad(s,'693341415.0')
  for(const d of [-1.72,0,1.72]){
    for(let m=2;m<42;m+=.25){
      const [x,,z]=way.at(m,d)
      assert(s.levels(x,z).some(q=>q.id.startsWith('surface.hs2-engineering-road-')),'lost lane at '+[m,d])
      finished(x,z)
    }
  }
})
