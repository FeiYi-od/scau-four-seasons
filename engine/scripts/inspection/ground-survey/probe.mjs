// SPDX-License-Identifier: MIT
// Executed in the capture page. A daylight colour is only a search hint.
// Verify a direct ray to the sky and local geometry on both sides of it.
// Return the unmodified WebGL canvas before the compositor adds the HUD.
export function groundProbe({pose:[tag,,eye,target,fov=56,,witnesses=[]],width,height,focus,tick}){
  const w=window.wushan
  w.frameFrom({eye,target,fov})
  const state=w.renderSteps(0)
  if(state.tick!==tick||state.metrics.campus?.errors?.length)throw Error('Unstable capture '+tag)
  const canvas=[...document.querySelectorAll('canvas')].sort((a,b)=>b.width*b.height-a.width*a.height)[0]
  const gl=canvas.getContext('webgl2')
  if(!gl||gl.drawingBufferWidth!==width||gl.drawingBufferHeight!==height)throw Error('Resolution changed')
  const data=new Uint8Array(width*height*4)
  gl.readPixels(0,0,width,height,gl.RGBA,gl.UNSIGNED_BYTE,data)
  if(gl.getError()!==gl.NO_ERROR)throw Error('Unreadable ground '+tag)
  const image=canvas.toDataURL('image/png')
  const probes=new Map()
  function ray(x,y){
    const key=x+','+y
    if(probes.has(key))return probes.get(key)
    const probe=w.pick((x+.5)/width,(y+.5)/height)
    const layers=probe.hits.slice(0,4).map(({material,path,point,distance,entity,paint,tile,glb,face})=>{
      const layer={path,point,distance,material,entity,paint,tile,face}
      if(!glb)return layer
      // face is a draw index. Splits and partitions can reorder it on each
      // frame. Never substitute it for an unresolved authored primitive.
      const {asset,node,nodeIndex,mesh,primitive,component,ordinal,sha256,sourceId}=glb
      return {...layer,asset,node,sourceAddress:{
        asset,node,nodeIndex,mesh,primitive,component,ordinal,sha256,sourceId,face:glb.face
      }}
    })
    const info={x,y,layers}
    probes.set(key,info)
    return info
  }
  const focal=.5*height/Math.tan(fov*Math.PI/360)
  const horizon=.5*height+focal*(target[1]-eye[1])/Math.hypot(target[0]-eye[0],target[2]-eye[2])
  const top=Math.max(2,Math.floor(horizon-.08*focal))
  const index=(x,y)=>4*(x+(height-1-y)*width)
  const blue=(i)=>{
    const r=data[i],g=data[i+1],b=data[i+2]
    return r>122&&r<=217&&g>=160&&b>=175&&g-r>=9&&g-r<=52&&b-g>=2&&b-g<=24
  }
  const hints=new Map()
  let candidates=0
  for(let y=top;y<height-2;y++)for(let x=2;x<width-2;x++){
    const i=index(x,y)
    if(!blue(i))continue
    let sides
    for(const step of [2,4,8,16,32]){
      for(const [dx,dy] of [[step,0],[0,step]]){
        if(x-dx<0||x+dx>=width||y-dy<0||y+dy>=height)continue
        const a=index(x-dx,y-dy),b=index(x+dx,y+dy)
        if(!blue(a)&&!blue(b)&&Math.abs(data[i+2]-data[a+2])>=14&&Math.abs(data[i+2]-data[b+2])>=14){
          sides=[dx,dy]
          break
        }
      }
      if(sides)break
    }
    if(!sides)continue
    candidates++
    const key=(x>>6)+','+(y>>6)
    const score=data[i+2]-Math.abs(data[i]-201)*.24
    const old=hints.get(key)
    if(!old||old.score<score)hints.set(key,{score,x,y,sides,count:1+(old?.count||0)})
    else old.count++
  }
  const sky=p=>p.layers[0]?.path.includes('天空')
  const near=p=>p.layers[0]?.distance<45&&p.layers[0].distance>.35
  const support=p=>p.layers[0].tile||p.layers[0].path.some(s=>/^水道 · |^campus\.crossing\./.test(s))
  // One end must have an actual page address. Tree canopies and open
  // balustrades have plenty of sky pixels but do not diagnose the ground.
  const gaps=[]
  let checked=0
  for(const hint of [...hints.values()].sort((a,b)=>b.count-a.count)){
    const {x,y,sides:[dx,dy],count}=hint
    if(gaps.some(g=>Math.hypot(g.x-x,g.y-y)<96))continue
    if(checked++>=16)break
    const mid=ray(x,y)
    if(!sky(mid))continue
    const a=ray(x-dx,y-dy),b=ray(x+dx,y+dy)
    if(!near(a)||!near(b)||!support(a)||!support(b)||!(a.layers[0].tile||b.layers[0].tile))continue
    const j=index(x,y)
    gaps.push({x,y,count,rgb:Array.from(data.slice(j,j+3)),sky:mid.layers[0].distance,a,b})
    if(gaps.length>=5)break
  }
  const peaks=focus.map(p=>{
    const sample=ray(p.x,p.y),[a,b]=sample.layers
    const nearPair=!!(near(sample)&&a.tile&&b?.tile&&Math.abs(a.distance-b.distance)<.004)
    return {...p,...sample,nearPair}
  })
  // Pixel centres in the reference frame (default 1344 x 840). Another
  // viewport uses the same vertical FOV, so these rays stay in the world
  // even if the phone's screen or effective render resolution changes.
  const rays=witnesses.map(reference=>{
    const [x,y,,,,w=1344,h=840]=reference
    const u=width/2+(x+.5-w/2)*height/h-.5,v=(y+.5)*height/h-.5
    if(u<-.5||u>=width-.5||v<-.5||v>=height-.5)throw Error('Witness out of view '+tag)
    return {reference,...ray(u,v)}
  })
  const centre=w.pick(.5,.5)
  return {image,version:centre.version,actor:state.fixed,horizon,candidates,checked:Math.min(checked,16),gaps,peaks,rays}
}
