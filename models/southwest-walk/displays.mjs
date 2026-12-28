// SPDX-License-Identifier: MIT
import {printRow,brush,fireSign,grain} from './lettering.mjs'
import {foliage} from './foliage.mjs'
// Looking south, the four captions run from east to west. The final light
// is cool white; the other aluminium reflectors catch the warm eave lights.
const panels=[
  ['校训','修德 博学 求实 创新'],
  ['校风','厚生利物  抱朴鼎新'],
  ['教风','润心启智  立己达人'],
  ['学风','乐学善思  求真力行']
]
const wall=355.35
const top=(ground,x)=>ground(x,wall)+.132
const edge=x=>351.221-(x+601.55)*.012+2.52

function banner(ctx,heading,caption,cool){
  const {sign,night}=ctx
  return sign('south-banner-'+heading,3072,768,(g)=>{
    const w=1536,h=384
    g.scale(2,2)
    const wash=g.createLinearGradient(0,0,0,h)
    wash.addColorStop(0,'#9c2020')
    wash.addColorStop(.26,'#e98b65')
    wash.addColorStop(.61,'#f3c69a')
    wash.addColorStop(1,'#f5d6b2')
    g.fillStyle=wash
    g.fillRect(0,0,w,h)
    // Overlapping ribbons under the lettering, including the ochre middle one.
    for(const [y,y1,y2,end,color] of [[284,285,436,322,'#e98856'],
      [316,350,276,376,'#cc2a2d'],[394,368,236,374,'#f3a325'],
      [388,368,405,301,'#ad1529']]){
      g.fillStyle=color
      g.beginPath()
      g.moveTo(0,y)
      g.bezierCurveTo(502,y1,945,y2,w,end)
      g.lineTo(w,h)
      g.lineTo(0,h)
      g.closePath()
      g.fill()
    }
    const glow=g.createRadialGradient(768,30,2,768,30,840)
    glow.addColorStop(0,cool?'rgba(255,255,250,.67)':'rgba(255,230,175,.41)')
    glow.addColorStop(.56,'rgba(255,222,170,.13)')
    glow.addColorStop(1,'rgba(71,16,12,.16)')
    g.fillStyle=glow
    g.fillRect(0,0,w,h)
    // Reflected strip from the recessed lamp above the acrylic.
    const tube=g.createLinearGradient(0,0,0,107)
    tube.addColorStop(0,'#32121172');tube.addColorStop(.3,'#ffe7b626');tube.addColorStop(1,'#ffdfb100')
    g.fillStyle=tube;g.fillRect(0,0,w,107)
    g.fillStyle='#fbe0b9'
    printRow(g,'华南农业大学',136,45,180,26,{face:brush})
    g.fillRect(46,66,180,1)
    const ink=g.createLinearGradient(0,120,0,270)
    ;['#a65b1e','#f3c358','#fff2a0','#bb762b','#ffe4a3'].forEach((c,i)=>ink.addColorStop(i/4,c))
    g.fillStyle=ink;g.strokeStyle='#945320';g.lineJoin='round';g.lineWidth=2.4
    g.shadowColor='#753612bf';g.shadowBlur=7;g.shadowOffsetY=5
    printRow(g,heading,315,191,330,155,{face:brush,weight:700,outline:true})
    g.shadowColor='#ffe8c1a1';g.shadowBlur=2;g.shadowOffsetY=2
    g.fillStyle='#881d1b'
    printRow(g,caption,960,190,837,95,{face:brush,weight:700,spacing:.078})
    grain(g,w*2,h*2,8)
  },false,night?(cool ? .79:.43):.105)
}

function lightboxes(ctx,metal){
  const {T,box,mesh,ground,rod,night}=ctx
  for(const [i,[title,words]] of panels.entries()){
    const x=-582-i*3.7
    const y=top(ground,x)
    const cool=i===3
    const lamp=new T.MeshStandardMaterial({
      color:cool?0xf6fdff:0xffe2a7,
      emissive:cool?0xb2e8ff:0xffa849,
      emissiveIntensity:night?(cool?3.2:1.3):.24
    })
    box(x,y+1.337,355.072,3.51,1.113,.205,0x454741)
    box(x,y+1.328,354.958,3.387,.874,.042,0x38241f)
    mesh(new T.PlaneGeometry(3.354,.842),banner(ctx,title,words,cool),x,y+1.328,354.934,Math.PI)
    // Curved aluminium top and sill, end caps, recessed seams and rivets.
    for(const d of [-1,1]){
      const hy=y+1.33+d*.5
      box(x,hy,355.022,3.57,.155,.34,metal)
      rod([x-1.772,hy,354.855],[x+1.772,hy,354.855],.076,metal,16)
      box(x,hy+d*.077,354.922,3.568,.013,.207,0x565548)
      box(x+d*1.733,y+1.332,354.985,.114,.922,.26,metal)
      box(x+d*1.67,y+1.331,354.918,.009,.863,.049,0x6f5e4b)
      for(const h of [.969,1.69]){
        rod([x+d*1.734,y+h,354.86],[x+d*1.734,y+h,354.839],.012,0x615847)
      }
    }
    box(x,y+1.933,354.959,3.62,.052,.432,0x756a52)
    box(x,y+1.904,354.744,3.616,.052,.018,0x4f4b43)
    box(x,y+1.878,354.747,1.025,.063,.117,0x46463f)
    rod([x-.465,y+1.855,354.696],[x+.465,y+1.855,354.696],.022,lamp,12)
    for(const d of [-1,1])box(x+.48*d,y+1.858,354.712,.029,.05,.085,metal)
  }
}

// Inclined blue standing sign and the plain reverse of the neighbouring
// notice frame. The concrete weights are separate from their steel feet.
function notice(ctx,metal,x,reverse){
  const {T,ground,rod,box,mesh,block,sign}=ctx
  const y=top(ground,x),z=reverse?354.07:354.29
  const tilt=.18
  const front=new T.MeshStandardMaterial({color:reverse?0xd3d6d1:0x155791,roughness:.56})
  const h=.999,w=.625
  const at=(height,offset=0)=>z+(height-.737)*Math.tan(tilt)+offset
  const panel=box(x,y+.737,z,w,h,.044,front)
  panel.rotation.x=tilt
  for(const d of [-1,1]){
    const u=x+d*.288
    rod([u,y+.017,at(.017)],[u,y+1.264,at(1.264)],.017,metal,10)
    rod([u,y+.02,z+.34],[u,y+1.228,at(1.228)+.02],.014,metal,10)
    box(u,y+.024,z+.1,.038,.042,.502,metal)
    for(const v of [-.143,.343])box(u,y+.009,z+v,.051,.018,.054,0x383a38)
    for(const v of [.278,1.194])rod([u,y+v,at(v,-.026)],[u,y+v,at(v,-.034)],.009,metal)
  }
  for(const v of [.253,1.219])box(x,y+v,at(v,.025),.611,.022,.029,metal)
  for(const v of [-.054,.249])box(x,y+.049,z+v,.59,.022,.026,metal)
  box(x,y+.103,z+.101,.479,.09,.31,0x847e72)
  if(!reverse){
    const material=sign('south-fire-lane',896,1432,fireSign)
    const board=mesh(new T.PlaneGeometry(.624,.997),material,x,y+.742,z-.024)
    board.rotation.set(tilt,Math.PI,0)
  }else{
    box(x,y+.712,at(.712,-.026),w,.013,.011,0xacb1a3)
    const ring=mesh(new T.TorusGeometry(.045,.006,6,16),metal,x,y+1.279,at(1.279))
    ring.rotation.x=tilt
  }
  block(x,y+.61,z+.094,.632,1.22,.52)
}

// Square tapered bollards. Use a single mesh per pair of opposing decals.
function barrier(ctx){
  const {T,box,rod,ground,sign,mesh,block}=ctx
  const stripes=sign('south-cone-stripe',144,448,(g,w,h)=>{
    g.fillStyle='#eeeae0'
    g.fillRect(0,0,w,h)
    g.fillStyle='#b83832'
    for(let j=0;j<3;j++){
      const y=55+j*122
      g.beginPath()
      g.moveTo(0,y-42);g.lineTo(w,y+28);g.lineTo(w,y+97);g.lineTo(0,y+27)
      g.closePath();g.fill()
    }
  })
  const guard=sign('south-cone-guard',288,896,(g)=>{
    const w=144,h=448
    g.scale(2,2)
    g.fillStyle='#eeeae0'
    g.fillRect(0,0,w,h)
    g.fillStyle='#af342b'
    g.textAlign='center'
    g.textBaseline='middle'
    Array.from('华农保卫').forEach((ch,i)=>printRow(g,ch,72,94+i*89,104,83,{face:brush,weight:700}))
  })
  function pair(side){
    const geo=new T.BufferGeometry()
    const points=[],uv=[],indices=[]
    for(const d of [-1,1]){
      const n=points.length/3
      for(const [x,y,z] of [[-.125,.057,.125],[.125,.057,.125],
        [.05,.746,.05],[-.05,.746,.05]]){
        if(side)points.push(d*z,y,-d*x)
        else points.push(d*x,y,d*z)
      }
      uv.push(0,0,1,0,1,1,0,1)
      indices.push(n,n+1,n+2,n,n+2,n+3)
    }
    geo.setAttribute('position',new T.Float32BufferAttribute(points,3))
    geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    geo.setIndex(indices)
    geo.computeVertexNormals()
    return geo
  }
  const across=pair(true),along=pair(false)
  const fabric=sign('south-cordon',512,64,(g,w,h)=>{
    g.fillStyle='#e8e9e2'
    g.fillRect(0,0,w,h)
    g.fillStyle='#194d8d'
    g.fillRect(0,0,w/2,h)
    g.fillStyle='#f1f1dd'
    g.font='bold 35px "Microsoft YaHei",sans-serif'
    g.textAlign='center';g.textBaseline='middle'
    g.fillText('华农保卫',w/4,h/2)
  })
  fabric.map.wrapS=T.RepeatWrapping
  fabric.side=T.DoubleSide
  const points=[],uv=[],indices=[]
  let previous
  for(let i=0;i<=6;i++){
    const x=-594.4+i*3.62,z=edge(x)-.84+.074*Math.sin(i)
    const y=ground(x,z)
    box(x,y+.018,z,.361,.039,.361,0x57544b)
    box(x,y+.044,z,.33,.026,.33,0xddd9cd)
    mesh(across,guard,x,y,z)
    mesh(along,stripes,x,y,z)
    box(x,y+.75,z,.103,.017,.103,0xece8dd)
    rod([x,y+.752,z],[x,y+.808,z],.023,0xd1cdc5,12)
    rod([x,y+.808,z],[x,y+.818,z],.036,0xe5e0d4,12)
    const eye=y+.776
    if(previous){
      const [px,py,pz]=previous
      const base=points.length/3
      for(let j=0;j<=16;j++){
        const t=j/16
        const u=px+(x-px)*t,v=py+(eye-py)*t-.34*t*(1-t),w=pz+(z-pz)*t
        const twist=.53*Math.sin(Math.PI*(4*t+i*.6))
        for(const d of [-1,1]){
          points.push(u,v+d*.019*Math.cos(twist),w+d*.019*Math.sin(twist))
          uv.push(7*t,d===1?1:0)
        }
        if(j){
          const a=base+(j-1)*2
          indices.push(a,a+1,a+2,a+2,a+1,a+3)
        }
      }
      block((px+x)/2,(py+eye)/2-.31,(pz+z)/2,x-px,.702,.111,Math.atan2(pz-z,x-px))
    }
    previous=[x,eye,z]
  }
  const ribbon=new T.BufferGeometry()
  ribbon.setAttribute('position',new T.Float32BufferAttribute(points,3))
  ribbon.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  ribbon.setIndex(indices)
  ribbon.computeVertexNormals()
  mesh(ribbon,fabric,0,0,0)
}

function streetBin({ground,box,block},metal){
  const x=-580.89,y=top(ground,x),z=354.55
  const body=0x50483b
  box(x,y+.31,z,.344,.544,.344,body)
  for(const d of [-1,1]){
    box(x+d*.145,y+.034,z,.035,.068,.305,0x292b2a)
    box(x+d*.183,y+.367,z,.027,.654,.368,metal)
    box(x+d*.149,y+.535,z-.182,.023,.164,.052,metal)
  }
  box(x,y+.685,z,.394,.039,.402,metal)
  box(x,y+.656,z-.183,.383,.076,.042,body)
  box(x,y+.537,z-.176,.277,.137,.006,0x1c201f)
  box(x,y+.467,z-.202,.309,.017,.092,metal)
  box(x,y+.239,z-.176,.315,.383,.013,metal)
  for(let j=-5;j<=5;j++)box(x+j*.025,y+.237,z-.185,.014,.325,.009,0x534632)
  block(x,y+.35,z,.395,.7,.402)
}

function border(ctx){
  const {ground,rod,box,block}=ctx
  const plants=foliage(ctx,645)
  const z=354.695
  plants.bed(-574.474,x=>top(ground,x)+.24,z,10.94,.638,.448)
  for(let n=0;n<9;n++){
    const x=-579.37+1.224*n
    const y=top(ground,x)
    box(x,y+.093,z,1.218,.273,.792,0x797568)
    box(x,y+.236,z,1.212,.035,.735,0x493f30)
    for(const d of [-1,1])box(x,y+.232,z+d*.37,1.22,.071,.075,0x9f9988)
    block(x,y+.351,z,1.22,.7,.749)
    // Keep the original opening clear.
    if(n===1||n===6){
      for(const d of [-1,1]){
        const bx=x+d*.183
        const tx=x+d*.46
        rod([bx,y+.209,z],[tx,y+2.83,z-.225],.066,0x5e4834,9)
        rod([tx,y+2.83,z-.225],[tx-.36,y+3.53,z-.367],.038,0x564333,8)
        for(let j=0;j<4;j++){
          const a=j*2+d
          const px=tx+.51*Math.sin(a), py=y+3.32+.38*Math.cos(j), pz=z-.52+.33*Math.cos(a)
          rod([tx,y+2.64,z-.225],[px,py,pz],.026,0x594331,7)
          plants.crown(px,py,pz,.71,.87,.69)
        }
      }
    }
  }
  plants.finish()
}

export function displays(ctx){
  const metal=new ctx.T.MeshStandardMaterial({color:0xb7afa1,roughness:.39,metalness:.47})
  lightboxes(ctx,metal)
  notice(ctx,metal,-585.94,false)
  notice(ctx,metal,-589.9,true)
  streetBin(ctx,metal)
  barrier(ctx)
  border(ctx)
}
