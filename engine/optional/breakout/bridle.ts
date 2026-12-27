// SPDX-License-Identifier: MIT
import type {Group,Vector3} from 'three'
import type {FieldArt} from './air'

type Strand='cord'|'brake'|'load'|'pilot'

/** A flat tape seen edge-on needs a minimum projected width. Build one
 * dynamic strip for all the hero lines, feathering the edges in the
 * fragment shader. Other players use a much cheaper static line mesh. */
export function suspension(art:FieldArt,root:Group){
  const T=art.T,geometry=art.keep(new T.BufferGeometry())
  // 2 risers × (3 rows × 7 segments + 5 brake segments) + drogue cord.
  const limit=54*4*4
  const points=new T.BufferAttribute(new Float32Array(limit*3),3)
  const opposite=new T.BufferAttribute(new Float32Array(limit*3),3)
  const width=new T.BufferAttribute(new Float32Array(limit),1)
  const dye=new T.BufferAttribute(new Float32Array(limit*4),4)
  geometry.setAttribute('position',points)
  geometry.setAttribute('other',opposite)
  geometry.setAttribute('across',width)
  geometry.setAttribute('dye',dye)
  const indices=[]
  for(let i=0;i<limit;i+=4)indices.push(i,i+1,i+2,i+2,i+1,i+3)
  geometry.setIndex(indices)
  const alpha={value:1}
  const material=art.keep(new T.ShaderMaterial({
    uniforms:{alpha},side:T.DoubleSide,transparent:true,depthWrite:false,forceSinglePass:true,
    vertexShader:`
      attribute vec3 other;
      attribute vec4 dye;
      attribute float across;
      varying float edge;
      varying vec3 shade;
      void main(){
        vec4 anchor=modelViewMatrix*vec4(position,1.);
        vec4 end=modelViewMatrix*vec4(other,1.);
        vec2 ray=anchor.xy*end.z-end.xy*anchor.z;
        float side=sign(across);
        float radius=max(abs(across),-anchor.z*.00138);
        anchor.xy+=vec2(-ray.y,ray.x)/max(length(ray),1.e-6)*side*radius;
        gl_Position=projectionMatrix*anchor;
        edge=dye.w;
        shade=dye.xyz;
      }`,
    fragmentShader:`
      varying float edge;
      varying vec3 shade;
      uniform float alpha;
      void main(){
        float f=abs(edge);
        float a=(1.-smoothstep(.18,1.,f))*alpha;
        gl_FragColor=vec4(shade*(1.-.67*smoothstep(.16,.66,f)),a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  }))
  const tape=new T.Mesh(geometry,material)
  tape.frustumCulled=false
  root.add(tape)
  const A=new T.Vector3(),B=new T.Vector3()
  let cursor=0
  function node(a:Vector3,b:Vector3,side:number,kind:Strand){
    points.setXYZ(cursor,a.x,a.y,a.z)
    opposite.setXYZ(cursor,b.x,b.y,b.z)
    width.setX(cursor,side*(kind==='load'?.019:kind==='cord'?.009:kind==='brake'?.0055:.015))
    if(kind==='brake')dye.setXYZ(cursor,1,.394,.042)
    else if(kind==='pilot')dye.setXYZ(cursor,.86,.76,.53)
    else if(kind==='load')dye.setXYZ(cursor,.022,.035,.058)
    else dye.setXYZ(cursor,.084,.1,.112)
    dye.setW(cursor,cursor%2?1:-1)
    cursor++
  }
  function line(a:Vector3,b:Vector3,kind:Strand,slack:number){
    const count=slack>.009?4:1
    A.copy(a)
    for(let i=1;i<=count;i++){
      const t=i/count,bow=4*t*(1-t)*slack
      B.copy(a).lerp(b,t)
      B.z+=bow
      B.y-=.53*bow
      // Reversing the segment reverses its view-space normal. Keep the
      // two rails parallel and the alpha interpolation in the same order.
      node(A,B,-1,kind);node(A,B,1,kind)
      node(B,A,1,kind);node(B,A,-1,kind)
      A.copy(B)
    }
  }
  return {
    line,
    end(opacity:number){
      geometry.setDrawRange(0,cursor/4*6)
      points.needsUpdate=opposite.needsUpdate=width.needsUpdate=dye.needsUpdate=true
      tape.visible=!!cursor&&opacity>0
      alpha.value=opacity
      cursor=0
    }
  }
}

// Vented pilot chute, packed at the shoulder blades. The bridle stretches
// first. Once the ram-air cells take the load the little canopy folds.
export function extractor(art:FieldArt,root:Group){
  const T=art.T,shape=art.keep(new T.BufferGeometry())
  const points:number[]=[],color:number[]=[],indices:number[]=[]
  for(let j=0;j<=5;j++)for(let i=0;i<=32;i++){
    const a=i*Math.PI/16,r=j/5
    const puff=Math.sin(i*Math.PI/4)**2
    const x=(.052+r*.398)*(1+puff*.048)
    points.push(x*Math.cos(a),.255*(1-r*r)+.025*puff-r*r*.031*(1-puff),x*Math.sin(a))
    const shade=.85+.15*puff
    if(j===5||i>=13&&i<=19)color.push(.96*shade,.27*shade,.062*shade)
    else color.push(.99*shade,.92*shade,.76*shade)
    if(i&&j){
      const v=j*33+i
      indices.push(v-34,v-33,v,v-34,v,v-1)
    }
  }
  shape.setIndex(indices)
  shape.setAttribute('position',new T.Float32BufferAttribute(points,3))
  shape.setAttribute('color',new T.Float32BufferAttribute(color,3))
  shape.computeVertexNormals()
  const fabric=art.keep(new T.MeshStandardMaterial({vertexColors:true,roughness:.91,side:T.DoubleSide}))
  const crown=new T.Mesh(shape,fabric)
  const lines:number[]=[]
  for(let i=0;i<8;i++){
    const angle=i*Math.PI/4
    lines.push(.449*Math.cos(angle),-.03,.449*Math.sin(angle),0,-.56,0)
  }
  const cords=art.keep(new T.BufferGeometry())
  cords.setAttribute('position',new T.Float32BufferAttribute(lines,3))
  crown.add(new T.LineSegments(cords,art.keep(new T.LineBasicMaterial({color:0x644733}))))
  crown.visible=false;root.add(crown)
  const pull=new T.Vector3()
  return function place(origin:Vector3,stretch:number,retract:number,time:number){
    crown.visible=stretch>.005&&retract<.995
    if(!crown.visible)return
    const tension=stretch*(1-retract)
    crown.position.copy(origin)
    crown.position.y+=1.16*tension
    crown.position.z+=tension*(.51+.07*Math.sin(time*13))
    crown.position.x+=tension*(.29+.19*Math.sin(time*8))
    crown.rotation.set(.45+.1*Math.sin(time*9),time*.87,.07*Math.cos(time*12),'ZXY')
    crown.scale.set(.74*tension*(1-.91*retract),.8*tension,.74*tension*(1-.84*retract))
    return pull.set(0,-.56*crown.scale.y,0).applyQuaternion(crown.quaternion).add(crown.position)
  }
}
