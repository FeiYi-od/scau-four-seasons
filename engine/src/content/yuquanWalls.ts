// SPDX-License-Identifier: MIT
import type {EntryPlan} from './entrance'
import type {ContactPage,SurfaceData} from './surface'

const page='50be594b8b6b083f',recipe='src/campus/terrain743/decks.py#path_deck'
const host='campus.landmark.yuquan-bridge',kind='relief-steps-205495144'
const same=(a:number[],b:number[])=>a.length===b.length&&a.every((v,i)=>v===b[i])
const origin=[-46800,-600,-21600]
const cm=(steps:number,k:number)=>origin[k]+Math.round(steps/5)

// Original WSP lattice, 2 mm. Each contact face has the same three
// corners but not always the same winding or starting corner.
const westJoint=[11100,7050] as const
type End={key:string;count:number;x:number;z:number
  sides:[row:number,face:number,prior:number[],target:number[],order:number[],joint?:typeof westJoint][]
  sheets:[face:number,left:number,middle:number,right:number][]}
const ends:End[]=[
  {key:'surface.wall-ground.-14.-7',count:174,x:-441.5,z:-196.6,sides:[
    // The old west corner (-445.8, -201.9) projected 26 cm above the
    // restored edge. Match its two faces on each side. Keep the shoreward
    // endpoint, the next underwater endpoint and all rail contacts intact.
    [104,384,[10950,2402,9550,11100,2530,7050,11100,2285,7050],[2417,2401,2156],[0,1,2],westJoint],
    [105,385,[10950,2402,9550,11100,2285,7050,10950,2157,9550],[2417,2156,2172],[2,0,1],westJoint],
    [108,400,[11100,2530,7050,11250,1620,4550,11250,1375,4550],[2401,2504,2259],[0,1,2],westJoint],
    [109,401,[11100,2530,7050,11250,1375,4550,11100,2285,7050],[2401,2259,2156],[2,0,1],westJoint],
    [124,458,[10950,2157,9550,15550,2223,9850,15550,2468,9850],[2172,2210,2455],[0,2,1]],
    [125,459,[10950,2157,9550,15550,2468,9850,10950,2402,9550],[2172,2455,2417],[0,2,1]]
  ],sheets:[[373,2210,2191,2172],[381,2417,2436,2455]]},
  {key:'surface.wall-ground.-14.-8',count:107,x:-439.1,z:-236.8,sides:[
    [65,684,[12150,2963,-10550,16750,2950,-10250,16750,2705,-10250],[2921,2895,2650],[0,1,2]],
    [66,685,[12150,2963,-10550,16750,2705,-10250,12150,2718,-10550],[2921,2650,2676],[2,0,1]]
  ],sheets:[[668,2676,2663,2650],[676,2895,2908,2921]]}
]

/** Pair the 49 cm end plates and west joint with the restored bridge. Keep
 * the original contact rows available through triangles(row,true). */
export function fitYuquanWalls(s:Pick<SurfaceData,'cell'|'pages'|'triangles'>,plan:EntryPlan|undefined,
    changes:Map<ContactPage,Float32Array>){
  if(!plan)return
  const index=plan.recipes?.indexOf(recipe)??-1
  const site=plan.sites.find(r=>r.kind===kind||r.host===host)
  if(index<0&&!site)return
  const block=plan.blocks.find(b=>b.page===page&&b.chunk===9)
  if(!site&&(!block||!block.edits.some(e=>e[0]===458&&e[4]===index)))return
  if(!site||index<0||site.host!==host||site.kind!==kind||site.source!==recipe||site.count!==48||
     site.anchor[0]!==page||!same(site.anchor.slice(1) as number[],[9,5006,679])||
     block?.fragment!==5006||block.size!==785)
    throw Error('Missing Yuquan bridge source')
  function plate(face:number){
    const edit=block!.edits.find(e=>e[0]===face)
    if(!edit||edit[4]!==index||!same(edit[1],[119,124,124,0])||edit[3].length!==3)
      throw Error('Missing Yuquan plate '+face)
    return edit
  }
  const staged=new Map<ContactPage,Float32Array>()
  for(const {key,count,x,z,sides,sheets} of ends){
    const pages=s.pages.get(s.cell(x,z))?.filter(p=>p.key===key)
    const row=pages?.[0]
    if(!row||pages?.length!==1||row.kind!=='wall-ground'||row.layer||row.support||changes.has(row))
      throw Error('Missing Yuquan wall '+key)
    const data=s.triangles(row).slice()
    if(data.length!==count*9)throw Error('Stale Yuquan wall '+key)
    for(const [face,a,m,b] of sheets){
      if(!same(plate(face)[3].slice(0,2),[a,m])||!same(plate(face+1)[3].slice(0,2),[m,b]))
        throw Error('Open Yuquan seam '+face)
    }
    if(key===ends[0].key){
      // All eight adjoining sheet triangles meet the same two corners.
      for(const [faces,prior,target] of [[[370,372,388,390],2285,2156],[[379,383,397,399],2530,2401]] as const){
        for(const face of faces){
          const edit=plate(face)
          const j=[0,1,2].find(i=>edit[2][i*3]===westJoint[0]&&edit[2][i*3+2]===westJoint[1])
          if(j===undefined||edit[2][j*3+1]!==prior||edit[3][j]!==target)throw Error('Open Yuquan west seam '+face)
        }
      }
    }
    for(const [ordinal,face,prior,target,order,joint] of sides){
      const edit=plate(face)
      if(!same(edit[2],prior)||!same(edit[3],target))throw Error('Stale Yuquan plate '+face)
      order.forEach((j,h)=>{
        const at=ordinal*9+h*3
        for(let k=0;k<3;k++){
          if(Math.round(data[at+k]*100)!==cm(prior[3*j+k],k))throw Error('Stale Yuquan wall '+key)
        }
        if(!joint||prior[3*j]===joint[0]&&prior[3*j+2]===joint[1])data[at+1]=cm(target[j],1)*.01
      })
    }
    staged.set(row,data)
  }
  for(const [row,data] of staged)changes.set(row,data)
}
