// SPDX-License-Identifier: MIT
import {BufferAttribute,Vector3,type BufferGeometry,type SkinnedMesh} from 'three'
import type {Portrait} from '../../content/portrait'
import {neckline,prepareBody} from './join'
import {ramp} from './surface'
import {frameMorph,frameOffset,frameWeight} from './figure'

type Fit=Partial<Pick<Portrait,'shoulders'|'scapula'|'shoulderSlope'|'bodyFrame'>>
type Shape={
  key:keyof Fit
  axis:0|1|2
  offset(x:number,y:number,z:number):number
}

// Blend over the deltoid cap. The folds in front of and behind the
// shoulder are shared by torso and arm bones. Moving the entire sleeve
// across those creases can reverse small faces when both arms reach out.
function cap(x:number,y:number,z:number){
  const depth=ramp(z,.003,.075)*ramp(z,.162,.083)
  const armpit=ramp(y,1.37,1.29)*ramp(Math.abs(x),.22,.18)
  return (depth+(1-depth)*ramp(y,1.422,1.488))*(1-armpit)
}

// Rest coordinates of the campus body in metres. +Z is the back. Work
// from position rather than UV or sleeve ids so split seam vertices agree.
// Fade into the upper arm before the elbow and pin the welded collar.
const shapes:Shape[]=[
  {
    key:'shoulders',axis:0,
    offset:(x,y,z)=>.023*Math.sign(x)*ramp(Math.abs(x),.068,.247)
      *ramp(y,1.2,1.35)*ramp(y,1.48,1.422)*cap(x,y,z)
  },
  {
    key:'scapula',axis:2,
    offset(x,y,z){
      const side=Math.abs(x)
      const back=ramp(z,.055,.138)*ramp(y,1.11,1.275)*ramp(y,1.46,1.36)*ramp(side,.17,.104)
      if(!back)return 0
      // Two oblique shoulder blades, tapering towards the spine below
      // the armholes. Leave the sternum and the outside of each arm alone.
      const dx=(side-.096-.46*(y-1.298))/.088,dy=(y-1.298)/.131
      const blade=ramp(dx*dx+dy*dy,1,0)
      return back*(.008+.012*blade)*(.65+.35*ramp(side,.012,.064))
    }
  },
  {
    key:'shoulderSlope',axis:1,
    offset:(x,y,z)=>-.020*ramp(Math.abs(x),.074,.244)
      *ramp(y,1.2,1.405)*ramp(y,1.48,1.431)*cap(x,y,z)
  }
]

function amount(p:Fit,key:keyof Fit){
  const v=p[key]??0
  return Number.isFinite(v)?Math.min(1,Math.max(-1,v)):0
}

/** Apply to a fresh RGBA tailoring pass for an exported outfit. Evaluate
 * the same rest-space field as the live mesh, never the clothed positions. */
export function bakeTorso(g:BufferGeometry,p:Fit,cut:Float32Array){
  const src=g.getAttribute('position')
  if(cut.length<src.count*4)throw Error('裁片坐标不足')
  for(const shape of shapes){
    const w=amount(p,shape.key)
    if(!w)continue
    const d=g.morphAttributes.position?.find(v=>v.name===shape.key)
    for(let i=0;i<src.count;i++){
      const delta=d?d.getComponent(i,shape.axis):Math.fround(shape.offset(src.getX(i),src.getY(i),src.getZ(i)))
      if(delta)cut[i*4+shape.axis]+=w*delta
    }
  }
  const w=frameWeight(p.bodyFrame)
  if(!w)return
  const d=g.morphAttributes.position?.find(v=>v.name==='bodyFrame'),v=new Vector3()
  for(let i=0;i<src.count;i++){
    if(d)v.fromBufferAttribute(d,i)
    else frameOffset(src.getX(i),src.getY(i),src.getZ(i),v)
    for(let j=0;j<3;j++)cut[i*4+j]+=w*Math.fround(v.getComponent(j))
  }
}

/** One crop and one set of relative morphs per body pool. Only four
 * weights belong to a resident. No per-pose geometry allocations. */
export function torso(source:BufferGeometry){
  const geometry=prepareBody(source)
  geometry.setDrawRange(0,neckline(geometry).count)
  const pos=geometry.getAttribute('position'),normal=geometry.getAttribute('normal')
  const positions:BufferAttribute[]=[],normals:BufferAttribute[]=[]
  const n=new Vector3(),gradient=new Vector3(),a=new Vector3(),b=new Vector3()
  for(const {key,axis,offset} of shapes){
    const d=new BufferAttribute(new Float32Array(3*pos.count),3)
    const dn=new BufferAttribute(new Float32Array(3*pos.count),3)
    d.name=dn.name=key
    for(let i=0;i<pos.count;i++){
      const y=pos.getY(i)
      if(y<=1.11||y>=1.48)continue
      const x=pos.getX(i),z=pos.getZ(i),value=offset(x,y,z)
      if(!value)continue
      d.setComponent(i,axis,value)
      // For F(v) = v + e_axis d(v), the inverse-transpose is a single
      // rank-one correction. Fit both signs about the original normal to
      // preserve smoothing across UV islands and exact neutral shading.
      const h=.0005
      gradient.set(offset(x+h,y,z)-offset(x-h,y,z),offset(x,y+h,z)-offset(x,y-h,z),
        offset(x,y,z+h)-offset(x,y,z-h)).multiplyScalar(.5/h)
      n.fromBufferAttribute(normal,i).normalize()
      const k=gradient.getComponent(axis),u=n.getComponent(axis)
      a.copy(n).addScaledVector(gradient,-u/(1+k)).normalize()
      b.copy(n).addScaledVector(gradient,u/(1-k)).normalize()
      a.sub(b).multiplyScalar(.5)
      dn.setXYZ(i,a.x,a.y,a.z)
    }
    positions.push(d)
    normals.push(dn)
  }
  const [body,bodyNormal]=frameMorph(geometry)
  positions.push(body)
  normals.push(bodyNormal)
  geometry.morphTargetsRelative=true
  geometry.morphAttributes.position=positions
  geometry.morphAttributes.normal=normals
  let disposed=false
  return {
    geometry,
    fit(skin:SkinnedMesh,p?:Fit){
      const next=p?geometry:source
      if(skin.geometry!==next||p&&!skin.morphTargetInfluences){
        skin.geometry=next
        skin.morphTargetDictionary=undefined
        skin.morphTargetInfluences=undefined
        skin.updateMorphTargets()
      }
      if(p){
        for(let i=0;i<shapes.length;i++)skin.morphTargetInfluences![i]=amount(p,shapes[i].key)
        skin.morphTargetInfluences![shapes.length]=frameWeight(p.bodyFrame)
      }
    },
    dispose(){
      if(!disposed)geometry.dispose()
      disposed=true
    }
  }
}
