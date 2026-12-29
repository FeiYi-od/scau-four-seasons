// SPDX-License-Identifier: MIT
import {foliage} from './foliage.mjs'
// The hall and its existing veranda, table plinths, brick seats and lights
// are part of the campus atlas. Use the original hall frame, with v south.
const yaw = 0.00938975
const c = Math.cos(yaw), s = Math.sin(yaw)
function hall(u,v){
  return [-601.729044 + c*u + s*v, 326.204747 - s*u + c*v]
}

function sequence(seed){
  return () => {
    seed = (Math.imul(seed,1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

// One buffer per surface finish. A separate object per blade or brick would
// make the full campus preview needlessly expensive.
function facets({T,root},name,options={}){
  const positions=[], colors=[]
  const palette = new Map()
  function vertex(p,rgb,amount=1){
    if(!palette.has(rgb)) palette.set(rgb,new T.Color(rgb))
    const color=palette.get(rgb)
    positions.push(...p)
    colors.push(color.r*amount,color.g*amount,color.b*amount)
  }
  function triangle(a,b,d,rgb,i=1,j=i,k=i){
    vertex(a,rgb,i);vertex(b,rgb,j);vertex(d,rgb,k)
  }
  function quad(a,b,d,e,rgb,lo=1,hi=lo){
    triangle(a,b,d,rgb,lo,lo,hi)
    triangle(d,e,a,rgb,hi,hi,lo)
  }
  function finish(){
    const geo = new T.BufferGeometry()
    geo.setAttribute('position',new T.Float32BufferAttribute(positions,3))
    geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
    geo.computeVertexNormals()
    const mesh = new T.Mesh(geo,new T.MeshStandardMaterial({
      vertexColors:true,roughness:.91,...options
    }))
    mesh.name=name
    mesh.receiveShadow=true
    root.add(mesh)
    return mesh
  }
  return {triangle,quad,finish}
}

// One of the short paths crosses the other at a slight angle. Keep the
// kerbs, stone risers and the ends of the two stepping-stone links visible.
function pavers({ground},surface){
  const random=sequence(6860)
  const bricks=[0x924e41,0x985642,0x854737,0x995947,0xa55d49,0x905040,0x925140]
  const tile=.26
  const corner=(i,j)=>[.085+(i-4)*tile,8.69+j*tile]
  function square(i,j){
    const [u,v]=corner(i,j)
    const xz=[[u,v],[u+tile,v],[u,v+tile],[u+tile,v+tile]].map(p=>hall(...p))
    // The 2 m contact sample beside the old sill leaks its raised apron
    // into the path. Use the atlas grade of the first metre there.
    const y=xz.map((p,k)=>{
      const distance=v+(k>=2?tile:0)-8.69
      return (distance<1.1 ? -.427+distance*.015 : ground(...p))+.014
    })
    const at=(a,b,h=0)=>{
      const [x,z]=hall(u+a*tile,v+b*tile)
      return [x,(y[0]*(1-a)+y[1]*a)*(1-b)+(y[2]*(1-a)+y[3]*a)*b+h,z]
    }
    surface.quad(at(0,0),at(0,1),at(1,1),at(1,0),0x60443b)
    const brick=(a,b)=>((i+j)&1) ? at(1-b,a,.0035) : at(a,b,.0035)
    for(let n=0;n<4;n++){
      const b=n*.25
      const rgb=bricks[Math.floor(random()*bricks.length)]
      surface.quad(brick(.008,b+.008),brick(.008,b+.242),
        brick(.992,b+.242),brick(.992,b+.008),rgb,.94,1.04)
    }
    if(j%5===2 && (i===1||i===6)){
      surface.quad(at(.5,.12,.007),at(.12,.5,.007),at(.5,.88,.007),
        at(.88,.5,.007),0xb96546)
    }
  }
  for(let j=0;j<48;j++){
    const crossing=j>=8 && j<16
    for(let i=crossing?-59:0;i<(crossing?44:8);i++)square(i,j)
  }
}

function garden(ctx,plants){
  const {box,block,ground}=ctx
  const random=sequence(424107)
  // Clumps vary by both height and the direction of their terminal blades.
  function row(u,v,endU,endV,n,level,h,gold=false){
    for(let k=0;k<n;k++){
      const f=(k+.16+.68*random())/n
      const [x,z]=hall(u+(endU-u)*f+(random()-.5)*.16,v+(endV-v)*f+(random()-.5)*.18)
      const y=level??ground(x,z)-.018
      plants.tuft(x,y,z,h*(.77+.40*random()),gold,!gold&&random()<.32)
    }
  }
  function fixture(u,y,v,w,h,d,color,solid=false){
    const [x,z]=hall(u,v)
    box(x,y,z,w,h,d,color,yaw)
    if(solid) block(x,y,z,w,h,d,yaw)
  }
  for(const sign of [-1,1]){
    // Long folded weathering-steel grass planters seen from the street.
    // Set them in the lawn, between the transverse walk and the tea seats.
    const u=sign*4.35,v=13.88,w=5.28,d=1.04
    const base=ground(...hall(u,v))
    const top=base+.56
    fixture(u,base+.205,v,w-.06,.66,d-.06,0x694333,true)
    fixture(u,top-.047,v,w-.055,.021,d-.055,0x3c2b20)
    for(const side of [-1,1]){
      const edge=v+side*(d*.5-.014)
      fixture(u,top-.282,edge,w,.55,.032,0x805039)
      fixture(u,top-.015,edge,w,.03,.049,0x956146)
      fixture(u+side*(w*.5-.014),top-.28,v,.032,.56,d-.045,0x754631)
      for(const seam of [-1,1])fixture(u+seam*w/6,top-.28,edge+side*.017,.006,.52,.006,0x4a3027)
    }
    for(const dv of [-.29,0,.29])row(u-2.5,v+dv,u+2.5,v+dv,25,top-.048,.74,true)
    // Plant the empty recesses of the original brick bench seats.
    row(sign*6.08,6.84,sign*9.75,6.84,23,.568,.69)
    row(sign*18.72,5.59,sign*22.96,5.59,24,.402,.53)
    // Low flowering borders, with a break for the east-side bottle rack.
    const end=sign>0?12.48:19.26
    for(const v of [19.56,19.91]){
      row(sign*5,v,sign*end,v,Math.round((end-5)*4.4),-.142,.46)
    }
    row(sign*19.21,14.84,sign*19.21,19.32,23,-.14,.49)
    row(sign*1.69,18.78,sign*1.69,20.84,12,null,.56)
    row(sign*2.09,19.08,sign*4.44,19.96,13,null,.48)
    row(sign*4.51,9.36,sign*10.52,9.36,28,null,.61)
  }
  row(13.24,20.58,18.51,20.58,26,-.155,.28)
}

// Existing bronze rails, lamp shades and timber brackets remain in place.
// The two wall strips, illuminated friezes and name board face the forecourt.
function frontage({T,night,box,rod,label}){
  function trim(u,y,v,w,h,d,material){
    const [x,z]=hall(u,v)
    box(x,y,z,w,h,d,material,yaw)
  }
  const warm=new T.MeshStandardMaterial({
    color:0xffe9be,emissive:0xffbb60,emissiveIntensity:night?2.8:.10
  })
  const backlit=new T.MeshStandardMaterial({
    color:0xbc803b,emissive:0xff9528,emissiveIntensity:1.17
  })
  // The base mesh has a second shallow canopy below the historic roof.
  // Its west return and column end 0.4 m lower than the opposite side;
  // close the exposed triangle with a fascia, soffit and matching capitals.
  trim(.017,3.244,7.991,6.135,.29,2.758,0x8a6045)
  trim(.017,3.395,8.002,6.246,.048,2.806,0x694e3e)
  trim(.017,3.066,8.049,5.99,.072,2.608,0x6d4936)
  for(let i=-14;i<=14;i++)trim(.017+i*.202,3.027,8.049,.011,.014,2.58,0x482e23)
  for(const d of [-1,1]){
    const column=.017+d*2.31
    trim(.017+d*3.036,2.994,8.002,.135,.722,2.804,0x724d39)
    trim(.017+d*3.039,2.669,8.002,.146,.038,2.804,0xa2774b)
    trim(column,2.87,8.701,.374,.47,.501,0x9e927d)
    trim(column,2.672,8.701,.411,.061,.536,0x7c654c)
    trim(column,3.004,8.701,.522,.084,.672,0x65422f)
    trim(column,2.998,8.079,.371,.075,1.348,0x78533f)
    trim(d*1.669,3.016,8.048,.056,.022,1.767,warm)
  }
  trim(.017,3.051,9.388,6.244,.683,.122,0x694331)
  trim(.017,3.38,9.451,6.306,.054,.122,0x9c7350)
  trim(.017,2.721,9.448,6.262,.039,.077,0x513527)
  for(const d of [-1,1]){
    trim(.017+d*2.091,3.041,9.457,1.813,.451,.022,0x543224)
    for(const h of [2.834,3.247])trim(.017+d*2.091,h,9.474,1.798,.013,.016,0xad8656)
    for(const u of [1.216,2.964])trim(.017+d*u,3.042,9.474,.014,.426,.016,0xad8656)
  }
  trim(.017,3.044,9.484,2.233,.593,.091,0x512c21)
  trim(.017,3.044,9.534,2.17,.537,.018,0xc3995b)
  trim(.017,3.044,9.553,2.13,.50,.026,0x381c16)
  const [x,z]=hall(.017,9.576)
  label('乙 组 膳 堂',x,3.044,z,1.916,.446,yaw,{
    font:'KaiTi, STKaiti, serif',weight:700,bg:'#381c16',fg:'#ffd484',glow:night ? .72:.25
  })
  for(const sign of [-1,1]){
    for(const h of [2.874,3.214]){
      const [x1,z1]=hall(.017+sign*1.011,9.54)
      const [x2,z2]=hall(.017+sign*1.011,9.575)
      rod([x1,h,z1],[x2,h,z2],.016,0xd1a158)
    }
    trim(sign*1.884,1.637,5.704,.044,1.618,.032,0x967350)
    trim(sign*1.884,1.637,5.725,.023,1.54,.013,warm)
    for(let j=0;j<4;j++){
      const a=j===0?2.56:j*3.553+.284
      const b=(j+1)*3.553-.284
      const mid=sign*(a+b)/2
      trim(mid,3.54,5.79,b-a,.046,.045,0x65513d)
      trim(mid,3.566,5.79,b-a-.026,.018,.03,warm)
      if(night)trim(mid,3.766,5.705,b-a,.38,.008,backlit)
    }
    for(let j=0;j<3;j++){
      const mid=sign*(15.91+j*3.534)
      trim(mid,3.145,4.63,2.938,.046,.045,0x65513d)
      trim(mid,3.171,4.63,2.91,.018,.03,warm)
      if(night)trim(mid,3.378,4.54,2.938,.38,.008,backlit)
    }
    if(night){
      // Thin lit inserts over the existing frosted lamp bulbs.
      for(const [u,v,y] of [[5.721,5.835,2.281],[9.535,5.835,2.281],
        [18.202,4.67,1.892],[21.479,4.67,1.892]]){
        const [lx,lz]=hall(sign*u,v)
        rod([lx,y-.196,lz],[lx,y-.097,lz],.053,warm,10)
      }
    }
  }
}

// Only the near end of the parking strip is visible in the recording.
// The return at the east end of the fire lane has a clear descending slope.
// Keep a single bank of stalls and a through landing at the southern end.
const startZ=330.74
const endZ=startZ+16*.92
const topX=-537.38
const steps=6
const run=.58
const bottomX=topX+steps*run
const landingZ=347.85
const stairWidth=2.44
const stallTop=(ground,z)=>ground(-539.8,z)+.074
function tread(ground,n){
  const top=stallTop(ground,landingZ)
  const bottom=ground(bottomX,landingZ)+.158
  return top+(bottom-top)*n/steps
}

// Same sample points as the mesh strips. Return undefined off the paving,
// so ordinary walk and road contacts continue to come from the atlas.
export function parkingHeight(ground,x,z){
  if(z>=startZ && z<=endZ && x>=-539.87 && x<=topX)return stallTop(ground,z)
  if(Math.abs(z-landingZ)>stairWidth*.5+1e-6 || x< -542.55 || x>bottomX)return
  if(x<=topX){
    const f=Math.min(1,(x+542.55)/2.68)
    return (1-f)*(ground(-542.55,z)+.043)+f*stallTop(ground,landingZ)
  }
  const step=Math.min(steps,(x-topX)/run)
  return z>=landingZ+stairWidth*.5-.55 ? tread(ground,step)+.018 : tread(ground,Math.ceil(step))
}

// One continuous material for the slabs, stair faces, push channel and
// markings. World-space UVs carry the same fine grain across every tread.
// Periodic shade layers provide the large-scale cement variation above the
// aggregate, plus a sparse sprinkling of fine pits and trowel scratches.
function parkingConcrete({T,sign,root}){
  const rand=sequence(38729)
  const material=sign('southwalk-parking-cement',1024,1024,(g,w,h)=>{
    const image=g.createImageData(w,h),pixels=image.data
    const field=new Float32Array(w*h)
    for(const [count,weight] of [[4,14],[9,11],[19,10],[38,8],[82,7],[184,8]]){
      const grid=Float32Array.from({length:count*count},()=>rand()-.5)
      for(let j=0;j<h;j++){
        const v=j*count/h, row=Math.floor(v),r=row*count,s=(row+1)%count*count
        const b=v-row,by=b*b*(3-2*b)
        for(let i=0;i<w;i++){
          const u=i*count/w,c=Math.floor(u),n=(c+1)%count,a=u-c,bx=a*a*(3-2*a)
          field[j*w+i]+=(grid[r+c]*(1-bx)*(1-by)+grid[s+c]*(1-bx)*by+
            grid[r+n]*bx*(1-by)+grid[s+n]*bx*by)*weight
        }
      }
    }
    for(let i=0;i<field.length;i++){
      const sand=(rand()+rand()-1)*42
      const pit=rand()<.016?rand()*79:0
      const v=217+field[i]+sand-pit
      pixels[4*i]=v+1;pixels[4*i+1]=v;pixels[4*i+2]=v-3;pixels[4*i+3]=255
    }
    g.putImageData(image,0,0)
    for(let i=0;i<5600;i++){
      const x=rand()*w,y=rand()*h,r=.5+rand()*1.6
      g.beginPath();g.ellipse(x,y,r,r*(.42+rand()*.47),rand()*Math.PI,0,Math.PI*2)
      g.fillStyle=i%3===0?'#fafaf36b':'#665e512b';g.fill()
    }
    for(let i=0;i<670;i++){
      const x=rand()*w,y=rand()*h,l=rand()*94
      g.lineWidth=.4+rand()*.85;g.strokeStyle=i%2?'#57534316':'#ffffff2e'
      g.beginPath();g.moveTo(x,y);g.quadraticCurveTo(x+l*.6,y+1,x+l,y-1);g.stroke()
    }
  },false,0)
  material.map.wrapS=material.map.wrapT=T.RepeatWrapping
  material.roughness=.92
  material.vertexColors=true
  material.bumpMap=material.map
  material.bumpScale=.0032
  const pos=[],rgb=[],uv=[],ix=[],tint=new T.Color()
  function quad(a,b,c,d,paint,light,plane){
    const off=pos.length/3
    tint.setHex(paint)
    let k=0
    for(const [x,y,z] of [a,b,c,d]){
      const scale=light[k++]
      pos.push(x,y,z);rgb.push(tint.r*scale,tint.g*scale,tint.b*scale)
      // Keep both UV axes alive on vertical stone and stair risers.
      uv.push((plane===1?z-330:x+540)/1.94,(plane?y:z-330)/1.94)
    }
    ix.push(off,off+1,off+2,off,off+2,off+3)
  }
  function strip(x1,x2,z1,z2,level,paint,skirt=0,seam=false){
    const pts=[[x1,z1],[x1,z2],[x2,z2],[x2,z1]].map(([x,z])=>[x,level(x,z),z])
    const dx=x2-x1,dz=z2-z1
    const point=(u,v)=>[x1+dx*u,(pts[0][1]*(1-v)+pts[1][1]*v)*(1-u)+
      (pts[3][1]*(1-v)+pts[2][1]*v)*u,z1+dz*v]
    const edges=size=>size<.095?[0,1]:[0,Math.min(.24,.071/size),1-Math.min(.24,.071/size),1]
    const horizontal=edges(dx)
    // Darken the seam in the surface itself, with no overlapping flat decal.
    const cut=.005/dz
    const depth=seam?[0,cut,Math.max(.085,cut*2),.86,1]:edges(dz)
    for(let i=0;i<horizontal.length-1;i++)for(let j=0;j<depth.length-1;j++){
      const a=horizontal[i],b=horizontal[i+1],u=depth[j],v=depth[j+1]
      const gain=skirt?1.30:1.19
      const shade=(s,t)=>{
        if(!skirt)return gain
        const edge=((s===0||s===1) ? .79 : 1)*((t===0||t===1) ? .86 : 1)
        return gain*edge*(.975+.05*rand())
      }
      quad(point(a,u),point(a,v),point(b,v),point(b,u),paint,
        seam&&j===0?[.46,.43,.43,.46]:[shade(a,u),shade(a,v),shade(b,v),shade(b,u)],0)
    }
    if(!skirt)return
    const base=pts.map(([x,y,z])=>[x,y-skirt,z])
    for(let i=0;i<4;i++){
      const j=(i+1)%4
      quad(base[i],base[j],pts[j],pts[i],paint,[.51,.51,1.12,1.12],i%2===0?1:2)
    }
  }
  function slab(x,y,z,w,h,d,paint){
    strip(x-w/2,x+w/2,z-d/2,z+d/2,()=>y+h*.5,paint,h)
  }
  function finish(){
    const geo=new T.BufferGeometry()
    geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
    geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    geo.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
    geo.setIndex(ix);geo.computeVertexNormals()
    const mesh=new T.Mesh(geo,material)
    mesh.name='停车平台 · 水泥骨料与踏步'
    root.add(mesh)
  }
  return {strip,slab,finish}
}

function parking(ctx,paving,plants){
  const {T,ground,block,rod,night}=ctx
  // The kerb and planting follow the same contour down the parking row.
  const sand=0xa79c88, paint=0xe4dfbf, stone=0x837e73
  const south=landingZ+stairWidth/2,north=landingZ-stairWidth/2
  const {strip,slab,finish}=parkingConcrete(ctx)
  const mark=(_,z)=>stallTop(ground,z)+.005
  for(let i=0;i<16;i++){
    const z=startZ+i*.92
    strip(-539.87,topX,z,z+.92,(_,v)=>stallTop(ground,v),i%3?0x87897f:0x8b8d83,.43,i%2===0)
    strip(-539.81,topX-.08,z,z+.046,mark,paint)
    const end=i===15?endZ-.046:z+.92
    strip(-539.81,-539.764,z+.046,end,mark,paint)
    strip(topX-.13,topX-.08,z+.046,end,mark,paint)
    strip(-540.89,-539.87,z,z+.92,(x,v)=>x< -540?ground(x,v)+.054:stallTop(ground,v),sand,.15,i%2===0)
    strip(-537.52,-537.34,z,z+.916,(_,v)=>stallTop(ground,v)+.124,stone,.55)
  }
  strip(-539.81,topX-.08,endZ-.046,endZ,mark,paint)
  // Ease the narrow joint into the flat landing. The lane-side edge
  // follows the slope, the uppermost stair nosing is horizontal.
  for(const [a,b] of [[-542.55,-539.87],[-539.87,topX]]){
    strip(a,b,north,south,(x,z)=>parkingHeight(ground,x,z),sand,.46)
    const lower=(x,z)=>x< -540?ground(x,z)+.054:stallTop(ground,z)
    strip(a,b,endZ,north,(x,z)=>z===north?parkingHeight(ground,x,north):lower(x,z),stone,.46)
  }
  for(let n=1;n<=steps;n++){
    const x=topX+(n-.5)*run
    const y=tread(ground,n)
    slab(x,y-.194,landingZ,run-.003,.388,stairWidth,n%2?0x9f9989:0xa7a08d)
    slab(x+run*.5-.04,y+.002,landingZ,.078,.008,stairWidth-.014,0xb7b09c)
    for(let j=0;j<3;j++)slab(x+run*.5-.08-j*.025,y+.003,landingZ,.009,.007,stairWidth-.045,0x706e67)
    for(const side of [-1,1]){
      const z=landingZ+side*(stairWidth*.5+.102)
      slab(x,y-.089,z,run,.451,.204,0x77766a)
      slab(x,y+.141,z,run-.004,.056,.221,sand)
    }
  }
  // Narrow concrete push channel beside the steps, visible in the opening
  // frames. Keep a clear 1.7 m walking line on its north side.
  strip(topX,bottomX,south-.55,south-.025,(x)=>tread(ground,x===topX?0:steps)+.018,0x959083,.22)
  plants.bed(-541.55,(_,z)=>ground(-541.55,z)+.068,338.14,1.18,16.28,.55)
  for(let k=0;k<22;k++){
    const a=330+k*.74,b=a+.74
    const y=ground(-541.55,a+.37)
    strip(-542.23,-540.89,a,b,(_,z)=>ground(-541.55,z)+.069,0x4d402e,.24)
    for(const edge of [-542.22,-540.92]){
      strip(edge-.065,edge+.065,a,b-.004,(_,z)=>ground(-541.55,z)+.139,stone,.26)
    }
    block(-541.55,y+.245,a+.37,1.22,.55,.74)
  }
  finish()
  const lamp=new T.MeshStandardMaterial({color:0xf0e6ca,emissive:0xffde9e,emissiveIntensity:night?2:.07})
  for(const z of [332.45,344.9]){
    const x=-541.55,y=ground(x,z)
    rod([x,y,z],[x,y+3.39,z],.046,0x353f39,12)
    rod([x,y+.08,z],[x,y+.35,z],.098,0x26342c,12)
    rod([x,y+3.39,z],[x,y+3.48,z],.139,0x36413a,12)
    rod([x,y+3.48,z],[x,y+3.72,z],.174,lamp,12)
    rod([x,y+3.72,z],[x,y+3.79,z],.222,0x353f39,12)
    for(const side of [-1,1])rod([x+side*.174,y+3.46,z],[x+side*.174,y+3.72,z],.012,0x343c34)
  }
}

export function courtyard(ctx){
  const paving=facets(ctx,'乙组膳堂 · 红砖拼花与东端铺装')
  const plants=foliage(ctx,496)
  pavers(ctx,paving)
  garden(ctx,plants)
  frontage(ctx)
  parking(ctx,paving,plants)
  paving.finish()
  plants.finish()
}
