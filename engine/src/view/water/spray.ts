// SPDX-License-Identifier: MIT
import * as T from 'three'
import {HZ} from '../../kernel/protocol'
import type {Crest} from '../../systems/wake'
import {dropsVertex,dropsFragment} from './material'

/** Ballistic droplets for impacts and wakes. Generated analytically from
 * simulation tick and source, so a missed frame never teleports a particle. */
export function spray(skyTint:{value:T.Color},small:boolean){
  const limit=small?136:380
  const positions=new T.BufferAttribute(new Float32Array(limit*3),3).setUsage(T.DynamicDrawUsage)
  const data=new T.BufferAttribute(new Float32Array(limit*2),2).setUsage(T.DynamicDrawUsage)
  const g=new T.BufferGeometry()
  g.setAttribute('position',positions);g.setAttribute('droplet',data)
  const uniforms={heightPx:{value:700},skyTint}
  const material=new T.ShaderMaterial({uniforms,transparent:true,depthWrite:false,vertexShader:dropsVertex,fragmentShader:dropsFragment})
  const mesh=new T.Points(g,material)
  mesh.frustumCulled=false;mesh.visible=false;mesh.name='水花';mesh.renderOrder=6
  let count=0
  function update(entries:readonly Crest[],tick:number,height:number,eye:T.Vector3){
    count=0
    uniforms.heightPx.value=height
    for(let i=entries.length-1;i>=0;i--){
      const e=entries[i],p=e.at,age=(tick-e.tick)/HZ
      if(age>1.05||count>=limit)break
      if((p[0]-eye.x)**2+(p[2]-eye.z)**2>500||e.power<.3)continue
      let seed=e.tick+e.source.length*13
      const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
      const n=Math.floor((e.impulse?(small?36:85):(small?7:17))*Math.min(e.power,1.55))
      for(let j=0;j<n&&count<limit;j++){
        const theta=6.283185*random(),t=age-random()*.077
        const velocity=(.23+.77*random())*e.power*(e.impulse?2.85:1.65)
        const y=p[1]+.019+velocity*t-4.905*t*t
        const r=e.radius*(.7+.46*random())+(1.45*random()+.17)*e.power*t
        const radius=(.004+.013*random())*(e.impulse?1:.79)
        if(t<0||y<p[1])continue
        positions.setXYZ(count,p[0]+r*Math.sin(theta),y,p[2]+r*Math.cos(theta))
        data.setXY(count,radius,Math.min(.84,(y-p[1])*17))
        count++
      }
    }
    if(count){positions.needsUpdate=true;data.needsUpdate=true;g.setDrawRange(0,count)}
    mesh.visible=count>0
  }
  return {mesh,update,get count(){return count}}
}
