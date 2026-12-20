// SPDX-License-Identifier: MIT
import * as T from 'three'
import paths from '../../../content/packs/campus.paths.json'
import parking from '../../../content/vehicles/parking.json'

type Mark='bay'|'lane'|'walk'|'cross'
const frames:Mark[]=['bay','lane','walk','cross']

// Small original vector stencils on a shared mipmapped atlas. No font download,
// no lettering from real campus signs, no mesh per parking space or pictogram.
function stencils(compact:boolean){
  const size=compact?256:384
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=2*size
  const p=canvas.getContext('2d')!
  p.scale(size/384,size/384)
  p.lineCap=p.lineJoin='round'
  function line(width:number,...points:[number,number][]){
    p.lineWidth=width
    p.beginPath()
    p.moveTo(...points[0])
    for(const pt of points.slice(1))p.lineTo(...pt)
    p.stroke()
  }
  function ring(x:number,y:number,r:number,width:number){
    p.lineWidth=width
    p.beginPath()
    p.arc(x,y,r,0,Math.PI*2)
    p.stroke()
  }
  function bike(x:number,y:number,scale:number){
    p.save()
    p.translate(x,y)
    p.scale(scale,scale)
    ring(-58,17,29,8)
    ring(58,17,29,8)
    line(8,[-58,17],[-29,-23],[43,-23],[0,17],[-58,17])
    line(8,[58,17],[37,-46],[55,-46])
    line(8,[0,17],[-37,-39])
    line(9,[-51,-39],[-23,-39])
    p.restore()
  }
  const ivory='#f7eed6'
  for(const [i,kind] of frames.entries()){
    p.save()
    p.translate((i%2)*384,(i>>1)*384)
    p.strokeStyle=p.fillStyle=ivory
    if(kind==='bay'){
      p.fillStyle='#468576'
      p.fillRect(8,8,368,368)
      p.lineWidth=8;p.strokeRect(12,12,360,360)
      bike(192,225,1.30)
      // P
      line(14,[169,127],[169,53],[203,53])
      p.beginPath();p.arc(203,73,20,-Math.PI/2,Math.PI/2);p.stroke()
      line(14,[203,93],[169,93])
    }else if(kind==='lane'){
      bike(192,246,1.4)
      line(19,[121,100],[192,57],[263,100])
      line(19,[121,156],[192,113],[263,156])
    }else if(kind==='walk'){
      p.fillStyle='#805d38'
      p.fillRect(9,44,366,304)
      p.fillStyle='#e5b04d'
      p.fillRect(9,44,366,21)
      p.fillRect(9,327,366,21)
      for(const x of [38,72,312,346]){
        line(12,[x-13,101],[x+13,148])
        line(12,[x-13,176],[x+13,223])
        line(12,[x-13,251],[x+13,298])
      }
      bike(192,196,.82)
      p.strokeStyle='#f5c455'
      ring(192,196,91,14)
      line(15,[128,132],[256,260])
    }else{
      p.fillStyle='#e8b84f'
      p.fillRect(6,10,372,110)
      p.fillRect(6,260,372,110)
    }
    p.restore()
  }
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=compact?2:4
  return map
}

export function markings(root:T.Group,compact:boolean,mineral:T.Texture,contact:T.Texture){
  const positions:number[]=[],index:number[]=[],uv:number[]=[]
  function paint(kind:Mark,x:number,z:number,w:number,d:number,dx=0,dz=1){
    const tile=frames.indexOf(kind)
    const start=positions.length/3
    const norm=Math.hypot(dx,dz)
    dx/=norm;dz/=norm
    for(const [u,v] of [[0,0],[1,0],[1,1],[0,1]]){
      const across=(u-.5)*w,along=(v-.5)*d
      positions.push(x-dz*across+dx*along,.092,z+dx*across+dz*along)
      uv.push(((tile&1)+u)*.5,(1-(tile>>1)+v)*.5)
    }
    index.push(start,start+1,start+2,start,start+2,start+3)
  }
  for(const {p} of parking.vehicles)paint('bay',p[0],p[2],3.0,3.13)
  for(const id of parking.parking){
    const slot=paths.entities.find(e=>e.id===id)
    if(!slot?.anchor)continue
    const [x,,z]=slot.p,[tx,,tz]=slot.anchor.target
    const wide=tz!==z
    paint('bay',x,z,wide?3.0:1.55,wide?3.13:2.78,tx-x,tz-z)
  }
  // Last safe stopping points before the walking-only limits. The west
  // marking lies on the flat pavement immediately before the raised deck.
  for(const id of parking.noRide){
    const place=paths.entities.find(e=>e.id===id)
    if(!place?.zone||id==='zone.hall')continue
    const west=id==='zone.westwalk'
    const stop=place.p[2]-place.zone.size[2]/2-.35
    const x=west?place.p[0]:146.5
    paint('walk',x,stop-(west?1.39:1.21),2.62,2.12)
    paint('cross',x,stop-(west?.35:.16),3.66,.30)
  }
  for(const x of [95,123,139,165,187]){
    for(const sign of [-1,1]){
      const z=482.10+.0075*(x-97)+sign*6.23
      paint('lane',x,z,1.5,2.5,sign,.0075*sign)
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setIndex(index)
  g.computeVertexNormals()
  const map=stencils(compact)
  const mesh=new T.Mesh(g,new T.MeshStandardMaterial({
    map,alphaTest:.39,alphaToCoverage:!compact,polygonOffset:true,polygonOffsetFactor:-.45,polygonOffsetUnits:-1,roughness:.91,
  }))
  // Retain the authored stencil. Worn paint takes the same aggregate and
  // local ambient occlusion as the pavement directly underneath it.
  mesh.material.customProgramCacheKey=()=>'plaza-painted-stone'
  mesh.material.onBeforeCompile=shader=>{
    shader.uniforms.mineral={value:mineral}
    shader.uniforms.shadeField={value:contact}
    shader.fragmentShader='uniform sampler2D mineral,shadeField;\n'+shader.fragmentShader
      .replace('#include <color_fragment>',`
        #include <color_fragment>
        vec2 yard=(cameraPosition-vViewPosition*mat3(viewMatrix)).xz;
        vec4 aggregate=texture2D(mineral,yard*.32)-.5;
        vec3 dye=texture2D(mineral,yard*.053).rgb-.5;
        float contact=texture2D(shadeField,(yard-vec2(65.,425.))/vec2(152.,100.)).r;
        float wear=.024+.11*smoothstep(.12,.5,dye.x+.32*aggregate.y);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.32,.322,.296),wear);
        diffuseColor.rgb*=1.+.33*aggregate.x+.14*dye.y;
        diffuseColor.rgb*=mix(vec3(.085,.105,.136),vec3(1.),contact);`)
  }
  mesh.name='NQ · cycle lanes and walking limits'
  mesh.receiveShadow=true
  root.add(mesh)
  return map
}
