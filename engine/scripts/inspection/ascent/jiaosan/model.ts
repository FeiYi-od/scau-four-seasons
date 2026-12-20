// SPDX-License-Identifier: MIT
// A game addition at the existing west RF door. Dimensions follow the
// Jiaosan 1F–6F stairs. The original 6F guard ends the surveyed route.
import {gzipSync} from 'node:zlib'
import {Color,Vector3} from 'three'
import type {Vec} from '../../../../src/content/schema'

const c=Math.cos(-.01345),s=Math.sin(-.01345)
export const world=(u:number,v:number,y:number):Vec=>[-739.26+c*u-s*v,y,-68.13-s*u-c*v]
export const anchor=world(43.45,38,24.29)
export const local=([x,y,z]:Vec):Vec=>[(x+739.26)*c-(z+68.13)*s,-(z+68.13)*c-(x+739.26)*s,y]
export type Face={kind:'deck'|'shell'|'detail';triangle:Vec[];color:number}

export function stairhall(tessellate=true){
  const faces:Face[]=[]
  const stone=0xb7ab9f,paving=0x5f646c,plaster=0xd4d6d6,trim=0xe8e5dc,steel=0x7c8586,frame=0x435358
  // Dimensions are in the author's floor plan, heights in game coordinates.
  // A shear follows the flight pitch for both the waist slab and the rails.
  function box(color:number,u:number,w:number,v:number,d:number,y:number,h:number,
    mode:Face['kind']='shell',slope=0){
    const points=(bottom:number)=>[[u,v],[w,v],[w,d],[u,d]].map(([x,z])=>world(x,z,bottom+(z-v)*slope))
    const p=[...points(y),...points(h)]
    function quad(a:number,b:number,c:number,d:number,top=false){
      const kind=mode==='deck'&&!top?'shell':mode
      for(const tri of [[a,b,c],[a,c,d]])faces.push({color,kind,triangle:tri.map(i=>p[i])})
    }
    if(tessellate&&color===paving&&v===30){
      // Cut the joints into the panel. Thin overlaid strips would flicker
      // under the reduced depth precision of phone GPUs.
      const bands=(a:number,b:number)=>{
        const edges=[a]
        for(let i=0;a+i*.6+.015<b;i++){
          const x=a+i*.6
          if(i)edges.push(x)
          edges.push(x+.015)
        }
        edges.push(b)
        return edges.slice(1).map((end,i)=>({start:edges[i],end,seam:i%2===0}))
      }
      for(const x of bands(u,w))for(const z of bands(v,d)){
        const a=world(x.start,z.start,h),b=world(x.end,z.start,h)
        const c=world(x.end,z.end,h),e=world(x.start,z.end,h)
        for(const triangle of [[a,b,c],[a,c,e]])faces.push({triangle,kind:'deck',color:x.seam||z.seam?0x454a50:paving})
      }
    }else quad(4,5,6,7,true)
    quad(3,2,1,0)
    for(let i=0;i<4;i++)quad(i,(i+1)%4,4+(i+1)%4,i+4)
  }
  const first=24.29,roof=28.22,rise=(roof-first)/22,mid=first+11*rise
  const front=38.45,back=41.97,run=(back-front)/11
  for(const sign of [1,-1]){
    const cx=43.45+sign*.805,base=sign===1?first:mid
    const start=sign===1?front:back,pitch=sign*rise/run
    const ref=base+(front-start)*pitch
    box(trim,cx-.755,cx+.755,front,back,ref-.366,ref-.148,'shell',pitch)
    for(let j=0;j<11;j++){
      const left=front+(sign===1?j:10-j)*run,right=left+run,h=base+(j+1)*rise
      box(stone,cx-.755,cx+.755,left,right,h-rise-.16,h,'deck')
      const lip=sign===1?left+.01:right-.03
      box(frame,cx-.67,cx+.67,lip,lip+.02,h-.004,h+.004,'detail')
      for(const u of [cx-.755,cx+.69])box(0x55595d,u,u+.065,left,right,h-.005,h+.006,'detail')
      for(const u of [cx-.4,cx,cx+.4])box(0x897e75,u-.002,u+.002,left,right,h-.003,h+.002,'detail')
    }
    const rail=cx-sign*.698
    for(const h of [.36,.59,.81,1.06]){
      const r=h>1?.026:.012
      box(steel,rail-r,rail+r,front,back,ref+h-r,ref+h+r,'shell',pitch)
    }
    for(let j=0;j<11;j+=2){
      const v=start+sign*run*(j+.3),bottom=base+(j+.3)*rise
      box(steel,rail-.019,rail+.019,v-.019,v+.019,bottom,bottom+1.06)
    }
  }
  box(stone,41.9,45,back,43.45,mid-.19,mid,'deck')

  // Replace the single unperforated RF panel, leaving the adjacent roof,
  // parapets and exterior walls in the WSP. The open well needs a return
  // guard over the first flight, without obstructing the second one.
  for(const [a,b,v,d] of [[41.65,45.25,30,front],[41.65,41.9,front,43.45],
     [45,45.25,front,43.45],[41.65,45.25,43.45,43.7]]){
    box(trim,a,b,v,d,27.998,28.208)
    box(paving,a,b,v,d,28.208,roof,'deck')
  }
  box(steel,42.95,43.95,36.09,36.33,roof-.004,roof+.006,'detail')
  for(const u of [43.35,43.89,44.43,44.97])box(steel,u-.02,u+.02,front-.07,front-.03,roof,roof+1.06)
  for(const dh of [.36,.59,.81,1.06]){
    const r=dh>1?.026:.012
    box(steel,43.33,44.99,front-.05-r,front-.05+r,roof+dh-r,roof+dh+r)
  }

  // Keep the original 1.00 x 2.00 m door on the south face. Extend only
  // the stair enclosure and its cap northwards over the turning landing.
  for(const u of [41.78,45])box(plaster,u,u+.12,36.165,43.57,roof,30.348)
  box(plaster,41.9,45,43.45,43.57,roof,30.348)
  for(const [a,b] of [[41.9,42.91],[43.99,45]]){
    box(plaster,a,b,36.165,36.30,roof,30.348)
    box(0x858b92,a,b,36.15,36.165,roof,roof+.12,'detail')
  }
  box(plaster,42.91,43.99,36.165,36.30,30.28,30.348)
  for(const u of [41.899,44.982]){
    box(0x879199,u,u+.019,36.30,43.45,roof,roof+.12,'detail')
  }
  box(trim,41.65,45.25,36.04,43.70,30.348,30.488,'deck')
  for(const u of [42.896,43.95])box(frame,u,u+.054,36.14,36.312,roof,30.282)
  box(frame,42.95,43.95,36.14,36.312,30.228,30.282)
  // Park the steel door outside, against the right jamb.
  box(0xb7bcb9,43.95,44.95,36.081,36.128,roof+.01,30.22)
  box(frame,44.78,44.93,36.03,36.081,roof+.94,roof+.97,'detail')
  for(const h of [.27,1.68])box(steel,43.946,43.969,36.116,36.15,roof+h,roof+h+.11,'detail')
  box(steel,44.00,44.90,36.074,36.081,roof+.05,roof+.20,'detail')
  box(0x666d72,44.14,44.76,36.066,36.081,roof+1.29,roof+1.6,'detail')
  for(let j=0;j<7;j++){
    const h=roof+1.30+j*.043
    box(0xb9bfc1,44.15,44.75,36.046,36.066,h,h+.024,'detail')
  }
  box(0x537a75,42.48,42.79,36.142,36.165,roof+1.36,roof+1.60,'detail')
  // RF plaque, geometry only: portable in offline builds.
  for(const x of [42.518,42.656]){
    for(const y of [1.47,1.55])box(trim,x,x+.09,36.137,36.142,roof+y,roof+y+.016,'detail')
    box(trim,x,x+.016,36.137,36.142,roof+1.40,roof+1.55,'detail')
  }
  box(trim,42.592,42.608,36.137,36.142,roof+1.47,roof+1.55,'detail')
  box(trim,42.572,42.59,36.137,36.142,roof+1.40,roof+1.47,'detail')
  return faces
}

/** One primitive, no texture/network dependencies. All functional faces
 * match collision within the 1 cm grid. Paving joints only split a plane. */
export function mesh(faces:Face[]){
  const points:number[]=[],normals:number[]=[],colors:number[]=[],paint=new Color()
  const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity]
  for(const {triangle,color} of faces){
    const [a,b,c]=triangle.map(p=>new Vector3(...p))
    const n=b.sub(a).cross(c.sub(a)).normalize()
    paint.setHex(color)
    for(const p of triangle){
      p.forEach((v,i)=>{
        const m=Math.fround(v-anchor[i])
        min[i]=Math.min(min[i],m);max[i]=Math.max(max[i],m);points.push(m)
      })
      normals.push(n.x,n.y,n.z)
      colors.push(Math.round(255*paint.r),Math.round(255*paint.g),Math.round(255*paint.b),255)
    }
  }
  const count=points.length/3
  const bin=Buffer.concat([Buffer.from(Float32Array.from(points).buffer),Buffer.from(Float32Array.from(normals).buffer),Buffer.from(colors)])
  const doc={asset:{version:'2.0'},scene:0,scenes:[{nodes:[0]}],nodes:[{name:'jiaosan_west_rf',mesh:0}],
    meshes:[{primitives:[{attributes:{POSITION:0,NORMAL:1,COLOR_0:2},material:0}]}],
    materials:[{pbrMetallicRoughness:{metallicFactor:0,roughnessFactor:.8}}],
    accessors:[{bufferView:0,componentType:5126,type:'VEC3',count,min,max},
      {bufferView:1,componentType:5126,type:'VEC3',count},
      {bufferView:2,componentType:5121,normalized:true,type:'VEC4',count}],
    bufferViews:[{buffer:0,byteLength:count*12},{buffer:0,byteOffset:count*12,byteLength:count*12},
      {buffer:0,byteOffset:count*24,byteLength:count*4}],buffers:[{byteLength:bin.length}]}
  const text=JSON.stringify(doc),json=Buffer.from(text.padEnd(Math.ceil(text.length/4)*4,' '))
  const words=(...w:number[])=>Buffer.from(Uint32Array.from(w).buffer)
  return gzipSync(Buffer.concat([words(0x46546c67,2,28+json.length+bin.length,json.length,0x4e4f534a),
    json,words(bin.length,0x004e4942),bin]),{level:9})
}
