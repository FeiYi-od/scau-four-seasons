// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {build,contact,pavement} from '../src/content/hs2Rise45'

// Inspect the generated contacts in the axes of the original lower flight.
const parts=new Map<string,number[]>()
build({height:()=>6.3,levels:()=>[]},()=>undefined,(id,p)=>parts.set(id,p))
const deck=parts.get('hs2-rise45-treads')!
const guard=parts.get('hs2-rise45-guard')!
const local=(p:number[],i:number)=>{
  const x=p[i]+990.33,z=p[i+2]+389.67
  return [.950736*x-.31*z,-.31*x-.950736*z,p[i+1]]
}
const near=(a:number,b:number)=>Math.abs(a-b)<.002

test('Huashan 45 / the buried ramp and merged contacts meet at the flat return',()=>{
  const id='surface.hsreal-east-steps.-31.-13'
  const at=(u:number,v:number,y:number)=>[-990.33+.950736*u-.31*v,y,-389.67-.31*u-.950736*v]
  const old=new Float32Array([...at(0,-1,7.87),...at(2,-1,7.53),...at(2,1,7.53)])
  contact({key:id,kind:'hsreal-east-steps',offset:0,length:9,x:-31,z:-13},old)
  assert(near(old[1],8.23)&&old[4]<8.23&&old[7]<8.23)
  // A near-flush height can keep the original surface ID. At this
  // point a fallback to ground would drop a pedestrian by 70 cm.
  const [x,,z]=at(.008,-.28,8.23)
  assert.equal(pavement({levels:()=>[{id,y:8.229}]},x,z),8.229)
  assert.equal(pavement({levels:()=>[{id,y:7.98}]},x,z),undefined)
})

test('Huashan 45 / two short climbs and three level turns link the old landing to the fork',()=>{
  const faces:number[][]=[]
  for(let i=0;i<deck.length;i+=9){
    const [u,v,h]=local(deck,i),[x,z,j]=local(deck,i+3),[a,b,k]=local(deck,i+6)
    const area=(x-u)*(b-v)-(a-u)*(z-v)
    assert(Math.abs(area)>1e-6,'collapsed tread at '+u)
    if(Math.min(u,x,a)<-.001||Math.max(u,x,a)>5.641)continue
    if(near(h,j)&&near(j,k))faces.push([Math.min(u,x,a),Math.max(u,x,a),h])
  }
  const turns=faces.filter(([a,b])=>b-a>.45)
  assert.equal(turns.length,6)
  for(const [a,b,h] of [[0,.536,8.23],[2.69,3.62,9.615],[5.04,5.64,10.464]]){
    assert.equal(turns.filter(([x,y,z])=>near(a,x)&&near(b,y)&&near(h,z)).length,2)
  }
  const levels=new Set(faces.map(([,,y])=>Math.round(1000*y)))
  assert.equal(levels.size,16)
  const rise=[...levels].sort((a,b)=>a-b)
  for(let i=1;i<rise.length;i++)assert(rise[i]-rise[i-1]>=140&&rise[i]-rise[i-1]<=155)
})

test('Huashan 45 / both guard contacts follow the low turn, landing and final turn',()=>{
  const posts:number[][]=[]
  for(let i=0;i<guard.length;i+=3)posts.push(local(guard,i))
  for(const [u,v,y] of [[-1.52,0,8.23],[0,0,8.23],[.536,.216,8.23],
    [2.69,1.086,9.615],[3.62,1.086,9.615],[5.04,1.42,10.464],[5.64,1.42,10.464]]){
    for(const side of [-1,1])for(const h of [.078,1.032]){
      assert(posts.some(([a,b,c])=>near(a,u)&&near(b,v+side*.69)&&near(c,y+h)),
        'missing rail at '+[u,v,side,h])
    }
  }
})
