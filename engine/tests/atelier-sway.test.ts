// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {test} from 'node:test'
import {gunzipSync} from 'node:zlib'
import {BufferAttribute,Matrix4,Mesh,MeshStandardMaterial,Vector3} from 'three'
import {basePortrait,styles,type Portrait} from '../src/content/portrait'
import {createAvatar} from '../src/view/avatar'
import {readCage} from '../src/view/atelier/cage'
import {coiffure} from '../src/view/atelier/hair'
import {headOffset,proportion} from '../src/view/atelier/surface'
import {sway} from '../src/view/atelier/sway'

const read=(id:string)=>Uint8Array.from(gunzipSync(readFileSync('public/models/'+id+'.bin.gz'))).buffer
const data=read('player'),cage=readCage(read('atelier'))
function fixture(style:Portrait['style'],fine=true,patch:Partial<Portrait>={}){
  const p={...basePortrait(style==='tail'?'ning':'qiao'),style,...patch}
  const player=createAvatar(data),rig=player.rig
  player.root.scale.set(p.build,proportion(p).bodyY,p.build)
  player.setOutfit('sprig')
  player.update({action:'free',dt:1/60,time:0,speed:0,strafe:0,vertical:0,grounded:true,
    charge:0,release:0,steer:0,pitch:0,looking:0,carry:null,ride:null,held:null})
  const hair=new Mesh(coiffure(p,fine,cage),new MeshStandardMaterial()),{ratio,vertical,lift}=proportion(p)
  hair.rotation.y=Math.PI
  hair.position.fromArray(headOffset);hair.position.y+=lift;hair.position.z+=.074*(ratio-1)
  hair.scale.set(ratio*.001,vertical*.001,ratio*.001)
  rig.head.add(hair)
  const {position:v,normal:n,chart}=hair.geometry.attributes
  const start=v.array.slice(),normals=n.array.slice(),wind=sway(hair,rig,p)
  const snapshot=()=>v.array.slice()
  const difference=(old:ArrayLike<number>)=>{
    let d=0
    for(let i=0;i<v.array.length;i++)d=Math.max(d,Math.abs(v.array[i]-old[i]))
    return d
  }
  function dispose(){
    wind.dispose();hair.removeFromParent();hair.geometry.dispose();hair.material.dispose();player.dispose()
  }
  return {hair,player,rig,v,n,chart,start,normals,wind,snapshot,difference,dispose}
}

test('sway / roots, scalp, ties and short cuts are fixed, only loose sections trail a world-space step',()=>{
  for(const style of styles){
    const {player,wind,v,n,chart,start,normals,snapshot,difference,dispose}=fixture(style)
    try{
      assert.ok(v instanceof BufferAttribute)
      const fixed=!['bob','long','tail','braid','lob','silk','page','cascade','shag','ribbon','twintail','hime'].includes(style)
      wind.update(0,true)
      const still=snapshot(),revision=v.version
      let drift=0
      for(let i=1;i<=8;i++){
        player.root.position.x=i*.0225
        wind.update(i/60,true)
        drift=Math.max(drift,difference(still))
      }
      if(fixed){assert.equal(v.version,revision);assert.equal(difference(start),0);continue}
      assert.ok(drift>.5&&drift<105,style+' tip deflection (mm) '+drift)
      for(let i=0;i<v.count;i++){
        const pinned=chart.getW(i)!==4&&chart.getW(i)!==5||chart.getY(i)<=.14
        for(let j=3*i;j<3*i+3;j++){
          if(pinned){assert.equal(v.array[j],start[j]);assert.equal(n.array[j],normals[j])}
          assert.ok(Number.isFinite(v.array[j]+n.array[j]))
        }
      }
      for(let i=9;i<=98;i++)wind.update(i/60,true)
      assert.ok(difference(still)<.03,style+' should settle')
      wind.dispose();wind.dispose()
      assert.equal(difference(start),0)
      assert.deepEqual(n.array,normals)
    }finally{dispose()}
  }
})

test('sway / pause, distant LOD, time jumps, teleport and a pooled actor do not carry a stale impulse',()=>{
  const {wind,v,player,snapshot,difference,dispose}=fixture('tail',false,{height:189,headSize:1.1,build:.92})
  try{
    assert.ok(v instanceof BufferAttribute)
    wind.update(0,true)
    const rest=snapshot()
    player.root.position.x=.043
    wind.update(.016,true)
    const pause=snapshot(),version=v.version
    assert.ok(difference(rest)>1)
    for(let i=0;i<10;i++)wind.update(.016,i%2===0)
    assert.equal(v.version,version)
    assert.equal(difference(pause),0)
    player.root.position.set(-1101.63,7,748)
    wind.update(.032,true)
    assert.ok(difference(rest)<.001)
    player.root.position.z+=.045
    wind.update(.05,true)
    wind.update(2,true)
    assert.ok(difference(rest)<.001)
    wind.update(.017,false)
    const parked=v.version
    wind.update(.06,false)
    assert.equal(v.version,parked)
    wind.update(1,true)
    assert.ok(difference(rest)<.001)
    player.root.scale.setScalar(0)
    wind.update(1.016,true)
    assert.ok(difference(rest)<.001)
  }finally{dispose()}
})

test('sway / actual collar height and final shoulder transforms separate the lower locks without a second mesh',()=>{
  const {player,hair,rig,wind,v,chart,start,snapshot,difference,dispose}=fixture('long')
  try{
    const point=new Vector3(),local=new Matrix4()
    function buried(src:ArrayLike<number>){
      local.copy(rig.thorax.matrixWorld).invert().multiply(hair.matrixWorld)
      let count=0
      for(let i=0;i<v.count;i++)if(chart.getW(i)===4&&chart.getY(i)>.4){
        point.fromArray(src,3*i).applyMatrix4(local)
        if(point.y<.34&&point.z>0&&Math.hypot(point.x,point.z-.009)<.096)count++
      }
      return count
    }
    const index=hair.geometry.index,material=hair.material
    wind.update(0,true)
    const first=snapshot(),prior=buried(start)
    assert.ok(buried(first)<=prior*.2)
    player.setOutfit('court')
    wind.update(.016,true)
    assert.ok(difference(first)>1)
    player.setOutfit('relay')
    rig.head.rotation.set(-.3,.61,.12,'YXZ')
    rig.shoulderL.position.y+=.04
    wind.update(1,true)
    assert.ok(buried(v.array)<=buried(start)*.3)
    assert.equal(hair.material,material)
    assert.equal(hair.geometry.index,index)
    assert.equal(hair.geometry.attributes.position,v)
  }finally{dispose()}
})
