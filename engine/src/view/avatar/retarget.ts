// SPDX-License-Identifier: MIT
import {Bone,Box3,BufferGeometry,Float32BufferAttribute,Group,Matrix4,Mesh,Object3D,Quaternion,
  Skeleton,SkinnedMesh,Uint8BufferAttribute,Vector3} from 'three'
import type {GLTF} from 'three/examples/jsm/loaders/GLTFLoader.js'
import {SourceRig} from './sourceRig'
import {fitBiped} from './autoRig'
import {checkWardrobe} from './wardrobe'
import {portrait} from './portrait'
import {campusPalms} from './palms'
import {fitHipSkin,fitPelvis} from './hipSkin'
import {fitTrouserKnees} from './trouserSkin'
import {trouserVolume} from './trouserVolume'
import {reflectionPose} from '../reflection'
import {expressions,transformMorphs} from './expressions'
import type {prepareMorphs} from './morphBudget'
import {parts,type Part} from './model'
import {anatomy,type BodyRig,type ModelAdapter} from './identity'

/** Map known anatomical pivots, not helper/twist bones. Helpers follow
 * their closest named ancestor until a more specific pivot is found. */
function role(label:string):Part|undefined{
  const id=label.toLowerCase().replace(/[^a-z0-9]/g,'').replace(/^.*mixamorig\d*|^jbip|^bip0*1/,'')
  const known=parts.find(k=>k.toLowerCase()===id)
  if(known&&known!=='phone'&&known!=='helmet')return known
  // Blender's upper_arm.L and forearm.R lose their separators on
  // import. Match anatomical stems only, never twist / IK helpers.
  const sided=/^(upperarm|forearm|lowerarm|clavicle|upperleg|upleg|lowerleg|calf|ankle)([lr])$/.exec(id)
  if(sided)return role(sided[2]+sided[1])
  if(/^(hips|pelvis)$/.test(id))return 'hip'
  if(/^(chest|upperchest|spine[123])$/.test(id))return 'thorax'
  if(id==='cneck'||id==='chead'||id==='chips'||id==='cspine'||id==='cchest'||id==='cupperchest')return role(id.slice(1))
  const side=/^left|^l(?!eg)|left$/.test(id)?'L':/^right|^r|right$/.test(id)?'R':undefined
  if(!side)return
  const segment=id.replace(/^left|^right|left$|right$|^[lr]/g,'')
  if(/^(arm|upperarm)$/.test(segment))return 'arm'+side as Part
  if(/^(forearm|lowerarm)$/.test(segment))return 'sleeve'+side as Part
  if(/^(hand|wrist)$/.test(segment))return 'hand'+side as Part
  if(/^(upleg|upperleg|thigh)$/.test(segment))return 'thigh'+side as Part
  if(/^(leg|lowerleg|calf|shin)$/.test(segment))return 'shin'+side as Part
  if(/^(foot|ankle)$/.test(segment))return 'foot'+side as Part
  if(/^(shoulder|clavicle)$/.test(segment))return 'thorax'
}

function joints(file:GLTF){
  const extensions=file.parser.json.extensions
  const tagged=new Map<number,string>()
  for(const b of extensions?.VRM?.humanoid?.humanBones??[])tagged.set(b.node,b.bone)
  const human=extensions?.VRMC_vrm?.humanoid?.humanBones??{}
  for(const name of Object.keys(human))tagged.set(human[name].node,name)
  const mapping=new Map<Object3D,Part>(),byPart=new Map<Part,Object3D>()
  file.scene.traverse(b=>{
    const index=file.parser.associations.get(b)?.nodes
    const annotation=index===undefined?undefined:tagged.get(index)
    if(!(b instanceof Bone)&&!annotation)return
    const part=role(annotation??b.name)
    if(!part)return
    mapping.set(b,part)
    const prev=byPart.get(part)
    // Never use a clavicle as the trunk's bind pivot.
    if(!prev||part==='thorax'&&/chest|spine[123]|thorax/i.test(annotation??b.name))byPart.set(part,b)
  })
  function nearest(b:Object3D|null):Part|undefined{
    while(b){const key=mapping.get(b);if(key)return key;b=b.parent}
  }
  return {byPart,nearest}
}

/** A T-pose's horizontal arm must become an IK segment along local -Y.
 * Its longitudinal scale fits the solver length, while its cross-section
 * stays in the artist's units. Do not assume a particular bone roll. */
function inverseBind(points:Map<Part,Vector3>,part:Part,campus=false){
  const at=points.get(part)??points.get('hip')!
  const q=new Quaternion(),scale=new Vector3(1,1,1)
  const segment=(a:Part,b:Part,len?:number,up=false)=>{
    const start=points.get(a),end=points.get(b)
    if(!start||!end)return
    const dir=end.clone().sub(start),length=dir.length()
    if(length<.001)return
    q.setFromUnitVectors(new Vector3(0,up?1:-1,0),dir.normalize())
    if(len)scale.y=length/len
  }
  if(part==='spine')segment('spine','thorax',anatomy.thorax,true)
  if(part==='thorax')segment('thorax','neck',anatomy.neck-anatomy.thorax,true)
  if(part==='neck')segment('neck','head',anatomy.head-anatomy.neck,true)
  for(const k of ['L','R'] as const){
    if(part==='arm'+k||part==='shoulder'+k)segment('arm'+k as Part,'sleeve'+k as Part,anatomy.arm)
    if(part==='sleeve'+k||part==='wrist'+k||part==='elbow'+k||part==='hand'+k||part==='fingers'+k||part==='tips'+k)
      segment('sleeve'+k as Part,'hand'+k as Part,part==='sleeve'+k?anatomy.sleeve:undefined)
    if(campus&&(part==='hand'+k||part==='fingers'+k||part==='tips'+k)){
      // The reference palms face the camera. Our relaxed palms point
      // towards the thighs, and a greeting rotates them back outwards.
      const sign=k==='R'?1:-1
      q.multiply(new Quaternion().setFromAxisAngle(new Vector3(0,1,0),-sign*1.16))
    }
    if(part==='thigh'+k)segment('thigh'+k as Part,'shin'+k as Part,anatomy.thigh)
    if(part==='shin'+k||part==='knee'+k)segment('shin'+k as Part,'foot'+k as Part,anatomy.shin)
    if(part==='foot'+k&&at.y>.005)scale.y=at.y/anatomy.ankle
  }
  return new Matrix4().compose(at,q,scale).invert()
}

const ids=Object.fromEntries(parts.map((p,i)=>[p,i])) as Record<Part,number>
function weights(source:Mesh,g:BufferGeometry,nearest:(b:Object3D|null)=>Part|undefined){
  const fallback=ids[nearest(source)??'hip']
  const indices=g.getAttribute('skinIndex'),values=g.getAttribute('skinWeight')
  const names=source instanceof SkinnedMesh?source.skeleton.bones.map(b=>ids[nearest(b)??'hip']):null
  const n=g.getAttribute('position').count,joints=new Uint8Array(n*4),weights=new Float32Array(n*4)
  const covered=new Uint8Array(n)
  for(let i=0;i<n;i++){
    let total=0,blind=0
    if(names&&indices&&values)for(let j=0;j<4;j++){
      const w=values.getComponent(i,j)
      if(!Number.isFinite(w)||w<=0)continue
      const index=names[indices.getComponent(i,j)]??fallback
      joints[4*i+j]=index;weights[4*i+j]=w
      total+=w
      if(index===ids.head||index===ids.neck)blind+=w
    }
    if(total>0)for(let j=0;j<4;j++)weights[4*i+j]/=total
    else{
      joints[4*i]=fallback;weights[4*i]=1
      blind=Number(fallback===ids.head||fallback===ids.neck)
      total=1
    }
    covered[i]=Number(blind>=total*.1)
  }
  g.setAttribute('skinIndex',new Uint8BufferAttribute(joints,4))
  g.setAttribute('skinWeight',new Float32BufferAttribute(weights,4))
  return covered
}

/** Only the eye camera omits head triangles. Shadow and mirror passes
 * still see a complete model. Rigid imports have no safe eye socket. */
export function eyeCut(mesh:Mesh,covered?:Uint8Array){
  const g=mesh.geometry,src=g.index,n=src?.count??g.getAttribute('position').count
  const front:number[]=[],back:number[]=[]
  if(covered){
    for(let i=0;i<n;i+=3){
      const a=src?.getX(i)??i,b=src?.getX(i+1)??i+1,c=src?.getX(i+2)??i+2
      const out=covered[a]||covered[b]||covered[c]?back:front
      out.push(a,b,c)
    }
    g.setIndex(front.concat(back))
  }
  let count=n
  mesh.onBeforeShadow=()=>g.setDrawRange(0,n)
  mesh.onAfterShadow=()=>g.setDrawRange(0,count)
  reflectionPose(mesh,()=>{
    g.setDrawRange(0,n)
    return ()=>g.setDrawRange(0,count)
  })
  return (first:boolean)=>{count=first?front.length:n;g.setDrawRange(0,count)}
}

export function adapt(file:GLTF,plan:ReturnType<typeof prepareMorphs>,automatic=false):ModelAdapter{
  file.scene.updateMatrixWorld(true)
  const input:Mesh[]=[],bounds=new Box3()
  const pt=new Vector3()
  file.scene.traverse(o=>{
    if(!(o instanceof Mesh))return
    const pos=o.geometry.getAttribute('position')
    for(let j=0;j<pos.count;j++)bounds.expandByPoint(pt.fromBufferAttribute(pos,j).applyMatrix4(o.matrixWorld))
    input.push(o)
  })
  const appearance=checkWardrobe(file.parser.json.asset?.extras?.wushan)
  const layer=appearance?.part==='outer'
  const measured=bounds.max.y-bounds.min.y
  const height=appearance&&(layer||Math.abs(measured-appearance.height)<1e-5)?appearance.height:measured
  if(!input.length||height<1e-6||!Number.isFinite(bounds.getSize(pt).length()))throw Error('模型缺少有高度的有效网格')
  const {byPart,nearest}=joints(file)
  const tracks=input.some(o=>o instanceof SkinnedMesh&&o.geometry.hasAttribute('skinWeight'))
    &&byPart.has('hip')&&byPart.has('head')&&['arm','thigh'].some(p=>byPart.has(p+'L' as Part)&&byPart.has(p+'R' as Part))
  const center=bounds.getCenter(new Vector3())
  let yaw=0
  if(tracks){
    byPart.get('hip')!.getWorldPosition(center)
    const pair=byPart.has('armL')&&byPart.has('armR')?'arm':'thigh'
    const right=byPart.get(pair+'R' as Part)!.getWorldPosition(new Vector3())
    right.sub(byPart.get(pair+'L' as Part)!.getWorldPosition(pt))
    yaw=Math.atan2(right.z,right.x)
  }
  // Orient a humanoid using its actual left/right pivots, allowing both
  // +Z files and -Z files. A rigid model already faces local -Z.
  const frame=new Matrix4().makeRotationY(yaw).multiply(new Matrix4().makeScale(1.76/height,1.76/height,1.76/height))
    .multiply(new Matrix4().makeTranslation(-center.x,layer?0:-bounds.min.y,-center.z))
  const rigs:SourceRig[]=[]
  const campus=file.parser.json.asset?.extras?.wushan?.fit==='campus-a1'
  const shared=automatic&&!tracks&&!appearance&&!byPart.size?fitBiped(input,frame):undefined
  let skeleton:Skeleton|undefined,live:BodyRig|undefined,pelvis:Vector3|undefined
  if(tracks){
    const points=new Map<Part,Vector3>()
    for(const [k,b] of byPart)points.set(k,b.getWorldPosition(new Vector3()).applyMatrix4(frame))
    const hip=points.get('hip')!,head=points.get('head')!
    points.set('spine',hip)
    if(!points.has('thorax'))points.set('thorax',hip.clone().lerp(head,.39))
    if(!points.has('neck'))points.set('neck',hip.clone().lerp(head,.855))
    if(campus){
      // Multiple spine bones are collapsed onto a single driver. Its
      // origin is the base of the rib cage, not the last clavicle.
      points.set('hip',new Vector3(0,.90,.02))
      points.set('spine',new Vector3(0,.90,.02))
      points.set('thorax',new Vector3(0,1.154,.02))
      points.set('neck',new Vector3(0,1.456,.021))
      points.set('head',new Vector3(0,1.55,.008))
      if(appearance)pelvis=fitPelvis(points)
      for(const k of ['L','R'] as const){
        const arm=points.get(`arm${k}`),hand=points.get(`hand${k}`)
        if(arm)arm.y=anatomy.hip+anatomy.spine
        if(hand)hand.y-=.015
      }
    }
    skeleton=new Skeleton(parts.map(()=>new Bone()),parts.map(part=>inverseBind(points,part,campus)))
  }
  if(shared)skeleton=new Skeleton(parts.map(()=>new Bone()),parts.map(part=>inverseBind(shared.points,part)))
  const root=new Group(),cuts:((first:boolean)=>void)[]=[]
  root.name='local-avatar'
  const face=expressions(file,plan.face,plan.retained)
  const geometries:BufferGeometry[]=[]
  const fabric:ReturnType<typeof trouserVolume>[]=[]
  const eyes:Array<NonNullable<ReturnType<typeof portrait>>>=[]
  const retire:Array<()=>void>=[]
  for(const source of input){
    const g=source.geometry.clone()
    geometries.push(g)
    const transform=new Matrix4().multiplyMatrices(frame,source.matrixWorld)
    transformMorphs(source.geometry,g,transform)
    g.applyMatrix4(transform)
    if(!g.hasAttribute('normal'))g.computeVertexNormals()
    let mesh:Mesh
    if(skeleton){
      const native=automatic&&tracks&&!campus&&!appearance&&source instanceof SkinnedMesh&&g.hasAttribute('skinWeight')?
        new SourceRig(source,g,transform,nearest,skeleton.boneInverses):undefined
      if(native)rigs.push(native)
      const covered=native?.coverage??shared?.weights(g)??weights(source,g,nearest)
      if(pelvis&&(source.name==='lower'||source.name==='outer'))fitHipSkin(g,pelvis)
      if(pelvis&&source.name==='lower')fitTrouserKnees(g,skeleton.boneInverses)
      const skinned=new SkinnedMesh(g,source.material)
      skinned.bind(native?.skin??skeleton,new Matrix4())
      // Allow a little more calf volume for the looser campus garments.
      if(pelvis&&(source.name==='lower'||source.name==='outer')&&!source.morphTargetInfluences?.length)
        fabric.push(trouserVolume(skinned,source.name==='lower'?.036:0))
      if(appearance?.part==='body'&&source.name==='head'&&!Array.isArray(skinned.material)){
        // The body atlas is shared. Inject the eye pass on the head only.
        const material=skinned.material.clone()
        skinned.material=material
        const gaze=portrait(skinned,appearance.actor)
        if(gaze)eyes.push(gaze)
        retire.push(()=>material.dispose())
      }
      // A fitted collar follows the neck and shoulders. Weight is not a
      // visibility mask for these separate garments. Keep their original
      // index order, including in shadows, mirrors and first-person swaps.
      if(appearance&&source.name==='head')cuts.push(eyeCut(skinned))
      else if(!appearance||!['outer','lower','handL','handR','hand.L','hand.R'].includes(source.name))
        cuts.push(eyeCut(skinned,covered))
      campusPalms(skinned,appearance,source.name)
      mesh=skinned
    }else{
      g.deleteAttribute('skinIndex');g.deleteAttribute('skinWeight')
      mesh=new Mesh(g,source.material)
      cuts.push(eyeCut(mesh))
    }
    face.bind(source,mesh)
    mesh.name=source.name;mesh.castShadow=mesh.receiveShadow=true;mesh.frustumCulled=false
    root.add(mesh)
  }
  for(const armature of rigs)root.add(armature)
  const label=tracks?(rigs.length?'原生骨架 · ':'人形骨骼 · ')+byPart.size+' 个关节':
    shared?'通用骨架 · 自动蒙皮':'静态模型 · 仅整体跟随'
  return {
    root,appearance,kind:skeleton?'skinned':'rigid',title:[label,...plan.warnings].join(' · '),
    warnings:plan.warnings,
    setExpression(state){face.setExpression(state);for(const eye of eyes)eye.setExpression(state)},
    update(rig,rim){
      if(!skeleton)return
      if(rig!==live){
        live=rig
        for(const armature of rigs)armature.driver=rig
        for(const [i,part] of parts.entries())skeleton.bones[i]=rig[part]
      }
      for(const pose of fabric)pose(rim)
    },
    firstPerson(yes){for(const cut of cuts)cut(yes)},
    dispose(){
      for(const eye of eyes)eye.dispose()
      for(const release of retire)release()
      for(const armature of rigs)armature.skin.dispose()
      skeleton?.dispose()
      for(const g of geometries)g.dispose()
    }
  }
}
