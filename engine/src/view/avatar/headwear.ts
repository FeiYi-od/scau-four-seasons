// SPDX-License-Identifier: MIT
import {BufferAttribute,Matrix4,Mesh,MeshStandardMaterial,Vector3,type BufferGeometry,type Object3D} from 'three'
import {coversCrown,headColour,tints,type HeadStyle,type Headwear,type HeadColor} from '../../systems/garments'
import {clamp} from '../../kernel/math'
import {Tailor,type Point,type Seam} from './geometry'
import {eyeCut} from './retarget'

const tau=Math.PI*2,hex=(s:string)=>parseInt(s.slice(1),16)
const fastener=0xc49552
const thread=0xffedc8
const crownTop=.21
type Size={x:number;y:number;z:number;sy:number}
function fit(hair?:Mesh):Size{
  // The crown stays at the same height on an edited player. Use the actual
  // distance to the eye plane. Scale around that landmark, not the neck.
  if(!hair)return {x:1.025,y:0,z:-.015,sy:1}
  const sy=clamp((crownTop-hair.position.y)/.108,.78,1.27)
  return {x:.14+.86*sy,y:crownTop*(1-sy),z:hair.position.z+.05,sy}
}
const rim=(c:number)=>.111+Math.max(c,0)*.043+Math.min(c,0)*.024

/** Independent of the helmet morph. All fitted hats use the same inner
 * profile; a change of colour or a cap swap never regenerates a haircut. */
export function crownLiner(hair:Mesh){
  const g=hair.geometry,points=g.getAttribute('position')
  const delta=new BufferAttribute(new Float32Array(points.count*3),3)
  const size=fit(hair),current=new Vector3(),p=new Vector3()
  hair.updateMatrix()
  const local=hair.matrix.clone().invert()
  for(let i=0;i<points.count;i++){
    current.fromBufferAttribute(points,i)
    p.copy(current).applyMatrix4(hair.matrix)
    p.set(p.x/size.x,(p.y-size.y)/size.sy,(p.z-size.z)/size.x-.009)
    const c=-p.z/(Math.hypot(p.x,p.z)||1)
    const bottom=rim(c)
    // Fan long locks out gradually at the nape. A short blend creates
    // a hard horizontal shelf on the side of a bob or a thick ponytail.
    const fall=.113-.058*Math.max(c,0)
    if(p.y<bottom-fall)continue
    let t=clamp((p.y-bottom+fall)/(fall-.003))
    t=t*t*(3-2*t)
    const height=Math.min(.213,p.y)
    const h=clamp((height-.143)/.08)
    const room=Math.sqrt(1-h*h)/Math.hypot(p.x/.085,p.z/.101)
    const keep=1-t*(1-Math.min(1,room))
    p.set(p.x*keep*size.x,height*size.sy+size.y,(p.z*keep+.009)*size.x+size.z)
    p.applyMatrix4(local).sub(current)
    delta.setXYZ(i,p.x,p.y,p.z)
  }
  return delta
}

function sewHat(m:Tailor,kind:Headwear,ink:number,deep:number,light:number){
  const bucket=kind==='bucket',knit=kind==='beanie'
  const rows:Seam[]=bucket?
    [[.111,.103,.12,.009],[.114,.105,.123,.009],[.127,.104,.12,.009],
      [.165,.1,.119,.009],[.205,.094,.109,.009],[.225,.084,.094,.009],[.231,.078,.09,.009]]:
    [[.111,.095,.114,.009],[.114,.098,.118,.009],[.129,.099,.119,.009],
      [.158,.098,.117,.009],[.18,.093,.111,.009],[.2,.082,.098,.009],
      [.218,.061,.079,.009],[.231,.035,.051,.009],[knit?.238:.235,.011,.014,.009]]
  const seams:Point[][]=Array.from({length:6},()=>[])
  m.loft(rows,(i,t)=>i<1||bucket&&i===1?deep:knit&&Math.round(t*80/tau)%2===1?deep:ink,
    knit?80:48,1,(p,i,t)=>{
      const c=Math.cos(t)
      const drop=(rim(c)-.111)*clamp((.202-p.y)/.073)
      p.y+=drop
      if(knit){
        const rib=1+.009*Math.cos(40*t)
        p.x*=rib;p.z=.009+(p.z-.009)*rib
        p.y+=.004;p.z+=.017*clamp((p.y-.194)/.052)
      }
      if(!knit&&!bucket&&Math.round(t*48/tau)%8===4){
        const line=seams[Math.floor(t*6/tau)]
        line.push([p.x*1.006,p.y+.0006,p.z*1.007])
      }
    })
  if(bucket){
    // Concentric seams follow the turned-down brim. Lift its front edge
    // clear of the eyes, even when the head is pitched down.
    const edge=(rad:number,t:number,side:number):Point=>{
      const c=Math.cos(t)
      return [Math.sin(t)*(.1+.044*rad),rim(c)+.01-.026*rad+side+.003*rad*Math.sin(3*t),.009-c*(.118+.048*rad)]
    }
    const fabric=[0,.46,.92,1,.98,.46,0]
    m.loft(fabric.map(()=>[0,1,1]),i=>i<3?deep:ink,56,1,(p,i,t)=>p.set(...edge(fabric[i],t,i>3?.004:0)))
    for(const a of [.44,.84])m.cord(Array.from({length:49},(_,n)=>edge(a,n*tau/48,.0046)),.00058,deep,4)
    for(const side of [-1,1]){
      for(const z of [-.005,.011]){
        m.oval([side*.099,.173,z],[.002,.0037,.0037],fastener,8,4)
        m.oval([side*.1007,.173,z],[.0013,.0021,.0021],deep,6,4)
      }
    }
    m.block([.004,.181,-.1105],[.036,.016,.003],light,.001)
    m.block([0,.181,-.1125],[.019,.002,.001],deep,.0003)
  }else if(knit){
    m.loft([[.108,.098,.117,.009],[.11,.103,.124,.009],[.14,.103,.124,.009],[.145,.101,.121,.009]],
      (i,t)=>i===0||Math.round(t*80/tau)%2?deep:ink,80,1,(p,i,t)=>{p.y+=rim(Math.cos(t))-.111-.008*i/3})
    m.block([0,.162,-.115],[.022,.02,.002],light,.001)
    m.cord([[-.006,.158,-.1165],[0,.167,-.1165],[.006,.158,-.1165]],.0015,deep,5)
  }else{
    for(const line of seams)m.cord(line,.00091,deep,5)
    m.oval([0,.235,.009],[.008,.004,.008],deep,10,5)
    m.loft([[.149,.084,.052,-.128],[.151,.086,.055,-.128],[.154,.086,.055,-.128],
      [.156,.084,.053,-.128]],i=>i===1?deep:ink,44,.73,p=>{
        p.y-=.021*(p.x/.086)**2-.11*(p.z+.132)
      })
    // An embroidered W, raised just above the curved centre panel.
    m.cord([[-.018,.199,-.097],[-.009,.173,-.111],[0,.187,-.108],[.009,.173,-.111],[.018,.199,-.097]],.00275,light,7)
    for(const side of [-1,1])m.oval([side*.093,.175,.013],[.002,.003,.003],deep,8,4)
  }
}

function hairpin(m:Tailor,kind:Headwear,ink:number,deep:number,light:number){
  if(kind==='clip'){
    for(const i of [-1,1]){
      const y=i*.006
      m.block([0,y,.001],[.051,.0071,.005],fastener,.0018)
      m.block([0,y,.0035],[.045,.0057,.003],i>0?ink:light,.0014)
      m.oval([i*.02,y,.005],[.0025,.0025,.0015],thread,8,4)
    }
  }else if(kind==='bow'){
    for(const d of [-1,1]){
      m.loft([[-.012,.013,.004,.002,d*.024],[0,.015,.008,.006,d*.021],[.016,.014,.005,.005,d*.024]],
        i=>i===0?deep:ink,16,.61,(p)=>{p.y*=.37+Math.abs(p.x)*18})
      m.cord([[d*.024,.001,.013],[d*.006,0,.009],[0,0,.006]],.0012,deep,5)
      m.cord([[0,0,.004],[d*.013,-.014,.005],[d*.019,-.031,.002]],[.005,.006,.0048],ink,6)
    }
    m.block([0,0,.01],[.014,.017,.016],deep,.003)
  }else{
    // Five curved petals and three short stamens.
    for(let i=0;i<5;i++){
      const theta=i*tau/5,c=Math.cos(theta),s=Math.sin(theta)
      m.loft([[0,.003,.001],[.011,.009,.003],[.019,.009,.003],[.025,.0035,.001]],
        n=>n===0?deep:n===3?light:ink,12,1,p=>{
          const x=p.x,y=p.y;p.set(x*c-y*s,x*s+y*c,.004+p.z+y*.14)
        })
    }
    for(let i=-1;i<=1;i++)m.oval([i*.004,.002-Math.abs(i)*.002,.011],[.0028,.0027,.0025],fastener,8,5)
  }
}

/** Find a supporting lock near the temple. The geometry is sampled only on
 * a haircut change, in head coordinates (before its animated transform). */
function anchor(hair:Mesh|undefined,body:BufferGeometry,y:number,scale:number,sign:1|-1){
  const pts=(hair?.geometry??body).getAttribute('position')
  const p=new Vector3(),best=new Vector3(.084*sign,y,-.052)
  const out=new Vector3(.79*sign,0,-.613).normalize()
  hair?.updateMatrix()
  let score=-Infinity
  for(let i=0;i<pts.count;i++){
    p.fromBufferAttribute(pts,i)
    if(hair)p.applyMatrix4(hair.matrix)
    else{p.y-=1.55;p.z-=.01}
    if(sign*p.x<.031||Math.abs(p.y-y)>.027*scale)continue
    const along=p.dot(out),side=.613*sign*p.x+.79*(p.z-.009)
    // Penalise high buns and distant tails, which are not attachment sites.
    const rank=Math.min(.136*scale,along)-1.4*Math.abs(p.y-y)-1.35*Math.abs(side)
    if(rank>score){best.copy(p);score=rank}
  }
  return {at:best.addScaledVector(out,.001),out}
}

export function headSlot(parent:Object3D,body:BufferGeometry){
  let mesh:Mesh|undefined,cut:ReturnType<typeof eyeCut>|undefined
  let last:Headwear|undefined,tone:HeadColor|undefined,source:Mesh|undefined
  let side:1|-1=1
  const fabric=new MeshStandardMaterial({vertexColors:true,roughness:.83})
  const clear=()=>{mesh?.removeFromParent();mesh?.geometry.dispose();mesh=undefined;cut=undefined}
  function fitItem(hair?:Mesh){
    source=hair
    if(!mesh||!last)return
    const size=fit(hair)
    mesh.scale.set(size.x,size.sy,size.x)
    if(coversCrown(last)){
      mesh.position.set(0,size.y,size.z)
      mesh.quaternion.identity()
    }else{
      const {at,out}=anchor(hair,body,size.y+.143*size.sy,size.x,side)
      mesh.position.copy(at)
      mesh.quaternion.setFromUnitVectors(new Vector3(0,0,1),out)
      mesh.rotateZ(side*(last==='clip'?-.26:.12))
    }
  }
  return {
    set(p:HeadStyle){
      const colour=headColour(p)
      const previous=side
      side=p.pinSide==='left'?-1:1
      if(p.headwear===last&&colour===tone){
        if(previous!==side)fitItem(source)
        return
      }
      last=p.headwear;tone=colour;clear()
      if(!last||last==='auto'||last==='none')return
      const sw=tints[colour],m=new Tailor()
      const draw=coversCrown(last)?sewHat:hairpin
      draw(m,last,hex(sw.base),hex(sw.deep),hex(sw.thread))
      mesh=new Mesh(m.build(),fabric)
      mesh.name='headwear.'+last;mesh.frustumCulled=false
      mesh.castShadow=mesh.receiveShadow=true
      parent.add(mesh);cut=eyeCut(mesh);fitItem(source)
    },
    fit(hair?:Mesh){if(source!==hair)fitItem(hair)},
    get explicit(){return !!last&&last!=='auto'},
    get tucked(){return coversCrown(last)},
    view(first:boolean,covered:boolean){
      if(!mesh)return
      mesh.visible=!covered
      cut?.(first)
    },
    dispose(){clear();source=undefined;fabric.dispose()}
  }
}
