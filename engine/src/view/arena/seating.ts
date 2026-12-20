// SPDX-License-Identifier: MIT
import * as T from 'three'
import {registerInstanceDetail} from '../partitions'

/** The web export kept the upper contour of the moulding and the post.
 * Restore the missing 28 mm shell return, shoe, ribs and plaque to the
 * measured dimensions of the source Blender seat.* prototypes. */
export function chairGeometry(source:T.BufferGeometry){
  const p=source.getAttribute('position'),c=source.getAttribute('color')
  const edge:T.Vector3[]=[]
  const shell=new T.Color(0),iron=new T.Color(0)
  for(let i=0;i<p.count;i++){
    if(p.getY(i)<.38)iron.fromBufferAttribute(c,i)
    if(p.getX(i)<.15||p.getY(i)<.39)continue
    const v=new T.Vector3().fromBufferAttribute(p,i)
    if(!edge.some(t=>t.distanceToSquared(v)<1e-8))edge.push(v)
    shell.r=Math.max(shell.r,c.getX(i));shell.g=Math.max(shell.g,c.getY(i));shell.b=Math.max(shell.b,c.getZ(i))
  }
  edge.sort((a,b)=>b.z-a.z)
  if(edge.length!==7||Math.abs(edge[1].y-.438)>.002||Math.abs(edge[6].y-.826)>.002)return
  const positions:number[]=[],colors:number[]=[],indices:number[]=[]
  function add(x:number,y:number,z:number,rgb:T.Color,k=1){
    positions.push(x,y,z);colors.push(rgb.r*k,rgb.g*k,rgb.b*k)
  }
  function quad(a:number,b:number,c:number,d:number){
    indices.push(a,b,c,a,c,d)
  }
  // Form a continuous moulded section around both lips. Preserve the exact
  // GLB centreline and its highest point where the actor is supported.
  const rows=[...edge,...edge.slice().reverse().map(v=>v.clone().add(new T.Vector3(0,-.028,-.028)))]
  const width=[-1,-.965,-.75,-.42,0,.42,.75,.965,1],n=width.length
  for(const [j,v] of rows.entries()){
    const front=j<7,k=front?j:rows.length-1-j
    for(const u of width){
      const rise=(k===1||k===2?1:0)*u*u*.014
      const cup=(k>2?1:.18)*u*u*.021
      const lip=Math.abs(u)===1?.005:0
      add(u*v.x,v.y+rise-lip*(front?1:-1),v.z+cup-lip*(front?1:-1),shell,
        (front?1:.68)*(k===2?.83:1))
    }
    const base=j*n,next=(j+1)%rows.length*n
    for(let i=0;i<n-1;i++)quad(base+i,base+i+1,next+i+1,next+i)
  }
  for(const i of [0,n-1])for(let j=0;j<6;j++){
    const a=j*n+i,b=(rows.length-1-j)*n+i
    if(i)quad(a,b,b-n,a+n)
    else quad(a,a+n,b-n,b)
  }
  function append(g:T.BufferGeometry,tint:T.Color){
    const at=positions.length/3,xyz=g.getAttribute('position')
    for(let i=0;i<xyz.count;i++)add(xyz.getX(i),xyz.getY(i),xyz.getZ(i),tint)
    for(const i of g.index!.array)indices.push(at+i)
    g.dispose()
  }
  function box(x:number,y:number,z:number,w:number,h:number,d:number,tint:T.Color,tilt=0){
    append(new T.BoxGeometry(w,h,d).rotateX(tilt).translate(x,y,z),tint)
  }
  const steel=new T.Color(.25,.29,.31),rubber=new T.Color(.004,.006,.01)
  box(0,.19,0,.082,.38,.14,iron)
  box(0,.035,0,.24,.07,.25,iron)
  box(0,.375,-.03,.35,.06,.29,rubber)
  for(const x of [-.169,.169]){
    append(new T.CylinderGeometry(.018,.018,.266,8,1,true).rotateX(-.293).translate(x,.5,-.1935),iron)
    for(const z of [-.085,.085])
      append(new T.CylinderGeometry(.011,.013,.008,6).translate(x*.49,.074,z),steel)
  }
  // Porcelain insert and rivets. There are no seat numbers in the source.
  box(0,.779,-.215,.066,.036,.022,new T.Color(.79,.799,.753),-.22)
  for(const x of [-.025,.025])
    append(new T.CylinderGeometry(.003,.003,.003,6).rotateX(Math.PI/2).translate(x,.779,-.203),iron)
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  g.setIndex(indices)
  g.computeVertexNormals()
  return g
}

// The original porcelain tags were blank. Only print the virtual GLB index
// at reading distance. A 60 x 8 mask avoids external font and canvas state.
function tagFont(){
  const rows=[
    [14,17,17,17,17,17,14],[4,12,4,4,4,4,14],[14,17,1,2,4,8,31],[30,1,1,14,1,1,30],
    [2,6,10,18,31,2,2],[31,16,16,30,1,1,30],[6,8,16,30,17,17,14],[31,1,2,4,8,8,8],
    [14,17,17,14,17,17,14],[14,17,17,15,1,2,12]]
  const pixels=new Uint8Array(60*8)
  for(let n=0;n<10;n++)for(let j=0;j<7;j++)for(let i=0;i<5;i++)
    pixels[(6-j)*60+n*6+i]=rows[n][j]&(16>>i)?255:0
  const type=new T.DataTexture(pixels,60,8,T.RedFormat)
  type.minFilter=T.LinearMipmapLinearFilter;type.magFilter=T.LinearFilter
  type.generateMipmaps=true;type.needsUpdate=true
  return type
}

function blowMoulding(mat:T.MeshStandardMaterial,tag?:T.Texture){
  mat.roughness=.43
  mat.customProgramCacheKey=()=>tag?'arena-shell-indexed':'arena-shell'
  mat.onBeforeCompile=s=>{
    const varying='varying vec3 seatWorld; varying float seatCavity;\n'
    if(tag){
      s.uniforms.tagMask={value:tag}
      s.vertexShader='attribute uint sourceOrdinal; varying vec3 labelPoint;\n'+s.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        labelPoint=vec3(position.xy,float(sourceOrdinal));`)
      s.fragmentShader='uniform sampler2D tagMask; varying vec3 labelPoint;\n'+s.fragmentShader
    }
    s.vertexShader=varying+s.vertexShader.replace('#include <project_vertex>',`
      seatWorld=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz;
      seatCavity=.63+.37*smoothstep(.0,.48,position.y);
      seatCavity*=.96+.08*fract(dot(instanceMatrix[3].xz,vec2(3.272,1.735)));
      #include <project_vertex>`)
    s.fragmentShader=varying+s.fragmentShader.replace('#include <opaque_fragment>',`
      vec3 n=normalize((vec4(normal,0.)*viewMatrix).xyz);
      vec3 v=normalize(cameraPosition-seatWorld);
      vec3 litSide=normalize(vec3(150.,5.5,547.9)-seatWorld);
      float edge=1.-saturate(dot(n,v));
      float upright=saturate(n.y),face=saturate(dot(n,litSide));
      vec3 halfDir=normalize(v+normalize(vec3(.15,1.,.34)));
      float gloss=.054*pow(saturate(dot(n,halfDir)),23.)+.061*pow(edge,4.);
      // Plastic and mounting steel pick up indirect light from the bright
      // floor, even on the bank facing away from the outdoor sun.
      float incident=.33+.44*face+.21*upright;
      vec3 bounced=diffuseColor.rgb*incident+vec3(.80,.89,1.)*(.007*face+.012*upright+gloss);
      outgoingLight=(.53*outgoingLight+bounced)*seatCavity;
      ${tag?`
        if(diffuseColor.g>.72&&diffuseColor.b>.66){
          vec2 r=(labelPoint.xy-vec2(0.,.779))/vec2(.04,.016)+.5;
          float digit=mod(floor(labelPoint.z/pow(10.,3.-floor(r.x*4.))),10.);
          float ink=textureLod(tagMask,vec2((digit+fract(r.x*4.))*.1,r.y),0.).r;
          float mask=step(.0,min(min(r.x,1.-r.x),min(r.y,1.-r.y)));
          float d=distance(cameraPosition,seatWorld);
          vec3 porcelain=vec3(.53,.50,.44)*(1.-.94*mask*ink*(1.-smoothstep(1.,2.5,d)));
          outgoingLight=mix(porcelain,vec3(.039,.052,.067),smoothstep(1.3,3.55,d));
        }`:''}
      #include <opaque_fragment>`)
  }
}

export function seatFinish(root:T.Object3D,compact:boolean,software:boolean){
  if(software)return
  const tag=tagFont()
  root.traverse(o=>{
    if(!(o instanceof T.InstancedMesh)||!(o.material instanceof T.MeshStandardMaterial)||o.material.name!=='gym-seat')return
    const g=chairGeometry(o.geometry)
    if(!g)return
    const material=o.material.clone()
    o.material=o.material.clone()
    blowMoulding(o.material)
    blowMoulding(material,tag)
    registerInstanceDetail(o,{geometry:g,material,sourceOrdinal:true,reflectOriginal:true,enter:compact?3.6:5.25,leave:compact?4.4:6.2})
  })
}
