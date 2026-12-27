// SPDX-License-Identifier: GPL-3.0-only
// WSP ink is a signature, never a location test. A partial update must not
// mount the replacement skin without the corresponding detail retirements.
import type {Fragment} from '../pageGeometry'
import {courses,firstSlope,westWall,hallPane,hallInside,hallLight,hallTransom,transomInk,type Course} from './profile'
import directory from './index.json'
import {columnReserve,colonnade} from './portico'

// Total, retired ordinals, west brick faces, roof children, and optional
// masonry children (source face, four corner references per quad).
type Block=[number,number[],number[],number[],number[]?,number[]?,number[][]?]
const extraFor=(b:Block)=>b[3].length+2*(b[4]?.length??0)/5
const sheets=directory.pages as unknown as Record<string,Record<number,Block>>
const reserve=new Map(Object.entries(sheets).map(([key,rows])=>[key,
  Object.values(rows).reduce((sum,r)=>sum+extraFor(r),0)]))
const order=[0,1,2,0,2,3] as const

export function historyHall(geometry:string){
  if(geometry!==directory.geometry)return
  let panels:Course[]|undefined
  function fit(key:string,chunk:number,part:Fragment,p:Int16Array,paint:Uint8Array,prior?:Uint32Array){
    const sheet=sheets[key]?.[chunk]
    if(!sheet)return
    const [n,,,,q,mat]=part,[total,retired,wall,pairs,openings,styles,lights]=sheet
    const extra=extraFor(sheet)
    if(mat!==0||total!==n||p.length/9!==n+2*(prior?.length??0)||paint.length/12!==p.length/9)
      throw Error('Stale history hall source')
    // Reuse native ordinals, including any earlier terrain children. These
    // are the compressed tile fragments and porch inlay, not the ridge,
    // decorative ends, window steelwork, glass, balusters or paving.
    for(let j=0;j<retired.length;j+=2){
      const end=retired[j]+retired[j+1]
      for(let i=retired[j];i<end;i++){
        const a=i*9
        if(i>=n||part[2]+Math.min(p[a+1],p[a+4],p[a+7])*q<3.5989)
          throw Error('History hall source outside its facing')
        p.copyWithin(a+3,a,a+3)
        p.copyWithin(a+6,a,a+3)
      }
    }
    for(const f of wall){
      const a=12*f
      if(paint[a]!==183||paint[a+1]!==110||paint[a+2]!==80||paint[a+3]!==0)
        throw Error('Stale history hall facade')
      paint[a+3]=paint[a+7]=paint[a+11]=westWall
    }
    if(styles)for(let j=0;j<styles.length;j+=4){
      const i=styles[j]*12,kind=styles[j+3]
      if(paint[i]!==60||paint[i+1]!==83||paint[i+2]!==89||paint[i+3]!==6)
        throw Error('Stale history hall glazing')
      for(let a=i;a<i+12;a+=4){
        if(kind<0)paint[a+3]=hallInside
        else{
          // Signed coarse glazing carries the actual R24 curtain extents,
          // blind type and grid. Preserve the UV ordering of paneCorners.
          paint[a]=styles[j+1];paint[a+1]=styles[j+2];paint[a+2]=kind
          paint[a+3]=hallPane
        }
      }
    }
    // R24 individually tilted panes keep their exact native vertices.
    // In each contiguous run the first value is the original face ID,
    // followed by packed left/right curtain widths and glass finish.
    if(lights)for(const run of lights)for(let j=1;j<run.length;j++){
      const i=(run[0]+j-1)*12,code=run[j]
      const before=paint[i]*0x1000000+paint[i+1]*65536+paint[i+2]*256+paint[i+3]
      if(code<0){
        const slot=transomInk.indexOf(before>>>8)
        if(i>=12*n||before!==Math.floor(-code/65536)||slot<0)throw Error('Stale history hall transom')
        // Keep the exact pigment via its R26 slot. Both halves receive
        // the same signed horizontal and vertical rises of the glass.
        for(let a=i;a<i+12;a+=4){
          paint[a]=(-code>>>8)&255;paint[a+1]=-code;paint[a+2]=slot;paint[a+3]=hallTransom
        }
        continue
      }
      if(i>=12*n||before!==((code&3)===2?0xa9c4c200:0x52696e06))
        throw Error('Stale history hall glass cell')
      for(let a=i;a<i+12;a+=4){
        paint[a]=code>>16;paint[a+1]=code>>8;paint[a+2]=code;paint[a+3]=hallLight
      }
    }
    if(!extra)return
    panels??=courses()
    const position=new Int16Array(p.length+extra*9),ink=new Uint8Array(paint.length+extra*12)
    const parents=new Uint32Array((prior?.length??0)+extra/2)
    position.set(p);ink.set(paint)
    if(prior)parents.set(prior)
    for(let j=0;j<pairs.length;j+=2){
      const {side,corners,gable}=panels[pairs[j]],parent=pairs[j+1]
      if(parent>=n||paint[12*parent+3]!==(gable?0:2))throw Error('History hall roof parent')
      parents[(prior?.length??0)+j/2]=parent
      let a=p.length+9*j,b=paint.length+12*j
      for(const vertex of order){
        for(let k=0;k<3;k++){
          const value=Math.round((corners[vertex][k]-part[k+1])/q)
          if(Math.abs(value)>32767)throw Error('History hall frame overflow')
          position[a++]=value
        }
        if(gable){
          const k=12*parent
          ink[b++]=paint[k];ink[b++]=paint[k+1];ink[b++]=paint[k+2];ink[b++]=0
        }else{
          ink[b++]=52;ink[b++]=97;ink[b++]=72;ink[b++]=firstSlope+side
        }
      }
    }
    if(openings){
      const vertices=directory.vertices
      // Preserve all four native corners and the complete lower edge.
      // The new brickwork terminates at the original exterior glass.
      let a=p.length+pairs.length*9,b=paint.length+pairs.length*12
      for(let j=0;j<openings.length;j+=5){
        const parent=openings[j],src=parent*12,start=parent*9
        const brick=ink[src]===183&&ink[src+1]===110&&ink[src+2]===80
        const oak=ink[src]===57&&ink[src+1]===38&&ink[src+2]===33
        if(parent>=n||(!brick&&!oak)||(ink[src+3]!==westWall&&ink[src+3]!==0))
          throw Error('Stale history hall window')
        position.copyWithin(start+3,start,start+3)
        position.copyWithin(start+6,start,start+3)
        parents[(prior?.length??0)+pairs.length/2+j/5]=parent
        for(const corner of order){
          const ref=openings[j+corner+1]*3
          for(let k=0;k<3;k++){
            const x=(vertices[ref+k]*.001-part[k+1])/q
            if(!(Math.abs(x)<=32767.00001&&Math.abs(x-Math.round(x))<.00001))
              throw Error('History hall opening outside WSP grid')
            position[a++]=Math.round(x)
          }
          ink.copyWithin(b,src,src+4)
          b+=4
        }
      }
    }
    return {position,ink,parents,extra}
  }
  return {reserve:(key:string)=>(reserve.get(key)??0)+columnReserve(key),fit,colonnade}
}
