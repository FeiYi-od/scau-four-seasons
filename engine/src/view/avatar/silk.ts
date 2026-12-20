// SPDX-License-Identifier: MIT
import {Tailor,type Point} from './geometry'
import {Color,BufferGeometry,CanvasTexture,Float32BufferAttribute,Mesh,MeshStandardMaterial,SRGBColorSpace,type Texture} from 'three'

// Build a depth field in the original player's head joint frame. Rasterise
// the *front* of the rest mesh once: the fitted cloth follows the wearer's
// nose bridge, orbit, cheekbones and chin rather than a stock oval. At
// 2 mm intervals the whole scratch field is under 35 KB and discarded.
const nx=91,ny=91
function facialRelief(body:BufferGeometry){
  const pos=body.attributes.position,idx=body.index!.array,field=new Float32Array(nx*ny)
  const u=(i:number)=>pos.getX(i)*500+45,v=(i:number)=>(pos.getY(i)-1.5)*500
  const depth=(i:number)=>.01-pos.getZ(i)
  for(let i=0;i<idx.length;i+=3){
    const a=idx[i],b=idx[i+1],c=idx[i+2]
    if(pos.getY(a)<1.487||pos.getY(a)>1.7||pos.getZ(a)>.001)continue
    const x=u(a),y=v(a),dx=u(b)-x,dy=v(b)-y,ex=u(c)-x,ey=v(c)-y
    const determinant=dx*ey-dy*ex
    if(Math.abs(determinant)<1e-9)continue
    const x0=Math.max(0,Math.ceil(x+Math.min(0,dx,ex))),x1=Math.min(nx-1,x+Math.max(0,dx,ex))
    const y0=Math.max(0,Math.ceil(y+Math.min(0,dy,ey))),y1=Math.min(ny-1,y+Math.max(0,dy,ey))
    const z=depth(a),dz=depth(b)-z,fz=depth(c)-z
    for(let j=y0;j<=y1;j++)for(let k=x0;k<=x1;k++){
      const s=((k-x)*ey-(j-y)*ex)/determinant,t=((j-y)*dx-(k-x)*dy)/determinant
      if(s<0||t<0||s+t>1)continue
      const n=j*nx+k
      field[n]=Math.max(field[n],z+s*dz+t*fz)
    }
  }
  // A stretch knit bridges the nostrils and lips and softens short
  // creases. It has no sculpted mouth opening and no facial accessories.
  return (x:number,y:number)=>{
    const cx=x*500+45,cy=(y+.05)*500
    const r=y<.035?4:3
    let sum=0,w=0,peak=0
    const x0=Math.max(0,Math.ceil(cx-r)),x1=Math.min(nx-1,cx+r)
    const y0=Math.max(0,Math.ceil(cy-r)),y1=Math.min(ny-1,cy+r)
    for(let j=y0;j<=y1;j++)for(let i=x0;i<=x1;i++){
      const value=field[j*nx+i]
      if(value<.021)continue
      const s=((cx-i)**2+(cy-j)**2)/(r*r)
      if(s>1)continue
      const k=1-s
      sum+=k*value;w+=k
      peak=Math.max(peak,value-.004*s)
    }
    return w>.01?-(.005+.66*sum/w+.34*peak):0
  }
}

// Rows are in the local head frame, from the underside of the jaw to the
// crown. Give the front twice the samples of the back for the nasal ridge.
const rows=[
  [-.054,.027,.036,-.035],[-.047,.042,.056,-.037],[-.038,.05,.07,-.03],
  [-.023,.06,.082,-.025],[.002,.07,.097,-.015],[.026,.078,.105,-.009],
  [.057,.084,.112,-.003],[.086,.088,.111,-.002],[.113,.09,.109,.001],
  [.139,.087,.108,.003],[.158,.082,.104,.004],[.174,.073,.094,.005],
  [.188,.06,.079,.005],[.198,.045,.06,.006],[.205,.028,.039,.006],
  [.208,.016,.021,.006],[.209,.001,.001,.006]
]
const smooth=(x:number)=>{const t=Math.max(0,Math.min(1,x));return t*t*(3-2*t)}
type Depth=ReturnType<typeof facialRelief>
function shell(sample:Depth,t:number,y:number,row:number,lift=0):Point{
  const a=rows[row-1],b=rows[row],f=Math.min(1,Math.max(0,(y-a[0])/(b[0]-a[0])))
  const rx=a[1]+f*(b[1]-a[1]),rz=a[2]+f*(b[2]-a[2]),cz=a[3]+f*(b[3]-a[3])
  const cos=Math.cos(t),x=rx*Math.sin(t)
  let z=cz-rz*cos
  const blend=smooth((cos-.35)/.405)*smooth((y+.049)/.024)*smooth((.129-y)/.027)
  if(blend>0){
    const face=sample(x,y)
    if(face)z+=(face-z)*blend
  }
  const grain=.00047*Math.sin(156*y+5*t)*smooth((.058-y)/.04)
  return [x+lift*Math.sin(t),y,z+grain-lift*cos]
}
function surface(sample:Depth,t:number,y:number,lift:number):Point{
  let row=1
  while(row<rows.length-1&&rows[row][0]<y)row++
  return shell(sample,t,y,row,lift)
}
function tailoredSurface(sample:Depth){
  const p:number[]=[],uv:number[]=[],indices:number[]=[]
  const n=80
  let row=0
  for(let i=1;i<rows.length;i++){
    const a=rows[i-1],b=rows[i]
    const steps=Math.ceil((b[0]-a[0])/(a[0]<.125?.00355:.007))
    for(let j=i===1?0:1;j<=steps;j++){
      const f=j/steps
      const y=a[0]+f*(b[0]-a[0])
      for(let k=0;k<=n;k++){
        const q=(2*k/n-1)*Math.PI,t=q-.45*Math.sin(q)
        p.push(...shell(sample,t,y,i))
        uv.push(.5+t/(2*Math.PI),(y+.054)/.263)
        if(row>0&&k>0){
          const l=row*(n+1)+k-1
          indices.push(l-n-1,l,l-n,l-n,l,l+1)
        }
      }
      row++
    }
  }
  for(let i=1;i<n-1;i++){
    const k=(row-1)*(n+1)
    indices.push(0,i,i+1,k,k+i+1,k+i)
  }
  const geometry=new BufferGeometry()
  geometry.setIndex(indices)
  geometry.setAttribute('position',new Float32BufferAttribute(p,3))
  geometry.setAttribute('uv',new Float32BufferAttribute(uv,2))
  geometry.computeVertexNormals()
  // Matching positions at the stitched nape must share a shading normal.
  const normals=geometry.attributes.normal
  for(let j=0;j<row;j++){
    const i=j*(n+1),k=i+n
    const x=normals.getX(i)+normals.getX(k),y=normals.getY(i)+normals.getY(k),z=normals.getZ(i)+normals.getZ(k)
    const len=Math.hypot(x,y,z)||1
    normals.setXYZ(i,x/len,y/len,z/len);normals.setXYZ(k,x/len,y/len,z/len)
  }
  return geometry
}

type XY=[number,number]
const ends:XY[]=[[0,208],[71,206],[142,197],[231,156],[280,84],[248,4],[154,-48],[60,-49],[0,-50]]
type Lay=(a:XY,b:XY,d:XY,r:number,col:number,emboss:boolean)=>void
const ice=0x8ab6b7,ink=0x15272e,teal=0x328891,orange=0xe5a342
function tension(lay:Lay){
  const anchor:XY=[0,78]
  for(const s of [-1,1]){
    const point=(i:number,t:number):XY=>[s*ends[i][0]*t,78+t*(ends[i][1]-78)]
    for(let i=0;i<ends.length;i++){
      if(i!==0&&i!==ends.length-1||s===1)
        lay(anchor,point(i,.5),point(i,1),i===4?1.5:1.96,
          i===7||i===2?orange:i%2===1?teal:ice,true)
      if(!i)continue
      for(const [k,v] of [.209,.392,.614,.819,.966].entries()){
        const a=point(i-1,v),d=point(i,v)
        const sag=.11+.018*Math.sin(i+k*.5)
        const b:XY=[(a[0]+d[0])*(.5-sag),(a[1]+d[1])*(.5-sag)+156*sag]
        lay(a,b,d,1.32,k===3&&i===6?orange:k%2===0?teal:ice,k>0&&i!==4)
      }
    }
  }
}

function jacquard(){
  if(typeof document==='undefined')return null
  const sheet=document.createElement('canvas')
  sheet.width=1024;sheet.height=512
  const c=sheet.getContext('2d')!
  // Unroll the cloth in millimetres, with the origin at the nasal base.
  c.scale(1024/560,-512/263);c.translate(280,-209)
  c.lineCap='round';c.lineJoin='round'
  c.fillStyle='#233c4c';c.fillRect(-280,-54,560,263)
  c.beginPath();c.moveTo(-280,140)
  c.quadraticCurveTo(-155,158,-71,64);c.lineTo(-28,-33)
  c.quadraticCurveTo(-6,-70,29,-34);c.lineTo(86,76)
  c.quadraticCurveTo(192,154,280,140);c.lineTo(280,-54);c.lineTo(-280,-54);c.closePath()
  c.fillStyle='#142c39';c.fill()
  for(const s of [-1,1]){
    c.fillStyle='#0a202d'
    for(let row=0;row<8;row++)for(let j=0;j<10;j++){
      const x=(3+j*3.2+row%2*1.45)*s,y=13-row*3.7
      if(Math.abs(x)>25-row||y>6&&j<4)continue
      c.beginPath();c.arc(x,y,.8,0,7);c.fill()
    }
  }
  tension((a,b,d,r,col)=>{
    c.beginPath();c.moveTo(...a);c.quadraticCurveTo(...b,...d)
    c.lineWidth=r+1.56;c.strokeStyle='#091823';c.stroke()
    c.lineWidth=r;c.strokeStyle='#'+col.toString(16);c.stroke()
  })
  const texture=new CanvasTexture(sheet)
  texture.colorSpace=SRGBColorSpace;texture.anisotropy=4
  return texture
}

// Raised binders on top of a continuous, filtered woven underprint.
// The underprint keeps the lines readable at distance and in motion.
function binding(sample:Depth){
  const m=new Tailor()
  tension((a,b,d,r,col,raised)=>{
    if(!raised)return
    const path:Point[]=[]
    const steps=Math.max(5,Math.ceil(Math.hypot(a[0]-d[0],a[1]-d[1])/5.5))
    for(let j=0;j<=steps;j++){
      const u=j/steps,v=1-u
      const at=(k:number)=>v*v*a[k]+2*u*v*b[k]+u*u*d[k]
      path.push(surface(sample,Math.PI*at(0)/280,at(1)*.001,.00053))
    }
    m.cord(path,r*.00049,col,5)
  })
  return m.build()
}

// The upper tip follows the outside of the brow and the lower edge
// cups the cheek. Cross sections are measured in radians and metres.
const ribs=[
  [.135,.077,.077],[.169,.08,.071],[.26,.086,.061],[.391,.095,.052],
  [.504,.101,.049],[.621,.109,.052],[.733,.116,.06],[.84,.122,.072],
  [.917,.126,.091],[.964,.129,.118],[.972,.129,.129]
]
function shutters(sample:Depth){
  const pos:number[]=[],closed:number[]=[],colour:number[]=[],indices:number[]=[],uv:number[]=[]
  const dye=new Color(),n=40
  for(const s of [-1,1]){
    let stride=0
    for(let i=0;i<=n;i++){
      const r=i/n*(ribs.length-1),row=Math.min(ribs.length-2,Math.floor(r))
      const lerp=(k:number)=>ribs[row][k]+(r-row)*(ribs[row+1][k]-ribs[row][k])
      const angle=lerp(0),top=lerp(1),bottom=lerp(2)
      const span=top-bottom,aperture=Math.min(1,span/.037)
      const rim=Math.min(span*.294,.00483)
      const welt=Math.min(span*.381,rim+.0019),stitch=rim+.233*(welt-rim)
      const boundary=bottom+span*.41
      const column=[
        [bottom,-.002,ink],[bottom,.004,0x071516],[bottom+.001,.006,0x09191f],
        [bottom+rim*.56,.007,0x05151c],[bottom+rim*.679,.0072,0x2d5764],
        [bottom+rim,.007,0x07141c],[bottom+stitch,.007,0x6e9293],
        [bottom+welt,.0073,0xb3d4d0],[bottom+span*.426,.009,0xd1e5db],
        [bottom+span*.624,.009,0xebeee1],[top-welt,.0075,0xc0dcd3],
        [top-stitch,.0074,0x739293],[top-rim,.0075,ink],
        [top-rim*.7,.0075,0x07141b],[top-rim*.24,.0073,0x0d2935],
        [top,.0063,0x07151f],[top,.004,ink],[top,-.002,ink]
      ]
      stride=column.length
      for(let j=0;j<stride;j++){
        const [h,d,c]=column[j]
        const y=bottom+Math.max(0,Math.min(span,h-bottom))
        const lift=d>0?(d+.0016+.00097*Math.sin(angle*2.7))*(1-.39*smooth((angle-.78)/.19)):d
        pos.push(...surface(sample,s*angle,y,lift))
        const yShut=boundary+.104*(y-boundary)
        closed.push(...surface(sample,s*angle,yShut,lift+.0011))
        const edge=j<6||j>=12
        colour.push(...dye.setHex(c).multiplyScalar(edge?1:aperture).toArray())
        uv.push(angle*.087,y)
        if(!i||!j)continue
        const b=pos.length/3-1,a=b-stride-1
        if(s===1)indices.push(a,a+1,b-1,b-1,a+1,b)
        else indices.push(a,b-1,a+1,b-1,b,a+1)
      }
    }
  }
  const g=new BufferGeometry()
  g.setIndex(indices)
  g.setAttribute('position',new Float32BufferAttribute(pos,3))
  g.setAttribute('uv',new Float32BufferAttribute(uv,2))
  g.setAttribute('color',new Float32BufferAttribute(colour,3))
  g.morphAttributes.position=[new Float32BufferAttribute(closed,3)]
  g.computeVertexNormals()
  const m=new MeshStandardMaterial({roughness:.49,metalness:.093,vertexColors:true})
  const shut={value:0}
  m.onBeforeCompile=shader=>{
    shader.uniforms.shut=shut
    shader.vertexShader='varying vec2 screenMm;\n'+shader.vertexShader
      .replace('#include <begin_vertex>','#include <begin_vertex>\nscreenMm=uv*1000.;')
    shader.fragmentShader='uniform float shut; varying vec2 screenMm;\n'+shader.fragmentShader
      .replace('#include <color_fragment>',`#include <color_fragment>
        vec2 cell=vec2(.814*screenMm.x+.58*screenMm.y,.814*screenMm.y-.58*screenMm.x)*.81;
        float mask=smoothstep(.053,.193,diffuseColor.g);
        float blur=clamp(length(fwidth(cell)),.034,1.);
        float hole=1.-smoothstep(.158-.31*blur,.312+.31*blur,length(fract(cell)-.5));
        diffuseColor.rgb*=1.-.976*mask*smoothstep(.69,1.,shut);
        diffuseColor.rgb*=1.-.79*mask*mix(hole,.18,smoothstep(.42,1.,blur));`)
  }
  const mesh=new Mesh(g,m)
  return {mesh,blink(t:number){shut.value=mesh.morphTargetInfluences![0]=Math.min(1,Math.max(0,t))}}
}

export function silkMask(body:BufferGeometry,fibreMap:Texture,thread:MeshStandardMaterial){
  const map=jacquard()
  const material=new MeshStandardMaterial({map,roughness:.64,metalness:.094,bumpMap:map,bumpScale:.00058})
  material.onBeforeCompile=shader=>{
    shader.uniforms.fibre={value:fibreMap}
    shader.fragmentShader='uniform sampler2D fibre;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec4 thread=texture2D(fibre,vMapUv*vec2(9.,4.4))-.5;
      diffuseColor.rgb*=1.+dot(thread,vec4(.118,.31,.24,.16));`)
  }
  const sample=facialRelief(body)
  const face=new Mesh(tailoredSurface(sample),material),{mesh:eyes,blink}=shutters(sample)
  const yarn=new Mesh(binding(sample),thread)
  return {face,eyes,yarn,blink,
    dispose(){map?.dispose();material.dispose();eyes.material.dispose()}}
}
